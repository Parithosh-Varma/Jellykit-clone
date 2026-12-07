// SVG Optimizer: minify SVG markup and strip editor metadata and comments.
function run(mount) {
  mount.innerHTML = "";
  var input = document.createElement("textarea");
  input.placeholder = "Paste SVG markup here..."; input.rows = 8; input.style.width = "100%";
  var btn = document.createElement("button"); btn.textContent = "Optimize SVG";
  var out = document.createElement("textarea"); out.rows = 8; out.style.width = "100%"; out.readOnly = true;
  var msg = document.createElement("p");
  btn.onclick = function(){
    var s = input.value;
    var before = s.length;
    s = s.replace(/<!--[\s\S]*?-->/g, "");
    s = s.replace(/<metadata>[\s\S]*?<\/metadata>/gi, "");
    s = s.replace(/\s+(data-[a-z-]+|id)="[^"]*"/gi, function(m){ return m.indexOf('id=') === 1 ? m : ""; });
    s = s.replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").trim();
    out.value = s;
    msg.textContent = "Saved " + (before - s.length) + " characters (" + before + " -> " + s.length + ").";
  };
  mount.append(input, btn, out, msg);
}
