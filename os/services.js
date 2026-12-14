/* os.clipboard: what was last copied, between apps, in several flavours at once: {"text/plain": "...", ...}.
   Text fields keep the browser's own clipboard. */
window.GZYSERVICE = window.GZYSERVICE || {};
window.GZYSERVICE.clipboard = function () {
  var held = {}, ROOM = 4 * 1024 * 1024, fail = window.GZYFAIL;
  function copy(all) { var out = {}; Object.keys(all).forEach(function (k) { out[k] = typeof all[k] === "string" ? all[k] : all[k].slice(); }); return out; }
  return {
    read: function () { return Promise.resolve(copy(held)); },
    write: function (flavours) {
      return new Promise(function (ok) {
        var total = 0;
        Object.keys(flavours || {}).forEach(function (k) {
          var v = flavours[k];
          if (!/^[\w.+-]+\/[\w.+-]+$/.test(k) || !(typeof v === "string" || v instanceof Uint8Array)) throw fail("invalid", "That cannot be copied.");
          total += v.length;
        });
        if (total > ROOM) throw fail("full", "That is too much to copy.");
        held = copy(flavours || {}); ok();
      });
    }
  };
};
/* The machine's clock. Its time stands still while the machine is halted (the window in the background), so nothing
   that waits, moves or fires needs to correct for it. Everything timed in gzyOS reads this clock.
   GZYCLOCK(source) with source() -> ms of real time ->
     now()                        ms of machine time
     halt(), resume()
     tick()                       once per frame: fires the timers that are due
     after(ms, fn, owner), every(ms, fn, owner) -> cancel()
     cancelAll(owner)             a window closed: its timers go with it
   Dates (file stamps, the menu bar) are the world's time and stay with Date. */
window.GZYCLOCK = function (source) {
  var lost = 0, haltedAt = null, timers = [];
  function now() { return (haltedAt === null ? source() : haltedAt) - lost; }
  function add(ms, fn, owner, repeat) {
    var t = { at: now() + ms, fn: fn, owner: owner, repeat: repeat };
    timers.push(t);
    return function () { var i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); };
  }
  return {
    now: now,
    halt: function () { if (haltedAt === null) haltedAt = source(); },
    resume: function () { if (haltedAt !== null) { lost += source() - haltedAt; haltedAt = null; } },
    after: function (ms, fn, owner) { return add(ms, fn, owner, 0); },
    /* a slow frame does not make up for lost beats: it fires once and goes on from there */
    every: function (ms, fn, owner) { return add(ms, fn, owner, ms); },
    cancelAll: function (owner) { timers = timers.filter(function (t) { return t.owner !== owner; }); },
    tick: function () {
      if (haltedAt !== null) return;
      var t = now();
      timers.filter(function (x) { return x.at <= t; }).sort(function (a, b) { return a.at - b.at; }).forEach(function (x) {
        var i = timers.indexOf(x); if (i < 0) return;                 /* cancelled by an earlier one */
        if (x.repeat) x.at = t + x.repeat; else timers.splice(i, 1);
        x.fn();
      });
    }
  };
};
/* os.dialog: the system's dialogs, each answering with a promise. */
window.GZYSERVICE = window.GZYSERVICE || {};
window.GZYSERVICE.dialog = function (dialogs, files) {
  function chosen(kind, o) { return new Promise(function (ok) { files[kind](o || {}, ok, function () { ok(null); }); }); }
  return {
    open: function (o) { return chosen("open", o); },                 /* the path, or null */
    save: function (o) { return chosen("save", o); },
    /* choices [{label, value, def, cancel}]; resolves the chosen value (the label if it has none) */
    confirm: function (message, choices) {
      return new Promise(function (ok) {
        dialogs.confirm(message, choices.map(function (c) { return { label: c.label, def: c.def, cancel: c.cancel, fn: function () { ok(c.value === undefined ? c.label : c.value); } }; }));
      });
    },
    alert: function (message) { return new Promise(function (ok) { dialogs.confirm(message, [{ label: "OK", def: true, fn: ok }]); }); }
  };
};
/* The one list of what can go wrong. Every failure of a service is an Error with one of these codes, a message fit
   to show in an alert, and the path where one applies. A cancelled dialog is not a failure: it resolves null. */
window.GZYERRORS = ["not-found", "exists", "invalid", "full", "locked", "unavailable", "denied", "unsupported"];
window.GZYFAIL = function (code, message, path) { var e = new Error(message); e.name = "GzyError"; e.code = code; e.path = path; return e; };
/* What one app gets of the system, built per window from the services, with only what it was granted. An app never
   sees more than this and `ui`; everything that crosses is plain data and promises.
   GZYOSFOR(machine, win) with machine: {setup, clock, fs, dialog, speech, sound, kit, print, control, windows, clipboard} */
