// Fraction Calculator — (a/b) op (c/d): simplified result, decimal and
// mixed number. Uses BigInt-free integer arithmetic with a GCD reduction.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  function numInput(v) { var i = document.createElement("input"); i.type = "number"; i.step = "1"; i.value = v; i.style.width = "70px"; return i; }
  var a = numInput("1"), b = numInput("2"), c = numInput("1"), d = numInput("3");
  var op = document.createElement("select");
  ["+", "-", "\u00d7", "\u00f7"].forEach(function (o) { var el = document.createElement("option"); el.value = o; el.textContent = o; op.appendChild(el); });
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "Enter two fractions and an operation.";
  function gcd(x, y) { x = Math.abs(x); y = Math.abs(y); while (y) { var t = x % y; x = y; y = t; } return x || 1; }
  function simplify(n, den) {
    if (den < 0) { n = -n; den = -den; }
    var g = gcd(n, den); return [n / g, den / g];
  }
  function mixed(n, den) {
    if (den === 1) return String(n);
    var whole = Math.trunc(n / den), rem = Math.abs(n % den);
    if (whole === 0) return n + "/" + den;
    if (rem === 0) return String(whole);
    return whole + " " + rem + "/" + den + (n < 0 && whole === 0 ? "" : "");
  }
  function calc() {
    try {
      var A = Number(a.value), B = Number(b.value), C = Number(c.value), D = Number(d.value);
      [A, B, C, D].forEach(function (v) { if (!isFinite(v) || Math.floor(v) !== v) throw new Error("Enter whole numbers for all numerators and denominators."); });
      if (B === 0 || D === 0) throw new Error("A denominator cannot be 0.");
      var n, den, step;
      if (op.value === "+") { n = A * D + C * B; den = B * D; step = A + "/" + B + " + " + C + "/" + D + " = " + (A * D) + "/" + (B * D) + " + " + (C * B) + "/" + (B * D); }
      else if (op.value === "-") { n = A * D - C * B; den = B * D; step = A + "/" + B + " - " + C + "/" + D + " = " + (A * D) + "/" + (B * D) + " - " + (C * B) + "/" + (B * D); }
      else if (op.value === "\u00d7") { n = A * C; den = B * D; step = A + "/" + B + " \u00d7 " + C + "/" + D + " = " + n + "/" + den; }
      else { if (C === 0) throw new Error("Cannot divide by zero."); n = A * D; den = B * C; step = A + "/" + B + " \u00f7 " + C + "/" + D + " = " + A + "/" + B + " \u00d7 " + D + "/" + C + " = " + n + "/" + den; }
      var s = simplify(n, den);
      var dec = s[0] / s[1];
      out.textContent = [
        step,
        "Simplified: " + s[0] + "/" + s[1],
        "Mixed number: " + mixed(s[0], s[1]),
        "Decimal: " + (Math.round(dec * 1e10) / 1e10)
      ].join("\n");
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn"; btn.textContent = "Calculate";
  btn.addEventListener("click", calc);
  var copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "btn"; copyBtn.textContent = "Copy result";
  copyBtn.style.marginLeft = "6px";
  copyBtn.addEventListener("click", function () { if (TH.copyText) TH.copyText(out.textContent); });
  var row1 = document.createElement("div"); row1.className = "field-row";
  row1.appendChild(a); row1.appendChild(document.createTextNode(" / ")); row1.appendChild(b);
  row1.appendChild(op);
  row1.appendChild(c); row1.appendChild(document.createTextNode(" / ")); row1.appendChild(d);
  box.appendChild(row1); box.appendChild(btn); box.appendChild(copyBtn); box.appendChild(out);
  mount.appendChild(box);
}
