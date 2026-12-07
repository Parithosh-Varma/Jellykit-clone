/* engines/design.js — DESIGN engine group: cssgen + color.
   Pure client-side CSS / colour generators. No network calls. */
(function () {
  'use strict';
  var TH = window.ToolHive;
  TH.Engines = TH.Engines || {};

  /* ============================== helpers ============================== */

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function clampNum(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function round(v, d) { var p = Math.pow(10, d == null ? 2 : d); return Math.round(v * p) / p; }

  /* Two-column scaffold: controls left, preview/output right. */
  function scaffold(mount) {
    var box = el('div', 'tool-box');
    var wrap = el('div');
    wrap.style.cssText = 'display:grid;grid-template-columns:minmax(230px,300px) 1fr;gap:20px;align-items:start';
    var controls = el('div');
    var right = el('div');
    wrap.appendChild(controls);
    wrap.appendChild(right);
    box.appendChild(wrap);
    mount.appendChild(box);
    return { box: box, controls: controls, right: right };
  }

  /* Output block with live text + Copy / Download buttons. */
  function outBlock(parent, getText, filename) {
    var out = el('div', 'output-box');
    var row = el('div', 'btn-row');
    var copyBtn = el('button', 'btn', 'Copy CSS');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', function () { TH.copyText(getText()); });
    var dlBtn = el('button', 'btn secondary', 'Download');
    dlBtn.type = 'button';
    dlBtn.addEventListener('click', function () {
      TH.downloadText(getText(), filename || 'output.css', 'text/css;charset=utf-8');
    });
    row.appendChild(copyBtn);
    row.appendChild(dlBtn);
    parent.appendChild(out);
    parent.appendChild(row);
    return {
      el: out,
      set: function (t) { out.textContent = t; },
      get: getText
    };
  }

  function sliderRow(parent, label, min, max, step, val, unit, onChange) {
    var wrap = el('div');
    var lab = el('label');
    lab.appendChild(document.createTextNode(label + ': '));
    var valSpan = el('span', 'mono', String(val) + (unit || ''));
    lab.appendChild(valSpan);
    var inp = el('input');
    inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = val;
    inp.style.width = '100%';
    inp.setAttribute('aria-label', label);
    inp.addEventListener('input', function () {
      valSpan.textContent = inp.value + (unit || '');
      onChange(parseFloat(inp.value));
    });
    wrap.appendChild(lab);
    wrap.appendChild(inp);
    parent.appendChild(wrap);
    return inp;
  }

  function numberRow(parent, label, val, min, max, onChange) {
    var lab = el('label', null, label);
    var inp = el('input');
    inp.type = 'number'; inp.value = val;
    if (min != null) inp.min = min;
    if (max != null) inp.max = max;
    inp.addEventListener('input', function () {
      var v = parseFloat(inp.value);
      if (!isNaN(v)) onChange(v);
    });
    parent.appendChild(lab);
    parent.appendChild(inp);
    return inp;
  }

  function colorRow(parent, label, val, onChange) {
    var lab = el('label', null, label);
    var inp = el('input');
    inp.type = 'color'; inp.value = val;
    inp.style.cssText = 'width:100%;height:42px;padding:3px;cursor:pointer';
    inp.addEventListener('input', function () { onChange(inp.value); });
    parent.appendChild(lab);
    parent.appendChild(inp);
    return inp;
  }

  function selectRow(parent, label, options, val, onChange) {
    var lab = el('label', null, label);
    var sel = el('select');
    options.forEach(function (o) {
      var op = el('option', null, o.label || o.value || o);
      op.value = o.value != null ? o.value : o;
      sel.appendChild(op);
    });
    sel.value = val;
    sel.addEventListener('change', function () { onChange(sel.value); });
    parent.appendChild(lab);
    parent.appendChild(sel);
    return sel;
  }

  function checkRow(parent, label, checked, onChange) {
    var wrap = el('label', 'check-row');
    var inp = el('input');
    inp.type = 'checkbox'; inp.checked = !!checked;
    inp.addEventListener('change', function () { onChange(inp.checked); });
    wrap.appendChild(inp);
    wrap.appendChild(document.createTextNode(' ' + label));
    parent.appendChild(wrap);
    return inp;
  }

  function actionBtn(parent, label, onClick, secondary) {
    var b = el('button', 'btn' + (secondary ? ' secondary' : ''), label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    parent.appendChild(b);
    return b;
  }

  /* ============================== colour math ============================== */

  function hexToRgb(hex) {
    hex = String(hex || '#000000').replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(function (c) { return c + c; }).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(hex)) return { r: 0, g: 0, b: 0 };
    var n = parseInt(hex, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function compToHex(x) {
    x = clampNum(Math.round(x), 0, 255);
    return ('0' + x.toString(16)).slice(-2);
  }
  function rgbToHex(r, g, b) { return '#' + compToHex(r) + compToHex(g) + compToHex(b); }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0;
    var l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: h, s: s * 100, l: l * 100 };
  }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs((h / 60) % 2 - 1));
    var m = l - c / 2, r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
  }
  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, h = 0;
    if (d) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return { h: h, s: max ? d / max * 100 : 0, v: max * 100 };
  }
  function srgbToLin(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  /* sRGB -> OKLCH (Björn Ottosson). L in 0..1, C in 0..~0.4, H in degrees. */
  function rgbToOklch(r, g, b) {
    var R = srgbToLin(r / 255), G = srgbToLin(g / 255), B = srgbToLin(b / 255);
    var l = 0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B;
    var m = 0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B;
    var s = 0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B;
    l = Math.cbrt(l); m = Math.cbrt(m); s = Math.cbrt(s);
    var L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
    var a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    var bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    var C = Math.sqrt(a * a + bb * bb);
    var H = Math.atan2(bb, a) * 180 / Math.PI;
    if (H < 0) H += 360;
    return { l: L, c: C, h: H };
  }
  function relLuminance(r, g, b) {
    function f(c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function contrastRatio(hex1, hex2) {
    var a = hexToRgb(hex1), b = hexToRgb(hex2);
    var l1 = relLuminance(a.r, a.g, a.b), l2 = relLuminance(b.r, b.g, b.b);
    var hi = Math.max(l1, l2), lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }
  function shiftHue(hex, deg) {
    var rgb = hexToRgb(hex);
    var hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    var c = hslToRgb(hsl.h + deg, hsl.s, hsl.l);
    return rgbToHex(c.r, c.g, c.b);
  }
  function lighten(hex, amt) { /* amt: -100..100 added to lightness */
    var rgb = hexToRgb(hex);
    var hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    var c = hslToRgb(hsl.h, hsl.s, clampNum(hsl.l + amt, 0, 100));
    return rgbToHex(c.r, c.g, c.b);
  }
  function mixHex(hex1, hex2, t) { /* t 0..1, 0 = hex1 */
    var a = hexToRgb(hex1), b = hexToRgb(hex2);
    return rgbToHex(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
  }

  /* Machado et al. (2009) colour-vision-deficiency simulation matrices. */
  var BLIND_MATRICES = {
    protanopia:    [[0.567, 0.433, 0], [0.558, 0.442, 0], [0, 0.242, 0.758]],
    deuteranopia:  [[0.625, 0.375, 0], [0.700, 0.300, 0], [0, 0.300, 0.700]],
    tritanopia:    [[0.950, 0.050, 0], [0, 0.433, 0.567], [0, 0.475, 0.525]],
    achromatopsia: [[0.299, 0.587, 0.114], [0.299, 0.587, 0.114], [0.299, 0.587, 0.114]]
  };
  function simulateBlindness(hex, kind) {
    var m = BLIND_MATRICES[kind];
    if (!m) return hex;
    var c = hexToRgb(hex);
    return rgbToHex(
      m[0][0] * c.r + m[0][1] * c.g + m[0][2] * c.b,
      m[1][0] * c.r + m[1][1] * c.g + m[1][2] * c.b,
      m[2][0] * c.r + m[2][1] * c.g + m[2][2] * c.b
    );
  }

  /* Swatch grid: [{hex, label}] -> clickable swatches that copy the HEX. */
  function swatchGrid(parent, colors) {
    var grid = el('div', 'result-grid');
    colors.forEach(function (c) {
      var card = el('div');
      card.style.cssText = 'border:1px solid var(--border);border-radius:9px;overflow:hidden;cursor:pointer';
      card.title = 'Click to copy ' + c.hex;
      var sw = el('div');
      sw.style.cssText = 'height:64px;background:' + c.hex;
      var lab = el('div');
      lab.style.cssText = 'padding:7px 9px;font-size:.82rem';
      lab.appendChild(el('div', 'mono', c.hex));
      if (c.label) lab.appendChild(el('div', 'small muted', c.label));
      card.appendChild(sw);
      card.appendChild(lab);
      card.addEventListener('click', function () { TH.copyText(c.hex, c.hex + ' copied'); });
      grid.appendChild(card);
    });
    parent.appendChild(grid);
    return grid;
  }

  /* ============================== cssgen ============================== */

  function cssGradient(mount) {
    var s = scaffold(mount);
    var state = {
      type: 'linear', angle: 135,
      stops: [
        { color: '#6366f1', pos: 0 },
        { color: '#ec4899', pos: 50 },
        { color: '#f59e0b', pos: 100 }
      ]
    };
    var preview = el('div');
    preview.style.cssText = 'height:230px;border-radius:12px;border:1px solid var(--border)';
    s.right.appendChild(preview);
    var out = outBlock(s.right, function () { return cssText(); }, 'gradient.css');

    function cssValue() {
      var stops = state.stops.map(function (st) { return st.color + ' ' + st.pos + '%'; }).join(', ');
      if (state.type === 'linear') return 'linear-gradient(' + state.angle + 'deg, ' + stops + ')';
      if (state.type === 'radial') return 'radial-gradient(circle, ' + stops + ')';
      return 'conic-gradient(from ' + state.angle + 'deg, ' + stops + ')';
    }
    function cssText() { return 'background: ' + cssValue() + ';'; }
    function render() {
      preview.style.background = cssValue();
      out.set(cssText());
    }

    selectRow(s.controls, 'Type', [
      { value: 'linear', label: 'Linear' },
      { value: 'radial', label: 'Radial' },
      { value: 'conic', label: 'Conic' }
    ], state.type, function (v) { state.type = v; render(); });
    sliderRow(s.controls, 'Angle', 0, 360, 1, state.angle, '°', function (v) { state.angle = v; render(); });

    var stopsWrap = el('div');
    s.controls.appendChild(stopsWrap);
    function renderStops() {
      stopsWrap.innerHTML = '';
      state.stops.forEach(function (st, i) {
        var row = el('div', 'field-row');
        var c = el('input');
        c.type = 'color'; c.value = st.color;
        c.style.cssText = 'height:38px;padding:2px;cursor:pointer';
        c.addEventListener('input', function () { st.color = c.value; render(); });
        var p = el('input');
        p.type = 'range'; p.min = 0; p.max = 100; p.value = st.pos;
        p.style.width = '100%';
        p.addEventListener('input', function () { st.pos = parseFloat(p.value); render(); });
        var rm = el('button', 'btn secondary', '×');
        rm.type = 'button';
        rm.disabled = state.stops.length <= 2;
        rm.addEventListener('click', function () {
          if (state.stops.length > 2) { state.stops.splice(i, 1); renderStops(); render(); }
        });
        row.appendChild(c); row.appendChild(p); row.appendChild(rm);
        stopsWrap.appendChild(row);
      });
    }
    renderStops();
    var addRow = el('div', 'btn-row');
    var addBtn = actionBtn(addRow, 'Add stop', function () {
      if (state.stops.length >= 6) { TH.toast('Max 6 stops'); return; }
      state.stops.push({ color: '#22c55e', pos: 100 });
      renderStops(); render();
    });
    s.controls.appendChild(addRow);
    render();
  }

  function cssShadow(mount) {
    var s = scaffold(mount);
    var state = {
      layers: [
        { x: 0, y: 8, blur: 24, spread: 0, color: '#000000', alpha: 0.25, inset: false },
        { x: 0, y: 2, blur: 6, spread: 0, color: '#000000', alpha: 0.12, inset: false }
      ]
    };
    var stage = el('div');
    stage.style.cssText = 'min-height:260px;display:flex;align-items:center;justify-content:center;background:var(--bg-soft);border:1px solid var(--border);border-radius:12px;padding:24px';
    var box = el('div');
    box.style.cssText = 'width:180px;height:180px;background:#fff;border-radius:16px;display:flex;align-items:center;justify-content:center;font-weight:700;color:#334155';
    box.textContent = 'Preview';
    stage.appendChild(box);
    s.right.appendChild(stage);
    var out = outBlock(s.right, function () { return cssText(); }, 'box-shadow.css');

    function cssValue() {
      return state.layers.map(function (l) {
        var rgb = hexToRgb(l.color);
        var rgba = 'rgba(' + rgb.r + ', ' + rgb.g + ', ' + rgb.b + ', ' + l.alpha + ')';
        return (l.inset ? 'inset ' : '') + l.x + 'px ' + l.y + 'px ' + l.blur + 'px ' + l.spread + 'px ' + rgba;
      }).join(',\n       ');
    }
    function cssText() { return 'box-shadow: ' + cssValue() + ';'; }
    function render() {
      box.style.boxShadow = cssValue();
      out.set(cssText());
    }

    var layersWrap = el('div');
    s.controls.appendChild(layersWrap);
    function renderLayers() {
      layersWrap.innerHTML = '';
      state.layers.forEach(function (l, i) {
        var head = el('div');
        head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-top:10px';
        head.appendChild(el('b', null, 'Layer ' + (i + 1)));
        var rm = el('button', 'btn secondary', 'Remove');
        rm.type = 'button';
        rm.disabled = state.layers.length <= 1;
        rm.addEventListener('click', function () {
          if (state.layers.length > 1) { state.layers.splice(i, 1); renderLayers(); render(); }
        });
        head.appendChild(rm);
        layersWrap.appendChild(head);
        sliderRow(layersWrap, 'Offset X', -60, 60, 1, l.x, 'px', function (v) { l.x = v; render(); });
        sliderRow(layersWrap, 'Offset Y', -60, 60, 1, l.y, 'px', function (v) { l.y = v; render(); });
        sliderRow(layersWrap, 'Blur', 0, 100, 1, l.blur, 'px', function (v) { l.blur = v; render(); });
        sliderRow(layersWrap, 'Spread', -40, 40, 1, l.spread, 'px', function (v) { l.spread = v; render(); });
        sliderRow(layersWrap, 'Opacity', 0, 1, 0.01, l.alpha, '', function (v) { l.alpha = v; render(); });
        colorRow(layersWrap, 'Shadow colour', l.color, function (v) { l.color = v; render(); });
        checkRow(layersWrap, 'Inset', l.inset, function (v) { l.inset = v; render(); });
      });
    }
    renderLayers();
    var row = el('div', 'btn-row');
    actionBtn(row, 'Add layer', function () {
      if (state.layers.length >= 5) { TH.toast('Max 5 layers'); return; }
      state.layers.push({ x: 0, y: 10, blur: 20, spread: 0, color: '#000000', alpha: 0.2, inset: false });
      renderLayers(); render();
    });
    s.controls.appendChild(row);
    render();
  }

  function cssRadius(mount) {
    var s = scaffold(mount);
    var state = { tl: 24, tr: 24, br: 24, bl: 24, unit: 'px' };
    var stage = el('div');
    stage.style.cssText = 'min-height:260px;display:flex;align-items:center;justify-content:center;background:var(--bg-soft);border:1px solid var(--border);border-radius:12px';
    var box = el('div');
    box.style.cssText = 'width:220px;height:180px;background:linear-gradient(135deg,#6366f1,#ec4899)';
    stage.appendChild(box);
    s.right.appendChild(stage);
    var out = outBlock(s.right, function () { return cssText(); }, 'border-radius.css');

    function cssValue() {
      return state.tl + state.unit + ' ' + state.tr + state.unit + ' ' +
        state.br + state.unit + ' ' + state.bl + state.unit;
    }
    function cssText() { return 'border-radius: ' + cssValue() + ';'; }
    function render() { box.style.borderRadius = cssValue(); out.set(cssText()); }

    selectRow(s.controls, 'Unit', [
      { value: 'px', label: 'Pixels (px)' },
      { value: '%', label: 'Percent (%)' }
    ], 'px', function (v) { state.unit = v; render(); });
    sliderRow(s.controls, 'Top left', 0, state.unit === '%' ? 100 : 150, 1, 24, state.unit, function (v) { state.tl = v; render(); });
    sliderRow(s.controls, 'Top right', 0, 150, 1, 24, 'px', function (v) { state.tr = v; render(); });
    sliderRow(s.controls, 'Bottom right', 0, 150, 1, 24, 'px', function (v) { state.br = v; render(); });
    sliderRow(s.controls, 'Bottom left', 0, 150, 1, 24, 'px', function (v) { state.bl = v; render(); });
    var row = el('div', 'btn-row');
    actionBtn(row, 'All equal', function () {
      state.tl = state.tr = state.br = state.bl = 24; render();
    }, true);
    s.controls.appendChild(row);
    render();
  }

  function cssTextShadow(mount) {
    var s = scaffold(mount);
    var state = {
      layers: [{ x: 2, y: 2, blur: 0, color: '#000000', alpha: 0.35 }],
      text: 'Shadow',
      color: '#111827'
    };
    var stage = el('div');
    stage.style.cssText = 'min-height:220px;display:flex;align-items:center;justify-content:center;background:var(--bg-soft);border:1px solid var(--border);border-radius:12px;overflow:hidden';
    var sample = el('div');
    sample.style.cssText = 'font-size:72px;font-weight:800;color:' + state.color;
    sample.textContent = state.text;
    stage.appendChild(sample);
    s.right.appendChild(stage);
    var out = outBlock(s.right, function () { return cssText(); }, 'text-shadow.css');

    function cssValue() {
      return state.layers.map(function (l) {
        var rgb = hexToRgb(l.color);
        return l.x + 'px ' + l.y + 'px ' + l.blur + 'px rgba(' + rgb.r + ', ' + rgb.g + ', ' + rgb.b + ', ' + l.alpha + ')';
      }).join(',\n            ');
    }
    function cssText() { return 'text-shadow: ' + cssValue() + ';'; }
    function render() {
      sample.style.textShadow = cssValue();
      sample.style.color = state.color;
      sample.textContent = state.text;
      out.set(cssText());
    }

    var presets = el('div', 'btn-row');
    actionBtn(presets, '3D', function () {
      state.layers = [];
      for (var i = 1; i <= 6; i++) state.layers.push({ x: i, y: i, blur: 0, color: '#000000', alpha: 0.25 });
      renderLayers(); render();
    }, true);
    actionBtn(presets, 'Neo-brutal', function () {
      state.layers = [{ x: 4, y: 4, blur: 0, color: '#000000', alpha: 1 }];
      renderLayers(); render();
    }, true);
    actionBtn(presets, 'Soft glow', function () {
      state.layers = [{ x: 0, y: 0, blur: 18, color: '#6366f1', alpha: 0.8 }];
      renderLayers(); render();
    }, true);
    s.controls.appendChild(presets);

    var layersWrap = el('div');
    s.controls.appendChild(layersWrap);
    function renderLayers() {
      layersWrap.innerHTML = '';
      state.layers.forEach(function (l, i) {
        var head = el('div');
        head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-top:10px';
        head.appendChild(el('b', null, 'Layer ' + (i + 1)));
        var rm = el('button', 'btn secondary', 'Remove');
        rm.type = 'button';
        rm.disabled = state.layers.length <= 1;
        rm.addEventListener('click', function () {
          if (state.layers.length > 1) { state.layers.splice(i, 1); renderLayers(); render(); }
        });
        head.appendChild(rm);
        layersWrap.appendChild(head);
        sliderRow(layersWrap, 'Offset X', -30, 30, 1, l.x, 'px', function (v) { l.x = v; render(); });
        sliderRow(layersWrap, 'Offset Y', -30, 30, 1, l.y, 'px', function (v) { l.y = v; render(); });
        sliderRow(layersWrap, 'Blur', 0, 40, 1, l.blur, 'px', function (v) { l.blur = v; render(); });
        sliderRow(layersWrap, 'Opacity', 0, 1, 0.01, l.alpha, '', function (v) { l.alpha = v; render(); });
        colorRow(layersWrap, 'Shadow colour', l.color, function (v) { l.color = v; render(); });
      });
    }
    renderLayers();
    var row = el('div', 'btn-row');
    actionBtn(row, 'Add layer', function () {
      if (state.layers.length >= 6) { TH.toast('Max 6 layers'); return; }
      state.layers.push({ x: 3, y: 3, blur: 0, color: '#000000', alpha: 0.3 });
      renderLayers(); render();
    });
    s.controls.appendChild(row);
    var textLab = el('label', null, 'Preview text');
    var textInp = el('input');
    textInp.type = 'text'; textInp.value = state.text;
    textInp.addEventListener('input', function () { state.text = textInp.value || 'Shadow'; render(); });
    s.controls.appendChild(textLab);
    s.controls.appendChild(textInp);
    colorRow(s.controls, 'Text colour', state.color, function (v) { state.color = v; render(); });
    render();
  }

  function cssGlass(mount) {
    var s = scaffold(mount);
    var state = { blur: 14, opacity: 0.18, radius: 20, border: 1, borderColor: '#ffffff', borderAlpha: 0.4, saturate: 160 };
    var stage = el('div');
    stage.style.cssText = 'min-height:280px;display:flex;align-items:center;justify-content:center;border-radius:12px;padding:32px;background:linear-gradient(135deg,#f59e0b,#ec4899,#6366f1,#22c55e)';
    var card = el('div');
    card.style.cssText = 'padding:28px 32px;color:#fff;text-align:center;max-width:320px';
    card.innerHTML = '<b style="font-size:1.2rem">Frosted glass card</b><p style="margin:8px 0 0;font-size:.92rem">Backdrop blur lets the gradient shine through while the card stays readable.</p>';
    stage.appendChild(card);
    s.right.appendChild(stage);
    var out = outBlock(s.right, function () { return cssText(); }, 'glassmorphism.css');

    function cssText() {
      return '.glass {\n' +
        '  background: rgba(255, 255, 255, ' + state.opacity + ');\n' +
        '  backdrop-filter: blur(' + state.blur + 'px) saturate(' + state.saturate + '%);\n' +
        '  -webkit-backdrop-filter: blur(' + state.blur + 'px) saturate(' + state.saturate + '%);\n' +
        '  border: ' + state.border + 'px solid rgba(255, 255, 255, ' + state.borderAlpha + ');\n' +
        '  border-radius: ' + state.radius + 'px;\n' +
        '  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.18);\n' +
        '}';
    }
    function render() {
      card.style.background = 'rgba(255,255,255,' + state.opacity + ')';
      card.style.backdropFilter = 'blur(' + state.blur + 'px) saturate(' + state.saturate + '%)';
      card.style.webkitBackdropFilter = 'blur(' + state.blur + 'px) saturate(' + state.saturate + '%)';
      card.style.border = state.border + 'px solid rgba(255,255,255,' + state.borderAlpha + ')';
      card.style.borderRadius = state.radius + 'px';
      card.style.boxShadow = '0 8px 32px rgba(0,0,0,0.18)';
      out.set(cssText());
    }
    sliderRow(s.controls, 'Blur', 0, 30, 1, state.blur, 'px', function (v) { state.blur = v; render(); });
    sliderRow(s.controls, 'Background opacity', 0, 0.6, 0.01, state.opacity, '', function (v) { state.opacity = v; render(); });
    sliderRow(s.controls, 'Saturation', 100, 200, 1, state.saturate, '%', function (v) { state.saturate = v; render(); });
    sliderRow(s.controls, 'Border radius', 0, 40, 1, state.radius, 'px', function (v) { state.radius = v; render(); });
    sliderRow(s.controls, 'Border width', 0, 4, 1, state.border, 'px', function (v) { state.border = v; render(); });
    sliderRow(s.controls, 'Border opacity', 0, 1, 0.01, state.borderAlpha, '', function (v) { state.borderAlpha = v; render(); });
    render();
  }

  function cssNeumo(mount) {
    var s = scaffold(mount);
    var state = { base: '#e0e5ec', distance: 12, intensity: 0.5, style: 'flat', radius: 24 };
    var stage = el('div');
    stage.style.cssText = 'min-height:280px;display:flex;align-items:center;justify-content:center;border-radius:12px;padding:32px';
    var box = el('div');
    box.style.cssText = 'width:200px;height:200px;display:flex;align-items:center;justify-content:center;font-weight:700;color:#6b7280';
    box.textContent = 'Soft UI';
    stage.appendChild(box);
    s.right.appendChild(stage);
    var out = outBlock(s.right, function () { return cssText(); }, 'neumorphism.css');

    function shade(hex, amt) { /* amt: -1..1, negative = darker */
      var rgb = hexToRgb(hex);
      if (amt >= 0) return rgbToHex(rgb.r + (255 - rgb.r) * amt, rgb.g + (255 - rgb.g) * amt, rgb.b + (255 - rgb.b) * amt);
      return rgbToHex(rgb.r * (1 + amt), rgb.g * (1 + amt), rgb.b * (1 + amt));
    }
    function shadows() {
      var light = shade(state.base, state.intensity);
      var dark = shade(state.base, -state.intensity * 0.55);
      var d = state.distance, b = d * 2;
      if (state.style === 'pressed') return 'inset ' + d + 'px ' + d + 'px ' + b + 'px ' + dark + ', inset -' + d + 'px -' + d + 'px ' + b + 'px ' + light;
      return d + 'px ' + d + 'px ' + b + 'px ' + dark + ', -' + d + 'px -' + d + 'px ' + b + 'px ' + light;
    }
    function bg() {
      if (state.style === 'concave') return 'linear-gradient(145deg, ' + shade(state.base, -0.06) + ', ' + shade(state.base, 0.06) + ')';
      if (state.style === 'convex') return 'linear-gradient(145deg, ' + shade(state.base, 0.06) + ', ' + shade(state.base, -0.06) + ')';
      return state.base;
    }
    function cssText() {
      return '.neumo {\n' +
        '  background: ' + bg() + ';\n' +
        '  border-radius: ' + state.radius + 'px;\n' +
        '  box-shadow: ' + shadows() + ';\n' +
        '}';
    }
    function render() {
      stage.style.background = state.base;
      box.style.background = bg();
      box.style.borderRadius = state.radius + 'px';
      box.style.boxShadow = shadows();
      out.set(cssText());
    }
    selectRow(s.controls, 'Style', [
      { value: 'flat', label: 'Flat' },
      { value: 'concave', label: 'Concave' },
      { value: 'convex', label: 'Convex' },
      { value: 'pressed', label: 'Pressed (inset)' }
    ], state.style, function (v) { state.style = v; render(); });
    colorRow(s.controls, 'Base colour', state.base, function (v) { state.base = v; render(); });
    sliderRow(s.controls, 'Distance', 2, 30, 1, state.distance, 'px', function (v) { state.distance = v; render(); });
    sliderRow(s.controls, 'Intensity', 0.1, 1, 0.01, state.intensity, '', function (v) { state.intensity = v; render(); });
    sliderRow(s.controls, 'Border radius', 0, 60, 1, state.radius, 'px', function (v) { state.radius = v; render(); });
    render();
  }

  function cssBrutal(mount) {
    var s = scaffold(mount);
    var state = {
      bg: '#facc15', fg: '#000000', border: 3, radius: 0,
      shX: 6, shY: 6, shColor: '#000000',
      hoverX: 2, hoverY: 2, label: 'Click me'
    };
    var stage = el('div');
    stage.style.cssText = 'min-height:260px;display:flex;align-items:center;justify-content:center;background:var(--bg-soft);border:1px solid var(--border);border-radius:12px';
    var styleEl = el('style');
    s.right.appendChild(styleEl);
    var btn = el('button', null, state.label);
    btn.className = 'th-brutal-btn';
    btn.style.cssText = 'font:inherit;font-weight:800;font-size:1.05rem;padding:14px 28px;cursor:pointer';
    stage.appendChild(btn);
    s.right.appendChild(stage);
    var out = outBlock(s.right, function () { return cssText(); }, 'neo-brutalism.css');

    function cssText() {
      return '.brutal {\n' +
        '  background: ' + state.bg + ';\n' +
        '  color: ' + state.fg + ';\n' +
        '  border: ' + state.border + 'px solid ' + state.fg + ';\n' +
        '  border-radius: ' + state.radius + 'px;\n' +
        '  box-shadow: ' + state.shX + 'px ' + state.shY + 'px 0 ' + state.shColor + ';\n' +
        '  transition: transform .1s ease, box-shadow .1s ease;\n' +
        '}\n' +
        '.brutal:hover {\n' +
        '  transform: translate(' + (state.shX - state.hoverX) + 'px, ' + (state.shY - state.hoverY) + 'px);\n' +
        '  box-shadow: ' + state.hoverX + 'px ' + state.hoverY + 'px 0 ' + state.shColor + ';\n' +
        '}\n' +
        '.brutal:active {\n' +
        '  transform: translate(' + state.shX + 'px, ' + state.shY + 'px);\n' +
        '  box-shadow: 0 0 0 ' + state.shColor + ';\n' +
        '}';
    }
    function render() {
      styleEl.textContent = '.th-brutal-btn{background:' + state.bg + ';color:' + state.fg + ';border:' + state.border + 'px solid ' + state.fg + ';border-radius:' + state.radius + 'px;box-shadow:' + state.shX + 'px ' + state.shY + 'px 0 ' + state.shColor + ';transition:transform .1s ease,box-shadow .1s ease}' +
        '.th-brutal-btn:hover{transform:translate(' + (state.shX - state.hoverX) + 'px,' + (state.shY - state.hoverY) + 'px);box-shadow:' + state.hoverX + 'px ' + state.hoverY + 'px 0 ' + state.shColor + '}' +
        '.th-brutal-btn:active{transform:translate(' + state.shX + 'px,' + state.shY + 'px);box-shadow:0 0 0 ' + state.shColor + '}';
      btn.textContent = state.label;
      out.set(cssText());
    }
    colorRow(s.controls, 'Background', state.bg, function (v) { state.bg = v; render(); });
    colorRow(s.controls, 'Text / border colour', state.fg, function (v) { state.fg = v; render(); });
    colorRow(s.controls, 'Shadow colour', state.shColor, function (v) { state.shColor = v; render(); });
    sliderRow(s.controls, 'Border width', 1, 6, 1, state.border, 'px', function (v) { state.border = v; render(); });
    sliderRow(s.controls, 'Border radius', 0, 24, 1, state.radius, 'px', function (v) { state.radius = v; render(); });
    sliderRow(s.controls, 'Shadow X', 0, 14, 1, state.shX, 'px', function (v) { state.shX = v; render(); });
    sliderRow(s.controls, 'Shadow Y', 0, 14, 1, state.shY, 'px', function (v) { state.shY = v; render(); });
    sliderRow(s.controls, 'Hover shadow X', 0, 8, 1, state.hoverX, 'px', function (v) { state.hoverX = v; render(); });
    sliderRow(s.controls, 'Hover shadow Y', 0, 8, 1, state.hoverY, 'px', function (v) { state.hoverY = v; render(); });
    var lab = el('label', null, 'Button label');
    var inp = el('input');
    inp.type = 'text'; inp.value = state.label;
    inp.addEventListener('input', function () { state.label = inp.value || 'Click me'; render(); });
    s.controls.appendChild(lab);
    s.controls.appendChild(inp);
    render();
  }

  function cssButton(mount) {
    var s = scaffold(mount);
    var state = {
      variant: 'solid', bg: '#4f46e5', fg: '#ffffff',
      padX: 24, padY: 12, radius: 10, fontSize: 16, label: 'Get started'
    };
    var stage = el('div');
    stage.style.cssText = 'min-height:240px;display:flex;align-items:center;justify-content:center;background:var(--bg-soft);border:1px solid var(--border);border-radius:12px';
    var styleEl = el('style');
    s.right.appendChild(styleEl);
    var btn = el('button', null, state.label);
    btn.className = 'th-btn';
    btn.style.cssText = 'font:inherit;cursor:pointer;font-weight:600';
    stage.appendChild(btn);
    s.right.appendChild(stage);
    var out = outBlock(s.right, function () { return cssText(); }, 'button.css');

    function variantCss() {
      if (state.variant === 'outline') {
        return '  background: transparent;\n  color: ' + state.bg + ';\n  border: 2px solid ' + state.bg + ';\n';
      }
      if (state.variant === 'soft') {
        var rgb = hexToRgb(state.bg);
        return '  background: rgba(' + rgb.r + ', ' + rgb.g + ', ' + rgb.b + ', 0.12);\n  color: ' + state.bg + ';\n  border: 2px solid transparent;\n';
      }
      if (state.variant === 'neo-brutal') {
        return '  background: ' + state.bg + ';\n  color: ' + state.fg + ';\n  border: 2px solid #000;\n  box-shadow: 4px 4px 0 #000;\n';
      }
      return '  background: ' + state.bg + ';\n  color: ' + state.fg + ';\n  border: 2px solid transparent;\n';
    }
    function hoverCss() {
      if (state.variant === 'outline') return '  background: ' + state.bg + ';\n  color: #fff;\n';
      if (state.variant === 'soft') {
        var rgb = hexToRgb(state.bg);
        return '  background: rgba(' + rgb.r + ', ' + rgb.g + ', ' + rgb.b + ', 0.22);\n';
      }
      if (state.variant === 'neo-brutal') return '  transform: translate(2px, 2px);\n  box-shadow: 2px 2px 0 #000;\n';
      return '  filter: brightness(1.1);\n';
    }
    function cssText() {
      return '.btn-custom {\n' +
        '  font-size: ' + state.fontSize + 'px;\n' +
        '  font-weight: 600;\n' +
        '  padding: ' + state.padY + 'px ' + state.padX + 'px;\n' +
        '  border-radius: ' + state.radius + 'px;\n' +
        '  cursor: pointer;\n' +
        variantCss() +
        '  transition: all .15s ease;\n' +
        '}\n' +
        '.btn-custom:hover {\n' + hoverCss() + '}';
    }
    function render() {
      var v = variantCss().replace(/\n/g, '').replace(/  /g, '');
      var hover = hoverCss().replace(/\n/g, '').replace(/  /g, '');
      styleEl.textContent = '.th-btn{font-size:' + state.fontSize + 'px;padding:' + state.padY + 'px ' + state.padX + 'px;border-radius:' + state.radius + 'px;' + v + 'transition:all .15s ease}' +
        '.th-btn:hover{' + hover + '}';
      btn.textContent = state.label;
      out.set(cssText());
    }
    selectRow(s.controls, 'Variant', [
      { value: 'solid', label: 'Solid' },
      { value: 'outline', label: 'Outline' },
      { value: 'soft', label: 'Soft (tinted)' },
      { value: 'neo-brutal', label: 'Neo-brutal' }
    ], state.variant, function (v) { state.variant = v; render(); });
    colorRow(s.controls, 'Background / accent', state.bg, function (v) { state.bg = v; render(); });
    colorRow(s.controls, 'Text colour', state.fg, function (v) { state.fg = v; render(); });
    sliderRow(s.controls, 'Padding X', 8, 48, 1, state.padX, 'px', function (v) { state.padX = v; render(); });
    sliderRow(s.controls, 'Padding Y', 4, 28, 1, state.padY, 'px', function (v) { state.padY = v; render(); });
    sliderRow(s.controls, 'Border radius', 0, 40, 1, state.radius, 'px', function (v) { state.radius = v; render(); });
    sliderRow(s.controls, 'Font size', 12, 24, 1, state.fontSize, 'px', function (v) { state.fontSize = v; render(); });
    var lab = el('label', null, 'Button label');
    var inp = el('input');
    inp.type = 'text'; inp.value = state.label;
    inp.addEventListener('input', function () { state.label = inp.value || 'Button'; render(); });
    s.controls.appendChild(lab);
    s.controls.appendChild(inp);
    render();
  }

  function cssBlob(mount) {
    var s = scaffold(mount);
    /* border-radius: a% b% c% d% / e% f% g% h% */
    var state = { v: [58, 42, 63, 37, 45, 55, 48, 52], color: '#6366f1' };
    var labels = ['Top-left H', 'Top-right H', 'Bottom-right H', 'Bottom-left H',
      'Top-left V', 'Top-right V', 'Bottom-right V', 'Bottom-left V'];
    var stage = el('div');
    stage.style.cssText = 'min-height:300px;display:flex;align-items:center;justify-content:center;background:var(--bg-soft);border:1px solid var(--border);border-radius:12px';
    var blob = el('div');
    blob.style.cssText = 'width:240px;height:240px';
    stage.appendChild(blob);
    s.right.appendChild(stage);
    var out = outBlock(s.right, function () { return cssText(); }, 'blob.css');

    function cssValue() {
      return state.v.slice(0, 4).join('% ') + '% / ' + state.v.slice(4).join('% ') + '%';
    }
    function cssText() { return 'border-radius: ' + cssValue() + ';'; }
    function render() {
      blob.style.background = state.color;
      blob.style.borderRadius = cssValue();
      out.set(cssText());
    }
    labels.forEach(function (lab, i) {
      sliderRow(s.controls, lab, 0, 100, 1, state.v[i], '%', function (v) { state.v[i] = v; render(); });
    });
    colorRow(s.controls, 'Blob colour', state.color, function (v) { state.color = v; render(); });
    var row = el('div', 'btn-row');
    actionBtn(row, 'Randomize', function () {
      for (var i = 0; i < 8; i++) state.v[i] = 25 + Math.floor(Math.random() * 55);
      render();
    });
    s.controls.appendChild(row);
    render();
  }

  function cssNoise(mount) {
    var s = scaffold(mount);
    var state = { size: 200, opacity: 0.5, frequency: 0.9, octaves: 2, color: '#000000' };
    var stage = el('div');
    stage.style.cssText = 'min-height:240px;border:1px solid var(--border);border-radius:12px;background:#f8fafc';
    s.right.appendChild(stage);
    var out = outBlock(s.right, function () { return cssText(); }, 'noise.css');

    function svgUri() {
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + state.size + '" height="' + state.size + '">' +
        '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="' + state.frequency + '" numOctaves="' + state.octaves + '" stitchTiles="stitch"/>' +
        '<feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ' + state.opacity + ' 0"/></filter>' +
        '<rect width="100%" height="100%" filter="url(#n)"/></svg>';
      return 'data:image/svg+xml,' + encodeURIComponent(svg);
    }
    function cssText() {
      return 'background-image: url("' + svgUri() + '");';
    }
    function render() {
      stage.style.backgroundImage = 'url("' + svgUri() + '")';
      out.set(cssText());
    }
    sliderRow(s.controls, 'Tile size', 50, 400, 10, state.size, 'px', function (v) { state.size = v; render(); });
    sliderRow(s.controls, 'Opacity', 0.05, 1, 0.01, state.opacity, '', function (v) { state.opacity = v; render(); });
    sliderRow(s.controls, 'Grain frequency', 0.1, 2, 0.05, state.frequency, '', function (v) { state.frequency = v; render(); });
    sliderRow(s.controls, 'Octaves', 1, 5, 1, state.octaves, '', function (v) { state.octaves = v; render(); });
    TH.showNotice(s.box, 'The grain is a tiny inline SVG (feTurbulence) encoded as a data URI — no image file needed. Overlay it on any background with background-blend-mode or an absolutely positioned layer.');
    render();
  }

  function cssClamp(mount) {
    var s = scaffold(mount);
    var state = { min: 16, max: 32, minVw: 320, maxVw: 1280, simVw: 768 };
    var stage = el('div');
    stage.style.cssText = 'min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:var(--bg-soft);border:1px solid var(--border);border-radius:12px;padding:20px;text-align:center';
    var sample = el('div', null, 'Fluid text');
    sample.style.cssText = 'font-weight:700;line-height:1.2';
    var simNote = el('div', 'small muted');
    stage.appendChild(sample);
    stage.appendChild(simNote);
    s.right.appendChild(stage);
    var out = outBlock(s.right, function () { return cssText(); }, 'clamp.css');

    function fluid() {
      var slope = (state.max - state.min) / (state.maxVw - state.minVw) * 100;
      var intercept = state.min - slope * state.minVw / 100;
      return { slope: round(slope, 4), intercept: round(intercept, 2) };
    }
    function cssText() {
      var f = fluid();
      return '/* fluid size: ' + state.min + 'px at ' + state.minVw + 'px viewport → ' +
        state.max + 'px at ' + state.maxVw + 'px viewport */\n' +
        'font-size: clamp(' + state.min + 'px, ' + f.intercept + 'px + ' + f.slope + 'vw, ' + state.max + 'px);';
    }
    function render() {
      var t = clampNum(state.simVw, state.minVw, state.maxVw);
      var px = state.min + (state.max - state.min) * (t - state.minVw) / (state.maxVw - state.minVw);
      sample.style.fontSize = round(px, 1) + 'px';
      simNote.textContent = 'Simulated viewport ' + state.simVw + 'px → ' + round(px, 1) + 'px (clamped to ' + state.min + '–' + state.max + 'px)';
      out.set(cssText());
    }
    numberRow(s.controls, 'Min size (px)', state.min, 4, 200, function (v) { state.min = v; render(); });
    numberRow(s.controls, 'Max size (px)', state.max, 4, 200, function (v) { state.max = v; render(); });
    numberRow(s.controls, 'Min viewport (px)', state.minVw, 200, 2000, function (v) { state.minVw = v; render(); });
    numberRow(s.controls, 'Max viewport (px)', state.maxVw, 200, 3000, function (v) { state.maxVw = v; render(); });
    sliderRow(s.controls, 'Simulate viewport width', 320, 1600, 10, state.simVw, 'px', function (v) { state.simVw = v; render(); });
    render();
  }

  function cssTypeScale(mount) {
    var s = scaffold(mount);
    var state = { base: 16, ratio: 1.25 };
    var RATIOS = [
      { value: '1.067', label: '1.067 — Minor second' },
      { value: '1.125', label: '1.125 — Major second' },
      { value: '1.2', label: '1.200 — Minor third' },
      { value: '1.25', label: '1.250 — Major third' },
      { value: '1.333', label: '1.333 — Perfect fourth' },
      { value: '1.414', label: '1.414 — Augmented fourth' },
      { value: '1.5', label: '1.500 — Perfect fifth' },
      { value: '1.618', label: '1.618 — Golden ratio' }
    ];
    var stage = el('div');
    stage.style.cssText = 'background:#fff;border:1px solid var(--border);border-radius:12px;padding:20px 24px';
    s.right.appendChild(stage);
    var out = outBlock(s.right, function () { return cssText(); }, 'type-scale.css');

    function sizes() {
      var out = {};
      ['h6', 'h5', 'h4', 'h3', 'h2', 'h1'].forEach(function (tag, i) {
        out[tag] = round(state.base * Math.pow(state.ratio, i), 2);
      });
      out.body = state.base;
      out.small = round(state.base / state.ratio, 2);
      return out;
    }
    function cssText() {
      var sz = sizes();
      return ':root {\n' +
        '  --text-base: ' + state.base + 'px;\n' +
        '  --text-small: ' + sz.small + 'px;\n' +
        '  --text-h6: ' + sz.h6 + 'px;\n' +
        '  --text-h5: ' + sz.h5 + 'px;\n' +
        '  --text-h4: ' + sz.h4 + 'px;\n' +
        '  --text-h3: ' + sz.h3 + 'px;\n' +
        '  --text-h2: ' + sz.h2 + 'px;\n' +
        '  --text-h1: ' + sz.h1 + 'px;\n' +
        '}\n' +
        'h1 { font-size: var(--text-h1); }\n' +
        'h2 { font-size: var(--text-h2); }\n' +
        'h3 { font-size: var(--text-h3); }\n' +
        'h4 { font-size: var(--text-h4); }\n' +
        'h5 { font-size: var(--text-h5); }\n' +
        'h6 { font-size: var(--text-h6); }';
    }
    function render() {
      var sz = sizes();
      stage.innerHTML = '';
      ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].forEach(function (tag) {
        var h = el(tag, null, 'Heading ' + tag.toUpperCase() + ' — ' + sz[tag] + 'px');
        h.style.cssText = 'font-size:' + sz[tag] + 'px;margin:6px 0;line-height:1.2';
        stage.appendChild(h);
      });
      var p = el('p', null, 'Body text — ' + state.base + 'px. The quick brown fox jumps over the lazy dog.');
      p.style.cssText = 'font-size:' + state.base + 'px;margin:10px 0 0';
      stage.appendChild(p);
      var sm = el('p', 'small muted', 'Small text — ' + sz.small + 'px');
      sm.style.cssText = 'font-size:' + sz.small + 'px;margin:6px 0 0';
      stage.appendChild(sm);
      out.set(cssText());
    }
    numberRow(s.controls, 'Base size (px)', state.base, 8, 32, function (v) { state.base = v; render(); });
    selectRow(s.controls, 'Scale ratio', RATIOS, '1.25', function (v) { state.ratio = parseFloat(v); render(); });
    sliderRow(s.controls, 'Ratio (fine tune)', 1.05, 2, 0.001, state.ratio, '', function (v) { state.ratio = v; render(); });
    render();
  }

  function cssSpacing(mount) {
    var s = scaffold(mount);
    var state = { base: 8, steps: 8, unit: 'rem' };
    var stage = el('div');
    stage.style.cssText = 'background:#fff;border:1px solid var(--border);border-radius:12px;padding:20px';
    s.right.appendChild(stage);
    var out = outBlock(s.right, function () { return cssText(); }, 'spacing.css');

    function tokenValue(i) {
      var px = state.base * i;
      return state.unit === 'rem' ? round(px / 16, 3) + 'rem' : px + 'px';
    }
    function cssText() {
      var lines = [':root {'];
      for (var i = 1; i <= state.steps; i++) lines.push('  --space-' + i + ': ' + tokenValue(i) + ';');
      lines.push('}');
      return lines.join('\n');
    }
    function render() {
      stage.innerHTML = '';
      for (var i = 1; i <= state.steps; i++) {
        var row = el('div');
        row.style.cssText = 'display:flex;align-items:center;gap:12px;margin:6px 0';
        var lab = el('span', 'mono');
        lab.style.cssText = 'width:110px;font-size:.85rem';
        lab.textContent = '--space-' + i + ' · ' + tokenValue(i);
        var bar = el('div');
        bar.style.cssText = 'height:14px;background:linear-gradient(90deg,#6366f1,#ec4899);border-radius:3px;width:' + Math.min(state.base * i, 320) + 'px';
        row.appendChild(lab);
        row.appendChild(bar);
        stage.appendChild(row);
      }
      out.set(cssText());
    }
    numberRow(s.controls, 'Base step (px)', state.base, 2, 16, function (v) { state.base = v; render(); });
    sliderRow(s.controls, 'Number of steps', 4, 16, 1, state.steps, '', function (v) { state.steps = v; render(); });
    selectRow(s.controls, 'Unit', [
      { value: 'rem', label: 'rem (base 16px)' },
      { value: 'px', label: 'px' }
    ], 'rem', function (v) { state.unit = v; render(); });
    render();
  }

  var FONT_STACKS = [
    { value: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', label: 'System UI (sans)' },
    { value: 'Georgia, "Times New Roman", serif', label: 'Georgia (serif)' },
    { value: '"Palatino Linotype", Palatino, serif', label: 'Palatino (serif)' },
    { value: '"Trebuchet MS", Verdana, sans-serif', label: 'Trebuchet MS (sans)' },
    { value: '"Segoe UI", Tahoma, sans-serif', label: 'Segoe UI (sans)' },
    { value: 'Arial, Helvetica, sans-serif', label: 'Arial (sans)' },
    { value: '"Courier New", Courier, monospace', label: 'Courier New (mono)' },
    { value: '"SF Mono", Consolas, "Liberation Mono", monospace', label: 'Consolas / SF Mono' }
  ];
  function cssFontPairing(mount) {
    var s = scaffold(mount);
    var state = {
      heading: 'Georgia, "Times New Roman", serif',
      body: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
    };
    var stage = el('div');
    stage.style.cssText = 'background:#fff;border:1px solid var(--border);border-radius:12px;padding:24px 28px';
    s.right.appendChild(stage);
    var out = outBlock(s.right, function () { return cssText(); }, 'font-pairing.css');

    function cssText() {
      return 'h1, h2, h3, h4, h5, h6 {\n  font-family: ' + state.heading + ';\n}\n\n' +
        'body {\n  font-family: ' + state.body + ';\n}';
    }
    function render() {
      stage.innerHTML = '';
      var h = el('h2', null, 'The quick brown fox jumps over the lazy dog');
      h.style.cssText = 'font-family:' + state.heading + ';margin:0 0 10px;line-height:1.25';
      var p1 = el('p', null, 'Body copy in the paired font. Pack my box with five dozen liquor jugs — a sentence that uses every letter of the alphabet, so you can judge the full character set at a glance.');
      p1.style.cssText = 'font-family:' + state.body + ';line-height:1.6;margin:0 0 8px';
      var p2 = el('p', 'small muted', 'Small / caption text — 0.85rem, same body stack.');
      p2.style.cssText = 'font-family:' + state.body + ';font-size:.85rem;line-height:1.5;margin:0';
      stage.appendChild(h);
      stage.appendChild(p1);
      stage.appendChild(p2);
      out.set(cssText());
    }
    selectRow(s.controls, 'Heading font', FONT_STACKS, state.heading, function (v) { state.heading = v; render(); });
    selectRow(s.controls, 'Body font', FONT_STACKS, state.body, function (v) { state.body = v; render(); });
    var row = el('div', 'btn-row');
    actionBtn(row, 'Try a classic pairing', function () {
      state.heading = 'Georgia, "Times New Roman", serif';
      state.body = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      render();
    }, true);
    actionBtn(row, 'Try a mono pairing', function () {
      state.heading = '"SF Mono", Consolas, "Liberation Mono", monospace';
      state.body = 'Arial, Helvetica, sans-serif';
      render();
    }, true);
    s.controls.appendChild(row);
    TH.showNotice(s.box, 'All fonts are system stacks — they render everywhere with no webfont download.');
    render();
  }

  var CSSGEN = {
    gradient: cssGradient,
    shadow: cssShadow,
    radius: cssRadius,
    'text-shadow': cssTextShadow,
    glass: cssGlass,
    neumo: cssNeumo,
    brutal: cssBrutal,
    button: cssButton,
    blob: cssBlob,
    noise: cssNoise,
    clamp: cssClamp,
    'type-scale': cssTypeScale,
    spacing: cssSpacing,
    'font-pairing': cssFontPairing
  };

  TH.Engines.cssgen = {
    mount: function (mountEl, tool, params) {
      var kind = params && params.kind;
      var fn = CSSGEN[kind];
      if (!fn) {
        TH.showError(mountEl, 'Unknown cssgen kind: ' + kind);
        return;
      }
      fn(mountEl);
    }
  };

  /* ============================== color ============================== */

  function colorPicker(mount) {
    var s = scaffold(mount);
    var state = { hex: '#6366f1' };
    var preview = el('div');
    preview.style.cssText = 'height:120px;border-radius:12px;border:1px solid var(--border);margin-bottom:14px';
    s.right.appendChild(preview);
    var tableWrap = el('div', 'table-wrap');
    var table = el('table', 'data');
    tableWrap.appendChild(table);
    s.right.appendChild(tableWrap);
    var out = outBlock(s.right, function () { return cssText(); }, 'color.css');

    function cssText() {
      var rgb = hexToRgb(state.hex);
      return '--color: ' + state.hex + ';\n' +
        '--color-rgb: ' + rgb.r + ', ' + rgb.g + ', ' + rgb.b + ';';
    }
    function render() {
      preview.style.background = state.hex;
      var rgb = hexToRgb(state.hex);
      var hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
      var hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
      var ok = rgbToOklch(rgb.r, rgb.g, rgb.b);
      var rows = [
        ['HEX', state.hex.toUpperCase()],
        ['RGB', 'rgb(' + rgb.r + ', ' + rgb.g + ', ' + rgb.b + ')'],
        ['HSL', 'hsl(' + round(hsl.h, 1) + ', ' + round(hsl.s, 1) + '%, ' + round(hsl.l, 1) + '%)'],
        ['HSV', 'hsv(' + round(hsv.h, 1) + ', ' + round(hsv.s, 1) + '%, ' + round(hsv.v, 1) + '%)'],
        ['OKLCH', 'oklch(' + round(ok.l * 100, 2) + '% ' + round(ok.c, 4) + ' ' + round(ok.h, 1) + ')']
      ];
      table.innerHTML = '';
      var head = el('tr');
      head.appendChild(el('th', null, 'Format'));
      head.appendChild(el('th', null, 'Value'));
      head.appendChild(el('th', null, ''));
      table.appendChild(head);
      rows.forEach(function (r) {
        var tr = el('tr');
        tr.appendChild(el('td', null, r[0]));
        var td = el('td', 'mono', r[1]);
        tr.appendChild(td);
        var btnTd = el('td');
        var b = el('button', 'btn secondary', 'Copy');
        b.type = 'button';
        b.style.cssText = 'padding:4px 10px;font-size:.8rem';
        b.addEventListener('click', function () { TH.copyText(r[1]); });
        btnTd.appendChild(b);
        tr.appendChild(btnTd);
        table.appendChild(tr);
      });
      out.set(cssText());
    }
    colorRow(s.controls, 'Pick a colour', state.hex, function (v) { state.hex = v; render(); });
    var hexLab = el('label', null, 'HEX value');
    var hexInp = el('input');
    hexInp.type = 'text'; hexInp.value = state.hex; hexInp.maxLength = 7;
    hexInp.addEventListener('input', function () {
      if (/^#[0-9a-fA-F]{6}$/.test(hexInp.value)) { state.hex = hexInp.value.toLowerCase(); render(); }
    });
    s.controls.appendChild(hexLab);
    s.controls.appendChild(hexInp);
    var row = el('div', 'btn-row');
    ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899'].forEach(function (c) {
      var sw = el('button', 'btn secondary', c);
      sw.type = 'button';
      sw.style.cssText = 'background:' + c + ';color:#fff;border-color:transparent';
      sw.addEventListener('click', function () { state.hex = c; hexInp.value = c; render(); });
      row.appendChild(sw);
    });
    s.controls.appendChild(row);
    render();
  }

  function colorPalette(mount) {
    var s = scaffold(mount);
    var state = { hex: '#6366f1', harmony: 'complementary' };
    var swWrap = el('div');
    s.right.appendChild(swWrap);
    var scaleWrap = el('div');
    s.right.appendChild(scaleWrap);
    var out = outBlock(s.right, function () { return cssText(); }, 'palette.css');
    var current = [];

    function harmonyColors() {
      var base = state.hex;
      switch (state.harmony) {
        case 'complementary': return [
          { hex: base, label: 'Base' },
          { hex: shiftHue(base, 180), label: 'Complement' }
        ];
        case 'analogous': return [
          { hex: shiftHue(base, -30), label: '−30°' },
          { hex: base, label: 'Base' },
          { hex: shiftHue(base, 30), label: '+30°' }
        ];
        case 'triadic': return [
          { hex: base, label: 'Base' },
          { hex: shiftHue(base, 120), label: '+120°' },
          { hex: shiftHue(base, 240), label: '+240°' }
        ];
        case 'tetradic': return [
          { hex: base, label: 'Base' },
          { hex: shiftHue(base, 90), label: '+90°' },
          { hex: shiftHue(base, 180), label: '+180°' },
          { hex: shiftHue(base, 270), label: '+270°' }
        ];
        case 'shades-tints': return [
          { hex: lighten(base, 40), label: 'Tint +40' },
          { hex: lighten(base, 20), label: 'Tint +20' },
          { hex: base, label: 'Base' },
          { hex: lighten(base, -20), label: 'Shade −20' },
          { hex: lighten(base, -40), label: 'Shade −40' }
        ];
        default: return [{ hex: base, label: 'Base' }];
      }
    }
    function fullScale() {
      /* 50–900 style scale: light tints down to dark shades of the base. */
      var steps = [95, 90, 80, 70, 60, 50, 40, 30, 20, 10];
      var names = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900'];
      return steps.map(function (light, i) {
        var rgb = hexToRgb(state.hex);
        var hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
        var c = hslToRgb(hsl.h, hsl.s, light);
        return { hex: rgbToHex(c.r, c.g, c.b), label: names[i] };
      });
    }
    function cssText() {
      var lines = current.map(function (c, i) {
        return '--palette-' + (i + 1) + ': ' + c.hex + ';  /* ' + (c.label || '') + ' */';
      });
      return lines.join('\n');
    }
    function render() {
      swWrap.innerHTML = '';
      swWrap.appendChild(el('h3', null, 'Harmony — ' + state.harmony));
      current = harmonyColors();
      swatchGrid(swWrap, current);
      scaleWrap.innerHTML = '';
      scaleWrap.appendChild(el('h3', null, 'Full scale (50–900)'));
      swatchGrid(scaleWrap, fullScale());
      out.set(cssText());
    }
    colorRow(s.controls, 'Base colour', state.hex, function (v) { state.hex = v; render(); });
    selectRow(s.controls, 'Harmony', [
      { value: 'complementary', label: 'Complementary' },
      { value: 'analogous', label: 'Analogous' },
      { value: 'triadic', label: 'Triadic' },
      { value: 'tetradic', label: 'Tetradic' },
      { value: 'shades-tints', label: 'Shades & tints' }
    ], state.harmony, function (v) { state.harmony = v; render(); });
    render();
  }

  function colorContrast(mount) {
    var s = scaffold(mount);
    var state = { fg: '#111827', bg: '#ffffff' };
    var stage = el('div');
    stage.style.cssText = 'border:1px solid var(--border);border-radius:12px;padding:24px;text-align:center';
    var big = el('div', null, 'Large text (18pt+)');
    big.style.cssText = 'font-size:28px;font-weight:700;margin-bottom:8px';
    var normal = el('p', null, 'Normal body text — the quick brown fox jumps over the lazy dog. 1234567890');
    normal.style.cssText = 'font-size:16px;margin:0';
    stage.appendChild(big);
    stage.appendChild(normal);
    s.right.appendChild(stage);
    var stats = el('div', 'result-grid');
    s.right.appendChild(stats);
    var out = outBlock(s.right, function () { return cssText(); }, 'contrast.css');

    function cssText() {
      return '/* contrast ' + round(contrastRatio(state.fg, state.bg), 2) + ':1 */\n' +
        'color: ' + state.fg + ';\nbackground: ' + state.bg + ';';
    }
    function passFail(ok) { return ok ? 'PASS ✓' : 'FAIL ✗'; }
    function render() {
      var ratio = contrastRatio(state.fg, state.bg);
      stage.style.background = state.bg;
      big.style.color = state.fg;
      normal.style.color = state.fg;
      stats.innerHTML = '';
      var r = el('div', 'stat');
      r.appendChild(el('b', null, round(ratio, 2) + ' : 1'));
      r.appendChild(el('span', null, 'WCAG 2.1 contrast ratio'));
      stats.appendChild(r);
      [
        ['AA normal (4.5:1)', ratio >= 4.5],
        ['AAA normal (7:1)', ratio >= 7],
        ['AA large (3:1)', ratio >= 3],
        ['AAA large (4.5:1)', ratio >= 4.5]
      ].forEach(function (c) {
        var d = el('div', 'stat');
        d.appendChild(el('b', null, passFail(c[1])));
        d.appendChild(el('span', null, c[0]));
        stats.appendChild(d);
      });
      out.set(cssText());
    }
    colorRow(s.controls, 'Text colour', state.fg, function (v) { state.fg = v; render(); });
    colorRow(s.controls, 'Background colour', state.bg, function (v) { state.bg = v; render(); });
    var row = el('div', 'btn-row');
    actionBtn(row, 'Swap colours', function () {
      var t = state.fg; state.fg = state.bg; state.bg = t; render();
    }, true);
    s.controls.appendChild(row);
    render();
  }

  function colorBlindness(mount) {
    var s = scaffold(mount);
    var state = { hex: '#e11d48' };
    var SAMPLES = [
      { hex: '#dc2626', label: 'Red' },
      { hex: '#16a34a', label: 'Green' },
      { hex: '#2563eb', label: 'Blue' },
      { hex: '#eab308', label: 'Yellow' },
      { hex: '#9333ea', label: 'Purple' },
      { hex: '#ea580c', label: 'Orange' }
    ];
    TH.showNotice(s.box, 'Simulation only: these are standard approximation matrices (Machado et al., 2009), not a medical diagnosis of how any individual sees colour.');
    var tableWrap = el('div', 'table-wrap');
    var table = el('table', 'data');
    tableWrap.appendChild(table);
    s.right.appendChild(tableWrap);
    var out = outBlock(s.right, function () { return cssText(); }, 'color-blindness.txt');
    var kinds = ['protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'];

    function cssText() {
      var lines = ['Base colour: ' + state.hex];
      kinds.forEach(function (k) {
        lines.push(k + ': ' + simulateBlindness(state.hex, k));
      });
      return lines.join('\n');
    }
    function render() {
      table.innerHTML = '';
      var head = el('tr');
      head.appendChild(el('th', null, 'Colour'));
      kinds.forEach(function (k) { head.appendChild(el('th', null, k)); });
      table.appendChild(head);
      var all = [{ hex: state.hex, label: 'Your colour' }].concat(SAMPLES);
      all.forEach(function (c) {
        var tr = el('tr');
        var td0 = el('td');
        var sw = el('span');
        sw.style.cssText = 'display:inline-block;width:16px;height:16px;border-radius:4px;background:' + c.hex + ';vertical-align:-3px;margin-right:6px;border:1px solid rgba(0,0,0,.15)';
        td0.appendChild(sw);
        td0.appendChild(document.createTextNode(c.label + ' ' + c.hex));
        tr.appendChild(td0);
        kinds.forEach(function (k) {
          var sim = simulateBlindness(c.hex, k);
          var td = el('td');
          var s2 = el('span');
          s2.style.cssText = 'display:inline-block;width:16px;height:16px;border-radius:4px;background:' + sim + ';vertical-align:-3px;margin-right:6px;border:1px solid rgba(0,0,0,.15)';
          td.appendChild(s2);
          td.appendChild(document.createTextNode(sim));
          tr.appendChild(td);
        });
        table.appendChild(tr);
      });
      out.set(cssText());
    }
    colorRow(s.controls, 'Your colour', state.hex, function (v) { state.hex = v; render(); });
    render();
  }

  function colorExtractor(mount) {
    var s = scaffold(mount);
    var state = { colors: [], count: 8 };
    var drop = el('div', 'dropzone', 'Drop an image here or click to choose');
    var fileInp = el('input');
    fileInp.type = 'file';
    fileInp.accept = 'image/*';
    drop.appendChild(fileInp);
    s.right.appendChild(drop);
    var imgPrev = el('img', 'preview');
    imgPrev.style.display = 'none';
    s.right.appendChild(imgPrev);
    var swWrap = el('div');
    s.right.appendChild(swWrap);
    var out = outBlock(s.right, function () { return cssText(); }, 'palette-from-image.css');
    out.set('/* upload an image to extract its dominant colours */');

    function cssText() {
      if (!state.colors.length) return '/* upload an image to extract its dominant colours */';
      return state.colors.map(function (c, i) {
        return '--extracted-' + (i + 1) + ': ' + c.hex + ';  /* ' + c.pct + '% of pixels */';
      }).join('\n');
    }
    function extract(img) {
      try {
        var maxSide = 100;
        var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * scale));
        var h = Math.max(1, Math.round(img.height * scale));
        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        var data = ctx.getImageData(0, 0, w, h).data;
        /* Simple frequency bucketing: quantise each channel to 16 levels. */
        var buckets = {};
        var total = 0;
        for (var i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue; /* skip transparent pixels */
          var r = data[i] >> 4, g = data[i + 1] >> 4, b = data[i + 2] >> 4;
          var key = r + ',' + g + ',' + b;
          buckets[key] = (buckets[key] || 0) + 1;
          total++;
        }
        var sorted = Object.keys(buckets).map(function (k) {
          var parts = k.split(',').map(Number);
          return {
            hex: rgbToHex(parts[0] * 16 + 8, parts[1] * 16 + 8, parts[2] * 16 + 8),
            n: buckets[k]
          };
        }).sort(function (a, b) { return b.n - a.n; });
        state.colors = sorted.slice(0, state.count).map(function (c) {
          var pct = total ? round(c.n / total * 100, 1) : 0;
          return { hex: c.hex, label: pct + '% of pixels', pct: pct };
        });
        swWrap.innerHTML = '';
        if (state.colors.length) {
          swWrap.appendChild(el('h3', null, 'Dominant colours — click a swatch to copy its HEX'));
          swatchGrid(swWrap, state.colors);
        }
        out.set(cssText());
      } catch (e) {
        TH.showError(s.box, 'Could not read this image: ' + e.message);
      }
    }
    TH.wireDropzone(drop, fileInp, function (files) {
      var file = files[0];
      if (!file || !file.type || file.type.indexOf('image/') !== 0) {
        TH.showError(s.box, 'Please choose an image file.');
        return;
      }
      TH.loadImageFile(file).then(function (res) {
        imgPrev.src = res.url;
        imgPrev.style.display = 'block';
        extract(res.img);
      }).catch(function (e) {
        TH.showError(s.box, 'Could not load image: ' + e.message);
      });
    });
    sliderRow(s.controls, 'Colours to show', 3, 12, 1, state.count, '', function (v) {
      state.count = v;
      if (imgPrev.src) {
        var img = new Image();
        img.onload = function () { extract(img); };
        img.src = imgPrev.src;
      }
    });
    TH.showNotice(s.box, 'Colours are found by simple frequency bucketing of downscaled pixels — a fast approximation, not full k-means clustering. Images are processed locally in your browser and never uploaded.');
  }

  var COLOR = {
    picker: colorPicker,
    palette: colorPalette,
    contrast: colorContrast,
    blindness: colorBlindness,
    extractor: colorExtractor
  };

  TH.Engines.color = {
    mount: function (mountEl, tool, params) {
      var op = params && params.op;
      var fn = COLOR[op];
      if (!fn) {
        TH.showError(mountEl, 'Unknown color op: ' + op);
        return;
      }
      fn(mountEl);
    }
  };
})();