window.GZYAPI = 1;                                                    /* the version apps are written for */
window.GZYOSFOR = function (m, win) {
  var app = win.app, g = window.GZYRIGHTS.grants(app, m.setup), fail = window.GZYFAIL;
  function denied() { return Promise.reject(fail("denied", "This program may not do that.")); }
  var own = "/system/apps/" + app.id + "/";
  var os = {
    api: window.GZYAPI,
    /* whether a service works here and now */
    has: function (name) { return name === "sound" ? g.sound && m.sound.works : name === "speech" ? g.speech && m.speech.available : name === "fs" ? !!g.fs : name === "system" ? g.system : !!g[name]; },
    fs: window.GZYRIGHTS.view(m.fs, g.fs),
    prefs: {                                          /* the app's own small settings, on the disk, silently */
      get: function (key) { return m.fs.read(own + key + ".json").then(JSON.parse).catch(function () { return null; }); },
      set: function (key, value) { return m.fs.write(own + key + ".json", JSON.stringify(value)).catch(function () {}); }
    },
    dialog: g.dialog ? m.dialog : { open: denied, save: denied, confirm: denied, alert: denied },
    clock: {                                          /* this window's timers end with it */
      now: m.clock.now,
      after: function (ms, fn) { return m.clock.after(ms, fn, win); },
      every: function (ms, fn) { return m.clock.every(ms, fn, win); }
    },
    sound: {
      play: function (name) { if (g.sound) m.sound.play(name); },
      load: function (what) { return g.sound ? m.sound.load(win, what) : denied(); }
    },
    clipboard: g.clipboard ? m.clipboard : { read: denied, write: denied },
    speech: g.speech ? { voices: m.speech.voices, hush: m.speech.hush, say: m.speech.say }
                     : { voices: function () { return []; }, hush: function () {}, say: denied },
    text: {
      words: function (t) { return m.kit.segments(t); },
      clusters: function (t) { return m.kit.clusters(t); },
      width: function (t, size) { return m.kit.width(t, size); }
    },
    window: {                                         /* windows: "many" */
      open: function (path) { m.windows.open(app, path); },
      all: function () { return m.windows.all(app); }
    },
    field: function (o) { return m.kit.handle(m.kit.make(o, win)); },
    print: function (title, body) { return g.print ? m.print(title, body) : denied(); }
  };
  if (g.system) os.system = m.control;
  return os;
};
/* Who may do what. An app asks in its manifest (`needs`), a setup may take away (`grants`, `disk`), never add.
     prefs, dialog, sound, clock, text, window   for every app
     fs:documents                               for every app: /documents, read and write
     fs:read        the whole visible disk, read only        fs       the whole visible disk
     clipboard, speech, print                   on request
     system                                     control panels only
   /system is in no app's view. */
window.GZYRIGHTS = (function () {
  var fail = window.GZYFAIL;
  /* {fs: false | "documents" | "read" | "all", sound, speech, ...} for one app in one setup */
  function grants(app, setup) {
    var needs = app.needs || [], has = function (n) { return needs.indexOf(n) >= 0; };
    var g = { dialog: true, sound: true, clipboard: has("clipboard"), speech: has("speech"), print: has("print"),
              system: app.place === "panel", fs: has("fs") ? "all" : has("fs:read") ? "read" : "documents" };
    [(setup && setup.grants && setup.grants["*"]) || {}, (setup && setup.grants && setup.grants[app.id]) || {}].forEach(function (less) {
      Object.keys(less).forEach(function (k) {
        if (less[k] === false) g[k] = false;
        else if (k === "fs" && g.fs && less[k] === "read" && g.fs !== "documents") g.fs = "read";
        else if (k === "fs" && g.fs && less[k] === "documents") g.fs = "documents";
      });
    });
    return g;
  }
  /* the file system as one app sees it */
  function view(fs, level) {
    function under(p, dir) { return p === dir || String(p).indexOf(dir + "/") === 0; }
    function sees(p) { return !!level && !under(p, "/system") && (level !== "documents" || under(p, "/documents")); }
    function writes(p) { return sees(p) && level !== "read"; }
    function no(p) { return Promise.reject(fail("denied", "This program may not do that.", p)); }
    function read(name) { return function (p) { return sees(p) ? fs[name].apply(fs, arguments) : no(p); }; }
    function change(name) { return function (p) { return writes(p) ? fs[name].apply(fs, arguments) : no(p); }; }
    function shown(list) { return list.filter(function (e) { return sees(e.path); }); }
    return {
      list: function (dir, o) { return sees(dir || "/") ? fs.list(dir, o).then(shown) : no(dir); },
      stat: read("stat"), read: read("read"), readBytes: read("readBytes"), write: change("write"), writeBytes: change("writeBytes"), mkdir: change("mkdir"), remove: change("remove"),
      rename: function (a, b) { return writes(a) && writes(b) ? fs.rename(a, b) : no(writes(a) ? b : a); },
      copy: function (a, b) { return sees(a) && writes(b) ? fs.copy(a, b) : no(sees(a) ? b : a); },
      watch: function (fn) { return fs.watch(function (e) { if (sees(e.path) || (e.from && sees(e.from))) fn(e); }); },
      cached: function (dir, o) { return sees(dir || "/") ? shown(fs.cached(dir, o)) : []; },
      has: function (p) { return sees(p) && fs.has(p); },
      used: function () { return level ? fs.used() : 0; },
      capacity: function () { return level ? fs.capacity() : 0; },
      unused: function (dir, name) { return fs.unused(dir, name); },
      clean: function (name) { return fs.clean(name); }
    };
  }
  return { grants: grants, view: view };
})();
/* os.sound: the system's own sounds by name, and sounds an app makes itself, on the "Programs" channel of the Mixer.
   The engine (the Sound Manager) has buffer(samples, rate, channels) and voice(buffer, {loop, gain, rate}, ended). */
