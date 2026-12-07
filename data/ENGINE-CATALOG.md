# Engine Catalog — jellykit-clone tool registry

Every tool in the clone is defined by ONE JSON entry and rendered by a shared
generator. You do NOT write HTML pages. You write registry entries.

## Output

Write your file to `/home/hatch/workspace/jellykit-clone/data/raw/<category>.json`
(one file per category you were assigned). It must be a valid JSON array.
Every entry has exactly these fields:

```json
{
  "name": "Image Compressor",
  "slug": "image-compressor",
  "category": "images",
  "desc": "Shrink photos with a live quality preview.",
  "engine": "image",
  "params": { "op": "compress" }
}
```

- `name`: the tool's display name, exactly as listed on jellykit.site.
- `slug`: lowercase, words joined with `-`, no special characters.
  Strip leading words like "Image"/"PDF" only when they duplicate the
  category AND the result stays unique (e.g. "Image Compressor" ->
  "image-compressor", "PDF to Images" -> "pdf-to-images").
  "JPG to PNG" -> "jpg-to-png". "8px Grid Calculator" -> "8px-grid-calculator".
  If two different tools would get the same slug, suffix the second with
  `-2` and note it in your report.
- `category`: the primary category slug: images, pdf, data, developer, text,
  design, files, utilities, business, social, security, media.
- `desc`: ONE sentence in YOUR OWN WORDS describing what the tool does.
  Do not copy jellykit.site's wording verbatim; paraphrase briefly.
- `engine` + `params`: exactly one of the engines below. Use ONLY these
  engine ids. If no engine fits, use `"engine": "custom"` and write the
  tool's plain JavaScript (a function `run(mount)` that builds the UI inside
  the given element using only the helpers in `assets/js/common.js`) to
  `/home/hatch/workspace/jellykit-clone/data/custom/<slug>.js`, with
  `"params": { "note": "one line saying what it does" }`.
  If even a custom implementation is not feasible client-side in a static
  page, use `"engine": "pending"` and put the reason in params.note.
  NEVER invent an engine id. NEVER mark a tool working when it is not.

## Dedupe rules

- The same tool appears in several categories on the original site (e.g.
  "Timestamp Converter" is in Developer AND Utilities). List it ONCE, in its
  most natural primary category, and add `"cross": ["utilities"]` with the
  other category slugs. The generator will list it under every category.
- Within one category page the same tool may appear twice (popular + list).
  Include it once.
- Two DIFFERENT tools with similar names are separate entries
  (e.g. "Image to Base64" vs "Base64 Encoder" are different tools).

## Engines

### text2text — one textarea in, one textarea out, live transform
`params: { "fn": "<name>" }` where fn is one of:
lowercase, uppercase, title-case, sentence-case, camel-case, pascal-case,
snake-case, kebab-case, constant-case, dot-case, path-case, slug,
rot13, morse-encode, morse-decode, base64-encode, base64-decode,
base32-encode, base32-decode, hex-encode, hex-decode, binary-encode,
binary-decode, ascii-encode, ascii-decode, octal-encode, unicode-escape,
unicode-unescape, codepoints, html-encode, html-decode, url-encode,
url-decode, json-escape, json-unescape, reverse-lines, sort-lines,
sort-lines-length, shuffle-lines, remove-duplicate-lines, remove-empty-lines,
trim-lines, remove-extra-spaces, strip-html-tags, smart-quotes,
add-line-numbers, remove-line-numbers, whitespace-visualize,
fancy-to-plain, extract-urls, extract-emails, extract-hashtags,
extract-mentions, extract-numbers, extract-phones.

### text2stats — text in, statistics out (live)
`params: { "mode": "<mode>" }` mode in:
counts, reading-time, sentence, paragraph, line, duplicate-words,
repeated-phrases, social-limits.

### textdiff — two text boxes, line-by-line diff view
`params: {}`

