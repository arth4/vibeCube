// Camera-path regression + FULL-SCAN smoke test: drives the REAL ui.js flow
// (begin -> loop -> frame -> tap -> capture -> finish -> worker solve -> result)
// with a synthetic phone camera. Catches the ImageData-vs-pixel-array bug, and
// end-to-end: 6 taps on a 3-move-scrambled cube must land on the result screen
// with a working solution — nothing in the scan->solve path may fail silently.
// Run: node test\cam_sim.js
const fs = require('fs');

const HEX = { W: [244, 244, 236], Y: [255, 213, 0], O: [255, 123, 0], R: [211, 47, 47], G: [30, 158, 48], B: [21, 101, 192] };
let currentGrid = null;  // 9-char grid, row-major = the camera view of the face
let renderDim = 1;       // scene brightness factor (dim-room regression)
let renderCast = [1, 1, 1]; // per-channel light cast (warm-room regression)
function renderGrid(grid, w, h, dim) {
  const data = new Uint8ClampedArray(w * h * 4);
  const face = 0.58 * Math.min(w, h), d3 = face / 3, half = face / 2, cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = [200, 190, 170]; // bright warm wall
    if (grid) {
      const dx = x - cx, dy = y - cy;
      if (Math.abs(dx) <= half && Math.abs(dy) <= half) {
        const col = Math.min(2, Math.max(0, Math.floor((dx + half) / d3)));
        const row = Math.min(2, Math.max(0, Math.floor((dy + half) / d3)));
        c = HEX[grid[row * 3 + col]] || [12, 10, 8]; // unknown char = a shadowed (dark) sticker
      }
    }
    if (dim) { c = [c[0] * dim, c[1] * dim, c[2] * dim]; }
    if (renderCast[0] !== 1 || renderCast[1] !== 1 || renderCast[2] !== 1) {
      c = [c[0] * renderCast[0], c[1] * renderCast[1], c[2] * renderCast[2]];
    }
    const i = (y * w + x) * 4;
    data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
  }
  return { data, width: w, height: h };
}

