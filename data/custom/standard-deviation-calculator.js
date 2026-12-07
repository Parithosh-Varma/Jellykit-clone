// Standard Deviation Calculator — custom engine: sample/population SD and variance.
// Plain DOM only; run(mount) builds the UI inside the given element.
function run(mount) {
  mount.innerHTML = "";
  var label = document.createElement("label");
  label.textContent = "Numbers (comma, space or one per line)";
  var input = document.createElement("textarea");
  input.rows = 6;
  input.style.width = "100%";
  input.placeholder = "12, 15, 18, 21, 24";
  var out = document.createElement("pre");
  out.style.whiteSpace = "pre-wrap";
  var b = document.createElement("button");
  b.type = "button";
  b.textContent = "Calculate";
  function fmt(n) { return Number.isFinite(n) ? String(Math.round(n * 10000) / 10000) : "-"; }
  b.addEventListener("click", function () {
    var vals = input.value.split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isFinite);
    if (!vals.length) { out.textContent = "Enter at least one number."; return; }
    var n = vals.length;
    var mean = vals.reduce(function (a, c) { return a + c; }, 0) / n;
    var sq = vals.reduce(function (a, c) { return a + Math.pow(c - mean, 2); }, 0);
    var popVar = sq / n, popSd = Math.sqrt(popVar);
    var lines = ["Count: " + n, "Mean: " + fmt(mean), "Population variance: " + fmt(popVar), "Population std deviation: " + fmt(popSd)];
    if (n > 1) {
      var sampVar = sq / (n - 1);
      lines.push("Sample variance: " + fmt(sampVar), "Sample std deviation: " + fmt(Math.sqrt(sampVar)));
    } else {
      lines.push("Sample std deviation: - (needs at least 2 values)");
    }
    out.textContent = lines.join("\n");
  });
  mount.appendChild(label);
  mount.appendChild(input);
  mount.appendChild(document.createElement("br"));
  mount.appendChild(b);
  mount.appendChild(out);
}
