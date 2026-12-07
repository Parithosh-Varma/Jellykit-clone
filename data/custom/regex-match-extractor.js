// Regex Match Extractor — pull every match and capture group into a list.
function run(mount) {
  mount.innerHTML = "";
  var pat = document.createElement("input");
  pat.type = "text";
  pat.placeholder = "Pattern, e.g. (\\w+)@(\\w+)";
  pat.style.width = "100%";
  var flags = document.createElement("input");
  flags.type = "text";
  flags.placeholder = "Flags, e.g. g";
  flags.value = "g";
  var input = document.createElement("textarea");
  input.rows = 4;
  input.placeholder = "Text to search";
  input.style.width = "100%";
  var out = document.createElement("textarea");
  out.rows = 8;
  out.readOnly = true;
  out.placeholder = "Matches appear here, one per line";
  out.style.width = "100%";
  function update() {
    try {
      var re = new RegExp(pat.value, flags.value.includes("g") ? flags.value : flags.value + "g");
      var lines = [];
      var m;
      while ((m = re.exec(input.value)) !== null) {
        lines.push(m.slice(1).length ? m[0] + "  →  groups: " + m.slice(1).join(" | ") : m[0]);
        if (m[0] === "") re.lastIndex++;
      }
      out.value = lines.length ? lines.join("\n") : "No matches.";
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
