/* The file system of gzyOS. It knows nothing about the screen or the drive, so it can be tested on its own.

   Paths are absolute, "/documents/shopping.txt". A file is bytes; written as text it is read back as that text, and
   either can be asked for (text as UTF-8). Sizes are bytes. A folder exists as long as something is in it; an
   empty one (made with mkdir, or emptied) is kept by a hidden file inside it.
   Everything returns a promise. A failure is an Error with a `code`:
   "not-found", "exists", "invalid" (not a path, or a folder into itself), "locked", "full", "unavailable".

   Two disks: everything under /floppy is read-only and comes with the system (limits.rom: path -> {size, load()});
   the rest is the hard disk, kept by the backend.

   A storage backend only has to offer four calls, all returning promises; content is a string or a Uint8Array:
     entries() -> [{path, size, modified}]    get(path) -> content or null    put(path, content, modified)    delete(path) */
window.GZYFS = (function () {
  function fail(code, path, message) { var e = new Error(message); e.name = "FsError"; e.code = code; e.path = path; return e; }
  /* any text as a file name */
  function clean(name) { return String(name).replace(/[\x00-\x1f\/\\]/g, "-").trim().replace(/^\.+/, "").slice(0, 64).trim(); }
  function check(path) {
    var parts = typeof path === "string" && path.charAt(0) === "/" ? path.slice(1).split("/") : [""];
    if (parts.some(function (p) { return !p || p === "." || p === ".." || p.length > 64 || /[\x00-\x1f\\]/.test(p); })) throw fail("invalid", path, "That is not a file name.");
    return path;
  }
  /* settings and the like: not listed, and read and written without a sound */
  function hidden(path) { return /\/\./.test(path) || path.indexOf("/system/") === 0; }

  function locked(path) { return path === "/floppy" || String(path).indexOf("/floppy/") === 0; }

  function bytesOf(data) { return typeof data === "string" ? new TextEncoder().encode(data) : data.slice(); }
  function textOf(data) { return typeof data === "string" ? data : new TextDecoder().decode(data); }
  function sizeOf(data) { return typeof data === "string" ? new TextEncoder().encode(data).length : data.length; }
  function copyOf(data) { return typeof data === "string" ? data : data.slice(); }

  /* ---------- backends ---------- */
  /* what stays in this browser: IndexedDB */
  function indexed(name) {
    var opened = new Promise(function (ok, no) {
      var request = window.indexedDB.open(name || "gzyos", 1);
      request.onupgradeneeded = function () { request.result.createObjectStore("files", { keyPath: "path" }); };
      request.onsuccess = function () { ok(request.result); };
      request.onerror = request.onblocked = function () { no(request.error); };
    });
    opened.catch(function () {});
    function run(mode, path, fn) {
      return opened.then(function (db) {
        return new Promise(function (ok, no) {
          var t = db.transaction("files", mode), request = fn(t.objectStore("files"));
          t.oncomplete = function () { ok(request.result); };
          t.onabort = t.onerror = function () { no(t.error); };
        });
      }).catch(function (e) {
        throw e && e.name === "QuotaExceededError" ? fail("full", path, "The disk is full.") : fail("unavailable", path, "The disk cannot be used.");
      });
    }
    return {
      entries: function () { return run("readonly", "/", function (s) { return s.getAll(); }).then(function (all) {
        return all.map(function (f) { return { path: f.path, size: f.size, modified: f.modified }; }); }); },
      get: function (path) { return run("readonly", path, function (s) { return s.get(path); }).then(function (f) { return f ? f.data : null; }); },
      put: function (path, data, modified) { return run("readwrite", path, function (s) { return s.put({ path: path, data: data, size: sizeOf(data), modified: modified }); }); },
      delete: function (path) { return run("readwrite", path, function (s) { return s.delete(path); }); }
    };
  }
  function memory() {
    var files = new Map();
    return {
      entries: function () { return Promise.resolve(Array.from(files, function (f) { return { path: f[0], size: sizeOf(f[1].d), modified: f[1].m }; })); },
      get: function (path) { return Promise.resolve(files.has(path) ? copyOf(files.get(path).d) : null); },
      put: function (path, data, modified) { files.set(path, { d: copyOf(data), m: modified }); return Promise.resolve(); },
      delete: function (path) { files.delete(path); return Promise.resolve(); }
    };
  }

  /* ---------- the file system on a backend ----------
     activity(kind, path, size) is told about every visible read and write; both wait for its promise (the drive).
     The data is stored before the drive starts, so nothing is lost if the drive is interrupted.
     Reading a file a second time is silent: it is still in memory. */
  function mount(backend, activity, limits) {
    var index = new Map(), seen = new Set(), watchers = [];
    activity = activity || function () { return Promise.resolve(); };
    var rom = (limits && limits.rom) || {};
    Object.keys(rom).forEach(function (p) { index.set(p, { size: rom[p].size, modified: 0, load: rom[p].load }); });
    function content(path) { var e = index.get(path); return e && e.load ? Promise.resolve(e.load()) : backend.get(path); }
    function free(path) { if (locked(path) || (limits && limits.readOnly && !hidden(path))) throw fail("locked", path, "That disk is locked."); }
    var ready = backend.entries().then(function (list) { list.forEach(function (e) { index.set(e.path, { size: e.size, modified: e.modified }); }); }, function () {});
    function when(fn) { return ready.then(fn); }                       /* whatever fn throws becomes a rejection */
    function info(path) {
      var e = index.get(path); if (!e) return null;
      var name = path.slice(path.lastIndexOf("/") + 1), dot = name.lastIndexOf(".");
      return { kind: "file", path: path, name: name, ext: dot > 0 ? name.slice(dot + 1).toLowerCase() : "", size: e.size, modified: e.modified };
    }
    function parent(path) { return path.slice(0, path.lastIndexOf("/")) || "/"; }
    /* every file below a folder, hidden ones too */
    function below(path) { var p = path === "/" ? "/" : path + "/"; return Array.from(index.keys()).filter(function (k) { return !k.indexOf(p); }); }
    function entry(path) { return info(path) || (below(path).length ? { kind: "folder", path: path, name: path.slice(path.lastIndexOf("/") + 1) } : null); }
    /* what is directly in a folder, sorted by name; {deep: true}: all files anywhere below it */
    function children(dir, opt) {
      if (opt && opt.deep) return below(!dir || dir === "/" ? "/" : check(dir)).sort().filter(function (p) { return (opt.hidden || !hidden(p)) && (locked(dir) || !locked(p)); }).map(info);
      var prefix = !dir || dir === "/" ? "/" : check(dir) + "/", out = new Map();
      Array.from(index.keys()).sort().forEach(function (p) {
        if (p.indexOf(prefix)) return;
        var rest = p.slice(prefix.length), cut = rest.indexOf("/"), name = cut < 0 ? rest : rest.slice(0, cut);
        if (!(opt && opt.hidden) && (name.charAt(0) === "." || (prefix === "/" && name === "system"))) return;
        if (prefix === "/" && name === "floppy") return;              /* the other disk */
        out.set(name, cut < 0 ? info(p) : { kind: "folder", path: prefix + name, name: name });
      });
      return Array.from(out.values());
    }
    /* a name cannot be a file and a folder at once */
    function under(path) { var at = parent(path); while (at !== "/") { if (index.has(at)) return true; at = parent(at); } return false; }
    function clash(path) { return under(path) || below(path).length > 0; }
    function changed(event) { watchers.forEach(function (fn) { fn(event); }); }
    function put(path, data) {
      var size = sizeOf(data), modified = Date.now(), before = index.has(path) ? index.get(path).size : 0, total = 0;
      index.forEach(function (e) { if (!e.load) total += e.size; });
      if (limits && limits.capacity && size > before && total - before + size > limits.capacity) return Promise.reject(fail("full", path, "The disk is full."));
      return backend.put(path, data, modified).then(function () { index.set(path, { size: size, modified: modified }); seen.add(path); });
    }
    function drop(path) { return backend.delete(path).then(function () { index.delete(path); seen.delete(path); }); }
    /* an emptied folder stays, as on a real disk */
    function keep(dir) { return dir === "/" || below(dir).length ? Promise.resolve() : put(dir + "/.folder", ""); }
    function must(path) { var e = entry(check(path)); if (!e) throw fail("not-found", path, "There is no such file."); return e; }
    function each(list, fn) { return list.reduce(function (p, x) { return p.then(function () { return fn(x); }); }, Promise.resolve()); }
    function heard(path, size) { return hidden(path) ? Promise.resolve() : activity("write", path, size || 0); }
    /* copy a file or a whole folder; the source stays */
    function duplicate(from, to) {
      var e = must(from); check(to); free(to);
      if (to.indexOf(from + "/") === 0) throw fail("invalid", to, "A folder cannot go into itself.");
      if (entry(to) || under(to)) throw fail("exists", to, "That name is taken.");
      var files = e.kind === "file" ? [from] : below(from);
      return each(files, function (f) { return content(f).then(function (data) { return put(to + f.slice(from.length), data); }); }).then(function () { return files; });
    }

    function load(path, opt) {
      return when(function () {
        if (!index.has(check(path))) throw fail("not-found", path, "There is no such file.");
        return content(path).then(function (data) {
          if (data === null || data === undefined) throw fail("not-found", path, "There is no such file.");
          if (seen.has(path) || hidden(path) || (opt && opt.quiet)) return data;
          return activity("read", path, sizeOf(data)).then(function () { seen.add(path); return data; });
        });
      });
    }
    function save(path, make, opt) {
      return when(function () {
        check(path); free(path); var data = make();
        if (clash(path) || (opt && opt.overwrite === false && index.has(path))) throw fail("exists", path, "That name is taken.");
        return put(path, data).then(function () {
          var drive = opt && opt.quiet ? (seen.delete(path), null) : heard(path, sizeOf(data));
          changed({ type: "write", path: path });
          return Promise.resolve(drive).then(function () { return info(path); });      /* done when the drive is */
        });
      });
    }

    return {
      ready: ready,
      clean: clean,
      /* the listing without waiting, for drawing; empty until `ready` */
      cached: children,
      list: function (dir, opt) { return when(function () { return children(dir, opt); }); },
      stat: function (path) { return when(function () { return entry(check(path)); }); },
      /* {quiet: true}: nobody asked to see it, the drive stays still */
      read: function (path, opt) { return load(path, opt).then(textOf); },
      readBytes: function (path, opt) { return load(path, opt).then(bytesOf); },
      /* {overwrite: false} refuses to replace a file; {quiet: true} is for files that were "already on the disk" */
      write: function (path, text, opt) { return save(path, function () { return String(text); }, opt); },
      writeBytes: function (path, bytes, opt) {
        return save(path, function () { if (!(bytes instanceof Uint8Array)) throw fail("invalid", path, "Those are not bytes."); return bytes.slice(); }, opt);
      },
      mkdir: function (path) {
        return when(function () {
          check(path); free(path);
          if (entry(path) || under(path)) throw fail("exists", path, "That name is taken.");
          return put(path + "/.folder", "").then(function () { heard(path); changed({ type: "mkdir", path: path }); return entry(path); });
        });
      },
      copy: function (from, to) {
        return when(function () { return duplicate(from, to).then(function () { heard(to); changed({ type: "write", path: to }); return entry(to); }); });
      },
      /* also moves: files and folders */
      rename: function (from, to) {
        return when(function () {
          must(from); free(from);
          if (from === to) return entry(to);
          return duplicate(from, to).then(function (files) {                     /* the copy first: nothing gets lost */
            return each(files, drop).then(function () { return keep(parent(from)); });
          }).then(function () {
            if (!hidden(from) || !hidden(to)) activity("write", to, 0);
            changed({ type: "rename", path: to, from: from }); return entry(to);
          });
        });
      },
      /* a folder goes with everything in it */
      remove: function (path) {
        return when(function () {
          free(path); var e = must(path), files = e.kind === "file" ? [path] : below(path);
          return each(files, drop).then(function () { return keep(parent(path)); }).then(function () { heard(path); changed({ type: "remove", path: path }); });
        });
      },
      /* a name not yet used in a folder: "notes.txt", "notes 2.txt", ... */
      unused: function (dir, name) {
        var dot = name.lastIndexOf("."), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "", n = 1, path;
        do path = (dir === "/" ? "" : dir) + "/" + (n === 1 ? name : stem + " " + n + ext), n++; while (entry(path));
        return path;
      },
      /* at once, for drawing: does it exist, how many bytes are stored and how many fit */
      has: function (path) { return !!entry(path); },
      used: function () { var n = 0; index.forEach(function (e, p) { if (!hidden(p) && !e.load) n += e.size; }); return n; },
      capacity: function () { return (limits && limits.capacity) || Infinity; },
      /* fn({type: "write" | "remove" | "rename", path, from}); returns a function that stops it */
      watch: function (fn) { watchers.push(fn); return function () { watchers = watchers.filter(function (w) { return w !== fn; }); }; }
    };
  }
  return { mount: mount, indexed: indexed, memory: memory, clean: clean };
})();