### json — JSON in, JSON/text out
`params: { "op": "<op>" }` op in: format, minify, validate, viewer, schema,
diff, sort-keys, flatten, unflatten, escape, unescape, jsonpath, to-ts,
to-sql, to-csv.

### csv — CSV in, table/text out
`params: { "op": "<op>" }` op in: studio, analyzer, cleaner, charts, dedup,
missing, split-column, merge-columns, sort-filter, to-json, to-tsv,
from-tsv, delimiter, validate, format, to-sql.

### yaml — YAML/JSON conversion
`params: { "op": "<op>" }` op in: format, to-json, from-json. (js-yaml via CDN.)

### xml — XML tools
`params: { "op": "<op>" }` op in: format, validate.

### sql — SQL tools
`params: { "op": "<op>" }` op in: format, minify, insert, in-clause.

### htmlcss — HTML/CSS text tools
`params: { "op": "<op>" }` op in: html-format, html-minify, css-format,
css-minify, md-to-html, html-to-md.

### markdown — Markdown tools
`params: { "op": "<op>" }` op in: editor, preview, to-html, toc, links,
format, diff, to-pdf.

### generator — produces random/derived output from options
`params: { "kind": "<kind>", ...extra }` kind in:
password, passphrase, uuid, nanoid, random-string, random-hex,
random-base64, pin, secret-key, color, name, number, lorem, dice,
commit, branch, gitignore, mock.
Extra params: password: {length, upper, lower, digits, symbols};
uuid: {version: "v4"|"v7"}; lorem: {unit: "paragraphs"|"sentences"|"words"};
mock: {type: "users"|"orders"|"json"|"csv"}; number: {min, max}.

### converter — convert a value between units
`params: { "table": "<table>" }` table in: length, mass, temp, speed, area,
volume, bytes, time, base, roman, words, timestamp, timezone, aspect, dpi,
resolution, px-rem, viewport, grid, golden.

### calc — numeric calculator: named inputs, formula, named outputs
`params: { "inputs": [{"id":"p","label":"Principal","type":"number","def":1000,"unit":"$"}], "formula": "p*r*t/100", "outputs": [{"id":"i","label":"Interest","format":"money"}] }`
- formula is ONE JavaScript expression using the input ids and Math.
- output format in: number, money, percent, int, decimal2.

### cssgen — sliders/inputs, live preview, copyable CSS output
`params: { "kind": "<kind>" }` kind in: gradient, shadow, radius,
text-shadow, glass, neumo, brutal, button, blob, noise, clamp, type-scale,
spacing, font-pairing.

### color — color tools
`params: { "op": "<op>" }` op in: picker, palette, contrast, blindness,
extractor.

### image — image file(s) in, image file(s) out (canvas)
`params: { "op": "<op>", ...extra }` op in:
editor, compress, convert, resize, crop, rotate, metadata, strip-metadata,
optimize, batch-resize, batch-convert, batch-compress, blur-redact, pixelate,
splitter, combiner, contact-sheet, filters, grayscale, sepia, invert,
duotone, posterize, threshold, emboss, edge-detect, sketch, halftone,
pixelate-all, colorize, vignette, grain, blur-all, sharpen, gamma,
hue-shift, solarize, compare, watermark, mockup, favicon, letter-favicon,
image-to-ico, app-icon, bg-remove, white-bg-remove, signature-extractor,
green-screen, meme, caption, add-text, ascii, sprite-sheet, placeholder,
image-to-base64, batch-process, images-to-pdf, svg-to-png, frame, stitch,
circle-crop, rounded-corners, border-frame, social-size, profile-picture,
viewer, webcam-photo, gif-maker, gif-frames, pdf-to-images, pdf-images,
background, mesh-gradient, pattern, noise-texture, css-pattern, og-image,
code-to-image, screenshot-studio, social-maker.
Extra params where relevant: filters: {filter: "noir"|"warm"|"matte"};
convert/resize: {format: "png"|"jpeg"|"webp", width, height};
social-size: {width: 1080, height: 1080, label: "Instagram Post"};
mockup/frame: {frame: "browser"|"macos"|"windows"|"phone"|"laptop"}.

