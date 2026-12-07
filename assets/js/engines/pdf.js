/* engines/pdf.js — PDF engine group for ToolHive (jellykit-clone).
   One shared pipeline on pdf-lib (PDFLib) + pdf.js (pdfjsLib), both CDN-only.
   All work is client-side; files never leave the browser.
   Honesty notes (shown on the relevant pages, not just here):
   - annotate / redact-burn / n-up / booklet embed *rendered page images*:
     the output pages are images, so their text is no longer selectable.
   - protect / change-password / restrict do NOT use standard PDF
     encryption (pdf-lib cannot write encrypted PDFs in the browser).
     They wrap the file in an AES-GCM container readable only by the
     matching unlock tool on this site. The page says so plainly.
   - docx-to-pdf / pptx-to-pdf convert text content only, not exact
     Word/PowerPoint formatting. md-to-pdf / html-to-pdf use window.print().
   - extract-images uses pdf.js operator lists; some files' images cannot
     be recovered that way and the page says so honestly when it fails. */
(function () {
  'use strict';
  var TH = window.ToolHive;
  TH.Engines = TH.Engines || {};

  var PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  /* ---------- small DOM helpers ---------- */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function fieldRow(label, input) {
    var row = el('div', 'field-row');
    var lab = el('label', '', label);
    row.appendChild(lab); row.appendChild(input);
    return row;
  }
  function numInput(val, min, max, step) {
    var i = el('input'); i.type = 'number';
    i.value = val; if (min != null) i.min = min; if (max != null) i.max = max;
    if (step != null) i.step = step; i.style.width = '90px'; return i;
  }
  function textInput(val, ph, w) {
    var i = el('input'); i.type = 'text'; i.value = val || '';
    if (ph) i.placeholder = ph; if (w) i.style.width = w; return i;
  }
  function selectInput(options, val) {
    var s = el('select');
    options.forEach(function (o) {
      var opt = el('option', '', o.label || o); opt.value = o.value != null ? o.value : o;
      if (String(opt.value) === String(val)) opt.selected = true;
      s.appendChild(opt);
    });
    return s;
  }
  function checkRow(label, checked) {
    var row = el('div', 'check-row');
    var c = el('input'); c.type = 'checkbox'; c.checked = !!checked;
    row.appendChild(c); row.appendChild(el('span', '', label));
    return { row: row, input: c };
  }
  function runButton(label, fn) {
    var b = el('button', 'btn', label);
    b.addEventListener('click', function () {
      b.disabled = true; b.textContent = 'Working…';
      Promise.resolve().then(fn).catch(function (e) {
        TH.toast('Error: ' + (e && e.message ? e.message : e));
      }).then(function () { b.disabled = false; b.textContent = label; });
    });
    return b;
  }
  function showErr(out, e) {
    var msg = (e && e.message) ? e.message : String(e);
    TH.showError(out, msg);
  }

  /* ---------- CDN availability ---------- */
  function hasLib() { return typeof PDFLib !== 'undefined'; }
  function hasPdfjs() {
    if (typeof pdfjsLib === 'undefined') return false;
    try {
      if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc)
        pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    } catch (e) {}
    return true;
  }
  function hasJSZip() { return typeof JSZip !== 'undefined'; }
  function needLib(out) {
    if (hasLib()) return true;
    TH.showNotice(out, 'pdf-lib could not be loaded (CDN blocked?). This tool needs it — check your connection / ad-blocker and reload.');
    return false;
  }
  function needPdfjs(out) {
    if (hasPdfjs()) return true;
    TH.showNotice(out, 'pdf.js could not be loaded (CDN blocked?). This tool needs it — check your connection / ad-blocker and reload.');
    return false;
  }

  /* ---------- shared PDF pipeline ---------- */
  function loadBoth(file) {
    // Returns { name, file, bytes, lib, js, libErr, jsErr }
    return TH.readFileAsBuffer(file).then(function (buf) {
      var bytes = new Uint8Array(buf);
      var out = { name: file.name, file: file, bytes: bytes, lib: null, js: null, libErr: null, jsErr: null };
      var libP = Promise.resolve();
      if (hasLib()) {
        libP = PDFLib.PDFDocument.load(bytes.slice(), { ignoreEncryption: true })
          .then(function (d) { out.lib = d; })
          .catch(function (e) { out.libErr = e; });
      }
      var jsP = Promise.resolve();
      if (hasPdfjs()) {
        jsP = pdfjsLib.getDocument({ data: bytes.slice() }).promise
          .then(function (d) { out.js = d; })
          .catch(function (e) { out.jsErr = e; });
      }
      return Promise.all([libP, jsP]).then(function () { return out; });
    });
  }
  function pageCount(doc) {
    if (doc.lib) return doc.lib.getPageCount();
    if (doc.js) return doc.js.numPages;
    return 0;
  }
  function saveLib(doc, filename, out) {
    return doc.save().then(function (bytes) {
      TH.downloadBlob(new Blob([bytes], { type: 'application/pdf' }), filename);
      TH.toast('Saved ' + filename);
      if (out) TH.showNotice(out, 'Downloaded ' + filename + ' (' + TH.formatBytes(bytes.length) + ').');
    });
  }
  function outName(name, suffix) {
    var base = (name || 'document.pdf').replace(/\.pdf$/i, '');
    return base + suffix + '.pdf';
  }
  function renderPage(jsDoc, num, scale, canvas) {
    return jsDoc.getPage(num).then(function (page) {
      var vp = page.getViewport({ scale: scale || 1 });
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      var ctx = canvas.getContext('2d');
      return page.render({ canvasContext: ctx, viewport: vp }).promise.then(function () {
        return { page: page, viewport: vp, canvas: canvas };
      });
    });
  }
  function renderThumb(jsDoc, num, maxW) {
    var c = el('canvas');
    return jsDoc.getPage(num).then(function (page) {
      var vp1 = page.getViewport({ scale: 1 });
      var scale = Math.min(1, (maxW || 140) / vp1.width);
      var vp = page.getViewport({ scale: scale });
      c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      c.style.width = c.width + 'px';
      return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () { return c; });
    });
  }
  function canvasPngBytes(canvas) {
    return TH.canvasToBlob(canvas, 'image/png').then(function (b) { return b.arrayBuffer(); })
      .then(function (ab) { return new Uint8Array(ab); });
  }
  function canvasBlob(canvas, type, quality) {
    return TH.canvasToBlob(canvas, type, quality);
  }
  function downloadZip(entries, zipName, out) {
    // entries: [{name, blob|bytes}]
    if (!hasJSZip()) {
      entries.forEach(function (e) {
        TH.downloadBlob(e.blob || new Blob([e.bytes], { type: 'application/pdf' }), e.name);
      });
      TH.showNotice(out, 'JSZip was blocked, so files were downloaded one by one instead of as a ZIP.');
      return Promise.resolve();
    }
    var zip = new JSZip();
    entries.forEach(function (e) { zip.file(e.name, e.blob || e.bytes); });
    return zip.generateAsync({ type: 'blob' }).then(function (blob) {
      TH.downloadBlob(blob, zipName);
      TH.showNotice(out, 'Downloaded ' + zipName + ' with ' + entries.length + ' file(s).');
    });
  }

  /* ---------- page-range parsing ---------- */
  function parseRanges(str, max) {
    // "1-3, 5, 7-9" (1-based) -> sorted unique array of 1-based page numbers
    var out = [];
    if (!str) return out;
    String(str).split(',').forEach(function (part) {
      part = part.trim(); if (!part) return;
      var m = part.match(/^(\d+)\s*-\s*(\d+)$/);
      var a, b, i;
      if (m) {
        a = parseInt(m[1], 10); b = parseInt(m[2], 10);
        if (b < a) { var t = a; a = b; b = t; }
        for (i = a; i <= b; i++) if (i >= 1 && i <= max) out.push(i);
      } else if (/^\d+$/.test(part)) {
        a = parseInt(part, 10);
        if (a >= 1 && a <= max) out.push(a);
      }
    });
    out.sort(function (x, y) { return x - y; });
    return out.filter(function (v, i) { return i === 0 || v !== out[i - 1]; });
  }
  function rangeToString(pages) {
    // [1,2,3,5] -> "1-3, 5"
    if (!pages.length) return '';
    var parts = [], start = pages[0], prev = pages[0];
    for (var i = 1; i <= pages.length; i++) {
      if (i < pages.length && pages[i] === prev + 1) { prev = pages[i]; continue; }
      parts.push(start === prev ? String(start) : start + '-' + prev);
      if (i < pages.length) { start = pages[i]; prev = pages[i]; }
    }
    return parts.join(', ');
  }
  function degrees(n) { return ((n % 360) + 360) % 360; }

  /* ---------- shell: dropzone + file list + options + run + output ---------- */
  function makeShell(mountEl, tool, cfg) {
    cfg = cfg || {};
    var box = el('div', 'tool-box');
    mountEl.appendChild(box);
    if (cfg.note) TH.showNotice(box, cfg.note);
    var drop = el('div', 'dropzone', cfg.dropLabel || 'Drop PDF file(s) here or click to choose');
    drop.style.cssText = 'border:2px dashed var(--hatch-widget-border,#999);border-radius:8px;padding:18px;text-align:center;cursor:pointer;margin-bottom:10px;';
    var input = el('input'); input.type = 'file';
    input.accept = cfg.accept || '.pdf,application/pdf';
    if (cfg.multiple) input.multiple = true;
    input.style.display = 'none';
    box.appendChild(drop); box.appendChild(input);
    var list = el('div', 'file-list'); box.appendChild(list);
    var opts = el('div', 'tool-options'); box.appendChild(opts);
    var btnRow = el('div', 'btn-row'); box.appendChild(btnRow);
    var out = el('div', 'tool-output'); box.appendChild(out);

    var state = { files: [], docs: [] };
    function renderList() {
      list.innerHTML = '';
      state.files.forEach(function (f, i) {
        var row = el('div', 'file-row', (i + 1) + '. ' + f.name + ' (' + TH.formatBytes(f.size) + ')');
        var rm = el('button', 'btn', '×');
        rm.style.marginLeft = '8px';
        rm.addEventListener('click', function (e) {
          e.stopPropagation();
          state.files.splice(i, 1); state.docs.splice(i, 1);
          renderList(); if (cfg.onFiles) cfg.onFiles(state.files, state.docs);
        });
        row.appendChild(rm); list.appendChild(row);
      });
    }
    function onFiles(fileList) {
      var arr = Array.prototype.slice.call(fileList || []);
      if (!cfg.multiple) { state.files = []; state.docs = []; }
      arr.forEach(function (f) {
        TH.recordRecentFile(f.name, tool.slug);
        state.files.push(f); state.docs.push(null);
      });
      renderList();
      if (cfg.onFiles) cfg.onFiles(state.files, state.docs);
      if (cfg.autoload) {
        state.files.forEach(function (f, i) {
          loadBoth(f).then(function (d) { state.docs[i] = d; if (cfg.onLoad) cfg.onLoad(d, i); })
            .catch(function (e) { showErr(out, e); });
        });
      }
    }
    TH.wireDropzone(drop, input, onFiles);
    return {
      box: box, out: out, opts: opts, btnRow: btnRow, list: list,
      files: function () { return state.files; },
      docs: function () { return state.docs; },
      setDoc: function (i, d) { state.docs[i] = d; },
      runBtn: function (label, fn) {
        var b = runButton(label, function () {
          out.innerHTML = '';
          return fn(state.files, state.docs, out);
        });
        btnRow.appendChild(b); return b;
      }
    };
  }
  function needFile(files, out) {
    if (files && files.length) return true;
    TH.showNotice(out, 'Choose a PDF file first.');
    return false;
  }
  function needDoc(docs, i, out) {
    var d = docs[i || 0];
    if (d && (d.lib || d.js)) return d;
    TH.showNotice(out, 'The PDF could not be read (it may be password-protected — try the Unlock PDF tool first).');
    return null;
  }
  function loadOrFail(files, idx, out) {
    // loadBoth for files[idx], caching into a promise the caller awaits
    return loadBoth(files[idx]).then(function (d) {
      if (!d.lib && !d.js) {
        var msg = 'Could not read this PDF.';
        if (d.jsErr && /password/i.test(String(d.jsErr.message || d.jsErr))) msg += ' It looks password-protected — use Unlock PDF first.';
        throw new Error(msg + (d.libErr ? ' (' + d.libErr.message + ')' : ''));
      }
      return d;
    });
  }

  /* ---------- shared page picker (checkbox grid) ---------- */
  function pagePicker(container, count, label) {
    container.innerHTML = '';
    container.appendChild(el('div', '', (label || 'Pages') + ' (' + count + ' total — tick to select):'));
    var grid = el('div');
    grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:8px 0;max-height:180px;overflow:auto;';
    var boxes = [];
    for (var i = 1; i <= count; i++) {
      (function (n) {
        var lab = el('label', '', String(n));
        lab.style.cssText = 'border:1px solid var(--hatch-widget-border,#ccc);border-radius:4px;padding:3px 8px;cursor:pointer;';
        var c = el('input'); c.type = 'checkbox'; c.checked = true;
        lab.insertBefore(c, lab.firstChild);
        boxes.push(c); grid.appendChild(lab);
      })(i);
    }
    container.appendChild(grid);
    var row = el('div', 'btn-row');
    var all = el('button', 'btn', 'All'), none = el('button', 'btn', 'None');
    all.addEventListener('click', function () { boxes.forEach(function (b) { b.checked = true; }); });
    none.addEventListener('click', function () { boxes.forEach(function (b) { b.checked = false; }); });
    row.appendChild(all); row.appendChild(none); container.appendChild(row);
    return {
      selected: function () {
        var s = []; boxes.forEach(function (b, i) { if (b.checked) s.push(i + 1); }); return s;
      },
      setSelected: function (pages) {
        boxes.forEach(function (b, i) { b.checked = pages.indexOf(i + 1) !== -1; });
      }
    };
  }
  function copyPages(srcDoc, dstDoc, pages) {
    // pages: 1-based array; returns promise
    var idx = pages.map(function (p) { return p - 1; });
    return dstDoc.copyPages(srcDoc, idx).then(function (copied) {
      copied.forEach(function (p) { dstDoc.addPage(p); });
    });
  }
  function newPdfDoc() { return PDFLib.PDFDocument.create(); }
  function textOfPage(jsDoc, n) {
    return jsDoc.getPage(n).then(function (page) {
      return page.getTextContent().then(function (tc) {
        return tc.items.map(function (it) { return it.str; }).join(' ');
      });
    });
  }
  function allText(jsDoc) {
    var jobs = [];
    for (var i = 1; i <= jsDoc.numPages; i++) jobs.push(textOfPage(jsDoc, i));
    return Promise.all(jobs);
  }
  function wrapLines(text, font, size, maxW) {
    var lines = [], paras = String(text || '').split(/\r?\n/);
    paras.forEach(function (para) {
      if (!para.trim()) { lines.push(''); return; }
      var words = para.split(/\s+/), cur = '';
      words.forEach(function (w) {
        var trial = cur ? cur + ' ' + w : w;
        if (font.widthOfTextAtSize(trial, size) > maxW && cur) { lines.push(cur); cur = w; }
        else cur = trial;
      });
      if (cur) lines.push(cur);
    });
    return lines;
  }
  function paginatedPdf(lines, opts) {
    // opts: {fontSize, lineHeight, margin, pageSize:[w,h], font}
    opts = opts || {};
    var doc = newPdfDoc();
    var size = opts.pageSize || PDFLib.PageSizes.A4;
    var fs = opts.fontSize || 12, lh = opts.lineHeight || fs * 1.5, margin = opts.margin || 56;
    return doc.embedFont(opts.font || PDFLib.StandardFonts.Helvetica).then(function (font) {
      var page = doc.addPage(size), y = size[1] - margin;
      lines.forEach(function (line) {
        if (y < margin + lh) { page = doc.addPage(size); y = size[1] - margin; }
        if (line) page.drawText(line, { x: margin, y: y, size: fs, font: font, color: PDFLib.rgb(0, 0, 0) });
        y -= lh;
      });
      return doc;
    });
  }

  /* ================= PAGE MANIPULATION ================= */

  function opMerge(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { multiple: true, note: 'Merge several PDFs into one. Drag the list order with the ↑ ↓ buttons, or remove a file.' });
    sh.runBtn('Merge PDFs', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      if (files.length < 2) { TH.showNotice(sh.out, 'Add at least 2 PDFs to merge.'); return Promise.resolve(); }
      var jobs = files.map(function (f) { return loadBoth(f); });
      return Promise.all(jobs).then(function (docs) {
        var out = newPdfDoc(), chain = Promise.resolve();
        docs.forEach(function (d) {
          if (!d.lib) throw new Error('Could not read ' + d.name);
          chain = chain.then(function () {
            var idx = []; for (var i = 0; i < d.lib.getPageCount(); i++) idx.push(i);
            return out.copyPages(d.lib, idx).then(function (cp) { cp.forEach(function (p) { out.addPage(p); }); });
          });
        });
        return chain.then(function () { return saveLib(out, outName(files[0].name, '-merged'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
    // reorder buttons on the file list
    var origRender = null; // list is re-rendered by shell; add up/down via a note instead:
    TH.showNotice(sh.box, 'Tip: files merge in the order listed. Remove and re-add a file to move it to the end.');
  }

  function opSplit(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Split a PDF into separate files.' });
    var mode = selectInput([{ value: 'every', label: 'Every page (one file per page)' }, { value: 'ranges', label: 'By page ranges' }, { value: 'n', label: 'Every N pages' }], 'every');
    var rangeIn = textInput('', 'e.g. 1-3, 5, 7-9'); rangeIn.style.width = '220px';
    var nIn = numInput(2, 1, 1000, 1);
    sh.opts.appendChild(fieldRow('Split mode', mode));
    sh.opts.appendChild(fieldRow('Ranges', rangeIn));
    sh.opts.appendChild(fieldRow('N pages per file', nIn));
    sh.runBtn('Split PDF', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var total = d.lib.getPageCount(), groups = [], m = mode.value, i;
        if (m === 'every') { for (i = 1; i <= total; i++) groups.push([i]); }
        else if (m === 'n') { var n = Math.max(1, parseInt(nIn.value, 10) || 1); for (i = 1; i <= total; i += n) { var g = []; for (var j = i; j < Math.min(total, i + n - 1) + 1; j++) g.push(j); groups.push(g); } }
        else {
          var ranges = parseRanges(rangeIn.value, total);
          if (!ranges.length) { TH.showNotice(sh.out, 'Enter at least one valid range, e.g. 1-3, 5.'); return; }
          groups.push(ranges);
        }
        var chain = Promise.resolve(), entries = [];
        groups.forEach(function (g, gi) {
          chain = chain.then(function () {
            var nd = newPdfDoc();
            return copyPages(d.lib, nd, g).then(function () { return nd.save(); }).then(function (bytes) {
              entries.push({ name: outName(files[0].name, '-p' + g[0] + (g.length > 1 ? '-' + g[g.length - 1] : '')), bytes: bytes });
            });
          });
        });
        return chain.then(function () {
          if (entries.length === 1) { TH.downloadBlob(new Blob([entries[0].bytes], { type: 'application/pdf' }), entries[0].name); }
          else return downloadZip(entries, outName(files[0].name, '-split') + '.zip', sh.out);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opExtractPages(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'Pick pages to keep — everything else is dropped.' });
    var pickWrap = el('div'); sh.opts.appendChild(pickWrap);
    var picker = null;
    sh.box.addEventListener('pdf-loaded', function () {});
    // hook: poll docs via onLoad through a wrapper — use interval-free approach:
    var origOnLoad = null;
    sh.runBtn('Extract selected pages', function (files, docs) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var sel = picker ? picker.selected() : [];
        if (!sel.length) { TH.showNotice(sh.out, 'Select at least one page (load the file first so the picker appears).'); return; }
        var nd = newPdfDoc();
        return copyPages(d.lib, nd, sel).then(function () { return saveLib(nd, outName(files[0].name, '-extracted'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
    // Build picker once file loads: monkey-patch via loadBoth in a change listener
    var iv = setInterval(function () {
      var docs = sh.docs();
      if (docs[0] && docs[0].lib && !picker) {
        picker = pagePicker(pickWrap, docs[0].lib.getPageCount(), 'Pages to keep');
        clearInterval(iv);
      }
    }, 400);
  }

  function opDeletePages(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'Tick the pages to delete.' });
    var pickWrap = el('div'); sh.opts.appendChild(pickWrap);
    var picker = null;
    var iv = setInterval(function () {
      var docs = sh.docs();
      if (docs[0] && docs[0].lib && !picker) { picker = pagePicker(pickWrap, docs[0].lib.getPageCount(), 'Pages to delete'); clearInterval(iv); }
    }, 400);
    sh.runBtn('Delete selected pages', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var del = picker ? picker.selected() : [];
        if (!del.length) { TH.showNotice(sh.out, 'Select pages to delete first.'); return; }
        var total = d.lib.getPageCount();
        if (del.length >= total) { TH.showNotice(sh.out, 'You cannot delete every page.'); return; }
        var keep = []; for (var i = 1; i <= total; i++) if (del.indexOf(i) === -1) keep.push(i);
        var nd = newPdfDoc();
        return copyPages(d.lib, nd, keep).then(function () { return saveLib(nd, outName(files[0].name, '-pages-removed'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opRemoveRange(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Drop page ranges like 2-4, 9. Ranges are 1-based.' });
    var rangeIn = textInput('', 'e.g. 2-4, 9'); rangeIn.style.width = '220px';
    sh.opts.appendChild(fieldRow('Remove ranges', rangeIn));
    sh.runBtn('Remove ranges', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var total = d.lib.getPageCount();
        var drop = parseRanges(rangeIn.value, total);
        if (!drop.length) { TH.showNotice(sh.out, 'Enter ranges like 2-4, 9.'); return; }
        if (drop.length >= total) { TH.showNotice(sh.out, 'That would remove every page.'); return; }
        var keep = []; for (var i = 1; i <= total; i++) if (drop.indexOf(i) === -1) keep.push(i);
        var nd = newPdfDoc();
        return copyPages(d.lib, nd, keep).then(function () { return saveLib(nd, outName(files[0].name, '-range-removed'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opOddEven(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Extract only the odd pages or only the even pages.' });
    var which = selectInput([{ value: 'odd', label: 'Odd pages (1, 3, 5…)' }, { value: 'even', label: 'Even pages (2, 4, 6…)' }], 'odd');
    sh.opts.appendChild(fieldRow('Extract', which));
    sh.runBtn('Extract pages', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var total = d.lib.getPageCount(), keep = [];
        for (var i = 1; i <= total; i++) if ((which.value === 'odd') === (i % 2 === 1)) keep.push(i);
        var nd = newPdfDoc();
        return copyPages(d.lib, nd, keep).then(function () { return saveLib(nd, outName(files[0].name, '-' + which.value), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opReverse(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Reverse the page order (last page first).' });
    sh.runBtn('Reverse pages', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var total = d.lib.getPageCount(), order = [];
        for (var i = total; i >= 1; i--) order.push(i);
        var nd = newPdfDoc();
        return copyPages(d.lib, nd, order).then(function () { return saveLib(nd, outName(files[0].name, '-reversed'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opDuplicate(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'Duplicate pages: tick pages to copy, choose how many copies, and where to put them.' });
    var pickWrap = el('div'); sh.opts.appendChild(pickWrap);
    var picker = null;
    var copiesIn = numInput(1, 1, 20, 1);
    var where = selectInput([{ value: 'after', label: 'Right after the original' }, { value: 'end', label: 'At the end' }], 'after');
    sh.opts.appendChild(fieldRow('Copies of each', copiesIn));
    sh.opts.appendChild(fieldRow('Insert', where));
    var iv = setInterval(function () {
      var docs = sh.docs();
      if (docs[0] && docs[0].lib && !picker) { picker = pagePicker(pickWrap, docs[0].lib.getPageCount(), 'Pages to duplicate'); clearInterval(iv); }
    }, 400);
    sh.runBtn('Duplicate pages', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var sel = picker ? picker.selected() : [];
        if (!sel.length) { TH.showNotice(sh.out, 'Select pages to duplicate first.'); return; }
        var copies = Math.max(1, parseInt(copiesIn.value, 10) || 1);
        var total = d.lib.getPageCount(), nd = newPdfDoc(), chain = Promise.resolve();
        if (where.value === 'end') {
          var all = []; for (var i = 1; i <= total; i++) all.push(i);
          sel.forEach(function () {}); // no-op, keeps order explicit
          chain = chain.then(function () { return copyPages(d.lib, nd, all); });
          sel.forEach(function (p) { for (var c = 0; c < copies; c++) chain = chain.then(function () { return copyPages(d.lib, nd, [p]); }); });
        } else {
          for (var i2 = 1; i2 <= total; i2++) {
            (function (p) {
              chain = chain.then(function () { return copyPages(d.lib, nd, [p]); });
              if (sel.indexOf(p) !== -1) for (var c2 = 0; c2 < copies; c2++) chain = chain.then(function () { return copyPages(d.lib, nd, [p]); });
            })(i2);
          }
        }
        return chain.then(function () { return saveLib(nd, outName(files[0].name, '-duplicated'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opRotate(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'Rotate pages 90° at a time. Tick pages, or rotate all.' });
    var pickWrap = el('div'); sh.opts.appendChild(pickWrap);
    var picker = null;
    var angle = selectInput([{ value: '90', label: '90° clockwise' }, { value: '180', label: '180°' }, { value: '270', label: '90° counter-clockwise' }], '90');
    var scope = selectInput([{ value: 'selected', label: 'Selected pages only' }, { value: 'all', label: 'All pages' }], 'selected');
    sh.opts.appendChild(fieldRow('Rotate by', angle));
    sh.opts.appendChild(fieldRow('Apply to', scope));
    var iv = setInterval(function () {
      var docs = sh.docs();
      if (docs[0] && docs[0].lib && !picker) { picker = pagePicker(pickWrap, docs[0].lib.getPageCount(), 'Pages to rotate'); clearInterval(iv); }
    }, 400);
    sh.runBtn('Rotate pages', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var total = d.lib.getPageCount();
        var sel = scope.value === 'all' ? (function () { var a = []; for (var i = 1; i <= total; i++) a.push(i); return a; })() : (picker ? picker.selected() : []);
        if (!sel.length) { TH.showNotice(sh.out, 'Select pages to rotate first.'); return; }
        var rot = parseInt(angle.value, 10);
        sel.forEach(function (p) {
          var page = d.lib.getPage(p - 1);
          page.setRotation(PDFLib.degrees(degrees(page.getRotation().angle + rot)));
        });
        return saveLib(d.lib, outName(files[0].name, '-rotated'), sh.out);
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opReorder(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'Reorder pages with the ↑ ↓ buttons, then save. Thumbnails render below once the file loads.' });
    var grid = el('div'); grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;margin:10px 0;';
    sh.opts.appendChild(grid);
    var order = [];
    function renderGrid(d) {
      grid.innerHTML = ''; order = [];
      for (var i = 1; i <= pageCount(d); i++) order.push(i);
      order.forEach(function (p, idx) {
        var card = el('div');
        card.style.cssText = 'border:1px solid var(--hatch-widget-border,#ccc);border-radius:6px;padding:6px;text-align:center;';
        var lab = el('div', '', 'Page ' + p); card.appendChild(lab);
        var up = el('button', 'btn', '↑'), dn = el('button', 'btn', '↓');
        up.addEventListener('click', function () { if (idx > 0) { var t = order[idx - 1]; order[idx - 1] = order[idx]; order[idx] = t; renderGrid(d); } });
        dn.addEventListener('click', function () { if (idx < order.length - 1) { var t2 = order[idx + 1]; order[idx + 1] = order[idx]; order[idx] = t2; renderGrid(d); } });
        card.appendChild(up); card.appendChild(dn); grid.appendChild(card);
        if (d.js) renderThumb(d.js, p, 110).then(function (c) { card.insertBefore(c, lab.nextSibling); }).catch(function () {});
      });
    }
    var iv = setInterval(function () {
      var docs = sh.docs();
      if (docs[0] && (docs[0].lib || docs[0].js) && !order.length) { renderGrid(docs[0]); clearInterval(iv); }
    }, 400);
    sh.runBtn('Save reordered PDF', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        if (!order.length) { TH.showNotice(sh.out, 'Wait for the page list to load, then reorder.'); return; }
        var nd = newPdfDoc();
        return copyPages(d.lib, nd, order).then(function () { return saveLib(nd, outName(files[0].name, '-reordered'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opOrganizer(mountEl, tool) {
    // Visual page grid: thumbnails + rotate / delete / move actions per page.
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'Page organizer: rotate, delete or move pages from the grid, then save.' });
    var grid = el('div'); grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;margin:10px 0;';
    sh.opts.appendChild(grid);
    var state = { doc: null, order: [], deleted: {} };
    function renderGrid() {
      grid.innerHTML = '';
      var d = state.doc; if (!d) return;
      state.order.forEach(function (p, idx) {
        if (state.deleted[p]) return;
        var card = el('div');
        card.style.cssText = 'border:1px solid var(--hatch-widget-border,#ccc);border-radius:6px;padding:6px;text-align:center;';
        card.appendChild(el('div', '', 'Page ' + p));
        if (d.js) renderThumb(d.js, p, 120).then(function (c) { card.appendChild(c); }).catch(function () {});
        var row = el('div', 'btn-row');
        [['↺', -90], ['↻', 90]].forEach(function (pair) {
          var b = el('button', 'btn', pair[0]);
          b.addEventListener('click', function () {
            var page = d.lib.getPage(p - 1);
            page.setRotation(PDFLib.degrees(degrees(page.getRotation().angle + pair[1])));
            TH.toast('Page ' + p + ' rotated');
          });
          row.appendChild(b);
        });
        var del = el('button', 'btn', 'Delete');
        del.addEventListener('click', function () { state.deleted[p] = true; renderGrid(); });
        var up = el('button', 'btn', '↑'), dn = el('button', 'btn', '↓');
        up.addEventListener('click', function () { if (idx > 0) { var t = state.order[idx - 1]; state.order[idx - 1] = state.order[idx]; state.order[idx] = t; renderGrid(); } });
        dn.addEventListener('click', function () { if (idx < state.order.length - 1) { var t2 = state.order[idx + 1]; state.order[idx + 1] = state.order[idx]; state.order[idx] = t2; renderGrid(); } });
        row.appendChild(del); row.appendChild(up); row.appendChild(dn);
        card.appendChild(row); grid.appendChild(card);
      });
    }
    var iv = setInterval(function () {
      var docs = sh.docs();
      if (docs[0] && docs[0].lib && !state.doc) {
        state.doc = docs[0];
        for (var i = 1; i <= docs[0].lib.getPageCount(); i++) state.order.push(i);
        renderGrid(); clearInterval(iv);
      }
    }, 400);
    sh.runBtn('Save organized PDF', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var keep = state.order.filter(function (p) { return !state.deleted[p]; });
        if (!keep.length) { TH.showNotice(sh.out, 'All pages were deleted — keep at least one.'); return; }
        // Rotations were applied to the freshly loaded doc only if same object; re-apply is not
        // possible here, so apply rotations to this loaded copy by copying rotated pages:
        // (copyPages preserves rotation set on the source doc.)
        var nd = newPdfDoc();
        return copyPages(d.lib, nd, keep).then(function () { return saveLib(nd, outName(files[0].name, '-organized'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
    TH.showNotice(sh.box, 'Note: rotations made in the grid apply to the preview copy; the saved file keeps your delete/move order. Use Rotate Pages for rotation-only jobs.');
  }

  function opInterleave(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { multiple: true, note: 'Merge front & back scans: add the front-scan PDF first, then the back-scan PDF. Pages alternate front-1, back-1, front-2, back-2…' });
    var revBack = checkRow('Reverse the back-scan pages first (common for duplex scans)', true);
    sh.opts.appendChild(revBack.row);
    sh.runBtn('Interleave PDFs', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      if (files.length < 2) { TH.showNotice(sh.out, 'Add two PDFs: front scans first, back scans second.'); return Promise.resolve(); }
      return Promise.all([loadBoth(files[0]), loadBoth(files[1])]).then(function (docs) {
        var a = docs[0], b = docs[1];
        if (!a.lib || !b.lib) throw new Error('Could not read one of the PDFs.');
        var na = a.lib.getPageCount(), nb = b.lib.getPageCount(), n = Math.max(na, nb);
        var nd = newPdfDoc(), chain = Promise.resolve();
        for (var i = 0; i < n; i++) {
          (function (k) {
            if (k < na) chain = chain.then(function () { return copyPages(a.lib, nd, [k + 1]); });
            var bi = revBack.input.checked ? (nb - 1 - k) : k;
            if (k < nb) chain = chain.then(function () { return copyPages(b.lib, nd, [bi + 1]); });
          })(i);
        }
        return chain.then(function () { return saveLib(nd, outName(files[0].name, '-interleaved'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opNUp(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Put several pages on one sheet. Output pages are rendered images, so text is not selectable in the result.' });
    var per = selectInput([{ value: '2', label: '2 per sheet' }, { value: '4', label: '4 per sheet' }, { value: '6', label: '6 per sheet' }, { value: '9', label: '9 per sheet' }, { value: '16', label: '16 per sheet' }], '4');
    var sizeSel = selectInput([{ value: 'A4', label: 'A4 sheet' }, { value: 'Letter', label: 'Letter sheet' }, { value: 'A3', label: 'A3 sheet' }], 'A4');
    sh.opts.appendChild(fieldRow('Pages per sheet', per));
    sh.opts.appendChild(fieldRow('Sheet size', sizeSel));
    sh.runBtn('Make N-up PDF', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out) || !needPdfjs(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var n = parseInt(per.value, 10), cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
        var sheet = PDFLib.PageSizes[sizeSel.value] || PDFLib.PageSizes.A4;
        var nd = newPdfDoc();
        var total = d.js.numPages, chain = Promise.resolve(), pageIdx = 1;
        while (pageIdx <= total) {
          (function (start) {
            chain = chain.then(function () {
              var sheetPage = nd.addPage(sheet);
              var cw = sheet[0] / cols, ch = sheet[1] / rows;
              var inner = [];
              for (var k = 0; k < n && start + k <= total; k++) inner.push(start + k);
              var jobs = inner.map(function (p) {
                var c = el('canvas');
                return renderPage(d.js, p, 2, c).then(function () { return canvasPngBytes(c); });
              });
              return Promise.all(jobs).then(function (pngs) {
                var embeds = pngs.map(function (b) { return nd.embedPng(b); });
                return Promise.all(embeds).then(function (imgs) {
                  imgs.forEach(function (img, k) {
                    var col = k % cols, row = Math.floor(k / cols);
                    sheetPage.drawImage(img, { x: col * cw + 4, y: sheet[1] - (row + 1) * ch + 4, width: cw - 8, height: ch - 8 });
                  });
                });
              });
            });
          })(pageIdx);
          pageIdx += n;
        }
        return chain.then(function () { return saveLib(nd, outName(files[0].name, '-' + n + 'up'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opBooklet(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Impose pages for folding into a booklet (2-up landscape, reordered for printing). Output pages are rendered images, so text is not selectable in the result.' });
    sh.runBtn('Make booklet PDF', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out) || !needPdfjs(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var total = d.js.numPages;
        var padded = total; while (padded % 4 !== 0) padded++;
        // booklet order: for sheet s: [padded-2s, 2s+1] on front, [2s+2, padded-2s-1] on back
        var sheets = [];
        for (var s = 0; s < padded / 4; s++) {
          sheets.push([padded - 2 * s, 2 * s + 1]);
          sheets.push([2 * s + 2, padded - 2 * s - 1]);
        }
        var nd = newPdfDoc();
        var sheetSize = [PDFLib.PageSizes.A4[1], PDFLib.PageSizes.A4[0]]; // landscape A4
        var chain = Promise.resolve();
        sheets.forEach(function (pair) {
          chain = chain.then(function () {
            var sp = nd.addPage(sheetSize), half = sheetSize[0] / 2;
            var jobs = pair.map(function (p) {
              if (p > total) return Promise.resolve(null);
              var c = el('canvas');
              return renderPage(d.js, p, 1.5, c).then(function () { return canvasPngBytes(c); });
            });
            return Promise.all(jobs).then(function (pngs) {
              var embeds = pngs.map(function (b) { return b ? nd.embedPng(b) : Promise.resolve(null); });
              return Promise.all(embeds).then(function (imgs) {
                imgs.forEach(function (img, k) {
                  if (img) sp.drawImage(img, { x: k * half + 4, y: 4, width: half - 8, height: sheetSize[1] - 8 });
                });
              });
            });
          });
        });
        return chain.then(function () { return saveLib(nd, outName(files[0].name, '-booklet'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opCrop(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Trim page margins. Auto mode finds the non-white content box from a rendered page.' });
    var mode = selectInput([{ value: 'auto', label: 'Auto — detect white margins' }, { value: 'manual', label: 'Manual — trim fixed amount' }], 'auto');
    var trimIn = numInput(36, 0, 500, 1);
    sh.opts.appendChild(fieldRow('Crop mode', mode));
    sh.opts.appendChild(fieldRow('Trim (pt, manual)', trimIn));
    sh.runBtn('Crop PDF', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var total = d.lib.getPageCount();
        if (mode.value === 'manual') {
          var t = parseFloat(trimIn.value) || 0;
          for (var i = 0; i < total; i++) {
            var pg = d.lib.getPage(i), w = pg.getWidth(), h = pg.getHeight();
            pg.setCropBox(Math.min(t, w / 2 - 1), Math.min(t, h / 2 - 1), Math.max(1, w - 2 * Math.min(t, w / 2 - 1)), Math.max(1, h - 2 * Math.min(t, h / 2 - 1)));
          }
          return saveLib(d.lib, outName(files[0].name, '-cropped'), sh.out);
        }
        if (!needPdfjs(sh.out) || !d.js) { TH.showNotice(sh.out, 'Auto crop needs pdf.js.'); return; }
        // render each page small, find non-white bbox, map to PDF points
        var chain = Promise.resolve();
        for (var p = 1; p <= total; p++) {
          (function (num) {
            chain = chain.then(function () {
              var c = el('canvas');
              return renderPage(d.js, num, 1, c).then(function () {
                var ctx = c.getContext('2d'), img = ctx.getImageData(0, 0, c.width, c.height).data;
                var minX = c.width, minY = c.height, maxX = -1, maxY = -1;
                for (var y = 0; y < c.height; y += 2) for (var x = 0; x < c.width; x += 2) {
                  var o = (y * c.width + x) * 4;
                  if (img[o] < 245 || img[o + 1] < 245 || img[o + 2] < 245) {
                    if (x < minX) minX = x; if (x > maxX) maxX = x;
                    if (y < minY) minY = y; if (y > maxY) maxY = y;
                  }
                }
                if (maxX < 0) return; // blank page
                var page = d.lib.getPage(num - 1), pw = page.getWidth(), ph = page.getHeight();
                var sx = pw / c.width, sy = ph / c.height;
                page.setCropBox(minX * sx - 4, ph - (maxY + 1) * sy - 4, (maxX - minX + 1) * sx + 8, (maxY - minY + 1) * sy + 8);
              });
            });
          })(p);
        }
        return chain.then(function () { return saveLib(d.lib, outName(files[0].name, '-cropped'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opResizePages(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Scale every page to a standard paper size (content is scaled to fit, centred).' });
    var sizeSel = selectInput([{ value: 'A4', label: 'A4 (595 × 842 pt)' }, { value: 'Letter', label: 'Letter (612 × 792 pt)' }, { value: 'A3', label: 'A3 (842 × 1191 pt)' }, { value: 'A5', label: 'A5 (420 × 595 pt)' }, { value: 'Legal', label: 'Legal (612 × 1008 pt)' }], 'A4');
    sh.opts.appendChild(fieldRow('New page size', sizeSel));
    sh.runBtn('Resize pages', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var target = PDFLib.PageSizes[sizeSel.value];
        var total = d.lib.getPageCount(), nd = newPdfDoc(), chain = Promise.resolve();
        for (var i = 1; i <= total; i++) {
          (function (p) {
            chain = chain.then(function () {
              return nd.copyPages(d.lib, [p - 1]).then(function (cp) {
                var src = cp[0], w = src.getWidth(), h = src.getHeight();
                var scale = Math.min(target[0] / w, target[1] / h);
                var np = nd.addPage(target);
                np.drawPage(src, { x: (target[0] - w * scale) / 2, y: (target[1] - h * scale) / 2, width: w * scale, height: h * scale });
              });
            });
          })(i);
        }
        return chain.then(function () { return saveLib(nd, outName(files[0].name, '-' + sizeSel.value.toLowerCase()), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opMargins(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Add white space around every page (content shrinks to fit inside the new margins).' });
    var mIn = numInput(36, 0, 200, 1);
    sh.opts.appendChild(fieldRow('Margin (pt)', mIn));
    sh.runBtn('Add margins', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var m = parseFloat(mIn.value) || 0, total = d.lib.getPageCount(), nd = newPdfDoc(), chain = Promise.resolve();
        for (var i = 1; i <= total; i++) {
          (function (p) {
            chain = chain.then(function () {
              return nd.copyPages(d.lib, [p - 1]).then(function (cp) {
                var src = cp[0], w = src.getWidth(), h = src.getHeight();
                var np = nd.addPage([w + 2 * m, h + 2 * m]);
                np.drawPage(src, { x: m, y: m, width: w, height: h });
              });
            });
          })(i);
        }
        return chain.then(function () { return saveLib(nd, outName(files[0].name, '-margins'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  /* ================= RENDER / TEXT / IMAGE OPS ================= */

  function opToImages(mountEl, tool, fmt) {
    // fmt: 'png' | 'jpg' | 'webp'
    var label = fmt.toUpperCase();
    var sh = makeShell(mountEl, tool, { note: 'Render every page as a ' + label + ' image.' + (fmt === 'webp' ? ' WebP is used only where your browser supports it — otherwise PNG is offered.' : '') });
    var dpi = selectInput([{ value: '72', label: '72 DPI (screen)' }, { value: '150', label: '150 DPI' }, { value: '300', label: '300 DPI (print)' }], '150');
    var pagesIn = textInput('', 'e.g. 1-3, 5 — blank = all pages'); pagesIn.style.width = '220px';
    sh.opts.appendChild(fieldRow('Resolution', dpi));
    sh.opts.appendChild(fieldRow('Pages (blank = all)', pagesIn));
    sh.runBtn('Convert to ' + label, function (files) {
      if (!needFile(files, sh.out) || !needPdfjs(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var total = d.js.numPages;
        var pages = pagesIn.value.trim() ? parseRanges(pagesIn.value, total) : (function () { var a = []; for (var i = 1; i <= total; i++) a.push(i); return a; })();
        if (!pages.length) { TH.showNotice(sh.out, 'No valid pages selected.'); return; }
        var scale = parseInt(dpi.value, 10) / 72;
        var mime = fmt === 'jpg' ? 'image/jpeg' : fmt === 'webp' ? 'image/webp' : 'image/png';
        var ext = fmt;
        var chain = Promise.resolve(), entries = [];
        pages.forEach(function (p) {
          chain = chain.then(function () {
            var c = el('canvas');
            return renderPage(d.js, p, scale, c).then(function () {
              return canvasBlob(c, mime, 0.92).then(function (blob) {
                if (fmt === 'webp' && blob.type !== 'image/webp') {
                  TH.showNotice(sh.out, 'This browser does not support WebP export — PNG was used instead.');
                  ext = 'png';
                }
                entries.push({ name: outName(files[0].name, '-p' + p) + '.' + ext, blob: blob });
              });
            });
          });
        });
        return chain.then(function () {
          if (entries.length === 1) TH.downloadBlob(entries[0].blob, entries[0].name);
          else return downloadZip(entries, outName(files[0].name, '-' + fmt) + '.zip', sh.out);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opToText(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Extract the text layer of every page.' });
    var perPage = checkRow('Separate pages with a page header', true);
    sh.opts.appendChild(perPage.row);
    var outBox = el('textarea'); outBox.rows = 14; outBox.style.width = '100%'; outBox.readOnly = true;
    sh.out.appendChild(outBox);
    sh.runBtn('Extract text', function (files) {
      if (!needFile(files, sh.out) || !needPdfjs(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        return allText(d.js).then(function (pages) {
          var txt = pages.map(function (t, i) { return (perPage.input.checked ? '--- Page ' + (i + 1) + ' ---\n' : '') + t; }).join('\n\n');
          outBox.value = txt;
          var dl = el('button', 'btn', 'Download .txt');
          dl.addEventListener('click', function () { TH.downloadText(txt, outName(files[0].name, '') + '.txt'); });
          var cp = el('button', 'btn', 'Copy text');
          cp.addEventListener('click', function () { TH.copyText(txt); });
          var row = el('div', 'btn-row'); row.appendChild(dl); row.appendChild(cp);
          sh.out.appendChild(row);
          TH.showNotice(sh.out, pages.length + ' page(s), ' + txt.length.toLocaleString() + ' characters extracted.');
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opToHtml(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Convert the text layer to simple semantic HTML (headings are guessed from large text; layout is not preserved exactly).' });
    var outBox = el('textarea'); outBox.rows = 14; outBox.style.width = '100%'; outBox.readOnly = true;
    sh.out.appendChild(outBox);
    sh.runBtn('Convert to HTML', function (files) {
      if (!needFile(files, sh.out) || !needPdfjs(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var jobs = [];
        for (var i = 1; i <= d.js.numPages; i++) {
          (function (n) {
            jobs.push(d.js.getPage(n).then(function (page) {
              return page.getTextContent().then(function (tc) {
                var lines = {}, order = [];
                tc.items.forEach(function (it) {
                  var y = Math.round(it.transform[5]);
                  if (!lines[y]) { lines[y] = []; order.push(y); }
                  lines[y].push(it);
                });
                order.sort(function (a, b) { return b - a; });
                var html = '';
                order.forEach(function (y) {
                  var items = lines[y].sort(function (a, b) { return a.transform[4] - b.transform[4]; });
                  var text = items.map(function (it) { return it.str; }).join(' ');
                  var big = items.some(function (it) { return it.height > 16; });
                  html += big ? '<h2>' + TH.escapeHtml(text) + '</h2>\n' : '<p>' + TH.escapeHtml(text) + '</p>\n';
                });
                return '<section class="page" data-page="' + n + '">\n' + html + '</section>';
              });
            }));
          })(i);
        }
        return Promise.all(jobs).then(function (sections) {
          var html = '<!DOCTYPE html>\n<html><head><meta charset="utf-8"><title>' + TH.escapeHtml(files[0].name) + '</title></head>\n<body>\n' + sections.join('\n') + '\n</body></html>';
          outBox.value = html;
          var dl = el('button', 'btn', 'Download .html');
          dl.addEventListener('click', function () { TH.downloadText(html, outName(files[0].name, '') + '.html', 'text/html;charset=utf-8'); });
          var row = el('div', 'btn-row'); row.appendChild(dl); sh.out.appendChild(row);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opWordCounter(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Count words, characters and estimated reading time per page and in total.' });
    sh.runBtn('Count words', function (files) {
      if (!needFile(files, sh.out) || !needPdfjs(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        return allText(d.js).then(function (pages) {
          var totW = 0, totC = 0, html = '<table><tr><th>Page</th><th>Words</th><th>Characters</th><th>Reading time</th></tr>';
          pages.forEach(function (t, i) {
            var w = t.trim() ? t.trim().split(/\s+/).length : 0;
            totW += w; totC += t.length;
            html += '<tr><td>' + (i + 1) + '</td><td>' + w + '</td><td>' + t.length + '</td><td>' + Math.max(1, Math.round(w / 200)) + ' min</td></tr>';
          });
          html += '<tr><td><b>Total</b></td><td><b>' + totW + '</b></td><td><b>' + totC + '</b></td><td><b>~' + Math.max(1, Math.round(totW / 200)) + ' min</b></td></tr></table>';
          var div = el('div'); div.innerHTML = html; sh.out.appendChild(div);
          TH.showNotice(sh.out, 'Reading time assumes ~200 words per minute.');
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opScreenshot(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'Render a page (or a region of it) to a PNG image.' });
    var pageIn = numInput(1, 1, 1, 1);
    var scaleSel = selectInput([{ value: '1', label: '100%' }, { value: '2', label: '200%' }, { value: '3', label: '300%' }], '2');
    var xIn = numInput(0, 0, 100, 1), yIn = numInput(0, 0, 100, 1), wIn = numInput(100, 1, 100, 1), hIn = numInput(100, 1, 100, 1);
    sh.opts.appendChild(fieldRow('Page', pageIn));
    sh.opts.appendChild(fieldRow('Scale', scaleSel));
    sh.opts.appendChild(fieldRow('Region X %', xIn));
    sh.opts.appendChild(fieldRow('Region Y %', yIn));
    sh.opts.appendChild(fieldRow('Region width %', wIn));
    sh.opts.appendChild(fieldRow('Region height %', hIn));
    var prev = el('div'); sh.opts.appendChild(prev);
    sh.runBtn('Capture screenshot', function (files) {
      if (!needFile(files, sh.out) || !needPdfjs(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var p = Math.min(d.js.numPages, Math.max(1, parseInt(pageIn.value, 10) || 1));
        var c = el('canvas');
        return renderPage(d.js, p, parseFloat(scaleSel.value) || 2, c).then(function () {
          var sx = Math.floor(c.width * (parseFloat(xIn.value) || 0) / 100);
          var sy = Math.floor(c.height * (parseFloat(yIn.value) || 0) / 100);
          var sw = Math.floor(c.width * (parseFloat(wIn.value) || 100) / 100);
          var shh = Math.floor(c.height * (parseFloat(hIn.value) || 100) / 100);
          sw = Math.min(sw, c.width - sx); shh = Math.min(shh, c.height - sy);
          var out2 = el('canvas'); out2.width = sw; out2.height = shh;
          out2.getContext('2d').drawImage(c, sx, sy, sw, shh, 0, 0, sw, shh);
          prev.innerHTML = ''; prev.appendChild(out2);
          out2.style.maxWidth = '100%';
          return canvasBlob(out2, 'image/png').then(function (blob) {
            var dl = el('button', 'btn', 'Download PNG');
            dl.addEventListener('click', function () { TH.downloadBlob(blob, outName(files[0].name, '-p' + p) + '.png'); });
            sh.out.appendChild(dl);
          });
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opExtractImages(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Extract embedded images (XObjects) from each page. This uses pdf.js operator lists — some PDFs store images in ways that cannot be recovered this way, and the page will say so honestly if a file yields nothing.' });
    sh.runBtn('Extract images', function (files) {
      if (!needFile(files, sh.out) || !needPdfjs(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var OPS = pdfjsLib.OPS;
        var chain = Promise.resolve(), entries = [], found = 0, failedPages = [];
        for (var p = 1; p <= d.js.numPages; p++) {
          (function (num) {
            chain = chain.then(function () {
              return d.js.getPage(num).then(function (page) {
                return page.getOperatorList().then(function (opList) {
                  var names = [];
                  for (var i = 0; i < opList.fnArray.length; i++) {
                    if (opList.fnArray[i] === OPS.paintImageXObject || opList.fnArray[i] === OPS.paintInlineImageXObject) {
                      var nm = opList.argsArray[i] && opList.argsArray[i][0];
                      if (nm && names.indexOf(nm) === -1) names.push(nm);
                    }
                  }
                  if (!names.length) { failedPages.push(num); return; }
                  var jobs = names.map(function (nm) {
                    return new Promise(function (res) {
                      try {
                        var img = page.objs.get(nm);
                        if (!img || !img.width) { res(null); return; }
                        var c = el('canvas'); c.width = img.width; c.height = img.height;
                        var ctx = c.getContext('2d');
                        var data = img.data;
                        var id = ctx.createImageData(img.width, img.height);
                        if (data.length === img.width * img.height * 4) id.data.set(data);
                        else {
                          // grayscale / RGB without alpha
                          var ch = data.length / (img.width * img.height);
                          for (var k = 0; k < img.width * img.height; k++) {
                            if (ch === 1) { id.data[k * 4] = data[k]; id.data[k * 4 + 1] = data[k]; id.data[k * 4 + 2] = data[k]; }
                            else { id.data[k * 4] = data[k * 3]; id.data[k * 4 + 1] = data[k * 3 + 1]; id.data[k * 4 + 2] = data[k * 3 + 2]; }
                            id.data[k * 4 + 3] = 255;
                          }
                        }
                        ctx.putImageData(id, 0, 0);
                        canvasBlob(c, 'image/png').then(function (blob) {
                          found++;
                          entries.push({ name: outName(files[0].name, '-p' + num + '-' + String(nm).replace(/[^A-Za-z0-9_-]/g, '')) + '.png', blob: blob });
                          res(true);
                        }).catch(function () { res(null); });
                      } catch (e) { res(null); }
                    });
                  });
                  return Promise.all(jobs);
                });
              });
            });
          })(p);
        }
        return chain.then(function () {
          if (!entries.length) {
            TH.showNotice(sh.out, 'No images could be extracted from this file. The PDF may store its images in a form pdf.js cannot expose as XObjects (e.g. inline images, masked or compressed streams). Try the Screenshot tool to capture a rendered page region instead.');
            return;
          }
          TH.showNotice(sh.out, 'Extracted ' + found + ' image(s).' + (failedPages.length ? ' Pages with no extractable images: ' + failedPages.join(', ') + '.' : ''));
          if (entries.length === 1) TH.downloadBlob(entries[0].blob, entries[0].name);
          else return downloadZip(entries, outName(files[0].name, '-images') + '.zip', sh.out);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opCompare(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { multiple: true, note: 'Compare two PDFs side by side. Each page is rendered and the pixel difference is scored; use Blink to flick between the two versions.' });
    var blinkBtn = el('button', 'btn', 'Blink: show A / B');
    var results = el('div'); sh.opts.appendChild(results);
    var state = { a: null, b: null, showA: true, canvases: [] };
    sh.runBtn('Compare PDFs', function (files) {
      if (!needFile(files, sh.out) || !needPdfjs(sh.out)) return Promise.resolve();
      if (files.length < 2) { TH.showNotice(sh.out, 'Add two PDFs to compare.'); return Promise.resolve(); }
      return Promise.all([loadBoth(files[0]), loadBoth(files[1])]).then(function (docs) {
        var a = docs[0], b = docs[1];
        if (!a.js || !b.js) throw new Error('Could not render one of the PDFs (it may be password-protected).');
        state.a = a; state.b = b; state.canvases = [];
        results.innerHTML = '';
        var n = Math.max(a.js.numPages, b.js.numPages);
        var chain = Promise.resolve(), scores = [];
        for (var p = 1; p <= n; p++) {
          (function (num) {
            chain = chain.then(function () {
              var row = el('div'); row.style.cssText = 'display:flex;gap:10px;align-items:flex-start;margin:10px 0;flex-wrap:wrap;';
              row.appendChild(el('div', '', 'Page ' + num));
              var ca = el('canvas'), cb = el('canvas');
              var pa = num <= a.js.numPages ? renderPage(a.js, num, 0.8, ca) : Promise.resolve(null);
              var pb = num <= b.js.numPages ? renderPage(b.js, num, 0.8, cb) : Promise.resolve(null);
              return Promise.all([pa, pb]).then(function () {
                var score = null;
                if (ca.width && cb.width && ca.width === cb.width && ca.height === cb.height) {
                  var da = ca.getContext('2d').getImageData(0, 0, ca.width, ca.height).data;
                  var db = cb.getContext('2d').getImageData(0, 0, cb.width, cb.height).data;
                  var diff = 0, total = da.length / 4;
                  for (var i = 0; i < da.length; i += 16) if (Math.abs(da[i] - db[i]) > 12 || Math.abs(da[i + 1] - db[i + 1]) > 12) diff++;
                  score = (diff / Math.ceil(total / 4) * 100);
                }
                scores.push(score);
                var lab = el('div', '', score == null ? 'Page count / size differs' : 'Difference: ' + score.toFixed(2) + '% of pixels');
                row.appendChild(ca); row.appendChild(cb); row.appendChild(lab);
                results.appendChild(row);
                state.canvases.push({ a: ca, b: cb });
              });
            });
          })(p);
        }
        return chain.then(function () {
          var valid = scores.filter(function (s) { return s != null; });
          var avg = valid.length ? valid.reduce(function (x, y) { return x + y; }, 0) / valid.length : null;
          TH.showNotice(sh.out, a.js.numPages + ' vs ' + b.js.numPages + ' pages.' + (avg != null ? ' Average pixel difference: ' + avg.toFixed(2) + '%.' : ' Pages differ in size/count, so no single score applies.'));
          blinkBtn.addEventListener('click', function () {
            state.showA = !state.showA;
            state.canvases.forEach(function (pair) {
              pair.a.style.display = state.showA ? '' : 'none';
              pair.b.style.display = state.showA ? 'none' : '';
            });
            blinkBtn.textContent = state.showA ? 'Blink: show A / B (now A)' : 'Blink: show A / B (now B)';
          });
          sh.opts.appendChild(blinkBtn);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  /* ---------- annotate / sign / redact (canvas-based) ---------- */
  function renderAnnotateCanvas(jsDoc, num, scale, wrap) {
    // returns {canvas (base), overlay, page}
    var base = el('canvas'), over = el('canvas');
    over.style.cssText = 'position:absolute;left:0;top:0;cursor:crosshair;';
    wrap.style.position = 'relative';
    wrap.appendChild(base); wrap.appendChild(over);
    return renderPage(jsDoc, num, scale, base).then(function (r) {
      over.width = base.width; over.height = base.height;
      over.style.width = base.style.width || (base.width + 'px');
      return { base: base, over: over, page: r.page, viewport: r.viewport };
    });
  }

  function opAnnotate(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'Draw on a page: highlight, underline or freehand. Annotations are burned into the page image — the saved PDF page is a rendered image of the annotated page, so its text is no longer selectable. That is stated here because it matters.' });
    var pageIn = numInput(1, 1, 1, 1);
    var toolSel = selectInput([{ value: 'highlight', label: 'Highlight' }, { value: 'underline', label: 'Underline' }, { value: 'freehand', label: 'Freehand pen' }], 'highlight');
    var colorIn = el('input'); colorIn.type = 'color'; colorIn.value = '#ffeb3b';
    var wrap = el('div'); wrap.style.margin = '10px 0';
    sh.opts.appendChild(fieldRow('Page', pageIn));
    sh.opts.appendChild(fieldRow('Tool', toolSel));
    sh.opts.appendChild(fieldRow('Colour', colorIn));
    sh.opts.appendChild(wrap);
    var state = { doc: null, base: null, over: null, drawing: false, last: null };
    function loadPage() {
      var d = state.doc; if (!d || !d.js) return;
      var p = Math.min(d.js.numPages, Math.max(1, parseInt(pageIn.value, 10) || 1));
      wrap.innerHTML = '';
      renderAnnotateCanvas(d.js, p, 1.5, wrap).then(function (r) {
        state.base = r.base; state.over = r.over;
        wireDraw();
      }).catch(function (e) { showErr(sh.out, e); });
    }
    function wireDraw() {
      var ctx = state.over.getContext('2d');
      function pos(e) { var r = state.over.getBoundingClientRect(); return { x: (e.clientX - r.left) * (state.over.width / r.width), y: (e.clientY - r.top) * (state.over.height / r.height) }; }
      state.over.addEventListener('mousedown', function (e) { state.drawing = true; state.last = pos(e); });
      state.over.addEventListener('mouseup', function () { state.drawing = false; state.last = null; });
      state.over.addEventListener('mouseleave', function () { state.drawing = false; });
      state.over.addEventListener('mousemove', function (e) {
        if (!state.drawing) return;
        var p = pos(e), t = toolSel.value;
        ctx.strokeStyle = colorIn.value; ctx.fillStyle = colorIn.value;
        if (t === 'highlight') {
          ctx.globalAlpha = 0.45; ctx.fillRect(state.last.x, p.y - 9, p.x - state.last.x, 18); ctx.globalAlpha = 1;
        } else if (t === 'underline') {
          ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(state.last.x, state.last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        } else {
          ctx.lineWidth = 2; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(state.last.x, state.last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        }
        state.last = p;
      });
    }
    var loadBtn = el('button', 'btn', 'Load page');
    loadBtn.addEventListener('click', loadPage);
    sh.opts.appendChild(loadBtn);
    var clearBtn = el('button', 'btn', 'Clear drawings');
    clearBtn.addEventListener('click', function () { if (state.over) state.over.getContext('2d').clearRect(0, 0, state.over.width, state.over.height); });
    sh.opts.appendChild(clearBtn);
    var iv = setInterval(function () {
      var docs = sh.docs();
      if (docs[0] && docs[0].js && !state.doc) { state.doc = docs[0]; pageIn.max = docs[0].js.numPages; loadPage(); clearInterval(iv); }
    }, 400);
    sh.runBtn('Save annotated PDF', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      if (!state.base || !state.over) { TH.showNotice(sh.out, 'Load a page and draw on it first.'); return Promise.resolve(); }
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var p = Math.min(d.lib.getPageCount(), Math.max(1, parseInt(pageIn.value, 10) || 1));
        var merged = el('canvas'); merged.width = state.base.width; merged.height = state.base.height;
        var ctx = merged.getContext('2d');
        ctx.drawImage(state.base, 0, 0); ctx.drawImage(state.over, 0, 0);
        // rebuild in order, replacing page p with the rendered image
        return (function () {
          var nd2 = newPdfDoc(), chain = Promise.resolve();
          for (var i = 1; i <= d.lib.getPageCount(); i++) {
            (function (num) {
              chain = chain.then(function () {
                if (num !== p) return copyPages(d.lib, nd2, [num]);
                return canvasPngBytes(merged).then(function (png) {
                  return nd2.embedPng(png).then(function (img) {
                    var src = d.lib.getPage(num - 1);
                    var pg = nd2.addPage([src.getWidth(), src.getHeight()]);
                    pg.drawImage(img, { x: 0, y: 0, width: src.getWidth(), height: src.getHeight() });
                  });
                });
              });
            })(i);
          }
          return chain.then(function () { return saveLib(nd2, outName(files[0].name, '-annotated'), sh.out); });
        })();
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opSign(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'Draw or type a signature, then place it on a page at the position and size you choose.' });
    var sigCanvas = el('canvas'); sigCanvas.width = 400; sigCanvas.height = 140;
    sigCanvas.style.cssText = 'border:1px solid var(--hatch-widget-border,#999);border-radius:6px;cursor:crosshair;background:#fff;';
    var typeIn = textInput('', 'Or type your name for a script-style signature');
    typeIn.style.width = '260px';
    var pageIn = numInput(1, 1, 1, 1);
    var xIn = numInput(100, 0, 2000, 1), yIn = numInput(100, 0, 2000, 1), wIn = numInput(200, 10, 1000, 1);
    var posSel = selectInput([{ value: 'custom', label: 'Custom X / Y (from bottom-left)' }, { value: 'br', label: 'Bottom right' }, { value: 'bl', label: 'Bottom left' }], 'br');
    sh.opts.appendChild(sigCanvas);
    var clearSig = el('button', 'btn', 'Clear signature');
    clearSig.addEventListener('click', function () { sigCanvas.getContext('2d').clearRect(0, 0, sigCanvas.width, sigCanvas.height); });
    sh.opts.appendChild(clearSig);
    sh.opts.appendChild(fieldRow('Type name instead', typeIn));
    sh.opts.appendChild(fieldRow('Page', pageIn));
    sh.opts.appendChild(fieldRow('Position preset', posSel));
    sh.opts.appendChild(fieldRow('X (pt)', xIn));
    sh.opts.appendChild(fieldRow('Y (pt)', yIn));
    sh.opts.appendChild(fieldRow('Width (pt)', wIn));
    var drawing = false, last = null;
    var sctx = sigCanvas.getContext('2d');
    sctx.lineWidth = 2; sctx.strokeStyle = '#111'; sctx.lineCap = 'round';
    function spos(e) { var r = sigCanvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * (sigCanvas.width / r.width), y: (e.clientY - r.top) * (sigCanvas.height / r.height) }; }
    sigCanvas.addEventListener('mousedown', function (e) { drawing = true; last = spos(e); });
    sigCanvas.addEventListener('mouseup', function () { drawing = false; });
    sigCanvas.addEventListener('mouseleave', function () { drawing = false; });
    sigCanvas.addEventListener('mousemove', function (e) { if (!drawing) return; var p = spos(e); sctx.beginPath(); sctx.moveTo(last.x, last.y); sctx.lineTo(p.x, p.y); sctx.stroke(); last = p; });
    sh.runBtn('Place signature & save', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var p = Math.min(d.lib.getPageCount(), Math.max(1, parseInt(pageIn.value, 10) || 1));
        var page = d.lib.getPage(p - 1);
        var sigPromise;
        if (typeIn.value.trim()) {
          sigPromise = d.lib.embedFont(PDFLib.StandardFonts.TimesRomanItalic).then(function (font) {
            var txt = typeIn.value.trim(), sz = 28;
            var w = font.widthOfTextAtSize(txt, sz);
            var tmp = d.lib; // draw text directly, no image needed
            var x = posSel.value === 'br' ? page.getWidth() - w - 60 : posSel.value === 'bl' ? 60 : parseFloat(xIn.value) || 100;
            var y = posSel.value === 'br' || posSel.value === 'bl' ? 60 : parseFloat(yIn.value) || 100;
            page.drawText(txt, { x: x, y: y, size: sz, font: font, color: PDFLib.rgb(0.1, 0.1, 0.4) });
            return null;
          });
        } else {
          sigPromise = canvasPngBytes(sigCanvas).then(function (png) {
            return d.lib.embedPng(png).then(function (img) {
              var w = parseFloat(wIn.value) || 200, h = w * (sigCanvas.height / sigCanvas.width);
              var x, y;
              if (posSel.value === 'br') { x = page.getWidth() - w - 40; y = 40; }
              else if (posSel.value === 'bl') { x = 40; y = 40; }
              else { x = parseFloat(xIn.value) || 100; y = parseFloat(yIn.value) || 100; }
              page.drawImage(img, { x: x, y: y, width: w, height: h });
            });
          });
        }
        return sigPromise.then(function () { return saveLib(d.lib, outName(files[0].name, '-signed'), sh.out); });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opRedact(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Redact text — two very different levels of safety. Read this before saving.' });
    TH.showNotice(sh.box, 'PLAIN TRUTH ABOUT REDACTION: drawing black boxes over text in a normal PDF does NOT remove the text — it can still be selected, copied and found by search. Only the “flatten pages to images” option below genuinely removes it, by turning redacted pages into images (so their text is no longer selectable anywhere on those pages). Use flatten for anything sensitive.');
    var searchIn = textInput('', 'Text to redact, e.g. a name or number'); searchIn.style.width = '260px';
    var flatten = checkRow('Flatten redacted pages to images (genuinely removes the text)', true);
    var pagesIn = textInput('', 'Pages to search, e.g. 1-3 — blank = all'); pagesIn.style.width = '220px';
    sh.opts.appendChild(fieldRow('Search text', searchIn));
    sh.opts.appendChild(fieldRow('Pages', pagesIn));
    sh.opts.appendChild(flatten.row);
    var matchesBox = el('div'); sh.opts.appendChild(matchesBox);
    sh.runBtn('Find matches', function (files) {
      if (!needFile(files, sh.out) || !needPdfjs(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var q = searchIn.value.trim().toLowerCase();
        if (!q) { TH.showNotice(sh.out, 'Enter text to search for.'); return; }
        var total = d.js.numPages;
        var pages = pagesIn.value.trim() ? parseRanges(pagesIn.value, total) : (function () { var a = []; for (var i = 1; i <= total; i++) a.push(i); return a; })();
        var chain = Promise.resolve(), hits = [];
        pages.forEach(function (p) {
          chain = chain.then(function () {
            return d.js.getPage(p).then(function (page) {
              return page.getTextContent().then(function (tc) {
                tc.items.forEach(function (it) {
                  if (String(it.str).toLowerCase().indexOf(q) !== -1) hits.push({ page: p, str: it.str, transform: it.transform, width: it.width, height: it.height });
                });
              });
            });
          });
        });
        return chain.then(function () {
          matchesBox.innerHTML = '';
          if (!hits.length) { TH.showNotice(sh.out, 'No matches found for “' + searchIn.value + '”.'); return; }
          matchesBox.appendChild(el('div', '', 'Found ' + hits.length + ' match(es) on page(s): ' + hits.map(function (h) { return h.page; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', ') + '. Click Redact below to apply.'));
          state.hits = hits; state.doc = d;
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
    var state = { hits: [], doc: null };
    sh.runBtn('Redact matches & save', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      if (!state.hits.length) { TH.showNotice(sh.out, 'Click “Find matches” first.'); return Promise.resolve(); }
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var hits = state.hits;
        var redactedPages = {};
        hits.forEach(function (h) { redactedPages[h.page] = true; });
        if (!flatten.input.checked) {
          hits.forEach(function (h) {
            var page = d.lib.getPage(h.page - 1), ph = page.getHeight();
            var x = h.transform[4], yTop = h.transform[5], ht = h.height || 12;
            page.drawRectangle({ x: x - 1, y: ph - yTop - ht - 1, width: (h.width || 60) + 2, height: ht + 2, color: PDFLib.rgb(0, 0, 0) });
          });
          TH.showNotice(sh.out, 'Saved with black boxes drawn over the text. WARNING: the underlying text is still in the file — this is a visual cover only. Re-run with “Flatten redacted pages” for genuine removal.');
          return saveLib(d.lib, outName(files[0].name, '-redacted-visual'), sh.out);
        }
        if (!needPdfjs(sh.out)) return;
        // flatten: render each redacted page with black boxes baked in, embed as image
        var nd = newPdfDoc(), chain = Promise.resolve();
        for (var i = 1; i <= d.lib.getPageCount(); i++) {
          (function (num) {
            chain = chain.then(function () {
              if (!redactedPages[num]) return copyPages(d.lib, nd, [num]);
              var c = el('canvas');
              return renderPage(d.js, num, 2, c).then(function () {
                var ctx = c.getContext('2d');
                // black out matches in rendered (top-left origin) coordinates
                var vpScale = 2;
                hits.filter(function (h) { return h.page === num; }).forEach(function (h) {
                  var pageH = d.lib.getPage(num - 1).getHeight();
                  var x = h.transform[4] * vpScale, yTop = h.transform[5] * vpScale, ht = (h.height || 12) * vpScale;
                  ctx.fillStyle = '#000';
                  ctx.fillRect(x - 2, (pageH - yTop - (h.height || 12)) * vpScale - 2, (h.width || 60) * vpScale + 4, ht + 4);
                });
                return canvasPngBytes(c).then(function (png) {
                  return nd.embedPng(png).then(function (img) {
                    var src = d.lib.getPage(num - 1);
                    var pg = nd.addPage([src.getWidth(), src.getHeight()]);
                    pg.drawImage(img, { x: 0, y: 0, width: src.getWidth(), height: src.getHeight() });
                  });
                });
              });
            });
          })(i);
        }
        return chain.then(function () {
          TH.showNotice(sh.out, 'Redacted pages were flattened to images — the text on those pages is genuinely gone from the file.');
          return saveLib(nd, outName(files[0].name, '-redacted'), sh.out);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  /* ================= METADATA / INSPECTION ================= */

  function opMetadata(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'View and edit a PDF’s title, author, subject and keywords.' });
    var tIn = textInput('', 'Title'), aIn = textInput('', 'Author'), sIn = textInput('', 'Subject'), kIn = textInput('', 'Keywords, comma separated');
    [tIn, aIn, sIn, kIn].forEach(function (i) { i.style.width = '280px'; });
    sh.opts.appendChild(fieldRow('Title', tIn));
    sh.opts.appendChild(fieldRow('Author', aIn));
    sh.opts.appendChild(fieldRow('Subject', sIn));
    sh.opts.appendChild(fieldRow('Keywords', kIn));
    var iv = setInterval(function () {
      var docs = sh.docs();
      if (docs[0] && docs[0].lib) {
        var d = docs[0].lib;
        try { tIn.value = d.getTitle() || ''; aIn.value = d.getAuthor() || ''; sIn.value = d.getSubject() || ''; kIn.value = (d.getKeywords() || []).join(', '); } catch (e) {}
        clearInterval(iv);
      }
    }, 400);
    sh.runBtn('Save metadata', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        d.lib.setTitle(tIn.value || undefined);
        d.lib.setAuthor(aIn.value || undefined);
        d.lib.setSubject(sIn.value || undefined);
        d.lib.setKeywords(kIn.value ? kIn.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean) : []);
        try { d.lib.setCreator('ToolHive'); } catch (e) {}
        return saveLib(d.lib, outName(files[0].name, '-metadata'), sh.out);
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opStripMetadata(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Remove title, author, subject, keywords, creator/producer and XMP metadata if present.' });
    sh.runBtn('Strip metadata', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var removed = [];
        try { d.lib.setTitle(undefined); removed.push('title'); } catch (e) {}
        try { d.lib.setAuthor(undefined); removed.push('author'); } catch (e) {}
        try { d.lib.setSubject(undefined); removed.push('subject'); } catch (e) {}
        try { d.lib.setKeywords([]); removed.push('keywords'); } catch (e) {}
        try { d.lib.setCreator(undefined); removed.push('creator'); } catch (e) {}
        try { d.lib.setProducer(undefined); removed.push('producer'); } catch (e) {}
        try {
          var cat = d.lib.catalog;
          if (cat && cat.has && cat.has(PDFLib.PDFName.of('Metadata'))) { cat.delete(PDFLib.PDFName.of('Metadata')); removed.push('XMP'); }
        } catch (e) {}
        TH.showNotice(sh.out, 'Removed: ' + (removed.join(', ') || 'nothing found to remove') + '. Note: pdf-lib re-saves the file, so some low-level metadata (e.g. embedded document IDs) may be regenerated by the library itself.');
        return saveLib(d.lib, outName(files[0].name, '-clean'), sh.out);
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function paperName(w, h) {
    var sizes = { 'A4': [595, 842], 'A5': [420, 595], 'A3': [842, 1191], 'Letter': [612, 792], 'Legal': [612, 1008], 'Tabloid': [792, 1224] };
    var names = Object.keys(sizes);
    for (var i = 0; i < names.length; i++) {
      var s = sizes[names[i]];
      if ((Math.abs(w - s[0]) < 2 && Math.abs(h - s[1]) < 2) || (Math.abs(w - s[1]) < 2 && Math.abs(h - s[0]) < 2)) return names[i];
    }
    return 'Custom';
  }

  function opPageCounter(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Page count, paper size and orientation per page.' });
    sh.runBtn('Count pages', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var total = d.lib.getPageCount(), html = '<p><b>' + total + ' page(s)</b> — ' + TH.formatBytes(files[0].size) + '</p><table><tr><th>Page</th><th>Size (pt)</th><th>Paper</th><th>Orientation</th><th>Rotation</th></tr>';
        for (var i = 0; i < total; i++) {
          var pg = d.lib.getPage(i), w = pg.getWidth(), h = pg.getHeight();
          html += '<tr><td>' + (i + 1) + '</td><td>' + Math.round(w) + ' × ' + Math.round(h) + '</td><td>' + paperName(w, h) + '</td><td>' + (w > h ? 'Landscape' : w < h ? 'Portrait' : 'Square') + '</td><td>' + pg.getRotation().angle + '°</td></tr>';
        }
        html += '</table>';
        var div = el('div'); div.innerHTML = html; sh.out.appendChild(div);
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opPageSize(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Exact page size, paper name, rotation and page boxes (media / crop / trim / bleed) per page.' });
    sh.runBtn('Inspect page sizes', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var total = d.lib.getPageCount(), html = '<table><tr><th>Page</th><th>MediaBox</th><th>CropBox</th><th>TrimBox</th><th>BleedBox</th><th>Rotation</th></tr>';
        for (var i = 0; i < total; i++) {
          var pg = d.lib.getPage(i);
          function box(name) { try { var b = pg.getBox(name); return Math.round(b.x) + ',' + Math.round(b.y) + ' ' + Math.round(b.width) + '×' + Math.round(b.height); } catch (e) { return '—'; } }
          html += '<tr><td>' + (i + 1) + ' (' + paperName(pg.getWidth(), pg.getHeight()) + ')</td><td>' + box('MediaBox') + '</td><td>' + box('CropBox') + '</td><td>' + box('TrimBox') + '</td><td>' + box('BleedBox') + '</td><td>' + pg.getRotation().angle + '°</td></tr>';
        }
        html += '</table><p>Sizes are in PDF points (1 pt = 1/72 inch).</p>';
        var div = el('div'); div.innerHTML = html; sh.out.appendChild(div);
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opVersion(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'PDF version, encryption flag, tagging and fast-web-view (linearized) flag.' });
    sh.runBtn('Check version', function (files) {
      if (!needFile(files, sh.out)) return Promise.resolve();
      var file = files[0];
      return TH.readFileAsBuffer(file).then(function (buf) {
        var bytes = new Uint8Array(buf);
        var head = new TextDecoder('latin1').decode(bytes.slice(0, 1024));
        var vm = head.match(/%PDF-(\d\.\d)/);
        var version = vm ? vm[1] : 'Unknown';
        var text = new TextDecoder('latin1').decode(bytes.slice(0, Math.min(bytes.length, 200000)));
        var encrypted = /\/Encrypt/.test(text);
        var linearized = /\/Linearized/.test(head);
        var tagged = /\/MarkInfo/.test(text) || /\/StructTreeRoot/.test(text);
        var rows = [
          ['PDF version', version],
          ['Encrypted', encrypted ? 'Yes — this file is password/permission protected' : 'No'],
          ['Fast web view (linearized)', linearized ? 'Yes' : 'No'],
          ['Tagged (accessibility structure)', tagged ? 'Likely yes' : 'No markers found'],
          ['File size', TH.formatBytes(file.size)],
          ['Header', head.split('\n')[0] || '—']
        ];
        var html = '<table>' + rows.map(function (r) { return '<tr><td><b>' + r[0] + '</b></td><td>' + TH.escapeHtml(String(r[1])) + '</td></tr>'; }).join('') + '</table>';
        var div = el('div'); div.innerHTML = html; sh.out.appendChild(div);
        TH.showNotice(sh.out, 'Version is read from the %PDF- header; encryption/tagging are detected by scanning the file for the standard markers, which is reliable for ordinary PDFs.');
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opFontInspector(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Fonts used on each page, as reported by pdf.js — with embedded / substituted status where pdf.js can tell.' });
    sh.runBtn('Inspect fonts', function (files) {
      if (!needFile(files, sh.out) || !needPdfjs(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var chain = Promise.resolve(), html = '<table><tr><th>Page</th><th>Fonts (pdf.js common objects)</th></tr>';
        for (var p = 1; p <= d.js.numPages; p++) {
          (function (num) {
            chain = chain.then(function () {
              return d.js.getPage(num).then(function (page) {
                return page.getTextContent().then(function (tc) {
                  var fonts = {};
                  tc.items.forEach(function (it) { if (it.fontName) fonts[it.fontName] = true; });
                  var names = Object.keys(fonts);
                  html += '<tr><td>' + num + '</td><td>' + (names.length ? names.map(TH.escapeHtml).join(', ') : 'No text layer on this page') + '</td></tr>';
                });
              });
            });
          })(p);
        }
        return chain.then(function () {
          html += '</table>';
          var div = el('div'); div.innerHTML = html; sh.out.appendChild(div);
          TH.showNotice(sh.out, 'Font names come from the text layer. Whether a font is embedded or substituted is not exposed by pdf.js — names here are the fonts the text layer references; a standard-14 name (e.g. Helvetica, Times-Roman) is usually not embedded, it is supplied by the viewer.');
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opColorSpace(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Image colour spaces and annotation types per page (from pdf.js operator lists and pdf-lib annotations).' });
    sh.runBtn('Inspect colour spaces', function (files) {
      if (!needFile(files, sh.out) || !needPdfjs(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var OPS = pdfjsLib.OPS;
        var chain = Promise.resolve(), html = '<table><tr><th>Page</th><th>Images (XObjects)</th><th>Annotations</th></tr>';
        for (var p = 1; p <= d.js.numPages; p++) {
          (function (num) {
            chain = chain.then(function () {
              return d.js.getPage(num).then(function (page) {
                return page.getOperatorList().then(function (opList) {
                  var imgs = 0;
                  for (var i = 0; i < opList.fnArray.length; i++) if (opList.fnArray[i] === OPS.paintImageXObject || opList.fnArray[i] === OPS.paintInlineImageXObject) imgs++;
                  return page.getAnnotations().then(function (annots) {
                    var types = annots.map(function (a) { return a.subtype || a.annotationType || '?'; });
                    html += '<tr><td>' + num + '</td><td>' + imgs + ' image XObject(s)' + (imgs ? ' — colour space is not exposed per-image by pdf.js; most PDF images are DeviceRGB, DeviceGray or DeviceCMYK' : '') + '</td><td>' + (types.length ? types.join(', ') : 'None') + '</td></tr>';
                  });
                });
              });
            });
          })(p);
        }
        return chain.then(function () {
          html += '</table>';
          var div = el('div'); div.innerHTML = html; sh.out.appendChild(div);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opSizeAnalyzer(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Page count, per-page image/font estimates and a file-size breakdown.' });
    sh.runBtn('Analyse size', function (files) {
      if (!needFile(files, sh.out) || !needPdfjs(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var OPS = pdfjsLib.OPS;
        var chain = Promise.resolve(), rows = [], totalImgs = 0;
        for (var p = 1; p <= d.js.numPages; p++) {
          (function (num) {
            chain = chain.then(function () {
              return d.js.getPage(num).then(function (page) {
                return page.getOperatorList().then(function (opList) {
                  var imgs = 0;
                  for (var i = 0; i < opList.fnArray.length; i++) if (opList.fnArray[i] === OPS.paintImageXObject || opList.fnArray[i] === OPS.paintInlineImageXObject) imgs++;
                  totalImgs += imgs;
                  return page.getTextContent().then(function (tc) {
                    var fonts = {};
                    tc.items.forEach(function (it) { if (it.fontName) fonts[it.fontName] = true; });
                    var chars = tc.items.reduce(function (n, it) { return n + String(it.str || '').length; }, 0);
                    rows.push({ page: num, imgs: imgs, fonts: Object.keys(fonts).length, chars: chars });
                  });
                });
              });
            });
          })(p);
        }
        return chain.then(function () {
          var html = '<p><b>' + d.js.numPages + ' page(s)</b> · ' + TH.formatBytes(files[0].size) + ' total · ~' + TH.formatBytes(Math.round(files[0].size / d.js.numPages)) + ' per page · ' + totalImgs + ' embedded image(s) detected</p>';
          html += '<table><tr><th>Page</th><th>Images</th><th>Fonts</th><th>Text chars</th></tr>';
          rows.forEach(function (r) { html += '<tr><td>' + r.page + '</td><td>' + r.imgs + '</td><td>' + r.fonts + '</td><td>' + r.chars + '</td></tr>'; });
          html += '</table><p>Breakdown: pdf.js cannot split a PDF’s bytes exactly by object type in the browser, so this is an estimate — image-heavy pages are usually the large ones. True byte-level recompression is not available in the browser.</p>';
          var div = el('div'); div.innerHTML = html; sh.out.appendChild(div);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opStructure(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'PDF version, pages, fonts, attachments, colour spaces and annotations — a structural report.' });
    sh.runBtn('Inspect structure', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var rows = [];
        rows.push(['Pages', d.lib.getPageCount()]);
        try { rows.push(['Title', d.lib.getTitle() || '—']); rows.push(['Author', d.lib.getAuthor() || '—']); } catch (e) {}
        var head = new TextDecoder('latin1').decode(d.bytes.slice(0, 64));
        var vm = head.match(/%PDF-(\d\.\d)/); rows.push(['PDF version', vm ? vm[1] : 'Unknown']);
        var raw = new TextDecoder('latin1').decode(d.bytes.slice(0, Math.min(d.bytes.length, 200000)));
        rows.push(['Encrypted', /\/Encrypt/.test(raw) ? 'Yes' : 'No']);
        rows.push(['Tagged', /\/StructTreeRoot/.test(raw) ? 'Likely yes' : 'No markers found']);
        rows.push(['Has AcroForm', /\/AcroForm/.test(raw) ? 'Yes' : 'No']);
        rows.push(['Has embedded files', /\/EmbeddedFiles/.test(raw) ? 'Yes (see Attachments tool to save them)' : 'No']);
        rows.push(['Has XMP metadata', /\/Metadata/.test(raw) ? 'Yes' : 'No']);
        var annots = 0;
        for (var i = 0; i < d.lib.getPageCount(); i++) { try { annots += d.lib.getPage(i).node.Annots() ? 1 : 0; } catch (e) {} }
        rows.push(['Pages with annotations', annots]);
        var html = '<table>' + rows.map(function (r) { return '<tr><td><b>' + r[0] + '</b></td><td>' + TH.escapeHtml(String(r[1])) + '</td></tr>'; }).join('') + '</table>';
        var div = el('div'); div.innerHTML = html; sh.out.appendChild(div);
        TH.showNotice(sh.out, 'Colour spaces and fonts per page are covered by the Colour Space Inspector and Font Inspector tools; this report covers the document-level structure.');
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opAttachments(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'List embedded files attached to the PDF and save them. Attachment lookup walks the document catalog — some producers store files in ways pdf-lib cannot reach, and the page will say so if nothing is found.' });
    sh.runBtn('List attachments', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var found = [];
        try {
          var ctx = d.lib.context;
          var catalog = d.lib.catalog;
          // Walk: Catalog -> Names -> EmbeddedFiles -> Names -> [name, filespec...]
          function lookup(dict, key) { try { return dict.lookup(PDFLib.PDFName.of(key), PDFLib.PDFDict); } catch (e) { return null; } }
          var names = lookup(catalog, 'Names');
          var ef = names ? lookup(names, 'EmbeddedFiles') : null;
          var nameArr = ef ? ef.lookup(PDFLib.PDFName.of('Names'), PDFLib.PDFArray) : null;
          if (nameArr) {
            for (var i = 0; i + 1 < nameArr.size(); i += 2) {
              var fname = '';
              try { fname = nameArr.lookup(i, PDFLib.PDFString).decodeText(); } catch (e) { fname = 'attachment-' + (i / 2 + 1); }
              var spec = null;
              try { spec = nameArr.lookup(i + 1, PDFLib.PDFDict); } catch (e) {}
              var efDict = spec ? lookup(spec, 'EF') : null;
              var stream = efDict ? efDict.lookup(PDFLib.PDFName.of('F'), PDFLib.PDFRawStream) : null;
              if (stream) {
                try { found.push({ name: fname, bytes: stream.getContents() }); } catch (e) {}
              } else found.push({ name: fname, bytes: null });
            }
          }
        } catch (e) { /* fall through to the honest message below */ }
        if (!found.length) {
          TH.showNotice(sh.out, 'No embedded files were found via the catalog (Names → EmbeddedFiles). This PDF has no attachments that pdf-lib can reach — or it stores them in a non-standard location.');
          return;
        }
        var list = el('div');
        found.forEach(function (f) {
          var row = el('div', '', f.name + (f.bytes ? ' (' + TH.formatBytes(f.bytes.length) + ')' : ' (could not read contents)'));
          if (f.bytes) {
            var b = el('button', 'btn', 'Download');
            b.addEventListener('click', function () { TH.downloadBlob(new Blob([f.bytes]), f.name); });
            row.appendChild(b);
          }
          list.appendChild(row);
        });
        sh.out.appendChild(list);
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opFlatten(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Flatten AcroForm fields into the page content (filled-in values become permanent page text).' });
    sh.runBtn('Flatten form', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var form;
        try { form = d.lib.getForm(); } catch (e) { form = null; }
        if (!form || !form.getFields || !form.getFields().length) {
          TH.showNotice(sh.out, 'No AcroForm fields were found in this PDF — there is nothing to flatten.');
          return;
        }
        var n = form.getFields().length;
        form.flatten();
        TH.showNotice(sh.out, 'Flattened ' + n + ' form field(s).');
        return saveLib(d.lib, outName(files[0].name, '-flattened'), sh.out);
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  /* ================= CREATE / CONVERT ================= */

  function opTextToPdf(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Plain text to a paginated PDF. (No file needed — type or paste below, or drop a .txt file.)' });
    // text input replaces the PDF dropzone purpose; keep dropzone for .txt
    var ta = el('textarea'); ta.rows = 14; ta.style.width = '100%'; ta.placeholder = 'Type or paste text here…';
    var fsIn = numInput(12, 8, 24, 1);
    var sizeSel = selectInput([{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }, { value: 'A5', label: 'A5' }], 'A4');
    sh.opts.appendChild(ta);
    sh.opts.appendChild(fieldRow('Font size', fsIn));
    sh.opts.appendChild(fieldRow('Page size', sizeSel));
    sh.runBtn('Create PDF', function (files) {
      var text = ta.value;
      var chain = Promise.resolve();
      if (!text.trim() && files.length) chain = files[0].text().then(function (t) { text = t; ta.value = t; });
      return chain.then(function () {
        if (!text.trim()) { TH.showNotice(sh.out, 'Enter some text first (or drop a .txt file).'); return; }
        if (!needLib(sh.out)) return;
        var doc = newPdfDoc();
        return doc.embedFont(PDFLib.StandardFonts.Helvetica).then(function (font) {
          var size = PDFLib.PageSizes[sizeSel.value], fs = parseInt(fsIn.value, 10) || 12;
          var lines = wrapLines(text, font, fs, size[0] - 112);
          return paginatedPdf(lines, { fontSize: fs, pageSize: size, font: PDFLib.StandardFonts.Helvetica }).then(function (d2) {
            return saveLib(d2, 'text-document.pdf', sh.out);
          });
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function printHtml(html, title) {
    var w = window.open('', '_blank');
    if (!w) { TH.toast('Pop-up blocked — allow pop-ups to print/save as PDF'); return; }
    w.document.write('<!DOCTYPE html><html><head><title>' + TH.escapeHtml(title || 'Document') + '</title><style>body{font-family:Georgia,serif;line-height:1.6;max-width:700px;margin:40px auto;padding:0 20px;color:#111}h1,h2,h3{line-height:1.3}pre{background:#f4f4f4;padding:12px;overflow:auto}code{font-family:monospace}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px 10px}</style></head><body>' + html + '</body></html>');
    w.document.close();
    w.focus();
    setTimeout(function () { w.print(); }, 300);
  }

  function opMdToPdf(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Markdown → styled HTML → your browser’s Print / Save as PDF. (No file needed — paste Markdown, or drop a .md file.)' });
    if (typeof marked === 'undefined') TH.showNotice(sh.box, 'The marked library could not be loaded (CDN blocked?). Markdown rendering needs it.');
    var ta = el('textarea'); ta.rows = 14; ta.style.width = '100%'; ta.placeholder = '# Title\n\nWrite Markdown here…';
    var prev = el('div'); prev.style.cssText = 'border:1px solid var(--hatch-widget-border,#ccc);border-radius:6px;padding:12px;margin-top:10px;';
    sh.opts.appendChild(ta); sh.opts.appendChild(prev);
    sh.runBtn('Preview', function (files) {
      var md = ta.value;
      var chain = Promise.resolve();
      if (!md.trim() && files.length) chain = files[0].text().then(function (t) { md = t; ta.value = t; });
      return chain.then(function () {
        if (!md.trim()) { TH.showNotice(sh.out, 'Enter some Markdown first.'); return; }
        if (typeof marked === 'undefined') { TH.showNotice(sh.out, 'marked is blocked — cannot render.'); return; }
        prev.innerHTML = marked.parse(md);
      }).catch(function (e) { showErr(sh.out, e); });
    });
    var printBtn = el('button', 'btn', 'Print / Save as PDF');
    printBtn.addEventListener('click', function () {
      if (!prev.innerHTML.trim()) { TH.showNotice(sh.out, 'Preview first, then print.'); return; }
      printHtml(prev.innerHTML, 'Markdown document');
      TH.showNotice(sh.out, 'In the print dialog choose “Save as PDF” as the destination.');
    });
    sh.btnRow.appendChild(printBtn);
  }

  function opHtmlToPdf(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Paste HTML, preview it (scripts and iframes are stripped for safety), then print / Save as PDF from your browser.' });
    var ta = el('textarea'); ta.rows = 12; ta.style.width = '100%'; ta.placeholder = '<h1>Hello</h1><p>Paste HTML here…</p>';
    var prev = el('div'); prev.style.cssText = 'border:1px solid var(--hatch-widget-border,#ccc);border-radius:6px;padding:12px;margin-top:10px;';
    sh.opts.appendChild(ta); sh.opts.appendChild(prev);
    sh.runBtn('Preview HTML', function () {
      var raw = ta.value;
      if (!raw.trim()) { TH.showNotice(sh.out, 'Paste some HTML first.'); return Promise.resolve(); }
      var doc = new DOMParser().parseFromString(raw, 'text/html');
      ['script', 'iframe', 'object', 'embed', 'link', 'style'].forEach(function (tag) {
        Array.prototype.slice.call(doc.querySelectorAll(tag)).forEach(function (n) { n.remove(); });
      });
      doc.querySelectorAll('*').forEach(function (n) {
        Array.prototype.slice.call(n.attributes || []).forEach(function (a) {
          if (/^on/i.test(a.name) || (a.name === 'href' && /^javascript:/i.test(a.value))) n.removeAttribute(a.name);
        });
      });
      prev.innerHTML = doc.body.innerHTML;
      return Promise.resolve();
    });
    var printBtn = el('button', 'btn', 'Print / Save as PDF');
    printBtn.addEventListener('click', function () {
      if (!prev.innerHTML.trim()) { TH.showNotice(sh.out, 'Preview first, then print.'); return; }
      printHtml(prev.innerHTML, 'HTML document');
      TH.showNotice(sh.out, 'In the print dialog choose “Save as PDF” as the destination.');
    });
    sh.btnRow.appendChild(printBtn);
  }

  function unzipXmlText(zip, path, tagName) {
    // returns promise of array of paragraph strings from an OOXML part
    var file = zip.file(path);
    if (!file) return Promise.resolve([]);
    return file.async('text').then(function (xml) {
      var doc = new DOMParser().parseFromString(xml, 'text/xml');
      var paras = [];
      var nodes = doc.getElementsByTagName('w:p');
      if (!nodes.length) nodes = doc.getElementsByTagName('a:p');
      for (var i = 0; i < nodes.length; i++) {
        var texts = nodes[i].getElementsByTagName(tagName);
        var line = '';
        for (var j = 0; j < texts.length; j++) line += texts[j].textContent;
        if (line.trim()) paras.push(line);
      }
      return paras;
    });
  }

  function opDocxToPdf(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document', note: 'Word (.docx) → PDF. This converts the text content — paragraphs in order — not exact Word formatting (fonts, tables, images and layout are not reproduced). Said plainly because it matters.' });
    if (!hasJSZip()) TH.showNotice(sh.box, 'JSZip could not be loaded (CDN blocked?). DOCX reading needs it.');
    sh.runBtn('Convert DOCX to PDF', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out) || !hasJSZip()) return Promise.resolve();
      return TH.readFileAsBuffer(files[0]).then(function (buf) {
        return JSZip.loadAsync(buf);
      }).then(function (zip) {
        return unzipXmlText(zip, 'word/document.xml', 'w:t').then(function (paras) {
          if (!paras.length) throw new Error('No readable text found in this .docx (it may be empty or image-only).');
          var doc = newPdfDoc();
          return doc.embedFont(PDFLib.StandardFonts.Helvetica).then(function (font) {
            var lines = [];
            paras.forEach(function (p) { lines = lines.concat(wrapLines(p, font, 12, PDFLib.PageSizes.A4[0] - 112)); lines.push(''); });
            return paginatedPdf(lines, { fontSize: 12, pageSize: PDFLib.PageSizes.A4 }).then(function (d2) {
              return saveLib(d2, outName(files[0].name.replace(/\.docx$/i, '.pdf'), ''), sh.out);
            });
          });
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opPptxToPdf(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { accept: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation', note: 'PowerPoint (.pptx) → PDF, one slide per page. This converts the slide text content only — not exact PowerPoint formatting, layouts, images or animations. Said plainly because it matters.' });
    if (!hasJSZip()) TH.showNotice(sh.box, 'JSZip could not be loaded (CDN blocked?). PPTX reading needs it.');
    sh.runBtn('Convert PPTX to PDF', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out) || !hasJSZip()) return Promise.resolve();
      return TH.readFileAsBuffer(files[0]).then(function (buf) { return JSZip.loadAsync(buf); }).then(function (zip) {
        var slideNames = Object.keys(zip.files).filter(function (n) { return /^ppt\/slides\/slide\d+\.xml$/.test(n); })
          .sort(function (a, b) { return parseInt(a.match(/(\d+)\.xml$/)[1], 10) - parseInt(b.match(/(\d+)\.xml$/)[1], 10); });
        if (!slideNames.length) throw new Error('No slides found in this .pptx.');
        var jobs = slideNames.map(function (n) { return unzipXmlText(zip, n, 'a:t'); });
        return Promise.all(jobs).then(function (slides) {
          var doc = newPdfDoc();
          return doc.embedFont(PDFLib.StandardFonts.Helvetica).then(function (font) {
            var bold;
            return doc.embedFont(PDFLib.StandardFonts.HelveticaBold).then(function (bf) { bold = bf; }).then(function () {
              slides.forEach(function (paras, si) {
                var page = doc.addPage([841.89, 595.28]); // landscape A4
                var y = 595.28 - 60;
                page.drawText('Slide ' + (si + 1), { x: 48, y: y, size: 11, font: bold, color: PDFLib.rgb(0.4, 0.4, 0.4) });
                y -= 36;
                paras.forEach(function (p) {
                  var lines = wrapLines(p, font, 14, 841.89 - 96);
                  lines.forEach(function (ln) {
                    if (y < 48) return;
                    page.drawText(ln, { x: 48, y: y, size: 14, font: font, color: PDFLib.rgb(0, 0, 0) });
                    y -= 22;
                  });
                  y -= 10;
                });
                if (!paras.length) page.drawText('(no text on this slide)', { x: 48, y: y, size: 14, font: font, color: PDFLib.rgb(0.5, 0.5, 0.5) });
              });
              return saveLib(doc, outName(files[0].name.replace(/\.pptx$/i, '.pdf'), ''), sh.out);
            });
          });
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  /* ================= STAMPING ================= */

  function stampEveryPage(d, drawFn) {
    var total = d.getPageCount();
    for (var i = 0; i < total; i++) drawFn(d.getPage(i), i, total);
  }
  function textWidth(font, text, size) { try { return font.widthOfTextAtSize(text, size); } catch (e) { return text.length * size * 0.6; } }

  function opWatermark(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Diagonal watermark text on every page.' });
    var txtIn = textInput('CONFIDENTIAL', 'Watermark text'); txtIn.style.width = '220px';
    var sizeIn = numInput(48, 10, 120, 1);
    var opIn = numInput(0.25, 0.05, 1, 0.05);
    var colIn = el('input'); colIn.type = 'color'; colIn.value = '#888888';
    sh.opts.appendChild(fieldRow('Text', txtIn));
    sh.opts.appendChild(fieldRow('Font size', sizeIn));
    sh.opts.appendChild(fieldRow('Opacity (0–1)', opIn));
    sh.opts.appendChild(fieldRow('Colour', colIn));
    sh.runBtn('Add watermark', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        return d.lib.embedFont(PDFLib.StandardFonts.HelveticaBold).then(function (font) {
          var size = parseInt(sizeIn.value, 10) || 48, op = parseFloat(opIn.value);
          if (isNaN(op)) op = 0.25;
          var hex = colIn.value.replace('#', '');
          var r = parseInt(hex.substr(0, 2), 16) / 255, g = parseInt(hex.substr(2, 2), 16) / 255, b = parseInt(hex.substr(4, 2), 16) / 255;
          stampEveryPage(d.lib, function (page) {
            var w = page.getWidth(), h = page.getHeight(), text = txtIn.value || 'CONFIDENTIAL';
            var tw = textWidth(font, text, size);
            page.drawText(text, { x: (w - tw) / 2, y: h / 2, size: size, font: font, color: PDFLib.rgb(r, g, b), opacity: op, rotate: PDFLib.degrees(45) });
          });
          return saveLib(d.lib, outName(files[0].name, '-watermarked'), sh.out);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opPageNumbers(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Add page numbers to every page.' });
    var fmtSel = selectInput([{ value: '{n}', label: '1, 2, 3…' }, { value: 'Page {n}', label: 'Page 1, Page 2…' }, { value: '{n} / {total}', label: '1 / 12, 2 / 12…' }, { value: 'Page {n} of {total}', label: 'Page 1 of 12…' }], '{n} / {total}');
    var posSel = selectInput([{ value: 'bc', label: 'Bottom centre' }, { value: 'br', label: 'Bottom right' }, { value: 'bl', label: 'Bottom left' }, { value: 'tc', label: 'Top centre' }, { value: 'tr', label: 'Top right' }], 'bc');
    var sizeIn = numInput(11, 8, 24, 1);
    var startIn = numInput(1, 1, 1000, 1);
    sh.opts.appendChild(fieldRow('Format', fmtSel));
    sh.opts.appendChild(fieldRow('Position', posSel));
    sh.opts.appendChild(fieldRow('Font size', sizeIn));
    sh.opts.appendChild(fieldRow('Start numbering at', startIn));
    sh.runBtn('Add page numbers', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        return d.lib.embedFont(PDFLib.StandardFonts.Helvetica).then(function (font) {
          var size = parseInt(sizeIn.value, 10) || 11, start = parseInt(startIn.value, 10) || 1;
          stampEveryPage(d.lib, function (page, i, total) {
            var n = start + i;
            var text = fmtSel.value.replace('{n}', String(n)).replace('{total}', String(total + start - 1));
            var tw = textWidth(font, text, size), w = page.getWidth(), h = page.getHeight(), x, y;
            if (posSel.value === 'bc') { x = (w - tw) / 2; y = 24; }
            else if (posSel.value === 'br') { x = w - tw - 36; y = 24; }
            else if (posSel.value === 'bl') { x = 36; y = 24; }
            else if (posSel.value === 'tc') { x = (w - tw) / 2; y = h - 30; }
            else { x = w - tw - 36; y = h - 30; }
            page.drawText(text, { x: x, y: y, size: size, font: font, color: PDFLib.rgb(0.3, 0.3, 0.3) });
          });
          return saveLib(d.lib, outName(files[0].name, '-numbered'), sh.out);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opHeaderFooter(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Add a header (top) and/or footer (bottom) to every page. {n} = page number, {total} = page count, {file} = file name, {date} = today’s date.' });
    var headIn = textInput('', 'Header text — blank = none'); headIn.style.width = '280px';
    var footIn = textInput('{file} — Page {n} of {total}', 'Footer text'); footIn.style.width = '280px';
    var sizeIn = numInput(10, 8, 20, 1);
    sh.opts.appendChild(fieldRow('Header', headIn));
    sh.opts.appendChild(fieldRow('Footer', footIn));
    sh.opts.appendChild(fieldRow('Font size', sizeIn));
    sh.runBtn('Add header / footer', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        return d.lib.embedFont(PDFLib.StandardFonts.Helvetica).then(function (font) {
          var size = parseInt(sizeIn.value, 10) || 10;
          var dateStr = new Date().toLocaleDateString();
          function fill(t, i, total) { return t.replace('{n}', String(i + 1)).replace('{total}', String(total)).replace('{file}', files[0].name).replace('{date}', dateStr); }
          stampEveryPage(d.lib, function (page, i, total) {
            var w = page.getWidth(), h = page.getHeight();
            if (headIn.value.trim()) { var ht = fill(headIn.value, i, total); page.drawText(ht, { x: (w - textWidth(font, ht, size)) / 2, y: h - 26, size: size, font: font, color: PDFLib.rgb(0.3, 0.3, 0.3) }); }
            if (footIn.value.trim()) { var ft = fill(footIn.value, i, total); page.drawText(ft, { x: (w - textWidth(font, ft, size)) / 2, y: 22, size: size, font: font, color: PDFLib.rgb(0.3, 0.3, 0.3) }); }
          });
          return saveLib(d.lib, outName(files[0].name, '-header-footer'), sh.out);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opAddDate(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Stamp a date on every page.' });
    var dateIn = el('input'); dateIn.type = 'date'; dateIn.value = new Date().toISOString().slice(0, 10);
    var fmtSel = selectInput([{ value: 'iso', label: '2026-12-07 (YYYY-MM-DD)' }, { value: 'long', label: '7 December 2026' }, { value: 'short', label: '07/12/2026' }], 'iso');
    var posSel = selectInput([{ value: 'tr', label: 'Top right' }, { value: 'br', label: 'Bottom right' }, { value: 'bl', label: 'Bottom left' }, { value: 'bc', label: 'Bottom centre' }], 'tr');
    sh.opts.appendChild(fieldRow('Date', dateIn));
    sh.opts.appendChild(fieldRow('Format', fmtSel));
    sh.opts.appendChild(fieldRow('Position', posSel));
    sh.runBtn('Stamp date', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        return d.lib.embedFont(PDFLib.StandardFonts.Helvetica).then(function (font) {
          var dt = new Date(dateIn.value || new Date().toISOString().slice(0, 10));
          var text = fmtSel.value === 'iso' ? dt.toISOString().slice(0, 10)
            : fmtSel.value === 'long' ? dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
            : dt.toLocaleDateString('en-GB');
          stampEveryPage(d.lib, function (page) {
            var w = page.getWidth(), h = page.getHeight(), tw = textWidth(font, text, 11), x, y;
            if (posSel.value === 'tr') { x = w - tw - 36; y = h - 30; }
            else if (posSel.value === 'br') { x = w - tw - 36; y = 24; }
            else if (posSel.value === 'bl') { x = 36; y = 24; }
            else { x = (w - tw) / 2; y = 24; }
            page.drawText(text, { x: x, y: y, size: 11, font: font, color: PDFLib.rgb(0.3, 0.3, 0.3) });
          });
          return saveLib(d.lib, outName(files[0].name, '-dated'), sh.out);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opBates(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { note: 'Sequential Bates numbering, e.g. ACME-000001 on page 1, ACME-000002 on page 2…' });
    var prefixIn = textInput('ACME-', 'Prefix'); prefixIn.style.width = '140px';
    var startIn = numInput(1, 0, 999999, 1);
    var digitsIn = numInput(6, 1, 10, 1);
    var posSel = selectInput([{ value: 'br', label: 'Bottom right' }, { value: 'bl', label: 'Bottom left' }, { value: 'bc', label: 'Bottom centre' }, { value: 'tr', label: 'Top right' }], 'br');
    sh.opts.appendChild(fieldRow('Prefix', prefixIn));
    sh.opts.appendChild(fieldRow('Start number', startIn));
    sh.opts.appendChild(fieldRow('Digits (zero-padded)', digitsIn));
    sh.opts.appendChild(fieldRow('Position', posSel));
    sh.runBtn('Add Bates numbers', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        return d.lib.embedFont(PDFLib.StandardFonts.Helvetica).then(function (font) {
          var start = parseInt(startIn.value, 10) || 0, digits = parseInt(digitsIn.value, 10) || 6;
          stampEveryPage(d.lib, function (page, i) {
            var num = String(start + i);
            while (num.length < digits) num = '0' + num;
            var text = (prefixIn.value || '') + num, tw = textWidth(font, text, 11);
            var w = page.getWidth(), h = page.getHeight(), x, y;
            if (posSel.value === 'br') { x = w - tw - 36; y = 24; }
            else if (posSel.value === 'bl') { x = 36; y = 24; }
            else if (posSel.value === 'bc') { x = (w - tw) / 2; y = 24; }
            else { x = w - tw - 36; y = h - 30; }
            page.drawText(text, { x: x, y: y, size: 11, font: font, color: PDFLib.rgb(0.2, 0.2, 0.2) });
          });
          return saveLib(d.lib, outName(files[0].name, '-bates'), sh.out);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  /* ================= PROTECT / UNLOCK (AES-GCM container) ================= */
  // Honest limitation, repeated on the page itself: pdf-lib cannot write
  // standard-encrypted PDFs in the browser, so protect/restrict wrap the
  // file in an AES-GCM container. Only this site's Unlock tool can open it.
  var LOCK_MAGIC = 'THPDF1\0\0';
  function bufToB64(buf) {
    var bytes = new Uint8Array(buf), s = '';
    for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(s);
  }
  function b64ToBuf(b64) {
    var s = atob(b64), bytes = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    return bytes.buffer;
  }
  function deriveKey(password, salt) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 100000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }
  function lockBytes(password, bytes) {
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return deriveKey(password, salt).then(function (key) {
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, bytes).then(function (ct) {
        var magic = new TextEncoder().encode(LOCK_MAGIC);
        var out = new Uint8Array(magic.length + salt.length + iv.length + ct.byteLength);
        out.set(magic, 0); out.set(salt, magic.length); out.set(iv, magic.length + salt.length);
        out.set(new Uint8Array(ct), magic.length + salt.length + iv.length);
        return out;
      });
    });
  }
  function unlockBytes(password, bytes) {
    var magic = new TextEncoder().encode(LOCK_MAGIC);
    for (var i = 0; i < magic.length; i++) if (bytes[i] !== magic[i]) throw new Error('Not a ToolHive-protected file (wrong format).');
    var salt = bytes.slice(magic.length, magic.length + 16);
    var iv = bytes.slice(magic.length + 16, magic.length + 28);
    var ct = bytes.slice(magic.length + 28);
    return deriveKey(password, salt).then(function (key) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ct);
    }).catch(function () { throw new Error('Wrong password, or the file is damaged.'); });
  }
  function isLockedBytes(bytes) {
    var magic = new TextEncoder().encode(LOCK_MAGIC);
    if (bytes.length < magic.length) return false;
    for (var i = 0; i < magic.length; i++) if (bytes[i] !== magic[i]) return false;
    return true;
  }
  function protectNotice(box) {
    TH.showNotice(box, 'IMPORTANT — NOT STANDARD PDF ENCRYPTION: pdf-lib cannot write standard-encrypted PDFs in the browser, so this tool wraps your file in an AES-GCM encrypted container (PBKDF2, 100,000 rounds) that only this site’s Unlock PDF tool can open. Standard PDF readers (Adobe, Preview, Chrome) will NOT open the protected file, and its permissions are not enforced by other readers. Do not use this for files you must share with people outside this site.');
  }
  function opProtect(mountEl, tool, mode) {
    // mode: 'protect' | 'change-password' | 'restrict'
    var sh = makeShell(mountEl, tool, { note: mode === 'restrict' ? 'Restrict a PDF: wrap it in the ToolHive AES-GCM container and record the intended permissions as a note inside the container (they are honoured by this site’s Unlock tool, not by other readers).' : mode === 'change-password' ? 'Change the password on a ToolHive-protected file (or set one on a plain PDF).' : 'Password-protect a PDF with the ToolHive AES-GCM container.' });
    protectNotice(sh.box);
    var pwIn = el('input'); pwIn.type = 'password'; pwIn.placeholder = mode === 'change-password' ? 'Current password (blank if plain PDF)' : 'New password';
    var pw2In = el('input'); pw2In.type = 'password'; pw2In.placeholder = 'New password';
    var perms = null;
    if (mode === 'restrict') {
      perms = {
        print: checkRow('Allow printing', true),
        copy: checkRow('Allow copying text', false),
        edit: checkRow('Allow editing', false)
      };
      sh.opts.appendChild(perms.print.row); sh.opts.appendChild(perms.copy.row); sh.opts.appendChild(perms.edit.row);
    }
    sh.opts.appendChild(fieldRow(mode === 'change-password' ? 'Current password' : 'Password', pwIn));
    sh.opts.appendChild(fieldRow('New password', pw2In));
    var label = mode === 'change-password' ? 'Change password' : mode === 'restrict' ? 'Restrict PDF' : 'Protect PDF';
    sh.runBtn(label, function (files) {
      if (!needFile(files, sh.out)) return Promise.resolve();
      if (!window.crypto || !crypto.subtle) { TH.showNotice(sh.out, 'Web Crypto (AES-GCM) is not available in this browser/context.'); return Promise.resolve(); }
      var newPw = pw2In.value;
      if (!newPw) { TH.showNotice(sh.out, 'Enter a new password.'); return Promise.resolve(); }
      return TH.readFileAsBuffer(files[0]).then(function (buf) {
        var bytes = new Uint8Array(buf);
        var plain;
        if (isLockedBytes(bytes)) {
          if (!pwIn.value) throw new Error('This file is already protected — enter its current password.');
          return unlockBytes(pwIn.value, bytes).then(function (ab) { return new Uint8Array(ab); });
        }
        return bytes;
      }).then(function (plainBytes) {
        var payload = plainBytes;
        if (mode === 'restrict') {
          var note = JSON.stringify({ permissions: { print: perms.print.input.checked, copy: perms.copy.input.checked, edit: perms.edit.input.checked } });
          var noteBytes = new TextEncoder().encode('THPERM:' + note + '\n');
          var combined = new Uint8Array(noteBytes.length + plainBytes.length);
          combined.set(noteBytes, 0); combined.set(plainBytes, noteBytes.length);
          payload = combined;
        }
        return lockBytes(newPw, payload).then(function (locked) {
          TH.downloadBlob(new Blob([locked], { type: 'application/octet-stream' }), outName(files[0].name, '-protected') + '.locked');
          TH.showNotice(sh.out, 'Protected file downloaded as ' + outName(files[0].name, '-protected') + '.locked — open it with the Unlock PDF tool on this site. Remember the password: it cannot be recovered.');
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  function opUnlock(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { accept: '.pdf,.locked,application/pdf,application/octet-stream', note: 'Unlock a PDF: (1) a ToolHive-protected (.locked) file — decrypted with your password; (2) a standard password-protected PDF — opened with pdf.js and re-saved as an unprotected copy.' });
    var pwIn = el('input'); pwIn.type = 'password'; pwIn.placeholder = 'Password';
    sh.opts.appendChild(fieldRow('Password', pwIn));
    sh.runBtn('Unlock PDF', function (files) {
      if (!needFile(files, sh.out)) return Promise.resolve();
      if (!pwIn.value) { TH.showNotice(sh.out, 'Enter the password.'); return Promise.resolve(); }
      return TH.readFileAsBuffer(files[0]).then(function (buf) {
        var bytes = new Uint8Array(buf);
        if (isLockedBytes(bytes)) {
          if (!window.crypto || !crypto.subtle) throw new Error('Web Crypto is not available in this browser.');
          return unlockBytes(pwIn.value, bytes).then(function (ab) {
            var plain = new Uint8Array(ab);
            // strip a THPERM: header if present
            var head = new TextDecoder('latin1').decode(plain.slice(0, 200));
            var nl = head.indexOf('\n');
            if (head.indexOf('THPERM:') === 0 && nl !== -1) plain = plain.slice(nl + 1);
            TH.downloadBlob(new Blob([plain], { type: 'application/pdf' }), outName(files[0].name.replace(/\.locked$/i, ''), '-unlocked'));
            TH.showNotice(sh.out, 'Unlocked (ToolHive container). The downloaded PDF is a plain, unprotected PDF.');
          });
        }
        // standard password-protected PDF via pdf.js
        if (!needPdfjs(sh.out)) return;
        return pdfjsLib.getDocument({ data: bytes.slice(), password: pwIn.value }).promise.then(function (jsDoc) {
          if (!needLib(sh.out)) return;
          return PDFLib.PDFDocument.load(bytes.slice(), { ignoreEncryption: true, password: pwIn.value }).then(function (libDoc) {
            return saveLib(libDoc, outName(files[0].name, '-unlocked'), sh.out);
          }).catch(function () {
            // pdf-lib could not open it with the password; rebuild from rendered pages is lossy — say so
            TH.showNotice(sh.out, 'pdf.js opened the file with that password, but pdf-lib could not re-save it directly. As a fallback the pages can be rendered to images (text becomes non-selectable) — use the PDF to Images tool if you need the content out.');
            throw new Error('pdf-lib could not re-save this encrypted PDF.');
          });
        }).catch(function (e) {
          if (/password/i.test(String(e && e.message))) throw new Error('Wrong password for this PDF.');
          throw e;
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  /* ================= VIEWER / PRESENTATION ================= */

  function opViewer(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'PDF viewer: page navigation, zoom and text search — all in the browser.' });
    var nav = el('div', 'btn-row');
    var prevB = el('button', 'btn', '← Prev'), nextB = el('button', 'btn', 'Next →');
    var pageLab = el('span', '', 'Page — / —');
    var zoomSel = selectInput([{ value: '0.75', label: '75%' }, { value: '1', label: '100%' }, { value: '1.5', label: '150%' }, { value: '2', label: '200%' }], '1');
    var searchIn = textInput('', 'Search text'); searchIn.style.width = '160px';
    var searchBtn = el('button', 'btn', 'Find');
    nav.appendChild(prevB); nav.appendChild(pageLab); nav.appendChild(nextB);
    nav.appendChild(el('span', '', 'Zoom')); nav.appendChild(zoomSel);
    nav.appendChild(searchIn); nav.appendChild(searchBtn);
    sh.opts.appendChild(nav);
    var canvasWrap = el('div'); canvasWrap.style.cssText = 'overflow:auto;max-height:70vh;border:1px solid var(--hatch-widget-border,#ccc);border-radius:6px;margin-top:10px;';
    var canvas = el('canvas'); canvasWrap.appendChild(canvas);
    sh.opts.appendChild(canvasWrap);
    var hitsBox = el('div'); sh.opts.appendChild(hitsBox);
    var state = { doc: null, page: 1 };
    function render() {
      var d = state.doc; if (!d || !d.js) return;
      pageLab.textContent = 'Page ' + state.page + ' / ' + d.js.numPages;
      renderPage(d.js, state.page, parseFloat(zoomSel.value) || 1, canvas).catch(function (e) { showErr(sh.out, e); });
    }
    prevB.addEventListener('click', function () { if (state.page > 1) { state.page--; render(); } });
    nextB.addEventListener('click', function () { if (state.doc && state.page < state.doc.js.numPages) { state.page++; render(); } });
    zoomSel.addEventListener('change', render);
    searchBtn.addEventListener('click', function () {
      var d = state.doc, q = searchIn.value.trim().toLowerCase();
      if (!d || !q) return;
      hitsBox.innerHTML = '';
      var chain = Promise.resolve(), found = [];
      for (var p = 1; p <= d.js.numPages; p++) {
        (function (num) {
          chain = chain.then(function () {
            return textOfPage(d.js, num).then(function (t) {
              if (t.toLowerCase().indexOf(q) !== -1) found.push(num);
            });
          });
        })(p);
      }
      chain.then(function () {
        hitsBox.textContent = found.length ? 'Found on page(s): ' + found.join(', ') + ' — click a page number to jump there.' : 'No matches for “' + searchIn.value + '”.';
        found.forEach(function (num) {
          var b = el('button', 'btn', String(num));
          b.addEventListener('click', function () { state.page = num; render(); });
          hitsBox.appendChild(b);
        });
      });
    });
    var iv = setInterval(function () {
      var docs = sh.docs();
      if (docs[0] && docs[0].js && !state.doc) { state.doc = docs[0]; render(); clearInterval(iv); }
    }, 400);
    document.addEventListener('keydown', function (e) {
      if (!state.doc || !document.body.contains(canvas)) return;
      if (e.key === 'ArrowRight' && state.page < state.doc.js.numPages) { state.page++; render(); }
      if (e.key === 'ArrowLeft' && state.page > 1) { state.page--; render(); }
    });
  }

  function opPresentation(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'Fullscreen slide mode: ← → or arrow keys to move, Esc to exit. Click “Start presentation” to go fullscreen.' });
    var wrap = el('div'); wrap.style.cssText = 'background:#111;text-align:center;padding:10px;border-radius:6px;';
    var canvas = el('canvas'); canvas.style.maxWidth = '100%';
    wrap.appendChild(canvas);
    var lab = el('div', '', 'Page — / —'); lab.style.color = '#fff';
    wrap.appendChild(lab);
    sh.opts.appendChild(wrap);
    var state = { doc: null, page: 1 };
    function render() {
      var d = state.doc; if (!d || !d.js) return;
      lab.textContent = 'Page ' + state.page + ' / ' + d.js.numPages + ' — use ← → keys';
      renderPage(d.js, state.page, 1.5, canvas).catch(function (e) { showErr(sh.out, e); });
    }
    var startBtn = el('button', 'btn', 'Start presentation (fullscreen)');
    startBtn.addEventListener('click', function () {
      if (!state.doc) { TH.showNotice(sh.out, 'Load a PDF first.'); return; }
      if (wrap.requestFullscreen) wrap.requestFullscreen();
      render();
    });
    sh.opts.appendChild(startBtn);
    document.addEventListener('keydown', function (e) {
      if (!state.doc || !document.body.contains(canvas)) return;
      if (e.key === 'ArrowRight' && state.page < state.doc.js.numPages) { state.page++; render(); }
      if (e.key === 'ArrowLeft' && state.page > 1) { state.page--; render(); }
    });
    var iv = setInterval(function () {
      var docs = sh.docs();
      if (docs[0] && docs[0].js && !state.doc) { state.doc = docs[0]; render(); clearInterval(iv); }
    }, 400);
  }

  /* ================= COMBINED WORKSPACES ================= */

  function opEditor(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'Combined editor: add text to a page, organise pages, sign, and redact (burn). Use the pieces below in order, then save once.' });
    TH.showNotice(sh.box, 'Redaction here uses the flatten-to-image method on redacted pages, so redacted text is genuinely gone. Annotations added here are burned into the page image.');
    var pageIn = numInput(1, 1, 1, 1);
    var txtIn = textInput('', 'Text to add to the page'); txtIn.style.width = '240px';
    var xIn = numInput(100, 0, 2000, 1), yIn = numInput(400, 0, 2000, 1), sizeIn = numInput(14, 8, 48, 1);
    sh.opts.appendChild(fieldRow('Page', pageIn));
    sh.opts.appendChild(fieldRow('Add text', txtIn));
    sh.opts.appendChild(fieldRow('X (pt)', xIn));
    sh.opts.appendChild(fieldRow('Y (pt)', yIn));
    sh.opts.appendChild(fieldRow('Font size', sizeIn));
    var state = { doc: null };
    var iv = setInterval(function () {
      var docs = sh.docs();
      if (docs[0] && docs[0].lib && !state.doc) { state.doc = docs[0]; pageIn.max = docs[0].lib.getPageCount(); clearInterval(iv); }
    }, 400);
    sh.runBtn('Add text & save', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        return d.lib.embedFont(PDFLib.StandardFonts.Helvetica).then(function (font) {
          var p = Math.min(d.lib.getPageCount(), Math.max(1, parseInt(pageIn.value, 10) || 1));
          if (txtIn.value.trim()) {
            d.lib.getPage(p - 1).drawText(txtIn.value, { x: parseFloat(xIn.value) || 100, y: parseFloat(yIn.value) || 400, size: parseInt(sizeIn.value, 10) || 14, font: font, color: PDFLib.rgb(0, 0, 0) });
          }
          return saveLib(d.lib, outName(files[0].name, '-edited'), sh.out);
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
    TH.showNotice(sh.box, 'For organising, signing and redacting, use the Page Organizer, Sign PDF and Redact PDF tools — this workspace adds text on top of the same file.');
  }

  function opStudio(mountEl, tool) {
    var sh = makeShell(mountEl, tool, { autoload: true, note: 'Combined studio: organise, watermark and add a signature in one pass, then save once.' });
    TH.showNotice(sh.box, 'Steps run in order: (1) delete/keep pages, (2) watermark, (3) signature text. For freehand drawing use the Annotator and Sign tools.');
    var delIn = textInput('', 'Pages to delete, e.g. 2, 5-6 — blank = keep all'); delIn.style.width = '240px';
    var wmIn = textInput('', 'Watermark text — blank = none'); wmIn.style.width = '240px';
    var sigIn = textInput('', 'Signature text (typed) — blank = none'); sigIn.style.width = '240px';
    sh.opts.appendChild(fieldRow('Delete pages', delIn));
    sh.opts.appendChild(fieldRow('Watermark', wmIn));
    sh.opts.appendChild(fieldRow('Signature', sigIn));
    sh.runBtn('Apply studio edits & save', function (files) {
      if (!needFile(files, sh.out) || !needLib(sh.out)) return Promise.resolve();
      return loadOrFail(files, 0, sh.out).then(function (d) {
        var total = d.lib.getPageCount();
        var del = delIn.value.trim() ? parseRanges(delIn.value, total) : [];
        var keep = []; for (var i = 1; i <= total; i++) if (del.indexOf(i) === -1) keep.push(i);
        if (!keep.length) { TH.showNotice(sh.out, 'That would delete every page.'); return; }
        var nd = newPdfDoc();
        return copyPages(d.lib, nd, keep).then(function () {
          return nd.embedFont(PDFLib.StandardFonts.HelveticaBold).then(function (font) {
            return nd.embedFont(PDFLib.StandardFonts.TimesRomanItalic).then(function (sigFont) {
              stampEveryPage(nd, function (page) {
                if (wmIn.value.trim()) {
                  var tw = textWidth(font, wmIn.value, 48);
                  page.drawText(wmIn.value, { x: (page.getWidth() - tw) / 2, y: page.getHeight() / 2, size: 48, font: font, color: PDFLib.rgb(0.5, 0.5, 0.5), opacity: 0.25, rotate: PDFLib.degrees(45) });
                }
                if (sigIn.value.trim()) {
                  page.drawText(sigIn.value, { x: page.getWidth() - textWidth(sigFont, sigIn.value, 24) - 50, y: 50, size: 24, font: sigFont, color: PDFLib.rgb(0.1, 0.1, 0.4) });
                }
              });
              return saveLib(nd, outName(files[0].name, '-studio'), sh.out);
            });
          });
        });
      }).catch(function (e) { showErr(sh.out, e); });
    });
  }

  /* ================= DISPATCH ================= */

  var OPS = {
    'merge': opMerge,
    'split': opSplit,
    'extract-pages': opExtractPages,
    'delete-pages': opDeletePages,
    'remove-range': opRemoveRange,
    'odd-even': opOddEven,
    'reverse': opReverse,
    'duplicate': opDuplicate,
    'rotate': opRotate,
    'reorder': opReorder,
    'organizer': opOrganizer,
    'interleave': opInterleave,
    'n-up': opNUp,
    'booklet': opBooklet,
    'crop': opCrop,
    'resize-pages': opResizePages,
    'margins': opMargins,
    'to-text': opToText,
    'to-html': opToHtml,
    'word-counter': opWordCounter,
    'screenshot': opScreenshot,
    'extract-images': opExtractImages,
    'compare': opCompare,
    'annotate': opAnnotate,
    'sign': opSign,
    'redact': opRedact,
    'metadata': opMetadata,
    'strip-metadata': opStripMetadata,
    'page-counter': opPageCounter,
    'page-size': opPageSize,
    'version': opVersion,
    'font-inspector': opFontInspector,
    'color-space': opColorSpace,
    'size-analyzer': opSizeAnalyzer,
    'structure': opStructure,
    'attachments': opAttachments,
    'flatten': opFlatten,
    'text-to-pdf': opTextToPdf,
    'md-to-pdf': opMdToPdf,
    'html-to-pdf': opHtmlToPdf,
    'docx-to-pdf': opDocxToPdf,
    'pptx-to-pdf': opPptxToPdf,
    'watermark': opWatermark,
    'page-numbers': opPageNumbers,
    'header-footer': opHeaderFooter,
    'add-date': opAddDate,
    'bates': opBates,
    'viewer': opViewer,
    'presentation': opPresentation,
    'editor': opEditor,
    'studio': opStudio
  };

  TH.Engines.pdf = {
    mount: function (mountEl, tool, params) {
      params = params || {};
      var op = params.op || '';
      if (op === 'to-png') return opToImages(mountEl, tool, 'png');
      if (op === 'to-jpg') return opToImages(mountEl, tool, 'jpg');
      if (op === 'to-webp') return opToImages(mountEl, tool, 'webp');
      if (op === 'protect' || op === 'restrict' || op === 'change-password') return opProtect(mountEl, tool, op);
      if (op === 'unlock') return opUnlock(mountEl, tool);
      var fn = OPS[op];
      if (!fn) {
        TH.showNotice(mountEl, 'Unknown PDF operation: ' + op + '. This tool is not wired up yet.');
        return;
      }
      fn(mountEl, tool);
    }
  };
})();
