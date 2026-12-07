/* engines/media.js — MEDIA engine: audio/video inspection, editing, conversion,
   recording and tone generation. Pure client-side (Web Audio, canvas,
   MediaRecorder). CDN helpers (gif.js, gifuct-js, SoundTouchJS, JSZip) are
   loaded on demand from the allow-listed URLs and the page says so if blocked. */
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
  var lastMount = null;
  function showErr(e) { if (lastMount) TH.showError(lastMount, (e && e.message) || String(e)); }
  function btn(label, fn) {
    var b = el('button', 'btn', label);
    b.type = 'button';
    b.addEventListener('click', function () { try { var r = fn(); if (r && r.catch) r.catch(showErr); } catch (e) { showErr(e); } });
    return b;
  }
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
  function fmtTime(s) {
    if (s == null || isNaN(s)) return '—';
    var m = Math.floor(s / 60), sec = (s % 60);
    return m + ':' + (sec < 10 ? '0' : '') + sec.toFixed(2);
  }

  /* ---------------- dynamic script loading (allow-listed CDNs only) ---------------- */
  var scriptCache = {};
  function loadScript(src) {
    if (scriptCache[src]) return scriptCache[src];
    scriptCache[src] = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { res(true); };
      s.onerror = function () { rej(new Error('CDN blocked or unreachable: ' + src)); };
      document.head.appendChild(s);
    });
    return scriptCache[src];
  }
  var JSZIP_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
  function loadJSZip() {
    if (typeof JSZip !== 'undefined') return Promise.resolve(JSZip);
    return loadScript(JSZIP_URL).then(function () {
      if (typeof JSZip === 'undefined') throw new Error('JSZip failed to load.');
      return JSZip;
    });
  }
  var GIFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.js';
  var GIFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.worker.js';
  function loadGifJS() {
    if (typeof GIF !== 'undefined') return Promise.resolve(GIF);
    return loadScript(GIFJS_URL).then(function () {
      if (typeof GIF === 'undefined') throw new Error('gif.js failed to load.');
      return GIF;
    });
  }
  var GIFUCT_URL = 'https://cdn.jsdelivr.net/npm/gifuct-js@2.1.2/dist/gifuct-js.min.js';
  function loadGifuct() {
    if (typeof parseGIF !== 'undefined' && typeof decompressFrames !== 'undefined') return Promise.resolve(true);
    return loadScript(GIFUCT_URL).then(function () {
      if (typeof parseGIF === 'undefined') throw new Error('gifuct-js failed to load.');
      return true;
    });
  }
  var SOUNDTOUCH_URL = 'https://cdn.jsdelivr.net/npm/soundtouchjs@0.1.2/dist/soundtouch.min.js';
  function loadSoundTouch() {
    if (typeof SoundTouch !== 'undefined' && typeof SimpleFilter !== 'undefined') return Promise.resolve(true);
    return loadScript(SOUNDTOUCH_URL).then(function () {
      if (typeof SoundTouch === 'undefined') throw new Error('SoundTouchJS failed to load.');
      return true;
    });
  }

  /* ---------------- audio core ---------------- */
  var actx = null;
  function audioCtx() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function decodeFile(file) {
    return TH.readFileAsBuffer(file).then(function (ab) {
      return audioCtx().decodeAudioData(ab);
    });
  }
  function makeBuffer(channels, length, sampleRate) {
    return audioCtx().createBuffer(channels, length, sampleRate);
  }
  function cloneBuffer(buf, start, end) {
    start = start || 0; end = end == null ? buf.length : end;
    var out = makeBuffer(buf.numberOfChannels, Math.max(1, end - start), buf.sampleRate);
    for (var c = 0; c < buf.numberOfChannels; c++) {
      out.getChannelData(c).set(buf.getChannelData(c).subarray(start, end));
    }
    return out;
  }
  /* Manual WAV writer: 16/24/32-bit PCM, interleaved. */
  function encodeWAV(buffer, bits) {
    bits = bits || 16;
    var nCh = buffer.numberOfChannels, sr = buffer.sampleRate, len = buffer.length;
    var bytesPer = bits / 8;
    var dataSize = len * nCh * bytesPer;
    var ab = new ArrayBuffer(44 + dataSize);
    var v = new DataView(ab);
    function wstr(off, s) { for (var i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); }
    wstr(0, 'RIFF'); v.setUint32(4, 36 + dataSize, true); wstr(8, 'WAVE');
    wstr(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, nCh, true); v.setUint32(24, sr, true);
    v.setUint32(28, sr * nCh * bytesPer, true); v.setUint16(32, nCh * bytesPer, true);
    v.setUint16(34, bits, true);
    wstr(36, 'data'); v.setUint32(40, dataSize, true);
    var off = 44;
    var chans = [];
    for (var c = 0; c < nCh; c++) chans.push(buffer.getChannelData(c));
    for (var i = 0; i < len; i++) {
      for (var ch = 0; ch < nCh; ch++) {
        var s = Math.max(-1, Math.min(1, chans[ch][i]));
        if (bits === 16) { v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true); off += 2; }
        else if (bits === 24) {
          var val = Math.round(s * 0x7FFFFF);
          v.setUint8(off, val & 0xFF); v.setUint8(off + 1, (val >> 8) & 0xFF); v.setUint8(off + 2, (val >> 16) & 0xFF);
          off += 3;
        } else { v.setInt32(off, s < 0 ? s * 0x80000000 : s * 0x7FFFFFFF, true); off += 4; }
      }
    }
    return new Blob([ab], { type: 'audio/wav' });
  }
  function downloadWav(buffer, name, bits) {
    TH.downloadBlob(encodeWAV(buffer, bits || 16), name);
  }
  function resampleBuffer(buffer, targetRate) {
    if (buffer.sampleRate === targetRate) return Promise.resolve(buffer);
    var offline = new OfflineAudioContext(buffer.numberOfChannels, Math.ceil(buffer.duration * targetRate), targetRate);
    var src = offline.createBufferSource();
    src.buffer = buffer; src.connect(offline.destination); src.start();
    return offline.startRendering();
  }
  function playBuffer(buffer) {
    var ctx = audioCtx();
    var src = ctx.createBufferSource();
    src.buffer = buffer; src.connect(ctx.destination); src.start();
    return src;
  }
  function drawWaveform(canvas, buffer, color) {
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = color || '#4a90d9';
    var data = buffer.getChannelData(0);
    var step = Math.max(1, Math.floor(data.length / w));
    for (var x = 0; x < w; x++) {
      var min = 1, max = -1;
      for (var i = x * step; i < Math.min(data.length, (x + 1) * step); i += Math.max(1, Math.floor(step / 8))) {
        if (data[i] < min) min = data[i];
        if (data[i] > max) max = data[i];
      }
      var y1 = (1 - max) * h / 2, y2 = (1 - min) * h / 2;
      ctx.fillRect(x, y1, 1, Math.max(1, y2 - y1));
    }
  }
  function waveformCanvas(buffer, w, h) {
    var c = document.createElement('canvas');
    c.width = w || 900; c.height = h || 180;
    drawWaveform(c, buffer);
    c.style.maxWidth = '100%';
    return c;
  }
  /* Render a buffer through an OfflineAudioContext graph builder. */
  function renderOffline(buffer, build, outRate) {
    var rate = outRate || buffer.sampleRate;
    var len = Math.ceil(buffer.duration * rate);
    var offline = new OfflineAudioContext(buffer.numberOfChannels, Math.max(1, len), rate);
    var src = offline.createBufferSource();
    src.buffer = buffer;
    var tail = build(offline, src);
    if (tail) tail.connect(offline.destination); else src.connect(offline.destination);
    src.start();
    return offline.startRendering();
  }
  /* SoundTouch render (pitch-preserving tempo / pitch shift). Returns a buffer. */
  function soundTouchRender(buffer, tempo, pitchSemitones) {
    return loadSoundTouch().then(function () {
      var st = new SoundTouch();
      st.tempo = tempo || 1;
      st.pitch = pitchSemitones || 0;
      var source = new WebAudioBufferSource(buffer);
      var filter = new SimpleFilter(source, st);
      var nCh = buffer.numberOfChannels;
      var outCh = [];
      for (var c = 0; c < nCh; c++) outCh.push([]);
      var tmp = new Float32Array(4096 * nCh);
      var got;
      do {
        got = filter.extract(tmp, 4096);
        for (var i = 0; i < got * nCh; i++) outCh[i % nCh].push(tmp[i]);
      } while (got > 0);
      var total = outCh[0].length;
      var out = makeBuffer(nCh, Math.max(1, total), buffer.sampleRate);
      for (var ch = 0; ch < nCh; ch++) out.getChannelData(ch).set(outCh[ch]);
      return out;
    });
  }
  function peakOf(buffer) {
    var peak = 0;
    for (var c = 0; c < buffer.numberOfChannels; c++) {
      var d = buffer.getChannelData(c);
      for (var i = 0; i < d.length; i++) { var a = Math.abs(d[i]); if (a > peak) peak = a; }
    }
    return peak;
  }

  /* ---------------- video core ---------------- */
  function loadVideo(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file);
      var v = document.createElement('video');
      v.preload = 'auto'; v.muted = true; v.playsInline = true;
      v.onloadedmetadata = function () { res({ video: v, url: url }); };
      v.onerror = function () { rej(new Error('Could not load this video file.')); };
      v.src = url;
    });
  }
  function seekTo(video, t) {
    return new Promise(function (res) {
      function done() { video.removeEventListener('seeked', done); res(); }
      video.addEventListener('seeked', done);
      video.currentTime = Math.min(Math.max(0, t), (video.duration || 0) - 0.01);
    });
  }
  function captureFrame(video, w, h) {
    var c = document.createElement('canvas');
    c.width = w || video.videoWidth; c.height = h || video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
    return c;
  }
  function pickMime(want) {
    var cands = want ? [want] : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
    if (!window.MediaRecorder) return '';
    for (var i = 0; i < cands.length; i++) {
      try { if (MediaRecorder.isTypeSupported(cands[i])) return cands[i]; } catch (e) {}
    }
    return '';
  }
  /* Re-encode a video by drawing frames to a canvas and recording its stream.
     opts: {width,height,draw(ctx,video),start,end,bitrate,mimeType,audio,
            speed,onProgress} — runs in real time. */
  function reencodeVideo(video, opts) {
    return new Promise(function (resolve, reject) {
      if (!window.MediaRecorder) { reject(new Error('MediaRecorder is not supported in this browser.')); return; }
      var canvas = document.createElement('canvas');
      canvas.width = opts.width; canvas.height = opts.height;
      var ctx = canvas.getContext('2d');
      var stream = canvas.captureStream(30);
      var actx2 = null;
      if (opts.audio !== false) {
        try {
          actx2 = new (window.AudioContext || window.webkitAudioContext)();
          var src = actx2.createMediaElementSource(video);
          var dest = actx2.createMediaStreamDestination();
          src.connect(dest); src.connect(actx2.destination);
          dest.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
        } catch (e) { /* fall back to video-only */ }
      }
      var mime = pickMime(opts.mimeType);
      var recOpts = { videoBitsPerSecond: opts.bitrate || 5000000 };
      if (mime) recOpts.mimeType = mime;
      var rec;
      try { rec = new MediaRecorder(stream, recOpts); } catch (e) { reject(e); return; }
      var chunks = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = function () {
        if (actx2) actx2.close().catch(function () {});
        resolve({ blob: new Blob(chunks, { type: rec.mimeType || 'video/webm' }), mimeType: rec.mimeType || 'video/webm' });
      };
      rec.onerror = function () { reject(new Error('Recording failed.')); };
      var start = opts.start || 0, end = (opts.end != null ? opts.end : video.duration);
      var stopped = false;
      function finish() {
        if (stopped) return; stopped = true;
        try { video.pause(); } catch (e) {}
        try { if (rec.state !== 'inactive') rec.stop(); } catch (e) {}
      }
      function frame() {
        if (stopped) return;
        if (video.ended || video.currentTime >= end - 0.03) { finish(); return; }
        try { opts.draw(ctx, video); } catch (e) { finish(); reject(e); return; }
        if (opts.onProgress) opts.onProgress(video.currentTime, end);
        requestAnimationFrame(frame);
      }
      function onSeeked() {
        video.removeEventListener('seeked', onSeeked);
        if (opts.speed) video.playbackRate = opts.speed;
        var p = video.play();
        if (p && p.catch) p.catch(function () {});
        rec.start(250);
        frame();
      }
      video.addEventListener('seeked', onSeeked);
      video.currentTime = start;
      setTimeout(function () { if (!stopped && rec.state === 'inactive') { /* seek may have failed; still try */ } }, 5000);
    });
  }
  function videoDownloadName(fileName, mimeType, suffix) {
    var base = fileName.replace(/\.[^.]+$/, '');
    var ext = (mimeType && mimeType.indexOf('mp4') !== -1) ? 'mp4' : 'webm';
    return base + (suffix || '-processed') + '.' + ext;
  }

  /* ---------------- audio operations ---------------- */
  var OPS = {};

  OPS['audio-inspector'] = function (mountEl) {
    var out = outBox(mountEl);
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop an audio file here to inspect it',
      onFiles: function (files) {
        var f = files[0];
        Promise.all([decodeFile(f), TH.readFileAsBuffer(f)]).then(function (res) {
          var buf = res[0], ab = res[1];
          var bytes = new Uint8Array(ab);
          var tags = parseID3(bytes);
          var rows = [
            ['File', f.name],
            ['Size', TH.formatBytes(f.size)],
            ['Container / MIME', f.type || '(unknown)'],
            ['Duration', fmtTime(buf.duration) + ' (' + buf.duration.toFixed(2) + ' s)'],
            ['Sample rate', buf.sampleRate.toLocaleString() + ' Hz'],
            ['Channels', buf.numberOfChannels + (buf.numberOfChannels === 1 ? ' (mono)' : buf.numberOfChannels === 2 ? ' (stereo)' : '')],
            ['Samples', buf.length.toLocaleString()],
            ['Peak level', (20 * Math.log10(Math.max(peakOf(buf), 1e-9))).toFixed(1) + ' dBFS']
          ];
          if (tags.title) rows.push(['Title', tags.title]);
          if (tags.artist) rows.push(['Artist', tags.artist]);
          if (tags.album) rows.push(['Album', tags.album]);
          out.innerHTML = '';
          out.appendChild(kvTable(rows));
          out.appendChild(el('h4', '', 'Waveform'));
          out.appendChild(waveformCanvas(buf));
          var note = el('p', '', 'Note: only tags the browser can read are shown — ID3v2 text frames (title/artist/album) when present; most formats expose no tags to the Web Audio decoder.');
          out.appendChild(note);
        }).catch(showErr);
      }
    });
  };
  function parseID3(bytes) {
    var tags = {};
    try {
      if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return tags;
      var size = ((bytes[6] & 0x7F) << 21) | ((bytes[7] & 0x7F) << 14) | ((bytes[8] & 0x7F) << 7) | (bytes[9] & 0x7F);
      var pos = 10, end = Math.min(bytes.length, 10 + size);
      while (pos + 10 <= end) {
        var id = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
        var fsize = (bytes[pos + 4] << 24) | (bytes[pos + 5] << 16) | (bytes[pos + 6] << 8) | bytes[pos + 7];
        if (fsize <= 0 || pos + 10 + fsize > end) break;
        if (id === 'TIT2' || id === 'TPE1' || id === 'TALB') {
          var enc = bytes[pos + 10], raw = bytes.slice(pos + 11, pos + 10 + fsize);
          var text;
          if (enc === 1 || enc === 2) text = new TextDecoder('utf-16').decode(raw);
          else text = new TextDecoder().decode(raw);
          text = text.replace(/\0/g, '').trim();
          if (id === 'TIT2') tags.title = text;
          if (id === 'TPE1') tags.artist = text;
          if (id === 'TALB') tags.album = text;
        }
        pos += 10 + fsize;
      }
    } catch (e) {}
    return tags;
  }

  OPS.waveform = function (mountEl) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop an audio file here to draw its waveform',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) {
          buf = b;
          out.innerHTML = '';
          out.appendChild(el('p', '', name + ' — ' + fmtTime(buf.duration)));
          out.appendChild(waveformCanvas(buf));
          var r = btnRow(mountEl);
          r.appendChild(btn('Download waveform PNG', function () {
            var c = waveformCanvas(buf);
            TH.canvasToBlob(c, 'image/png').then(function (blob) { TH.downloadBlob(blob, name.replace(/\.[^.]+$/, '') + '-waveform.png'); }).catch(showErr);
          }));
        }).catch(showErr);
      }
    });
  };

  function audioTrimUI(mountEl, op) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    var startIn = numInput(0, 0, null, 0.1);
    fieldRow(mountEl, 'Start (seconds)', startIn);
    var endIn = numInput('', 0, null, 0.1);
    fieldRow(mountEl, 'End (seconds, blank = end of file)', endIn);
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop an audio file here',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) {
          buf = b;
          endIn.value = b.duration.toFixed(2);
          out.innerHTML = '';
          out.appendChild(el('p', '', name + ' — duration ' + fmtTime(buf.duration)));
          out.appendChild(waveformCanvas(buf));
        }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Preview selection', function () {
      if (!buf) { TH.toast('Load an audio file first'); return; }
      var s = Math.max(0, parseFloat(startIn.value) || 0);
      var e = Math.min(buf.duration, parseFloat(endIn.value) || buf.duration);
      if (e <= s) { TH.toast('End must be after start'); return; }
      playBuffer(cloneBuffer(buf, Math.floor(s * buf.sampleRate), Math.floor(e * buf.sampleRate)));
    }));
    row.appendChild(btn('Trim & download WAV', function () {
      if (!buf) { TH.toast('Load an audio file first'); return; }
      var s = Math.max(0, parseFloat(startIn.value) || 0);
      var e = Math.min(buf.duration, parseFloat(endIn.value) || buf.duration);
      if (e <= s) { TH.toast('End must be after start'); return; }
      var slice = cloneBuffer(buf, Math.floor(s * buf.sampleRate), Math.floor(e * buf.sampleRate));
      downloadWav(slice, name.replace(/\.[^.]+$/, '') + '-trimmed.wav');
    }));
  }
  OPS['audio-trim'] = audioTrimUI;

  OPS.volume = function (mountEl) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    var gainDb = numInput(0, -60, 60, 1);
    fieldRow(mountEl, 'Gain (dB, negative = quieter)', gainDb);
    var fadeIn = numInput(0, 0, 30, 0.1);
    fieldRow(mountEl, 'Fade in (seconds)', fadeIn);
    var fadeOut = numInput(0, 0, 30, 0.1);
    fieldRow(mountEl, 'Fade out (seconds)', fadeOut);
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop an audio file here',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) { buf = b; out.innerHTML = ''; out.appendChild(el('p', '', name + ' — ' + fmtTime(b.duration))); }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Apply & download WAV', function () {
      if (!buf) { TH.toast('Load an audio file first'); return; }
      var gain = Math.pow(10, (parseFloat(gainDb.value) || 0) / 20);
      var fi = Math.min(buf.duration, parseFloat(fadeIn.value) || 0);
      var fo = Math.min(buf.duration, parseFloat(fadeOut.value) || 0);
      var outBuf = cloneBuffer(buf);
      for (var c = 0; c < outBuf.numberOfChannels; c++) {
        var d = outBuf.getChannelData(c);
        for (var i = 0; i < d.length; i++) {
          var g = gain;
          var t = i / outBuf.sampleRate;
          if (fi > 0 && t < fi) g *= t / fi;
          if (fo > 0 && t > outBuf.duration - fo) g *= Math.max(0, (outBuf.duration - t) / fo);
          d[i] *= g;
        }
      }
      downloadWav(outBuf, name.replace(/\.[^.]+$/, '') + '-volume.wav');
    }));
  };

  OPS.fade = function (mountEl) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    var fadeIn = numInput(2, 0, 60, 0.1);
    fieldRow(mountEl, 'Fade in (seconds)', fadeIn);
    var fadeOut = numInput(2, 0, 60, 0.1);
    fieldRow(mountEl, 'Fade out (seconds)', fadeOut);
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop an audio file here',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) { buf = b; out.innerHTML = ''; out.appendChild(el('p', '', name + ' — ' + fmtTime(b.duration))); }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Apply fades & download WAV', function () {
      if (!buf) { TH.toast('Load an audio file first'); return; }
      var fi = Math.min(buf.duration, parseFloat(fadeIn.value) || 0);
      var fo = Math.min(buf.duration, parseFloat(fadeOut.value) || 0);
      var outBuf = cloneBuffer(buf);
      for (var c = 0; c < outBuf.numberOfChannels; c++) {
        var d = outBuf.getChannelData(c);
        for (var i = 0; i < d.length; i++) {
          var t = i / outBuf.sampleRate, g = 1;
          if (fi > 0 && t < fi) g *= t / fi;
          if (fo > 0 && t > outBuf.duration - fo) g *= Math.max(0, (outBuf.duration - t) / fo);
          d[i] *= g;
        }
      }
      downloadWav(outBuf, name.replace(/\.[^.]+$/, '') + '-faded.wav');
    }));
  };

  OPS.normalize = function (mountEl) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    var target = numInput(-1, -30, 0, 0.5);
    fieldRow(mountEl, 'Target peak (dBFS, e.g. -1)', target);
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop an audio file here',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) {
          buf = b;
          out.innerHTML = '';
          out.appendChild(el('p', '', name + ' — current peak ' + (20 * Math.log10(Math.max(peakOf(b), 1e-9))).toFixed(1) + ' dBFS'));
        }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Normalize & download WAV', function () {
      if (!buf) { TH.toast('Load an audio file first'); return; }
      var peak = peakOf(buf);
      if (peak < 1e-9) { TH.toast('File is silent — nothing to normalize'); return; }
      var targetLin = Math.pow(10, (parseFloat(target.value) || -1) / 20);
      var scale = targetLin / peak;
      var outBuf = cloneBuffer(buf);
      for (var c = 0; c < outBuf.numberOfChannels; c++) {
        var d = outBuf.getChannelData(c);
        for (var i = 0; i < d.length; i++) d[i] *= scale;
      }
      downloadWav(outBuf, name.replace(/\.[^.]+$/, '') + '-normalized.wav');
      TH.toast('Peak normalized to ' + (parseFloat(target.value) || -1) + ' dBFS');
    }));
  };

  OPS['reverse-audio'] = function (mountEl) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop an audio file here to reverse it',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) { buf = b; out.innerHTML = ''; out.appendChild(el('p', '', name + ' — ' + fmtTime(b.duration))); }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Preview reversed', function () { if (buf) playBuffer(reversed(buf)); }));
    row.appendChild(btn('Reverse & download WAV', function () {
      if (!buf) { TH.toast('Load an audio file first'); return; }
      downloadWav(reversed(buf), name.replace(/\.[^.]+$/, '') + '-reversed.wav');
    }));
    function reversed(b) {
      var outBuf = makeBuffer(b.numberOfChannels, b.length, b.sampleRate);
      for (var c = 0; c < b.numberOfChannels; c++) {
        var src = b.getChannelData(c), dst = outBuf.getChannelData(c);
        for (var i = 0; i < src.length; i++) dst[i] = src[src.length - 1 - i];
      }
      return outBuf;
    }
  };

  OPS['remove-silence'] = function (mountEl) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    var thresh = numInput(-40, -80, 0, 1);
    fieldRow(mountEl, 'Silence threshold (dBFS)', thresh);
    var minSil = numInput(0.5, 0.05, 5, 0.05);
    fieldRow(mountEl, 'Minimum silence to remove (seconds)', minSil);
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop an audio file here',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) { buf = b; out.innerHTML = ''; out.appendChild(el('p', '', name + ' — ' + fmtTime(b.duration))); }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Remove silence & download WAV', function () {
      if (!buf) { TH.toast('Load an audio file first'); return; }
      var amp = Math.pow(10, (parseFloat(thresh.value) || -40) / 20);
      var minLen = Math.floor((parseFloat(minSil.value) || 0.5) * buf.sampleRate);
      var mono = buf.getChannelData(0);
      var regions = [], inSound = false, start = 0;
      for (var i = 0; i < mono.length; i++) {
        var loud = Math.abs(mono[i]) > amp;
        if (loud && !inSound) { inSound = true; start = i; }
        else if (!loud && inSound) {
          // look ahead: is this silence longer than minLen?
          var j = i;
          while (j < mono.length && Math.abs(mono[j]) <= amp) j++;
          if (j - i >= minLen) { regions.push([start, i]); inSound = false; i = j - 1; }
        }
      }
      if (inSound) regions.push([start, mono.length]);
      if (!regions.length) { TH.toast('Whole file is below the threshold — nothing kept'); return; }
      var total = regions.reduce(function (s, r) { return s + (r[1] - r[0]); }, 0);
      var outBuf = makeBuffer(buf.numberOfChannels, total, buf.sampleRate);
      var pos = 0;
      regions.forEach(function (r) {
        for (var c = 0; c < buf.numberOfChannels; c++) {
          outBuf.getChannelData(c).set(buf.getChannelData(c).subarray(r[0], r[1]), pos);
        }
        pos += r[1] - r[0];
      });
      out.innerHTML = '';
      out.appendChild(el('p', '', 'Removed silence: ' + fmtTime(buf.duration) + ' → ' + fmtTime(outBuf.duration) + ' (' + regions.length + ' kept segment(s)).'));
      downloadWav(outBuf, name.replace(/\.[^.]+$/, '') + '-trimmed-silence.wav');
    }));
  };

  OPS['stereo-mono'] = function (mountEl) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    var mode = selectInput([
      { value: 'to-mono', label: 'Stereo → mono (mix)' },
      { value: 'to-stereo', label: 'Mono → stereo (duplicate)' },
      { value: 'swap', label: 'Swap left / right' },
      { value: 'left', label: 'Extract left channel' },
      { value: 'right', label: 'Extract right channel' }
    ], 'to-mono');
    fieldRow(mountEl, 'Conversion', mode);
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop an audio file here',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) { buf = b; out.innerHTML = ''; out.appendChild(el('p', '', name + ' — ' + b.numberOfChannels + ' channel(s)')); }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Convert & download WAV', function () {
      if (!buf) { TH.toast('Load an audio file first'); return; }
      var m = mode.value, outBuf;
      if (m === 'to-mono') {
        outBuf = makeBuffer(1, buf.length, buf.sampleRate);
        var dst = outBuf.getChannelData(0);
        for (var i = 0; i < buf.length; i++) {
          var s = 0;
          for (var c = 0; c < buf.numberOfChannels; c++) s += buf.getChannelData(c)[i];
          dst[i] = s / buf.numberOfChannels;
        }
      } else if (m === 'to-stereo') {
        outBuf = makeBuffer(2, buf.length, buf.sampleRate);
        var src0 = buf.getChannelData(0);
        outBuf.getChannelData(0).set(src0); outBuf.getChannelData(1).set(src0);
      } else if (m === 'swap') {
        if (buf.numberOfChannels < 2) { TH.toast('File is not stereo'); return; }
        outBuf = cloneBuffer(buf);
        var l = buf.getChannelData(0), r = buf.getChannelData(1);
        outBuf.getChannelData(0).set(r); outBuf.getChannelData(1).set(l);
      } else {
        if (buf.numberOfChannels < 2) { TH.toast('File is not stereo'); return; }
        outBuf = makeBuffer(1, buf.length, buf.sampleRate);
        outBuf.getChannelData(0).set(buf.getChannelData(m === 'left' ? 0 : 1));
      }
      downloadWav(outBuf, name.replace(/\.[^.]+$/, '') + '-' + m + '.wav');
    }));
  };

  OPS['audio-to-wav'] = function (mountEl) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    var bits = selectInput([{ value: '16', label: '16-bit' }, { value: '24', label: '24-bit' }, { value: '32', label: '32-bit' }], '16');
    fieldRow(mountEl, 'Bit depth', bits);
    var rate = selectInput([
      { value: '0', label: 'Keep original sample rate' },
      { value: '8000', label: '8000 Hz' }, { value: '16000', label: '16000 Hz' },
      { value: '22050', label: '22050 Hz' }, { value: '44100', label: '44100 Hz' },
      { value: '48000', label: '48000 Hz' }
    ], '0');
    fieldRow(mountEl, 'Sample rate', rate);
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop any audio or video file here — its audio is decoded to WAV',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) {
          buf = b;
          out.innerHTML = '';
          out.appendChild(el('p', '', name + ' — ' + fmtTime(b.duration) + ', ' + b.sampleRate + ' Hz, ' + b.numberOfChannels + ' ch'));
        }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Convert & download WAV', function () {
      if (!buf) { TH.toast('Load a file first'); return; }
      var targetRate = parseInt(rate.value, 10) || buf.sampleRate;
      resampleBuffer(buf, targetRate).then(function (rb) {
        downloadWav(rb, name.replace(/\.[^.]+$/, '') + '.wav', parseInt(bits.value, 10));
      }).catch(showErr);
    }));
    TH.showNotice(mountEl, 'Decodes whatever the browser can play (MP3, OGG, WebM, MP4 audio, WAV…) and writes uncompressed PCM WAV. Formats the browser cannot decode cannot be converted here.');
  };

  OPS['audio-joiner'] = function (mountEl) {
    var out = outBox(mountEl);
    var bufs = [];
    var gap = numInput(0, 0, 10, 0.1);
    fieldRow(mountEl, 'Gap between clips (seconds)', gap);
    var xfade = numInput(0, 0, 5, 0.1);
    fieldRow(mountEl, 'Crossfade (seconds, 0 = none)', xfade);
    fileBox(mountEl, {
      accept: 'audio/*', multiple: true,
      label: 'Drop audio files here (they join in the order added)',
      onFiles: function (list) {
        var chain = Promise.resolve();
        Array.prototype.forEach.call(list, function (f) {
          chain = chain.then(function () {
            return decodeFile(f).then(function (b) { bufs.push({ name: f.name, buf: b }); render(); });
          });
        });
        chain.catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Clear list', function () { bufs = []; render(); }));
    row.appendChild(btn('Join & download WAV', join));
    function render() {
      out.innerHTML = '';
      bufs.forEach(function (x, i) { out.appendChild(el('div', '', (i + 1) + '. ' + x.name + ' — ' + fmtTime(x.buf.duration))); });
      if (!bufs.length) out.appendChild(el('p', '', 'No clips yet.'));
    }
    function join() {
      if (bufs.length < 2) { TH.toast('Add at least two clips'); return; }
      var rate = bufs[0].buf.sampleRate, nCh = Math.max.apply(null, bufs.map(function (x) { return x.buf.numberOfChannels; }));
      var gapLen = Math.floor((parseFloat(gap.value) || 0) * rate);
      var xfLen = Math.floor((parseFloat(xfade.value) || 0) * rate);
      var total = 0;
      bufs.forEach(function (x, i) {
        total += x.buf.length;
        if (i < bufs.length - 1) total += gapLen;
      });
      var outBuf = makeBuffer(nCh, total, rate);
      var pos = 0;
      bufs.forEach(function (x, i) {
        var b = x.buf;
        for (var c = 0; c < nCh; c++) {
          var src = b.getChannelData(Math.min(c, b.numberOfChannels - 1));
          var dst = outBuf.getChannelData(c);
          for (var j = 0; j < b.length; j++) {
            var v = src[j];
            if (xfLen > 0 && i > 0 && j < xfLen) {
              // crossfade with the tail of the previous clip
              var prev = dst[pos + j];
              var t = j / xfLen;
              v = prev * (1 - t) + v * t;
            }
            dst[pos + j] = v;
          }
        }
        pos += b.length + (i < bufs.length - 1 ? gapLen : 0);
        if (xfLen > 0 && i < bufs.length - 1) pos -= xfLen; // overlap next clip over the fade
      });
      downloadWav(outBuf, 'joined-audio.wav');
    }
    render();
  };

  OPS['audio-speed'] = function (mountEl) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    var speed = numInput(1.5, 0.25, 4, 0.05);
    fieldRow(mountEl, 'Speed (0.25×–4×, pitch changes with speed)', speed);
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop an audio file here',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) { buf = b; out.innerHTML = ''; out.appendChild(el('p', '', name + ' — ' + fmtTime(b.duration))); }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Change speed & download WAV', function () {
      if (!buf) { TH.toast('Load an audio file first'); return; }
      var rate = parseFloat(speed.value) || 1;
      renderOffline(buf, function (offline, src) { src.playbackRate.value = rate; return null; })
        .then(function (rb) { downloadWav(rb, name.replace(/\.[^.]+$/, '') + '-' + rate + 'x.wav'); })
        .catch(showErr);
    }));
    TH.showNotice(mountEl, 'This is a plain speed change: pitch rises when faster and drops when slower (like a tape). For pitch-preserving tempo, use Change Tempo (Keep Pitch).');
  };

  OPS.tempo = function (mountEl) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    var tempo = numInput(1.25, 0.5, 2, 0.05);
    fieldRow(mountEl, 'Tempo (0.5×–2×, pitch is preserved)', tempo);
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop an audio file here',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) { buf = b; out.innerHTML = ''; out.appendChild(el('p', '', name + ' — ' + fmtTime(b.duration))); }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Change tempo & download WAV', function () {
      if (!buf) { TH.toast('Load an audio file first'); return; }
      var t = parseFloat(tempo.value) || 1;
      soundTouchRender(buf, t, 0).then(function (rb) {
        downloadWav(rb, name.replace(/\.[^.]+$/, '') + '-tempo-' + t + 'x.wav');
      }).catch(function (e) {
        TH.showNotice(mountEl, 'Pitch-preserving tempo needs SoundTouchJS (CDN: jsdelivr soundtouchjs@0.1.2). It could not be loaded — ' + e.message + ' Check your connection / ad-blocker and try again.');
      });
    }));
    TH.showNotice(mountEl, 'Uses SoundTouchJS from a CDN to stretch time without changing pitch. If the CDN is blocked, this tool cannot run — it will say so rather than silently changing pitch.');
  };

  OPS.pitch = function (mountEl) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    var semi = numInput(2, -12, 12, 1);
    fieldRow(mountEl, 'Pitch shift (semitones, -12 to +12)', semi);
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop an audio file here',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) { buf = b; out.innerHTML = ''; out.appendChild(el('p', '', name + ' — ' + fmtTime(b.duration))); }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Shift pitch & download WAV', function () {
      if (!buf) { TH.toast('Load an audio file first'); return; }
      var s = parseFloat(semi.value) || 0;
      soundTouchRender(buf, 1, s).then(function (rb) {
        downloadWav(rb, name.replace(/\.[^.]+$/, '') + '-pitch-' + (s >= 0 ? '+' : '') + s + '.wav');
      }).catch(function (e) {
        TH.showNotice(mountEl, 'True pitch shifting (same duration, changed pitch) needs SoundTouchJS (CDN: jsdelivr soundtouchjs@0.1.2). It could not be loaded — ' + e.message + ' A plain playbackRate change would also change the duration, so no substitute is applied.');
      });
    }));
  };

  OPS.spectrogram = function (mountEl) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    fileBox(mountEl, {
      accept: 'audio/*,video/*',
      label: 'Drop an audio file here to see its spectrogram',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) {
          buf = b;
          out.innerHTML = '';
          out.appendChild(el('p', '', name + ' — ' + fmtTime(b.duration)));
          var c = buildSpectrogram(b);
          c.style.maxWidth = '100%';
          out.appendChild(c);
          var pitch = dominantPitch(b);
          out.appendChild(el('p', '', pitch ? 'Dominant pitch (middle of file): ~' + pitch.freq.toFixed(1) + ' Hz (' + pitch.note + ')' : 'Dominant pitch: could not be detected.'));
          var r = btnRow(mountEl);
          r.appendChild(btn('Download spectrogram PNG', function () {
            TH.canvasToBlob(c, 'image/png').then(function (blob) { TH.downloadBlob(blob, name.replace(/\.[^.]+$/, '') + '-spectrogram.png'); }).catch(showErr);
          }));
        }).catch(showErr);
      }
    });
    function buildSpectrogram(b) {
      var data = b.getChannelData(0);
      var N = 2048, hop = 512;
      var frames = Math.floor((data.length - N) / hop);
      var W = Math.min(900, Math.max(1, frames)), H = 256;
      var canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      var img = ctx.createImageData(W, H);
      var win = [];
      for (var i = 0; i < N; i++) win.push(0.5 * (1 - Math.cos(2 * Math.PI * i / (N - 1))));
      for (var x = 0; x < W; x++) {
        var fi = Math.floor(x / W * frames);
        var re = new Float64Array(N), im = new Float64Array(N);
        for (var j = 0; j < N; j++) re[j] = (data[fi * hop + j] || 0) * win[j];
        fft(re, im);
        for (var y = 0; y < H; y++) {
          var bin = Math.floor((1 - y / H) * (N / 2));
          var mag = Math.sqrt(re[bin] * re[bin] + im[bin] * im[bin]) / N;
          var db = 20 * Math.log10(mag + 1e-9);
          var v = Math.max(0, Math.min(1, (db + 90) / 60));
          var idx = (y * W + x) * 4;
          img.data[idx] = Math.floor(v * 255);
          img.data[idx + 1] = Math.floor(v * v * 200);
          img.data[idx + 2] = Math.floor(v * 120);
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return canvas;
    }
    /* Iterative radix-2 FFT (in place). */
    function fft(re, im) {
      var n = re.length;
      for (var i = 1, j = 0; i < n; i++) {
        var bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) {
          var tr = re[i]; re[i] = re[j]; re[j] = tr;
          var ti = im[i]; im[i] = im[j]; im[j] = ti;
        }
      }
      for (var len = 2; len <= n; len <<= 1) {
        var ang = -2 * Math.PI / len;
        var wr = Math.cos(ang), wi = Math.sin(ang);
        for (var k = 0; k < n; k += len) {
          var cwr = 1, cwi = 0;
          for (var m = 0; m < len / 2; m++) {
            var ur = re[k + m], ui = im[k + m];
            var vr = re[k + m + len / 2] * cwr - im[k + m + len / 2] * cwi;
            var vi = re[k + m + len / 2] * cwi + im[k + m + len / 2] * cwr;
            re[k + m] = ur + vr; im[k + m] = ui + vi;
            re[k + m + len / 2] = ur - vr; im[k + m + len / 2] = ui - vi;
            var nwr = cwr * wr - cwi * wi; cwi = cwr * wi + cwi * wr; cwr = nwr;
          }
        }
      }
    }
    function dominantPitch(b) {
      var data = b.getChannelData(0);
      var mid = Math.floor(data.length / 2);
      var seg = data.subarray(mid, Math.min(data.length, mid + 4096));
      var bestLag = 0, bestCorr = 0;
      var minLag = Math.floor(b.sampleRate / 1000), maxLag = Math.floor(b.sampleRate / 50);
      for (var lag = minLag; lag <= maxLag; lag++) {
        var corr = 0;
        for (var i = 0; i < seg.length - lag; i++) corr += seg[i] * seg[i + lag];
        if (corr > bestCorr) { bestCorr = corr; bestLag = lag; }
      }
      if (!bestLag || bestCorr <= 0) return null;
      var freq = b.sampleRate / bestLag;
      var names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
      var midi = Math.round(69 + 12 * Math.log2(freq / 440));
      return { freq: freq, note: names[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1) };
    }
  };

  OPS['extract-audio'] = function (mountEl) {
    var out = outBox(mountEl);
    var buf = null, name = '';
    var startIn = numInput(0, 0, null, 0.1);
    fieldRow(mountEl, 'Start (seconds, 0 = beginning)', startIn);
    var endIn = numInput('', 0, null, 0.1);
    fieldRow(mountEl, 'End (seconds, blank = end)', endIn);
    var fadeIn = numInput(0, 0, 10, 0.1);
    fieldRow(mountEl, 'Fade in (seconds)', fadeIn);
    var fadeOut = numInput(0, 0, 10, 0.1);
    fieldRow(mountEl, 'Fade out (seconds)', fadeOut);
    fileBox(mountEl, {
      accept: 'video/*,audio/*',
      label: 'Drop a video file here to extract its audio',
      onFiles: function (files) {
        name = files[0].name;
        decodeFile(files[0]).then(function (b) {
          buf = b;
          endIn.value = b.duration.toFixed(2);
          out.innerHTML = '';
          out.appendChild(el('p', '', name + ' — audio track ' + fmtTime(b.duration) + ', ' + b.sampleRate + ' Hz, ' + b.numberOfChannels + ' ch'));
        }).catch(function () {
          TH.showError(mountEl, 'Could not decode audio from this video. The browser can only extract audio from formats it can play (MP4/WebM/OGG).');
        });
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Extract audio & download WAV', function () {
      if (!buf) { TH.toast('Load a video first'); return; }
      var s = Math.max(0, parseFloat(startIn.value) || 0);
      var e = Math.min(buf.duration, parseFloat(endIn.value) || buf.duration);
      if (e <= s) { TH.toast('End must be after start'); return; }
      var slice = cloneBuffer(buf, Math.floor(s * buf.sampleRate), Math.floor(e * buf.sampleRate));
      var fi = Math.min(slice.duration, parseFloat(fadeIn.value) || 0);
      var fo = Math.min(slice.duration, parseFloat(fadeOut.value) || 0);
      for (var c = 0; c < slice.numberOfChannels; c++) {
        var d = slice.getChannelData(c);
        for (var i = 0; i < d.length; i++) {
          var t = i / slice.sampleRate, g = 1;
          if (fi > 0 && t < fi) g *= t / fi;
          if (fo > 0 && t > slice.duration - fo) g *= Math.max(0, (slice.duration - t) / fo);
          d[i] *= g;
        }
      }
      downloadWav(slice, name.replace(/\.[^.]+$/, '') + '-audio.wav');
    }));
  };


  /* ---------------- video operations ---------------- */
  OPS['video-meta'] = function (mountEl) {
    var out = outBox(mountEl);
    fileBox(mountEl, {
      accept: 'video/*',
      label: 'Drop a video file here to read its metadata',
      onFiles: function (files) {
        var f = files[0];
        loadVideo(f).then(function (res) {
          var v = res.video;
          out.innerHTML = '';
          out.appendChild(kvTable([
            ['File', f.name],
            ['Size', TH.formatBytes(f.size)],
            ['Container / MIME', f.type || '(unknown)'],
            ['Duration', fmtTime(v.duration) + ' (' + v.duration.toFixed(2) + ' s)'],
            ['Resolution', v.videoWidth + ' × ' + v.videoHeight],
            ['Aspect ratio', (v.videoWidth / v.videoHeight).toFixed(2) + ':1'],
            ['Has audio track', v.mozHasAudio != null ? String(v.mozHasAudio) : 'not exposed by the browser']
          ]));
          out.appendChild(el('h4', '', 'Frame preview (first frame)'));
          var c = captureFrame(v);
          c.style.maxWidth = '100%';
          out.appendChild(c);
          var r = btnRow(mountEl);
          r.appendChild(btn('Download frame PNG', function () {
            TH.canvasToBlob(c, 'image/png').then(function (b) { TH.downloadBlob(b, f.name.replace(/\.[^.]+$/, '') + '-frame.png'); }).catch(showErr);
          }));
          URL.revokeObjectURL(res.url);
        }).catch(showErr);
      }
    });
    TH.showNotice(mountEl, 'Metadata comes from the browser video element — codec name, bitrate and frame rate are not exposed by browsers, so they are not shown rather than guessed.');
  };

  OPS['frame-extract'] = function (mountEl) {
    var out = outBox(mountEl);
    var video = null, name = '', vurl = '';
    var mode = selectInput([
      { value: 'time', label: 'Single frame at a time' },
      { value: 'interval', label: 'Every N seconds' }
    ], 'time');
    fieldRow(mountEl, 'Mode', mode);
    var timeIn = numInput(1, 0, null, 0.1);
    fieldRow(mountEl, 'Time (seconds) / interval (seconds)', timeIn);
    fileBox(mountEl, {
      accept: 'video/*',
      label: 'Drop a video file here',
      onFiles: function (files) {
        name = files[0].name;
        loadVideo(files[0]).then(function (res) {
          video = res.video; vurl = res.url;
          out.innerHTML = '';
          out.appendChild(el('p', '', name + ' — ' + fmtTime(video.duration) + ', ' + video.videoWidth + '×' + video.videoHeight));
          video.controls = true; video.style.maxWidth = '100%';
          out.appendChild(video);
        }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Extract frame(s)', function () {
      if (!video) { TH.toast('Load a video first'); return; }
      if (mode.value === 'time') {
        var t = Math.min(parseFloat(timeIn.value) || 0, video.duration - 0.01);
        seekTo(video, t).then(function () {
          var c = captureFrame(video);
          out.innerHTML = '';
          c.style.maxWidth = '100%';
          out.appendChild(c);
          var r = btnRow(mountEl);
          r.appendChild(btn('Download PNG', function () {
            TH.canvasToBlob(c, 'image/png').then(function (b) { TH.downloadBlob(b, name.replace(/\.[^.]+$/, '') + '-frame-' + t.toFixed(1) + 's.png'); }).catch(showErr);
          }));
        }).catch(showErr);
      } else {
        var interval = Math.max(0.1, parseFloat(timeIn.value) || 1);
        var times = [];
        for (var t = 0; t < video.duration; t += interval) times.push(t);
        var chain = Promise.resolve();
        var frames = [];
        times.forEach(function (tt) {
          chain = chain.then(function () {
            return seekTo(video, tt).then(function () {
              return TH.canvasToBlob(captureFrame(video), 'image/png');
            }).then(function (b) { frames.push({ t: tt, blob: b }); });
          });
        });
        chain.then(function () {
          return loadJSZip().then(function (JZ) {
            var z = new JZ();
            frames.forEach(function (fr) { z.file(name.replace(/\.[^.]+$/, '') + '-frame-' + fr.t.toFixed(1) + 's.png', fr.blob); });
            return z.generateAsync({ type: 'blob' });
          });
        }).then(function (blob) {
          TH.downloadBlob(blob, name.replace(/\.[^.]+$/, '') + '-frames.zip');
          TH.toast('Extracted ' + frames.length + ' frame(s).');
        }).catch(showErr);
      }
    }));
  };

  OPS.thumbnails = function (mountEl) {
    var out = outBox(mountEl);
    var video = null, name = '';
    var count = numInput(8, 1, 32, 1);
    fieldRow(mountEl, 'Number of thumbnails', count);
    fileBox(mountEl, {
      accept: 'video/*',
      label: 'Drop a video file here',
      onFiles: function (files) {
        name = files[0].name;
        loadVideo(files[0]).then(function (res) {
          video = res.video;
          out.innerHTML = '';
          out.appendChild(el('p', '', name + ' — ' + fmtTime(video.duration)));
        }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Generate thumbnails', function () {
      if (!video) { TH.toast('Load a video first'); return; }
      var n = Math.max(1, parseInt(count.value, 10) || 8);
      var thumbs = [];
      var chain = Promise.resolve();
      for (var i = 0; i < n; i++) {
        (function (idx) {
          var t = video.duration * (idx + 0.5) / n;
          chain = chain.then(function () {
            return seekTo(video, t).then(function () { thumbs.push({ t: t, canvas: captureFrame(video) }); });
          });
        })(i);
      }
      chain.then(function () {
        out.innerHTML = '';
        var grid = el('div');
        grid.style.display = 'grid'; grid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(180px, 1fr))'; grid.style.gap = '8px';
        thumbs.forEach(function (th) {
          var cell = el('div');
          th.canvas.style.width = '100%';
          cell.appendChild(th.canvas);
          cell.appendChild(el('div', '', fmtTime(th.t)));
          grid.appendChild(cell);
        });
        out.appendChild(grid);
        var r = btnRow(mountEl);
        r.appendChild(btn('Download all as ZIP', function () {
          loadJSZip().then(function (JZ) {
            var z = new JZ();
            var c2 = Promise.resolve();
            thumbs.forEach(function (th) {
              c2 = c2.then(function () {
                return TH.canvasToBlob(th.canvas, 'image/png').then(function (b) {
                  z.file(name.replace(/\.[^.]+$/, '') + '-thumb-' + th.t.toFixed(1) + 's.png', b);
                });
              });
            });
            return c2.then(function () { return z.generateAsync({ type: 'blob' }); });
          }).then(function (blob) { TH.downloadBlob(blob, name.replace(/\.[^.]+$/, '') + '-thumbnails.zip'); })
            .catch(showErr);
        }));
      }).catch(showErr);
    }));
  };

  OPS['video-to-gif'] = function (mountEl) {
    var out = outBox(mountEl);
    var video = null, name = '';
    var startIn = numInput(0, 0, null, 0.1);
    fieldRow(mountEl, 'Start (seconds)', startIn);
    var durIn = numInput(3, 0.5, 30, 0.5);
    fieldRow(mountEl, 'Clip length (seconds, max ~10 recommended)', durIn);
    var fpsIn = numInput(10, 2, 20, 1);
    fieldRow(mountEl, 'Frames per second', fpsIn);
    var widthIn = numInput(480, 80, 1280, 10);
    fieldRow(mountEl, 'GIF width (px)', widthIn);
    fileBox(mountEl, {
      accept: 'video/*',
      label: 'Drop a video file here',
      onFiles: function (files) {
        name = files[0].name;
        loadVideo(files[0]).then(function (res) {
          video = res.video;
          out.innerHTML = '';
          out.appendChild(el('p', '', name + ' — ' + fmtTime(video.duration) + ', ' + video.videoWidth + '×' + video.videoHeight));
        }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Convert to GIF', function () {
      if (!video) { TH.toast('Load a video first'); return; }
      var start = Math.max(0, parseFloat(startIn.value) || 0);
      var dur = Math.min(parseFloat(durIn.value) || 3, video.duration - start);
      var fps = Math.max(2, Math.min(20, parseInt(fpsIn.value, 10) || 10));
      var w = Math.max(80, parseInt(widthIn.value, 10) || 480);
      var h = Math.round(w * video.videoHeight / video.videoWidth);
      loadGifJS().then(function (GIFLib) {
        var gif = new GIFLib({ workers: 2, quality: 10, width: w, height: h, workerScript: GIFJS_WORKER, repeat: 0 });
        var frames = Math.max(1, Math.floor(dur * fps));
        var chain = Promise.resolve();
        for (var i = 0; i < frames; i++) {
          (function (idx) {
            var t = start + idx / fps;
            chain = chain.then(function () {
              return seekTo(video, t).then(function () {
                var c = document.createElement('canvas');
                c.width = w; c.height = h;
                c.getContext('2d').drawImage(video, 0, 0, w, h);
                gif.addFrame(c, { copy: true, delay: 1000 / fps });
              });
            });
          })(i);
        }
        return chain.then(function () {
          return new Promise(function (res, rej) {
            gif.on('finished', function (blob) { res(blob); });
            gif.on('abort', function () { rej(new Error('GIF render aborted.')); });
            gif.render();
          });
        });
      }).then(function (blob) {
        out.innerHTML = '';
        var img = el('img');
        img.src = URL.createObjectURL(blob); img.style.maxWidth = '100%';
        out.appendChild(img);
        var r = btnRow(mountEl);
        r.appendChild(btn('Download GIF', function () { TH.downloadBlob(blob, name.replace(/\.[^.]+$/, '') + '.gif'); }));
      }).catch(function (e) {
        TH.showNotice(mountEl, 'GIF conversion needs gif.js from cdnjs. It could not be loaded — ' + e.message);
      });
    }));
    TH.showNotice(mountEl, 'GIFs are rendered in your browser with gif.js. Keep clips short (a few seconds) — long clips are slow and produce huge files.');
  };

  OPS['gif-frames'] = function (mountEl) {
    var out = outBox(mountEl);
    fileBox(mountEl, {
      accept: 'image/gif',
      label: 'Drop an animated GIF here to split it into frames',
      onFiles: function (files) {
        var f = files[0];
        loadGifuct().then(function () {
          return TH.readFileAsBuffer(f);
        }).then(function (ab) {
          var gif = parseGIF(ab);
          var frames = decompressFrames(gif, true);
          var W = gif.lsd.width, H = gif.lsd.height;
          var full = document.createElement('canvas');
          full.width = W; full.height = H;
          var fctx = full.getContext('2d');
          var prev = null;
          var pngs = [];
          var chain = Promise.resolve();
          frames.forEach(function (fr, idx) {
            chain = chain.then(function () {
              if (fr.disposalType === 3 && prev) {
                fctx.putImageData(prev, 0, 0);
              }
              if (fr.disposalType === 3) prev = fctx.getImageData(0, 0, W, H);
              var patch = new ImageData(new Uint8ClampedArray(fr.patch), fr.dims.width, fr.dims.height);
              var tmp = document.createElement('canvas');
              tmp.width = fr.dims.width; tmp.height = fr.dims.height;
              tmp.getContext('2d').putImageData(patch, 0, 0);
              fctx.drawImage(tmp, fr.dims.left, fr.dims.top);
              var snap = document.createElement('canvas');
              snap.width = W; snap.height = H;
              snap.getContext('2d').drawImage(full, 0, 0);
              return TH.canvasToBlob(snap, 'image/png').then(function (b) { pngs.push(b); });
              // note: disposal type 2 (clear to background) is approximated — the next frame paints over it
            });
          });
          return chain.then(function () { return pngs; });
        }).then(function (pngs) {
          out.innerHTML = '';
          out.appendChild(el('p', '', f.name + ' — ' + pngs.length + ' frame(s) extracted.'));
          var r = btnRow(mountEl);
          r.appendChild(btn('Download frames as ZIP', function () {
            loadJSZip().then(function (JZ) {
              var z = new JZ();
              pngs.forEach(function (b, i) { z.file(f.name.replace(/\.gif$/i, '') + '-frame-' + String(i + 1).padStart(3, '0') + '.png', b); });
              return z.generateAsync({ type: 'blob' });
            }).then(function (blob) { TH.downloadBlob(blob, f.name.replace(/\.gif$/i, '') + '-frames.zip'); })
              .catch(showErr);
          }));
          r.appendChild(btn('Download first frame', function () { TH.downloadBlob(pngs[0], f.name.replace(/\.gif$/i, '') + '-frame-001.png'); }));
        }).catch(function (e) {
          TH.showNotice(mountEl, 'GIF frame extraction needs gifuct-js (CDN: jsdelivr gifuct-js@2.1.2). It could not be loaded or the file could not be parsed — ' + e.message);
        });
      }
    });
  };

  OPS['images-to-gif'] = function (mountEl) {
    var out = outBox(mountEl);
    var files = [];
    var delay = numInput(500, 50, 5000, 50);
    fieldRow(mountEl, 'Delay per frame (ms)', delay);
    var widthIn = numInput(480, 80, 1280, 10);
    fieldRow(mountEl, 'GIF width (px)', widthIn);
    fileBox(mountEl, {
      accept: 'image/*', multiple: true,
      label: 'Drop images here (in order) to make a GIF',
      onFiles: function (list) { files = files.concat(Array.prototype.slice.call(list)); render(); }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn('Clear list', function () { files = []; render(); }));
    row.appendChild(btn('Make GIF', makeGif));
    function render() {
      out.innerHTML = '';
      files.forEach(function (f, i) { out.appendChild(el('div', '', (i + 1) + '. ' + f.name)); });
      if (!files.length) out.appendChild(el('p', '', 'No images yet.'));
    }
    function makeGif() {
      if (!files.length) { TH.toast('Add images first'); return; }
      var w = Math.max(80, parseInt(widthIn.value, 10) || 480);
      var d = Math.max(50, parseInt(delay.value, 10) || 500);
      loadGifJS().then(function (GIFLib) {
        var h = null;
        var gif = null;
        var chain = Promise.resolve();
        files.forEach(function (f) {
          chain = chain.then(function () {
            return TH.loadImageFile(f).then(function (res) {
              var img = res.img;
              if (h == null) {
                h = Math.round(w * img.height / img.width);
                gif = new GIFLib({ workers: 2, quality: 10, width: w, height: h, workerScript: GIFJS_WORKER, repeat: 0 });
              }
              var c = document.createElement('canvas');
              c.width = w; c.height = h;
              c.getContext('2d').drawImage(img, 0, 0, w, h);
              gif.addFrame(c, { copy: true, delay: d });
            });
          });
        });
        return chain.then(function () {
          return new Promise(function (res, rej) {
            gif.on('finished', function (blob) { res(blob); });
            gif.on('abort', function () { rej(new Error('GIF render aborted.')); });
            gif.render();
          });
        });
      }).then(function (blob) {
        out.innerHTML = '';
        var img = el('img');
        img.src = URL.createObjectURL(blob); img.style.maxWidth = '100%';
        out.appendChild(img);
        var r = btnRow(mountEl);
        r.appendChild(btn('Download GIF', function () { TH.downloadBlob(blob, 'animation.gif'); }));
      }).catch(function (e) {
        TH.showNotice(mountEl, 'GIF creation needs gif.js from cdnjs. It could not be loaded — ' + e.message);
      });
    }
    render();
  };

  /* Shared video re-encode UI for trim / crop / compress / resize / rotate / speed / convert / remove-audio */
  function videoReencodeUI(mountEl, op) {
    var out = outBox(mountEl);
    var video = null, name = '';
    var startIn, endIn, wIn, hIn, bitrateIn, cropX, cropY, cropW, cropH, rotSel, flipSel, speedIn, fmtSel;
    if (op === 'trim-video') {
      startIn = numInput(0, 0, null, 0.1); fieldRow(mountEl, 'Start (seconds)', startIn);
      endIn = numInput('', 0, null, 0.1); fieldRow(mountEl, 'End (seconds, blank = end)', endIn);
    }
    if (op === 'crop-video') {
      cropX = numInput(0, 0, null, 1); fieldRow(mountEl, 'Crop left (px)', cropX);
      cropY = numInput(0, 0, null, 1); fieldRow(mountEl, 'Crop top (px)', cropY);
      cropW = numInput('', 1, null, 1); fieldRow(mountEl, 'Crop width (px, blank = rest)', cropW);
      cropH = numInput('', 1, null, 1); fieldRow(mountEl, 'Crop height (px, blank = rest)', cropH);
    }
    if (op === 'compress-video' || op === 'resize-video') {
      wIn = numInput(op === 'compress-video' ? 854 : 1280, 16, 3840, 2);
      fieldRow(mountEl, 'Output width (px)', wIn);
      hIn = numInput(op === 'compress-video' ? 480 : 720, 16, 2160, 2);
      fieldRow(mountEl, 'Output height (px)', hIn);
      bitrateIn = numInput(op === 'compress-video' ? 1000000 : 5000000, 100000, 20000000, 100000);
      fieldRow(mountEl, 'Video bitrate (bits/s)', bitrateIn);
    }
    if (op === 'rotate-flip-video') {
      rotSel = selectInput([
        { value: '0', label: 'No rotation' }, { value: '90', label: 'Rotate 90° clockwise' },
        { value: '180', label: 'Rotate 180°' }, { value: '270', label: 'Rotate 270° clockwise' }
      ], '90');
      fieldRow(mountEl, 'Rotation', rotSel);
      flipSel = selectInput([
        { value: 'none', label: 'No flip' }, { value: 'h', label: 'Flip horizontal' }, { value: 'v', label: 'Flip vertical' }
      ], 'none');
      fieldRow(mountEl, 'Flip', flipSel);
    }
    if (op === 'video-speed') {
      speedIn = numInput(2, 0.25, 4, 0.25);
      fieldRow(mountEl, 'Speed (0.25×–4×)', speedIn);
    }
    if (op === 'video-convert') {
      fmtSel = selectInput([
        { value: '', label: 'Best available (WebM preferred)' },
        { value: 'video/webm;codecs=vp9,opus', label: 'WebM (VP9 + Opus)' },
        { value: 'video/webm;codecs=vp8,opus', label: 'WebM (VP8 + Opus)' },
        { value: 'video/mp4', label: 'MP4 (if the browser can encode it)' }
      ], '');
      fieldRow(mountEl, 'Output format', fmtSel);
    }
    var keepAudio = (op === 'remove-audio') ? null : checkRow(mountEl, 'Keep audio', true);
    var status = el('p', '', '');
    mountEl.appendChild(status);
    fileBox(mountEl, {
      accept: 'video/*',
      label: 'Drop a video file here',
      onFiles: function (files) {
        name = files[0].name;
        loadVideo(files[0]).then(function (res) {
          video = res.video;
          if (endIn) endIn.value = video.duration.toFixed(2);
          if (cropW && !cropW.value) cropW.value = video.videoWidth;
          if (cropH && !cropH.value) cropH.value = video.videoHeight;
          out.innerHTML = '';
          out.appendChild(el('p', '', name + ' — ' + fmtTime(video.duration) + ', ' + video.videoWidth + '×' + video.videoHeight));
        }).catch(showErr);
      }
    });
    var row = btnRow(mountEl);
    row.appendChild(btn(op === 'trim-video' ? 'Trim video' : op === 'video-convert' ? 'Convert video' : 'Process video', function () {
      if (!video) { TH.toast('Load a video first'); return; }
      var vw = video.videoWidth, vh = video.videoHeight;
      var start = 0, end = video.duration, bitrate = 5000000, mime = '';
      var draw = function (ctx, v) { ctx.drawImage(v, 0, 0, canvasW, canvasH); };
      var canvasW = vw, canvasH = vh, speed = 1;
      if (op === 'trim-video') {
        start = Math.max(0, parseFloat(startIn.value) || 0);
        end = Math.min(video.duration, parseFloat(endIn.value) || video.duration);
        if (end <= start) { TH.toast('End must be after start'); return; }
      }
      if (op === 'crop-video') {
        var cx = Math.max(0, parseInt(cropX.value, 10) || 0);
        var cy = Math.max(0, parseInt(cropY.value, 10) || 0);
        canvasW = Math.min(parseInt(cropW.value, 10) || (vw - cx), vw - cx);
        canvasH = Math.min(parseInt(cropH.value, 10) || (vh - cy), vh - cy);
        draw = function (ctx, v) { ctx.drawImage(v, cx, cy, canvasW, canvasH, 0, 0, canvasW, canvasH); };
      }
      if (op === 'compress-video' || op === 'resize-video') {
        canvasW = Math.max(16, parseInt(wIn.value, 10) || vw);
        canvasH = Math.max(16, parseInt(hIn.value, 10) || vh);
        bitrate = Math.max(100000, parseInt(bitrateIn.value, 10) || 5000000);
      }
      if (op === 'rotate-flip-video') {
        var deg = parseInt(rotSel.value, 10) || 0;
        var flip = flipSel.value;
        if (deg === 90 || deg === 270) { canvasW = vh; canvasH = vw; }
        draw = function (ctx, v) {
          ctx.save();
          ctx.translate(canvasW / 2, canvasH / 2);
          ctx.rotate(deg * Math.PI / 180);
          ctx.scale(flip === 'h' ? -1 : 1, flip === 'v' ? -1 : 1);
          ctx.drawImage(v, -vw / 2, -vh / 2, vw, vh);
          ctx.restore();
        };
      }
      if (op === 'video-speed') {
        speed = parseFloat(speedIn.value) || 1;
      }
      if (op === 'video-convert') {
        mime = fmtSel.value;
      }
      status.textContent = 'Processing… this re-encodes in real time, so a ' + fmtTime(end - start) + ' clip takes about that long to record.';
      video.muted = false;
      reencodeVideo(video, {
        width: canvasW, height: canvasH, draw: draw, start: start, end: end,
        bitrate: bitrate, mimeType: mime,
        audio: op === 'remove-audio' ? false : (keepAudio ? keepAudio.checked : true),
        speed: speed,
        onProgress: function (t, e) { status.textContent = 'Recording… ' + fmtTime(t - start) + ' / ' + fmtTime(e - start); }
      }).then(function (res) {
        status.textContent = 'Done.';
        TH.downloadBlob(res.blob, videoDownloadName(name, res.mimeType, op === 'trim-video' ? '-trimmed' : op === 'video-convert' ? '-converted' : '-processed'));
        TH.toast('Video saved (' + res.mimeType + ').');
      }).catch(function (e) {
        status.textContent = '';
        showErr(e);
      });
    }));
    if (op === 'trim-video' || op === 'crop-video' || op === 'compress-video' || op === 'resize-video' || op === 'rotate-flip-video' || op === 'video-speed') {
      TH.showNotice(mountEl, 'This re-encodes the video in real time in your browser (canvas + MediaRecorder): the clip plays through once while it is recorded. Quality and speed depend on your device.');
    }
    if (op === 'video-convert') {
      TH.showNotice(mountEl, 'The output format depends on what this browser can encode — most browsers produce WebM; MP4 output is only available where the browser supports it (e.g. Safari). The file you get is whatever MediaRecorder could encode.');
    }
    if (op === 'video-speed') {
      TH.showNotice(mountEl, 'Audio pitch changes with playbackRate (faster = higher pitch). True pitch-preserving video speed needs a native encoder and is not available in the browser.');
    }
    if (op === 'remove-audio') {
      TH.showNotice(mountEl, 'The video is re-encoded without its audio track (canvas + MediaRecorder, real time).');
    }
  }
  OPS['trim-video'] = function (m) { videoReencodeUI(m, 'trim-video'); };
  OPS['crop-video'] = function (m) { videoReencodeUI(m, 'crop-video'); };
  OPS['compress-video'] = function (m) { videoReencodeUI(m, 'compress-video'); };
  OPS['resize-video'] = function (m) { videoReencodeUI(m, 'resize-video'); };
  OPS['rotate-flip-video'] = function (m) { videoReencodeUI(m, 'rotate-flip-video'); };
  OPS['video-speed'] = function (m) { videoReencodeUI(m, 'video-speed'); };
  OPS['video-convert'] = function (m) { videoReencodeUI(m, 'video-convert'); };
  OPS['remove-audio'] = function (m) { videoReencodeUI(m, 'remove-audio'); };

  /* ---------------- recording ---------------- */
  OPS['screen-record'] = function (mountEl) {
    var out = outBox(mountEl);
    var rec = null, chunks = [], stream = null, stopTimer = null;
    var withMic = checkRow(mountEl, 'Include microphone', false);
    var withSys = checkRow(mountEl, 'Include system audio (if the browser offers it)', true);
    var preview = el('video'); preview.controls = true; preview.style.maxWidth = '100%'; preview.style.display = 'none';
    mountEl.appendChild(preview);
    var row = btnRow(mountEl);
    var startBtn = btn('Start screen recording', start);
    var stopBtn = btn('Stop & download', stop);
    stopBtn.disabled = true;
    row.appendChild(startBtn); row.appendChild(stopBtn);
    function start() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        TH.showError(mountEl, 'Screen capture is not supported in this browser.');
        return;
      }
      navigator.mediaDevices.getDisplayMedia({ video: true, audio: withSys.checked })
        .then(function (s) {
          stream = s;
          if (withMic.checked) {
            return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (mic) {
              mic.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
              return stream;
            }).catch(function () {
              TH.toast('Microphone unavailable — recording screen only.');
              return stream;
            });
          }
          return stream;
        }).then(function (s) {
          stream = s;
          preview.srcObject = stream; preview.style.display = '';
          preview.play().catch(function () {});
          chunks = [];
          var mime = pickMime('');
          rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
          rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
          rec.onstop = function () {
            var blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' });
            TH.downloadBlob(blob, 'screen-recording.' + ((rec.mimeType || '').indexOf('mp4') !== -1 ? 'mp4' : 'webm'));
            stopBtn.disabled = true; startBtn.disabled = false;
          };
          rec.start(250);
          startBtn.disabled = true; stopBtn.disabled = false;
          TH.toast('Recording… use the browser share bar or Stop to finish.');
          var vtrack = stream.getVideoTracks()[0];
          if (vtrack) vtrack.addEventListener('ended', stop);
        }).catch(function (e) {
          TH.showError(mountEl, 'Screen capture failed: ' + (e && e.message ? e.message : e) + ' (you may have cancelled the share picker).');
        });
    }
    function stop() {
      if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
      if (rec && rec.state !== 'inactive') rec.stop();
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
      preview.style.display = 'none'; preview.srcObject = null;
    }
  };

  OPS['webcam-record'] = function (mountEl) {
    var out = outBox(mountEl);
    var stream = null, rec = null, chunks = [];
    var preview = el('video');
    preview.autoplay = true; preview.muted = true; preview.playsInline = true;
    preview.style.maxWidth = '100%'; preview.style.display = 'none';
    mountEl.appendChild(preview);
    var row = btnRow(mountEl);
    var camBtn = btn('Enable camera', enable);
    var startBtn = btn('Start recording', start); startBtn.disabled = true;
    var stopBtn = btn('Stop & download', stop); stopBtn.disabled = true;
    row.appendChild(camBtn); row.appendChild(startBtn); row.appendChild(stopBtn);
    function enable() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        TH.showError(mountEl, 'Camera access is not supported in this browser.');
        return;
      }
      navigator.mediaDevices.getUserMedia({ video: true, audio: true }).then(function (s) {
        stream = s;
        preview.srcObject = s; preview.style.display = '';
        camBtn.disabled = true; startBtn.disabled = false;
      }).catch(function (e) {
        TH.showError(mountEl, 'Camera/mic access denied or unavailable: ' + (e && e.message ? e.message : e));
      });
    }
    function start() {
      chunks = [];
      var mime = pickMime('');
      rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = function () {
        var blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' });
        TH.downloadBlob(blob, 'webcam-recording.' + ((rec.mimeType || '').indexOf('mp4') !== -1 ? 'mp4' : 'webm'));
        startBtn.disabled = false; stopBtn.disabled = true;
      };
      rec.start(250);
      startBtn.disabled = true; stopBtn.disabled = false;
    }
    function stop() { if (rec && rec.state !== 'inactive') rec.stop(); }
    TH.showNotice(mountEl, 'Camera and microphone stay on this device — recording happens locally and the file downloads when you stop.');
  };

  OPS['voice-record'] = function (mountEl) {
    var out = outBox(mountEl);
    var stream = null, rec = null, chunks = [], lastBlob = null;
    var status = el('p', '', 'Press Start and speak into your microphone.');
    mountEl.appendChild(status);
    var row = btnRow(mountEl);
    var startBtn = btn('Start recording', start);
    var stopBtn = btn('Stop', stop); stopBtn.disabled = true;
    row.appendChild(startBtn); row.appendChild(stopBtn);
    var row2 = btnRow(mountEl);
    row2.appendChild(btn('Download WebM', function () {
      if (lastBlob) TH.downloadBlob(lastBlob, 'voice-recording.webm');
      else TH.toast('Record something first');
    }));
    row2.appendChild(btn('Download as WAV', function () {
      if (!lastBlob) { TH.toast('Record something first'); return; }
      lastBlob.arrayBuffer().then(function (ab) { return audioCtx().decodeAudioData(ab); })
        .then(function (buf) { downloadWav(buf, 'voice-recording.wav'); })
        .catch(function () { TH.showError(mountEl, 'Could not decode the recording to WAV in this browser.'); });
    }));
    function start() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        TH.showError(mountEl, 'Microphone access is not supported in this browser.');
        return;
      }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
        stream = s;
        chunks = [];
        var mime = '';
        ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].forEach(function (m) {
          if (!mime && window.MediaRecorder) { try { if (MediaRecorder.isTypeSupported(m)) mime = m; } catch (e) {} }
        });
        rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
          lastBlob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
          status.textContent = 'Recorded ' + TH.formatBytes(lastBlob.size) + ' — download as WebM or WAV.';
          stream.getTracks().forEach(function (t) { t.stop(); });
          startBtn.disabled = false; stopBtn.disabled = true;
        };
        rec.start(250);
        status.textContent = 'Recording…';
        startBtn.disabled = true; stopBtn.disabled = false;
      }).catch(function (e) {
        TH.showError(mountEl, 'Microphone access denied or unavailable: ' + (e && e.message ? e.message : e));
      });
    }
    function stop() { if (rec && rec.state !== 'inactive') rec.stop(); }
  };

  OPS['webcam-photo'] = function (mountEl) {
    var out = outBox(mountEl);
    var stream = null;
    var countdown = selectInput([
      { value: '0', label: 'No countdown' }, { value: '3', label: '3 seconds' }, { value: '5', label: '5 seconds' }
    ], '3');
    fieldRow(mountEl, 'Countdown', countdown);
    var preview = el('video');
    preview.autoplay = true; preview.muted = true; preview.playsInline = true;
    preview.style.maxWidth = '100%'; preview.style.display = 'none';
    mountEl.appendChild(preview);
    var status = el('p', '', '');
    mountEl.appendChild(status);
    var row = btnRow(mountEl);
    var camBtn = btn('Enable camera', enable);
    var shotBtn = btn('Take photo', shoot); shotBtn.disabled = true;
    row.appendChild(camBtn); row.appendChild(shotBtn);
    function enable() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        TH.showError(mountEl, 'Camera access is not supported in this browser.');
        return;
      }
      navigator.mediaDevices.getUserMedia({ video: true }).then(function (s) {
        stream = s;
        preview.srcObject = s; preview.style.display = '';
        camBtn.disabled = true; shotBtn.disabled = false;
      }).catch(function (e) {
        TH.showError(mountEl, 'Camera access denied or unavailable: ' + (e && e.message ? e.message : e));
      });
    }
    function shoot() {
      var wait = parseInt(countdown.value, 10) || 0;
      function snap() {
        var c = document.createElement('canvas');
        c.width = preview.videoWidth; c.height = preview.videoHeight;
        c.getContext('2d').drawImage(preview, 0, 0);
        out.innerHTML = '';
        c.style.maxWidth = '100%';
        out.appendChild(c);
        var r = btnRow(mountEl);
        r.appendChild(btn('Download PNG', function () {
          TH.canvasToBlob(c, 'image/png').then(function (b) { TH.downloadBlob(b, 'webcam-photo.png'); }).catch(showErr);
        }));
        r.appendChild(btn('Take another', function () { out.innerHTML = ''; }));
        status.textContent = '';
      }
      if (!wait) { snap(); return; }
      var left = wait;
      status.textContent = 'Get ready… ' + left;
      var timer = setInterval(function () {
        left--;
        if (left <= 0) { clearInterval(timer); snap(); }
        else status.textContent = 'Get ready… ' + left;
      }, 1000);
    }
  };

  /* ---------------- tone / noise generators ---------------- */
  /* Build a buffer with an OfflineAudioContext graph, then play + offer WAV. */
  function generatorUI(mountEl, op, buildControls, buildGraph, defaultName) {
    var out = outBox(mountEl);
    var controls = buildControls(mountEl);
    var durIn = numInput(3, 0.1, 60, 0.1);
    fieldRow(mountEl, 'Duration (seconds)', durIn);
    var lastBuf = null;
    var row = btnRow(mountEl);
    row.appendChild(btn('Play', function () {
      renderBuf().then(function (buf) { playBuffer(buf); }).catch(showErr);
    }));
    row.appendChild(btn('Download WAV', function () {
      renderBuf().then(function (buf) { downloadWav(buf, defaultName + '.wav'); }).catch(showErr);
    }));
    function renderBuf() {
      if (lastBuf && lastBuf._key === JSON.stringify(controls.values()) + '|' + durIn.value) return Promise.resolve(lastBuf);
      var dur = Math.max(0.1, parseFloat(durIn.value) || 3);
      var offline = new OfflineAudioContext(controls.stereo ? 2 : 1, Math.ceil(dur * 44100), 44100);
      buildGraph(offline, controls.values(), dur);
      return offline.startRendering().then(function (buf) {
        buf._key = JSON.stringify(controls.values()) + '|' + durIn.value;
        lastBuf = buf;
        return buf;
      });
    }
  }

  OPS.tone = function (mountEl) {
    var freq = numInput(440, 1, 20000, 1);
    fieldRow(mountEl, 'Frequency (Hz)', freq);
    var type = selectInput([
      { value: 'sine', label: 'Sine' }, { value: 'square', label: 'Square' },
      { value: 'sawtooth', label: 'Sawtooth' }, { value: 'triangle', label: 'Triangle' }
    ], 'sine');
    fieldRow(mountEl, 'Waveform', type);
    generatorUI(mountEl, 'tone', function () {
      return {
        stereo: false,
        values: function () { return { freq: parseFloat(freq.value) || 440, type: type.value }; }
      };
    }, function (offline, v, dur) {
      var o = offline.createOscillator();
      o.type = v.type; o.frequency.value = v.freq;
      var g = offline.createGain();
      g.gain.setValueAtTime(0.5, 0);
      g.gain.linearRampToValueAtTime(0.0001, dur);
      o.connect(g); g.connect(offline.destination);
      o.start(0); o.stop(dur);
    }, 'tone');
  };

  OPS.noise = function (mountEl) {
    var kind = selectInput([
      { value: 'white', label: 'White noise' },
      { value: 'pink', label: 'Pink noise' },
      { value: 'brown', label: 'Brown noise' }
    ], 'white');
    fieldRow(mountEl, 'Noise type', kind);
    generatorUI(mountEl, 'noise', function () {
      return { stereo: false, values: function () { return { kind: kind.value }; } };
    }, function (offline, v, dur) {
      var len = Math.ceil(dur * 44100);
      var buf = offline.createBuffer(1, len, 44100);
      var d = buf.getChannelData(0);
      var last = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (var i = 0; i < len; i++) {
        var white = Math.random() * 2 - 1;
        if (v.kind === 'white') { d[i] = white * 0.5; }
        else if (v.kind === 'pink') {
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
        } else {
          last = (last + 0.02 * white) / 1.02;
          d[i] = last * 3.5;
        }
      }
      var src = offline.createBufferSource();
      src.buffer = buf;
      var g = offline.createGain();
      g.gain.setValueAtTime(0.5, 0);
      g.gain.linearRampToValueAtTime(0.0001, dur);
      src.connect(g); g.connect(offline.destination);
      src.start(0);
    }, 'noise');
  };

  OPS.sweep = function (mountEl) {
    var fromF = numInput(100, 1, 20000, 1);
    fieldRow(mountEl, 'Start frequency (Hz)', fromF);
    var toF = numInput(5000, 1, 20000, 1);
    fieldRow(mountEl, 'End frequency (Hz)', toF);
    var type = selectInput([
      { value: 'sine', label: 'Sine' }, { value: 'square', label: 'Square' },
      { value: 'sawtooth', label: 'Sawtooth' }, { value: 'triangle', label: 'Triangle' }
    ], 'sine');
    fieldRow(mountEl, 'Waveform', type);
    generatorUI(mountEl, 'sweep', function () {
      return {
        stereo: false,
        values: function () { return { from: parseFloat(fromF.value) || 100, to: parseFloat(toF.value) || 5000, type: type.value }; }
      };
    }, function (offline, v, dur) {
      var o = offline.createOscillator();
      o.type = v.type;
      o.frequency.setValueAtTime(v.from, 0);
      o.frequency.exponentialRampToValueAtTime(Math.max(1, v.to), dur);
      var g = offline.createGain();
      g.gain.setValueAtTime(0.5, 0);
      g.gain.linearRampToValueAtTime(0.0001, dur);
      o.connect(g); g.connect(offline.destination);
      o.start(0); o.stop(dur);
    }, 'frequency-sweep');
  };

  OPS.binaural = function (mountEl) {
    var base = numInput(200, 20, 2000, 1);
    fieldRow(mountEl, 'Base frequency (Hz)', base);
    var beat = numInput(10, 0.5, 100, 0.5);
    fieldRow(mountEl, 'Beat frequency (Hz difference)', beat);
    generatorUI(mountEl, 'binaural', function () {
      return {
        stereo: true,
        values: function () { return { base: parseFloat(base.value) || 200, beat: parseFloat(beat.value) || 10 }; }
      };
    }, function (offline, v, dur) {
      var merger = offline.createChannelMerger(2);
      [v.base, v.base + v.beat].forEach(function (f, i) {
        var o = offline.createOscillator();
        o.type = 'sine'; o.frequency.value = f;
        var g = offline.createGain();
        g.gain.setValueAtTime(0.4, 0);
        g.gain.linearRampToValueAtTime(0.0001, dur);
        o.connect(g); g.connect(merger, 0, i);
        o.start(0); o.stop(dur);
      });
      merger.connect(offline.destination);
    }, 'binaural-beats');
    TH.showNotice(mountEl, 'Binaural beats only work with headphones — the left ear hears one frequency and the right ear a slightly different one. On speakers the two tones just mix.');
  };

  OPS.dtmf = function (mountEl) {
    var digits = textInput('1234567890', 'Digits, * and #');
    fieldRow(mountEl, 'Number to dial', digits);
    var durIn = numInput(0.15, 0.05, 1, 0.05);
    fieldRow(mountEl, 'Tone length per digit (seconds)', durIn);
    var out = outBox(mountEl);
    var row = btnRow(mountEl);
    var DTMF_FREQ = {
      '1': [697, 1209], '2': [697, 1336], '3': [697, 1477], 'A': [697, 1633],
      '4': [770, 1209], '5': [770, 1336], '6': [770, 1477], 'B': [770, 1633],
      '7': [852, 1209], '8': [852, 1336], '9': [852, 1477], 'C': [852, 1633],
      '*': [941, 1209], '0': [941, 1336], '#': [941, 1477], 'D': [941, 1633]
    };
    function buildBuf() {
      var seq = (digits.value || '').toUpperCase().split('').filter(function (ch) { return DTMF_FREQ[ch]; });
      if (!seq.length) throw new Error('Enter at least one DTMF digit (0–9, *, #).');
      var toneLen = Math.max(0.05, parseFloat(durIn.value) || 0.15);
      var gap = 0.05;
      var total = seq.length * (toneLen + gap);
      var offline = new OfflineAudioContext(1, Math.ceil(total * 44100), 44100);
      seq.forEach(function (ch, i) {
        var t0 = i * (toneLen + gap);
        DTMF_FREQ[ch].forEach(function (f) {
          var o = offline.createOscillator();
          o.type = 'sine'; o.frequency.value = f;
          var g = offline.createGain();
          g.gain.setValueAtTime(0, t0);
          g.gain.linearRampToValueAtTime(0.3, t0 + 0.01);
          g.gain.setValueAtTime(0.3, t0 + toneLen - 0.01);
          g.gain.linearRampToValueAtTime(0, t0 + toneLen);
          o.connect(g); g.connect(offline.destination);
          o.start(t0); o.stop(t0 + toneLen);
        });
      });
      return offline.startRendering();
    }
    row.appendChild(btn('Play tones', function () { buildBuf().then(playBuffer).catch(showErr); }));
    row.appendChild(btn('Download WAV', function () {
      buildBuf().then(function (buf) { downloadWav(buf, 'dtmf-tones.wav'); }).catch(showErr);
    }));
    out.appendChild(el('p', '', 'Each key plays its two telephone frequencies (row + column) — the same tones a phone keypad makes.'));
  };

  OPS.metronome = function (mountEl) {
    var bpm = numInput(120, 30, 260, 1);
    fieldRow(mountEl, 'Tempo (BPM, 30–260)', bpm);
    var beats = numInput(4, 1, 12, 1);
    fieldRow(mountEl, 'Beats per bar (accent on beat 1)', beats);
    var status = el('p', '', 'Stopped.');
    mountEl.appendChild(status);
    var timer = null, nextTime = 0, beatNo = 0, ctx = null;
    var row = btnRow(mountEl);
    var startBtn = btn('Start', start);
    var stopBtn = btn('Stop', stop); stopBtn.disabled = true;
    row.appendChild(startBtn); row.appendChild(stopBtn);
    function click(when, accent) {
      var o = ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = accent ? 1568 : 1046;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.6, when);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.08);
      o.connect(g); g.connect(ctx.destination);
      o.start(when); o.stop(when + 0.1);
    }
    function scheduler() {
      var interval = 60 / (parseFloat(bpm.value) || 120);
      var perBar = Math.max(1, parseInt(beats.value, 10) || 4);
      while (nextTime < ctx.currentTime + 0.15) {
        click(nextTime, beatNo % perBar === 0);
        beatNo++;
        nextTime += interval;
      }
    }
    function start() {
      ctx = audioCtx();
      beatNo = 0;
      nextTime = ctx.currentTime + 0.05;
      timer = setInterval(scheduler, 25);
      scheduler();
      status.textContent = 'Playing at ' + (parseFloat(bpm.value) || 120) + ' BPM.';
      startBtn.disabled = true; stopBtn.disabled = false;
    }
    function stop() {
      if (timer) clearInterval(timer);
      timer = null;
      status.textContent = 'Stopped.';
      startBtn.disabled = false; stopBtn.disabled = true;
    }
    TH.showNotice(mountEl, 'Clicks are scheduled ahead with the Web Audio clock, so the tempo stays steady even if the page is busy.');
  };

  /* ---------------- dispatcher ---------------- */
  TH.Engines.media = {
    mount: function (mountEl, tool, params) {
      lastMount = mountEl;
      var op = (params && params.op) || 'audio-inspector';
      var fn = OPS[op];
      if (!fn) {
        TH.showNotice(mountEl, 'Unknown media operation: ' + op);
        return;
      }
      try { fn(mountEl, tool, params); } catch (e) { showErr(e); }
    }
  };
})();
