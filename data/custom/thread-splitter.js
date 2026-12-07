// Thread Splitter — custom tool for jellykit-clone.
// Splits long text into numbered posts at word boundaries under a length limit.
function run(mount) {
  mount.innerHTML = "";
  var label = document.createElement("label");
  label.textContent = "Long text";
  var input = document.createElement("textarea");
  input.rows = 8;
  input.placeholder = "Paste the text to split into a thread...";
  input.style.cssText = "display:block;width:100%;box-sizing:border-box";
  var limitLabel = document.createElement("label");
  limitLabel.textContent = "Max characters per post";
  var limit = document.createElement("input");
  limit.type = "number";
  limit.value = "280";
  limit.min = "50";
  limit.max = "1000";
  var output = document.createElement("textarea");
  output.rows = 8;
  output.readOnly = true;
  output.placeholder = "Numbered posts appear here";
  output.style.cssText = "display:block;width:100%;box-sizing:border-box";
  var copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.textContent = "Copy thread";
  function split() {
    var max = parseInt(limit.value, 10) || 280;
    var words = input.value.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
    var chunks = [];
    var current = "";
    words.forEach(function (word) {
      if (!current) { current = word; return; }
      if (current.length + 1 + word.length <= max) { current += " " + word; }
      else { chunks.push(current); current = word; }
    });
    if (current) chunks.push(current);
    var total = chunks.length;
    output.value = chunks.map(function (chunk, i) {
      return (i + 1) + "/" + total + " " + chunk;
    }).join("\n\n");
  }
  input.addEventListener("input", split);
  limit.addEventListener("input", split);
  copyBtn.addEventListener("click", function () {
    output.select();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(output.value);
    } else { document.execCommand("copy"); }
  });
  mount.append(label, input, limitLabel, limit, output, copyBtn);
}
