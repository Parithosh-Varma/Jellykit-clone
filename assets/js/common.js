/* ToolHive — shared helpers used by every tool page and the homepage.
   No tracking, no network calls. Favorites + recent files live in localStorage. */
(function () {
  'use strict';
  var TH = window.ToolHive = window.ToolHive || {};

  TH.$ = function (sel, root) { return (root || document).querySelector(sel); };
  TH.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---- toast ---- */
  var toastTimer = null;
  TH.toast = function (msg) {
    var t = TH.$('#toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  };

  /* ---- clipboard ---- */
  TH.copyText = function (text, doneMsg) {
    function done() { TH.toast(doneMsg || 'Copied to clipboard'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { TH.toast('Copy failed — select and copy manually'); }
      document.body.removeChild(ta);
    }
  };

  /* ---- downloads ---- */
  TH.downloadBlob = function (blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
  };
  TH.downloadText = function (text, filename, mime) {
    TH.downloadBlob(new Blob([text], { type: mime || 'text/plain;charset=utf-8' }), filename);
  };

  /* ---- formatting ---- */
  TH.formatBytes = function (n) {
    if (n == null || isNaN(n)) return '—';
    if (n < 1024) return n + ' B';
    var units = ['KB', 'MB', 'GB', 'TB'], i = -1;
    do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
    return n.toFixed(n >= 100 ? 0 : 1) + ' ' + units[i];
  };
  TH.escapeHtml = function (s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  TH.debounce = function (fn, ms) {
    var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms || 200); };
  };

  /* ---- file reading ---- */
  TH.readFileAsText = function (file) { return file.text(); };
  TH.readFileAsDataURL = function (file) {
    return new Promise(function (res, rej) {
      var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(file);
    });
  };
  TH.readFileAsBuffer = function (file) {
    return new Promise(function (res, rej) {
      var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsArrayBuffer(file);
    });
  };
  TH.loadImageFile = function (file) {
    return TH.readFileAsDataURL(file).then(function (url) {
      return new Promise(function (res, rej) {
        var img = new Image();
        img.onload = function () { res({ img: img, url: url }); };
        img.onerror = function () { rej(new Error('Could not load image')); };
        img.src = url;
      });
    });
  };
  TH.canvasToBlob = function (canvas, type, quality) {
    return new Promise(function (res, rej) {
      canvas.toBlob(function (b) { b ? res(b) : rej(new Error('Export failed')); }, type || 'image/png', quality);
    });
  };

  /* ---- favorites (localStorage) ---- */
  var FAV_KEY = 'th_favs';
  TH.getFavs = function () { try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch (e) { return []; } };
  TH.isFav = function (slug) { return TH.getFavs().indexOf(slug) !== -1; };
  TH.toggleFav = function (slug) {
    var favs = TH.getFavs();
    var i = favs.indexOf(slug);
    if (i === -1) { favs.push(slug); } else { favs.splice(i, 1); }
    try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch (e) {}
    return i === -1;
  };

  /* ---- recent files (names only, localStorage) ---- */
  var REC_KEY = 'th_recent';
  TH.recordRecentFile = function (name, toolSlug) {
    try {
      var list = JSON.parse(localStorage.getItem(REC_KEY) || '[]');
      list = list.filter(function (x) { return x.name !== name; });
      list.unshift({ name: name, tool: toolSlug || '', time: Date.now() });
      localStorage.setItem(REC_KEY, JSON.stringify(list.slice(0, 8)));
    } catch (e) {}
  };
  TH.getRecentFiles = function () { try { return JSON.parse(localStorage.getItem(REC_KEY) || '[]'); } catch (e) { return []; } };

  /* ---- dropzone wiring: dropEl, inputEl, onFiles(files) ---- */
  TH.wireDropzone = function (dropEl, inputEl, onFiles) {
    if (!dropEl) return;
    dropEl.addEventListener('click', function () { inputEl.click(); });
    dropEl.addEventListener('dragover', function (e) { e.preventDefault(); dropEl.classList.add('drag'); });
    dropEl.addEventListener('dragleave', function () { dropEl.classList.remove('drag'); });
    dropEl.addEventListener('drop', function (e) {
      e.preventDefault(); dropEl.classList.remove('drag');
      if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
    });
    inputEl.addEventListener('change', function () {
      if (inputEl.files.length) onFiles(inputEl.files);
      inputEl.value = '';
    });
  };

  /* ---- error / notice boxes inside a container ---- */
  TH.showError = function (container, msg) {
    var d = document.createElement('div');
    d.className = 'error-box'; d.textContent = msg;
    container.appendChild(d);
    return d;
  };
  TH.showNotice = function (container, msg) {
    var d = document.createElement('div');
    d.className = 'notice'; d.textContent = msg;
    container.appendChild(d);
    return d;
  };
})();
