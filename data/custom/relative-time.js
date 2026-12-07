// Relative Time — "3 days ago" / "in 2 hours" phrasing for a date+time,
// plus the exact difference breakdown.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  var input = document.createElement("input"); input.type = "datetime-local"; input.style.width = "100%";
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "Pick a date and time.";
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function relative(ms) {
    var past = ms < 0, abs = Math.abs(ms);
    var sec = Math.floor(abs / 1000);
    if (sec < 5) return "just now";
    if (sec < 60) return past ? plural(sec, "second") + " ago" : "in " + plural(sec, "second");
    var min = Math.floor(sec / 60);
    if (min < 60) return past ? plural(min, "minute") + " ago" : "in " + plural(min, "minute");
    var hr = Math.floor(min / 60);
    if (hr < 24) return past ? plural(hr, "hour") + " ago" : "in " + plural(hr, "hour");
    var day = Math.floor(hr / 24);
    if (day < 7) return past ? plural(day, "day") + " ago" : "in " + plural(day, "day");
    if (day < 30) { var w = Math.floor(day / 7); return past ? plural(w, "week") + " ago" : "in " + plural(w, "week"); }
    if (day < 365) { var mo = Math.floor(day / 30); return past ? plural(mo, "month") + " ago (approx.)" : "in " + plural(mo, "month") + " (approx.)"; }
    var yr = Math.floor(day / 365);
    return past ? plural(yr, "year") + " ago (approx.)" : "in " + plural(yr, "year") + " (approx.)";
  }
  function calc() {
    try {
      if (!input.value) { out.textContent = "Pick a date and time."; return; }
      var target = new Date(input.value).getTime();
      if (isNaN(target)) throw new Error("That date/time could not be read.");
      var diff = target - Date.now();
      var abs = Math.abs(diff);
      var days = Math.floor(abs / 86400000);
      var hours = Math.floor(abs % 86400000 / 3600000);
      var mins = Math.floor(abs % 3600000 / 60000);
      var secs = Math.floor(abs % 60000 / 1000);
      var totalHours = (abs / 3600000).toFixed(2);
      out.textContent = [
        "Relative: " + relative(diff),
        "Exact difference: " + days + " days, " + hours + " hours, " + mins + " minutes, " + secs + " seconds " + (diff < 0 ? "ago" : "from now"),
        "Total: " + totalHours + " hours  |  " + (abs / 60000).toFixed(1) + " minutes  |  " + Math.floor(abs / 1000) + " seconds",
        "That moment: " + new Date(target).toString()
      ].join("\n");
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn"; btn.textContent = "Show relative time";
  btn.addEventListener("click", calc);
  var copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "btn"; copyBtn.textContent = "Copy result";
  copyBtn.style.marginLeft = "6px";
  copyBtn.addEventListener("click", function () { if (TH.copyText) TH.copyText(out.textContent); });
  input.addEventListener("change", calc);
  box.appendChild(input); box.appendChild(btn); box.appendChild(copyBtn); box.appendChild(out);
  mount.appendChild(box);
}
