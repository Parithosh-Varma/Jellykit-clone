/* engines/dev.js — DEVELOPER / SECURITY engine group.
   Registers TH.Engines.generator, .converter, .calc, .timer, .qr,
   .docgen and .misc (developer/security ops only).
   Pure client-side. CDN libs are used only if present (qrcode-generator,
   JsBarcode, jsQR, tweetnacl) with a graceful notice otherwise. */
(function () {
  'use strict';
  var TH = window.ToolHive;
  TH.Engines = TH.Engines || {};

  /* ---------- shared helpers ---------- */
  function el(tag, cls, text) {
    var d = document.createElement(tag || 'div');
    if (cls) d.className = cls;
    if (text != null) d.textContent = text;
    return d;
  }
  function box(mountEl) { var b = el('div', 'tool-box'); mountEl.appendChild(b); return b; }
  function field(label, input) {
    var r = el('div', 'field-row');
    var l = el('label', '', label); r.appendChild(l); r.appendChild(input); return r;
  }
  function numIn(def, min, max, step) {
    var i = document.createElement('input'); i.type = 'number';
    if (def != null) i.value = def;
    if (min != null) i.min = min; if (max != null) i.max = max;
    i.step = step || 1; return i;
  }
  function txtIn(val, ph) {
    var i = document.createElement('input'); i.type = 'text';
    if (val != null) i.value = val; if (ph) i.placeholder = ph; return i;
  }
  function selIn(options, defVal) {
    var s = document.createElement('select');
    options.forEach(function (o) {
      var v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o;
      var op = document.createElement('option'); op.value = v; op.textContent = t; s.appendChild(op);
    });
    if (defVal != null) s.value = defVal; return s;
  }
  function chk(label, checked) {
    var r = el('label', 'check-row');
    var c = document.createElement('input'); c.type = 'checkbox'; c.checked = !!checked;
    r.appendChild(c); r.appendChild(document.createTextNode(' ' + label)); return { row: r, input: c };
  }
  function outBox(mountEl, label) {
    var b = box(mountEl);
    if (label) b.appendChild(el('div', 'small muted', label));
    var o = el('div', 'output-box mono'); o.style.whiteSpace = 'pre-wrap'; o.style.wordBreak = 'break-word';
    b.appendChild(o); return o;
  }
  function btnRow(parent) { var r = el('div', 'btn-row'); parent.appendChild(r); return r; }
  function btn(parent, label, fn, secondary) {
    var b = document.createElement('button'); b.type = 'button';
    b.className = 'btn' + (secondary ? ' secondary' : ''); b.textContent = label;
    b.addEventListener('click', fn); parent.appendChild(b); return b;
  }
  function saveButtons(parent, getText, filename, mime) {
    btn(parent, 'Copy', function () { var t = getText(); if (t) TH.copyText(t); });
    btn(parent, 'Download', function () { var t = getText(); if (t) TH.downloadText(t, filename, mime); }, true);
  }
  function randBytes(n) {
    var a = new Uint8Array(n);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
    return a;
  }
  function randInt(min, max) { // inclusive, crypto-backed
    var range = max - min + 1;
    if (range <= 0) return min;
    var b = randBytes(4); var v = (b[0] * 16777216 + b[1] * 65536 + b[2] * 256 + b[3]) / 4294967296;
    return min + Math.floor(v * range);
  }
  function pick(arr) { return arr[randInt(0, arr.length - 1)]; }
  function esc(s) { return TH.escapeHtml(String(s == null ? '' : s)); }
  function b64encodeBytes(bytes) {
    var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function b64url(bytes) { return b64encodeBytes(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64urlDecode(str) {
    var s = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s); var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function utf8ToBytes(s) { return new TextEncoder().encode(s); }
  function bytesToUtf8(b) { return new TextDecoder().decode(b); }
  function hexOf(bytes) { return Array.prototype.map.call(bytes, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function slugify(s) {
    return String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'item';
  }

  /* ---------- word / name / lorem data ---------- */
  var WORDS = ('apple river stone cloud brave quiet happy golden silver meadow harbor lantern forest ocean desert mountain valley bridge candle garden harbor whisper thunder gentle honest clever patient simple humble eager curious joyful peaceful loyal honest silver copper amber coral velvet marble granite quartz crystal diamond ruby pearl topaz onyx jade ivory ebony maple oak pine cedar birch willow alder ash elm poplar spruce fir cypress juniper laurel myrtle olive fig plum peach cherry lemon lime mango papaya banana grape melon berry peach plum apricot almond walnut cashew pecan hazel chestnut acorn seed leaf root stem bloom petal pollen nectar honey sugar spice pepper salt basil thyme sage mint rosemary lavender lilac rose tulip daisy iris orchid lotus lily aster violet jasmine garden meadow prairie savanna tundra canyon cliff gorge reef lagoon bayou marsh swamp pond lake stream creek brook spring well fountain tower castle palace temple shrine chapel abbey monastery fortress citadel bastion rampart gatehouse courtyard plaza market bazaar harbor dock pier quay wharf lighthouse beacon signal tower beacon flame ember spark blaze inferno frost glacier snow rain storm thunder lightning breeze gale tempest cyclone monsoon drizzle mist fog dew frost hail sleet snowflake raindrop droplet ripple wave tide surf current eddy whirlpool vortex cascade waterfall rapids stream river delta estuary ocean sea coast shore beach dune cliff bluff mesa plateau valley canyon ridge peak summit slope trail path road lane street avenue boulevard highway bridge tunnel ferry train wagon carriage coach chariot saddle bridle harness stirrup spur rein bit yoke plow scythe sickle hammer anvil forge tongs chisel saw plane drill lathe mill wheel axle gear lever pulley rope chain cable anchor sail mast rudder keel hull deck cabin bunk berth galley pantry cellar attic basement stair ladder ramp porch patio balcony terrace veranda gazebo pavilion arbor trellis fence hedge wall gate door window shutter curtain carpet rug mat towel sheet blanket pillow cushion quilt mattress frame mirror lamp candle torch lantern beacon prism lens glass mirror crystal prism gem jewel crown scepter throne orb scepter scroll tablet codex tome folio ledger journal diary letter parcel packet bundle satchel pouch pocket wallet purse coin token medal badge ribbon banner flag pennant emblem crest shield sword dagger spear arrow bow quiver target shield armor helmet gauntlet greave cuirass tunic robe cloak cape hood scarf glove mitten boot sandal slipper shoe sock stocking belt buckle button zipper pocket collar cuff sleeve hem seam stitch thread needle pin button bead sequin lace ribbon fringe tassel fringe veil mask veil cloak hood cape shawl stole wrap scarf bandana turban crown tiara diadem coronet scepter orb throne dais altar shrine relic icon idol statue bust figure doll puppet marionette toy kite balloon bubble soap foam frost ice snow sleet hail rain mist fog cloud storm thunder lightning rainbow aurora eclipse comet meteor asteroid planet star galaxy nebula cosmos universe orbit lunar solar stellar cosmic astral lunar solar eclipse solstice equinox season spring summer autumn winter dawn dusk noon midnight morning evening twilight sunrise sunset moonlight starlight daylight candlelight firelight torchlight lamplight moonbeam sunbeam ray beam glow gleam glimmer shimmer sparkle twinkle flicker flare flash blaze glow ember ash smoke soot cinder coal charcoal flame fire blaze inferno bonfire campfire hearth stove oven kiln furnace forge smelter foundry mine quarry pit shaft tunnel cave cavern grotto hollow den burrow nest hive colony swarm flock herd pack pride troop band clan tribe nation empire kingdom realm domain territory province region district county parish borough village town city metropolis capital harbor port dock pier quay wharf jetty breakwater seawall lighthouse beacon buoy anchor chain cable rope cord twine thread yarn wool cotton silk linen canvas leather suede velvet satin chiffon denim flannel tweed plaid check stripe polka paisley floral geometric abstract modern classic vintage antique rustic elegant graceful charming lovely pretty beautiful handsome stunning gorgeous radiant brilliant vivid bright vivid bold vivid soft muted pastel neon vivid warm cool calm serene tranquil peaceful quiet silent still calm gentle mild tender soft kind warm friendly amiable cordial gracious polite courteous humble modest shy bold brave daring fearless valiant heroic noble gallant chivalrous loyal faithful true honest sincere candid frank open direct plain simple clear lucid vivid sharp keen acute subtle delicate fine precise exact accurate correct true right just fair honest loyal true brave bold daring fearless valiant heroic noble gallant chivalrous loyal faithful true honest sincere candid frank open direct plain simple clear lucid vivid sharp keen acute subtle delicate fine precise exact accurate correct true right just fair honest loyal').split(' ');
  var FIRST = ['Aarav', 'Vivaan', 'Aditya', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan', 'Rohan', 'Kabir', 'Ananya', 'Diya', 'Aadhya', 'Myra', 'Sara', 'Ira', 'Priya', 'Anika', 'Navya', 'James', 'Mary', 'John', 'Patricia', 'Robert', 'Jennifer', 'Michael', 'Linda', 'William', 'Elizabeth', 'David', 'Barbara', 'Richard', 'Susan', 'Joseph', 'Jessica', 'Thomas', 'Sarah', 'Charles', 'Karen', 'Emma', 'Liam', 'Olivia', 'Noah', 'Ava', 'Ethan', 'Sophia', 'Mason', 'Isabella', 'Lucas', 'Mia', 'Alex', 'Sam', 'Jordan', 'Taylor', 'Casey', 'Riley', 'Jamie', 'Robin', 'Avery', 'Quinn'];
  var LAST = ['Sharma', 'Verma', 'Patel', 'Iyer', 'Reddy', 'Gupta', 'Mehta', 'Nair', 'Khan', 'Singh', 'Das', 'Ghosh', 'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson', 'Thomas', 'Taylor', 'Moore', 'Jackson', 'Martin', 'Lee', 'Perez', 'Thompson', 'White', 'Harris', 'Sanchez', 'Clark', 'Ramirez', 'Lewis', 'Robinson', 'Walker', 'Young', 'Allen', 'King', 'Wright', 'Scott', 'Torres', 'Nguyen'];
  var LOREM = [
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.',
    'Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium, totam rem aperiam, eaque ipsa quae ab illo inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo. Nemo enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit, sed quia consequuntur magni dolores eos qui ratione voluptatem sequi nesciunt.',
    'Neque porro quisquam est, qui dolorem ipsum quia dolor sit amet, consectetur, adipisci velit, sed quia non numquam eius modi tempora incidunt ut labore et dolore magnam aliquam quaerat voluptatem. Ut enim ad minima veniam, quis nostrum exercitationem ullam corporis suscipit laboriosam, nisi ut aliquid ex ea commodi consequatur.',
    'At vero eos et accusamus et iusto odio dignissimos ducimus qui blanditiis praesentium voluptatum deleniti atque corrupti quos dolores et quas molestias excepturi sint occaecati cupiditate non provident, similique sunt in culpa qui officia deserunt mollitia animi, id est laborum et dolorum fuga. Et harum quidem rerum facilis est et expedita distinctio.',
    'Nam libero tempore, cum soluta nobis est eligendi optio cumque nihil impedit quo minus id quod maxime placeat facere possimus, omnis voluptas assumenda est, omnis dolor repellendus. Temporibus autem quibusdam et aut officiis debitis aut rerum necessitatibus saepe eveniet ut et voluptates repudiandae sint et molestiae non recusandae.'
  ];
  var GITIGNORE = {
    'Node': 'node_modules/\nnpm-debug.log*\nyarn-debug.log*\nyarn-error.log*\n.env\n.env.local\ndist/\nbuild/\ncoverage/\n',
    'Python': '__pycache__/\n*.py[cod]\n*$py.class\n.venv/\nvenv/\n.env\n*.egg-info/\ndist/\nbuild/\n.pytest_cache/\n',
    'Go': 'bin/\n*.exe\n*.test\n/vendor/\n',
    'Rust': '/target\n**/*.rs.bk\nCargo.lock\n',
    'Next.js': '.next/\nout/\nnode_modules/\n.env*.local\n',
    'IDEs': '.idea/\n.vscode/\n*.swp\n*.swo\n.DS_Store\n',
    'OSes': '.DS_Store\nThumbs.db\nDesktop.ini\n'
  };
  var MOCK_FIRST = FIRST, MOCK_LAST = LAST;
  var MOCK_DOMAINS = ['example.com', 'mail.com', 'test.org', 'demo.dev', 'sample.io'];
  var MOCK_PRODUCTS = ['Wireless Mouse', 'Mechanical Keyboard', 'USB-C Hub', 'Laptop Stand', 'Monitor 27"', 'Webcam HD', 'Desk Lamp', 'Notebook A5', 'Backpack', 'Water Bottle'];
  var MOCK_CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Pune', 'Chennai', 'Hyderabad', 'London', 'New York', 'Berlin', 'Tokyo'];

  /* ================= GENERATOR ================= */
  TH.Engines.generator = {
    mount: function (mountEl, tool, params) {
      params = params || {}; var kind = params.kind || 'password';
      var wrap = box(mountEl);
      var out = outBox(mountEl, 'Output');
      var cur = '';
      function setOut(t) { cur = t; out.textContent = t; }
      var br = btnRow(wrap);
      saveButtons(br, function () { return cur; }, (tool && tool.slug ? tool.slug : 'generated') + '.txt', 'text/plain;charset=utf-8');

      function passwordGen() {
        var len = numIn(params.length || 16, 4, 128);
        var up = chk('Uppercase (A-Z)', params.upper !== false);
        var lo = chk('Lowercase (a-z)', params.lower !== false);
        var dg = chk('Digits (0-9)', params.digits !== false);
        var sy = chk('Symbols (!@#$…)', params.symbols !== false);
        wrap.appendChild(field('Length', len));
        [up, lo, dg, sy].forEach(function (c) { wrap.appendChild(c.row); });
        var meter = el('div', 'small muted', ''); wrap.appendChild(meter);
        function gen() {
          var pool = '';
          if (up.input.checked) pool += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
          if (lo.input.checked) pool += 'abcdefghijklmnopqrstuvwxyz';
          if (dg.input.checked) pool += '0123456789';
          if (sy.input.checked) pool += '!@#$%^&*()-_=+[]{};:,.<>?/~';
          if (!pool) { TH.showError(mountEl, 'Pick at least one character set.'); return; }
          var n = Math.max(4, Math.min(128, parseInt(len.value, 10) || 16));
          var s = ''; var b = randBytes(n * 2);
          for (var i = 0; i < n; i++) s += pool[b[i] % pool.length];
          // guarantee one char from each chosen set
          var sets = [];
          if (up.input.checked) sets.push('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
          if (lo.input.checked) sets.push('abcdefghijklmnopqrstuvwxyz');
          if (dg.input.checked) sets.push('0123456789');
          if (sy.input.checked) sets.push('!@#$%^&*');
          sets.forEach(function (st, idx) { if (idx < s.length) s = s.slice(0, idx) + st[randInt(0, st.length - 1)] + s.slice(idx + 1); });
          setOut(s);
          var ent = (n * Math.log2(pool.length)).toFixed(1);
          var strength = ent < 40 ? 'Weak' : ent < 60 ? 'Fair' : ent < 80 ? 'Strong' : 'Very strong';
          meter.textContent = 'Entropy ≈ ' + ent + ' bits — ' + strength + ' (pool ' + pool.length + ' chars, crypto.getRandomValues)';
        }
        btn(br, 'Generate password', gen); gen();
      }
      function passphraseGen() {
        var n = selIn([['4', '4 words'], ['5', '5 words'], ['6', '6 words']], '4');
        var sep = selIn([['-', 'hyphen -'], [' ', 'space'], ['.', 'dot .'], ['', 'no separator']], '-');
        var cap = chk('Capitalise words', false);
        wrap.appendChild(field('Words', n)); wrap.appendChild(field('Separator', sep)); wrap.appendChild(cap.row);
        function gen() {
          var words = []; var count = parseInt(n.value, 10);
          for (var i = 0; i < count; i++) { var w = pick(WORDS); if (cap.input.checked) w = w.charAt(0).toUpperCase() + w.slice(1); words.push(w); }
          setOut(words.join(sep.value));
        }
        btn(br, 'Generate passphrase', gen); gen();
      }
      function uuidGen() {
        var ver = selIn([['v4', 'UUID v4 (random)'], ['v7', 'UUID v7 (timestamp-based)']], params.version === 'v7' ? 'v7' : 'v4');
        var count = numIn(1, 1, 20);
        wrap.appendChild(field('Version', ver)); wrap.appendChild(field('How many', count));
        function uuidv4() {
          var b = randBytes(16); b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
          var h = hexOf(b);
          return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
        }
        function uuidv7() {
          var ms = Date.now(); var b = randBytes(10);
          var hi = Math.floor(ms / 4294967296), lo = ms >>> 0;
          var h = ('00000000' + hi.toString(16)).slice(-8) + ('00000000' + lo.toString(16)).slice(-8);
          var rest = hexOf(b);
          return h.slice(0, 8) + '-' + h.slice(8, 12) + '-7' + rest.slice(0, 3) + '-' + '8' + rest.slice(4, 7) + '-' + rest.slice(7);
        }
        function gen() {
          var arr = []; var c = Math.max(1, Math.min(20, parseInt(count.value, 10) || 1));
          for (var i = 0; i < c; i++) arr.push(ver.value === 'v7' ? uuidv7() : uuidv4());
          setOut(arr.join('\n'));
        }
        btn(br, 'Generate UUID', gen); gen();
      }
      function nanoidGen() {
        var len = numIn(21, 1, 128);
        var alpha = txtIn('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-', 'Alphabet');
        wrap.appendChild(field('Length', len)); wrap.appendChild(field('Alphabet', alpha));
        function gen() {
          var a = alpha.value || 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
          var n = Math.max(1, Math.min(128, parseInt(len.value, 10) || 21));
          var s = ''; var b = randBytes(n * 2);
          for (var i = 0; i < n; i++) s += a[b[i] % a.length];
          setOut(s);
        }
        btn(br, 'Generate Nano ID', gen); gen();
      }
      function simpleRandom(label, genFn, lenDef) {
        var len = numIn(lenDef || 16, 1, 256);
        wrap.appendChild(field('Length', len));
        function gen() { setOut(genFn(Math.max(1, Math.min(256, parseInt(len.value, 10) || lenDef)))); }
        btn(br, 'Generate ' + label, gen); gen();
      }
      function colorGen() {
        var sw = el('div', ''); sw.style.cssText = 'height:90px;border-radius:8px;border:1px solid var(--hatch-widget-border,#ccc);margin:8px 0;';
        wrap.appendChild(sw);
        var fmt = selIn([['hex', 'HEX'], ['rgb', 'RGB'], ['hsl', 'HSL']], 'hex');
        wrap.appendChild(field('Format', fmt));
        function gen() {
          var r = randInt(0, 255), g = randInt(0, 255), b = randInt(0, 255);
          var hex = '#' + [r, g, b].map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
          sw.style.background = hex;
          if (fmt.value === 'rgb') setOut('rgb(' + r + ', ' + g + ', ' + b + ')');
          else if (fmt.value === 'hsl') {
            var mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2;
            var d = mx - mn, s2 = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
            var h2 = mx === r / 255 ? ((g - b) / 255 / d % 6) : mx === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4;
            setOut('hsl(' + Math.round(((h2 * 60) + 360) % 360) + ', ' + Math.round(s2 * 100) + '%, ' + Math.round(l * 100) + '%)  —  ' + hex);
          } else setOut(hex);
        }
        btn(br, 'Random colour', gen); gen();
      }
      function nameGen() {
        var count = numIn(5, 1, 50);
        wrap.appendChild(field('How many', count));
        function gen() {
          var arr = []; var c = Math.max(1, Math.min(50, parseInt(count.value, 10) || 5));
          for (var i = 0; i < c; i++) arr.push(pick(FIRST) + ' ' + pick(LAST));
          setOut(arr.join('\n'));
        }
        btn(br, 'Generate names', gen); gen();
      }
      function numberGen() {
        var min = numIn(params.min != null ? params.min : 1);
        var max = numIn(params.max != null ? params.max : 100);
        var count = numIn(1, 1, 100);
        var uniq = chk('Unique values', false), sorted = chk('Sorted', false);
        wrap.appendChild(field('Minimum', min)); wrap.appendChild(field('Maximum', max));
        wrap.appendChild(field('How many', count)); wrap.appendChild(uniq.row); wrap.appendChild(sorted.row);
        function gen() {
          var lo = parseInt(min.value, 10) || 0, hi = parseInt(max.value, 10) || 100;
          if (hi < lo) { var t = lo; lo = hi; hi = t; }
          var c = Math.max(1, Math.min(100, parseInt(count.value, 10) || 1));
          var arr = [];
          if (uniq.input.checked && c <= hi - lo + 1) {
            var seen = {};
            while (arr.length < c) { var v = randInt(lo, hi); if (!seen[v]) { seen[v] = 1; arr.push(v); } }
          } else { for (var i = 0; i < c; i++) arr.push(randInt(lo, hi)); }
          if (sorted.input.checked) arr.sort(function (a, b) { return a - b; });
          setOut(arr.join('\n'));
        }
        btn(br, 'Generate numbers', gen); gen();
      }
      function loremGen() {
        var unit = selIn([['paragraphs', 'Paragraphs'], ['sentences', 'Sentences'], ['words', 'Words']], params.unit || 'paragraphs');
        var count = numIn(3, 1, 20);
        wrap.appendChild(field('Unit', unit)); wrap.appendChild(field('How many', count));
        function gen() {
          var c = Math.max(1, Math.min(20, parseInt(count.value, 10) || 3));
          var all = LOREM.join(' ');
          if (unit.value === 'paragraphs') { var ps = []; for (var i = 0; i < c; i++) ps.push(LOREM[i % LOREM.length]); setOut(ps.join('\n\n')); }
          else if (unit.value === 'sentences') {
            var sents = all.split(/(?<=[.!?])\s+/); var out2 = [];
            for (var j = 0; j < c; j++) out2.push(sents[j % sents.length]);
            setOut(out2.join(' '));
          } else { var words = all.split(/\s+/); setOut(words.slice(0, c * 10).join(' ')); }
        }
        btn(br, 'Generate lorem ipsum', gen); gen();
      }
      function diceGen() {
        var sides = selIn([['4', 'd4'], ['6', 'd6'], ['8', 'd8'], ['10', 'd10'], ['12', 'd12'], ['20', 'd20'], ['100', 'd100']], '20');
        var hist = el('div', 'output-box mono', 'Roll history will appear here.');
        wrap.appendChild(field('Die', sides)); wrap.appendChild(hist);
        var rolls = [];
        function roll() {
          var s = parseInt(sides.value, 10); var v = randInt(1, s);
          rolls.unshift('d' + s + ' → ' + v); rolls = rolls.slice(0, 20);
          hist.textContent = rolls.join('\n'); setOut(String(v));
        }
        btn(br, 'Roll', roll);
        btn(br, 'Coin flip', function () { var v = Math.random() < 0.5 ? 'Heads' : 'Tails'; rolls.unshift('coin → ' + v); rolls = rolls.slice(0, 20); hist.textContent = rolls.join('\n'); setOut(v); }, true);
      }
      function commitGen() {
        var type = selIn([['feat', 'feat — new feature'], ['fix', 'fix — bug fix'], ['docs', 'docs'], ['style', 'style'], ['refactor', 'refactor'], ['test', 'test'], ['chore', 'chore'], ['perf', 'perf'], ['ci', 'ci'], ['build', 'build'], ['revert', 'revert']], 'feat');
        var scope = txtIn('', 'scope (optional, e.g. auth)');
        var desc = txtIn('', 'short description, imperative mood');
        var breaking = chk('Breaking change (!)', false);
        var body = txtIn('', 'body (optional)');
        wrap.appendChild(field('Type', type)); wrap.appendChild(field('Scope', scope));
        wrap.appendChild(field('Description', desc)); wrap.appendChild(breaking.row); wrap.appendChild(field('Body', body));
        function gen() {
          var s = scope.value.trim();
          var msg = type.value + (s ? '(' + s + ')' : '') + (breaking.input.checked ? '!' : '') + ': ' + (desc.value.trim() || 'describe the change');
          if (body.value.trim()) msg += '\n\n' + body.value.trim();
          if (breaking.input.checked) msg += '\n\nBREAKING CHANGE: ' + (desc.value.trim() || 'see above');
          setOut(msg);
        }
        wrap.querySelectorAll('input,select').forEach(function (i) { i.addEventListener('input', gen); });
        btn(br, 'Build commit message', gen); gen();
      }
      function branchGen() {
        var type = selIn([['feature', 'feature/'], ['fix', 'fix/'], ['bugfix', 'bugfix/'], ['hotfix', 'hotfix/'], ['chore', 'chore/'], ['release', 'release/']], 'feature');
        var ticket = txtIn('', 'e.g. JIRA-123 or PROJ-42');
        var desc = txtIn('', 'short description, e.g. add user login');
        wrap.appendChild(field('Type', type)); wrap.appendChild(field('Ticket', ticket)); wrap.appendChild(field('Description', desc));
        function gen() {
          var parts = [type.value];
          if (ticket.value.trim()) parts.push(slugify(ticket.value));
          parts.push(slugify(desc.value) || 'change');
          setOut(parts.join('/'));
        }
        wrap.querySelectorAll('input,select').forEach(function (i) { i.addEventListener('input', gen); });
        btn(br, 'Build branch name', gen); gen();
      }
      function gitignoreGen() {
        var checks = Object.keys(GITIGNORE).map(function (k) { var c = chk(k, k === 'Node'); wrap.appendChild(c.row); return { k: k, c: c }; });
        function gen() {
          var parts = [];
          checks.forEach(function (x) { if (x.c.input.checked) parts.push('# ' + x.k + '\n' + GITIGNORE[x.k]); });
          setOut(parts.join('\n') || '# Select at least one template above.');
        }
        btn(br, 'Generate .gitignore', gen); gen();
      }
      function mockGen() {
        var mtype = selIn([['users', 'Users'], ['orders', 'Orders'], ['products', 'Products'], ['posts', 'Posts']], params.type || 'users');
        var count = numIn(5, 1, 100);
        var fmt = selIn([['json', 'JSON'], ['csv', 'CSV'], ['sql', 'SQL INSERT'], ['ts', 'TypeScript array']], params.type === 'csv' ? 'csv' : 'json');
        wrap.appendChild(field('Dataset', mtype)); wrap.appendChild(field('Rows', count)); wrap.appendChild(field('Format', fmt));
        function fakeUser(i) {
          var f = pick(MOCK_FIRST), l = pick(MOCK_LAST);
          return { id: i + 1, name: f + ' ' + l, email: (f + '.' + l).toLowerCase().replace(/[^a-z.]/g, '') + '@' + pick(MOCK_DOMAINS), age: randInt(18, 72), city: pick(MOCK_CITIES), active: Math.random() < 0.8 };
        }
        function fakeOrder(i) {
          return { id: 'ORD-' + (1000 + i), customer: pick(MOCK_FIRST) + ' ' + pick(MOCK_LAST), product: pick(MOCK_PRODUCTS), quantity: randInt(1, 5), price: (randInt(500, 9999) / 100).toFixed(2), status: pick(['pending', 'shipped', 'delivered', 'cancelled']) };
        }
        function fakeProduct(i) {
          return { id: i + 1, name: pick(MOCK_PRODUCTS), sku: 'SKU-' + randInt(10000, 99999), price: (randInt(999, 19999) / 100).toFixed(2), stock: randInt(0, 200) };
        }
        function fakePost(i) {
          return { id: i + 1, title: pick(['How to', 'Guide to', 'Tips for', 'Why', 'The future of']) + ' ' + pick(WORDS) + ' ' + pick(WORDS), author: pick(MOCK_FIRST) + ' ' + pick(MOCK_LAST), views: randInt(0, 50000) };
        }
        function gen() {
          var c = Math.max(1, Math.min(100, parseInt(count.value, 10) || 5));
          var rows = [];
          for (var i = 0; i < c; i++) rows.push(mtype.value === 'orders' ? fakeOrder(i) : mtype.value === 'products' ? fakeProduct(i) : mtype.value === 'posts' ? fakePost(i) : fakeUser(i));
          var f = fmt.value;
          if (f === 'csv') {
            var keys = Object.keys(rows[0]);
            setOut(keys.join(',') + '\n' + rows.map(function (r) { return keys.map(function (k) { var v = String(r[k]); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\n'));
          } else if (f === 'sql') {
            var tbl = mtype.value;
            setOut(rows.map(function (r) {
              var cols = Object.keys(r);
              var vals = cols.map(function (k) { var v = r[k]; return typeof v === 'string' ? "'" + v.replace(/'/g, "''") + "'" : v; });
              return 'INSERT INTO ' + tbl + ' (' + cols.join(', ') + ') VALUES (' + vals.join(', ') + ');';
            }).join('\n'));
          } else if (f === 'ts') {
            setOut('const ' + mtype.value + ' = ' + JSON.stringify(rows, null, 2) + ';');
          } else setOut(JSON.stringify(rows, null, 2));
        }
        btn(br, 'Generate mock data', gen); gen();
      }

      try {
        if (kind === 'password') passwordGen();
        else if (kind === 'passphrase') passphraseGen();
        else if (kind === 'uuid') uuidGen();
        else if (kind === 'nanoid') nanoidGen();
        else if (kind === 'random-string') simpleRandom('string', function (n) { var a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; var s = ''; var b = randBytes(n * 2); for (var i = 0; i < n; i++) s += a[b[i] % a.length]; return s; }, 16);
        else if (kind === 'random-hex') simpleRandom('hex', function (n) { return hexOf(randBytes(Math.ceil(n / 2))).slice(0, n); }, 32);
        else if (kind === 'random-base64') simpleRandom('Base64', function (n) { return b64encodeBytes(randBytes(n)); }, 32);
        else if (kind === 'pin') simpleRandom('PIN', function (n) { var s = ''; for (var i = 0; i < n; i++) s += String(randInt(0, 9)); return s; }, 6);
        else if (kind === 'secret-key') {
          var fmt2 = selIn([['hex', 'Hex (256-bit)'], ['base64', 'Base64'], ['base64url', 'Base64URL']], 'hex');
          wrap.appendChild(field('Encoding', fmt2));
          (function () {
            function gen() {
              var b = randBytes(32);
              setOut(fmt2.value === 'base64' ? b64encodeBytes(b) : fmt2.value === 'base64url' ? b64url(b) : hexOf(b));
            }
            btn(br, 'Generate secret key', gen); gen();
          })();
        }
        else if (kind === 'color') colorGen();
        else if (kind === 'name') nameGen();
        else if (kind === 'number') numberGen();
        else if (kind === 'lorem') loremGen();
        else if (kind === 'dice') diceGen();
        else if (kind === 'commit') commitGen();
        else if (kind === 'branch') branchGen();
        else if (kind === 'gitignore') gitignoreGen();
        else if (kind === 'mock') mockGen();
        else TH.showNotice(mountEl, 'Unknown generator kind: ' + kind);
      } catch (e) { TH.showError(mountEl, e.message); }
    }
  };

  /* ================= CONVERTER ================= */
  var UNIT_TABLES = {
    length: { base: 'm', units: { 'mm': 0.001, 'cm': 0.01, 'm': 1, 'km': 1000, 'in': 0.0254, 'ft': 0.3048, 'yd': 0.9144, 'mi': 1609.344, 'nmi': 1852 } },
    mass: { base: 'kg', units: { 'mg': 0.000001, 'g': 0.001, 'kg': 1, 't': 1000, 'oz': 0.028349523125, 'lb': 0.45359237, 'st': 6.35029318 } },
    speed: { base: 'm/s', units: { 'm/s': 1, 'km/h': 0.2777777778, 'mph': 0.44704, 'kn': 0.5144444444, 'ft/s': 0.3048 } },
    area: { base: 'm²', units: { 'mm²': 0.000001, 'cm²': 0.0001, 'm²': 1, 'ha': 10000, 'km²': 1000000, 'in²': 0.00064516, 'ft²': 0.09290304, 'yd²': 0.83612736, 'acre': 4046.8564224 } },
    volume: { base: 'L', units: { 'mL': 0.001, 'L': 1, 'm³': 1000, 'tsp': 0.00492892159375, 'tbsp': 0.01478676478125, 'fl oz': 0.0295735295625, 'cup': 0.2365882365, 'pt': 0.473176473, 'qt': 0.946352946, 'gal (US)': 3.785411784, 'gal (UK)': 4.54609 } },
    bytes: { base: 'B', units: { 'B': 1, 'KB': 1000, 'MB': 1000000, 'GB': 1000000000, 'TB': 1000000000000, 'KiB': 1024, 'MiB': 1048576, 'GiB': 1073741824, 'TiB': 1099511627776, 'bit': 0.125 } },
    time: { base: 's', units: { 'ms': 0.001, 's': 1, 'min': 60, 'h': 3600, 'day': 86400, 'week': 604800, 'month (30d)': 2592000, 'year (365d)': 31536000 } }
  };
  function numToWords(n) {
    if (n === 0) return 'zero';
    if (n < 0) return 'minus ' + numToWords(-n);
    if (!Number.isSafeInteger(n) || n > 999999999999999) return 'number too large (max 15 digits)';
    var ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    var tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    function under1000(x) {
      var s = '';
      if (x >= 100) { s += ones[Math.floor(x / 100)] + ' hundred'; x %= 100; if (x) s += ' '; }
      if (x >= 20) { s += tens[Math.floor(x / 10)]; if (x % 10) s += '-' + ones[x % 10]; }
      else if (x > 0) s += ones[x];
      return s;
    }
    var scales = ['', ' thousand', ' million', ' billion', ' trillion'];
    var parts = [], i = 0;
    while (n > 0) { var chunk = n % 1000; if (chunk) parts.unshift(under1000(chunk) + scales[i]); n = Math.floor(n / 1000); i++; }
    return parts.join(' ');
  }
  function wordsToNum(s) {
    var map = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, million: 1000000, billion: 1000000000, trillion: 1000000000000 };
    var toks = String(s).toLowerCase().replace(/-/g, ' ').replace(/,/g, '').split(/\s+/).filter(Boolean);
    var total = 0, cur = 0, neg = false;
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i];
      if (t === 'minus' || t === 'negative') { neg = true; continue; }
      if (t === 'and') continue;
      var v = map[t];
      if (v == null) return null;
      if (v === 100) cur = (cur || 1) * 100;
      else if (v >= 1000) { total += (cur || 1) * v; cur = 0; }
      else cur += v;
    }
    var r = total + cur; return neg ? -r : r;
  }

  TH.Engines.converter = {
    mount: function (mountEl, tool, params) {
      params = params || {}; var table = params.table || 'length';
      var wrap = box(mountEl);
      var out = outBox(mountEl, 'Result');
      var cur = '';
      function setOut(t) { cur = t; out.textContent = t; }
      var br = btnRow(wrap);
      saveButtons(br, function () { return cur; }, (tool && tool.slug ? tool.slug : 'conversion') + '.txt');

      function unitConverter(t) {
        var tbl = UNIT_TABLES[t];
        var names = Object.keys(tbl.units);
        var val = numIn(1); var from = selIn(names, names[2] || names[0]); var to = selIn(names, names[0]);
        wrap.appendChild(field('Value', val)); wrap.appendChild(field('From', from)); wrap.appendChild(field('To', to));
        var swapBtn = btn(br, 'Swap', function () { var a = from.value; from.value = to.value; to.value = a; conv(); }, true);
        function conv() {
          var v = parseFloat(val.value);
          if (isNaN(v)) { setOut('Enter a number.'); return; }
          var r = v * tbl.units[from.value] / tbl.units[to.value];
          setOut(v + ' ' + from.value + ' = ' + (Math.abs(r) >= 1e12 || (Math.abs(r) < 1e-6 && r !== 0) ? r.toExponential(6) : (+r.toPrecision(10)).toString()) + ' ' + to.value);
        }
        [val, from, to].forEach(function (i) { i.addEventListener('input', conv); });
        btn(br, 'Convert', conv); conv();
      }
      function tempConverter() {
        var val = numIn(20); var from = selIn([['C', 'Celsius (°C)'], ['F', 'Fahrenheit (°F)'], ['K', 'Kelvin (K)']], 'C');
        var to = selIn([['C', 'Celsius (°C)'], ['F', 'Fahrenheit (°F)'], ['K', 'Kelvin (K)']], 'F');
        wrap.appendChild(field('Value', val)); wrap.appendChild(field('From', from)); wrap.appendChild(field('To', to));
        function toC(v, u) { return u === 'C' ? v : u === 'F' ? (v - 32) * 5 / 9 : v - 273.15; }
        function fromC(v, u) { return u === 'C' ? v : u === 'F' ? v * 9 / 5 + 32 : v + 273.15; }
        function conv() {
          var v = parseFloat(val.value); if (isNaN(v)) { setOut('Enter a number.'); return; }
          var c = toC(v, from.value);
          if (to.value === 'K' && c + 273.15 < 0) { setOut('Below absolute zero — impossible.'); return; }
          setOut(v + ' °' + from.value + ' = ' + (+fromC(c, to.value).toFixed(4)) + ' °' + to.value + '\n' + c.toFixed(2) + ' °C  ·  ' + (c * 9 / 5 + 32).toFixed(2) + ' °F  ·  ' + (c + 273.15).toFixed(2) + ' K');
        }
        [val, from, to].forEach(function (i) { i.addEventListener('input', conv); });
        btn(br, 'Convert', conv); conv();
      }
      function baseConverter() {
        var val = txtIn('255', 'e.g. 255, ff, 1010');
        var from = numIn(10, 2, 36); var to = numIn(16, 2, 36);
        wrap.appendChild(field('Value', val)); wrap.appendChild(field('From base (2–36)', from)); wrap.appendChild(field('To base (2–36)', to));
        function conv() {
          var fb = Math.max(2, Math.min(36, parseInt(from.value, 10) || 10));
          var tb = Math.max(2, Math.min(36, parseInt(to.value, 10) || 16));
          var s = val.value.trim();
          try {
            var neg = s.charAt(0) === '-'; if (neg) s = s.slice(1);
            var digits = '0123456789abcdefghijklmnopqrstuvwxyz';
            var bi = BigInt(0);
            for (var i = 0; i < s.length; i++) {
              var d = digits.indexOf(s[i].toLowerCase());
              if (d < 0 || d >= fb) { setOut('Invalid digit "' + s[i] + '" for base ' + fb + '.'); return; }
              bi = bi * BigInt(fb) + BigInt(d);
            }
            if (neg) bi = -bi;
            var out2 = bi.toString(tb);
            setOut(s + ' (base ' + fb + ') = ' + out2 + ' (base ' + tb + ')\nDecimal: ' + bi.toString(10) + '  ·  Hex: 0x' + bi.toString(16) + '  ·  Binary: ' + bi.toString(2));
          } catch (e) { setOut('Could not convert: ' + e.message); }
        }
        [val, from, to].forEach(function (i) { i.addEventListener('input', conv); });
        btn(br, 'Convert', conv); conv();
      }
      function romanConverter() {
        var mode = selIn([['to', 'Number → Roman'], ['from', 'Roman → Number']], 'to');
        var val = txtIn('2026', 'e.g. 2026 or MMXXVI');
        wrap.appendChild(field('Direction', mode)); wrap.appendChild(field('Value', val));
        var table = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
        function conv() {
          if (mode.value === 'to') {
            var n = parseInt(val.value, 10);
            if (isNaN(n) || n < 1 || n > 3999) { setOut('Enter an integer from 1 to 3999.'); return; }
            var s = '', x = n;
            table.forEach(function (p) { while (x >= p[0]) { s += p[1]; x -= p[0]; } });
            setOut(n + ' = ' + s);
          } else {
            var r = val.value.trim().toUpperCase();
            if (!/^[MDCLXVI]+$/.test(r)) { setOut('Enter a valid Roman numeral (M D C L X V I).'); return; }
            var m = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
            var total = 0;
            for (var i = 0; i < r.length; i++) { var a = m[r[i]], b = m[r[i + 1]] || 0; total += a < b ? -a : a; }
            setOut(r + ' = ' + total);
          }
        }
        [mode, val].forEach(function (i) { i.addEventListener('input', conv); });
        btn(br, 'Convert', conv); conv();
      }
      function wordsConverter() {
        var mode = selIn([['to', 'Number → Words'], ['from', 'Words → Number']], 'to');
        var val = txtIn('1234', 'e.g. 1234 or one thousand two hundred thirty-four');
        wrap.appendChild(field('Direction', mode)); wrap.appendChild(field('Value', val));
        function conv() {
          if (mode.value === 'to') {
            var n = parseInt(val.value.replace(/,/g, ''), 10);
            if (isNaN(n)) { setOut('Enter an integer.'); return; }
            setOut(val.value + ' = ' + numToWords(n));
          } else {
            var r = wordsToNum(val.value);
            setOut(r == null ? 'Could not parse those words as a number.' : '"' + val.value + '" = ' + r);
          }
        }
        [mode, val].forEach(function (i) { i.addEventListener('input', conv); });
        btn(br, 'Convert', conv); conv();
      }
      function timestampConverter() {
        var val = txtIn(String(Math.floor(Date.now() / 1000)), 'Unix seconds, ms, or an ISO date');
        var nowBtn = btn(br, 'Use current time', function () { val.value = String(Math.floor(Date.now() / 1000)); conv(); }, true);
        wrap.appendChild(field('Unix / ISO / date', val));
        var live = el('div', 'small muted', 'Current Unix time: ' + Math.floor(Date.now() / 1000));
        wrap.appendChild(live);
        setInterval(function () { live.textContent = 'Current Unix time: ' + Math.floor(Date.now() / 1000) + '  ·  ' + new Date().toISOString(); }, 1000);
        function conv() {
          var s = val.value.trim(); var d = null;
          if (/^-?\d+$/.test(s)) { var n = parseInt(s, 10); d = new Date(Math.abs(n) < 1e12 ? n * 1000 : n); }
          else { var p = Date.parse(s); if (!isNaN(p)) d = new Date(p); }
          if (!d || isNaN(d.getTime())) { setOut('Could not parse that timestamp or date.'); return; }
          setOut('Unix (s): ' + Math.floor(d.getTime() / 1000) + '\nUnix (ms): ' + d.getTime() + '\nISO 8601: ' + d.toISOString() + '\nUTC: ' + d.toUTCString() + '\nLocal: ' + d.toString());
        }
        val.addEventListener('input', conv);
        btn(br, 'Convert', conv); conv();
      }
      function timezoneConverter() {
        var zones = ['UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney', 'Pacific/Auckland'];
        var dt = document.createElement('input'); dt.type = 'datetime-local';
        var now = new Date(); dt.value = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0') + 'T' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
        var from = selIn(zones.map(function (z) { return [z, z.replace('_', ' ')]; }), Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
        wrap.appendChild(field('Date & time', dt)); wrap.appendChild(field('In time zone', from));
        function conv() {
          var d = new Date(dt.value); if (isNaN(d.getTime())) { setOut('Pick a date and time.'); return; }
          var lines = zones.map(function (z) {
            try {
              return z + ': ' + new Intl.DateTimeFormat('en-GB', { timeZone: z, dateStyle: 'medium', timeStyle: 'short' }).format(d);
            } catch (e) { return z + ': (unsupported)'; }
          });
          setOut('That moment (' + from.value + ') across zones:\n' + lines.join('\n'));
        }
        [dt, from].forEach(function (i) { i.addEventListener('input', conv); });
        btn(br, 'Compare zones', conv); conv();
      }
      function gridCalc() {
        var base = numIn(8, 1, 64); var mult = numIn(1, 0.5, 100, 0.5);
        wrap.appendChild(field('Base grid (px)', base)); wrap.appendChild(field('Multiplier', mult));
        function conv() { var b = parseFloat(base.value) || 8, m = parseFloat(mult.value) || 1; setOut('Grid unit: ' + b + ' px\n' + m + ' × ' + b + ' px = ' + (b * m) + ' px\nCommon steps: ' + [0.5, 1, 2, 3, 4, 6, 8].map(function (x) { return x + '× = ' + (b * x) + 'px'; }).join('  ·  ')); }
        [base, mult].forEach(function (i) { i.addEventListener('input', conv); });
        btn(br, 'Calculate', conv); conv();
      }
      function aspectCalc() {
        var w = numIn(1920); var h = numIn(1080); var nw = numIn(1280);
        wrap.appendChild(field('Width', w)); wrap.appendChild(field('Height', h)); wrap.appendChild(field('New width', nw));
        function gcd(a, b) { return b ? gcd(b, a % b) : a; }
        function conv() {
          var W = parseFloat(w.value) || 0, H = parseFloat(h.value) || 0, NW = parseFloat(nw.value) || 0;
          if (!W || !H) { setOut('Enter width and height.'); return; }
          var g = gcd(Math.round(W), Math.round(H));
          setOut('Aspect ratio: ' + (W / g) + ':' + (H / g) + ' (' + (W / H).toFixed(4) + ':1)\nAt width ' + NW + ' → height ' + Math.round(NW * H / W) + ' px');
        }
        [w, h, nw].forEach(function (i) { i.addEventListener('input', conv); });
        btn(br, 'Calculate', conv); conv();
      }
      function goldenCalc() {
        var v = numIn(100); wrap.appendChild(field('Value', v));
        function conv() { var x = parseFloat(v.value) || 0; setOut('φ = 1.6180339887\n' + x + ' × φ = ' + (x * 1.6180339887).toFixed(4) + '\n' + x + ' ÷ φ = ' + (x / 1.6180339887).toFixed(4) + '\nGolden rectangle: ' + x + ' × ' + (x * 1.6180339887).toFixed(2)); }
        v.addEventListener('input', conv); btn(br, 'Calculate', conv); conv();
      }
      function pxRemCalc() {
        var px = numIn(16); var base = numIn(16, 1, 100);
        wrap.appendChild(field('Pixels', px)); wrap.appendChild(field('Root font size (px)', base));
        function conv() { var p = parseFloat(px.value) || 0, b = parseFloat(base.value) || 16; setOut(p + ' px = ' + (p / b) + ' rem = ' + (p / b) + ' em (at ' + b + 'px root)\n' + (p / b) + ' rem = ' + ((p / b) * b) + ' px'); }
        [px, base].forEach(function (i) { i.addEventListener('input', conv); });
        btn(br, 'Convert', conv); conv();
      }
      function viewportCalc() {
        var px = numIn(100); var vw = numIn(1440); var vh = numIn(900);
        wrap.appendChild(field('Pixels', px)); wrap.appendChild(field('Viewport width (px)', vw)); wrap.appendChild(field('Viewport height (px)', vh));
        function conv() { var p = parseFloat(px.value) || 0, W = parseFloat(vw.value) || 1, H = parseFloat(vh.value) || 1; setOut(p + ' px = ' + (p / W * 100).toFixed(4) + ' vw\n' + p + ' px = ' + (p / H * 100).toFixed(4) + ' vh\n' + p + ' px = ' + (p / Math.min(W, H) * 100).toFixed(4) + ' vmin  ·  ' + (p / Math.max(W, H) * 100).toFixed(4) + ' vmax'); }
        [px, vw, vh].forEach(function (i) { i.addEventListener('input', conv); });
        btn(br, 'Convert', conv); conv();
      }
      function resolutionCalc() {
        var w = numIn(1920); var h = numIn(1080);
        wrap.appendChild(field('Width (px)', w)); wrap.appendChild(field('Height (px)', h));
        function conv() {
          var W = parseFloat(w.value) || 0, H = parseFloat(h.value) || 0;
          var mp = W * H / 1000000;
          setOut(W + ' × ' + H + ' = ' + mp.toFixed(2) + ' megapixels (' + (W * H).toLocaleString() + ' pixels)\nAspect: ' + (W / H).toFixed(3) + ':1\nAt 300 DPI prints ' + (W / 300).toFixed(2) + '" × ' + (H / 300).toFixed(2) + '"  ·  at 72 DPI: ' + (W / 72).toFixed(2) + '" × ' + (H / 72).toFixed(2) + '"');
        }
        [w, h].forEach(function (i) { i.addEventListener('input', conv); });
        btn(br, 'Calculate', conv); conv();
      }
      try {
        if (table === 'temp') tempConverter();
        else if (table === 'base') baseConverter();
        else if (table === 'roman') romanConverter();
        else if (table === 'words') wordsConverter();
        else if (table === 'timestamp') timestampConverter();
        else if (table === 'timezone') timezoneConverter();
        else if (table === 'grid') gridCalc();
        else if (table === 'aspect') aspectCalc();
        else if (table === 'golden') goldenCalc();
        else if (table === 'px-rem') pxRemCalc();
        else if (table === 'viewport') viewportCalc();
        else if (table === 'resolution') resolutionCalc();
        else if (UNIT_TABLES[table]) unitConverter(table);
        else TH.showNotice(mountEl, 'Unknown converter table: ' + table);
      } catch (e) { TH.showError(mountEl, e.message); }
    }
  };

  /* ================= CALC (generic formula engine) ================= */
  TH.Engines.calc = {
    mount: function (mountEl, tool, params) {
      params = params || {};
      var wrap = box(mountEl);
      var inputs = params.inputs || [];
      var fields = {};
      inputs.forEach(function (inp) {
        var i;
        if (inp.type === 'select' && inp.options) i = selIn(inp.options.map(function (o) { return [String(o.value != null ? o.value : o), String(o.label || o)]; }), inp.def != null ? String(inp.def) : undefined);
        else i = numIn(inp.def != null ? inp.def : 0);
        fields[inp.id] = i;
        wrap.appendChild(field(inp.label + (inp.unit ? ' (' + inp.unit + ')' : ''), i));
      });
      var out = outBox(mountEl, 'Result');
      var br = btnRow(wrap);
      function fmtVal(v, fmt) {
        if (v == null || !isFinite(v)) return '—';
        if (fmt === 'money') return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        if (fmt === 'percent') return (+v.toFixed(2)) + '%';
        if (fmt === 'int') return String(Math.round(v));
        if (fmt === 'decimal2') return v.toFixed(2);
        return (+v.toPrecision(10)).toString();
      }
      function calc() {
        try {
          var ids = inputs.map(function (x) { return x.id; });
          var vals = ids.map(function (id) { return parseFloat(fields[id].value); });
          if (vals.some(function (v) { return isNaN(v); })) { out.textContent = 'Enter numbers in every field.'; return; }
          var fn = new Function(ids.concat(['Math']), 'return (' + params.formula + ');');
          var result = fn.apply(null, vals.concat([Math]));
          var outputs = params.outputs || [{ id: 'r', label: 'Result', format: 'number' }];
          out.textContent = outputs.map(function (o) { return o.label + ': ' + fmtVal(result, o.format); }).join('\n');
        } catch (e) { out.textContent = 'Could not calculate: ' + e.message; }
      }
      inputs.forEach(function (inp) { fields[inp.id].addEventListener('input', calc); });
      btn(br, 'Calculate', calc); calc();
    }
  };

  /* ================= TIMER ================= */
  function fmtMs(ms) {
    ms = Math.max(0, Math.round(ms));
    var h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, x = ms % 1000;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(x).padStart(3, '0');
  }
  function beep(freq, dur) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      var ctx = new AC(); var o = ctx.createOscillator(); var g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq || 880; g.gain.value = 0.15;
      o.connect(g); g.connect(ctx.destination); o.start();
      setTimeout(function () { o.stop(); ctx.close(); }, dur || 500);
    } catch (e) {}
  }
  TH.Engines.timer = {
    mount: function (mountEl, tool, params) {
      params = params || {}; var kind = params.kind || 'stopwatch';
      var wrap = box(mountEl);
      var out = outBox(mountEl, 'Time');
      var cur = '00:00:00.000';
      function setOut(t) { cur = t; out.textContent = t; }
      var br = btnRow(wrap);
      var timers = [];
      function every(ms, fn) { var id = setInterval(fn, ms); timers.push(id); return id; }

      function stopwatch() {
        var start = 0, elapsed = 0, running = false, id = null;
        var laps = el('div', 'output-box mono', 'No laps yet.'); wrap.appendChild(laps);
        var lapList = [];
        function tick() { setOut(fmtMs(Date.now() - start + elapsed)); }
        btn(br, 'Start', function () { if (running) return; running = true; start = Date.now(); id = every(31, tick); });
        btn(br, 'Stop', function () { if (!running) return; running = false; clearInterval(id); elapsed += Date.now() - start; setOut(fmtMs(elapsed)); }, true);
        btn(br, 'Lap', function () { lapList.push('Lap ' + (lapList.length + 1) + ': ' + cur); laps.textContent = lapList.join('\n'); }, true);
        btn(br, 'Reset', function () { running = false; if (id) clearInterval(id); elapsed = 0; lapList = []; laps.textContent = 'No laps yet.'; setOut('00:00:00.000'); }, true);
        setOut('00:00:00.000');
      }
      function countdownTimer() {
        var mins = numIn(5, 0, 600); var secs = numIn(0, 0, 59);
        wrap.appendChild(field('Minutes', mins)); wrap.appendChild(field('Seconds', secs));
        var remaining = 0, id = null;
        function tick() {
          remaining -= 100;
          if (remaining <= 0) { clearInterval(id); id = null; setOut('00:00:00.000 — Time\'s up!'); beep(880, 600); setTimeout(function () { beep(880, 600); }, 700); TH.toast('Timer finished'); return; }
          setOut(fmtMs(remaining));
        }
        btn(br, 'Start', function () {
          if (id) return;
          remaining = ((parseInt(mins.value, 10) || 0) * 60 + (parseInt(secs.value, 10) || 0)) * 1000;
          if (remaining <= 0) { TH.showError(mountEl, 'Set a duration greater than zero.'); return; }
          setOut(fmtMs(remaining)); id = every(100, tick);
        });
        btn(br, 'Stop', function () { if (id) { clearInterval(id); id = null; } }, true);
        btn(br, 'Reset', function () { if (id) { clearInterval(id); id = null; } setOut(fmtMs(((parseInt(mins.value, 10) || 0) * 60 + (parseInt(secs.value, 10) || 0)) * 1000)); }, true);
        setOut(fmtMs(5 * 60 * 1000));
      }
      function pomodoro() {
        var focus = numIn(25, 1, 120); var shortB = numIn(5, 1, 60); var longB = numIn(15, 1, 60);
        wrap.appendChild(field('Focus (min)', focus)); wrap.appendChild(field('Short break (min)', shortB)); wrap.appendChild(field('Long break (min)', longB));
        var phase = 'Focus', round = 1, remaining = 0, id = null;
        var status = el('div', 'small muted', 'Round 1 of 4 — Focus'); wrap.appendChild(status);
        function phaseLen() { return (phase === 'Focus' ? parseInt(focus.value, 10) || 25 : phase === 'Short break' ? parseInt(shortB.value, 10) || 5 : parseInt(longB.value, 10) || 15) * 60000; }
        function tick() {
          remaining -= 1000;
          if (remaining <= 0) {
            clearInterval(id); id = null; beep(880, 800);
            if (phase === 'Focus') { phase = round % 4 === 0 ? 'Long break' : 'Short break'; }
            else { if (phase === 'Long break') round = 1; else round++; phase = 'Focus'; }
            status.textContent = 'Round ' + round + ' of 4 — ' + phase + ' (next: ' + phase + ')';
            remaining = phaseLen(); setOut(fmtMs(remaining));
            TH.toast(phase + ' — round ' + round);
            return;
          }
          setOut(fmtMs(remaining));
        }
        btn(br, 'Start', function () { if (id) return; if (!remaining) { remaining = phaseLen(); status.textContent = 'Round ' + round + ' of 4 — ' + phase; } setOut(fmtMs(remaining)); id = every(1000, tick); });
        btn(br, 'Pause', function () { if (id) { clearInterval(id); id = null; } }, true);
        btn(br, 'Reset', function () { if (id) { clearInterval(id); id = null; } phase = 'Focus'; round = 1; remaining = 0; status.textContent = 'Round 1 of 4 — Focus'; setOut(fmtMs(phaseLen())); }, true);
        setOut(fmtMs(25 * 60000));
      }
      function countdown() {
        var dt = document.createElement('input'); dt.type = 'datetime-local';
        var d0 = new Date(Date.now() + 7 * 86400000);
        dt.value = d0.getFullYear() + '-' + String(d0.getMonth() + 1).padStart(2, '0') + '-' + String(d0.getDate()).padStart(2, '0') + 'T12:00';
        wrap.appendChild(field('Target date & time', dt));
        function tick() {
          var target = new Date(dt.value).getTime(); if (isNaN(target)) { setOut('Pick a target date.'); return; }
          var diff = target - Date.now();
          var abs = Math.abs(diff);
          var days = Math.floor(abs / 86400000), h = Math.floor(abs / 3600000) % 24, m = Math.floor(abs / 60000) % 60, s = Math.floor(abs / 1000) % 60;
          var str = days + 'd ' + String(h).padStart(2, '0') + 'h ' + String(m).padStart(2, '0') + 'm ' + String(s).padStart(2, '0') + 's';
          setOut(diff >= 0 ? 'Time until target:\n' + str : 'Time since target:\n' + str + ' ago');
        }
        every(1000, tick); tick();
        TH.showNotice(mountEl, 'Live countdown — updates every second. Past dates show time since.');
      }
      function worldClock() {
        var cities = [['New York', 'America/New_York'], ['Los Angeles', 'America/Los_Angeles'], ['London', 'Europe/London'], ['Paris', 'Europe/Paris'], ['Dubai', 'Asia/Dubai'], ['Mumbai', 'Asia/Kolkata'], ['Singapore', 'Asia/Singapore'], ['Tokyo', 'Asia/Tokyo'], ['Sydney', 'Australia/Sydney'], ['Auckland', 'Pacific/Auckland']];
        function tick() {
          var now = new Date();
          setOut(cities.map(function (c) {
            try { return c[0] + ': ' + new Intl.DateTimeFormat('en-GB', { timeZone: c[1], hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', day: 'numeric', month: 'short' }).format(now); }
            catch (e) { return c[0] + ': —'; }
          }).join('\n'));
        }
        every(1000, tick); tick();
      }
      function weekNumber() {
        var dt = document.createElement('input'); dt.type = 'date';
        var now = new Date(); dt.value = now.toISOString().slice(0, 10);
        wrap.appendChild(field('Date', dt));
        function calc() {
          var d = new Date(dt.value + 'T12:00:00'); if (isNaN(d.getTime())) { setOut('Pick a date.'); return; }
          var day = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
          var jan4 = new Date(d.getFullYear(), 0, 4);
          var monday = new Date(jan4); monday.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7));
          var week = Math.floor((d - monday) / 604800000) + 1;
          var start = new Date(d); start.setDate(d.getDate() - ((d.getDay() + 6) % 7));
          var end = new Date(start); end.setDate(start.getDate() + 6);
          var fmtD = function (x) { return x.toISOString().slice(0, 10); };
          setOut('Date: ' + fmtD(d) + ' (' + ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()] + ')\nISO week: ' + week + ' of ' + d.getFullYear() + '\nDay of year: ' + day + ' of ' + ((d.getFullYear() % 4 === 0 && d.getFullYear() % 100 !== 0) || d.getFullYear() % 400 === 0 ? 366 : 365) + '\nWeek range: ' + fmtD(start) + ' (Mon) – ' + fmtD(end) + ' (Sun)');
        }
        dt.addEventListener('input', calc); btn(br, 'Calculate', calc); calc();
      }
      try {
        if (kind === 'stopwatch') stopwatch();
        else if (kind === 'countdown-timer') countdownTimer();
        else if (kind === 'pomodoro') pomodoro();
        else if (kind === 'countdown') countdown();
        else if (kind === 'world-clock') worldClock();
        else if (kind === 'week-number') weekNumber();
        else TH.showNotice(mountEl, 'Unknown timer kind: ' + kind);
      } catch (e) { TH.showError(mountEl, e.message); }
    }
  };

  /* ================= QR / BARCODE ================= */
  function drawQR(canvas, text) {
    if (typeof qrcode === 'undefined') return false;
    var qr = qrcode(0, 'M'); qr.addData(text); qr.make();
    var n = qr.getModuleCount(); var scale = Math.max(4, Math.floor(400 / n));
    canvas.width = n * scale; canvas.height = n * scale;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(c * scale, r * scale, scale, scale);
    return true;
  }
  function qrSvg(text) {
    if (typeof qrcode === 'undefined') return '';
    var qr = qrcode(0, 'M'); qr.addData(text); qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 4 });
  }
  TH.Engines.qr = {
    mount: function (mountEl, tool, params) {
      params = params || {}; var kind = params.kind || 'qr';
      var wrap = box(mountEl);
      var br = btnRow(wrap);
      var canvas = document.createElement('canvas');
      canvas.style.cssText = 'max-width:100%;border:1px solid #ccc;border-radius:8px;background:#fff;';
      var out = outBox(mountEl, 'Encoded text');

      function renderQR(text) {
        if (!text) { out.textContent = 'Enter something to encode.'; return; }
        out.textContent = text;
        if (!drawQR(canvas, text)) { TH.showNotice(mountEl, 'QR library (qrcode-generator CDN) did not load — check your connection and reload. The encoded text is shown above.'); return; }
        if (!canvas.parentNode) wrap.appendChild(canvas);
      }
      function qrDownloads(getText) {
        btn(br, 'Download PNG', function () {
          TH.canvasToBlob(canvas, 'image/png').then(function (b) { TH.downloadBlob(b, (tool && tool.slug ? tool.slug : 'qr') + '.png'); }).catch(function (e) { TH.showError(mountEl, e.message); });
        }, true);
        btn(br, 'Download SVG', function () { var s = qrSvg(getText()); if (s) TH.downloadText(s, (tool && tool.slug ? tool.slug : 'qr') + '.svg', 'image/svg+xml'); }, true);
      }
      function qrKind() {
        var inp = txtIn('https://example.com', 'Text or URL to encode');
        wrap.appendChild(field('Text / URL', inp));
        function gen() { renderQR(inp.value.trim()); }
        inp.addEventListener('input', gen);
        btn(br, 'Generate QR', gen); qrDownloads(function () { return inp.value.trim(); }); gen();
      }
      function wifiKind() {
        var ssid = txtIn('', 'Wi-Fi network name'); var pass = txtIn('', 'Password');
        var enc = selIn([['WPA', 'WPA/WPA2'], ['WEP', 'WEP'], ['nopass', 'Open (no password)']], 'WPA');
        var hidden = chk('Hidden network', false);
        wrap.appendChild(field('SSID', ssid)); wrap.appendChild(field('Password', pass));
        wrap.appendChild(field('Encryption', enc)); wrap.appendChild(hidden.row);
        function escW(s) { return String(s).replace(/([\\;,":])/g, '\\$1'); }
        function gen() {
          var s = 'WIFI:T:' + enc.value + ';S:' + escW(ssid.value) + ';' + (enc.value !== 'nopass' ? 'P:' + escW(pass.value) + ';' : '') + (hidden.input.checked ? 'H:true;' : '') + ';';
          renderQR(s);
        }
        [ssid, pass, enc].forEach(function (i) { i.addEventListener('input', gen); });
        btn(br, 'Generate Wi-Fi QR', gen); qrDownloads(function () { return out.textContent; }); gen();
      }
      function vcardKind() {
        var fn = txtIn('', 'Full name'); var org = txtIn('', 'Organisation');
        var tel = txtIn('', 'Phone'); var email = txtIn('', 'Email'); var url = txtIn('', 'Website');
        wrap.appendChild(field('Full name', fn)); wrap.appendChild(field('Organisation', org));
        wrap.appendChild(field('Phone', tel)); wrap.appendChild(field('Email', email)); wrap.appendChild(field('Website', url));
        function gen() {
          var lines = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + fn.value];
          if (org.value) lines.push('ORG:' + org.value);
          if (tel.value) lines.push('TEL;TYPE=CELL:' + tel.value);
          if (email.value) lines.push('EMAIL:' + email.value);
          if (url.value) lines.push('URL:' + url.value);
          lines.push('END:VCARD');
          renderQR(lines.join('\n'));
        }
        [fn, org, tel, email, url].forEach(function (i) { i.addEventListener('input', gen); });
        btn(br, 'Generate vCard QR', gen); qrDownloads(function () { return out.textContent; }); gen();
      }
      function barcodeKind(fmt) {
        var val = txtIn(fmt === 'ean-13' ? '590123412345' : fmt === 'upc-a' ? '036000291452' : 'HELLO-12345', fmt === 'ean-13' ? '12 digits (check digit added)' : fmt === 'upc-a' ? '11 digits (check digit added)' : 'Code128 text');
        var svg = document.createElement('div'); svg.style.cssText = 'background:#fff;padding:8px;border:1px solid #ccc;border-radius:8px;overflow:auto;';
        wrap.appendChild(field('Value', val)); wrap.appendChild(svg);
        function checkDigit(digits) {
          var sum = 0;
          for (var i = 0; i < digits.length; i++) { var d = parseInt(digits[digits.length - 1 - i], 10); sum += i % 2 === 0 ? d * 3 : d; }
          return (10 - (sum % 10)) % 10;
        }
        function gen() {
          var v = val.value.trim();
          if (fmt === 'ean-13') {
            if (!/^\d{12,13}$/.test(v)) { out.textContent = 'EAN-13 needs 12 digits (check digit is added) or 13 digits.'; return; }
            if (v.length === 12) v = v + checkDigit(v);
          } else if (fmt === 'upc-a') {
            if (!/^\d{11,12}$/.test(v)) { out.textContent = 'UPC-A needs 11 digits (check digit is added) or 12 digits.'; return; }
            if (v.length === 11) v = v + checkDigit(v);
          }
          out.textContent = v;
          if (typeof JsBarcode === 'undefined') { TH.showNotice(mountEl, 'Barcode library (JsBarcode CDN) did not load — check your connection and reload.'); return; }
          try {
            svg.innerHTML = '';
            var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.appendChild(s);
            JsBarcode(s, v, { format: fmt === 'ean-13' ? 'EAN13' : fmt === 'upc-a' ? 'UPC' : 'CODE128', displayValue: true, fontSize: 16 });
          } catch (e) { TH.showError(mountEl, 'Barcode error: ' + e.message); }
        }
        val.addEventListener('input', gen);
        btn(br, 'Generate barcode', gen);
        btn(br, 'Download SVG', function () { var s = svg.querySelector('svg'); if (s) TH.downloadText(new XMLSerializer().serializeToString(s), (tool && tool.slug ? tool.slug : 'barcode') + '.svg', 'image/svg+xml'); }, true);
        gen();
      }
      function scanKind() {
        TH.showNotice(mountEl, 'Upload an image containing a QR code, or use your camera. Decoding runs entirely in your browser.');
        var fileIn = document.createElement('input'); fileIn.type = 'file'; fileIn.accept = 'image/*';
        var drop = el('div', 'dropzone', 'Drop a QR image here or click to choose'); drop.style.cssText = 'border:2px dashed #999;border-radius:8px;padding:24px;text-align:center;cursor:pointer;';
        wrap.appendChild(drop); wrap.appendChild(fileIn); fileIn.style.display = 'none';
        var video = document.createElement('video'); video.style.cssText = 'max-width:100%;display:none;border-radius:8px;';
        wrap.appendChild(video);
        var stream = null, scanId = null;
        function decodeImg(img) {
          if (typeof jsQR === 'undefined') { TH.showNotice(mountEl, 'QR decoder (jsQR CDN) did not load — check your connection and reload.'); return; }
          var c = document.createElement('canvas'); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
          var ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
          try {
            var data = ctx.getImageData(0, 0, c.width, c.height);
            var code = jsQR(data.data, data.width, data.height);
            out.textContent = code ? code.data : 'No QR code found in that image.';
            if (code) TH.toast('QR code decoded');
          } catch (e) { TH.showError(mountEl, e.message); }
        }
        TH.wireDropzone(drop, fileIn, function (files) {
          TH.loadImageFile(files[0]).then(function (r) { decodeImg(r.img); }).catch(function (e) { TH.showError(mountEl, e.message); });
        });
        btn(br, 'Use camera', function () {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { TH.showError(mountEl, 'Camera access is not available in this browser.'); return; }
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (s) {
            stream = s; video.srcObject = s; video.style.display = 'block'; video.play();
            var c = document.createElement('canvas');
            scanId = setInterval(function () {
              if (!video.videoWidth) return;
              c.width = video.videoWidth; c.height = video.videoHeight;
              var ctx = c.getContext('2d'); ctx.drawImage(video, 0, 0);
              if (typeof jsQR === 'undefined') return;
              var code = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
              if (code) { out.textContent = code.data; TH.toast('QR code decoded'); stopCam(); }
            }, 300);
          }).catch(function (e) { TH.showError(mountEl, 'Camera error: ' + e.message); });
        });
        function stopCam() { if (scanId) clearInterval(scanId); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); video.style.display = 'none'; }
        btn(br, 'Stop camera', stopCam, true);
      }
      try {
        if (kind === 'qr') qrKind();
        else if (kind === 'wifi') wifiKind();
        else if (kind === 'vcard') vcardKind();
        else if (kind === 'scan') scanKind();
        else if (kind === 'barcode' || kind === 'ean-13' || kind === 'upc-a') barcodeKind(kind);
        else TH.showNotice(mountEl, 'Unknown QR kind: ' + kind);
      } catch (e) { TH.showError(mountEl, e.message); }
    }
  };

  /* ================= DOCGEN ================= */
  var DOC_LABELS = {
    invoice: 'Invoice', receipt: 'Receipt', quote: 'Quote / Estimate', bill: 'Bill',
    expense: 'Expense Report', 'packing-slip': 'Packing Slip', 'purchase-order': 'Purchase Order',
    proforma: 'Proforma Invoice', 'credit-note': 'Credit Note', timesheet: 'Timesheet'
  };
  TH.Engines.docgen = {
    mount: function (mountEl, tool, params) {
      params = params || {}; var kind = params.kind || 'invoice';
      var label = DOC_LABELS[kind] || 'Document';
      var wrap = box(mountEl);
      var isExpense = kind === 'expense';
      var isTimesheet = kind === 'timesheet';
      var from = txtIn('', 'Your business name'); var to = txtIn('', 'Billed to / client');
      var docNo = txtIn(label.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, '') + '-001', 'Document number');
      var dateIn = document.createElement('input'); dateIn.type = 'date'; dateIn.value = new Date().toISOString().slice(0, 10);
      var notes = txtIn('', 'Notes / payment terms (optional)');
      wrap.appendChild(field('From', from)); wrap.appendChild(field('To', to));
      wrap.appendChild(field('Document no.', docNo)); wrap.appendChild(field('Date', dateIn)); wrap.appendChild(field('Notes', notes));
      var curLabel = isTimesheet ? 'Currency' : 'Currency';
      var currency = selIn([['$', '$ USD'], ['€', '€ EUR'], ['£', '£ GBP'], ['₹', '₹ INR']], '$');
      wrap.appendChild(field(curLabel, currency));
      var itemsWrap = el('div', ''); wrap.appendChild(el('div', 'small muted', 'Line items'));
      wrap.appendChild(itemsWrap);
      var items = [];
      function addItem(prefill) {
        var row = el('div', 'field-row');
        var desc = txtIn(prefill && prefill.desc || '', isTimesheet ? 'Task / description' : isExpense ? 'Expense description' : 'Item description');
        var qty = numIn(prefill && prefill.qty != null ? prefill.qty : (isTimesheet ? 8 : 1), 0, 10000, 0.5);
        var rate = numIn(prefill && prefill.rate != null ? prefill.rate : (isExpense ? 25 : 50), 0, 1000000, 0.01);
        var rm = document.createElement('button'); rm.type = 'button'; rm.className = 'btn secondary'; rm.textContent = '✕';
        row.appendChild(desc); row.appendChild(qty); row.appendChild(rate); row.appendChild(rm);
        qty.title = isTimesheet ? 'Hours' : isExpense ? 'Quantity' : 'Qty';
        rate.title = isTimesheet ? 'Rate / hour' : 'Amount / rate';
        var it = { desc: desc, qty: qty, rate: rate, row: row };
        rm.addEventListener('click', function () { items = items.filter(function (x) { return x !== it; }); row.remove(); render(); });
        [desc, qty, rate].forEach(function (i) { i.addEventListener('input', render); });
        items.push(it); itemsWrap.appendChild(row);
      }
      addItem({ desc: isTimesheet ? 'Design work' : isExpense ? 'Travel' : 'Consulting', qty: isTimesheet ? 8 : 1, rate: isExpense ? 45 : 75 });
      addItem({ desc: isTimesheet ? 'Development' : isExpense ? 'Meals' : 'Hosting', qty: isTimesheet ? 6 : 1, rate: isExpense ? 20 : 30 });
      btn(btnRow(wrap), 'Add line item', function () { addItem(); }, true);
      var tax = numIn(kind === 'credit-note' ? 0 : 10, 0, 100, 0.1);
      var disc = numIn(0, 0, 100, 0.1);
      wrap.appendChild(field('Tax (%)', tax)); wrap.appendChild(field('Discount (%)', disc));
      [tax, disc].forEach(function (i) { i.addEventListener('input', render); });
      currency.addEventListener('change', render);
      var preview = el('div', 'preview'); preview.style.cssText = 'background:#fff;color:#111;border:1px solid #ccc;border-radius:8px;padding:20px;margin-top:12px;';
      mountEl.appendChild(preview);
      var br2 = btnRow(wrap);
      function money(n) { return currency.value + (n).toFixed(2); }
      function render() {
        var rows = items.map(function (it) {
          var q = parseFloat(it.qty.value) || 0, r = parseFloat(it.rate.value) || 0;
          return { desc: it.desc.value || '—', qty: q, rate: r, total: q * r };
        });
        var sub = rows.reduce(function (a, r) { return a + r.total; }, 0);
        var d = sub * ((parseFloat(disc.value) || 0) / 100);
        var t = (sub - d) * ((parseFloat(tax.value) || 0) / 100);
        var grand = sub - d + t;
        if (kind === 'credit-note') grand = -Math.abs(grand);
        var qtyHead = isTimesheet ? 'Hours' : isExpense ? 'Qty' : 'Qty';
        var rateHead = isTimesheet ? 'Rate/hr' : 'Rate';
        var html = '<h2 style="margin:0 0 4px">' + esc(label) + '</h2>' +
          '<p style="margin:0 0 12px;color:#555">' + esc(docNo.value) + ' · ' + esc(dateIn.value) + '</p>' +
          '<p><strong>From:</strong> ' + esc(from.value || '—') + '<br><strong>To:</strong> ' + esc(to.value || '—') + '</p>' +
          '<table style="width:100%;border-collapse:collapse"><thead><tr><th style="text-align:left;border-bottom:1px solid #999;padding:4px">Description</th><th style="border-bottom:1px solid #999;padding:4px">' + qtyHead + '</th><th style="border-bottom:1px solid #999;padding:4px">' + rateHead + '</th><th style="text-align:right;border-bottom:1px solid #999;padding:4px">Amount</th></tr></thead><tbody>' +
          rows.map(function (r) { return '<tr><td style="padding:4px">' + esc(r.desc) + '</td><td style="text-align:center;padding:4px">' + r.qty + '</td><td style="text-align:center;padding:4px">' + money(r.rate) + '</td><td style="text-align:right;padding:4px">' + money(r.total) + '</td></tr>'; }).join('') +
          '</tbody></table>' +
          '<p style="text-align:right">Subtotal: ' + money(sub) + '<br>Discount: −' + money(d) + '<br>Tax: ' + money(t) + '<br><strong>Total: ' + money(grand) + '</strong></p>' +
          (notes.value ? '<p style="color:#555">' + esc(notes.value) + '</p>' : '');
        preview.innerHTML = html;
        preview._html = html;
        preview._total = grand;
      }
      [from, to, docNo, dateIn, notes].forEach(function (i) { i.addEventListener('input', render); });
      btn(br2, 'Print / Save as PDF', function () { render(); window.print(); });
      btn(br2, 'Download HTML', function () {
        render();
        TH.downloadText('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(label) + ' ' + esc(docNo.value) + '</title></head><body style="font-family:sans-serif;max-width:700px;margin:40px auto">' + preview._html + '</body></html>', (tool && tool.slug ? tool.slug : 'document') + '.html', 'text/html;charset=utf-8');
      }, true);
      render();
    }
  };

  /* ================= MISC (developer / security ops) ================= */
  function ipToInt(ip) {
    var p = String(ip).trim().split('.');
    if (p.length !== 4) return null;
    var n = 0;
    for (var i = 0; i < 4; i++) { var v = parseInt(p[i], 10); if (isNaN(v) || v < 0 || v > 255 || String(v) !== p[i].trim() && !/^\d+$/.test(p[i])) return null; n = n * 256 + v; }
    return n >>> 0;
  }
  function intToIp(n) { n = n >>> 0; return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'); }
  function pemWrap(label, bytes) {
    var b64 = b64encodeBytes(bytes);
    var lines = [];
    for (var i = 0; i < b64.length; i += 64) lines.push(b64.slice(i, i + 64));
    return '-----BEGIN ' + label + '-----\n' + lines.join('\n') + '\n-----END ' + label + '-----';
  }
  function base32Decode(s) {
    var alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    s = String(s).replace(/[\s=]/g, '').toUpperCase();
    var bits = '';
    for (var i = 0; i < s.length; i++) { var v = alpha.indexOf(s[i]); if (v < 0) throw new Error('Invalid Base32 character: ' + s[i]); bits += ('00000' + v.toString(2)).slice(-5); }
    var out = [];
    for (var j = 0; j + 8 <= bits.length; j += 8) out.push(parseInt(bits.slice(j, j + 8), 2));
    return new Uint8Array(out);
  }
  function hmacSha(keyBytes, msgBytes, alg) {
    return crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: alg || 'SHA-256' }, false, ['sign'])
      .then(function (k) { return crypto.subtle.sign('HMAC', k, msgBytes); })
      .then(function (sig) { return new Uint8Array(sig); });
  }
  var MISC_MINE = ['jwt-decode', 'jwt-sign', 'cron', 'totp', 'keypair', 'subnet', 'subnet-split', 'ip-range', 'ipv6', 'ip-convert', 'chmod', 'curl-convert', 'curl-gen', 'fetch-gen', 'axios-gen', 'httpie-gen', 'http-client', 'user-agent', 'browser-info', 'keyboard', 'github-url', 'semver'];

  TH.Engines.misc = {
    mount: function (mountEl, tool, params) {
      params = params || {}; var op = params.op || '';
      if (MISC_MINE.indexOf(op) === -1) {
        TH.showNotice(mountEl, 'This tool (' + (op || 'unknown') + ') is not implemented in the developer/security engine group — it belongs to another engine group.');
        return;
      }
      var wrap = box(mountEl);
      var out = outBox(mountEl, 'Result');
      var cur = '';
      function setOut(t) { cur = t; out.textContent = t; }
      var br = btnRow(wrap);
      saveButtons(br, function () { return cur; }, (tool && tool.slug ? tool.slug : 'result') + '.txt');

      /* ---- JWT decode ---- */
      if (op === 'jwt-decode') {
        var tok = document.createElement('textarea'); tok.rows = 4; tok.placeholder = 'Paste a JWT (header.payload.signature)';
        var secret = txtIn('', 'HMAC secret to verify signature (optional)');
        wrap.appendChild(field('JWT', tok)); wrap.appendChild(field('Secret (HS256 verify)', secret));
        function dec() {
          try {
            var parts = tok.value.trim().split('.');
            if (parts.length !== 3) { setOut('A JWT has three Base64URL parts separated by dots.'); return; }
            var h = JSON.parse(bytesToUtf8(b64urlDecode(parts[0])));
            var p = JSON.parse(bytesToUtf8(b64urlDecode(parts[1])));
            var lines = ['Header:\n' + JSON.stringify(h, null, 2), 'Payload:\n' + JSON.stringify(p, null, 2)];
            if (p.exp) {
              var exp = new Date(p.exp * 1000);
              lines.push(p.exp * 1000 > Date.now() ? 'Token is NOT expired (expires ' + exp.toISOString() + ').' : 'Token EXPIRED on ' + exp.toISOString() + '.');
            }
            if (p.iat) lines.push('Issued: ' + new Date(p.iat * 1000).toISOString());
            if (p.nbf) lines.push('Not before: ' + new Date(p.nbf * 1000).toISOString());
            lines.push('Note: decoding does NOT verify the signature — use the secret below to verify.');
            setOut(lines.join('\n\n'));
            if (secret.value && h.alg === 'HS256') {
              var hashName = h.alg === 'HS384' ? 'SHA-384' : h.alg === 'HS512' ? 'SHA-512' : 'SHA-256';
              hmacSha(utf8ToBytes(secret.value), utf8ToBytes(parts[0] + '.' + parts[1]), hashName).then(function (sig) {
                var ok = b64url(sig) === parts[2];
                out.textContent += '\n\nSignature verification (HS256, WebCrypto): ' + (ok ? 'VALID ✓' : 'INVALID ✗ — signature does not match this secret.');
              }).catch(function (e) { out.textContent += '\n\nVerification failed: ' + e.message; });
            } else if (secret.value) setOut(out.textContent + '\n\nSignature verification: only HS256 is supported here (token alg is ' + (h.alg || '?') + ').');
          } catch (e) { setOut('Could not decode JWT: ' + e.message); }
        }
        tok.addEventListener('input', dec); secret.addEventListener('input', dec);
        btn(br, 'Decode & verify', dec);
      }
      /* ---- JWT sign ---- */
      else if (op === 'jwt-sign') {
        var hdr = document.createElement('textarea'); hdr.rows = 3; hdr.value = '{\n  "alg": "HS256",\n  "typ": "JWT"\n}';
        var pay = document.createElement('textarea'); pay.rows = 6; pay.value = '{\n  "sub": "1234567890",\n  "name": "Jane Doe",\n  "iat": ' + Math.floor(Date.now() / 1000) + '\n}';
        var alg = selIn([['HS256', 'HS256 (HMAC-SHA256)'], ['HS384', 'HS384'], ['HS512', 'HS512'], ['RS256', 'RS256 — needs imported JWK private key'], ['ES256', 'ES256 — needs imported JWK private key'], ['PS256', 'PS256 — needs imported JWK private key']], 'HS256');
        var sec = txtIn('your-256-bit-secret', 'HMAC secret, or paste a JWK private key (JSON) for RS/ES/PS');
        wrap.appendChild(field('Header (JSON)', hdr)); wrap.appendChild(field('Payload (JSON)', pay));
        wrap.appendChild(field('Algorithm', alg)); wrap.appendChild(field('Secret / JWK', sec));
        btn(br, 'Generate HMAC key', function () {
          var b = randBytes(32); sec.value = b64url(b); TH.toast('Random 256-bit secret generated (Base64URL)');
        }, true);
        btn(br, 'Sign token', function () {
          try {
            var hObj = JSON.parse(hdr.value), pObj = JSON.parse(pay.value);
            var a = alg.value; hObj.alg = a;
            var enc = b64url(utf8ToBytes(JSON.stringify(hObj))) + '.' + b64url(utf8ToBytes(JSON.stringify(pObj)));
            if (a.charAt(0) === 'H') {
              var hash = a === 'HS384' ? 'SHA-384' : a === 'HS512' ? 'SHA-512' : 'SHA-256';
              hmacSha(utf8ToBytes(sec.value), utf8ToBytes(enc), hash).then(function (sig) { setOut(enc + '.' + b64url(sig)); }).catch(function (e) { TH.showError(mountEl, e.message); });
            } else {
              var jwk;
              try { jwk = JSON.parse(sec.value); } catch (e) { setOut('RS256 / ES256 / PS256 need an imported JWK private key pasted in the Secret field (JSON). HS256 works with a plain secret.'); return; }
              var algo = a === 'RS256' ? { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } : a === 'PS256' ? { name: 'RSA-PSS', hash: 'SHA-256', saltLength: 32 } : { name: 'ECDSA', hash: 'SHA-256' };
              crypto.subtle.importKey('jwk', jwk, algo, false, ['sign']).then(function (key) {
                var data = utf8ToBytes(enc);
                var signParams = a === 'ES256' ? { name: 'ECDSA', hash: 'SHA-256' } : a === 'PS256' ? { name: 'RSA-PSS', saltLength: 32 } : { name: 'RSASSA-PKCS1-v1_5' };
                return crypto.subtle.sign(signParams, key, data);
              }).then(function (sig) {
                if (a === 'ES256') {
                  // WebCrypto returns raw r||s; JWT needs raw too — already correct.
                  setOut(enc + '.' + b64url(new Uint8Array(sig)));
                } else setOut(enc + '.' + b64url(new Uint8Array(sig)));
              }).catch(function (e) { setOut('Could not sign with that JWK: ' + e.message + '. EdDSA is not supported by WebCrypto in browsers.'); });
            }
          } catch (e) { setOut('Invalid JSON: ' + e.message); }
        });
        TH.showNotice(mountEl, 'HS256 is fully supported. RS256/ES256/PS256 work only if you paste a matching JWK private key; EdDSA is not available in browser WebCrypto.');
      }
      /* ---- Cron ---- */
      else if (op === 'cron') {
        var expr = txtIn('0 9 * * MON-FRI', 'e.g. */15 * * * *');
        wrap.appendChild(field('Cron expression (5 fields)', expr));
        var NAMES = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12, sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
        function parseField(f, min, max) {
          var set = {};
          f.trim().split(',').forEach(function (part) {
            var step = 1, range = part;
            if (part.indexOf('/') !== -1) { var sp = part.split('/'); range = sp[0]; step = parseInt(sp[1], 10) || 1; }
            var lo = min, hi = max;
            if (range === '*' || range === '') { /* all */ }
            else if (range.indexOf('-') !== -1) { var r = range.split('-'); lo = parseVal(r[0]); hi = parseVal(r[1]); }
            else { lo = hi = parseVal(range); }
            for (var v = lo; v <= hi; v += step) if (v >= min && v <= max) set[v] = 1;
          });
          return set;
          function parseVal(x) { var l = x.toLowerCase(); if (NAMES[l] != null) return NAMES[l]; return parseInt(x, 10); }
        }
        function explain() {
          try {
            var f = expr.value.trim().split(/\s+/);
            if (f.length !== 5) { setOut('A cron expression has exactly 5 fields: minute hour day-of-month month day-of-week.\nExample: 0 9 * * MON-FRI = at 09:00, Monday to Friday.'); return; }
            var mi = parseField(f[0], 0, 59), hr = parseField(f[1], 0, 23), dom = parseField(f[2], 1, 31), mo = parseField(f[3], 1, 12), dow = parseField(f[4], 0, 7);
            if (dow[7]) dow[0] = 1;
            var domWild = f[2] === '*', dowWild = f[4] === '*';
            function list(set, names) { var ks = Object.keys(set).map(Number).sort(function (a, b) { return a - b; }); return names ? ks.map(function (k) { return names[k]; }).join(', ') : ks.join(', '); }
            var desc = 'Runs at minute(s) ' + list(mi) + ', hour(s) ' + list(hr) + ', in month(s) ' + list(mo, [null, 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']) +
              (domWild && dowWild ? ', every day.' : domWild ? ', on ' + list(dow, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) + '.' : dowWild ? ', on day(s) ' + list(dom) + ' of the month.' : ', on day(s) ' + list(dom) + ' of the month OR on ' + list(dow, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) + '.');
            var runs = [], t = new Date(Date.now() + 60000); t.setSeconds(0, 0);
            var guard = 0;
            while (runs.length < 5 && guard++ < 60 * 24 * 366 * 2) {
              var domOk = !!dom[t.getDate()], dowOk = !!dow[t.getDay()];
              var dayOk = domWild && dowWild ? true : domWild ? dowOk : dowWild ? domOk : (domOk || dowOk);
              if (mi[t.getMinutes()] && hr[t.getHours()] && mo[t.getMonth() + 1] && dayOk) runs.push(new Date(t));
              t = new Date(t.getTime() + 60000);
            }
            setOut(desc + '\n\nNext 5 runs:\n' + (runs.length ? runs.map(function (r) { return r.toString(); }).join('\n') : 'None in the next ~2 years.'));
          } catch (e) { setOut('Could not parse: ' + e.message); }
        }
        expr.addEventListener('input', explain);
        btn(br, 'Explain & list next runs', explain); explain();
      }
      /* ---- TOTP ---- */
      else if (op === 'totp') {
        var secIn = txtIn('', 'Base32 secret or otpauth:// URL');
        var digits = selIn([['6', '6 digits'], ['8', '8 digits']], '6');
        var issuer = txtIn('ToolHive', 'Issuer (for setup QR)');
        var account = txtIn('user@example.com', 'Account (for setup QR)');
        wrap.appendChild(field('Secret / otpauth URL', secIn)); wrap.appendChild(field('Digits', digits));
        wrap.appendChild(field('Issuer', issuer)); wrap.appendChild(field('Account', account));
        var codeOut = el('div', 'output-box mono', ''); codeOut.style.fontSize = '28px'; codeOut.style.textAlign = 'center';
        wrap.appendChild(codeOut);
        var prog = el('div', 'small muted', ''); wrap.appendChild(prog);
        var qrCanvas = document.createElement('canvas'); qrCanvas.style.cssText = 'max-width:220px;display:block;margin:8px auto;background:#fff;border:1px solid #ccc;border-radius:8px;';
        wrap.appendChild(qrCanvas);
        var timerId = null;
        function tick() {
          try {
            var raw = secIn.value.trim(); if (!raw) { codeOut.textContent = 'Enter a Base32 secret.'; return; }
            var secretB32 = raw;
            if (raw.toLowerCase().indexOf('otpauth://') === 0) {
              var u = new URL(raw); secretB32 = u.searchParams.get('secret') || '';
              var iss = u.searchParams.get('issuer'); if (iss) issuer.value = iss;
              var lab = decodeURIComponent(u.pathname.replace(/^\//, '')); if (lab) account.value = lab;
            }
            var key = base32Decode(secretB32);
            var counter = Math.floor(Date.now() / 30000);
            var buf = new ArrayBuffer(8); var dv = new DataView(buf);
            dv.setUint32(0, Math.floor(counter / 4294967296)); dv.setUint32(4, counter >>> 0);
            hmacSha(key, new Uint8Array(buf), 'SHA-1').then(function (h) {
              var off = h[h.length - 1] & 0x0f;
              var val = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
              var d = parseInt(digits.value, 10);
              var code = String(val % Math.pow(10, d)).padStart(d, '0');
              codeOut.textContent = code;
              var left = 30 - Math.floor(Date.now() / 1000) % 30;
              prog.textContent = 'Valid for ' + left + 's  ·  ' + '█'.repeat(Math.ceil(left / 3)) + '░'.repeat(10 - Math.ceil(left / 3));
              var url = 'otpauth://totp/' + encodeURIComponent(issuer.value + ':' + account.value) + '?secret=' + secretB32.toUpperCase() + '&issuer=' + encodeURIComponent(issuer.value) + '&algorithm=SHA1&digits=' + d + '&period=30';
              if (typeof qrcode !== 'undefined') drawQR(qrCanvas, url); else qrCanvas.style.display = 'none';
              setOut('Current code: ' + code + '\nSetup URL: ' + url + '\nScan the QR above with your authenticator app to add this account.');
            });
          } catch (e) { codeOut.textContent = 'Invalid secret: ' + e.message; }
        }
        [secIn, digits].forEach(function (i) { i.addEventListener('input', tick); });
        btn(br, 'Generate a random secret', function () {
          var b = randBytes(10); var alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; var s = '';
          // Base32-encode 10 random bytes (16 chars)
          var bits = ''; for (var i = 0; i < b.length; i++) bits += ('00000000' + b[i].toString(2)).slice(-8);
          for (var j = 0; j + 5 <= bits.length; j += 5) s += alpha[parseInt(bits.slice(j, j + 5), 2)];
          secIn.value = s; tick();
        }, true);
        timerId = setInterval(tick, 1000); tick();
      }
      /* ---- Keypair ---- */
      else if (op === 'keypair') {
        var ktype = selIn([['rsa2048', 'RSA 2048'], ['rsa4096', 'RSA 4096'], ['ecdsa256', 'ECDSA P-256'], ['ecdsa384', 'ECDSA P-384'], ['ed25519', 'Ed25519 (tweetnacl)']], 'rsa2048');
        wrap.appendChild(field('Key type', ktype));
        btn(br, 'Generate key pair', function () {
          setOut('Generating…');
          try {
            if (ktype.value === 'ed25519') {
              if (typeof nacl === 'undefined') { setOut('Ed25519 needs the tweetnacl CDN, which did not load — check your connection and reload, or pick RSA/ECDSA.'); return; }
              var kp = nacl.sign.keyPair();
              var spkiPrefix = new Uint8Array([48, 42, 48, 5, 6, 3, 43, 101, 112, 3, 33, 0]);
              var pkcs8Prefix = new Uint8Array([48, 46, 2, 1, 0, 48, 5, 6, 3, 43, 101, 112, 4, 34, 4, 32]);
              var pubDer = new Uint8Array(spkiPrefix.length + kp.publicKey.length); pubDer.set(spkiPrefix); pubDer.set(kp.publicKey, spkiPrefix.length);
              var privDer = new Uint8Array(pkcs8Prefix.length + 32); privDer.set(pkcs8Prefix); privDer.set(kp.secretKey.slice(0, 32), pkcs8Prefix.length);
              // OpenSSH public key: length-prefixed "ssh-ed25519" + key
              var tag = utf8ToBytes('ssh-ed25519');
              var ssh = new Uint8Array(4 + tag.length + 4 + 32); var dv = new DataView(ssh.buffer);
              dv.setUint32(0, tag.length); ssh.set(tag, 4); dv.setUint32(4 + tag.length, 32); ssh.set(kp.publicKey, 8 + tag.length);
              setOut('OpenSSH public key:\nssh-ed25519 ' + b64encodeBytes(ssh) + '\n\nPublic key (SPKI PEM):\n' + pemWrap('PUBLIC KEY', pubDer) + '\n\nPrivate key (PKCS#8 PEM — keep secret!):\n' + pemWrap('PRIVATE KEY', privDer));
              return;
            }
            var algo, usages;
            if (ktype.value.indexOf('rsa') === 0) { algo = { name: 'RSASSA-PKCS1-v1_5', modulusLength: ktype.value === 'rsa4096' ? 4096 : 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }; usages = ['sign', 'verify']; }
            else { algo = { name: 'ECDSA', namedCurve: ktype.value === 'ecdsa384' ? 'P-384' : 'P-256' }; usages = ['sign', 'verify']; }
            crypto.subtle.generateKey(algo, true, usages).then(function (pair) {
              return Promise.all([crypto.subtle.exportKey('spki', pair.publicKey), crypto.subtle.exportKey('pkcs8', pair.privateKey), crypto.subtle.exportKey('jwk', pair.publicKey), crypto.subtle.exportKey('jwk', pair.privateKey)]);
            }).then(function (r) {
              setOut('Public key (SPKI PEM):\n' + pemWrap('PUBLIC KEY', new Uint8Array(r[0])) +
                '\n\nPrivate key (PKCS#8 PEM — keep secret!):\n' + pemWrap('PRIVATE KEY', new Uint8Array(r[1])) +
                '\n\nPublic JWK:\n' + JSON.stringify(r[2], null, 2) + '\n\nPrivate JWK:\n' + JSON.stringify(r[3], null, 2));
            }).catch(function (e) { setOut('Key generation failed: ' + e.message); });
          } catch (e) { setOut('Key generation failed: ' + e.message); }
        });
        TH.showNotice(mountEl, 'Keys are generated in your browser and never leave it. Keep the private key secret — anyone with it can impersonate you.');
      }
      /* ---- Subnet ---- */
      else if (op === 'subnet') {
        var cidr = txtIn('192.168.1.0/24', 'e.g. 192.168.1.0/24');
        wrap.appendChild(field('IPv4 CIDR', cidr));
        function calc() {
          var parts = cidr.value.trim().split('/');
          var ip = ipToInt(parts[0]); var pfx = parseInt(parts[1], 10);
          if (ip == null || isNaN(pfx) || pfx < 0 || pfx > 32) { setOut('Enter a valid IPv4 CIDR, e.g. 192.168.1.0/24.'); return; }
          var mask = pfx === 0 ? 0 : (0xFFFFFFFF << (32 - pfx)) >>> 0;
          var net = (ip & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0;
          var hosts = pfx >= 31 ? (pfx === 31 ? 2 : 1) : Math.pow(2, 32 - pfx) - 2;
          var first = pfx >= 31 ? net : net + 1, last = pfx >= 31 ? bc : bc - 1;
          setOut('Network: ' + intToIp(net) + '\nBroadcast: ' + intToIp(bc) + '\nSubnet mask: ' + intToIp(mask) + ' (' + mask.toString(2).padStart(32, '0').match(/.{8}/g).join('.') + ')\nWildcard mask: ' + intToIp(~mask >>> 0) + '\nUsable hosts: ' + hosts.toLocaleString() + '\nUsable range: ' + intToIp(first) + ' – ' + intToIp(last) + '\nTotal addresses: ' + Math.pow(2, 32 - pfx).toLocaleString() + '  ·  Prefix: /' + pfx);
        }
        cidr.addEventListener('input', calc); btn(br, 'Calculate subnet', calc); calc();
      }
      /* ---- Subnet split ---- */
      else if (op === 'subnet-split') {
        var base2 = txtIn('10.0.0.0/24', 'Base CIDR'); var newPfx = numIn(26, 1, 32);
        wrap.appendChild(field('Base CIDR', base2)); wrap.appendChild(field('New prefix length', newPfx));
        function calc() {
          var parts = base2.value.trim().split('/');
          var ip = ipToInt(parts[0]); var pfx = parseInt(parts[1], 10); var np = parseInt(newPfx.value, 10);
          if (ip == null || isNaN(pfx) || isNaN(np) || np <= pfx || np > 32) { setOut('New prefix must be larger than the base prefix (e.g. /24 → /26).'); return; }
          var mask = pfx === 0 ? 0 : (0xFFFFFFFF << (32 - pfx)) >>> 0;
          var net = (ip & mask) >>> 0;
          var count = Math.pow(2, np - pfx), size = Math.pow(2, 32 - np);
          if (count > 256) { setOut('That split makes ' + count + ' subnets — too many to list. Pick a closer prefix (max 256 shown).'); return; }
          var lines = [];
          for (var i = 0; i < count; i++) lines.push(intToIp(net + i * size) + '/' + np + '  (' + intToIp(net + i * size) + ' – ' + intToIp(net + (i + 1) * size - 1) + ')');
          setOut(count + ' subnets of /' + np + ' (' + size + ' addresses each):\n' + lines.join('\n'));
        }
        [base2, newPfx].forEach(function (i) { i.addEventListener('input', calc); });
        btn(br, 'Split subnet', calc); calc();
      }
      /* ---- IP range to CIDR ---- */
      else if (op === 'ip-range') {
        var startIp = txtIn('192.168.1.0', 'Start IP'); var endIp = txtIn('192.168.1.255', 'End IP');
        wrap.appendChild(field('Start IP', startIp)); wrap.appendChild(field('End IP', endIp));
        function calc() {
          var s = ipToInt(startIp.value), e = ipToInt(endIp.value);
          if (s == null || e == null || e < s) { setOut('Enter a valid range with end ≥ start.'); return; }
          var cidrs = [];
          var cur2 = s;
          while (cur2 <= e) {
            var lowBit = cur2 === 0 ? 0 : cur2 & -cur2;
            var align = lowBit === 0 ? 0 : 32 - Math.floor(Math.log2(lowBit));
            var remaining = e - cur2 + 1; var maxPfx = 32 - Math.floor(Math.log2(remaining));
            var pfx = Math.max(align, maxPfx);
            cidrs.push(intToIp(cur2) + '/' + pfx);
            cur2 += Math.pow(2, 32 - pfx);
          }
          setOut(cidrs.length + ' CIDR block(s) covering ' + intToIp(s) + ' – ' + intToIp(e) + ':\n' + cidrs.join('\n'));
        }
        [startIp, endIp].forEach(function (i) { i.addEventListener('input', calc); });
        btn(br, 'Convert range to CIDR', calc); calc();
      }
      /* ---- IPv6 ---- */
      else if (op === 'ipv6') {
        var v6 = txtIn('2001:db8::1', 'IPv6 address');
        wrap.appendChild(field('IPv6 address', v6));
        function parseV6(s) {
          s = s.trim().toLowerCase();
          var parts = s.split('::');
          if (parts.length > 2) return null;
          function expandSide(x) { return x ? x.split(':') : []; }
          var left = expandSide(parts[0]), right = parts.length === 2 ? expandSide(parts[1]) : [];
          // handle embedded IPv4
          function fix(arr) {
            var out2 = [];
            arr.forEach(function (g) {
              if (g.indexOf('.') !== -1) { var n = ipToInt(g); if (n == null) throw new Error('bad IPv4'); out2.push(((n >>> 16) & 0xffff).toString(16), (n & 0xffff).toString(16)); }
              else out2.push(g);
            });
            return out2;
          }
          try { left = fix(left); right = fix(right); } catch (e) { return null; }
          if (parts.length === 1 && left.length !== 8) return null;
          if (parts.length === 2 && left.length + right.length > 7) return null;
          var zeros = 8 - left.length - right.length;
          var groups = left.concat(new Array(zeros).fill('0'), right);
          if (groups.length !== 8) return null;
          for (var i = 0; i < 8; i++) { if (!/^[0-9a-f]{1,4}$/.test(groups[i])) return null; groups[i] = parseInt(groups[i], 16); }
          return groups;
        }
        function calc() {
          var g = parseV6(v6.value);
          if (!g) { setOut('Not a valid IPv6 address.'); return; }
          var full = g.map(function (x) { return ('0000' + x.toString(16)).slice(-4); }).join(':');
          // compress longest zero run
          var best = -1, bestLen = 0, cur3 = -1, curLen = 0;
          g.forEach(function (x, i) {
            if (x === 0) { if (cur3 < 0) { cur3 = i; curLen = 1; } else curLen++; if (curLen > bestLen) { best = cur3; bestLen = curLen; } }
            else { cur3 = -1; curLen = 0; }
          });
          var comp;
          if (bestLen >= 2) {
            var l = g.slice(0, best).map(function (x) { return x.toString(16); }).join(':');
            var r = g.slice(best + bestLen).map(function (x) { return x.toString(16); }).join(':');
            comp = l + '::' + r;
          } else comp = g.map(function (x) { return x.toString(16); }).join(':');
          var type = 'Global unicast';
          if (g[0] === 0 && g.slice(1).every(function (x) { return x === 0; })) type = 'Unspecified (::)';
          else if (g[0] === 0 && g[7] === 1) type = 'Loopback (::1)';
          else if ((g[0] & 0xffc0) === 0xfe80) type = 'Link-local (fe80::/10)';
          else if ((g[0] & 0xff00) === 0xfc00 || (g[0] & 0xff00) === 0xfd00) type = 'Unique local (fc00::/7)';
          else if ((g[0] & 0xff00) === 0xff00) type = 'Multicast (ff00::/8)';
          else if (g[0] === 0x2001 && g[1] === 0xdb8) type = 'Documentation (2001:db8::/32)';
          setOut('Expanded: ' + full + '\nCompressed: ' + comp + '\nType: ' + type + '\nGroups: ' + g.map(function (x) { return '0x' + x.toString(16); }).join(' '));
        }
        v6.addEventListener('input', calc); btn(br, 'Analyse IPv6', calc); calc();
      }
      /* ---- IP convert ---- */
      else if (op === 'ip-convert') {
        var ipIn = txtIn('192.168.1.1', 'IPv4 address or integer');
        wrap.appendChild(field('IPv4 / integer', ipIn));
        function calc() {
          var s = ipIn.value.trim(); var n = null;
          if (/^\d+\.\d+\.\d+\.\d+$/.test(s)) n = ipToInt(s);
          else if (/^0x[0-9a-f]+$/i.test(s)) n = parseInt(s, 16);
          else if (/^\d+$/.test(s)) n = parseInt(s, 10);
          if (n == null || n < 0 || n > 4294967295) { setOut('Enter a valid IPv4 address or a 32-bit integer.'); return; }
          var ip = intToIp(n);
          var bin = n.toString(2).padStart(32, '0').match(/.{8}/g).join('.');
          setOut('IPv4: ' + ip + '\nInteger: ' + n + '\nHex: 0x' + ('00000000' + n.toString(16)).slice(-8) + '\nBinary: ' + bin + '\nIPv4-mapped IPv6: ::ffff:' + ip + '\nIPv6 (mapped, expanded): 0000:0000:0000:0000:0000:ffff:' + ('0000' + ((n >>> 16) & 0xffff).toString(16)).slice(-4) + ':' + ('0000' + (n & 0xffff).toString(16)).slice(-4));
        }
        ipIn.addEventListener('input', calc); btn(br, 'Convert', calc); calc();
      }
      /* ---- chmod ---- */
      else if (op === 'chmod') {
        var perms = ['r', 'w', 'x'];
        var who = ['Owner', 'Group', 'Others'];
        var boxes = [];
        who.forEach(function (w, wi) {
          var row = el('div', 'field-row'); row.appendChild(el('label', '', w));
          perms.forEach(function (p, pi) {
            var c = chk(p, pi < 2); row.appendChild(c.row); boxes.push(c.input);
          });
          wrap.appendChild(row);
        });
        var special = [chk('setuid (4)', false), chk('setgid (2)', false), chk('sticky (1)', false)];
        special.forEach(function (c) { wrap.appendChild(c.row); });
        var octIn = txtIn('644', 'Octal, e.g. 755');
        wrap.appendChild(field('Octal', octIn));
        var umaskIn = txtIn('022', 'Umask, e.g. 022');
        wrap.appendChild(field('Umask', umaskIn));
        function fromBoxes() {
          var vals = [0, 0, 0];
          for (var i = 0; i < 9; i++) if (boxes[i].checked) vals[Math.floor(i / 3)] += [4, 2, 1][i % 3];
          var sp = (special[0].input.checked ? 4 : 0) + (special[1].input.checked ? 2 : 0) + (special[2].input.checked ? 1 : 0);
          var oct = String(sp) + vals.join('');
          var sym = vals.map(function (v, i) { return [4, 2, 1].map(function (b, j) { return (v & b) ? perms[j] : '-'; }).join(''); }).join('');
          var um = parseInt(umaskIn.value, 8);
          var eff = isNaN(um) ? '' : '\nWith umask ' + umaskIn.value + ': new files get ' + (0o666 & ~um).toString(8) + ', new directories get ' + (0o777 & ~um).toString(8) + '.';
          setOut('Octal: ' + oct + '  (chmod ' + oct + ')\nSymbolic: ' + sym + '  (chmod u=' + vals[0] + ',g=' + vals[1] + ',o=' + vals[2] + ' — as rwx: ' + sym.slice(0, 3) + ' ' + sym.slice(3, 6) + ' ' + sym.slice(6) + ')' + eff);
          octIn.value = oct;
        }
        boxes.concat(special.map(function (c) { return c.input; })).forEach(function (c) { c.addEventListener('change', fromBoxes); });
        umaskIn.addEventListener('input', fromBoxes);
        octIn.addEventListener('input', function () {
          var s = octIn.value.trim(); if (!/^[0-7]{3,4}$/.test(s)) return;
          if (s.length === 4) { special[0].input.checked = !!(parseInt(s[0], 10) & 4); special[1].input.checked = !!(parseInt(s[0], 10) & 2); special[2].input.checked = !!(parseInt(s[0], 10) & 1); s = s.slice(1); }
          for (var i = 0; i < 9; i++) boxes[i].checked = !!(parseInt(s[Math.floor(i / 3)], 10) & [4, 2, 1][i % 3]);
          fromBoxes();
        });
        btn(br, 'Calculate', fromBoxes); fromBoxes();
      }

      /* ---- curl-convert ---- */
      else if (op === 'curl-convert') {
        var curlIn = document.createElement('textarea'); curlIn.rows = 4;
        curlIn.value = 'curl -X POST https://api.example.com/users -H "Content-Type: application/json" -H "Authorization: Bearer TOKEN" -d \'{"name":"Jane"}\'';
        wrap.appendChild(field('curl command', curlIn));
        var lang = selIn([['fetch', 'JavaScript fetch'], ['axios', 'Axios'], ['python', 'Python (requests)'], ['go', 'Go (net/http)'], ['php', 'PHP (cURL)']], 'fetch');
        wrap.appendChild(field('Convert to', lang));
        function tokenize(s) {
          var toks = [], cur4 = '', q = null;
          for (var i = 0; i < s.length; i++) {
            var ch = s[i];
            if (q) { if (ch === q) q = null; else if (ch === '\\' && i + 1 < s.length) { cur4 += s[++i]; } else cur4 += ch; }
            else if (ch === '"' || ch === "'") q = ch;
            else if (/\s/.test(ch)) { if (cur4) { toks.push(cur4); cur4 = ''; } }
            else cur4 += ch;
          }
          if (cur4) toks.push(cur4);
          return toks;
        }
        function parseCurl(s) {
          var t = tokenize(s); var req = { method: 'GET', url: '', headers: {}, body: '', auth: '' };
          for (var i = 0; i < t.length; i++) {
            var a = t[i];
            if (a === 'curl') continue;
            else if (a === '-X' || a === '--request') req.method = (t[++i] || 'GET').toUpperCase();
            else if (a === '-H' || a === '--header') { var h = t[++i] || ''; var idx = h.indexOf(':'); if (idx > 0) req.headers[h.slice(0, idx).trim()] = h.slice(idx + 1).trim(); }
            else if (a === '-d' || a === '--data' || a === '--data-raw' || a === '--data-binary' || a === '--json') { req.body = t[++i] || ''; if (a === '--json') req.headers['Content-Type'] = 'application/json'; if (req.method === 'GET') req.method = 'POST'; }
            else if (a === '-u' || a === '--user') req.auth = t[++i] || '';
            else if (a === '--url') req.url = t[++i] || '';
            else if (a.indexOf('--') === 0) { /* ignore other flags */ if (['--compressed', '--insecure', '--silent', '--show-error'].indexOf(a) === -1) { /* unknown flag with value is skipped conservatively */ } }
            else if (a.charAt(0) !== '-') req.url = a;
          }
          return req;
        }
        function genCode(req, target) {
          var hdrs = JSON.stringify(req.headers, null, 2);
          if (target === 'fetch') {
            return 'fetch(' + JSON.stringify(req.url) + ', {\n  method: ' + JSON.stringify(req.method) + ',' + (Object.keys(req.headers).length ? '\n  headers: ' + hdrs + ',' : '') + (req.body ? '\n  body: ' + JSON.stringify(req.body) + ',' : '') + '\n})\n  .then(r => r.json())\n  .then(console.log);';
          }
          if (target === 'axios') {
            return 'axios({\n  method: ' + JSON.stringify(req.method.toLowerCase()) + ',\n  url: ' + JSON.stringify(req.url) + ',' + (Object.keys(req.headers).length ? '\n  headers: ' + hdrs + ',' : '') + (req.body ? '\n  data: ' + JSON.stringify(req.body) + ',' : '') + '\n});';
          }
          if (target === 'python') {
            var py = 'import requests\n\n';
            py += 'r = requests.' + req.method.toLowerCase() + '(' + JSON.stringify(req.url);
            if (Object.keys(req.headers).length) py += ', headers=' + JSON.stringify(req.headers);
            if (req.body) py += ', data=' + JSON.stringify(req.body);
            return py + ')\nprint(r.status_code)\nprint(r.text)';
          }
          if (target === 'go') {
            return 'package main\n\nimport (\n  "bytes"\n  "net/http"\n)\n\nfunc main() {\n' + (req.body ? '  body := bytes.NewBufferString(' + JSON.stringify(req.body) + ')\n' : '  var body *bytes.Buffer\n') + '  req, _ := http.NewRequest(' + JSON.stringify(req.method) + ', ' + JSON.stringify(req.url) + ', body)\n' + Object.keys(req.headers).map(function (k) { return '  req.Header.Set(' + JSON.stringify(k) + ', ' + JSON.stringify(req.headers[k]) + ')'; }).join('\n') + '\n  resp, _ := http.DefaultClient.Do(req)\n  defer resp.Body.Close()\n}';
          }
          return '<?php\n$ch = curl_init(' + JSON.stringify(req.url) + ');\ncurl_setopt($ch, CURLOPT_CUSTOMREQUEST, ' + JSON.stringify(req.method) + ');\n' + (req.body ? 'curl_setopt($ch, CURLOPT_POSTFIELDS, ' + JSON.stringify(req.body) + ');\n' : '') + 'curl_setopt($ch, CURLOPT_HTTPHEADER, [' + Object.keys(req.headers).map(function (k) { return JSON.stringify(k + ': ' + req.headers[k]); }).join(', ') + ']);\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\n$response = curl_exec($ch);\ncurl_close($ch);\necho $response;';
        }
        function conv() {
          try {
            var req = parseCurl(curlIn.value);
            if (!req.url) { setOut('Could not find a URL in that curl command.'); return; }
            setOut('Parsed: ' + req.method + ' ' + req.url + (req.auth ? '\nAuth: ' + req.auth : '') + '\n\n' + genCode(req, lang.value));
          } catch (e) { setOut('Could not parse: ' + e.message); }
        }
        [curlIn, lang].forEach(function (i) { i.addEventListener('input', conv); });
        btn(br, 'Convert', conv); conv();
        TH.showNotice(mountEl, 'Parses common curl flags (-X, -H, -d/--data, -u, --url). Multipart (-F), cookies and exotic flags are not converted.');
      }
      /* ---- request code generators: curl-gen / fetch-gen / axios-gen / httpie-gen ---- */
      else if (op === 'curl-gen' || op === 'fetch-gen' || op === 'axios-gen' || op === 'httpie-gen') {
        var method = selIn([['GET', 'GET'], ['POST', 'POST'], ['PUT', 'PUT'], ['PATCH', 'PATCH'], ['DELETE', 'DELETE']], 'GET');
        var urlIn = txtIn('https://api.example.com/users', 'Request URL');
        var hdrsIn = document.createElement('textarea'); hdrsIn.rows = 3; hdrsIn.value = 'Content-Type: application/json';
        var bodyIn = document.createElement('textarea'); bodyIn.rows = 4; bodyIn.value = '';
        wrap.appendChild(field('Method', method)); wrap.appendChild(field('URL', urlIn));
        wrap.appendChild(field('Headers (one per line, Key: value)', hdrsIn)); wrap.appendChild(field('Body', bodyIn));
        function getReq() {
          var headers = {};
          hdrsIn.value.split('\n').forEach(function (line) { var i = line.indexOf(':'); if (i > 0) headers[line.slice(0, i).trim()] = line.slice(i + 1).trim(); });
          return { method: method.value, url: urlIn.value.trim(), headers: headers, body: bodyIn.value };
        }
        function gen() {
          var r = getReq();
          if (!r.url) { setOut('Enter a URL.'); return; }
          if (op === 'curl-gen') {
            var c = 'curl -X ' + r.method + ' ' + JSON.stringify(r.url);
            Object.keys(r.headers).forEach(function (k) { c += ' -H ' + JSON.stringify(k + ': ' + r.headers[k]); });
            if (r.body) c += ' -d ' + JSON.stringify(r.body);
            setOut(c);
          } else if (op === 'fetch-gen') {
            setOut('fetch(' + JSON.stringify(r.url) + ', {\n  method: ' + JSON.stringify(r.method) + ',' + (Object.keys(r.headers).length ? '\n  headers: ' + JSON.stringify(r.headers, null, 2) + ',' : '') + (r.body ? '\n  body: ' + JSON.stringify(r.body) + ',' : '') + '\n})\n  .then(r => r.json())\n  .then(console.log);');
          } else if (op === 'axios-gen') {
            setOut('axios({\n  method: ' + JSON.stringify(r.method.toLowerCase()) + ',\n  url: ' + JSON.stringify(r.url) + ',' + (Object.keys(r.headers).length ? '\n  headers: ' + JSON.stringify(r.headers, null, 2) + ',' : '') + (r.body ? '\n  data: ' + JSON.stringify(r.body) + ',' : '') + '\n});');
          } else {
            var h = 'http ' + r.method + ' ' + r.url;
            Object.keys(r.headers).forEach(function (k) { h += ' ' + k + ':' + r.headers[k]; });
            if (r.body) h += " <<<'EOF'\n" + r.body + '\nEOF';
            setOut(h);
          }
        }
        [method, urlIn, hdrsIn, bodyIn].forEach(function (i) { i.addEventListener('input', gen); });
        btn(br, 'Generate', gen); gen();
      }
      /* ---- http-client ---- */
      else if (op === 'http-client') {
        TH.showNotice(mountEl, 'Requests run from your browser, so CORS applies: many APIs block browser-origin requests and will fail here even though the same request works from curl or a server. That is a browser security rule, not a bug in this tool.');
        var m2 = selIn([['GET', 'GET'], ['POST', 'POST'], ['PUT', 'PUT'], ['PATCH', 'PATCH'], ['DELETE', 'DELETE']], 'GET');
        var u2 = txtIn('https://httpbin.org/get', 'https://…');
        var h2 = document.createElement('textarea'); h2.rows = 3; h2.value = '';
        var b2 = document.createElement('textarea'); b2.rows = 4; b2.value = '';
        wrap.appendChild(field('Method', m2)); wrap.appendChild(field('URL', u2));
        wrap.appendChild(field('Headers (one per line, Key: value)', h2)); wrap.appendChild(field('Body', b2));
        btn(br, 'Send request', function () {
          setOut('Sending…');
          var headers = {};
          h2.value.split('\n').forEach(function (line) { var i = line.indexOf(':'); if (i > 0) headers[line.slice(0, i).trim()] = line.slice(i + 1).trim(); });
          var ctrl = new AbortController();
          var to = setTimeout(function () { ctrl.abort(); }, 30000);
          var t0 = Date.now();
          fetch(u2.value.trim(), { method: m2.value, headers: headers, body: (m2.value === 'GET' || m2.value === 'DELETE') && !b2.value ? undefined : b2.value || undefined, signal: ctrl.signal })
            .then(function (res) {
              clearTimeout(to);
              var hdrs = []; res.headers.forEach(function (v, k) { hdrs.push(k + ': ' + v); });
              return res.text().then(function (txt) {
                setOut('Status: ' + res.status + ' ' + res.statusText + '  (' + (Date.now() - t0) + ' ms)\n\nResponse headers:\n' + (hdrs.join('\n') || '(none visible — CORS may hide them)') + '\n\nBody:\n' + (txt.slice(0, 8000) || '(empty)'));
              });
            })
            .catch(function (e) {
              clearTimeout(to);
              setOut('Request failed: ' + e.message + '\n\nMost likely causes: the server does not allow browser-origin (CORS) requests, the URL is unreachable, or the page is not served over HTTPS. Try the same request in curl or the generated code tools.');
            });
        });
      }
      /* ---- user-agent ---- */
      else if (op === 'user-agent') {
        var ua = document.createElement('textarea'); ua.rows = 3; ua.value = navigator.userAgent;
        wrap.appendChild(field('User-Agent string', ua));
        btn(br, 'Use my current UA', function () { ua.value = navigator.userAgent; parse(); }, true);
        function parse() {
          var s = ua.value;
          var browser = 'Unknown', os = 'Unknown', device = 'Desktop';
          var m;
          if ((m = s.match(/(Edg|Edge)\/([\d.]+)/))) browser = 'Microsoft Edge ' + m[2];
          else if ((m = s.match(/OPR\/([\d.]+)/))) browser = 'Opera ' + m[1];
          else if ((m = s.match(/Chrome\/([\d.]+)/))) browser = 'Chrome ' + m[1];
          else if ((m = s.match(/Firefox\/([\d.]+)/))) browser = 'Firefox ' + m[1];
          else if ((m = s.match(/Version\/([\d.]+).*Safari/))) browser = 'Safari ' + m[1];
          if (/Windows NT 10/.test(s)) os = 'Windows 10/11';
          else if (/Windows NT/.test(s)) os = 'Windows';
          else if (/Mac OS X ([\d_]+)/.test(s)) os = 'macOS ' + (s.match(/Mac OS X ([\d_]+)/) || [])[1].replace(/_/g, '.');
          else if (/Android ([\d.]+)/.test(s)) os = 'Android ' + (s.match(/Android ([\d.]+)/) || [])[1];
          else if (/iPhone|iPad/.test(s)) os = 'iOS ' + ((s.match(/OS ([\d_]+)/) || [])[1] || '').replace(/_/g, '.');
          else if (/Linux/.test(s)) os = 'Linux';
          if (/Mobile|Android|iPhone/.test(s)) device = /iPad|Tablet/.test(s) ? 'Tablet' : 'Mobile';
          var engine = /AppleWebKit/.test(s) ? 'WebKit/Blink' : /Gecko/.test(s) ? 'Gecko' : 'Unknown';
          setOut('Browser: ' + browser + '\nOS: ' + os + '\nDevice: ' + device + '\nEngine: ' + engine + '\n\nFull string:\n' + s);
        }
        ua.addEventListener('input', parse); btn(br, 'Parse', parse); parse();
      }
      /* ---- browser-info ---- */
      else if (op === 'browser-info') {
        function info() {
          var lines = [
            'User agent: ' + navigator.userAgent,
            'Language: ' + navigator.language + '  ·  Languages: ' + (navigator.languages || []).join(', '),
            'Platform: ' + navigator.platform,
            'Online: ' + navigator.onLine,
            'Cookies enabled: ' + navigator.cookieEnabled,
            'Hardware concurrency (CPU cores): ' + (navigator.hardwareConcurrency || 'unknown'),
            'Device memory: ' + (navigator.deviceMemory ? navigator.deviceMemory + ' GB (approx.)' : 'unknown'),
            'Screen: ' + screen.width + '×' + screen.height + '  ·  Available: ' + screen.availWidth + '×' + screen.availHeight,
            'Viewport: ' + window.innerWidth + '×' + window.innerHeight + '  ·  Device pixel ratio: ' + window.devicePixelRatio,
            'Colour depth: ' + screen.colorDepth + '-bit',
            'Touch points: ' + (navigator.maxTouchPoints || 0),
            'Do Not Track: ' + (navigator.doNotTrack || 'unset'),
            'Timezone: ' + Intl.DateTimeFormat().resolvedOptions().timeZone,
            'Features: clipboard=' + !!navigator.clipboard + ', serviceWorker=' + ('serviceWorker' in navigator) + ', geolocation=' + ('geolocation' in navigator) + ', WebCrypto=' + !!window.crypto.subtle + ', WebGL=' + (function () { try { return !!document.createElement('canvas').getContext('webgl'); } catch (e) { return false; } })()
          ];
          setOut(lines.join('\n'));
        }
        btn(br, 'Refresh info', info); info();
      }
      /* ---- keyboard ---- */
      else if (op === 'keyboard') {
        var focusBox = el('div', 'dropzone', 'Click here, then press any key — its details appear below.');
        focusBox.tabIndex = 0; focusBox.style.cssText = 'border:2px dashed #999;border-radius:8px;padding:24px;text-align:center;cursor:pointer;outline:none;';
        wrap.appendChild(focusBox);
        var hist2 = el('div', 'output-box mono', 'No keys pressed yet.'); wrap.appendChild(hist2);
        var keys = [];
        focusBox.addEventListener('keydown', function (e) {
          e.preventDefault();
          var desc = 'key: "' + e.key + '"  ·  code: ' + e.code + '  ·  keyCode: ' + e.keyCode +
            '  ·  modifiers: ' + [e.ctrlKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', e.metaKey ? 'Meta' : ''].filter(Boolean).join('+') + '  ·  repeat: ' + e.repeat;
          keys.unshift(desc); keys = keys.slice(0, 12);
          hist2.textContent = keys.join('\n');
          setOut(desc);
        });
        focusBox.addEventListener('click', function () { focusBox.focus(); });
        TH.showNotice(mountEl, 'Common shortcuts: Ctrl+C copy · Ctrl+V paste · Ctrl+Z undo · Ctrl+S save · Ctrl+F find · Alt+Tab switch app · Ctrl+Shift+T reopen closed tab · Ctrl+W close tab.');
      }
      /* ---- github-url ---- */
      else if (op === 'github-url') {
        var gh = txtIn('https://github.com/Parithosh-Varma/Sentinelrt/blob/main/README.md', 'GitHub URL');
        wrap.appendChild(field('GitHub URL', gh));
        function parse() {
          var s = gh.value.trim();
          var m = s.match(/^https?:\/\/github\.com\/([^\/\s]+)\/([^\/\s#?]+)(?:\/(blob|tree|raw)\/([^\/\s]+)\/?(.*))?/);
          if (!m) { setOut('Enter a github.com URL, e.g. https://github.com/owner/repo'); return; }
          var owner = m[1], repo = m[2].replace(/\.git$/, ''), kind2 = m[3], branch = m[4] || 'main', path = (m[5] || '').replace(/[#?].*$/, '');
          var lines = ['Owner: ' + owner, 'Repository: ' + repo, 'Branch: ' + branch + (kind2 ? '' : ' (assumed "main" — not in URL)')];
          if (path) lines.push('Path: ' + path);
          lines.push('', 'Clone (HTTPS): https://github.com/' + owner + '/' + repo + '.git');
          lines.push('Clone (SSH): git@github.com:' + owner + '/' + repo + '.git');
          lines.push('Repository: https://github.com/' + owner + '/' + repo);
          lines.push('ZIP download: https://github.com/' + owner + '/' + repo + '/archive/refs/heads/' + branch + '.zip');
          if (path) {
            lines.push('Raw file: https://raw.githubusercontent.com/' + owner + '/' + repo + '/' + branch + '/' + path);
            lines.push('File page: https://github.com/' + owner + '/' + repo + '/blob/' + branch + '/' + path);
          }
          setOut(lines.join('\n'));
        }
        gh.addEventListener('input', parse); btn(br, 'Parse URL', parse); parse();
      }
      /* ---- semver ---- */
      else if (op === 'semver') {
        var v1 = txtIn('1.2.3', 'Version, e.g. 1.2.3-alpha.1+build');
        var v2 = txtIn('1.3.0', 'Version to compare against');
        var range = txtIn('^1.2.0', 'npm range, e.g. ^1.2.0, ~1.2.3, >=1.0.0 <2.0.0');
        wrap.appendChild(field('Version', v1)); wrap.appendChild(field('Compare with', v2)); wrap.appendChild(field('Range check', range));
        function parseV(s) {
          var m = String(s).trim().match(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:[0-9A-Za-z-]+)(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/);
          if (!m) return null;
          return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.') : [], build: m[5] || '' };
        }
        function cmp(a, b) {
          if (a.major !== b.major) return a.major - b.major;
          if (a.minor !== b.minor) return a.minor - b.minor;
          if (a.patch !== b.patch) return a.patch - b.patch;
          if (!a.pre.length && !b.pre.length) return 0;
          if (!a.pre.length) return 1;
          if (!b.pre.length) return -1;
          for (var i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
            if (a.pre[i] == null) return -1; if (b.pre[i] == null) return 1;
            var an = /^\d+$/.test(a.pre[i]), bn = /^\d+$/.test(b.pre[i]);
            if (an && bn) { var d = +a.pre[i] - +b.pre[i]; if (d) return d; }
            else if (an) return -1; else if (bn) return 1;
            else if (a.pre[i] !== b.pre[i]) return a.pre[i] < b.pre[i] ? -1 : 1;
          }
          return 0;
        }
        function satisfies(v, r) {
          r = r.trim();
          if (!r || r === '*' || r === 'x' || r === 'X') return true;
          var parts = r.split('||').map(function (x) { return x.trim(); });
          return parts.some(function (alt) {
            return alt.split(/\s+/).every(function (cond) {
              var m = cond.match(/^(>=|<=|>|<|=|\^|~)?v?(.+)$/);
              if (!m) return false;
              var op2 = m[1] || '=', target = parseV(m[2]);
              if (!target) {
                // wildcard like 1.2.x
                var mm = m[2].match(/^(\d+)(?:\.(\d+))?(?:\.[xX*])?$/);
                if (!mm) return false;
                if (mm[2] != null) return v.major === +mm[1] && v.minor === +mm[2];
                return v.major === +mm[1];
              }
              var c = cmp(v, target);
              if (op2 === '^') return v.major === target.major && c >= 0 && (target.major > 0 || (v.minor === target.minor && c >= 0));
              if (op2 === '~') return v.major === target.major && v.minor === target.minor && c >= 0;
              if (op2 === '>=') return c >= 0; if (op2 === '<=') return c <= 0;
              if (op2 === '>') return c > 0; if (op2 === '<') return c < 0;
              return c === 0;
            });
          });
        }
        function calc() {
          var a = parseV(v1.value), b = parseV(v2.value);
          if (!a) { setOut('Version is not valid semver (expected MAJOR.MINOR.PATCH, e.g. 1.2.3).'); return; }
          var c = b ? cmp(a, b) : 0;
          var lines = [
            'Parsed: major=' + a.major + ', minor=' + a.minor + ', patch=' + a.patch + (a.pre.length ? ', prerelease=' + a.pre.join('.') : ', no prerelease') + (a.build ? ', build=' + a.build : ''),
            '',
            'Bumps from ' + v1.value + ':',
            '  major → ' + (a.major + 1) + '.0.0',
            '  minor → ' + a.major + '.' + (a.minor + 1) + '.0',
            '  patch → ' + a.major + '.' + a.minor + '.' + (a.patch + 1),
            '  prerelease → ' + a.major + '.' + a.minor + '.' + (a.patch + 1) + '-0'
          ];
          if (b) lines.push('', 'Compare ' + v1.value + ' vs ' + v2.value + ': ' + (c === 0 ? 'equal' : c < 0 ? v1.value + ' is OLDER' : v1.value + ' is NEWER'));
          lines.push('', 'Range "' + range.value + '": ' + (satisfies(a, range.value) ? 'SATISFIED ✓ — ' + v1.value + ' matches' : 'NOT satisfied ✗'));
          setOut(lines.join('\n'));
        }
        [v1, v2, range].forEach(function (i) { i.addEventListener('input', calc); });
        btn(br, 'Parse / compare / bump', calc); calc();
      }
    }
  };
})();