### pdf — PDF file(s) in, PDF/text/images out (pdf-lib + pdf.js via CDN)
`params: { "op": "<op>" }` op in:
merge, split, extract-pages, delete-pages, reorder, rotate, duplicate,
reverse, organizer, annotate, sign, to-images, to-text, metadata,
strip-metadata, size-analyzer, watermark, page-numbers, extract-images,
screenshot, remove-range, compare, redact, header-footer, add-date, bates,
flatten, structure, page-counter, page-size, version, font-inspector,
attachments, color-space, text-to-pdf, md-to-pdf, docx-to-pdf, pptx-to-pdf,
html-to-pdf, word-counter, to-html, presentation, to-webp, to-jpg, to-png,
odd-even, unlock, protect, change-password, restrict, n-up, booklet, crop,
resize-pages, margins, interleave, editor, studio, viewer.
Note: true AES PDF encryption is not available in the bundled libs; for
protect/change-password/restrict the implementation wraps the file in an
AES-GCM container readable by the matching unlock tool, and the page must
say so plainly. Unlock of a password-protected PDF works via pdf.js.

### file — generic file tools
`params: { "op": "<op>" }` op in:
inspector, zip-extract, zip-create, type-detect, size-analyzer,
batch-rename, dup-finder, file-compare, folder-overview, archive-browser,
hex-viewer, encrypt, decrypt, hash, batch-image-process, contact-sheet.

### media — audio/video tools (Web Audio / MediaRecorder / canvas)
`params: { "op": "<op>" }` op in:
audio-inspector, waveform, audio-trim, video-meta, frame-extract,
thumbnails, video-to-gif, gif-frames, spectrogram, extract-audio, volume,
fade, trim-video, crop-video, compress-video, resize-video, remove-audio,
images-to-gif, screen-record, webcam-record, voice-record, webcam-photo,
audio-speed, tempo, pitch, reverse-audio, normalize, remove-silence,
stereo-mono, audio-to-wav, audio-joiner, tone, noise, sweep, binaural,
dtmf, metronome, rotate-flip-video, video-speed, video-convert.

### reference — searchable reference table (data lives in the engine)
`params: { "kind": "<kind>" }` kind in: http-codes, ascii-table, mime-types,
http-headers, git-commands.

### playground — code editor + sandboxed live preview (iframe srcdoc)
`params: { "lang": "<lang>" }` lang in: html, css, js.

### timer — time tools
`params: { "kind": "<kind>" }` kind in: stopwatch, countdown-timer,
pomodoro, countdown, world-clock, week-number.

### textgen — Unicode-styled text generators
`params: { "kind": "<kind>" }` kind in: fancy, bold, italic, cursive,
strike, upside-down, small-caps, bubble.

### docgen — business document generators (form -> printable doc -> PDF via print)
`params: { "kind": "<kind>" }` kind in: invoice, receipt, quote, bill,
expense, packing-slip, purchase-order, proforma, credit-note, timesheet.

### qr — QR / barcode tools
`params: { "kind": "<kind>" }` kind in: qr, wifi, vcard, scan, barcode,
ean-13, upc-a.

### misc — developer/security utilities with bespoke small logic
`params: { "op": "<op>" }` op in:
regex, regex-patterns, jwt-decode, jwt-sign, cron, totp, keypair, subnet,
subnet-split, ip-range, ipv6, ip-convert, chmod, curl-convert, curl-gen,
fetch-gen, axios-gen, httpie-gen, http-client, user-agent, browser-info,
keyboard, github-url, semver, url-parser, url-cleaner, utm-builder,
query-builder, query-parser, file-hash, encrypt-text, decrypt-text,
text-redactor, unicode-inspector, morse, rot13, base32, hex-viewer,
whitespace-visualizer, dpi-print, color-blind-check, exif-viewer,
exif-remover, latex, gif-frame-extractor.
