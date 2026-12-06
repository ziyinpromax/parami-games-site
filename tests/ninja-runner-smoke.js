// Headless smoke test for ninja-runner.html — no browser, no jsdom.
// Node vm + faithful DOM stub; the real THREE runs (WebGLRenderer throws
// -> null, which the game guards). Run: node tests/ninja-runner-smoke.js
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const ROOT = path.join(__dirname, '..');
let failures = 0;
let checks = 0;
function check(name, ok, extra) {
  checks++;
  if (ok) { console.log('ok   - ' + name); }
  else { failures++; console.log('FAIL - ' + name + (extra ? ' :: ' + extra : '')); }
}

// ---------- DOM stub ----------
function makeEl(id) {
  const el = {
    id: id || '',
    style: {},
    textContent: '',
    innerHTML: '',
    clientWidth: 360,
    clientHeight: 600,
    width: 360,
    height: 600,
    _handlers: {},
    _attrs: {},
    _qs: [],
    classList: {
      _s: {},
      add: function (c) { this._s[c] = true; },
      remove: function (c) { delete this._s[c]; },
      contains: function (c) { return !!this._s[c]; }
    },
    addEventListener: function (t, fn) { (this._handlers[t] = this._handlers[t] || []).push(fn); },
    removeEventListener: function () {},
    getAttribute: function (k) { return (k in this._attrs) ? this._attrs[k] : null; },
    setAttribute: function (k, v) { this._attrs[k] = v; },
    querySelectorAll: function () { return this._qs; },
    // Like a real browser: 2D canvas works even when WebGL does not.
    // WebGL contexts return null so THREE.WebGLRenderer throws (caught
    // by G3.renderer -> null renderer, guarded game logic still runs).
    getContext: function (type) {
      if (type === '2d') {
        return {
          fillStyle: '',
          fillRect: function () {},
          createLinearGradient: function () { return { addColorStop: function () {} }; },
          save: function () {}, restore: function () {}, translate: function () {},
          rotate: function () {}, beginPath: function () {}, moveTo: function () {},
          lineTo: function () {}, stroke: function () {}, fillText: function () {}
        };
      }
      return null;
    },
    appendChild: function () {},
    removeChild: function () {}
  };
  return el;
}
const els = {};
function el(id) {
  if (!els[id]) els[id] = makeEl(id);
  return els[id];
}
// picker buttons (5 ninjas) for the pick overlay
const PK_IDS = ['moe', 'mee', 'ye', 'mye', 'hnin'];
const pkBtns = PK_IDS.map(function (id) {
  const b = makeEl('pk-' + id);
  b._attrs['data-ninja'] = id;
  return b;
});
el('pick')._qs = pkBtns;

