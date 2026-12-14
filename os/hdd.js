/* The hard disk of the late 1980s, synthesized as it runs: a 3,600 RPM spindle that takes seconds to come up and
   sings, and a stepper arm that goes "brrrp" across the platters and thunks into place. The sound engine
   (DriveSound) is the owner's code; here it plays into gzyOS's audio output. GZYHDD at the bottom is the drive; it
   offers what every drive offers (see drives.js). */
window.GZYHDD = (function () {
  const SOUND_LOOKAHEAD = 0.05;
  const SOUND_MAX_AGE = 0.08;
  const SEEK_MIN_INTERVAL = 0.012;                 /* an old, slow arm */
  const SOUND_OUTPUT_LEVEL = 0.66;
  // Peak of the original motor waveform at full whine, used to keep the hum level fixed.
  const MOTOR_WAVE_PEAK = 0.703626;
  const RATED_RPM = 3600;
  const TUNING = Object.freeze({ sharpnessDb: -3, whineMix: 36, whineHz: 880, reverbMix: 70, clicksMix: 100 });
  /* the knobs: how loud the whole drive is, seconds to come up and to run out (time constants), the park clunk */
  const LEVEL = 0.62, UP = 2.3, DOWN = 1.9, PARK = 0.05;
  const SPINDLE = 0.45;                          /* the constant part (motor and air), under the strikes of the arm */
  /* lower and longer than a modern drive's: a heavier arm in a thicker metal case */
  const ACTUATOR_PROFILES = {
    step: {                                        /* one step of the arm; a train of them is the buzz */
      length: 0.022, body: 510, edge: 1250, gain: 0.2,
      attack: 0.0005, release: 0.0042, edgeRelease: 0.0022,
      second: 0.0045, secondLevel: 0.30, bodyLevel: 0.48, edgeLevel: 0.30,
    },
    seek: {
      length: 0.038, body: 430, edge: 1500,
      attack: 0.0006, release: 0.0058, edgeRelease: 0.0030,
      second: 0.0065, secondLevel: 0.24, bodyLevel: 0.46, edgeLevel: 0.30,
    },
    load: {
      length: 0.085, body: 260, edge: 1350, gain: 0.34,
      attack: 0.0009, release: 0.019, edgeRelease: 0.0040,
      second: 0.030, secondLevel: 0.34, bodyLevel: 0.54, edgeLevel: 0.22,
    },
    calibrate: {
      length: 0.030, body: 330, edge: 1250, gain: 0.16,
      attack: 0.0007, release: 0.0065, edgeRelease: 0.0030,
      second: 0.0060, secondLevel: 0.14, bodyLevel: 0.42, edgeLevel: 0.22,
    },
    park: {
      length: 0.075, body: 245, edge: 1850, gain: 0.44,
      attack: 0.0007, release: 0.013, edgeRelease: 0.0032,
      second: 0.019, secondLevel: 0.30, bodyLevel: 0.52, edgeLevel: 0.30,
    },
  };

  function soundNoise(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2147483648 - 1;
    };
  }

  function makeActuatorSound(context, kind, variant) {
    const profile = ACTUATOR_PROFILES[kind];
    const { sampleRate } = context;
    const buffer = context.createBuffer(1, Math.ceil(sampleRate * profile.length), sampleRate);
    const samples = buffer.getChannelData(0);
    const noise = soundNoise(1171 + variant * 493 + Math.floor(profile.edge));
    const body = profile.body * (1 + noise() * 0.09);
    const edge = profile.edge * (1 + noise() * 0.12);
    const ring = 2 * Math.PI;
    let previousNoise = 0;

    for (let i = 0; i < samples.length; i += 1) {
      const t = i / sampleRate;
      const rawNoise = noise();
      const grit = rawNoise - 0.72 * previousNoise;
      previousNoise = rawNoise;
      const attack = Math.min(1, t / profile.attack);
      const tail = Math.min(1, (profile.length - t) / 0.006);
      const thud = Math.sin(ring * body * t) + 0.33 * Math.sin(ring * body * 1.76 * t);
      const tick = Math.sin(ring * edge * t) + 0.24 * Math.sin(ring * edge * 1.58 * t);
      const settle = t - profile.second;
      const returnTick = settle > 0
        ? profile.secondLevel * Math.min(1, settle / 0.0008) * Math.exp(-settle / 0.004) * Math.sin(ring * body * 1.42 * settle)
        : 0;

      // A short broadband strike excites the lower case and actuator resonances.
      samples[i] = tail * (attack * (
        profile.bodyLevel * thud * Math.exp(-t / profile.release)
        + (profile.edgeLevel * tick + 0.13 * grit) * Math.exp(-t / profile.edgeRelease)
      ) + returnTick);
    }
    return buffer;
  }

  function makeCaseReflections(context) {
    const { sampleRate } = context;
    const impulse = context.createBuffer(1, Math.ceil(sampleRate * 0.14), sampleRate);
    const samples = impulse.getChannelData(0);
    const noise = soundNoise(451_327);
    const entrance = Math.round(sampleRate * 0.008);
    let filtered = 0;
    for (let i = entrance; i < samples.length; i += 1) {
      filtered = 0.68 * filtered + 0.32 * noise();
      samples[i] = filtered * 0.035 * Math.exp(-(i - entrance) / (sampleRate * 0.027));
    }
    for (const [delay, gain] of [[0.009, 0.28], [0.016, -0.19], [0.028, 0.13], [0.043, -0.08]]) {
      samples[Math.round(delay * sampleRate)] += gain;
    }
    return impulse;
  }

  class DriveSound {
    constructor(context, destination, ratedRpm, outputLevel) {
      this.context = context;
      this.ratedRpm = ratedRpm;
      this.pending = [];
      this.voices = new Set();
      this.bank = {};
      this.lastVariant = {};
      this.variationNoise = soundNoise(927_401);
      this.origin = null;
      this.earliest = -Infinity;
      this.lastSeek = -Infinity;
      this.actuatorEnabled = true;
      this.clicksMuted = false;
      this.whineMix = 0;
      this.rpm = null;

      this.master = context.createGain();
      this.master.gain.value = outputLevel;
      this.master.connect(destination);
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -18;
      limiter.ratio.value = 4;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.05;
      limiter.connect(this.master);
      this.spindleBus = context.createGain();
      this.spindleBus.connect(limiter);
      this.actuatorBus = context.createGain();
      this.actuatorBus.connect(limiter);

      this.motor = context.createOscillator();
      this.motor.frequency.value = 18;
      this.setSpindleWhine(1);                     /* old drives sang */
      this.motorLevel = context.createGain();
      this.motorLevel.gain.value = 0;
      this.motor.connect(this.motorLevel).connect(this.spindleBus);

      // The air hiss loops a stretch of noise. A 1 s loop was short enough for
      // the ear to latch onto its pattern as a steady "tak-tak" rhythm; at 7 s
      // the repeat is too long to hear.
      const noiseBuffer = context.createBuffer(1, context.sampleRate * 7, context.sampleRate);
      const noise = soundNoise(81493);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i += 1) samples[i] = noise();
      this.air = context.createBufferSource();
      this.air.buffer = noiseBuffer;
      this.air.loop = true;
      this.airFilter = context.createBiquadFilter();
      this.airFilter.type = "bandpass";
      this.airFilter.Q.value = 0.9;
      this.airLevel = context.createGain();
      this.airLevel.gain.value = 0;
      this.air.connect(this.airFilter).connect(this.airLevel).connect(this.spindleBus);

      this.motor.start();
      this.air.start();
    }

    setSpindleWhine(level) {
      if (level === this.spindleWhine) return;
      this.spindleWhine = level;
      const harmonics = new Float32Array(52);
      harmonics[1] = 0.45 / MOTOR_WAVE_PEAK;
      harmonics[2] = 0.11 / MOTOR_WAVE_PEAK;
      harmonics[3] = 0.055 / MOTOR_WAVE_PEAK;
      // Motor whine at 1.5 kHz and, fainter, 3 kHz when the spindle is at 3,600 RPM.
      harmonics[25] = 0.12 * level / MOTOR_WAVE_PEAK;
      harmonics[50] = 0.045 * level / MOTOR_WAVE_PEAK;
      this.motor.setPeriodicWave(this.context.createPeriodicWave(new Float32Array(harmonics.length), harmonics, {
        disableNormalization: true,
      }));
    }

    setChannels(spindle, actuator) {
      const now = this.context.currentTime;
      this.spindleBus.gain.setTargetAtTime(Number(spindle), now, 0.012);
      this.actuatorBus.gain.setTargetAtTime(Number(actuator), now, 0.012);
      const enabled = actuator > 0;
      if (this.actuatorEnabled && !enabled) this.resetTiming();
      this.actuatorEnabled = enabled;
    }

    setActuatorTuning({ sharpnessDb, whineMix, whineHz, reverbMix, clicksMix = 100 }) {
      const context = this.context;
      const now = context.currentTime;
      const clickGain = clicksMix / 100;
      const clicksMuted = clickGain === 0;
      if (clicksMuted && !this.clicksMuted) this.stopPendingClicks(now);
      this.clicksMuted = clicksMuted;
      this.whineMix = whineMix;

      if (!this.clickShelf && (sharpnessDb || reverbMix || clickGain !== 1)) {
        this.clickShelf = context.createBiquadFilter();
        this.clickShelf.type = "highshelf";
        this.clickShelf.frequency.value = 2100;
        this.clickLevel = context.createGain();
        this.clickLevel.gain.value = clickGain;
        this.clickShelf.connect(this.clickLevel).connect(this.actuatorBus);
      }
      this.clickShelf?.gain.setTargetAtTime(sharpnessDb, now, 0.015);
      this.clickLevel?.gain.setTargetAtTime(clickGain, now, 0.01);

      if (whineMix > 0 && !this.seekWhine) {
        this.seekWhine = context.createOscillator();
        this.seekWhine.frequency.value = whineHz;
        this.whineEnvelope = context.createGain();
        this.whineEnvelope.gain.value = 0;
        this.whineLevel = context.createGain();
        this.whineLevel.gain.value = 0;
        this.seekWhine.connect(this.whineEnvelope).connect(this.whineLevel).connect(this.actuatorBus);
        this.seekWhine.start();
      }
      if (this.seekWhine) {
        this.seekWhine.frequency.setTargetAtTime(whineHz, now, 0.015);
        this.whineLevel.gain.setTargetAtTime(whineMix / 100, now, 0.015);
      }
      if (reverbMix > 0 && !this.clickReverb) {
        this.clickReverb = context.createConvolver();
        this.clickReverb.normalize = false;
        this.clickReverb.buffer = makeCaseReflections(context);
        this.reverbLevel = context.createGain();
        this.reverbLevel.gain.value = 0;
        this.clickShelf.connect(this.clickReverb).connect(this.reverbLevel).connect(this.clickLevel);
      }
      if (this.clickReverb) this.reverbLevel.gain.setTargetAtTime(reverbMix / 100, now, 0.015);
    }

    resetTiming() {
      const now = this.context.currentTime;
      this.stopPendingClicks(now);
      if (this.whineEnvelope) {
        this.whineEnvelope.gain.cancelScheduledValues(now);
        this.whineEnvelope.gain.setTargetAtTime(0, now, 0.003);
      }
      this.pending.length = 0;
      this.origin = null;
      this.lastSeek = -Infinity;
    }

    stopPendingClicks(now) {
      for (const { voice, when } of this.voices) {
        if (when > now) voice.stop(now);
      }
    }

    collect(kind, time, magnitude, duration) {
      if (this.actuatorEnabled && time >= this.earliest) this.pending.push({ kind, time, magnitude, duration });
    }

    prepareStep(time, playbackSpeed) {
      this.earliest = time - SOUND_MAX_AGE * playbackSpeed;
    }

    update(time, rpm, playbackSpeed) {
      const now = this.context.currentTime;
      if (rpm !== this.rpm) {
        const speed = Math.max(0, rpm / this.ratedRpm);
        this.motor.frequency.setTargetAtTime(Math.max(18, rpm / 60), now, 0.027);
        this.motorLevel.gain.setTargetAtTime(0.079 * SPINDLE * speed ** 1.8, now, 0.03);      /* dies away as it runs out */
        this.airFilter.frequency.setTargetAtTime(245 + 870 * speed, now, 0.045);
        this.airLevel.gain.setTargetAtTime(0.039 * SPINDLE * speed ** 2, now, 0.04);
        this.rpm = rpm;
      }

      // Translate simulation timestamps into the audio clock before scheduling individual sounds.
      const suggestedOrigin = now + SOUND_LOOKAHEAD - time / playbackSpeed;
      if (this.origin === null || Math.abs(this.origin - suggestedOrigin) > 0.025) this.origin = suggestedOrigin;
      for (const event of this.pending) {
        const when = this.origin + event.time / playbackSpeed;
        if (when >= now - 0.006) this.play(event, Math.max(when, now + 0.002));
      }
      this.pending.length = 0;
    }

    play({ kind, magnitude, duration }, when) {
      const seek = kind === "seek";
      if (seek && when - this.lastSeek < SEEK_MIN_INTERVAL) return;
      if (seek) this.lastSeek = when;
      if (this.whineMix > 0 && seek) {
        const envelope = this.whineEnvelope.gain;
        const peak = 0.11 * (0.35 + 0.65 * Math.sqrt(magnitude));
        envelope.cancelScheduledValues(when);
        envelope.setTargetAtTime(peak, when, 0.0018);
        envelope.setTargetAtTime(0, when + duration, 0.0035);
      }
      if (this.clicksMuted) return;
      const context = this.context;
      const variants = this.bank[kind] ??= Array.from({ length: seek || kind === "step" ? 6 : 3 }, (_, index) => makeActuatorSound(context, kind, index));
      const previous = this.lastVariant[kind];
      const choices = previous === undefined ? variants.length : variants.length - 1;
      let index = Math.floor((1 + this.variationNoise()) * 0.5 * choices);
      if (previous !== undefined && index >= previous) index += 1;
      this.lastVariant[kind] = index;

      const baseRate = seek ? 1.01 + (1 - magnitude) * 0.11 : 0.995;
      const baseGain = seek ? 0.23 * magnitude ** 0.48 : ACTUATOR_PROFILES[kind].gain;
      const rateVariation = this.variationNoise() * (seek ? 0.035 : 0.018);
      const gainVariation = this.variationNoise() * (seek ? 0.13 : 0.08);
      const voice = context.createBufferSource();
      voice.buffer = variants[index];
      voice.playbackRate.value = baseRate + rateVariation;
      const level = context.createGain();
      level.gain.value = baseGain * (1 + gainVariation);
      voice.connect(level).connect(this.clickShelf ?? this.actuatorBus);
      const scheduled = { voice, when };
      this.voices.add(scheduled);
      voice.onended = () => {
        voice.disconnect();
        level.disconnect();
        this.voices.delete(scheduled);
      };
      voice.start(when);
    }
  }

  /* how each kind of load moves the arm: [how many moves, how far each goes (0..1 of the platter)] */
  const plan = {
    mount: (size) => [9, 0.9], folder: (size) => [3, 0.35], app: (size) => [6 + Math.min(10, size / 6000), 0.6],
    read: (size) => [3 + Math.min(12, size / 3000), 0.45], write: (size) => [5 + Math.min(14, size / 3000), 0.5],
  };
  const STEP = 0.0047;                             /* between two steps of the arm: about 210 a second */

  return function (context, destination, time) {          /* time: the machine clock */
    const sound = context ? new DriveSound(context, destination, RATED_RPM, SOUND_OUTPUT_LEVEL * LEVEL) : null;
    if (sound) sound.setActuatorTuning(TUNING);
    const clock = () => (context ? context.currentTime : time.now() / 1000);      /* audio time halts too */
    const rnd = (a, b) => a + Math.random() * (b - a);
    let rpm = 0, powered = false, last = clock(), idleAt = Infinity, busy = 0, calibrate = false, arm = 0;

    function at(kind, time, magnitude, duration) { if (!sound) return; sound.prepareStep(context.currentTime, 1); sound.collect(kind, time, magnitude, duration); }
    /* the arm travels from where it is to `to`: a step per track, then it lands */
    function move(start, to) {
      const steps = 1 + Math.round(Math.abs(to - arm) * 26); arm = to;
      for (let i = 0; i < steps; i++) at("step", start + i * STEP, 1, 0.01);
      const end = start + steps * STEP;
      at("seek", end + 0.004, Math.min(1, 0.3 + steps / 26), steps * STEP);
      return end;
    }
    /* recalibration: all the way in, all the way out, a few small corrections */
    function home(start, extra) {
      let t = move(start, 1) + 0.09; t = move(t, 0) + 0.12;
      for (let i = 0; i < extra; i++) t = move(t, i % 2 ? 0 : 0.08) + rnd(0.07, 0.12);
      return t;
    }
    return {
      on(instant) {
        if (powered) return;
        powered = true; last = clock(); idleAt = last + rnd(150, 320);
        if (instant) rpm = RATED_RPM; else calibrate = true;
      },
      /* `cut`: the power went while it was working, the heads are yanked back */
      off(cut) {
        if (!powered) return;
        powered = false; calibrate = false;
        if (sound) sound.resetTiming();
        at("park", clock() + PARK, 1, 0.03);
        if (cut && busy > clock()) at("park", clock() + 0.004, 1, 0.03);
        if (sound) sound.update(context.currentTime, Math.round(rpm), 1);
        this.tick();
      },
      /* reading or writing; the sounds are laid out at once, the job tells how far it has got */
      load(request) {
        const [moves, far] = (plan[request.op] || plan.read)(request.size || 0);
        if (sound) sound.resetTiming();
        const begin = clock() + 0.02;
        let t = begin;
        const read = [];                                /* when each move has been read, seconds after the start */
        const place = request.place === undefined ? Math.random() : request.place;
        for (let i = 0; i < Math.round(moves); i++) {
          t = move(t, Math.max(0, Math.min(1, place + rnd(-far, far)))) + rnd(0.02, 0.07);    /* waits for the platter */
          read.push(t - begin);
          if (i % 4 === 3) t += rnd(0.06, 0.13);
        }
        busy = t; idleAt = t + rnd(150, 320);
        let start = time.now() + 70;            /* the sounds are heard this much later */
        return {
          /* what has arrived follows the head: one share for every move that is heard */
          step: (now) => read.filter((at_) => at_ * 1000 <= now - start).length / read.length,
          cancel: () => { if (sound) sound.resetTiming(); busy = 0; },
        };
      },
      channels(on) { if (sound && on !== this.audible) { this.audible = on; sound.setChannels(on, on); } },
      /* every frame */
      tick() {
        const now = clock(), dt = Math.min(0.2, Math.max(0, now - last)); last = now;
        const target = powered ? RATED_RPM : 0;
        rpm += (target - rpm) * (1 - Math.exp(-dt / (powered ? UP : DOWN)));
        if (Math.abs(target - rpm) < 6) rpm = target;
        if (calibrate && rpm > RATED_RPM * 0.92) { calibrate = false; at("load", now + 0.05, 1, 0.04); home(now + 0.35, 5); }
        if (powered && now > idleAt) { home(now + 0.05, 2); idleAt = now + rnd(150, 320); }         /* it does that by itself */
        if (sound) sound.update(context.currentTime, Math.round(rpm), 1);
      },
    };
  };
})();
