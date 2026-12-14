/* A desk calculator. */
GZYAPP({
  id: "calculator", name: "Calculator", api: 1, size: [132, 186],
  icon: ["..###########", "..#ooooooooo#", "..#o#######o#", "..#o#ooooo#o#", "..#o#######o#", "..#ooooooooo#", "..#o##o##o##o#", "..#o##o##o##o#", "..#ooooooooo#", "..#o##o##o##o#", "..#o##o##o##o#", "..#ooooooooo#", "..###########"],
  start: function () {
    var shown = "0", stored = null, op = null, fresh = true;
    function number() { return parseFloat(shown); }
    function result(v) { shown = isFinite(v) ? String(parseFloat(v.toPrecision(12))) : "Error"; if (shown.length > 16) shown = v.toExponential(8); }
    function compute() { if (op === null) return; var a = stored, b = number(); result(op === "+" ? a + b : op === "-" ? a - b : op === "x" ? a * b : a / b); }
    function press(k) {
      if (k === "C") { shown = "0"; stored = op = null; fresh = true; return; }
      if (shown === "Error") return;
      if (/^[0-9.]$/.test(k)) {
        if (fresh) { shown = "0"; fresh = false; }
        if (k === ".") { if (shown.indexOf(".") < 0) shown += "."; } else if (shown.length < 14) shown = shown === "0" ? k : shown + k;
      } else if (k === "<") { if (!fresh) shown = shown.length > 1 ? shown.slice(0, -1) : "0"; }
      else if (k === "+-") result(-number());
      else if (k === "%") { result(stored !== null && (op === "+" || op === "-") ? stored * number() / 100 : number() / 100); fresh = false; }
      else if (k === "=") { compute(); stored = op = null; fresh = true; }
      else { if (!fresh || op === null) { compute(); stored = number(); } op = k; fresh = true; }
    }
    var KEYS = [["C", "+-", "%", "/"], ["7", "8", "9", "x"], ["4", "5", "6", "-"], ["1", "2", "3", "+"], ["0", ".", "="]];
    return {
      draw: function (ui) {
        ui.box(5, 5, ui.w - 10, 22, ui.c.paper, ui.c.ink);
        ui.text(shown, ui.w - 10 - ui.width(shown), 11, ui.c.ink);
        var cw = (ui.w - 7) / 4, rh = (ui.h - 34) / 5;
        KEYS.forEach(function (row, j) {
          var x = 5;
          row.forEach(function (k) {
            var w = Math.round(cw * (k === "0" ? 2 : 1));
            ui.button(k, x, Math.round(31 + j * rh), w - 3, Math.round(rh) - 3, function () { press(k); }, { on: k === op && fresh });
            x += w;
          });
        });
      },
      key: function (e) {
        if (e.mods.meta || e.mods.ctrl) return false;
        var k = { Enter: "=", Backspace: "<", Delete: "C", c: "C", C: "C", "*": "x", ",": "." }[e.key] || e.key;
        if (!/^([0-9.+\-x\/=%<C])$/.test(k)) return false;
        press(k); return true;
      }
    };
  }
});
/* Cards: a stack of cards, one at a time, on the whole screen if wanted. A stack is a text file: cards are parted by
   a line "---", and the first line of each is its title. */
GZYAPP({
  id: "cards", name: "Cards", api: 1, size: [300, 196], resizable: true, needs: ["fs:read", "clipboard"],
  documents: [{ ext: "cards", kind: "card stack" }],
  icon: ["", "....##########", "....#oooooooo#", "..##########o#", "..#oooooooo#o#", "..#o####ooo#o#", "..#oooooooo#o#", "..#o######o#o#", "..#o####ooo###", "..#oooooooo#", "..##########"],
  start: function (os, win) {
    var SAMPLE = "Cards\nA stack of cards.\nArrow keys turn them, f fills the screen.\n---\nYour own\nWrite a text file, part the cards with a line of three dashes and save it as name.cards.\n---\nหนึ่ง\none\n---\nThe end\nEscape gives the window back.";
    var cards = parse(SAMPLE), at = 0, name = "Cards", full = false;
    function parse(text) {
      var all = text.split(/^---[ \t]*$/m).map(function (c) { var l = c.trim().split("\n"); return { title: l[0] || "", body: l.slice(1).join("\n") }; })
        .filter(function (c) { return c.title || c.body; });
      return all.length ? all : [{ title: "", body: "This stack is empty." }];
    }
    function go(n) { at = Math.max(0, Math.min(cards.length - 1, at + n)); }
    function screen(on) { full = on; win.fullscreen(on); }
    function load(path) {
      return os.fs.read(path).then(function (text) { cards = parse(text); at = 0; name = path.slice(path.lastIndexOf("/") + 1).replace(/\.cards$/, ""); },
        function (e) { return os.dialog.alert(e.message); });
    }
    /* lines no wider than `room`, broken between words, Thai too */
    function wrap(ui, text, room, size) {
      var out = [];
      text.split("\n").forEach(function (para) {
        var line = "";
        os.text.words(para).forEach(function (w) {
          if (line && w.word && ui.width(line + w.text, size) > room) { out.push(line.trim()); line = ""; }
          line += w.text;
        });
        out.push(line.trim());
      });
      return out;
    }
    return {
      title: function () { return name; },
      menus: function () {
        return [["File", [["Open...", function () { os.dialog.open({ ext: "cards" }).then(function (p) { if (p) load(p); }); }, { key: "o" }]]],
          ["View", [["Full Screen", function () { screen(!full); }, { key: "f", mark: full }]]]];
      },
      command: function (what) {
        if (what === "copy") os.clipboard.write({ "text/plain": cards[at].title + "\n" + cards[at].body });
        if (what === "paste") os.clipboard.read().then(function (held) {
          if (typeof held["text/plain"] !== "string") return;
          cards.splice.apply(cards, [at + 1, 0].concat(parse(held["text/plain"]))); go(1);
        });
      },
      open: function (doc) { load(doc.path); },
      draw: function (ui) {
        var c = ui.c, card = cards[at], size = full ? 2 : 1, room = ui.w - 24, y = full ? 40 : 12;
        wrap(ui, card.title, room, size + (full ? 1 : 0)).forEach(function (l) { ui.text(l, Math.round((ui.w - ui.width(l, size + (full ? 1 : 0))) / 2), y, c.ink, size + (full ? 1 : 0)); y += 14 * (size + (full ? 1 : 0)); });
        ui.box(12, y + 2, room, 1, c.quiet); y += 10;
        wrap(ui, card.body, room, size).forEach(function (l) { ui.text(l, 12, y, c.ink, size); y += 14 * size; });
        var count = (at + 1) + " / " + cards.length;
        ui.text(count, Math.round((ui.w - ui.width(count)) / 2), ui.h - 18, c.quiet);
        if (full) {                                                /* the left third goes back, the rest on */
          ui.area(0, 0, Math.round(ui.w / 3), ui.h, function () { go(-1); });
          ui.area(Math.round(ui.w / 3), 0, ui.w - Math.round(ui.w / 3), ui.h, function () { go(1); });
          return;
        }
        ui.button("Back", 8, ui.h - 22, 52, 16, function () { go(-1); }, { disabled: at === 0 });
        ui.button("Next", ui.w - 70, ui.h - 22, 52, 16, function () { go(1); }, { disabled: at === cards.length - 1 });
      },
      key: function (e) {
        if (e.mods.meta || e.mods.ctrl) return false;
        if (e.key === "ArrowRight" || e.key === " ") go(1);
        else if (e.key === "ArrowLeft") go(-1);
        else if (e.key === "f") screen(!full);
        else if (e.key === "Escape" && full) screen(false);
        else return false;
        return true;
      },
      hidden: function () { full = false; }
    };
  }
});
/* Decker (MIT, John Earnest): cards with pictures, text and scripts. Its engine runs unchanged in apps/decker/;
   only this manifest is loaded with the system, the rest when it is first opened. */
