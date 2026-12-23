// solve one 54-char state:  node test\solve_state.js <state54> [fast] [maxMs]
//   fast  = fastSolve (seconds, usually within 1-2 moves of optimal, <= 20 HTM)
//   maxMs = time budget, default 120000 (0 = unbounded, NOT recommended);
//           when hit, returns best found (optimality not proven)
const cl = require('../src/cubelib.js');
const s54 = (process.argv[2] || '').toUpperCase();
const fast = process.argv[3] === 'fast';
const maxMs = parseInt(process.argv[4] || '120000', 10);
if (s54.length !== 54) { console.error('usage: node test\\solve_state.js <54-char state> [fast] [maxMs]'); process.exit(2); }
cl.setProgress(function (nodes, now, cur) {
  const s = (now / 1000 - t0 / 1000).toFixed(0);
  console.error('... ' + s + 's  nodes=' + (nodes / 1e6).toFixed(1) + 'M  bound=' + cur.bound +
                '  best=' + (cur.best === 1e9 ? '-' : cur.best));
});
cl.buildTables();
const t0 = Date.now();
const sol = fast ? cl.fastSolve(s54, maxMs) : cl.solve(s54, maxMs);
const ms = Date.now() - t0;
if (sol == null) {
  console.log((fast ? 'no fast solution' : 'illegal or unsolved') + (cl._timedOut() ? ' (time budget hit)' : ''));
  process.exit(1);
}
let st = s54.split('');
for (const t of sol.split(' ')) st = cl.applyMovePerm(st, cl.MOVES.find(m => m.name === t).perm);
const n = sol.split(' ').length;
const optimal = fast ? 'fast (near-optimal)' : (cl._timedOut() ? 'best within budget (not proven optimal)' : 'optimal');
console.log('sol: ' + sol);
console.log('moves=' + n + '  time=' + ms + 'ms  verified=' + cl.isSolved(st.join('')) + '  mode=' + optimal);
