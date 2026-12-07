// GCD / LCM Calculator — Euclid's algorithm with the working steps shown.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  var aIn = document.createElement("input"); aIn.type = "number"; aIn.step = "1"; aIn.placeholder = "First integer";
  var bIn = document.createElement("input"); bIn.type = "number"; bIn.step = "1"; bIn.placeholder = "Second integer";
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "Enter two integers.";
  function calc() {
    try {
      var a = Number(aIn.value), b = Number(bIn.value);
      if (!isFinite(a) || !isFinite(b) || Math.floor(a) !== a || Math.floor(b) !== b) throw new Error("Enter two whole numbers.");
      if (a === 0 && b === 0) throw new Error("GCD(0, 0) is undefined.");
      var x = Math.abs(a), y = Math.abs(b), steps = [];
      var m = x, n = y;
      while (n !== 0) {
        var q = Math.floor(m / n), r = m % n;
        steps.push(m + " = " + n + " \u00d7 " + q + " + " + r);
        m = n; n = r;
      }
      var gcd = m;
      var lcm = (x === 0 || y === 0) ? 0 : Math.abs(a * b) / gcd;
      var lines = [
        "GCD(" + a + ", " + b + ") = " + gcd,
        "LCM(" + a + ", " + b + ") = " + lcm,
        "Check: GCD \u00d7 LCM = " + (gcd * lcm) + "  |  |a \u00d7 b| = " + Math.abs(a * b),
        "",
        "Working (Euclid's algorithm):"
      ].concat(steps).concat(["Last non-zero remainder = GCD = " + gcd]);
      out.textContent = lines.join("\n");
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn"; btn.textContent = "Calculate GCD & LCM";
  btn.addEventListener("click", calc);
  var copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "btn"; copyBtn.textContent = "Copy result";
  copyBtn.style.marginLeft = "6px";
  copyBtn.addEventListener("click", function () { if (TH.copyText) TH.copyText(out.textContent); });
  function row(label, el) { var d = document.createElement("div"); d.className = "field-row"; var l = document.createElement("label"); l.textContent = label; d.appendChild(l); d.appendChild(el); box.appendChild(d); }
  row("First integer", aIn); row("Second integer", bIn);
  box.appendChild(btn); box.appendChild(copyBtn); box.appendChild(out);
  mount.appendChild(box);
}
