# ToolHive — free online tools (jellykit-clone)

A static clone of the jellykit.site concept: a hub of free online tools that
run entirely in the browser. No sign-up, no uploads, no backend, no tracking
by default. All tool names match the original catalogue; all descriptions,
copy and design are original.

**549 tools across 12 categories** — Images, PDF, Data, Developer, Text,
Design, Files, Utilities, Business, Social, Security, Media. See
[TOOLS-INVENTORY.md](TOOLS-INVENTORY.md) for the full list.

## How it works

- The tool catalogue lives in `data/registry.json` (merged from the
  per-category files in `data/raw/` by `scripts/merge.js`).
- Each tool is one JSON entry: `{name, slug, category, desc, engine, params}`.
- `scripts/build.js` (Node, no dependencies) generates the whole site:
  `tools/<slug>.html` per tool, `categories/<cat>.html`, `index.html`,
  `assets/js/tools.js` (client-side search registry), `assets/js/engines.js`
  (dispatcher + engine implementations), `sitemap.xml`, `robots.txt`.
- Tools are implemented by **engines** — shared, reusable components in
  `assets/js/engines/` (text transforms, JSON/CSV, generators, converters,
  calculators, CSS generators, canvas image ops, PDF ops via pdf-lib/pdf.js,
  file tools, media tools). Most tools are thin configurations on top of an
  engine. Tools with no fitting engine have a bespoke `run(mount)`
  implementation in `data/custom/<slug>.js`.
- Everything is relative-path based, so the same files deploy unchanged to
  GitHub Pages and Cloudflare Workers Static Assets.

## Regenerate the site

```bash
node scripts/merge.js   # data/raw/*.json -> data/registry.json
node scripts/build.js   # data/registry.json -> the whole site
```

Run both after editing a registry file, an engine, or a custom tool.

## Deploy — GitHub Pages

1. Push this repo to GitHub (e.g. `Parithosh-Varma/Jellykit-clone`).
2. Repo → Settings → Pages → Source: **Deploy from a branch**, Branch: `main`, Folder: `/ (root)`.
3. Your site is live at `https://<username>.github.io/Jellykit-clone/`.
4. If you change the domain, update `SITE_URL` at the top of
   `scripts/build.js` and re-run `node scripts/build.js` so the sitemap uses
   the right URLs.

## Deploy — Cloudflare Worker (Static Assets)

The project is Worker-ready: `wrangler.toml` serves the project root as
static assets, and `worker.js` adds security headers, long caching for
static assets, and clean URLs (`/tools/foo` works as well as
`/tools/foo.html`).

```bash
npx wrangler login
npx wrangler deploy
```

This publishes the Worker (default name `jellykit-clone`) at
`https://jellykit-clone.<your-subdomain>.workers.dev`. To use a custom
domain, add it under Workers & Pages → your Worker → Custom Domains in the
Cloudflare dashboard (or set `routes` in `wrangler.toml`).

## Monetization — ad slots

Every page has clearly marked, empty ad placeholders:

- **Homepage:** leaderboard under the hero, rectangle after the tool list.
- **Tool pages:** leaderboard under the title, rectangle mid-page.
- **Category pages:** leaderboard under the title.

Each is a `<div class="ad-slot …" data-ad-slot="…">Advertisement</div>` with
an HTML comment above it (`<!-- Ad slot: … Paste your ad code (e.g. AdSense)
inside this div. -->`). Paste your ad network code inside the div; the
dashed placeholder styling disappears once real ad content loads (or remove
the `.ad-slot` styling in `assets/css/style.css`).

## Analytics (optional, off by default)

No analytics or tracking is included. To add it, paste your analytics
snippet before `</body>` in `scripts/build.js` (it is the template for every
page) and re-run the build.

## Add a new tool

1. Pick an engine from `data/ENGINE-CATALOG.md` (or write a custom
   `run(mount)` implementation in `data/custom/<slug>.js`).
2. Add the entry to the right file in `data/raw/<category>.json`.
3. Run `node scripts/merge.js && node scripts/build.js`.
4. The new page appears at `tools/<slug>.html` and is added to search, the
   category page, and the sitemap automatically.

To add a new **engine**, implement it in `assets/js/engines/<name>.js`
following `data/ENGINE-API.md`, then re-run the build.

## Project layout

```
index.html                  homepage (generated)
tools/<slug>.html           one page per tool (generated)
categories/<cat>.html       category browsers (generated)
assets/css/style.css        shared stylesheet
assets/js/common.js         shared helpers (toast, copy, download, dropzone…)
assets/js/engines.js        engine bundle (generated from engines/*.js)
assets/js/engines/*.js      engine implementations
assets/js/custom/<slug>.js  bespoke tool implementations (generated copies)
assets/js/tools.js          client-side tool registry for search (generated)
data/registry.json          merged catalogue (generated)
data/raw/<category>.json    per-category catalogue source
data/custom/<slug>.js       bespoke tool source
data/ENGINE-CATALOG.md      engine vocabulary
data/ENGINE-API.md          engine implementation contract
scripts/merge.js            registry merge
scripts/build.js            site generator
wrangler.toml / worker.js   Cloudflare Workers Static Assets setup
sitemap.xml / robots.txt / .nojekyll   (generated)
TOOLS-INVENTORY.md          full catalogue list
PROGRESS.md                 build progress checklist
```

## Known limitations (stated honestly on the affected pages)

- **Compress PDF:** browsers cannot downsample embedded images, so the tool
  re-saves via pdf-lib and reports the real before/after size; some files
  may not shrink.
- **Protect / Change PDF Password / Restrict PDF:** true AES PDF encryption
  is not available in the bundled client-side libraries. These tools wrap
  the file in an AES-256-GCM container readable by the matching Unlock tool,
  and the page says so plainly.
- **LaTeX Editor:** renders via KaTeX (a LaTeX subset), not full TeX Live.
- **Word/PowerPoint to PDF:** converts document text content to a paginated
  PDF; exact Office formatting is not preserved.
- **HTTP Client:** browsers enforce CORS; many APIs block browser-origin
  requests.
- Some media tools (GIF export, pitch-preserving tempo) depend on CDN
  libraries and show a clear notice if the CDN is unreachable.
