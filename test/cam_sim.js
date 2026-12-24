// Camera-path regression: drives the REAL ui.js camera flow (begin -> loop ->
// frame -> frontColor) with a synthetic phone frame: bright wall + a
// blue-centered face filling the aim square. Catches the ImageData-vs-pixel-
// array bug (d[i] on an ImageData object is undefined -> every read was
// NaN/white and the live preview never saw the cube at all).
// Run: node test\cam_sim.js
const fs = require('fs');

const HEX = { G: [30, 158, 48], B: [21, 101, 192], R: [211, 47, 47] };
// bright warm wall + the face (58% of the smaller dim, centered): green/blue/red columns
function makeFrame(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = 200; data[i * 4 + 1] = 190; data[i * 4 + 2] = 170; data[i * 4 + 3] = 255; }
  const face = 0.58 * Math.min(w, h), d3 = face / 3, cx = w / 2, cy = h / 2;
  const cols = ['G', 'B', 'R'];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - cx, dy = y - cy;
    if (Math.abs(dx) <= face / 2 && Math.abs(dy) <= face / 2) {
      const c = HEX[cols[Math.min(2, Math.max(0, Math.floor((dx + face / 2) / d3)))]];
      const i = (y * w + x) * 4;
      data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2];
    }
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
  c.getImageData = (x, y, w, h) => makeFrame(w, h);
  return c;
}
const els = {};
function makeEl(id) {
  const el = {
    id, style: {}, textContent: '', innerHTML: '', className: '', children: [],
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
global.navigator = { mediaDevices: { getUserMedia: () => Promise.resolve({}) } };

eval(fs.readFileSync(__dirname + '/../src/cubelib.js', 'utf8'));
eval(fs.readFileSync(__dirname + '/../src/ui.js', 'utf8'));

let failed = 0;
const check = (cond, what) => { console.log((cond ? 'ok   ' : 'FAIL ') + what); if (!cond) failed = 1; };

(async () => {
  els.begin.onclick();                 // start the camera
  await new Promise(r => setTimeout(r, 10));
  video.onloadedmetadata();            // camera ready -> analysis loop starts
  await new Promise(r => setTimeout(r, 90)); // a few analysis frames, before auto-capture (needs 6)
  const msg = els.msg.textContent, hint = els.hint.textContent;
  console.log('msg:  ' + JSON.stringify(msg));
  console.log('hint: ' + JSON.stringify(hint));
  check(msg === 'I see BLUE — TAP the screen', 'live preview sees the blue face (tap flow)');
  check(hint.indexOf('NaN') < 0, 'cam readout contains real numbers');
  console.log(failed ? 'CAM SIM FAILED' : 'CAM SIM PASSED');
  process.exit(failed);
})();
