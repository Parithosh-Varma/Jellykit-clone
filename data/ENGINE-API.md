# Engine API — how tool pages run

The generator (`scripts/build.js`, run by the coordinator) produces one static
HTML page per tool in `tools/<slug>.html`. Each page loads, in order:

1. `../assets/js/common.js` — `window.ToolHive` helpers (see that file).
2. `../assets/js/engines.js` — the engine dispatcher + all engines (built by
   concatenating `assets/js/engines/*.js` in alphabetical order).
3. `../assets/js/custom/<slug>.js` — only for tools with `engine: "custom"`,
   copied from `data/custom/<slug>.js`.
4. An inline script that calls `ToolHive.mountTool(tool, params)` where `tool`
   is the registry entry JSON and `params` is its params object.

## What an engine file must provide

Each file in `assets/js/engines/` registers one or more engines:

```js
/* engines/text.js */
(function () {
  'use strict';
  var TH = window.ToolHive;
  TH.Engines = TH.Engines || {};

  // text2text: params { fn: "lowercase" }
  TH.Engines.text2text = {
    mount: function (mountEl, tool, params) {
      // Build the tool UI inside mountEl using DOM APIs.
      // Use classes from assets/css/style.css: .tool-box, .btn, .btn-row,
      // .output-box, .field-row, .check-row, textarea, input, select.
      // Use TH.toast / TH.copyText / TH.downloadText / TH.downloadBlob /
      // TH.formatBytes / TH.wireDropzone / TH.readFileAsText etc.
    }
  };
})();
```

`TH.Engines` is created by the dispatcher in `assets/js/engines.js`
(`engines/dispatcher.js` is NOT a file you write — the coordinator writes it).
Your file must ONLY add entries to `TH.Engines` and must not assume any other
engine file has loaded (alphabetical concat order is not guaranteed).

## Rules for engine implementations

- Pure client-side only. No API keys, no network calls to our own servers.
- CDN libraries are allowed ONLY from these URLs (check `typeof X !==
  'undefined'` first and show a graceful `.notice` if the CDN is blocked):
  - pdf-lib: https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js (`PDFLib`)
  - pdf.js: https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js (`pdfjsLib`, set `pdfjsLib.GlobalWorkerOptions.workerSrc` to the matching `pdf.worker.min.js` on the same CDN)
  - JSZip: https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js (`JSZip`)
  - js-yaml: https://cdnjs.cloudflare.com/ajax/libs/js-yaml/4.1.0/js-yaml.min.js (`jsyaml`)
  - marked: https://cdn.jsdelivr.net/npm/marked@12.0.0/marked.min.js (`marked`)
  - turndown: https://cdn.jsdelivr.net/npm/turndown@4.0.2/dist/turndown.js (`TurndownService`)
  - qrcode-generator: https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js (`qrcode`)
  - JsBarcode: https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js (`JsBarcode`)
  - jsQR: https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js (`jsQR`)
  - gif.js: https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.js (`GIF`, workerScript: https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.worker.js)
  - tweetnacl: https://cdnjs.cloudflare.com/ajax/libs/tweetnacl/1.0.3/nacl.min.js (`nacl`)
  - KaTeX: https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js + CSS (`katex`)
- Every file input must use `TH.wireDropzone` or a plain `<input type=file>`.
- Every output that can be saved must offer a Download button (and Copy
  where the output is text).
- Never claim a result you did not compute. If a feature genuinely cannot
  run in the browser (e.g. true PDF image recompression, full TeX Live),
  implement the closest honest version and say so in a `.notice` on the page.
- Keep each engine's code defensive: wrap async work in try/catch and show
  errors in a `.error-box` via `TH.showError(mountEl, msg)`.
- Validate your file with `node --check <file>` before finishing.
- Do NOT edit files outside `assets/js/engines/` (and do not create the
  dispatcher — the coordinator owns `assets/js/engines.js` and `scripts/build.js`).

## Custom tools

Files in `data/custom/<slug>.js` already exist for some tools. They define a
global `function run(mount) { ... }`. The generator copies them to
`assets/js/custom/<slug>.js` and the page calls `run(...)`. If you are asked
to write a custom tool, follow that exact format (plain function `run(mount)`,
vanilla DOM, `ToolHive` helpers allowed).
