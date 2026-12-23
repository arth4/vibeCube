// solver timing at increasing scramble depth (deterministic seed).
// If desktop\ref_solves.txt exists (name<TAB>len<TAB>ok<TAB>sol, from desktop\ref_solves.py),
// it is only printed as the oracle reference for length comparison.
const cl = require('../src/cubelib.js');
const fs = require('fs'), path = require('path');
let t0 = Date.now();
cl.buildTables();
console.log('tables:', Date.now() - t0, 'ms');

let seed = 12345;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function scr(n) {
  let st = cl.SOLVED.split('');
  for (let k = 0; k < n; k++) st = cl.applyMovePerm(st, cl.MOVES[(rnd() * 18) | 0].perm);
  return st.join('');
}
function applySeq(st, names) {
  for (const t of names.split(' ')) st = cl.applyMovePerm(st, cl.MOVES.find(m => m.name === t).perm);
  return st.join('');
}
const ref = path.join(__dirname, '..', 'desktop', 'ref_solves.txt');
if (fs.existsSync(ref)) {
  console.log('--- oracle reference (python cube_solver, optimal) ---');
  console.log(fs.readFileSync(ref, 'utf8').split('\n').filter(l => l.trim()).join('\n'));
}
for (const n of [1, 2, 4, 8, 10, 14, 18, 20]) {
  const s = scr(n);
  let t1 = Date.now();
  const sol = cl.solve(s, 120000); // per-case budget: the bench can never hang
  const ms = Date.now() - t1;
  const ok = sol != null && cl.isSolved(applySeq(s.split(''), sol));
  const status = ok ? 'ok' : (sol == null && cl._timedOut() ? 'TIMEOUT (120s budget)' : 'FAIL');
  console.log(n + 'm:', JSON.stringify(sol), ms + 'ms', status, 'nodes=' + cl._nodes());
  cl._resetNodes();
}
