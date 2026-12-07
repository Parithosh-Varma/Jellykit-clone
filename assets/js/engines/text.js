/* engines/text.js — TEXT engine group for the jellykit-clone static site.
   Registers TH.Engines.text2text, .text2stats, .textdiff, .textgen, .markdown,
   .htmlcss, .xml, .yaml, .sql, .json, .csv, .reference, .playground, .misc
   (misc: text-ish ops only; other misc ops show an honest "not implemented" notice).
   Pure client-side. CDN libs only from the ENGINE-API allow-list, checked with
   typeof first and a graceful .notice when blocked. */
(function () {
  'use strict';
  var TH = window.ToolHive;
  TH.Engines = TH.Engines || {};

  /* ---------------- shared helpers ---------------- */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function btn(label, cls, fn) {
    var b = el('button', 'btn' + (cls ? ' ' + cls : ''), label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  function label(text) { return el('label', null, text); }
  function ta(rows, ph) {
    var t = el('textarea'); if (rows) t.rows = rows; if (ph) t.placeholder = ph; return t;
  }
  function input(type, ph, val) {
    var i = el('input'); i.type = type || 'text'; if (ph) i.placeholder = ph; if (val != null) i.value = val; return i;
  }
  function sel(options, val) {
    var s = el('select');
    options.forEach(function (o) {
      var op = el('option', null, o.label || o);
      op.value = o.value != null ? o.value : o;
      s.appendChild(op);
    });
    if (val != null) s.value = val;
    return s;
  }
  function box(mountEl) { var d = el('div', 'tool-box'); mountEl.appendChild(d); return d; }
  function outBox(mountEl) { var d = el('div', 'output-box'); mountEl.appendChild(d); return d; }
  function errBox(mountEl) {
    var d = el('div', 'error-box'); mountEl.appendChild(d); return d;
  }
  function slug(tool) { return (tool && tool.slug) || 'output'; }
  function copyDownloadRow(mountEl, getText, filename, mime) {
    var row = el('div', 'btn-row'); mountEl.appendChild(row);
    row.appendChild(btn('Copy', 'secondary', function () { TH.copyText(getText() || ''); }));
    row.appendChild(btn('Download', 'secondary', function () {
      TH.downloadText(getText() || '', filename, mime || 'text/plain;charset=utf-8');
    }));
    return row;
  }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (document.querySelector('script[src="' + src + '"]')) { res(); return; }
      var s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error('CDN blocked: ' + src)); };
      document.head.appendChild(s);
    });
  }
  function loadCss(href) {
    if (document.querySelector('link[href="' + href + '"]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l);
  }
  function esc(s) { return TH.escapeHtml(String(s == null ? '' : s)); }
  function wordsOf(t) { var m = String(t).match(/[A-Za-z0-9_'\u2019-]+/g); return m || []; }
  function downloadName(tool, ext) { return slug(tool) + '.' + ext; }

  /* ---------------- Morse (ITU) ---------------- */
  var MORSE = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...', ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', '_': '..--.-', '"': '.-..-.', '$': '...-..-', '@': '.--.-.' };
  var MORSE_REV = {}; Object.keys(MORSE).forEach(function (k) { MORSE_REV[MORSE[k]] = k; });
  function morseEncode(s) {
    return String(s).toUpperCase().split(' ').map(function (w) {
      return w.split('').map(function (c) { return MORSE[c] || ''; }).filter(Boolean).join(' ');
    }).join(' / ');
  }
  function morseDecode(s) {
    return String(s).trim().split(/\s*\/\s*/).map(function (w) {
      return w.trim().split(/\s+/).map(function (c) { return MORSE_REV[c] || ''; }).join('');
    }).join(' ');
  }

  /* ---------------- Base32 (RFC 4648) ---------------- */
  var B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  function base32Encode(str) {
    var bytes = new TextEncoder().encode(String(str));
    var out = '', bits = 0, val = 0;
    for (var i = 0; i < bytes.length; i++) { val = (val << 8) | bytes[i]; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
    if (bits > 0) out += B32[(val << (5 - bits)) & 31];
    while (out.length % 8) out += '=';
    return out;
  }
  function base32Decode(str) {
    var s = String(str).replace(/=+$/, '').toUpperCase().replace(/[^A-Z2-7]/g, '');
    var bytes = [], bits = 0, val = 0;
    for (var i = 0; i < s.length; i++) {
      var v = B32.indexOf(s[i]); if (v < 0) throw new Error('Invalid Base32 character: ' + s[i]);
      val = (val << 5) | v; bits += 5;
      if (bits >= 8) { bytes.push((val >>> (bits - 8)) & 255); bits -= 8; }
    }
    return new TextDecoder().decode(new Uint8Array(bytes));
  }
  function b64encode(s) { try { return btoa(unescape(encodeURIComponent(String(s)))); } catch (e) { return ''; } }
  function b64decode(s) { try { return decodeURIComponent(escape(atob(String(s).replace(/\s+/g, '')))); } catch (e) { throw new Error('Invalid Base64 input'); } }
  function hexEncode(s) {
    var out = '';
    var bytes = new TextEncoder().encode(String(s));
    for (var i = 0; i < bytes.length; i++) out += ('0' + bytes[i].toString(16)).slice(-2);
    return out;
  }
  function hexDecode(s) {
    var h = String(s).replace(/[^0-9a-fA-F]/g, '');
    if (h.length % 2) throw new Error('Hex input must have an even number of digits');
    var bytes = new Uint8Array(h.length / 2);
    for (var i = 0; i < bytes.length; i++) bytes[i] = parseInt(h.substr(i * 2, 2), 16);
    return new TextDecoder().decode(bytes);
  }

  /* ---------------- Unicode style maps (textgen) ---------------- */
  function rangeMap(upper0, lower0, digit0) {
    var m = {};
    for (var i = 0; i < 26; i++) {
      m[String.fromCharCode(65 + i)] = String.fromCodePoint(upper0 + i);
      m[String.fromCharCode(97 + i)] = String.fromCodePoint(lower0 + i);
    }
    if (digit0 != null) for (var d = 0; d < 10; d++) m[String(d)] = String.fromCodePoint(digit0 + d);
    return m;
  }
  var STYLE_MAPS = {
    bold: rangeMap(0x1D400, 0x1D41A, 0x1D7CE),
    italic: rangeMap(0x1D434, 0x1D44E, null),
    cursive: (function () {
      var m = rangeMap(0x1D49C, 0x1D4B6, null);
      // script exceptions (holes in the Mathematical Alphanumeric block)
      m.B = '\u212C'; m.E = '\u2130'; m.F = '\u2131'; m.H = '\u210B'; m.I = '\u2110';
      m.L = '\u2112'; m.M = '\u2133'; m.R = '\u211B'; m.e = '\u212F'; m.g = '\u210A'; m.o = '\u2134';
      return m;
    })(),
    bubble: (function () {
      var m = {};
      for (var i = 0; i < 26; i++) {
        m[String.fromCharCode(65 + i)] = String.fromCodePoint(0x24B6 + i);
        m[String.fromCharCode(97 + i)] = String.fromCodePoint(0x24D0 + i);
      }
      m['1'] = '\u2460'; m['2'] = '\u2461'; m['3'] = '\u2462'; m['4'] = '\u2463'; m['5'] = '\u2464';
      m['6'] = '\u2465'; m['7'] = '\u2466'; m['8'] = '\u2467'; m['9'] = '\u2468'; m['0'] = '\u24EA';
      return m;
    })(),
    'small-caps': { a: '\u1D00', b: '\u0299', c: '\u1D04', d: '\u1D05', e: '\u1D07', f: '\uA730', g: '\u0262', h: '\u029C', i: '\u026A', j: '\u1D0A', k: '\u1D0B', l: '\u029F', m: '\u1D0D', n: '\u0274', o: '\u1D0F', p: '\u1D18', q: '\u02A0', r: '\u0280', s: '\u028F', t: '\u1D1B', u: '\u1D1C', v: '\u1D20', w: '\u1D21', x: '\u0078', y: '\u028F', z: '\u1D22' },
    'upside-down': { a: '\u0250', b: 'q', c: '\u0254', d: 'p', e: '\u01DD', f: '\u025F', g: '\u0183', h: '\u0265', i: '\u0131', j: '\u027E', k: '\u029E', l: 'l', m: '\u026F', n: 'u', o: 'o', p: 'd', q: 'b', r: '\u0279', s: 's', t: '\u0287', u: 'n', v: '\u028C', w: '\u028D', x: 'x', y: '\u028E', z: 'z', A: '\u2200', B: 'g', C: '\u0186', D: 'q', E: '\u018E', F: '\u2132', G: '\u0183', H: 'H', I: 'I', J: '\u017F', K: '\u029E', L: '\u02E5', M: 'W', N: 'N', O: 'O', P: 'd', Q: 'b', R: '\u1D1A', S: 'S', T: '\u22A5', U: '\u2229', V: '\u039B', W: 'M', X: 'X', Y: '\u2144', Z: 'Z', '0': '0', '1': '\u0196', '2': '2', '3': '\u0190', '4': 'h', '5': 'S', '6': '9', '7': 'L', '8': '8', '9': '6', '.': '\u02D9', ',': "'", '?': '\u00BF', '!': '\u00A1', "'": ',', '"': ',,', '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '_': '\u203E', '&': '\u214B' }
  };
  function applyStyle(text, map, strike) {
    var out = '';
    for (var i = 0; i < String(text).length; i++) {
      var c = text[i];
      out += (map && map[c]) || c;
      if (strike) out += '\u0336';
    }
    return out;
  }
  function fancyToPlain(s) {
    // Map mathematical alphanumeric + circled + small-caps back to ASCII.
    var out = '';
    for (var i = 0; i < String(s).length; i++) {
      var cp = s.codePointAt(i);
      if (cp > 0xFFFF) i++;
      var ch = String.fromCodePoint(cp), plain = null;
      if (cp >= 0x1D400 && cp <= 0x1D419) plain = String.fromCharCode(65 + cp - 0x1D400);
      else if (cp >= 0x1D41A && cp <= 0x1D433) plain = String.fromCharCode(97 + cp - 0x1D41A);
      else if (cp >= 0x1D434 && cp <= 0x1D44D) plain = String.fromCharCode(65 + cp - 0x1D434);
      else if (cp >= 0x1D44E && cp <= 0x1D467) plain = String.fromCharCode(97 + cp - 0x1D44E);
      else if (cp >= 0x1D468 && cp <= 0x1D481) plain = String.fromCharCode(65 + cp - 0x1D468);
      else if (cp >= 0x1D482 && cp <= 0x1D49B) plain = String.fromCharCode(97 + cp - 0x1D482);
      else if (cp >= 0x1D49C && cp <= 0x1D4B5) plain = String.fromCharCode(65 + cp - 0x1D49C);
      else if (cp >= 0x1D4B6 && cp <= 0x1D4CF) plain = String.fromCharCode(97 + cp - 0x1D4B6);
      else if (cp >= 0x1D4D0 && cp <= 0x1D4E9) plain = String.fromCharCode(65 + cp - 0x1D4D0);
      else if (cp >= 0x1D4EA && cp <= 0x1D503) plain = String.fromCharCode(97 + cp - 0x1D4EA);
      else if (cp >= 0x1D504 && cp <= 0x1D51D) plain = String.fromCharCode(65 + cp - 0x1D504);
      else if (cp >= 0x1D51E && cp <= 0x1D537) plain = String.fromCharCode(97 + cp - 0x1D51E);
      else if (cp >= 0x1D538 && cp <= 0x1D551) plain = String.fromCharCode(65 + cp - 0x1D538);
      else if (cp >= 0x1D552 && cp <= 0x1D56B) plain = String.fromCharCode(97 + cp - 0x1D552);
      else if (cp >= 0x1D56C && cp <= 0x1D585) plain = String.fromCharCode(65 + cp - 0x1D56C);
      else if (cp >= 0x1D586 && cp <= 0x1D59F) plain = String.fromCharCode(97 + cp - 0x1D586);
      else if (cp >= 0x1D5A0 && cp <= 0x1D5B9) plain = String.fromCharCode(65 + cp - 0x1D5A0);
      else if (cp >= 0x1D5BA && cp <= 0x1D5D3) plain = String.fromCharCode(97 + cp - 0x1D5BA);
      else if (cp >= 0x1D5D4 && cp <= 0x1D5ED) plain = String.fromCharCode(65 + cp - 0x1D5D4);
      else if (cp >= 0x1D5EE && cp <= 0x1D607) plain = String.fromCharCode(97 + cp - 0x1D5EE);
      else if (cp >= 0x1D608 && cp <= 0x1D621) plain = String.fromCharCode(65 + cp - 0x1D608);
      else if (cp >= 0x1D622 && cp <= 0x1D63B) plain = String.fromCharCode(97 + cp - 0x1D622);
      else if (cp >= 0x1D63C && cp <= 0x1D655) plain = String.fromCharCode(65 + cp - 0x1D63C);
      else if (cp >= 0x1D656 && cp <= 0x1D66F) plain = String.fromCharCode(97 + cp - 0x1D656);
      else if (cp >= 0x1D670 && cp <= 0x1D689) plain = String.fromCharCode(65 + cp - 0x1D670);
      else if (cp >= 0x1D68A && cp <= 0x1D6A3) plain = String.fromCharCode(97 + cp - 0x1D68A);
      else if (cp >= 0x1D6A4 && cp <= 0x1D6A5) plain = String.fromCharCode(65 + cp - 0x1D6A4);
      else if (cp >= 0x1D6A6 && cp <= 0x1D6A7) plain = String.fromCharCode(97 + cp - 0x1D6A6);
      else if (cp >= 0x1D6A8 && cp <= 0x1D6C1) plain = String.fromCharCode(65 + cp - 0x1D6A8);
      else if (cp >= 0x1D6C2 && cp <= 0x1D6DB) plain = String.fromCharCode(97 + cp - 0x1D6C2);
      else if (cp >= 0x1D6DC && cp <= 0x1D6F5) plain = String.fromCharCode(65 + cp - 0x1D6DC);
      else if (cp >= 0x1D6F6 && cp <= 0x1D70F) plain = String.fromCharCode(97 + cp - 0x1D6F6);
      else if (cp >= 0x1D710 && cp <= 0x1D729) plain = String.fromCharCode(65 + cp - 0x1D710);
      else if (cp >= 0x1D72A && cp <= 0x1D743) plain = String.fromCharCode(97 + cp - 0x1D72A);
      else if (cp >= 0x1D744 && cp <= 0x1D75D) plain = String.fromCharCode(65 + cp - 0x1D744);
      else if (cp >= 0x1D75E && cp <= 0x1D777) plain = String.fromCharCode(97 + cp - 0x1D75E);
      else if (cp >= 0x1D778 && cp <= 0x1D791) plain = String.fromCharCode(65 + cp - 0x1D778);
      else if (cp >= 0x1D792 && cp <= 0x1D7AB) plain = String.fromCharCode(97 + cp - 0x1D792);
      else if (cp >= 0x1D7CE && cp <= 0x1D7D7) plain = String(cp - 0x1D7CE);
      else if (cp >= 0x1D7D8 && cp <= 0x1D7E1) plain = String(cp - 0x1D7D8);
      else if (cp >= 0x1D7E2 && cp <= 0x1D7EB) plain = String(cp - 0x1D7E2);
      else if (cp >= 0x1D7EC && cp <= 0x1D7F5) plain = String(cp - 0x1D7EC);
      else if (cp >= 0x1D7F6 && cp <= 0x1D7FF) plain = String(cp - 0x1D7F6);
      else if (cp >= 0x24B6 && cp <= 0x24CF) plain = String.fromCharCode(65 + cp - 0x24B6);
      else if (cp >= 0x24D0 && cp <= 0x24E9) plain = String.fromCharCode(97 + cp - 0x24D0);
      else if (cp >= 0x2460 && cp <= 0x2468) plain = String(cp - 0x2460 + 1);
      else if (cp === 0x24EA) plain = '0';
      else if (cp === 0x0336) plain = '';
      else if (cp === 0x212C) plain = 'B'; else if (cp === 0x2130) plain = 'E';
      else if (cp === 0x2131) plain = 'F'; else if (cp === 0x210B) plain = 'H';
      else if (cp === 0x2110) plain = 'I'; else if (cp === 0x2112) plain = 'L';
      else if (cp === 0x2133) plain = 'M'; else if (cp === 0x211B) plain = 'R';
      else if (cp === 0x212F) plain = 'e'; else if (cp === 0x210A) plain = 'g';
      else if (cp === 0x2134) plain = 'o';
      out += plain != null ? plain : ch;
    }
    return out;
  }
  function flipText(s) {
    var m = STYLE_MAPS['upside-down'];
    return String(s).split('').reverse().map(function (c) { return m[c] || c; }).join('');
  }
  var SMALL_CAPS_REV = {};
  Object.keys(STYLE_MAPS['small-caps']).forEach(function (k) { SMALL_CAPS_REV[STYLE_MAPS['small-caps'][k]] = k; });

  /* ---------------- text2text transform functions ---------------- */
  function splitWords(s) {
    return String(s).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_\s]+/g, ' ').trim().split(' ').filter(Boolean);
  }
  function titleCase(s) {
    return String(s).toLowerCase().replace(/(^|\s|[-'"])([a-z])/g, function (m, p, c) { return p + c.toUpperCase(); });
  }
  function sentenceCase(s) {
    return String(s).toLowerCase().replace(/(^\s*[a-z]|[.!?]\s+[a-z])/g, function (m) { return m.toUpperCase(); });
  }
  function smartQuotes(s) {
    return String(s).replace(/"([^"]*)"/g, '\u201C$1\u201D').replace(/'([^']*)'/g, '\u2018$1\u2019')
      .replace(/\s--\s/g, ' \u2014 ').replace(/\b--\b/g, '\u2014').replace(/\.\.\./g, '\u2026');
  }
  function extractAll(s, re) { var m = String(s).match(re); return m ? m.join('\n') : ''; }
  var TEXT2TEXT = {
    'lowercase': function (s) { return s.toLowerCase(); },
    'uppercase': function (s) { return s.toUpperCase(); },
    'title-case': function (s) { return titleCase(s); },
    'sentence-case': function (s) { return sentenceCase(s); },
    'camel-case': function (s) { var w = splitWords(s); return w.map(function (x, i) { x = x.toLowerCase(); return i === 0 ? x : x[0].toUpperCase() + x.slice(1); }).join(''); },
    'pascal-case': function (s) { return splitWords(s).map(function (x) { x = x.toLowerCase(); return x[0].toUpperCase() + x.slice(1); }).join(''); },
    'snake-case': function (s) { return splitWords(s).map(function (x) { return x.toLowerCase(); }).join('_'); },
    'kebab-case': function (s) { return splitWords(s).map(function (x) { return x.toLowerCase(); }).join('-'); },
    'constant-case': function (s) { return splitWords(s).map(function (x) { return x.toUpperCase(); }).join('_'); },
    'dot-case': function (s) { return splitWords(s).map(function (x) { return x.toLowerCase(); }).join('.'); },
    'path-case': function (s) { return splitWords(s).map(function (x) { return x.toLowerCase(); }).join('/'); },
    'slug': function (s) { return String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); },
    'swap-case': function (s) { return String(s).split('').map(function (c) { return c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase(); }).join(''); },
    'alternating-case': function (s) { var i = 0; return String(s).split('').map(function (c) { if (!/[a-z]/i.test(c)) return c; return (i++ % 2 === 0) ? c.toLowerCase() : c.toUpperCase(); }).join(''); },
    'reverse-text': function (s) { return String(s).split('').reverse().join(''); },
    'base64-encode': b64encode,
    'base64-decode': b64decode,
    'base32-encode': base32Encode,
    'base32-decode': base32Decode,
    'hex-encode': hexEncode,
    'hex-decode': hexDecode,
    'url-encode': function (s) { return encodeURIComponent(String(s)); },
    'url-decode': function (s) { try { return decodeURIComponent(String(s)); } catch (e) { throw new Error('Invalid URL-encoded input'); } },
    'html-encode': function (s) { return TH.escapeHtml(String(s)); },
    'html-decode': function (s) { var d = document.createElement('textarea'); d.innerHTML = String(s); return d.value; },
    'rot13': function (s) { return String(s).replace(/[a-z]/gi, function (c) { var b = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + 13) % 26 + b); }); },
    'morse-encode': morseEncode,
    'morse-decode': morseDecode,
    'ascii-encode': function (s) { return String(s).split('').map(function (c) { return c.charCodeAt(0); }).join(' '); },
    'binary-encode': function (s) { return String(s).split('').map(function (c) { return ('0000000' + c.charCodeAt(0).toString(2)).slice(-8); }).join(' '); },
    'octal-encode': function (s) { return String(s).split('').map(function (c) { return c.charCodeAt(0).toString(8); }).join(' '); },
    'codepoints': function (s) { return String(s).split('').map(function (c) { return 'U+' + ('0000' + c.charCodeAt(0).toString(16).toUpperCase()).slice(-4); }).join(' '); },
    'unicode-escape': function (s) { return String(s).split('').map(function (c) { return '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4); }).join(''); },
    'unicode-unescape': function (s) { return String(s).replace(/\\u([0-9a-fA-F]{4})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); }); },
    'fancy-to-plain': fancyToPlain,
    'strip-html-tags': function (s) { return String(s).replace(/<[^>]*>/g, ''); },
    'smart-quotes': smartQuotes,
    'sort-lines': function (s) { return String(s).split('\n').sort().join('\n'); },
    'reverse-lines': function (s) { return String(s).split('\n').reverse().join('\n'); },
    'shuffle-lines': function (s) { var a = String(s).split('\n'); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a.join('\n'); },
    'remove-duplicate-lines': function (s) { var seen = {}; return String(s).split('\n').filter(function (l) { if (seen[l]) return false; seen[l] = true; return true; }).join('\n'); },
    'remove-empty-lines': function (s) { return String(s).split('\n').filter(function (l) { return l.trim() !== ''; }).join('\n'); },
    'remove-extra-spaces': function (s) { return String(s).replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n'); },
    'trim-lines': function (s) { return String(s).split('\n').map(function (l) { return l.trim(); }).join('\n'); },
    'add-line-numbers': function (s) { return String(s).split('\n').map(function (l, i) { return (i + 1) + '. ' + l; }).join('\n'); },
    'remove-line-breaks': function (s) { return String(s).replace(/\r?\n/g, ' '); },
    'whitespace-visualize': function (s) { return String(s).replace(/ /g, '\u00B7').replace(/\t/g, '\u2192   ').replace(/\u00A0/g, '\u2423').replace(/\n/g, '\u23CE\n'); },
    'extract-emails': function (s) { return extractAll(s, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g); },
    'extract-urls': function (s) { return extractAll(s, /https?:\/\/[^\s<>"']+/g); },
    'extract-phones': function (s) { return extractAll(s, /\+?\d[\d\s().-]{7,}\d/g); },
    'extract-numbers': function (s) { return extractAll(s, /-?\d[\d,]*(\.\d+)?/g); },
    'extract-hashtags': function (s) { return extractAll(s, /#[\w]+/g); },
    'extract-mentions': function (s) { return extractAll(s, /@[\w]+/g); }
  };

  /* ---------------- line diff (LCS) ---------------- */
  function diffLines(aLines, bLines) {
    var n = aLines.length, m = bLines.length;
    var dp = []; for (var i = 0; i <= n; i++) { dp.push(new Array(m + 1).fill(0)); }
    for (var x = n - 1; x >= 0; x--) for (var y = m - 1; y >= 0; y--) {
      dp[x][y] = aLines[x] === bLines[y] ? dp[x + 1][y + 1] + 1 : Math.max(dp[x + 1][y], dp[x][y + 1]);
    }
    var out = [], i2 = 0, j = 0;
    while (i2 < n && j < m) {
      if (aLines[i2] === bLines[j]) { out.push({ t: ' ', s: aLines[i2] }); i2++; j++; }
      else if (dp[i2 + 1][j] >= dp[i2][j + 1]) { out.push({ t: '-', s: aLines[i2] }); i2++; }
      else { out.push({ t: '+', s: bLines[j] }); j++; }
    }
    while (i2 < n) { out.push({ t: '-', s: aLines[i2] }); i2++; }
    while (j < m) { out.push({ t: '+', s: bLines[j] }); j++; }
    return out;
  }
  function renderDiff(container, aText, bText) {
    container.innerHTML = '';
    var rows = diffLines(String(aText).split('\n'), String(bText).split('\n'));
    var added = 0, removed = 0;
    rows.forEach(function (r) {
      var d = el('div', 'diff-line' + (r.t === '+' ? ' diff-add' : r.t === '-' ? ' diff-del' : ''));
      d.textContent = (r.t === ' ' ? '  ' : r.t + ' ') + r.s;
      container.appendChild(d);
      if (r.t === '+') added++; if (r.t === '-') removed++;
    });
    return { added: added, removed: removed, total: rows.length };
  }

  /* ---------------- CSV parser / stringifier ---------------- */
  function parseCSV(text, delim) {
    delim = delim || ',';
    var rows = [], row = [], cur = '', inQ = false;
    var s = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (inQ) {
        if (c === '"') {
          if (s[i + 1] === '"') { cur += '"'; i++; } else inQ = false;
        } else cur += c;
      } else if (c === '"') inQ = true;
      else if (c === delim) { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); cur = ''; rows.push(row); row = []; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return !(r.length === 1 && r[0] === ''); });
  }
  function csvCell(v) {
    v = v == null ? '' : String(v);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function toCSV(rows, delim) {
    delim = delim || ',';
    return rows.map(function (r) { return r.map(csvCell).join(delim); }).join('\n');
  }
  function rowsToObjects(rows) {
    if (!rows.length) return [];
    var h = rows[0];
    return rows.slice(1).map(function (r) {
      var o = {}; h.forEach(function (k, i) { o[k] = r[i] == null ? '' : r[i]; }); return o;
    });
  }
  function objectsToRows(objs) {
    var keys = [];
    objs.forEach(function (o) { Object.keys(o).forEach(function (k) { if (keys.indexOf(k) === -1) keys.push(k); }); });
    return [keys].concat(objs.map(function (o) { return keys.map(function (k) { return o[k] == null ? '' : String(o[k]); }); }));
  }

  /* ---------------- JSON helpers ---------------- */
  function jsonErrorLineCol(text, err) {
    var m = /position (\d+)/.exec(err.message || '');
    if (!m) return null;
    var pos = parseInt(m[1], 10);
    var before = String(text).slice(0, pos);
    var line = before.split('\n').length;
    var col = pos - before.lastIndexOf('\n');
    return { line: line, col: col, pos: pos };
  }
  function sortKeysDeep(v) {
    if (Array.isArray(v)) return v.map(sortKeysDeep);
    if (v && typeof v === 'object') {
      var o = {}; Object.keys(v).sort().forEach(function (k) { o[k] = sortKeysDeep(v[k]); }); return o;
    }
    return v;
  }
  function flattenObj(v, prefix, out) {
    out = out || {}; prefix = prefix || '';
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.keys(v).forEach(function (k) { flattenObj(v[k], prefix ? prefix + '.' + k : k, out); });
    } else if (Array.isArray(v)) {
      v.forEach(function (x, i) { flattenObj(x, prefix + '[' + i + ']', out); });
    } else out[prefix] = v;
    return out;
  }
  function unflattenObj(flat) {
    var out = {};
    Object.keys(flat).forEach(function (path) {
      var parts = path.replace(/\[(\d+)\]/g, '.$1').split('.').filter(function (p) { return p !== ''; });
      var cur = out;
      parts.forEach(function (p, i) {
        if (i === parts.length - 1) cur[p] = flat[path];
        else {
          var nextIsNum = /^\d+$/.test(parts[i + 1]);
          if (cur[p] == null || typeof cur[p] !== 'object') cur[p] = nextIsNum ? [] : {};
          cur = cur[p];
        }
      });
    });
    return out;
  }
  function inferType(v) {
    if (v === null) return 'null';
    if (Array.isArray(v)) return 'array<' + (v.length ? inferType(v[0]) : 'any') + '>';
    return typeof v;
  }
  function inferSchema(v, depth) {
    if (v === null) return { type: 'null' };
    if (Array.isArray(v)) return { type: 'array', items: v.length ? inferSchema(v[0], (depth || 0) + 1) : { type: 'any' }, count: v.length };
    if (typeof v === 'object') {
      var props = {}; Object.keys(v).forEach(function (k) { props[k] = inferSchema(v[k], (depth || 0) + 1); });
      return { type: 'object', properties: props, required: Object.keys(v) };
    }
    return { type: typeof v };
  }
  function tsType(v, name, defs, seen) {
    if (v === null) return 'null';
    if (Array.isArray(v)) return v.length ? tsType(v[0], name, defs, seen) + '[]' : 'any[]';
    if (typeof v === 'object') {
      if (seen && seen.indexOf(v) !== -1) return 'any';
      var iface = name;
      var lines = ['interface ' + iface + ' {'];
      Object.keys(v).forEach(function (k) {
        var safe = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
        lines.push('  ' + safe + ': ' + tsType(v[k], iface + '_' + k.replace(/[^A-Za-z0-9]/g, '_'), defs, (seen || []).concat([v])) + ';');
      });
      lines.push('}');
      defs.push(lines.join('\n'));
      return iface;
    }
    return typeof v;
  }
  function jsonToTs(v, rootName) {
    var defs = [];
    var root = tsType(v, rootName || 'Root', defs, []);
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return 'type ' + (rootName || 'Root') + ' = ' + root + ';';
    return defs.reverse().join('\n\n');
  }
  function jsonPathEval(root, path) {
    var p = String(path).trim();
    if (p === '$') return root;
    if (p.charAt(0) !== '$') throw new Error('JSONPath must start with $');
    var cur = [root];
    var rest = p.slice(1);
    var re = /(?:\.([A-Za-z_$][A-Za-z0-9_$]*)|\['([^']+)'\]|\["([^"]+)"\]|\[(\d+|\*)\]|\[\?\(@\.([A-Za-z_$][A-Za-z0-9_$]*)\s*(==|!=|>=|<=|>|<)\s*('[^']*'|"[^"]*"|-?\d+(?:\.\d+)?)\)\])/g;
    var m;
    while ((m = re.exec(rest)) !== null) {
      var next = [];
      if (m[1] || m[2] || m[3]) {
        var key = m[1] || m[2] || m[3];
        cur.forEach(function (c) { if (c && typeof c === 'object' && key in c) next.push(c[key]); });
      } else if (m[4] != null) {
        if (m[4] === '*') cur.forEach(function (c) { if (Array.isArray(c)) next.push.apply(next, c); else if (c && typeof c === 'object') Object.keys(c).forEach(function (k) { next.push(c[k]); }); });
        else { var idx = parseInt(m[4], 10); cur.forEach(function (c) { if (Array.isArray(c) && idx < c.length) next.push(c[idx]); }); }
      } else if (m[5]) {
        var field = m[5], op = m[6], raw = m[7];
        var val = /^['"]/.test(raw) ? raw.slice(1, -1) : parseFloat(raw);
        cur.forEach(function (c) {
          var arr = Array.isArray(c) ? c : [c];
          arr.forEach(function (item) {
            if (!item || typeof item !== 'object') return;
            var fv = item[field]; var ok = false;
            if (op === '==') ok = fv == val; else if (op === '!=') ok = fv != val;
            else if (op === '>') ok = fv > val; else if (op === '<') ok = fv < val;
            else if (op === '>=') ok = fv >= val; else if (op === '<=') ok = fv <= val;
            if (ok) next.push(item);
          });
        });
      }
      cur = next;
    }
    return cur.length === 1 ? cur[0] : cur;
  }
  function jsonDiff(a, b, path, out) {
    out = out || []; path = path || '$';
    if (JSON.stringify(a) === JSON.stringify(b)) return out;
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
      var keys = {}; Object.keys(a).forEach(function (k) { keys[k] = 1; }); Object.keys(b).forEach(function (k) { keys[k] = 1; });
      Object.keys(keys).forEach(function (k) {
        if (!(k in a)) out.push({ type: 'added', path: path + '.' + k, value: b[k] });
        else if (!(k in b)) out.push({ type: 'removed', path: path + '.' + k, value: a[k] });
        else jsonDiff(a[k], b[k], path + '.' + k, out);
      });
    } else if (Array.isArray(a) && Array.isArray(b)) {
      var n = Math.max(a.length, b.length);
      for (var i = 0; i < n; i++) {
        if (i >= a.length) out.push({ type: 'added', path: path + '[' + i + ']', value: b[i] });
        else if (i >= b.length) out.push({ type: 'removed', path: path + '[' + i + ']', value: a[i] });
        else jsonDiff(a[i], b[i], path + '[' + i + ']', out);
      }
    } else out.push({ type: 'changed', path: path, from: a, to: b });
    return out;
  }
  function jsonToSql(v, table) {
    var rows = Array.isArray(v) ? v : [v];
    return rows.map(function (r) {
      var keys = Object.keys(r);
      var vals = keys.map(function (k) {
        var x = r[k];
        if (x === null || x === undefined) return 'NULL';
        if (typeof x === 'number' || typeof x === 'boolean') return String(x);
        if (typeof x === 'object') return "'" + JSON.stringify(x).replace(/'/g, "''") + "'";
        return "'" + String(x).replace(/'/g, "''") + "'";
      });
      return 'INSERT INTO ' + table + ' (' + keys.join(', ') + ') VALUES (' + vals.join(', ') + ');';
    }).join('\n');
  }
  function jsonToCsv(v) {
    var rows = Array.isArray(v) ? v : [v];
    var flat = rows.map(function (r) { return flattenObj(r); });
    return toCSV(objectsToRows(flat));
  }

  /* ---------------- text2text ---------------- */
  TH.Engines.text2text = {
    mount: function (mountEl, tool, params) {
      var fn = (params && params.fn) || 'lowercase';
      var b = box(mountEl);
      if (!TEXT2TEXT[fn]) { TH.showError(b, 'Unknown transform: ' + fn); return; }
      b.appendChild(label('Input text'));
      var inp = ta(8, 'Type or paste text here…'); b.appendChild(inp);
      b.appendChild(label('Output'));
      var out = ta(8); out.readOnly = true; b.appendChild(out);
      var err = el('div'); b.appendChild(err);
      function run() {
        err.textContent = '';
        try { out.value = TEXT2TEXT[fn](inp.value); }
        catch (e) { out.value = ''; var d = el('div', 'error-box', e.message); err.innerHTML = ''; err.appendChild(d); }
      }
      inp.addEventListener('input', run);
      var row = el('div', 'btn-row'); b.appendChild(row);
      row.appendChild(btn('Transform', '', run));
      row.appendChild(btn('Copy output', 'secondary', function () { TH.copyText(out.value); }));
      row.appendChild(btn('Download .txt', 'secondary', function () { TH.downloadText(out.value, downloadName(tool, 'txt')); }));
      row.appendChild(btn('Clear', 'secondary', function () { inp.value = ''; out.value = ''; }));
      run();
    }
  };

  /* ---------------- text2stats ---------------- */
  function computeStats(t) {
    var s = String(t);
    var ws = wordsOf(s);
    var chars = s.length;
    var charsNoSpace = s.replace(/\s/g, '').length;
    var sentences = (s.match(/[^.!?]+[.!?]+["')\]]*\s*/g) || []).filter(function (x) { return x.trim(); }).length;
    if (!s.trim()) sentences = 0;
    var paragraphs = s.trim() ? s.split(/\n\s*\n/).filter(function (x) { return x.trim(); }).length : 0;
    var lines = s === '' ? 0 : s.split('\n').length;
    var readingMin = ws.length / 200;
    var speakingMin = ws.length / 130;
    return {
      words: ws.length, chars: chars, charsNoSpace: charsNoSpace,
      sentences: sentences, paragraphs: paragraphs, lines: lines,
      readingMin: readingMin, speakingMin: speakingMin,
      avgWordLen: ws.length ? ws.reduce(function (a, w) { return a + w.length; }, 0) / ws.length : 0,
      avgSentLen: sentences ? ws.length / sentences : 0
    };
  }
  function fmtMin(m) {
    var total = Math.round(m * 60);
    var mm = Math.floor(total / 60), ss = total % 60;
    return mm + 'm ' + (ss < 10 ? '0' : '') + ss + 's';
  }
  TH.Engines.text2stats = {
    mount: function (mountEl, tool, params) {
      var op = (params && params.op) || 'counts';
      var b = box(mountEl);
      b.appendChild(label('Text to analyze'));
      var inp = ta(8, 'Paste your text here…'); b.appendChild(inp);
      var grid = el('div', 'result-grid'); b.appendChild(grid);
      var details = el('div'); b.appendChild(details);
      var SOCIAL = [
        { name: 'X (Twitter)', limit: 280 }, { name: 'Instagram caption', limit: 2200 },
        { name: 'LinkedIn post', limit: 3000 }, { name: 'TikTok caption', limit: 2200 },
        { name: 'YouTube description', limit: 5000 }, { name: 'SMS', limit: 160 }
      ];
      function render() {
        var t = inp.value;
        var st = computeStats(t);
        grid.innerHTML = '';
        var items = [
          [st.words, 'Words'], [st.chars, 'Characters'], [st.charsNoSpace, 'Characters (no spaces)'],
          [st.sentences, 'Sentences'], [st.paragraphs, 'Paragraphs'], [st.lines, 'Lines'],
          [fmtMin(st.readingMin), 'Reading time (200 wpm)'], [fmtMin(st.speakingMin), 'Speaking time (130 wpm)'],
          [st.avgWordLen.toFixed(1), 'Avg. word length'], [st.avgSentLen.toFixed(1), 'Avg. words / sentence']
        ];
        items.forEach(function (it) {
          var d = el('div', 'stat'); d.appendChild(el('b', null, String(it[0]))); d.appendChild(el('span', null, it[1])); grid.appendChild(d);
        });
        details.innerHTML = '';
        var ws = wordsOf(t).map(function (w) { return w.toLowerCase(); });
        if (op === 'duplicate-words' || op === 'counts') {
          var counts = {};
          ws.forEach(function (w) { counts[w] = (counts[w] || 0) + 1; });
          var dups = Object.keys(counts).filter(function (w) { return counts[w] > 1; }).sort(function (a, c) { return counts[c] - counts[a]; });
          details.appendChild(el('h3', null, 'Duplicate words'));
          if (!dups.length) details.appendChild(el('p', 'muted', 'No repeated words.'));
          else {
            var tbl = el('table', 'data');
            tbl.innerHTML = '<tr><th>Word</th><th>Count</th></tr>' + dups.slice(0, 50).map(function (w) { return '<tr><td>' + esc(w) + '</td><td>' + counts[w] + '</td></tr>'; }).join('');
            details.appendChild(tbl);
          }
        }
        if (op === 'repeated-phrases' || op === 'counts') {
          details.appendChild(el('h3', null, 'Repeated phrases (2–4 words)'));
          var found = false;
          [2, 3, 4].forEach(function (n) {
            var pc = {};
            for (var i = 0; i + n <= ws.length; i++) { var ph = ws.slice(i, i + n).join(' '); pc[ph] = (pc[ph] || 0) + 1; }
            var reps = Object.keys(pc).filter(function (p) { return pc[p] > 1; }).sort(function (a, c) { return pc[c] - pc[a]; }).slice(0, 10);
            if (reps.length) {
              found = true;
              details.appendChild(el('p', null, n + '-word phrases: ' + reps.map(function (p) { return '"' + p + '" (' + pc[p] + '×)'; }).join(', ')));
            }
          });
          if (!found) details.appendChild(el('p', 'muted', 'No repeated phrases.'));
        }
        if (op === 'sentence' || op === 'paragraph' || op === 'line' || op === 'reading-time' || op === 'counts') {
          var sents = String(t).match(/[^.!?]+[.!?]+["')\]]*/g) || [];
          var lens = sents.map(function (x) { return wordsOf(x).length; });
          var paras = t.trim() ? t.split(/\n\s*\n/).filter(function (x) { return x.trim(); }) : [];
          var lineLens = t.split('\n').map(function (x) { return x.length; });
          details.appendChild(el('h3', null, 'Sentence / paragraph / line detail'));
          var tbl2 = el('table', 'data');
          function row2(k, v) { return '<tr><td>' + k + '</td><td>' + v + '</td></tr>'; }
          tbl2.innerHTML = '<tr><th>Metric</th><th>Value</th></tr>'
            + row2('Longest sentence', lens.length ? Math.max.apply(null, lens) + ' words' : '—')
            + row2('Shortest sentence', lens.length ? Math.min.apply(null, lens) + ' words' : '—')
            + row2('Longest paragraph', paras.length ? Math.max.apply(null, paras.map(function (p) { return wordsOf(p).length; })) + ' words' : '—')
            + row2('Longest line', lineLens.length ? Math.max.apply(null, lineLens) + ' chars' : '—')
            + row2('Avg. line length', lineLens.length ? (lineLens.reduce(function (a, x) { return a + x; }, 0) / lineLens.length).toFixed(1) + ' chars' : '—');
          details.appendChild(tbl2);
        }
        if (op === 'social-limits' || op === 'counts') {
          details.appendChild(el('h3', null, 'Social media character limits'));
          var tbl3 = el('table', 'data');
          tbl3.innerHTML = '<tr><th>Platform</th><th>Limit</th><th>Your text</th><th>Status</th></tr>' + SOCIAL.map(function (s2) {
            var over = st.chars - s2.limit;
            var status = over <= 0 ? (s2.limit - st.chars) + ' remaining' : over + ' over';
            return '<tr><td>' + s2.name + '</td><td>' + s2.limit + '</td><td>' + st.chars + '</td><td>' + status + '</td></tr>';
          }).join('');
          details.appendChild(tbl3);
        }
      }
      inp.addEventListener('input', TH.debounce(render, 150));
      render();
    }
  };

  /* ---------------- textdiff ---------------- */
  TH.Engines.textdiff = {
    mount: function (mountEl, tool, params) {
      var b = box(mountEl);
      var row = el('div', 'field-row'); b.appendChild(row);
      var c1 = el('div'); c1.appendChild(label('Original text')); var a = ta(10); c1.appendChild(a); row.appendChild(c1);
      var c2 = el('div'); c2.appendChild(label('Changed text')); var c = ta(10); c2.appendChild(c); row.appendChild(c2);
      var btnRow = el('div', 'btn-row'); b.appendChild(btnRow);
      var summary = el('p', 'muted'); b.appendChild(summary);
      var out = el('div'); b.appendChild(out);
      function run() {
        var r = renderDiff(out, a.value, c.value);
        summary.textContent = r.added + ' line(s) added, ' + r.removed + ' line(s) removed, ' + r.total + ' line(s) total. Green = added, red = removed.';
      }
      btnRow.appendChild(btn('Compare', '', run));
      btnRow.appendChild(btn('Swap', 'secondary', function () { var t = a.value; a.value = c.value; c.value = t; run(); }));
      a.addEventListener('input', TH.debounce(run, 200));
      c.addEventListener('input', TH.debounce(run, 200));
      run();
    }
  };

  /* ---------------- textgen ---------------- */
  TH.Engines.textgen = {
    mount: function (mountEl, tool, params) {
      var op = (params && params.op) || 'fancy';
      var b = box(mountEl);
      b.appendChild(label('Text to style'));
      var inp = ta(4, 'Type something…'); b.appendChild(inp);
      var outWrap = el('div'); b.appendChild(outWrap);
      function styleFor(name, text) {
        if (name === 'strike') return applyStyle(text, null, true);
        if (name === 'upside-down') return flipText(text);
        if (name === 'small-caps') return applyStyle(text.toLowerCase(), STYLE_MAPS['small-caps'], false);
        return applyStyle(text, STYLE_MAPS[name] || {}, false);
      }
      function render() {
        outWrap.innerHTML = '';
        var text = inp.value;
        if (op === 'fancy') {
          var styles = ['bold', 'italic', 'cursive', 'bubble', 'small-caps', 'strike', 'upside-down'];
          styles.forEach(function (name) {
            var wrap = el('div'); wrap.style.margin = '10px 0';
            wrap.appendChild(el('div', 'small muted', name));
            var o = el('div', 'output-box', styleFor(name, text)); wrap.appendChild(o);
            wrap.appendChild(btn('Copy ' + name, 'secondary', function () { TH.copyText(styleFor(name, text)); }));
            outWrap.appendChild(wrap);
          });
          return;
        }
        var o = el('div', 'output-box', styleFor(op, text));
        outWrap.appendChild(o);
        copyDownloadRow(outWrap, function () { return styleFor(op, inp.value); }, downloadName(tool, 'txt'));
      }
      inp.addEventListener('input', TH.debounce(render, 120));
      render();
    }
  };

  /* ---------------- markdown ---------------- */
  function ensureMarked() {
    if (typeof marked !== 'undefined') return Promise.resolve();
    return loadScript('https://cdn.jsdelivr.net/npm/marked@12.0.0/marked.min.js');
  }
  function sanitizeHtml(html) {
    return String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/href\s*=\s*["']\s*javascript:[^"']*["']/gi, 'href="#"');
  }
  function mdToHtml(md) {
    if (typeof marked === 'undefined') throw new Error('marked library failed to load (CDN blocked).');
    return sanitizeHtml(marked.parse(String(md)));
  }
  function githubAnchor(h) {
    return String(h).toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-');
  }
  function extractMdHeadings(md) {
    var out = [];
    String(md).split('\n').forEach(function (l) {
      var m = /^(#{1,6})\s+(.+)$/.exec(l);
      if (m) out.push({ level: m[1].length, text: m[2].replace(/\s+#+\s*$/, '').trim() });
    });
    return out;
  }
  TH.Engines.markdown = {
    mount: function (mountEl, tool, params) {
      var op = (params && params.op) || 'editor';
      var b = box(mountEl);
      if (op === 'preview') {
        var dz = el('div', 'dropzone', 'Drop a Markdown file here, or click to choose one');
        var fi = el('input'); fi.type = 'file'; fi.accept = '.md,.markdown,.txt';
        dz.appendChild(fi); b.appendChild(dz);
        var prev = el('div'); b.appendChild(prev);
        TH.wireDropzone(dz, fi, function (files) {
          TH.readFileAsText(files[0]).then(function (txt) {
            ensureMarked().then(function () { prev.innerHTML = mdToHtml(txt); }).catch(function (e) { TH.showError(b, e.message); });
          });
        });
        return;
      }
      if (op === 'diff') {
        var row = el('div', 'field-row'); b.appendChild(row);
        var c1 = el('div'); c1.appendChild(label('Original Markdown')); var a = ta(10); c1.appendChild(a); row.appendChild(c1);
        var c2 = el('div'); c2.appendChild(label('Changed Markdown')); var c = ta(10); c2.appendChild(c); row.appendChild(c2);
        var out = el('div'); b.appendChild(out);
        function run() { renderDiff(out, a.value, c.value); }
        b.appendChild(btn('Compare', '', run));
        a.addEventListener('input', TH.debounce(run, 200)); c.addEventListener('input', TH.debounce(run, 200));
        return;
      }
      if (op === 'to-pdf') {
        TH.showNotice(b, 'Renders your Markdown as styled HTML and opens the browser print dialog — save as PDF from there. This is not a native PDF export.');
        b.appendChild(label('Markdown'));
        var inpPdf = ta(10, '# Title\n\nYour markdown…'); b.appendChild(inpPdf);
        b.appendChild(btn('Print / Save as PDF', '', function () {
          ensureMarked().then(function () {
            var w = window.open('', '_blank');
            if (!w) { TH.toast('Pop-up blocked — allow pop-ups to print'); return; }
            w.document.write('<!DOCTYPE html><html><head><title>' + esc(slug(tool)) + '</title><style>body{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;line-height:1.6}pre{background:#f4f4f5;padding:12px;border-radius:8px;overflow:auto}code{font-family:ui-monospace,monospace}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px 10px}</style></head><body>' + mdToHtml(inpPdf.value) + '</body></html>');
            w.document.close(); w.focus(); w.print();
          }).catch(function (e) { TH.showError(b, e.message); });
        }));
        return;
      }
      b.appendChild(label('Markdown'));
      var inp = ta(10, '# Heading\n\nSome **bold** text and a [link](https://example.com).'); b.appendChild(inp);
      var outArea = el('div'); b.appendChild(outArea);
      function render() {
        outArea.innerHTML = '';
        try {
          if (op === 'editor') {
            var prev = el('div'); prev.style.cssText = 'border:1px solid var(--border);border-radius:9px;padding:14px;margin-top:12px;';
            outArea.appendChild(el('h3', null, 'Live preview'));
            ensureMarked().then(function () { prev.innerHTML = mdToHtml(inp.value); }).catch(function (e) { prev.innerHTML = ''; TH.showError(outArea, e.message); });
            outArea.appendChild(prev);
          } else if (op === 'to-html') {
            var o = ta(10); o.readOnly = true; outArea.appendChild(o);
            ensureMarked().then(function () { o.value = mdToHtml(inp.value); }).catch(function (e) { TH.showError(outArea, e.message); });
            copyDownloadRow(outArea, function () { return o.value; }, downloadName(tool, 'html'), 'text/html;charset=utf-8');
          } else if (op === 'toc') {
            var heads = extractMdHeadings(inp.value);
            var o2 = ta(8); o2.readOnly = true;
            o2.value = heads.map(function (h) { return '  '.repeat(h.level - 1) + '- [' + h.text + '](#' + githubAnchor(h.text) + ')'; }).join('\n') || 'No headings found.';
            outArea.appendChild(o2);
            copyDownloadRow(outArea, function () { return o2.value; }, downloadName(tool, 'md'));
          } else if (op === 'links') {
            var links = [];
            var re = /!?\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, m;
            while ((m = re.exec(inp.value)) !== null) links.push({ text: m[1], url: m[2], image: inp.value[m.index] === '!' });
            var bare = inp.value.match(/https?:\/\/[^\s<>"')\]]+/g) || [];
            var tbl = el('table', 'data');
            tbl.innerHTML = '<tr><th>Type</th><th>Text</th><th>URL</th></tr>' +
              links.map(function (l) { return '<tr><td>' + (l.image ? 'Image' : 'Link') + '</td><td>' + esc(l.text) + '</td><td><a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.url) + '</a></td></tr>'; }).join('') +
              bare.filter(function (u) { return !links.some(function (l) { return l.url === u; }); }).map(function (u) { return '<tr><td>Bare URL</td><td>—</td><td><a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(u) + '</a></td></tr>'; }).join('');
            if (!links.length && !bare.length) outArea.appendChild(el('p', 'muted', 'No links or images found.'));
            else outArea.appendChild(tbl);
          } else if (op === 'format') {
            var formatted = String(inp.value)
              .replace(/\r\n/g, '\n')
              .split('\n').map(function (l) { return l.replace(/\s+$/, ''); }).join('\n')
              .replace(/(^|\n)(#{1,6}\s+[^\n]+)\n(?!\n)/g, '$1$2\n')
              .replace(/\n{3,}/g, '\n\n')
              .replace(/^(\s*[-*+])\s{2,}/gm, '$1 ')
              .replace(/\n+$/, '\n');
            var o3 = ta(10); o3.readOnly = true; o3.value = formatted; outArea.appendChild(o3);
            copyDownloadRow(outArea, function () { return o3.value; }, downloadName(tool, 'md'));
          }
        } catch (e) { TH.showError(outArea, e.message); }
      }
      inp.addEventListener('input', TH.debounce(render, 200));
      var row = el('div', 'btn-row'); b.appendChild(row);
      row.appendChild(btn(op === 'editor' ? 'Refresh preview' : 'Run', '', render));
      render();
    }
  };

  /* ---------------- htmlcss ---------------- */
  function beautifyHtml(html) {
    var s = String(html).replace(/>\s+</g, '>\n<').trim();
    var lines = s.split('\n'), out = [], depth = 0;
    var voidEls = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)/i;
    lines.forEach(function (line) {
      line = line.trim(); if (!line) return;
      var isClose = /^<\//.test(line);
      var isOpen = /^<[^/!][^>]*[^/]>/.test(line) && !voidEls.test(line.replace(/^</, ''));
      var isSelfClose = /\/>$/.test(line) || /^<!--/.test(line) || voidEls.test(line.replace(/^</, ''));
      if (isClose) depth = Math.max(0, depth - 1);
      out.push('  '.repeat(depth) + line);
      if (isOpen && !isSelfClose && !/<\/\w+>\s*$/.test(line)) depth++;
    });
    return out.join('\n');
  }
  function beautifyCss(css) {
    var s = String(css).replace(/\/\*[\s\S]*?\*\//g, '');
    var out = '', depth = 0, inStr = null;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (inStr) { out += c; if (c === inStr) inStr = null; continue; }
      if (c === '"' || c === "'") { inStr = c; out += c; continue; }
      if (c === '{') { out += ' {\n' + '  '.repeat(++depth); }
      else if (c === '}') { depth = Math.max(0, depth - 1); out = out.replace(/[ \t]+$/, ''); out += '\n' + '  '.repeat(depth) + '}\n' + '  '.repeat(depth); }
      else if (c === ';') { out += ';\n' + '  '.repeat(depth); }
      else if (c === '\n' || c === '\r') { continue; }
      else out += c;
    }
    return out.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }
  function minifyCss(css) {
    var out = '', inStr = null, inComment = false;
    for (var i = 0; i < css.length; i++) {
      var c = css[i], n = css[i + 1];
      if (inComment) { if (c === '*' && n === '/') { inComment = false; i++; } continue; }
      if (inStr) { out += c; if (c === inStr) inStr = null; continue; }
      if (c === '/' && n === '*') { inComment = true; i++; continue; }
      if (c === '"' || c === "'") { inStr = c; out += c; continue; }
      if (/\s/.test(c)) {
        var prev = out[out.length - 1] || '', next = n || '';
        if (/[A-Za-z0-9_\-#.%\)\]]/.test(prev) && /[A-Za-z0-9_\-#.(]/.test(next)) out += ' ';
        continue;
      }
      out += c;
    }
    return out.replace(/\s*([{}:;,>+~])\s*/g, '$1').replace(/;}/g, '}').trim();
  }
  function minifyHtml(html) {
    var s = String(html).replace(/<!--[\s\S]*?-->/g, '');
    var parts = s.split(/(<pre[\s\S]*?<\/pre>|<textarea[\s\S]*?<\/textarea>|<script[\s\S]*?<\/script>)/gi);
    return parts.map(function (p, i) {
      if (i % 2 === 1) return p;
      return p.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').replace(/^\s+|\s+$/gm, '');
    }).join('').trim();
  }
  TH.Engines.htmlcss = {
    mount: function (mountEl, tool, params) {
      var op = (params && params.op) || 'html-format';
      var b = box(mountEl);
      TH.showNotice(b, 'The formatters use a simple indent-based beautifier and the minifiers strip comments and extra whitespace while preserving quoted strings. They are good for everyday cleanup, not a guarantee of spec-perfect output.');
      b.appendChild(label(op.indexOf('css') === 0 ? 'CSS' : op === 'html-to-md' ? 'HTML' : op === 'md-to-html' ? 'Markdown' : 'HTML'));
      var inp = ta(10); b.appendChild(inp);
      b.appendChild(label('Output'));
      var out = ta(10); out.readOnly = true; b.appendChild(out);
      var ext = op.indexOf('css') === 0 ? 'css' : op === 'html-to-md' ? 'md' : op === 'md-to-html' ? 'html' : 'html';
      function run() {
        try {
          if (op === 'html-format') out.value = beautifyHtml(inp.value);
          else if (op === 'css-format') out.value = beautifyCss(inp.value);
          else if (op === 'html-minify') out.value = minifyHtml(inp.value);
          else if (op === 'css-minify') out.value = minifyCss(inp.value);
          else if (op === 'md-to-html') {
            ensureMarked().then(function () { out.value = mdToHtml(inp.value); }).catch(function (e) { TH.showError(b, e.message); });
          } else if (op === 'html-to-md') {
            if (typeof TurndownService === 'undefined') {
              loadScript('https://cdn.jsdelivr.net/npm/turndown@4.0.2/dist/turndown.js').then(function () {
                out.value = new TurndownService().turndown(inp.value);
              }).catch(function (e) { TH.showError(b, e.message); });
            } else out.value = new TurndownService().turndown(inp.value);
          }
        } catch (e) { TH.showError(b, e.message); }
      }
      var row = el('div', 'btn-row'); b.appendChild(row);
      row.appendChild(btn('Run', '', run));
      copyDownloadRow(b, function () { return out.value; }, downloadName(tool, ext), ext === 'html' ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8');
      inp.addEventListener('input', TH.debounce(run, 250));
    }
  };

  /* ---------------- xml ---------------- */
  function prettyXml(xml) {
    var s = String(xml).replace(/>\s+</g, '><').trim();
    var tokens = s.split(/(<[^>]+>)/g).filter(function (t) { return t !== ''; });
    var out = [], depth = 0;
    tokens.forEach(function (tok) {
      if (/^<\?|^<!--|^<!/.test(tok)) { out.push('  '.repeat(depth) + tok); return; }
      if (/^<\//.test(tok)) { depth = Math.max(0, depth - 1); out.push('  '.repeat(depth) + tok); return; }
      if (/^<[^>]*\/>$/.test(tok)) { out.push('  '.repeat(depth) + tok); return; }
      if (/^<[^>]+>$/.test(tok)) { out.push('  '.repeat(depth) + tok); depth++; return; }
      var txt = tok.trim();
      if (txt) out.push('  '.repeat(depth) + txt);
    });
    return out.join('\n');
  }
  TH.Engines.xml = {
    mount: function (mountEl, tool, params) {
      var op = (params && params.op) || 'format';
      var b = box(mountEl);
      b.appendChild(label('XML'));
      var inp = ta(10, '<root><item>value</item></root>'); b.appendChild(inp);
      var out = el('div'); b.appendChild(out);
      function run() {
        out.innerHTML = '';
        try {
          var parser = new DOMParser();
          var doc = parser.parseFromString(inp.value, 'text/xml');
          var err = doc.getElementsByTagName('parsererror')[0];
          if (err) { TH.showError(out, 'Invalid XML: ' + err.textContent); return; }
          if (op === 'validate') {
            var ok = el('div', 'output-box', 'Valid XML. Root element: <' + doc.documentElement.tagName + '>.');
            out.appendChild(ok);
          } else {
            var o = ta(10); o.readOnly = true; o.value = prettyXml(inp.value); out.appendChild(o);
            copyDownloadRow(out, function () { return o.value; }, downloadName(tool, 'xml'), 'application/xml;charset=utf-8');
          }
        } catch (e) { TH.showError(out, e.message); }
      }
      b.appendChild(btn(op === 'validate' ? 'Validate' : 'Format', '', run));
      inp.addEventListener('input', TH.debounce(run, 250));
      run();
    }
  };

  /* ---------------- yaml ---------------- */
  function ensureYaml() {
    if (typeof jsyaml !== 'undefined') return Promise.resolve();
    return loadScript('https://cdnjs.cloudflare.com/ajax/libs/js-yaml/4.1.0/js-yaml.min.js');
  }
  TH.Engines.yaml = {
    mount: function (mountEl, tool, params) {
      var op = (params && params.op) || 'format';
      var b = box(mountEl);
      b.appendChild(label(op === 'from-json' ? 'JSON' : 'YAML'));
      var inp = ta(10, op === 'from-json' ? '{\n  "name": "example",\n  "tags": ["a", "b"]\n}' : 'name: example\ntags:\n  - a\n  - b'); b.appendChild(inp);
      b.appendChild(label('Output'));
      var out = ta(10); out.readOnly = true; b.appendChild(out);
      var ext = op === 'to-json' ? 'json' : 'yaml';
      function run() {
        ensureYaml().then(function () {
          try {
            if (op === 'from-json') out.value = jsyaml.dump(JSON.parse(inp.value));
            else if (op === 'to-json') out.value = JSON.stringify(jsyaml.load(inp.value), null, 2);
            else out.value = jsyaml.dump(jsyaml.load(inp.value));
          } catch (e) { out.value = ''; TH.showError(b, e.message); }
        }).catch(function (e) { TH.showError(b, e.message); });
      }
      var row = el('div', 'btn-row'); b.appendChild(row);
      row.appendChild(btn('Convert', '', run));
      copyDownloadRow(b, function () { return out.value; }, downloadName(tool, ext), ext === 'json' ? 'application/json;charset=utf-8' : 'text/yaml;charset=utf-8');
      inp.addEventListener('input', TH.debounce(run, 250));
      run();
    }
  };

  /* ---------------- sql ---------------- */
  var SQL_KEYWORDS = ['SELECT', 'FROM', 'WHERE', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET', 'JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'FULL JOIN', 'INNER JOIN', 'OUTER JOIN', 'CROSS JOIN', 'ON', 'AND', 'OR', 'INSERT INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE FROM', 'CREATE TABLE', 'ALTER TABLE', 'DROP TABLE', 'UNION', 'UNION ALL', 'DISTINCT', 'AS'];
  function formatSql(sql) {
    var s = ' ' + String(sql).replace(/\s+/g, ' ') + ' ';
    SQL_KEYWORDS.slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (kw) {
      var re = new RegExp('\\b' + kw.replace(/ /g, '\\s+') + '\\b', 'gi');
      s = s.replace(re, '\n' + kw + ' ');
    });
    var lines = s.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    var out = [], depth = 0;
    lines.forEach(function (l) {
      if (/^(FROM|WHERE|GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET|JOIN|LEFT JOIN|RIGHT JOIN|INNER JOIN|UNION)/.test(l)) depth = 1;
      else if (/^(SELECT|INSERT INTO|UPDATE|DELETE FROM|CREATE TABLE)/.test(l)) depth = 0;
      out.push('  '.repeat(depth) + l);
    });
    return out.join('\n');
  }
  TH.Engines.sql = {
    mount: function (mountEl, tool, params) {
      var op = (params && params.op) || 'format';
      var b = box(mountEl);
      if (op === 'insert') {
        TH.showNotice(b, 'Paste rows as CSV (first row = column names) or a JSON array of objects.');
        var dialect = sel([{ value: 'mysql', label: 'MySQL' }, { value: 'postgres', label: 'PostgreSQL' }, { value: 'sqlite', label: 'SQLite' }, { value: 'sqlserver', label: 'SQL Server' }]);
        b.appendChild(label('Dialect')); b.appendChild(dialect);
        b.appendChild(label('Table name'));
        var table = input('text', 'users', 'users'); b.appendChild(table);
        b.appendChild(label('Rows (CSV or JSON)'));
        var inp = ta(8, 'id,name,email\n1,Alice,alice@example.com'); b.appendChild(inp);
        b.appendChild(label('Output'));
        var out = ta(10); out.readOnly = true; b.appendChild(out);
        function run() {
          try {
            var t = inp.value.trim();
            var rows = t.charAt(0) === '[' ? objectsToRows(JSON.parse(t)) : parseCSV(t);
            var q = dialect.value === 'mysql' ? '`' : '"';
            var objs = rowsToObjects(rows);
            out.value = objs.map(function (r) {
              var keys = Object.keys(r).map(function (k) { return q + k + q; });
              var vals = Object.keys(r).map(function (k) {
                var x = r[k];
                if (x === '' || x == null) return 'NULL';
                if (/^-?\d+(\.\d+)?$/.test(String(x).trim())) return String(x).trim();
                return "'" + String(x).replace(/'/g, "''") + "'";
              });
              return 'INSERT INTO ' + q + table.value.trim() + q + ' (' + keys.join(', ') + ') VALUES (' + vals.join(', ') + ');';
            }).join('\n');
          } catch (e) { out.value = ''; TH.showError(b, e.message); }
        }
        b.appendChild(btn('Generate INSERTs', '', run));
        copyDownloadRow(b, function () { return out.value; }, downloadName(tool, 'sql'));
        inp.addEventListener('input', TH.debounce(run, 250)); run();
        return;
      }
      if (op === 'in-clause') {
        b.appendChild(label('Values — one per line, or comma-separated'));
        var inp2 = ta(8, 'apple\nbanana\ncherry'); b.appendChild(inp2);
        var wrap = el('label', 'check-row');
        var numChk = el('input'); numChk.type = 'checkbox'; wrap.appendChild(numChk); wrap.appendChild(document.createTextNode(' Values are numbers (no quotes)')); b.appendChild(wrap);
        b.appendChild(label('Output'));
        var out2 = ta(6); out2.readOnly = true; b.appendChild(out2);
        function run2() {
          var vals = String(inp2.value).split(/[\n,]+/).map(function (v) { return v.trim(); }).filter(Boolean);
          out2.value = 'IN (' + vals.map(function (v) { return numChk.checked ? v : "'" + v.replace(/'/g, "''") + "'"; }).join(', ') + ')';
        }
        b.appendChild(btn('Build IN clause', '', run2));
        copyDownloadRow(b, function () { return out2.value; }, downloadName(tool, 'sql'));
        inp2.addEventListener('input', TH.debounce(run2, 200)); numChk.addEventListener('change', run2); run2();
        return;
      }
      b.appendChild(label('SQL'));
      var inp3 = ta(10, 'select id, name from users where active = 1 order by name limit 10;'); b.appendChild(inp3);
      b.appendChild(label('Output'));
      var out3 = ta(10); out3.readOnly = true; b.appendChild(out3);
      function run3() {
        try { out3.value = op === 'minify' ? String(inp3.value).replace(/\s+/g, ' ').replace(/\s*([(),;=<>])\s*/g, '$1').trim() : formatSql(inp3.value); }
        catch (e) { TH.showError(b, e.message); }
      }
      b.appendChild(btn(op === 'minify' ? 'Minify' : 'Format', '', run3));
      copyDownloadRow(b, function () { return out3.value; }, downloadName(tool, 'sql'));
      inp3.addEventListener('input', TH.debounce(run3, 250)); run3();
    }
  };

  /* ---------------- json ---------------- */
  TH.Engines.json = {
    mount: function (mountEl, tool, params) {
      var op = (params && params.op) || 'format';
      var b = box(mountEl);
      function twoInputs() {
        var row = el('div', 'field-row'); b.appendChild(row);
        var c1 = el('div'); c1.appendChild(label('JSON A')); var a = ta(10); c1.appendChild(a); row.appendChild(c1);
        var c2 = el('div'); c2.appendChild(label('JSON B')); var c = ta(10); c2.appendChild(c); row.appendChild(c2);
        return [a, c];
      }
      function parseOrShow(text, container) {
        try { return JSON.parse(text); }
        catch (e) {
          var lc = jsonErrorLineCol(text, e);
          TH.showError(container, 'Invalid JSON: ' + e.message + (lc ? ' (line ' + lc.line + ', column ' + lc.col + ')' : ''));
          return null;
        }
      }
      if (op === 'viewer') {
        b.appendChild(label('JSON'));
        var inpV = ta(10, '{\n  "name": "example",\n  "tags": ["a", "b"],\n  "meta": { "count": 2 }\n}'); b.appendChild(inpV);
        var tree = el('div'); b.appendChild(tree);
        function buildTree(v, container) {
          container.innerHTML = '';
          function node(val, key) {
            var wrap = el('div');
            if (val && typeof val === 'object') {
              var det = el('details'); det.open = true;
              var sum = el('summary');
              sum.textContent = (key != null ? key + ': ' : '') + (Array.isArray(val) ? 'Array[' + val.length + ']' : 'Object');
              sum.style.cursor = 'pointer'; det.appendChild(sum);
              var inner = el('div'); inner.style.paddingLeft = '18px';
              Object.keys(val).forEach(function (k) { inner.appendChild(node(val[k], k)); });
              det.appendChild(inner); wrap.appendChild(det);
            } else {
              wrap.textContent = (key != null ? key + ': ' : '') + (typeof val === 'string' ? '"' + val + '"' : String(val));
              wrap.style.paddingLeft = '4px';
            }
            return wrap;
          }
          tree.appendChild(node(v, null));
        }
        function runV() { var v = parseOrShow(inpV.value, b); if (v !== null) buildTree(v, tree); }
        b.appendChild(btn('Render tree', '', runV));
        inpV.addEventListener('input', TH.debounce(runV, 250)); runV();
        return;
      }
      if (op === 'diff') {
        var pair = twoInputs();
        var outD = el('div'); b.appendChild(outD);
        function runD() {
          outD.innerHTML = '';
          var a = parseOrShow(pair[0].value, outD); if (a === null) return;
          var c = parseOrShow(pair[1].value, outD); if (c === null) return;
          var diffs = jsonDiff(a, c);
          if (!diffs.length) { outD.appendChild(el('div', 'output-box', 'No differences.')); return; }
          var tbl = el('table', 'data');
          tbl.innerHTML = '<tr><th>Change</th><th>Path</th><th>Value</th></tr>' + diffs.map(function (d) {
            var v = d.type === 'changed' ? JSON.stringify(d.from) + ' → ' + JSON.stringify(d.to) : JSON.stringify(d.value);
            return '<tr><td>' + d.type + '</td><td class="mono">' + esc(d.path) + '</td><td>' + esc(v) + '</td></tr>';
          }).join('');
          outD.appendChild(tbl);
        }
        b.appendChild(btn('Compare', '', runD)); runD();
        return;
      }
      if (op === 'jsonpath') {
        b.appendChild(label('JSON'));
        var inpJ = ta(8, '{\n  "store": { "books": [{ "title": "A", "price": 10 }, { "title": "B", "price": 25 }] }\n}'); b.appendChild(inpJ);
        b.appendChild(label('JSONPath — e.g. $.store.books[*].title, $.store.books[0], $.store.books[?(@.price>15)].title'));
        var pathInp = input('text', '$.store.books[*].title', '$.store.books[*].title'); b.appendChild(pathInp);
        var outJ = el('div', 'output-box'); b.appendChild(outJ);
        function runJ() {
          outJ.textContent = '';
          var v = parseOrShow(inpJ.value, b); if (v === null) return;
          try { outJ.textContent = JSON.stringify(jsonPathEval(v, pathInp.value), null, 2); }
          catch (e) { TH.showError(b, e.message); }
        }
        b.appendChild(btn('Evaluate', '', runJ));
        copyDownloadRow(b, function () { return outJ.textContent; }, downloadName(tool, 'json'), 'application/json;charset=utf-8');
        runJ();
        return;
      }
      b.appendChild(label('JSON'));
      var inp = ta(10, '{\n  "b": 2,\n  "a": { "z": 1, "y": [3, 2] }\n}'); b.appendChild(inp);
      b.appendChild(label('Output'));
      var out = ta(10); out.readOnly = true; b.appendChild(out);
      var outDiv = el('div'); b.appendChild(outDiv);
      function run() {
        outDiv.innerHTML = '';
        try {
          if (op === 'escape') { out.value = JSON.stringify(inp.value); return; }
          if (op === 'unescape') { out.value = JSON.parse('"' + inp.value.replace(/"/g, '\\"') + '"'); return; }
          var v = parseOrShow(inp.value, outDiv); if (v === null) { out.value = ''; return; }
          if (op === 'format') out.value = JSON.stringify(v, null, 2);
          else if (op === 'minify') out.value = JSON.stringify(v);
          else if (op === 'validate') out.value = 'Valid JSON.';
          else if (op === 'sort-keys') out.value = JSON.stringify(sortKeysDeep(v), null, 2);
          else if (op === 'flatten') out.value = JSON.stringify(flattenObj(v), null, 2);
          else if (op === 'unflatten') out.value = JSON.stringify(unflattenObj(v), null, 2);
          else if (op === 'schema') out.value = JSON.stringify(inferSchema(v), null, 2);
          else if (op === 'to-ts') out.value = jsonToTs(v, 'Root');
          else if (op === 'to-sql') out.value = jsonToSql(v, 'items');
          else if (op === 'to-csv') out.value = jsonToCsv(v);
          else out.value = JSON.stringify(v, null, 2);
        } catch (e) { out.value = ''; TH.showError(outDiv, e.message); }
      }
      var row = el('div', 'btn-row'); b.appendChild(row);
      row.appendChild(btn('Run', '', run));
      copyDownloadRow(b, function () { return out.value; }, downloadName(tool, op === 'to-ts' ? 'ts' : op === 'to-csv' ? 'csv' : op === 'to-sql' ? 'sql' : 'json'), op === 'to-ts' ? 'text/plain;charset=utf-8' : 'application/json;charset=utf-8');
      inp.addEventListener('input', TH.debounce(run, 250));
      run();
    }
  };

  /* ---------------- csv ---------------- */
  TH.Engines.csv = {
    mount: function (mountEl, tool, params) {
      var op = (params && params.op) || 'studio';
      var b = box(mountEl);
      var dz = el('div', 'dropzone', 'Drop a CSV file here, or click to choose one — or paste CSV below');
      var fi = el('input'); fi.type = 'file'; fi.accept = '.csv,.tsv,.txt';
      dz.appendChild(fi); b.appendChild(dz);
      var inp = ta(7, 'name,age,city\nAlice,30,Berlin\nBob,25,Paris\nAlice,30,Berlin'); b.appendChild(inp);
      var outArea = el('div'); b.appendChild(outArea);
      var currentRows = [];
      function getRows() {
        var t = inp.value.trim();
        if (!t) return [];
        if (op === 'from-tsv') return parseCSV(t, '\t');
        return parseCSV(t);
      }
      function tableHtml(rows, sortCol, sortDir, filterText) {
        if (!rows.length) return el('p', 'muted', 'No data.');
        var head = rows[0];
        var body = rows.slice(1);
        if (filterText) body = body.filter(function (r) { return r.join(' ').toLowerCase().indexOf(filterText.toLowerCase()) !== -1; });
        if (sortCol != null && sortCol < head.length) {
          body = body.slice().sort(function (a, c) {
            var x = a[sortCol] || '', y = c[sortCol] || '';
            var nx = parseFloat(x), ny = parseFloat(y);
            var cmp = !isNaN(nx) && !isNaN(ny) ? nx - ny : String(x).localeCompare(String(y));
            return sortDir === 'desc' ? -cmp : cmp;
          });
        }
        var wrap = el('div', 'table-wrap');
        var tbl = el('table', 'data');
        tbl.innerHTML = '<tr>' + head.map(function (h, i) { return '<th data-i="' + i + '" style="cursor:pointer">' + esc(h) + ' ↕</th>'; }).join('') + '</tr>' +
          body.map(function (r) { return '<tr>' + head.map(function (h, i) { return '<td>' + esc(r[i] == null ? '' : r[i]) + '</td>'; }).join('') + '</tr>'; }).join('');
        wrap.appendChild(tbl);
        return wrap;
      }
      function render() {
        outArea.innerHTML = '';
        try { currentRows = getRows(); } catch (e) { TH.showError(outArea, e.message); return; }
        if (!currentRows.length) { outArea.appendChild(el('p', 'muted', 'Paste CSV or drop a file to begin.')); return; }
        var head = currentRows[0];
        if (op === 'studio' || op === 'sort-filter') {
          var filterInp = input('text', 'Filter rows…'); outArea.appendChild(filterInp);
          var sortSel = sel([{ value: '', label: 'No sorting' }].concat(head.map(function (h, i) { return { value: String(i), label: 'Sort by ' + h }; })));
          outArea.appendChild(sortSel);
          var dirSel = sel([{ value: 'asc', label: 'Ascending' }, { value: 'desc', label: 'Descending' }]);
          outArea.appendChild(dirSel);
          var tblWrap = el('div'); outArea.appendChild(tblWrap);
          function draw() { tblWrap.innerHTML = ''; tblWrap.appendChild(tableHtml(currentRows, sortSel.value === '' ? null : parseInt(sortSel.value, 10), dirSel.value, filterInp.value)); }
          filterInp.addEventListener('input', TH.debounce(draw, 150));
          sortSel.addEventListener('change', draw); dirSel.addEventListener('change', draw);
          draw();
          var stats = el('p', 'muted', currentRows.length - 1 + ' data rows × ' + head.length + ' columns.');
          outArea.appendChild(stats);
          var row = el('div', 'btn-row'); outArea.appendChild(row);
          row.appendChild(btn('Download CSV', 'secondary', function () { TH.downloadText(toCSV(currentRows), downloadName(tool, 'csv'), 'text/csv;charset=utf-8'); }));
          row.appendChild(btn('Download JSON', 'secondary', function () { TH.downloadText(JSON.stringify(rowsToObjects(currentRows), null, 2), downloadName(tool, 'json'), 'application/json;charset=utf-8'); }));
        } else if (op === 'analyzer') {
          var objs = rowsToObjects(currentRows);
          var tbl = el('table', 'data');
          tbl.innerHTML = '<tr><th>Column</th><th>Type</th><th>Unique</th><th>Empty</th><th>Min / Max / Avg (numeric)</th><th>Top values</th></tr>' + head.map(function (h) {
            var vals = objs.map(function (o) { return o[h]; });
            var nonEmpty = vals.filter(function (v) { return v !== '' && v != null; });
            var nums = nonEmpty.map(Number).filter(function (n) { return !isNaN(n); });
            var type = nums.length === nonEmpty.length && nonEmpty.length ? 'number' : 'text';
            var uniq = {}; nonEmpty.forEach(function (v) { uniq[v] = (uniq[v] || 0) + 1; });
            var top = Object.keys(uniq).sort(function (a, c) { return uniq[c] - uniq[a]; }).slice(0, 3).map(function (k) { return k + ' (' + uniq[k] + ')'; }).join(', ');
            var numStats = nums.length ? Math.min.apply(null, nums) + ' / ' + Math.max.apply(null, nums) + ' / ' + (nums.reduce(function (a, x) { return a + x; }, 0) / nums.length).toFixed(2) : '—';
            return '<tr><td>' + esc(h) + '</td><td>' + type + '</td><td>' + Object.keys(uniq).length + '</td><td>' + (vals.length - nonEmpty.length) + '</td><td>' + numStats + '</td><td>' + esc(top) + '</td></tr>';
          }).join('');
          outArea.appendChild(tbl);
        } else if (op === 'cleaner') {
          var trimChk = el('input'); trimChk.type = 'checkbox'; trimChk.checked = true;
          var dedupChk = el('input'); dedupChk.type = 'checkbox'; dedupChk.checked = true;
          var l1 = el('label', 'check-row'); l1.appendChild(trimChk); l1.appendChild(document.createTextNode(' Trim whitespace')); outArea.appendChild(l1);
          var l2 = el('label', 'check-row'); l2.appendChild(dedupChk); l2.appendChild(document.createTextNode(' Remove duplicate rows')); outArea.appendChild(l2);
          outArea.appendChild(label('Rename columns — one per line, old=new'));
          var ren = ta(3, 'name=full_name'); outArea.appendChild(ren);
          var o = ta(8); o.readOnly = true; outArea.appendChild(o);
          function clean() {
            var rows = currentRows.map(function (r) { return r.slice(); });
            var renMap = {};
            ren.value.split('\n').forEach(function (l) { var p = l.split('='); if (p.length === 2) renMap[p[0].trim()] = p[1].trim(); });
            rows[0] = rows[0].map(function (h) { return renMap[h] || h; });
            if (trimChk.checked) rows = rows.map(function (r) { return r.map(function (c) { return String(c).trim(); }); });
            if (dedupChk.checked) {
              var seen = {};
              rows = rows.filter(function (r, i) { if (i === 0) return true; var k = r.join('\u0000'); if (seen[k]) return false; seen[k] = 1; return true; });
            }
            o.value = toCSV(rows);
          }
          outArea.appendChild(btn('Clean', '', clean));
          copyDownloadRow(outArea, function () { return o.value; }, downloadName(tool, 'csv'), 'text/csv;charset=utf-8');
          clean();
        } else if (op === 'charts') {
          var numericCols = head.map(function (h, i) { return { h: h, i: i }; }).filter(function (c) {
            return currentRows.slice(1).some(function (r) { return !isNaN(parseFloat(r[c.i])); });
          });
          if (!numericCols.length) { outArea.appendChild(el('p', 'muted', 'No numeric columns found to chart.')); return; }
          var colSel = sel(numericCols.map(function (c) { return { value: String(c.i), label: c.h }; }));
          outArea.appendChild(label('Column')); outArea.appendChild(colSel);
          var typeSel = sel(['bar', 'line', 'histogram', 'pie'].map(function (t) { return { value: t, label: t }; }));
          outArea.appendChild(label('Chart type')); outArea.appendChild(typeSel);
          var canvas = el('canvas'); canvas.width = 640; canvas.height = 320; canvas.style.cssText = 'max-width:100%;border:1px solid var(--border);border-radius:9px;margin-top:12px;background:#fff;';
          outArea.appendChild(canvas);
          function drawChart() {
            var ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            var ci = parseInt(colSel.value, 10);
            var vals = currentRows.slice(1).map(function (r) { return parseFloat(r[ci]); }).filter(function (n) { return !isNaN(n); });
            if (!vals.length) return;
            var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals);
            var W = canvas.width, H = canvas.height, pad = 36;
            ctx.strokeStyle = '#999'; ctx.beginPath(); ctx.moveTo(pad, pad); ctx.lineTo(pad, H - pad); ctx.lineTo(W - pad, H - pad); ctx.stroke();
            ctx.fillStyle = '#4f46e5';
            if (typeSel.value === 'pie') {
              var total = vals.reduce(function (a, x) { return a + x; }, 0) || 1;
              var cx = W / 2, cy = H / 2, r = Math.min(W, H) / 2 - pad, start = 0;
              var colors = ['#4f46e5', '#0ea5e9', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
              vals.forEach(function (v, i) {
                var ang = (v / total) * Math.PI * 2;
                ctx.fillStyle = colors[i % colors.length];
                ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, start, start + ang); ctx.closePath(); ctx.fill();
                start += ang;
              });
              return;
            }
            if (typeSel.value === 'histogram') {
              var bins = 10, range = (max - min) || 1, counts = new Array(bins).fill(0);
              vals.forEach(function (v) { var bi = Math.min(bins - 1, Math.floor((v - min) / range * bins)); counts[bi]++; });
              var bmax = Math.max.apply(null, counts);
              counts.forEach(function (c, i) {
                var bw = (W - 2 * pad) / bins;
                ctx.fillRect(pad + i * bw + 2, H - pad - (c / bmax) * (H - 2 * pad), bw - 4, (c / bmax) * (H - 2 * pad));
              });
              return;
            }
            var bw2 = (W - 2 * pad) / vals.length;
            vals.forEach(function (v, i) {
              var h = ((v - Math.min(0, min)) / ((max - Math.min(0, min)) || 1)) * (H - 2 * pad);
              var x = pad + i * bw2, y = H - pad - h;
              if (typeSel.value === 'bar') ctx.fillRect(x + 1, y, Math.max(1, bw2 - 2), h);
              else {
                ctx.fillStyle = '#4f46e5'; ctx.beginPath(); ctx.arc(x + bw2 / 2, y, 3, 0, Math.PI * 2); ctx.fill();
                if (i > 0) {
                  var pv = vals[i - 1];
                  var ph = ((pv - Math.min(0, min)) / ((max - Math.min(0, min)) || 1)) * (H - 2 * pad);
                  ctx.strokeStyle = '#4f46e5'; ctx.beginPath();
                  ctx.moveTo(pad + (i - 1) * bw2 + bw2 / 2, H - pad - ph); ctx.lineTo(x + bw2 / 2, y); ctx.stroke();
                }
              }
            });
          }
          colSel.addEventListener('change', drawChart); typeSel.addEventListener('change', drawChart);
          drawChart();
        } else if (op === 'dedup') {
          var seen2 = {}, kept = [currentRows[0]];
          currentRows.slice(1).forEach(function (r) { var k = r.join('\u0000'); if (!seen2[k]) { seen2[k] = 1; kept.push(r); } });
          var o2 = ta(8); o2.readOnly = true; o2.value = toCSV(kept);
          outArea.appendChild(el('p', 'muted', (currentRows.length - kept.length) + ' duplicate row(s) removed.'));
          outArea.appendChild(o2);
          copyDownloadRow(outArea, function () { return o2.value; }, downloadName(tool, 'csv'), 'text/csv;charset=utf-8');
        } else if (op === 'missing') {
          var tbl2 = el('table', 'data');
          tbl2.innerHTML = '<tr><th>Column</th><th>Missing</th><th>Total rows</th><th>% missing</th></tr>' + head.map(function (h, i) {
            var miss = currentRows.slice(1).filter(function (r) { return !r[i] || r[i].trim() === ''; }).length;
            var total = currentRows.length - 1;
            return '<tr><td>' + esc(h) + '</td><td>' + miss + '</td><td>' + total + '</td><td>' + (total ? (miss / total * 100).toFixed(1) + '%' : '—') + '</td></tr>';
          }).join('');
          outArea.appendChild(tbl2);
        } else if (op === 'split-column') {
          var colSel2 = sel(head.map(function (h, i) { return { value: String(i), label: h }; }));
          outArea.appendChild(label('Column to split')); outArea.appendChild(colSel2);
          var delimInp = input('text', 'Delimiter, e.g. space or -', ' '); outArea.appendChild(label('Delimiter')); outArea.appendChild(delimInp);
          var o3 = ta(8); o3.readOnly = true; outArea.appendChild(o3);
          function split() {
            var ci = parseInt(colSel2.value, 10), d = delimInp.value || ' ';
            var rows = currentRows.map(function (r, ri) {
              var parts = ri === 0 ? [r[ci] + '_1', r[ci] + '_2'] : String(r[ci] || '').split(d);
              var nr = r.slice(0, ci).concat([parts[0] || '', parts[1] || '']).concat(r.slice(ci + 1));
              return nr;
            });
            o3.value = toCSV(rows);
          }
          outArea.appendChild(btn('Split', '', split));
          copyDownloadRow(outArea, function () { return o3.value; }, downloadName(tool, 'csv'), 'text/csv;charset=utf-8');
          split();
        } else if (op === 'merge-columns') {
          var cA = sel(head.map(function (h, i) { return { value: String(i), label: h }; }));
          var cB = sel(head.map(function (h, i) { return { value: String(i), label: h }; }), '1');
          outArea.appendChild(label('First column')); outArea.appendChild(cA);
          outArea.appendChild(label('Second column')); outArea.appendChild(cB);
          var sepInp = input('text', 'Separator', ' '); outArea.appendChild(label('Separator')); outArea.appendChild(sepInp);
          var newName = input('text', 'New column name', 'merged'); outArea.appendChild(label('New column name')); outArea.appendChild(newName);
          var o4 = ta(8); o4.readOnly = true; outArea.appendChild(o4);
          function merge() {
            var ia = parseInt(cA.value, 10), ib = parseInt(cB.value, 10);
            var rows = currentRows.map(function (r, ri) {
              var v = ri === 0 ? newName.value : (r[ia] || '') + sepInp.value + (r[ib] || '');
              return r.concat([v]);
            });
            o4.value = toCSV(rows);
          }
          outArea.appendChild(btn('Merge', '', merge));
          copyDownloadRow(outArea, function () { return o4.value; }, downloadName(tool, 'csv'), 'text/csv;charset=utf-8');
          merge();
        } else if (op === 'to-json' || op === 'from-tsv' || op === 'to-tsv' || op === 'delimiter' || op === 'validate' || op === 'format' || op === 'to-sql') {
          var o5 = ta(9); o5.readOnly = true; outArea.appendChild(o5);
          if (op === 'to-json') o5.value = JSON.stringify(rowsToObjects(currentRows), null, 2);
          else if (op === 'from-tsv' || op === 'to-tsv') o5.value = toCSV(currentRows, '\t');
          else if (op === 'delimiter') {
            var dSel = sel([{ value: ';', label: 'Semicolon ;' }, { value: '|', label: 'Pipe |' }, { value: '\t', label: 'Tab' }, { value: ',', label: 'Comma ,' }]);
            outArea.insertBefore(label('Convert to delimiter'), o5); outArea.insertBefore(dSel, o5);
            var conv = function () { o5.value = toCSV(currentRows, dSel.value); };
            dSel.addEventListener('change', conv); conv();
          } else if (op === 'validate') {
            var bad = [];
            currentRows.forEach(function (r, i) { if (r.length !== head.length) bad.push('Row ' + (i + 1) + ' has ' + r.length + ' fields, expected ' + head.length + '.'); });
            o5.value = bad.length ? bad.join('\n') : 'Valid: all ' + currentRows.length + ' rows have ' + head.length + ' fields.';
          } else if (op === 'format') o5.value = toCSV(currentRows);
          else if (op === 'to-sql') o5.value = jsonToSql(rowsToObjects(currentRows), 'items');
          var ext = op === 'to-json' ? 'json' : op === 'to-sql' ? 'sql' : op === 'to-tsv' ? 'tsv' : 'csv';
          copyDownloadRow(outArea, function () { return o5.value; }, downloadName(tool, ext), ext === 'json' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8');
        }
      }
      TH.wireDropzone(dz, fi, function (files) {
        TH.readFileAsText(files[0]).then(function (txt) { inp.value = txt; render(); });
      });
      inp.addEventListener('input', TH.debounce(render, 250));
      render();
    }
  };

  /* ---------------- reference ---------------- */
  var HTTP_CODES = [
    [100, 'Continue'], [101, 'Switching Protocols'], [102, 'Processing'], [103, 'Early Hints'],
    [200, 'OK'], [201, 'Created'], [202, 'Accepted'], [203, 'Non-Authoritative Information'], [204, 'No Content'], [205, 'Reset Content'], [206, 'Partial Content'], [207, 'Multi-Status'], [208, 'Already Reported'], [226, 'IM Used'],
    [300, 'Multiple Choices'], [301, 'Moved Permanently'], [302, 'Found'], [303, 'See Other'], [304, 'Not Modified'], [305, 'Use Proxy'], [307, 'Temporary Redirect'], [308, 'Permanent Redirect'],
    [400, 'Bad Request'], [401, 'Unauthorized'], [402, 'Payment Required'], [403, 'Forbidden'], [404, 'Not Found'], [405, 'Method Not Allowed'], [406, 'Not Acceptable'], [407, 'Proxy Authentication Required'], [408, 'Request Timeout'], [409, 'Conflict'], [410, 'Gone'], [411, 'Length Required'], [412, 'Precondition Failed'], [413, 'Payload Too Large'], [414, 'URI Too Long'], [415, 'Unsupported Media Type'], [416, 'Range Not Satisfiable'], [417, 'Expectation Failed'], [418, "I'm a teapot"], [421, 'Misdirected Request'], [422, 'Unprocessable Entity'], [423, 'Locked'], [424, 'Failed Dependency'], [425, 'Too Early'], [426, 'Upgrade Required'], [428, 'Precondition Required'], [429, 'Too Many Requests'], [431, 'Request Header Fields Too Large'], [451, 'Unavailable For Legal Reasons'],
    [500, 'Internal Server Error'], [501, 'Not Implemented'], [502, 'Bad Gateway'], [503, 'Service Unavailable'], [504, 'Gateway Timeout'], [505, 'HTTP Version Not Supported'], [506, 'Variant Also Negotiates'], [507, 'Insufficient Storage'], [508, 'Loop Detected'], [511, 'Network Authentication Required']
  ];
  var ASCII_NAMES = { 0: 'NUL (null)', 1: 'SOH', 2: 'STX', 3: 'ETX', 4: 'EOT', 5: 'ENQ', 6: 'ACK', 7: 'BEL (bell)', 8: 'BS (backspace)', 9: 'HT (tab)', 10: 'LF (line feed)', 11: 'VT', 12: 'FF (form feed)', 13: 'CR (carriage return)', 14: 'SO', 15: 'SI', 16: 'DLE', 17: 'DC1', 18: 'DC2', 19: 'DC3', 20: 'DC4', 21: 'NAK', 22: 'SYN', 23: 'ETB', 24: 'CAN', 25: 'EM', 26: 'SUB', 27: 'ESC (escape)', 28: 'FS', 29: 'GS', 30: 'RS', 31: 'US', 32: 'Space', 127: 'DEL' };
  var MIME_TYPES = [
    ['.html', 'text/html'], ['.css', 'text/css'], ['.js', 'text/javascript'], ['.mjs', 'text/javascript'], ['.json', 'application/json'], ['.xml', 'application/xml'], ['.txt', 'text/plain'], ['.csv', 'text/csv'], ['.md', 'text/markdown'], ['.pdf', 'application/pdf'],
    ['.jpg / .jpeg', 'image/jpeg'], ['.png', 'image/png'], ['.gif', 'image/gif'], ['.webp', 'image/webp'], ['.svg', 'image/svg+xml'], ['.ico', 'image/vnd.microsoft.icon'], ['.avif', 'image/avif'], ['.bmp', 'image/bmp'], ['.tif / .tiff', 'image/tiff'],
    ['.mp3', 'audio/mpeg'], ['.wav', 'audio/wav'], ['.ogg', 'audio/ogg'], ['.flac', 'audio/flac'], ['.aac', 'audio/aac'], ['.m4a', 'audio/mp4'], ['.weba', 'audio/webm'],
    ['.mp4', 'video/mp4'], ['.webm', 'video/webm'], ['.mov', 'video/quicktime'], ['.avi', 'video/x-msvideo'], ['.mkv', 'video/x-matroska'],
    ['.zip', 'application/zip'], ['.gz', 'application/gzip'], ['.tar', 'application/x-tar'], ['.rar', 'application/vnd.rar'], ['.7z', 'application/x-7z-compressed'],
    ['.doc', 'application/msword'], ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], ['.xls', 'application/vnd.ms-excel'], ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], ['.ppt', 'application/vnd.ms-powerpoint'], ['.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'], ['.odt', 'application/vnd.oasis.opendocument.text'], ['.ods', 'application/vnd.oasis.opendocument.spreadsheet'], ['.odp', 'application/vnd.oasis.opendocument.presentation'], ['.rtf', 'application/rtf'],
    ['.woff', 'font/woff'], ['.woff2', 'font/woff2'], ['.ttf', 'font/ttf'], ['.otf', 'font/otf'], ['.eot', 'application/vnd.ms-fontobject'],
    ['.wasm', 'application/wasm'], ['.bin', 'application/octet-stream'], ['.exe', 'application/vnd.microsoft.portable-executable'], ['.dmg', 'application/x-apple-diskimage'], ['.deb', 'application/vnd.debian.binary-package'], ['.apk', 'application/vnd.android.package-archive'],
    ['.yaml / .yml', 'application/yaml'], ['.toml', 'application/toml'], ['.sh', 'application/x-sh'], ['.py', 'text/x-python'], ['.php', 'application/x-httpd-php'], ['.java', 'text/x-java-source'], ['.c', 'text/x-c'], ['.cpp', 'text/x-c++'], ['.rs', 'text/rust'], ['.go', 'text/x-go'], ['.rb', 'text/x-ruby'], ['.swift', 'text/x-swift'], ['.kt', 'text/x-kotlin'], ['.ts', 'video/mp2t'], ['.sql', 'application/sql'], ['.epub', 'application/epub+zip'], ['.mobi', 'application/x-mobipocket-ebook'], ['.ics', 'text/calendar'], ['.vcf', 'text/vcard'], ['.rss', 'application/rss+xml'], ['.atom', 'application/atom+xml'], ['.manifest', 'text/cache-manifest'], ['.map', 'application/json']
  ];
  var HTTP_HEADERS = [
    ['Accept', 'Media types the client accepts'], ['Accept-Encoding', 'Encodings the client accepts (gzip, br)'], ['Accept-Language', 'Preferred languages'], ['Authorization', 'Credentials for authentication (Bearer, Basic)'], ['Cache-Control', 'Caching directives'], ['Content-Type', 'Media type of the request/response body'], ['Content-Length', 'Size of the body in bytes'], ['Content-Encoding', 'Encoding applied to the body'], ['Content-Disposition', 'Suggested filename / attachment handling'], ['Cookie', 'Cookies sent to the server'], ['Set-Cookie', 'Cookie the server asks the client to store'], ['Origin', 'Origin of a cross-origin request'], ['Referer', 'URL of the previous page'], ['User-Agent', 'Client software identification'], ['Host', 'Domain and port of the server'], ['Connection', 'Connection handling (keep-alive, close)'], ['Date', 'Date and time the message was sent'], ['ETag', 'Version identifier for a resource'], ['If-None-Match', 'Conditional request using an ETag'], ['If-Modified-Since', 'Conditional request using a date'], ['Last-Modified', 'Date the resource was last changed'], ['Location', 'URL to redirect to'], ['Retry-After', 'Delay before retrying'], ['Server', 'Server software information'], ['X-Content-Type-Options', 'Prevent MIME sniffing (nosniff)'], ['X-Frame-Options', 'Control framing (DENY, SAMEORIGIN)'], ['X-XSS-Protection', 'Legacy XSS filter control'], ['Strict-Transport-Security', 'Force HTTPS (HSTS)'], ['Content-Security-Policy', 'Allowed content sources'], ['Access-Control-Allow-Origin', 'CORS: allowed origins'], ['Access-Control-Allow-Methods', 'CORS: allowed methods'], ['Access-Control-Allow-Headers', 'CORS: allowed headers'], ['Access-Control-Max-Age', 'CORS: preflight cache time'], ['Accept-Ranges', 'Range request support (bytes)'], ['Range', 'Requested byte range'], ['Content-Range', 'Byte range of a partial response'], ['Vary', 'Headers that affect cache selection'], ['WWW-Authenticate', 'Authentication method required'], ['Proxy-Authenticate', 'Proxy authentication required'], ['Transfer-Encoding', 'Transfer encoding (chunked)'], ['Upgrade', 'Request to switch protocols'], ['Via', 'Proxies the message passed through'], ['Warning', 'Additional status / warning info'], ['Allow', 'Methods supported for a resource'], ['Expires', 'Date after which the response is stale']
  ];
  var GIT_COMMANDS = [
    ['git init', 'Create a new repository'], ['git clone <url>', 'Copy a remote repository'], ['git status', 'Show working tree status'], ['git add <file>', 'Stage changes'], ['git add .', 'Stage all changes'], ['git commit -m "msg"', 'Commit staged changes'], ['git push', 'Upload commits to the remote'], ['git pull', 'Fetch and merge from the remote'], ['git fetch', 'Download objects without merging'], ['git branch', 'List branches'], ['git branch <name>', 'Create a branch'], ['git checkout <branch>', 'Switch branches'], ['git switch <branch>', 'Switch branches (newer syntax)'], ['git merge <branch>', 'Merge a branch into the current one'], ['git rebase <branch>', 'Re-apply commits on another base'], ['git log', 'Show commit history'], ['git log --oneline', 'Compact commit history'], ['git diff', 'Show unstaged changes'], ['git diff --staged', 'Show staged changes'], ['git stash', 'Shelve uncommitted changes'], ['git stash pop', 'Restore stashed changes'], ['git reset --soft HEAD~1', 'Undo last commit, keep changes staged'], ['git reset --hard HEAD', 'Discard all uncommitted changes'], ['git revert <commit>', 'Create a commit that undoes a commit'], ['git tag <name>', 'Create a tag'], ['git remote -v', 'List remotes'], ['git remote add origin <url>', 'Add a remote'], ['git cherry-pick <commit>', 'Apply a single commit here'], ['git blame <file>', 'Show who changed each line'], ['git rm <file>', 'Remove a file from the repo']
  ];
  TH.Engines.reference = {
    mount: function (mountEl, tool, params) {
      var kind = (params && params.kind) || 'http-codes';
      var b = box(mountEl);
      var search = input('text', 'Search…'); b.appendChild(search);
      var wrap = el('div', 'table-wrap'); b.appendChild(wrap);
      function rows() {
        if (kind === 'http-codes') return { head: ['Code', 'Meaning'], data: HTTP_CODES.map(function (c) { return [String(c[0]), c[1]]; }) };
        if (kind === 'ascii-table') {
          var d = [];
          for (var i = 0; i <= 127; i++) d.push([String(i), '0x' + ('0' + i.toString(16).toUpperCase()).slice(-2), (i >= 33 && i <= 126) ? String.fromCharCode(i) : '—', ASCII_NAMES[i] || (i >= 33 && i <= 126 ? String.fromCharCode(i) : 'Control character')]);
          return { head: ['Decimal', 'Hex', 'Character', 'Name'], data: d };
        }
        if (kind === 'mime-types') return { head: ['Extension', 'MIME type'], data: MIME_TYPES };
        if (kind === 'http-headers') return { head: ['Header', 'Meaning'], data: HTTP_HEADERS };
        if (kind === 'git-commands') return { head: ['Command', 'What it does'], data: GIT_COMMANDS };
        return { head: ['Item', 'Detail'], data: [] };
      }
      var R = rows();
      function draw() {
        var q = search.value.trim().toLowerCase();
        var filtered = R.data.filter(function (r) { return !q || r.join(' ').toLowerCase().indexOf(q) !== -1; });
        wrap.innerHTML = '';
        var tbl = el('table', 'data');
        tbl.innerHTML = '<tr>' + R.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr>' +
          filtered.map(function (r) { return '<tr>' + r.map(function (c, i) { return i === 0 ? '<td class="mono">' + esc(c) + '</td>' : '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('');
        wrap.appendChild(tbl);
        if (!filtered.length) wrap.appendChild(el('p', 'muted', 'No matches.'));
      }
      search.addEventListener('input', TH.debounce(draw, 120));
      draw();
    }
  };

  /* ---------------- playground ---------------- */
  TH.Engines.playground = {
    mount: function (mountEl, tool, params) {
      var mode = (params && params.mode) || 'html';
      var b = box(mountEl);
      var frame = el('iframe');
      frame.style.cssText = 'width:100%;height:320px;border:1px solid var(--border);border-radius:9px;background:#fff;margin-top:12px;';
      frame.setAttribute('sandbox', 'allow-scripts');
      if (mode === 'html') {
        b.appendChild(label('HTML')); var h = ta(6, '<h1>Hello</h1>\n<p>Edit me live.</p>'); b.appendChild(h);
        b.appendChild(label('CSS')); var c = ta(4, 'h1 { color: #4f46e5; }'); b.appendChild(c);
        b.appendChild(label('JavaScript')); var j = ta(4, "document.querySelector('h1').textContent = 'Hello, playground!';"); b.appendChild(j);
        b.appendChild(frame);
        function run() {
          frame.srcdoc = '<!DOCTYPE html><html><head><style>' + c.value + '</style></head><body>' + h.value + '<script>' + j.value.replace(/<\/script>/gi, '<\\/script>') + '<\/script></body></html>';
        }
        [h, c, j].forEach(function (t) { t.addEventListener('input', TH.debounce(run, 250)); });
        b.appendChild(btn('Run', '', run)); run();
      } else if (mode === 'css') {
        TH.showNotice(b, 'The HTML is fixed; edit the CSS to restyle the page live.');
        b.appendChild(label('CSS')); var c2 = ta(8, 'body { font-family: sans-serif; background: #f6f7fb; }\nh1 { color: #4f46e5; }\n.card { background: #fff; border: 1px solid #e5e7f0; border-radius: 12px; padding: 16px; max-width: 320px; }\nbutton { background: #4f46e5; color: #fff; border: none; padding: 8px 14px; border-radius: 8px; }'); b.appendChild(c2);
        b.appendChild(frame);
        var fixedHtml = '<h1>Style me</h1><div class="card"><p>This card is styled by your CSS.</p><button>Button</button></div>';
        function run2() { frame.srcdoc = '<!DOCTYPE html><html><head><style>' + c2.value + '</style></head><body>' + fixedHtml + '</body></html>'; }
        c2.addEventListener('input', TH.debounce(run2, 250));
        b.appendChild(btn('Run', '', run2)); run2();
      } else {
        TH.showNotice(b, 'JavaScript runs in a sandboxed iframe with no network access. console.log output appears below. document and window refer to the preview frame.');
        b.appendChild(label('JavaScript')); var j2 = ta(8, "console.log('Hello from the playground');\nconsole.log(2 + 3);\ndocument.body.innerHTML = '<h1>JS ran!</h1>';"); b.appendChild(j2);
        var consoleOut = el('div', 'output-box'); b.appendChild(consoleOut);
        b.appendChild(frame);
        function onMsg(e) {
          if (!e.data || e.data.__thConsole == null) return;
          consoleOut.textContent += e.data.__thConsole + '\n';
        }
        window.addEventListener('message', onMsg);
        function run3() {
          consoleOut.textContent = '';
          var code = j2.value.replace(/<\/script>/gi, '<\\/script>');
          frame.srcdoc = '<!DOCTYPE html><html><body><script>var __log=function(){var a=[].slice.call(arguments).map(function(x){try{return typeof x==="object"?JSON.stringify(x):String(x)}catch(e){return String(x)}}).join(" ");window.parent.postMessage({__thConsole:a},"*")};console.log=__log;console.error=__log;try{' + code + '}catch(e){__log("Error: "+e.message)}<\/script></body></html>';
        }
        b.appendChild(btn('Run', '', run3));
        j2.addEventListener('input', TH.debounce(run3, 400));
        run3();
      }
    }
  };

  /* ---------------- misc (text-ish ops only) ---------------- */
  var MISC_TEXT_OPS = ['regex', 'regex-patterns', 'morse', 'rot13', 'base32', 'unicode-inspector', 'url-parser', 'url-cleaner', 'utm-builder', 'query-builder', 'query-parser', 'text-redactor', 'encrypt-text', 'decrypt-text', 'whitespace-visualizer', 'hex-viewer', 'dpi-print', 'color-blind-check', 'exif-viewer', 'exif-remover', 'latex'];
  var REGEX_PATTERNS = [
    ['Email', '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}'],
    ['URL', 'https?:\\/\\/[^\\s<>"\']+'],
    ['IPv4', '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b'],
    ['IPv6', '\\b(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}\\b'],
    ['Date (YYYY-MM-DD)', '\\b\\d{4}-\\d{2}-\\d{2}\\b'],
    ['Time (HH:MM)', '\\b([01]\\d|2[0-3]):[0-5]\\d\\b'],
    ['Phone (international)', '\\+?\\d[\\d\\s().-]{7,}\\d'],
    ['Hex color', '#(?:[0-9a-fA-F]{3}){1,2}\\b'],
    ['Username', '^[a-zA-Z0-9_]{3,16}$'],
    ['Strong password', '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,}$'],
    ['Hashtag', '#[\\w]+'],
    ['Mention', '@[\\w]+'],
    ['Number', '-?\\d[\\d,]*(\\.\\d+)?'],
    ['UUID', '\\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\\b'],
    ['HTML tag', '<\\/?[a-z][^>]*>'],
    ['Credit card (13–19 digits)', '\\b(?:\\d[ -]?){13,19}\\b'],
    ['Postal code (US ZIP)', '\\b\\d{5}(?:-\\d{4})?\\b'],
    ['Slug', '^[a-z0-9]+(?:-[a-z0-9]+)*$'],
    ['Word', '\\b\\w+\\b'],
    ['Whitespace', '\\s+'],
    ['Duplicate words', '\\b(\\w+)\\s+\\1\\b']
  ];
  function b64FromBytes(bytes) {
    var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function bytesFromB64(s) {
    var bin = atob(String(s).replace(/\s+/g, ''));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function cryptoKeyFromPassword(password, salt) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) { return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 100000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); });
  }
  function aesEncrypt(plain, password) {
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return cryptoKeyFromPassword(password, salt).then(function (key) {
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(plain));
    }).then(function (ct) {
      var all = new Uint8Array(16 + 12 + ct.byteLength);
      all.set(salt, 0); all.set(iv, 16); all.set(new Uint8Array(ct), 28);
      return b64FromBytes(all);
    });
  }
  function aesDecrypt(b64, password) {
    var all = bytesFromB64(b64);
    if (all.length < 29) throw new Error('Ciphertext too short — paste the full Base64 output from Encrypt Text.');
    var salt = all.slice(0, 16), iv = all.slice(16, 28), ct = all.slice(28);
    return cryptoKeyFromPassword(password, salt).then(function (key) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ct);
    }).then(function (pt) { return new TextDecoder().decode(pt); });
  }
  function utf8Bytes(ch) {
    var cp = ch.codePointAt(0);
    if (cp < 0x80) return [cp];
    if (cp < 0x800) return [0xC0 | (cp >> 6), 0x80 | (cp & 0x3F)];
    if (cp < 0x10000) return [0xE0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F)];
    return [0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F)];
  }
  function parseExif(buffer) {
    var dv = new DataView(buffer);
    if (dv.getUint16(0) !== 0xFFD8) throw new Error('Not a JPEG file (missing SOI marker).');
    var off = 2;
    while (off + 4 <= dv.byteLength) {
      if (dv.getUint8(off) !== 0xFF) break;
      var marker = dv.getUint8(off + 1);
      var len = dv.getUint16(off + 2);
      if (marker === 0xE1) {
        var seg = new Uint8Array(buffer, off + 4, len - 2);
        if (seg[0] === 0x45 && seg[1] === 0x78 && seg[2] === 0x69 && seg[3] === 0x66) {
          return readTiff(new DataView(buffer, off + 10, len - 8));
        }
      }
      if (marker === 0xDA) break;
      off += 2 + len;
    }
    return null;
  }
  function readTiff(dv) {
    var le = dv.getUint16(0) === 0x4949;
    function u16(o) { return dv.getUint16(o, le); }
    function u32(o) { return dv.getUint32(o, le); }
    function str(o, len) { var s = ''; for (var i = 0; i < len; i++) s += String.fromCharCode(dv.getUint8(o + i)); return s.replace(/\0+$/, ''); }
    function val(type, count, off) {
      var size = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }[type] || 1;
      var base = count * size <= 4 ? off : u32(off);
      if (type === 2) return str(base, count);
      if (type === 3) return count === 1 ? u16(base) : Array.from({ length: count }, function (_, i) { return u16(base + i * 2); }).join(', ');
      if (type === 4) return count === 1 ? u32(base) : Array.from({ length: count }, function (_, i) { return u32(base + i * 4); }).join(', ');
      if (type === 5) {
        var out = [];
        for (var i = 0; i < count; i++) { var n = u32(base + i * 8), d = u32(base + i * 8 + 4); out.push(d ? (n / d).toFixed(6) : '0'); }
        return out.join(', ');
      }
      if (type === 1 || type === 7) return count === 1 ? dv.getUint8(base) : Array.from({ length: count }, function (_, i) { return dv.getUint8(base + i); }).join(', ');
      return '(type ' + type + ')';
    }
    var tags = {};
    var ifdOff = u32(4);
    var n = u16(ifdOff);
    var gpsPtr = null;
    for (var i = 0; i < n; i++) {
      var e = ifdOff + 2 + i * 12;
      var tag = u16(e), type = u16(e + 2), count = u32(e + 4);
      if (tag === 0x8825) gpsPtr = u32(e + 8);
      tags[tag] = val(type, count, e + 8);
    }
    var out = {};
    if (tags[0x010F] != null) out.Make = tags[0x010F];
    if (tags[0x0110] != null) out.Model = tags[0x0110];
    if (tags[0x0132] != null) out.DateTime = tags[0x0132];
    if (tags[0x0112] != null) out.Orientation = tags[0x0112];
    if (tags[0x0100] != null) out.ImageWidth = tags[0x0100];
    if (tags[0x0101] != null) out.ImageHeight = tags[0x0101];
    if (tags[0x829A] != null) out.ExposureTime = tags[0x829A];
    if (tags[0x829D] != null) out.FNumber = tags[0x829D];
    if (tags[0x8822] != null) out.ExposureProgram = tags[0x8822];
    if (tags[0x8827] != null) out.ISO = tags[0x8827];
    if (tags[0x9209] != null) out.Flash = tags[0x9209];
    if (tags[0x920A] != null) out.FocalLength = tags[0x920A];
    if (tags[0xA434] != null) out.LensModel = tags[0xA434];
    if (gpsPtr != null) {
      var gn = u16(gpsPtr);
      var g = {};
      for (var j = 0; j < gn; j++) {
        var ge = gpsPtr + 2 + j * 12;
        g[u16(ge)] = val(u16(ge + 2), u32(ge + 4), ge + 8);
      }
      function gpsCoord(refTag, valTag) {
        if (g[valTag] == null) return null;
        var parts = String(g[valTag]).split(', ').map(parseFloat);
        var dec = (parts[0] || 0) + (parts[1] || 0) / 60 + (parts[2] || 0) / 3600;
        if (g[refTag] === 'S' || g[refTag] === 'W') dec = -dec;
        return dec.toFixed(6);
      }
      var lat = gpsCoord(1, 2), lon = gpsCoord(3, 4);
      if (lat != null && lon != null) out.GPS = lat + ', ' + lon;
      if (g[6] != null) out.GPSAltitude = g[6];
    }
    return out;
  }
  var COLORBLIND = [
    ['Normal vision', null],
    ['Protanopia (no red cones)', [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758]],
    ['Deuteranopia (no green cones)', [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7]],
    ['Tritanopia (no blue cones)', [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525]],
    ['Achromatopsia (no color)', [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114]]
  ];
  function hexToRgb(h) {
    h = String(h).replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    var n = parseInt(h, 16);
    return isNaN(n) ? null : [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function rgbToHex(rgb) {
    return '#' + rgb.map(function (v) { return ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2); }).join('');
  }
  function applyMatrix(rgb, m) {
    if (!m) return rgb;
    return [
      m[0] * rgb[0] + m[1] * rgb[1] + m[2] * rgb[2],
      m[3] * rgb[0] + m[4] * rgb[1] + m[5] * rgb[2],
      m[6] * rgb[0] + m[7] * rgb[1] + m[8] * rgb[2]
    ];
  }
  function contrastRatio(a, b) {
    function lum(rgb) {
      var c = rgb.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    }
    var l1 = lum(a), l2 = lum(b);
    var hi = Math.max(l1, l2), lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }

  TH.Engines.misc = {
    mount: function (mountEl, tool, params) {
      var op = (params && params.op) || '';
      var b = box(mountEl);
      if (MISC_TEXT_OPS.indexOf(op) === -1) {
        TH.showNotice(b, 'This tool (' + (op || 'unknown') + ') is not part of the TEXT engine group and is not implemented here. It belongs to another engine group.');
        return;
      }
      /* ---- shared two-box transform (morse / rot13 / base32) ---- */
      function transformTool(encodeFn, decodeFn, encLabel, decLabel, ph) {
        var mode = sel([{ value: 'encode', label: encLabel }, { value: 'decode', label: decLabel }]);
        b.appendChild(label('Mode')); b.appendChild(mode);
        b.appendChild(label('Input')); var inp = ta(7, ph || ''); b.appendChild(inp);
        b.appendChild(label('Output')); var out = ta(7); out.readOnly = true; b.appendChild(out);
        function run() {
          try { out.value = mode.value === 'encode' ? encodeFn(inp.value) : decodeFn(inp.value); }
          catch (e) { out.value = ''; TH.showError(b, e.message); }
        }
        var row = el('div', 'btn-row'); b.appendChild(row);
        row.appendChild(btn('Run', '', run));
        copyDownloadRow(b, function () { return out.value; }, downloadName(tool, 'txt'));
        inp.addEventListener('input', TH.debounce(run, 200)); mode.addEventListener('change', run);
        run();
      }
      if (op === 'morse') { transformTool(morseEncode, morseDecode, 'Text → Morse', 'Morse → Text', 'Hello world'); return; }
      if (op === 'rot13') { transformTool(TEXT2TEXT.rot13, TEXT2TEXT.rot13, 'Encode (ROT13)', 'Decode (ROT13)', 'Hello world'); return; }
      if (op === 'base32') { transformTool(base32Encode, base32Decode, 'Encode (Base32)', 'Decode (Base32)', 'Hello world'); return; }

      if (op === 'regex') {
        b.appendChild(label('Regular expression'));
        var pat = input('text', 'e.g. \\b\\w+@\\w+\\.\\w+\\b', '\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b'); b.appendChild(pat);
        b.appendChild(label('Flags'));
        var flags = input('text', 'g i m s u y', 'g'); b.appendChild(flags);
        b.appendChild(label('Test text'));
        var txt = ta(6, 'Contact alice@example.com or bob@test.org for details.'); b.appendChild(txt);
        b.appendChild(label('Replace with (leave empty to only match)'));
        var rep = input('text', 'Replacement — $1, $2 for groups', ''); b.appendChild(rep);
        var hl = el('div', 'output-box'); b.appendChild(hl);
        var groupsOut = el('div'); b.appendChild(groupsOut);
        function run() {
          groupsOut.innerHTML = '';
          try {
            var re = new RegExp(pat.value, flags.value);
            var matches = [];
            var m;
            if (re.global) { while ((m = re.exec(txt.value)) !== null) { matches.push(m); if (m[0] === '') re.lastIndex++; } }
            else { var single = re.exec(txt.value); if (single) matches.push(single); }
            var html = '', last = 0;
            matches.forEach(function (mm) {
              html += esc(txt.value.slice(last, mm.index));
              html += '<mark style="background:#fde68a">' + esc(mm[0]) + '</mark>';
              last = mm.index + mm[0].length;
            });
            html += esc(txt.value.slice(last));
            hl.innerHTML = html || '<span class="muted">No matches.</span>';
            var sum = el('p', 'muted', matches.length + ' match(es).' + (rep.value ? ' Replaced text: ' + txt.value.replace(new RegExp(pat.value, flags.value), rep.value) : ''));
            groupsOut.appendChild(sum);
            matches.slice(0, 20).forEach(function (mm, i) {
              var g = el('div', 'output-box', 'Match ' + (i + 1) + ': ' + JSON.stringify(mm[0]) + (mm.length > 1 ? ' — groups: ' + mm.slice(1).map(function (x, gi) { return '$' + (gi + 1) + '=' + JSON.stringify(x); }).join(', ') : ''));
              groupsOut.appendChild(g);
            });
          } catch (e) { hl.textContent = ''; TH.showError(groupsOut, 'Invalid regex: ' + e.message); }
        }
        b.appendChild(btn('Test', '', run));
        [pat, flags, txt, rep].forEach(function (x) { x.addEventListener('input', TH.debounce(run, 200)); });
        run();
        return;
      }
      if (op === 'regex-patterns') {
        var search = input('text', 'Search patterns…'); b.appendChild(search);
        var list = el('div'); b.appendChild(list);
        function draw() {
          list.innerHTML = '';
          var q = search.value.trim().toLowerCase();
          REGEX_PATTERNS.filter(function (p) { return !q || p[0].toLowerCase().indexOf(q) !== -1 || p[1].toLowerCase().indexOf(q) !== -1; }).forEach(function (p) {
            var row = el('div'); row.style.cssText = 'display:flex;gap:10px;align-items:center;margin:8px 0;flex-wrap:wrap';
            row.appendChild(el('b', null, p[0]));
            var code = el('code', 'mono', p[1]); code.style.cssText = 'background:var(--bg-soft);padding:4px 8px;border-radius:6px;word-break:break-all';
            row.appendChild(code);
            row.appendChild(btn('Copy', 'secondary', function () { TH.copyText(p[1]); }));
            list.appendChild(row);
          });
        }
        search.addEventListener('input', TH.debounce(draw, 120));
        draw();
        return;
      }
      if (op === 'unicode-inspector') {
        b.appendChild(label('Text to inspect'));
        var inpU = ta(4, 'Aé😀'); b.appendChild(inpU);
        var wrapU = el('div'); b.appendChild(wrapU);
        function runU() {
          wrapU.innerHTML = '';
          var s = inpU.value;
          if (!s) { wrapU.appendChild(el('p', 'muted', 'Type something above.')); return; }
          var tbl = el('table', 'data');
          tbl.innerHTML = '<tr><th>Char</th><th>Code point</th><th>UTF-8 bytes</th><th>UTF-16 units</th></tr>';
          for (var i = 0; i < s.length; i++) {
            var ch = s[i], cp = s.codePointAt(i);
            if (cp > 0xFFFF) { ch = s.slice(i, i + 2); i++; }
            var utf16 = [];
            for (var j = 0; j < ch.length; j++) utf16.push('0x' + ('0000' + ch.charCodeAt(j).toString(16).toUpperCase()).slice(-4));
            var utf8 = utf8Bytes(ch).map(function (x) { return '0x' + ('0' + x.toString(16).toUpperCase()).slice(-2); }).join(' ');
            tbl.innerHTML += '<tr><td>' + esc(ch) + '</td><td>U+' + ('0000' + cp.toString(16).toUpperCase()).slice(-4) + ' (' + cp + ')</td><td>' + utf8 + '</td><td>' + utf16.join(' ') + '</td></tr>';
          }
          wrapU.appendChild(tbl);
        }
        inpU.addEventListener('input', TH.debounce(runU, 150));
        runU();
        return;
      }
      if (op === 'url-parser') {
        b.appendChild(label('URL'));
        var urlInp = input('url', 'https://user:pass@example.com:8080/path?x=1&y=2#section', 'https://example.com:8080/path/to/page?search=hello&lang=en#top'); b.appendChild(urlInp);
        var wrapP = el('div'); b.appendChild(wrapP);
        function runP() {
          wrapP.innerHTML = '';
          try {
            var u = new URL(urlInp.value);
            var tbl = el('table', 'data');
            var rows = [['Protocol', u.protocol], ['Username', u.username || '—'], ['Password', u.password ? '••••••' : '—'], ['Hostname', u.hostname], ['Port', u.port || '(default)'], ['Path', u.pathname], ['Query string', u.search || '—'], ['Hash', u.hash || '—'], ['Origin', u.origin]];
            tbl.innerHTML = '<tr><th>Part</th><th>Value</th></tr>' + rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td class="mono">' + esc(r[1]) + '</td></tr>'; }).join('');
            wrapP.appendChild(tbl);
            if (u.searchParams && Array.from(u.searchParams).length) {
              wrapP.appendChild(el('h3', null, 'Query parameters'));
              var t2 = el('table', 'data');
              t2.innerHTML = '<tr><th>Key</th><th>Value</th></tr>' + Array.from(u.searchParams).map(function (kv) { return '<tr><td>' + esc(kv[0]) + '</td><td>' + esc(kv[1]) + '</td></tr>'; }).join('');
              wrapP.appendChild(t2);
            }
          } catch (e) { TH.showError(wrapP, 'Invalid URL: ' + e.message); }
        }
        b.appendChild(btn('Parse', '', runP));
        urlInp.addEventListener('input', TH.debounce(runP, 200));
        runP();
        return;
      }
      if (op === 'url-cleaner') {
        TH.showNotice(b, 'Removes tracking parameters (utm_*, fbclid, gclid, msclkid, mc_cid, _ga, etc.) and keeps everything else.');
        b.appendChild(label('URL'));
        var urlC = input('url', 'https://example.com/page?utm_source=twitter&x=1&fbclid=abc', 'https://example.com/page?utm_source=twitter&x=1&fbclid=abc123'); b.appendChild(urlC);
        b.appendChild(label('Clean URL'));
        var outC = input('text', '', ''); outC.readOnly = true; b.appendChild(outC);
        var TRACK = ['fbclid', 'gclid', 'msclkid', 'mc_cid', 'mc_eid', '_ga', '_gac', '_gid', 'dclid', 'igshid', 'vero_id', 'yclid'];
        function runC() {
          try {
            var u = new URL(urlC.value);
            Array.from(u.searchParams.keys()).forEach(function (k) {
              if (k.indexOf('utm_') === 0 || TRACK.indexOf(k) !== -1) u.searchParams.delete(k);
            });
            outC.value = u.toString();
          } catch (e) { outC.value = ''; TH.showError(b, 'Invalid URL: ' + e.message); }
        }
        b.appendChild(btn('Clean URL', '', runC));
        copyDownloadRow(b, function () { return outC.value; }, downloadName(tool, 'txt'));
        urlC.addEventListener('input', TH.debounce(runC, 200));
        runC();
        return;
      }
      if (op === 'utm-builder') {
        b.appendChild(label('Base URL'));
        var base = input('url', 'https://example.com/landing', 'https://example.com/landing'); b.appendChild(base);
        var fr = el('div', 'field-row'); b.appendChild(fr);
        function fld(lblTxt, ph) { var d = el('div'); d.appendChild(label(lblTxt)); var i = input('text', ph); d.appendChild(i); fr.appendChild(d); return i; }
        var src = fld('utm_source', 'google'), med = fld('utm_medium', 'cpc'), camp = fld('utm_campaign', 'spring_sale');
        var term = fld('utm_term', 'running shoes'), cont = fld('utm_content', 'logolink');
        b.appendChild(label('Campaign URL'));
        var outU = input('text', '', ''); outU.readOnly = true; b.appendChild(outU);
        function runU() {
          try {
            var u = new URL(base.value);
            [['utm_source', src.value], ['utm_medium', med.value], ['utm_campaign', camp.value], ['utm_term', term.value], ['utm_content', cont.value]].forEach(function (kv) {
              if (kv[1].trim()) u.searchParams.set(kv[0], kv[1].trim());
            });
            outU.value = u.toString();
          } catch (e) { outU.value = ''; TH.showError(b, 'Enter a valid base URL first.'); }
        }
        b.appendChild(btn('Build URL', '', runU));
        copyDownloadRow(b, function () { return outU.value; }, downloadName(tool, 'txt'));
        [base, src, med, camp, term, cont].forEach(function (x) { x.addEventListener('input', TH.debounce(runU, 200)); });
        runU();
        return;
      }
      if (op === 'query-builder') {
        b.appendChild(label('Parameters — one per line, key=value'));
        var qbInp = ta(6, 'q=hello world\npage=2\nlang=en'); b.appendChild(qbInp);
        b.appendChild(label('Query string'));
        var qbOut = input('text', '', ''); qbOut.readOnly = true; b.appendChild(qbOut);
        function runQb() {
          var parts = [];
          qbInp.value.split('\n').forEach(function (l) {
            var i = l.indexOf('=');
            if (i > 0) parts.push(encodeURIComponent(l.slice(0, i).trim()) + '=' + encodeURIComponent(l.slice(i + 1).trim()));
          });
          qbOut.value = parts.join('&');
        }
        b.appendChild(btn('Build', '', runQb));
        copyDownloadRow(b, function () { return qbOut.value; }, downloadName(tool, 'txt'));
        qbInp.addEventListener('input', TH.debounce(runQb, 200));
        runQb();
        return;
      }
      if (op === 'query-parser') {
        b.appendChild(label('Query string or full URL'));
        var qpInp = input('text', '?q=hello%20world&page=2', '?q=hello%20world&page=2&lang=en'); b.appendChild(qpInp);
        var wrapQ = el('div'); b.appendChild(wrapQ);
        function runQp() {
          wrapQ.innerHTML = '';
          try {
            var qs = qpInp.value;
            var qm = qs.indexOf('?');
            if (qm !== -1) qs = qs.slice(qm + 1);
            qs = qs.replace(/^#.*$/, '');
            var sp = new URLSearchParams(qs);
            var entries = Array.from(sp.entries());
            if (!entries.length) { wrapQ.appendChild(el('p', 'muted', 'No parameters found.')); return; }
            var tbl = el('table', 'data');
            tbl.innerHTML = '<tr><th>Key</th><th>Decoded value</th></tr>' + entries.map(function (kv) { return '<tr><td>' + esc(kv[0]) + '</td><td>' + esc(kv[1]) + '</td></tr>'; }).join('');
            wrapQ.appendChild(tbl);
          } catch (e) { TH.showError(wrapQ, e.message); }
        }
        b.appendChild(btn('Parse', '', runQp));
        qpInp.addEventListener('input', TH.debounce(runQp, 200));
        runQp();
        return;
      }
      if (op === 'text-redactor') {
        b.appendChild(label('Text'));
        var redInp = ta(7, 'Contact John Smith at john@example.com or call 555-123-4567. Card: 4111 1111 1111 1111.'); b.appendChild(redInp);
        var opts = [['emails', 'Emails', true], ['phones', 'Phone numbers', true], ['cards', 'Credit card numbers', true], ['names', 'Capitalized names (best effort)', false]];
        var chks = {};
        opts.forEach(function (o) {
          var l = el('label', 'check-row');
          var c = el('input'); c.type = 'checkbox'; c.checked = o[2]; chks[o[0]] = c;
          l.appendChild(c); l.appendChild(document.createTextNode(' ' + o[1])); b.appendChild(l);
        });
        TH.showNotice(b, 'Name redaction is a heuristic (capitalized word pairs) — it may miss names or over-redact. Review the output before sharing.');
        b.appendChild(label('Redacted text'));
        var redOut = ta(7); redOut.readOnly = true; b.appendChild(redOut);
        function runR() {
          var s = redInp.value;
          if (chks.emails.checked) s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED]');
          if (chks.phones.checked) s = s.replace(/\+?\d[\d\s().-]{7,}\d/g, '[REDACTED]');
          if (chks.cards.checked) s = s.replace(/\b(?:\d[ -]?){13,19}\b/g, '[REDACTED]');
          if (chks.names.checked) s = s.replace(/\b[A-Z][a-z]+ [A-Z][a-z]+\b/g, '[REDACTED]');
          redOut.value = s;
        }
        b.appendChild(btn('Redact', '', runR));
        copyDownloadRow(b, function () { return redOut.value; }, downloadName(tool, 'txt'));
        redInp.addEventListener('input', TH.debounce(runR, 200));
        Object.keys(chks).forEach(function (k) { chks[k].addEventListener('change', runR); });
        runR();
        return;
      }
      if (op === 'encrypt-text' || op === 'decrypt-text') {
        var isEnc = op === 'encrypt-text';
        TH.showNotice(b, 'AES-256-GCM with a PBKDF2-derived key (100,000 iterations, SHA-256). Output is Base64: salt (16 bytes) + IV (12 bytes) + ciphertext. Decrypt Text accepts exactly this format, so the two tools interoperate. Keep your password safe — there is no recovery.');
        b.appendChild(label(isEnc ? 'Plaintext' : 'Base64 ciphertext (from Encrypt Text)'));
        var crInp = ta(6); b.appendChild(crInp);
        b.appendChild(label('Password'));
        var pw = input('password', 'Password'); b.appendChild(pw);
        b.appendChild(label('Output'));
        var crOut = ta(6); crOut.readOnly = true; b.appendChild(crOut);
        function runCr() {
          if (!pw.value) { TH.showError(b, 'Enter a password.'); return; }
          if (!crypto.subtle) { TH.showError(b, 'WebCrypto is unavailable in this browser/context.'); return; }
          var p = isEnc ? aesEncrypt(crInp.value, pw.value) : aesDecrypt(crInp.value.trim(), pw.value);
          p.then(function (r) { crOut.value = r; }).catch(function (e) { crOut.value = ''; TH.showError(b, 'Failed: ' + (e && e.message ? e.message : 'wrong password or corrupted data')); });
        }
        b.appendChild(btn(isEnc ? 'Encrypt' : 'Decrypt', '', runCr));
        copyDownloadRow(b, function () { return crOut.value; }, downloadName(tool, 'txt'));
        return;
      }
      if (op === 'whitespace-visualizer') {
        TH.showNotice(b, 'Spaces become ·, tabs become →, non-breaking spaces become ␣, and line ends show ⏎. The underlying text is unchanged — this is a visual view only.');
        b.appendChild(label('Text'));
        var wInp = ta(8, 'Hello\tworld  \nSecond line with  double spaces'); b.appendChild(wInp);
        var wOut = el('div', 'output-box'); b.appendChild(wOut);
        function runW() {
          wOut.innerHTML = '';
          wOut.appendChild(document.createTextNode(TEXT2TEXT['whitespace-visualize'](wInp.value)));
        }
        wInp.addEventListener('input', TH.debounce(runW, 150));
        runW();
        return;
      }
      if (op === 'hex-viewer') {
        var dz = el('div', 'dropzone', 'Drop a file here, or click to choose one');
        var fi = el('input'); fi.type = 'file';
        dz.appendChild(fi); b.appendChild(dz);
        var searchH = input('text', 'Search hex (e.g. ff d8) or ASCII…'); b.appendChild(searchH);
        var hexOut = el('div', 'output-box'); b.appendChild(hexOut);
        var fileBytes = null;
        function renderHex() {
          hexOut.textContent = '';
          if (!fileBytes) { hexOut.textContent = 'No file loaded.'; return; }
          var q = searchH.value.trim().toLowerCase();
          var lines = [];
          for (var off = 0; off < fileBytes.length; off += 16) {
            var chunk = fileBytes.slice(off, off + 16);
            var hex = Array.from(chunk).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(' ');
            var ascii = Array.from(chunk).map(function (x) { return x >= 32 && x < 127 ? String.fromCharCode(x) : '.'; }).join('');
            var line = ('00000000' + off.toString(16)).slice(-8) + '  ' + hex.padEnd(48, ' ') + '  |' + ascii + '|';
            if (q && line.toLowerCase().indexOf(q) === -1 && ascii.toLowerCase().indexOf(q) === -1) continue;
            lines.push(line);
          }
          hexOut.textContent = lines.slice(0, 2000).join('\n') + (lines.length > 2000 ? '\n… (' + (lines.length - 2000) + ' more lines hidden)' : '') || 'No matches.';
        }
        TH.wireDropzone(dz, fi, function (files) {
          TH.readFileAsBuffer(files[0]).then(function (buf) { fileBytes = new Uint8Array(buf); renderHex(); });
        });
        searchH.addEventListener('input', TH.debounce(renderHex, 200));
        renderHex();
        return;
      }
      if (op === 'dpi-print') {
        b.appendChild(label('Pixels'));
        var px = input('number', 'e.g. 2400', '2400'); b.appendChild(px);
        b.appendChild(label('DPI (dots per inch)'));
        var dpi = input('number', 'e.g. 300', '300'); b.appendChild(dpi);
        b.appendChild(label('Inches'));
        var inch = input('number', 'e.g. 8', '8'); b.appendChild(inch);
        var dpiOut = el('div', 'output-box'); b.appendChild(dpiOut);
        function runDpi() {
          var p = parseFloat(px.value), d = parseFloat(dpi.value), i = parseFloat(inch.value);
          var lines = [];
          if (!isNaN(p) && !isNaN(d) && d > 0) lines.push(p + ' px at ' + d + ' DPI = ' + (p / d).toFixed(2) + ' inches (' + (p / d * 2.54).toFixed(2) + ' cm)');
          if (!isNaN(i) && !isNaN(d)) lines.push(i + ' inches at ' + d + ' DPI = ' + Math.round(i * d) + ' px');
          if (!isNaN(p) && !isNaN(i) && i > 0) lines.push(p + ' px over ' + i + ' inches = ' + (p / i).toFixed(1) + ' DPI');
          [72, 150, 300, 600].forEach(function (dd) {
            if (!isNaN(p)) lines.push('At ' + dd + ' DPI: ' + (p / dd).toFixed(2) + ' in × ' + (p / dd * 2.54).toFixed(1) + ' cm');
          });
          dpiOut.textContent = lines.join('\n') || 'Enter numbers above.';
        }
        [px, dpi, inch].forEach(function (x) { x.addEventListener('input', TH.debounce(runDpi, 150)); });
        runDpi();
        return;
      }
      if (op === 'color-blind-check') {
        TH.showNotice(b, 'Simulations use simple color-matrix approximations for protanopia, deuteranopia, tritanopia and achromatopsia. They are indicative, not a medical test.');
        b.appendChild(label('Sample text'));
        var cbText = input('text', 'Sample text', 'The quick brown fox'); b.appendChild(cbText);
        var fr2 = el('div', 'field-row'); b.appendChild(fr2);
        var d1 = el('div'); d1.appendChild(label('Text color')); var fg = input('text', '#111111', '#111111'); d1.appendChild(fg); fr2.appendChild(d1);
        var d2 = el('div'); d2.appendChild(label('Background color')); var bg = input('text', '#ffffff', '#ffffff'); d2.appendChild(bg); fr2.appendChild(d2);
        var cbWrap = el('div'); b.appendChild(cbWrap);
        function runCb() {
          cbWrap.innerHTML = '';
          var f = hexToRgb(fg.value), g = hexToRgb(bg.value);
          if (!f || !g) { TH.showError(cbWrap, 'Enter colors as hex, e.g. #111111.'); return; }
          COLORBLIND.forEach(function (sim) {
            var f2 = applyMatrix(f, sim[1]), g2 = applyMatrix(g, sim[1]);
            var ratio = contrastRatio(f2, g2);
            var card = el('div'); card.style.cssText = 'margin:10px 0;padding:14px;border:1px solid var(--border);border-radius:9px;background:' + rgbToHex(g2) + ';color:' + rgbToHex(f2);
            card.appendChild(el('b', null, sim[0] + ' — contrast ' + ratio.toFixed(2) + ':1 ' + (ratio >= 4.5 ? '(passes WCAG AA for normal text)' : ratio >= 3 ? '(passes WCAG AA for large text only)' : '(fails WCAG AA)')));
            card.appendChild(el('div', null, cbText.value || 'Sample text'));
            cbWrap.appendChild(card);
          });
        }
        b.appendChild(btn('Check', '', runCb));
        [cbText, fg, bg].forEach(function (x) { x.addEventListener('input', TH.debounce(runCb, 200)); });
        runCb();
        return;
      }
      if (op === 'exif-viewer' || op === 'exif-remover') {
        var dz2 = el('div', 'dropzone', 'Drop a JPEG image here, or click to choose one');
        var fi2 = el('input'); fi2.type = 'file'; fi2.accept = 'image/jpeg,.jpg,.jpeg';
        dz2.appendChild(fi2); b.appendChild(dz2);
        var exOut = el('div'); b.appendChild(exOut);
        var exImg = null, exName = 'image.jpg';
        TH.wireDropzone(dz2, fi2, function (files) {
          var file = files[0]; exName = file.name;
          TH.readFileAsBuffer(file).then(function (buf) {
            exOut.innerHTML = '';
            if (op === 'exif-viewer') {
              try {
                var tags = parseExif(buf);
                if (!tags) { exOut.appendChild(el('p', 'muted', 'No EXIF (APP1) segment found in this JPEG.')); return; }
                var keys = Object.keys(tags);
                if (!keys.length) { exOut.appendChild(el('p', 'muted', 'EXIF segment found, but none of the common tags (make, model, date/time, GPS, exposure) are present.')); return; }
                var tbl = el('table', 'data');
                tbl.innerHTML = '<tr><th>Tag</th><th>Value</th></tr>' + keys.map(function (k) { return '<tr><td>' + esc(k) + '</td><td>' + esc(String(tags[k])) + '</td></tr>'; }).join('');
                exOut.appendChild(tbl);
                exOut.appendChild(el('p', 'muted small', 'Basic TIFF tag reader: make, model, date/time, orientation, dimensions, exposure, ISO, flash, focal length, lens and GPS if present. Other tags are not decoded.'));
              } catch (e) { TH.showError(exOut, e.message); }
            } else {
              TH.loadImageFile(file).then(function (r) {
                exImg = r.img;
                var canvas = document.createElement('canvas');
                canvas.width = r.img.naturalWidth; canvas.height = r.img.naturalHeight;
                canvas.getContext('2d').drawImage(r.img, 0, 0);
                exOut.appendChild(el('p', null, 'Image loaded (' + r.img.naturalWidth + ' × ' + r.img.naturalHeight + '). Re-encoding through a canvas drops all EXIF/metadata.'));
                exOut.appendChild(btn('Download cleaned image (JPEG)', '', function () {
                  TH.canvasToBlob(canvas, 'image/jpeg', 0.92).then(function (blob) {
                    TH.downloadBlob(blob, exName.replace(/\.[^.]+$/, '') + '-no-exif.jpg');
                  }).catch(function (e) { TH.showError(exOut, e.message); });
                }));
              }).catch(function (e) { TH.showError(exOut, e.message); });
            }
          });
        });
        if (op === 'exif-remover') TH.showNotice(b, 'Re-encodes the image via canvas, which strips EXIF and other metadata. The output is a new JPEG (quality 92%) — pixel data is preserved, metadata is not.');
        return;
      }
      if (op === 'latex') {
        TH.showNotice(b, 'Renders with KaTeX (CDN) — a fast LaTeX subset for math, not full TeX Live. Macros, packages and document classes are not supported.');
        b.appendChild(label('LaTeX'));
        var lx = ta(6, '\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}'); b.appendChild(lx);
        var lxOut = el('div'); lxOut.style.cssText = 'border:1px solid var(--border);border-radius:9px;padding:18px;margin-top:12px;min-height:80px;background:#fff;'; b.appendChild(lxOut);
        function renderLx() {
          lxOut.innerHTML = '';
          loadCss('https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css');
          if (typeof katex === 'undefined') {
            loadScript('https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js').then(function () { renderLx(); }).catch(function (e) { TH.showError(lxOut, 'KaTeX failed to load (CDN blocked).'); });
            return;
          }
          try { katex.render(lx.value, lxOut, { throwOnError: false, displayMode: true }); }
          catch (e) { TH.showError(lxOut, e.message); }
        }
        var rowL = el('div', 'btn-row'); b.appendChild(rowL);
        rowL.appendChild(btn('Render', '', renderLx));
        rowL.appendChild(btn('Print / Save as PDF', 'secondary', function () { window.print(); }));
        lx.addEventListener('input', TH.debounce(renderLx, 250));
        renderLx();
        return;
      }
    }
  };
})();
