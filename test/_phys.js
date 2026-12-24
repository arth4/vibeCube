// Convention guard: the facelet layout (CORNERS/EDGES) must be the camera view of
// each face (F/B/L/R held with U up, U/D held with B up), and every move letter
// must be the physical CLOCKWISE rotation of that face. If this ever fails, a
// scanned cube will get a solution that does not solve it.
// Run: node test\_phys.js   (no deps)
const cl = require('../src/cubelib.js');
const NAMES = ['U', 'D', 'F', 'B', 'L', 'R'];
const N = { U: [0, 1, 0], D: [0, -1, 0], F: [0, 0, 1], B: [0, 0, -1], R: [1, 0, 0], L: [-1, 0, 0] };
const UPV = { F: [0, 1, 0], B: [0, 1, 0], R: [0, 1, 0], L: [0, 1, 0], U: [0, 0, -1], D: [0, 0, -1] };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const RIG = {};
for (const f of NAMES) RIG[f] = cross(N[f].map(v => -v), UPV[f]); // viewer right = viewDir x viewUp
let failed = 0;
const check = (label, cond) => { console.log((cond ? 'ok   ' : 'FAIL ') + label); if (!cond) failed++; };
// facelet k -> physical position + sticker normal (camera-view layout)
const POS = [], NRM = [];
for (let k = 0; k < 54; k++) {
  const f = NAMES[Math.floor(k / 9)], r = Math.floor((k % 9) / 3), c = (k % 9) % 3;
  const n = N[f], u = UPV[f], rv = RIG[f];
  const p = [0, 0, 0];
  for (let i = 0; i < 3; i++) p[i] = n[i] + (1 - r) * u[i] + (c - 1) * rv[i];
  POS.push(p); NRM.push(n.slice());
}
check('54 unique (face,position) pairs', new Set(POS.map((p, i) => NAMES[Math.floor(i / 9)] + p.join(','))).size === 54);
check('26 distinct physical points (8 corners + 12 edges + 6 centers)', new Set(POS.map(p => p.join(','))).size === 26);
function idx(f, r, c) { return { U: 0, D: 9, F: 18, B: 27, L: 36, R: 45 }[f] + r * 3 + c; }
const spots = [
  ['F(0,0)', idx('F', 0, 0), '-1,1,1'], ['F(0,2)', idx('F', 0, 2), '1,1,1'],
  ['D(0,0)', idx('D', 0, 0), '1,-1,-1'], ['D(2,0)', idx('D', 2, 0), '1,-1,1'],
  ['U(2,0)', idx('U', 2, 0), '-1,1,1'], ['L(0,2)', idx('L', 0, 2), '-1,1,1'],
  ['R(0,0)', idx('R', 0, 0), '1,1,1'], ['B(0,0)', idx('B', 0, 0), '1,1,-1']
];
for (const [nm, k, want] of spots) check('spot ' + nm + ' at ' + POS[k].join(','), POS[k].join(',') === want);
// corner slots: all 3 facelets on one (±1,±1,±1) point; edge slots: one (±1,±1,0)-type point
function pieceOk(slots, kind) {
  return slots.every(s => {
    const pts = new Set(s.map(k => POS[k].join(',')));
    const mag = POS[s[0]].filter(v => Math.abs(v) === 1).length;
    return pts.size === 1 && mag === kind;
  });
}
check('CORNERS are the 8 physical corners', pieceOk(cl.CORNERS, 3));
check('EDGES are the 12 physical edges', pieceOk(cl.EDGES, 2));
// physical rotation of face f's layer, cubelib convention new[j]=old[perm[j]]
function rot(v, n, sign) {
  const d = dot(v, n), c = cross(v, n);
  return [sign * c[0] + n[0] * d, sign * c[1] + n[1] * d, sign * c[2] + n[2] * d];
}
function physPerm(f, sign) {
  const n = N[f];
  const out = Array.from({ length: 54 }, (_, j) => j);
  for (let k = 0; k < 54; k++) {
    if (dot(POS[k], n) !== 1) continue;
    const rp = rot(POS[k], n, sign), rn = rot(NRM[k], n, sign);
    const nf = NAMES.find(g => dot(N[g], rn) === 1);
    for (let j = 0; j < 54; j++)
      if (NAMES[Math.floor(j / 9)] === nf && POS[j].every((v, i) => v === rp[i])) { out[j] = k; break; }
  }
  return out;
}
const same = (a, b) => a.every((v, i) => v === b[i]);
const comp = (a, b) => a.map(j => b[j]); // (a∘b)[j] = a[b[j]]
// every one of the 18 move letters = the matching physical rotation
for (const f of NAMES) {
  const cw = physPerm(f, 1), ccw = physPerm(f, -1);
  check(f + ' == physical CW', same(cl.MOVES.find(m => m.name === f).perm, cw));
  check(f + '2 == physical half turn', same(cl.MOVES.find(m => m.name === f + '2').perm, comp(cw, cw)));
  check(f + "' == physical CCW", same(cl.MOVES.find(m => m.name === f + "'").perm, ccw));
}
// each move preserves all 20 pieces
let ok = true;
for (const mv of cl.MOVES) {
  for (let s = 0; s < 20; s++) {
    const slot = s < 8 ? cl.CORNERS[s] : cl.EDGES[s - 8];
    const img = [];
    for (let j = 0; j < 54; j++) if (slot.indexOf(mv.perm[j]) >= 0) img.push(j);
    let hit = false;
    for (let t = 0; t < 20; t++) {
      const ts = t < 8 ? cl.CORNERS[t] : cl.EDGES[t - 8];
      if (ts.length === img.length && img.every(x => ts.indexOf(x) >= 0)) hit = true;
    }
    if (!hit) { ok = false; console.log('  piece broken by', mv.name, 'slot', s); }
  }
}
check('all 18 moves preserve the 20 pieces', ok);
console.log('PHYS ' + (failed ? 'FAILED' : 'OK'));
process.exit(failed ? 1 : 0);
