// Case Converter: convert text between upper, lower, title, sentence and code cases.
function run(mount) {
  mount.innerHTML = "";
  var input = document.createElement("textarea");
  input.placeholder = "Type or paste text..."; input.rows = 6; input.style.width = "100%";
  var out = document.createElement("textarea"); out.rows = 6; out.style.width = "100%"; out.readOnly = true;
  function words(s){ return s.replace(/([a-z0-9])([A-Z])/g,"$1 $2").split(/[^A-Za-z0-9]+/).filter(Boolean); }
  function cap(w){ return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }
  var cases = {
    "UPPER": function(s){ return s.toUpperCase(); },
    "lower": function(s){ return s.toLowerCase(); },
    "Title": function(s){ return words(s).map(cap).join(" "); },
    "Sentence": function(s){ var t = s.toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); },
    "camelCase": function(s){ var w = words(s); return w.map(function(x,i){ return i === 0 ? x.toLowerCase() : cap(x); }).join(""); },
    "PascalCase": function(s){ return words(s).map(cap).join(""); },
    "snake_case": function(s){ return words(s).map(function(x){ return x.toLowerCase(); }).join("_"); },
    "kebab-case": function(s){ return words(s).map(function(x){ return x.toLowerCase(); }).join("-"); },
    "CONSTANT_CASE": function(s){ return words(s).map(function(x){ return x.toUpperCase(); }).join("_"); }
  };
  var row = document.createElement("div");
  Object.keys(cases).forEach(function(name){
    var b = document.createElement("button"); b.textContent = name; b.style.margin = "2px";
    b.onclick = function(){ out.value = cases[name](input.value); };
    row.appendChild(b);
  });
  mount.append(input, row, out);
}