// ---------- minimal DOM stub (canvas getImageData returns the synthetic frame) ----------
function ctxStub(canvas) {
  const c = {};
  c.clearRect = () => {}; c.fillRect = () => {}; c.strokeRect = () => {};
  c.beginPath = () => {}; c.moveTo = () => {}; c.lineTo = () => {}; c.arcTo = () => {};
  c.arc = () => {}; c.closePath = () => {}; c.fill = () => {}; c.stroke = () => {};
  c.drawImage = () => {}; c.fillText = () => {}; c.strokeText = () => {};
  c.getImageData = (x, y, w, h) => renderGrid(currentGrid, w, h, renderDim);
  return c;
}
const els = {};
function makeEl(id) {
  let _html = '';
  const el = {
    id, style: {}, textContent: '', className: '', children: [],
    get innerHTML() { return _html; },
    set innerHTML(v) { _html = v; if (v === '') el.children.length = 0; },
    width: 0, height: 0, clientWidth: 360, clientHeight: 640,
    appendChild(ch) { el.children.push(ch); },
    addEventListener(t, fn) { el._handlers = el._handlers || {}; el._handlers[t] = fn; },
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

// fake video (portrait 1080x1920, 360x640 element -> the whole sensor is visible)
const video = makeEl('video');
video.videoWidth = 1080; video.videoHeight = 1920;
video.play = () => {};
els.video = video;
global.navigator = { mediaDevices: { getUserMedia: () => Promise.resolve({ getTracks: () => [] }) } };

// ---------- fake Worker executing the REAL worker source (same as ui_sim) ----------
let lastBlobSrc = null;
global.Blob = class { constructor(parts) { lastBlobSrc = parts.join(''); } };
global.URL = { createObjectURL: () => 'blob:fake' };
global.Worker = class {
  constructor() {
    const src = lastBlobSrc;
    this.onmessage = null; this.onerror = null;
    const self = { postMessage: (m) => setTimeout(() => this.onmessage && this.onmessage({ data: m }), 0) };
    eval(src); // `self` inside the pump resolves to the fake self
    self.cubelib = globalThis.cubelib;
    this._self = self;
  }
  postMessage(d) { setTimeout(() => this._self.onmessage && this._self.onmessage({ data: d }), 0); }
};
global.__CUBLIB_SRC = fs.readFileSync(__dirname + '/../src/cubelib.js', 'utf8');

eval(fs.readFileSync(__dirname + '/../src/cubelib.js', 'utf8'));
eval(fs.readFileSync(__dirname + '/../src/ui.js', 'utf8'));
const cl = globalThis.cubelib;

// the cube the "camera" will show: 3 moves from solved. The state model IS the
// camera view, so each face grid is a direct slice of the state.
let st = cl.SOLVED.split('');
for (const name of ['R', 'U', 'F']) st = cl.applyMovePerm(st, cl.MOVES.find(m => m.name === name).perm);
st = st.join('');
const FIDX = { U: 0, D: 9, F: 18, B: 27, L: 36, R: 45 };
const grids = {};
for (const f in FIDX) grids[f] = st.slice(FIDX[f], FIDX[f] + 9);
// the capture protocol holds D with orange up, U with red up — what the camera
// then sees is the convention grid rotated 90° CCW (ui.js rotates it back)
const rotCCWstr = (g) => { const n = ['','','']; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) n[r] += g[c * 3 + (2 - r)]; return n.join(''); };
const faceGrid = (f) => (f === 'D' || f === 'U') ? rotCCWstr(grids[f]) : grids[f];
const WORD = { F: 'BLUE', R: 'RED', B: 'GREEN', L: 'ORANGE', U: 'YELLOW', D: 'WHITE' };
const ORDER = ['F', 'R', 'B', 'L', 'D', 'U']; // keep in sync with ui.js

function applySeq(a, sol) {
  a = a.split('');
  for (const tok of sol.split(' ')) a = cl.applyMovePerm(a, cl.MOVES.find(m => m.name === tok).perm);
  return a.join('');
}
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let failed = 0;
const check = (cond, what) => { console.log((cond ? 'ok   ' : 'FAIL ') + what); if (!cond) failed = 1; };

(async () => {
  currentGrid = grids.F; // F first (the app's capture order)
  els.begin.onclick();                 // start the camera
  await wait(10);
  video.onloadedmetadata();            // camera ready -> analysis loop starts
  await wait(90);                      // a few analysis frames
  check(els.msg.textContent === 'I see BLUE — TAP the screen', 'live preview sees the blue face (tap flow)');
  check(els.hint.textContent.indexOf('NaN') < 0, 'cam readout contains real numbers');
  // 6 taps: the "user" turns the cube, the camera shows each face in turn.
  // The chip row (persistent) is the capture signal; the status text gets
  // overwritten by the live preview ~16ms after each read.
  for (let i = 0; i < ORDER.length; i++) {
    const f = ORDER[i];
    currentGrid = faceGrid(f);
    await wait(60);
    els.wrap._handlers.pointerdown({});
    await wait(150);
    check(els.top.children[i] && els.top.children[i].className === 'chip done',
      'tap ' + f + ' captured (chip done)' + (els.top.children[i] ? '' : ' [no chip]'));
  }
  // ('Got YELLOW!' is not asserted: finish() calls solveAndShow() synchronously,
  // so "Warming up…" overwrites it before a separate rAF tick could observe it)
  // finish() -> worker solve -> result screen
  for (let i = 0; i < 250; i++) {
    await wait(100);
    if (els.result.style.display === 'flex') break;
  }
  check(els.err.style.display !== 'block', 'no error box during the full scan');
  check(els.result.style.display === 'flex', 'result screen shown after 6 taps'
    + ' [status: ' + JSON.stringify(els.msg.textContent) + ' / ' + JSON.stringify(els.err.textContent) + ']');
  const state = els.resMeta.textContent, sol = els.moves.textContent || '';
  check(/^Solution · \d+ moves/.test(els.resTitle.textContent || ''), 'title: ' + JSON.stringify(els.resTitle.textContent));
  const n = Number((els.resTitle.textContent || '').match(/· (\d+) moves/)[1] || 0);
  check(n > 0 && n <= 3, 'solution within 3 moves: ' + JSON.stringify(sol));
  check(cl.isSolved(applySeq(state, sol)), 'solution round-trips to solved');

  // ---------- "tap did nothing" regression: a dark center sticker ----------
  // the tap declares the face anyway, the read fails -> "Could not read" must
  // STAY on screen (previously the live preview erased it in ~16 ms, so the
  // tap looked unresponsive and gave no reason)
  els.again.onclick(); // "Scan again": the stream was released -> begin()
  await wait(30);
  video.onloadedmetadata();
  await wait(90);
  const darkCenter = grids.F.split(''); darkCenter[4] = 'X';
  currentGrid = darkCenter.join('');
  await wait(60);
  els.wrap._handlers.pointerdown({});
  await wait(150);
  check(els.msg.textContent === 'Could not read — tap again', 'dark center reports why: ' + JSON.stringify(els.msg.textContent));
  await wait(300); // 18+ preview frames: pre-fix the message was already erased
  check(els.msg.textContent === 'Could not read — tap again',
    'failure message persists on screen: ' + JSON.stringify(els.msg.textContent));
  // re-center: the face is readable now; finish the scan normally
  for (let i = 0; i < ORDER.length; i++) {
    currentGrid = faceGrid(ORDER[i]);
    await wait(60);
    els.wrap._handlers.pointerdown({});
    await wait(150);
  }
  for (let i = 0; i < 250; i++) {
    await wait(100);
    if (els.result.style.display === 'flex') break;
  }
  check(els.result.style.display === 'flex', 'scan completes after the dark-center retry');

  // ---------- strong warm cast (the user's cream light) + re-shown face ----------
  // two regressions in one scan: (1) the orange face captured right after the
  // red face must not be false-rejected by the dup guard — the center-only
  // check confused red/orange under this light, the grid check cannot; (2)
  // re-showing an already-captured face must still be rejected (the guard's
  // only remaining job). White renders as ~[209,186,122] cream here.
  renderCast = [0.82, 0.73, 0.48];
  els.again.onclick();
  await wait(30);
  video.onloadedmetadata();
  await wait(90);
  for (let i = 0; i < ORDER.length; i++) {
    const f = ORDER[i];
    if (i === 1) { // R is next: first re-show the already-captured F face
      currentGrid = faceGrid('F');
      await wait(60);
      els.wrap._handlers.pointerdown({});
      await wait(150);
      check((els.msg.textContent || '').indexOf('That is the BLUE face') >= 0,
        're-shown face rejected: ' + JSON.stringify(els.msg.textContent));
    }
    currentGrid = faceGrid(f);
    await wait(60);
    els.wrap._handlers.pointerdown({});
    await wait(150);
  }
  for (let i = 0; i < 250; i++) {
    await wait(100);
    if (els.result.style.display === 'flex') break;
  }
  renderCast = [1, 1, 1];
  check(els.result.style.display === 'flex', 'warm-cast scan with dup detour completes'
    + ' [status: ' + JSON.stringify(els.msg.textContent) + ' / ' + JSON.stringify(els.err.textContent) + ']');
  check(els.err.style.display !== 'block', 'no error on the warm-cast scan: ' + JSON.stringify(els.err.textContent));

  // ---------- one shadowed (dark) non-center sticker on F: repaired ----------
  // readFace sees no bright pixels -> the cell is guessed as the face color
  // (B 10 / X 8) -> balance9 moves the guessed cell back -> the scan succeeds
  let darkIdx = -1;
  for (let i = 0; i < 9; i++) if (i !== 4 && grids.F[i] !== 'B') { darkIdx = i; break; }
  check(darkIdx >= 0, 'test setup: F face has a non-center non-blue sticker to shadow');
  els.again.onclick(); // "Scan again" -> the stream was released, so begin() re-opens it
  await wait(30);
  video.onloadedmetadata();
  await wait(90);
  {
    const darkGrid = grids.F.split(''); darkGrid[darkIdx] = 'X';
    for (let i = 0; i < ORDER.length; i++) {
      currentGrid = (ORDER[i] === 'F') ? darkGrid.join('') : faceGrid(ORDER[i]);
      await wait(60);
      els.wrap._handlers.pointerdown({});
      await wait(150);
    }
    for (let i = 0; i < 250; i++) {
      await wait(100);
      if (els.result.style.display === 'flex') break;
    }
    check(els.result.style.display === 'flex', 'one shadowed sticker is balanced, scan succeeds');
    check(els.err.style.display !== 'block', 'no error on the balanced scan: ' + JSON.stringify(els.err.textContent));
  }

  // ---------- failure case: 4 shadowed stickers exceed the 3-move balance cap ----------
  // a broken scan must still fail loudly: CV failed on the START screen with the
  // error box AND the predicted net, and a retry must succeed.
  const darkIdxes = [];
  for (let i = 0; i < 9 && darkIdxes.length < 4; i++) if (i !== 4 && grids.F[i] !== 'B') darkIdxes.push(i);
  check(darkIdxes.length === 4, 'test setup: F face has 4 non-center non-blue stickers to shadow');
  els.again.onclick();
  await wait(30);
  video.onloadedmetadata();
  await wait(90);
  {
    const darkGrid = grids.F.split(''); darkIdxes.forEach(i => darkGrid[i] = 'X');
    for (let i = 0; i < ORDER.length; i++) {
      currentGrid = (ORDER[i] === 'F') ? darkGrid.join('') : faceGrid(ORDER[i]);
      await wait(60);
      els.wrap._handlers.pointerdown({});
      await wait(150);
    }
    check(els.start.style.display === 'flex', 'CV failed returns to the start screen');
    check((els.err.textContent || '').indexOf('CV failed') >= 0,
      'error box names the failure: ' + JSON.stringify(els.err.textContent));
    check((els.err.textContent || '').indexOf('B 10') >= 0,
      'error box names the bad counts: ' + JSON.stringify(els.err.textContent));
    check((els.err.textContent || '').indexOf('balanced 3') >= 0,
      'error box reports the balance: ' + JSON.stringify(els.err.textContent));
    check((els.err.textContent || '').indexOf('4 sticker(s) unreadable') >= 0,
      'error box names the guessed cells: ' + JSON.stringify(els.err.textContent));
    check(els.failNet.style.display === 'block', 'predicted net shown on failure');

    // ---------- retry: same cube, every sticker visible -> must succeed ----------
    els.begin.onclick();
    await wait(30);
    video.onloadedmetadata();
    await wait(90);
    for (let i = 0; i < ORDER.length; i++) {
      const f = ORDER[i];
      currentGrid = faceGrid(f);
      await wait(60);
      els.wrap._handlers.pointerdown({});
      await wait(150);
    }
    for (let i = 0; i < 250; i++) {
      await wait(100);
      if (els.result.style.display === 'flex') break;
    }
    check(els.result.style.display === 'flex', 'retry after CV failed reaches the result screen');
    check(els.err.style.display !== 'block', 'error box cleared on the retry');
    check(els.failNet.style.display !== 'block', 'fail net hidden on the retry');
  }

  // ---------- dim-room regression: the whole scene at 40% brightness ----------
  // a fixed brightness threshold used to reject every sticker here ("camera
  // too dark" in the preview, "Could not read" on tap). A tap declares the
  // face, so a dim scene must scan normally (naming is chromaticity —
  // exposure-invariant — so dim colors name exactly as bright ones do)
  els.again.onclick();
  await wait(30);
  video.onloadedmetadata();
  renderDim = 0.4; currentGrid = grids.F;
  await wait(90);
  check(els.hint.textContent.indexOf('camera too dark') < 0,
    'dim scene: no bogus "camera too dark" — hint: ' + JSON.stringify(els.hint.textContent));
  check(els.msg.textContent === 'I see BLUE — TAP the screen', 'dim face still recognized: ' + JSON.stringify(els.msg.textContent));
  for (let i = 0; i < ORDER.length; i++) {
    currentGrid = faceGrid(ORDER[i]);
    await wait(60);
    els.wrap._handlers.pointerdown({});
    await wait(150);
  }
  for (let i = 0; i < 250; i++) {
    await wait(100);
    if (els.result.style.display === 'flex') break;
  }
  renderDim = 1;
  check(els.result.style.display === 'flex', 'dim-room scan reaches the result screen'
    + ' [status: ' + JSON.stringify(els.msg.textContent) + ' / ' + JSON.stringify(els.err.textContent) + ']');
  check(els.err.style.display !== 'block', 'no error on the dim scan: ' + JSON.stringify(els.err.textContent));
  console.log(failed ? 'CAM SIM FAILED' : 'CAM SIM PASSED');
  process.exit(failed);
})();
