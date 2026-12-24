// solver timing at increasing scramble depth (deterministic seed).
const cl = require('../src/cubelib.js');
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
