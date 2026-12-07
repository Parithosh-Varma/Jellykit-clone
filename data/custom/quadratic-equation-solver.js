// Quadratic Equation Solver — ax^2 + bx + c = 0: discriminant, real or
// complex roots (a+bi form), vertex, and the working steps.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  function numInput(v) { var i = document.createElement("input"); i.type = "number"; i.step = "any"; i.value = v; return i; }
  var aIn = numInput("1"), bIn = numInput("-3"), cIn = numInput("2");
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "Enter a, b and c.";
  function fmt(n) { var r = Math.round(n * 1e10) / 1e10; return (r === 0 ? 0 : r).toString(); }
  function fmtComplex(re, im) {
    var s = fmt(re);
    if (im === 0) return s;
    return s + (im > 0 ? " + " : " - ") + fmt(Math.abs(im)) + "i";
  }
  function solve() {
    try {
      var a = Number(aIn.value), b = Number(bIn.value), c = Number(cIn.value);
      if (!isFinite(a) || !isFinite(b) || !isFinite(c)) throw new Error("Enter numbers for a, b and c.");
      if (a === 0) {
        if (b === 0) throw new Error("a = 0 and b = 0 is not an equation in x.");
        out.textContent = "a = 0, so this is linear, not quadratic.\n" + b + "x + " + c + " = 0  \u2192  x = " + fmt(-c / b);
        return;
      }
      var d = b * b - 4 * a * c;
      var vx = -b / (2 * a), vy = a * vx * vx + b * vx + c;
      var lines = [
        "Equation: " + fmt(a) + "x\u00b2 + (" + fmt(b) + ")x + (" + fmt(c) + ") = 0",
        "Discriminant  D = b\u00b2 - 4ac = " + fmt(b) + "\u00b2 - 4\u00d7" + fmt(a) + "\u00d7" + fmt(c) + " = " + fmt(d),
        "Vertex: (" + fmt(vx) + ", " + fmt(vy) + ")  —  axis of symmetry x = " + fmt(vx),
        "Vertex form: " + fmt(a) + "(x - " + fmt(vx) + ")\u00b2 + " + fmt(vy)
      ];
      if (d > 0) {
        var sq = Math.sqrt(d);
        var x1 = (-b + sq) / (2 * a), x2 = (-b - sq) / (2 * a);
        lines.push("D > 0: two distinct real roots.",
          "x = (-b \u00b1 \u221aD) / 2a = (" + fmt(-b) + " \u00b1 " + fmt(sq) + ") / " + fmt(2 * a),
          "x\u2081 = " + fmt(x1), "x\u2082 = " + fmt(x2));
      } else if (d === 0) {
        lines.push("D = 0: one repeated real root.", "x = -b / 2a = " + fmt(-b / (2 * a)));
      } else {
        var sq = Math.sqrt(-d), re = -b / (2 * a), im = sq / (2 * a);
        lines.push("D < 0: no real roots — two complex conjugate roots.",
          "x = (-b \u00b1 \u221aD) / 2a = " + fmtComplex(re, im) + "  and  " + fmtComplex(re, -im));
      }
      out.textContent = lines.join("\n");
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn"; btn.textContent = "Solve";
  btn.addEventListener("click", solve);
  var copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "btn"; copyBtn.textContent = "Copy result";
  copyBtn.style.marginLeft = "6px";
  copyBtn.addEventListener("click", function () { if (TH.copyText) TH.copyText(out.textContent); });
  function row(label, el) { var d = document.createElement("div"); d.className = "field-row"; var l = document.createElement("label"); l.textContent = label; d.appendChild(l); d.appendChild(el); box.appendChild(d); }
  row("a (x\u00b2 coefficient)", aIn); row("b (x coefficient)", bIn); row("c (constant)", cIn);
  box.appendChild(btn); box.appendChild(copyBtn); box.appendChild(out);
  mount.appendChild(box);
}
