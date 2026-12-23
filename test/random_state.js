// random-state generator sanity: legal cube, correct sticker counts
const cl = require('../src/cubelib.js');
function randomState() {
  var st = cl.SOLVED.split('');
  var n = 10 + (Math.random() * 11 | 0);
  for (var i = 0; i < n; i++) st = cl.applyMovePerm(st, cl.MOVES[Math.random() * 18 | 0].perm);
  return st.join('');
}
let failed = 0;
for (let t = 0; t < 20; t++) {
  const s = randomState();
  const counts = {};
  for (const ch of s) counts[ch] = (counts[ch] || 0) + 1;
  const okCounts = 'YWOBGR'.split('').every(c => counts[c] === 9) && Object.keys(counts).length === 6;
  const legal = cl.toPieceState(s) != null;
  if (s.length !== 54 || !okCounts || !legal) { console.log('BAD state', t, s); failed++; }
}
console.log(failed === 0 ? 'randomState OK (20/20 legal)' : failed + ' BAD');
process.exit(failed === 0 ? 0 : 1);
