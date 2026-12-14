/* The Control Manager: buttons, check boxes, radio buttons, sliders, pop-up menus, scroll bars, text fields.
   Every window and dialog draws through ui(area, owner), so a control looks and behaves the same everywhere.
   Coordinates count from the corner of the area. What can be clicked is noted in S.hits for the Event Manager. */
window.GZYCONTROLS = function (S) {
  var d = S.draw, box = d.box, text = d.text, width = d.width, round = d.round;

  /* at: where it is, of max; move(n) moves by n lines */
  function scrollbar(sx, sy, sh, at, max, owner, move, pal) {
    var q = pal || S.c;
    box(sx, sy, 14, sh, q.paper, q.ink); if (max) d.dots(sx + 1, sy + 13, 12, sh - 26, q.quiet);
    [[sy, -1], [sy + sh - 13, 1]].forEach(function (a) {
      box(sx, a[0], 14, 13, q.paper, q.ink);
      for (var r = 0; r < 4; r++) box(sx + 6 - r, a[0] + (a[1] < 0 ? 4 + r : 8 - r), 2 + 2 * r, 1, q.ink);
      S.hits.push({ x: sx, y: a[0], w: 14, h: 13, win: owner, act: function () { move(a[1] * 2); } });
    });
    if (!max) return;
    var travel = sh - 37;
    box(sx, sy + 13 + Math.round(travel * Math.min(1, at / max)), 14, 11, q.paper, q.ink);
    S.hits.push({ x: sx, y: sy + 13, w: 14, h: sh - 26, win: owner, bar: { top: sy + 18, travel: travel, to: function (share) { move(Math.round(share * max) - at); at = Math.round(share * max); } } });
  }

  function ui(area, owner) {
    var pal = owner && (owner.white || (owner.app && owner.app.white)) ? d.CLASSIC : S.c;
    function hit(x, y, w, h, more) { var o = { x: area.x + x, y: area.y + y, w: w, h: h, win: owner, clip: area }; for (var k in more) o[k] = more[k]; S.hits.push(o); }
    function rect(x, y, w, h, fill, line) { box(area.x + x, area.y + y, w, h, fill, line); }
    function write(t, x, y, color, k) { text(t, area.x + x, area.y + y, color, k); }
    var now = S.clock.now(), dt = owner && owner.drawn ? Math.min(100, now - owner.drawn) : 0; if (owner) owner.drawn = now;
    var image = function (img, x, y, scale) { d.image(img, area.x + x, area.y + y, scale, pal); };
    image.make = d.makeImage;
    var u = {
      /* machine time, ms since this window's last picture, reduced motion, a finger */
      now: now, dt: dt, calm: S.calm, touch: S.touch,
      image: image, w: area.w, h: area.h, c: pal, width: width, clusters: S.kit.clusters, text: write, box: rect,
      /* a push button with rounded corners; {def}: the one Return presses, in a heavier frame */
      button: function (label, x, y, w, h, fn, o) {
        o = o || {};
        if (o.def && !o.disabled) { round(area.x + x - 3, area.y + y - 3, w + 6, h + 6, pal.paper, pal.ink, 5); round(area.x + x - 2, area.y + y - 2, w + 4, h + 4, pal.paper, pal.ink, 4); }
        round(area.x + x, area.y + y, w, h, o.on ? pal.ink : pal.paper, o.disabled ? pal.quiet : pal.ink, 3);
        write(label, x + Math.round((w - width(label)) / 2), y + Math.round((h - 10) / 2), o.disabled ? pal.quiet : o.on ? pal.paper : pal.ink);
        if (!o.disabled) hit(x, y, w, h, { act: function () { fn(); } });
      },
      /* a button that draws nothing */
      area: function (x, y, w, h, fn) { hit(x, y, w, h, { act: function () { fn(); } }); },
      check: function (label, x, y, on, fn) {
        rect(x, y, 11, 11, pal.paper, pal.ink);
        if (on) rect(x + 3, y + 3, 5, 5, pal.ink);
        write(label, x + 17, y + 1, pal.ink); hit(x, y - 1, 17 + width(label), 13, { act: fn });
      },
      radio: function (label, x, y, on, fn) {
        [[3, 0, 5], [1, 1, 9], [1, 2, 9], [0, 3, 11], [0, 4, 11], [0, 5, 11], [0, 6, 11], [0, 7, 11], [1, 8, 9], [1, 9, 9], [3, 10, 5]].forEach(function (r) { rect(x + r[0], y + r[1], r[2], 1, pal.ink); });
        [[3, 1, 5], [2, 2, 7], [1, 3, 9], [1, 4, 9], [1, 5, 9], [1, 6, 9], [1, 7, 9], [2, 8, 7], [3, 9, 5]].forEach(function (r) { rect(x + r[0], y + r[1], r[2], 1, pal.paper); });
        if (on) [[4, 3, 3], [3, 4, 5], [3, 5, 5], [3, 6, 5], [4, 7, 3]].forEach(function (r) { rect(x + r[0], y + r[1], r[2], 1, pal.ink); });
        write(label, x + 17, y + 1, pal.ink); hit(x, y - 1, 17 + width(label), 13, { act: fn });
      },
      /* a titled frame around things that belong together */
      group: function (title, x, y, w, h) {
        rect(x, y + 5, w, h - 5, null, pal.ink);
        rect(x + 7, y, width(title) + 6, 11, pal.paper); write(title, x + 10, y + 1, pal.ink);
      },
      /* the current choice with a small triangle; a click opens the list */
      popup: function (title, choices, at, x, y, w, fn) {
        rect(x + 2, y + 2, w, 16, pal.ink); rect(x, y, w, 16, pal.paper, pal.ink);
        var label = choices.length ? choices[at] : "none"; while (label.length > 1 && width(label) > w - 24) label = label.slice(0, -1);
        write(label, x + 6, y + 3, choices.length ? pal.ink : pal.quiet);
        for (var r = 0; r < 4; r++) rect(x + w - 14 + r, y + 6 + r, 7 - 2 * r, 1, pal.ink);
        if (choices.length > 1) hit(x, y, w, 16, { act: function () { S.dialogs.pick(title, choices, at, fn); } });
      },
      pattern: function (x, y, w, h, i) { d.pattern(area.x + x, area.y + y, w, h, i); rect(x, y, w, h, null, pal.ink); },
      progress: function (x, y, w, share) {
        rect(x, y, w, 9, pal.paper, pal.ink);
        rect(x + 2, y + 2, Math.round((w - 4) * Math.max(0, Math.min(1, share))), 5, pal.ink);
      },
      /* the one way in: fn({type: "down" | "move" | "up" | "cancel", x, y, mods, clickCount, touch}), x and y from
         the region's corner. A press that starts here stays here until it is let go. {cursor} */
      pointer: function (x, y, w, h, fn, o) { hit(x, y, w, h, { pointer: fn, ox: area.x + x, oy: area.y + y, cursor: o && o.cursor }); },
      wheel: function (x, y, w, h, fn) { hit(x, y, w, h, { wheel: fn }); },
      mouse: function () { var mx = S.mouse.x - area.x, my = S.mouse.y - area.y; return { x: mx, y: my, down: !!S.down, over: mx >= 0 && my >= 0 && mx < area.w && my < area.h }; },
      /* "arrow", "ibeam", "cross", "hand", "none": while the pointer is over this window */
      cursor: function (name) { hit(0, 0, area.w, area.h, { cursor: name }); },
      wake: function () { S.wake = true; },                     /* keep drawing at full speed: something moves */
      hold: function (x, y, w, h, fn) { this.pointer(x, y, w, h, function (e) { if (e.type === "down") fn(true); else if (e.type !== "move") fn(false); }); },
      /* a small icon; `lit` on a selected line */
      icon: function (name, x, y, lit) { d.icon(name, area.x + x, area.y + y, 1, lit ? pal.ink : pal.paper, lit ? pal.paper : pal.ink); },
      /* a scroll bar of its own: at `at` of `max`; move(n) moves by n */
      scroll: function (x, y, h, at, max, move) { scrollbar(area.x + x, area.y + y, h, at, max, owner, move, pal); },
      slider: function (x, y, w, share, fn) {
        rect(x, y + 5, w, 3, pal.paper, pal.quiet);
        rect(x + Math.round(Math.max(0, Math.min(1, share)) * (w - 7)), y, 7, 13, pal.paper, pal.ink);
        this.pointer(x, y, w, 13, function (e) { if (e.type === "down" || e.type === "move") fn(Math.max(0, Math.min(1, (e.x - 3) / (w - 7)))); });
      },
      /* a slider that stands upright: 1 at the top */
      fader: function (x, y, h, share, fn) {
        rect(x + 5, y, 3, h, pal.paper, pal.quiet);
        rect(x, y + Math.round((1 - Math.max(0, Math.min(1, share))) * (h - 7)), 13, 7, pal.paper, pal.ink);
        this.pointer(x, y, 13, h, function (e) { if (e.type === "down" || e.type === "move") fn(Math.max(0, Math.min(1, 1 - (e.y - 3) / (h - 7)))); });
      },
      /* a text field (from os.field); {frame: false}, {bar: true} for a scroll bar, {colors} */
      field: function (handle, x, y, w, h, o) {
        o = o || {}; var f = S.kit.real(handle);
        var col = o.colors || pal, bar = o.bar ? 13 : 0;
        S.kit.drawField(f, area.x + x, area.y + y, w - bar, h, col, box, o.frame !== false);
        hit(x, y, w - bar, h, { field: f });
        if (bar) scrollbar(area.x + x + w - 13, area.y + y - 1, h - (owner.resizable ? 12 : 0), f.scroll, Math.max(0, f.lines.length - f.rows), owner,
          function (n) { f.scroll = Math.max(0, Math.min(f.lines.length - f.rows, f.scroll + n)); }, pal);
      }
    };
    return u;
  }
  return { ui: ui, scrollbar: scrollbar };
};
/* The Dialog Manager: a dialog lies over everything and only it can be clicked. The thick-framed button answers to
   Return; Escape (or Cmd-.) cancels. A dialog is {w, h, draw(ui), ok(), cancel(), key(e), wheel(n), size()}. */
window.GZYDIALOGS = function (S) {
  var box = S.draw.box;
  function show(dialog) {
    S.modal = dialog;
    if (dialog) dialog.white = true;                                  /* dialogs are white, as they were */
    if (!dialog) return S.wm.refocus();                               /* the cursor goes back to the document */
    S.menus.close(); if (dialog.size) dialog.size(S.kit); S.kit.blurOthers(dialog);
  }
  function draw() {
    var d = S.modal, c = S.draw.CLASSIC, x = Math.round((S.W - d.w) / 2), y = Math.max(20, Math.round((S.H - d.h) / 3));
    S.hits = []; d.z = ++S.z;
    box(x + 3, y + 3, d.w, d.h, "#000"); box(x, y, d.w, d.h, c.paper, c.ink); box(x + 2, y + 2, d.w - 4, d.h - 4, null, c.ink);
    d.draw(S.controls.ui({ x: x, y: y, w: d.w, h: d.h }, d));
  }
  /* a question; choices: [{label, fn, def, cancel}] */
  function confirm(message, choices) {
    var lines = null;
    function pick(c) { show(null); if (c && c.fn) c.fn(); }
    show({
      w: 272, h: 0,
      size: function (kit) { lines = kit.wrap(message, 214); this.h = Math.max(84, lines.length * 14 + 54); },
      draw: function (ui) {
        ["....##....", "...#..#...", "...#..#...", "..#.##.#..", "..#.##.#..", ".#..##..#.", ".#......#.", "#...##...#", "#........#", "##########"].forEach(function (r, j) {
          for (var i = 0; i < r.length; i++) if (r[i] === "#") ui.box(12 + i * 2, 12 + j * 2, 2, 2, ui.c.accent); });
        lines.forEach(function (l, i) { ui.text(l.t, 46, 12 + i * 14, ui.c.ink); });
        var x = ui.w - 12;
        choices.slice().reverse().forEach(function (c, i) {
          var w = Math.max(56, ui.width(c.label) + 16);
          if (i === choices.length - 1 && choices.length > 2) x = 12 + w;                 /* "Don't Save" stands apart */
          x -= w;
          ui.button(c.label, x, ui.h - 28, w, 16, function () { pick(c); }, { def: c.def });
          x -= 10;
        });
      },
      ok: function () { pick(choices.filter(function (c) { return c.def; })[0]); },
      cancel: function () { pick(choices.filter(function (c) { return c.cancel; })[0] || (choices.length === 1 ? choices[0] : null)); }
    });
  }
  function alert(message) { confirm(message, [{ label: "OK", def: true }]); }
  /* the list of a pop-up menu */
  function pick(title, choices, at, done) {
    var rows = Math.min(choices.length, 12), from = Math.max(0, Math.min(at - 5, choices.length - rows)), back = S.modal;
    function close() { show(back); }                                  /* a pop-up inside a dialog returns to it */
    show({
      w: 244, h: 56 + rows * 16,
      draw: function (ui) {
        ui.text(title, 12, 10, ui.c.ink);
        choices.slice(from, from + rows).forEach(function (label, i) {
          var y = 26 + i * 16, on = from + i === at;
          if (on) ui.box(8, y, ui.w - 16, 15, ui.c.ink);
          ui.text(label.slice(0, 34), 14, y + 3, on ? ui.c.paper : ui.c.ink);
          ui.area(8, y, ui.w - 16, 15, function () { close(); done(from + i); });
        });
        ui.button("Cancel", ui.w - 70, ui.h - 24, 58, 16, close);
      },
      ok: close, cancel: close,
      wheel: function (n) { from = Math.max(0, Math.min(choices.length - rows, from + n)); }
    });
  }
  return { show: show, draw: draw, confirm: confirm, alert: alert, pick: pick };
};
/* The Event Manager: mouse, touch, wheel and keys, turned into what the managers do. It knows what is under the
   pointer from S.hits, which the drawing leaves behind every frame. The dragging state is S.drag.
   host: {screen, point(e) -> sets S.mouse, down(e) -> false if the machine is not ready, quit(), skipBoot()} */
