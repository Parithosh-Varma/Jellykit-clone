// Line Break Formatter — custom tool for jellykit-clone.
// Inserts an invisible braille-blank character on empty lines so Instagram
// and LinkedIn keep the blank lines when the text is pasted.
function run(mount) {
  mount.innerHTML = "";
  var label = document.createElement("label");
  label.textContent = "Text";
  var input = document.createElement("textarea");
  input.rows = 8;
  input.placeholder = "Paste your post here...";
  input.style.cssText = "display:block;width:100%;box-sizing:border-box";
  var output = document.createElement("textarea");
  output.rows = 8;
  output.readOnly = true;
  output.placeholder = "Pasting-safe text appears here";
  output.style.cssText = "display:block;width:100%;box-sizing:border-box";
  var copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.textContent = "Copy formatted text";
  function format() {
    output.value = input.value.split("\n").map(function (line) {
      return line.trim() === "" ? "⠀" : line;
    }).join("\n");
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
