// Prime Number Checker — primality (deterministic trial division up to
// sqrt(n), with a Miller-Rabin check for larger safe integers), prime
// factorisation, and the previous / next prime.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  var input = document.createElement("input"); input.type = "number"; input.step = "1"; input.placeholder = "Enter an integer, e.g. 97";
  input.style.width = "100%";
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "Enter a number to check.";
  function modPow(base, exp, mod) {
    var r = 1n; base = base % mod;
    while (exp > 0n) { if (exp % 2n === 1n) r = (r * base) % mod; exp /= 2n; base = (base * base) % mod; }
    return r;
  }
  function isPrimeBig(n) { // n: BigInt >= 2, deterministic Miller-Rabin for < 2^64
    if (n === 2n || n === 3n) return true;
    if (n % 2n === 0n) return false;
    var d = n - 1n, s = 0;
    while (d % 2n === 0n) { d /= 2n; s++; }
    var bases = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];
    for (var i = 0; i < bases.length; i++) {
      var a = bases[i]; if (a >= n - 1n) continue;
      var x = modPow(a, d, n);
      if (x === 1n || x === n - 1n) continue;
      var cont = false;
      for (var r = 1; r < s; r++) { x = (x * x) % n; if (x === n - 1n) { cont = true; break; } }
      if (!cont) return false;
    }
    return true;
  }
  function factorize(n) { // n: safe integer > 1; returns [prime, exponent] pairs
    var factors = [], d = 2;
    while (d * d <= n) {
      if (n % d === 0) { var c = 0; while (n % d === 0) { n /= d; c++; } factors.push([d, c]); }
      d = d === 2 ? 3 : d + 2;
      if (d * d > n) break;
    }
    if (n > 1) factors.push([n, 1]);
    return factors;
  }
  function check() {
    try {
      var raw = input.value.trim();
      if (!raw) { out.textContent = "Enter an integer."; return; }
      if (!/^-?\d+$/.test(raw)) throw new Error("Please enter a whole number (no decimals).");
      var big = BigInt(raw);
      if (big < 0n) throw new Error("Prime checks are for positive integers — try the absolute value " + (-big).toString() + ".");
      if (big < 2n) { out.textContent = big.toString() + " is not prime (primes start at 2).\nPrevious prime: none\nNext prime: 2"; return; }
      var prime = isPrimeBig(big);
      var lines = [big.toString() + (prime ? " is PRIME." : " is NOT prime (composite).")];
      if (!prime && big <= BigInt(Number.MAX_SAFE_INTEGER)) {
        var f = factorize(Number(big));
        lines.push("Prime factorisation: " + f.map(function (p) { return p[0] + (p[1] > 1 ? "^" + p[1] : ""); }).join(" \u00d7 "));
      } else if (!prime) {
        lines.push("Prime factorisation: number is too large to factor by trial division here.");
      }
      var prev = null, next = null;
      for (var cand = big - 1n; cand >= 2n; cand--) { if (isPrimeBig(cand)) { prev = cand; break; } if (big - cand > 100000n) break; }
      for (var cand2 = big + 1n; ; cand2++) { if (isPrimeBig(cand2)) { next = cand2; break; } if (cand2 - big > 100000n) break; }
      lines.push("Previous prime: " + (prev ? prev.toString() : "none found nearby"));
      lines.push("Next prime: " + (next ? next.toString() : "none found nearby"));
      out.textContent = lines.join("\n");
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn"; btn.textContent = "Check prime";
  btn.addEventListener("click", check);
  var copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "btn"; copyBtn.textContent = "Copy result";
  copyBtn.style.marginLeft = "6px";
  copyBtn.addEventListener("click", function () { if (TH.copyText) TH.copyText(out.textContent); });
  input.addEventListener("keydown", function (e) { if (e.key === "Enter") check(); });
  box.appendChild(input); box.appendChild(btn); box.appendChild(copyBtn); box.appendChild(out);
  mount.appendChild(box);
}
