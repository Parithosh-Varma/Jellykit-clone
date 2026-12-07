/* engines/files.js — FILE engine: inspection, archives, renaming, hashing,
   encryption. Pure client-side. JSZip is loaded on demand from the CDN
   allow-listed in data/ENGINE-API.md; if it is blocked the tool says so. */
(function () {
  'use strict';
  var TH = window.ToolHive;
  TH.Engines = TH.Engines || {};

  /* ---------------- small DOM helpers ---------------- */
  function el(tag, cls, text) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text != null) d.textContent = text;
    return d;
  }
  function outBox(mountEl) { var o = el('div', 'output-box'); mountEl.appendChild(o); return o; }
  function btnRow(mountEl) { var r = el('div', 'btn-row'); mountEl.appendChild(r); return r; }
  function btn(label, fn) {
    var b = el('button', 'btn', label);
    b.type = 'button';
    b.addEventListener('click', function () { try { fn(); } catch (e) { showErr(e); } });
    return b;
  }
  var lastMount = null;
  function showErr(e) { if (lastMount) TH.showError(lastMount, (e && e.message) || String(e)); }
  function fieldRow(mountEl, labelText, input) {
    var r = el('div', 'field-row');
    r.appendChild(el('label', '', labelText));
    r.appendChild(input);
    mountEl.appendChild(r);
    return r;
  }
  function textInput(val, ph) { var i = el('input'); i.type = 'text'; if (val != null) i.value = val; if (ph) i.placeholder = ph; return i; }
  function numInput(val, min, max, step) {
    var i = el('input'); i.type = 'number';
    if (val != null) i.value = val;
    if (min != null) i.min = min; if (max != null) i.max = max; if (step != null) i.step = step;
    return i;
  }
  function selectInput(options, value) {
    var s = el('select');
    options.forEach(function (o) {
      var op = el('option', '', o.label || o);
      op.value = o.value != null ? o.value : o;
      if (String(op.value) === String(value)) op.selected = true;
      s.appendChild(op);
    });
    return s;
  }
  function checkRow(mountEl, labelText, checked) {
    var r = el('div', 'check-row');
    var c = el('input'); c.type = 'checkbox'; c.checked = !!checked;
    r.appendChild(c); r.appendChild(el('span', '', labelText));
    mountEl.appendChild(r);
    return c;
  }
  function fileBox(mountEl, opts) {
    var dz = el('div', 'tool-box', opts.label || 'Drop a file here or click to browse');
    dz.style.cursor = 'pointer'; dz.style.textAlign = 'center';
    var inp = el('input'); inp.type = 'file'; inp.style.display = 'none';
    if (opts.accept) inp.accept = opts.accept;
    if (opts.multiple) inp.multiple = true;
    if (opts.directory) inp.setAttribute('webkitdirectory', '');
    mountEl.appendChild(dz); mountEl.appendChild(inp);
    TH.wireDropzone(dz, inp, function (files) { opts.onFiles(files); });
    return { dz: dz, input: inp };
  }
  function kvTable(rows) {
    var t = el('table'); t.style.width = '100%'; t.style.borderCollapse = 'collapse';
    rows.forEach(function (row) {
      var tr = el('tr');
      var th = el('td', '', row[0]); th.style.fontWeight = 'bold'; th.style.padding = '4px 8px 4px 0'; th.style.verticalAlign = 'top';
      var td = el('td', '', row[1]); td.style.padding = '4px 0'; td.style.wordBreak = 'break-all';
      tr.appendChild(th); tr.appendChild(td); t.appendChild(tr);
    });
    return t;
  }
  function extOf(name) { var i = name.lastIndexOf('.'); return i === -1 ? '' : name.slice(i + 1).toLowerCase(); }
  function baseOf(name) { var i = name.lastIndexOf('.'); return i === -1 ? name : name.slice(0, i); }

  /* ---------------- JSZip (on demand) ---------------- */
  var jszipPromise = null;
  function loadJSZip() {
    if (typeof JSZip !== 'undefined') return Promise.resolve(JSZip);
    if (jszipPromise) return jszipPromise;
    jszipPromise = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
      s.onload = function () {
        if (typeof JSZip !== 'undefined') res(JSZip);
        else rej(new Error('JSZip failed to load from the CDN.'));
      };
      s.onerror = function () { rej(new Error('JSZip CDN is blocked or unreachable — ZIP features need it.')); };
      document.head.appendChild(s);
    });
    return jszipPromise;
  }

  /* ---------------- magic-byte signatures ---------------- */
  var MAGIC = [
    { sig: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], type: 'PNG image', ext: 'png' },
    { sig: [0xFF, 0xD8, 0xFF], type: 'JPEG image', ext: 'jpg' },
    { sig: [0x47, 0x49, 0x46, 0x38, 0x37, 0x61], type: 'GIF image (GIF87a)', ext: 'gif' },
    { sig: [0x47, 0x49, 0x46, 0x38, 0x39, 0x61], type: 'GIF image (GIF89a)', ext: 'gif' },
    { sig: [0x25, 0x50, 0x44, 0x46], type: 'PDF document', ext: 'pdf' },
    { sig: [0x50, 0x4B, 0x03, 0x04], type: 'ZIP archive (also DOCX/XLSX/PPTX/JAR/APK)', ext: 'zip' },
    { sig: [0x50, 0x4B, 0x05, 0x06], type: 'ZIP archive (empty)', ext: 'zip' },
    { sig: [0x50, 0x4B, 0x07, 0x08], type: 'ZIP archive (spanned)', ext: 'zip' },
    { sig: [0x1F, 0x8B], type: 'GZIP archive', ext: 'gz' },
    { sig: [0x52, 0x61, 0x72, 0x21, 0x1A, 0x07, 0x00], type: 'RAR archive', ext: 'rar' },
    { sig: [0x52, 0x61, 0x72, 0x21, 0x1A, 0x07, 0x01, 0x00], type: 'RAR archive (v5)', ext: 'rar' },
    { sig: [0x37, 0x7A, 0xBC, 0xAF, 0x27, 0x1C], type: '7-Zip archive', ext: '7z' },
    { sig: [0x42, 0x5A, 0x68], type: 'BZIP2 archive', ext: 'bz2' },
    { sig: [0xFD, 0x37, 0x7A, 0x58, 0x5A, 0x00], type: 'XZ archive', ext: 'xz' },
    { sig: [0x49, 0x44, 0x33], type: 'MP3 audio (ID3 tag)', ext: 'mp3' },
    { sig: [0xFF, 0xFB], type: 'MP3 audio (MPEG frame)', ext: 'mp3' },
    { sig: [0x52, 0x49, 0x46, 0x46], type: 'WAV audio (RIFF)', ext: 'wav' },
    { sig: [0x66, 0x4C, 0x61, 0x43], type: 'FLAC audio', ext: 'flac' },
    { sig: [0x4F, 0x67, 0x67, 0x53], type: 'Ogg container (Vorbis/Opus)', ext: 'ogg' },
    { sig: [0x1A, 0x45, 0xDF, 0xA3], type: 'WebM / Matroska video', ext: 'webm' },
    { sig: [0x52, 0x49, 0x46, 0x46], type: 'RIFF container (WAV/AVI/WebP)', ext: 'riff' },
    { sig: [0x42, 0x4D], type: 'BMP image', ext: 'bmp' },
    { sig: [0x49, 0x49, 0x2A, 0x00], type: 'TIFF image (little-endian)', ext: 'tif' },
    { sig: [0x4D, 0x4D, 0x00, 0x2A], type: 'TIFF image (big-endian)', ext: 'tif' },
    { sig: [0x00, 0x00, 0x01, 0x00], type: 'ICO icon', ext: 'ico' },
    { sig: [0x4D, 0x5A], type: 'Windows executable (MZ)', ext: 'exe' },
    { sig: [0x7F, 0x45, 0x4C, 0x46], type: 'ELF executable (Linux)', ext: 'elf' },
    { sig: [0x53, 0x51, 0x4C, 0x69, 0x74, 0x65, 0x20, 0x66, 0x6F, 0x72, 0x6D, 0x61, 0x74, 0x20, 0x33, 0x00], type: 'SQLite database', ext: 'sqlite' },
    { sig: [0x25, 0x21, 0x50, 0x53], type: 'PostScript document', ext: 'ps' },
    { sig: [0x7B, 0x5C, 0x72, 0x74, 0x66], type: 'Rich Text Format', ext: 'rtf' },
    { sig: [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1], type: 'MS Office legacy document (DOC/XLS/PPT)', ext: 'doc' },
    { sig: [0xEF, 0xBB, 0xBF], type: 'UTF-8 text (with BOM)', ext: 'txt' }
  ];
  function detectMagic(bytes) {
    for (var i = 0; i < MAGIC.length; i++) {
      var m = MAGIC[i], ok = bytes.length >= m.sig.length;
      for (var j = 0; ok && j < m.sig.length; j++) if (bytes[j] !== m.sig[j]) ok = false;
      if (ok) {
        // RIFF: refine by bytes 8-11
        if (m.type.indexOf('RIFF') === 0 && bytes.length >= 12) {
          var sub = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
          if (sub === 'WEBP') return { type: 'WebP image', ext: 'webp' };
          if (sub === 'WAVE') return { type: 'WAV audio', ext: 'wav' };
          if (sub === 'AVI ') return { type: 'AVI video', ext: 'avi' };
        }
        return { type: m.type, ext: m.ext };
      }
    }
    // MP4 / QuickTime: 'ftyp' at offset 4
    if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
      var brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
      return { type: 'MP4 / QuickTime video (brand ' + brand + ')', ext: 'mp4' };
    }
    // Plain text heuristic
    var printable = 0, n = Math.min(bytes.length, 512);
    for (var k = 0; k < n; k++) {
      var b = bytes[k];
      if ((b >= 0x09 && b <= 0x0D) || (b >= 0x20 && b <= 0x7E)) printable++;
    }
    if (n > 0 && printable / n > 0.95) return { type: 'Plain text (no binary signature)', ext: 'txt' };
    return { type: 'Unknown binary format', ext: '' };
  }
  function hexDump(bytes, start, len) {
    var lines = [], end = Math.min(bytes.length, start + len);
    for (var off = start; off < end; off += 16) {
      var hex = [], asc = [];
      for (var i = 0; i < 16; i++) {
        if (off + i < end) {
          var b = bytes[off + i];
          hex.push((b < 16 ? '0' : '') + b.toString(16));
          asc.push(b >= 0x20 && b <= 0x7E ? String.fromCharCode(b) : '.');
        } else { hex.push('  '); asc.push(' '); }
      }
      lines.push(('00000000' + off.toString(16)).slice(-8) + '  ' + hex.join(' ') + '  |' + asc.join('') + '|');
    }
    return lines.join('\n');
  }
  function bufToHex(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  }
  function hashHex(algo, buf) {
    return crypto.subtle.digest(algo, buf).then(bufToHex);
  }
  function readBuf(file) { return TH.readFileAsBuffer(file).then(function (ab) { return new Uint8Array(ab); }); }

  /* ---------------- .enc container (AES-256-GCM, PBKDF2) ----------------
     Layout: "THENC1" (6) | u16be nameLen | name utf8 | salt 16 | iv 12 | ciphertext+tag */
  var ENC_MAGIC = [0x54, 0x48, 0x45, 0x4E, 0x43, 0x31];
  function deriveKey(password, salt) {
    var pw = new TextEncoder().encode(password);
    return crypto.subtle.importKey('raw', pw, 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return crypto.subtle.deriveKey(
          { name: 'PBKDF2', salt: salt, iterations: 100000, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }
  function encryptBytes(data, name, password) {
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return deriveKey(password, salt).then(function (key) {
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, data);
    }).then(function (ct) {
      var nameBytes = new TextEncoder().encode(name);
      var header = new Uint8Array(6 + 2 + nameBytes.length + 16 + 12);
      header.set(ENC_MAGIC, 0);
      header[6] = (nameBytes.length >> 8) & 0xFF; header[7] = nameBytes.length & 0xFF;
      header.set(nameBytes, 8);
      header.set(salt, 8 + nameBytes.length);
      header.set(iv, 8 + nameBytes.length + 16);
      var out = new Uint8Array(header.length + ct.byteLength);
      out.set(header, 0); out.set(new Uint8Array(ct), header.length);
      return out;
    });
  }
  function decryptBytes(bytes, password) {
    if (bytes.length < 36) throw new Error('File is too small to be a .enc container.');
    for (var i = 0; i < 6; i++) if (bytes[i] !== ENC_MAGIC[i]) throw new Error('Not a ToolHive .enc file (bad magic). It may have been encrypted with another tool.');
    var nameLen = (bytes[6] << 8) | bytes[7];
    if (bytes.length < 8 + nameLen + 28) throw new Error('Corrupt .enc container header.');
    var name = new TextDecoder().decode(bytes.slice(8, 8 + nameLen));
    var salt = bytes.slice(8 + nameLen, 8 + nameLen + 16);
    var iv = bytes.slice(8 + nameLen + 16, 8 + nameLen + 28);
    var ct = bytes.slice(8 + nameLen + 28);
    return deriveKey(password, salt).then(function (key) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ct);
    }).then(function (plain) { return { name: name || 'decrypted.bin', data: new Uint8Array(plain) }; })
      .catch(function () { throw new Error('Decryption failed — wrong password or corrupted file.'); });
  }

  /* ---------------- folder traversal (drop + webkitdirectory) ---------------- */
  function collectFiles(fileList) {
    var out = [];
    for (var i = 0; i < fileList.length; i++) {
      var f = fileList[i];
      f._rel = f.webkitRelativePath || f.name;
      out.push(f);
    }
    return out;
  }
  function walkEntry(entry, out, done) {
    if (entry.isFile) {
      entry.file(function (f) { f._rel = entry.fullPath.replace(/^\//, ''); out.push(f); done(); },
        function () { done(); });
    } else if (entry.isDirectory) {
      var reader = entry.createReader();
      var entries = [];
      (function readBatch() {
        reader.readEntries(function (batch) {
          if (!batch.length) {
            var pending = entries.length;
            if (!pending) { done(); return; }
            entries.forEach(function (e) { walkEntry(e, out, function () { if (--pending === 0) done(); }); });
          } else { entries = entries.concat(batch); readBatch(); }
        }, function () { done(); });
      })();
    } else done();
  }
  function collectDroppedFiles(dataTransfer, cb) {
    var items = dataTransfer.items, entries = [];
    if (items) {
      for (var i = 0; i < items.length; i++) {
        var e = items[i].webkitGetAsEntry && items[i].webkitGetAsEntry();
        if (e) entries.push(e);
      }
    }
    if (!entries.length) { cb(collectFiles(dataTransfer.files)); return; }
    var out = [], pending = entries.length;
    entries.forEach(function (e) { walkEntry(e, out, function () { if (--pending === 0) cb(out); }); });
  }
  function wireFolderDropzone(dz, inp, onFiles) {
    dz.addEventListener('click', function () { inp.click(); });
    dz.addEventListener('dragover', function (e) { e.preventDefault(); dz.classList.add('drag'); });
    dz.addEventListener('dragleave', function () { dz.classList.remove('drag'); });
    dz.addEventListener('drop', function (e) {
      e.preventDefault(); dz.classList.remove('drag');
      if (e.dataTransfer.files.length) collectDroppedFiles(e.dataTransfer, onFiles);
    });
    inp.addEventListener('change', function () {
      if (inp.files.length) onFiles(collectFiles(inp.files));
      inp.value = '';
    });
  }

  /* ---------------- operations ---------------- */
  var OPS = {};

  /* File Inspector: type, magic signature, metadata, hex preview */
  OPS.inspector = function (mountEl) {
    var out = outBox(mountEl);
    fileBox(mountEl, {
      label: 'Drop a file here or click to inspect it',
      onFiles: function (files) {
        var f = files[0];
        TH.recordRecentFile(f.name, 'file-inspector');
        readBuf(f).then(function (bytes) {
          var det = detectMagic(bytes);
          var head = bytes.slice(0, 256);
          var rows = [
            ['Name', f.name],
            ['Size', TH.formatBytes(f.size) + ' (' + f.size.toLocaleString() + ' bytes)'],
            ['Extension', extOf(f.name) || '(none)'],
            ['Browser MIME', f.type || '(unknown)'],
            ['Detected type (magic bytes)', det.type],
            ['Last modified', new Date(f.lastModified).toLocaleString()]
          ];
          if (det.ext && extOf(f.name) && det.ext !== extOf(f.name) && !(det.ext === 'jpg' && extOf(f.name) === 'jpeg')) {
            rows.push(['⚠ Extension mismatch', 'Extension says .' + extOf(f.name) + ' but the content looks like ' + det.type + '. The extension may be wrong or the file renamed.']);
          }
          out.innerHTML = '';
          out.appendChild(kvTable(rows));
          out.appendChild(el('h4', '', 'Hex preview — first 256 bytes'));
          var pre = el('pre', '', hexDump(head, 0, head.length));
          pre.style.fontSize = '12px'; pre.style.overflowX = 'auto';
          out.appendChild(pre);
          var det2 = detectMagic(bytes);
          if (det2.ext === 'txt' || (f.type && f.type.indexOf('text/') === 0)) {
            out.appendChild(el('h4', '', 'Text preview'));
            var tp = el('pre', '', new TextDecoder().decode(bytes.slice(0, 2000)));
            tp.style.whiteSpace = 'pre-wrap'; tp.style.wordBreak = 'break-all';
            out.appendChild(tp);
          }
        }).catch(showErr);
      }
    });
  };

  /* File Type Detector: magic bytes, not the extension */
  OPS['type-detect'] = function (mountEl) {
    var out = outBox(mountEl);
    fileBox(mountEl, {
      label: 'Drop a file here — its real type is read from magic bytes, not the extension',
      onFiles: function (files) {
        var f = files[0];
        readBuf(f).then(function (bytes) {
          var det = detectMagic(bytes.slice(0, 64));
          var ext = extOf(f.name);
          out.innerHTML = '';
          out.appendChild(kvTable([
            ['File', f.name],
            ['Extension claims', ext ? '.' + ext : '(none)'],
            ['Magic bytes say', det.type],
            ['Suggested extension', det.ext ? '.' + det.ext : '(none known)'],
            ['Verdict', (!ext || det.ext === ext || (det.ext === 'jpg' && ext === 'jpeg')) ? 'Extension matches the content.' : 'MISMATCH — the extension does not match the content.']
          ]));
        }).catch(showErr);
      }
    });
    TH.showNotice(mountEl, 'Detection reads the first bytes of the file (its "magic number"), so a renamed .exe pretending to be a .png is caught.');
  };

  /* Hex Viewer: hex + ASCII, search, offset jump */
  OPS['hex-viewer'] = function (mountEl) {
    var out = outBox(mountEl);
    var state = { bytes: null, name: '', offset: 0, query: '' };
    var WIN = 4096;
    var offInput = numInput(0, 0, null, 1);
    var searchInput = textInput('', 'Search text or hex (e.g. "PNG" or "89 50 4E 47")');
    fieldRow(mountEl, 'Offset (decimal)', offInput);
    fieldRow(mountEl, 'Search', searchInput);
    var row = btnRow(mountEl);
    row.appendChild(btn('Go to offset', function () { state.offset = Math.max(0, parseInt(offInput.value, 10) || 0); render(); }));
    row.appendChild(btn('Find', function () { find(); }));
    row.appendChild(btn('Copy hex window', function () {
      if (state.bytes) TH.copyText(hexDump(state.bytes, state.offset, WIN), 'Hex copied');
    }));
    function render() {
      out.innerHTML = '';
      if (!state.bytes) { out.appendChild(el('p', '', 'No file loaded yet.')); return; }
      var pre = el('pre', '', hexDump(state.bytes, state.offset, WIN));
      pre.style.fontSize = '12px'; pre.style.overflowX = 'auto';
      out.appendChild(el('p', '', state.name + ' — ' + TH.formatBytes(state.bytes.length) + ' — showing offset ' + state.offset.toLocaleString() + ' to ' + Math.min(state.bytes.length, state.offset + WIN).toLocaleString()));
      out.appendChild(pre);
    }
    function find() {
      if (!state.bytes) return;
      var q = searchInput.value.trim();
      if (!q) return;
      var needle;
      if (/^[0-9a-fA-F\s]+$/.test(q) && /[0-9a-fA-F]{2}/.test(q.replace(/\s/g, ''))) {
        var hex = q.replace(/\s+/g, '');
        if (hex.length % 2 === 0 && hex.length >= 2) {
          needle = new Uint8Array(hex.length / 2);
          for (var i = 0; i < needle.length; i++) needle[i] = parseInt(hex.substr(i * 2, 2), 16);
        }
      }
      if (!needle) needle = new TextEncoder().encode(q);
      var limit = Math.min(state.bytes.length, 50 * 1024 * 1024);
      for (var i = 0; i + needle.length <= limit; i++) {
        var ok = true;
        for (var j = 0; j < needle.length; j++) if (state.bytes[i + j] !== needle[j]) { ok = false; break; }
        if (ok) {
          state.offset = Math.max(0, i - (i % 16));
          offInput.value = state.offset;
          render();
          TH.toast('Found at offset ' + i.toLocaleString());
          return;
        }
      }
      TH.toast('Not found' + (state.bytes.length > limit ? ' in the first 50 MB' : ''));
    }
    fileBox(mountEl, {
      label: 'Drop a file here to view its hex',
      onFiles: function (files) {
        var f = files[0];
        readBuf(f).then(function (bytes) {
          state.bytes = bytes; state.name = f.name; state.offset = 0; offInput.value = 0;
          render();
        }).catch(showErr);
      }
    });
    render();
  };

  /* Hash / checksum: SHA-1/256/384/512 via WebCrypto + verify */
  OPS.hash = function (mountEl) {
    var out = outBox(mountEl);
    var state = { file: null, hashes: {} };
    var c1 = checkRow(mountEl, 'SHA-1', true);
    var c256 = checkRow(mountEl, 'SHA-256', true);
    var c384 = checkRow(mountEl, 'SHA-384', false);
    var c512 = checkRow(mountEl, 'SHA-512', false);
    var verifyInput = textInput('', 'Paste a hash to verify against');
    fieldRow(mountEl, 'Verify hash', verifyInput);
    fileBox(mountEl, {
      label: 'Drop a file here to hash it',
      onFiles: function (files) {
        state.file = files[0];
        compute();
      }
    });
    function compute() {
      if (!state.file) return;
      var f = state.file;
      TH.readFileAsBuffer(f).then(function (ab) {
        var algos = [];
        if (c1.checked) algos.push('SHA-1');
        if (c256.checked) algos.push('SHA-256');
        if (c384.checked) algos.push('SHA-384');
        if (c512.checked) algos.push('SHA-512');
        if (!algos.length) algos = ['SHA-256'];
        return Promise.all(algos.map(function (a) { return hashHex(a, ab).then(function (h) { return [a, h]; }); }));
      }).then(function (pairs) {
        state.hashes = {};
        pairs.forEach(function (p) { state.hashes[p[0]] = p[1]; });
        out.innerHTML = '';
        out.appendChild(el('p', '', f.name + ' — ' + TH.formatBytes(f.size)));
        pairs.forEach(function (p) {
          var r = el('div', 'field-row');
          r.appendChild(el('label', '', p[0]));
          var code = el('code', '', p[1]); code.style.wordBreak = 'break-all'; code.style.flex = '1';
          r.appendChild(code);
          var cb = btn('Copy', function () { TH.copyText(p[1], p[0] + ' copied'); });
          r.appendChild(cb);
          out.appendChild(r);
        });
        var v = verifyInput.value.trim().toLowerCase();
        if (v) {
          var match = pairs.some(function (p) { return p[1] === v; });
          var msg = el('p', '', match ? '✓ Hash matches ' + f.name : '✗ No computed hash matches the pasted value.');
          msg.style.fontWeight = 'bold';
          out.appendChild(msg);
        }
      }).catch(showErr);
    }
    var row = btnRow(mountEl);
    row.appendChild(btn('Compute / verify', compute));
  };

  /* ZIP Extractor: list entries, extract selected */
  OPS['zip-extract'] = function (mountEl) {
    var out = outBox(mountEl);
    var zip = null, zipName = '';
    fileBox(mountEl, {
      accept: '.zip,application/zip',
      label: 'Drop a ZIP file here to list its contents',
      onFiles: function (files) {
        loadJSZip().then(function (JZ) {
          return TH.readFileAsBuffer(files[0]).then(function (ab) { return JZ.loadAsync(ab); });
        }).then(function (z) {
          zip = z; zipName = files[0].name;
          renderList();
        }).catch(showErr);
      }
    });
    function renderList() {
      out.innerHTML = '';
      var entries = [];
      zip.forEach(function (path, entry) { if (!entry.dir) entries.push(entry); });
      out.appendChild(el('p', '', zipName + ' — ' + entries.length + ' file(s)'));
      if (!entries.length) { out.appendChild(el('p', '', 'Archive is empty.')); return; }
      var checks = [];
      entries.forEach(function (entry) {
        var r = el('div', 'check-row');
        var c = el('input'); c.type = 'checkbox'; c.checked = true;
        r.appendChild(c);
        r.appendChild(el('span', '', entry.name + ' — ' + TH.formatBytes(entry._data ? entry._data.uncompressedSize : 0)));
        checks.push({ entry: entry, box: c });
        out.appendChild(r);
      });
      var row = btnRow(mountEl);
      row.appendChild(btn('Extract selected', function () {
        var sel = checks.filter(function (x) { return x.box.checked; }).map(function (x) { return x.entry; });
        if (!sel.length) { TH.toast('Select at least one file'); return; }
        var chain = Promise.resolve();
        sel.forEach(function (entry) {
          chain = chain.then(function () {
            return entry.async('blob').then(function (blob) {
              var name = entry.name.split('/').pop();
              TH.downloadBlob(blob, name);
            });
          });
        });
        chain.then(function () { TH.toast('Extracted ' + sel.length + ' file(s)'); }).catch(showErr);
      }));
      row.appendChild(btn('Extract all as ZIP', function () {
        loadJSZip().then(function (JZ) {
          var outZip = new JZ();
          var chain = Promise.resolve();
          entries.forEach(function (entry) {
            chain = chain.then(function () { return entry.async('blob').then(function (b) { outZip.file(entry.name, b); }); });
          });
          return chain.then(function () { return outZip.generateAsync({ type: 'blob' }); });
        }).then(function (blob) { TH.downloadBlob(blob, zipName.replace(/\.zip$/i, '') + '-extracted.zip'); })
          .catch(showErr);
      }));
    }
  };

  /* ZIP Creator: bundle files/folders into a ZIP download */
  OPS['zip-create'] = function (mountEl) {
    var out = outBox(mountEl);
    var files = [];
    var zipName = textInput('archive.zip', 'Output ZIP name');
    fieldRow(mountEl, 'ZIP name', zipName);
    var dz = el('div', 'tool-box', 'Drop files or a folder here, or click to add files');
    dz.style.cursor = 'pointer'; dz.style.textAlign = 'center';
    var inp = el('input'); inp.type = 'file'; inp.style.display = 'none'; inp.multiple = true;
    var dirInp = el('input'); dirInp.type = 'file'; dirInp.style.display = 'none'; dirInp.setAttribute('webkitdirectory', '');
    mountEl.appendChild(dz); mountEl.appendChild(inp); mountEl.appendChild(dirInp);
    wireFolderDropzone(dz, dirInp, addFiles);
    dz.addEventListener('click', function () { inp.click(); });
    inp.addEventListener('change', function () { if (inp.files.length) addFiles(collectFiles(inp.files)); inp.value = ''; });
    var row = btnRow(mountEl);
    row.appendChild(btn('Add folder…', function () { dirInp.click(); }));
    row.appendChild(btn('Clear list', function () { files = []; render(); }));
    row.appendChild(btn('Create ZIP & download', function () {
      if (!files.length) { TH.toast('Add some files first'); return; }
      loadJSZip().then(function (JZ) {
        var z = new JZ();
        files.forEach(function (f) { z.file(f._rel || f.name, f); });
        return z.generateAsync({ type: 'blob' });
      }).then(function (blob) {
        var name = (zipName.value.trim() || 'archive.zip');
        if (!/\.zip$/i.test(name)) name += '.zip';
        TH.downloadBlob(blob, name);
        TH.toast('ZIP created — ' + files.length + ' file(s)');
      }).catch(showErr);
    }));
    function addFiles(list) { files = files.concat(list); render(); }
    function render() {
      out.innerHTML = '';
      var total = files.reduce(function (s, f) { return s + f.size; }, 0);
      out.appendChild(el('p', '', files.length + ' file(s) — ' + TH.formatBytes(total)));
      files.slice(0, 200).forEach(function (f) {
        out.appendChild(el('div', '', (f._rel || f.name) + ' — ' + TH.formatBytes(f.size)));
      });
      if (files.length > 200) out.appendChild(el('p', '', '…and ' + (files.length - 200) + ' more'));
    }
    render();
  };

  /* Archive Browser: list ZIP contents without extracting */
  OPS['archive-browser'] = function (mountEl) {
    var out = outBox(mountEl);
    fileBox(mountEl, {
      accept: '.zip,application/zip',
      label: 'Drop a ZIP here to browse its contents (nothing is extracted)',
      onFiles: function (files) {
        loadJSZip().then(function (JZ) {
          return TH.readFileAsBuffer(files[0]).then(function (ab) { return JZ.loadAsync(ab); });
        }).then(function (zip) {
          var entries = [];
          zip.forEach(function (path, entry) { entries.push(entry); });
          out.innerHTML = '';
          out.appendChild(el('p', '', files[0].name + ' — ' + entries.length + ' entries'));
          entries.forEach(function (entry) {
            var r = el('div', 'field-row');
            var label = el('span', '', (entry.dir ? '📁 ' : '📄 ') + entry.name);
            label.style.flex = '1'; label.style.wordBreak = 'break-all';
            r.appendChild(label);
            if (!entry.dir) {
              var sz = entry._data ? entry._data.uncompressedSize : 0;
              var cz = entry._data ? entry._data.compressedSize : 0;
              r.appendChild(el('span', '', TH.formatBytes(sz) + (sz ? ' (' + Math.round(cz / sz * 100) + '% of original)' : '')));
              r.appendChild(btn('Extract', function () {
                entry.async('blob').then(function (b) { TH.downloadBlob(b, entry.name.split('/').pop()); }).catch(showErr);
              }));
            }
            out.appendChild(r);
          });
        }).catch(showErr);
      }
    });
    TH.showNotice(mountEl, 'Only ZIP archives are supported in the browser — RAR/7z need a desktop tool.');
  };

  /* Size Analyzer: folder input, size by file type */
  OPS['size-analyzer'] = function (mountEl) {
    var out = outBox(mountEl);
    var dz = el('div', 'tool-box', 'Drop a folder here or click to choose one');
    dz.style.cursor = 'pointer'; dz.style.textAlign = 'center';
    var inp = el('input'); inp.type = 'file'; inp.style.display = 'none'; inp.setAttribute('webkitdirectory', '');
    mountEl.appendChild(dz); mountEl.appendChild(inp);
    wireFolderDropzone(dz, inp, analyze);
    function analyze(files) {
      var byType = {}, total = 0, largest = [];
      files.forEach(function (f) {
        var ext = extOf(f.name) || '(no extension)';
        byType[ext] = byType[ext] || { count: 0, bytes: 0 };
        byType[ext].count++; byType[ext].bytes += f.size;
        total += f.size; largest.push(f);
      });
      largest.sort(function (a, b) { return b.size - a.size; });
      out.innerHTML = '';
      out.appendChild(el('p', '', files.length.toLocaleString() + ' file(s) — ' + TH.formatBytes(total) + ' total'));
      var rows = Object.keys(byType).map(function (k) { return { ext: k, count: byType[k].count, bytes: byType[k].bytes }; });
      rows.sort(function (a, b) { return b.bytes - a.bytes; });
      rows.forEach(function (r) {
        var pct = total ? Math.round(r.bytes / total * 100) : 0;
        var line = el('div', 'field-row');
        line.appendChild(el('span', '', '.' + r.ext + ' — ' + r.count + ' file(s) — ' + TH.formatBytes(r.bytes) + ' (' + pct + '%)'));
        var bar = el('div'); bar.style.flex = '1'; bar.style.height = '10px'; bar.style.background = 'var(--hatch-widget-surface-muted, #eee)';
        var fill = el('div'); fill.style.width = pct + '%'; fill.style.height = '100%'; fill.style.background = 'var(--hatch-widget-accent, #4a90d9)';
        bar.appendChild(fill); line.appendChild(bar);
        out.appendChild(line);
      });
      out.appendChild(el('h4', '', 'Largest files'));
      largest.slice(0, 10).forEach(function (f) {
        out.appendChild(el('div', '', (f._rel || f.name) + ' — ' + TH.formatBytes(f.size)));
      });
    }
  };

  /* Folder Overview: counts by type across a dropped folder */
  OPS['folder-overview'] = function (mountEl) {
    var out = outBox(mountEl);
    var dz = el('div', 'tool-box', 'Drop a folder here or click to choose one');
    dz.style.cursor = 'pointer'; dz.style.textAlign = 'center';
    var inp = el('input'); inp.type = 'file'; inp.style.display = 'none'; inp.setAttribute('webkitdirectory', '');
    mountEl.appendChild(dz); mountEl.appendChild(inp);
    wireFolderDropzone(dz, inp, function (files) {
      var byType = {}, total = 0, folders = {};
      files.forEach(function (f) {
        var ext = extOf(f.name) || '(no extension)';
        byType[ext] = (byType[ext] || 0) + 1;
        total += f.size;
        var parts = (f._rel || f.name).split('/');
        if (parts.length > 1) folders[parts[0]] = (folders[parts[0]] || 0) + 1;
      });
      out.innerHTML = '';
      out.appendChild(el('p', '', files.length.toLocaleString() + ' file(s) — ' + TH.formatBytes(total)));
      var types = Object.keys(byType).sort(function (a, b) { return byType[b] - byType[a]; });
      out.appendChild(el('h4', '', 'Files by type'));
      types.forEach(function (t) { out.appendChild(el('div', '', '.' + t + ': ' + byType[t])); });
      var topFolders = Object.keys(folders).sort(function (a, b) { return folders[b] - folders[a]; });
      if (topFolders.length) {
        out.appendChild(el('h4', '', 'Top-level folders'));
        topFolders.slice(0, 20).forEach(function (d) { out.appendChild(el('div', '', d + '/: ' + folders[d] + ' file(s)')); });
      }
    });
  };

  /* Batch Rename: pattern with {n} {name} {ext}, preview, download as ZIP */
  OPS['batch-rename'] = function (mountEl) {
    var out = outBox(mountEl);
    var files = [];
    var pattern = textInput('{n}_{name}.{ext}', 'e.g. photo_{n}.{ext}');
    fieldRow(mountEl, 'Pattern ({n}, {name}, {ext})', pattern);
    var startAt = numInput(1, 0, null, 1);
    fieldRow(mountEl, 'Start numbering at', startAt);
    var pad = numInput(3, 1, 6, 1);
    fieldRow(mountEl, 'Number padding (digits)', pad);
    var row = btnRow(mountEl);
    row.appendChild(btn('Preview', render));
    row.appendChild(btn('Download renamed as ZIP', downloadZip));
    fileBox(mountEl, {
      multiple: true,
      label: 'Drop files here to rename them',
      onFiles: function (list) { files = files.concat(collectFiles(list)); render(); }
    });
    function renamed(f, i) {
      var n = String((parseInt(startAt.value, 10) || 0) + i);
      while (n.length < (parseInt(pad.value, 10) || 1)) n = '0' + n;
      return (pattern.value || '{name}.{ext}')
        .replace(/\{n\}/g, n)
        .replace(/\{name\}/g, baseOf(f.name))
        .replace(/\{ext\}/g, extOf(f.name));
    }
    function render() {
      out.innerHTML = '';
      if (!files.length) { out.appendChild(el('p', '', 'No files yet.')); return; }
      files.forEach(function (f, i) {
        out.appendChild(el('div', '', f.name + '  →  ' + renamed(f, i)));
      });
    }
    function downloadZip() {
      if (!files.length) { TH.toast('Add files first'); return; }
      loadJSZip().then(function (JZ) {
        var z = new JZ();
        files.forEach(function (f, i) { z.file(renamed(f, i), f); });
        return z.generateAsync({ type: 'blob' });
      }).then(function (blob) { TH.downloadBlob(blob, 'renamed-files.zip'); })
        .catch(showErr);
    }
    render();
  };

  /* Duplicate Finder: SHA-256 via WebCrypto, group identical files */
  OPS['dup-finder'] = function (mountEl) {
    var out = outBox(mountEl);
    var status = el('p', '', 'Drop files or a folder to find duplicates.');
    mountEl.appendChild(status);
    var dz = el('div', 'tool-box', 'Drop files / a folder here or click to browse');
    dz.style.cursor = 'pointer'; dz.style.textAlign = 'center';
    var inp = el('input'); inp.type = 'file'; inp.style.display = 'none'; inp.multiple = true; inp.setAttribute('webkitdirectory', '');
    mountEl.appendChild(dz); mountEl.appendChild(inp);
    wireFolderDropzone(dz, inp, findDups);
    function findDups(files) {
      status.textContent = 'Hashing ' + files.length + ' file(s) with SHA-256…';
      out.innerHTML = '';
      var groups = {};
      var chain = Promise.resolve();
      files.forEach(function (f) {
        chain = chain.then(function () {
          return TH.readFileAsBuffer(f).then(function (ab) { return hashHex('SHA-256', ab); })
            .then(function (h) {
              groups[h] = groups[h] || [];
              groups[h].push(f);
            });
        });
      });
      chain.then(function () {
        var dups = Object.keys(groups).filter(function (h) { return groups[h].length > 1; });
        status.textContent = files.length + ' file(s) checked — ' + dups.length + ' duplicate group(s).';
        var wasted = 0;
        dups.forEach(function (h) {
          var g = groups[h];
          wasted += g[0].size * (g.length - 1);
          out.appendChild(el('h4', '', 'SHA-256 ' + h.slice(0, 16) + '… — ' + g.length + ' copies, ' + TH.formatBytes(g[0].size) + ' each'));
          g.forEach(function (f) { out.appendChild(el('div', '', (f._rel || f.name) + ' — ' + TH.formatBytes(f.size))); });
        });
        if (!dups.length) out.appendChild(el('p', '', 'No duplicates found.'));
        else out.appendChild(el('p', '', 'Keeping one copy of each group would free ' + TH.formatBytes(wasted) + '.'));
      }).catch(showErr);
    }
  };

  /* File Compare: byte-for-byte equality via hash + size */
  OPS['file-compare'] = function (mountEl) {
    var out = outBox(mountEl);
    var a = null, b = null;
    fileBox(mountEl, { label: 'Drop the FIRST file here', onFiles: function (fs) { a = fs[0]; render(); } });
    fileBox(mountEl, { label: 'Drop the SECOND file here', onFiles: function (fs) { b = fs[0]; render(); } });
    var row = btnRow(mountEl);
    row.appendChild(btn('Compare', compare));
    function render() {
      out.innerHTML = '';
      if (a) out.appendChild(el('div', '', 'A: ' + a.name + ' — ' + TH.formatBytes(a.size)));
      if (b) out.appendChild(el('div', '', 'B: ' + b.name + ' — ' + TH.formatBytes(b.size)));
    }
    function compare() {
      if (!a || !b) { TH.toast('Pick two files first'); return; }
      out.innerHTML = '';
      if (a.size !== b.size) {
        out.appendChild(el('p', '', '✗ Files differ — sizes are different (' + TH.formatBytes(a.size) + ' vs ' + TH.formatBytes(b.size) + ').'));
        return;
      }
      Promise.all([TH.readFileAsBuffer(a), TH.readFileAsBuffer(b)]).then(function (abs) {
        return Promise.all([hashHex('SHA-256', abs[0]), hashHex('SHA-256', abs[1])]).then(function (hs) {
          if (hs[0] === hs[1]) {
            out.appendChild(el('p', '', '✓ Files are identical (same size, same SHA-256: ' + hs[0].slice(0, 16) + '…).'));
          } else {
            var x = new Uint8Array(abs[0]), y = new Uint8Array(abs[1]), first = -1;
            for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) { first = i; break; }
            out.appendChild(el('p', '', '✗ Files differ — same size (' + TH.formatBytes(a.size) + ') but different content. First differing byte at offset ' + first.toLocaleString() + ' (0x' + first.toString(16) + ').'));
          }
        });
      }).catch(showErr);
    }
  };

  /* Encrypt File: AES-256-GCM, PBKDF2, .enc container (interoperates with Decrypt File) */
  OPS.encrypt = function (mountEl) {
    var out = outBox(mountEl);
    var file = null;
    var pw = el('input'); pw.type = 'password'; pw.placeholder = 'Password (keep it safe — there is no recovery)';
    fieldRow(mountEl, 'Password', pw);
    var pw2 = el('input'); pw2.type = 'password'; pw2.placeholder = 'Repeat password';
    fieldRow(mountEl, 'Confirm password', pw2);
    fileBox(mountEl, {
      label: 'Drop a file here to encrypt it',
      onFiles: function (fs) { file = fs[0]; out.innerHTML = ''; out.appendChild(el('p', '', 'Ready: ' + file.name + ' — ' + TH.formatBytes(file.size))); }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Encrypt & download .enc', function () {
      if (!file) { TH.toast('Pick a file first'); return; }
      if (!pw.value) { TH.toast('Enter a password'); return; }
      if (pw.value !== pw2.value) { TH.toast('Passwords do not match'); return; }
      TH.readFileAsBuffer(file).then(function (ab) { return encryptBytes(new Uint8Array(ab), file.name, pw.value); })
        .then(function (enc) {
          TH.downloadBlob(new Blob([enc], { type: 'application/octet-stream' }), file.name + '.enc');
          TH.toast('Encrypted — open it with the Decrypt File tool and the same password.');
        }).catch(showErr);
    }));
    TH.showNotice(mountEl, 'AES-256-GCM with a PBKDF2 key (100,000 rounds, SHA-256). The .enc file stores the original name, salt and IV — Decrypt File reads the same format. Everything runs in your browser; nothing is uploaded.');
  };

  /* Decrypt File: reads the .enc container written by Encrypt File */
  OPS.decrypt = function (mountEl) {
    var out = outBox(mountEl);
    var file = null;
    var pw = el('input'); pw.type = 'password'; pw.placeholder = 'Password used to encrypt';
    fieldRow(mountEl, 'Password', pw);
    fileBox(mountEl, {
      accept: '.enc',
      label: 'Drop a .enc file here to decrypt it',
      onFiles: function (fs) { file = fs[0]; out.innerHTML = ''; out.appendChild(el('p', '', 'Ready: ' + file.name)); }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Decrypt & download', function () {
      if (!file) { TH.toast('Pick a .enc file first'); return; }
      if (!pw.value) { TH.toast('Enter the password'); return; }
      readBuf(file).then(function (bytes) { return decryptBytes(bytes, pw.value); })
        .then(function (res) {
          TH.downloadBlob(new Blob([res.data], { type: 'application/octet-stream' }), res.name);
          out.innerHTML = '';
          out.appendChild(el('p', '', '✓ Decrypted to ' + res.name + ' (' + TH.formatBytes(res.data.length) + ').'));
        }).catch(showErr);
    }));
    TH.showNotice(mountEl, 'Reads the ToolHive .enc format (AES-256-GCM, PBKDF2). Files encrypted by other tools cannot be opened here.');
  };

  /* Batch Image Process: resize/convert/compress many images to a ZIP (canvas pipeline) */
  OPS['batch-image-process'] = function (mountEl) {
    var out = outBox(mountEl);
    var files = [];
    var maxW = numInput(1920, 1, 8000, 1);
    fieldRow(mountEl, 'Max width (px)', maxW);
    var maxH = numInput(1920, 1, 8000, 1);
    fieldRow(mountEl, 'Max height (px)', maxH);
    var fmt = selectInput([{ value: 'image/jpeg', label: 'JPEG' }, { value: 'image/png', label: 'PNG' }, { value: 'image/webp', label: 'WebP' }], 'image/jpeg');
    fieldRow(mountEl, 'Output format', fmt);
    var qual = numInput(0.85, 0.1, 1, 0.05);
    fieldRow(mountEl, 'Quality (JPEG/WebP, 0.1–1)', qual);
    fileBox(mountEl, {
      accept: 'image/*', multiple: true,
      label: 'Drop images here to process them',
      onFiles: function (list) { files = files.concat(collectFiles(list)); render(); }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Process & download ZIP', processAll));
    function render() {
      out.innerHTML = '';
      out.appendChild(el('p', '', files.length + ' image(s) queued.'));
      files.forEach(function (f) { out.appendChild(el('div', '', f.name + ' — ' + TH.formatBytes(f.size))); });
    }
    function processAll() {
      if (!files.length) { TH.toast('Add images first'); return; }
      loadJSZip().then(function (JZ) {
        var z = new JZ();
        var chain = Promise.resolve();
        var ext = fmt.value === 'image/png' ? 'png' : fmt.value === 'image/webp' ? 'webp' : 'jpg';
        files.forEach(function (f) {
          chain = chain.then(function () {
            return TH.loadImageFile(f).then(function (res) {
              var img = res.img;
              var scale = Math.min(1, (parseInt(maxW.value, 10) || img.width) / img.width, (parseInt(maxH.value, 10) || img.height) / img.height);
              var w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
              var c = document.createElement('canvas'); c.width = w; c.height = h;
              c.getContext('2d').drawImage(img, 0, 0, w, h);
              return TH.canvasToBlob(c, fmt.value, parseFloat(qual.value) || 0.85);
            }).then(function (blob) {
              z.file(baseOf(f.name) + '.' + ext, blob);
            });
          });
        });
        return chain.then(function () { return z.generateAsync({ type: 'blob' }); });
      }).then(function (blob) { TH.downloadBlob(blob, 'processed-images.zip'); TH.toast('Done — ' + files.length + ' image(s) processed.'); })
        .catch(showErr);
    }
    render();
  };

  /* Contact Sheet: images into a captioned grid image */
  OPS['contact-sheet'] = function (mountEl) {
    var out = outBox(mountEl);
    var files = [];
    var cols = numInput(4, 1, 10, 1);
    fieldRow(mountEl, 'Columns', cols);
    var cell = numInput(320, 80, 1200, 10);
    fieldRow(mountEl, 'Cell width (px)', cell);
    var captions = checkRow(mountEl, 'Show file-name captions', true);
    fileBox(mountEl, {
      accept: 'image/*', multiple: true,
      label: 'Drop images here to build a contact sheet',
      onFiles: function (list) { files = files.concat(collectFiles(list)); render(); }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Build contact sheet', build));
    function render() { out.innerHTML = ''; out.appendChild(el('p', '', files.length + ' image(s) queued.')); }
    function build() {
      if (!files.length) { TH.toast('Add images first'); return; }
      var nCols = Math.max(1, parseInt(cols.value, 10) || 4);
      var cw = Math.max(80, parseInt(cell.value, 10) || 320);
      var capH = captions.checked ? 22 : 0;
      var rows = Math.ceil(files.length / nCols);
      var canvas = document.createElement('canvas');
      canvas.width = nCols * cw;
      canvas.height = rows * (cw + capH);
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#222'; ctx.font = '13px sans-serif';
      var chain = Promise.resolve();
      files.forEach(function (f, i) {
        chain = chain.then(function () {
          return TH.loadImageFile(f).then(function (res) {
            var img = res.img;
            var col = i % nCols, r = Math.floor(i / nCols);
            var x = col * cw, y = r * (cw + capH);
            var scale = Math.min(cw / img.width, cw / img.height);
            var w = img.width * scale, h = img.height * scale;
            ctx.drawImage(img, x + (cw - w) / 2, y + (cw - h) / 2, w, h);
            if (captions.checked) {
              var label = f.name.length > 34 ? f.name.slice(0, 31) + '…' : f.name;
              ctx.fillText(label, x + 6, y + cw + 16);
            }
          });
        });
      });
      chain.then(function () {
        out.innerHTML = '';
        canvas.style.maxWidth = '100%';
        out.appendChild(canvas);
        var r2 = btnRow(mountEl);
        r2.appendChild(btn('Download PNG', function () {
          TH.canvasToBlob(canvas, 'image/png').then(function (b) { TH.downloadBlob(b, 'contact-sheet.png'); }).catch(showErr);
        }));
      }).catch(showErr);
    }
    render();
  };

  /* ---------------- dispatcher ---------------- */
  TH.Engines.file = {
    mount: function (mountEl, tool, params) {
      lastMount = mountEl;
      var op = (params && params.op) || 'inspector';
      var fn = OPS[op];
      if (!fn) {
        TH.showNotice(mountEl, 'Unknown file operation: ' + op);
        return;
      }
      try { fn(mountEl, tool, params); } catch (e) { showErr(e); }
    }
  };
})();
