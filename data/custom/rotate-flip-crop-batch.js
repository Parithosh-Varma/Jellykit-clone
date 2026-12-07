// Rotate, Flip & Crop (Batch): rotate, flip, crop to a ratio and add a frame
// to one image or hundreds, then download each processed image.
// No single catalog op covers this combination, so it is implemented here
// with canvas transforms only — everything runs locally in the browser.
function run(mount) {
  var TH = window.ToolHive;
  mount.innerHTML = "";

  var files = [];   // File objects, in drop order
  var loaded = [];  // { file, img } for the files that loaded OK

  var drop = document.createElement("div");
  drop.className = "dropzone";
  drop.textContent = "Drop images here, or click to choose (one or many)";
  var input = document.createElement("input");
  input.type = "file"; input.accept = "image/*"; input.multiple = true;
  input.style.display = "none";

  var controls = document.createElement("div");
  controls.style.margin = "12px 0";
  controls.style.display = "grid";
  controls.style.gridTemplateColumns = "repeat(auto-fit, minmax(180px, 1fr))";
  controls.style.gap = "8px";

  function labeled(labelText, el) {
    var w = document.createElement("label");
    w.style.display = "block"; w.style.fontSize = "13px";
    w.appendChild(document.createTextNode(labelText));
    w.appendChild(el);
    el.style.width = "100%"; el.style.marginTop = "4px";
    return w;
  }
  function select(options) {
    var s = document.createElement("select");
    options.forEach(function (o) {
      var opt = document.createElement("option");
      opt.value = o[0]; opt.textContent = o[1]; s.appendChild(opt);
    });
    return s;
  }

  var rotateSel = select([["0", "No rotation"], ["90", "90° clockwise"], ["180", "180°"], ["270", "90° counter-clockwise"]]);
  var ratioSel = select([["", "Keep original ratio"], ["1:1", "1:1 square"], ["4:5", "4:5 portrait"], ["16:9", "16:9 wide"], ["9:16", "9:16 tall"], ["4:3", "4:3"], ["3:2", "3:2"]]);
  var formatSel = select([["image/png", "PNG"], ["image/jpeg", "JPEG"], ["image/webp", "WebP"]]);
  var flipH = document.createElement("input"); flipH.type = "checkbox";
  var flipV = document.createElement("input"); flipV.type = "checkbox";
  var padInput = document.createElement("input");
  padInput.type = "number"; padInput.min = "0"; padInput.max = "200"; padInput.value = "0";
  var colorInput = document.createElement("input");
  colorInput.type = "color"; colorInput.value = "#ffffff";

  var flipHWrap = document.createElement("label");
  flipHWrap.style.fontSize = "13px";
  flipHWrap.appendChild(flipH); flipHWrap.appendChild(document.createTextNode(" Flip horizontal"));
  var flipVWrap = document.createElement("label");
  flipVWrap.style.fontSize = "13px";
  flipVWrap.appendChild(flipV); flipVWrap.appendChild(document.createTextNode(" Flip vertical"));

  controls.append(
    labeled("Rotate", rotateSel),
    labeled("Crop to ratio", ratioSel),
    flipHWrap, flipVWrap,
    labeled("Frame padding (px)", padInput),
    labeled("Frame color", colorInput),
    labeled("Output format", formatSel)
  );

  var preview = document.createElement("canvas");
  preview.style.maxWidth = "100%"; preview.style.display = "none";
  preview.style.border = "1px solid var(--hatch-widget-border, #ccc)";
  var previewNote = document.createElement("p");
  previewNote.style.fontSize = "13px";
  var list = document.createElement("div");
  list.style.fontSize = "13px";

  var btn = document.createElement("button");
  btn.textContent = "Process & download all";
  btn.disabled = true;

  function opts() {
    var ratio = ratioSel.value ? ratioSel.value.split(":").map(Number) : null;
    return {
      deg: parseInt(rotateSel.value, 10) || 0,
      flipH: flipH.checked, flipV: flipV.checked,
      ratio: ratio, pad: Math.max(0, parseInt(padInput.value, 10) || 0),
      color: colorInput.value, format: formatSel.value
    };
  }

  // Apply rotate -> center-crop to ratio -> flip -> frame, return a canvas.
  function processImage(img, o) {
    var w = img.naturalWidth, h = img.naturalHeight;
    var swap = o.deg === 90 || o.deg === 270;
    var rw = swap ? h : w, rh = swap ? w : h;
    var cw = rw, ch = rh;
    if (o.ratio) {
      var target = o.ratio[0] / o.ratio[1];
      if (rw / rh > target) { cw = Math.round(rh * target); } else { ch = Math.round(rw / target); }
    }
    var inner = document.createElement("canvas");
    inner.width = cw; inner.height = ch;
    var ctx = inner.getContext("2d");
    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    if (o.flipH) ctx.scale(-1, 1);
    if (o.flipV) ctx.scale(1, -1);
    ctx.rotate(o.deg * Math.PI / 180);
    // Source rect: the center crop of the rotated frame, mapped back onto
    // the unrotated image (crop is centered, so it is rotation-invariant).
    var sw = swap ? ch : cw, sh = swap ? cw : ch;
    ctx.drawImage(img, (w - sw) / 2, (h - sh) / 2, sw, sh, -cw / 2, -ch / 2, cw, ch);
    ctx.restore();
    if (!o.pad) return inner;
    var out = document.createElement("canvas");
    out.width = cw + o.pad * 2; out.height = ch + o.pad * 2;
    var octx = out.getContext("2d");
    octx.fillStyle = o.color;
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(inner, o.pad, o.pad);
    return out;
  }

  function extFor(format) {
    return format === "image/jpeg" ? "jpg" : format === "image/webp" ? "webp" : "png";
  }

  function refreshPreview() {
    if (!loaded.length) { preview.style.display = "none"; previewNote.textContent = ""; return; }
    var o = opts();
    var c = processImage(loaded[0].img, o);
    preview.width = c.width; preview.height = c.height;
    preview.getContext("2d").drawImage(c, 0, 0);
    preview.style.display = "block";
    previewNote.textContent = "Preview: " + loaded[0].file.name + " — " +
      c.width + " x " + c.height + " px" +
      (loaded.length > 1 ? " (" + loaded.length + " images queued, same settings applied to all)" : "");
  }

  function onFiles(fileList) {
    var imgs = Array.prototype.filter.call(fileList, function (f) { return f.type.indexOf("image/") === 0; });
    if (!imgs.length) { TH.toast("No image files in that drop"); return; }
    files = files.concat(imgs);
    Promise.all(imgs.map(function (f) {
      return TH.loadImageFile(f).then(function (r) { return { file: f, img: r.img }; })
        .catch(function () { TH.toast("Could not load " + f.name); return null; });
    })).then(function (results) {
      results.forEach(function (r) { if (r) loaded.push(r); });
      list.innerHTML = "";
      files.forEach(function (f) {
        var p = document.createElement("p");
        p.textContent = f.name + " — " + TH.formatBytes(f.size);
        list.appendChild(p);
      });
      btn.disabled = !loaded.length;
      refreshPreview();
    });
  }

  TH.wireDropzone(drop, input, onFiles);
  [rotateSel, ratioSel, formatSel, padInput, colorInput].forEach(function (el) {
    el.addEventListener("change", refreshPreview);
  });
  [flipH, flipV].forEach(function (el) { el.addEventListener("change", refreshPreview); });

  btn.onclick = function () {
    if (!loaded.length) return;
    btn.disabled = true;
    var o = opts();
    var ext = extFor(o.format);
    var i = 0;
    (function next() {
      if (i >= loaded.length) {
        TH.toast("Done — " + loaded.length + " image(s) processed");
        btn.disabled = false;
        return;
      }
      var item = loaded[i++];
      var canvas = processImage(item.img, o);
      var base = item.file.name.replace(/\.[^.]+$/, "");
      TH.canvasToBlob(canvas, o.format, 0.92).then(function (blob) {
        TH.downloadBlob(blob, base + "-edited." + ext);
        setTimeout(next, 350); // stagger so the browser keeps each download
      }).catch(function () { TH.toast("Export failed for " + item.file.name); setTimeout(next, 0); });
    })();
  };

  mount.append(drop, input, controls, preview, previewNote, list, btn);
}