GZYAPP({
  id: "decker", name: "Decker", api: 1, size: [386, 274], load: "decker.js", needs: ["fs", "clipboard"],
  documents: [{ ext: "deck", kind: "deck" }],
  icon: ["", "....##########", "....#oooooooo#", "..##########o#", "..#oooooooo#o#", "..#o##o##oo#o#", "..#oooooooo#o#", "..#o######o#o#", "..#oooooooo###", "..#oooooooo#", "..##########"]
});
/* Note Pad, a small pad of eight pages: write on one, turn it by the folded corner. It keeps itself. */
GZYAPP({
  id: "notepad", name: "Note Pad", api: 1, size: [196, 236], needs: ["fs"],
  icon: ["..##########", "..#oooooooo#", "..#o######o#", "..#oooooooo#", "..#o######o#", "..#oooooooo#", "..#o####ooo#", "..#oooooooo#", "..#oooooooo#", "..#ooooo####", "..#oooo#o#", "..#oooo##", "..######"],
  start: function (os) {
    var PAGES = 8, pages = [], at = 0, white = { paper: "#f4f4f4", ink: "#000000", quiet: "#f4f4f4" }, touched = false;
    for (var i = 0; i < PAGES; i++) pages.push("");
    var page = os.field({ label: "note pad page", change: function (v) { pages[at] = v; touched = true; keep(); } });
    function keep() { os.prefs.set("pages", { pages: pages, at: at }); }
    function show() { page.value = pages[at]; page.select(0); }
    function turn(by) { at = (at + by + PAGES) % PAGES; show(); keep(); os.sound.play("click"); page.focus(); }
    os.prefs.get("pages").then(function (o) {
      if (!o || touched) return;
      pages = pages.map(function (p, i) { return typeof o.pages[i] === "string" ? o.pages[i] : ""; }); at = o.at % PAGES || 0; show();
    });
    return {
      menus: function () {
        return [["File", [["Save Page As...", function () {
          os.dialog.save({ prompt: "Save this page as:", name: "page " + (at + 1), ext: "txt" }).then(function (path) {
            if (path) return os.fs.write(path, pages[at]);
          }).catch(function (e) { os.dialog.alert(e.message); });
        }]]]];
      },
      draw: function (ui) {
        var w = ui.w, h = ui.h, F = 20;
        ui.box(0, 0, w, h, white.paper);
        ui.field(page, 3, 2, w - 6, h - F - 4, { colors: white, frame: false });
        ui.box(F, h - F, w - F, 1, "#000");
        for (var i = 0; i < F; i++) {                       /* the folded corner: the page before lies under it */
          ui.box(0, h - F + i, i, 1, "#8a8a8a"); ui.box(i, h - F + i, 1, 1, "#000");
          ui.box(i + 1, h - F + i, F - i - 1, 1, white.paper);
        }
        ui.box(F, h - F, 1, F, "#000"); ui.box(0, h - F, F, 1, "#000");
        var n = String(at + 1); ui.text(n, Math.round((w - ui.width(n)) / 2), h - 14, "#000");
        ui.area(0, h - F, F, F, function () { turn(-1); });
        ui.area(F, h - F, w - F, F, function () { turn(1); });
      },
      shown: function () { page.focus(); }
    };
  }
});
/* The Control Panels of the System Folder. `place` keeps them out of the apps folder. */
GZYAPP({
  id: "screen", api: 1, name: "Screen", size: [260, 214], place: "panel", white: true,
  icon: ["", "###############", "#ooooooooooooo#", "#o###########o#", "#o#ooooooooo#o#", "#o#ooooooooo#o#", "#o#ooooooooo#o#", "#o###########o#", "#ooooooooooooo#", "###############", "....#######"],
  start: function (os) {
    var KNOBS = [["curve", "Curve", .12], ["scan", "Scan lines", 1], ["mask", "Mask", .6], ["conv", "Colour fringe", 2], ["bloom", "Glow", .5], ["focus", "Focus", 1], ["noise", "Noise", .15], ["vig", "Dark corners", .6], ["persist", "Afterglow", .85]];
    return {
      draw: function (ui) {
        var now = os.system.get().crt;
        KNOBS.forEach(function (k, i) {
          var y = 8 + i * 19;
          ui.text(k[1], 8, y + 2, ui.c.ink);
          ui.slider(96, y, ui.w - 106, now[k[0]] / k[2], function (share) { os.system.crt(k[0], Math.round(share * k[2] * 1000) / 1000); });
        });
        ui.button("As it was", 8, ui.h - 22, 74, 16, function () { os.system.reset(); });
      }
    };
  }
});
GZYAPP({
  id: "speaker", api: 1, name: "Mixer", size: [284, 232], place: "panel", white: true,
  icon: ["", ".......#", "......##...#", ".....#o#....#", "####oo#..#..#", "#ooooo#...#.#", "#ooooo#...#.#", "#ooooo#...#.#", "####oo#..#..#", ".....#o#....#", "......##...#", ".......#"],
  start: function (os) {
    var FLOOR = -66, HIGH = 144, held = {};
    return {
      draw: function (ui) {
        var c = ui.c, now = ui.now, channels = os.system.channels(), w = Math.floor((ui.w - 8) / channels.length), levels = os.system.meters();
        channels.forEach(function (channel, i) {
          var x = 4 + i * w, top = 24, m = levels[i], h = held[channel.id] || (held[channel.id] = { rms: FLOOR, peak: FLOOR, t: 0 });
          ui.text(channel.label, x + Math.round((w - ui.width(channel.label)) / 2), 8, c.ink);
          h.rms = Math.max(m.rms, h.rms - 1.2); if (m.peak > h.peak || now - h.t > 1500) { h.peak = m.peak; h.t = now; }   /* a needle falls slowly */
          var up = function (db) { return Math.round(Math.max(0, Math.min(1, (db - FLOOR) / -FLOOR)) * HIGH); };
          for (var s = 0; s < HIGH; s += 5) {
            var on = s < up(h.rms), db = FLOOR - s / HIGH * FLOOR;
            ui.box(x + 12, top + HIGH - s - 4, 12, 4, on ? (db > -6 ? c.bad : db > -18 ? c.accent : c.ink) : "#d4d4d4");
          }
          if (h.peak > FLOOR) ui.box(x + 10, top + HIGH - up(h.peak), 16, 2, c.ink);
          ui.fader(x + w - 22, top, HIGH, channel.value / 1.5, function (share) { os.system.channel(channel.id, Math.round(share * 30) / 20); });
          var pc = Math.round(channel.value * 100) + "%";
          ui.text(pc, x + Math.round((w - ui.width(pc)) / 2), top + HIGH + 6, c.quiet);
        });
        ui.check("Small speaker", 10, ui.h - 22, os.system.speaker(), function () { os.system.speaker(!os.system.speaker()); });
        ui.button("Defaults", ui.w - 84, ui.h - 24, 72, 16, function () {
          os.system.speaker(true); os.system.channels().forEach(function (channel) { os.system.channel(channel.id, 1); }); });
      }
    };
  }
});
/* As Apple's Desktop Patterns of System 7.5 behaves: one pattern large, a slider to go through them, and only the
   button puts it on the desktop. */
