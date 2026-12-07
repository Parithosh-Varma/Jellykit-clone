// SVG Inspector: report viewBox, dimensions, element counts and risky elements.
function run(mount) {
  mount.innerHTML = "";
  var input = document.createElement("textarea");
  input.placeholder = "Paste SVG markup here..."; input.rows = 8; input.style.width = "100%";
  var btn = document.createElement("button"); btn.textContent = "Inspect SVG";
  var report = document.createElement("div");
  btn.onclick = function(){
    try {
      var doc = new DOMParser().parseFromString(input.value, "image/svg+xml");
      var svg = doc.querySelector("svg");
      if (!svg) { report.textContent = "No <svg> element found."; return; }
      var counts = {};
      doc.querySelectorAll("*").forEach(function(el){ counts[el.tagName] = (counts[el.tagName] || 0) + 1; });
      var risky = ["script","foreignObject","iframe","image","a"].filter(function(t){ return doc.querySelector(t); });
      var lines = [
        "viewBox: " + (svg.getAttribute("viewBox") || "not set"),
        "width: " + (svg.getAttribute("width") || "not set") + "  height: " + (svg.getAttribute("height") || "not set"),
        "Elements: " + Object.keys(counts).map(function(k){ return k + " x" + counts[k]; }).join(", "),
        risky.length ? "Safety: risky elements present — " + risky.join(", ") : "Safety: no script, foreignObject, iframe or external image elements found."
      ];
      report.innerHTML = "";
      lines.forEach(function(l){ var p = document.createElement("p"); p.textContent = l; report.appendChild(p); });
    } catch (err) { report.textContent = "Could not parse SVG: " + err.message; }
  };
  mount.append(input, btn, report);
}
