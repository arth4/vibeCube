// cubelib.js — pure JS Rubik's-cube CV reader + optimal HTM solver. No DOM.
// Works in browser (window.cubelib) and Node (module.exports).
(function (global) {
  'use strict';

  // ---------------- geometry (matches cube_verify: faces U D F B L R) ----------------
  var FIDX = { U: 0, D: 9, F: 18, B: 27, L: 36, R: 45 };
  function fl(f, r, c) { return FIDX[f] + r * 3 + c; }

  // corner slots: fixed locations, 3 facelets in fixed order
  // Facelet layout = the CAMERA VIEW of each face (row 0 = top when the face is
  // held to the screen with the protocol top face up, col 0 = viewer's left).
  // A protocol scan therefore maps 1:1 into this state (readFace + assemble do
  // no mirroring), and the moves below are the matching physical rotations.
  // Camera views: F/B/L/R with U up (F col0=L, B col0=R, R col0=F, L col0=B),
  // U and D with B up (U col0=L, D col0=R — on D the R side is the viewer's left).
  var CORNERS = [
    [fl('U',2,0), fl('F',0,0), fl('L',0,2)], // 0 UFL
    [fl('U',2,2), fl('F',0,2), fl('R',0,0)], // 1 UFR
    [fl('U',0,2), fl('B',0,0), fl('R',0,2)], // 2 UBR
    [fl('U',0,0), fl('B',0,2), fl('L',0,0)], // 3 ULB
    [fl('D',2,2), fl('F',2,0), fl('L',2,2)], // 4 DFL
    [fl('D',2,0), fl('F',2,2), fl('R',2,0)], // 5 DFR
    [fl('D',0,0), fl('B',2,0), fl('R',2,2)], // 6 DBR
    [fl('D',0,2), fl('B',2,2), fl('L',2,0)]  // 7 DLB
  ];
  // edge slots: 2 facelets each
  var EDGES = [
    [fl('U',2,1), fl('F',0,1)],   // 0 UF
    [fl('U',1,2), fl('R',0,1)],   // 1 UR
    [fl('U',0,1), fl('B',0,1)],   // 2 UB
    [fl('U',1,0), fl('L',0,1)],   // 3 UL
    [fl('D',2,1), fl('F',2,1)],   // 4 DF
    [fl('D',1,0), fl('R',2,1)],   // 5 DR
    [fl('D',0,1), fl('B',2,1)],   // 6 DB
    [fl('D',1,2), fl('L',2,1)],   // 7 DL
    [fl('F',1,2), fl('R',1,0)],   // 8 FR
    [fl('F',1,0), fl('L',1,2)],   // 9 FL
    [fl('B',1,0), fl('R',1,2)],   //10 BR
    [fl('B',1,2), fl('L',1,0)]    //11 BL
  ];
  // solved colors for THIS scheme: U=Y D=W F=blue B=green L=orange R=red
  var SOLVED = 'YYYYYYYYY' + 'WWWWWWWWW' + 'BBBBBBBBB' + 'GGGGGGGGG' + 'OOOOOOOOO' + 'RRRRRRRRR';

  // ---------------- moves (validated 54-perms: new[j] = old[perm[j]]) ----------------
  // Physical clockwise rotations (verified against a 3D model in test/_phys.js:
  // every letter = CW as seen looking at that face; 20 pieces preserved).
  var BASE = {
    U: [6,3,0,7,4,1,8,5,2,9,10,11,12,13,14,15,16,17,45,46,47,21,22,23,24,25,26,36,37,38,30,31,32,33,34,35,18,19,20,39,40,41,42,43,44,27,28,29,48,49,50,51,52,53],
    D: [0,1,2,3,4,5,6,7,8,15,12,9,16,13,10,17,14,11,18,19,20,21,22,23,42,43,44,27,28,29,30,31,32,51,52,53,36,37,38,39,40,41,33,34,35,45,46,47,48,49,50,24,25,26],
    F: [0,1,2,3,4,5,44,41,38,9,10,11,12,13,14,45,48,51,24,21,18,25,22,19,26,23,20,27,28,29,30,31,32,33,34,35,36,37,17,39,40,16,42,43,15,6,46,47,7,49,50,8,52,53],
    B: [47,50,53,3,4,5,6,7,8,42,39,36,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,33,30,27,34,31,28,35,32,29,2,37,38,1,40,41,0,43,44,45,46,9,48,49,10,51,52,11],
    L: [35,1,2,32,4,5,29,7,8,9,10,24,12,13,21,15,16,18,0,19,20,3,22,23,6,25,26,27,28,11,30,31,14,33,34,17,42,39,36,43,40,37,44,41,38,45,46,47,48,49,50,51,52,53],
    R: [0,1,20,3,4,23,6,7,26,27,10,11,30,13,14,33,16,17,18,19,15,21,22,12,24,25,9,8,28,29,5,31,32,2,34,35,36,37,38,39,40,41,42,43,44,51,48,45,52,49,46,53,50,47]
  };
  // build 18 HTM moves (name, perm, invPerm)
  function compose(base, k) {
    var p = base.slice();
    for (var a = 1; a < k; a++) { var np = new Array(54); for (var j2 = 0; j2 < 54; j2++) np[j2] = p[base[j2]]; p = np; }
    return p;
  }
  function invOf(perm) { var inv = new Array(54); for (var j = 0; j < 54; j++) inv[perm[j]] = j; return inv; }
  var MOVES = []; // {name, perm, inv}
  (function () {
    var b;
    for (var i = 0; i < 6; i++) {
      b = 'UDFBLR'[i];
      var base = BASE[b];
      MOVES.push({ name: b, perm: base, inv: invOf(base) });
      MOVES.push({ name: b + '2', perm: compose(base, 2), inv: invOf(compose(base, 2)) });
      MOVES.push({ name: b + "'", perm: compose(base, 3), inv: invOf(compose(base, 3)) });
    }
  })();
  function applyMovePerm(state, perm) {
    var n = new Array(54);
    for (var j = 0; j < 54; j++) n[j] = state[perm[j]];
    return n;
  }
  function isSolved(s) {
    for (var f = 0; f < 6; f++) { var c = s[f * 9]; for (var i = 0; i < 9; i++) if (s[f * 9 + i] !== c) return false; }
    return true;
  }

  // ---------------- per-piece transition tables ----------------
  // piece index: corners 0..7 (orientCount 3), edges 8..19 (orientCount 2)
  // piece state = slot*orientCount + orient
  var trans = []; // trans[piece] = Uint8Array(24*18)
  (function buildTrans() {
    function slotContains(slotFacelets, facelets) {
      for (var s = 0; s < slotFacelets.length; s++) {
        var f = slotFacelets[s];
        if (f.length === facelets.length && f.every(function (x, k) { return facelets.indexOf(x) >= 0; })) return s;
      }
      return -1;
    }
    // corners
    for (var p = 0; p < 8; p++) {
      var tab = new Uint8Array(24 * 18);
      for (var slot = 0; slot < 8; slot++) {
        for (var tw = 0; tw < 3; tw++) {
          var toks = [-1, -1, -1]; // ref, a, b
          toks[0] = CORNERS[slot][tw];
          toks[1] = CORNERS[slot][(tw + 1) % 3];
          toks[2] = CORNERS[slot][(tw + 2) % 3];
          for (var m = 0; m < 18; m++) {
            var inv = MOVES[m].inv;
            var nf = [inv[toks[0]], inv[toks[1]], inv[toks[2]]];
            var ns = slotContains(CORNERS, nf);
            var ntw = CORNERS[ns].indexOf(nf[0]);
            tab[(slot * 3 + tw) * 18 + m] = ns * 3 + ntw;
          }
        }
      }
      trans.push(tab);
    }
    // edges
    for (var pe = 0; pe < 12; pe++) {
      var te = new Uint8Array(24 * 18);
      for (var se = 0; se < 12; se++) {
        for (var flp = 0; flp < 2; flp++) {
          var r = EDGES[se][flp], o = EDGES[se][(flp + 1) % 2];
          for (var mm = 0; mm < 18; mm++) {
            var iv = MOVES[mm].inv;
            var nrf = iv[r], nof = iv[o];
            var nse = slotContains(EDGES, [nrf, nof]);
            var nflp = EDGES[nse].indexOf(nrf);
            te[(se * 2 + flp) * 18 + mm] = nse * 2 + nflp;
          }
        }
      }
      trans.push(te);
    }
  })();

  // color maps for piece identification
  var cornerByColors, edgeByColors, cornerRef, edgeRef;
  (function () {
    cornerByColors = {}; edgeByColors = {}; cornerRef = []; edgeRef = [];
    for (var p = 0; p < 8; p++) {
      var c3 = [SOLVED[CORNERS[p][0]], SOLVED[CORNERS[p][1]], SOLVED[CORNERS[p][2]]];
      cornerRef.push(c3[0]);
      cornerByColors[c3.slice().sort().join('')] = p;
    }
    for (var q = 0; q < 12; q++) {
      var c2 = [SOLVED[EDGES[q][0]], SOLVED[EDGES[q][1]]];
      edgeRef.push(c2[0]);
      edgeByColors[c2.slice().sort().join('')] = q;
    }
  })();

  // real color state (54) -> piece-state array ps[20], ps[i]=slot*oc+orient
  function toPieceState(s54) {
    var ps = new Array(20);
    for (var p = 0; p < 8; p++) {
      var f = CORNERS[p];
      var cs = [s54[f[0]], s54[f[1]], s54[f[2]]];
      var piece = cornerByColors[cs.slice().sort().join('')];
      if (piece < 0) return null;
      var twist = cs.indexOf(cornerRef[piece]);
      ps[piece] = p * 3 + twist; // slot p holds `piece`
    }
    for (var q = 0; q < 12; q++) {
      var fe = EDGES[q];
      var ce = [s54[fe[0]], s54[fe[1]]];
      var epi = edgeByColors[ce.slice().sort().join('')];
      if (epi < 0) return null;
      var flip = (ce[0] === edgeRef[epi]) ? 0 : 1;
      ps[epi + 8] = q * 2 + flip; // slot q holds edge `epi` (edge pieces at index 8..19)
    }
    return ps;
  }

  // ---------------- two-phase Kociemba (HTM, like the cube_solver package) ----------------
  // Phase 1: all 18 moves, goal G1 = {corner twists 0, edge flips 0, equator edges in equator}
  // Phase 2: G1 moves {U,U2,U',D,D2,D',F2,B2,L2,R2}, goal = solved
  // Pruning: pairwise distance tables, BFS from the goal (cube_solver's scheme,
  // minus the 1.6 GB cp_msep table, which a phone cannot hold).
  // solved piece state: corner piece i home (slot i, twist 0); edge piece k home (slot k, flip 0)
  var GOAL = new Array(20);
  (function () {
    for (var i = 0; i < 8; i++) GOAL[i] = i * 3;
    for (var k = 0; k < 12; k++) GOAL[8 + k] = k * 2;
  })();
  function isSolvedPs(ps) { for (var i = 0; i < 20; i++) if (ps[i] !== GOAL[i]) return false; return true; }

  var G1_MOVES = [0, 1, 2, 3, 4, 5, 7, 10, 13, 16]; // U U2 U' D D2 D' F2 B2 L2 R2
  var INV_IDX = new Array(18);
  (function () { for (var a = 0; a < 6; a++) { INV_IDX[a * 3] = a * 3 + 2; INV_IDX[a * 3 + 1] = a * 3 + 1; INV_IDX[a * 3 + 2] = a * 3; } })();
  var NAME_IDX = {};
  (function () { for (var m = 0; m < 18; m++) NAME_IDX[MOVES[m].name] = m; })();

  function applyMovePs(ps, m) {
    var n = new Array(20);
    for (var i = 0; i < 20; i++) n[i] = trans[i][ps[i] * 18 + m];
    return n;
  }

  // ---- coordinates (same family as cube_solver) ----
  // Corner orientation coordinate: SLOT-indexed Kociemba twist. The raw triple-twist
  // (position of the U/D sticker in the slot's facelet triple) maps as t' = a*t + b under
  // a move with a in {1,2}; the per-slot chirality k makes o = k[tw]*t the true twist,
  // for which o' = o + delta (fixed per move+source slot). Constraint system
  // k[dest] = a * k[src] is consistent (product of a around each face 4-cycle is 1 mod 3).
  // Dropped digit: slot 7 (twists sum 0 mod 3). Edges: slot-indexed flip, bit 11 dropped.
  var K_SLOTS = [1, 1, 1, 1, 1, 1, 1, 1];
  (function () {
    var aMap = [], dest = [];
    for (var m = 0; m < 18; m++) {
      var inv = MOVES[m].inv;
      aMap[m] = new Array(8); dest[m] = new Array(8);
      for (var s = 0; s < 8; s++) {
        var d = -1, d0 = inv[CORNERS[s][0]];
        for (var t = 0; t < 8; t++) if (CORNERS[t].indexOf(d0) >= 0) { d = t; break; }
        dest[m][s] = d;
        var p0 = CORNERS[d].indexOf(d0), p1 = CORNERS[d].indexOf(inv[CORNERS[s][1]]);
        aMap[m][s] = ((p1 - p0) % 3 + 3) % 3;
      }
    }
    var k = [0, 0, 0, 0, 0, 0, 0, 0], q = [0];
    k[0] = 1;
    while (q.length) {
      var s2 = q.shift();
      for (var m2 = 0; m2 < 18; m2++) {
        var d2 = dest[m2][s2];
        var want = (aMap[m2][s2] * k[s2]) % 3;
        if (k[d2] === 0) { k[d2] = want; q.push(d2); }
        else if (k[d2] !== want) throw new Error('corner chirality conflict');
      }
    }
    for (var i2 = 0; i2 < 8; i2++) K_SLOTS[i2] = k[i2];
  })();
  var P3 = [1, 3, 9, 27, 81, 243, 729];
  function coordCO(ps) {
    var co = 0;
    for (var i = 0; i < 8; i++) {
      var sl = (ps[i] / 3) | 0;
      if (sl < 7) co += (((ps[i] % 3) * K_SLOTS[sl]) % 3) * P3[sl];
    }
    return co;
  }
  function coordEO(ps) {
    var eo = 0;
    for (var i = 0; i < 12; i++) { var sl = (ps[8 + i] / 2) | 0; if (sl < 11) eo |= (ps[8 + i] & 1) << sl; }
    return eo;
  }
  var EEC_BY_MASK, EEC_TO_MASK;
  (function () {
    EEC_BY_MASK = new Int16Array(4096).fill(-1); EEC_TO_MASK = new Int16Array(495);
    var r = 0;
    for (var a = 0; a < 12; a++) for (var b = a + 1; b < 12; b++) for (var c = b + 1; c < 12; c++) for (var d = c + 1; d < 12; d++) {
      var msk = (1 << a) | (1 << b) | (1 << c) | (1 << d);
      EEC_BY_MASK[msk] = r; EEC_TO_MASK[r] = msk; r++;
    }
  })();
  function coordEEC(ps) {
    var mask = 0;
    for (var k = 0; k < 4; k++) mask |= 1 << (ps[16 + k] >> 1);
    return EEC_BY_MASK[mask];
  }
  var FACT8 = [5040, 720, 120, 24, 6, 2, 1, 1], FACT4 = [6, 2, 1, 1];
  function permRank(p, n, fact, used) {
    for (var i = 0; i < n; i++) used[i] = 0;
    var r = 0;
    for (var i2 = 0; i2 < n; i2++) {
      var less = 0;
      for (var v = 0; v < p[i2]; v++) if (!used[v]) less++;
      r += less * fact[i2]; // (n-1-i)! weighting: FACTn = [(n-1)!, ..., 0!]
      used[p[i2]] = 1;
    }
    return r;
  }
  var _used8 = new Uint8Array(8), _used4 = new Uint8Array(4);
  var _p8 = new Array(8), _m8 = new Array(8), _p4 = new Array(4), _pp8 = new Array(8), _pp4 = new Array(4);
  function coordCP(ps) { for (var i = 0; i < 8; i++) _p8[(ps[i] / 3) | 0] = i; return permRank(_p8, 8, FACT8, _used8); }
  function coordMSEP(ps) { for (var i = 0; i < 8; i++) _m8[(ps[8 + i] / 2) | 0] = i; return permRank(_m8, 8, FACT8, _used8); }
  function coordEEP(ps) { for (var i = 0; i < 4; i++) _p4[((ps[16 + i] / 2) | 0) - 8] = i; return permRank(_p4, 4, FACT4, _used4); }

  // G1 membership (phase-1 goal)
  function inG1(ps) {
    for (var i = 0; i < 8; i++) if (ps[i] % 3) return false;
    for (var i2 = 8; i2 < 20; i2++) if (ps[i2] & 1) return false;
    for (var i3 = 16; i3 < 20; i3++) { var s = ps[i3] >> 1; if (s < 8 || s > 11) return false; }
    return true;
  }

  function genPerms(n) {
    var total = 1; for (var i = 2; i <= n; i++) total *= i;
    var out = new Uint8Array(total * n), p = new Array(n), used = new Array(n).fill(0), count = 0;
    (function rec(d) {
      if (d === n) { for (var i = 0; i < n; i++) out[count * n + i] = p[i]; count++; return; }
      for (var v = 0; v < n; v++) if (!used[v]) { used[v] = 1; p[d] = v; rec(d + 1); used[v] = 0; }
    })(0);
    return out;
  }
  var PERMS8 = genPerms(8), PERMS4 = genPerms(4);

  var T = null;
  function buildTables() {
    if (T) return;
    // per-move slot permutations / orient deltas, from the solved state
    var cornerSlot = [], cornerDelta = [], edgeSlot = [], edgeDelta = [],
        cornerSig = [], udSig = [], eqSig = [], edgeSig12 = [];
    for (var m = 0; m < 18; m++) {
      var s2 = applyMovePs(GOAL, m);
      cornerSlot[m] = new Array(8); cornerDelta[m] = new Array(8);
      edgeSlot[m] = new Array(12); edgeDelta[m] = new Array(12);
      cornerSig[m] = new Array(8); udSig[m] = new Array(8);
      eqSig[m] = new Array(4); edgeSig12[m] = new Array(12);
      for (var i = 0; i < 8; i++) {
        cornerSlot[m][i] = cornerSig[m][i] = (s2[i] / 3) | 0;
        cornerDelta[m][i] = s2[i] % 3;
        udSig[m][i] = (s2[8 + i] / 2) | 0;
      }
      for (var j = 0; j < 12; j++) {
        edgeSlot[m][j] = edgeSig12[m][j] = (s2[8 + j] / 2) | 0;
        edgeDelta[m][j] = s2[8 + j] % 2;
      }
      for (i = 0; i < 4; i++) eqSig[m][i] = ((s2[16 + i] / 2) | 0) - 8;
    }
    // o-digits for every co value (slot 7 from the twist-sum constraint: o-digits sum to 0 mod 3)
    var CO_DIG = new Int8Array(2187 * 8);
    for (var co = 0; co < 2187; co++) {
      var t = co, wsum = 0;
      for (i = 0; i < 7; i++) { var dv = t % 3; t = (t - dv) / 3; CO_DIG[co * 8 + i] = dv; wsum += dv; }
      CO_DIG[co * 8 + 7] = (3 - wsum % 3) % 3;
    }
    var PAR11 = new Uint8Array(2048);
    for (var eo0 = 0; eo0 < 2048; eo0++) { var p = 0, e = eo0; while (e) { p ^= 1; e &= e - 1; } PAR11[eo0] = p; }
    var CO_TRANS = [], EO_TRANS = [], EEC_TRANS = [];
    for (m = 0; m < 18; m++) {
      // inv[j] = slot whose occupant moves to slot j under move m;
      // oDelta[s] = twist delta in the o-convention for a corner leaving slot s
      var inv = new Array(8), invE = new Array(12), oDelta = new Array(8);
      for (i = 0; i < 8; i++) {
        inv[cornerSlot[m][i]] = i;
        oDelta[i] = (K_SLOTS[cornerSlot[m][i]] * cornerDelta[m][i]) % 3;
      }
      for (j = 0; j < 12; j++) invE[edgeSlot[m][j]] = j;
      var ct = new Uint16Array(2187);
      for (var co2 = 0; co2 < 2187; co2++) {
        var nco = 0;
        for (i = 0; i < 7; i++) {
          var src = inv[i];
          nco += ((CO_DIG[co2 * 8 + src] + oDelta[src]) % 3) * P3[i];
        }
        ct[co2] = nco;
      }
      CO_TRANS[m] = ct;
      var et = new Uint16Array(2048);
      for (var eo2 = 0; eo2 < 2048; eo2++) {
        var neo = 0;
        for (i = 0; i < 11; i++) {
          src = invE[i];
          var flp = src < 11 ? ((eo2 >> src) & 1) : PAR11[eo2];
          neo |= ((flp + edgeDelta[m][src]) & 1) << i;
        }
        et[eo2] = neo;
      }
      EO_TRANS[m] = et;
      var eecT = new Uint16Array(495);
      for (var r2 = 0; r2 < 495; r2++) {
        var mask = EEC_TO_MASK[r2], nmask = 0;
        for (i = 0; i < 12; i++) if (mask & (1 << i)) nmask |= 1 << edgeSig12[m][i];
        eecT[r2] = EEC_BY_MASK[nmask];
      }
      EEC_TRANS[m] = eecT;
    }
    var CP_TRANS = [], MSEP_TRANS = [], EEP_TRANS = [];
    for (m = 0; m < 18; m++) {
      var cpt = new Uint16Array(40320);
      for (var r3 = 0; r3 < 40320; r3++) {
        var base = r3 * 8;
        for (i = 0; i < 8; i++) _pp8[cornerSig[m][i]] = PERMS8[base + i];
        cpt[r3] = permRank(_pp8, 8, FACT8, _used8);
      }
      CP_TRANS[m] = cpt;
      var mst = new Uint16Array(40320);
      for (r3 = 0; r3 < 40320; r3++) {
        base = r3 * 8;
        for (i = 0; i < 8; i++) _pp8[udSig[m][i]] = PERMS8[base + i];
        mst[r3] = permRank(_pp8, 8, FACT8, _used8);
      }
      MSEP_TRANS[m] = mst;
      var ept = new Uint8Array(24);
      for (var r4 = 0; r4 < 24; r4++) {
        var b4 = r4 * 4;
        for (i = 0; i < 4; i++) _pp4[eqSig[m][i]] = PERMS4[b4 + i];
        ept[r4] = permRank(_pp4, 4, FACT4, _used4);
      }
      EEP_TRANS[m] = ept;
    }
    // level-synchronous BFS with bitset frontiers: peak memory is dist + 3 bitsets
    // (~6 MB on the largest table) instead of a full Int32Array queue (~22 MB) —
    // the difference is what keeps the first solve alive on a phone
    function pairBFS(sizeA, sizeB, transA, transB, moves, seedA, seedB) {
      var N = sizeA * sizeB, W = (N + 7) >> 3;
      var dist = new Uint8Array(N);
      var seen = new Uint8Array(W), cur = new Uint8Array(W), nxt = new Uint8Array(W);
      var seed = (seedA || 0) * sizeB + (seedB || 0);
      seen[seed >> 3] |= 1 << (seed & 7);
      cur[seed >> 3] |= 1 << (seed & 7);
      dist[seed] = 0;
      for (var d = 0; ; d++) {
        var nset = 0;
        for (var w = 0; w < W; w++) {
          var by = cur[w];
          if (!by) continue;
          for (var bit = 0; bit < 8; bit++) {
            if (!(by & (1 << bit))) continue;
            var code = (w << 3) + bit;
            var b = code % sizeB, a = (code - b) / sizeB;
            for (var i = 0; i < moves.length; i++) {
              var nc = transA[moves[i]][a] * sizeB + transB[moves[i]][b];
              var m2 = 1 << (nc & 7);
              if (seen[nc >> 3] & m2) continue;
              seen[nc >> 3] |= m2;
              nxt[nc >> 3] |= m2;
              dist[nc] = d + 1;
              nset++;
            }
          }
        }
        if (!nset) break;
        var t = cur; cur = nxt; nxt = t;
        nxt.fill(0);
      }
      return dist;
    }
    var ALL18 = []; for (var mi = 0; mi < 18; mi++) ALL18[mi] = mi;
    // solved-state indexes in each coordinate's numbering (my lex ranking does not
    // put the canonical set at 0, so the BFS must be seeded with these)
    var eecSolved = EEC_BY_MASK[(1 << 8) | (1 << 9) | (1 << 10) | (1 << 11)];
    var T_CO_EO = pairBFS(2187, 2048, CO_TRANS, EO_TRANS, ALL18);
    var T_CO_EEC = pairBFS(2187, 495, CO_TRANS, EEC_TRANS, ALL18, 0, eecSolved);
    var T_EO_EEC = pairBFS(2048, 495, EO_TRANS, EEC_TRANS, ALL18, 0, eecSolved);
    var T_CP_EEP = pairBFS(40320, 24, CP_TRANS, EEP_TRANS, G1_MOVES);
    var T_MSEP_EEP = pairBFS(40320, 24, MSEP_TRANS, EEP_TRANS, G1_MOVES);
    T = { CO_EO: T_CO_EO, CO_EEC: T_CO_EEC, EO_EEC: T_EO_EEC, CP_EEP: T_CP_EEP, MSEP_EEP: T_MSEP_EEP,
          T_CO: CO_TRANS, T_EO: EO_TRANS, T_EEC: EEC_TRANS, T_CP2: CP_TRANS, T_MSEP: MSEP_TRANS, T_EEP: EEP_TRANS };
  }

  function h1(ps) {
    var co = coordCO(ps), eo = coordEO(ps), eec = coordEEC(ps);
    var h = T.CO_EO[co * 2048 + eo];
    var d = T.CO_EEC[co * 495 + eec]; if (d > h) h = d;
    d = T.EO_EEC[eo * 495 + eec]; if (d > h) h = d;
    return h;
  }
  function h2(ps) {
    var cp = coordCP(ps), ms = coordMSEP(ps), ee = coordEEP(ps);
    var h = T.CP_EEP[cp * 24 + ee];
    var d = T.MSEP_EEP[ms * 24 + ee]; if (d > h) h = d;
    return h;
  }

  // ---------------- search ----------------
  var _nodes = 0, _buf = [];
  var _progFn = null, _nodesSinceProg = 0, _lastProg = 0, _deadline = 0, _stop = false, _cur = null;
  function setProgress(fn) { _progFn = fn; } // fn(nodes, nowMs, {bound, best})
  function progTick() { // call instead of bare _nodes++ in the DFS hot loops
    _nodes++;
    if (!_progFn && !_deadline) return;
    if (++_nodesSinceProg < 200000) return;
    _nodesSinceProg = 0;
    var now = Date.now();
    if (now >= _deadline) { _stop = true; return; }
    if (_progFn && now - _lastProg >= 1000) { _lastProg = now; _progFn(_nodes, now, _cur); }
  }

  // enumerate phase-1 (18-move) solutions of exactly `bound` length,
  // calling onSol() at each (path[0..bound-1] holds the solution)
  function p1DFS(ps, g, bound, prev, path, onSol) {
    progTick();
    if (_stop) return;
    if (g === bound) { if (inG1(ps)) onSol(); return; }
    if (inG1(ps)) return; // discard rule: this prefix is a shorter phase-1 solution,
                           // already handled (or superseded) at bound = g
    if (h1(ps) > bound - g) return;
    for (var m = 0; m < 18; m++) {
      if (m === INV_IDX[prev]) continue;
      var nxt = _buf[g + 1] || (_buf[g + 1] = new Array(20));
      for (var i = 0; i < 20; i++) nxt[i] = trans[i][ps[i] * 18 + m];
      path[g] = m;
      p1DFS(nxt, g + 1, bound, m, path, onSol);
    }
  }

  // a VALID (not optimal) phase-2: always take the unvisited G1 move with the
  // lowest h2. Visited-guarded so it terminates; null if it gets stuck (>60 steps
  // or no unvisited successor). Milliseconds — used to seed a fast answer.
  function greedyP2(startPs) {
    var ps = startPs, prev = -1, path = [], seen = {}, steps = 0;
    while (!isSolvedPs(ps)) {
      if (++steps > 60) return null;
      var key0 = coordCP(ps) * 967680 + coordMSEP(ps) * 24 + coordEEP(ps);
      seen[key0] = 1;
      var hmin = 99, pick = -1, pickNxt = null;
      for (var i = 0; i < G1_MOVES.length; i++) {
        var m = G1_MOVES[i];
        if (m === INV_IDX[prev]) continue;
        var nxt = new Array(20);
        for (var k = 0; k < 20; k++) nxt[k] = trans[k][ps[k] * 18 + m];
        var h = h2(nxt);
        var key = coordCP(nxt) * 967680 + coordMSEP(nxt) * 24 + coordEEP(nxt);
        if (seen[key]) continue;
        if (h < hmin) { hmin = h; pick = m; pickNxt = nxt; }
      }
      if (pick < 0) return null;
      path.push(pick);
      prev = pick;
      ps = pickNxt;
    }
    return path;
  }

  // first phase-2 (G1-move) solution at exactly `limit` depth, or false
  function p2DFS(ps, g, limit, prev, path) {
    progTick();
    if (_stop) return false;
    if (g === limit) return isSolvedPs(ps);
    if (h2(ps) > limit - g) return false;
    for (var i = 0; i < G1_MOVES.length; i++) {
      var m = G1_MOVES[i];
      if (m === INV_IDX[prev]) continue;
      var nxt = _buf[g + 1] || (_buf[g + 1] = new Array(20));
      for (var k = 0; k < 20; k++) nxt[k] = trans[k][ps[k] * 18 + m];
      path[g] = m;
      if (p2DFS(nxt, g + 1, limit, m, path)) return true;
    }
    return false;
  }
  // optimal phase-2 solve (G1 moves); null if no solution <= maxDepth
  function p2Solve(startPs, maxDepth) {
    if (isSolvedPs(startPs)) return [];
    var limit = h2(startPs), path = new Array(30);
    while (limit <= maxDepth) {
      if (p2DFS(startPs, 0, limit, -1, path)) return path.slice(0, limit);
      limit++;
    }
    return null;
  }

  // full Kociemba: try phase-1 lengths in increasing order, phase-2 optimal
  // from each, keep the shortest total (stops once l1 >= best total).
  // (cp, msep, eep) uniquely determines a G1 state, so phase-2 solves are
  // deduplicated per triple; the cp_eep distance fast-rejects hopeless ones.
  // optimal two-phase search (Kociemba guarantees the optimum is <= 20 HTM).
  // maxMs (optional): time budget in ms; when it hits, returns the best solution
  // found so far (optimality no longer proven) or null.
  // seedLen (optional): length of a known valid solution — bounds the search to
  // strictly better totals (and keeps the bound loop <= 20).
  function solve(state54, maxMs, seedLen) {
    buildTables();
    var ps = toPieceState(state54);
    if (!ps) return null;
    if (isSolvedPs(ps)) return '';
    var bestLen = Math.min(21, seedLen || 21);
    var best = null;
    var bound = h1(ps), path = new Array(30);
    var p2cache = {}; // (cp,msep,eep) -> optimal phase-2 (bound-independent)
    _deadline = maxMs ? Date.now() + maxMs : 0;
    _stop = false;
    _cur = { bound: bound, best: bestLen };
    function onSol() { // path[0..bound-1] = one phase-1 solution; process at the leaf
      if (_stop) return;
      var ps2 = ps;
      for (var i = 0; i < bound; i++) ps2 = applyMovePs(ps2, path[i]);
      var cp = coordCP(ps2), ms = coordMSEP(ps2), ee = coordEEP(ps2);
      if (T.CP_EEP[cp * 24 + ee] > bestLen - 1 - bound) return; // can't beat best
      var key = cp * 967680 + ms * 24 + ee;
      var p2 = (key in p2cache) ? p2cache[key] : (p2cache[key] = p2Solve(ps2, bestLen - 1 - bound));
      if (!p2) return;
      var total = bound + p2.length;
      if (total < bestLen) {
        bestLen = total;
        _cur.best = bestLen;
        best = new Array(bound + p2.length);
        for (var j = 0; j < bound; j++) best[j] = path[j];
        for (var k = 0; k < p2.length; k++) best[bound + k] = p2[k];
      }
    }
    for (;;) {
      if (_stop || bound >= bestLen) break;
      _cur.bound = bound;
      p1DFS(ps, 0, bound, -1, path, onSol);
      bound++;
    }
    _cur = null;
    if (!best) return null;
    return best.map(function (m) { return MOVES[m].name; }).join(' ');
  }

  // fast (suboptimal) mode: phase-1 at the h1 bound (h1..h1+2 if the heuristic
  // is loose) + optimal phase-2. Seconds instead of minutes; usually within
  // 1-2 moves of optimal, <= 20 HTM.
  function fastSolve(state54, maxMs) {
    buildTables();
    var ps = toPieceState(state54);
    if (!ps) return null;
    if (isSolvedPs(ps)) return '';
    // h1 can be several below the true phase-1 minimum, so scan bounds h..h+5;
    // at the first bound with leaves, sample up to 4 and keep the best total.
    var h = h1(ps), path = new Array(30);
    _deadline = maxMs ? Date.now() + maxMs : 0;
    _stop = false;
    _cur = { bound: h, best: 1e9 };
    var best = null, bestLen = 1e9;
    for (var bound = h; bound < h + 6; bound++) {
      if (_stop) break;
      _cur.bound = bound;
      var seen = 0;
      var onSol = (function (b) {
        return function () {
          if (_stop || seen >= 4) return;
          seen++;
          var ps2 = ps;
          for (var i = 0; i < b; i++) ps2 = applyMovePs(ps2, path[i]);
          var p2 = p2Solve(ps2, 14); // optimal phase-2 (G1 diameter <= 14)
          if (!p2) p2 = greedyP2(ps2); // budget killed p2Solve: a valid fallback
          if (!p2) return;
          var total = b + p2.length;
          if (total < bestLen) {
            bestLen = total;
            _cur.best = total;
            best = new Array(total);
            for (var j = 0; j < b; j++) best[j] = path[j];
            for (var k = 0; k < p2.length; k++) best[b + k] = p2[k];
          }
        };
      })(bound);
      p1DFS(ps, 0, bound, -1, path, onSol);
      if (best) break; // first bound that yields a solution is the answer
    }
    _cur = null;
    if (!best) return null;
    return best.map(function (m) { return MOVES[m].name; }).join(' ');
  }

  // ---------------- CV ----------------
  function hsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    var h = 0;
    if (d > 0) {
      if (mx === r) h = ((g - b) / d) % 6;
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    var s = mx > 0 ? d / mx : 0;
    return [h, s, mx];
  }
  function nameColor(rgb) {
    var v = hsv(rgb[0], rgb[1], rgb[2]);
    var s = v[1], h = v[0];
    if (s < 0.15) return 'W';
    // white under a camera white-balance cast (warm cream, cool, fluorescent green):
    // still bright + low-saturation. Real cube colors stay s >= ~0.7, so 0.5 is safe.
    if (s < 0.5 && v[2] > 0.6) return 'W';
    if (h < 12 || h >= 345) return 'R';
    if (h < 40) return 'O';
    if (h < 70) return 'Y';
    if (h < 170) return 'G';
    return 'B';
  }
  // precise read on a full-res frame down-scaled to width 520 (ImageData.data,w,h).
  // The face is held up to the on-screen square, so its geometry is known: centered,
  // face = 58% of the smaller frame dimension, square-on. No search, and no grid
  // lines required (flush cubes): the 9 cells are read directly at their known
  // positions, each from its pixels that aren't far darker than the box's own
  // brightest (relative brightness — a fixed threshold dies in dim rooms);
  // the center cell is the face's identity.
  // No geometry guards: the user's tap declares that this is the face; validity
  // is the caller's job (bright center, 9-of-each-color counts).
  function readFace(data, w, h) {
    var W = w, H = h;
    var cx = W / 2, cy = H / 2;
    var d3 = 0.58 * Math.min(W, H) / 3;
    var grid = [], gridRGB = [];
    for (var i = 0; i < 3; i++) {
      var row = [], rgbRow = [];
      for (var j = 0; j < 3; j++) {
        var x = Math.round(cx + (j - 1) * d3), y = Math.round(cy + (i - 1) * d3);
        var r = Math.floor(0.18 * d3); // small box: size is known to ±5%, so offset/tilt get the headroom
        var x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
        var y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
        // brightness is RELATIVE to the box's own brightest pixel: the phone
        // re-exposes per scene, so a fixed threshold rejected legitimate
        // stickers in a dim room ("camera too dark" -> "Could not read" loop).
        // A tap declares the face, so the box's pixels ARE the sticker; only
        // pixels far darker than the box's max (edge/crease) are excluded.
        // A box whose brightest pixel is < 20/255 is a true shadow (sensor
        // noise carries no color) -> null, the caller falls back to its guess.
        var vmax = 0;
        for (var yy = y0; yy < y1; yy++) for (var xx = x0; xx < x1; xx++) {
          var p = (yy * W + xx) * 4;
          var v = Math.max(data[p], data[p + 1], data[p + 2]);
          if (v > vmax) vmax = v;
        }
        var sr = 0, sg2 = 0, sb = 0, n = 0;
        if (vmax >= 20) {
          var th = vmax / 2;
          for (var yy = y0; yy < y1; yy++) for (var xx = x0; xx < x1; xx++) {
            var p = (yy * W + xx) * 4;
            if (Math.max(data[p], data[p + 1], data[p + 2]) < th) continue;
            sr += data[p]; sg2 += data[p + 1]; sb += data[p + 2]; n++;
          }
        }
        var avg = n ? [sr / n, sg2 / n, sb / n] : null;
        row.push(avg ? nameColor(avg) : '?');
        rgbRow.push(avg);
      }
      grid.push(row);
      gridRGB.push(rgbRow);
    }
    return { grid: grid, gridRGB: gridRGB, cx: cx, cy: cy, d3: d3, th: 0 };
  }

  // reference-based naming: refs = {colorName: [r,g,b]} collected from the centers
  // of captured faces — ground truth for how each color looks under this lighting.
  // Color distance robust to BOTH the phone re-exposing between face captures
  // (scene brightness drifts) and washed/glare pixels: hue + saturation, both
  // invariant to overall brightness. (Absolute RGB drifts with exposure; pure
  // chromaticity breaks on washed pixels — a glare-spotted red reads closer to
  // the white reference than to red.) Hue in degrees, saturation x100:
  // different faces sit >= ~450 apart, the same face under shifted
  // exposure/white-balance stays < ~150 — the dup threshold sits between.
  function distColor(a, b) {
    var dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
    return dr * dr + dg * dg + db * db;
  }
  function distHS(a, b) {
    var A = hsv(a[0], a[1], a[2]), B = hsv(b[0], b[1], b[2]);
    var dh = A[0] - B[0];
    if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
    var ds = (A[1] - B[1]) * 100;
    return dh * dh + ds * ds;
  }
  function nearestColor(rgb, refs, fallback) {
    if (!rgb) return fallback; // no bright pixels in this cell: the caller's best guess
    var best = null, bd = Infinity;
    for (var c in refs) {
      var d = distHS(rgb, refs[c]);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  // robust naming: k-means over all cells, k clusters seeded by the learned
  // centers. Plain nearest-center is one-sticker statistics: a glare-spotted
  // or half-on-neighbor center biases that color for the whole scan. The
  // cluster re-estimates each color from ALL of its ~9 stickers (circular-mean
  // hue + mean saturation, so 350deg/10deg wraps safely), which self-corrects
  // a bad seed. Assignment uses distHS (exposure-invariant), 3 fixed
  // iterations (deterministic, converges well before then for 54 points).
  function clusterRGB(rgbList, refs) {
    var keys = Object.keys(refs);
    var centers = keys.map(function (k) { var v = hsv(refs[k][0], refs[k][1], refs[k][2]); return [v[0], v[1]]; });
    var pts = [], idx = [];
    for (var i = 0; i < rgbList.length; i++) {
      if (!rgbList[i]) continue;
      var v = hsv(rgbList[i][0], rgbList[i][1], rgbList[i][2]);
      pts.push([v[0], v[1]]); idx.push(i);
    }
    var assign = new Array(rgbList.length);
    for (var it = 0; it < 3; it++) {
      var sin = [], cos = [], sat = [], n = [];
      for (var k = 0; k < keys.length; k++) { sin.push(0); cos.push(0); sat.push(0); n.push(0); }
      for (var p = 0; p < pts.length; p++) {
        var best = 0, bd = Infinity;
        for (var k2 = 0; k2 < keys.length; k2++) {
          var dh = pts[p][0] - centers[k2][0]; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
          var ds = (pts[p][1] - centers[k2][1]) * 100;
          var d = dh * dh + ds * ds;
          if (d < bd) { bd = d; best = k2; }
        }
        assign[idx[p]] = best;
        var rad = pts[p][0] * Math.PI / 180;
        sin[best] += Math.sin(rad); cos[best] += Math.cos(rad); sat[best] += pts[p][1]; n[best]++;
      }
      for (var k3 = 0; k3 < keys.length; k3++) {
        if (n[k3] > 0) { // empty cluster keeps its seed (gets another chance)
          var h = Math.atan2(sin[k3], cos[k3]) * 180 / Math.PI; if (h < 0) h += 360;
          centers[k3] = [h, sat[k3] / n[k3]];
        }
      }
    }
    var names = new Array(rgbList.length);
    for (var i2 = 0; i2 < rgbList.length; i2++) names[i2] = rgbList[i2] ? keys[assign[i2]] : null;
    return names;
  }
  // exactly-nine balancing: a legal cube has exactly 9 stickers per color, so
  // any k-means surplus (R 10 / O 8) is by definition a boundary misassignment
  // (red/orange is the usual one). Move the least-committed surplus cell — the
  // one closest to the deficit color's center (unreadable cells are guesses,
  // they move first) — into the deficit color, until every count is 9.
  function balance9(names, cells, refs, maxMoves) {
    // cap: warm light + glare flips a few red/orange-boundary stickers; a
    // genuinely broken scan (wrong face, whole face misread) needs 9+ moves,
    // so 3 still can't paper one over
    if (maxMoves == null) maxMoves = 3;
    var cnt = {}, i;
    for (i = 0; i < names.length; i++) cnt[names[i]] = (cnt[names[i]] || 0) + 1;
    var moved = 0;
    for (var g = 0; g < maxMoves; g++) {
      var over = null, under = null;
      // scan refs (all 6 colors), not cnt: a deficit color may have 0 cells
      for (var k in refs) { if ((cnt[k] || 0) > 9) over = k; if ((cnt[k] || 0) < 9) under = k; }
      if (!over || !under) break; // already 9 of each
      var bi = -1, bd = Infinity;
      for (i = 0; i < names.length; i++) {
        if (names[i] !== over) continue;
        var d = cells[i] ? distHS(cells[i], refs[under]) : -1;
        if (d < bd) { bd = d; bi = i; }
      }
      names[bi] = under; cnt[over]--; cnt[under] = (cnt[under] || 0) + 1; moved++;
    }
    return moved;
  }



  // ---------------- per-capture white balance ----------------
  // Sticker colors in scene-referred terms (the cube under neutral light).
  // The capture protocol knows which face is being shown, so its center
  // sticker's TRUE color is known: cal = measured center / true center is the
  // light + exposure of that one capture, and dividing every cell by cal puts
  // naming back in scene-referred space — warm light can't compress red toward
  // orange, glare can't wash red toward white. White is captured first; its
  // blue channel anchors the blue of the yellow/orange faces (true blue ~ 0).
  var TRUE_RGB = { W: [244, 244, 236], Y: [255, 213, 0], O: [255, 123, 0], R: [211, 47, 47], G: [30, 158, 48], B: [21, 101, 192] };
  function calibOf(center, trueRGB, cbGlobal) {
    var c = [center[0] / trueRGB[0], center[1] / trueRGB[1], center[2] / trueRGB[2]];
    if (trueRGB[2] < 8 && cbGlobal) c[2] = cbGlobal; // true blue ~ 0: borrow the white face's blue
    return c;
  }
  function whiteBalanceGrid(gridRGB, cal) {
    var g = [];
    for (var r = 0; r < 3; r++) {
      g.push([]);
      for (var q = 0; q < 3; q++) {
        var p = gridRGB[r][q];
        g[r].push(p ? [Math.min(255, p[0] / cal[0]), Math.min(255, p[1] / cal[1]), Math.min(255, p[2] / cal[2])] : null);
      }
    }
    return g;
  }

  // ---------------- assembly + legality ----------------
  // COLOR_FOR_FACE: U=Y D=W F=B(blue) B=G(green) L=O(orange) R=R(red)
  var COLOR_FOR_FACE = { U: 'Y', D: 'W', F: 'B', B: 'G', L: 'O', R: 'R' };
  function assemble(faceOfCenter) {
    // faceOfCenter: {faceName: {grid:3x3}} where faceName in U..R, chosen by center color
    var counts = {};
    for (var f in faceOfCenter) for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      var ch = faceOfCenter[f].grid[r][c]; counts[ch] = (counts[ch] || 0) + 1;
    }
    var need = ['W','Y','O','R','G','B'];
    if (Object.keys(counts).length !== 6) return null;
    for (var i = 0; i < 6; i++) if (counts[need[i]] !== 9) return null;
    var s54 = [];
    for (var f2 = 0; f2 < 6; f2++) {
      var fname = 'UDFBLR'[f2];
      var src = faceOfCenter[fname];
      if (!src) return null;
      for (var r2 = 0; r2 < 3; r2++) for (var c2 = 0; c2 < 3; c2++) s54.push(src.grid[r2][c2]);
    }
    return s54.join('');
  }

  var api = {
    solve: solve, fastSolve: fastSolve, toPieceState: toPieceState, isSolved: isSolved, isSolvedPs: isSolvedPs,
    applyMovePerm: applyMovePerm, applyMovePs: applyMovePs, inG1: inG1,
    MOVES: MOVES, SOLVED: SOLVED, GOAL: GOAL,
    hsv: hsv, nameColor: nameColor,
    readFace: readFace, assemble: assemble, distColor: distColor, distHS: distHS, nearestColor: nearestColor,
    clusterRGB: clusterRGB, balance9: balance9,
    TRUE_RGB: TRUE_RGB, calibOf: calibOf, whiteBalanceGrid: whiteBalanceGrid,
    COLOR_FOR_FACE: COLOR_FOR_FACE, buildTables: buildTables,
    CORNERS: CORNERS, EDGES: EDGES,
    _h1: h1, _h2: h2, _tables: function () { return T; },
    setProgress: setProgress, _timedOut: function () { return _stop; },
    _p1DFS: p1DFS, _p2Solve: p2Solve,
    _coord: { CO: coordCO, EO: coordEO, EEC: coordEEC, CP: coordCP, MSEP: coordMSEP, EEP: coordEEP },
    _nodes: function () { return _nodes; }, _resetNodes: function () { _nodes = 0; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.cubelib = api;
})(typeof window !== 'undefined' ? window : globalThis);
