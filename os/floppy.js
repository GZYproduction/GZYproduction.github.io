/* The easter egg: a disk hidden in the corner of the screen, and a drive slot in the footer. A page can also hold a
   disk of its own, which boots gzyOS and then opens one app:  <span data-gzy-disk="thai" data-label="Thai"></span> */
(function () {
  var me = document.currentScript.src, base = me.slice(0, me.lastIndexOf("/") + 1), loading = null;
  function load(n) { return new Promise(function (ok, no) { var s = document.createElement("script"); s.src = base + n; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  window.gzyScript = load;
  window.gzyLoad = function () { return loading || (loading = load("font.js").then(function () { return load("data.js"); }).then(function () { return load("sounds.js"); }).then(function () { return load("crt.js"); }).then(function () { return load("services.js"); }).then(function () { return load("toolbox.js"); }).then(function () { return load("fs.js"); }).then(function () { return load("drives.js"); }).then(function () { return load("hdd.js"); }).then(function () { return load("apps.js"); }).then(function () { return load("gzyos.js"); })); };
  var foot = document.querySelector("footer .foot"); if (!foot) return;
  var css = document.createElement("style");
  css.textContent =
    ".gzy-slot{margin-left:auto;width:96px;height:20px;border:2px solid #3c454b;background:#12191f;position:relative;border-radius:2px}" +
    ".gzy-slot::before{content:'';position:absolute;left:10px;right:22px;top:6px;height:4px;background:#000;box-shadow:0 0 0 1px #3c454b}" +
    ".gzy-slot::after{content:'';position:absolute;right:7px;top:6px;width:6px;height:4px;background:#3c454b}" +
    ".gzy-slot.wait::after{animation:gzy-led .9s ease-in-out infinite}" +
    "@keyframes gzy-led{0%,100%{background:#4a1c19;box-shadow:none}50%{background:#c0342b;box-shadow:0 0 5px #c0342b}}" +
    "@media(prefers-reduced-motion:reduce){.gzy-slot.wait::after{animation:none;background:#c0342b}}" +
    ".gzy-slot.near{border-color:#e5a50a}.gzy-slot.near::after,.gzy-slot.busy::after{background:#ff4032;box-shadow:0 0 5px #ff4032}" +
    ".gzy-disk{position:fixed;left:-10px;bottom:-20px;width:64px;height:64px;padding:0;border:0;background:none;cursor:grab;touch-action:none;z-index:90000;opacity:.3;filter:grayscale(1);transform:rotate(12deg);transition:left .25s,bottom .25s,opacity .35s,filter .35s,transform .25s;line-height:0}" +
    /* sliding out must not move the disk away from under the pointer (hover on, off, on ...): the area that
       counts as the disk reaches back over where it rested */
    ".gzy-disk::before{content:'';position:absolute;left:-28px;right:0;top:0;bottom:-42px}.gzy-disk.drag::before,.gzy-disk.in::before{display:none}" +
    ".gzy-disk.away{opacity:0;bottom:-90px;pointer-events:none}" +
    ".gzy-disk.close,.gzy-disk:hover,.gzy-disk:focus-visible,.gzy-disk.out,.gzy-disk.drag,.gzy-disk.in{filter:none}.gzy-disk.close{opacity:.95}" +
    ".gzy-disk:hover,.gzy-disk:focus-visible,.gzy-disk.out{left:10px;bottom:10px;opacity:1;transform:rotate(-4deg)}" +
    ".gzy-disk,.gzy-disk:hover,.gzy-disk:focus,.gzy-disk:active{background:none !important;box-shadow:none !important}" +
    ".gzy-disk.drag,.gzy-disk.in{transition:transform .2s;cursor:grabbing;opacity:1;transform:perspective(220px) rotateX(52deg)}" +
    ".gzy-disk.in{position:fixed;clip-path:inset(0 0 0 0);transition:transform .5s ease-in,clip-path .5s ease-in}" +
    ".gzy-disk.in.go{transform:translateY(-39px) perspective(220px) rotateX(52deg);clip-path:inset(64px 0 0 0)}" +
    /* a disk lying in a page: at rest where it is, and like the other one once picked up */
    "[data-gzy-disk]{display:flex;align-items:center;gap:14px;min-height:72px;margin:18px 0}" +
    ".gzy-disk.page,.gzy-disk.page:hover,.gzy-disk.page:focus-visible{position:relative;left:auto;bottom:auto;flex:none;opacity:1;filter:none;transform:none;z-index:auto}" +
    ".gzy-disk.page:hover,.gzy-disk.page:focus-visible{transform:rotate(-4deg)}.gzy-disk.page::before{display:none}" +
    ".gzy-disk.page.drag,.gzy-disk.page.in{position:fixed;z-index:90000}.gzy-disk.page.drag,.gzy-disk.page.in:not(.go){transform:perspective(220px) rotateX(52deg)}" +
    ".gzy-disk.page.in.go{transform:translateY(-39px) perspective(220px) rotateX(52deg)}" +
    ".gzy-hint{color:#8a99a3;font-size:14px}";
  document.head.appendChild(css);
  var slot = document.createElement("span"); slot.className = "gzy-slot"; slot.title = "drive"; foot.appendChild(slot);
  function floppyButton(label, cls) {
    var el = document.createElement("button"); el.type = "button"; el.className = cls;
    el.setAttribute("aria-label", "A floppy disk labelled " + label + ". Drag it into the drive, or press Enter.");
    el.innerHTML = '<svg viewBox="0 0 24 24" width="64" height="64" shape-rendering="crispEdges"><path fill="#26323b" stroke="#d6e8ee" d="M.5 .5h20l3 3v20H.5z"/>' +
      '<path fill="#8a99a3" d="M6 1h11v7H6z"/><path fill="#080e14" d="M13 2h2v5h-2z"/><path fill="#e5a50a" d="M3 9.5h18V23H3z"/>' +
      '<text x="12" y="15.2" font-size="' + (label.length > 6 ? 4 : 5) + '" text-anchor="middle" font-family="monospace" font-weight="bold" fill="#080e14"></text></svg>';
    el.querySelector("text").textContent = label;
    return el;
  }
  var disk = floppyButton("gzyOS", "gzy-disk");
  document.body.appendChild(disk);
  var away = true;
  disk.classList.add("away");
  new IntersectionObserver(function (seen) {
    away = !seen[0].isIntersecting;
    if (!held && !/\b(in|drag)\b/.test(disk.className)) disk.classList.toggle("away", away);
  }).observe(foot);
  var held = false;                                    /* a disk is in somebody's hand, or in the drive */
  addEventListener("pointermove", function (e) {
    if (e.pointerType === "touch" || held) return;
    var r = disk.getBoundingClientRect();
    disk.classList.toggle("close", Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < 170);
  }, { passive: true });
  function near(el) { var a = el.getBoundingClientRect(), b = slot.getBoundingClientRect();
    return Math.hypot(a.left + a.width / 2 - b.left - b.width / 2, a.top - b.top - b.height / 2) < 56; }
  /* back to where it was */
  function home(el) {
    held = false; slot.className = "gzy-slot"; el.style.cssText = "";
    el.className = el === disk ? "gzy-disk" + (away ? " away" : "") : "gzy-disk page";
  }
  function clunk(audio) {
    var data = (window.GZYSOUNDS || {})["disk-insert"]; if (!audio || !data) return;
    var bin = atob(data.split(",")[1]), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    audio.decodeAudioData(bytes.buffer, function (buf) {
      /* as loud as the eject in gzyOS: loudest 50 ms at -27 dB (gzyos.js, MIX), times its master volume */
      var d = buf.getChannelData(0), n = Math.round(buf.sampleRate / 20), most = 0;
      for (var i = 0; i < d.length; i += n / 5 | 0) { var sum = 0; for (var j = i; j < Math.min(d.length, i + n); j++) sum += d[j] * d[j]; most = Math.max(most, sum / n); }
      var s = audio.createBufferSource(), g = audio.createGain(); s.buffer = buf; var fader = 1; try { var own = JSON.parse(localStorage.getItem("gzyos.mix")).floppy; if (typeof own === "number") fader = own; } catch (e) {}   /* the Mixer's */
      g.gain.value = fader * .8 * Math.pow(10, (-27 - 10 * Math.log10(most || 1e-10)) / 20); s.connect(g); g.connect(audio.destination); s.start();
    });
  }
  /* el: the disk that goes in; app: what is opened once the system has started */
  function insert(el, app) {
    held = true;
    var C = window.AudioContext || window.webkitAudioContext, audio = C ? new C() : null;
    if (audio) audio.resume();
    if (!near(el) && el !== disk) slot.scrollIntoView({ block: "nearest" });
    var b = slot.getBoundingClientRect();
    el.className = "gzy-disk in" + (el === disk ? "" : " page"); el.style.bottom = "auto";
    el.style.left = b.left + 42 - 32 + "px"; el.style.top = b.top + b.height / 2 - 12 + "px";    /* 42: middle of the opening */
    el.getBoundingClientRect(); el.classList.add("go"); slot.className = "gzy-slot busy";
    window.gzyLoad().then(function () { clunk(audio); });
    Promise.all([window.gzyLoad(), new Promise(function (ok) { setTimeout(ok, 1500); })]).then(function () {
      el.style.visibility = "hidden";
      window.GZYOS.start({ base: base, audio: audio, boot: true, open: app, exit: function () { home(el); } });
    }, function () { home(el); });
  }
  /* a disk is picked up and dragged to the slot; a page's own disk also goes in by a click */
  function handle(el, app) {
    var from = null, moved = false;
    function hold(e) {
      el.className = "gzy-disk drag" + (el === disk ? "" : " page"); el.style.left = e.clientX - from.dx + "px"; el.style.top = e.clientY - from.dy + "px"; el.style.bottom = "auto";
      slot.classList.toggle("near", near(el)); slot.classList.toggle("wait", !near(el));
    }
    el.addEventListener("pointerdown", function (e) {
      e.preventDefault(); from = { dx: 32, dy: 40, x: e.clientX, y: e.clientY }; moved = false; held = true;
      el.setPointerCapture(e.pointerId); window.gzyLoad(); if (el === disk) hold(e);
    });
    el.addEventListener("pointermove", function (e) {
      if (!from) return;
      if (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 5) return;
      moved = true; hold(e);
    });
    el.addEventListener("pointerup", function () {
      if (!from) return; from = null;
      if (moved ? near(el) : el !== disk) insert(el, app); else home(el);
    });
    el.addEventListener("pointercancel", function () { from = null; home(el); });
    el.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); insert(el, app); } });
  }
  handle(disk, null);
  document.querySelectorAll("[data-gzy-disk]").forEach(function (place) {
    var app = place.getAttribute("data-gzy-disk"), own = floppyButton(place.getAttribute("data-label") || app, "gzy-disk page");
    var hint = document.createElement("span"); hint.className = "gzy-hint"; hint.textContent = "insert to run it in gzyOS";
    place.appendChild(own); place.appendChild(hint);
    handle(own, app);
  });
})();
