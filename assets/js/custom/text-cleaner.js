// Text Cleaner: trim, dedupe, sort and remove blank lines.
function run(mount) {
  mount.innerHTML = "";
  var input = document.createElement("textarea");
  input.placeholder = "Paste messy text here...";
  input.rows = 8; input.style.width = "100%";
  var opts = document.createElement("div");
  var checks = [["trim","Trim each line"],["dedupe","Remove duplicate lines"],["sort","Sort lines A-Z"],["blank","Remove blank lines"]];
  var boxes = {};
  checks.forEach(function(c){
    var l = document.createElement("label"); l.style.marginRight = "12px";
    var b = document.createElement("input"); b.type = "checkbox"; b.checked = true; boxes[c[0]] = b;
    l.appendChild(b); l.appendChild(document.createTextNode(" " + c[1])); opts.appendChild(l);
  });
  var btn = document.createElement("button"); btn.textContent = "Clean text";
  var out = document.createElement("textarea"); out.rows = 8; out.style.width = "100%"; out.readOnly = true;
  btn.onclick = function(){
    var lines = input.value.split("\n");
    if (boxes.trim.checked) lines = lines.map(function(s){ return s.trim(); });
    if (boxes.blank.checked) lines = lines.filter(function(s){ return s.length > 0; });
    if (boxes.dedupe.checked) lines = lines.filter(function(s,i,a){ return a.indexOf(s) === i; });
    if (boxes.sort.checked) lines = lines.slice().sort(function(a,b){ return a.localeCompare(b); });
    out.value = lines.join("\n");
  };
  mount.append(input, opts, btn, out);
}
