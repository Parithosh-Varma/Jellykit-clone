// Font Preview: preview uploaded local font files with a type specimen.
function run(mount) {
  mount.innerHTML = "";
  var file = document.createElement("input"); file.type = "file"; file.accept = ".woff,.woff2,.ttf,.otf";
  var sample = document.createElement("textarea"); sample.rows = 3; sample.style.width = "100%";
  sample.value = "The quick brown fox jumps over the lazy dog 0123456789";
  var preview = document.createElement("div"); preview.style.marginTop = "12px";
  var sizes = [12, 18, 24, 36, 48];
  file.onchange = function(){
    var f = file.files && file.files[0]; if (!f) return;
    var url = URL.createObjectURL(f);
    var face = new FontFace("PreviewFont", "url(" + url + ")");
    face.load().then(function(loaded){
      document.fonts.add(loaded);
      preview.innerHTML = "";
      sizes.forEach(function(px){
        var p = document.createElement("p");
        p.style.fontFamily = "'PreviewFont', sans-serif"; p.style.fontSize = px + "px"; p.style.margin = "4px 0";
        p.textContent = px + "px — " + sample.value; preview.appendChild(p);
      });
    }).catch(function(){ preview.textContent = "Could not load that font file."; });
  };
  sample.oninput = function(){ if (preview.children.length) { Array.prototype.forEach.call(preview.children, function(p, i){ p.textContent = sizes[i] + "px — " + sample.value; }); } };
  mount.append(file, sample, preview);
}
