// diagnose phase-1/phase-2 on the user's cube state
const cl = require('../src/cubelib.js');
cl.buildTables();
const s54 = 'OYGYYRBBYWWWWWWWWWYORGBYBBBYOBYGOGGGYRRGOROOOGBOGRBRRR';
const ps = cl.toPieceState(s54);
const h = cl._h1(ps);
console.log('h1 =', h);
const path = new Array(30);
for (let b = h; b <= h + 4; b++) {
  let n = 0, first = null;
  const t0 = Date.now();
  cl._p1DFS(ps, 0, b, -1, path, () => { n++; if (!first) first = path.slice(0, b); });
  console.log('bound=' + b + '  leaves=' + n + '  ' + (Date.now() - t0) + 'ms');
  if (first) {
    let ps2 = ps;
    for (const m of first) ps2 = cl.applyMovePs(ps2, m);
    console.log('  first leaf: inG1=' + cl.inG1(ps2) + '  h2=' + cl._h2(ps2));
    const p14 = cl._p2Solve(ps2, 14);
    const p20 = cl._p2Solve(ps2, 20);
    console.log('  p2@14 =', p14 ? p14.map(m => cl.MOVES[m].name).join(' ') : 'NULL');
    console.log('  p2@20 =', p20 ? p20.map(m => cl.MOVES[m].name).join(' ') : 'NULL');
    break; // first bound with leaves is enough for diagnosis
  }
}