window.GZYEVENTS = function (S, host) {
  var screen = host.screen, wheel = 0;
  function inside(h) { function at(a) { return S.mouse.x >= a.x && S.mouse.x < a.x + a.w && S.mouse.y >= a.y && S.mouse.y < a.y + a.h; }
    return at(h) && (!h.clip || at(h.clip)); }
  /* what a press would hit: a region that only listens to the wheel, or only names a cursor, lies over nothing */
  function under() { return S.hits.filter(function (x) { return !x.wheel && !(x.cursor && !x.pointer) && inside(x); }).pop(); }
  function mods(e) { return { shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey }; }
  var lastDown = { t: 0, x: -99, y: -99, n: 0 };
  function send(drag, type, e) { var h = drag.pointer; h.pointer({ type: type, x: S.mouse.x - h.ox, y: S.mouse.y - h.oy, mods: mods(e), clickCount: drag.count, touch: S.touch }); }
  function cancel(e) { if (S.drag && S.drag.pointer) send(S.drag, "cancel", e); S.drag = null; S.down = false; }
  function slide() { S.drag.bar.to(Math.max(0, Math.min(1, (S.mouse.y - S.drag.bar.top) / S.drag.bar.travel))); }

  screen.addEventListener("pointerdown", function (e) {
    S.touch = e.pointerType === "touch"; host.point(e); screen.setPointerCapture(e.pointerId);
    if (!host.down()) return;
    S.down = true;
    var t = S.clock.now(), near = t - lastDown.t < S.doubleClick && Math.abs(S.mouse.x - lastDown.x) < 4 && Math.abs(S.mouse.y - lastDown.y) < 4;
    lastDown = { t: t, x: S.mouse.x, y: S.mouse.y, n: near ? lastDown.n + 1 : 1 };
    S.sound.play("click", false);
    var h = under(), m = S.mouse, renaming = S.finder.renaming();
    if (renaming && (!h || h.field !== renaming.field)) S.finder.stopRename(true);
    if (!(h && h.menu)) S.kit.blurOthers(h && h.win);                     /* a click in its own window, or a menu, keeps the cursor */
    if (h && h.title) { if (S.menus.isOpen() === h.title) S.menus.close(); else S.menus.pull(h.title); S.drag = { menu: true }; return; }
    if (h && h.item !== undefined) { S.drag = { menu: true }; return; }
    if (S.menus.isOpen()) { S.menus.close(); return; }
    if (!h) { if (S.modal) S.sound.play("ready"); else S.sel = null; return; }
    if (h.desk) { S.drag = { icon: h.desk, act: h, sx: m.x, sy: m.y }; return; }
    if (h.win) h.win.z = ++S.z;
    if (h.file) { S.drag = { file: h.file, act: h, sx: m.x, sy: m.y }; return; }
    if (h.field) { h.field.focus(); var at = S.kit.indexAt(h.field, m.x, m.y); S.kit.select(h.field, at, at); S.drag = { field: h.field, anchor: at }; return; }
    if (h.pointer) { S.drag = { pointer: h, count: lastDown.n }; send(S.drag, "down", e); return; }
    if (h.grow) S.drag = { grow: h.win, w: h.win.w, h: h.win.h, mx: m.x, my: m.y };
    else if (h.drag) S.drag = { window: h.win, x: h.win.x, y: h.win.y, dx: m.x - h.win.x, dy: m.y - h.win.y };
    else if (h.bar) { S.drag = { bar: h.bar }; slide(); }
    else if (h.act) S.drag = { act: h, from: m.y };
    else if (h.win) S.drag = { scroll: h.win, from: m.y };
  });
  screen.addEventListener("pointermove", function (e) {
    host.point(e); var drag = S.drag, m = S.mouse;
    var top = under(); S.cursor = null; if (top) S.hits.forEach(function (x) { if (x.cursor && x.win === top.win && inside(x)) S.cursor = x.cursor; });
    if (!drag) return;
    if (drag.menu) { var over = under(); if (over && over.title && S.menus.isOpen() !== over.title) S.menus.pull(over.title); return; }
    if (drag.field) return S.kit.select(drag.field, drag.anchor, S.kit.indexAt(drag.field, m.x, m.y));
    if (drag.pointer) return send(drag, "move", e);
    if (drag.icon || drag.file) { if (Math.abs(m.x - drag.sx) + Math.abs(m.y - drag.sy) > 4) drag.moved = true; return; }
    if (drag.grow) {
      drag.nw = Math.round(Math.max(150, Math.min(S.W - drag.grow.x, drag.w + m.x - drag.mx)));
      drag.nh = Math.round(Math.max(70, Math.min(S.H - drag.grow.y, drag.h + m.y - drag.my))); return;
    }
    if (drag.window) { drag.x = Math.round(Math.max(30 - drag.window.w, Math.min(S.W - 30, m.x - drag.dx))); drag.y = Math.round(Math.max(16, Math.min(S.H - 16, m.y - drag.dy))); }
    else if (drag.bar) slide();
    else if (drag.scroll) { var n = Math.trunc((drag.from - m.y) / S.wm.LINE); if (n) { S.wm.scrollBy(drag.scroll, n); drag.from -= n * S.wm.LINE; } }
    else if (drag.act && drag.act.win && Math.abs(m.y - drag.from) > 5) S.drag = { scroll: drag.act.win, from: m.y };
  });
  screen.addEventListener("pointerup", function (e) {
    host.point(e); if (host.ready()) S.sound.play("click", false, .5);
    var drag = S.drag, m = S.mouse; S.drag = null; S.down = false;
    if (!drag) return;
    if (drag.field) drag.field.focus();                    /* a phone shows its keyboard on release */
    else if (drag.pointer) send(drag, "up", e);
    else if (drag.menu) { var h = under(); if (h && h.item !== undefined) S.menus.choose(h.item, h.parent); else if (!h || !h.title) S.menus.close(); }
    else if (drag.grow) { if (drag.nw) S.wm.resize(drag.grow, drag.nw, drag.nh); }
    else if (drag.window) { drag.window.x = drag.x; drag.window.y = drag.y; }
    else if (drag.file) {
      if (drag.moved) {                                  /* onto a folder, a folder's window, the disk or the Trash */
        var on = S.hits.filter(inside).filter(function (x) { return x.drop !== undefined; }).pop();
        if (on && on.drop && on.drop !== drag.file) S.finder.move(drag.file, on.drop);
      } else if (S.sel === drag.act.id && !S.touch && m.y >= drag.act.y + 31 && S.finder.sinceClick() > 600) S.finder.startRename(drag.file);
      else drag.act.act();
    }
    else if (drag.icon && drag.moved) { if (S.finder.dropDesk(drag.icon, m)) host.eject(); }
    else if (drag.act && inside(drag.act)) drag.act.act();
  });
  screen.addEventListener("pointercancel", cancel);
  screen.addEventListener("mousedown", function (e) { e.preventDefault(); });          /* a click keeps the text field's focus */
  screen.addEventListener("wheel", function (e) {
    host.point(e); e.preventDefault();
    var own = S.hits.filter(function (x) { return x.wheel && inside(x); }).pop(), over = under();
    if (own && over && own.win === over.win) return own.wheel(e.deltaY, mods(e));
    var h = S.hits.filter(function (x) { return x.win && inside(x); }).pop(); if (!h) return;
    wheel += e.deltaY; var n = Math.trunc(wheel / 40); if (!n) return; wheel -= n * 40;
    var f = S.hits.filter(function (x) { return x.field && inside(x); }).pop();
    if (S.modal && S.modal.wheel) S.modal.wheel(n); else if (f) f.field.scroll += n; else S.wm.scrollBy(h.win, n);
  }, { passive: false });

  /* what an app is told of a key: plain data; it returns true when the key was its own */
  function plain(e) { return { key: e.key, code: e.code, text: e.key.length === 1 && !e.ctrlKey && !e.metaKey ? e.key : "", repeat: e.repeat, mods: { shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey } }; }
  function key(e) {
    if (e.isComposing) return;
    var modal = S.modal;
    if (modal) {
      if (e.key === "Escape" || (e.key === "." && (e.metaKey || e.ctrlKey))) { e.preventDefault(); return modal.cancel(); }
      if (e.key === "Enter") { e.preventDefault(); return modal.ok(); }
      if (e.key === "Tab") e.preventDefault();
      if (modal.key) modal.key(e);
      return;
    }
    if (S.finder.renaming() && (e.key === "Escape" || e.key === "Enter")) { e.preventDefault(); return S.finder.stopRename(e.key === "Enter"); }
    if (!host.ready()) return e.key === "Escape" ? host.quit() : host.skipBoot();
    var front = S.wm.top();
    if (e.key === "Escape") {                                  /* the app in front has the first say */
      if (front && front.inst && front.inst.key && front.inst.key(plain(e)) === true) return e.preventDefault();
      if (front && front.full) { front.full = false; return e.preventDefault(); }
      return host.quit();
    }
    /* command keys. In a text field, undo, cut, copy, paste and select all stay the browser's own */
    if ((e.metaKey || e.ctrlKey) && e.key.length === 1) {
      var letter = e.key.toLowerCase(), item = !(S.kit.typing() && "zxcva".indexOf(letter) >= 0) && S.menus.find(letter, e.shiftKey);
      if (item) { e.preventDefault(); return item[1](); }
    }
    if (S.keyClick && S.kit.typing() && !e.metaKey && !e.ctrlKey && (e.key.length === 1 || e.key === "Backspace" || e.key === "Enter")) S.sound.play("click", false, .6);
    var w = S.wm.top();
    if (w && w.dir && !S.kit.typing() && S.finder.selected()) {                  /* as on a Mac: Return renames */
      if (e.key === "Enter") { e.preventDefault(); return S.finder.startRename(); }
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); return S.finder.toTrash(); }
    }
    if (e.key === "Tab" || (!S.kit.typing() && /^( |Arrow|Page|Home|End)/.test(e.key))) e.preventDefault();   /* the page behind stays put */
    if (w && w.inst && w.inst.key && w.inst.key(plain(e)) === true) e.preventDefault();
    var f = S.kit.typing(); if (f && !e.defaultPrevented) S.kit.keys(f, e);
  }
  function keyup(e) { var w = S.wm.top(); if (w && w.inst && w.inst.keyup) w.inst.keyup(plain(e)); }
  addEventListener("keydown", key); addEventListener("keyup", keyup);
  return { remove: function () { removeEventListener("keydown", key); removeEventListener("keyup", keyup); } };
};
/* The Finder: the desktop with its disks and Trash, folder windows, icons, dragging, and the file operations. */
window.GZYFINDER = function (S) {
  var d = S.draw, box = d.box, text = d.text, width = d.width, dots = d.dots;
  var TRASH = "/.Trash", SYSTEM = "/floppy/System Folder";
  var shown = 0, lastClick = { id: null, t: 0 }, renaming = null;
  var clip = null, undo = null, cameFrom = {};                  /* the file cut or copied; the last move to the Trash */
  function wm() { return S.wm; }
  function fs() { return S.fs; }

  function onFloppy(path) { return path === "/floppy" || String(path).indexOf("/floppy/") === 0; }
  function join(dir, name) { return (dir === "/" ? "" : dir) + "/" + name; }
  function parentOf(path) { return path.slice(0, path.lastIndexOf("/")) || "/"; }
  function nameOf(path) { return path.slice(path.lastIndexOf("/") + 1); }
  function visible(list) { return list.filter(function (f) { return f.name !== ".folder"; }); }
  function beep() { S.sound.play("ready"); }

  /* ---------- the windows of the disks and folders ---------- */
  function folderWin(dir) {                                        /* made when it is first needed */
    if (dir === "/") return wm().byId("hd");
    if (dir === TRASH) return wm().byId("trash");
    var w = wm().byId("dir:" + dir);
    if (!w) {
      var n = dir.split("/").length;
      w = wm().make("dir:" + dir, nameOf(dir), 40 + n * 22, 40 + n * 18, 290, 120, [["folder", null]]);
      w.dir = dir; w.locked = onFloppy(dir); w.resizable = true; wm().place(w); wm().add(w);
    }
    return w;
  }
  function handles(app, ext) { return (app.documents || []).some(function (d) { return d.ext === ext; }); }
  /* what a file is called, by the app that opens it */
  function kindOf(ext) {
    var found = null; wm().all.forEach(function (w) { ((w.app && w.app.documents) || []).forEach(function (d) { if (!found && d.ext === ext) found = d.kind; }); });
    return found || "document";
  }
  function openFolder(dir) { wm().open(folderWin(dir).id); }
  function openFile(path) {
    var ext = path.slice(path.lastIndexOf(".") + 1), w = wm().all.filter(function (o) { return o.app && handles(o.app, ext); })[0];
    if (!w) return beep();
    if (w.app.windows === "many") return wm().openDocument(w.app, path);
    wm().give(w, path); wm().open(w.id);
  }
  /* an icon's id: a window, or "path:/..." */
  function open(id, hops) {
    if (id.indexOf("path:") !== 0) return wm().open(id);
    if (/\.alias$/.test(id)) {
      var target = aliases[id.slice(5)];
      if (!target || (hops || 0) > 4 || (target.indexOf("path:") === 0 ? !fs().has(target.slice(5)) : !wm().byId(target))) return S.dialogs.alert("The original item could not be found.");
      return open(target, (hops || 0) + 1);
    }
    var path = id.slice(5), listed = path === "/" ? null : fs().cached(parentOf(path), { hidden: true }).filter(function (f) { return f.path === path; })[0];
    if (listed) { if (listed.kind === "folder") openFolder(path); else openFile(path); }
  }
  /* as on the real thing: one click selects, a second one opens; a finger tap opens at once */
  function clickIcon(id) {
    var now = S.clock.now(), twice = S.touch || (lastClick.id === id && now - lastClick.t < S.doubleClick);
    S.sel = id; lastClick = { id: id, t: now }; if (twice) { lastClick.id = null; open(id); }
  }

  /* ---------- icons ---------- */
  /* a long name breaks at a space or after a hyphen; what still does not fit is cut */
  function twoLines(label) {
    function cut(l) { return l.length > 13 ? l.slice(0, 12) + "." : l; }             /* "presentations" */
    if (label.length <= 13) return [label];
    var at = Math.max(label.lastIndexOf(" ", 13), label.lastIndexOf("-", 12));
    return at > 0 ? [label.slice(0, label.charAt(at) === "-" ? at + 1 : at), cut(label.slice(at + 1))] : [cut(label)];
  }
  function iconButton(shape, label, cx, y, act, clip) {
    var c = S.c, names = twoLines(label), on = S.sel === act.id, opened = wm().all.some(function (w) { return w.id === act.id && w.open; });
    d.icon(shape, cx - 16, y, 2, on ? c.accent : colour(act.id) || c.paper);
    if (opened) dots(cx - 16, y, 32, 30, c.paper);                               /* an opened icon is greyed */
    names.forEach(function (l, i) {
      var tw = width(l);
      box(cx - tw / 2 - 2, y + 31 + i * 11, tw + 4, 12, on ? c.ink : c.paper);
      name(l, cx - tw / 2, y + 32 + i * 11, on ? c.paper : c.ink, act.alias);
    });
    var hit = { x: cx - 34, y: y, w: 68, h: 46 + (names.length - 1) * 11, act: function () { clickIcon(act.id); }, clip: clip, id: act.id };
    if (act.drop) hit.drop = act.drop;
    if (act.file) { hit.file = act.file; hit.icon = shape; hit.win = act.win; }
    S.hits.push(hit);
    return hit;
  }
  /* icons in rows; `arrived`: how many are read so far; returns the height */
  function grid(w, list, x, y, wide, area, arrived) {
    var per = Math.max(1, Math.floor(wide / 68));
    list.slice(0, arrived).forEach(function (p, i) {
      var cx = x + wide / per * (i % per + .5), top = y + Math.floor(i / per) * 58, editing = renaming && renaming.path === p.item;
      iconButton(p.icon, editing ? " " : p.label, cx, top, { id: p.id, file: p.item, win: w, drop: p.drop, alias: p.alias }, area);
      if (editing) editField(w, Math.round(cx - 42), top + 29, 84, area);
    });
    return Math.ceil(list.length / per) * 58;
  }
  /* ---------- labels and aliases: facts about icons, kept by the Finder in /system ---------- */
  var LABELS = [["None", null], ["Essential", "#e8762c"], ["Hot", "#e0322b"], ["In Progress", "#d94f91"], ["Cool", "#38a6d8"], ["Personal", "#3566d6"], ["Project 1", "#2e9a55"], ["Project 2", "#8a5a2b"]];
  var labels = {}, aliases = {};                       /* icon id -> label number; alias file's path -> the id it stands for */
  function keep(name, value) { fs().write("/system/" + name + ".json", JSON.stringify(value)).catch(function () {}); }
  function recall() {
    [["labels", labels], ["aliases", aliases]].forEach(function (k) {
      fs().read("/system/" + k[0] + ".json").then(function (t) { var o = JSON.parse(t); for (var key in o) k[1][key] = o[key]; }).catch(function () {});
    });
  }
  /* what was renamed or moved keeps its label, and aliases still find it */
  function moved(from, to) {
    function now(p) { return p === from ? to : p.indexOf(from + "/") ? p : to + p.slice(from.length); }
    function id(i) { return i.indexOf("path:") === 0 ? "path:" + now(i.slice(5)) : i; }
    var l = {}, al = {};
    Object.keys(labels).forEach(function (k) { l[id(k)] = labels[k]; delete labels[k]; });
    Object.keys(aliases).forEach(function (k) { al[now(k)] = id(aliases[k]); delete aliases[k]; });
    Object.assign(labels, l); Object.assign(aliases, al); keep("labels", labels); keep("aliases", aliases);
  }

  /* ---------- what is in a folder ---------- */
  function builtIn(p) {                                /* [id, icon, name] */
    var w = wm().byId(p[0]), kind = w && w.app ? "application program" : w && w.items[0] && w.items[0][0] === "folder" ? "folder" : "document";
    return { icon: p[1], label: p[2], id: p[0], kind: kind, size: 0, modified: 0 };
  }
  function fileItem(f) {
    var alias = f.ext === "alias", target = alias && aliases[f.path];
    var icon = f.kind === "folder" ? "folder" : "doc";
    if (target) { var w = wm().byId(target); icon = w && w.app && w.app.icon ? "app:" + target : (w && w.items[0] && w.items[0][0] === "folder") || (target.indexOf("path:") === 0 && fs().has(target.slice(5)) && !/\.[a-z]+$/.test(target)) ? "folder" : "doc"; }
    return { icon: icon, label: f.name.replace(/\.(txt|alias)$/, ""), id: "path:" + f.path, item: f.path, drop: f.kind === "folder" ? f.path : null, alias: alias,
             kind: f.kind === "folder" ? "folder" : alias ? "alias" : kindOf(f.ext), size: f.size || 0, modified: f.modified || 0 };
  }
  var ORDER = {
    name: function (a, b) { return a.label.localeCompare(b.label); },
    size: function (a, b) { return b.size - a.size || ORDER.name(a, b); },
    kind: function (a, b) { return a.kind.localeCompare(b.kind) || ORDER.name(a, b); },
    label: function (a, b) { return (labels[a.id] || 9) - (labels[b.id] || 9) || ORDER.name(a, b); },
    date: function (a, b) { return b.modified - a.modified || ORDER.name(a, b); }
  };
  function sizeText(n, kind) { return kind === "folder" || !n ? "--" : n < 1024 ? "1K" : Math.round(n / 1024) + "K"; }
  /* an alias's name leans */
  function name(t, x, y, color, alias) {
    if (!alias) return text(t, x, y, color);
    var g = S.g; g.save(); g.transform(1, 0, -.3, 1, .3 * (y + 8), 0); text(t, x, y, color); g.restore();
  }
  function colour(id) { return LABELS[labels[id] || 0][1]; }
  function editField(w, x, y, width_, area) {
    S.kit.drawField(renaming.field, x, y, width_, 18, S.c, box);
    S.hits.push({ x: x, y: y, w: width_, h: 18, win: w, clip: area, field: renaming.field });
  }
  /* one line of a list, or a small icon with its name beside it */
  function row(w, p, x, y, width_, area, columns) {
    var c = S.c, on = S.sel === p.id, editing = renaming && renaming.path === p.item;
    if (on) box(x, y, width_, 14, c.ink);
    d.icon(p.icon === "folder" ? "s-folder" : "s-doc", x + 2, y + 2, 1, colour(p.id) || (on ? c.ink : c.paper), on ? c.paper : c.ink);
    var ink = on ? c.paper : c.ink, room = columns && columns.length ? columns[0][1] - x - 20 : width_ - 18, t = p.label;
    while (t.length > 1 && width(t) > room) t = t.slice(0, -1);
    if (!editing) name(t, x + 16, y + 3, ink, p.alias);
    (columns || []).forEach(function (col) { text(col[0](p), col[1], y + 3, on ? c.paper : c.quiet); });
    var hit = { x: x, y: y, w: width_, h: 14, win: w, clip: area, id: p.id, act: function () { clickIcon(p.id); } };
    if (p.drop) hit.drop = p.drop;
    if (p.item) { hit.file = p.item; hit.icon = p.icon; }
    S.hits.push(hit);
    if (editing) editField(w, x + 14, y - 2, Math.min(120, room + 6), area);
  }
  function listView(w, all, x, y, wide, area, arrived) {
    var c = S.c, date = function (p) { if (!p.modified) return "--"; var t = new Date(p.modified); return t.getDate() + " " + "JanFebMarAprMayJunJulAugSepOctNovDec".substr(t.getMonth() * 3, 3); };
    var defs = [["size", "Size", 38, function (p) { return sizeText(p.size, p.kind); }], ["kind", "Kind", 84, function (p) { return p.kind.replace("application program", "application").replace("text document", "document"); }],
      ["label", "Label", 70, function (p) { return LABELS[labels[p.id] || 0][1] ? LABELS[labels[p.id]][0] : "--"; }], ["date", "Modified", 56, date]];
    var want = w.view === "label" ? ["label", "size"] : ["size", "kind", "date"], columns = [], at = x + wide;
    defs.filter(function (def) { return want.indexOf(def[0]) >= 0; }).reverse().forEach(function (def) { if (at - def[2] > x + 120) { at -= def[2]; columns.unshift([def[3], at, def[1], def[0]]); } });
    [["Name", x + 16, "name"]].concat(columns.map(function (col) { return [col[2], col[1], col[3]]; })).forEach(function (h) {
      text(h[0], h[1], y, c.ink); if (w.view === h[2]) box(h[1], y + 11, width(h[0]), 1, c.ink);
      S.hits.push({ x: h[1], y: y - 2, w: width(h[0]) + 6, h: 14, win: w, clip: area, act: function () { w.view = h[2]; } });
    });
    y += 15;
    all.slice(0, arrived).forEach(function (p, i) { row(w, p, x, y + i * 14, wide, area, columns); });
    return y + all.length * 14;
  }
  /* what is in a folder window: the line with the count, then the items in the window's view.
     fixed: built-in entries [id, icon, name] */
  function contents(w, fixed, x, y, wide, area, got, bar) {
    var c = S.c, view = w.view || "icon";
    var found = !w.dir ? [] : fs().cached(w.dir, { hidden: w.dir === TRASH }).filter(function (f) { return f.name.charAt(0) !== "."; }).map(fileItem);
    var all = (fixed || []).map(builtIn).concat(found);
    if (ORDER[view]) all.sort(ORDER[view]);
    text(all.length + (all.length === 1 ? " item" : " items"), x - 2, y, c.quiet);
    if (w.locked) text("locked", x + wide - width("locked"), y, c.quiet);
    if (w.dir === "/") {
      var k = function (n) { return (n && n < 10240 ? (n / 1024).toFixed(1) : Math.round(n / 1024)) + "K"; }, mid = k(fs().used()) + " in disk", free = k(S.capacity - fs().used()) + " free";
      text(mid, x + Math.round((wide - width(mid)) / 2), y, c.quiet); text(free, x + wide - width(free), y, c.quiet);
    }
    box(w.x + 1, y + 11, w.w - 2 - bar, 1, c.quiet); y += 17;
    if (!all.length) { text(w.dir === TRASH ? "The Trash is empty." : "This folder is empty.", x, y, c.quiet); return y + wm().LINE; }
    var arrived = Math.floor(got * all.length);
    if (view === "icon") return y + grid(w, all, x, y, wide, area, arrived);
    if (view === "small") {
      var per = Math.max(1, Math.floor(wide / 100));
      all.slice(0, arrived).forEach(function (p, i) { row(w, p, x + Math.floor(wide / per) * (i % per), y + Math.floor(i / per) * 15, Math.floor(wide / per) - 4, area); });
      return y + Math.ceil(all.length / per) * 15;
    }
    return listView(w, all, x, y, wide, area, arrived);
  }

  /* ---------- the desktop ---------- */
  var desk = [{ id: "root", icon: "disk", label: S.names.floppy }, { id: "hd", icon: "hd", label: S.names.hd, drop: "/" }, { id: "trash", icon: "trash", label: "Trash", drop: TRASH }];
  function deskHome() { desk[0].x = S.W - 30; desk[0].y = S.tall ? 22 : 24; desk[1].x = S.W - 30; desk[1].y = desk[0].y + 52; desk[2].x = S.W - 30; desk[2].y = S.H - 52; }
  function drawIcons() {
    desk[2].icon = visible(fs().cached(TRASH, { hidden: true })).length ? "trashfull" : "trash";
    desk.slice(0, shown).forEach(function (i) { iconButton(i.icon, i.label, i.x, i.y, { id: i.id, drop: i.drop }).desk = i; });
  }
  /* an icon of the desktop was dragged and let go: true if the disk went to the Trash (that is how you eject) */
  function dropDesk(icon, mouse) {
    var bin = desk[2];
    if (icon === desk[0] && Math.abs(mouse.x - bin.x) < 24 && Math.abs(mouse.y - bin.y - 16) < 28) return true;
    if (icon !== bin) { icon.x = Math.round(Math.max(20, Math.min(S.W - 20, mouse.x))); icon.y = Math.round(Math.max(18, Math.min(S.H - 46, mouse.y - 16))); }
    return false;
  }

  /* ---------- files and folders ---------- */
  function selected() { return S.sel && S.sel.indexOf("path:") === 0 && fs().has(S.sel.slice(5)) ? S.sel.slice(5) : null; }
  function frontFolder() {
    var f = wm().all.filter(function (w) { return w.open && w.dir; }).sort(function (a, b) { return b.z - a.z; })[0];
    return f && f.dir.indexOf(TRASH) !== 0 && !onFloppy(f.dir) ? f.dir : "/";
  }
  function isFolder(path) { return fs().cached(parentOf(path), { hidden: true }).some(function (f) { return f.path === path && f.kind === "folder"; }); }
  /* a copy leaves the machine, as a download of the browser's */
  function download() {
    var path = selected(); if (!path) return beep();
    fs().readBytes(path).then(function (bytes) {
      var a = document.createElement("a"), url = URL.createObjectURL(new Blob([bytes]));
      a.href = url; a.download = nameOf(path); document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    }).catch(function (e) { S.dialogs.alert(e.message); });
  }
  function startRename(path) {
    path = path || selected(); if (!path || onFloppy(path)) return beep();
    stopRename(true);
    var field = S.kit.make({ single: true, centre: true, label: "name" }, folderWin(parentOf(path)));
    field.value = nameOf(path).replace(/\.(txt|alias)$/, ""); field.el.select();
    renaming = { path: path, field: field }; S.sel = "path:" + path; field.focus();
  }
  function stopRename(commit) {
    var r = renaming; if (!r) return; renaming = null;
    var name = fs().clean(r.field.value);
    S.kit.drop(r.field);
    if (!commit || !name) return;
    name += (/\.(txt|alias)$/.exec(r.path) || [""])[0];
    var to = join(parentOf(r.path), name);
    if (to !== r.path) fs().rename(r.path, to).then(function () { S.sel = "path:" + to; }, beep);
  }
  function move(path, dir) {
    if (parentOf(path) === dir) return;
    if (onFloppy(path)) return dir === TRASH ? beep() : void fs().copy(path, fs().unused(dir, nameOf(path))).catch(beep);    /* across disks: a copy */
    var to = dir === TRASH ? fs().unused(dir, nameOf(path)) : join(dir, nameOf(path));
    fs().rename(path, to).then(function () { S.sel = null; if (dir === TRASH) { undo = { from: path, to: to }; cameFrom[to] = path; } }, beep);
  }
  /* back out of the Trash, to where it was */
  function putBack(path) {
    var was = cameFrom[path], dir = was ? parentOf(was) : "/", to = fs().unused(dir, was ? nameOf(was) : nameOf(path));
    fs().rename(path, to).then(function () { delete cameFrom[path]; if (undo && undo.to === path) undo = null; S.sel = "path:" + to; }, beep);
  }
  function paste() {
    if (!clip || !fs().has(clip.path)) return beep();
    var dir = frontFolder(), to = fs().unused(dir, nameOf(clip.path));
    if (!clip.cut) return void fs().copy(clip.path, to).catch(beep);
    var from = clip.path; clip = null; if (parentOf(from) !== dir) fs().rename(from, to).catch(beep);
  }
  function newFolder() {
    var dir = frontFolder(), path = fs().unused(dir, "untitled folder");
    openFolder(dir);
    fs().mkdir(path).then(function () { startRename(path); }, beep);
  }
  function getInfo() {
    var p = selected(); if (!p) return beep();
    fs().stat(p).then(function (f) {
      var files = f.kind === "folder" ? fs().cached(p, { deep: true }) : [f], n = files.reduce(function (a, x) { return a + x.size; }, 0);
      var lines = [f.name.replace(/\.txt$/, ""), "Kind: " + (f.kind === "folder" ? "folder, " + files.length + (files.length === 1 ? " file" : " files") : kindOf(f.ext)),
        "Size: " + (n < 1024 ? n + " characters" : (n / 1024).toFixed(1) + "K"), "Where: " + (parentOf(p) === "/" ? S.names.hd : parentOf(p).replace(/^\/floppy/, S.names.floppy).replace(/^\//, ""))];
      if (f.modified) lines.push("Modified: " + new Date(f.modified).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }));
      S.dialogs.alert(lines.join("\n"));
    });
  }
  function duplicate() { var p = selected(); if (!p) return beep(); fs().copy(p, fs().unused(parentOf(p), nameOf(p))).catch(beep); }
  function toTrash() { var p = selected(); if (!p) return beep(); move(p, TRASH); }
  function emptyTrash() {
    var list = visible(fs().cached(TRASH, { hidden: true }));
    if (!list.length) return beep();
    var n = visible(fs().cached(TRASH, { deep: true, hidden: true })).length;
    S.dialogs.confirm("The Trash contains " + n + (n === 1 ? " file" : " files") + ". Remove for good?", [{ label: "Cancel", cancel: true }, { label: "OK", def: true, fn: function () {
      list.reduce(function (done, f) { return done.then(function () { return fs().remove(f.path); }); }, Promise.resolve()).catch(beep); } }]);
  }
  function makeAlias() {
    var target = S.sel; if (!target) return beep();
    var path = target.indexOf("path:") === 0 ? target.slice(5) : null, dir = path && !onFloppy(path) ? parentOf(path) : "/";
    var w = path ? null : wm().byId(target), title = path ? nameOf(path).replace(/\.(txt|alias)$/, "") : w.title;
    var to = fs().unused(dir, fs().clean(title + " alias") + ".alias");
    aliases[to] = target; keep("aliases", aliases);
    fs().write(to, "").then(function () { openFolder(dir); S.sel = "path:" + to; }, beep);
  }
  /* everything with a name, for Find: [id, name, the folder that shows it] */
  function everything() {
    var out = [], seen = {};
    wm().all.forEach(function (w) { (w.items || []).forEach(function (it) { if (it[0] === "folder" && it[1]) it[1].forEach(function (p) { out.push([p[0], p[2], w.id]); }); }); });
    fs().cached("/", { deep: true }).forEach(function (f) {
      var parts = f.path.slice(1).split("/"), at = "";
      parts.forEach(function (part, i) { var dir = at || "/"; at += "/" + part; if (!seen[at]) { seen[at] = 1; out.push(["path:" + at, part.replace(/\.(txt|alias)$/, ""), dir]); } });
    });
    return out;
  }
  var found = { text: "", at: -1 };
  function showFound() {
    var t = found.text.toLowerCase(), hits = everything().filter(function (e) { return e[1].toLowerCase().indexOf(t) >= 0; });
    if (!t || !hits.length) return beep();
    found.at = (found.at + 1) % hits.length;
    var h = hits[found.at];
    if (wm().byId(h[2])) wm().open(h[2]); else openFolder(h[2]);
    S.sel = h[0];
  }
  function find() {
    var d_ = { w: 248, h: 82 }, field = S.kit.make({ single: true, label: "find" }, d_);
    field.value = found.text; field.el.select();
    function close() { S.kit.drop(field); S.dialogs.show(null); }
    d_.draw = function (ui) {
      ui.text("Find:", 12, 16, ui.c.ink); ui.field(field, 52, 10, ui.w - 64, 22);
      ui.button("Cancel", ui.w - 140, ui.h - 28, 58, 17, close);
      ui.button("Find", ui.w - 70, ui.h - 28, 56, 17, d_.ok, { def: true });
    };
    d_.ok = function () { found = { text: field.value.trim(), at: -1 }; close(); showFound(); };
    d_.cancel = close;
    S.dialogs.show(d_); field.focus();
  }
  function findAgain() { if (found.text) showFound(); else find(); }
  function printable() { var p = selected(); return p && /\.txt$/.test(p) ? p : null; }
  function printSelected() { var p = printable(); if (!p) return beep(); fs().read(p).then(function (t) { S.print(nameOf(p).replace(/\.txt$/, ""), t); }, beep); }

  /* folder windows follow their folder when it is renamed or moved, and close when it is gone */
  function follow(e) {
    if (e.type === "rename") moved(e.from, e.path);
    wm().all.forEach(function (w) {
      if (!w.dir || w.dir === "/" || w.dir === TRASH || onFloppy(w.dir)) return;
      var from = e.type === "rename" ? e.from : e.type === "remove" ? e.path : null;
      if (from === null || (w.dir !== from && w.dir.indexOf(from + "/"))) return;
      if (e.type === "rename" && e.path.indexOf(TRASH + "/")) { w.dir = e.path + w.dir.slice(from.length); w.id = "dir:" + w.dir; w.title = nameOf(w.dir); }
      else { w.open = false; w.dir = ""; w.id = "gone"; }
    });
  }

  /* ---------- the windows that are there from the start ---------- */
  /* the setup says which apps and panels there are, what lies on the floppy, and may add text windows */
  function setup(data, all) {
    var make = wm().make, cfg = data.config;
    var apps = all.filter(function (a) { return (a.place === "panel" ? cfg.panels : cfg.apps).indexOf(a.id) >= 0; });
    function entries(ids) { return ids.map(function (id) { return apps.filter(function (a) { return a.id === id; })[0]; }).filter(Boolean)
      .map(function (a) { return [a.id, a.icon ? "app:" + a.id : "doc", a.name]; }); }
    apps.forEach(function (a) { if (a.icon) d.ICONS["app:" + a.id] = a.icon; });
    var built = { who: ["who", "doc", "whoami"], projects: ["projects", "folder", "projects"], cv: ["cv", "doc", "cv"], contact: ["contact", "mail", "contact"], system: ["system", "folder", "System Folder"] };
    (cfg.windows || []).forEach(function (w, i) { built[w.id] = [w.id, "doc", w.title]; wm().add(make(w.id, w.title, 80 + i * 20, 70 + i * 16, 280, 120, [["text", w.text]])); });
    [make("who", "whoami", 60, 206, 250, 96, [["text", data.whoami]]),
     make("root", S.names.floppy, 26, 24, 310, 170, [["folder", cfg.floppy.map(function (id) { return built[id]; })]]),
     make("hd", S.names.hd, 90, 80, 290, 150, [["folder", [["apps", "folder", "apps"]]]]),
     make("system", "System Folder", 60, 110, 280, 120, [["folder", [["panels", "folder", "Control Panels"]]]]),
     make("panels", "Control Panels", 60, 130, 390, 112, [["folder", entries(cfg.panels)]]),
     make("apps", "apps", 60, 96, 310, 178, [["folder", entries(cfg.apps)]]),
     make("trash", "Trash", 190, 180, 280, 110, [["folder", null]]),
     make("projects", "projects", 26, 150, 268, 112, [["folder", data.projects.map(function (p) { return [p.id, p.icon, p.title]; })]]),
     make("cv", "cv", 150, 90, 200, 64, [["text", "[ cv: coming ]"]]),
     make("contact", "contact", 120, 80, 280, 168, [["text", "How to reach me."]]
       .concat(data.contact.addresses.map(function (a) { return ["address", a[0], a[1]]; }))
       .concat(data.contact.links.map(function (url) { return ["out", "> " + url.replace(/^https:\/\//, ""), url]; }))),
     make("about", "About " + S.names.floppy, 100, 70, 250, 110, [["big", S.names.floppy + " 1.0"], ["text", "Drag windows by the title bar. View changes the look and the CRT."]])
    ].forEach(wm().add);
    data.projects.forEach(function (p, i) {
      wm().add(make(p.id, p.title, 96 + i * 22, 26 + i * 8, 300, 276, [["text", p.summary], ["video", p.video], ["tags", p.tags], ["quiet", "Status: " + p.status], ["link", "> open the project page", "../" + p.page]]));
    });
    wm().byId("hd").dir = "/"; wm().byId("trash").dir = TRASH; wm().byId("system").dir = SYSTEM;
    wm().byId("root").locked = wm().byId("system").locked = true;                 /* the floppy is write-protected */
    wm().all.forEach(function (w) { if (w.id !== "about") w.resizable = true; });   /* every Finder window (System 7) */
    apps.forEach(function (a) {
      var home = wm().fit(a), w = make(a.id, a.name, home[0], home[1], home[2], home[3], []);
      w.app = a; w.resizable = !!a.resizable; wm().add(w);
    });
    wm().placeAll(); deskHome();
  }

  return {
    SYSTEM: SYSTEM, TRASH: TRASH, onFloppy: onFloppy, setup: setup, contents: contents, open: open, openFolder: openFolder, follow: follow,
    drawIcons: drawIcons, showDesk: function (n) { shown = n === undefined ? desk.length : n; }, deskHome: deskHome, dropDesk: dropDesk,
    relayout: function () {                       /* the desktop's icons, on a screen of another shape */
      deskHome();
      desk.slice(3).forEach(function (i) { i.x = Math.min(i.x, S.W - 20); i.y = Math.min(i.y, S.H - 46); });
    },
    selected: selected, move: move, startRename: startRename, stopRename: stopRename, renaming: function () { return renaming; },
    sinceClick: function () { return S.clock.now() - lastClick.t; },
    /* the File and Edit menus when a Finder window (or nothing) is in front: what cannot be done now is grey */
    menu: function () {
      var p = selected(), w = wm().top(), inTrash = !!p && p.indexOf(TRASH + "/") === 0, fixed = !p || onFloppy(p);
      return [["New Folder", newFolder, { off: !!w && !!w.dir && (w.dir === TRASH || onFloppy(w.dir)) }],
        ["Open", function () { open(S.sel); }, { off: !S.sel, key: "o" }],
        ["Print...", printSelected, { off: !printable(), key: "p" }],
        ["Save to Your Computer...", download, { off: !p || isFolder(p) }],
        ["Close Window", function () { wm().close(wm().top()); }, { off: !w }], ["-"],
        ["Get Info", getInfo, { off: !p, key: "i" }], ["Sharing...", beep, { off: true }],
        ["Duplicate", duplicate, { off: fixed || inTrash, key: "d" }], ["Make Alias", makeAlias, { off: !S.sel || inTrash }],
        ["Rename", function () { startRename(); }, { off: fixed || inTrash }],
        inTrash ? ["Put Away", function () { putBack(p); }] : ["Move to Trash", toTrash, { off: fixed }], ["-"],
        ["Find...", find, { key: "f" }], ["Find Again", findAgain, { off: !found.text, key: "g" }]];
    },
    editMenu: function () {
      var p = selected(), canUndo = !!undo && fs().has(undo.to), fixed = !p || onFloppy(p);
      return [[canUndo ? "Undo Move" : "Can't Undo", function () { putBack(undo.to); }, { off: !canUndo, key: "z" }], ["-"],
        ["Cut", function () { clip = { path: p, cut: true }; }, { off: fixed, key: "x" }],
        ["Copy", function () { clip = { path: p, cut: false }; }, { off: !p, key: "c" }],
        ["Paste", paste, { off: !clip || !fs().has(clip.path), key: "v" }],
        ["Clear", toTrash, { off: fixed || p.indexOf(TRASH + "/") === 0 }]];
    },
    recall: recall,
    /* how the front folder window shows what is in it */
    viewMenu: function () {
      var w = wm().top(), folder = w && !w.app && w.items[0] && w.items[0][0] === "folder" ? w : null;
      return [["by Small Icon", "small"], ["by Icon", "icon"], ["by Name", "name"], ["by Size", "size"], ["by Kind", "kind"], ["by Label", "label"], ["by Date", "date"]].map(function (v) {
        return [v[0], function () { folder.view = v[1]; folder.scroll = 0; }, { off: !folder, mark: !!folder && (folder.view || "icon") === v[1] }];
      });
    },
    labelMenu: function () {
      return LABELS.map(function (l, i) {
        return [l[0], function () { if (i) labels[S.sel] = i; else delete labels[S.sel]; keep("labels", labels); }, { off: !S.sel, mark: !!S.sel && (labels[S.sel] || 0) === i, color: l[1] }];
      });
    },
    trashEmpty: function () { return !visible(fs().cached(TRASH, { hidden: true })).length; },
    toTrash: toTrash, emptyTrash: emptyTrash
  };
};
/* The Menu Manager: the menu bar, the clock, and pulling a menu down. bar() gives the menus of whoever is in front:
   [[title, items]]; items may be a function, asked each time. An item is [label, fn, {off, mark, key, shift, color}]:
   greyed, check-marked, a command key (with shift), a colour swatch. ["-"] is a line, [label, [items]] a submenu. */
window.GZYMENUS = function (S, bar) {
  var box = S.draw.box, text = S.draw.text, width = S.draw.width, open = null, sub = -1, blink = null, items = [];
  function list(m) { return typeof m[1] === "function" ? m[1]() : m[1]; }
  function pull(title) { var m = bar().filter(function (x) { return x[0] === title; })[0]; if (!m) return; items = list(m); open = title; sub = -1; }
  function isSub(it) { return !!it && Array.isArray(it[1]); }
  function live(it) { return !!it && it[0] !== "-" && !(it[2] && it[2].off); }
  /* the command key: a four-looped knot, then the letter */
  var KNOT = [".#...#.", "#.#.#.#", ".#####.", "..#.#..", ".#####.", "#.#.#.#", ".#...#."];
  function panel(x, y, list_, parent) {
    var c = S.c, mouse = S.mouse, w = 100;
    list_.forEach(function (it) { w = Math.max(w, width(it[0]) + (it[2] && it[2].key ? 48 : 24)); });
    x = Math.min(x, S.W - w - 3);
    box(x + 2, y + 2, w, list_.length * 14 + 4, "#000"); box(x, y, w, list_.length * 14 + 4, c.paper, c.ink);
    list_.forEach(function (it, i) {
      var at = y + 2 + i * 14, o = it[2] || {};
      S.hits.push({ x: x, y: at, w: w, h: 14, menu: true, item: i, parent: parent });
      if (it[0] === "-") { for (var d = x + 2; d < x + w - 2; d += 3) box(d, at + 6, 2, 1, c.quiet); return; }
      var h = live(it) && mouse.x > x && mouse.x < x + w && mouse.y >= at && mouse.y < at + 14;
      if (parent === undefined && h) sub = isSub(it) ? i : -1;
      if (parent === undefined && sub === i) h = true;
      if (blink) h = blink.i === i && blink.parent === parent && Math.floor((S.clock.now() - blink.t0) / 60) % 2 === 0;
      if (h) box(x + 1, at, w - 2, 14, c.ink);
      var ink = o.off ? c.quiet : h ? c.paper : c.ink;
      if (o.mark) [[0, 3], [1, 4], [2, 5], [3, 4], [4, 3], [5, 2], [6, 1]].forEach(function (p) { box(x + 4 + p[0], at + 3 + p[1], 1, 2, ink); });
      text(it[0], x + 14, at + 2, ink);
      if (o.color) box(x + w - 18, at + 3, 9, 9, o.color, ink);
      if (isSub(it)) for (var r = 0; r < 4; r++) box(x + w - 10 + r, at + 3 + r, 1, 7 - 2 * r, ink);
      if (o.key) {
        var left = x + w - (o.shift ? 32 : 24);
        if (o.shift) [[2, 0, 1], [1, 1, 3], [0, 2, 5], [1, 3, 3], [1, 4, 3]].forEach(function (p) { box(left + p[0], at + 4 + p[1], p[2], 1, ink); });
        KNOT.forEach(function (r_, j) { for (var q = 0; q < r_.length; q++) if (r_[q] === "#") box(x + w - 24 + q, at + 3 + j, 1, 1, ink); });
        text(o.key.toUpperCase(), x + w - 13, at + 2, ink);
      }
    });
    return w;
  }
  return {
    isOpen: function () { return open; },
    pull: pull,
    close: function () { open = null; },
    /* the item a command key stands for, if it can be chosen now */
    find: function (key, shift) {
      var found = null;
      function walk(list_) { list_.forEach(function (it) { if (isSub(it)) walk(it[1]); else if (!found && live(it) && it[2] && it[2].key === key && !it[2].shift === !shift) found = it; }); }
      bar().forEach(function (m) { walk(list(m)); });
      return found;
    },
    /* the chosen line blinks, then acts */
    choose: function (i, parent) {
      var it = parent === undefined ? items[i] : items[parent] && items[parent][1][i];
      if (isSub(it)) return;
      if (live(it)) blink = { i: i, parent: parent, fn: it[1], t0: S.clock.now() }; else open = null;
    },
    tick: function (now) { if (blink && now - blink.t0 > 240) { var b = blink; blink = null; open = null; if (b.fn) b.fn(); } },
    draw: function () {
      var c = S.c;
      box(0, 0, S.W, 15, c.paper); box(0, 15, S.W, 1, c.ink);
      var x = 6, at = 6;
      bar().forEach(function (m, n) {
        var w = width(m[0]) + 12, on = open === m[0];
        if (on) { box(x, 1, w, 13, c.ink); at = x; }
        text(m[0], x + 6, 3, on ? c.paper : n === 0 ? c.accent : c.ink);
        S.hits.push({ x: x, y: 0, w: w, h: 16, menu: true, title: m[0] });
        x += w;
      });
      var d = new Date(), clock = d.getHours() + ":" + ("0" + d.getMinutes()).slice(-2);
      text(clock, S.W - width(clock) - 8, 3, c.ink);
      if (!open) return;
      var wide = panel(at, 15, items);
      if (sub >= 0 && isSub(items[sub])) panel(at + wide - 3, 15 + sub * 14, items[sub][1], sub);
    }
  };
};
/* QuickDraw: everything that puts pixels on the 1-bit-crisp picture, the colour themes and the icon art.
   S is the shared state of the running system: S.g (the picture), S.c (the colours in use). */
window.GZYDRAW = function (S) {
  var THEMES = {
    gzy: { desk: "#080e14", dot: "#243039", paper: "#0f161d", ink: "#d6e8ee", title: "#e5a50a", accent: "#e5a50a", quiet: "#8a99a3", ok: "#4cc380", bad: "#ff6b60" },
    seven: { desk: "#a9a9a9", dot: "#6a6a6a", paper: "#f4f4f4", ink: "#000000", title: "#000000", accent: "#000000", quiet: "#555555", ok: "#000000", bad: "#000000" }
  };
  /* paper white, ink black: the look of an application's own window on a colour Mac */
  var CLASSIC = { desk: "#a9a9a9", dot: "#6a6a6a", paper: "#f4f4f4", ink: "#000000", title: "#000000", accent: "#9a5b00", quiet: "#6c6c6c", ok: "#1d6b3a", bad: "#b3261e" };
  /* # ink, o fill, . clear */
  var ICONS = {
    "s-folder": ["####", "#oooo#####", "#oooooooo#", "#oooooooo#", "#oooooooo#", "#oooooooo#", "##########"],
    "s-doc": [".######", ".#oooo##", ".#o##oo#", ".#oooooo#"  , ".#o####o#", ".#oooooo#", ".#o####o#", ".########"],
    "s-disk": ["#########", "#o####oo#", "#o####oo#", "#ooooooo#", "#o#####o#", "#o#ooo#o#", "#########"],
    "s-hd": ["", "", "##########", "#oooooooo#", "#o##ooooo#", "##########"],
    mouse: ["......#", "......#", "...#######", "..#ooo#ooo#", "..#ooo#ooo#", "..#########", "..#ooooooo#", "..#ooooooo#", "..#ooooooo#", "..#ooooooo#", "...#ooooo#", "....#####"],
    keys: ["", "", "", "###############", "#ooooooooooooo#", "#o#o#o#o#o#o#o#", "#ooooooooooooo#", "#oo#o#o#o#o#oo#", "#ooooooooooooo#", "#ooo#######ooo#", "#ooooooooooooo#", "###############"],
    hd: ["", "", "###############", "#ooooooooooooo#", "#ooooooooooooo#", "#o##oooooooooo#", "#ooooooooooooo#", "###############"],
    folder: ["", "", ".#####", "#ooooo#", "###############", "#ooooooooooooo#", "#ooooooooooooo#", "#ooooooooooooo#", "#ooooooooooooo#", "#ooooooooooooo#", "#ooooooooooooo#", "#ooooooooooooo#", "###############"],
    doc: ["..#########", "..#ooooooo##", "..#ooooooo#o#", "..#ooooooo####", "..#oooooooooo#", "..#oo######oo#", "..#oooooooooo#", "..#oo######oo#", "..#oooooooooo#", "..#oo####oooo#", "..#oooooooooo#", "..#oooooooooo#", "..#oooooooooo#", "..############"],
    mail: ["", "", "", "###############", "##ooooooooooo##", "#o#ooooooooo#o#", "#oo#ooooooo#oo#", "#ooo#ooooo#ooo#", "#oooo#ooo#oooo#", "#ooooo###ooooo#", "#ooooooooooooo#", "###############"],
    chip: ["....#..#..#", "....#..#..#", "..############", "..#oooooooooo#", "###oooooooooo###", "..#oo######oo#", "..#oo#oooo#oo#", "###oo#oooo#oo###", "..#oo#oooo#oo#", "..#oo######oo#", "###oooooooooo###", "..#oooooooooo#", "..############", "....#..#..#", "....#..#..#"],
    disk: ["", "#############", "#oo######oo##", "#oo######ooo#", "#oo######ooo#", "#oooooooooooo#", "#oo########oo#", "#oo#oooooo#oo#", "#oo#oooooo#oo#", "#oo#oooooo#oo#", "##############"],
    trashfull: ["....##.##", "..##########", ".#oooooooooo#", "..##########", "..#oooooooo#", ".#oo#oo#o#oo#", ".#oo#oo#o#oo#", "..#o#oo#o#o#", "..#o#oo#o#o#", "...#oooooo#", "...#oooooo#", "...########"],
    trash: [".....####", "..##########", "..#oooooooo#", "..##########", "...#oooooo#", "...#o#oo#o#", "...#o#oo#o#", "...#o#oo#o#", "...#o#oo#o#", "...#o#oo#o#", "...#oooooo#", "...########"],
    face: ["....#..#..#", "....#..#..#", "..############", "..#oooooooooo#", "###oooooooooo###", "..#oo#oooo#oo#", "..#oo#oooo#oo#", "###oooooooooo###", "..#oooooooooo#", "..#o#oooooo#o#", "###oo######oo###", "..#oooooooooo#", "..############", "....#..#..#", "....#..#..#"]
  };
  var g = S.g, kit = S.kit;
  function box(x, y, w, h, fill, line) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    if (fill) { g.fillStyle = fill; g.fillRect(x, y, w, h); }
    if (line) { g.fillStyle = line; g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h); }
  }
  /* a rectangle with rounded corners, r pixels */
  function round(x, y, w, h, fill, line, r) {
    var CUT = { 3: [2, 1], 4: [3, 2, 1], 5: [4, 2, 1, 1] }[r];
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    for (var j = 0; j < h; j++) {
      var d = Math.min(j, h - 1 - j), inset = d < CUT.length ? CUT[d] : 0, edge = d === 0 ? w - 2 * inset : 0;
      if (fill) box(x + inset, y + j, w - 2 * inset, 1, fill);
      if (edge) box(x + inset, y + j, edge, 1, line);
      else { var next = d - 1 < CUT.length ? CUT[d - 1] : 0, len = Math.max(1, next - inset); box(x + inset, y + j, len, 1, line); box(x + w - inset - len, y + j, len, 1, line); }
    }
  }
  /* a repeating pattern, filled in one call. cells: [x, y, w, h] of a tile tw by th */
  var tiles = {};
  function tile(x, y, w, h, color, tw, th, cells) {
    var key = color + tw + "," + th + cells.join(";"), p = tiles[key];
    if (!p) {
      var t = document.createElement("canvas"); t.width = tw; t.height = th;
      var c = t.getContext("2d", { willReadFrequently: true }); c.fillStyle = color; cells.forEach(function (r) { c.fillRect(r[0], r[1], r[2], r[3]); });
      p = tiles[key] = g.createPattern(t, "repeat");
    }
    g.save(); g.translate(Math.round(x), Math.round(y)); g.fillStyle = p; g.fillRect(0, 0, w, h); g.restore();      /* on whole pixels */
  }
  function dots(x, y, w, h, color) { tile(x, y, w, h, color, 2, 2, [[0, 0, 1, 1], [1, 1, 1, 1]]); }          /* checks */
  /* the dotted rectangle of dragging and zooming */
  function outline(x, y, w, h) {
    for (var i = 0; i < w; i += 2) { box(x + i, y, 1, 1, S.c.ink); box(x + i, y + h - 1, 1, 1, S.c.ink); }
    for (var j = 0; j < h; j += 2) { box(x, y + j, 1, 1, S.c.ink); box(x + w - 1, y + j, 1, 1, S.c.ink); }
  }
  function icon(name, x, y, s, fill, ink) {
    x = Math.round(x); y = Math.round(y);
    ICONS[name].forEach(function (row, j) { for (var i = 0; i < row.length; i++) if (row[i] !== ".") {
      g.fillStyle = row[i] === "#" ? ink || S.c.ink : fill || S.c.paper; g.fillRect(x + i * s, y + j * s, s, s); } });
  }
  /* words into lines no wider than max */
  function lines(t, max, k) { var words = t.split(" "), l = "", o = [];
    words.forEach(function (word) { if (l && kit.width(l + " " + word, k) > max) { o.push(l); l = word; } else l = l ? l + " " + word : word; });
    o.push(l); return o; }
  /* desktop patterns: [name, 8x8 rows (# the second colour), background, second]; without colours, the theme's */
  var PATTERNS = [
    ["Checks", ["#.#.#.#.", ".#.#.#.#"]], ["Dots", ["", "", "..##....", "..##....", "", "", "......##", "......##"]],
    ["Lines", ["########", "", "", ""]], ["Plain", [""]],
    ["Bricks", ["########", "#.......", "#.......", "#.......", "########", "....#...", "....#...", "....#..."]],
    ["Weave", ["#####...", "#...#...", "#...#...", "#...####", "#####...", "....#...", "....#...", "....####"]],
    ["Diagonal", ["#.......", ".#......", "..#.....", "...#....", "....#...", ".....#..", "......#.", ".......#"]],
    ["Waves", ["..##....", ".#..#...", "#....#..", "......##"]],
    ["Teal", ["#.......", "", "....#...", ""], "#1f6f6a", "#57a8a1"],
    ["Rust", ["##..##..", "##..##..", "..##..##", "..##..##"], "#6b3a26", "#7d4730"],
    ["Circuit", ["..#.....", "..#.....", "..####..", ".....#..", ".....###", "........", "###.....", "..#....."], "#0f3324", "#3f8f5c"]
  ];
  function pattern(x, y, w, h, i) {
    var p = PATTERNS[i] || PATTERNS[0], rows = p[1], cells = [];
    rows.forEach(function (r, j) { for (var k = 0; k < r.length; k++) if (r[k] === "#") cells.push([k, j, 1, 1]); });
    box(x, y, w, h, p[2] || S.c.desk);
    if (cells.length) tile(x, y, w, h, p[3] || S.c.dot, Math.max(rows[0].length, 8), Math.max(rows.length, 1), cells);
  }
  /* pictures an app fills itself: "index" (one byte a pixel into a palette of up to 256: CSS colours or the theme's
     names) or "rgba". Call changed() after writing into data; the picture is turned into pixels again only then. */
  var paint = document.createElement("canvas").getContext("2d");
  function rgb(colour) { paint.fillStyle = "#000"; paint.fillStyle = colour; var h = paint.fillStyle;
    if (h.charAt(0) === "#") return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16), 255];
    return h.match(/[\d.]+/g).map(function (v, i) { return i === 3 ? v * 255 : +v; }); }
  function makeImage(w, h, format, o) {
    var img = { width: w, height: h, format: format || "rgba", data: format === "index" ? new Uint8Array(w * h) : new Uint8ClampedArray(w * h * 4),
                palette: (o && o.palette) || ["paper", "ink"], version: 1, changed: function () { img.version++; } };
    return img;
  }
  var cache = new WeakMap();
  function image(img, x, y, scale, pal) {
    var c = cache.get(img), key = img.version + (img.format === "index" ? img.palette.map(function (n) { return pal[n] || n; }).join() : "");
    if (!c) { c = { canvas: document.createElement("canvas"), key: "" }; c.canvas.width = img.width; c.canvas.height = img.height;
      c.x = c.canvas.getContext("2d", { willReadFrequently: true }); c.data = c.x.createImageData(img.width, img.height); cache.set(img, c); }
    if (c.key !== key) {
      var out = c.data.data;
      if (img.format === "index") { var table = img.palette.map(function (n) { return rgb(pal[n] || n); });
        for (var i = 0; i < img.data.length; i++) { var t = table[img.data[i]] || table[0]; out[i * 4] = t[0]; out[i * 4 + 1] = t[1]; out[i * 4 + 2] = t[2]; out[i * 4 + 3] = t[3]; } }
      else out.set(img.data);
      c.x.putImageData(c.data, 0, 0); c.key = key;
    }
    scale = scale || 1;
    g.drawImage(c.canvas, Math.round(x), Math.round(y), img.width * scale, img.height * scale);
  }
  return { makeImage: makeImage, image: image, PATTERNS: PATTERNS, pattern: pattern, THEMES: THEMES, CLASSIC: CLASSIC, ICONS: ICONS, box: box, round: round, dots: dots, tile: tile, outline: outline, icon: icon, lines: lines, text: kit.text, width: kit.width };
};
/* The Sound Manager. Every recorded sound is measured and set relative to the background, so a new ambience file (or
   a new take of anything) still sits in the same room.
   Five channels, the faders of the Mixer (Control Panels): disk (the synthesized hard disk, which plays into
   `disk`), floppy, foley (the physical noises: the room, the mouse, the power switch, the screen) system
   (only what the computer's speaker says: chime and beep) and programs (what apps play). Where the faders stand is kept in this
   browser (localStorage "gzyos.mix"); floppy.js reads it too.
   System and programs are what the machine itself says, so they come out of its speaker: one small cone in a
   plastic case, mono, without bass or air (speaker(false) takes it away, to compare). The other three are the
   noises of the parts themselves.
   GZYSOUND(context, data) -> {play(name, loop, gain), fade(source, s), disk, buffer(samples, rate, channels),\n   voice(buffer, {loop, gain, rate}, ended), channels(), channel(id, v), meters(), mute(b)} */
window.GZYSOUND = function (ac, data) {
  /* loudest 50 ms of each, in dB above the background; BED: the background at the speaker, dBFS */
  var MIX = { ambience: 1, click: -1, "disk-motor": 3, "disk-step": 5, "disk-seek": 9, ready: 9, "disk-eject": 12, power: 12, shutdown: 12, degauss: 12, chime: 19 };
  var BED = -39, PAN = { "disk-motor": .35, "disk-seek": .35, "disk-step": .35, click: .12 };
  var CHANNELS = [["disk", "Disk"], ["floppy", "Diskette"], ["foley", "Foley"], ["system", "System"], ["programs", "Programs"]];
  var small = true, faders = { disk: 1, floppy: 1, foley: 1, system: 1, programs: 1 }, bus = {}, buffers = {}, queued = {}, turn = {}, loud = new Map(), peaks = new Map(), muted = false;
  try { var own = JSON.parse(localStorage.getItem("gzyos.mix")); small = !own || own.small !== false; CHANNELS.forEach(function (c) { if (own && typeof own[c[0]] === "number") faders[c[0]] = own[c[0]]; }); } catch (e) {}
  function channelOf(name) { return name === "chime" || name === "ready" ? "system" : name.indexOf("disk-") ? "foley" : "floppy"; }
  /* [type, Hz, Q, dB]: the cone and its case. (Low- and high-pass take Q in dB; -3 is the flat one.) */
  var CONE = [["highpass", 320, -3], ["highpass", 320, -3], ["peaking", 1100, 1, 5], ["peaking", 2800, 1.5, 3], ["lowpass", 6200, -3], ["lowpass", 6200, -3]];
  function speaker(out) {
    var first = ac.createGain(), node = first, up = ac.createGain();
    first.channelCount = 1; first.channelCountMode = "explicit"; up.gain.value = 1.3;      /* what the bass took with it */
    CONE.forEach(function (f) { var n = ac.createBiquadFilter(); n.type = f[0]; n.frequency.value = f[1]; n.Q.value = f[2]; if (f[3]) n.gain.value = f[3]; node.connect(n); node = n; });
    node.connect(up); up.connect(out);
    return first;
  }
  function route(b) { b.input.disconnect(); b.input.connect(small && b.cone ? b.cone : b.fader); }
  function keep() { var all = { small: small }; CHANNELS.forEach(function (c) { all[c[0]] = faders[c[0]]; }); try { localStorage.setItem("gzyos.mix", JSON.stringify(all)); } catch (e) {} }
  if (ac) {
    var ir = ac.createBuffer(2, Math.round(ac.sampleRate * .22), ac.sampleRate);          /* one small room for all */
    for (var ch = 0; ch < 2; ch++) { var d = ir.getChannelData(ch); for (var n = 0; n < d.length; n++) d[n] = (Math.random() * 2 - 1) * Math.pow(1 - n / d.length, 3); }
    CHANNELS.forEach(function (c) {
      var fader = ac.createGain(), input = ac.createGain(), room = ac.createConvolver(), wet = ac.createGain(), tap = ac.createAnalyser();
      input.gain.value = c[0] === "programs" ? .25 : .8; wet.gain.value = .14;      /* an app's full scale sits near the chime */ room.buffer = ir; tap.fftSize = 1024;
      room.connect(wet); wet.connect(input); fader.gain.value = faders[c[0]]; fader.connect(ac.destination); fader.connect(tap);
      bus[c[0]] = { input: input, room: room, fader: fader, tap: tap, data: new Float32Array(tap.fftSize), cone: c[0] === "system" || c[0] === "programs" ? speaker(fader) : null };
      route(bus[c[0]]);
    });
  }
  var loaded = Promise.all(Object.keys(data || {}).map(function (name) {
    if (!ac) return null;
    var bin = atob(data[name].split(",")[1]), b = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    var stem = name.replace(/-\d+$/, "");
    return ac.decodeAudioData(b.buffer).then(function (buf) { (buffers[stem] = buffers[stem] || []).push(buf); if (queued[stem]) { delete queued[stem]; play(stem); } });
  }));
  function loudness(buf) {                                      /* its loudest 50 ms: a clack is mostly silence */
    var v = loud.get(buf); if (v !== undefined) return v;
    var d = buf.getChannelData(0), n = Math.round(buf.sampleRate / 20), step = Math.round(n / 5), most = 0, peak = 0;
    for (var i = 0; i < d.length; i += step) { var sum = 0, end = Math.min(d.length, i + n); for (var j = i; j < end; j++) sum += d[j] * d[j]; most = Math.max(most, sum / n); }
    for (var q = 0; q < d.length; q++) peak = Math.max(peak, Math.abs(d[q]));
    v = 10 * Math.log10(Math.max(1e-10, most)); loud.set(buf, v); peaks.set(buf, peak); return v;
  }
  function level(name, buf) { var l = loudness(buf); return Math.min(4, .9 / (peaks.get(buf) || 1), Math.pow(10, (BED + (MIX[name] === undefined ? 8 : MIX[name]) - l) / 20)); }
  function play(name, loop, k) {
    var takes = buffers[name], buf = takes && takes[(turn[name] = (turn[name] || 0) + 1) % takes.length];
    if (!ac || muted) return null;
    if (!buf) { if (name === "power") queued[name] = 1; return null; }
    var s = ac.createBufferSource(), v = ac.createGain();
    s.buffer = buf; s.loop = !!loop; v.gain.value = level(name, buf) * (k || 1); s.volume = v; s.sound = name;
    if (loop && name === "disk-seek") { s.loopStart = .03; s.loopEnd = buf.duration - .05; }        /* loop inside the fades */
    var from = v, to = bus[channelOf(name)];
    if (ac.createStereoPanner) { from = ac.createStereoPanner(); from.pan.value = PAN[name] || 0; v.connect(from); }
    s.connect(v); from.connect(to.input); if (name !== "ambience") from.connect(to.room);
    s.start();
    return s;
  }
  function fade(src, sec) {                                  /* stop without a click */
    var t = ac.currentTime, v = src.volume.gain;
    v.setValueAtTime(v.value, t); v.linearRampToValueAtTime(.0001, t + sec); src.stop(t + sec);
  }
  return {
    play: play, fade: fade, disk: ac ? bus.disk.input : null, loaded: loaded,
    channels: function () { return CHANNELS.map(function (c) { return { id: c[0], label: c[1], value: faders[c[0]] }; }); },
    channel: function (id, v) {
      faders[id] = v; if (ac) bus[id].fader.gain.value = muted && id === "programs" ? 0 : v;
      keep();
    },
    /* the small speaker: on unless switched off; answers how it stands */
    speaker: function (on) { if (on !== undefined) { small = !!on; if (ac) { route(bus.system); route(bus.programs); } keep(); } return small; },
    /* what comes out of each channel now, dBFS */
    meters: function () {
      return CHANNELS.map(function (c) {
        var b = bus[c[0]], rms = -120, top = 0;
        if (b) { b.tap.getFloatTimeDomainData(b.data); var sum = 0; for (var i = 0; i < b.data.length; i++) { sum += b.data[i] * b.data[i]; top = Math.max(top, Math.abs(b.data[i])); }
          rms = 10 * Math.log10(sum / b.data.length + 1e-12); }
        return { id: c[0], rms: rms, peak: 20 * Math.log10(top + 1e-9) };
      });
    },
    /* what apps make: samples interleaved by channel */
    buffer: function (samples, rate, count) {
      var frames = samples.length / count, buf = ac.createBuffer(count, frames, rate);
      for (var c = 0; c < count; c++) { var d = buf.getChannelData(c); for (var i = 0; i < frames; i++) d[i] = samples[i * count + c]; }
      return buf;
    },
    voice: function (buf, o, ended) {
      var s = ac.createBufferSource(), v = ac.createGain();
      s.buffer = buf; s.loop = !!o.loop; s.playbackRate.value = o.rate; v.gain.value = o.gain; s.onended = ended;
      s.connect(v); v.connect(bus.programs.input); v.connect(bus.programs.room); s.start();
      return { stop: function () { try { s.stop(); } catch (e) {} } };
    },
    mute: function (on) { muted = on; if (ac) bus.programs.fader.gain.value = on ? 0 : faders.programs; }, muted: function () { return muted; }
  };
};
/* Standard File: the Open and Save dialogs, laid out as in System 7: the folder as a pop-up (its path), the list with
   small icons and a scroll bar, the disk's name, and Eject, Desktop, Cancel and the default button beside it.
   Typing jumps to a name, Cmd-Up goes up, Return presses the default button.
   open({ext, dir}, done(path)), save({prompt, name, dir, ext}, done(path)); saving over a file asks first. */
window.GZYSTANDARDFILE = function (S) {
  var DESKTOP = "";                                       /* the level above the disks */
  function dirOf(p) { return p === "/" || p === "/floppy" ? DESKTOP : p.slice(0, p.lastIndexOf("/")) || "/"; }
  function label(dir) { return dir === DESKTOP ? "Desktop" : dir === "/" ? S.names.hd : dir === "/floppy" ? S.names.floppy : dir.slice(dir.lastIndexOf("/") + 1); }
  function disk(dir) { return dir === DESKTOP ? "Desktop" : String(dir).indexOf("/floppy") === 0 ? S.names.floppy : S.names.hd; }

  function files(o, saving, done, cancelled) {
    var dir = o.dir && S.fs.has(o.dir) ? o.dir : S.fs.has("/documents") ? "/documents" : "/", picked = 0, top = 0, last = { at: -1, t: 0 }, rows = 1, typed = { text: "", t: 0 };
    var field = null, dialog;
    function list() {
      if (dir === DESKTOP) return [{ kind: "disk", name: S.names.hd, path: "/", icon: "s-hd" }, { kind: "disk", name: S.names.floppy, path: "/floppy", icon: "s-disk" }];
      return S.fs.cached(dir).filter(function (f) { return f.kind === "folder" || !o.ext || f.ext === o.ext; })
        .sort(function (a, b) { return a.name.localeCompare(b.name); });
    }
    function inside(f) { return f.kind !== "file"; }
    function writable() { return dir !== DESKTOP && String(dir).indexOf("/floppy") !== 0; }
    function close() { if (field) S.kit.drop(field); S.dialogs.show(null); }
    function cancel() { close(); if (cancelled) cancelled(); }
    function into(path) { dir = path; picked = top = 0; }
    function finish(path) { close(); done(path); }
    function ok() {
      var f = list()[picked];
      if (!saving) { if (f) { if (inside(f)) into(f.path); else finish(f.path); } return; }
      if (!writable()) { if (f && inside(f)) into(f.path); else S.sound.play("ready"); return; }
      var name = S.fs.clean(field.value); if (!name) return S.sound.play("ready");
      if (o.ext && name.slice(-o.ext.length - 1).toLowerCase() !== "." + o.ext) name += "." + o.ext;
      var path = (dir === "/" ? "" : dir) + "/" + name;
      if (!S.fs.has(path)) return finish(path);
      S.dialogs.confirm('Replace "' + name.replace(/\.txt$/, "") + '"?', [{ label: "Cancel", cancel: true, fn: function () { S.dialogs.show(dialog); field.focus(); } },
        { label: "Replace", def: true, fn: function () { S.kit.drop(field); done(path); } }]);
    }
    function select(i) { var n = list().length; if (!n) return; picked = Math.max(0, Math.min(n - 1, i)); if (picked < top) top = picked; if (picked >= top + rows) top = picked - rows + 1; }
    /* the path of the folder, nearest first, as the pop-up lists it */
    function path() { var out = [dir]; while (out[out.length - 1] !== DESKTOP) out.push(dirOf(out[out.length - 1])); return out; }

    dialog = {
      w: 278, h: saving ? 228 : 180,
      draw: function (ui) {
        var c = ui.c, items = list(), high = saving ? 118 : 130, up = path(), x = 186;
        rows = Math.floor((high - 4) / 14);
        ui.popup("Folder", up.map(label), 0, 10, 10, 166, function (i) { into(up[i]); });
        ui.icon(disk(dir) === S.names.floppy ? "s-disk" : "s-hd", x, 13); ui.text(disk(dir), x + 14, 13, c.ink);
        ui.box(10, 32, 166, high, c.paper, c.ink);
        items.slice(top, top + rows).forEach(function (f, i) {
          var at = top + i, y = 34 + i * 14, off = saving && !inside(f), on = at === picked && !off;
          if (on) ui.box(11, y, 151, 14, c.ink);
          ui.icon(f.icon || (f.kind === "folder" ? "s-folder" : "s-doc"), 15, y + 2, on);
          ui.text(f.name.replace(/\.txt$/, "").slice(0, 21), 29, y + 3, on ? c.paper : off ? c.quiet : c.ink);
          if (!off) ui.area(11, y, 151, 14, function () {
            var now = S.clock.now(), twice = last.at === at && now - last.t < S.doubleClick;
            picked = at; last = { at: twice ? -1 : at, t: now };
            if (twice) { if (inside(f)) into(f.path); else ok(); }
          });
        });
        ui.scroll(162, 32, high, top, Math.max(0, items.length - rows), function (n) { top = Math.max(0, Math.min(items.length - rows, top + n)); });
        ui.button("Eject", x, 40, 80, 17, function () {}, { disabled: true });              /* the start-up disk stays in */
        ui.button("Desktop", x, 64, 80, 17, function () { into(DESKTOP); }, { disabled: dir === DESKTOP });
        if (saving) ui.button("New Folder", x, 88, 80, 17, function () {
          var p = S.fs.unused(dir, "untitled folder"); S.fs.mkdir(p).then(function () { into(p); }, function () { S.sound.play("ready"); }); }, { disabled: !writable() });
        var sel = items[picked], by = saving ? ui.h - 56 : 114;
        ui.button("Cancel", x, by, 80, 17, cancel);
        ui.button(sel && inside(sel) ? "Open" : saving ? "Save" : "Open", x, by + 27, 80, 18, ok, { def: true, disabled: saving ? !writable() && !(sel && inside(sel)) : !sel });
        if (saving) { ui.text(o.prompt || "Save as:", 10, 32 + high + 10, c.ink); ui.field(field, 10, 32 + high + 24, 166, 22); }
      },
      ok: ok, cancel: cancel,
      wheel: function (n) { top = Math.max(0, Math.min(Math.max(0, list().length - rows), top + n)); },
      key: function (e) {
        if ((e.metaKey || e.ctrlKey) && e.key === "ArrowUp") { e.preventDefault(); if (dir !== DESKTOP) into(dirOf(dir)); return; }
        if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); return select(picked + (e.key === "ArrowUp" ? -1 : 1)); }
        if (saving || e.key.length !== 1 || e.metaKey || e.ctrlKey) return;            /* type to jump to a name */
        var now = S.clock.now(); typed = { text: (now - typed.t < 900 ? typed.text : "") + e.key.toLowerCase(), t: now };
        var found = list().findIndex(function (f) { return f.name.toLowerCase().indexOf(typed.text) === 0; });
        if (found >= 0) select(found);
      }
    };
    if (saving) { field = S.kit.make({ single: true, label: "file name" }, dialog); field.value = o.name || "untitled"; field.el.select(); }
    S.dialogs.show(dialog);
    if (field) field.focus();
  }
  return {
    open: function (o, done, cancelled) { files(o || {}, false, done, cancelled); },
    save: function (o, done, cancelled) { files(o || {}, true, done, cancelled); }
  };
};
/* TextEdit: text in any script, text fields, and the register of the fields there are. Also the app registry. */
window.GZYAPPS = window.GZYAPPS || [];
window.GZYAPP = function (app) { window.GZYAPPS.push(app); };
/* the code of an app with `load`, when it arrives */
window.GZYAPP.code = function (id, start) { window.GZYAPPS.forEach(function (a) { if (a.id === id) a.start = start; }); };

window.GZYKIT = function (g, host, clock) {
  var FONT = '"Thonburi","Noto Sans Thai","Leelawadee UI",Loma,sans-serif';
  var segments = function (kind) { var s = window.Intl && Intl.Segmenter ? new Intl.Segmenter("th", { granularity: kind }) : null;
    return function (t) { return s ? Array.from(s.segment(t), function (x) { return x.segment; }) : kind === "word" ? t.split(/(\s+)/).filter(Boolean) : Array.from(t); }; };
  var words = segments("word"), clusters = segments("grapheme");

  /* ---------- text ----------
     ASCII is stamped from the system's bitmap font. Everything else (Thai, say) is drawn with a font of the computer
     and then cut to one bit, so it has the same hard pixels. k is the size: 1 is normal. */
  var atlases = {}, stamps = {}, stamped = 0, probe = document.createElement("canvas").getContext("2d");
  function atlas(color) {
    if (atlases[color]) return atlases[color];
    var a = document.createElement("canvas"); a.width = 95 * 6; a.height = 10;
    var x = a.getContext("2d", { willReadFrequently: true }); x.fillStyle = color;    /* by the processor, like the picture */
    for (var k = 0; k < 95; k++) for (var r = 0; r < 10; r++) { var bits = window.GZYFONT.charCodeAt(k * 10 + r) - 48;
      for (var i = 0; i < 6; i++) if (bits & (32 >> i)) x.fillRect(k * 6 + i, r, 1, 1); }
    return atlases[color] = a;
  }
  function plain(t) { return String(t).replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, "..."); }
  function runs(t) { return plain(t).match(/[\x20-\x7e]+|[^\x20-\x7e]+/g) || []; }
  function ascii(r) { var c = r.charCodeAt(0); return c >= 32 && c < 127; }
  function font(k) { return Math.round(15 * k) + "px " + FONT; }
  function width(t, k) { k = k || 1; return runs(t).reduce(function (sum, r) {
    if (ascii(r)) return sum + r.length * 6 * k;
    probe.font = font(k); return sum + Math.ceil(probe.measureText(r).width); }, 0); }
  function stamp(r, color, k) {
    var key = color + k + r, s = stamps[key]; if (s) return s;
    if (++stamped > 600) { stamps = {}; stamped = 0; }
    s = stamps[key] = document.createElement("canvas"); s.width = width(r, k) + 4; s.height = Math.ceil(26 * k);
    var x = s.getContext("2d", { willReadFrequently: true }); x.font = font(k); x.fillStyle = color; x.fillText(r, 0, Math.round(18 * k));
    var img = x.getImageData(0, 0, s.width, s.height), d = img.data;
    for (var i = 3; i < d.length; i += 4) d[i] = d[i] > 105 ? 255 : 0;
    x.putImageData(img, 0, 0); return s;
  }
  function text(t, x, y, color, k) {
    k = k || 1; x = Math.round(x); y = Math.round(y);
    runs(t).forEach(function (r) {
      if (!ascii(r)) { g.drawImage(stamp(r, color, k), x, y + Math.round(8 * k) - Math.round(18 * k)); x += width(r, k); return; }
      var a = atlas(color);
      for (var i = 0; i < r.length; i++) { var n = r.charCodeAt(i) - 32; if (n > 0) g.drawImage(a, n * 6, 0, 6, 10, x, y, 6 * k, 10 * k); x += 6 * k; }
    });
  }
  /* break a text into lines no wider than max, at word borders (Thai words too): [{s: start, e: end, t: text}] */
  function wrap(t, max, k) {
    var out = [], at = 0;
    String(t).split("\n").forEach(function (par) {
      var start = at, line = "";
      function push() { out.push({ s: start, e: start + line.length, t: line }); start += line.length; line = ""; }
      words(par).forEach(function (w) {
        if (line && width(line + w, k) > max && w.trim()) push();
        if (width(w, k) > max) clusters(w).forEach(function (c) { if (line && width(line + c, k) > max) push(); line += c; });
        else line += w;
      });
      push(); at += par.length + 1;
    });
    return out;
  }

  /* ---------- text fields ----------
     The text lives in a real, unseen textarea, so typing, input methods, selection, copy, paste and undo are the
     browser's. Only the drawing and the mouse are done here. */
  var LINE = 18;
  function field(o) {
    var el = document.createElement("textarea");
    el.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;padding:0;border:0;resize:none;font-size:16px";
    el.spellcheck = false; el.setAttribute("autocorrect", "off"); el.setAttribute("autocapitalize", "off"); el.setAttribute("aria-label", o.label || "text");
    el.value = o.value || ""; host.appendChild(el);
    var f = { el: el, single: !!o.single, centre: !!o.centre, scroll: 0, lines: [], rect: null, caret: -1 };
    Object.defineProperty(f, "value", { get: function () { return el.value; }, set: function (v) { el.value = v; el.setSelectionRange(v.length, v.length); f.scroll = 0; } });
    f.focus = function () { if (document.activeElement !== el) el.focus({ preventScroll: true }); };
    f.blur = function () { el.blur(); };
    f.focused = function () { return document.activeElement === el; };
    el.addEventListener("input", function () { if (f.single && /\n/.test(el.value)) el.value = el.value.replace(/\n/g, ""); if (o.change) o.change(el.value); });
    return f;
  }
  function drawField(f, x, y, w, h, c, box, frame) {
    box(x, y, w, h, c.paper, frame === false ? null : f.focused() ? c.ink : c.quiet);
    var v = f.el.value, inner = w - 8, rows = Math.max(1, Math.floor((h - 4) / LINE));
    f.lines = f.single ? [{ s: 0, e: v.length, t: v }] : wrap(v, inner);
    var a = f.el.selectionStart, b = f.el.selectionEnd, head = f.el.selectionDirection === "backward" ? a : b;
    var row = f.lines.length - 1; while (row > 0 && f.lines[row].s > head) row--;
    if (head !== f.caret) { f.caret = head; if (row < f.scroll) f.scroll = row; if (row >= f.scroll + rows) f.scroll = row - rows + 1; }
    f.scroll = Math.max(0, Math.min(f.scroll, f.lines.length - rows)); f.rows = rows;
    var top = f.single ? y + Math.round((h - LINE) / 2) : y + 2;
    g.save(); g.beginPath(); g.rect(x + 1, y + 1, w - 2, h - 2); g.clip();
    f.lines.slice(f.scroll, f.scroll + rows).forEach(function (l, i) {
      var shift = f.single && f.centre ? Math.max(0, Math.round((inner - width(l.t)) / 2)) : f.single ? Math.min(0, inner - width(l.t)) : 0;
      var lx = x + 4 + shift, ly = top + i * LINE; l.x = lx;
      text(l.t, lx, ly + 5, c.ink);
      var from = Math.max(a, l.s), to = Math.min(b, l.e);
      if (to > from) { var sx = lx + width(v.slice(l.s, from)), sw = width(v.slice(from, to)); box(sx, ly + 1, sw, LINE - 2, c.ink); text(v.slice(from, to), sx, ly + 5, c.paper); }
      if (f.focused() && f.scroll + i === row && a === b && Math.floor(clock.now() / 500) % 2 === 0) box(lx + width(v.slice(l.s, head)), ly + 2, 1, LINE - 4, c.ink);
    });
    g.restore();
    f.rect = { x: x, y: y, w: w, h: h, top: top };
  }
  /* the place in the text under a point, or under x in a given line */
  function indexIn(f, row, px) {
    var l = f.lines[Math.max(0, Math.min(f.lines.length - 1, row))], at = l.s, x = l.x === undefined ? f.rect.x + 4 : l.x;
    clusters(l.t).some(function (ch) { var w = width(ch); if (px < x + w / 2) return true; x += w; at += ch.length; return false; });
    return at;
  }
  function indexAt(f, px, py) { return indexIn(f, f.scroll + Math.floor((py - f.rect.top) / LINE), px); }
  function select(f, anchor, head) { f.el.setSelectionRange(Math.min(anchor, head), Math.max(anchor, head), head < anchor ? "backward" : "forward"); }
  /* up, down, home and end follow the lines as drawn, not those of the unseen textarea */
  function keys(f, e) {
    if (f.single || !f.rect || !/^(ArrowUp|ArrowDown|Home|End)$/.test(e.key) || e.metaKey || e.ctrlKey) return;
    var a = f.el.selectionStart, b = f.el.selectionEnd, back = f.el.selectionDirection === "backward", head = back ? a : b, anchor = back ? b : a;
    var row = f.lines.length - 1; while (row > 0 && f.lines[row].s > head) row--;
    var l = f.lines[row], to;
    if (e.key === "Home") to = l.s; else if (e.key === "End") to = l.e;
    else { var next = row + (e.key === "ArrowUp" ? -1 : 1);
      to = next < 0 ? 0 : next >= f.lines.length ? f.el.value.length : indexIn(f, next, (l.x || f.rect.x + 4) + width(f.el.value.slice(l.s, head))); }
    e.preventDefault(); select(f, e.shiftKey ? anchor : to, to);
  }
  /* ---------- the fields in use; each belongs to a window or a dialog ---------- */
  var all = [];
  function make(o, owner) { var f = field(o); f.win = owner; all.push(f); return f; }
  function drop(f) { var i = all.indexOf(f); if (i >= 0) all.splice(i, 1); f.el.remove(); }
  function blurOthers(owner) { all.forEach(function (f) { if (f.win !== owner) f.blur(); }); }
  function blurAll() { all.forEach(function (f) { f.blur(); }); }
  function typing() { return all.filter(function (f) { return f.focused(); })[0]; }
  /* what an app holds of a field: its text, the selection, the cursor. The textarea stays in here. */
  var real = new WeakMap();
  function handle(f) {
    var h = {
      select: function (from, to) { f.el.setSelectionRange(from, to === undefined ? from : to); },
      selection: function () { return [f.el.selectionStart, f.el.selectionEnd]; },
      focus: f.focus, blur: f.blur, focused: f.focused
    };
    Object.defineProperty(h, "value", { get: function () { return f.value; }, set: function (v) { f.value = v; } });
    Object.defineProperty(h, "scroll", { get: function () { return f.scroll; }, set: function (v) { f.scroll = v; } });
    real.set(h, f); return h;
  }
  /* words with whether they are words (Thai too) */
  var segW = window.Intl && Intl.Segmenter ? new Intl.Segmenter("th", { granularity: "word" }) : null;
  function split(t) {
    if (segW) return Array.from(segW.segment(t), function (s) { return { text: s.segment, word: !!s.isWordLike }; });
    return String(t).split(/(\s+)/).filter(Boolean).map(function (s) { return { text: s, word: !!s.trim() }; });
  }
  return { handle: handle, real: function (h) { return real.get(h) || h; }, segments: split, make: make, drop: drop, blurOthers: blurOthers, blurAll: blurAll, typing: typing, LINE: LINE, text: text, width: width, wrap: wrap, clusters: clusters, words: words, field: field, drawField: drawField, indexAt: indexAt, select: select, keys: keys };
};
/* The Window Manager: the windows there are, which is in front, their frames (title bar, close box, zoom box, size
   box, scroll bar), opening with growing rectangles, closing, sizing. What is in a window comes from its `items`
   (text and pictures), from the Finder (folders) or from an app. */
