// Simulates the solve Web Worker (cubelib + pump) in Node: same code the
// browser runs, same message protocol. Verifies done message + solution round-trip.
const fs = require('fs');
const lib = fs.readFileSync(__dirname + '/../src/cubelib.js', 'utf8');
// must stay in sync with the pump string in src/ui.js
const pump = 'self.onmessage=function(e){'
  + 'var d=e.data,last=0,cl=self.cubelib;'
  + 'cl.buildTables();self.postMessage({t:"w2"});' // first solve warms up; the time budget covers solving only
  + 'cl.setProgress(function(nodes,now,cur){if(now-last>200){last=now;self.postMessage({t:"p",best:(cur&&cur.best)||null});}});'
  + 'var t0=Date.now(),seed=cl.fastSolve(d.st,d.fastMs);'
  + 'if(!seed){var rem1=d.maxMs-(Date.now()-t0);if(rem1>2500)seed=cl.fastSolve(d.st,rem1-2500);}'
  + 'var sl=seed?seed.split(" ").length:0,'
  + 'sol=cl.solve(d.st,Math.max(1000,d.maxMs-(Date.now()-t0)),sl);'
  + 'cl.setProgress(null);'
  + 'self.postMessage({t:"done",sol:sol,seed:seed,timeout:cl._timedOut(),ms:Date.now()-t0});};';
const msgs = [];
global.self = { postMessage: (m) => msgs.push(m) };
eval(lib);                       // attaches to globalThis (worker: globalThis === self)
global.self.cubelib = globalThis.cubelib;
eval(pump);
const cl = globalThis.cubelib;
function applySeq(a, sol) {
  for (const tok of sol.split(' ')) a = cl.applyMovePerm(a, cl.MOVES.find(m => m.name === tok).perm);
  return a;
}
let failed = 0;
for (const n of [6, 12]) {
  msgs.length = 0;
  let st = cl.SOLVED.split('');
  for (let i = 0; i < n; i++) st = cl.applyMovePerm(st, cl.MOVES[(Math.random() * 18) | 0].perm);
  self.onmessage({ data: { st: st.join(''), fastMs: 3000, maxMs: 10000 } });
  const done = msgs.find(m => m.t === 'done');
  const prog = msgs.filter(m => m.t === 'p').length;
  // answer = the better solution if the search beat the fast-mode seed, else the seed
  const ans = done && (done.sol != null ? done.sol : done.seed);
  const ok = done && ans != null && cl.isSolved(ans ? applySeq(st, ans) : st);
  console.log(n + 'm scramble: ' + JSON.stringify(ans) + ' · ' + (done.timeout ? 'timed out' : 'ok-label')
    + ' · ' + done.ms + 'ms · ' + prog + ' progress msg(s) · ' + (ok ? 'ok' : 'FAIL'));
  if (!ok) failed = 1;
}
process.exit(failed);
