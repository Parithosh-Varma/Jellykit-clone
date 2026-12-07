// Build script — generates the static site from data/registry.json.
// Usage: node scripts/build.js
// Outputs: tools/<slug>.html, categories/<cat>.html, index.html,
// assets/js/tools.js, assets/js/engines.js (dispatcher + engines/*.js),
// assets/js/custom/<slug>.js, sitemap.xml, robots.txt, .nojekyll
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITE_URL = 'https://parithosh-varma.github.io/Jellykit-clone/'; // change to your domain in README
const SITE_NAME = 'ToolHive';

const CDN = {
  PDFLIB: '<script src="https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js"></script>',
  PDFJS: '<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>\n<script>if(window.pdfjsLib){pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";}</script>',
  JSZIP: '<script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>',
  JSYAML: '<script src="https://cdnjs.cloudflare.com/ajax/libs/js-yaml/4.1.0/js-yaml.min.js"></script>',
  MARKED: '<script src="https://cdn.jsdelivr.net/npm/marked@12.0.0/marked.min.js"></script>',
  TURNDOWN: '<script src="https://cdn.jsdelivr.net/npm/turndown@4.0.2/dist/turndown.js"></script>',
  KATEX: '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">\n<script src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js"></script>',
  QRGEN: '<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"></script>',
  JSBARCODE: '<script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"></script>',
  JSQR: '<script src="https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js"></script>',
  GIFJS: '<script src="https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.js"></script>',
  GIFUCT: '<script src="https://cdn.jsdelivr.net/npm/gifuct-js@2.1.2/dist/gifuct-js.min.js"></script>',
  NACL: '<script src="https://cdnjs.cloudflare.com/ajax/libs/tweetnacl/1.0.3/nacl.min.js"></script>',
  SOUNDTOUCH: '<script src="https://cdn.jsdelivr.net/npm/soundtouchjs@0.1.2/dist/soundtouch.min.js"></script>',
};

// Which CDN scripts each engine needs.
const ENGINE_CDN = {
  pdf: ['PDFLIB', 'PDFJS'],
  image: ['JSZIP', 'PDFLIB', 'PDFJS', 'GIFJS', 'GIFUCT'],
  file: ['JSZIP'],
  media: ['GIFJS', 'GIFUCT', 'SOUNDTOUCH'],
  qr: ['QRGEN', 'JSBARCODE', 'JSQR'],
  yaml: ['JSYAML'],
  markdown: ['MARKED', 'TURNDOWN', 'KATEX'],
  htmlcss: ['MARKED', 'TURNDOWN'],
  misc: ['NACL', 'QRGEN'],
  json: [],
  csv: [],
  text2text: [],
  text2stats: [],
  textdiff: [],
  textgen: [],
  generator: [],
  converter: [],
  calc: [],
  cssgen: [],
  color: [],
  reference: [],
  playground: [],
  timer: [],
  docgen: [],
  xml: [],
  sql: [],
  custom: [],
};

// Extra CDN detection for custom files (scan for known globals).
const CUSTOM_CDN_SCAN = [
  ['PDFLib', 'PDFLIB'], ['pdfjsLib', 'PDFJS'], ['JSZip', 'JSZIP'],
  ['jsyaml', 'JSYAML'], ['marked', 'MARKED'], ['TurndownService', 'TURNDOWN'],
  ['katex', 'KATEX'], ['qrcode', 'QRGEN'], ['JsBarcode', 'JSBARCODE'],
  ['jsQR', 'JSQR'], ['GIF', 'GIFJS'], ['gifuct', 'GIFUCT'], ['nacl', 'NACL'],
];

