// Date Difference — days, weeks, approximate months, business days and
// total hours/minutes between two dates. Uses UTC dates to avoid DST errors.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  function dateInput(def) { var i = document.createElement("input"); i.type = "date"; if (def) i.value = def; return i; }
  var today = new Date(); var iso = today.toISOString().slice(0, 10);
  var d1 = dateInput(iso), d2 = dateInput(iso);
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "Pick two dates.";
  function parseUTC(v) { var p = v.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function calc() {
    try {
      if (!d1.value || !d2.value) { out.textContent = "Pick both dates."; return; }
      var a = parseUTC(d1.value), b = parseUTC(d2.value);
      var sign = b >= a ? 1 : -1;
      var ms = Math.abs(b - a), days = Math.round(ms / 86400000);
      var weeks = Math.floor(days / 7), remDays = days % 7;
      // Approximate calendar months: whole months between the two dates.
      var p1 = d1.value.split("-").map(Number), p2 = d2.value.split("-").map(Number);
      var months = (p2[0] - p1[0]) * 12 + (p2[1] - p1[1]);
      if (sign > 0 && p2[2] < p1[2]) months -= 1;
      if (sign < 0 && p2[2] > p1[2]) months += 1;
      months = Math.abs(months);
      var business = 0;
      for (var i = 0; i < days; i++) {
        var dow = new Date(a + (sign > 0 ? i : -i) * 86400000).getUTCDay();
        if (dow !== 0 && dow !== 6) business++;
      }
      // Business days excludes the end date itself when counting forward;
      // count the interval days that fall Mon-Fri, as above.
      var dir = sign > 0 ? "later" : "earlier";
      var lines = [
        d2.value + " is " + days + " day" + (days === 1 ? "" : "s") + " " + dir + " than " + d1.value + ".",
        "Weeks: " + weeks + " week" + (weeks === 1 ? "" : "s") + (remDays ? " and " + remDays + " day" + (remDays === 1 ? "" : "s") : "") + " (" + (days / 7).toFixed(2) + " weeks)",
        "Months (approx, whole calendar months): " + months,
        "Business days (Mon-Fri) in between: " + business,
        "Total: " + (days * 24) + " hours  |  " + (days * 24 * 60) + " minutes  |  " + (days * 86400) + " seconds"
      ];
      out.textContent = lines.join("\n");
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn"; btn.textContent = "Calculate difference";
  btn.addEventListener("click", calc);
  var copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "btn"; copyBtn.textContent = "Copy result";
  copyBtn.style.marginLeft = "6px";
  copyBtn.addEventListener("click", function () { if (TH.copyText) TH.copyText(out.textContent); });
  function row(label, el) { var d = document.createElement("div"); d.className = "field-row"; var l = document.createElement("label"); l.textContent = label; d.appendChild(l); d.appendChild(el); box.appendChild(d); }
  row("Start date", d1); row("End date", d2);
  box.appendChild(btn); box.appendChild(copyBtn); box.appendChild(out);
  mount.appendChild(box);
}
