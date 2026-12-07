// Factorial Calculator — exact n! using BigInt, up to n = 1000.
// The loop is chunked so large n does not freeze the page.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  var input = document.createElement("input"); input.type = "number"; input.step = "1"; input.min = "0"; input.max = "1000";
  input.value = "20"; input.placeholder = "n (0-1000)"; input.style.width = "100%";
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "Enter n and calculate.";
  var full = "";
  function calc() {
    try {
      var n = Number(input.value);
      if (!isFinite(n) || Math.floor(n) !== n) throw new Error("Enter a whole number.");
      if (n < 0) throw new Error("Factorial is not defined for negative numbers.");
      if (n > 1000) throw new Error("This tool supports n up to 1000.");
      out.textContent = "Calculating " + n + "! \u2026";
      var result = 1n, i = 2;
      (function chunk() {
        try {
          var end = Math.min(n, i + 4999);
          for (; i <= end; i++) result *= BigInt(i);
          if (i <= n) { setTimeout(chunk, 0); return; }
          full = result.toString();
          var digits = full.length;
          var shown = digits <= 500 ? full : full.slice(0, 250) + "\n\u2026 (" + (digits - 500) + " digits omitted) \u2026\n" + full.slice(-250);
          out.textContent = n + "! = " + shown + "\n\nDigit count: " + digits +
            (n >= 2 ? "\nTrailing zeros: " + Math.floor(n / 5) + Math.floor(n / 25) + Math.floor(n / 125) + Math.floor(n / 625) : "");
        } catch (e) { if (TH.showError) TH.showError(box, e.message); }
      })();
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn"; btn.textContent = "Calculate n!";
  btn.addEventListener("click", calc);
  var dl = document.createElement("button"); dl.type = "button"; dl.className = "btn"; dl.textContent = "Download full result";
  dl.style.marginLeft = "6px";
  dl.addEventListener("click", function () {
    if (!full) { if (TH.toast) TH.toast("Calculate first"); return; }
    if (TH.downloadText) TH.downloadText(input.value + "! =\n" + full + "\n", "factorial-" + input.value + ".txt");
  });
  var copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "btn"; copyBtn.textContent = "Copy result";
  copyBtn.style.marginLeft = "6px";
  copyBtn.addEventListener("click", function () { if (full && TH.copyText) TH.copyText(full); });
  input.addEventListener("keydown", function (e) { if (e.key === "Enter") calc(); });
  box.appendChild(input); box.appendChild(btn); box.appendChild(dl); box.appendChild(copyBtn); box.appendChild(out);
  mount.appendChild(box);
}