const CATEGORIES = [
  ['images', 'Images'], ['pdf', 'PDF'], ['data', 'Data'], ['developer', 'Developer'],
  ['text', 'Text'], ['design', 'Design'], ['files', 'Files'], ['utilities', 'Utilities'],
  ['business', 'Business'], ['social', 'Social'], ['security', 'Security'], ['media', 'Media'],
];
const CAT_NAMES = Object.fromEntries(CATEGORIES);
const CAT_DESC = {
  images: 'Edit, convert, optimize and transform images locally.',
  pdf: 'Merge, split, convert and edit PDFs in your browser.',
  data: 'Explore, clean, chart and convert CSV and JSON.',
  developer: 'Encoders, formatters, generators and dev utilities.',
  text: 'Write, clean, count and transform text.',
  design: 'Color, gradients, CSS, SVG and typography.',
  files: 'Inspect, archive, rename, compare and analyze files.',
  utilities: 'Unit converters and everyday calculators.',
  business: 'Invoices, receipts, quotes and the numbers behind a business.',
  social: 'Post images, captions, hashtags and character limits for every platform.',
  security: 'Passwords, keys, hashes and encryption — all local.',
  media: 'Inspect and trim audio, extract video frames, make GIFs.',
};

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function metaDesc(s) {
  return esc(String(s || '').replace(/\s+/g, ' ').trim().slice(0, 155));
}
function ensureDir(d) { fs.mkdirSync(d, { recursive: true }); }
function write(p, content) { ensureDir(path.dirname(p)); fs.writeFileSync(p, content); }

const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'registry.json'), 'utf8'));
// Skip pending tools (no working implementation yet) — they are NOT given pages.
const tools = registry.filter(t => t.engine !== 'pending');
const pending = registry.filter(t => t.engine === 'pending');
const byCat = {};
for (const t of tools) {
  (byCat[t.category] = byCat[t.category] || []).push(t);
  for (const c of t.cross || []) (byCat[c] = byCat[c] || []).push(t);
}

const HEADER = (root) => `
<header class="site-header"><div class="container header-inner">
<a class="logo" href="${root}index.html"><span class="logo-mark">TH</span> ${SITE_NAME}</a>
<nav class="site-nav"><a href="${root}index.html">Home</a><a href="${root}index.html#categories">Categories</a><a href="${root}index.html#favorites">Favorites</a></nav>
<input class="header-search" type="search" placeholder="Search tools…" aria-label="Search tools" oninput="if(window.ToolHiveHome){ToolHiveHome.quickSearch(this.value)}">
</div></header>`;

const FOOTER = (root) => `
<footer class="site-footer"><div class="container"><div class="cols">
<div><b>${SITE_NAME}</b><br>Free tools that run entirely in your browser.<br>Your files never leave your device.</div>
<div><b>Categories</b><br>${CATEGORIES.map(([s, n]) => `<a href="${root}categories/${s}.html">${n}</a>`).join(' · ')}</div>
<div><b>About</b><br><a href="${root}index.html">All tools</a><br><span class="small">No sign-up. No uploads. No tracking.</span></div>
</div><p class="small">© 2026 ${SITE_NAME}. Built for the open web.</p></div></footer>`;

const AD_TOP = `<!-- Ad slot: leaderboard (top). Paste your ad code (e.g. AdSense) inside this div. -->\n<div class="ad-slot ad-leaderboard" data-ad-slot="leaderboard">Advertisement</div>`;
const AD_MID = `<!-- Ad slot: rectangle (in-content). Paste your ad code (e.g. AdSense) inside this div. -->\n<div class="ad-slot ad-rectangle" data-ad-slot="rectangle">Advertisement</div>`;

// ---------- dispatcher (prepended to engines.js bundle) ----------
const DISPATCHER = `/* ToolHive engine dispatcher (generated by scripts/build.js). */
(function () {
  'use strict';
  var TH = window.ToolHive = window.ToolHive || {};
  TH.Engines = TH.Engines || {};
  TH.mountTool = function (tool, params) {
    var root = document.getElementById('tool-root');
    if (!root) return;
    var engine = TH.Engines[tool.engine];
    if (!engine || typeof engine.mount !== 'function') {
      root.innerHTML = '<div class="notice">This tool is not available yet. Try one of the related tools below.</div>';
      return;
    }
    try { engine.mount(root, tool, params || {}); }
    catch (e) {
      console.error(e);
      TH.showError(root, 'Something went wrong loading this tool: ' + (e && e.message ? e.message : e));
    }
  };
})();
`;

