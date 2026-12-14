/* gzyOS: a little desktop drawn on a canvas and shown through crt.js. This file puts the machine together: the
   screen, the managers of the toolbox, the disks, what an app gets of the system, and power on and off.

   S, the shared state: W, H, tall, look, c (colours), hits, mouse, sel, z, touch, drag, modal, and the managers
   (draw, kit, controls, wm, menus, dialogs, files, finder, sound, io, fs). */
window.GZYOS = (function () {
  var TUNE = { curve: .045, scan: .375, mask: .273, conv: .94, bloom: .13, focus: .58, noise: .035, vig: .192, persist: .42 };
  var running = null, DEFAULTS = {};
  for (var k in TUNE) DEFAULTS[k] = TUNE[k];

  function start(opt) {
    if (running) return;
    var data = window.GZYDATA, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    var tall = innerWidth < innerHeight, W = tall ? 288 : 512, H = tall ? 512 : 342;
    var root = el("div", "position:fixed;inset:0;z-index:100000;background:#000;touch-action:none;user-select:none");
    var screen = el("canvas", "position:absolute;cursor:none;touch-action:none"); root.appendChild(screen);
    var leave = el("button", "position:absolute;right:10px;bottom:8px;background:none;border:0;color:#667079;font:13px monospace;cursor:pointer;z-index:2");
    leave.textContent = "leave (esc)"; root.appendChild(leave); document.body.appendChild(root);
    var frame = document.createElement("canvas"), tube = document.createElement("canvas");
    frame.width = tube.width = W; frame.height = tube.height = H;
    var g = frame.getContext("2d", { willReadFrequently: true }), pg = tube.getContext("2d", { willReadFrequently: true });     /* small: kept by the processor */
    g.imageSmoothingEnabled = false;            /* enlarged letters stay hard-edged pixels */
    var crt = window.GZYCRT(screen, tube);
    if (!crt) { root.remove(); alert("gzyOS needs WebGL."); return; }

    /* ---------- the machine and its managers ---------- */
    var clock = window.GZYCLOCK(function () { return performance.now(); });          /* the machine's only time */
    var cfg = data.config;                                        /* the setup this was built with */
    var S = { config: cfg, names: { floppy: cfg.name, hd: cfg.disk }, W: W, H: H, tall: tall, calm: calm, base: opt.base, g: g, look: cfg.theme === "1991" ? "seven" : "gzy", hits: [], mouse: { x: -20, y: -20 }, sel: null, z: 0, touch: false, drag: null, modal: null,
              capacity: 20 * 1024 * 1024, loading: 0, clock: clock };                                  /* a 20 MB hard disk */
    S.kit = window.GZYKIT(g, root, clock);
    S.draw = window.GZYDRAW(S); S.c = S.draw.THEMES.gzy;
    var box = S.draw.box, text = S.draw.text;
    var sound = S.sound = window.GZYSOUND(opt.audio, window.GZYSOUNDS), ac = opt.audio;
    var floppy = window.GZYDRIVES.floppy({ clock: clock, context: ac, play: sound.play, fade: sound.fade }), hard = window.GZYHDD(ac, sound.disk, clock);             /* into its own channel */
    var io = S.io = window.GZYDRIVES({ floppy: floppy, hard: hard });
    S.controls = window.GZYCONTROLS(S);
    var wm = S.wm = window.GZYWINDOWS(S);
    var dialogs = S.dialogs = window.GZYDIALOGS(S);
    var files = window.GZYSTANDARDFILE(S);
    var speech = window.GZYSERVICE.speech(window.speechSynthesis, sound.muted), dialog = window.GZYSERVICE.dialog(dialogs, files);
    var finder = S.finder = window.GZYFINDER(S);

    /* ---------- the disks: a drive is heard when a file is read or written; which one, the path says ---------- */
    var rom = {};
    function burn(name, textOf) { rom[finder.SYSTEM + "/" + name] = { size: textOf.length, load: function () { return textOf; } }; }
    burn("Read Me.txt", "This is the system disk. It is locked.\n\nControl Panels change the screen, the sound and the desktop.\n\nYour own things go on " + S.names.hd + ". Drag a file there to copy it.");
    var fs = S.fs = window.GZYFS.mount(opt.storage || window.GZYFS.indexed(), function (kind, path, size) {
      return new Promise(function (ok) { io.push({ op: kind, path: path, size: size, done: ok }); });
    }, { capacity: S.capacity, rom: rom, readOnly: cfg.disk_access === "read-only" });
    finder.setup(data, window.GZYAPPS);
    finder.recall();
    fs.watch(finder.follow);
    /* The setup's files are put on the disk once: a new one arrives, a deleted one stays deleted, and one that the
       visitor has not touched follows the setup when it changes. What was put there is remembered by a checksum. */
    var seeded = "/system/seeded/" + cfg.id + ".json";
    function sum(text) { var h = 5381; for (var i = 0; i < text.length; i++) h = (h * 33 ^ text.charCodeAt(i)) >>> 0; return h; }
    fs.read(seeded).then(JSON.parse).catch(function () { return {}; }).then(function (record) {
      var had = record && typeof record === "object" && !Array.isArray(record) ? record : {}, now = {}, changed = false;
      return Object.keys(data.files).reduce(function (before, path) {
        var text = data.files[path], mark = text === null ? 0 : sum(text);
        now[path] = mark;
        if (had[path] === mark) return before;
        changed = true;
        return before.then(function () {
          if (text === null) return fs.mkdir(path.slice(0, -1));
          if (!(path in had)) return fs.write(path, text, { overwrite: false, quiet: true });
          return fs.read(path, { quiet: true }).then(function (mine) { if (sum(mine) === had[path]) return fs.write(path, text, { quiet: true }); });
        }).catch(function () {});
      }, Promise.resolve()).then(function () { if (changed) return fs.write(seeded, JSON.stringify(now)); });
    }).catch(function () {});
    /* ---------- settings (the Control Panels) ---------- */
    var settings = { desk: cfg.pattern || 0, crt: {}, dbl: 500, keyclick: false }, saving = null;
    function apply() {
      for (var k in DEFAULTS) TUNE[k] = typeof settings.crt[k] === "number" ? settings.crt[k] : DEFAULTS[k];
      S.doubleClick = settings.dbl; S.keyClick = settings.keyclick;
    }
    function keepSettings() { apply(); clearTimeout(saving); saving = setTimeout(function () { fs.write("/system/settings.json", JSON.stringify(settings)).catch(function () {}); }, 300); }
    fs.read("/system/settings.json").then(function (t) { var o = JSON.parse(t); for (var k in settings) if (typeof o[k] === typeof settings[k]) settings[k] = o[k]; apply(); }).catch(function () {});
    apply();
    var control = {
      get: function () { var crt = {}; for (var k in DEFAULTS) crt[k] = TUNE[k]; return { desk: settings.desk, crt: crt, dbl: settings.dbl, keyclick: settings.keyclick }; },
      patterns: function () { return S.draw.PATTERNS.map(function (p) { return p[0]; }); },
      set: function (k, v) { settings[k] = v; keepSettings(); },
      crt: function (k, v) { settings.crt[k] = v; keepSettings(); },
      reset: function () { settings.crt = {}; keepSettings(); },
      /* the Mixer */
      channels: sound.channels, channel: sound.channel, meters: sound.meters, speaker: sound.speaker
    };

    /* ---------- what one app gets of the system: services/os.js, by what it asks for ---------- */
    function hush() { speech.hush(); }
    var apps_sound = S.programs = window.GZYSERVICE.sound({ works: !!ac, play: function (n) { sound.play(n); }, buffer: sound.buffer, voice: sound.voice });
    var provides = { setup: cfg, clock: clock, fs: fs, dialog: dialog, speech: speech, sound: apps_sound, clipboard: window.GZYSERVICE.clipboard(), kit: S.kit,
                    print: function (title, body) { return S.print(title, body); }, control: control,
                    windows: { open: function (app, path) { wm.openDocument(app, path, true); }, all: function (app) { return wm.windowsOf(app).filter(function (w) { return w.open; }).map(wm.documentOf); } } };
    S.system = function (win) { return window.GZYOSFOR(provides, win); };

    /* ---------- menus ---------- */
    var flat = false;
    /* as on the real thing, switching off is asked about */
    function sure(what, then) { dialogs.confirm("Are you sure you want to " + what + " your computer?", [{ label: "Cancel", cancel: true }, { label: "OK", def: true, fn: then }]); }
    /* printing is the browser's, with the text set as a page */
    S.print = function (title, body) {
      var f = document.createElement("iframe"); f.style.cssText = "position:fixed;width:0;height:0;border:0"; document.body.appendChild(f);
      var d = f.contentDocument; d.title = title;
      var pre = d.createElement("pre"); pre.textContent = body; pre.style.cssText = "font:12pt ui-monospace,monospace;white-space:pre-wrap"; d.body.appendChild(pre);
      return new Promise(function (ok) {
        f.contentWindow.focus(); f.contentWindow.print();
        window.focus();                                             /* the keyboard comes back to gzyOS */
        setTimeout(function () { f.remove(); window.focus(); }, 60000);
        ok();
      });
    };
    /* Edit for text: the field with the cursor, through the browser's own undo and clipboard */
    function editText() {
      var f = S.kit.typing(), off = !f, sel = !f || f.el.selectionStart === f.el.selectionEnd;
      function run(what) { return function () { if (f) { f.focus(); document.execCommand(what); } }; }
      function put(t) { f.focus(); document.execCommand("insertText", false, t); }
      return [["Undo", run("undo"), { off: off, key: "z" }], ["-"], ["Cut", run("cut"), { off: sel, key: "x" }], ["Copy", run("copy"), { off: sel, key: "c" }],
        ["Paste", function () { if (navigator.clipboard) navigator.clipboard.readText().then(put, function () { sound.play("ready"); }); }, { off: off, key: "v" }],
        ["Clear", run("delete"), { off: sel }], ["-"], ["Select All", function () { if (f) { f.focus(); f.el.select(); } }, { off: off, key: "a" }]];
    }
    /* the gzy menu is always there and holds what belongs to the machine; the rest belongs to whoever is in front */
    var gzy = ["gzy", function () {
      return [["About " + cfg.name, function () { wm.open("about"); }], ["-"],
        ["1991 look", function () { S.look = S.look === "gzy" ? "seven" : "gzy"; }, { mark: S.look === "seven" }],
        ["CRT effect", function () { flat = !flat; }, { mark: !flat }],
        ["Sound", function () { sound.mute(!sound.muted()); if (sound.muted()) { floppy.off(); hush(); } }, { mark: !sound.muted() }], ["-"],
        ["Restart", function () { sure("restart", function () { wm.reset(); boot(true); }); }], ["Shut Down", function () { sure("shut down", shutDown); }]];
    }];
    /* an app's menus; Close Window joins its File, and Edit is there unless it brings its own */
    function appMenus(w) {
      var own = (w.inst && w.inst.menus ? w.inst.menus() : []).map(function (m) { return [m[0], m[1]]; });
      var close = ["Close Window", function () { wm.close(wm.top()); }], file = own.filter(function (m) { return m[0] === "File"; })[0];
      if (file) file[1] = file[1].concat([["-"], close]); else own.unshift(["File", [close]]);
      if (!own.some(function (m) { return m[0] === "Edit"; })) own.splice(1, 0, ["Edit", function () { return S.kit.typing() || !(w.inst && w.inst.command) ? editText() : editApp(w.inst); }]);
      return own;
    }
    function editApp(inst) {
      function send(name) { return function () { inst.command(name); }; }
      return [["Undo", send("undo"), { key: "z" }], ["-"], ["Cut", send("cut"), { key: "x" }], ["Copy", send("copy"), { key: "c" }],
        ["Paste", send("paste"), { key: "v" }], ["Clear", send("clear")], ["-"], ["Select All", send("selectAll"), { key: "a" }]];
    }
    var finderMenus = [
      ["File", function () { return finder.menu(); }],
      ["Edit", function () { return S.kit.typing() ? editText() : finder.editMenu(); }],
      ["View", function () { return finder.viewMenu(); }],
      ["Label", finder.labelMenu],
      ["Special", function () {
        var w = wm.top();
        return [[w && w.dir ? "Clean Up Window" : "Clean Up Desktop", function () { if (w && w.dir) wm.place(w); else { wm.placeAll(); finder.deskHome(); } }],
          ["Empty Trash", finder.emptyTrash, { off: finder.trashEmpty() }], ["-"], ["Eject", function () {}, { off: true }], ["Erase Disk", function () {}, { off: true }], ["-"],
          ["Restart", function () { sure("restart", function () { wm.reset(); boot(true); }); }], ["Shut Down", function () { sure("shut down", shutDown); }]];
      }]
    ];
    var menus = S.menus = window.GZYMENUS(S, function () { var w = wm.top(); return [gzy].concat(w && w.app ? appMenus(w) : finderMenus); });

    /* ---------- drawing ---------- */
    function desktopBackground(dot) {                                     /* dot: the start-up checker */
      if (dot) box(0, 0, W, H, S.c.desk);
      if (dot) S.draw.dots(0, 0, W, H, dot); else S.draw.pattern(0, 0, W, H, settings.desk);
    }
    function drawDesktop() {
      desktopBackground();
      finder.drawIcons();
      wm.draw();
      var drag = S.drag, m = S.mouse;                              /* what is dragged shows as an outline */
      if (drag && drag.grow && drag.nw) S.draw.outline(drag.grow.x, drag.grow.y, drag.nw, drag.nh);
      if (drag && drag.window) S.draw.outline(drag.x, drag.y, drag.window.w, drag.window.h);
      if (drag && (drag.icon || drag.file) && drag.moved) S.draw.outline(m.x - 16, m.y - 16, 32, 32);
      wm.drawZooms();
      /* full screen has no menu bar; {menus: true} brings it while the pointer is at the top edge or a menu is down */
        var full = wm.top() && wm.top().full;
        if (!full || S.modal || (full === "menus" && (menus.isOpen() || (S.mouse.y >= 0 && S.mouse.y < 16)))) menus.draw();
    }
    var CURSORS = {                                     /* [art, hot spot x, y]: # black, o white */
      arrow: [["#", "##", "#o#", "#oo#", "#ooo#", "#oooo#", "#ooooo#", "#oooooo#", "#ooo####", "#o#o#", "##.#o#", "....#o#", ".....##"], 0, 0],
      watch: [["#########", "#ooooooo#", ".#ooooo#", "..#ooo#", "...#o#", "....#", "...#o#", "..#.o.#", ".#..o..#", "#.ooooo.#", "#########"], 0, 0],
      ibeam: [["##.##", "..#", "..#", "..#", "..#", "..#", "..#", "..#", "..#", "..#", "##.##"], 2, 5],
      cross: [["....#", "....#", "....#", "....#", "####.####", "....#", "....#", "....#", "....#"], 4, 4],
      hand: [["....##", "...#oo#", "...#oo#", "...#oo###", ".###oo#oo##", "#oo#oooooo#", "#ooooooooo#", ".#oooooooo#", "..#ooooooo#", "..#oooooo#", "...########"], 4, 0]
    };
    function drawCursor() {
      var c = CURSORS[io.job || S.loading ? "watch" : S.cursor || "arrow"]; if (!c) return;          /* "none" */
      var x = Math.round(S.mouse.x) - c[1], y = Math.round(S.mouse.y) - c[2];
      function dots(colour, size, shift, which) { g.fillStyle = colour;
        c[0].forEach(function (row, j) { for (var i = 0; i < row.length; i++) if (which(row[i])) g.fillRect(x + i - shift, y + j - shift, size, size); }); }
      /* the cross and the I-beam are thin lines: light on a dark ground and dark on a light one, whatever is under
         them now, with a thin edge of the other shade for patterned ground */
      if (c === CURSORS.cross || c === CURSORS.ibeam) {
        var under = g.getImageData(x - 1, y - 1, c[0].reduce(function (w, row) { return Math.max(w, row.length); }, 0) + 2, c[0].length + 2).data, light = 0;
        for (var p = 0; p < under.length; p += 4) light += under[p] * .3 + under[p + 1] * .6 + under[p + 2] * .1;
        var dark = light / (under.length / 4) < 128;
        dots(dark ? "#000" : "#fff", 3, 1, function (d) { return d === "#"; });
        dots(dark ? "#fff" : "#000", 1, 0, function (d) { return d === "#"; });
        return;
      }
      dots("#000", 1, 0, function (d) { return d === "#"; });
      dots("#fff", 1, 0, function (d) { return d === "o"; });
    }

    /* ---------- power: boot, shut down, leave ---------- */
    var state = "desk", since = 0, fired = {}, booted = { face: false, welcome: false, icons: 0 };
    var born = clock.now(), powered = opt.boot ? born : born - 5000;
    function once(key, ms, fn, t) { if (t >= ms && !fired[key]) { fired[key] = 1; fn(); } }
    function read(track, tracks, done) { io.push({ volume: "floppy", op: "read", path: "/floppy/system", track: track, tracks: tracks, done: done }); }
    /* from cold, as on the colour Macs: the switch, the chime while the tube is still dark, the checker pattern fading in,
       and only then the first read. A restart (warm) keeps the tube on. Times in ms; WARM follows power.wav. */
    var WARM = 1500, FADE = 2600, CHIME = 700, READ = 3800;
    function boot(warm) {
      io.clear(); floppy.off(); finder.showDesk(0); booted = { face: false, welcome: false, icons: 0 }; state = "boot"; since = clock.now(); fired = {}; menus.close();
      if (warm) fired.power = 1; else powered = since + WARM;
    }
    var wanted = opt.open || null;
    function toDesk() {
      powered = Math.min(powered, clock.now() - 5000);                   /* a skipped boot: the tube is warm */
      io.clear(); state = "desk"; S.sel = null; finder.showDesk();
      cfg.open.forEach(function (id) { wm.open(id); });
      if (wanted) { wm.open(wanted); wanted = null; }                    /* the app of the disk that was put in */
    }
    function drawBoot(t) {
      desktopBackground(S.look === "gzy" ? "#5d6d78" : null);                 /* the start-up checker: plainly visible */
      once("power", 0, function () { sound.play("power"); hard.channels(!sound.muted()); hard.on(); }, t);           /* the disk spins up */
      once("chime", CHIME, function () { sound.play("chime"); }, t);
      once("read", READ, function () {
        read(0, 1, function () { booted.face = true; });                       /* the boot blocks */
        read(3, 5, function () { booted.welcome = true; });                    /* the system */
        data.projects.forEach(function (p, i) { read(16 + i * 9, 1, function () { booted.icons = i + 1; }); });
        io.push({ volume: "hard", op: "mount", path: "/", size: 0 });          /* the hard disk */
        read(0, 1, toDesk);                                                   /* the desktop */
      }, t);
      io.run(clock.now(), calm);
      if (state !== "boot") return;
      if (booted.welcome) {
        var bx = Math.round(W / 2 - 96), by = Math.round(H / 2 - 30);          /* the same type as the rest of the system */
        box(bx, by, 192, 52, S.c.paper, S.c.ink); box(bx - 3, by - 3, 198, 58, null, S.c.ink);
        S.draw.icon("face", bx + 16, by + 10, 2, S.c.paper);
        text("Welcome to gzyOS.", bx + 66, by + 21, S.c.ink);
        data.projects.slice(0, booted.icons).forEach(function (p, i) { S.draw.icon(p.icon, 12 + i * 40, H - 42, 2, S.c.paper); });
      } else if (booted.face) S.draw.icon("face", W / 2 - 32, H / 2 - 32, 4, S.c.paper);
      else if (t > WARM) { S.mouse.x = 16; S.mouse.y = 16; drawCursor(); }
    }
    function shutDown() {
      io.clear(); floppy.off(); hard.off(); state = "off"; menus.close(); sound.play("disk-eject");
      since = clock.now() + (calm ? 0 : 600);
    }
    function quit() {
      if (!running) return; running = null; wm.flush(); hush(); events.remove(); removeEventListener("pagehide", wm.flush); hard.off(true); io.clear(); floppy.off(); if (bed) bed.stop(); cancelAnimationFrame(raf);
      wm.stopVideos();
      removeEventListener("resize", resized); removeEventListener("keydown", awake); root.remove();
      removeEventListener("blur", away); removeEventListener("focus", back); document.removeEventListener("visibilitychange", visibility);
      if (ac) setTimeout(function () { ac.close(); }, 2500);             /* the disk runs out first */
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
      if (opt.exit) opt.exit();
    }

    /* ---------- the loop ---------- */
    var raf, bed = null;
    /* the running machine: one steady background loop, and a hard disk that spins all the time */
    function machine() {
      hard.channels(!sound.muted()); if (state === "desk") hard.on(true);
      if (sound.muted() || state === "off") { if (bed) { bed.stop(); bed = null; } return; }
      if (!bed) bed = sound.play("ambience", true);
    }
    function size() {
      var k = Math.min(innerWidth / W, innerHeight / H), dpr = Math.min(devicePixelRatio || 1, 2), w = Math.floor(W * k), h = Math.floor(H * k);
      screen.style.width = w + "px"; screen.style.height = h + "px";
      screen.style.left = (innerWidth - w) / 2 + "px"; screen.style.top = (innerHeight - h) / 2 + "px";
      screen.width = Math.round(w * dpr); screen.height = Math.round(h * dpr);
    }
    /* A resized window: the picture is scaled to it at once, as ever. Two seconds after the last change the tube
       degausses, and if the window has turned from tall to wide (or back) the machine takes its other screen size at the
       worst of the wobble, which hides the jump. Reduced motion: the new size without the show. */
    var SETTLE = 2000, RISE = 90, GAUSS = 1300, resizedAt = 0, gaussAt = 0, swapped = true;
    function turned() { return (innerWidth < innerHeight) !== tall; }
    function resized() {
      var was = parseFloat(screen.style.width);
      size();
      if (resizedAt || turned() || Math.abs(parseFloat(screen.style.width) - was) >= 24) resizedAt = clock.now();
    }
    function relayout() {
      if (!turned()) return;
      tall = !tall; W = S.W = tall ? 288 : 512; H = S.H = tall ? 512 : 342; S.tall = tall;
      frame.width = tube.width = W; frame.height = tube.height = H; g.imageSmoothingEnabled = false;
      across = Math.ceil(W / TILE); down = Math.ceil(H / TILE); dirty = new Uint8Array(across * down); before = null;
      menus.close(); S.drag = null; wm.relayout(); finder.relayout();
      size();
    }
    /* how strongly the tube is degaussing right now (0..1) */
    function degauss(now) {
      if (resizedAt && now - resizedAt >= SETTLE) {
        resizedAt = 0;
        if (calm || flat) relayout(); else { gaussAt = now; swapped = false; sound.play("degauss"); }
      }
      if (!gaussAt) return 0;
      var t = now - gaussAt;
      if (!swapped && t >= RISE) { swapped = true; relayout(); }
      if (t >= GAUSS) { gaussAt = 0; return 0; }
      return Math.min(1, t / RISE) * Math.exp(-Math.max(0, t - RISE) / 420) * (1 - t / GAUSS);
    }
    /* The browser stops drawing a window that is not in front, but not its sound: a motor or a head loop would
       run on for ever. So the whole machine halts, sound included, and carries on where it was. */
    var halted = false;
    function away() { if (halted) return; halted = true; clock.halt(); cancelAnimationFrame(raf); hush(); if (ac) ac.suspend(); }
    function back() {
      if (!halted || document.hidden) return;
      halted = false; clock.resume();
      if (ac) ac.resume(); raf = requestAnimationFrame(loop);
    }
    function visibility() { if (document.hidden) away(); else back(); }
    /* ---------- saving energy ---------- */
    /* Full speed while something moves or someone is at it; otherwise 30 pictures a second (the noise still lives), and
       15 after a minute without anybody. The drives are served every time: their timing is heard. */
    var drawn = 0, lastInput = clock.now(), before = null;
    function awake() { lastInput = clock.now(); }
    ["pointermove", "pointerdown", "pointerup", "wheel", "keydown", "keyup"].forEach(function (n) { root.addEventListener(n, awake); });
    addEventListener("keydown", awake);
    /* What differs from the last picture, in tiles of 32 pixels; a change counts for SPILL pixels around it, as far as
       the glow and the beam carry it. null: nothing; true: so much that everything is redone; else a list of boxes. */
    var TILE = 32, SPILL = 8, across = Math.ceil(W / TILE), down = Math.ceil(H / TILE), dirty = new Uint8Array(across * down);
    function moved() {
      var now = new Uint32Array(pg.getImageData(0, 0, W, H).data.buffer), was = before; before = now;
      if (!was) return true;
      dirty.fill(0);
      var count = 0;
      function mark(x, y) { var i = Math.floor(Math.max(0, Math.min(W - 1, x)) / TILE) + across * Math.floor(Math.max(0, Math.min(H - 1, y)) / TILE); if (!dirty[i]) { dirty[i] = 1; count++; } }
      for (var y = 0, i = 0; y < H; y++) for (var x = 0; x < W; x++, i++) if (now[i] !== was[i]) { mark(x - SPILL, y - SPILL); mark(x + SPILL, y - SPILL); mark(x - SPILL, y + SPILL); mark(x + SPILL, y + SPILL); }
      if (!count) return null;
      if (count > dirty.length / 2) return true;
      var boxes = [];
      for (var r = 0; r < down; r++) for (var col = 0; col < across; col++) if (dirty[r * across + col]) {          /* neighbours in a row become one */
        var end = col; while (end + 1 < across && dirty[r * across + end + 1]) end++;
        boxes.push([col * TILE, r * TILE, Math.min(W, (end + 1) * TILE) - col * TILE, Math.min(H, (r + 1) * TILE) - r * TILE]); col = end;
      }
      return boxes;
    }
    function loop() {
      if (!running) return;
      var now = clock.now(); clock.tick();
      machine();
      if (state === "desk") io.run(now, calm);
      io.tick(now);
      var idle = now - lastInput, busy = state !== "desk" || io.job || S.drag || idle < 1500 || now - powered < FADE + 200 || gaussAt || (resizedAt && now - resizedAt >= SETTLE);
      if (!busy && !S.wake && now - drawn < (idle > 60000 ? 62 : 29)) { raf = requestAnimationFrame(loop); return; }
      drawn = now; S.wake = false;
      var gauss = degauss(now);                 /* first: it may change the screen's size */
      S.hits = []; S.c = S.draw.THEMES[S.look];
      var px = 1, py = 1;
      menus.tick(now);
      if (state === "boot") drawBoot(now - since);
      if (state === "desk") { drawDesktop(); if (S.modal) dialogs.draw(); }
      if (state === "off") {
        var k = Math.max(0, (now - since) / (calm ? 1 : 600));
        if (k > 0 && !fired.off) { fired.off = 1; sound.play("shutdown"); }
        if (k === 0) drawDesktop();
        py = Math.max(.004, 1 - k * 2); px = k < .5 ? 1 : Math.max(0, 1 - (k - .5) * 2);
        if (k >= 1.15) return quit();
      }
      var glow = calm ? 1 : Math.max(0, Math.min(1, (now - powered) / FADE));      /* a cold tube brightens slowly */
      screen.style.filter = glow < 1 ? "brightness(" + glow.toFixed(3) + ")" : "";
      if (state === "desk") drawCursor();
      pg.globalCompositeOperation = "source-over"; pg.globalAlpha = flat ? 1 : 1 - TUNE.persist; pg.fillStyle = "#000"; pg.fillRect(0, 0, W, H);
      pg.globalAlpha = 1; pg.globalCompositeOperation = "lighten"; pg.drawImage(frame, 0, 0);
      var on = flat ? 0 : 1, o = { time: (now - born) / 1000, powerX: px, powerY: py, dpr: screen.width / (parseFloat(screen.style.width) || 1), changed: moved() };
      Object.keys(TUNE).forEach(function (n) { o[n] = TUNE[n] * on; });
      o.gauss = gauss; o.phase = gauss ? (now - gaussAt) * .038 : 0;
      if (calm) o.noise = 0, o.time = 0;
      crt.draw(o);
      raf = requestAnimationFrame(loop);
    }

    /* ---------- input ---------- */
    var events = window.GZYEVENTS(S, {
      screen: screen,
      point: function (e) {
        var r = screen.getBoundingClientRect(), p = crt.warp((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, flat ? 0 : TUNE.curve);
        S.mouse.x = p[0] * W; S.mouse.y = p[1] * H;
      },
      down: function () {                                   /* a click wakes the sound; the boot takes its time */
        back(); if (ac) ac.resume();
        if (state === "boot") return false;
        return state === "desk";
      },
      ready: function () { return state === "desk"; },
      skipBoot: function () { if (state === "boot") toDesk(); },
      eject: shutDown,
      quit: quit
    });
    /* files dropped from the visitor's computer: into the folder they are dropped on; else decks into presentations,
       everything else into documents */
    var transfer = window.GZYSERVICE.transfer(fs);
    function carriesFiles(e) { return Array.prototype.indexOf.call((e.dataTransfer && e.dataTransfer.types) || [], "Files") >= 0; }
    root.addEventListener("dragover", function (e) { if (carriesFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = state === "desk" ? "copy" : "none"; } });
    root.addEventListener("drop", function (e) {
      if (!carriesFiles(e)) return;
      e.preventDefault(); awake(); if (state !== "desk" || S.modal) return;
      var r = screen.getBoundingClientRect(), p = crt.warp((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, flat ? 0 : TUNE.curve), x = p[0] * W, y = p[1] * H;
      var on = S.hits.filter(function (h) { return h.drop !== undefined && x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h; }).pop();
      var decks = Array.prototype.every.call(e.dataTransfer.files, function (f) { return /\.deck$/i.test(f.name); });
      var dir = on && on.drop && on.drop !== "/" && on.drop !== finder.TRASH && on.drop.indexOf(finder.TRASH + "/") && !finder.onFloppy(on.drop) ? on.drop : decks ? "/presentations" : "/documents";
      transfer.receive(e.dataTransfer.files, dir).then(function (paths) {
        if (!paths.length) return;
        finder.openFolder(dir); S.sel = "path:" + paths[paths.length - 1];
      }).catch(function (err) { dialogs.alert(err.message); });
    });
    addEventListener("pagehide", wm.flush); addEventListener("resize", resized); leave.onclick = quit;
    addEventListener("blur", away); addEventListener("focus", back); document.addEventListener("visibilitychange", visibility);

    running = { quit: quit };
    size();
    var direct = location.hash.slice(1);
    born = clock.now(); powered = opt.boot ? born : born - 5000;
    if (opt.boot) boot(); else { toDesk(); if (direct) wm.open(direct); }
    raf = requestAnimationFrame(loop);
  }
  function el(tag, css) { var e = document.createElement(tag); e.style.cssText = css; return e; }
  return { start: start };
})();