GZYAPP({
  id: "pattern", api: 1, name: "Desktop Patterns", size: [228, 190], place: "panel", white: true,
  icon: ["###############", "#o#o#o#o#o#o#o#", "##o#o#o#o#o#o##", "#o#o#o#o#o#o#o#", "##o#o#o#o#o#o##", "#o#o#o#o#o#o#o#", "##o#o#o#o#o#o##", "#o#o#o#o#o#o#o#", "###############"],
  start: function (os) {
    var shown = null;
    return {
      draw: function (ui) {
        var names = os.system.patterns(), now = os.system.get().desk;
        if (shown === null) shown = now;
        ui.pattern(8, 8, ui.w - 16, 96, shown);
        ui.slider(8, 112, ui.w - 16, shown / (names.length - 1), function (share) { shown = Math.round(share * (names.length - 1)); });
        var label = names[shown] + (shown === now ? " (on the desktop)" : "");
        ui.text(label, Math.round((ui.w - ui.width(label)) / 2), 130, ui.c.ink);
        ui.button("Set Desktop Pattern", Math.round(ui.w / 2) - 68, 148, 136, 17, function () { os.system.set("desk", shown); }, { def: true });
      }
    };
  }
});
GZYAPP({
  id: "mouse", api: 1, name: "Mouse", size: [228, 130], place: "panel", white: true,
  icon: ["......#", "......#", "...#######", "..#ooo#ooo#", "..#ooo#ooo#", "..#########", "..#ooooooo#", "..#ooooooo#", "..#ooooooo#", "..#ooooooo#", "...#ooooo#", "....#####"],
  start: function (os) {
    var last = 0, lit = false;
    return {
      draw: function (ui) {
        var now = os.system.get().dbl;
        ui.group("Double-click speed", 6, 6, 124, 66);
        [["Slow", 900], ["Medium", 500], ["Fast", 300]].forEach(function (s, i) { ui.radio(s[0], 16, 22 + i * 15, now === s[1], function () { os.system.set("dbl", s[1]); }); });
        ui.group("Try it", 140, 6, 82, 66);
        ui.box(165, 26, 32, 32, lit ? ui.c.ink : ui.c.paper, ui.c.ink);
        ui.area(165, 26, 32, 32, function () { var t = ui.now; if (t - last < os.system.get().dbl) { lit = !lit; last = 0; } else last = t; });
        ui.text("The pointer's speed is your", 8, 82, ui.c.quiet); ui.text("computer's own.", 8, 94, ui.c.quiet);
      }
    };
  }
});
GZYAPP({
  id: "keyboard", api: 1, name: "Keyboard", size: [228, 116], place: "panel", white: true,
  icon: ["", "", "", "###############", "#ooooooooooooo#", "#o#o#o#o#o#o#o#", "#ooooooooooooo#", "#oo#o#o#o#o#oo#", "#ooooooooooooo#", "#ooo#######ooo#", "#ooooooooooooo#", "###############"],
  start: function (os) {
    var field = os.field({ single: true, label: "try the keys" });
    return {
      draw: function (ui) {
        var on = os.system.get().keyclick;
        ui.check("Key click sound", 8, 10, on, function () { os.system.set("keyclick", !on); field.focus(); });
        ui.text("Type here to try it:", 8, 32, ui.c.ink);
        ui.field(field, 8, 46, ui.w - 16, 22);
        ui.text("Key repeat is your computer's own.", 8, 78, ui.c.quiet);
      },
      shown: function () { field.focus(); }
    };
  }
});
/* Scribble: a picture in ink and paper, drawn with a pencil, an eraser or a spray can. */
GZYAPP({
  id: "scribble", name: "Scribble", api: 1, size: [268, 196], needs: ["fs"],
  documents: [{ ext: "scrib", kind: "scribble" }],
  icon: ["..#########", "..#ooooooo##", "..#ooooooo#o#", "..#oo##ooo####", "..#o#oo#ooooo#", "..#o#ooo#oooo#", "..#oooooo#ooo#", "..#ooooooo#oo#", "..#oo##oooo#o#", "..#o#oo#ooo#o#", "..#oooooo###o#", "..#oooooooooo#", "..############"],
  start: function (os, win) {
    var W = 256, H = 160, HEAD = [83, 67, 82, 66, W >> 8, W & 255, H >> 8, H & 255], TOOLS = ["Pencil", "Eraser", "Spray"];
    var picture = null, past = [], file = null, dirty = false, tool = 0, size = 1, last = null, at = null, spraying = null;
    function change() { picture.changed(); if (!dirty) { dirty = true; win.dirty(true); } }
    function keep() { past.push(picture.data.slice()); if (past.length > 20) past.shift(); }
    function undo() { if (!past.length) return; picture.data.set(past.pop()); change(); }
    function clear() { keep(); picture.data.fill(0); change(); }
    function fresh(path) { file = path || null; dirty = false; past = []; win.dirty(false); win.setDocument(file); }
    function dot(x, y, size, v) {
      for (var j = y - (size >> 1); j < y - (size >> 1) + size; j++) for (var i = x - (size >> 1); i < x - (size >> 1) + size; i++)
        if (i >= 0 && j >= 0 && i < W && j < H) picture.data[j * W + i] = v;
    }
    /* every point between the last and this one, so a quick hand leaves no gaps */
    function line(a, b) {
      var n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);
      for (var i = 0; i <= n; i++) dot(Math.round(a.x + (b.x - a.x) * i / n), Math.round(a.y + (b.y - a.y) * i / n), tool === 1 ? 7 : size, tool === 1 ? 0 : 1);
    }
    function spray() {
      for (var i = 0; i < 9; i++) { var r = Math.random() * 7, a = Math.random() * 2 * Math.PI; dot(Math.round(at.x + r * Math.cos(a)), Math.round(at.y + r * Math.sin(a)), 1, 1); }
      change();
    }
    function still() { if (spraying) spraying(); spraying = null; last = null; }
    function pointer(e) {
      at = { x: Math.floor(e.x), y: Math.floor(e.y) };
      if (e.type === "down") { keep(); if (tool === 2) { spray(); spraying = os.clock.every(40, spray); } else { line(at, at); last = at; change(); } }
      else if (e.type === "move" && last) { line(last, at); last = at; change(); }
      else if (e.type !== "move") still();
    }
    /* the file: "SCRB", width, height, then one bit a dot */
    function encode() {
      var out = new Uint8Array(8 + W * H / 8);
      out.set(HEAD);
      for (var i = 0; i < W * H; i++) if (picture.data[i]) out[8 + (i >> 3)] |= 128 >> (i & 7);
      return out;
    }
    function decode(bytes) {
      if (bytes.length !== 8 + W * H / 8 || !HEAD.every(function (b, i) { return bytes[i] === b; })) return false;
      for (var i = 0; i < W * H; i++) picture.data[i] = (bytes[8 + (i >> 3)] >> (7 - (i & 7))) & 1;
      picture.changed();
      return true;
    }
    function name() { return file ? file.slice(file.lastIndexOf("/") + 1).replace(/\.scrib$/, "") : "untitled"; }
    function locked() { return !!file && file.indexOf("/floppy/") === 0; }
    function complain(e) { return os.dialog.alert(e.message).then(function () { return false; }); }
    function load(path) {
      return os.fs.readBytes(path).then(function (bytes) {
        if (!picture) return;
        if (!decode(bytes)) return complain(new Error("This is not a scribble."));
        fresh(path);
      }, complain);
    }
    function write(path) { var drawn = picture.version; return os.fs.writeBytes(path, encode()).then(function () { file = path; dirty = picture.version !== drawn; win.dirty(dirty); win.setDocument(path); return true; }, complain); }
    function saveAs() {
      return os.dialog.save({ prompt: "Save this picture as:", name: name(), dir: "/documents", ext: "scrib" }).then(function (path) { return path ? write(path) : false; });
    }
    function save() { return file && !locked() ? write(file) : saveAs(); }
    function unsaved() {
      if (!dirty) return Promise.resolve(true);
      return os.dialog.confirm('Save changes to "' + name() + '" before closing?', [
        { label: "Don't Save", value: "drop" }, { label: "Cancel", value: "stay", cancel: true }, { label: "Save", value: "save", def: true }])
        .then(function (answer) { return answer === "save" ? save() : answer === "drop"; });
    }
    function then(fn) { return function () { unsaved().then(function (ok) { if (ok) fn(); }); }; }
    function blank() { picture.data.fill(0); picture.changed(); fresh(null); }
    var waiting = null;                                      /* a document asked for before the first picture */
    return {
      title: function () { return name(); },
      menus: function () {
        return [["File", [["New", then(blank), { key: "n" }],
          ["Open...", then(function () { os.dialog.open({ ext: "scrib" }).then(function (path) { if (path) load(path); }); }), { key: "o" }],
          ["Save", function () { save(); }, { key: "s" }], ["Save As...", function () { saveAs(); }, { key: "s", shift: true }]]],
          ["Edit", [["Undo", undo, { key: "z", off: !past.length }], ["-"], ["Clear", clear]]],
          ["Tools", TOOLS.map(function (t, i) { return [t, function () { tool = i; }, { mark: tool === i }]; }).concat([["-"],
            ["Pencil Size", [1, 3, 5].map(function (n) { return [n + (n === 1 ? " dot" : " dots"), function () { size = n; tool = 0; }, { mark: size === n }]; })]])]];
      },
      open: function (doc) { if (!picture) waiting = doc.path; else unsaved().then(function (ok) { if (ok) load(doc.path); }); },
      draw: function (ui) {
        if (!picture) { picture = ui.image.make(W, H, "index", { palette: ["paper", "ink"] }); if (waiting) load(waiting); waiting = null; }
        TOOLS.forEach(function (t, i) { ui.button(t, 6 + i * 58, 6, 54, 16, function () { tool = i; }, { on: tool === i }); });
        ui.button("Undo", ui.w - 52, 6, 46, 16, undo, { disabled: !past.length });
        var x = Math.floor((ui.w - W) / 2), y = 28;
        ui.box(x - 1, y - 1, W + 2, H + 2, ui.c.paper, ui.c.ink);
        ui.image(picture, x, y, 1);
        ui.pointer(x, y, W, H, pointer, { cursor: "cross" });
        if (spraying) ui.wake();
      },
      key: function (e) {
        var i = "pes".indexOf(e.key);
        if (i < 0 || e.mods.meta || e.mods.ctrl) return false;
        tool = i; return true;
      },
      hidden: still,
      canClose: function () {
        if (!dirty) { if (picture) blank(); return true; }
        return unsaved().then(function (ok) { if (ok) blank(); return ok; });
      }
    };
  }
});
/* The Thai typing trainer, on gzyOS: paste a text, type it word by word, hear every correct word. */
GZYAPP({
  id: "thai", name: "Thai Typing", api: 1, size: [500, 320], white: true, needs: ["fs:read", "speech"],
  icon: ["###############", "#ooooooooooooo#", "#o##o##o##o##o#", "#o##o##o##o##o#", "#ooooooooooooo#", "#o##o##o##o##o#", "#o##o##o##o##o#", "#ooooooooooooo#", "#ooo#######ooo#", "###############"],
  start: function (os) {
    var MARK_RANK = {};
    Array.from("ัิีึืฺุู็").forEach(function (c) { MARK_RANK[c] = 1; });   /* vowel marks, maitaikhu */
    Array.from("่้๊๋").forEach(function (c) { MARK_RANK[c] = 2; });         /* tone marks */
    Array.from("์ํ๎").forEach(function (c) { MARK_RANK[c] = 3; });          /* thanthakhat, nikhahit */
    /* NFC, no whitespace, marks in one order, so that ผู้ typed either way matches */
    function canon(s) {
      var out = [], run = [];
      function flush() { run.sort(function (a, b) { return MARK_RANK[a] - MARK_RANK[b]; }); out.push.apply(out, run); run = []; }
      Array.from(s.normalize("NFC").replace(/\s+/g, "")).forEach(function (ch) { if (MARK_RANK[ch]) run.push(ch); else { flush(); out.push(ch); } });
      flush(); return out;
    }
    function cutUp(text, mode) {
      text = text.normalize("NFC");
      if (mode === "lines") return text.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (mode === "words") return os.text.words(text).filter(function (s) { return s.word; }).map(function (s) { return s.text; });
      return text.split(/\s+/).filter(Boolean);
    }
    /* Mac Thai Kedmanee, ISO keyboard: [key, Thai, Thai with shift] */
    var ROWS = [
      [["§", "", ""], ["1", "ๅ", "+"], ["2", "/", "๑"], ["3", "_", "๒"], ["4", "ภ", "๓"], ["5", "ถ", "๔"], ["6", "ุ", "ู"], ["7", "ึ", "฿"], ["8", "ค", "๕"], ["9", "ต", "๖"], ["0", "จ", "๗"], ["-", "ข", "๘"], ["=", "ช", "๙"]],
      [["q", "ๆ", "๐"], ["w", "ไ", '"'], ["e", "ำ", "ฎ"], ["r", "พ", "ฑ"], ["t", "ะ", "ธ"], ["y", "ั", "ํ"], ["u", "ี", "๊"], ["i", "ร", "ณ"], ["o", "น", "ฯ"], ["p", "ย", "ญ"], ["[", "บ", "ฐ"], ["]", "ล", ","]],
      [["a", "ฟ", "ฤ"], ["s", "ห", "ฆ"], ["d", "ก", "ฏ"], ["f", "ด", "โ"], ["g", "เ", "ฌ"], ["h", "้", "็"], ["j", "่", "๋"], ["k", "า", "ษ"], ["l", "ส", "ศ"], [";", "ว", "ซ"], ["'", "ง", "."], ["#", "ฃ", "ฅ"]],
      [["<", "-", "%"], ["z", "ผ", "("], ["x", "ป", ")"], ["c", "แ", "ฉ"], ["v", "อ", "ฮ"], ["b", "ิ", "ฺ"], ["n", "ื", "์"], ["m", "ท", "?"], [",", "ม", "ฒ"], [".", "ใ", "ฬ"], ["/", "ฝ", "ฦ"]]
    ];
    var US = "`1234567890-=qwertyuiop[]\\asdfghjkl;'zxcvbnm,./", US_SHIFT = '~!@#$%^&*()_+QWERTYUIOP{}|ASDFGHJKL:"ZXCVBNM<>?', LEFT = "§12345qwertasdfg<zxcvb";
    var THAI_KEY = {};
    ROWS.forEach(function (row) { row.forEach(function (k) {
      if (k[1] && !THAI_KEY[k[1]]) THAI_KEY[k[1]] = { k: k[0], shift: false };
      if (k[2] && !THAI_KEY[k[2]]) THAI_KEY[k[2]] = { k: k[0], shift: true }; }); });
    function keyFor(ch) {
      if (THAI_KEY[ch]) return THAI_KEY[ch];
      var i = US.indexOf(ch); if (i >= 0) return { k: US[i], shift: false };
      i = US_SHIFT.indexOf(ch); if (i >= 0) return { k: US[i], shift: true };
      return null;
    }
    function showCh(c) { return MARK_RANK[c] ? "◌" + c : c; }
    /* typed against target (both canonical); a vowel or tone mark typed before its partner is tolerated */
    function analyse(typed, tgt) {
      var n = 0; while (n < typed.length && n < tgt.length && typed[n] === tgt[n]) n++;
      if (typed.length === n) return { n: n, wrong: false, remaining: null };
      var rest = typed.slice(n);
      if (rest.every(function (c) { return MARK_RANK[c]; })) {
        var left = []; for (var i = n; i < tgt.length && MARK_RANK[tgt[i]]; i++) left.push(tgt[i]);
        if (rest.every(function (c) { var k = left.indexOf(c); if (k < 0) return false; left.splice(k, 1); return true; })) return { n: n, wrong: false, remaining: left };
      }
      return { n: n, wrong: true, remaining: null };
    }

    var SAMPLE = "เลี้ยวซ้าย รอสัญญาณไฟ\nจุดชมวิว 40 เมตร โปรดระมัดระวังเด็ก\nบันไดสูงชัน โปรดระมัดระวัง\nห้ามสูบบุหรี่ภายในอาคาร\nถนนส่วนบุคคล\nที่ดินแบ่งล็อคขาย ให้เช่าที่ดิน\nเขตปลอดแอลกอฮอล์ ห้ามส่งเสียงดัง";
    var SPLITS = { words: "Words", spaces: "Chunks between spaces", lines: "Whole lines" };
    var opt = { split: "words", sayFirst: true, sayWords: true, speak: true, auto: false, dict: false, voice: "", rate: .8 };
    var page = "setup", pieces = [], run = [], idx = 0, solved = false, missedNow = false, words = { text: null, mode: "", n: 0 }, missed = [], firstTry = 0, startTime = 0, endTime = 0;
    var bounds = [], nextWord = 0, mode = "words", timer = null, peek = false, shownAt = 0, scroll = 0;
    var source = os.field({ label: "Thai text", change: function (v) { os.prefs.set("text", v); } });
    var input = os.field({ single: true, centre: true, label: "type the word", change: function () { if (page !== "play" || solved) return; if (!startTime) startTime = os.clock.now(); check(); } });
    os.prefs.get("text").then(function (t) { if (typeof t === "string" && !source.value) source.value = t; });
    os.prefs.get("options").then(function (o) { Object.keys(opt).forEach(function (k) { if (o && typeof o[k] === typeof opt[k]) opt[k] = o[k]; }); });
    function set(k, v) { opt[k] = v; os.prefs.set("options", opt); }
    function setText(t) { source.value = t; source.select(0); os.prefs.set("text", t); }
    function documents() { return os.fs.cached("/", { deep: true }).filter(function (f) { return f.ext === "txt"; }); }
    function voices() { return os.speech.voices().filter(function (v) { return v.lang.replace("_", "-").toLowerCase().indexOf("th") === 0; }); }
    function voice() { var v = voices(); return v.filter(function (x) { return x.id === opt.voice; })[0] || v[0]; }
    function say(t) { var v = voice(); return os.speech.say(t, { lang: "th-TH", voice: v && v.id, rate: opt.rate }); }
    function stop() { if (timer) timer(); os.speech.hush(); }

    function wordBounds(tok) {
      var acc = 0, res = [];
      os.text.words(tok).forEach(function (s) { acc += canon(s.text).length; if (s.word) res.push({ end: acc, text: s.text }); });
      return res;
    }
    function begin(list) {
      if (!list.length) return;
      mode = opt.split; run = list.slice(); pieces = list.slice(); idx = 0; missed = []; firstTry = 0; startTime = 0; page = "play"; source.blur(); scroll = 0; load();
    }
    function load() {
      if (timer) timer();
      if (idx >= pieces.length) { endTime = os.clock.now(); page = "finish"; peek = false; input.blur(); return; }
      solved = false; missedNow = false; bounds = wordBounds(pieces[idx]); nextWord = 0; input.value = ""; shownAt = os.clock.now(); input.focus();
      if (opt.dict || opt.sayFirst) say(pieces[idx]);
    }
    function state() { var tgt = canon(pieces[idx]), typed = canon(input.value), a = analyse(typed, tgt); a.tgt = tgt; a.done = !a.wrong && a.n === tgt.length && typed.length === tgt.length && tgt.length > 0; return a; }
    function check() {
      var a = state();
      if (a.wrong) missedNow = true;
      if (!a.wrong && mode !== "words" && opt.sayWords) {
        var last = -1;          /* finished words inside a chunk; the last one is covered by reading the whole chunk */
        while (nextWord < bounds.length - 1 && bounds[nextWord].end <= a.n) last = nextWord++;
        if (last >= 0) say(bounds[last].text);
      }
      if (!a.done) return;
      solved = true; if (!startTime) startTime = os.clock.now();
      if (missedNow) { if (missed.indexOf(pieces[idx]) < 0) missed.push(pieces[idx]); } else firstTry++;
      var here = idx, go = function () { if (solved && idx === here && page === "play" && opt.auto) { if (timer) timer(); timer = os.clock.after(500, advance); } };
      if (opt.speak || opt.dict) say(pieces[idx]).then(go); else go();
    }
    function advance() { if (!solved || page !== "play") return; stop(); idx++; load(); }
    function skip() { if (missed.indexOf(pieces[idx]) < 0) missed.push(pieces[idx]); solved = true; advance(); }
    function edit() { stop(); page = "setup"; peek = false; input.blur(); }
    /* the system's Open dialog */
    function openText() {
      os.dialog.open({ ext: "txt" }).then(function (path) { if (path) return os.fs.read(path).then(function (t) { setText(t); page = "setup"; }); })
        .catch(function (e) { os.dialog.alert(e.message); });
    }
    function sample() { setText(SAMPLE); }
    function clear() { setText(""); source.focus(); }
    function count() {                                        /* splitting Thai costs; only when something changed */
      if (words.text !== source.value || words.mode !== opt.split) words = { text: source.value, mode: opt.split, n: cutUp(source.value, opt.split).length };
      return words.n;
    }
    function flip(k) { return function () { set(k, !opt[k]); }; }

    var CHECKS = [["sayFirst", "Read the word when it appears"], ["sayWords", "Chunks: read each word inside"], ["speak", "Read the word when it is right"], ["auto", "Go on by itself"], ["dict", "Dictation: hide the text"]];
    function setup(ui) {
      var c = ui.c, narrow = ui.w < 420, n = count(), v = voices(), y;
      var names = v.map(function (x) { return x.name; }), chosen = Math.max(0, v.indexOf(voice()));
      function pickVoice(i) { set("voice", v[i].id); }
      function start() { begin(cutUp(source.value, opt.split)); }
      var high = narrow ? 82 : 122, fw = narrow ? ui.w - 24 : ui.w - 138;
      ui.group("Text to practise", 6, 4, ui.w - 12, high);
      ui.field(source, 12, 18, fw, high - 20, { bar: true });
      if (!source.value) ui.text("Click here and paste.", 18, 26, c.quiet);
      var buttons = [["Open...", openText], ["Sample", sample], ["Clear", clear]];
      var amount = n ? n + (opt.split === "lines" ? " lines" : " words") : "";
      if (narrow) {
        y = high + 10; buttons.forEach(function (b, i) { ui.button(b[0], 6 + i * 70, y, 64, 17, b[1]); }); ui.text(amount, 222, y + 4, c.quiet);
        y += 26;
        CHECKS.forEach(function (o) { ui.check(o[1], 8, y, opt[o[0]], flip(o[0])); y += 14; });
        y += 4;
        var keys = Object.keys(SPLITS);
        ui.text("Split:", 8, y + 4, c.ink); ui.popup("Split the text into", keys.map(function (k) { return SPLITS[k]; }), keys.indexOf(opt.split), 56, y, ui.w - 66, function (i) { set("split", keys[i]); });
        y += 24;
        ui.text("Voice:", 8, y + 4, c.ink); ui.popup("Voice", names, chosen, 56, y, ui.w - 66, pickVoice);
        y += 23;
      } else {
        buttons.forEach(function (b, i) { ui.button(b[0], ui.w - 116, 22 + i * 25, 100, 17, b[1]); });
        ui.text(amount, ui.w - 66 - Math.round(ui.width(amount) / 2), 104, c.quiet);
        ui.group("Reading aloud", 6, 134, 244, 108);
        CHECKS.forEach(function (o, i) { ui.check(o[1], 16, 150 + i * 17, opt[o[0]], flip(o[0])); });
        ui.group("Split into", 256, 134, ui.w - 262, 64);
        Object.keys(SPLITS).forEach(function (k, i) { ui.radio(SPLITS[k], 266, 149 + i * 15, opt.split === k, function () { set("split", k); }); });
        ui.group("Voice", 256, 204, ui.w - 262, 60);
        ui.popup("Voice", names, chosen, 266, 219, ui.w - 282, pickVoice);
        y = 242;
      }
      var sx = narrow ? 8 : 266;
      ui.text("Speed", sx, y + 3, c.ink);
      ui.slider(sx + 40, y + 1, 100, (opt.rate - .5) / .6, function (share) { opt.rate = Math.round((.5 + share * .6) * 20) / 20; set("rate", opt.rate); });
      ui.text(opt.rate.toFixed(2), sx + 148, y + 3, c.quiet);
      ui.button("Test", ui.w - (narrow ? 52 : 56), y - 1, 40, 16, function () { say("สวัสดีครับ เลี้ยวซ้าย รอสัญญาณไฟ"); });
      var tip = v.length ? ["Set the input source to Thai.", "Stuck? Hold Tab to see the keys."] : ["No Thai voice on this computer.", "macOS: add one under Spoken Content."];
      if (!narrow) tip.forEach(function (l, i) { ui.text(l, 8, 250 + i * 13, v.length ? c.quiet : c.bad); });
      ui.button("Start", ui.w - 90, ui.h - 25, 78, 19, start, { def: true, disabled: !n });
    }
    function passage(ui, a) {
      var c = ui.c, L = 17, top = 8, rows = 4, x = 12, line = 0, places = [], gap = 8;
      ui.box(6, 4, ui.w - 12, rows * L + 6, null, c.ink);
      var list = opt.dict ? pieces.slice(0, idx) : pieces;
      list.forEach(function (t, i) { var w = ui.width(t); if (x + w > ui.w - 12 && x > 12) { x = 12; line++; } places.push({ t: t, x: x, line: line, w: w, i: i }); x += w + gap; });
      var cur = places.length ? places[Math.min(idx, places.length - 1)].line : 0;
      if (cur < scroll) scroll = cur; if (cur >= scroll + rows) scroll = cur - rows + 1;
      places.forEach(function (p) {
        var r = p.line - scroll; if (r < 0 || r >= rows) return;
        var y = top + r * L, fresh = opt.dict && p.i === idx - 1 && os.clock.now() - shownAt < 400;
        if (p.i === idx || fresh) ui.box(p.x - 3, y - 2, p.w + 6, L, c.ink);
        ui.text(p.t, p.x, y + 3, p.i === idx || fresh ? c.paper : p.i < idx ? c.ok : c.quiet);
      });
    }
    function target(ui, a) {
      var c = ui.c, parts = ui.clusters(pieces[idx]), k = 2.5, show = !opt.dict || solved;
      var measure = function () { return parts.reduce(function (s, p) { return s + (p.trim() ? ui.width(p, k) : 8 * k); }, 0); };
      while (measure() > ui.w - 24 && k > 1) k -= .2;
      var x = Math.round((ui.w - measure()) / 2), y = 96, acc = 0;
      parts.forEach(function (p) {
        if (!p.trim()) { x += 8 * k; return; }
        var len = canon(p).length, start = acc; acc += len;
        var cls = acc <= a.n ? "ok" : start < a.n ? "part" : start === a.n ? "next" : "rest";
        var visible = show || cls === "ok", w = ui.width(p, k);
        if (!visible) ui.box(x + 2, y, Math.max(4, w - 4), 8, null, c.quiet);
        else ui.text(p, x, y, cls === "ok" ? c.ok : cls === "rest" ? c.quiet : a.wrong && cls === "next" ? c.bad : c.accent, k);
        if (cls === "next" || cls === "part") ui.box(x, 115, w, a.wrong ? 3 : 2, a.wrong ? c.bad : c.accent);
        x += w;
      });
    }
    /* like the Key Caps desk accessory: the keys as they are, the one to press held down */
    function keyboard(ui, a) {
      var c = ui.c, u = (ui.w - 14) / 15, top = 171, H = 26, lit = {};
      if (solved) lit.space = 1;
      else if (a.wrong) lit.delete = 2;
      else { var next = a.remaining ? a.remaining[0] : a.tgt[a.n], kf = next && keyFor(next);
        if (kf) { lit[kf.k] = kf.shift ? 3 : 1; if (kf.shift) lit[LEFT.indexOf(kf.k) >= 0 ? "shiftR" : "shiftL"] = 1; } }
      ui.box(0, top - 4, ui.w, ui.h - top + 4, c.paper); ui.box(2, top - 3, ui.w - 4, 5 * H + 4, null, c.ink);
      var x, y;
      function cell(id, flex, label, t0, t1) {
        var x0 = Math.round(7 + x * u), w = Math.round(7 + (x + flex) * u) - x0 - 2, state = lit[id], ink = state ? c.paper : c.ink;
        x += flex; if (label === null) return;
        ui.box(x0 + 1, y + H - 2, w, 1, c.ink); ui.box(x0 + w, y + 1, 1, H - 2, c.ink);                       /* the side of the key */
        ui.box(x0, y, w, H - 2, state === 2 ? c.bad : state ? c.ink : c.paper, c.ink);
        if (t0 === undefined) { var s = ui.width(label) <= w - 2 ? label : label.slice(0, 1); ui.text(s, x0 + Math.round((w - ui.width(s)) / 2), y + 7, ink); return; }
        if (state === 3) { var big = showCh(t1); ui.text(big, x0 + Math.round((w - ui.width(big)) / 2), y + 10, ink); return; }
        if (u > 24 && label) ui.text(label, x0 + 2, y + 1, state ? c.paper : c.quiet);
        if (t1 && u > 24) { var s1 = showCh(t1); ui.text(s1, x0 + w - ui.width(s1) - 2, y + 2, state ? c.paper : c.quiet); }
        if (t0) { var s0 = showCh(t0); ui.text(s0, x0 + Math.round((w - ui.width(s0)) / 2), y + 12, ink); }
      }
      function keys(list) { list.forEach(function (k) { cell(k[0], 1, /^[a-z0-9;,.\/\[\]'=-]$/.test(k[0]) ? k[0].toUpperCase() : "", k[1], k[2]); }); }
      x = 0; y = top; keys(ROWS[0]); cell("delete", 2, "delete");
      x = 0; y += H; cell("tab", 1.5, "tab"); keys(ROWS[1]); cell("return", 1.5, "return");
      x = 0; y += H; cell("caps", 1.75, "caps"); keys(ROWS[2]);
      x = 0; y += H; cell("shiftL", 1.25, "shift"); keys(ROWS[3]); cell("shiftR", 2.75, "shift");
      x = 4; y += H; cell("space", 7, "space");
    }
    function play(ui) {
      var c = ui.c, a = state();
      passage(ui, a);
      ui.box(6, 86, ui.w - 12, 42, null, c.ink); target(ui, a);
      ui.field(input, 6, 134, ui.w - 12, 24);
      var msg = solved ? (opt.auto ? "Right" : "Right - press Space or Enter") : a.wrong ? "Not quite. Backspace and try again." : "";
      ui.text(msg, Math.round((ui.w - ui.width(msg)) / 2), 164, solved ? c.ok : c.bad);
      if (peek) return keyboard(ui, a);
      var at_ = (idx + 1) + " of " + pieces.length, first = idx ? "First try: " + firstTry + " of " + idx : "";
      ui.progress(8, 184, ui.w - 24 - ui.width(at_), idx / pieces.length); ui.text(at_, ui.w - 8 - ui.width(at_), 184, c.ink);
      ui.text(first, 8, 200, c.quiet);
      ui.button("Key Caps (hold Tab)", Math.round(ui.w / 2) - 68, 216, 136, 18, function () {});
      ui.hold(Math.round(ui.w / 2) - 68, 216, 136, 18, function (down) { peek = down; input.focus(); });
      var y = ui.h - 24;
      ui.button("Hear", 8, y, 56, 18, function () { say(pieces[idx]); input.focus(); });
      ui.button("Skip", 72, y, 56, 18, skip);
      ui.button("Stop", ui.w - 66, y, 56, 18, edit);
    }
    function finish(ui) {
      var c = ui.c, mins = Math.max((endTime - startTime) / 60000, 1 / 60);
      ui.text("Done!", Math.round((ui.w - ui.width("Done!", 3)) / 2), 14, c.ink, 3);
      ui.group("Result", 6, 48, ui.w - 12, 60);
      [[String(pieces.length), "words"], [Math.round(firstTry / pieces.length * 100) + "%", "right first try"], [String(Math.round(pieces.length / mins)), "words / min"]].forEach(function (s, i) {
        var cx = ui.w / 3 * (i + .5);
        ui.text(s[0], Math.round(cx - ui.width(s[0], 2) / 2), 66, c.ink, 2); ui.text(s[1], Math.round(cx - ui.width(s[1]) / 2), 90, c.quiet);
      });
      if (missed.length) {
        ui.group("Words you missed", 6, 116, ui.w - 12, ui.h - 150);
        var x = 14, y = 134;
        missed.forEach(function (w) { var m = ui.width(w) + 10; if (x + m > ui.w - 14) { x = 14; y += 21; } if (y > ui.h - 56) return; ui.box(x, y, m, 19, null, c.ink); ui.text(w, x + 5, y + 7, c.ink); x += m + 5; });
      }
      var by = ui.h - 25;
      ui.button("Edit text", 8, by, 80, 18, edit);
      if (missed.length) ui.button(ui.w > 340 ? "Practise missed words" : "Missed", 100, by, ui.w > 340 ? 150 : 64, 18, function () { begin(missed.slice()); });
      ui.button("Again", ui.w - 90, by, 78, 18, function () { begin(run); }, { def: true });
    }
    return {
      draw: function (ui) { (page === "play" ? play : page === "finish" ? finish : setup)(ui); },
      menus: function () { return [["File", [["Open Text...", openText, { key: "o" }], ["Use the Sample", sample], ["Clear", function () { page = "setup"; clear(); }]]]]; },
      key: function (e) {
        if (page === "setup" && e.key === "Enter" && !source.focused() && count()) { begin(cutUp(source.value, opt.split)); return true; }
        if (page !== "play") return false;
        if (e.key === "Tab") { peek = true; return true; }
        input.focus();
        if (e.key === "Enter" || e.key === " ") { advance(); return true; }
        return solved && !!e.text;                                    /* a finished word takes no more letters */
      },
      keyup: function (e) { if (e.key === "Tab") peek = false; },
      shown: function () { if (page === "play") input.focus(); },
      keyup: function (e) { if (e.key === "Tab") peek = false; },
      close: function () { stop(); peek = false; }
    };
  }
});
/* Tone: eight pads that make their own sounds, on the Programs channel of the Mixer. A note can be kept as a WAV file. */
GZYAPP({
  id: "tone", name: "Tone", api: 1, size: [252, 152], needs: ["fs"],
  documents: [{ ext: "wav", kind: "sound" }],
  icon: ["", "..........##", "........####", "......###..#", "......#....#", "......#....#", "......#....#", "......#....#", "...####..###", "..#oooo##ooo#", "..#oooo##ooo#", "...####..###"],
  start: function (os, win) {
    var RATE = 22050, NOTES = [262, 294, 330, 392, 440, 523, 587, 659], WAVES = ["Sine", "Square", "Triangle"];
    var wave = 0, made = {}, last = null, opened = null, drone = null, lit = [], trouble = "";
    /* a plucked note: it starts at once and dies away */
    function pluck(f, kind) {
      var n = Math.round(RATE * .7), out = new Float32Array(n);
      for (var i = 0; i < n; i++) {
        var t = (i * f / RATE) % 1, v = kind === 0 ? Math.sin(2 * Math.PI * t) : kind === 1 ? (t < .5 ? .5 : -.5) : 4 * Math.abs(t - .5) - 1;
        out[i] = v * .6 * Math.min(1, i / 60) * Math.pow(1 - i / n, 2);
      }
      return out;
    }
    function complain(e) { return os.dialog.alert(e.message); }
    function sound(samples) { return os.sound.load({ samples: samples, rate: RATE, channels: 1 }); }
    function note(i) {
      var key = wave + ":" + i;
      last = { samples: null, i: i, kind: wave };
      made[key] = made[key] || sound(pluck(NOTES[i], wave));
      made[key].then(function (s) { s.play({ gain: .8 }); }, function (e) { delete made[key]; trouble = e.message; });
      lit[i] = os.clock.now(); 
    }
    /* a low note that goes on until it is switched off: whole periods, so the loop has no seam */
    function hum() {
      if (drone) { drone.then(function (v) { v.stop(); }); drone = null; return; }
      var period = 200, out = new Float32Array(period * 40);
      for (var i = 0; i < out.length; i++) out[i] = .25 * Math.sin(2 * Math.PI * i / period);
      drone = sound(out).then(function (s) { var v = s.play({ loop: true }); return { stop: function () { v.stop(); s.free(); } }; });
      drone.catch(function (e) { drone = null; trouble = e.message; });
    }
    function wav(samples) {
      var bytes = new Uint8Array(44 + samples.length * 2), d = new DataView(bytes.buffer);
      function tag(at, s) { for (var i = 0; i < 4; i++) bytes[at + i] = s.charCodeAt(i); }
      tag(0, "RIFF"); d.setUint32(4, bytes.length - 8, true); tag(8, "WAVE"); tag(12, "fmt "); d.setUint32(16, 16, true);
      d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, RATE, true); d.setUint32(28, RATE * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true);
      tag(36, "data"); d.setUint32(40, samples.length * 2, true);
      for (var i = 0; i < samples.length; i++) d.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
      return bytes;
    }
    /* 16-bit PCM, as written here; null for anything else */
    function unwav(bytes) {
      var d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), tag = function (at) { return String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]); };
      if (bytes.length < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
      var fmt = null;
      for (var at = 12; at + 8 <= bytes.length;) {
        var size = d.getUint32(at + 4, true);
        if (tag(at) === "fmt " && size >= 16) fmt = { pcm: d.getUint16(at + 8, true), channels: d.getUint16(at + 10, true), rate: d.getUint32(at + 12, true), bits: d.getUint16(at + 22, true) };
        if (tag(at) === "data" && fmt && fmt.pcm === 1 && fmt.bits === 16) {
          var n = Math.floor(Math.min(size, bytes.length - at - 8) / 2), out = new Float32Array(n - n % fmt.channels);
          for (var i = 0; i < out.length; i++) out[i] = d.getInt16(at + 8 + i * 2, true) / 32768;
          return { samples: out, rate: fmt.rate, channels: fmt.channels };
        }
        at += 8 + size + (size & 1);
      }
      return null;
    }
    function load(path) {
      return os.fs.readBytes(path).then(function (bytes) {
        var what = unwav(bytes); if (!what) return complain(new Error("This is not a sound Tone can play."));
        return os.sound.load(what).then(function (s) {
          if (opened) opened.sound.free();
          opened = { sound: s, name: path.slice(path.lastIndexOf("/") + 1).replace(/\.wav$/i, "") }; s.play();
        });
      }).catch(complain);
    }
    function save() {
      if (!last) return;
      var samples = pluck(NOTES[last.i], last.kind);
      os.dialog.save({ prompt: "Save the last note as:", name: "note", dir: "/documents", ext: "wav" })
        .then(function (path) { if (path) return os.fs.writeBytes(path, wav(samples)).then(function () { win.setDocument(path); }); }).catch(complain);
    }
    return {
      menus: function () {
        return [["File", [["Open...", function () { os.dialog.open({ ext: "wav" }).then(function (p) { if (p) load(p); }); }, { key: "o" }],
          ["Save Note...", save, { key: "s", off: !last }]]]];
      },
      open: function (doc) { load(doc.path); },
      draw: function (ui) {
        if (!os.has("sound")) return ui.text("There is no sound here.", 10, 12, ui.c.ink);
        var w = Math.floor((ui.w - 16) / 4);
        NOTES.forEach(function (f, i) {
          var x = 8 + (i % 4) * w, y = 8 + Math.floor(i / 4) * 36, on = ui.now - lit[i] < 160;
          ui.button(String(i + 1), x, y, w - 8, 28, function () {}, { on: on });
          ui.pointer(x, y, w - 8, 28, function (e) { if (e.type === "down") note(i); }, { cursor: "hand" });
          if (on) ui.wake();
        });
        WAVES.forEach(function (name, i) { ui.radio(name, 8 + i * 72, 86, wave === i, function () { wave = i; }); });
        ui.check("Drone", 8, 104, !!drone, hum);
        if (opened) ui.button("Play " + opened.name.slice(0, 16), 8, 124, ui.w - 16, 18, function () { opened.sound.play(); });
        else if (trouble) ui.text(trouble, 8, 126, ui.c.bad);
      },
      key: function (e) {
        var i = "12345678".indexOf(e.key);
        if (i < 0 || e.mods.meta || e.mods.ctrl) return false;
        if (!e.repeat) note(i);
        return true;
      },
      /* closed: the system has stopped every voice */
      hidden: function () { drone = null; }
    };
  }
});
/* Writer: documents of plain text. Everything is in the File menu, as it used to be. */
GZYAPP({
  id: "writer", name: "Writer", api: 1, size: [360, 244], resizable: true, needs: ["fs", "print"],
  documents: [{ ext: "txt", kind: "text document" }, { ext: "md", kind: "Markdown document" }],
  icon: ["..#########", "..#ooooooo##", "..#ooooooo#o#", "..#o####oo####", "..#oooooooooo#", "..#o######oo##", "..#ooooooo#oo#", "..#o####o#oo#", "..#oooo#oo#o#", "..#ooo#oo#oo#", "..#ooo###ooo#", "..#oooooooooo#", "..############"],
  windows: "many",
  start: function (os) {
    var first = true;
    /* one window, one document */
    function open(doc, win) {
    var file = null, dirty = false, restore = first && !doc.path; first = false;
    var body = os.field({ label: "document", change: function () { dirty = true; draft(); } });
    function base(p) { return p.slice(p.lastIndexOf("/") + 1).replace(/\.txt$/, ""); }
    function dirOf(p) { return p.slice(0, p.lastIndexOf("/")) || "/"; }
    function name() { return file ? base(file) : "untitled"; }
    function locked() { return !!file && file.indexOf("/floppy/") === 0; }           /* a file of the system disk */
    /* what is on the screen is remembered, so that leaving in the middle of a sentence loses nothing */
    function draft() { win.setDocument(file); win.dirty(dirty); if (restore) os.prefs.set("draft", { file: file, text: dirty ? body.value : null }); }
    function show(text) { body.value = text; body.select(0); }
    function blank() { file = null; show(""); dirty = false; draft(); }
    function complain(e) { return os.dialog.alert(e.message).then(function () { return false; }); }
    function load(path) { return os.fs.read(path).then(function (text) { file = path; show(text); dirty = false; draft(); body.focus(); }, complain); }
    /* each resolves true when the text is safe, false when not */
    /* what is typed while the drive is still writing is not saved yet */
    function write(path) { var text = body.value; return os.fs.write(path, text).then(function () { file = path; dirty = body.value !== text; draft(); return true; }, complain); }
    function saveAs() {
      return os.dialog.save({ prompt: "Save this document as:", name: name(), dir: file && !locked() ? dirOf(file) : "/documents", ext: "txt" })
        .then(function (path) { return path ? write(path) : false; });
    }
    function save() { return file && !locked() ? write(file) : saveAs(); }
    /* before the text on the screen is given up: true when it may be */
    function unsaved() {
      if (!dirty) return Promise.resolve(true);
      return os.dialog.confirm('Save changes to "' + name() + '" before closing?', [
        { label: "Don't Save", value: "drop" }, { label: "Cancel", value: "stay", cancel: true }, { label: "Save", value: "save", def: true }])
        .then(function (answer) { return answer === "save" ? save() : answer === "drop"; });
    }
    function then(fn) { return function () { unsaved().then(function (ok) { if (ok) fn(); }); }; }
    /* the open document follows when it, or its folder, is renamed, moved or thrown away */
    os.fs.watch(function (e) {
      var p = e.type === "rename" ? e.from : e.path;
      if (!file || (e.type !== "rename" && e.type !== "remove") || (file !== p && file.indexOf(p + "/"))) return;
      if (e.type === "rename" && e.path.indexOf("/.Trash/")) file = e.path + file.slice(p.length); else { file = null; dirty = true; }
      draft();
    });
    if (doc.path) load(doc.path);
    else if (restore) os.prefs.get("draft").then(function (d) {
      if (!d || dirty) return;
      if (typeof d.text === "string") { file = d.file; show(d.text); dirty = true; }
      else if (d.file && os.fs.has(d.file)) load(d.file);
    });
    return {
      title: function () { return name() + (locked() ? " (locked)" : ""); },
      menus: function () {
        return [["File", [["New", function () { os.window.open(null); }, { key: "n" }],
          ["Open...", then(function () { os.dialog.open({ ext: "txt" }).then(function (path) { if (path) load(path); }); }), { key: "o" }],
          ["Save", function () { save(); }, { key: "s" }], ["Save As...", function () { saveAs(); }, { key: "s", shift: true }], ["-"],
          ["Print...", function () { os.print(name(), body.value); }, { key: "p", off: !body.value }]]]];
      },
      draw: function (ui) { ui.field(body, 0, 0, ui.w, ui.h, { frame: false, bar: true }); },
      shown: function () { body.focus(); },
      /* true: close now; otherwise the question decides */
      canClose: function () {
        if (!dirty) { blank(); return true; }
        return unsaved().then(function (ok) { if (ok) blank(); return ok; });
      }
    };
    }
    return { open: open, quit: function () {} };
  }
});
window.GZYAPPS.forEach(function (a) { if (a.id === "decker") a.bytes = 459111; });
