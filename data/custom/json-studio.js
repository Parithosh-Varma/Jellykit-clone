// JSON Studio — custom engine: format, validate, tree view and convert.
// Plain DOM only; run(mount) builds the UI inside the given element.
function run(mount) {
  mount.innerHTML = "";
  var label = document.createElement("label");
  label.textContent = "JSON input";
  var input = document.createElement("textarea");
  input.rows = 10;
  input.style.width = "100%";
  input.placeholder = '{"name": "example", "tags": ["a", "b"]}';
  var out = document.createElement("pre");
  out.style.whiteSpace = "pre-wrap";
  out.style.wordBreak = "break-word";
  var msg = document.createElement("p");
  function btn(text, fn) {
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.style.marginRight = "6px";
    b.addEventListener("click", fn);
    return b;
  }
  function parse() {
    try {
      var v = JSON.parse(input.value);
      msg.textContent = "Valid JSON.";
      return v;
    } catch (e) {
      msg.textContent = "Invalid JSON: " + e.message;
      out.textContent = "";
      return null;
    }
  }
  function renderTree(v, indent) {
    if (v === null) return "null";
    if (Array.isArray(v)) {
      if (!v.length) return "[]";
      return "[\n" + v.map(function (x) { return indent + "  " + renderTree(x, indent + "  "); }).join(",\n") + "\n" + indent + "]";
    }
    if (typeof v === "object") {
      var keys = Object.keys(v);
      if (!keys.length) return "{}";
      return "{\n" + keys.map(function (k) { return indent + "  " + JSON.stringify(k) + ": " + renderTree(v[k], indent + "  "); }).join(",\n") + "\n" + indent + "}";
    }
    return JSON.stringify(v);
  }
  mount.appendChild(label);
  mount.appendChild(input);
  mount.appendChild(document.createElement("br"));
  mount.appendChild(btn("Format", function () { var v = parse(); if (v !== null) out.textContent = JSON.stringify(v, null, 2); }));
  mount.appendChild(btn("Minify", function () { var v = parse(); if (v !== null) out.textContent = JSON.stringify(v); }));
  mount.appendChild(btn("Validate", function () { parse(); }));
  mount.appendChild(btn("Tree view", function () { var v = parse(); if (v !== null) out.textContent = renderTree(v, ""); }));
  mount.appendChild(btn("To CSV", function () {
    var v = parse();
    if (v === null) return;
    var rows = Array.isArray(v) ? v : [v];
    var keys = [];
    rows.forEach(function (r) { if (r && typeof r === "object") Object.keys(r).forEach(function (k) { if (keys.indexOf(k) === -1) keys.push(k); }); });
    var esc = function (x) { var s = x === null || x === undefined ? "" : String(typeof x === "object" ? JSON.stringify(x) : x); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    out.textContent = [keys.join(",")].concat(rows.map(function (r) { return keys.map(function (k) { return esc(r ? r[k] : ""); }).join(","); })).join("\n");
  }));
  mount.appendChild(msg);
  mount.appendChild(out);
}
