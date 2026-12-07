// Caption Formatter — custom tool for jellykit-clone.
// Formats a caption so line breaks survive pasting and hashtags sit at the end.
function run(mount) {
  mount.innerHTML = "";
  var label = document.createElement("label");
  label.textContent = "Caption";
  var input = document.createElement("textarea");
  input.rows = 8;
  input.placeholder = "Write your caption here...";
  input.style.cssText = "display:block;width:100%;box-sizing:border-box";
  var output = document.createElement("textarea");
  output.rows = 8;
  output.readOnly = true;
  output.placeholder = "Formatted caption appears here";
  output.style.cssText = "display:block;width:100%;box-sizing:border-box";
  var copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.textContent = "Copy formatted caption";
  function format() {
    var lines = input.value.split("\n");
    var tags = [];
    var body = [];
    lines.forEach(function (line) {
      var trimmed = line.trim();
      if (/^#[\p{L}\p{N}_]+$/u.test(trimmed)) { tags.push(trimmed); return; }
      body.push(trimmed);
    });
    var text = body.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    if (tags.length) text += (text ? "\n\n" : "") + tags.join(" ");
    output.value = text;
  }
  input.addEventListener("input", format);
  copyBtn.addEventListener("click", function () {
    output.select();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(output.value);
    } else { document.execCommand("copy"); }
  });
  mount.append(label, input, output, copyBtn);
}
