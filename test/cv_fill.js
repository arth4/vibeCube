// CV contract for the phone flow: the face is held to fill the centered aim square
// (58% of the smaller frame dimension), on a FLUSH cube (no grid lines). readFace
// must return the exact 3x3 grid, robust to size/offset/tilt error, phone color
// casts and dim light. Ground truth = the 6 face grids of the user's cube.
const cl = require('../src/cubelib.js');
const HEX = { W: [244,244,236], Y: [255,213,0], O: [255,123,0], R: [211,47,47], G: [30,158,48], B: [21,101,192] };
const GRIDS = { U: 'OYGYYRBBY', D: 'WWWWWWWWW', F: 'YORGBYBBB', B: 'YOBYGOGGG', L: 'YRRGOROOO', R: 'GBOGRBRRR' };
const W = 520, H = 693;

function render(grid, opt) {
  opt = opt || {};
  const face = 0.58 * Math.min(W, H) * (opt.scale || 1);
  const d3 = face / 3;
  const tilt = (opt.tilt || 0) * Math.PI / 180, st = Math.sin(tilt), ct = Math.cos(tilt);
  const cx = W / 2 + (opt.ox || 0) * face, cy = H / 2 + (opt.oy || 0) * face;
  const cast = opt.cast || [1, 1, 1], dim = opt.dim || 1;
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // background: bright warm wall, slight gradient (the harsh case for the old color gates)
    let c = [195 + 25 * (y / H), 155 + 15 * (x / W), 115];
    if (grid) {
      const dx = x - cx, dy = y - cy;
      const u = dx * ct + dy * st, v = -dx * st + dy * ct;
      const half = face / 2;
      if (Math.abs(u) <= half && Math.abs(v) <= half) {
        const col = Math.min(2, Math.max(0, Math.floor((u + half) / d3)));
        const row = Math.min(2, Math.max(0, Math.floor((v + half) / d3)));
        c = HEX[grid[row * 3 + col]];
      }
    }
    const i = (y * W + x) * 4;
    data[i] = Math.min(255, c[0] * cast[0] * dim);
    data[i + 1] = Math.min(255, c[1] * cast[1] * dim);
    data[i + 2] = Math.min(255, c[2] * cast[2] * dim);
    data[i + 3] = 255;
  }
  return { data, w: W, h: H };
}
function gridOf(res) { return res && res.grid ? res.grid.map(r => r.join('')).join('') : null; }
function read(grid, opt) { var f = render(grid, opt); return cl.readFace(f.data, f.w, f.h); }
let failed = 0;
const t0 = Date.now();
function check(label, got, want) {
  if (got !== want) { console.log('FAIL', label, 'got', got, 'want', want); failed++; }
  else console.log('ok  ', label);
}
// the 6 faces, nominal hold
for (const f in GRIDS) {
  const res = read(GRIDS[f], {});
  check('face ' + f, gridOf(res), GRIDS[f]);
}
// alignment imperfection: "close but not perfect" holds (offset and tilt ADD, so
// the combined case stays inside what a steady hand manages)
check('L tilt5 off(5%,-4%)', gridOf(read(GRIDS.L, { tilt: 5, ox: 0.05, oy: -0.04 })), GRIDS.L);
check('L tilt8', gridOf(read(GRIDS.L, { tilt: 8 })), GRIDS.L);
check('L off(8%,-6%)', gridOf(read(GRIDS.L, { ox: 0.08, oy: -0.06 })), GRIDS.L);
check('L scale0.95 tilt-6', gridOf(read(GRIDS.L, { scale: 0.95, tilt: -6 })), GRIDS.L);
check('R scale1.05', gridOf(read(GRIDS.R, { scale: 1.05 })), GRIDS.R);
// "fills the square" means it often overshoots: bigger face + off-center must still read
check('R scale1.2 (face overshoots the square)', gridOf(read(GRIDS.R, { scale: 1.2 })), GRIDS.R);
check('B scale1.1 off(5%,4%)', gridOf(read(GRIDS.B, { scale: 1.1, ox: 0.05, oy: 0.04 })), GRIDS.B);
// phone color casts + dim light
check('R warm cast', gridOf(read(GRIDS.R, { cast: [1.1, 1.0, 0.85] })), GRIDS.R);
check('B cool cast', gridOf(read(GRIDS.B, { cast: [0.9, 1.0, 1.15] })), GRIDS.B);
// strong warm cast: white renders as cream (~255,249,170, s=0.33, h=56deg) — must stay W, not Y
check('D warm cast (cream white)', gridOf(read(GRIDS.D, { cast: [1.15, 1.02, 0.72] })), GRIDS.D);
check('D dim', gridOf(read(GRIDS.D, { dim: 0.55 })), GRIDS.D);
check('F dim+cast', gridOf(read(GRIDS.F, { dim: 0.6, cast: [1.05, 1.0, 0.9] })), GRIDS.F);
// reference naming: learned centers as refs; cream white must name W, washed colors stay true
var refs = { W: [255, 249, 170], Y: [255, 213, 0], O: [255, 123, 0], R: [211, 47, 47], G: [30, 158, 48], B: [21, 101, 192] };
check('nearest cream white -> W', cl.nearestColor([249, 240, 168], refs), 'W');
check('nearest true yellow -> Y', cl.nearestColor([255, 213, 0], refs), 'Y');
check('nearest washed red -> R', cl.nearestColor([200, 120, 110], refs), 'R');
check('nearest washed blue -> B', cl.nearestColor([90, 130, 180], refs), 'B');
check('null cell (shadow/edge) -> fallback name', cl.nearestColor(null, refs, 'W'), 'W');
// k-means naming over all 54 cells: every sticker must land in its own color,
// with clean seeds AND with a glare-contaminated center seed (the cluster
// re-estimates the color from all 9 of its stickers, so one bad center
// read can't drag its color along)
var cells54 = [], exp54 = [];
for (const f of ['U', 'D', 'F', 'B', 'L', 'R']) for (const ch of GRIDS[f]) { cells54.push(HEX[ch]); exp54.push(ch); }
check('cluster: 54/54 with clean seeds', cl.clusterRGB(cells54, refs).every((nm, i) => nm === exp54[i]), true);
var refsBad = { W: refs.W, Y: refs.Y, O: refs.O, R: refs.R, G: refs.G, B: [150, 165, 205] }; // glare pulled the blue center toward white
check('cluster: 54/54 with contaminated blue seed', cl.clusterRGB(cells54, refsBad).every((nm, i) => nm === exp54[i]), true);
// exactly-9 balancing: a boundary mislabel (R 10 / O 8) is fixed by moving the
// cell closest to the deficit color — the misread orange comes back
{
  const nm = exp54.slice();
  const iO = nm.indexOf('O'); nm[iO] = 'R'; // that orange sticker read as red
  const mv = cl.balance9(nm, cells54, refs);
  const c = {}; nm.forEach(x => c[x] = (c[x] || 0) + 1);
  check('balance9: R10/O8 -> 9 each, boundary cell returned', mv === 1 && nm[iO] === 'O' && c.R === 9 && c.O === 9, true);
}
// unreadable (guessed) cells move before real cells
{
  const nm = exp54.slice(), cb = cells54.slice();
  const iG = nm.indexOf('G'); nm[iG] = 'B'; cb[iG] = null; // green sticker unreadable, guessed as blue
  cl.balance9(nm, cb, refs);
  check('balance9: unreadable guess moves first (B10/G8 -> G)', nm[iG] === 'G', true);
}
// cap: a catastrophe (all 9 greens read as blue) is NOT papered over — at most
// 3 cells move (a few boundary flips under warm light), the counts stay
// broken, the legality check rejects the scan
{
  const nm = exp54.slice(), cb = cells54.slice();
  let pos = -1;
  for (let i = 0; i < 9; i++) { pos = nm.indexOf('G', pos + 1); nm[pos] = 'B'; cb[pos] = HEX.B; }
  const mv = cl.balance9(nm, cb, refs);
  const c = {}; nm.forEach(x => c[x] = (c[x] || 0) + 1);
  check('balance9: catastrophe (B18/G0) not papered over (cap 3)', mv === 3 && c.B === 15 && c.G === 3, true);
}
// per-capture white balance: under the user's cream light [0.82,0.73,0.48] the
// raw red/orange pixels sit ~21 deg apart (red washes toward orange/white);
// calibrating with the KNOWN center (red face, blue channel borrowed from the
// white face) restores scene colors and the gap back to ~29 deg
{
  const cast = [0.82, 0.73, 0.48];
  const mul = (c, k) => [c[0] * k[0], c[1] * k[1], c[2] * k[2]];
  const cbGlobal = mul(cl.TRUE_RGB.W, cast)[2] / cl.TRUE_RGB.W[2]; // the white face in this light
  const cal = cl.calibOf(mul(cl.TRUE_RGB.R, cast), cl.TRUE_RGB.R, cbGlobal);
  const g = cl.whiteBalanceGrid([[null, null, null], [null, mul(cl.TRUE_RGB.O, cast), null], [null, null, null]], cal);
  const o = g[1][1];
  check('white balance: cast orange restores to scene orange',
    Math.abs(o[0] - 255) < 6 && Math.abs(o[1] - 123) < 6 && o[2] < 6, true);
  const rawGap = cl.distHS(mul(cl.TRUE_RGB.R, cast), mul(cl.TRUE_RGB.O, cast));
  const sceneGap = cl.distHS(cl.TRUE_RGB.R, cl.TRUE_RGB.O);
  check('white balance: red/orange gap wider than in raw warm pixels (' + Math.round(rawGap) + ' -> ' + Math.round(sceneGap) + ')',
    sceneGap > rawGap * 1.5, true);
}
// dim room: brightness is relative + naming is hue+sat (exposure-invariant),
// so a dim face reads and names the same as a bright one — a tap declares the
// face, the read accepts it as ground truth
check('F dim0.35 (dim room)', gridOf(read(GRIDS.F, { dim: 0.35 })), GRIDS.F);
check('D dim0.35 (dim room)', gridOf(read(GRIDS.D, { dim: 0.35 })), GRIDS.D);
// true shadow: box below the sensor-noise floor (brightest pixel < 20/255) ->
// null, the caller falls back to its best guess (the face's own color)
var shadow = read(GRIDS.F, { dim: 0.05 });
check('true shadow -> center null (caller fallback)', shadow.gridRGB[1][1] === null, true);
// uniform wall: readFace no longer guards — it reads the wall as a uniform face;
// the dup guard / 9-of-each legality downstream is what rejects a bad tap
check('wall -> uniform read', gridOf(read('', {})), 'WWWWWWWWW');
console.log('CV FILL ' + (failed ? 'FAILED' : 'OK') + ' (' + (Date.now() - t0) + 'ms)');
process.exit(failed ? 1 : 0);
