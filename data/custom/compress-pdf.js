// Compress PDF — re-saves a PDF via pdf-lib (CDN), which drops unused
// objects and metadata. Honest limitation, shown on the page: browsers
// cannot downsample embedded images, so results vary and some files may
// not shrink at all.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  var notice = document.createElement("div"); notice.className = "notice";
  notice.textContent = "This re-saves the PDF with pdf-lib, which strips unused objects and metadata. Browsers cannot downsample embedded images, so results vary — image-heavy files may barely shrink, and some files may not shrink at all. Your file never leaves your device.";
  var drop = document.createElement("div"); drop.className = "output-box";
  drop.textContent = "Drop a PDF here or click to choose one.";
  drop.style.cursor = "pointer";
  var fileInput = document.createElement("input"); fileInput.type = "file"; fileInput.accept = "application/pdf,.pdf"; fileInput.style.display = "none";
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "No file loaded yet.";
  var dlBtn = document.createElement("button"); dlBtn.type = "button"; dlBtn.className = "btn"; dlBtn.textContent = "Download compressed PDF";
  dlBtn.style.display = "none";
  var lastBlob = null, lastName = "compressed.pdf";
  function fmtBytes(n) { return TH.formatBytes ? TH.formatBytes(n) : n + " B"; }
  function loadPdfLib() {
    return new Promise(function (resolve, reject) {
      if (typeof PDFLib !== "undefined") { resolve(window.PDFLib); return; }
      var s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js";
      s.onload = function () { if (typeof PDFLib !== "undefined") resolve(window.PDFLib); else reject(new Error("pdf-lib loaded but PDFLib is not available.")); };
      s.onerror = function () { reject(new Error("Could not load pdf-lib from the CDN — check your connection and try again.")); };
      document.head.appendChild(s);
    });
  }
  function onFiles(files) {
    try {
      if (!files || !files.length) return;
      var file = files[0];
      if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
        if (TH.showError) TH.showError(box, "Please choose a PDF file."); return;
      }
      out.textContent = "Compressing " + file.name + " (" + fmtBytes(file.size) + ") \u2026";
      dlBtn.style.display = "none";
      loadPdfLib().then(function (PDFLib) {
        return TH.readFileAsBuffer(file).then(function (buf) {
          return PDFLib.PDFDocument.load(buf, { ignoreEncryption: false });
        }).then(function (doc) {
          try { doc.setTitle(""); doc.setAuthor(""); doc.setSubject(""); doc.setKeywords([]); doc.setProducer(""); doc.setCreator(""); } catch (e) {}
          return doc.save({ useObjectStreams: true, addDefaultPage: false });
        }).then(function (bytes) {
          lastBlob = new Blob([bytes], { type: "application/pdf" });
          lastName = file.name.replace(/\.pdf$/i, "") + "-compressed.pdf";
          var saved = file.size - bytes.length;
          var pct = file.size ? (saved / file.size * 100) : 0;
          out.textContent = "Original: " + fmtBytes(file.size) + "\nCompressed: " + fmtBytes(bytes.length) +
            "\n" + (saved >= 0 ? "Saved: " + fmtBytes(saved) + " (" + pct.toFixed(1) + "%)" : "Grew by: " + fmtBytes(-saved) + " — the re-save added more than it removed, so the original is smaller.") +
            "\nNote: embedded images were not downsampled, so image-heavy PDFs shrink little.";
          dlBtn.style.display = "";
        });
      }).catch(function (e) {
        if (TH.showError) TH.showError(box, e.message || String(e));
        else out.textContent = "Error: " + (e.message || String(e));
      });
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  dlBtn.addEventListener("click", function () {
    if (lastBlob && TH.downloadBlob) TH.downloadBlob(lastBlob, lastName);
  });
  if (TH.wireDropzone) TH.wireDropzone(drop, fileInput, onFiles);
  else fileInput.addEventListener("change", function () { onFiles(fileInput.files); });
  box.appendChild(notice); box.appendChild(drop); box.appendChild(fileInput);
  box.appendChild(out); box.appendChild(dlBtn);
  mount.appendChild(box);
}
