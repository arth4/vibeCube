// Simulates the phone UI flow in Node: stubs DOM + Worker, runs the REAL ui.js
// with the REAL cubelib, fires the "Test: random cube" button, and verifies the
// result screen actually gets populated (title, moves, front view, net, stepper)
// and that the answer solves the state. Catches wiring bugs like onDone(d) vs
// onDone(d.sol, d.seed, ...).
const fs = require('fs');

// ---------- minimal DOM stub ----------
function ctxStub(canvas) {
  const c = {};
  const count = (n) => { canvas._draws = (canvas._draws || 0) + n; };
  c.clearRect = () => {}; c.fillRect = () => count(1); c.strokeRect = () => count(1);
  c.beginPath = () => {}; c.moveTo = () => {}; c.lineTo = () => {}; c.arcTo = () => {};
  c.arc = () => {}; c.closePath = () => {}; c.fill = () => count(1); c.stroke = () => {};
  c.drawImage = () => {}; c.fillText = () => {}; c.strokeText = () => {};
  return c;
}
const els = {};
function makeEl(id) {
  const el = {
    id, style: {}, textContent: '', innerHTML: '', className: '', children: [], _handlers: {},
    width: 0, height: 0,
    appendChild(ch) { el.children.push(ch); },
    addEventListener(t, fn) { el._handlers[t] = fn; },
    getContext() { return el._ctx || (el._ctx = ctxStub(el)); },
  };
  return el;
}
global.document = {
  getElementById: (id) => els[id] || (els[id] = makeEl(id)),
  createElement: (t) => makeEl('dyn_' + t),
  scripts: [],
};
global.window = global;
global.requestAnimationFrame = (fn) => setTimeout(fn, 16);

// real cubelib on window (main-thread instance) + the string build.js embeds
eval(fs.readFileSync(__dirname + '/../src/cubelib.js', 'utf8'));
global.__CUBLIB_SRC = fs.readFileSync(__dirname + '/../src/cubelib.js', 'utf8');

// ---------- fake Worker executing the real worker source ----------
let lastBlobSrc = null;
global.Blob = class { constructor(parts) { lastBlobSrc = parts.join(''); } };
global.URL = { createObjectURL: () => 'blob:fake' };
global.Worker = class {
  constructor() {
    const src = lastBlobSrc;
    this.onmessage = null; this.onerror = null;
    const self = { postMessage: (m) => setTimeout(() => this.onmessage && this.onmessage({ data: m }), 0) };
    const run = (s) => { eval(src); }; // direct eval: `self` resolves to the fake self
    run(self);
    self.cubelib = globalThis.cubelib; // real worker: IIFE attaches to self (globalThis)
    this._self = self;
  }
  postMessage(d) { setTimeout(() => this._self.onmessage && this._self.onmessage({ data: d }), 0); }
};

// ---------- run the real ui.js ----------
eval(fs.readFileSync(__dirname + '/../src/ui.js', 'utf8'));
const cl = globalThis.cubelib;
function applySeq(a, sol) {
  a = a.split('');
  for (const tok of sol.split(' ')) a = cl.applyMovePerm(a, cl.MOVES.find(m => m.name === tok).perm);
  return a.join('');
}
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let failed = 0;
const check = (cond, what) => { console.log((cond ? 'ok   ' : 'FAIL ') + what); if (!cond) failed = 1; };

(async () => {
  check(typeof els.testBtn.onclick === 'function', 'test button wired');
  // deterministic scramble: an unlucky fully-random state can exceed the 10 s solve
  // budget on a loaded machine and make this test flaky. The solver itself is
  // tested under real load by test_cubelib.js and worker_sim.js.
  let seed = 1234; // picked so randomState() is a 7-move solve (see test/_seedpick.js)
  Math.random = function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  els.testBtn.onclick(); // "Test: random cube"
  let state = null;
  for (let i = 0; i < 1500; i++) { // 150 s cap (first solve = table build + up to 10 s budget;
    await wait(100);               // the build is slow on a RAM-starved machine)
    if (els.result.style.display === 'flex') { state = els.resMeta.textContent; break; }
    if (els.msg.textContent === 'Solver error') { console.log('worker said:', els.hint.textContent); break; }
  }
  check(els.result.style.display === 'flex', 'result screen shown (no error, in time)'
    + ' [status was: ' + JSON.stringify(els.msg.textContent) + ' / ' + JSON.stringify(els.hint.textContent) + ']');
  const title = els.resTitle ? els.resTitle.textContent : '(never set)';
  check(/^Solution · \d+ moves · (optimal|best within 10s|near-optimal)/.test(title),
    'title: ' + JSON.stringify(title));
  const sol = els.moves ? els.moves.textContent : '';
  check(typeof sol === 'string' && sol.length > 0, 'moves listed: ' + JSON.stringify(sol));
  check(els.frontBefore && els.frontBefore._draws > 0, 'current-state view drawn (' + ((els.frontBefore || {})._draws || 0) + ' fills)');
  check(els.frontAfter && els.frontAfter._draws > 0, 'after-state view drawn (' + ((els.frontAfter || {})._draws || 0) + ' fills)');
  check(els.net && els.net._draws > 0, 'net drawn (' + ((els.net || {})._draws || 0) + ' fills)');
  check(els.stepCount && els.stepCount.textContent.length > 0, 'stepper counter: ' + JSON.stringify(els.stepCount ? els.stepCount.textContent : ''));
  if (state && sol) check(cl.isSolved(applySeq(state, sol)), 'solution round-trips to solved');
  if (!failed) { // one tap advances the stepper (only meaningful if the result rendered)
    const before = els.stepCount.textContent;
    els.stepCard._handlers.click({ target: {} });
    check(els.stepCount.textContent !== before, 'tap advances stepper (' + before + ' -> ' + els.stepCount.textContent + ')');
  }
  // play auto-advances one step per PLAY_MS; pause stops it (needs 3+ moves)
  const PLAY_MS = 3000; // keep in sync with ui.js
  const pm = /^(\d+) \/ (\d+)$/.exec(els.stepCount ? els.stepCount.textContent : '');
  if (!failed && pm && Number(pm[2]) >= 3) {
    els.playBtn._handlers.click({ target: {} }); // play
    await wait(PLAY_MS + 800);
    const afterPlay = els.stepCount.textContent;
    els.playBtn._handlers.click({ target: {} }); // pause
    await wait(PLAY_MS + 800);
    check(afterPlay !== pm[1] + ' / ' + pm[2], 'play advanced a step (' + pm[1] + '/' + pm[2] + ' -> ' + afterPlay + ')');
    check(els.stepCount.textContent === afterPlay, 'pause stops auto-advance (stayed at ' + afterPlay + ')');
  } else if (!failed) {
    console.log('ok   (play test skipped: too few moves)');
  }
  console.log(failed ? 'UI SIM FAILED' : 'UI SIM PASSED');
  process.exit(failed);
})();