window.GZYSERVICE = window.GZYSERVICE || {};
window.GZYSERVICE.sound = function (engine) {
  var BYTES = 4 * 1024 * 1024, VOICES = 8, owners = new WeakMap(), fail = window.GZYFAIL;
  function of(owner) { var o = owners.get(owner); if (!o) owners.set(owner, o = { bytes: 0, voices: [] }); return o; }
  function within(v, low, high, otherwise) { return typeof v === "number" && isFinite(v) ? Math.max(low, Math.min(high, v)) : otherwise; }
  function end(mine, voice) { var i = mine.voices.indexOf(voice); if (i >= 0) mine.voices.splice(i, 1); }
  /* {samples: numbers -1..1, interleaved by channel, rate, channels: 1 | 2} -> Sound */
  function load(owner, what) {
    return new Promise(function (ok) {
      if (!engine.works) throw fail("unavailable", "There is no sound here.");
      var samples = what && what.samples, rate = what && what.rate, channels = (what && what.channels) || 1;
      if (!samples || !samples.length || (channels !== 1 && channels !== 2) || samples.length % channels || !(rate >= 3000 && rate <= 96000))
        throw fail("invalid", "That is not a sound.");
      var mine = of(owner), bytes = samples.length * 4;
      if (mine.bytes + bytes > BYTES) throw fail("full", "There is no room for more sounds.");
      var buffer = engine.buffer(samples, rate, channels), freed = false;
      mine.bytes += bytes;
      ok({
        duration: samples.length / channels / rate * 1000,                                   /* ms */
        play: function (o) {
          if (freed) return { stop: function () {} };
          if (mine.voices.length >= VOICES) mine.voices.shift().stop();                      /* the oldest gives way */
          var voice = null;
          voice = engine.voice(buffer, { loop: !!(o && o.loop), gain: within(o && o.gain, 0, 1, 1), rate: within(o && o.rate, .25, 4, 1) }, function () { end(mine, voice); });
          mine.voices.push(voice);
          return { stop: function () { end(mine, voice); voice.stop(); } };
        },
        free: function () { if (!freed) { freed = true; mine.bytes -= bytes; } }
      });
    });
  }
  return {
    works: engine.works, play: engine.play, load: load,
    /* a window is closed: it falls silent */
    stop: function (owner) { var o = owners.get(owner); if (o) o.voices.splice(0).forEach(function (v) { v.stop(); }); }
  };
};
/* os.speech: the computer's voices, as plain data. */
window.GZYSERVICE = window.GZYSERVICE || {};
window.GZYSERVICE.speech = function (synth, muted) {
  function all() { return synth ? synth.getVoices() : []; }
  function hush() { if (synth) synth.cancel(); }
  return {
    available: !!synth,
    voices: function () { return all().map(function (v) { return { id: v.voiceURI, name: v.name, lang: v.lang }; }); },
    hush: hush,
    /* {lang, voice (an id), rate}; resolves when it has been said, or at once when there is nothing to say it with */
    say: function (text, o) {
      o = o || {};
      return new Promise(function (ok) {
        if (!synth || muted()) return ok();
        synth.cancel();
        var u = new SpeechSynthesisUtterance(text), voice = all().filter(function (v) { return v.voiceURI === o.voice; })[0];
        u.lang = o.lang || "en-US"; if (voice) u.voice = voice; u.rate = o.rate || 1;
        u.onend = u.onerror = function () { ok(); };
        synth.speak(u);
      });
    }
  };
};
/* Files between the visitor's computer and the disk: what is dropped on gzyOS is written to a folder. Nothing is
   sent anywhere; the disk is this browser's. */
window.GZYSERVICE = window.GZYSERVICE || {};
window.GZYSERVICE.transfer = function (fs) {
  /* files: the browser's File objects (name, size, arrayBuffer()) -> the paths they got; never replaces one */
  function receive(files, dir) {
    var got = [];
    return Array.from(files).reduce(function (before, file) {
      return before.then(function () {
        if (file.size > fs.capacity() - fs.used()) throw window.GZYFAIL("full", "The disk is full.");
        return file.arrayBuffer().then(function (buffer) {
          var path = fs.unused(dir, fs.clean(file.name) || "untitled");
          return fs.writeBytes(path, new Uint8Array(buffer), { overwrite: false }).then(function () { got.push(path); });
        });
      });
    }, fs.ready).then(function () { return got; });
  }
  return { receive: receive };
};
