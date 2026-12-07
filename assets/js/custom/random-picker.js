// Random Picker — pick N winners fairly from a list, shuffle the list,
// optionally remove duplicates first. Uses crypto randomness when available.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  var input = document.createElement("textarea"); input.rows = 8; input.style.width = "100%";
  input.placeholder = "One entry per line, e.g.\nAlice\nBob\nCarol\nDave";
  var nIn = document.createElement("input"); nIn.type = "number"; nIn.min = "1"; nIn.value = "1"; nIn.style.width = "70px";
  var dedupe = document.createElement("input"); dedupe.type = "checkbox"; dedupe.checked = true;
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "Enter a list, then pick.";
  function randInt(max) {
    if (window.crypto && window.crypto.getRandomValues) {
      var arr = new Uint32Array(1);
      var limit = Math.floor(4294967296 / max) * max;
      var x;
      do { window.crypto.getRandomValues(arr); x = arr[0]; } while (x >= limit);
      return x % max;
    }
    return Math.floor(Math.random() * max);
  }
  function getList() {
    var lines = input.value.split("\n").map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 0; });
    if (dedupe.checked) lines = lines.filter(function (s, i, a) { return a.indexOf(s) === i; });
    return lines;
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = randInt(i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function pick() {
    try {
      var list = getList();
      if (!list.length) { out.textContent = "Enter at least one entry."; return; }
      var n = Math.floor(Number(nIn.value));
      if (!isFinite(n) || n < 1) throw new Error("Pick at least 1 winner.");
      if (n > list.length) throw new Error("You asked for " + n + " winners but there are only " + list.length + " entries.");
      var winners = shuffle(list).slice(0, n);
      out.textContent = "Winner" + (n === 1 ? "" : "s") + " (" + n + " of " + list.length + "):\n" +
        winners.map(function (w, i) { return (i + 1) + ". " + w; }).join("\n");
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  function doShuffle() {
    try {
      var list = getList();
      if (!list.length) { out.textContent = "Enter at least one entry."; return; }
      out.textContent = "Shuffled list:\n" + shuffle(list).map(function (w, i) { return (i + 1) + ". " + w; }).join("\n");
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  var pickBtn = document.createElement("button"); pickBtn.type = "button"; pickBtn.className = "btn"; pickBtn.textContent = "Pick winner(s)";
  pickBtn.addEventListener("click", pick);
  var shufBtn = document.createElement("button"); shufBtn.type = "button"; shufBtn.className = "btn"; shufBtn.textContent = "Shuffle list";
  shufBtn.style.marginLeft = "6px"; shufBtn.addEventListener("click", doShuffle);
  var copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "btn"; copyBtn.textContent = "Copy result";
  copyBtn.style.marginLeft = "6px";
  copyBtn.addEventListener("click", function () { if (TH.copyText) TH.copyText(out.textContent); });
  var note = document.createElement("div"); note.className = "notice";
  note.textContent = "Winners are drawn with crypto randomness (window.crypto.getRandomValues) when the browser provides it, otherwise Math.random; every entry has an equal chance and no entry can win twice in one draw.";
  var row = document.createElement("div"); row.className = "field-row";
  var l1 = document.createElement("label"); l1.textContent = "Number to pick"; row.appendChild(l1); row.appendChild(nIn);
  var l2 = document.createElement("label"); l2.appendChild(dedupe); l2.appendChild(document.createTextNode(" Remove duplicates")); row.appendChild(l2);
  box.appendChild(input); box.appendChild(row); box.appendChild(pickBtn); box.appendChild(shufBtn); box.appendChild(copyBtn);
  box.appendChild(note); box.appendChild(out);
  mount.appendChild(box);
}
