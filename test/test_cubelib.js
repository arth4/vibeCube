// CV end-to-end on the 6 reference photos + solver round-trip.
// Run: node test\test_cubelib.js   (any node; no deps)
const fs = require('fs');
const path = require('path');
const cl = require('../src/cubelib.js');

function readPpm(file) {
  const buf = fs.readFileSync(file);
  let i = 0;
  function isws(c) { return c === 10 || c === 13 || c === 32 || c === 9; }
  function token() {
    while (i < buf.length && isws(buf[i])) i++;
    if (buf[i] === 35) { while (i < buf.length && buf[i] !== 10) i++; }
    let s = '';
    while (i < buf.length && !isws(buf[i])) { s += String.fromCharCode(buf[i]); i++; }
    return s;
  }
  token(); // magic
  const w = parseInt(token());
  const h = parseInt(token());
  parseInt(token()); // maxval
  i++; // single whitespace after maxval
  const data = new Uint8Array(w * h * 4);
  for (let p = 0; p < w * h; p++) {
    data[p * 4] = buf[i++]; data[p * 4 + 1] = buf[i++]; data[p * 4 + 2] = buf[i++]; data[p * 4 + 3] = 255;
  }
  return { data, w, h };
}

let failed = 0;
const dir = path.join(__dirname, 'ppm');
const faceOfCenter = {};
for (let n = 9; n <= 14; n++) {
  const f = readPpm(path.join(dir, 'p' + String(n).padStart(2, '0') + '.ppm'));
  const t0 = Date.now();
  const res = cl.readFace(f.data, f.w, f.h);
  const ms = Date.now() - t0;
  if (!res) { console.log('photo', n, 'READ FAILED'); failed++; continue; }
  const center = res.grid[1][1];
  const face = Object.keys(cl.COLOR_FOR_FACE).find(k => cl.COLOR_FOR_FACE[k] === center);
  faceOfCenter[face] = { grid: res.grid };
  console.log('photo' + n, 'center', center, '-> face', face, '(' + ms + 'ms)');
}
const s54 = cl.assemble(faceOfCenter);
const expect = 'OYGYYRBBYWWWWWWWWWYORGBYBBBYOBYGOGGGYRRGOROOOGBOGRBRRR';
console.log('state54 =', s54);
if (s54 !== expect) { console.log('STATE MISMATCH'); failed++; }

function applySeq(st, moveNames) {
  for (const mn of moveNames) st = cl.applyMovePerm(st, cl.MOVES.find(m => m.name === mn).perm);
  return st;
}
console.log('--- solver ---');
let t = Date.now();
const sol = cl.fastSolve(s54, 3000); // optimal search on this hard state takes minutes; fast mode here
console.log('fast solve state54:', sol, '(' + (Date.now() - t) + 'ms)');
if (!sol) { console.log('NO SOLVE'); failed++; }
else if (!cl.isSolved(applySeq(s54.split(''), sol.split(' ')))) { console.log('ROUNDTRIP FAILED'); failed++; }
// 5 random 12-move scrambles: must solve and round-trip (depth 18+ is covered by solver_bench)
for (let r = 0; r < 5; r++) {
  let st = cl.SOLVED.split('');
  for (let k = 0; k < 12; k++) st = cl.applyMovePerm(st, cl.MOVES[(Math.random() * 18) | 0].perm);
  const s = cl.solve(st.join(''), 30000); // budgeted: keeps the suite bounded on pathological scrambles
  if (!s || !cl.isSolved(applySeq(st, s.split(' ')))) { console.log('scram' + r, 'FAILED'); failed++; }
  else console.log('scram' + r + ': ' + s.split(' ').length + ' moves ok');
}
console.log(failed === 0 ? 'ALL TESTS PASSED' : failed + ' TESTS FAILED');
process.exit(failed === 0 ? 0 : 1);
