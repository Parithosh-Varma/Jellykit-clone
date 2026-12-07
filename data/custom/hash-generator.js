// Hash Generator — custom tool for jellykit-clone.
// Computes SHA-1, SHA-256, SHA-384, SHA-512 and HMAC digests for text
// using the browser's Web Crypto API (crypto.subtle).
function run(mount) {
  mount.innerHTML = "";
  var label = document.createElement("label");
  label.textContent = "Text to hash";
  var input = document.createElement("textarea");
  input.rows = 4;
  input.placeholder = "Type or paste text here...";
  input.style.cssText = "display:block;width:100%;box-sizing:border-box";
  var keyLabel = document.createElement("label");
  keyLabel.textContent = "HMAC key (optional)";
  var keyInput = document.createElement("input");
  keyInput.type = "text";
  keyInput.placeholder = "Leave empty for plain hashes";
  keyInput.style.cssText = "display:block;width:100%;box-sizing:border-box";
  var output = document.createElement("pre");
  output.textContent = "Hashes will appear here.";
  output.style.cssText = "white-space:pre-wrap;word-break:break-all";
  function hex(buf) {
    return Array.from(new Uint8Array(buf)).map(function (b) {
      return b.toString(16).padStart(2, "0");
    }).join("");
  }
  async function compute() {
    var text = input.value;
    if (!text) { output.textContent = "Hashes will appear here."; return; }
    if (!window.crypto || !crypto.subtle) {
      output.textContent = "Web Crypto is not available in this browser.";
      return;
    }
    var data = new TextEncoder().encode(text);
    var lines = [];
    var algos = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"];
    for (var i = 0; i < algos.length; i++) {
      var digest = await crypto.subtle.digest(algos[i], data);
      lines.push(algos[i] + ": " + hex(digest));
    }
    var key = keyInput.value;
    if (key) {
      var cryptoKey = await crypto.subtle.importKey(
        "raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      var sig = await crypto.subtle.sign("HMAC", cryptoKey, data);
      lines.push("HMAC-SHA256: " + hex(sig));
    }
    output.textContent = lines.join("\n\n");
  }
  input.addEventListener("input", compute);
  keyInput.addEventListener("input", compute);
  mount.append(label, input, keyLabel, keyInput, output);
}
