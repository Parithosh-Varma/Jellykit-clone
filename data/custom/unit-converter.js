// Unit Converter — multi-category converter in one page. Linear units use
// a factor to the category base unit; temperature uses formulas.
function run(mount) {
  var TH = window.ToolHive || {};
  mount.innerHTML = "";
  var box = document.createElement("div"); box.className = "tool-box";
  var CATS = {
    Length: { base: "m", units: { "Millimetre (mm)": 0.001, "Centimetre (cm)": 0.01, "Metre (m)": 1, "Kilometre (km)": 1000, "Inch (in)": 0.0254, "Foot (ft)": 0.3048, "Yard (yd)": 0.9144, "Mile (mi)": 1609.344, "Nautical mile": 1852 } },
    Mass: { base: "kg", units: { "Milligram (mg)": 0.000001, "Gram (g)": 0.001, "Kilogram (kg)": 1, "Tonne (t)": 1000, "Ounce (oz)": 0.028349523125, "Pound (lb)": 0.45359237, "Stone (st)": 6.35029318 } },
    Temperature: { base: "C", units: { "Celsius (\u00b0C)": "C", "Fahrenheit (\u00b0F)": "F", "Kelvin (K)": "K" } },
    Data: { base: "B", units: { "Byte (B)": 1, "Kilobyte (KB)": 1024, "Megabyte (MB)": 1048576, "Gigabyte (GB)": 1073741824, "Terabyte (TB)": 1099511627776, "Kilobit (Kb)": 128, "Megabit (Mb)": 131072, "Bit (bit)": 0.125 } },
    Speed: { base: "m/s", units: { "Metres/second (m/s)": 1, "Kilometres/hour (km/h)": 1 / 3.6, "Miles/hour (mph)": 0.44704, "Knot (kn)": 0.514444, "Feet/second (ft/s)": 0.3048 } },
    Area: { base: "m\u00b2", units: { "Square millimetre (mm\u00b2)": 0.000001, "Square centimetre (cm\u00b2)": 0.0001, "Square metre (m\u00b2)": 1, "Hectare (ha)": 10000, "Square kilometre (km\u00b2)": 1000000, "Square inch (in\u00b2)": 0.00064516, "Square foot (ft\u00b2)": 0.09290304, "Acre": 4046.8564224 } },
    Volume: { base: "L", units: { "Millilitre (mL)": 0.001, "Litre (L)": 1, "Cubic metre (m\u00b3)": 1000, "Cubic centimetre (cm\u00b3)": 0.001, "Teaspoon (tsp, US)": 0.00492892159375, "Tablespoon (tbsp, US)": 0.01478676478125, "Fluid ounce (fl oz, US)": 0.0295735295625, "Cup (US)": 0.2365882365, "Pint (US)": 0.473176473, "Gallon (US)": 3.785411784, "Gallon (UK)": 4.54609 } },
    Time: { base: "s", units: { "Millisecond (ms)": 0.001, "Second (s)": 1, "Minute (min)": 60, "Hour (h)": 3600, "Day": 86400, "Week": 604800, "Month (30 days)": 2592000, "Year (365 days)": 31536000 } }
  };
  var catSel = document.createElement("select");
  Object.keys(CATS).forEach(function (c) { var o = document.createElement("option"); o.value = c; o.textContent = c; catSel.appendChild(o); });
  var fromSel = document.createElement("select"), toSel = document.createElement("select");
  var valIn = document.createElement("input"); valIn.type = "number"; valIn.value = "1"; valIn.step = "any";
  var out = document.createElement("div"); out.className = "output-box"; out.textContent = "Result will appear here.";
  function fillUnits() {
    var units = Object.keys(CATS[catSel.value].units);
    [fromSel, toSel].forEach(function (sel) {
      sel.innerHTML = "";
      units.forEach(function (u) { var o = document.createElement("option"); o.value = u; o.textContent = u; sel.appendChild(o); });
    });
    toSel.selectedIndex = units.length > 1 ? 1 : 0;
  }
  function toC(v, u) { if (u === "C") return v; if (u === "F") return (v - 32) * 5 / 9; return v - 273.15; }
  function fromC(v, u) { if (u === "C") return v; if (u === "F") return v * 9 / 5 + 32; return v + 273.15; }
  function convert() {
    try {
      var v = parseFloat(valIn.value);
      if (isNaN(v)) { out.textContent = "Enter a number to convert."; return; }
      var cat = CATS[catSel.value], f = cat.units[fromSel.value], t = cat.units[toSel.value], r;
      if (catSel.value === "Temperature") {
        r = fromC(toC(v, f), t);
        if (t === "K" && r < 0) throw new Error("That temperature is below absolute zero.");
      } else r = v * f / t;
      var s = Math.round(r * 1e10) / 1e10;
      out.textContent = v + " " + fromSel.value + " = " + s + " " + toSel.value;
    } catch (e) { if (TH.showError) TH.showError(box, e.message); else out.textContent = "Error: " + e.message; }
  }
  fillUnits();
  catSel.addEventListener("change", function () { fillUnits(); convert(); });
  [fromSel, toSel].forEach(function (s) { s.addEventListener("change", convert); });
  valIn.addEventListener("input", convert);
  var swap = document.createElement("button"); swap.type = "button"; swap.className = "btn"; swap.textContent = "\u21c4 Swap";
  swap.addEventListener("click", function () { var i = fromSel.selectedIndex; fromSel.selectedIndex = toSel.selectedIndex; toSel.selectedIndex = i; convert(); });
  var copyBtn = document.createElement("button"); copyBtn.type = "button"; copyBtn.className = "btn"; copyBtn.textContent = "Copy result";
  copyBtn.style.marginLeft = "6px";
  copyBtn.addEventListener("click", function () { if (TH.copyText) TH.copyText(out.textContent); });
  function row(label, el) { var d = document.createElement("div"); d.className = "field-row"; var l = document.createElement("label"); l.textContent = label; d.appendChild(l); d.appendChild(el); box.appendChild(d); }
  row("Category", catSel); row("Value", valIn); row("From", fromSel); row("To", toSel);
  box.appendChild(swap); box.appendChild(copyBtn); box.appendChild(out);
  convert();
  mount.appendChild(box);
}
