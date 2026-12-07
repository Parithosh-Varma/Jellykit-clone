// YAML <-> JSON — custom engine: bidirectional conversion via js-yaml (CDN).
// Plain DOM only; run(mount) builds the UI inside the given element.
function run(mount) {
  mount.innerHTML = "";
  function area(placeholder) {
    var t = document.createElement("textarea");
    t.rows = 10; t.style.width = "100%"; t.placeholder = placeholder;
    return t;
  }
  var yLabel = document.createElement("label"); yLabel.textContent = "YAML";
  var yaml = area("name: example\ntags:\n  - a\n  - b");
  var jLabel = document.createElement("label"); jLabel.textContent = "JSON";
  var json = area('{"name": "example", "tags": ["a", "b"]}');
  var msg = document.createElement("p");
  function ensureYamlLib(cb) {
    if (window.jsyaml) return cb();
    var s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/js-yaml@4/dist/js-yaml.min.js";
    s.onload = cb;
    s.onerror = function () { msg.textContent = "Could not load the js-yaml library (CDN). Check your connection and try again."; };
    document.head.appendChild(s);
  }
  function btn(text, fn) {
    var b = document.createElement("button");
    b.type = "button"; b.textContent = text; b.style.marginRight = "6px";
    b.addEventListener("click", fn);
    return b;
  }
  mount.appendChild(yLabel); mount.appendChild(yaml);
  mount.appendChild(document.createElement("br"));
  mount.appendChild(btn("YAML to JSON", function () {
    ensureYamlLib(function () {
      try { json.value = JSON.stringify(window.jsyaml.load(yaml.value), null, 2); msg.textContent = "Converted YAML to JSON."; }
      catch (e) { msg.textContent = "YAML error: " + e.message; }
    });
  }));
  mount.appendChild(btn("JSON to YAML", function () {
    ensureYamlLib(function () {
      try { yaml.value = window.jsyaml.dump(JSON.parse(json.value)); msg.textContent = "Converted JSON to YAML."; }
      catch (e) { msg.textContent = "JSON error: " + e.message; }
    });
  }));
  mount.appendChild(document.createElement("br"));
  mount.appendChild(jLabel); mount.appendChild(json);
  mount.appendChild(msg);
}
