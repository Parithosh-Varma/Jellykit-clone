/* engines/image.js — IMAGE engine group for ToolHive (jellykit-clone).
   One shared canvas pipeline; every op produces a downloadable result,
   or an honest notice when the browser genuinely cannot do it. */
(function () {
  'use strict';
  var TH = window.ToolHive;
  TH.Engines = TH.Engines || {};

  /* ---------------- CDN urls (loaded on demand) ---------------- */
  var JSZIP_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
  var PDFLIB_URL = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
  var PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  var PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  var GIFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.js';
  var GIFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.worker.js';
  var GIFUCT_URL = 'https://cdn.jsdelivr.net/npm/gifuct-js@2.1.2/dist/gifuct-js.min.js';

  /* ---------------- DOM helpers ---------------- */
  var styleDone = false;
  function ensureStyle() {
    if (styleDone) return; styleDone = true;
    var css = '.th-box{margin:14px 0}.th-ctrl{margin:10px 0}' +
      '.th-ctrl>label{display:block;font-size:.88rem;font-weight:600;margin-bottom:4px}' +
      '.th-ctrl input[type=range]{width:100%}.th-ctrl input[type=text],.th-ctrl input[type=number],' +
      '.th-ctrl select,.th-ctrl textarea{width:100%;box-sizing:border-box}' +
      '.th-val{font-weight:400;color:var(--muted,#666)}' +
      '.th-info{font-size:.88rem;margin-top:10px;line-height:1.5}' +
      '.th-preview-wrap{position:relative;margin-top:12px}' +
      '.th-compare{position:relative;overflow:hidden;user-select:none}' +
      '.th-compare canvas{position:absolute;top:0;left:0;max-width:none!important;margin-top:0!important}' +
      '.th-divider{position:absolute;top:0;bottom:0;width:3px;background:#fff;box-shadow:0 0 6px rgba(0,0,0,.5);cursor:ew-resize;z-index:3}' +
      '.th-tag{position:absolute;top:8px;padding:2px 8px;font-size:.75rem;font-weight:700;border-radius:4px;background:rgba(0,0,0,.6);color:#fff;z-index:2}' +
      '.th-viewer{overflow:hidden;position:relative;background:var(--bg-soft,#f5f5f5);border:1px solid var(--border,#ddd);border-radius:9px;min-height:300px}' +
      '.th-viewer img{transform-origin:0 0;cursor:grab;display:block}' +
      '.th-thumb{max-width:120px;max-height:120px;border:1px solid var(--border,#ddd);border-radius:6px}' +
      'textarea.th-mono{font-family:var(--mono,monospace);font-size:.85rem}';
    var s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
  }

  function h(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function btn(label, fn, cls) {
    var b = h('button', 'btn ' + (cls || ''), label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function baseName(name) { return String(name || 'image').replace(/\.[^.]+$/, '').replace(/[^\w\-]+/g, '-'); }
  function extFor(mime) {
    if (mime === 'image/jpeg') return 'jpg';
    if (mime === 'image/webp') return 'webp';
    if (mime === 'image/avif') return 'avif';
    if (mime === 'image/gif') return 'gif';
    return 'png';
  }
  function mimeFor(fmt) {
    fmt = String(fmt || 'png').toLowerCase();
    if (fmt === 'jpg' || fmt === 'jpeg') return 'image/jpeg';
    if (fmt === 'webp') return 'image/webp';
    if (fmt === 'avif') return 'image/avif';
    return 'image/png';
  }

  /* ---------------- script loading ---------------- */
  var scriptCache = {};
  function loadScript(src) {
    if (scriptCache[src]) return scriptCache[src];
    scriptCache[src] = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { res(); };
      s.onerror = function () { rej(new Error('Failed to load ' + src)); };
      document.head.appendChild(s);
    });
    return scriptCache[src];
  }

  function zipDownload(entries, zipName, mount) {
    function doZip() {
      if (typeof JSZip === 'undefined') {
        if (mount) TH.showNotice(mount, 'ZIP download needs the JSZip CDN, which could not be loaded. Use the individual download buttons instead.');
        return;
      }
      var zip = new JSZip();
      entries.forEach(function (e) { zip.file(e.name, e.blob); });
      zip.generateAsync({ type: 'blob' }).then(function (b) {
        TH.downloadBlob(b, zipName); TH.toast('ZIP downloaded');
      }).catch(function (err) { if (mount) TH.showError(mount, 'ZIP failed: ' + err.message); });
    }
    if (typeof JSZip !== 'undefined') { doZip(); return; }
    loadScript(JSZIP_URL).then(doZip).catch(function () {
      if (mount) TH.showNotice(mount, 'ZIP download needs the JSZip CDN, which could not be loaded. Use the individual download buttons instead.');
    });
  }

  /* ---------------- canvas helpers ---------------- */
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  /* Draw img capped to maxSide on the long edge (perf guard for pixel ops). */
  function workCanvas(img, maxSide) {
    var w = img.naturalWidth || img.width, hh = img.naturalHeight || img.height;
    var s = Math.min(1, (maxSide || 2400) / Math.max(w, hh));
    var c = makeCanvas(w * s, hh * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  function drawFiltered(img, w, h, filterStr) {
    var c = makeCanvas(w, h);
    var x = c.getContext('2d');
    if (filterStr) x.filter = filterStr;
    x.drawImage(img, 0, 0, w, h);
    x.filter = 'none';
    return c;
  }
  function px(canvas, fn) {
    var ctx = canvas.getContext('2d');
    var id = ctx.getImageData(0, 0, canvas.width, canvas.height);
    fn(id.data, canvas.width, canvas.height);
    ctx.putImageData(id, 0, 0);
    return canvas;
  }
  function convolve(canvas, k, div, bias) {
    var ctx = canvas.getContext('2d');
    var src = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var dst = ctx.createImageData(canvas.width, canvas.height);
    var w = canvas.width, hh = canvas.height, s = src.data, d = dst.data;
    for (var y = 0; y < hh; y++) for (var x = 0; x < w; x++) {
      var r = 0, g = 0, b = 0;
      for (var ky = -1; ky <= 1; ky++) for (var kx = -1; kx <= 1; kx++) {
        var pxx = clamp(x + kx, 0, w - 1), py = clamp(y + ky, 0, hh - 1);
        var i = (py * w + pxx) * 4, kv = k[(ky + 1) * 3 + kx + 1];
        r += s[i] * kv; g += s[i + 1] * kv; b += s[i + 2] * kv;
      }
      var o = (y * w + x) * 4;
      d[o] = clamp(r / div + (bias || 0), 0, 255);
      d[o + 1] = clamp(g / div + (bias || 0), 0, 255);
      d[o + 2] = clamp(b / div + (bias || 0), 0, 255);
      d[o + 3] = s[o + 3];
    }
    ctx.putImageData(dst, 0, 0);
    return canvas;
  }
  function sobel(canvas) {
    var ctx = canvas.getContext('2d');
    var src = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var dst = ctx.createImageData(canvas.width, canvas.height);
    var w = canvas.width, hh = canvas.height, s = src.data, d = dst.data;
    function lum(x, y) {
      x = clamp(x, 0, w - 1); y = clamp(y, 0, hh - 1);
      var i = (y * w + x) * 4;
      return 0.299 * s[i] + 0.587 * s[i + 1] + 0.114 * s[i + 2];
    }
    for (var y = 0; y < hh; y++) for (var x = 0; x < w; x++) {
      var gx = -lum(x - 1, y - 1) - 2 * lum(x - 1, y) - lum(x - 1, y + 1) +
        lum(x + 1, y - 1) + 2 * lum(x + 1, y) + lum(x + 1, y + 1);
      var gy = -lum(x - 1, y - 1) - 2 * lum(x, y - 1) - lum(x + 1, y - 1) +
        lum(x - 1, y + 1) + 2 * lum(x, y + 1) + lum(x + 1, y + 1);
      var m = clamp(Math.sqrt(gx * gx + gy * gy), 0, 255);
      var o = (y * w + x) * 4;
      d[o] = d[o + 1] = d[o + 2] = m; d[o + 3] = s[o + 3];
    }
    ctx.putImageData(dst, 0, 0);
    return canvas;
  }
  function pixelateCanvas(canvas, block) {
    var ctx = canvas.getContext('2d');
    var w = canvas.width, hh = canvas.height;
    var small = makeCanvas(Math.max(1, Math.ceil(w / block)), Math.max(1, Math.ceil(hh / block)));
    small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, w, hh);
    ctx.imageSmoothingEnabled = true;
    return canvas;
  }
  function hexRgb(hex) {
    hex = String(hex || '#000000').replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(function (c) { return c + c; }).join('');
    return { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) };
  }
  function downloadCanvas(canvas, filename, mime, quality, toolSlug) {
    return TH.canvasToBlob(canvas, mime || 'image/png', quality).then(function (b) {
      TH.downloadBlob(b, filename);
      if (toolSlug) TH.recordRecentFile(filename, toolSlug);
      return b;
    });
  }

  /* ---------------- ICO writer (ICONDIR + entries + PNG data) ---------------- */
  function buildICO(entries) {
    /* entries: [{size:number, blob:Blob}] — PNG data per size */
    return Promise.all(entries.map(function (e) { return e.blob.arrayBuffer(); })).then(function (bufs) {
      var count = entries.length;
      var header = new DataView(new ArrayBuffer(6 + 16 * count));
      header.setUint16(0, 0, true);
      header.setUint16(2, 1, true);
      header.setUint16(4, count, true);
      var offset = 6 + 16 * count;
      var parts = [header.buffer];
      bufs.forEach(function (buf, i) {
        var size = entries[i].size, o = 6 + i * 16;
        header.setUint8(o, size >= 256 ? 0 : size);
        header.setUint8(o + 1, size >= 256 ? 0 : size);
        header.setUint8(o + 2, 0);
        header.setUint8(o + 3, 0);
        header.setUint16(o + 4, 1, true);
        header.setUint16(o + 6, 32, true);
        header.setUint32(o + 8, buf.byteLength, true);
        header.setUint32(o + 12, offset, true);
        offset += buf.byteLength;
        parts.push(buf);
      });
      return new Blob(parts, { type: 'image/x-icon' });
    });
  }
  function canvasToPngBlob(canvas) { return TH.canvasToBlob(canvas, 'image/png'); }
  function resizedPng(img, size) {
    var c = makeCanvas(size, size);
    c.getContext('2d').drawImage(img, 0, 0, size, size);
    return canvasToPngBlob(c);
  }

  /* ---------------- minimal JPEG EXIF (APP1 / TIFF IFD0 + ExifIFD) ---------------- */
  var EXIF_TAGS = {
    0x010E: 'Description', 0x010F: 'Camera make', 0x0110: 'Camera model',
    0x0112: 'Orientation', 0x0131: 'Software', 0x0132: 'Date/time',
    0x013B: 'Artist', 0x829A: 'Exposure time', 0x829D: 'F-number',
    0x8827: 'ISO speed', 0x9209: 'Flash', 0x920A: 'Focal length',
    0xA002: 'Pixel width', 0xA003: 'Pixel height', 0xA434: 'Lens model'
  };
  var TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  function parseTIFF(dv, base) {
    var le = dv.getUint16(base) === 0x4949;
    function u16(o) { return dv.getUint16(base + o, le); }
    function u32(o) { return dv.getUint32(base + o, le); }
    function readValue(type, n, fieldAbs, valOff) {
      var size = (TYPE_SIZE[type] || 1) * n;
      var off = size <= 4 ? fieldAbs : base + valOff;
      if (type === 2) {
        var s = '';
        for (var i = 0; i < n; i++) { var c = dv.getUint8(off + i); if (!c) break; s += String.fromCharCode(c); }
        return s;
      }
      if (type === 3) return n === 1 ? dv.getUint16(off, le) : Array.prototype.map.call(new Array(n), function (_, i) { return dv.getUint16(off + i * 2, le); }).join(', ');
      if (type === 4) return n === 1 ? dv.getUint32(off, le) : dv.getUint32(off, le);
      if (type === 5) {
        var num = dv.getUint32(off, le), den = dv.getUint32(off + 4, le);
        if (!den) return num;
        var v = num / den;
        return (Math.abs(v) < 1 && num !== 0) ? ('1/' + Math.round(den / num) + ' s') : (Math.round(v * 100) / 100 + '');
      }
      return null;
    }
    function readIFD(ifdOff, out) {
      if (ifdOff <= 0 || base + ifdOff + 2 > dv.byteLength) return;
      var count = u16(ifdOff);
      for (var i = 0; i < count; i++) {
        var e = ifdOff + 2 + i * 12;
        if (base + e + 12 > dv.byteLength) break;
        var tag = u16(e), type = u16(e + 2), n = u32(e + 4);
        if (tag === 0x8769) { readIFD(u32(e + 8), out); continue; }
        if (!EXIF_TAGS[tag]) continue;
        var v = readValue(type, n, base + e + 8, u32(e + 8));
        if (v != null && v !== '') out[EXIF_TAGS[tag]] = v;
      }
    }
    var out = {};
    readIFD(u32(4), out);
    return out;
  }
  function parseJPEGExif(buf) {
    try {
      var dv = new DataView(buf);
      if (dv.getUint16(0) !== 0xFFD8) return null;
      var off = 2;
      while (off + 4 < dv.byteLength) {
        if (dv.getUint8(off) !== 0xFF) break;
        var marker = dv.getUint8(off + 1);
        var len = dv.getUint16(off + 2);
        if (marker === 0xE1 && dv.getUint32(off + 4) === 0x45786966 && dv.getUint16(off + 8) === 0) {
          return parseTIFF(dv, off + 10);
        }
        if (marker === 0xDA || len < 2) break;
        off += 2 + len;
      }
    } catch (e) { /* malformed JPEG — report no EXIF */ }
    return null;
  }


  /* ---------------- control builder ---------------- */
  /* defs: [{id,label,type:'range'|'number'|'text'|'color'|'select'|'check'|'textarea',
             min,max,step,val,opts:[{v,l}],unit,placeholder,rows}] */
  function fmtRange(d, v) {
    var s = String(v);
    if (d.unit) s += d.unit;
    return s;
  }
  function buildControls(box, defs, onChange) {
    var vals = {};
    var deb = TH.debounce(function () { onChange(); }, 120);
    defs.forEach(function (d) {
      var wrap = h('div', 'th-ctrl');
      var lab = h('label', null, d.label || d.id);
      var inp = null;
      if (d.type === 'range') {
        inp = document.createElement('input');
        inp.type = 'range';
        inp.min = d.min != null ? d.min : 0;
        inp.max = d.max != null ? d.max : 100;
        inp.step = d.step || 1;
        inp.value = d.val != null ? d.val : 0;
        var out = h('span', 'th-val', ' ' + fmtRange(d, inp.value));
        lab.appendChild(out);
        vals[d.id] = +inp.value;
        inp.addEventListener('input', function () {
          vals[d.id] = +inp.value;
          out.textContent = ' ' + fmtRange(d, inp.value);
          deb();
        });
      } else if (d.type === 'select') {
        inp = document.createElement('select');
        (d.opts || []).forEach(function (o) {
          var op = document.createElement('option');
          op.value = o.v; op.textContent = o.l || o.v;
          inp.appendChild(op);
        });
        inp.value = d.val != null ? d.val : (d.opts && d.opts[0] ? d.opts[0].v : '');
        vals[d.id] = inp.value;
        inp.addEventListener('change', function () { vals[d.id] = inp.value; onChange(); });
      } else if (d.type === 'color') {
        inp = document.createElement('input');
        inp.type = 'color';
        inp.value = d.val || '#000000';
        vals[d.id] = inp.value;
        inp.addEventListener('input', function () { vals[d.id] = inp.value; deb(); });
      } else if (d.type === 'check') {
        inp = document.createElement('input');
        inp.type = 'checkbox';
        inp.checked = !!d.val;
        vals[d.id] = inp.checked;
        inp.addEventListener('change', function () { vals[d.id] = inp.checked; onChange(); });
      } else if (d.type === 'textarea') {
        inp = document.createElement('textarea');
        inp.rows = d.rows || 4;
        inp.value = d.val || '';
        if (d.placeholder) inp.placeholder = d.placeholder;
        vals[d.id] = inp.value;
        inp.addEventListener('input', function () { vals[d.id] = inp.value; deb(); });
      } else if (d.type === 'number') {
        inp = document.createElement('input');
        inp.type = 'number';
        if (d.min != null) inp.min = d.min;
        if (d.max != null) inp.max = d.max;
        if (d.step != null) inp.step = d.step;
        inp.value = d.val != null ? d.val : '';
        if (d.placeholder) inp.placeholder = d.placeholder;
        vals[d.id] = +inp.value;
        inp.addEventListener('input', function () { vals[d.id] = +inp.value; deb(); });
      } else {
        inp = document.createElement('input');
        inp.type = 'text';
        inp.value = d.val || '';
        if (d.placeholder) inp.placeholder = d.placeholder;
        vals[d.id] = inp.value;
        inp.addEventListener('input', function () { vals[d.id] = inp.value; deb(); });
      }
      wrap.appendChild(lab);
      wrap.appendChild(inp);
      if (d.hint) wrap.appendChild(h('div', 'muted', d.hint));
      box.appendChild(wrap);
    });
    return vals;
  }

  /* ---------------- generic single-image tool ---------------- */
  /* spec: {controls, accept, render(st,vals)->canvas, fileName(st,vals),
            mime(vals)->string, quality(vals)->number, onLoad(st),
            extra(box,st,rerender), extraButtons:[fn(st)->el], info(st,vals,canvas)->string} */
  function singleOp(mount, tool, params, spec) {
    mount.innerHTML = '';
    ensureStyle();
    var st = { img: null, file: null, vals: {}, out: null, outBlob: null };
    var dz = h('div', 'dropzone', 'Drop an image here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = spec.accept || 'image/*';
    dz.appendChild(fi);
    mount.appendChild(dz);
    var box = h('div', 'th-box');
    if (spec.controls && spec.controls.length) st.vals = buildControls(box, spec.controls, rerender);
    if (spec.extra) spec.extra(box, st, rerender);
    mount.appendChild(box);
    var wrap = h('div', 'th-preview-wrap');
    var prev = h('canvas', 'preview');
    prev.style.display = 'none';
    wrap.appendChild(prev);
    mount.appendChild(wrap);
    var info = h('div', 'th-info muted');
    mount.appendChild(info);
    var row = h('div', 'btn-row');
    var dl = btn('Download result', download);
    dl.disabled = true;
    row.appendChild(dl);
    if (spec.extraButtons) spec.extraButtons.forEach(function (f) { row.appendChild(f(st)); });
    mount.appendChild(row);

    TH.wireDropzone(dz, fi, function (files) { loadFile(files[0]); });

    function loadFile(file) {
      if (!file) return;
      TH.loadImageFile(file).then(function (r) {
        st.img = r.img; st.file = file;
        dz.textContent = 'Loaded: ' + file.name + ' (' + TH.formatBytes(file.size) + ') — click to change';
        dz.appendChild(fi);
        if (spec.onLoad) spec.onLoad(st);
        rerender();
      }).catch(function (e) { TH.showError(mount, 'Could not load that image: ' + e.message); });
    }
    function rerender() {
      if (!st.img) return;
      try {
        var c = spec.render(st, st.vals);
        if (!c) return;
        st.out = c;
        prev.width = c.width; prev.height = c.height;
        prev.style.display = '';
        prev.getContext('2d').drawImage(c, 0, 0);
        if (spec.afterPreview) spec.afterPreview(st, st.vals, prev);
        dl.disabled = false;
        var parts = ['Original: ' + (st.img.naturalWidth || st.img.width) + ' × ' + (st.img.naturalHeight || st.img.height) +
          ' (' + TH.formatBytes(st.file ? st.file.size : 0) + ')', 'Result: ' + c.width + ' × ' + c.height];
        if (spec.info) { var extra = spec.info(st, st.vals, c); if (extra) parts.push(extra); }
        info.textContent = parts.join('  ·  ');
        var mime = spec.mime ? spec.mime(st.vals) : 'image/png';
        var q = spec.quality ? spec.quality(st.vals) : undefined;
        TH.canvasToBlob(c, mime, q).then(function (b) {
          st.outBlob = b;
          info.textContent = parts.join('  ·  ') + '  ·  ' + TH.formatBytes(b.size);
        }).catch(function () { /* size unknown until download */ });
      } catch (e) {
        TH.showError(mount, 'Processing failed: ' + e.message);
      }
    }
    function download() {
      if (!st.out) return;
      if (spec.download) { if (spec.download(st, st.vals, mount) !== false) return; }
      var mime = spec.mime ? spec.mime(st.vals) : 'image/png';
      var q = spec.quality ? spec.quality(st.vals) : undefined;
      var name = spec.fileName ? spec.fileName(st, st.vals)
        : baseName(st.file ? st.file.name : 'image') + '-edited.' + extFor(mime);
      downloadCanvas(st.out, name, mime, q, tool.slug).then(function () { TH.toast('Downloaded ' + name); })
        .catch(function (e) { TH.showError(mount, 'Export failed: ' + e.message); });
    }
    st.rerender = rerender; st.loadFile = loadFile; st.dl = dl;
    return st;
  }

  /* ---------------- generic multi-file tool ---------------- */
  /* spec: {controls, accept, multiple, processOne(file,img,vals)->Promise<{blob,name}>,
            zipName(vals)->string, onFiles} */
  function multiOp(mount, tool, params, spec) {
    mount.innerHTML = '';
    ensureStyle();
    var vals = {};
    var dz = h('div', 'dropzone', 'Drop images here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = spec.accept || 'image/*'; fi.multiple = spec.multiple !== false;
    dz.appendChild(fi);
    mount.appendChild(dz);
    var box = h('div', 'th-box');
    if (spec.controls && spec.controls.length) vals = buildControls(box, spec.controls, function () {});
    mount.appendChild(box);
    var list = h('ul', 'file-list');
    mount.appendChild(list);
    var row = h('div', 'btn-row');
    var zipBtn = btn('Download all as ZIP', function () {
      var done = results.filter(function (r) { return r.blob; });
      if (!done.length) { TH.toast('No processed files yet'); return; }
      zipDownload(done.map(function (r) { return { name: r.name, blob: r.blob }; }),
        spec.zipName ? spec.zipName(vals) : (tool.slug + '.zip'), mount);
    });
    zipBtn.disabled = true;
    row.appendChild(zipBtn);
    mount.appendChild(row);
    var results = [];
    TH.wireDropzone(dz, fi, function (files) { processFiles(Array.prototype.slice.call(files)); });
    function processFiles(files) {
      if (!files.length) return;
      list.innerHTML = '';
      results = [];
      zipBtn.disabled = true;
      var chain = Promise.resolve();
      files.forEach(function (file) {
        chain = chain.then(function () {
          var li = h('li');
          li.appendChild(h('span', null, file.name + ' (' + TH.formatBytes(file.size) + ') — processing…'));
          list.appendChild(li);
          return TH.loadImageFile(file).then(function (r) {
            return spec.processOne(file, r.img, vals);
          }).then(function (res) {
            results.push(res);
            li.innerHTML = '';
            li.appendChild(h('span', null, res.name + ' (' + TH.formatBytes(file.size) + ' → ' + TH.formatBytes(res.blob.size) + ')'));
            li.appendChild(btn('Download', function () { TH.downloadBlob(res.blob, res.name); }, ''));
            TH.recordRecentFile(res.name, tool.slug);
            zipBtn.disabled = false;
          }).catch(function (e) {
            li.innerHTML = '';
            li.appendChild(h('span', null, file.name + ' — failed: ' + e.message));
          });
        });
      });
      chain.catch(function (e) { TH.showError(mount, e.message); });
    }
    return { vals: vals, processFiles: processFiles };
  }

  /* ---------------- shared render helpers ---------------- */
  function filterRender(filterFn) {
    return function (st, vals) {
      var c = workCanvas(st.img);
      var f = filterFn(vals);
      if (f) {
        var ctx = c.getContext('2d');
        var tmp = drawFiltered(st.img, c.width, c.height, f);
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(tmp, 0, 0);
      }
      return c;
    };
  }
  function pixelRender(opFn) {
    return function (st, vals) {
      var c = workCanvas(st.img);
      return opFn(c, vals);
    };
  }
  var FILTER_PRESETS = {
    noir: 'grayscale(1) contrast(1.4) brightness(0.95)',
    warm: 'sepia(0.5) saturate(1.3) brightness(1.05)',
    matte: 'contrast(0.85) brightness(1.08) saturate(0.85)',
    vivid: 'saturate(1.8) contrast(1.15)',
    faded: 'contrast(0.8) brightness(1.12) saturate(0.7) sepia(0.2)',
    cool: 'hue-rotate(15deg) saturate(1.2) brightness(1.02)',
    vintage: 'sepia(0.7) contrast(0.9) brightness(1.05)',
    drama: 'contrast(1.5) saturate(0.9) brightness(0.9)'
  };
  function wrapText(ctx, text, maxW) {
    var words = String(text || '').split(/\s+/).filter(Boolean);
    var lines = [], line = '';
    words.forEach(function (w) {
      var t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; }
      else line = t;
    });
    if (line) lines.push(line);
    return lines;
  }


  /* ---------------- filter & pixel ops ---------------- */
  function opGrayscale(m, t, p) {
    singleOp(m, t, p, {
      render: filterRender(function () { return 'grayscale(1)'; }),
      fileName: function (st) { return baseName(st.file.name) + '-grayscale.png'; }
    });
  }
  function opSepia(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'amt', label: 'Sepia strength', type: 'range', min: 0, max: 100, val: 100, unit: '%' }],
      render: filterRender(function (v) { return 'sepia(' + (v.amt / 100) + ')'; }),
      fileName: function (st) { return baseName(st.file.name) + '-sepia.png'; }
    });
  }
  function opInvert(m, t, p) {
    singleOp(m, t, p, {
      render: filterRender(function () { return 'invert(1)'; }),
      fileName: function (st) { return baseName(st.file.name) + '-inverted.png'; }
    });
  }
  function opBlurAll(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'r', label: 'Blur radius', type: 'range', min: 0, max: 30, val: 8, unit: 'px' }],
      render: filterRender(function (v) { return 'blur(' + v.r + 'px)'; }),
      fileName: function (st) { return baseName(st.file.name) + '-blurred.png'; }
    });
  }
  function opHueShift(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'deg', label: 'Hue shift', type: 'range', min: -180, max: 180, val: 60, unit: '°' }],
      render: filterRender(function (v) { return 'hue-rotate(' + v.deg + 'deg)'; }),
      fileName: function (st) { return baseName(st.file.name) + '-hue.png'; }
    });
  }
  function opFilters(m, t, p) {
    singleOp(m, t, p, {
      controls: [{
        id: 'preset', label: 'Preset', type: 'select', val: 'noir',
        opts: Object.keys(FILTER_PRESETS).map(function (k) { return { v: k, l: k.charAt(0).toUpperCase() + k.slice(1) }; })
      }],
      render: function (st, vals) {
        var c = workCanvas(st.img);
        var tmp = drawFiltered(st.img, c.width, c.height, FILTER_PRESETS[vals.preset] || 'none');
        c.getContext('2d').drawImage(tmp, 0, 0);
        return c;
      },
      fileName: function (st, vals) { return baseName(st.file.name) + '-' + vals.preset + '.png'; }
    });
  }
  function opPosterize(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'levels', label: 'Levels', type: 'range', min: 2, max: 10, val: 4 }],
      render: pixelRender(function (c, v) {
        return px(c, function (d) {
          var n = v.levels;
          for (var i = 0; i < d.length; i += 4) {
            d[i] = Math.round(Math.round(d[i] / 255 * (n - 1)) / (n - 1) * 255);
            d[i + 1] = Math.round(Math.round(d[i + 1] / 255 * (n - 1)) / (n - 1) * 255);
            d[i + 2] = Math.round(Math.round(d[i + 2] / 255 * (n - 1)) / (n - 1) * 255);
          }
        });
      }),
      fileName: function (st) { return baseName(st.file.name) + '-posterized.png'; }
    });
  }
  function opThreshold(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'cut', label: 'Cutoff', type: 'range', min: 0, max: 255, val: 128 }],
      render: pixelRender(function (c, v) {
        return px(c, function (d) {
          for (var i = 0; i < d.length; i += 4) {
            var lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            var o = lum >= v.cut ? 255 : 0;
            d[i] = d[i + 1] = d[i + 2] = o;
          }
        });
      }),
      fileName: function (st) { return baseName(st.file.name) + '-threshold.png'; }
    });
  }
  function opSolarize(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'thr', label: 'Threshold', type: 'range', min: 0, max: 255, val: 128 }],
      render: pixelRender(function (c, v) {
        return px(c, function (d) {
          for (var i = 0; i < d.length; i += 4) {
            if (d[i] > v.thr) d[i] = 255 - d[i];
            if (d[i + 1] > v.thr) d[i + 1] = 255 - d[i + 1];
            if (d[i + 2] > v.thr) d[i + 2] = 255 - d[i + 2];
          }
        });
      }),
      fileName: function (st) { return baseName(st.file.name) + '-solarized.png'; }
    });
  }
  function opEmboss(m, t, p) {
    singleOp(m, t, p, {
      render: pixelRender(function (c) {
        return convolve(c, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 1, 128);
      }),
      fileName: function (st) { return baseName(st.file.name) + '-embossed.png'; }
    });
  }
  function opEdgeDetect(m, t, p) {
    singleOp(m, t, p, {
      render: pixelRender(function (c) { return sobel(c); }),
      fileName: function (st) { return baseName(st.file.name) + '-edges.png'; }
    });
  }
  function opSketch(m, t, p) {
    singleOp(m, t, p, {
      render: pixelRender(function (c) {
        var ctx = c.getContext('2d');
        var w = c.width, hh = c.height;
        var gray = ctx.getImageData(0, 0, w, hh);
        var g = gray.data;
        for (var i = 0; i < g.length; i += 4) {
          var l = 0.299 * g[i] + 0.587 * g[i + 1] + 0.114 * g[i + 2];
          g[i] = g[i + 1] = g[i + 2] = l;
        }
        /* inverted + blurred copy (colour-dodge blend) */
        var inv = makeCanvas(w, hh);
        var ix = inv.getContext('2d');
        ix.filter = 'invert(1) blur(3px)';
        ix.drawImage(c, 0, 0);
        ix.filter = 'none';
        var invData = ix.getImageData(0, 0, w, hh).data;
        for (var j = 0; j < g.length; j += 4) {
          var base = g[j], blend = invData[j];
          var out = blend >= 255 ? 255 : Math.min(255, base * 255 / (255 - blend));
          g[j] = g[j + 1] = g[j + 2] = out;
        }
        ctx.putImageData(gray, 0, 0);
        return c;
      }),
      fileName: function (st) { return baseName(st.file.name) + '-sketch.png'; }
    });
  }
  function opHalftone(m, t, p) {
    singleOp(m, t, p, {
      controls: [
        { id: 'cell', label: 'Dot spacing', type: 'range', min: 4, max: 24, val: 10, unit: 'px' },
        { id: 'ink', label: 'Ink colour', type: 'color', val: '#111111' },
        { id: 'bg', label: 'Paper colour', type: 'color', val: '#ffffff' }
      ],
      render: function (st, vals) {
        var src = workCanvas(st.img);
        var ctx = src.getContext('2d');
        var id = ctx.getImageData(0, 0, src.width, src.height).data;
        var out = makeCanvas(src.width, src.height);
        var o = out.getContext('2d');
        o.fillStyle = vals.bg; o.fillRect(0, 0, out.width, out.height);
        o.fillStyle = vals.ink;
        var cell = vals.cell;
        for (var y = 0; y < src.height; y += cell) for (var x = 0; x < src.width; x += cell) {
          var i = (y * src.width + x) * 4;
          var lum = 0.299 * id[i] + 0.587 * id[i + 1] + 0.114 * id[i + 2];
          var r = (1 - lum / 255) * cell * 0.7;
          if (r > 0.4) { o.beginPath(); o.arc(x + cell / 2, y + cell / 2, r, 0, Math.PI * 2); o.fill(); }
        }
        return out;
      },
      fileName: function (st) { return baseName(st.file.name) + '-halftone.png'; }
    });
  }
  function opPixelateAll(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'block', label: 'Pixel size', type: 'range', min: 2, max: 64, val: 12, unit: 'px' }],
      render: pixelRender(function (c, v) { return pixelateCanvas(c, v.block); }),
      fileName: function (st) { return baseName(st.file.name) + '-pixelated.png'; }
    });
  }
  function opColorize(m, t, p) {
    singleOp(m, t, p, {
      controls: [
        { id: 'tint', label: 'Tint colour', type: 'color', val: '#3b82f6' },
        { id: 'amt', label: 'Strength', type: 'range', min: 0, max: 100, val: 80, unit: '%' }
      ],
      render: pixelRender(function (c, v) {
        var tint = hexRgb(v.tint), s = v.amt / 100;
        return px(c, function (d) {
          for (var i = 0; i < d.length; i += 4) {
            var lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            d[i] = clamp(lum * (1 - s) + lum * tint.r / 255 * s, 0, 255);
            d[i + 1] = clamp(lum * (1 - s) + lum * tint.g / 255 * s, 0, 255);
            d[i + 2] = clamp(lum * (1 - s) + lum * tint.b / 255 * s, 0, 255);
          }
        });
      }),
      fileName: function (st) { return baseName(st.file.name) + '-colorized.png'; }
    });
  }
  function opVignette(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'amt', label: 'Vignette strength', type: 'range', min: 0, max: 100, val: 60, unit: '%' }],
      render: function (st, vals) {
        var c = workCanvas(st.img);
        var ctx = c.getContext('2d');
        var cx = c.width / 2, cy = c.height / 2;
        var r = Math.sqrt(cx * cx + cy * cy);
        var g = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,0,' + (vals.amt / 100) + ')');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, c.width, c.height);
        return c;
      },
      fileName: function (st) { return baseName(st.file.name) + '-vignette.png'; }
    });
  }
  function opGrain(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'amt', label: 'Grain amount', type: 'range', min: 0, max: 100, val: 30, unit: '%' }],
      render: pixelRender(function (c, v) {
        var a = v.amt / 100 * 64;
        return px(c, function (d) {
          for (var i = 0; i < d.length; i += 4) {
            var n = (Math.random() - 0.5) * 2 * a;
            d[i] = clamp(d[i] + n, 0, 255);
            d[i + 1] = clamp(d[i + 1] + n, 0, 255);
            d[i + 2] = clamp(d[i + 2] + n, 0, 255);
          }
        });
      }),
      fileName: function (st) { return baseName(st.file.name) + '-grain.png'; }
    });
  }
  function opSharpen(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'amt', label: 'Sharpen amount', type: 'range', min: 0, max: 100, val: 50, unit: '%' }],
      render: pixelRender(function (c, v) {
        var a = v.amt / 100;
        var k = [0, -a, 0, -a, 1 + 4 * a, -a, 0, -a, 0];
        return convolve(c, k, 1, 0);
      }),
      fileName: function (st) { return baseName(st.file.name) + '-sharpened.png'; }
    });
  }
  function opGamma(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'g', label: 'Gamma', type: 'range', min: 10, max: 300, val: 100, unit: '%', step: 5 }],
      render: pixelRender(function (c, v) {
        var g = v.g / 100;
        var lut = [];
        for (var i = 0; i < 256; i++) lut[i] = clamp(Math.pow(i / 255, 1 / g) * 255, 0, 255);
        return px(c, function (d) {
          for (var j = 0; j < d.length; j += 4) { d[j] = lut[d[j]]; d[j + 1] = lut[d[j + 1]]; d[j + 2] = lut[d[j + 2]]; }
        });
      }),
      fileName: function (st) { return baseName(st.file.name) + '-gamma.png'; }
    });
  }
  function opDuotone(m, t, p) {
    singleOp(m, t, p, {
      controls: [
        { id: 'dark', label: 'Shadow colour', type: 'color', val: '#0f172a' },
        { id: 'light', label: 'Highlight colour', type: 'color', val: '#facc15' }
      ],
      render: pixelRender(function (c, v) {
        var a = hexRgb(v.dark), b = hexRgb(v.light);
        return px(c, function (d) {
          for (var i = 0; i < d.length; i += 4) {
            var lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
            d[i] = a.r + (b.r - a.r) * lum;
            d[i + 1] = a.g + (b.g - a.g) * lum;
            d[i + 2] = a.b + (b.b - a.b) * lum;
          }
        });
      }),
      fileName: function (st) { return baseName(st.file.name) + '-duotone.png'; }
    });
  }


  /* ---------------- convert / compress / resize / transform ---------------- */
  function opConvert(m, t, p) {
    var fmtOpts = [
      { v: 'png', l: 'PNG' }, { v: 'jpeg', l: 'JPEG' },
      { v: 'webp', l: 'WebP' }, { v: 'avif', l: 'AVIF (if supported)' }
    ];
    var st = singleOp(m, t, p, {
      controls: [
        { id: 'format', label: 'Convert to', type: 'select', val: p.format || 'png', opts: fmtOpts },
        { id: 'q', label: 'Quality (JPEG / WebP / AVIF)', type: 'range', min: 10, max: 100, val: 90, unit: '%' }
      ],
      render: function (st2, vals) {
        var c = makeCanvas(st2.img.naturalWidth, st2.img.naturalHeight);
        if (vals.format === 'jpeg') {
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(st2.img, 0, 0);
        } else {
          c.getContext('2d').drawImage(st2.img, 0, 0);
        }
        return c;
      },
      mime: function (vals) { return mimeFor(vals.format); },
      quality: function (vals) { return vals.q / 100; },
      fileName: function (st2, vals) { return baseName(st2.file.name) + '-converted.' + extFor(mimeFor(vals.format)); },
      download: function (st2, vals, mount) {
        if (vals.format !== 'avif') return false; /* default download path */
        st2.out.toBlob(function (b) {
          if (b) {
            TH.downloadBlob(b, baseName(st2.file.name) + '-converted.avif');
            TH.toast('Downloaded AVIF');
          } else {
            TH.showNotice(mount, 'This browser cannot encode AVIF — downloading as WebP instead.');
            TH.canvasToBlob(st2.out, 'image/webp', vals.q / 100).then(function (wb) {
              TH.downloadBlob(wb, baseName(st2.file.name) + '-converted.webp');
            });
          }
        }, 'image/avif', vals.q / 100);
        return true;
      }
    });
    TH.showNotice(m, 'AVIF encoding depends on your browser. If it is not supported, the download falls back to WebP and says so.');
  }
  function opCompress(m, t, p) {
    singleOp(m, t, p, {
      controls: [
        { id: 'format', label: 'Output format', type: 'select', val: 'jpeg', opts: [{ v: 'jpeg', l: 'JPEG' }, { v: 'webp', l: 'WebP' }, { v: 'png', l: 'PNG' }] },
        { id: 'q', label: 'Quality', type: 'range', min: 5, max: 100, val: 75, unit: '%' },
        { id: 'maxw', label: 'Max width (0 = keep original)', type: 'number', min: 0, max: 8000, val: 0, unit: 'px' }
      ],
      render: function (st, vals) {
        var w = st.img.naturalWidth, hh = st.img.naturalHeight;
        if (vals.maxw > 0 && w > vals.maxw) { hh = Math.round(hh * vals.maxw / w); w = vals.maxw; }
        var c = makeCanvas(w, hh);
        var ctx = c.getContext('2d');
        if (vals.format === 'jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, hh); }
        ctx.drawImage(st.img, 0, 0, w, hh);
        return c;
      },
      mime: function (vals) { return mimeFor(vals.format); },
      quality: function (vals) { return vals.q / 100; },
      fileName: function (st, vals) { return baseName(st.file.name) + '-compressed.' + extFor(mimeFor(vals.format)); },
      info: function (st, vals) {
        var orig = st.file ? st.file.size : 0;
        if (st.outBlob) {
          var saved = Math.round((1 - st.outBlob.size / Math.max(1, orig)) * 100);
          return 'Saved ' + (saved > 0 ? saved + '%' : '0%') + ' (' + TH.formatBytes(orig) + ' → ' + TH.formatBytes(st.outBlob.size) + ')';
        }
        return '';
      }
    });
  }
  function opOptimize(m, t, p) {
    singleOp(m, t, p, {
      render: function (st) {
        var w = st.img.naturalWidth, hh = st.img.naturalHeight;
        if (w > 1920) { hh = Math.round(hh * 1920 / w); w = 1920; }
        var c = makeCanvas(w, hh);
        c.getContext('2d').drawImage(st.img, 0, 0, w, hh);
        return c;
      },
      mime: function () { return 'image/webp'; },
      quality: function () { return 0.8; },
      fileName: function (st) { return baseName(st.file.name) + '-optimized.webp'; },
      info: function (st) {
        if (st.outBlob && st.file) {
          var saved = Math.round((1 - st.outBlob.size / st.file.size) * 100);
          return 'One-click WebP at quality 0.8 (max width 1920px) — saved ' + Math.max(0, saved) + '%';
        }
        return 'One-click WebP at quality 0.8 (max width 1920px).';
      }
    });
  }
  function opStripMetadata(m, t, p) {
    singleOp(m, t, p, {
      render: function (st) {
        var c = makeCanvas(st.img.naturalWidth, st.img.naturalHeight);
        c.getContext('2d').drawImage(st.img, 0, 0);
        return c;
      },
      mime: function (st) {
        return (st.file && /jpe?g/i.test(st.file.type || st.file.name)) ? 'image/jpeg' : 'image/png';
      },
      quality: function () { return 0.92; },
      fileName: function (st) {
        var isJpg = st.file && /jpe?g/i.test(st.file.type || st.file.name);
        return baseName(st.file.name) + '-no-metadata.' + (isJpg ? 'jpg' : 'png');
      },
      info: function () { return 'Re-encoded through canvas, so EXIF, GPS and other embedded metadata are dropped.'; }
    });
    TH.showNotice(m, 'Canvas re-encoding removes EXIF, GPS, thumbnails and other embedded metadata. The image pixels are unchanged apart from JPEG recompression.');
  }
  function opResize(m, t, p) {
    var st = singleOp(m, t, p, {
      controls: [
        { id: 'mode', label: 'Resize by', type: 'select', val: 'pixels', opts: [{ v: 'pixels', l: 'Pixels' }, { v: 'percent', l: 'Percentage' }] },
        { id: 'w', label: 'Width (px)', type: 'number', min: 1, max: 8000, val: 800 },
        { id: 'h', label: 'Height (px)', type: 'number', min: 1, max: 8000, val: 600 },
        { id: 'pct', label: 'Scale (%)', type: 'number', min: 1, max: 500, val: 50 },
        { id: 'lock', label: 'Lock aspect ratio', type: 'check', val: true }
      ],
      render: function (st2, vals) {
        var ow = st2.img.naturalWidth, oh = st2.img.naturalHeight;
        var w, hh;
        if (vals.mode === 'percent') {
          w = Math.max(1, Math.round(ow * vals.pct / 100));
          hh = Math.max(1, Math.round(oh * vals.pct / 100));
        } else {
          w = vals.w || ow; hh = vals.h || oh;
          if (vals.lock) {
            if (st2._lastW !== w) { hh = Math.max(1, Math.round(w * oh / ow)); }
            else { w = Math.max(1, Math.round(hh * ow / oh)); }
          }
          st2._lastW = w;
        }
        var c = makeCanvas(w, hh);
        c.getContext('2d').drawImage(st2.img, 0, 0, w, hh);
        return c;
      },
      fileName: function (st2) {
        var c = st2.out;
        return baseName(st2.file.name) + '-' + (c ? c.width + 'x' + c.height : 'resized') + '.png';
      }
    });
    TH.showNotice(m, 'With aspect lock on, changing the width updates the height automatically (and vice versa).');
  }
  function opCrop(m, t, p) {
    if (p.batch) { opBatchCrop(m, t, p); return; }
    var st = singleOp(m, t, p, {
      controls: [
        { id: 'ratio', label: 'Ratio preset', type: 'select', val: 'free', opts: [
          { v: 'free', l: 'Free' }, { v: '1:1', l: '1:1 square' }, { v: '4:3', l: '4:3' },
          { v: '16:9', l: '16:9' }, { v: '3:2', l: '3:2' }, { v: '9:16', l: '9:16 portrait' }, { v: '2:3', l: '2:3 portrait' }
        ] },
        { id: 'x', label: 'Crop left (px)', type: 'number', min: 0, val: 0 },
        { id: 'y', label: 'Crop top (px)', type: 'number', min: 0, val: 0 },
        { id: 'w', label: 'Crop width (px)', type: 'number', min: 1, val: 0 },
        { id: 'h', label: 'Crop height (px)', type: 'number', min: 1, val: 0 }
      ],
      onLoad: function (st2) {
        st2.vals.x = 0; st2.vals.y = 0;
        st2.vals.w = st2.img.naturalWidth; st2.vals.h = st2.img.naturalHeight;
      },
      render: function (st2, vals) {
        var ow = st2.img.naturalWidth, oh = st2.img.naturalHeight;
        var x = clamp(vals.x || 0, 0, ow - 1), y = clamp(vals.y || 0, 0, oh - 1);
        var w = clamp(vals.w || ow, 1, ow - x), hh = clamp(vals.h || oh, 1, oh - y);
        if (vals.ratio && vals.ratio !== 'free') {
          var parts = vals.ratio.split(':');
          var r = +parts[0] / +parts[1];
          if (w / hh > r) w = Math.round(hh * r); else hh = Math.round(w / r);
          w = Math.min(w, ow - x); hh = Math.min(hh, oh - y);
        }
        var c = makeCanvas(w, hh);
        c.getContext('2d').drawImage(st2.img, x, y, w, hh, 0, 0, w, hh);
        return c;
      },
      fileName: function (st2) { return baseName(st2.file.name) + '-cropped.png'; }
    });
    TH.showNotice(m, 'Enter the crop box in pixels (left / top / width / height). A ratio preset keeps the box at that ratio, centred on the current box.');
  }
  function opBatchCrop(m, t, p) {
    multiOp(m, t, p, {
      controls: [{ id: 'ratio', label: 'Crop ratio', type: 'select', val: '1:1', opts: [
        { v: '1:1', l: '1:1 square' }, { v: '4:3', l: '4:3' }, { v: '16:9', l: '16:9' },
        { v: '3:2', l: '3:2' }, { v: '9:16', l: '9:16 portrait' }, { v: '2:3', l: '2:3 portrait' }
      ] }],
      processOne: function (file, img, vals) {
        var parts = vals.ratio.split(':');
        var r = +parts[0] / +parts[1];
        var w = img.naturalWidth, hh = img.naturalHeight;
        var cw, ch;
        if (w / hh > r) { ch = hh; cw = Math.round(hh * r); } else { cw = w; ch = Math.round(w / r); }
        var x = Math.round((w - cw) / 2), y = Math.round((hh - ch) / 2);
        var c = makeCanvas(cw, ch);
        c.getContext('2d').drawImage(img, x, y, cw, ch, 0, 0, cw, ch);
        return TH.canvasToBlob(c, 'image/png').then(function (b) {
          return { blob: b, name: baseName(file.name) + '-' + vals.ratio.replace(':', 'x') + '.png' };
        });
      },
      zipName: function () { return 'batch-crop.zip'; }
    });
  }
  function rotateCanvas(img, steps, flipH, flipV, angleDeg) {
    var rad = (angleDeg || 0) * Math.PI / 180;
    var w = img.naturalWidth || img.width, hh = img.naturalHeight || img.height;
    var rot = ((steps % 4) + 4) % 4;
    var swap = rot % 2 === 1;
    var bw = swap ? hh : w, bh = swap ? w : hh;
    /* make room for the straighten angle */
    var cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
    var ow = Math.ceil(bw * cos + bh * sin), oh = Math.ceil(bw * sin + bh * cos);
    var c = makeCanvas(ow, oh);
    var ctx = c.getContext('2d');
    ctx.translate(ow / 2, oh / 2);
    if (rad) ctx.rotate(rad);
    if (flipH) ctx.scale(-1, 1);
    if (flipV) ctx.scale(1, -1);
    ctx.rotate(rot * Math.PI / 2);
    ctx.drawImage(img, -w / 2, -hh / 2, w, hh);
    return c;
  }
  function opRotate(m, t, p) {
    if (p.batch) {
      multiOp(m, t, p, {
        controls: [
          { id: 'steps', label: 'Rotate', type: 'select', val: '1', opts: [{ v: '1', l: '90° clockwise' }, { v: '-1', l: '90° counter-clockwise' }, { v: '2', l: '180°' }] },
          { id: 'flipH', label: 'Flip horizontal', type: 'check', val: false },
          { id: 'flipV', label: 'Flip vertical', type: 'check', val: false }
        ],
        processOne: function (file, img, vals) {
          var c = rotateCanvas(img, +vals.steps, vals.flipH, vals.flipV, 0);
          return TH.canvasToBlob(c, 'image/png').then(function (b) {
            return { blob: b, name: baseName(file.name) + '-rotated.png' };
          });
        },
        zipName: function () { return 'batch-rotate.zip'; }
      });
      return;
    }
    var rot = { steps: 0, flipH: false, flipV: false };
    singleOp(m, t, p, {
      controls: [{ id: 'angle', label: 'Straighten angle', type: 'range', min: -45, max: 45, val: 0, unit: '°' }],
      extra: function (box, st, rerender) {
        var row = h('div', 'btn-row');
        row.appendChild(btn('⟲ 90° left', function () { rot.steps--; rerender(); }));
        row.appendChild(btn('90° right ⟳', function () { rot.steps++; rerender(); }));
        row.appendChild(btn('Flip horizontal', function () { rot.flipH = !rot.flipH; rerender(); }));
        row.appendChild(btn('Flip vertical', function () { rot.flipV = !rot.flipV; rerender(); }));
        box.appendChild(row);
      },
      render: function (st, vals) { return rotateCanvas(st.img, rot.steps, rot.flipH, rot.flipV, vals.angle); },
      fileName: function (st) { return baseName(st.file.name) + '-rotated.png'; }
    });
  }
  function opEditor(m, t, p) {
    var rot = { steps: 0, flipH: false, flipV: false };
    var crop = { x: 0, y: 0, w: 0, h: 0, on: false };
    singleOp(m, t, p, {
      controls: [
        { id: 'bright', label: 'Brightness', type: 'range', min: 50, max: 150, val: 100, unit: '%' },
        { id: 'contrast', label: 'Contrast', type: 'range', min: 50, max: 150, val: 100, unit: '%' },
        { id: 'sat', label: 'Saturation', type: 'range', min: 0, max: 200, val: 100, unit: '%' },
        { id: 'filter', label: 'Filter', type: 'select', val: 'none', opts: [
          { v: 'none', l: 'None' }, { v: 'grayscale(1)', l: 'Grayscale' }, { v: 'sepia(1)', l: 'Sepia' },
          { v: 'blur(4px)', l: 'Blur' }, { v: 'invert(1)', l: 'Invert' }
        ] },
        { id: 'cx', label: 'Crop left (px)', type: 'number', min: 0, val: 0 },
        { id: 'cy', label: 'Crop top (px)', type: 'number', min: 0, val: 0 },
        { id: 'cw', label: 'Crop width (px)', type: 'number', min: 0, val: 0 },
        { id: 'ch', label: 'Crop height (px)', type: 'number', min: 0, val: 0 }
      ],
      extra: function (box, st, rerender) {
        var row = h('div', 'btn-row');
        row.appendChild(btn('⟲ 90°', function () { rot.steps--; rerender(); }));
        row.appendChild(btn('90° ⟳', function () { rot.steps++; rerender(); }));
        row.appendChild(btn('Flip H', function () { rot.flipH = !rot.flipH; rerender(); }));
        row.appendChild(btn('Flip V', function () { rot.flipV = !rot.flipV; rerender(); }));
        row.appendChild(btn('Reset all', function () {
          rot.steps = 0; rot.flipH = false; rot.flipV = false;
          crop.on = false;
          st.vals.bright = 100; st.vals.contrast = 100; st.vals.sat = 100; st.vals.filter = 'none';
          rerender();
        }));
        box.appendChild(row);
        box.appendChild(h('div', 'muted', 'Crop: leave width/height at 0 for no crop. Sliders and filters apply live.'));
      },
      onLoad: function (st) {
        st.vals.cw = st.img.naturalWidth; st.vals.ch = st.img.naturalHeight;
      },
      render: function (st, vals) {
        var img = st.img;
        var sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
        if (vals.cw > 0 && vals.ch > 0 && (vals.cw < sw || vals.ch < sh)) {
          sx = clamp(vals.cx || 0, 0, sw - 1); sy = clamp(vals.cy || 0, 0, sh - 1);
          sw = clamp(vals.cw, 1, sw - sx); sh = clamp(vals.ch, 1, sh - sy);
        }
        var src = makeCanvas(sw, sh);
        src.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
        var c = rotateCanvas(src, rot.steps, rot.flipH, rot.flipV, 0);
        var f = 'brightness(' + vals.bright / 100 + ') contrast(' + vals.contrast / 100 + ') saturate(' + vals.sat / 100 + ')' +
          (vals.filter !== 'none' ? ' ' + vals.filter : '');
        var out = makeCanvas(c.width, c.height);
        var ctx = out.getContext('2d');
        ctx.filter = f;
        ctx.drawImage(c, 0, 0);
        ctx.filter = 'none';
        return out;
      },
      fileName: function (st) { return baseName(st.file.name) + '-edited.png'; }
    });
  }
  function opMetadata(m, t, p) {
    mountElInner(m);
    function mountElInner(mount) {
      mount.innerHTML = '';
      ensureStyle();
      var dz = h('div', 'dropzone', 'Drop an image here or click to browse');
      var fi = document.createElement('input');
      fi.type = 'file'; fi.accept = 'image/*';
      dz.appendChild(fi);
      mount.appendChild(dz);
      var out = h('div', 'table-wrap');
      mount.appendChild(out);
      TH.wireDropzone(dz, fi, function (files) { show(files[0]); });
      function show(file) {
        if (!file) return;
        TH.loadImageFile(file).then(function (r) {
          var rows = [
            ['File name', file.name],
            ['File type', file.type || 'unknown'],
            ['File size', TH.formatBytes(file.size)],
            ['Dimensions', r.img.naturalWidth + ' × ' + r.img.naturalHeight + ' px'],
            ['Aspect ratio', (r.img.naturalWidth / r.img.naturalHeight).toFixed(3) + ':1']
          ];
          return TH.readFileAsBuffer(file).then(function (buf) {
            var exif = parseJPEGExif(buf);
            var table = h('table', 'data');
            var thead = h('thead'); var tr = h('tr');
            tr.appendChild(h('th', null, 'Property')); tr.appendChild(h('th', null, 'Value'));
            thead.appendChild(tr); table.appendChild(thead);
            var tb = h('tbody');
            rows.forEach(function (rw) {
              var r2 = h('tr');
              r2.appendChild(h('td', null, rw[0])); r2.appendChild(h('td', null, rw[1]));
              tb.appendChild(r2);
            });
            if (exif && Object.keys(exif).length) {
              Object.keys(exif).forEach(function (k) {
                var r2 = h('tr');
                r2.appendChild(h('td', null, 'EXIF · ' + k)); r2.appendChild(h('td', null, String(exif[k])));
                tb.appendChild(r2);
              });
            } else {
              var r2 = h('tr');
              r2.appendChild(h('td', null, 'EXIF')); r2.appendChild(h('td', null, 'No EXIF found in this file.'));
              tb.appendChild(r2);
            }
            table.appendChild(tb);
            out.innerHTML = '';
            out.appendChild(table);
            TH.recordRecentFile(file.name, t.slug);
          });
        }).catch(function (e) { TH.showError(mount, 'Could not read that image: ' + e.message); });
      }
    }
  }
  function opSocialSize(m, t, p) {
    var W = p.width || 1200, Hh = p.height || 630;
    var guidesOn = false;
    var st = singleOp(m, t, p, {
      controls: [
        { id: 'fit', label: 'Fit', type: 'select', val: 'cover', opts: [{ v: 'cover', l: 'Cover (crop to fill)' }, { v: 'contain', l: 'Contain (letterbox)' }] },
        { id: 'bg', label: 'Letterbox colour', type: 'color', val: '#ffffff' },
        { id: 'guides', label: 'Show safe-area guides on preview', type: 'check', val: false }
      ],
      render: function (st2, vals) {
        var c = makeCanvas(W, Hh);
        var ctx = c.getContext('2d');
        ctx.fillStyle = vals.bg; ctx.fillRect(0, 0, W, Hh);
        var iw = st2.img.naturalWidth, ih = st2.img.naturalHeight;
        var s = vals.fit === 'cover' ? Math.max(W / iw, Hh / ih) : Math.min(W / iw, Hh / ih);
        var dw = iw * s, dh = ih * s;
        ctx.drawImage(st2.img, (W - dw) / 2, (Hh - dh) / 2, dw, dh);
        guidesOn = !!vals.guides;
        return c;
      },
      afterPreview: function (st2, vals, prevCanvas) {
        if (!vals.guides) return;
        var ctx = prevCanvas.getContext('2d');
        ctx.save();
        ctx.strokeStyle = 'rgba(255,0,0,0.85)'; ctx.setLineDash([12, 10]); ctx.lineWidth = Math.max(2, W / 400);
        ctx.strokeRect(W * 0.1, Hh * 0.1, W * 0.8, Hh * 0.8);
        ctx.restore();
      },
      fileName: function (st2) { return baseName(st2.file.name) + '-' + W + 'x' + Hh + '.png'; },
      info: function () {
        return 'Target: ' + (p.label || 'social') + ' — ' + W + ' × ' + Hh + ' px' +
          (guidesOn ? ' · guides are preview-only and are NOT in the download' : '');
      }
    });
    if (p.label) TH.showNotice(m, 'Resizes to ' + p.label + ' (' + W + ' × ' + Hh + ').');
  }


  /* ---------------- background removal ---------------- */
  function chromaKeyCanvas(c, target, tol, spill) {
    return px(c, function (d) {
      for (var i = 0; i < d.length; i += 4) {
        var dr = d[i] - target.r, dg = d[i + 1] - target.g, db = d[i + 2] - target.b;
        var dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist < tol) { d[i + 3] = 0; continue; }
        if (spill) {
          /* spill suppression: pull the key colour channel toward the max of the others */
          var mx = Math.max(d[i], d[i + 2]);
          if (target.g >= target.r && target.g >= target.b && d[i + 1] > mx) d[i + 1] = mx;
          if (target.b >= target.r && target.b >= target.g && d[i + 2] > Math.max(d[i], d[i + 1])) d[i + 2] = Math.max(d[i], d[i + 1]);
          if (target.r >= target.g && target.r >= target.b && d[i] > Math.max(d[i + 1], d[i + 2])) d[i] = Math.max(d[i + 1], d[i + 2]);
        }
      }
    });
  }
  function opBgRemove(m, t, p) {
    var picked = { r: 255, g: 255, b: 255 };
    var st = singleOp(m, t, p, {
      controls: [
        { id: 'color', label: 'Colour to remove', type: 'color', val: '#ffffff' },
        { id: 'tol', label: 'Tolerance', type: 'range', min: 0, max: 200, val: 60 }
      ],
      render: function (st2, vals) {
        var c = workCanvas(st2.img);
        return chromaKeyCanvas(c, hexRgb(vals.color), vals.tol, false);
      },
      fileName: function (st2) { return baseName(st2.file.name) + '-no-bg.png'; },
      info: function () { return 'Solid-colour removal by colour distance — not AI segmentation; it works best on flat studio backgrounds.'; }
    });
    TH.showNotice(m, 'This removes one solid colour by colour distance (chroma-key), not AI segmentation. Click the preview image to pick the colour from the photo itself.');
    var prev = st && m.querySelector('canvas.preview');
    /* click-to-pick: attach after first render via delegation on mount */
    m.addEventListener('click', function (e) {
      if (e.target.tagName !== 'CANVAS' || !st.img) return;
      var rect = e.target.getBoundingClientRect();
      var sx = (e.clientX - rect.left) / rect.width * st.out.width;
      var sy = (e.clientY - rect.top) / rect.height * st.out.height;
      var d = st.out.getContext('2d').getImageData(clamp(Math.floor(sx), 0, st.out.width - 1), clamp(Math.floor(sy), 0, st.out.height - 1), 1, 1).data;
      var hex = '#' + [d[0], d[1], d[2]].map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
      var inp = m.querySelector('input[type=color]');
      if (inp) { inp.value = hex; inp.dispatchEvent(new Event('input', { bubbles: true })); }
      TH.toast('Picked ' + hex);
    });
  }
  function opWhiteBgRemove(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'thr', label: 'Whiteness threshold', type: 'range', min: 180, max: 255, val: 240 }],
      render: pixelRender(function (c, v) {
        return px(c, function (d) {
          for (var i = 0; i < d.length; i += 4) {
            var mn = Math.min(d[i], d[i + 1], d[i + 2]);
            var a = clamp(255 - mn, 0, 255);
            /* rescale so near-white edges keep their anti-aliasing */
            if (a > 0 && a < 255) {
              var f = 255 / a;
              d[i] = clamp((d[i] - (255 - a)) * f, 0, 255);
              d[i + 1] = clamp((d[i + 1] - (255 - a)) * f, 0, 255);
              d[i + 2] = clamp((d[i + 2] - (255 - a)) * f, 0, 255);
            }
            d[i + 3] = a;
          }
        });
      }),
      fileName: function (st) { return baseName(st.file.name) + '-transparent.png'; }
    });
  }
  function opSignatureExtractor(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'thr', label: 'Ink darkness threshold', type: 'range', min: 100, max: 250, val: 200 }],
      render: pixelRender(function (c, v) {
        return px(c, function (d) {
          for (var i = 0; i < d.length; i += 4) {
            var mn = Math.min(d[i], d[i + 1], d[i + 2]);
            var a = clamp(255 - mn, 0, 255);
            if (a > 0 && a < 255) {
              var f = 255 / a;
              d[i] = clamp((d[i] - (255 - a)) * f, 0, 255);
              d[i + 1] = clamp((d[i + 1] - (255 - a)) * f, 0, 255);
              d[i + 2] = clamp((d[i + 2] - (255 - a)) * f, 0, 255);
            }
            d[i + 3] = a;
          }
        });
      }),
      fileName: function (st) { return baseName(st.file.name) + '-signature.png'; },
      info: function () { return 'Dark ink on a white page becomes a transparent PNG. Works on scanned signatures, not on coloured backgrounds.'; }
    });
  }
  function opGreenScreen(m, t, p) {
    singleOp(m, t, p, {
      controls: [
        { id: 'key', label: 'Key colour', type: 'select', val: 'green', opts: [{ v: 'green', l: 'Green screen' }, { v: 'blue', l: 'Blue screen' }, { v: 'custom', l: 'Custom colour' }] },
        { id: 'color', label: 'Custom colour', type: 'color', val: '#00ff00' },
        { id: 'tol', label: 'Tolerance', type: 'range', min: 0, max: 200, val: 80 },
        { id: 'spill', label: 'Suppress colour spill on edges', type: 'check', val: true }
      ],
      render: function (st, vals) {
        var target = vals.key === 'green' ? { r: 0, g: 255, b: 0 } : vals.key === 'blue' ? { r: 0, g: 0, b: 255 } : hexRgb(vals.color);
        var c = workCanvas(st.img);
        return chromaKeyCanvas(c, target, vals.tol, vals.spill);
      },
      fileName: function (st) { return baseName(st.file.name) + '-keyed.png'; },
      info: function () { return 'Chroma-key by colour distance with spill suppression — not AI segmentation.'; }
    });
  }

  /* ---------------- text on image ---------------- */
  function opWatermark(m, t, p) {
    singleOp(m, t, p, {
      controls: [
        { id: 'text', label: 'Watermark text', type: 'text', val: '© ToolHive' },
        { id: 'pos', label: 'Position', type: 'select', val: 'br', opts: [
          { v: 'tl', l: 'Top left' }, { v: 'tc', l: 'Top centre' }, { v: 'tr', l: 'Top right' },
          { v: 'cl', l: 'Middle left' }, { v: 'cc', l: 'Centre' }, { v: 'cr', l: 'Middle right' },
          { v: 'bl', l: 'Bottom left' }, { v: 'bc', l: 'Bottom centre' }, { v: 'br', l: 'Bottom right' }
        ] },
        { id: 'size', label: 'Font size (% of width)', type: 'range', min: 2, max: 12, val: 4 },
        { id: 'op', label: 'Opacity', type: 'range', min: 5, max: 100, val: 50, unit: '%' },
        { id: 'tile', label: 'Tile across the whole image', type: 'check', val: false }
      ],
      render: function (st, vals) {
        var c = workCanvas(st.img);
        var ctx = c.getContext('2d');
        var fs = Math.max(10, c.width * vals.size / 100);
        ctx.font = 'bold ' + fs + 'px Arial, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,' + vals.op / 100 + ')';
        ctx.strokeStyle = 'rgba(0,0,0,' + vals.op / 100 * 0.6 + ')';
        ctx.lineWidth = Math.max(1, fs / 12);
        ctx.textBaseline = 'middle';
        function drawAt(x, y, align) {
          ctx.textAlign = align || 'center';
          ctx.strokeText(vals.text, x, y);
          ctx.fillText(vals.text, x, y);
        }
        if (vals.tile) {
          var stepX = ctx.measureText(vals.text).width + fs * 2, stepY = fs * 3;
          ctx.save(); ctx.translate(c.width / 2, c.height / 2); ctx.rotate(-Math.PI / 6); ctx.translate(-c.width / 2, -c.height / 2);
          for (var y = -stepY; y < c.height + stepY; y += stepY)
            for (var x = 0; x < c.width + stepX; x += stepX) drawAt(x, y);
          ctx.restore();
        } else {
          var pad = fs * 0.8;
          var pos = {
            tl: [pad, pad, 'left'], tc: [c.width / 2, pad, 'center'], tr: [c.width - pad, pad, 'right'],
            cl: [pad, c.height / 2, 'left'], cc: [c.width / 2, c.height / 2, 'center'], cr: [c.width - pad, c.height / 2, 'right'],
            bl: [pad, c.height - pad, 'left'], bc: [c.width / 2, c.height - pad, 'center'], br: [c.width - pad, c.height - pad, 'right']
          }[vals.pos] || [c.width - pad, c.height - pad, 'right'];
          drawAt(pos[0], pos[1], pos[2]);
        }
        return c;
      },
      fileName: function (st) { return baseName(st.file.name) + '-watermarked.png'; }
    });
  }
  function opMeme(m, t, p) {
    singleOp(m, t, p, {
      controls: [
        { id: 'top', label: 'Top text', type: 'text', val: 'TOP TEXT' },
        { id: 'bottom', label: 'Bottom text', type: 'text', val: 'BOTTOM TEXT' },
        { id: 'size', label: 'Font size', type: 'range', min: 20, max: 120, val: 56, unit: 'px' }
      ],
      render: function (st, vals) {
        var c = workCanvas(st.img);
        var ctx = c.getContext('2d');
        var fs = vals.size * (c.width / 800);
        ctx.font = 'bold ' + fs + 'px Impact, "Arial Black", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(2, fs / 10);
        ctx.lineJoin = 'round';
        function drawLines(text, y) {
          var lines = wrapText(ctx, text.toUpperCase(), c.width * 0.92);
          lines.forEach(function (ln, i) {
            var yy = y + i * fs * 1.1;
            ctx.strokeText(ln, c.width / 2, yy);
            ctx.fillText(ln, c.width / 2, yy);
          });
          return lines.length;
        }
        if (vals.top) drawLines(vals.top, c.height * 0.03);
        if (vals.bottom) {
          ctx.textBaseline = 'bottom';
          var lines = wrapText(ctx, vals.bottom.toUpperCase(), c.width * 0.92);
          lines.forEach(function (ln, i) {
            var yy = c.height * 0.97 - (lines.length - 1 - i) * fs * 1.1;
            ctx.strokeText(ln, c.width / 2, yy);
            ctx.fillText(ln, c.width / 2, yy);
          });
        }
        return c;
      },
      fileName: function (st) { return baseName(st.file.name) + '-meme.png'; }
    });
  }
  function opCaption(m, t, p) {
    singleOp(m, t, p, {
      controls: [
        { id: 'text', label: 'Caption', type: 'text', val: 'My caption' },
        { id: 'pos', label: 'Position', type: 'select', val: 'below', opts: [{ v: 'below', l: 'Below image' }, { v: 'above', l: 'Above image' }] },
        { id: 'bg', label: 'Bar colour', type: 'color', val: '#111111' },
        { id: 'fg', label: 'Text colour', type: 'color', val: '#ffffff' },
        { id: 'size', label: 'Font size', type: 'range', min: 16, max: 90, val: 40, unit: 'px' }
      ],
      render: function (st, vals) {
        var iw = st.img.naturalWidth, ih = st.img.naturalHeight;
        var barH = Math.round(vals.size * 2);
        var c = makeCanvas(iw, ih + barH);
        var ctx = c.getContext('2d');
        ctx.fillStyle = vals.bg;
        var yImg = vals.pos === 'above' ? barH : 0;
        var yBar = vals.pos === 'above' ? 0 : ih;
        ctx.fillRect(0, yBar, iw, barH);
        ctx.drawImage(st.img, 0, yImg, iw, ih);
        ctx.fillStyle = vals.fg;
        ctx.font = 'bold ' + vals.size + 'px Arial, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        var lines = wrapText(ctx, vals.text, iw * 0.92);
        lines.forEach(function (ln, i) { ctx.fillText(ln, iw / 2, yBar + barH / 2 + (i - (lines.length - 1) / 2) * vals.size * 1.1); });
        return c;
      },
      fileName: function (st) { return baseName(st.file.name) + '-captioned.png'; }
    });
  }
  function opAddText(m, t, p) {
    singleOp(m, t, p, {
      controls: [
        { id: 'text', label: 'Text', type: 'text', val: 'Hello!' },
        { id: 'x', label: 'Position X (%)', type: 'range', min: 0, max: 100, val: 50, unit: '%' },
        { id: 'y', label: 'Position Y (%)', type: 'range', min: 0, max: 100, val: 50, unit: '%' },
        { id: 'size', label: 'Font size', type: 'range', min: 12, max: 200, val: 64, unit: 'px' },
        { id: 'color', label: 'Text colour', type: 'color', val: '#ffffff' },
        { id: 'outline', label: 'Black outline', type: 'check', val: true },
        { id: 'font', label: 'Font', type: 'select', val: 'Arial', opts: [
          { v: 'Arial', l: 'Arial' }, { v: 'Georgia', l: 'Georgia (serif)' }, { v: 'Impact', l: 'Impact' },
          { v: 'Courier New', l: 'Courier New (mono)' }, { v: 'Comic Sans MS', l: 'Comic Sans MS' }
        ] }
      ],
      render: function (st, vals) {
        var c = workCanvas(st.img);
        var ctx = c.getContext('2d');
        var fs = vals.size * (c.width / 800);
        ctx.font = 'bold ' + fs + 'px ' + vals.font + ', sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        var x = c.width * vals.x / 100, y = c.height * vals.y / 100;
        if (vals.outline) { ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(2, fs / 10); ctx.lineJoin = 'round'; ctx.strokeText(vals.text, x, y); }
        ctx.fillStyle = vals.color;
        ctx.fillText(vals.text, x, y);
        return c;
      },
      fileName: function (st) { return baseName(st.file.name) + '-text.png'; }
    });
  }

  /* ---------------- shapes & frames ---------------- */
  function opCircleCrop(m, t, p) {
    singleOp(m, t, p, {
      render: function (st) {
        var s = Math.min(st.img.naturalWidth, st.img.naturalHeight);
        var c = makeCanvas(s, s);
        var ctx = c.getContext('2d');
        ctx.beginPath(); ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2); ctx.clip();
        var sx = (st.img.naturalWidth - s) / 2, sy = (st.img.naturalHeight - s) / 2;
        ctx.drawImage(st.img, sx, sy, s, s, 0, 0, s, s);
        return c;
      },
      fileName: function (st) { return baseName(st.file.name) + '-circle.png'; }
    });
  }
  function opRoundedCorners(m, t, p) {
    singleOp(m, t, p, {
      controls: [{ id: 'r', label: 'Corner radius', type: 'range', min: 0, max: 200, val: 48, unit: 'px' }],
      render: function (st, vals) {
        var c = workCanvas(st.img);
        var ctx = c.getContext('2d');
        var r = Math.min(vals.r, c.width / 2, c.height / 2);
        var tmp = makeCanvas(c.width, c.height);
        tmp.getContext('2d').drawImage(c, 0, 0);
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.beginPath();
        ctx.moveTo(r, 0); ctx.lineTo(c.width - r, 0); ctx.arcTo(c.width, 0, c.width, r, r);
        ctx.lineTo(c.width, c.height - r); ctx.arcTo(c.width, c.height, c.width - r, c.height, r);
        ctx.lineTo(r, c.height); ctx.arcTo(0, c.height, 0, c.height - r, r);
        ctx.lineTo(0, r); ctx.arcTo(0, 0, r, 0, r);
        ctx.closePath(); ctx.clip();
        ctx.drawImage(tmp, 0, 0);
        return c;
      },
      fileName: function (st) { return baseName(st.file.name) + '-rounded.png'; }
    });
  }
  function opBorderFrame(m, t, p) {
    singleOp(m, t, p, {
      controls: [
        { id: 'border', label: 'Border width', type: 'range', min: 0, max: 60, val: 12, unit: 'px' },
        { id: 'borderColor', label: 'Border colour', type: 'color', val: '#111111' },
        { id: 'pad', label: 'Padding', type: 'range', min: 0, max: 80, val: 24, unit: 'px' },
        { id: 'bg', label: 'Padding colour', type: 'color', val: '#ffffff' },
        { id: 'shadow', label: 'Drop shadow', type: 'check', val: true }
      ],
      render: function (st, vals) {
        var iw = st.img.naturalWidth, ih = st.img.naturalHeight;
        var pad = vals.pad, b = vals.border;
        var c = makeCanvas(iw + (pad + b) * 2, ih + (pad + b) * 2);
        var ctx = c.getContext('2d');
        ctx.fillStyle = vals.bg; ctx.fillRect(0, 0, c.width, c.height);
        if (vals.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8; }
        ctx.fillStyle = vals.borderColor;
        ctx.fillRect(pad, pad, iw + b * 2, ih + b * 2);
        ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        ctx.drawImage(st.img, pad + b, pad + b, iw, ih);
        return c;
      },
      fileName: function (st) { return baseName(st.file.name) + '-framed.png'; }
    });
  }


  /* ---------------- generators & misc single tools ---------------- */
  function opPlaceholder(m, t, p) {
    mountGen(m, t, function (vals) {
      var w = vals.w, hh = vals.h;
      if (vals.format === 'svg') {
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + hh + '">' +
          '<rect width="100%" height="100%" fill="' + vals.bg + '"/>' +
          '<text x="50%" y="50%" fill="' + vals.fg + '" font-family="Arial,sans-serif" font-size="' + Math.max(12, Math.min(w, hh) / 8) +
          '" text-anchor="middle" dominant-baseline="middle">' + TH.escapeHtml(vals.text || (w + ' × ' + hh)) + '</text></svg>';
        return { svg: svg, name: 'placeholder-' + w + 'x' + hh + '.svg' };
      }
      var c = makeCanvas(w, hh);
      var ctx = c.getContext('2d');
      ctx.fillStyle = vals.bg; ctx.fillRect(0, 0, w, hh);
      ctx.fillStyle = vals.fg;
      ctx.font = 'bold ' + Math.max(12, Math.min(w, hh) / 8) + 'px Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(vals.text || (w + ' × ' + hh), w / 2, hh / 2);
      return { canvas: c, name: 'placeholder-' + w + 'x' + hh + '.' + (vals.format === 'jpeg' ? 'jpg' : 'png') };
    }, [
      { id: 'w', label: 'Width (px)', type: 'number', min: 1, max: 8000, val: 600 },
      { id: 'h', label: 'Height (px)', type: 'number', min: 1, max: 8000, val: 400 },
      { id: 'bg', label: 'Background colour', type: 'color', val: '#cccccc' },
      { id: 'fg', label: 'Text colour', type: 'color', val: '#333333' },
      { id: 'text', label: 'Text (blank = dimensions)', type: 'text', val: '' },
      { id: 'format', label: 'Format', type: 'select', val: 'png', opts: [{ v: 'png', l: 'PNG' }, { v: 'jpeg', l: 'JPEG' }, { v: 'svg', l: 'SVG' }] }
    ]);
    function mountGen(mount, tool, gen, controls) {
      mount.innerHTML = '';
      ensureStyle();
      var vals = {};
      var box = h('div', 'th-box');
      vals = buildControls(box, controls, render);
      mount.appendChild(box);
      var wrap = h('div', 'th-preview-wrap');
      var prev = h('canvas', 'preview'); prev.style.display = 'none';
      wrap.appendChild(prev);
      mount.appendChild(wrap);
      var row = h('div', 'btn-row');
      var dl = btn('Download', download);
      row.appendChild(dl);
      mount.appendChild(row);
      var last = null;
      function render() {
        try {
          last = gen(vals);
          if (last.canvas) {
            prev.width = last.canvas.width; prev.height = last.canvas.height;
            prev.style.display = '';
            prev.getContext('2d').drawImage(last.canvas, 0, 0);
          } else { prev.style.display = 'none'; }
        } catch (e) { TH.showError(mount, e.message); }
      }
      function download() {
        if (!last) return;
        if (last.svg) { TH.downloadText(last.svg, last.name, 'image/svg+xml'); return; }
        var mime = vals.format === 'jpeg' ? 'image/jpeg' : 'image/png';
        downloadCanvas(last.canvas, last.name, mime, 0.92, tool.slug);
      }
      render();
    }
  }
  function opImageToBase64(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop an image here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*';
    dz.appendChild(fi);
    m.appendChild(dz);
    var info = h('div', 'th-info muted');
    m.appendChild(info);
    var ta = h('textarea', 'output-box th-mono');
    ta.rows = 8; ta.readOnly = true;
    ta.placeholder = 'The data URI will appear here…';
    m.appendChild(ta);
    var row = h('div', 'btn-row');
    row.appendChild(btn('Copy data URI', function () { if (ta.value) TH.copyText(ta.value, 'Data URI copied'); }));
    row.appendChild(btn('Download .txt', function () { if (ta.value) TH.downloadText(ta.value, 'image-base64.txt'); }));
    m.appendChild(row);
    TH.wireDropzone(dz, fi, function (files) {
      var file = files[0];
      if (!file) return;
      TH.readFileAsDataURL(file).then(function (url) {
        ta.value = url;
        info.textContent = file.name + ' — ' + TH.formatBytes(file.size) + ' → data URI is ' + TH.formatBytes(url.length) + ' (about 33% larger).';
        TH.recordRecentFile(file.name, t.slug);
      }).catch(function (e) { TH.showError(m, e.message); });
    });
  }
  function opSvgToPng(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop an SVG file here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = '.svg,image/svg+xml';
    dz.appendChild(fi);
    m.appendChild(dz);
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'w', label: 'Output width (px)', type: 'number', min: 1, max: 8000, val: 1024 },
      { id: 'h', label: 'Output height (px, 0 = keep ratio)', type: 'number', min: 0, max: 8000, val: 0 },
      { id: 'bg', label: 'Background (transparent if unchecked)', type: 'color', val: '#ffffff' },
      { id: 'opaque', label: 'Fill background', type: 'check', val: false }
    ], render);
    m.appendChild(box);
    var wrap = h('div', 'th-preview-wrap');
    var prev = h('canvas', 'preview'); prev.style.display = 'none';
    wrap.appendChild(prev);
    m.appendChild(wrap);
    var row = h('div', 'btn-row');
    var dl = btn('Download PNG', function () {
      if (!last) return;
      downloadCanvas(last, baseName(svgName) + '.png', 'image/png', undefined, t.slug);
    });
    dl.disabled = true;
    row.appendChild(dl);
    m.appendChild(row);
    var svgText = null, svgName = 'image', last = null;
    TH.wireDropzone(dz, fi, function (files) {
      var file = files[0];
      if (!file) return;
      svgName = file.name;
      file.text().then(function (txt) { svgText = txt; render(); }).catch(function (e) { TH.showError(m, e.message); });
    });
    var paste = h('div', 'th-ctrl');
    paste.appendChild(h('label', null, '…or paste SVG markup'));
    var ta = h('textarea', 'th-mono'); ta.rows = 4; ta.placeholder = '<svg …>…</svg>';
    ta.addEventListener('input', TH.debounce(function () { if (ta.value.trim()) { svgText = ta.value; svgName = 'pasted.svg'; render(); } }, 300));
    paste.appendChild(ta);
    m.appendChild(paste);
    function render() {
      if (!svgText) return;
      var blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        var w = vals.w || img.naturalWidth || 512;
        var hh = vals.h || Math.round(w * (img.naturalHeight || w) / (img.naturalWidth || w));
        var c = makeCanvas(w, hh);
        var ctx = c.getContext('2d');
        if (vals.opaque) { ctx.fillStyle = vals.bg; ctx.fillRect(0, 0, w, hh); }
        ctx.drawImage(img, 0, 0, w, hh);
        last = c;
        prev.width = w; prev.height = hh; prev.style.display = '';
        prev.getContext('2d').drawImage(c, 0, 0);
        dl.disabled = false;
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { TH.showError(m, 'Could not render that SVG (it may reference external files, which browsers block).'); URL.revokeObjectURL(url); };
      img.src = url;
    }
  }
  function opAscii(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop an image here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*';
    dz.appendChild(fi);
    m.appendChild(dz);
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'cols', label: 'Characters wide', type: 'range', min: 20, max: 200, val: 80 },
      { id: 'set', label: 'Character set', type: 'select', val: 'standard', opts: [
        { v: 'standard', l: 'Standard ASCII ( .:-=+*#%@)' },
        { v: 'simple', l: 'Simple ( .#)' },
        { v: 'blocks', l: 'Unicode blocks ( ░▒▓█)' }
      ] },
      { id: 'colored', label: 'Coloured HTML output', type: 'check', val: false },
      { id: 'invert', label: 'Invert brightness', type: 'check', val: false }
    ], render);
    m.appendChild(box);
    var out = h('pre', 'output-box');
    out.style.fontSize = '.72rem'; out.style.lineHeight = '1';
    m.appendChild(out);
    var row = h('div', 'btn-row');
    row.appendChild(btn('Copy', function () { if (lastText) TH.copyText(lastText); }));
    row.appendChild(btn('Download .txt', function () { if (lastText) TH.downloadText(lastText, 'ascii-art.txt'); }));
    row.appendChild(btn('Download .html', function () { if (lastHtml) TH.downloadText(lastHtml, 'ascii-art.html', 'text/html;charset=utf-8'); }));
    m.appendChild(row);
    var img = null, lastText = '', lastHtml = '';
    TH.wireDropzone(dz, fi, function (files) {
      TH.loadImageFile(files[0]).then(function (r) { img = r.img; render(); })
        .catch(function (e) { TH.showError(m, e.message); });
    });
    function render() {
      if (!img) return;
      var sets = {
        standard: ' .:-=+*#%@',
        simple: ' .#',
        blocks: ' ░▒▓█'
      };
      var chars = sets[vals.set] || sets.standard;
      var cols = vals.cols;
      var rows = Math.round(cols * (img.naturalHeight / img.naturalWidth) * 0.5);
      var c = makeCanvas(cols, rows);
      var ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, cols, rows);
      var d = ctx.getImageData(0, 0, cols, rows).data;
      var lines = [], htmlLines = [];
      for (var y = 0; y < rows; y++) {
        var line = '', hline = '';
        for (var x = 0; x < cols; x++) {
          var i = (y * cols + x) * 4;
          var lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (vals.invert) lum = 255 - lum;
          var ch = chars[Math.min(chars.length - 1, Math.floor(lum / 256 * chars.length))];
          line += ch;
          hline += '<span style="color:rgb(' + d[i] + ',' + d[i + 1] + ',' + d[i + 2] + ')">' + TH.escapeHtml(ch) + '</span>';
        }
        lines.push(line); htmlLines.push(hline);
      }
      lastText = lines.join('\n');
      lastHtml = '<!doctype html><html><body style="background:#000;margin:0"><pre style="font:8px/8px monospace;letter-spacing:0">' +
        htmlLines.join('\n') + '</pre></body></html>';
      if (vals.colored) {
        out.innerHTML = htmlLines.join('\n');
        out.style.background = '#000';
      } else {
        out.textContent = lastText;
        out.style.background = '';
      }
    }
  }
  function opCompare(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop an image here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*';
    dz.appendChild(fi);
    m.appendChild(dz);
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'fx', label: 'Effect to compare', type: 'select', val: 'grayscale', opts: [
        { v: 'grayscale', l: 'Grayscale' }, { v: 'sepia', l: 'Sepia' }, { v: 'invert', l: 'Invert' },
        { v: 'blur', l: 'Blur' }, { v: 'vivid', l: 'Vivid' }, { v: 'noir', l: 'Noir' }
      ] },
      { id: 'pos', label: 'Divider position', type: 'range', min: 0, max: 100, val: 50, unit: '%' }
    ], render);
    m.appendChild(box);
    var wrap = h('div', 'th-compare');
    wrap.style.display = 'none';
    m.appendChild(wrap);
    var row = h('div', 'btn-row');
    row.appendChild(btn('Download “after” image', function () {
      if (!afterCanvas) return;
      downloadCanvas(afterCanvas, baseName(fileName) + '-' + vals.fx + '.png', 'image/png', undefined, t.slug);
    }));
    m.appendChild(row);
    var img = null, fileName = 'image', beforeCanvas = null, afterCanvas = null;
    TH.wireDropzone(dz, fi, function (files) {
      var file = files[0];
      if (!file) return;
      fileName = file.name;
      TH.loadImageFile(file).then(function (r) { img = r.img; render(); })
        .catch(function (e) { TH.showError(m, e.message); });
    });
    var fxMap = { grayscale: 'grayscale(1)', sepia: 'sepia(1)', invert: 'invert(1)', blur: 'blur(6px)', vivid: 'saturate(1.8) contrast(1.15)', noir: 'grayscale(1) contrast(1.4) brightness(0.95)' };
    function render() {
      if (!img) return;
      var c = workCanvas(img);
      beforeCanvas = c;
      afterCanvas = drawFiltered(img, c.width, c.height, fxMap[vals.fx] || 'none');
      wrap.innerHTML = '';
      wrap.style.display = '';
      var dispW = Math.min(900, c.width);
      var dispH = Math.round(c.height * dispW / c.width);
      wrap.style.width = dispW + 'px';
      wrap.style.height = dispH + 'px';
      wrap.style.maxWidth = '100%';
      [beforeCanvas, afterCanvas].forEach(function (cv) {
        cv.style.width = '100%'; cv.style.height = '100%';
      });
      afterCanvas.style.clipPath = 'inset(0 ' + (100 - vals.pos) + '% 0 0)';
      wrap.appendChild(beforeCanvas);
      wrap.appendChild(afterCanvas);
      var tagB = h('span', 'th-tag', 'BEFORE'); tagB.style.right = '8px';
      var tagA = h('span', 'th-tag', 'AFTER'); tagA.style.left = '8px';
      wrap.appendChild(tagB); wrap.appendChild(tagA);
      var div = h('div', 'th-divider');
      div.style.left = 'calc(' + vals.pos + '% - 1px)';
      wrap.appendChild(div);
      function setPos(clientX) {
        var rect = wrap.getBoundingClientRect();
        var pct = clamp((clientX - rect.left) / rect.width * 100, 0, 100);
        afterCanvas.style.clipPath = 'inset(0 ' + (100 - pct) + '% 0 0)';
        div.style.left = 'calc(' + pct + '% - 1px)';
        var rng = box.querySelector('input[type=range]');
        if (rng) rng.value = Math.round(pct);
      }
      wrap.addEventListener('pointerdown', function (e) {
        setPos(e.clientX);
        function move(ev) { setPos(ev.clientX); }
        function up() { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); }
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', up);
      });
    }
  }
  function opViewer(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop an image here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*';
    dz.appendChild(fi);
    m.appendChild(dz);
    var view = h('div', 'th-viewer');
    view.style.display = 'none';
    var im = h('img');
    im.alt = 'Image viewer';
    view.appendChild(im);
    m.appendChild(view);
    var row = h('div', 'btn-row');
    var state = { scale: 1, tx: 0, ty: 0, flipX: 1, flipY: 1, rot: 0 };
    function apply() {
      im.style.transform = 'translate(' + state.tx + 'px,' + state.ty + 'px) scale(' + (state.scale * state.flipX) + ',' + (state.scale * state.flipY) + ') rotate(' + state.rot + 'deg)';
    }
    row.appendChild(btn('Zoom in (+)', function () { state.scale = clamp(state.scale * 1.25, 0.1, 10); apply(); }));
    row.appendChild(btn('Zoom out (−)', function () { state.scale = clamp(state.scale / 1.25, 0.1, 10); apply(); }));
    row.appendChild(btn('Reset', function () { state.scale = 1; state.tx = 0; state.ty = 0; state.flipX = 1; state.flipY = 1; state.rot = 0; apply(); }));
    row.appendChild(btn('Flip H', function () { state.flipX *= -1; apply(); }));
    row.appendChild(btn('Flip V', function () { state.flipY *= -1; apply(); }));
    row.appendChild(btn('Rotate 90°', function () { state.rot = (state.rot + 90) % 360; apply(); }));
    m.appendChild(row);
    m.appendChild(h('div', 'muted', 'Drag to pan · scroll to zoom · keyboard: + / − zoom, arrow keys pan, F flip, R rotate.'));
    TH.wireDropzone(dz, fi, function (files) {
      TH.loadImageFile(files[0]).then(function (r) {
        im.src = r.url;
        view.style.display = '';
        state.scale = 1; state.tx = 0; state.ty = 0; state.flipX = 1; state.flipY = 1; state.rot = 0;
        apply();
        TH.recordRecentFile(files[0].name, t.slug);
      }).catch(function (e) { TH.showError(m, e.message); });
    });
    var drag = null;
    view.addEventListener('pointerdown', function (e) { drag = { x: e.clientX - state.tx, y: e.clientY - state.ty }; view.setPointerCapture(e.pointerId); });
    view.addEventListener('pointermove', function (e) { if (!drag) return; state.tx = e.clientX - drag.x; state.ty = e.clientY - drag.y; apply(); });
    view.addEventListener('pointerup', function () { drag = null; });
    view.addEventListener('wheel', function (e) {
      e.preventDefault();
      state.scale = clamp(state.scale * (e.deltaY < 0 ? 1.1 : 0.9), 0.1, 10);
      apply();
    }, { passive: false });
    document.addEventListener('keydown', function (e) {
      if (view.style.display === 'none') return;
      if (e.key === '+' || e.key === '=') { state.scale = clamp(state.scale * 1.25, 0.1, 10); apply(); }
      else if (e.key === '-') { state.scale = clamp(state.scale / 1.25, 0.1, 10); apply(); }
      else if (e.key === 'ArrowLeft') { state.tx -= 40; apply(); }
      else if (e.key === 'ArrowRight') { state.tx += 40; apply(); }
      else if (e.key === 'ArrowUp') { state.ty -= 40; apply(); }
      else if (e.key === 'ArrowDown') { state.ty += 40; apply(); }
      else if (e.key === 'f' || e.key === 'F') { state.flipX *= -1; apply(); }
      else if (e.key === 'r' || e.key === 'R') { state.rot = (state.rot + 90) % 360; apply(); }
    });
  }


  /* ---------------- mockups & frames ---------------- */
  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }
  function drawFrame(img, frame, opts) {
    opts = opts || {};
    var iw = img.naturalWidth, ih = img.naturalHeight;
    var c, ctx;
    if (frame === 'phone') {
      var bez = 18, rad = 44;
      c = makeCanvas(iw + bez * 2, ih + bez * 2 + 8);
      ctx = c.getContext('2d');
      ctx.fillStyle = '#111827';
      roundRectPath(ctx, 0, 0, c.width, c.height, rad);
      ctx.fill();
      ctx.save();
      roundRectPath(ctx, bez, bez, iw, ih, rad - 14);
      ctx.clip();
      ctx.drawImage(img, bez, bez, iw, ih);
      ctx.restore();
      /* notch */
      ctx.fillStyle = '#111827';
      roundRectPath(ctx, c.width / 2 - 70, 6, 140, 22, 11);
      ctx.fill();
      /* home indicator */
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      roundRectPath(ctx, c.width / 2 - 50, c.height - 12, 100, 5, 2.5);
      ctx.fill();
      return c;
    }
    if (frame === 'laptop') {
      var bez2 = 16;
      c = makeCanvas(iw + bez2 * 2, ih + bez2 + 70);
      ctx = c.getContext('2d');
      ctx.fillStyle = '#1f2937';
      roundRectPath(ctx, 0, 0, c.width, ih + bez2 * 2, 14);
      ctx.fill();
      ctx.drawImage(img, bez2, bez2, iw, ih);
      /* base */
      ctx.fillStyle = '#374151';
      ctx.beginPath();
      ctx.moveTo(0, ih + bez2 * 2);
      ctx.lineTo(c.width * 0.08, c.height);
      ctx.lineTo(c.width * 0.92, c.height);
      ctx.lineTo(c.width, ih + bez2 * 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4b5563';
      ctx.fillRect(c.width * 0.42, ih + bez2 * 2 + 2, c.width * 0.16, 6);
      return c;
    }
    /* browser / macos / windows window frames */
    var barH = 44;
    c = makeCanvas(iw, ih + barH);
    ctx = c.getContext('2d');
    ctx.fillStyle = frame === 'windows' ? '#f3f3f3' : '#e5e7eb';
    ctx.fillRect(0, 0, iw, barH);
    ctx.drawImage(img, 0, barH, iw, ih);
    if (frame === 'windows') {
      ctx.fillStyle = '#111827';
      ctx.font = '13px Arial, sans-serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(opts.title || 'Window', 14, barH / 2);
      var bx = iw - 14;
      ctx.strokeStyle = '#111827'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(bx - 96, barH / 2); ctx.lineTo(bx - 80, barH / 2); ctx.stroke();
      ctx.strokeRect(bx - 66, barH / 2 - 6, 12, 12);
      ctx.beginPath(); ctx.moveTo(bx - 34, barH / 2 - 6); ctx.lineTo(bx - 22, barH / 2 + 6);
      ctx.moveTo(bx - 22, barH / 2 - 6); ctx.lineTo(bx - 34, barH / 2 + 6); ctx.stroke();
    } else {
      var dots = ['#ff5f57', '#febc2e', '#28c840'];
      dots.forEach(function (col, i) {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(24 + i * 22, barH / 2, 7, 0, Math.PI * 2); ctx.fill();
      });
      if (frame === 'browser') {
        ctx.fillStyle = '#ffffff';
        roundRectPath(ctx, 96, 10, Math.max(120, iw - 180), barH - 20, 8);
        ctx.fill();
        ctx.fillStyle = '#6b7280';
        ctx.font = '13px Arial, sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(opts.url || 'https://example.com', 110, barH / 2);
      } else {
        ctx.fillStyle = '#374151';
        ctx.font = 'bold 13px Arial, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(opts.title || 'Screenshot', iw / 2, barH / 2);
      }
    }
    return c;
  }
  function opMockup(m, t, p) {
    var frame = p.frame || 'browser';
    singleOp(m, t, p, {
      controls: [
        { id: 'title', label: frame === 'browser' ? 'URL bar text' : 'Window title', type: 'text', val: frame === 'browser' ? 'https://example.com' : 'Screenshot' },
        { id: 'shadow', label: 'Drop shadow', type: 'check', val: true },
        { id: 'pad', label: 'Outer padding', type: 'range', min: 0, max: 80, val: 32, unit: 'px' },
        { id: 'bg', label: 'Background colour', type: 'color', val: '#e5e7eb' }
      ],
      render: function (st, vals) {
        var framed = drawFrame(st.img, frame, { title: vals.title, url: vals.title });
        var c = makeCanvas(framed.width + vals.pad * 2, framed.height + vals.pad * 2);
        var ctx = c.getContext('2d');
        ctx.fillStyle = vals.bg; ctx.fillRect(0, 0, c.width, c.height);
        if (vals.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12; }
        ctx.drawImage(framed, vals.pad, vals.pad);
        return c;
      },
      fileName: function (st) { return baseName(st.file.name) + '-' + frame + '-mockup.png'; }
    });
  }
  function opFrame(m, t, p) {
    var frame = p.frame || 'macos';
    singleOp(m, t, p, {
      controls: [
        { id: 'title', label: 'Window title', type: 'text', val: 'Screenshot' },
        { id: 'shadow', label: 'Drop shadow', type: 'check', val: true },
        { id: 'pad', label: 'Outer padding', type: 'range', min: 0, max: 80, val: 32, unit: 'px' },
        { id: 'bg', label: 'Background colour', type: 'color', val: '#e5e7eb' }
      ],
      render: function (st, vals) {
        var framed = drawFrame(st.img, frame, { title: vals.title });
        var c = makeCanvas(framed.width + vals.pad * 2, framed.height + vals.pad * 2);
        var ctx = c.getContext('2d');
        ctx.fillStyle = vals.bg; ctx.fillRect(0, 0, c.width, c.height);
        if (vals.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12; }
        ctx.drawImage(framed, vals.pad, vals.pad);
        return c;
      },
      fileName: function (st) { return baseName(st.file.name) + '-' + frame + '-frame.png'; }
    });
  }
  function opScreenshotStudio(m, t, p) {
    singleOp(m, t, p, {
      controls: [
        { id: 'bg', label: 'Background colour', type: 'color', val: '#6366f1' },
        { id: 'bg2', label: 'Gradient end colour', type: 'color', val: '#a855f7' },
        { id: 'grad', label: 'Gradient background', type: 'check', val: true },
        { id: 'pad', label: 'Padding', type: 'range', min: 0, max: 160, val: 64, unit: 'px' },
        { id: 'radius', label: 'Corner radius', type: 'range', min: 0, max: 48, val: 16, unit: 'px' },
        { id: 'shadow', label: 'Drop shadow', type: 'check', val: true },
        { id: 'caption', label: 'Caption', type: 'text', val: '' },
        { id: 'capColor', label: 'Caption colour', type: 'color', val: '#ffffff' }
      ],
      render: function (st, vals) {
        var iw = st.img.naturalWidth, ih = st.img.naturalHeight;
        var pad = vals.pad;
        var capH = vals.caption ? 64 : 0;
        var c = makeCanvas(iw + pad * 2, ih + pad * 2 + capH);
        var ctx = c.getContext('2d');
        if (vals.grad) {
          var g = ctx.createLinearGradient(0, 0, c.width, c.height);
          g.addColorStop(0, vals.bg); g.addColorStop(1, vals.bg2);
          ctx.fillStyle = g;
        } else ctx.fillStyle = vals.bg;
        ctx.fillRect(0, 0, c.width, c.height);
        if (vals.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16; }
        ctx.save();
        roundRectPath(ctx, pad, pad, iw, ih, vals.radius);
        ctx.clip();
        ctx.drawImage(st.img, pad, pad, iw, ih);
        ctx.restore();
        ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        if (vals.caption) {
          ctx.fillStyle = vals.capColor;
          ctx.font = 'bold 32px Arial, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(vals.caption, c.width / 2, ih + pad * 2 + capH / 2);
        }
        return c;
      },
      fileName: function (st) { return baseName(st.file.name) + '-studio.png'; }
    });
  }
  function opOgImage(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'title', label: 'Title', type: 'text', val: 'My Awesome Page' },
      { id: 'sub', label: 'Subtitle', type: 'text', val: 'A short description for the link preview.' },
      { id: 'bg', label: 'Background colour', type: 'color', val: '#111827' },
      { id: 'bg2', label: 'Gradient end colour', type: 'color', val: '#2563eb' },
      { id: 'fg', label: 'Text colour', type: 'color', val: '#ffffff' },
      { id: 'accent', label: 'Accent colour', type: 'color', val: '#facc15' }
    ], render);
    m.appendChild(box);
    var dz = h('div', 'dropzone', 'Optional: drop a side image (logo / photo) or leave empty');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*';
    dz.appendChild(fi);
    m.appendChild(dz);
    var wrap = h('div', 'th-preview-wrap');
    var prev = h('canvas', 'preview');
    wrap.appendChild(prev);
    m.appendChild(wrap);
    var row = h('div', 'btn-row');
    row.appendChild(btn('Download 1200 × 630 PNG', function () {
      if (!last) return;
      downloadCanvas(last, 'og-image-1200x630.png', 'image/png', undefined, t.slug);
    }));
    m.appendChild(row);
    var sideImg = null, last = null;
    TH.wireDropzone(dz, fi, function (files) {
      TH.loadImageFile(files[0]).then(function (r) { sideImg = r.img; render(); })
        .catch(function (e) { TH.showError(m, e.message); });
    });
    function render() {
      var W = 1200, Hh = 630;
      var c = makeCanvas(W, Hh);
      var ctx = c.getContext('2d');
      var g = ctx.createLinearGradient(0, 0, W, Hh);
      g.addColorStop(0, vals.bg); g.addColorStop(1, vals.bg2);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, Hh);
      var textW = sideImg ? W - 560 : W - 160;
      var tx = 80;
      ctx.fillStyle = vals.accent;
      ctx.fillRect(tx, 84, 72, 8);
      ctx.fillStyle = vals.fg;
      ctx.font = 'bold 76px Arial, sans-serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      var lines = wrapText(ctx, vals.title, textW);
      lines.slice(0, 3).forEach(function (ln, i) { ctx.fillText(ln, tx, 120 + i * 88); });
      ctx.font = '32px Arial, sans-serif';
      ctx.fillStyle = vals.fg;
      ctx.globalAlpha = 0.85;
      var subLines = wrapText(ctx, vals.sub, textW);
      subLines.slice(0, 2).forEach(function (ln, i) { ctx.fillText(ln, tx, 120 + Math.min(3, lines.length) * 88 + 16 + i * 44); });
      ctx.globalAlpha = 1;
      if (sideImg) {
        var s = Math.min(360 / sideImg.naturalWidth, 360 / sideImg.naturalHeight);
        var dw = sideImg.naturalWidth * s, dh = sideImg.naturalHeight * s;
        ctx.save();
        roundRectPath(ctx, W - 80 - dw, (Hh - dh) / 2, dw, dh, 24);
        ctx.clip();
        ctx.drawImage(sideImg, W - 80 - dw, (Hh - dh) / 2, dw, dh);
        ctx.restore();
      }
      last = c;
      prev.width = W; prev.height = Hh;
      prev.getContext('2d').drawImage(c, 0, 0);
    }
    render();
  }
  function opSocialMaker(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'size', label: 'Canvas size', type: 'select', val: '1200x630', opts: [
        { v: '1200x630', l: '1200 × 630 (link / X post)' }, { v: '1080x1080', l: '1080 × 1080 (Instagram post)' },
        { v: '1080x1920', l: '1080 × 1920 (story)' }, { v: '1600x900', l: '1600 × 900' }
      ] },
      { id: 'headline', label: 'Headline', type: 'text', val: 'Big news!' },
      { id: 'sub', label: 'Subtext', type: 'text', val: 'Read more on our site.' },
      { id: 'bg', label: 'Overlay colour', type: 'color', val: '#111827' },
      { id: 'fg', label: 'Text colour', type: 'color', val: '#ffffff' },
      { id: 'shade', label: 'Photo darkening', type: 'range', min: 0, max: 90, val: 55, unit: '%' }
    ], render);
    m.appendChild(box);
    var dz = h('div', 'dropzone', 'Drop a background photo here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*';
    dz.appendChild(fi);
    m.appendChild(dz);
    var wrap = h('div', 'th-preview-wrap');
    var prev = h('canvas', 'preview');
    wrap.appendChild(prev);
    m.appendChild(wrap);
    var row = h('div', 'btn-row');
    row.appendChild(btn('Download PNG', function () {
      if (!last) return;
      downloadCanvas(last, 'social-image.png', 'image/png', undefined, t.slug);
    }));
    m.appendChild(row);
    var img = null, last = null;
    TH.wireDropzone(dz, fi, function (files) {
      TH.loadImageFile(files[0]).then(function (r) { img = r.img; render(); })
        .catch(function (e) { TH.showError(m, e.message); });
    });
    function render() {
      var dims = vals.size.split('x');
      var W = +dims[0], Hh = +dims[1];
      var c = makeCanvas(W, Hh);
      var ctx = c.getContext('2d');
      ctx.fillStyle = vals.bg; ctx.fillRect(0, 0, W, Hh);
      if (img) {
        var s = Math.max(W / img.naturalWidth, Hh / img.naturalHeight);
        var dw = img.naturalWidth * s, dh = img.naturalHeight * s;
        ctx.drawImage(img, (W - dw) / 2, (Hh - dh) / 2, dw, dh);
        ctx.fillStyle = 'rgba(0,0,0,' + vals.shade / 100 + ')';
        ctx.fillRect(0, 0, W, Hh);
      }
      var pad = Math.round(W * 0.07);
      ctx.fillStyle = vals.fg;
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.font = 'bold ' + Math.round(W * 0.07) + 'px Arial, sans-serif';
      var lines = wrapText(ctx, vals.headline, W - pad * 2);
      lines.slice(0, 3).forEach(function (ln, i) {
        ctx.fillText(ln, pad, Hh - pad - Math.round(W * 0.045) - (lines.length - 1 - i) * Math.round(W * 0.08));
      });
      ctx.font = Math.round(W * 0.032) + 'px Arial, sans-serif';
      ctx.globalAlpha = 0.85;
      ctx.fillText(vals.sub, pad, Hh - pad);
      ctx.globalAlpha = 1;
      last = c;
      prev.width = W; prev.height = Hh;
      prev.getContext('2d').drawImage(c, 0, 0);
    }
    render();
  }
  function opProfilePicture(m, t, p) {
    singleOp(m, t, p, {
      controls: [
        { id: 'shape', label: 'Shape', type: 'select', val: 'round', opts: [{ v: 'round', l: 'Round (transparent corners)' }, { v: 'square', l: 'Square' }] },
        { id: 'size', label: 'Output size', type: 'select', val: '512', opts: [{ v: '512', l: '512 × 512' }, { v: '256', l: '256 × 256' }, { v: '128', l: '128 × 128' }] },
        { id: 'zoom', label: 'Zoom', type: 'range', min: 100, max: 300, val: 100, unit: '%' }
      ],
      render: function (st, vals) {
        var s = +vals.size;
        var c = makeCanvas(s, s);
        var ctx = c.getContext('2d');
        var iw = st.img.naturalWidth, ih = st.img.naturalHeight;
        var base = Math.max(s / iw, s / ih) * (vals.zoom / 100);
        var dw = iw * base, dh = ih * base;
        if (vals.shape === 'round') {
          ctx.beginPath(); ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2); ctx.clip();
        }
        ctx.drawImage(st.img, (s - dw) / 2, (s - dh) / 2, dw, dh);
        return c;
      },
      fileName: function (st, vals) { return baseName(st.file.name) + '-avatar-' + vals.size + '.png'; }
    });
  }
  function opCodeToImage(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'lang', label: 'Language', type: 'select', val: 'js', opts: [
        { v: 'js', l: 'JavaScript' }, { v: 'py', l: 'Python' }, { v: 'css', l: 'CSS' }, { v: 'html', l: 'HTML' }, { v: 'plain', l: 'Plain text' }
      ] },
      { id: 'theme', label: 'Theme', type: 'select', val: 'dark', opts: [{ v: 'dark', l: 'Dark' }, { v: 'light', l: 'Light' }] },
      { id: 'fs', label: 'Font size', type: 'range', min: 12, max: 28, val: 17, unit: 'px' },
      { id: 'pad', label: 'Padding', type: 'range', min: 16, max: 64, val: 32, unit: 'px' }
    ], render);
    m.appendChild(box);
    var ta = h('textarea', 'th-mono');
    ta.rows = 10;
    ta.value = 'function greet(name) {\n  // say hello\n  const msg = "Hello, " + name + "!";\n  return msg;\n}\n\ngreet("world");';
    ta.style.width = '100%';
    ta.addEventListener('input', TH.debounce(render, 200));
    m.appendChild(ta);
    var wrap = h('div', 'th-preview-wrap');
    var prev = h('canvas', 'preview');
    wrap.appendChild(prev);
    m.appendChild(wrap);
    var row = h('div', 'btn-row');
    row.appendChild(btn('Download PNG', function () {
      if (!last) return;
      downloadCanvas(last, 'code.png', 'image/png', undefined, t.slug);
    }));
    m.appendChild(row);
    var last = null;
    var KW = {
      js: /\b(const|let|var|function|return|if|else|for|while|new|class|import|export|from|of|in|typeof|await|async|try|catch|throw|this|null|true|false|undefined)\b/g,
      py: /\b(def|class|return|if|elif|else|for|while|import|from|as|in|not|and|or|None|True|False|print|with|lambda|pass|raise|try|except|self)\b/g,
      css: /(^|\s)([a-z-]+)(?=\s*:)/g,
      html: /(<\/?[a-zA-Z][^>]*>)/g,
      plain: /$^/g
    };
    function render() {
      var dark = vals.theme === 'dark';
      var bg = dark ? '#1e1e2e' : '#f8fafc';
      var fg = dark ? '#e2e8f0' : '#1e293b';
      var kwCol = dark ? '#c084fc' : '#7c3aed';
      var strCol = dark ? '#86efac' : '#15803d';
      var comCol = dark ? '#64748b' : '#94a3b8';
      var numCol = dark ? '#fbbf24' : '#b45309';
      var lines = ta.value.replace(/\t/g, '  ').split('\n');
      var fs = vals.fs, lh = fs * 1.55;
      var gutter = 56;
      var maxW = 0;
      var meas = document.createElement('canvas').getContext('2d');
      meas.font = fs + 'px "Courier New", monospace';
      lines.forEach(function (ln) { maxW = Math.max(maxW, meas.measureText(ln).width); });
      var W = Math.ceil(maxW + vals.pad * 2 + gutter);
      var Hh = Math.ceil(48 + lines.length * lh + vals.pad);
      var c = makeCanvas(W, Hh);
      var ctx = c.getContext('2d');
      ctx.fillStyle = bg;
      roundRectPath(ctx, 0, 0, W, Hh, 16); ctx.fill();
      ['#ff5f57', '#febc2e', '#28c840'].forEach(function (col, i) {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(28 + i * 22, 24, 6, 0, Math.PI * 2); ctx.fill();
      });
      ctx.font = fs + 'px "Courier New", monospace';
      ctx.textBaseline = 'top';
      lines.forEach(function (ln, li) {
        var y = 48 + li * lh;
        ctx.fillStyle = comCol;
        ctx.textAlign = 'right';
        ctx.fillText(String(li + 1), gutter - 16, y);
        ctx.textAlign = 'left';
        drawCodeLine(ctx, ln, vals.pad + gutter, y, fg, kwCol, strCol, comCol, numCol, vals.lang);
      });
      last = c;
      prev.width = W; prev.height = Hh;
      prev.getContext('2d').drawImage(c, 0, 0);
    }
    function drawCodeLine(ctx, line, x, y, fg, kwCol, strCol, comCol, numCol, lang) {
      /* tokenize: strings, comments, numbers, keywords — everything else plain */
      var re = /("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|\/\/.*|#.*|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|\s+|.)/g;
      var kwRe = KW[lang] || KW.plain;
      var m2, cx = x;
      while ((m2 = re.exec(line)) !== null) {
        var tok = m2[0];
        var col = fg;
        if (/^["'`]/.test(tok)) col = strCol;
        else if (/^(\/\/|#)/.test(tok)) col = comCol;
        else if (/^\d/.test(tok)) col = numCol;
        else if (kwRe && /^[A-Za-z_]/.test(tok)) {
          kwRe.lastIndex = 0;
          if (kwRe.test(tok)) col = kwCol;
        }
        ctx.fillStyle = col;
        ctx.fillText(tok, cx, y);
        cx += ctx.measureText(tok).width;
      }
    }
    render();
  }


  /* ---------------- generated backgrounds & patterns ---------------- */
  function genTool(mount, tool, controls, gen, fileName) {
    mount.innerHTML = '';
    ensureStyle();
    var box = h('div', 'th-box');
    var vals = buildControls(box, controls, render);
    mount.appendChild(box);
    var wrap = h('div', 'th-preview-wrap');
    var prev = h('canvas', 'preview');
    wrap.appendChild(prev);
    mount.appendChild(wrap);
    var row = h('div', 'btn-row');
    var dl = btn('Download PNG', function () {
      if (!last) return;
      downloadCanvas(last, fileName(vals), 'image/png', undefined, tool.slug);
    });
    row.appendChild(dl);
    mount.appendChild(row);
    var last = null;
    function render() {
      try {
        last = gen(vals);
        prev.width = last.width; prev.height = last.height;
        prev.getContext('2d').drawImage(last, 0, 0);
      } catch (e) { TH.showError(mount, e.message); }
    }
    render();
    return { render: render, getVals: function () { return vals; } };
  }
  function opBackground(m, t, p) {
    genTool(m, t, [
      { id: 'w', label: 'Width (px)', type: 'number', min: 1, max: 8000, val: 1920 },
      { id: 'h', label: 'Height (px)', type: 'number', min: 1, max: 8000, val: 1080 },
      { id: 'type', label: 'Gradient type', type: 'select', val: 'linear', opts: [{ v: 'linear', l: 'Linear' }, { v: 'radial', l: 'Radial' }, { v: 'solid', l: 'Solid colour' }] },
      { id: 'c1', label: 'Colour 1', type: 'color', val: '#6366f1' },
      { id: 'c2', label: 'Colour 2', type: 'color', val: '#ec4899' },
      { id: 'angle', label: 'Angle', type: 'range', min: 0, max: 360, val: 135, unit: '°' }
    ], function (v) {
      var c = makeCanvas(v.w, v.h);
      var ctx = c.getContext('2d');
      if (v.type === 'solid') { ctx.fillStyle = v.c1; ctx.fillRect(0, 0, v.w, v.h); return c; }
      var g;
      if (v.type === 'linear') {
        var rad = v.angle * Math.PI / 180;
        var x1 = v.w / 2 - Math.cos(rad) * v.w / 2, y1 = v.h / 2 - Math.sin(rad) * v.h / 2;
        var x2 = v.w / 2 + Math.cos(rad) * v.w / 2, y2 = v.h / 2 + Math.sin(rad) * v.h / 2;
        g = ctx.createLinearGradient(x1, y1, x2, y2);
      } else {
        g = ctx.createRadialGradient(v.w / 2, v.h / 2, 0, v.w / 2, v.h / 2, Math.max(v.w, v.h) / 1.4);
      }
      g.addColorStop(0, v.c1); g.addColorStop(1, v.c2);
      ctx.fillStyle = g; ctx.fillRect(0, 0, v.w, v.h);
      return c;
    }, function (v) { return 'background-' + v.w + 'x' + v.h + '.png'; });
  }
  function opMeshGradient(m, t, p) {
    genTool(m, t, [
      { id: 'w', label: 'Width (px)', type: 'number', min: 1, max: 4000, val: 1920 },
      { id: 'h', label: 'Height (px)', type: 'number', min: 1, max: 4000, val: 1080 },
      { id: 'base', label: 'Base colour', type: 'color', val: '#0f172a' },
      { id: 'c1', label: 'Blob colour 1', type: 'color', val: '#6366f1' },
      { id: 'c2', label: 'Blob colour 2', type: 'color', val: '#ec4899' },
      { id: 'c3', label: 'Blob colour 3', type: 'color', val: '#22d3ee' },
      { id: 'blobs', label: 'Blob count', type: 'range', min: 3, max: 12, val: 6 },
      { id: 'seed', label: 'Random seed', type: 'number', min: 1, max: 99999, val: 42 }
    ], function (v) {
      var rnd = (function (s) { return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; }; })(v.seed);
      var c = makeCanvas(v.w, v.h);
      var ctx = c.getContext('2d');
      ctx.fillStyle = v.base; ctx.fillRect(0, 0, v.w, v.h);
      var cols = [v.c1, v.c2, v.c3];
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < v.blobs; i++) {
        var x = rnd() * v.w, y = rnd() * v.h, r = (0.25 + rnd() * 0.35) * Math.max(v.w, v.h);
        var g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, cols[i % 3]);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      return c;
    }, function (v) { return 'mesh-gradient-' + v.w + 'x' + v.h + '.png'; });
    TH.showNotice(m, 'Tip: change the seed to shuffle the blob layout.');
  }
  function opNoiseTexture(m, t, p) {
    genTool(m, t, [
      { id: 'w', label: 'Width (px)', type: 'number', min: 1, max: 4000, val: 512 },
      { id: 'h', label: 'Height (px)', type: 'number', min: 1, max: 4000, val: 512 },
      { id: 'base', label: 'Base colour', type: 'color', val: '#888888' },
      { id: 'amt', label: 'Noise amount', type: 'range', min: 0, max: 100, val: 40, unit: '%' },
      { id: 'mono', label: 'Monochrome noise', type: 'check', val: true }
    ], function (v) {
      var c = makeCanvas(v.w, v.h);
      var ctx = c.getContext('2d');
      ctx.fillStyle = v.base; ctx.fillRect(0, 0, v.w, v.h);
      var id = ctx.getImageData(0, 0, v.w, v.h);
      var d = id.data, a = v.amt / 100 * 96;
      for (var i = 0; i < d.length; i += 4) {
        if (v.mono) {
          var n = (Math.random() - 0.5) * 2 * a;
          d[i] = clamp(d[i] + n, 0, 255); d[i + 1] = clamp(d[i + 1] + n, 0, 255); d[i + 2] = clamp(d[i + 2] + n, 0, 255);
        } else {
          d[i] = clamp(d[i] + (Math.random() - 0.5) * 2 * a, 0, 255);
          d[i + 1] = clamp(d[i + 1] + (Math.random() - 0.5) * 2 * a, 0, 255);
          d[i + 2] = clamp(d[i + 2] + (Math.random() - 0.5) * 2 * a, 0, 255);
        }
      }
      ctx.putImageData(id, 0, 0);
      return c;
    }, function (v) { return 'noise-texture-' + v.w + 'x' + v.h + '.png'; });
  }
  function opPattern(m, t, p) {
    genTool(m, t, [
      { id: 'w', label: 'Width (px)', type: 'number', min: 1, max: 4000, val: 1024 },
      { id: 'h', label: 'Height (px)', type: 'number', min: 1, max: 4000, val: 1024 },
      { id: 'type', label: 'Pattern', type: 'select', val: 'dots', opts: [
        { v: 'dots', l: 'Dots' }, { v: 'stripes', l: 'Stripes' }, { v: 'checker', l: 'Checkerboard' },
        { v: 'grid', l: 'Grid' }, { v: 'diamonds', l: 'Diamonds' }
      ] },
      { id: 'tile', label: 'Tile size', type: 'range', min: 8, max: 128, val: 32, unit: 'px' },
      { id: 'bg', label: 'Background colour', type: 'color', val: '#ffffff' },
      { id: 'fg', label: 'Pattern colour', type: 'color', val: '#111111' }
    ], function (v) {
      var c = makeCanvas(v.w, v.h);
      var ctx = c.getContext('2d');
      ctx.fillStyle = v.bg; ctx.fillRect(0, 0, v.w, v.h);
      ctx.fillStyle = v.fg;
      ctx.strokeStyle = v.fg;
      var t2 = v.tile;
      if (v.type === 'dots') {
        for (var y = t2 / 2; y < v.h; y += t2) for (var x = t2 / 2; x < v.w; x += t2) {
          ctx.beginPath(); ctx.arc(x, y, t2 * 0.18, 0, Math.PI * 2); ctx.fill();
        }
      } else if (v.type === 'stripes') {
        for (var x2 = 0; x2 < v.w; x2 += t2 * 2) ctx.fillRect(x2, 0, t2, v.h);
      } else if (v.type === 'checker') {
        for (var yy = 0; yy < v.h; yy += t2) for (var xx = 0; xx < v.w; xx += t2) {
          if ((xx / t2 + yy / t2) % 2 === 0) ctx.fillRect(xx, yy, t2, t2);
        }
      } else if (v.type === 'grid') {
        ctx.lineWidth = 2;
        for (var gx = 0; gx <= v.w; gx += t2) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, v.h); ctx.stroke(); }
        for (var gy = 0; gy <= v.h; gy += t2) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(v.w, gy); ctx.stroke(); }
      } else if (v.type === 'diamonds') {
        for (var dy = 0; dy < v.h; dy += t2) for (var dx = 0; dx < v.w; dx += t2) {
          ctx.beginPath();
          ctx.moveTo(dx + t2 / 2, dy); ctx.lineTo(dx + t2, dy + t2 / 2);
          ctx.lineTo(dx + t2 / 2, dy + t2); ctx.lineTo(dx, dy + t2 / 2);
          ctx.closePath(); ctx.fill();
        }
      }
      return c;
    }, function (v) { return 'pattern-' + v.w + 'x' + v.h + '.png'; });
  }
  function opCssPattern(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'type', label: 'Pattern', type: 'select', val: 'stripes', opts: [
        { v: 'stripes', l: 'Diagonal stripes' }, { v: 'dots', l: 'Polka dots' },
        { v: 'checker', l: 'Checkerboard' }, { v: 'grid', l: 'Grid' }
      ] },
      { id: 'c1', label: 'Colour 1', type: 'color', val: '#6366f1' },
      { id: 'c2', label: 'Colour 2', type: 'color', val: '#e0e7ff' },
      { id: 'size', label: 'Tile size', type: 'range', min: 8, max: 96, val: 32, unit: 'px' }
    ], render);
    m.appendChild(box);
    var prev = h('div');
    prev.style.height = '220px';
    prev.style.border = '1px solid var(--border,#ddd)';
    prev.style.borderRadius = '9px';
    m.appendChild(prev);
    var out = h('pre', 'output-box');
    m.appendChild(out);
    var row = h('div', 'btn-row');
    row.appendChild(btn('Copy CSS', function () { if (lastCss) TH.copyText(lastCss, 'CSS copied'); }));
    row.appendChild(btn('Download .css', function () { if (lastCss) TH.downloadText(lastCss, 'pattern.css', 'text/css;charset=utf-8'); }));
    m.appendChild(row);
    var lastCss = '';
    function render() {
      var s = vals.size, css = '';
      if (vals.type === 'stripes') {
        css = 'background-color: ' + vals.c2 + ';\nbackground-image: repeating-linear-gradient(45deg, ' + vals.c1 + ' 0, ' + vals.c1 + ' ' + Math.round(s / 2) + 'px, transparent ' + Math.round(s / 2) + 'px, transparent ' + s + 'px);';
      } else if (vals.type === 'dots') {
        css = 'background-color: ' + vals.c2 + ';\nbackground-image: radial-gradient(' + vals.c1 + ' ' + Math.round(s * 0.2) + 'px, transparent ' + Math.round(s * 0.22) + 'px);\nbackground-size: ' + s + 'px ' + s + 'px;';
      } else if (vals.type === 'checker') {
        css = 'background-color: ' + vals.c2 + ';\nbackground-image: linear-gradient(45deg, ' + vals.c1 + ' 25%, transparent 25%), linear-gradient(-45deg, ' + vals.c1 + ' 25%, transparent 25%), linear-gradient(45deg, transparent 75%, ' + vals.c1 + ' 75%), linear-gradient(-45deg, transparent 75%, ' + vals.c1 + ' 75%);\nbackground-size: ' + s + 'px ' + s + 'px;\nbackground-position: 0 0, 0 ' + Math.round(s / 2) + 'px, ' + Math.round(s / 2) + 'px ' + Math.round(-s / 2) + 'px, ' + Math.round(-s / 2) + 'px 0;';
      } else {
        css = 'background-color: ' + vals.c2 + ';\nbackground-image: linear-gradient(' + vals.c1 + ' 2px, transparent 2px), linear-gradient(90deg, ' + vals.c1 + ' 2px, transparent 2px);\nbackground-size: ' + s + 'px ' + s + 'px;';
      }
      lastCss = css;
      out.textContent = css;
      prev.style.cssText = prev.style.cssText.split(';').filter(function (r) { return r.indexOf('background') !== 0; }).join(';');
      prev.style.background = '';
      css.split(';\n').forEach(function (decl) {
        var kv = decl.split(':');
        if (kv.length < 2) return;
        prev.style[kv[0].trim().replace(/-([a-z])/g, function (_, ch) { return ch.toUpperCase(); })] = kv.slice(1).join(':').trim();
      });
    }
    render();
  }

  /* ---------------- favicons & app icons ---------------- */
  function iconSizesFor(kind) {
    if (kind === 'favicon') return [16, 32, 48];
    if (kind === 'letter') return [16, 32, 48, 180, 192];
    if (kind === 'ico') return [16, 32, 48];
    return [1024, 180, 167, 152, 120, 87, 80, 60, 58, 40, 29, 20, 512, 192, 144, 96, 72, 48, 36];
  }
  function opFavicon(m, t, p) {
    iconOp(m, t, p, 'favicon', 'Favicon PNGs + .ico');
  }
  function opImageToIco(m, t, p) {
    iconOp(m, t, p, 'ico', 'ICO file');
  }
  function opAppIcon(m, t, p) {
    iconOp(m, t, p, 'app', 'App icon set (iOS + Android)');
  }
  function iconOp(mount, tool, params, kind, label) {
    mount.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop a square image here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*';
    dz.appendChild(fi);
    mount.appendChild(dz);
    var info = h('div', 'th-info muted');
    mount.appendChild(info);
    var list = h('ul', 'file-list');
    mount.appendChild(list);
    var row = h('div', 'btn-row');
    var zipBtn = btn('Download all as ZIP', function () {
      if (!results.length) return;
      zipDownload(results.map(function (r) { return { name: r.name, blob: r.blob }; }), tool.slug + '-icons.zip', mount);
    });
    zipBtn.disabled = true;
    var icoBtn = btn('Download .ico', function () {
      if (!icoBlob) return;
      TH.downloadBlob(icoBlob, baseName(fileName) + '.ico');
    });
    icoBtn.disabled = true;
    row.appendChild(zipBtn);
    if (kind !== 'app') row.appendChild(icoBtn);
    mount.appendChild(row);
    var results = [], icoBlob = null, fileName = 'icon';
    TH.wireDropzone(dz, fi, function (files) {
      var file = files[0];
      if (!file) return;
      fileName = file.name;
      TH.loadImageFile(file).then(function (r) {
        var sizes = iconSizesFor(kind);
        list.innerHTML = '';
        results = []; icoBlob = null;
        var chain = Promise.resolve();
        var pngs = [];
        sizes.forEach(function (size) {
          chain = chain.then(function () {
            return resizedPng(r.img, size).then(function (b) {
              var name = baseName(file.name) + '-' + size + 'x' + size + '.png';
              results.push({ name: name, blob: b, size: size });
              pngs.push({ size: size, blob: b });
              var li = h('li');
              li.appendChild(h('span', null, size + ' × ' + size + ' — ' + TH.formatBytes(b.size)));
              li.appendChild(btn('Download', function () { TH.downloadBlob(b, name); }));
              list.appendChild(li);
            });
          });
        });
        chain.then(function () {
          zipBtn.disabled = false;
          if (kind !== 'app') {
            var icoSizes = pngs.filter(function (e) { return [16, 32, 48].indexOf(e.size) !== -1; });
            return buildICO(icoSizes).then(function (b) {
              icoBlob = b;
              icoBtn.disabled = false;
              info.textContent = label + ' ready: ' + sizes.length + ' PNG sizes' + (kind !== 'app' ? ' + a .ico containing 16/32/48 px' : '') + '.';
            });
          }
          info.textContent = label + ' ready: ' + sizes.length + ' PNG sizes (iOS + Android).';
        }).catch(function (e) { TH.showError(mount, e.message); });
      }).catch(function (e) { TH.showError(mount, 'Could not load that image: ' + e.message); });
    });
  }
  function opLetterFavicon(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'letter', label: 'Letter / initials', type: 'text', val: 'T' },
      { id: 'bg', label: 'Background colour', type: 'color', val: '#6366f1' },
      { id: 'fg', label: 'Letter colour', type: 'color', val: '#ffffff' },
      { id: 'round', label: 'Rounded corners', type: 'check', val: true }
    ], render);
    m.appendChild(box);
    var wrap = h('div', 'th-preview-wrap');
    var prev = h('canvas', 'preview');
    wrap.appendChild(prev);
    m.appendChild(wrap);
    var row = h('div', 'btn-row');
    var zipBtn = btn('Download all sizes (ZIP)', function () {
      if (!lastBlobs.length) return;
      zipDownload(lastBlobs.map(function (b) { return { name: b.name, blob: b.blob }; }), 'letter-favicon.zip', m);
    });
    var icoBtn = btn('Download .ico', function () {
      if (!icoBlob) return;
      TH.downloadBlob(icoBlob, 'letter-favicon.ico');
    });
    row.appendChild(zipBtn); row.appendChild(icoBtn);
    m.appendChild(row);
    var lastBlobs = [], icoBlob = null;
    function drawLetter(size) {
      var c = makeCanvas(size, size);
      var ctx = c.getContext('2d');
      ctx.fillStyle = vals.bg;
      if (vals.round) { roundRectPath(ctx, 0, 0, size, size, size * 0.2); ctx.fill(); }
      else ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = vals.fg;
      ctx.font = 'bold ' + Math.round(size * 0.62) + 'px Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText((vals.letter || '?').slice(0, 2).toUpperCase(), size / 2, size / 2 + size * 0.02);
      return c;
    }
    function render() {
      var c = drawLetter(192);
      prev.width = 192; prev.height = 192;
      prev.getContext('2d').drawImage(c, 0, 0);
      var sizes = [16, 32, 48, 180, 192];
      var chain = Promise.resolve();
      lastBlobs = [];
      var pngs = [];
      sizes.forEach(function (size) {
        chain = chain.then(function () {
          return TH.canvasToBlob(drawLetter(size), 'image/png').then(function (b) {
            lastBlobs.push({ name: 'letter-favicon-' + size + 'x' + size + '.png', blob: b });
            pngs.push({ size: size, blob: b });
          });
        });
      });
      chain.then(function () {
        return buildICO(pngs.filter(function (e) { return [16, 32, 48].indexOf(e.size) !== -1; }));
      }).then(function (b) { icoBlob = b; }).catch(function (e) { TH.showError(m, e.message); });
    }
    render();
  }


  /* ---------------- multi-image ops ---------------- */
  function loadImages(files) {
    return Promise.all(Array.prototype.slice.call(files).map(function (f) {
      return TH.loadImageFile(f).then(function (r) { return { img: r.img, name: f.name, size: f.size }; });
    }));
  }
  function opStitch(m, t, p) {
    opCombinerLike(m, t, p, p.direction || 'horizontal', true);
  }
  function opCombiner(m, t, p) {
    opCombinerLike(m, t, p, null, false);
  }
  function opCombinerLike(m, t, p, fixedDir, stitchMode) {
    m.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop 2 or more images here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true;
    dz.appendChild(fi);
    m.appendChild(dz);
    var box = h('div', 'th-box');
    var defs = [];
    if (!fixedDir) defs.push({ id: 'dir', label: 'Layout', type: 'select', val: 'horizontal', opts: [{ v: 'horizontal', l: 'Side by side' }, { v: 'vertical', l: 'Stacked' }] });
    defs.push({ id: 'gap', label: 'Gap between images', type: 'range', min: 0, max: 100, val: stitchMode ? 0 : 16, unit: 'px' });
    defs.push({ id: 'bg', label: 'Gap colour', type: 'color', val: '#ffffff' });
    var vals = buildControls(box, defs, render);
    m.appendChild(box);
    var wrap = h('div', 'th-preview-wrap');
    var prev = h('canvas', 'preview');
    wrap.appendChild(prev);
    m.appendChild(wrap);
    var row = h('div', 'btn-row');
    row.appendChild(btn('Download PNG', function () {
      if (!last) return;
      downloadCanvas(last, (stitchMode ? 'stitched' : 'combined') + '.png', 'image/png', undefined, t.slug);
    }));
    m.appendChild(row);
    var images = [], last = null;
    TH.wireDropzone(dz, fi, function (files) {
      loadImages(files).then(function (imgs) { images = imgs; render(); })
        .catch(function (e) { TH.showError(m, e.message); });
    });
    function render() {
      if (images.length < 2) { prev.style.display = 'none'; return; }
      var dir = fixedDir || vals.dir;
      var gap = vals.gap;
      var W, Hh;
      if (dir === 'horizontal') {
        W = images.reduce(function (a, im) { return a + im.img.naturalWidth; }, 0) + gap * (images.length - 1);
        Hh = Math.max.apply(null, images.map(function (im) { return im.img.naturalHeight; }));
      } else {
        W = Math.max.apply(null, images.map(function (im) { return im.img.naturalWidth; }));
        Hh = images.reduce(function (a, im) { return a + im.img.naturalHeight; }, 0) + gap * (images.length - 1);
      }
      var c = makeCanvas(W, Hh);
      var ctx = c.getContext('2d');
      ctx.fillStyle = vals.bg; ctx.fillRect(0, 0, W, Hh);
      var x = 0, y = 0;
      images.forEach(function (im) {
        ctx.drawImage(im.img, x, y, im.img.naturalWidth, im.img.naturalHeight);
        if (dir === 'horizontal') x += im.img.naturalWidth + gap; else y += im.img.naturalHeight + gap;
      });
      last = c;
      prev.width = W; prev.height = Hh; prev.style.display = '';
      prev.getContext('2d').drawImage(c, 0, 0);
    }
  }
  function opContactSheet(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop images here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true;
    dz.appendChild(fi);
    m.appendChild(dz);
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'cols', label: 'Columns', type: 'range', min: 2, max: 8, val: 4 },
      { id: 'cell', label: 'Cell size', type: 'range', min: 100, max: 400, val: 200, unit: 'px' },
      { id: 'captions', label: 'File-name captions', type: 'check', val: true },
      { id: 'bg', label: 'Background colour', type: 'color', val: '#ffffff' }
    ], render);
    m.appendChild(box);
    var wrap = h('div', 'th-preview-wrap');
    var prev = h('canvas', 'preview');
    wrap.appendChild(prev);
    m.appendChild(wrap);
    var row = h('div', 'btn-row');
    row.appendChild(btn('Download contact sheet', function () {
      if (!last) return;
      downloadCanvas(last, 'contact-sheet.png', 'image/png', undefined, t.slug);
    }));
    m.appendChild(row);
    var images = [], last = null;
    TH.wireDropzone(dz, fi, function (files) {
      loadImages(files).then(function (imgs) { images = imgs; render(); })
        .catch(function (e) { TH.showError(m, e.message); });
    });
    function render() {
      if (!images.length) return;
      var cols = vals.cols, cell = vals.cell;
      var capH = vals.captions ? 28 : 0;
      var rows = Math.ceil(images.length / cols);
      var W = cols * cell, Hh = rows * (cell + capH);
      var c = makeCanvas(W, Hh);
      var ctx = c.getContext('2d');
      ctx.fillStyle = vals.bg; ctx.fillRect(0, 0, W, Hh);
      images.forEach(function (im, i) {
        var cx = (i % cols) * cell, cy = Math.floor(i / cols) * (cell + capH);
        var s = Math.min(cell / im.img.naturalWidth, cell / im.img.naturalHeight);
        var dw = im.img.naturalWidth * s, dh = im.img.naturalHeight * s;
        ctx.drawImage(im.img, cx + (cell - dw) / 2, cy + (cell - dh) / 2, dw, dh);
        if (vals.captions) {
          ctx.fillStyle = '#111827';
          ctx.font = '13px Arial, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          var name = im.name.length > 26 ? im.name.slice(0, 24) + '…' : im.name;
          ctx.fillText(name, cx + cell / 2, cy + cell + capH / 2);
        }
      });
      last = c;
      prev.width = W; prev.height = Hh;
      prev.getContext('2d').drawImage(c, 0, 0);
    }
  }
  function opSplitter(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop an image here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*';
    dz.appendChild(fi);
    m.appendChild(dz);
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'cols', label: 'Columns', type: 'range', min: 1, max: 8, val: 2 },
      { id: 'rows', label: 'Rows', type: 'range', min: 1, max: 8, val: 2 }
    ], render);
    m.appendChild(box);
    var grid = h('div', 'result-grid');
    m.appendChild(grid);
    var row = h('div', 'btn-row');
    row.appendChild(btn('Download all tiles as ZIP', function () {
      if (!tiles.length) return;
      zipDownload(tiles.map(function (tl) { return { name: tl.name, blob: tl.blob }; }), 'tiles.zip', m);
    }));
    m.appendChild(row);
    var img = null, fileName = 'image', tiles = [];
    TH.wireDropzone(dz, fi, function (files) {
      fileName = files[0].name;
      TH.loadImageFile(files[0]).then(function (r) { img = r.img; render(); })
        .catch(function (e) { TH.showError(m, e.message); });
    });
    function render() {
      if (!img) return;
      grid.innerHTML = '';
      tiles = [];
      var tw = Math.floor(img.naturalWidth / vals.cols), th = Math.floor(img.naturalHeight / vals.rows);
      var chain = Promise.resolve();
      for (var r = 0; r < vals.rows; r++) for (var col = 0; col < vals.cols; col++) {
        (function (r2, c2) {
          chain = chain.then(function () {
            var c = makeCanvas(tw, th);
            c.getContext('2d').drawImage(img, c2 * tw, r2 * th, tw, th, 0, 0, tw, th);
            return TH.canvasToBlob(c, 'image/png').then(function (b) {
              var name = baseName(fileName) + '-tile-' + (r2 + 1) + '-' + (c2 + 1) + '.png';
              tiles.push({ name: name, blob: b });
              var cell = h('div', 'stat');
              var thumb = h('img', 'th-thumb');
              thumb.src = URL.createObjectURL(b);
              cell.appendChild(thumb);
              cell.appendChild(h('span', null, name));
              grid.appendChild(cell);
            });
          });
        })(r, col);
      }
      chain.catch(function (e) { TH.showError(m, e.message); });
    }
  }
  function opSpriteSheet(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop sprite images here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true;
    dz.appendChild(fi);
    m.appendChild(dz);
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'cols', label: 'Columns', type: 'range', min: 1, max: 16, val: 4 },
      { id: 'pad', label: 'Padding', type: 'range', min: 0, max: 32, val: 4, unit: 'px' },
      { id: 'bg', label: 'Background (transparent if unchecked)', type: 'color', val: '#ffffff' },
      { id: 'opaque', label: 'Opaque background', type: 'check', val: false }
    ], render);
    m.appendChild(box);
    var wrap = h('div', 'th-preview-wrap');
    var prev = h('canvas', 'preview');
    wrap.appendChild(prev);
    m.appendChild(wrap);
    var row = h('div', 'btn-row');
    row.appendChild(btn('Download PNG', function () {
      if (!last) return;
      downloadCanvas(last, 'sprite-sheet.png', 'image/png', undefined, t.slug);
    }));
    row.appendChild(btn('Download CSS', function () {
      if (lastCss) TH.downloadText(lastCss, 'sprite-sheet.css', 'text/css;charset=utf-8');
    }));
    row.appendChild(btn('Download JSON', function () {
      if (lastJson) TH.downloadText(lastJson, 'sprite-sheet.json', 'application/json;charset=utf-8');
    }));
    m.appendChild(row);
    var images = [], last = null, lastCss = '', lastJson = '';
    TH.wireDropzone(dz, fi, function (files) {
      loadImages(files).then(function (imgs) { images = imgs; render(); })
        .catch(function (e) { TH.showError(m, e.message); });
    });
    function render() {
      if (!images.length) return;
      var cols = vals.cols, pad = vals.pad;
      var cellW = Math.max.apply(null, images.map(function (im) { return im.img.naturalWidth; }));
      var cellH = Math.max.apply(null, images.map(function (im) { return im.img.naturalHeight; }));
      var rows = Math.ceil(images.length / cols);
      var W = cols * (cellW + pad) + pad, Hh = rows * (cellH + pad) + pad;
      var c = makeCanvas(W, Hh);
      var ctx = c.getContext('2d');
      if (vals.opaque) { ctx.fillStyle = vals.bg; ctx.fillRect(0, 0, W, Hh); }
      var frames = {};
      var css = '.sprite { background-image: url("sprite-sheet.png"); display: inline-block; }\n';
      images.forEach(function (im, i) {
        var x = pad + (i % cols) * (cellW + pad), y = pad + Math.floor(i / cols) * (cellH + pad);
        ctx.drawImage(im.img, x, y, im.img.naturalWidth, im.img.naturalHeight);
        var key = baseName(im.name);
        frames[key] = { x: x, y: y, w: im.img.naturalWidth, h: im.img.naturalHeight };
        css += '.sprite-' + key + ' { width: ' + im.img.naturalWidth + 'px; height: ' + im.img.naturalHeight + 'px; background-position: -' + x + 'px -' + y + 'px; }\n';
      });
      lastCss = css;
      lastJson = JSON.stringify({ image: 'sprite-sheet.png', frames: frames }, null, 2);
      last = c;
      prev.width = W; prev.height = Hh;
      prev.getContext('2d').drawImage(c, 0, 0);
    }
  }
  function opBatchResize(m, t, p) {
    multiOp(m, t, p, {
      controls: [
        { id: 'mode', label: 'Resize by', type: 'select', val: 'pixels', opts: [{ v: 'pixels', l: 'Pixels' }, { v: 'percent', l: 'Percentage' }] },
        { id: 'w', label: 'Width (px)', type: 'number', min: 1, max: 8000, val: 800 },
        { id: 'h', label: 'Height (px)', type: 'number', min: 1, max: 8000, val: 600 },
        { id: 'pct', label: 'Scale (%)', type: 'number', min: 1, max: 500, val: 50 }
      ],
      processOne: function (file, img, vals) {
        var w, hh;
        if (vals.mode === 'percent') {
          w = Math.max(1, Math.round(img.naturalWidth * vals.pct / 100));
          hh = Math.max(1, Math.round(img.naturalHeight * vals.pct / 100));
        } else { w = vals.w || img.naturalWidth; hh = vals.h || img.naturalHeight; }
        var c = makeCanvas(w, hh);
        c.getContext('2d').drawImage(img, 0, 0, w, hh);
        return TH.canvasToBlob(c, 'image/png').then(function (b) {
          return { blob: b, name: baseName(file.name) + '-' + w + 'x' + hh + '.png' };
        });
      },
      zipName: function () { return 'batch-resize.zip'; }
    });
  }
  function opBatchConvert(m, t, p) {
    multiOp(m, t, p, {
      controls: [
        { id: 'format', label: 'Convert to', type: 'select', val: 'webp', opts: [{ v: 'png', l: 'PNG' }, { v: 'jpeg', l: 'JPEG' }, { v: 'webp', l: 'WebP' }] },
        { id: 'q', label: 'Quality', type: 'range', min: 10, max: 100, val: 90, unit: '%' }
      ],
      processOne: function (file, img, vals) {
        var c = makeCanvas(img.naturalWidth, img.naturalHeight);
        var ctx = c.getContext('2d');
        if (vals.format === 'jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.drawImage(img, 0, 0);
        return TH.canvasToBlob(c, mimeFor(vals.format), vals.q / 100).then(function (b) {
          return { blob: b, name: baseName(file.name) + '.' + extFor(mimeFor(vals.format)) };
        });
      },
      zipName: function (vals) { return 'batch-convert-' + vals.format + '.zip'; }
    });
  }
  function opBatchCompress(m, t, p) {
    multiOp(m, t, p, {
      controls: [
        { id: 'q', label: 'Quality', type: 'range', min: 5, max: 100, val: 70, unit: '%' },
        { id: 'maxw', label: 'Max width (0 = keep)', type: 'number', min: 0, max: 8000, val: 0 }
      ],
      processOne: function (file, img, vals) {
        var w = img.naturalWidth, hh = img.naturalHeight;
        if (vals.maxw > 0 && w > vals.maxw) { hh = Math.round(hh * vals.maxw / w); w = vals.maxw; }
        var c = makeCanvas(w, hh);
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, hh);
        ctx.drawImage(img, 0, 0, w, hh);
        return TH.canvasToBlob(c, 'image/jpeg', vals.q / 100).then(function (b) {
          return { blob: b, name: baseName(file.name) + '-compressed.jpg' };
        });
      },
      zipName: function () { return 'batch-compressed.zip'; }
    });
  }
  function opBatchProcess(m, t, p) {
    multiOp(m, t, p, {
      controls: [
        { id: 'maxw', label: 'Max width (px)', type: 'number', min: 0, max: 8000, val: 1920 },
        { id: 'format', label: 'Format', type: 'select', val: 'webp', opts: [{ v: 'webp', l: 'WebP' }, { v: 'jpeg', l: 'JPEG' }, { v: 'png', l: 'PNG' }] },
        { id: 'q', label: 'Quality', type: 'range', min: 10, max: 100, val: 80, unit: '%' }
      ],
      processOne: function (file, img, vals) {
        var w = img.naturalWidth, hh = img.naturalHeight;
        if (vals.maxw > 0 && w > vals.maxw) { hh = Math.round(hh * vals.maxw / w); w = vals.maxw; }
        var c = makeCanvas(w, hh);
        var ctx = c.getContext('2d');
        if (vals.format === 'jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, hh); }
        ctx.drawImage(img, 0, 0, w, hh);
        return TH.canvasToBlob(c, mimeFor(vals.format), vals.q / 100).then(function (b) {
          return { blob: b, name: baseName(file.name) + '.' + extFor(mimeFor(vals.format)) };
        });
      },
      zipName: function () { return 'batch-processed.zip'; }
    });
  }

  /* ---------------- region tools (drag rectangles on canvas) ---------------- */
  function regionTool(mount, tool, params, applyRegion, label) {
    mount.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop an image here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*';
    dz.appendChild(fi);
    mount.appendChild(dz);
    var box = h('div', 'th-box');
    var vals = buildControls(box, [{ id: 'amt', label: label, type: 'range', min: 2, max: 60, val: label.indexOf('Pixel') === 0 ? 16 : 14, unit: 'px' }], render);
    mount.appendChild(box);
    var wrap = h('div', 'th-preview-wrap');
    var cv = h('canvas', 'preview');
    wrap.appendChild(cv);
    mount.appendChild(wrap);
    mount.appendChild(h('div', 'muted', 'Drag on the image to draw a rectangle, then release. Click a rectangle in the list to remove it.'));
    var list = h('ul', 'file-list');
    mount.appendChild(list);
    var row = h('div', 'btn-row');
    row.appendChild(btn('Download result', function () {
      if (!out) return;
      downloadCanvas(out, baseName(fileName) + '-redacted.png', 'image/png', undefined, tool.slug);
    }));
    row.appendChild(btn('Clear rectangles', function () { rects = []; render(); }));
    mount.appendChild(row);
    var img = null, fileName = 'image', rects = [], out = null, drag = null;
    TH.wireDropzone(dz, fi, function (files) {
      fileName = files[0].name;
      TH.loadImageFile(files[0]).then(function (r) { img = r.img; rects = []; render(); })
        .catch(function (e) { TH.showError(mount, e.message); });
    });
    function render() {
      if (!img) return;
      var c = workCanvas(img);
      var ctx = c.getContext('2d');
      rects.forEach(function (r) { applyRegion(c, r, vals.amt); });
      out = c;
      cv.width = c.width; cv.height = c.height;
      var cx = cv.getContext('2d');
      cx.drawImage(c, 0, 0);
      /* draw rectangle outlines on top */
      cx.save();
      cx.strokeStyle = '#ff0000'; cx.lineWidth = 2; cx.setLineDash([6, 4]);
      rects.forEach(function (r) { cx.strokeRect(r.x, r.y, r.w, r.h); });
      cx.restore();
      list.innerHTML = '';
      rects.forEach(function (r, i) {
        var li = h('li');
        li.appendChild(h('span', null, 'Region ' + (i + 1) + ': ' + Math.round(r.x) + ',' + Math.round(r.y) + ' ' + Math.round(r.w) + '×' + Math.round(r.h)));
        li.appendChild(btn('Remove', function () { rects.splice(i, 1); render(); }));
        list.appendChild(li);
      });
    }
    cv.addEventListener('pointerdown', function (e) {
      if (!img) return;
      var rect = cv.getBoundingClientRect();
      drag = {
        x: (e.clientX - rect.left) / rect.width * out.width,
        y: (e.clientY - rect.top) / rect.height * out.height
      };
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointerup', function (e) {
      if (!drag) return;
      var rect = cv.getBoundingClientRect();
      var x2 = (e.clientX - rect.left) / rect.width * out.width;
      var y2 = (e.clientY - rect.top) / rect.height * out.height;
      var r = {
        x: Math.min(drag.x, x2), y: Math.min(drag.y, y2),
        w: Math.abs(x2 - drag.x), h: Math.abs(y2 - drag.y)
      };
      drag = null;
      if (r.w > 4 && r.h > 4) { rects.push(r); render(); }
    });
  }
  function opBlurRedact(m, t, p) {
    regionTool(m, t, p, function (c, r, amt) {
      var ctx = c.getContext('2d');
      var sub = makeCanvas(Math.max(1, Math.round(r.w)), Math.max(1, Math.round(r.h)));
      var sx = sub.getContext('2d');
      sx.filter = 'blur(' + amt + 'px)';
      sx.drawImage(c, r.x, r.y, r.w, r.h, 0, 0, sub.width, sub.height);
      ctx.drawImage(sub, r.x, r.y, r.w, r.h);
    }, 'Blur radius');
  }
  function opPixelate(m, t, p) {
    regionTool(m, t, p, function (c, r, amt) {
      var ctx = c.getContext('2d');
      var sub = makeCanvas(Math.max(1, Math.round(r.w)), Math.max(1, Math.round(r.h)));
      var sx = sub.getContext('2d');
      sx.drawImage(c, r.x, r.y, r.w, r.h, 0, 0, sub.width, sub.height);
      pixelateCanvas(sub, amt);
      ctx.drawImage(sub, r.x, r.y, r.w, r.h);
    }, 'Pixel size');
  }


  /* ---------------- webcam ---------------- */
  function opWebcamPhoto(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'count', label: 'Countdown', type: 'select', val: '3', opts: [{ v: '0', l: 'No countdown' }, { v: '3', l: '3 seconds' }, { v: '5', l: '5 seconds' }] }
    ], function () {});
    m.appendChild(box);
    var video = document.createElement('video');
    video.autoplay = true; video.playsInline = true;
    video.style.maxWidth = '100%'; video.style.borderRadius = '9px';
    video.style.display = 'none';
    m.appendChild(video);
    var status = h('div', 'th-info muted');
    m.appendChild(status);
    var row = h('div', 'btn-row');
    var startBtn = btn('Start camera', start);
    var capBtn = btn('Capture photo', capture);
    capBtn.disabled = true;
    var stopBtn = btn('Stop camera', stop);
    stopBtn.disabled = true;
    row.appendChild(startBtn); row.appendChild(capBtn); row.appendChild(stopBtn);
    m.appendChild(row);
    var wrap = h('div', 'th-preview-wrap');
    var prev = h('canvas', 'preview'); prev.style.display = 'none';
    wrap.appendChild(prev);
    m.appendChild(wrap);
    var dlRow = h('div', 'btn-row');
    var dl = btn('Download photo', function () {
      if (!last) return;
      downloadCanvas(last, 'webcam-photo.png', 'image/png', undefined, t.slug);
    });
    dl.disabled = true;
    dlRow.appendChild(dl);
    m.appendChild(dlRow);
    var stream = null, last = null, timer = null;
    function start() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        TH.showError(m, 'This browser does not support camera access.');
        return;
      }
      navigator.mediaDevices.getUserMedia({ video: true }).then(function (s) {
        stream = s;
        video.srcObject = s;
        video.style.display = '';
        status.textContent = 'Camera on — frame your shot and capture.';
        capBtn.disabled = false; stopBtn.disabled = false; startBtn.disabled = true;
      }).catch(function (e) {
        TH.showError(m, 'Camera access was denied or unavailable: ' + e.message);
      });
    }
    function stop() {
      if (stream) stream.getTracks().forEach(function (tr) { tr.stop(); });
      stream = null;
      video.style.display = 'none';
      capBtn.disabled = true; stopBtn.disabled = true; startBtn.disabled = false;
      status.textContent = 'Camera off.';
    }
    function capture() {
      if (!stream) return;
      var n = +vals.count;
      function snap() {
        var c = makeCanvas(video.videoWidth, video.videoHeight);
        c.getContext('2d').drawImage(video, 0, 0);
        last = c;
        prev.width = c.width; prev.height = c.height; prev.style.display = '';
        prev.getContext('2d').drawImage(c, 0, 0);
        dl.disabled = false;
        status.textContent = 'Captured ' + c.width + ' × ' + c.height + '.';
      }
      if (n <= 0) { snap(); return; }
      var left = n;
      status.textContent = 'Capturing in ' + left + '…';
      timer = setInterval(function () {
        left--;
        if (left <= 0) { clearInterval(timer); snap(); }
        else status.textContent = 'Capturing in ' + left + '…';
      }, 1000);
    }
  }

  /* ---------------- GIF ---------------- */
  function opGifMaker(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop 2 or more images (frames) here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true;
    dz.appendChild(fi);
    m.appendChild(dz);
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'delay', label: 'Frame delay', type: 'range', min: 50, max: 2000, val: 400, unit: 'ms', step: 50 },
      { id: 'w', label: 'Width (px)', type: 'number', min: 16, max: 1200, val: 480 }
    ], function () {});
    m.appendChild(box);
    var list = h('ul', 'file-list');
    m.appendChild(list);
    var status = h('div', 'th-info muted');
    m.appendChild(status);
    var row = h('div', 'btn-row');
    var goBtn = btn('Make GIF', makeGif);
    goBtn.disabled = true;
    row.appendChild(goBtn);
    m.appendChild(row);
    var frames = [];
    TH.wireDropzone(dz, fi, function (files) {
      loadImages(files).then(function (imgs) {
        frames = imgs;
        list.innerHTML = '';
        imgs.forEach(function (im, i) { list.appendChild(h('li', null, 'Frame ' + (i + 1) + ': ' + im.name)); });
        goBtn.disabled = imgs.length < 2;
        status.textContent = imgs.length + ' frame(s) loaded.';
      }).catch(function (e) { TH.showError(m, e.message); });
    });
    function makeGif() {
      if (frames.length < 2) return;
      if (typeof GIF === 'undefined') {
        loadScript(GIFJS_URL).then(function () { makeGif(); }).catch(function () {
          TH.showNotice(m, 'GIF creation needs the gif.js CDN, which could not be loaded. Check your connection and try again.');
        });
        return;
      }
      try {
        var w = vals.w;
        var h = Math.round(w * frames[0].img.naturalHeight / frames[0].img.naturalWidth);
        status.textContent = 'Rendering GIF…';
        var gif = new GIF({ workers: 2, quality: 10, width: w, height: h, workerScript: GIFJS_WORKER });
        frames.forEach(function (fr) {
          var c = makeCanvas(w, h);
          var ctx = c.getContext('2d');
          var s = Math.max(w / fr.img.naturalWidth, h / fr.img.naturalHeight);
          var dw = fr.img.naturalWidth * s, dh = fr.img.naturalHeight * s;
          ctx.drawImage(fr.img, (w - dw) / 2, (h - dh) / 2, dw, dh);
          gif.addFrame(c, { copy: true, delay: vals.delay });
        });
        gif.on('finished', function (blob) {
          status.textContent = 'Done — ' + TH.formatBytes(blob.size) + '.';
          TH.downloadBlob(blob, 'animation.gif');
          TH.toast('GIF downloaded');
        });
        gif.on('progress', function (pr) { status.textContent = 'Rendering GIF… ' + Math.round(pr * 100) + '%'; });
        gif.render();
      } catch (e) { TH.showError(m, 'GIF render failed: ' + e.message); }
    }
  }
  function opGifFrames(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    TH.showNotice(m, 'GIF frames are parsed in the browser with the gifuct-js library (loaded from jsDelivr on demand). If the CDN is blocked, frame extraction cannot run — a plain GIF cannot be split into frames by drawing it to a canvas.');
    var dz = h('div', 'dropzone', 'Drop an animated GIF here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = '.gif,image/gif';
    dz.appendChild(fi);
    m.appendChild(dz);
    var grid = h('div', 'result-grid');
    m.appendChild(grid);
    var row = h('div', 'btn-row');
    var zipBtn = btn('Download all frames as ZIP', function () {
      if (!frames.length) return;
      zipDownload(frames.map(function (f) { return { name: f.name, blob: f.blob }; }), 'gif-frames.zip', m);
    });
    zipBtn.disabled = true;
    row.appendChild(zipBtn);
    m.appendChild(row);
    var frames = [];
    TH.wireDropzone(dz, fi, function (files) {
      var file = files[0];
      if (!file) return;
      ensureGifuct().then(function () { extract(file); }).catch(function () {
        TH.showNotice(m, 'The gifuct-js CDN could not be loaded, so this GIF cannot be split into frames in this browser.');
      });
    });
    function ensureGifuct() {
      if (typeof gifuct !== 'undefined' || typeof window.gifuct !== 'undefined') return Promise.resolve();
      return loadScript(GIFUCT_URL);
    }
    function extract(file) {
      var lib = window.gifuct || (typeof gifuct !== 'undefined' ? gifuct : null);
      if (!lib || !lib.parseGIF || !lib.decompressFrames) {
        TH.showNotice(m, 'The gifuct-js library did not load correctly, so this GIF cannot be split into frames.');
        return;
      }
      TH.readFileAsBuffer(file).then(function (buf) {
        var gif = lib.parseGIF(buf);
        var frs = lib.decompressFrames(gif, true);
        if (!frs.length) { TH.showNotice(m, 'No frames found in this GIF.'); return; }
        grid.innerHTML = '';
        frames = [];
        var full = makeCanvas(gif.lsd.width, gif.lsd.height);
        var fctx = full.getContext('2d');
        var chain = Promise.resolve();
        frs.forEach(function (fr, i) {
          chain = chain.then(function () {
            var patch = makeCanvas(fr.dims.width, fr.dims.height);
            var pctx = patch.getContext('2d');
            var imgData = pctx.createImageData(fr.dims.width, fr.dims.height);
            imgData.data.set(fr.patch);
            pctx.putImageData(imgData, 0, 0);
            if (fr.disposalType === 2) fctx.clearRect(0, 0, full.width, full.height);
            fctx.drawImage(patch, fr.dims.left, fr.dims.top);
            var snap = makeCanvas(full.width, full.height);
            snap.getContext('2d').drawImage(full, 0, 0);
            return TH.canvasToBlob(snap, 'image/png').then(function (b) {
              var name = baseName(file.name) + '-frame-' + String(i + 1).padStart(3, '0') + '.png';
              frames.push({ name: name, blob: b });
              var cell = h('div', 'stat');
              var thumb = h('img', 'th-thumb');
              thumb.src = URL.createObjectURL(b);
              cell.appendChild(thumb);
              cell.appendChild(h('span', null, name + ' · ' + (fr.delay || 0) * 10 + ' ms'));
              grid.appendChild(cell);
            });
          });
        });
        chain.then(function () { zipBtn.disabled = false; })
          .catch(function (e) { TH.showError(m, 'Frame extraction failed: ' + e.message); });
      }).catch(function (e) { TH.showError(m, 'Could not read that GIF: ' + e.message); });
    }
  }

  /* ---------------- PDF ---------------- */
  function opImagesToPdf(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop images here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true;
    dz.appendChild(fi);
    m.appendChild(dz);
    var list = h('ul', 'file-list');
    m.appendChild(list);
    var row = h('div', 'btn-row');
    var goBtn = btn('Create PDF (one image per page)', makePdf);
    goBtn.disabled = true;
    row.appendChild(goBtn);
    m.appendChild(row);
    var files = [];
    TH.wireDropzone(dz, fi, function (fl) {
      files = Array.prototype.slice.call(fl);
      list.innerHTML = '';
      files.forEach(function (f) { list.appendChild(h('li', null, f.name + ' (' + TH.formatBytes(f.size) + ')')); });
      goBtn.disabled = !files.length;
    });
    function makePdf() {
      if (typeof PDFLib === 'undefined') {
        loadScript(PDFLIB_URL).then(function () { makePdf(); }).catch(function () {
          TH.showNotice(m, 'PDF creation needs the pdf-lib CDN, which could not be loaded. Check your connection and try again.');
        });
        return;
      }
      var chain = Promise.resolve();
      var doc;
      PDFLib.PDFDocument.create().then(function (d) {
        doc = d;
        files.forEach(function (file) {
          chain = chain.then(function () {
            return TH.readFileAsBuffer(file).then(function (buf) {
              var isPng = /png/i.test(file.type || file.name);
              var isJpg = /jpe?g/i.test(file.type || file.name);
              var embed;
              if (isPng) embed = doc.embedPng(buf);
              else if (isJpg) embed = doc.embedJpg(buf);
              else {
                /* convert other formats via canvas first */
                return TH.loadImageFile(file).then(function (r) {
                  var c = makeCanvas(r.img.naturalWidth, r.img.naturalHeight);
                  c.getContext('2d').drawImage(r.img, 0, 0);
                  return TH.canvasToBlob(c, 'image/png');
                }).then(function (b) { return b.arrayBuffer(); })
                  .then(function (ab) { return doc.embedPng(ab); });
              }
              return Promise.resolve(embed);
            }).then(function (image) {
              var page = doc.addPage([image.width, image.height]);
              page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
            });
          });
        });
        return chain;
      }).then(function () { return doc.save(); })
        .then(function (bytes) {
          TH.downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'images.pdf');
          TH.toast('PDF downloaded');
        })
        .catch(function (e) { TH.showError(m, 'PDF creation failed: ' + e.message); });
    }
  }
  function ensurePdfJs() {
    if (typeof pdfjsLib !== 'undefined') return Promise.resolve();
    return loadScript(PDFJS_URL).then(function () {
      pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    });
  }
  function opPdfToImages(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    var dz = h('div', 'dropzone', 'Drop a PDF here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = '.pdf,application/pdf';
    dz.appendChild(fi);
    m.appendChild(dz);
    var box = h('div', 'th-box');
    var vals = buildControls(box, [
      { id: 'scale', label: 'Render scale', type: 'range', min: 1, max: 3, val: 2, step: 0.5 },
      { id: 'format', label: 'Format', type: 'select', val: 'png', opts: [{ v: 'png', l: 'PNG' }, { v: 'jpeg', l: 'JPEG' }] }
    ], function () {});
    m.appendChild(box);
    var grid = h('div', 'result-grid');
    m.appendChild(grid);
    var row = h('div', 'btn-row');
    var zipBtn = btn('Download all pages as ZIP', function () {
      if (!pages.length) return;
      zipDownload(pages.map(function (pg) { return { name: pg.name, blob: pg.blob }; }), 'pdf-pages.zip', m);
    });
    zipBtn.disabled = true;
    row.appendChild(zipBtn);
    m.appendChild(row);
    var pages = [];
    TH.wireDropzone(dz, fi, function (files) {
      var file = files[0];
      if (!file) return;
      ensurePdfJs().then(function () { renderPdf(file); }).catch(function () {
        TH.showNotice(m, 'The pdf.js CDN could not be loaded, so this PDF cannot be rendered in this browser.');
      });
    });
    function renderPdf(file) {
      TH.readFileAsBuffer(file).then(function (buf) {
        return pdfjsLib.getDocument({ data: buf }).promise;
      }).then(function (pdf) {
        grid.innerHTML = '';
        pages = [];
        var chain = Promise.resolve();
        for (var i = 1; i <= pdf.numPages; i++) {
          (function (n) {
            chain = chain.then(function () {
              return pdf.getPage(n).then(function (page) {
                var vp = page.getViewport({ scale: vals.scale });
                var c = makeCanvas(vp.width, vp.height);
                return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () {
                  return TH.canvasToBlob(c, mimeFor(vals.format), 0.92);
                }).then(function (b) {
                  var name = baseName(file.name) + '-page-' + n + '.' + extFor(mimeFor(vals.format));
                  pages.push({ name: name, blob: b });
                  var cell = h('div', 'stat');
                  var thumb = h('img', 'th-thumb');
                  thumb.src = URL.createObjectURL(b);
                  cell.appendChild(thumb);
                  cell.appendChild(h('span', null, 'Page ' + n));
                  grid.appendChild(cell);
                });
              });
            });
          })(i);
        }
        return chain.then(function () { zipBtn.disabled = false; });
      }).catch(function (e) { TH.showError(m, 'PDF render failed: ' + e.message); });
    }
  }
  function opPdfImages(m, t, p) {
    m.innerHTML = '';
    ensureStyle();
    TH.showNotice(m, 'pdf.js cannot hand back the original embedded image files, so this tool extracts each embedded image object from the PDF and re-encodes it as PNG. If a PDF uses an unsupported colour space, that image is skipped and the page is rendered instead.');
    var dz = h('div', 'dropzone', 'Drop a PDF here or click to browse');
    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = '.pdf,application/pdf';
    dz.appendChild(fi);
    m.appendChild(dz);
    var grid = h('div', 'result-grid');
    m.appendChild(grid);
    var row = h('div', 'btn-row');
    var zipBtn = btn('Download all images as ZIP', function () {
      if (!imgs.length) return;
      zipDownload(imgs.map(function (im) { return { name: im.name, blob: im.blob }; }), 'pdf-images.zip', m);
    });
    zipBtn.disabled = true;
    row.appendChild(zipBtn);
    m.appendChild(row);
    var imgs = [];
    TH.wireDropzone(dz, fi, function (files) {
      var file = files[0];
      if (!file) return;
      ensurePdfJs().then(function () { extract(file); }).catch(function () {
        TH.showNotice(m, 'The pdf.js CDN could not be loaded, so this PDF cannot be read in this browser.');
      });
    });
    function extract(file) {
      TH.readFileAsBuffer(file).then(function (buf) {
        return pdfjsLib.getDocument({ data: buf }).promise;
      }).then(function (pdf) {
        grid.innerHTML = '';
        imgs = [];
        var chain = Promise.resolve();
        var count = 0;
        for (var i = 1; i <= pdf.numPages; i++) {
          (function (n) {
            chain = chain.then(function () {
              return pdf.getPage(n).then(function (page) {
                return page.getOperatorList().then(function (ops) {
                  var jobs = [];
                  for (var j = 0; j < ops.fnArray.length; j++) {
                    if (ops.fnArray[j] === pdfjsLib.OPS.paintImageXObject) {
                      var name = ops.argsArray[j][0];
                      jobs.push((function (nm, pageNum) {
                        return function () {
                          try {
                            var obj = page.objs.get(nm);
                            if (!obj || !obj.width || !obj.data) return Promise.resolve();
                            var c = makeCanvas(obj.width, obj.height);
                            var ctx = c.getContext('2d');
                            var id = ctx.createImageData(obj.width, obj.height);
                            id.data.set(obj.data);
                            ctx.putImageData(id, 0, 0);
                            return TH.canvasToBlob(c, 'image/png').then(function (b) {
                              count++;
                              var nm2 = baseName(file.name) + '-p' + pageNum + '-img' + count + '.png';
                              imgs.push({ name: nm2, blob: b });
                              var cell = h('div', 'stat');
                              var thumb = h('img', 'th-thumb');
                              thumb.src = URL.createObjectURL(b);
                              cell.appendChild(thumb);
                              cell.appendChild(h('span', null, nm2));
                              grid.appendChild(cell);
                            });
                          } catch (e) { return Promise.resolve(); }
                        };
                      })(name, n));
                    }
                  }
                  var jc = Promise.resolve();
                  jobs.forEach(function (job) { jc = jc.then(job); });
                  return jc;
                });
              });
            });
          })(i);
        }
        return chain.then(function () {
          zipBtn.disabled = imgs.length === 0;
          if (!imgs.length) TH.showNotice(m, 'No extractable embedded images were found in this PDF (it may contain only vector art or scanned pages). Try the PDF-to-images tool to render pages instead.');
        });
      }).catch(function (e) { TH.showError(m, 'PDF read failed: ' + e.message); });
    }
  }

  /* ---------------- dispatch ---------------- */
  var OPS = {
    'editor': opEditor,
    'compress': opCompress,
    'convert': opConvert,
    'resize': opResize,
    'crop': opCrop,
    'rotate': opRotate,
    'metadata': opMetadata,
    'strip-metadata': opStripMetadata,
    'optimize': opOptimize,
    'batch-resize': opBatchResize,
    'batch-convert': opBatchConvert,
    'batch-compress': opBatchCompress,
    'batch-process': opBatchProcess,
    'blur-redact': opBlurRedact,
    'pixelate': opPixelate,
    'splitter': opSplitter,
    'combiner': opCombiner,
    'contact-sheet': opContactSheet,
    'filters': opFilters,
    'grayscale': opGrayscale,
    'sepia': opSepia,
    'invert': opInvert,
    'duotone': opDuotone,
    'posterize': opPosterize,
    'threshold': opThreshold,
    'emboss': opEmboss,
    'edge-detect': opEdgeDetect,
    'sketch': opSketch,
    'halftone': opHalftone,
    'pixelate-all': opPixelateAll,
    'colorize': opColorize,
    'vignette': opVignette,
    'grain': opGrain,
    'blur-all': opBlurAll,
    'sharpen': opSharpen,
    'gamma': opGamma,
    'hue-shift': opHueShift,
    'solarize': opSolarize,
    'compare': opCompare,
    'watermark': opWatermark,
    'mockup': opMockup,
    'frame': opFrame,
    'favicon': opFavicon,
    'letter-favicon': opLetterFavicon,
    'image-to-ico': opImageToIco,
    'app-icon': opAppIcon,
    'bg-remove': opBgRemove,
    'white-bg-remove': opWhiteBgRemove,
    'signature-extractor': opSignatureExtractor,
    'green-screen': opGreenScreen,
    'meme': opMeme,
    'caption': opCaption,
    'add-text': opAddText,
    'ascii': opAscii,
    'sprite-sheet': opSpriteSheet,
    'placeholder': opPlaceholder,
    'image-to-base64': opImageToBase64,
    'images-to-pdf': opImagesToPdf,
    'svg-to-png': opSvgToPng,
    'stitch': opStitch,
    'circle-crop': opCircleCrop,
    'rounded-corners': opRoundedCorners,
    'border-frame': opBorderFrame,
    'social-size': opSocialSize,
    'social-maker': opSocialMaker,
    'profile-picture': opProfilePicture,
    'viewer': opViewer,
    'webcam-photo': opWebcamPhoto,
    'gif-maker': opGifMaker,
    'gif-frames': opGifFrames,
    'pdf-to-images': opPdfToImages,
    'pdf-images': opPdfImages,
    'background': opBackground,
    'mesh-gradient': opMeshGradient,
    'pattern': opPattern,
    'noise-texture': opNoiseTexture,
    'css-pattern': opCssPattern,
    'og-image': opOgImage,
    'code-to-image': opCodeToImage,
    'screenshot-studio': opScreenshotStudio
  };

  TH.Engines.image = {
    mount: function (mountEl, tool, params) {
      var op = (params && params.op) || 'editor';
      var fn = OPS[op];
      if (!fn) {
        TH.showNotice(mountEl, 'Unknown image operation: ' + op);
        return;
      }
      try { fn(mountEl, tool, params || {}); }
      catch (e) { TH.showError(mountEl, 'Could not start this tool: ' + (e && e.message ? e.message : e)); }
    }
  };
})();