// ---------- build engines.js bundle ----------
// NOTE: dev.js and text.js BOTH register TH.Engines.misc (different op
// subsets). A plain concat would let the later file overwrite the earlier
// one, breaking the other's tools. So during bundling we rename them to
// __miscDev / __miscText and append a dispatcher (below) that routes by op.
const { execSync } = require('child_process');
const MISC_DEV_OPS = ['jwt-decode', 'jwt-sign', 'cron', 'totp', 'keypair',
  'subnet', 'subnet-split', 'ip-range', 'ipv6', 'ip-convert', 'chmod',
  'curl-convert', 'curl-gen', 'fetch-gen', 'axios-gen', 'httpie-gen',
  'http-client', 'user-agent', 'browser-info', 'keyboard', 'github-url', 'semver'];
ensureDir(path.join(ROOT, 'assets', 'js', 'engines'));
const engineFiles = fs.readdirSync(path.join(ROOT, 'assets', 'js', 'engines'))
  .filter(f => f.endsWith('.js')).sort();
let bundle = DISPATCHER + '\n';
const bundled = [];
for (const f of engineFiles) {
  const full = path.join(ROOT, 'assets', 'js', 'engines', f);
  try {
    execSync('node --check ' + JSON.stringify(full), { stdio: 'ignore' });
  } catch (e) {
    console.log('SKIP engine file (syntax error, probably still being written): ' + f);
    continue;
  }
  let src = fs.readFileSync(full, 'utf8');
  if (f === 'dev.js') src = src.replace('TH.Engines.misc = {', 'TH.Engines.__miscDev = {');
  if (f === 'text.js') src = src.replace('TH.Engines.misc = {', 'TH.Engines.__miscText = {');
  bundle += '\n/* ---- engines/' + f + ' ---- */\n' + src + '\n';
  bundled.push(f);
}
// Misc dispatcher: routes misc ops to the dev or text implementation.
bundle += `
/* ---- misc dispatcher (dev.js + text.js each own a misc subset) ---- */
(function () {
  'use strict';
  var TH = window.ToolHive;
  var DEV_OPS = ${JSON.stringify(MISC_DEV_OPS)};
  TH.Engines.misc = {
    mount: function (mountEl, tool, params) {
      var op = (params && params.op) || '';
      if (DEV_OPS.indexOf(op) !== -1 && TH.Engines.__miscDev) {
        return TH.Engines.__miscDev.mount(mountEl, tool, params);
      }
      if (TH.Engines.__miscText) {
        return TH.Engines.__miscText.mount(mountEl, tool, params);
      }
      TH.showNotice(mountEl, 'This tool (' + (op || 'unknown') + ') is not implemented.');
    }
  };
})();
`;
write(path.join(ROOT, 'assets', 'js', 'engines.js'), bundle);

// ---------- copy custom tool files ----------
ensureDir(path.join(ROOT, 'assets', 'js', 'custom'));
const customSrc = path.join(ROOT, 'data', 'custom');
if (fs.existsSync(customSrc)) {
  for (const f of fs.readdirSync(customSrc).filter(x => x.endsWith('.js'))) {
    fs.copyFileSync(path.join(customSrc, f), path.join(ROOT, 'assets', 'js', 'custom', f));
  }
}

// ---------- tool pages ----------
let pages = 0;
for (const t of tools) {
  const cdnKeys = new Set(ENGINE_CDN[t.engine] || []);
  let customScript = '';
  if (t.engine === 'custom') {
    customScript = `<script src="../assets/js/custom/${t.slug}.js"></script>`;
    const src = path.join(customSrc, t.slug + '.js');
    if (fs.existsSync(src)) {
      const body = fs.readFileSync(src, 'utf8');
      for (const [token, key] of CUSTOM_CDN_SCAN) if (body.includes(token)) cdnKeys.add(key);
    }
  }
  const cdnScripts = [...cdnKeys].map(k => CDN[k]).join('\n');
  const init = t.engine === 'custom'
    ? `try { run(document.getElementById('tool-root')); } catch (e) { console.error(e); ToolHive.showError(document.getElementById('tool-root'), 'Something went wrong loading this tool: ' + (e && e.message ? e.message : e)); }`
    : `ToolHive.mountTool(${JSON.stringify({ name: t.name, slug: t.slug, engine: t.engine, category: t.category })}, ${JSON.stringify(t.params || {})});`;
  const related = (byCat[t.category] || []).filter(x => x.slug !== t.slug).slice(0, 6);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(t.name)} — ${SITE_NAME}</title>
