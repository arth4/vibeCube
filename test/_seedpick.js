// throwaway: pick a PRNG seed for ui_sim whose randomState() solves comfortably
const cl = require('../src/cubelib.js');
function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
cl.buildTables();
for (const seed of [1, 7, 42, 99, 1234, 2024, 555, 888, 31337, 271828]) {
  const rnd = mulberry(seed);
  let st = cl.SOLVED.split('');
  const n = 10 + (rnd() * 11 | 0);
  for (let i = 0; i < n; i++) st = cl.applyMovePerm(st, cl.MOVES[rnd() * 18 | 0].perm);
  st = st.join('');
  const t1 = Date.now();
  const sol = cl.solve(st, 6000, 0);
  const dt = Date.now() - t1;
  console.log('seed', seed, 'n=' + n, sol ? sol.split(' ').length + 'm ' + dt + 'ms' : 'NULL ' + dt + 'ms');
}
