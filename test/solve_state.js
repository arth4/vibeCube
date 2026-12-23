// solve one 54-char state:  node test\solve_state.js <state54>
const cl = require('../src/cubelib.js');
const s54 = (process.argv[2] || '').toUpperCase();
if (s54.length !== 54) { console.error('usage: node test\\solve_state.js <54-char state>'); process.exit(2); }
cl.buildTables();
const t0 = Date.now();
const sol = cl.solve(s54);
const ms = Date.now() - t0;
if (sol == null) { console.log('UNSOLVABLE/illegal'); process.exit(1); }
// verify round-trip
let st = s54.split('');
for (const t of sol.split(' ')) st = cl.applyMovePerm(st, cl.MOVES.find(m => m.name === t).perm);
console.log('sol: ' + sol);
console.log('moves=' + sol.split(' ').length + '  time=' + ms + 'ms  verified=' + cl.isSolved(st.join('')));