<meta name="description" content="${metaDesc(t.desc)}">
<link rel="stylesheet" href="../assets/css/style.css">
</head>
<body>
${HEADER('../')}
<main class="container tool-page">
<a class="back-link" href="../index.html">&larr; All tools</a>
<h1>${esc(t.name)}</h1>
<p class="tool-intro">${esc(t.desc)} Everything runs in your browser — your files never leave this device.</p>
${AD_TOP}
<div class="tool-box"><div id="tool-root"><p class="muted">Loading…</p></div></div>
${AD_MID}
<section class="how"><h2>How it works</h2>
<ol><li>Use the tool above — nothing is uploaded anywhere.</li><li>Copy or download your result when you are happy with it.</li><li>Close the tab and your data is gone; nothing is stored on a server.</li></ol>
<p class="small muted">Category: <a href="../categories/${t.category}.html">${esc(CAT_NAMES[t.category] || t.category)}</a>${(t.cross || []).map(c => ` · <a href="../categories/${c}.html">${esc(CAT_NAMES[c] || c)}</a>`).join('')}</p>
</section>
${related.length ? `<section class="related"><h2>Related tools</h2><div class="tool-grid">${related.map(r => `<a class="tool-card" href="${r.slug}.html"><span class="cat">${esc(CAT_NAMES[r.category] || r.category)}</span><h3>${esc(r.name)}</h3><p>${esc(r.desc)}</p></a>`).join('')}</div></section>` : ''}
</main>
${FOOTER('../')}
<script src="../assets/js/common.js"></script>
<script src="../assets/js/engines.js"></script>
${cdnScripts}
${customScript}
<script>
${init}
</script>
</body>
</html>
`;
  write(path.join(ROOT, 'tools', t.slug + '.html'), html);
  pages++;
}

// ---------- category pages ----------
for (const [slug, name] of CATEGORIES) {
  const list = (byCat[slug] || []).slice().sort((a, b) => a.name.localeCompare(b.name));
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(name)} Tools — ${SITE_NAME}</title>
<meta name="description" content="${metaDesc(CAT_DESC[slug] || '')} Free ${name.toLowerCase()} tools that run entirely in your browser.">
<link rel="stylesheet" href="../assets/css/style.css">
</head>
<body>
${HEADER('../')}
<main class="container tool-page">
<a class="back-link" href="../index.html">&larr; All tools</a>
<h1>${esc(name)} tools</h1>
<p class="tool-intro">${esc(CAT_DESC[slug] || '')}</p>
${AD_TOP}
<div class="tool-grid">
${list.map(t => `<a class="tool-card" href="../tools/${t.slug}.html"><span class="cat">${esc(name)}</span><h3>${esc(t.name)}</h3><p>${esc(t.desc)}</p></a>`).join('\n')}
</div>
</main>
${FOOTER('../')}
<script src="../assets/js/common.js"></script>
<script src="../assets/js/tools.js"></script>
</body>
</html>
`;
  write(path.join(ROOT, 'categories', slug + '.html'), html);
}

// ---------- assets/js/tools.js (client-side registry for search) ----------
const clientRegistry = tools.map(t => ({
  name: t.name, slug: t.slug, category: t.category,
  cross: t.cross || [], desc: t.desc,
}));
write(path.join(ROOT, 'assets', 'js', 'tools.js'),
  'window.TOOLHIVE_TOOLS = ' + JSON.stringify(clientRegistry) + ';\n' +
  'window.TOOLHIVE_CATEGORIES = ' + JSON.stringify(CATEGORIES) + ';\n');

// ---------- homepage ----------
const mostUsed = ['photo-editor', 'image-compressor', 'image-converter', 'merge-pdf',
  'split-pdf', 'compress-pdf', 'json-formatter', 'regex-tester', 'diff-checker',
  'qr-code-generator', 'password-generator', 'uuid-generator', 'base64-encoder',
  'timestamp-converter', 'word-counter', 'unit-converter'].map(s => tools.find(t => t.slug === s)).filter(Boolean);
