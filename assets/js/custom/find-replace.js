// Find & Replace: plain or regex search and replace.
function run(mount) {
  mount.innerHTML = "";
  var input = document.createElement("textarea");
  input.placeholder = "Text to search in..."; input.rows = 6; input.style.width = "100%";
  var find = document.createElement("input"); find.placeholder = "Find"; find.style.width = "48%";
  var repl = document.createElement("input"); repl.placeholder = "Replace with"; repl.style.width = "48%";
  var regex = document.createElement("input"); regex.type = "checkbox";
  var rl = document.createElement("label"); rl.appendChild(regex); rl.appendChild(document.createTextNode(" Regular expression"));
  var btn = document.createElement("button"); btn.textContent = "Replace all";
  var out = document.createElement("textarea"); out.rows = 6; out.style.width = "100%"; out.readOnly = true;
  var msg = document.createElement("p");
  btn.onclick = function(){
    try {
      var count = 0;
      if (regex.checked) {
        var re = new RegExp(find.value, "g");
        out.value = input.value.replace(re, function(){ count++; return repl.value; });
      } else {
        out.value = input.value.split(find.value).join(repl.value);
        count = find.value ? input.value.split(find.value).length - 1 : 0;
      }
      msg.textContent = count + " replacement(s) made.";
    } catch (err) { msg.textContent = "Invalid regular expression: " + err.message; }
  };
  mount.append(input, find, repl, rl, btn, out, msg);
}
