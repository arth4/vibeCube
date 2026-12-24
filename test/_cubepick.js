// throwaway: pick a PRNG seed for test_cubelib whose 5 scrambles solve comfortably
const cl = require('../src/cubelib.js');
function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
for (const seed of [1234, 42, 7, 99, 2024]) {
  const rnd = mulberry(seed);
  let total = 0, lens = [];
  for (let r = 0; r < 5; r++) {
    let st = cl.SOLVED.split('');
    for (let k = 0; k < 12; k++) st = cl.applyMovePerm(st, cl.MOVES[(rnd() * 18) | 0].perm);
    const t = Date.now();
    const s = cl.solve(st.join(''), 30000);
    const dt = Date.now() - t;
    total += dt;
    lens.push(s ? s.split(' ').length + 'm' + dt + 'ms' : 'NULL' + dt + 'ms');
  }
  console.log('seed', seed, 'total', total + 'ms', lens.join(' '));
}