const quick = ['photo-editor', 'image-compressor', 'image-converter', 'merge-pdf',
  'split-pdf', 'json-formatter', 'password-generator', 'unit-converter', 'qr-code-generator',
  'word-counter'].map(s => tools.find(t => t.slug === s)).filter(Boolean);
const catCounts = {};
for (const [slug] of CATEGORIES) catCounts[slug] = (byCat[slug] || []).length;

const indexHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${SITE_NAME} — Free Online Tools, No Upload</title>
<meta name="description" content="${tools.length} free tools that run entirely in your browser: images, PDFs, data, code, text, design, files and everyday utilities. No sign-up, no install, your files never leave this device.">
<link rel="stylesheet" href="assets/css/style.css">
</head>
<body>
${HEADER('')}
<main>
<section class="hero container">
<span class="pill">${tools.length} free tools &middot; runs in your browser</span>
<h1>Every tool you need.<br>Right in your browser.</h1>
<p>Images, PDFs, data, code, files — processed directly on your device. Nothing is uploaded, nothing is tracked, nothing to install.</p>
<div class="search-wrap">
<input id="home-search" class="search-box" type="search" placeholder="Search ${tools.length} tools… (try &quot;pdf&quot;, &quot;qr&quot;, &quot;json&quot;)" aria-label="Search tools" autocomplete="off">
<div class="search-hint">Tip: press <b>/</b> to jump to search.</div>
</div>
</section>
${AD_TOP}
<section class="section container" id="quick">
<div class="section-head"><h2>Quick actions</h2></div>
<div class="quick-actions">
${quick.map(t => `<a class="chip" href="tools/${t.slug}.html"><span class="dot"></span>${esc(t.name)}</a>`).join('\n')}
</div>
</section>
<section class="section container" id="most-used">
<div class="section-head"><h2>Most used</h2><span class="count">The tools people reach for every day</span></div>
<div class="tool-grid">
${mostUsed.map((t, i) => `<a class="tool-card" href="tools/${t.slug}.html"><span class="cat">${String(i + 1).padStart(2, '0')} &middot; ${esc(CAT_NAMES[t.category] || t.category)}</span><h3>${esc(t.name)}</h3><p>${esc(t.desc)}</p></a>`).join('\n')}
</div>
</section>
<section class="section container" id="favorites">
<div class="section-head"><h2>Your tools</h2><span class="count">Tap the star on any tool to pin it here</span></div>
<div class="tool-grid" id="fav-grid"><p class="muted">No favorites yet — tap the star on any tool to keep it here. Favorites are stored in this browser only.</p></div>
</section>
<section class="section container" id="recent">
<div class="section-head"><h2>Recent files</h2><span class="count">Only names are kept, in this browser</span></div>
<div id="recent-list"><p class="muted">Nothing here yet — files you open show up here so you can pick up where you left off.</p></div>
</section>
<section class="section container" id="categories">
<div class="section-head"><h2>Browse ${tools.length} tools</h2></div>
<div class="cat-grid">
${CATEGORIES.map(([slug, name]) => `<a class="cat-card" href="categories/${slug}.html"><span class="cat-icon">${esc(name.slice(0, 2).toUpperCase())}</span><span><b>${esc(name)}</b><span>${catCounts[slug]} tools</span></span></a>`).join('\n')}
</div>
</section>
<section class="section container" id="all-tools">
<div class="section-head"><h2>All tools</h2><span class="count" id="all-count">${tools.length} tools</span></div>
<div class="tool-grid" id="all-grid"></div>
<p class="muted small" id="no-results" style="display:none">No tools match that search.</p>
</section>
${AD_MID}
</main>
${FOOTER('')}
<script src="assets/js/common.js"></script>
<script src="assets/js/tools.js"></script>
<script>
(function () {
  var TH = window.ToolHive;
  var tools = window.TOOLHIVE_TOOLS || [];
  var cats = Object.fromEntries(window.TOOLHIVE_CATEGORIES || []);
  var grid = document.getElementById('all-grid');
  var searchInput = document.getElementById('home-search');
  var favGrid = document.getElementById('fav-grid');
  var recentList = document.getElementById('recent-list');

  function card(t) {
    var a = document.createElement('a');
    a.className = 'tool-card';
    a.href = 'tools/' + t.slug + '.html';
    var fav = TH.isFav(t.slug);
    a.innerHTML = '<span class="cat">' + TH.escapeHtml(cats[t.category] || t.category) + '</span>' +
      '<h3>' + TH.escapeHtml(t.name) + '</h3><p>' + TH.escapeHtml(t.desc) + '</p>' +
      '<button class="fav-btn' + (fav ? ' faved' : '') + '" title="Pin to favorites" aria-label="Pin ' + TH.escapeHtml(t.name) + ' to favorites">' + (fav ? '★' : '☆') + '</button>';
    a.querySelector('.fav-btn').addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var nowFav = TH.toggleFav(t.slug);
      this.textContent = nowFav ? '★' : '☆';
      this.classList.toggle('faved', nowFav);
      renderFavs();
    });
    return a;
  }

  function renderAll(filter) {
    var q = (filter || '').trim().toLowerCase();
    grid.innerHTML = '';
    var shown = 0;
    tools.forEach(function (t) {
      var hay = (t.name + ' ' + t.desc + ' ' + t.category + ' ' + (t.cross || []).join(' ')).toLowerCase();
      if (q && hay.indexOf(q) === -1) return;
      grid.appendChild(card(t));
      shown++;
    });
    document.getElementById('all-count').textContent = shown + ' tools';
    document.getElementById('no-results').style.display = shown ? 'none' : 'block';
  }

  function renderFavs() {
    var favs = TH.getFavs();
    favGrid.innerHTML = '';
    if (!favs.length) {
      favGrid.innerHTML = '<p class="muted">No favorites yet — tap the star on any tool to keep it here. Favorites are stored in this browser only.</p>';
      return;
    }
    favs.forEach(function (slug) {
      var t = tools.find(function (x) { return x.slug === slug; });
      if (t) favGrid.appendChild(card(t));
    });
  }

  function renderRecent() {
    var rec = TH.getRecentFiles();
    if (!rec.length) return;
    recentList.innerHTML = '';
    var ul = document.createElement('ul');
    ul.className = 'file-list';
    rec.forEach(function (r) {
      var li = document.createElement('li');
      var d = new Date(r.time);
      li.innerHTML = '<span>' + TH.escapeHtml(r.name) + '</span><span class="muted small">' + d.toLocaleString() + '</span>';
      ul.appendChild(li);
    });
    recentList.appendChild(ul);
  }

  searchInput.addEventListener('input', TH.debounce(function () { renderAll(searchInput.value); }, 150));
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && document.activeElement !== searchInput) { e.preventDefault(); searchInput.focus(); }
  });
  window.ToolHiveHome = { quickSearch: function (v) { searchInput.value = v; renderAll(v); searchInput.focus(); } };

  renderAll('');
  renderFavs();
  renderRecent();
})();
</script>
</body>
</html>
`;
write(path.join(ROOT, 'index.html'), indexHtml);

// ---------- sitemap / robots / .nojekyll ----------
const urls = ['', ...CATEGORIES.map(([s]) => 'categories/' + s + '.html'),
  ...tools.map(t => 'tools/' + t.slug + '.html')];
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map(u => `  <url><loc>${SITE_URL}${u}</loc></url>`).join('\n') + '\n</urlset>\n';
write(path.join(ROOT, 'sitemap.xml'), sitemap);
write(path.join(ROOT, 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: ' + SITE_URL + 'sitemap.xml\n');
write(path.join(ROOT, '.nojekyll'), '');

console.log('tools pages:', pages);
console.log('pending (no page):', pending.length, pending.map(t => t.slug).join(', ') || '(none)');
console.log('engine files bundled:', bundled.join(', ') || '(none yet)');
console.log('wrote index.html, categories, sitemap.xml, robots.txt, .nojekyll');
