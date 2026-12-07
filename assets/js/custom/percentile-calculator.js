// Percentile Calculator — custom engine: quartiles, IQR and P10-P99.
// Plain DOM only; run(mount) builds the UI inside the given element.
function run(mount) {
  mount.innerHTML = "";
  var label = document.createElement("label");
  label.textContent = "Numbers (comma, space or one per line)";
  var input = document.createElement("textarea");
  input.rows = 6;
  input.style.width = "100%";
  input.placeholder = "12, 15, 18, 21, 24, 30";
  var plabel = document.createElement("label");
  plabel.textContent = " Percentile (0-100): ";
  var pinput = document.createElement("input");
  pinput.type = "number"; pinput.min = "0"; pinput.max = "100"; pinput.value = "90";
  var out = document.createElement("pre");
  out.style.whiteSpace = "pre-wrap";
  var b = document.createElement("button");
  b.type = "button";
  b.textContent = "Calculate";
  function fmt(n) { return Number.isFinite(n) ? String(Math.round(n * 10000) / 10000) : "-"; }
  function percentile(sorted, p) {
    var i = (p / 100) * (sorted.length - 1);
    var lo = Math.floor(i), hi = Math.ceil(i);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
  }
  b.addEventListener("click", function () {
    var vals = input.value.split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isFinite).sort(function (a, c) { return a - c; });
    if (!vals.length) { out.textContent = "Enter at least one number."; return; }
    var p = Math.min(100, Math.max(0, Number(pinput.value) || 0));
    var q1 = percentile(vals, 25), q3 = percentile(vals, 75);
    var lines = ["Count: " + vals.length, "Min: " + fmt(vals[0]) + "  Median (P50): " + fmt(percentile(vals, 50)) + "  Max: " + fmt(vals[vals.length - 1]),
      "Q1 (P25): " + fmt(q1), "Q3 (P75): " + fmt(q3), "IQR (Q3 - Q1): " + fmt(q3 - q1),
      "P" + p + ": " + fmt(percentile(vals, p))];
    [10, 20, 30, 40, 60, 70, 80, 90, 95, 99].forEach(function (pp) { lines.push("P" + pp + ": " + fmt(percentile(vals, pp))); });
    out.textContent = lines.join("\n");
  });
  mount.appendChild(label);
  mount.appendChild(input);
  mount.appendChild(document.createElement("br"));
  mount.appendChild(plabel);
  mount.appendChild(pinput);
  mount.appendChild(document.createElement("br"));
  mount.appendChild(b);
  mount.appendChild(out);
}