window.GZYWINDOWS = function (S) {
  var d = S.draw, box = d.box, text = d.text, width = d.width, outline = d.outline, g = S.g;
  var LINE = 12, ZOOM = .22, wins = [], zooms = [];

  function make(id, title, x, y, w, h, items) { return { id: id, title: title, home: [x, y, w, h], items: items, open: false, scroll: 0, z: 0 }; }
  function byId(id) { return wins.filter(function (w) { return w.id === id; })[0]; }
  function add(w) { wins.push(w); return w; }
  function top() { return wins.filter(function (w) { return w.open; }).sort(function (a, b) { return b.z - a.z; })[0]; }
  function place(w) { w.before = null; w.w = w.home[2]; w.h = w.home[3]; w.x = Math.max(6, Math.min(w.home[0], S.W - 6 - w.w)); w.y = w.home[1]; w.scroll = 0;
    if (S.tall) { w.w = w.app ? Math.min(w.home[2], S.W - 12) : S.W - 12; w.x = Math.round((S.W - w.w) / 2); w.y = Math.min(84 + Math.round(w.home[1] / 2), S.H - w.h - 8); } }
  /* where an application's window belongs on a screen of this size */
  function fit(app) { return [Math.round((S.W - app.size[0]) / 2), Math.max(18, Math.round((S.H - app.size[1]) / 2)), Math.min(app.size[0], S.W - 12), Math.min(app.size[1], S.H - 22)]; }
  /* the screen has changed shape: every window takes its place on the new one */
  function relayout() {
    wins.forEach(function (w) {
      if (w.app) w.home = fit(w.app);
      var scroll = w.scroll; place(w); w.scroll = scroll;
      w.h = Math.min(w.h, S.H - 22); w.y = Math.max(18, Math.min(w.y, S.H - w.h - 4));
    });
  }
  function refocus() { var w = top(); if (w && w.inst && w.inst.shown) w.inst.shown(); }

  /* videos in a window are shown the way an old machine would: few colours, ordered dithering, 12 frames a second */
  var videos = {}, shots = {}, BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function video(src) {
    if (!videos[src]) { var v = document.createElement("video"); v.muted = true; v.loop = true; v.playsInline = true; v.src = S.base + src; videos[src] = v; }
    return videos[src];
  }
  function dithered(src, w, h) {
    var v = video(src), key = src + w + "x" + h + S.look, s = shots[key], now = S.clock.now();
    if (!s) { s = shots[key] = document.createElement("canvas"); s.width = w; s.height = h; s.at = 0; }
    if (v.readyState > 1 && now - s.at > 83) {
      s.at = now;
      var x = s.getContext("2d", { willReadFrequently: true }); x.drawImage(v, 0, 0, w, h);
      var img = x.getImageData(0, 0, w, h), p_ = img.data;
      for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) {
        var p = (j * w + i) * 4, t = (BAYER[(j & 3) * 4 + (i & 3)] + .5) / 16;
        if (S.look === "seven") p_[p] = p_[p + 1] = p_[p + 2] = (p_[p] * .3 + p_[p + 1] * .6 + p_[p + 2] * .1) / 255 * 1.1 > t ? 244 : 0;
        else for (var q = 0; q < 3; q++) p_[p + q] = Math.min(7, Math.floor(p_[p + q] / 36.4 + t)) * 36.4;
      }
      x.putImageData(img, 0, 0);
    }
    return s;
  }
  function eachVideo(w, fn) { w.items.forEach(function (i) { if (i[0] === "video") fn(video(i[1])); }); }
  function playVideos(w) { if (!S.calm) eachVideo(w, function (v) { v.play().catch(function () {}); }); }
  function stopVideos() { Object.keys(videos).forEach(function (k) { videos[k].pause(); }); }

  /* ---------- open and close ---------- */
  var FILES = { apps: [16, 1], root: [2, 1], trash: [4, 1], about: [5, 1], who: [7, 1], cv: [9, 1], contact: [11, 1], projects: [14, 2],
                "language-reader": [22, 7], bandm8: [44, 6], hardware: [62, 8] };         /* [first track, tracks] of 80 on the floppy */
  /* ---------- apps with several windows (windows: "many"): one instance a window, start(os) once ---------- */
  var factories = {}, made = 0;
  function windowsOf(app) { return wins.filter(function (w) { return w.app === app; }); }
  /* another: asked for a new document (path null), not just for the app */
  function openDocument(app, path, another) {
    var mine = windowsOf(app), there = path ? mine.filter(function (w) { return w.open && w.path === path; })[0] : another ? null : mine.filter(function (w) { return w.open; }).sort(function (a, b) { return b.z - a.z; })[0];
    if (there) return show(there);
    var w = mine.filter(function (w_) { return !w_.open && !w_.inst && !S.io.has(function (q) { return q.win === w_; }); })[0];
    if (!w) { var base = mine[0], n = ++made;
      w = add(make(app.id + "#" + n, app.name, base.home[0], base.home[1], base.home[2], base.home[3], [])); w.app = app; w.resizable = base.resizable; place(w); }
    w.path = path || null;
    show(w);
  }
  function document_(w) {
    if (!w.path) return { path: null, name: "untitled", ext: "" };
    var name = w.path.slice(w.path.lastIndexOf("/") + 1), dot = name.lastIndexOf(".");
    return { path: w.path, name: dot > 0 ? name.slice(0, dot) : name, ext: dot > 0 ? name.slice(dot + 1) : "" };
  }
  /* what an app may do with one of its windows */
  function handle(w) {
    var h = {
      title: function (t) { w.title = t; },
      dirty: function (on) { w.dirty = !!on; },
      size: function () { return { w: w.w, h: w.h }; },
      resize: function (width_, height) { resize(w, Math.max(80, Math.min(S.W, width_)), Math.max(40, Math.min(S.H - 18, height))); },
      close: function () { close(w); },
      front: function () { w.z = ++S.z; },
      /* the whole screen, no frame and no menu bar; command keys still work, Escape gives the window back. {menus: true}: the menu bar comes to the top edge when the pointer does */
      fullscreen: function (on, o) { w.full = on ? (o && o.menus ? "menus" : true) : false; return Promise.resolve(!!on); },
      /* the document of this window: rename it here when it is saved under another name */
      setDocument: function (path) { w.path = path; }
    };
    Object.defineProperty(h, "doc", { get: function () { return document_(w); } });
    return h;
  }
  /* an app whose code is not here yet: fetched once, the watch shows meanwhile */
  var fetching = {};
  function fetch_(app) {
    return fetching[app.id] || (fetching[app.id] = window.gzyScript(app.load).then(function () { S.loading--; }, function (e) { S.loading--; delete fetching[app.id]; throw e; }), S.loading++, fetching[app.id]);
  }
  /* a document for a window that may not have its instance yet */
  function give(w, path) { if (w.inst) { if (w.inst.open) w.inst.open(document_({ path: path })); } else w.pending = path; }
  function instance(w) {
    var app = w.app;
    if (app.windows !== "many") return app.start(S.system(w), handle(w));
    var factory = factories[app.id] || (factories[app.id] = app.start(S.system(w)));
    return factory.open(document_(w), handle(w));
  }
  function open(id) {
    var w = byId(id); if (!w) return;
    if (w.app && w.app.windows === "many" && !w.open) return openDocument(w.app, null);
    show(w);
  }
  function show(w) {
    var id = w.id;
    try { history.replaceState(null, "", "#" + id.split("#")[0]); } catch (e) {}
    if (w.app && (w.app.api || 1) > window.GZYAPI) return S.dialogs.alert(w.app.name + " needs a newer system.");
    if (w.app && w.app.load && !w.app.start)
      return void fetch_(w.app).then(function () { show(w); }, function () { S.dialogs.alert(w.app.name + " could not be loaded."); });
    if (w.app && !w.inst) { w.inst = instance(w); if (w.pending) { var path = w.pending; w.pending = null; give(w, path); } }
    S.kit.blurOthers(w);
    if (w.open) { w.z = ++S.z; if (w.inst && w.inst.shown) w.inst.shown(); return; }
    if (S.io.has(function (q) { return q.win === w; })) return;
    var m = S.mouse, from = { x: m.x < 0 ? S.W / 2 : m.x, y: m.y < 0 ? S.H / 2 : m.y }, file = FILES[id] || [30, 4];
    var hard = w.dir ? !S.finder.onFloppy(w.dir) : (w.app && !w.app.place) || id === "apps";        /* which drive has it */
    /* seen before: it is in memory, only the zoom is left */
    S.io.push({ win: w, from: from, lead: ZOOM, volume: w.seen || !hard ? "floppy" : "hard", op: w.app ? "app" : "folder", path: w.dir || id,
      size: w.app ? w.app.bytes || String(w.app.start).length : 0, track: file[0], tracks: w.seen ? 0 : file[1],
      begin: function () {
        /* an app's window steps aside from one that is exactly there already */
        if (w.app && !S.tall) while (wins.some(function (o) { return o !== w && o.open && o.x === w.x && o.y === w.y; })) { w.x += 14; w.y += 12; }
        w.open = true; w.z = ++S.z; w.from = from; },
      done: function () { w.seen = true; if (w.inst && w.inst.shown && w === top()) w.inst.shown(); playVideos(w); } });
    eachVideo(w, function (v) { v.preload = "auto"; });
  }
  function leave(w) { if (!w.app) return; if (w.inst && w.inst.close) w.inst.close(); S.kit.blurAll(); }
  function close(w, sure) {
    if (!w || !w.open) return;
    /* an app may want to ask first: false keeps the window, a promise decides later */
    if (w.inst && w.inst.canClose && !sure) {
      var may = w.inst.canClose();
      if (may && may.then) return void may.then(function (ok) { if (ok) close(w, true); });
      if (!may) return;
    }
    if (w.inst && w.inst.hidden) w.inst.hidden();
    w.open = false; w.full = false; leave(w); S.clock.cancelAll(w); S.programs.stop(w); if (S.io.job && S.io.job.win === w) S.io.cancel();
    if (w.from && !S.calm) zooms.push({ w: w, t0: S.clock.now() });
    eachVideo(w, function (v) { v.pause(); });
    if (w.app && w.app.windows === "many") { w.inst = null; w.seen = false; if (w.id.indexOf("#") > 0) wins.splice(wins.indexOf(w), 1); }
  }
  /* everything shut and forgotten, as after a restart */
  function reset() {
    for (var i = wins.length - 1; i >= 0; i--) if (wins[i].app && wins[i].app.windows === "many") { wins[i].inst = null; if (wins[i].id.indexOf("#") > 0) { S.clock.cancelAll(wins[i]); wins.splice(i, 1); } }
    wins.forEach(function (w) { if (w.open) leave(w); S.clock.cancelAll(w); S.programs.stop(w); w.open = false; w.full = false; w.seen = false; place(w); }); }
  function flush() { wins.forEach(function (w) { if (w.open && w.inst && w.inst.close) w.inst.close(); }); }

  function zoom(w) {
    if (w.before) { w.x = w.before[0]; w.y = w.before[1]; w.w = w.before[2]; w.h = w.before[3]; w.before = null; }
    else { w.before = [w.x, w.y, w.w, w.h]; w.x = 4; w.y = 18; w.w = S.W - 8; w.h = S.H - 22; }
  }
  function resize(w, width_, height) { w.w = width_; w.h = height; w.before = null; }
  function scrollBy(w, n) { w.scroll = Math.max(0, Math.min(Math.ceil(w.max / LINE) * LINE, w.scroll + n * LINE)); }

  /* ---------- drawing ---------- */
  function copy(w, value) {
    var done = function () { w.copied = value; S.sound.play("click"); S.clock.after(1800, function () { w.copied = null; }, w); };
    if (navigator.clipboard) navigator.clipboard.writeText(value).then(done, function () { location.href = "mailto:" + value; });
    else location.href = "mailto:" + value;
  }
  function sizeBox(w) {
    var c = S.c, x = w.x + w.w - 14, y = w.y + w.h - 14;
    box(x, y, 14, 14, c.paper, c.ink); box(x + 5, y + 5, 7, 7, null, c.ink); box(x + 2, y + 2, 6, 6, c.paper, c.ink);
    S.hits.push({ x: x, y: y, w: 14, h: 14, win: w, grow: true });
  }
  function frame(w, active) {
    var c = S.c, hits = S.hits;
    box(w.x + 2, w.y + 2, w.w, w.h, "#000"); box(w.x, w.y, w.w, w.h, c.paper, active ? c.ink : c.quiet);
    if (active) for (var i = 3; i < 13; i += 2) box(w.x + 2, w.y + i, w.w - 4, 1, S.look === "gzy" ? c.accent : c.ink);
    box(w.x, w.y + 15, w.w, 1, c.ink);
    var title = w.inst && w.inst.title ? w.inst.title() : w.title, tw = width(title); box(w.x + Math.round((w.w - tw) / 2) - 6, w.y + 1, tw + 12, 13, c.paper);
    text(title, w.x + (w.w - tw) / 2, w.y + 3, active ? c.title : c.quiet);
    hits.push({ x: w.x, y: w.y, w: w.w, h: w.h, win: w, drop: w.dir || null });          /* also hides what is underneath */
    hits.push({ x: w.x, y: w.y, w: w.w, h: 16, win: w, drag: true });
    if (!active) return;                                              /* only the window in front shows its boxes */
    box(w.x + 6, w.y + 2, 13, 11, c.paper); box(w.x + 7, w.y + 2, 11, 11, c.paper, c.ink);
    hits.push({ x: w.x + 4, y: w.y, w: 18, h: 16, win: w, act: function () { close(w); } });
    if (!w.resizable) return;
    box(w.x + w.w - 19, w.y + 2, 13, 11, c.paper); box(w.x + w.w - 18, w.y + 2, 11, 11, c.paper, c.ink); box(w.x + w.w - 18, w.y + 2, 7, 7, null, c.ink);
    hits.push({ x: w.x + w.w - 22, y: w.y, w: 18, h: 16, win: w, act: function () { zoom(w); } });
  }
  function appContent(w) {
    var area = w.full ? { x: 0, y: 0, w: S.W, h: S.H } : { x: w.x + 1, y: w.y + 16, w: w.w - 2, h: w.h - 17 };
    g.save(); g.beginPath(); g.rect(area.x, area.y, area.w, area.h); g.clip();
    if (w.app.white) box(area.x, area.y, area.w, area.h, d.CLASSIC.paper);
    w.inst.draw(S.controls.ui(area, w));
    g.restore();
    w.max = 0;
  }
  /* text, pictures and folders; `got`: the share that has been read from disk */
  function content(w, got) {
    var c = S.c, bar = w.resizable || w.max > 0 ? 13 : 0;
    var area = { x: w.x + 1, y: w.y + 16, w: w.w - 2 - bar, h: w.h - 17 }, x = w.x + 9, y = w.y + 22 - w.scroll, wide = w.w - 18 - bar;
    g.save(); g.beginPath(); g.rect(area.x, area.y, area.w, area.h); g.clip();
    w.items.forEach(function (it) {
      var kind = it[0], v = it[1];
      if (got < 1 && kind !== "folder") return;                      /* a document appears when it has been read */
      if (kind === "text" || kind === "big" || kind === "quiet") {
        var k = kind === "big" ? 2 : 1;
        d.lines(v, wide, k).forEach(function (l) { text(l, x, y, kind === "quiet" ? c.quiet : c.ink, k); y += LINE * k; }); y += LINE / 2;
      } else if (kind === "tags") {
        var tx = x; v.forEach(function (tag) { var m = width(tag) + 8;
          if (tx + m > x + wide) { tx = x; y += 17; }
          box(tx, y, m, 14, null, c.ink); text(tag, tx + 4, y + 2, c.ink); tx += m + 4; }); y += 20;
      } else if (kind === "video") {
        var vid = video(v), ratio = vid.videoWidth ? vid.videoWidth / vid.videoHeight : 16 / 9;
        var vh = Math.round(Math.min(wide / ratio, 180)), vw = Math.round(vh * ratio), vx = x + Math.round((wide - vw) / 2);
        box(vx - 1, y - 1, vw + 2, vh + 2, "#000", c.ink); g.drawImage(dithered(v, vw, vh), vx, y); y += vh + 8;
      } else if (kind === "link") {
        text(v, x, y, c.accent); S.hits.push({ x: x, y: y - 2, w: wide, h: 14, clip: area, win: w, act: function () { location.href = S.base + it[2]; } }); y += LINE + 4;
      } else if (kind === "address") {                /* [_, label, encoded]: decoded only to be drawn, as on the site */
        var plain = atob(it[2]).split("").reverse().join("");
        text(v, x, y + 2, c.quiet); text(plain, x + 36, y + 2, c.accent); y += 16;
        S.hits.push({ x: x + 36, y: y - 18, w: width(plain), h: 16, clip: area, win: w, act: function () { copy(w, plain); } });
        var at = x + 36;
        [["Copy", function () { copy(w, plain); }], ["Write", function () { location.href = "mailto:" + plain; }]].forEach(function (b) {
          var bw = width(b[0]) + 14; d.round(at, y, bw, 16, c.paper, c.ink, 3); text(b[0], at + 7, y + 3, c.ink);
          S.hits.push({ x: at, y: y, w: bw, h: 16, clip: area, win: w, act: b[1] }); at += bw + 6;
        });
        if (w.copied === plain) text("copied", at + 4, y + 3, c.quiet);
        y += 24;
      } else if (kind === "out") {                              /* another site: in a new tab, gzyOS stays */
        text(v, x, y, c.accent); S.hits.push({ x: x, y: y - 2, w: wide, h: 14, clip: area, win: w, act: function () { window.open(it[2], "_blank", "noopener"); } }); y += LINE + 4;
      } else if (kind === "folder") y = S.finder.contents(w, v, x, y, wide, area, got, bar);
    });
    g.restore();
    w.max = Math.max(0, y + w.scroll - (w.y + w.h - 4));
    if (bar) S.controls.scrollbar(w.x + w.w - 14, w.y + 15, w.h - 15 - (w.resizable ? 12 : 0), w.scroll, Math.ceil(w.max / LINE) * LINE, w,
      function (n) { w.scroll = Math.max(0, Math.min(Math.ceil(w.max / LINE) * LINE, Math.round((w.scroll + (Math.abs(n) === 2 ? n * LINE : n)) / LINE) * LINE)); });
  }
  function drawWindow(w, active) {
    var loading = S.io.job && S.io.job.win === w ? S.io.job : null;
    if (loading) {
      var t = (S.clock.now() - loading.t0) / 1000 / ZOOM;
      if (t < 1) {                                             /* rectangles growing out of the icon */
        [t, t - .2, t - .4].forEach(function (k) { if (k < 0) return; var f = loading.from;
          outline(f.x + (w.x - f.x) * k, f.y + (w.y - f.y) * k, Math.max(4, w.w * k), Math.max(4, w.h * k)); });
        return;
      }
      if (w.app) return;                                  /* an app shows its window once it is loaded */
    }
    if (w.full && active && w.inst) {
      box(0, 0, S.W, S.H, w.app.white ? d.CLASSIC.paper : S.c.paper);
      S.hits.push({ x: 0, y: 0, w: S.W, h: S.H, win: w });
      return appContent(w);
    }
    /* frame, scroll bar and size box are there from the start: they are not on the disk */
    frame(w, active);
    if (w.inst) appContent(w); else content(w, loading ? loading.p : 1);
    if (w.resizable) sizeBox(w);
  }
  return {
    LINE: LINE, all: wins, make: make, add: add, byId: byId, top: top, place: place, placeAll: function () { wins.forEach(place); }, fit: fit, relayout: relayout,
    open: open, give: give, openDocument: openDocument, windowsOf: windowsOf, documentOf: document_, close: close, reset: reset, flush: flush, refocus: refocus, zoom: zoom, resize: resize, scrollBy: scrollBy, stopVideos: stopVideos,
    draw: function () {
      var t = top();
      wins.filter(function (w) { return w.open; }).sort(function (a, b) { return a.z - b.z; }).forEach(function (w) { drawWindow(w, w === t); });
    },
    /* closing: rectangles shrink back to the icon */
    drawZooms: function () {
      zooms = zooms.filter(function (a) {
        var k = 1 - (S.clock.now() - a.t0) / 1000 / ZOOM, f = a.w.from;
        if (k > 0) outline(f.x + (a.w.x - f.x) * k, f.y + (a.w.y - f.y) * k, Math.max(4, a.w.w * k), Math.max(4, a.w.h * k));
        return k > 0;
      });
    }
  };
};
