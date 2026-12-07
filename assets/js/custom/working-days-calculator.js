// Working Days Calculator — business days between two dates, skipping
// weekends, with an optional list of holiday dates (one per line) to skip too.
// End date is exclusive (the usual "days between" convention); stated on page.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  var today = new Date().toISOString().slice(0, 10);
  var d1 = document.createElement("input"); d1.type = "date"; d1.value = today;
  var d2 = document.createElement("input"); d2.type = "date"; d2.value = today;
  var hol = document.createElement("textarea"); hol.rows = 4; hol.style.width = "100%";
  hol.placeholder = "Optional holidays, one date per line (YYYY-MM-DD), e.g.\n2026-12-25\n2027-01-01";
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "Pick two dates.";
  var note = document.createElement("div"); note.className = "notice";
  note.textContent = "Counts Mon-Fri days from the start date up to (not including) the end date. Swap the dates if the end is earlier — the count is the same either way.";
  function parseUTC(v) { var p = v.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function calc() {
    try {
      if (!d1.value || !d2.value) { out.textContent = "Pick both dates."; return; }
      var a = parseUTC(d1.value), b = parseUTC(d2.value);
      var lo = Math.min(a, b), hi = Math.max(a, b);
      var holidays = {};
      hol.value.split("\n").forEach(function (line) {
        var s = line.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) holidays[s] = true;
      });
      var total = Math.round((hi - lo) / 86400000);
      var business = 0, weekends = 0, holCount = 0, skippedHolidays = [];
      for (var i = 0; i < total; i++) {
        var dt = new Date(lo + i * 86400000);
        var dow = dt.getUTCDay();
        var iso = dt.toISOString().slice(0, 10);
        if (dow === 0 || dow === 6) { weekends++; continue; }
        if (holidays[iso]) { holCount++; skippedHolidays.push(iso); continue; }
        business++;
      }
      var lines = [
        "Working days between " + d1.value + " and " + d2.value + ": " + business,
        "Total calendar days between: " + total,
        "Weekend days skipped: " + weekends,
        "Holidays skipped: " + holCount + (skippedHolidays.length ? " (" + skippedHolidays.join(", ") + ")" : ""),
        "Note: the end date itself is not counted."
      ];
      out.textContent = lines.join("\n");
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  var btn = document.createElement("button"); btn.type = "button"; btn.className = "btn"; btn.textContent = "Count working days";
  btn.addEventListener("click", calc);
  var copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "btn"; copyBtn.textContent = "Copy result";
  copyBtn.style.marginLeft = "6px";
  copyBtn.addEventListener("click", function () { if (TH.copyText) TH.copyText(out.textContent); });
  function row(label, el) { var d = document.createElement("div"); d.className = "field-row"; var l = document.createElement("label"); l.textContent = label; d.appendChild(l); d.appendChild(el); box.appendChild(d); }
  row("Start date", d1); row("End date", d2);
  var hl = document.createElement("label"); hl.textContent = "Holidays to skip (optional)"; box.appendChild(hl); box.appendChild(hol);
  box.appendChild(btn); box.appendChild(copyBtn); box.appendChild(note); box.appendChild(out);
  mount.appendChild(box);
}
