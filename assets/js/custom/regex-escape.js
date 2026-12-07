// Regex Escape — escape special characters so text matches literally.
function run(mount) {
  mount.innerHTML = "";
  var input = document.createElement("textarea");
  input.rows = 4;
  input.placeholder = "Type or paste text to escape";
  input.style.width = "100%";
  var out = document.createElement("textarea");
  out.rows = 4;
  out.readOnly = true;
  out.placeholder = "Escaped text appears here";
  out.style.width = "100%";
  input.addEventListener("input", function () {
    out.value = input.value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });
  mount.appendChild(input);
  mount.appendChild(out);
}
