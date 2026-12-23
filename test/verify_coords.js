const cl = require('../src/cubelib.js');
let t0 = Date.now();
cl.buildTables();
console.log('tables:', Date.now() - t0, 'ms');
const T = cl._tables();
const c = cl._coord;

let seed = 99;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }

// 1) oracle check: coord(move(state)) === TRANS[m][coord(state)]
let bad = 0;
for (let trial = 0; trial < 300 && bad <= 5; trial++) {
  let ps = cl.GOAL.slice();
  for (let k = 0; k < 30; k++) ps = cl.applyMovePs(ps, (rnd() * 18) | 0);
  for (let m = 0; m < 18; m++) {
    const ps2 = cl.applyMovePs(ps, m);
    if (T.T_CO[m][c.CO(ps)] !== c.CO(ps2)) { console.log('CO  bad', trial, m); bad++; }
    if (T.T_EO[m][c.EO(ps)] !== c.EO(ps2)) { console.log('EO  bad', trial, m); bad++; }
    if (T.T_EEC[m][c.EEC(ps)] !== c.EEC(ps2)) { console.log('EEC bad', trial, m); bad++; }
    if (T.T_CP2[m][c.CP(ps)] !== c.CP(ps2)) { console.log('CP  bad', trial, m); bad++; }
  }
}
// MSEP/EEP only defined on G1 states (U/D edges in U/D slots): check on random G1 words
const g1moves = [0, 1, 2, 3, 4, 5, 7, 10, 13, 16];
for (let trial = 0; trial < 200 && bad <= 5; trial++) {
  let g1 = cl.GOAL.slice();
  for (let k = 0; k < 10; k++) g1 = cl.applyMovePs(g1, g1moves[(rnd() * 10) | 0]);
  for (const m of g1moves) {
    const g2 = cl.applyMovePs(g1, m);
    if (T.T_MSEP[m][c.MSEP(g1)] !== c.MSEP(g2)) { console.log('MSEP bad', trial, m); bad++; }
    if (T.T_EEP[m][c.EEP(g1)] !== c.EEP(g2)) { console.log('EEP bad', trial, m); bad++; }
  }
}
console.log(bad === 0 ? 'COORDINATE TRANSITIONS ORACLE-VERIFIED' : bad + ' mismatches');

// 2) unreachable-cell counts in the BFS pruning tables
for (const k of ['CO_EO', 'CO_EEC', 'EO_EEC', 'CP_EEP', 'MSEP_EEP']) {
  let n = 0, mx = 0;
  for (let i = 0; i < T[k].length; i++) { if (T[k][i] === 255) n++; else if (T[k][i] > mx) mx = T[k][i]; }
  console.log(k, '255s:', n, '/', T[k].length, 'maxdist:', mx);
}

// 3) the 2-move hang: solve a few deterministic 1-8 move states
let seed2 = 12345;
function rnd2() { seed2 = (seed2 * 1103515245 + 12345) & 0x7fffffff; return seed2 / 0x7fffffff; }
function scr(n) {
  let st = cl.SOLVED.split('');
  for (let k = 0; k < n; k++) st = cl.applyMovePerm(st, cl.MOVES[(rnd2() * 18) | 0].perm);
  return st.join('');
}
function applySeq(st, names) {
  for (const t of names.split(' ')) st = cl.applyMovePerm(st, cl.MOVES.find(m => m.name === t).perm);
  return st.join('');
}
for (const n of [1, 2, 3, 4, 6, 8]) {
  const s = scr(n);
  const t1 = Date.now();
  const sol = cl.solve(s);
  const ok = sol != null && cl.isSolved(applySeq(s.split(''), sol));
  console.log(n + 'm:', JSON.stringify(sol), (Date.now() - t1) + 'ms', ok ? 'ok' : 'FAIL');
}
