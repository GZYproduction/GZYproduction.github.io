/* The drives of gzyOS: the one layer between the file system and what is heard and seen while it loads.

   Every drive offers the same:
     on(instant), off(cut)    power
     tick(now)                every frame
     load(request) -> job     request: {op: "mount"|"folder"|"app"|"read"|"write", path, size, place, track, tracks}
   and a job offers:
     step(now) -> 0..1        how much has arrived; 1: done
     cancel()                 the load is called off
   All times are the machine clock's (services/clock.js), so a halt needs no care here.
   The floppy is here (recorded sounds); the hard disk is hdd.js (synthesized). A third disk is another of these.

   On top sits one queue, since there is one processor: GZYDRIVES({floppy, hard}) -> io
     io.push(request)         also: {volume, lead (seconds before it starts), begin(), done(), ...anything}
     io.run(now)              every frame
     io.job                   the running request (io.job.p: how far), or null
   The volume follows from the path: /floppy is the floppy, the rest the hard disk. */
window.GZYDRIVES = (function () {
  function place(path) { var at = 0; for (var i = 0; i < path.length; i++) at = (at * 31 + path.charCodeAt(i)) % 997; return at / 997; }

  function queue(drives) {
    var io = {
      queue: [], job: null,
      push: function (r) {
        if (!r.volume) r.volume = String(r.path).indexOf("/floppy") === 0 ? "floppy" : "hard";
        if (r.place === undefined && r.path) r.place = place(r.path);
        io.queue.push(r);
      },
      has: function (test) { return (io.job && test(io.job)) || io.queue.some(test); },
      run: function (now, instant) {
        for (;;) {
          var j = io.job;
          if (!j) {
            j = io.job = io.queue.shift() || null; if (!j) return;
            j.t0 = now; j.p = 0; j.at = now + (j.lead || 0) * 1000; j.io = null;
            if (j.begin) j.begin();
          }
          if (!instant && now < j.at) return;
          if (!j.io) j.io = drives[j.volume].load(j);
          j.p = instant ? 1 : j.io.step(now);
          if (j.p < 1) return;
          if (instant) j.io.cancel();
          io.job = null; if (j.done) j.done();
        }
      },
      cancel: function () { if (io.job && io.job.io) io.job.io.cancel(); io.job = null; },
      clear: function () { io.cancel(); io.queue = []; },
      tick: function (now) { for (var k in drives) drives[k].tick(now); }
    };
    return io;
  }

  /* ---------- the floppy drive ----------
     Loading is a chain of drive actions, and each one makes its own noise: the motor spins up if it had stopped,
     the head travels to the directory, then to the file, and reads it one track per step. What is on screen grows
     with every track that has arrived. The motor runs on for a moment, then stops.
     system: {clock, context, play(name, loop) -> source, fade(source, seconds)} */
  queue.floppy = function (system) {
    var SPINUP = .45, STEP = .012, SETTLE = .02, TRACK = .2, IDLE = 2.2;     /* seconds */
    var head = 40, motor = null, spinning = false, stopAt = 0, busy = 0;
    function motorOn() {
      spinning = true; if (motor) return;
      var m = motor = system.play("disk-motor", true); if (!m) return;             /* spin up: rises in pitch and level */
      var t = system.context.currentTime, v = m.volume.gain.value;
      m.volume.gain.setValueAtTime(.0001, t); m.volume.gain.linearRampToValueAtTime(v, t + SPINUP);
      m.playbackRate.setValueAtTime(.55, t); m.playbackRate.exponentialRampToValueAtTime(1, t + SPINUP);
    }
    function motorOff() {
      spinning = false; var m = motor; motor = null; if (!m) return;               /* spin down: runs out */
      var t = system.context.currentTime;
      m.playbackRate.setValueAtTime(1, t); m.playbackRate.exponentialRampToValueAtTime(.45, t + .4);
      system.fade(m, .4);
    }
    function seek(ops, from, to) {
      var d = Math.abs(to - from), noise = null; if (!d) return to;
      var t = SETTLE + d * STEP;
      if (d === 1) ops.push({ t: t, start: function () { system.play("disk-step"); head = to; } });
      else ops.push({ t: t, start: function () { noise = system.play("disk-seek", true); head = to; },     /* as long as the travel */
                      end: function () { if (noise) system.fade(noise, .025); } });
      return to;
    }
    return {
      on: function () {},
      off: function () { motorOff(); head = 40; },
      tick: function (now) { if (spinning && !busy && now > stopAt) motorOff(); },
      load: function (r) {
        var tracks = r.tracks !== undefined ? r.tracks : Math.max(1, Math.min(6, Math.ceil((r.size || 1) / 600)));
        var at = r.track !== undefined ? r.track : 24 + Math.floor((r.place || 0) * 48);
        var ops = [], h = head, got = 0, i = -1, due = system.clock.now(), share = tracks ? 0 : 1;
        if (tracks) {
          if (!spinning) ops.push({ t: SPINUP, start: motorOn });
          h = seek(ops, h, 0);                                /* look the file up in the directory */
          ops.push({ t: TRACK });
          h = seek(ops, h, at);
          for (var n = 0; n < tracks; n++) {
            if (n) h = seek(ops, h, at + n);
            ops.push({ t: TRACK, end: function () { share = ++got / tracks; } });
          }
          busy++;
        }
        var over = !tracks;
        function finish() { if (over) return; over = true; busy--; stopAt = system.clock.now() + IDLE * 1000; }
        return {
          step: function (now) {
            while (!over && now >= due) {
              var op = ops[i]; if (op && op.end) op.end();
              op = ops[++i];
              if (!op) { finish(); break; }
              if (op.start) op.start();
              due += op.t * 1000;
            }
            return over ? 1 : Math.min(.999, share);
          },
          cancel: function () { var op = ops[i]; if (op && op.end) op.end(); finish(); }
        };
      }
    };
  };
  return queue;
})();
