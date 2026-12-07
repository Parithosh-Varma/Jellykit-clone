// Add / Subtract Days — a date plus or minus N days: resulting date and
// day of the week.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  var dateIn = document.createElement("input"); dateIn.type = "date"; dateIn.value = new Date().toISOString().slice(0, 10);
  var nIn = document.createElement("input"); nIn.type = "number"; nIn.step = "1"; nIn.value = "30";
  var mode = document.createElement("select");
  ["Add days", "Subtract days"].forEach(function (o) { var el = document.createElement("option"); el.value = o; el.textContent = o; mode.appendChild(el); });
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "Pick a date and a number of days.";
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  function calc() {
    try {
      if (!dateIn.value) { out.textContent = "Pick a date."; return; }
      var n = Number(nIn.value);
      if (!isFinite(n) || Math.floor(n) !== n) throw new Error("Enter a whole number of days.");
      var p = dateIn.value.split("-");
      var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
      d.setUTCDate(d.getUTCDate() + (mode.value === "Add days" ? n : -n));
      var iso = d.toISOString().slice(0, 10);
      var dow = DAYS[d.getUTCDay()];
      out.textContent = [
        dateIn.value + " (" + DAYS[new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay()] + ") " +
          (mode.value === "Add days" ? "+ " : "- ") + Math.abs(n) + " day" + (Math.abs(n) === 1 ? "" : "s"),
        "Result: " + iso + " — " + dow,
        "In words: " + dow + ", " + d.getUTCDate() + " " +
          ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][d.getUTCMonth()] + " " + d.getUTCFullYear()
      ].join("\n");
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn"; btn.textContent = "Calculate date";
  btn.addEventListener("click", calc);
  var copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "btn"; copyBtn.textContent = "Copy result";
  copyBtn.style.marginLeft = "6px";
  copyBtn.addEventListener("click", function () { if (TH.copyText) TH.copyText(out.textContent); });
  function row(label, el) { var d = document.createElement("div"); d.className = "field-row"; var l = document.createElement("label"); l.textContent = label; d.appendChild(l); d.appendChild(el); box.appendChild(d); }
  row("Start date", dateIn); row("Days", nIn); row("Operation", mode);
  box.appendChild(btn); box.appendChild(copyBtn); box.appendChild(out);
  mount.appendChild(box);
}
