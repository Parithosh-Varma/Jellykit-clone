// Age Calculator — exact age in years/months/days from a date of birth,
// total days lived, and the next birthday with days until it.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  var dob = document.createElement("input"); dob.type = "date"; dob.value = "2008-01-01";
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "Enter your date of birth.";
  function calc() {
    try {
      if (!dob.value) { out.textContent = "Enter your date of birth."; return; }
      var p = dob.value.split("-").map(Number);
      var birth = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
      var now = new Date();
      var today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      if (birth > today) throw new Error("Date of birth is in the future.");
      var years = today.getUTCFullYear() - birth.getUTCFullYear();
      var months = today.getUTCMonth() - birth.getUTCMonth();
      var days = today.getUTCDate() - birth.getUTCDate();
      if (days < 0) { months--; var prevMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0)); days += prevMonth.getUTCDate(); }
      if (months < 0) { years--; months += 12; }
      var totalDays = Math.floor((today - birth) / 86400000);
      var totalWeeks = Math.floor(totalDays / 7);
      // Next birthday: same month/day next year, or this year if still ahead.
      // 29 Feb birthdays celebrate on 28 Feb in non-leap years (stated here).
      var next = new Date(Date.UTC(today.getUTCFullYear(), birth.getUTCMonth(), birth.getUTCDate()));
      if (next < today) next = new Date(Date.UTC(today.getUTCFullYear() + 1, birth.getUTCMonth(), birth.getUTCDate()));
      if (birth.getUTCMonth() === 1 && birth.getUTCDate() === 29 && next.getUTCMonth() !== 1) {
        next = new Date(Date.UTC(next.getUTCFullYear(), 1, 28));
      }
      var until = Math.round((next - today) / 86400000);
      var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      out.textContent = [
        "Age: " + years + " years, " + months + " months, " + days + " days",
        "Total days lived: " + totalDays + " days  (" + totalWeeks + " weeks, " + Math.floor(totalDays / 365.25) + " years approx.)",
        "Total hours lived: " + (totalDays * 24).toLocaleString("en-US"),
        "Born on a " + DAYS[birth.getUTCDay()],
        until === 0 ? "Happy birthday — today is your birthday!" :
          "Next birthday: " + next.toISOString().slice(0, 10) + " (" + DAYS[next.getUTCDay()] + ") — in " + until + " day" + (until === 1 ? "" : "s") + " (you turn " + (years + 1) + ")",
        birth.getUTCMonth() === 1 && birth.getUTCDate() === 29 ? "Note: born 29 Feb — in non-leap years the next birthday is shown as 28 Feb." : ""
      ].filter(Boolean).join("\n");
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn"; btn.textContent = "Calculate age";
  btn.addEventListener("click", calc);
  var copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "btn"; copyBtn.textContent = "Copy result";
  copyBtn.style.marginLeft = "6px";
  copyBtn.addEventListener("click", function () { if (TH.copyText) TH.copyText(out.textContent); });
  dob.addEventListener("change", calc);
  function row(label, el) { var d = document.createElement("div"); d.className = "field-row"; var l = document.createElement("label"); l.textContent = label; d.appendChild(l); d.appendChild(el); box.appendChild(d); }
  row("Date of birth", dob);
  box.appendChild(btn); box.appendChild(copyBtn); box.appendChild(out);
  mount.appendChild(box);
}
