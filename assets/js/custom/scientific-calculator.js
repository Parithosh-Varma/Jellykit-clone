// Scientific Calculator — keypad calculator with a safe tokenizer /
// shunting-yard evaluator. No eval() or Function() on user input.
// Trig uses degrees.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  var expr = document.createElement("input");
  expr.type = "text"; expr.placeholder = "Enter an expression, e.g. sin(30) + 2^3"; expr.style.width = "100%";
  expr.style.fontSize = "1.1em"; expr.setAttribute("aria-label", "Expression");
  var result = document.createElement("div"); result.className = "output-box";
  result.textContent = "Result will appear here.";
  var histTitle = document.createElement("div"); histTitle.textContent = "History";
  histTitle.style.fontWeight = "bold"; histTitle.style.marginTop = "10px";
  var hist = document.createElement("div"); hist.className = "output-box";
  hist.textContent = "No calculations yet.";
  var history = [];
  var memory = 0;
  var angleNote = document.createElement("div"); angleNote.className = "notice";
  angleNote.textContent = "Trig functions use degrees. Memory: M+ adds the current result, MR recalls it, MC clears it.";
  box.appendChild(expr); box.appendChild(result);

  function fact(n) {
    if (n < 0 || Math.floor(n) !== n) throw new Error("Factorial is only defined for non-negative integers.");
    if (n > 170) throw new Error("Factorial result is too large (n > 170).");
    var r = 1; for (var i = 2; i <= n; i++) r *= i; return r;
  }
  function nCr(n, r) {
    if (r < 0 || r > n || Math.floor(n) !== n || Math.floor(r) !== r) throw new Error("nCr needs integers with 0 \u2264 r \u2264 n.");
    return fact(n) / (fact(r) * fact(n - r));
  }
  function nPr(n, r) {
    if (r < 0 || r > n || Math.floor(n) !== n || Math.floor(r) !== r) throw new Error("nPr needs integers with 0 \u2264 r \u2264 n.");
    return fact(n) / fact(n - r);
  }
  var FUNCS = {
    sin: function (x) { return Math.sin(x * Math.PI / 180); },
    cos: function (x) { return Math.cos(x * Math.PI / 180); },
    tan: function (x) { return Math.tan(x * Math.PI / 180); },
    asin: function (x) { return Math.asin(x) * 180 / Math.PI; },
    acos: function (x) { return Math.acos(x) * 180 / Math.PI; },
    atan: function (x) { return Math.atan(x) * 180 / Math.PI; },
    log: function (x) { if (x <= 0) throw new Error("log needs a positive number."); return Math.log10(x); },
    ln: function (x) { if (x <= 0) throw new Error("ln needs a positive number."); return Math.log(x); },
    sqrt: function (x) { if (x < 0) throw new Error("Square root of a negative number."); return Math.sqrt(x); },
    cbrt: function (x) { return Math.cbrt(x); },
    abs: function (x) { return Math.abs(x); }
  };
  function tokenize(s) {
    var toks = [], i = 0;
    while (i < s.length) {
      var c = s[i];
      if (c === " " || c === "\t") { i++; continue; }
      if ((c >= "0" && c <= "9") || c === ".") {
        var j = i; while (j < s.length && ((s[j] >= "0" && s[j] <= "9") || s[j] === ".")) j++;
        var num = parseFloat(s.slice(i, j));
        if (isNaN(num)) throw new Error("Bad number near '" + s.slice(i, j) + "'.");
        toks.push({ t: "num", v: num }); i = j; continue;
      }
      if ((c >= "a" && c <= "z") || (c >= "A" && c <= "Z")) {
        var k = i; while (k < s.length && ((s[k] >= "a" && s[k] <= "z") || (s[k] >= "A" && s[k] <= "Z"))) k++;
        var name = s.slice(i, k).toLowerCase();
        if (name === "pi") toks.push({ t: "num", v: Math.PI });
        else if (name === "e") toks.push({ t: "num", v: Math.E });
        else if (name === "ncr" || name === "npr") toks.push({ t: "func2", v: name });
        else if (FUNCS[name]) toks.push({ t: "func", v: name });
        else throw new Error("Unknown name '" + name + "'.");
        i = k; continue;
      }
      if ("+-*/^!(),".indexOf(c) !== -1) { toks.push({ t: "op", v: c }); i++; continue; }
      throw new Error("Unexpected character '" + c + "'.");
    }
    return toks;
  }
  function toRPN(toks) {
    var out = [], stack = [];
    var prec = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 4, "u-": 3, "!": 5 };
    var prev = null;
    toks.forEach(function (tok) {
      if (tok.t === "num") { out.push(tok); prev = tok; return; }
      if (tok.t === "func" || tok.t === "func2") { stack.push(tok); prev = tok; return; }
      if (tok.v === ",") {
        while (stack.length && stack[stack.length - 1].v !== "(") out.push(stack.pop());
        if (!stack.length) throw new Error("Misplaced comma.");
        prev = tok; return;
      }
      if (tok.v === "(") { stack.push(tok); prev = tok; return; }
      if (tok.v === ")") {
        while (stack.length && stack[stack.length - 1].v !== "(") out.push(stack.pop());
        if (!stack.length) throw new Error("Mismatched parentheses.");
        stack.pop();
        if (stack.length && (stack[stack.length - 1].t === "func" || stack[stack.length - 1].t === "func2")) out.push(stack.pop());
        prev = tok; return;
      }
      var op = tok.v;
      if (op === "-" && (!prev || (prev.t === "op" && prev.v !== ")" && prev.v !== "!") || prev.v === "(")) op = "u-";
      if (op === "+" && (!prev || (prev.t === "op" && prev.v !== ")" && prev.v !== "!") || prev.v === "(")) { prev = tok; return; }
      if (op === "!") { out.push({ t: "op", v: "!" }); prev = tok; return; }
      while (stack.length) {
        var top = stack[stack.length - 1];
        if (top.t === "func" || top.t === "func2") break;
        if (top.v === "(") break;
        var pTop = prec[top.v] || 0, pOp = prec[op] || 0;
        if (pTop > pOp || (pTop === pOp && op !== "^" && op !== "u-")) out.push(stack.pop()); else break;
      }
      stack.push({ t: "op", v: op }); prev = tok;
    });
    while (stack.length) {
      var t = stack.pop();
      if (t.v === "(" || t.v === ")") throw new Error("Mismatched parentheses.");
      out.push(t);
    }
    return out;
  }
  function evalRPN(rpn) {
    var st = [];
    rpn.forEach(function (tok) {
      if (tok.t === "num") { st.push(tok.v); return; }
      if (tok.t === "func") {
        if (st.length < 1) throw new Error("Missing argument for " + tok.v + ".");
        st.push(FUNCS[tok.v](st.pop())); return;
      }
      if (tok.t === "func2") {
        if (st.length < 2) throw new Error("nCr/nPr need two arguments, e.g. nCr(5,2).");
        var b = st.pop(), a = st.pop();
        st.push(tok.v === "ncr" ? nCr(a, b) : nPr(a, b)); return;
      }
      if (tok.v === "!") { if (!st.length) throw new Error("Missing value for !."); st.push(fact(st.pop())); return; }
      if (tok.v === "u-") { if (!st.length) throw new Error("Missing value."); st.push(-st.pop()); return; }
      if (st.length < 2) throw new Error("Missing operand for '" + tok.v + "'.");
      var y = st.pop(), x = st.pop(), r;
      if (tok.v === "+") r = x + y; else if (tok.v === "-") r = x - y;
      else if (tok.v === "*") r = x * y;
      else if (tok.v === "/") { if (y === 0) throw new Error("Division by zero."); r = x / y; }
      else if (tok.v === "^") r = Math.pow(x, y);
      if (!isFinite(r)) throw new Error("Result is not a finite number.");
      st.push(r);
    });
    if (st.length !== 1) throw new Error("Could not evaluate that expression.");
    return st[0];
  }
  function evaluate(s) { return evalRPN(toRPN(tokenize(s))); }
  function fmt(n) {
    if (!isFinite(n)) return String(n);
    var a = Math.abs(n);
    if (a !== 0 && (a >= 1e12 || a < 1e-9)) return n.toExponential(10).replace(/0+e/, "e");
    return String(Math.round(n * 1e12) / 1e12);
  }
  var lastResult = null;
  function calculate() {
    try {
      if (!expr.value.trim()) { result.textContent = "Enter an expression first."; return; }
      var v = evaluate(expr.value);
      lastResult = v;
      result.textContent = expr.value + " = " + fmt(v);
      history.unshift(expr.value + " = " + fmt(v));
      history = history.slice(0, 10);
      hist.textContent = history.join("\n");
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else result.textContent = "Error: " + e.message; }
  }
  function addBtn(row, label, insert, cls) {
    var b = document.createElement("button"); b.type = "button"; b.className = cls || "btn"; b.textContent = label;
    b.style.margin = "2px"; b.style.minWidth = "44px";
    b.addEventListener("click", function () {
      if (insert === "=") { calculate(); return; }
      if (insert === "C") { expr.value = ""; result.textContent = "Result will appear here."; return; }
      if (insert === "DEL") { expr.value = expr.value.slice(0, -1); return; }
      if (insert === "M+") { if (lastResult != null) { memory += lastResult; if (TH.toast) TH.toast("Added to memory"); } return; }
      if (insert === "M-") { if (lastResult != null) { memory -= lastResult; if (TH.toast) TH.toast("Subtracted from memory"); } return; }
      if (insert === "MR") { expr.value += fmt(memory); return; }
      if (insert === "MC") { memory = 0; if (TH.toast) TH.toast("Memory cleared"); return; }
      expr.value += insert; expr.focus();
    });
    row.appendChild(b); return b;
  }
  var rows = [
    [["7", "7"], ["8", "8"], ["9", "9"], ["\u00f7", "/"], ["(", "("], [")", ")"], ["C", "C"], ["\u232b", "DEL"]],
    [["4", "4"], ["5", "5"], ["6", "6"], ["\u00d7", "*"], ["x\u00b2", "^2"], ["\u221a", "sqrt("], ["\u221b", "cbrt("], ["x!", "!"]],
    [["1", "1"], ["2", "2"], ["3", "3"], ["\u2212", "-"], ["x\u02b8", "^"], ["log", "log("], ["ln", "ln("], ["\u03c0", "pi"]],
    [["0", "0"], [".", "."], ["=", "="], ["+", "+"], ["sin", "sin("], ["cos", "cos("], ["tan", "tan("], ["e", "e"]],
    [["sin\u207b\u00b9", "asin("], ["cos\u207b\u00b9", "acos("], ["tan\u207b\u00b9", "atan("], ["nCr", "nCr("], ["nPr", "nPr("], ["M+", "M+"], ["M-", "M-"], ["MR", "MR"]],
    [["MC", "MC"]]
  ];
  rows.forEach(function (r) {
    var row = document.createElement("div"); row.className = "btn-row";
    r.forEach(function (p) { addBtn(row, p[0], p[1], p[0] === "=" ? "btn" : "btn"); });
    box.appendChild(row);
  });
  var eq = document.createElement("button"); eq.type = "button"; eq.className = "btn"; eq.textContent = "Calculate (=)";
  eq.style.marginTop = "8px"; eq.addEventListener("click", calculate);
  var clrHist = document.createElement("button"); clrHist.type = "button"; clrHist.className = "btn"; clrHist.textContent = "Clear history";
  clrHist.style.marginLeft = "6px";
  clrHist.addEventListener("click", function () { history = []; hist.textContent = "No calculations yet."; });
  box.appendChild(eq); box.appendChild(clrHist);
  box.appendChild(angleNote); box.appendChild(histTitle); box.appendChild(hist);
  expr.addEventListener("keydown", function (e) {
    if (e.key === "Enter") { e.preventDefault(); calculate(); }
    else if (e.key === "Escape") { expr.value = ""; }
  });
  document.addEventListener("keydown", function (e) {
    if (document.activeElement === expr) return;
    if (/^[0-9.+\-*/^()!]$/.test(e.key)) { expr.value += e.key; expr.focus(); }
    else if (e.key === "Enter") { calculate(); }
    else if (e.key === "Backspace") { expr.value = expr.value.slice(0, -1); }
  });
  mount.appendChild(box);
}
