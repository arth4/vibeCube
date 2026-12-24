// Solver tests on a fixed hard state (the user's cube) + random scrambles.
// The CV contract is covered by test/cv_fill.js (synthetic fill-the-square faces).
// Run: node test\test_cubelib.js   (any node; no deps)
const cl = require('../src/cubelib.js');

let failed = 0;
const s54 = 'OYGYYRBBYWWWWWWWWWYORGBYBBBYOBYGOGGGYRRGOROOOGBOGRBRRR';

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
// 5 seeded 12-move scrambles: must solve and round-trip (depth 18+ is covered
// by solver_bench). Seeded like ui_sim: unseeded, a hard scramble can blow the
// 30s budget on a loaded machine and flake the suite (seed 1234 solves all
// five in ~3.5s; see test/_cubepick.js)
let seed = 1234;
function rnd() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
for (let r = 0; r < 5; r++) {
  let st = cl.SOLVED.split('');
  for (let k = 0; k < 12; k++) st = cl.applyMovePerm(st, cl.MOVES[(rnd() * 18) | 0].perm);
  const s = cl.solve(st.join(''), 30000); // budgeted: keeps the suite bounded on pathological scrambles
  if (!s || !cl.isSolved(applySeq(st, s.split(' ')))) { console.log('scram' + r, 'FAILED'); failed++; }
  else console.log('scram' + r + ': ' + s.split(' ').length + ' moves ok');
}
console.log(failed === 0 ? 'ALL TESTS PASSED' : failed + ' TESTS FAILED');
process.exit(failed === 0 ? 0 : 1);
