// Statistics Calculator — summary stats for a pasted list of numbers:
// mean, median, mode, range, variance, sample + population SD, quartiles,
// IQR, P10-P99 and outliers (1.5 x IQR rule). Plain DOM only.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  var label = document.createElement("label");
  label.textContent = "Numbers (comma, space or one per line)";
  var input = document.createElement("textarea");
  input.rows = 6; input.style.width = "100%";
  input.placeholder = "12, 15, 18, 21, 24, 100";
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "Enter numbers to calculate.";
  var grid = document.createElement("div"); grid.className = "result-grid";
  function fmt(n) { return Number.isFinite(n) ? String(Math.round(n * 10000) / 10000) : "-"; }
  function percentile(sorted, p) {
    var i = (p / 100) * (sorted.length - 1);
    var lo = Math.floor(i), hi = Math.ceil(i);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
  }
  function stat(labelText, value) {
    var d = document.createElement("div"); d.className = "stat";
    var l = document.createElement("div"); l.textContent = labelText;
    var v = document.createElement("div"); v.textContent = value; v.style.fontWeight = "bold";
    d.appendChild(l); d.appendChild(v); return d;
  }
  function calc() {
    try {
      var vals = input.value.split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isFinite)
        .sort(function (a, b) { return a - b; });
      if (!vals.length) { out.textContent = "Enter at least one number."; grid.innerHTML = ""; return; }
      var n = vals.length;
      var sum = vals.reduce(function (a, c) { return a + c; }, 0);
      var mean = sum / n;
      var median = percentile(vals, 50);
      var counts = {};
      vals.forEach(function (v) { counts[v] = (counts[v] || 0) + 1; });
      var maxCount = Math.max.apply(null, Object.keys(counts).map(function (k) { return counts[k]; }));
      var mode = Object.keys(counts).filter(function (k) { return counts[k] === maxCount; }).map(Number);
      var sqSum = vals.reduce(function (a, c) { return a + Math.pow(c - mean, 2); }, 0);
      var popVar = sqSum / n, popSd = Math.sqrt(popVar);
      var sampVar = n > 1 ? sqSum / (n - 1) : NaN, sampSd = Math.sqrt(sampVar);
      var q1 = percentile(vals, 25), q3 = percentile(vals, 75), iqr = q3 - q1;
      var lo = q1 - 1.5 * iqr, hi = q3 + 1.5 * iqr;
      var outliers = vals.filter(function (v) { return v < lo || v > hi; });
      grid.innerHTML = "";
      [
        ["Count", String(n)], ["Sum", fmt(sum)], ["Mean", fmt(mean)], ["Median", fmt(median)],
        ["Mode", maxCount > 1 ? mode.join(", ") : "none (all unique)"],
        ["Min", fmt(vals[0])], ["Max", fmt(vals[n - 1])], ["Range", fmt(vals[n - 1] - vals[0])],
        ["Variance (population)", fmt(popVar)], ["SD (population)", fmt(popSd)],
        ["Variance (sample)", fmt(sampVar)], ["SD (sample)", fmt(sampSd)],
        ["Q1", fmt(q1)], ["Q3", fmt(q3)], ["IQR", fmt(iqr)],
        ["P10", fmt(percentile(vals, 10))], ["P25", fmt(q1)], ["P50", fmt(median)],
        ["P75", fmt(q3)], ["P90", fmt(percentile(vals, 90))], ["P95", fmt(percentile(vals, 95))], ["P99", fmt(percentile(vals, 99))],
        ["Outliers (1.5\u00d7IQR)", outliers.length ? outliers.join(", ") : "none"]
      ].forEach(function (p) { grid.appendChild(stat(p[0], p[1])); });
      out.textContent = "Sorted: " + vals.join(", ") +
        "\nOutlier bounds: below " + fmt(lo) + " or above " + fmt(hi) +
        (n === 1 ? "\nNote: sample variance/SD need at least 2 values." : "");
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  var b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.textContent = "Calculate";
  b.addEventListener("click", calc);
  var copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "btn"; copyBtn.textContent = "Copy results";
  copyBtn.style.marginLeft = "6px";
  copyBtn.addEventListener("click", function () { if (TH.copyText) TH.copyText(grid.textContent + "\n" + out.textContent); });
  var dl = document.createElement("button"); dl.type = "button"; dl.className = "btn"; dl.textContent = "Download results";
  dl.style.marginLeft = "6px";
  dl.addEventListener("click", function () {
    if (TH.downloadText) TH.downloadText(grid.textContent + "\n" + out.textContent + "\n", "statistics.txt");
  });
  box.appendChild(label); box.appendChild(input); box.appendChild(b); box.appendChild(copyBtn); box.appendChild(dl);
  box.appendChild(grid); box.appendChild(out);
  mount.appendChild(box);
}
