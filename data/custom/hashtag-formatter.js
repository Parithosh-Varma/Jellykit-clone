// Hashtag Formatter — custom tool for jellykit-clone.
// Turns words into unique #CamelCase hashtags.
function run(mount) {
  mount.innerHTML = "";
  var label = document.createElement("label");
  label.textContent = "Words (separated by spaces, commas or new lines)";
  var input = document.createElement("textarea");
  input.rows = 5;
  input.placeholder = "travel photography sunset";
  input.style.cssText = "display:block;width:100%;box-sizing:border-box";
  var output = document.createElement("textarea");
  output.rows = 5;
  output.readOnly = true;
  output.placeholder = "#Travel #Photography #Sunset";
  output.style.cssText = "display:block;width:100%;box-sizing:border-box";
  var copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.textContent = "Copy hashtags";
  function format() {
    var seen = {};
    var tags = [];
    input.value.replace(/#/g, " ").split(/[\s,]+/).forEach(function (word) {
      var clean = word.replace(/[^A-Za-z0-9]/g, "");
      if (!clean) return;
      var camel = clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
      var key = camel.toLowerCase();
      if (!seen[key]) { seen[key] = true; tags.push("#" + camel); }
    });
    output.value = tags.join(" ");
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
