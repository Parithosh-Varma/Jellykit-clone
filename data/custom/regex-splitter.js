// Regex Splitter — split text on a regular expression.
function run(mount) {
  mount.innerHTML = "";
  var pat = document.createElement("input");
  pat.type = "text";
  pat.placeholder = "Pattern, e.g. \\s*,\\s*";
  pat.style.width = "100%";
  var flags = document.createElement("input");
  flags.type = "text";
  flags.placeholder = "Flags, e.g. g";
  flags.value = "g";
  var input = document.createElement("textarea");
  input.rows = 4;
  input.placeholder = "Text to split";
  input.style.width = "100%";
  var out = document.createElement("textarea");
  out.rows = 6;
  out.readOnly = true;
  out.placeholder = "Parts appear here, one per line";
  out.style.width = "100%";
  function update() {
    try {
      var re = new RegExp(pat.value, flags.value);
      out.value = input.value.split(re).join("\n");
    } catch (e) {
      out.value = "Error: " + e.message;
    }
  }
  [pat, flags, input].forEach(function (el) { el.addEventListener("input", update); });
  mount.appendChild(pat);
  mount.appendChild(flags);
  mount.appendChild(input);
  mount.appendChild(out);
}