const store = {};
const sandbox = {
  console: console,
  setTimeout: setTimeout,
  clearTimeout: clearTimeout,
  navigator: { userAgent: 'node-smoke-test' },
  devicePixelRatio: 1,
  localStorage: {
    getItem: function (k) { return (k in store) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
  },
  requestAnimationFrame: function () { return 0; },
  cancelAnimationFrame: function () {},
  document: {
    getElementById: function (id) { return el(id); },
    createElement: function (tag) { return makeEl(tag); },
    addEventListener: function () {},
    querySelectorAll: function () { return []; }
  }
};
sandbox.window = sandbox;
sandbox.global = sandbox;
vm.createContext(sandbox);

function runFile(file, label) {
  const code = fs.readFileSync(path.join(ROOT, file), 'utf8');
  try {
    vm.runInContext(code, sandbox, { filename: file });
    return { ok: true, code: code };
  } catch (e) {
    return { ok: false, error: e, code: code };
  }
}

// ---------- 1. vendored Three.js loads ----------
const three = runFile('lib/three.min.js', 'three');
check('lib/three.min.js loads without throwing', three.ok, three.error && three.error.stack);
check('THREE global exists with REVISION 128', sandbox.THREE && sandbox.THREE.REVISION === '128',
  'got ' + (sandbox.THREE && sandbox.THREE.REVISION));

// ---------- 2. shared helper loads ----------
const g3 = runFile('lib/g3.js', 'g3');
check('lib/g3.js loads without throwing', g3.ok, g3.error && g3.error.stack);
check('window.G3 exists with swipe helper', !!(sandbox.G3 && typeof sandbox.G3.swipe === 'function'));

// ---------- 3. static checks on the page ----------
const html = fs.readFileSync(path.join(ROOT, 'ninja-runner.html'), 'utf8');
check('no external URLs in ninja-runner.html', !/https?:\/\//.test(html),
  (html.match(/https?:\/\/[^"'\s]*/g) || []).join(', '));
check('no protocol-relative CDN refs', !/src="\/\//.test(html) && !/href="\/\//.test(html));
check('loads vendored three.min.js only', /<script src="lib\/three\.min\.js"><\/script>/.test(html));
check('loads vendored g3.js', /<script src="lib\/g3\.js"><\/script>/.test(html));
check('no customize dependency (standalone)', !/custom\.js/.test(html));
check('no third-party character names or brand names',
  !/\b(Lloyd|Kai|Cole|Zane|Jay|Ninjago|LEGO)\b/i.test(html));
check('5 ninja picker buttons present', (html.match(/data-ninja="/g) || []).length === 5);
check('no fake player counts', !/players online|playing now|live players/i.test(html));

// ---------- 4. inline script syntax + boot ----------
const inlineMatch = html.match(/<script>([\s\S]*?)<\/script>/);
check('inline game script found', !!inlineMatch);
let bootOk = false, bootErr = null;
if (inlineMatch) {
  try {
    new vm.Script(inlineMatch[1], { filename: 'ninja-runner-inline.js' });
    check('inline script parses (syntax ok)', true);
  } catch (e) {
    check('inline script parses (syntax ok)', false, e.message);
  }
  try {
    vm.runInContext(inlineMatch[1], sandbox, { filename: 'ninja-runner-inline.js' });
    bootOk = true;
  } catch (e) {
    bootErr = e;
  }
}
check('page boots headless without throwing', bootOk, bootErr && bootErr.stack);

const G = sandbox.__game;
check('window.__game hook exists', !!G);
if (G) {
  check('5 ninjas listed, default is moe (green)',
    Array.isArray(G.ninjas) && G.ninjas.length === 5 &&
    G.ninjas.map(function (n) { return n.id; }).join(',') === 'moe,mee,ye,mye,hnin' &&
    G.state.ninja === 'moe');
  check('game waits at picker (not running before pick)', G.state.running === false);
  check('3 missions rendered', (el('missions').innerHTML.match(/ဒင်္ဂါး|မီတာ|ကပ်ပြီး/g) || []).length === 3,
    el('missions').innerHTML);

  // ---------- 5. start + countdown + score ----------
  G.start();
  // reset() runs one update step immediately via loop(), so the countdown
  // has already ticked 180 -> 179 — same as the runner.
  check('start() begins run with 3-2-1 countdown', G.state.running === true && G.state.countdown >= 179 && G.state.countdown <= 180,
    'countdown=' + G.state.countdown);
  G.update(200);
  check('countdown finishes and score advances', G.state.countdown === 0 && G.state.score > 0 && G.state.meters > 0,
    'score=' + G.state.score + ' meters=' + G.state.meters);

  // ---------- 6. controls ----------
  G.clearObstacles();
  G.moveLeft();
  G.update(1);
  check('moveLeft switches to lane 0', G.state.lane === 0);
  G.moveRight();
  G.update(1);
  check('moveRight switches to lane 1', G.state.lane === 1);
  G.moveRight();
  G.update(1);
  check('moveRight switches to lane 2', G.state.lane === 2);
  G.moveLeft();
  G.update(1);
  check('moveLeft back to lane 1', G.state.lane === 1);
  G.jump();
  G.update(5);
  check('jump lifts the ninja', G.state.playerY > 0, 'playerY=' + G.state.playerY);
  G.update(40);
  check('ninja lands again', G.state.playerY === 0);
  G.slide();
  G.update(1);
  check('slide sets sliding pose', G.state.sliding === true);

  // ---------- 7. spawns ----------
  const c0 = G.counts();
  G.spawnObstacle('spike', 0);
  G.spawnObstacle('snake', 1);
  G.spawnObstacle('beam', 2);
  G.spawnObstacle('barrier', 0);
  G.spawnObstacle('boulder', 2);
  G.spawnCoins(1);
  G.spawnShield(1, -3);
  const c1 = G.counts();
  check('spawnObstacle covers all 5 types', c1.obs - c0.obs === 5, JSON.stringify(c1));
  check('spawnCoins adds 5 coins', c1.coins - c0.coins === 5);
  check('spawnShield adds a pickup', c1.shields - c0.shields === 1);

  // ---------- 8. coin collection ----------
  G.start();
  G.clearObstacles();
  G.spawnCoins(1);
  let gotCoin = false;
  for (let i = 0; i < 600 && !gotCoin; i++) {
    G.update(1);
    if (i % 25 === 0) G.clearObstacles();
    if (G.state.coins > 0) gotCoin = true;
  }
  check('coins are collected when run through', gotCoin, 'coins=' + G.state.coins);

  // ---------- 9. shield pickup ----------
  G.start();
  G.clearObstacles();
  G.spawnShield(1, -3);
  let gotShield = false;
  for (let i = 0; i < 300 && !gotShield; i++) {
    G.update(1);
    if (G.state.shield) gotShield = true;
  }
  check('shield pickup grants a shield', gotShield);

  // ---------- 10. boulder crash -> game over -> restart ----------
  G.start();
  G.clearObstacles();
  G.spawnObstacle('boulder', 1);
  let crashed = false;
  for (let i = 0; i < 900 && !crashed; i++) {
    G.update(1);
    if (G.state.gameOver) crashed = true;
  }
  check('rolling boulder in the player lane ends the game', crashed);
  check('game-over overlay shown', el('over').style.display === 'block');
  G.start();
  check('restart works after game over', G.state.running === true && G.state.gameOver === false && G.state.score === 0);

  // ---------- 11. snake crash ----------
  G.start();
  G.clearObstacles();
  G.spawnObstacle('snake', 1);
  let snakeCrash = false;
  for (let i = 0; i < 900 && !snakeCrash; i++) {
    G.update(1);
    if (G.state.gameOver) snakeCrash = true;
  }
  check('snake in the player lane ends the game', snakeCrash);

  // ---------- 12. ninja picker ----------
  G.start();
  const picked = G.pick('hnin');
  check('pick("hnin") switches to the white ice ninja', picked === true && G.state.ninja === 'hnin');
  check('pick of an unknown id is rejected', G.pick('nope') === false && G.state.ninja === 'hnin');

  // ---------- 13. mute toggle ----------
  const m1 = G.toggleMute();
  const m2 = G.toggleMute();
  check('mute toggle flips twice and persists', m1 === true && m2 === false && store['parami-ninja-muted'] === '0');
}

console.log('\n' + checks + ' checks, ' + failures + ' failures');
process.exit(failures ? 1 : 0);
