// ui.js — camera + real-time guided capture for the Rubik scanner. Uses window.cubelib.
// Capture protocol pins each face's orientation, so the read grid maps 1:1 to the
// state model (no orientation-sensor dependency):
//   F/B/L/R : face forward, YELLOW on top
//   U / D   : face forward, GREEN  on top
(function () {
  'use strict';
  var cl = window.cubelib;
  var $ = function (id) { return document.getElementById(id); };
  var video = $('video'), startEl = $('start'), resultEl = $('result');
  var stepCard = $('stepCard'), stepCount = $('stepCount'), stepBig = $('stepBig'),
      stepFace = $('stepFace'), stepTurn = $('stepTurn'), nextBtn = $('nextBtn'), backBtn = $('backBtn'),
      diagCan = $('stepDiagram'), dCtx = diagCan.getContext('2d');
  var STEP_FACE = { U: 'TOP', D: 'BOTTOM', F: 'FRONT', B: 'BACK', L: 'LEFT', R: 'RIGHT' };
  var TURN_WORD = { '': 'a quarter turn, clockwise', "'": 'a quarter turn, counter-clockwise', '2': 'a half turn (180°)' };
  var stepMoves = [], stepIdx = 0, stepDone = false, stepState = null;

  // the 9 stickers of face f in the state AFTER the steps taken so far
  function faceStickers(f, upto) {
    var st = stepState.split('');
    for (var i = 0; i < upto; i++) st = cl.applyMovePerm(st, cl.MOVES.find(function (m) { return m.name === stepMoves[i]; }).perm);
    var base = { U: 0, D: 9, F: 18, B: 27, L: 36, R: 45 }[f];
    var out = [];
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) out.push(st[base + r * 3 + c]);
    return out;
  }
  function head(x, y, a) { // filled arrowhead at (x,y) pointing along angle a
    dCtx.beginPath();
    dCtx.moveTo(x, y);
    dCtx.lineTo(x - 15 * Math.cos(a - 0.45), y - 15 * Math.sin(a - 0.45));
    dCtx.lineTo(x - 15 * Math.cos(a + 0.45), y - 15 * Math.sin(a + 0.45));
    dCtx.closePath(); dCtx.fill();
  }
  function drawArrow(mod) {
    // canvas angles: 0 = right, increasing = clockwise on screen
    var R = 72, cx = 75, cy = 75, D = Math.PI / 180;
    dCtx.lineCap = 'round';
    function arc(a0, a1, ccw) {
      dCtx.lineWidth = 11; dCtx.strokeStyle = '#111';
      dCtx.beginPath(); dCtx.arc(cx, cy, R, a0 * D, a1 * D, ccw); dCtx.stroke();
      dCtx.lineWidth = 6; dCtx.strokeStyle = '#fff';
      dCtx.beginPath(); dCtx.arc(cx, cy, R, a0 * D, a1 * D, ccw); dCtx.stroke();
    }
    function tip(a, cw) {
      var x = cx + R * Math.cos(a * D), y = cy + R * Math.sin(a * D);
      dCtx.fillStyle = '#fff'; dCtx.strokeStyle = '#111'; dCtx.lineWidth = 2;
      head(x, y, cw ? a * D + Math.PI / 2 : a * D - Math.PI / 2); dCtx.stroke();
    }
    if (mod === '2') { arc(-170, -10, false); tip(-10, true); arc(10, 170, false); tip(170, true); }
    else if (mod === "'") { arc(20, -160, true); tip(-160, false); }
    else { arc(-160, 20, false); tip(20, true); }
  }
  function drawDiagram(f, mod) {
    var S = 42, G = 3, O = (150 - S * 3 - G * 2) / 2;
    var cells = faceStickers(f, stepIdx);
    dCtx.clearRect(0, 0, 150, 150);
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      dCtx.fillStyle = FACE_HEX[cells[r * 3 + c]];
      dCtx.fillRect(O + c * (S + G), O + r * (S + G), S, S);
    }
    dCtx.strokeStyle = '#1118'; dCtx.lineWidth = 4;
    dCtx.strokeRect(O - 2, O - 2, S * 3 + G * 2 + 4, S * 3 + G * 2 + 4);
    drawArrow(mod);
  }

  function renderStep() {
    if (stepDone || stepMoves.length === 0) {
      stepCount.textContent = stepMoves.length ? stepMoves.length + ' / ' + stepMoves.length : '';
      stepBig.textContent = '✓';
      stepFace.textContent = stepMoves.length ? 'All done — cube solved!' : 'Already solved!';
      stepTurn.textContent = '';
      nextBtn.textContent = 'done ✓';
      dCtx.clearRect(0, 0, 150, 150);
      return;
    }
    var tok = stepMoves[stepIdx], f = tok[0], mod = tok.length > 1 ? tok[1] : '';
    drawDiagram(f, mod); // the face as it is right now, before this turn
    stepCount.textContent = (stepIdx + 1) + ' / ' + stepMoves.length;
    stepBig.textContent = tok;
    stepFace.textContent = STEP_FACE[f] + ' face (' + FACE_WORD[f].toLowerCase() + ')';
    stepTurn.textContent = 'Turn ' + TURN_WORD[mod] + ' — as seen from that face';
    nextBtn.textContent = stepIdx === stepMoves.length - 1 ? 'done ✓' : 'next →';
  }
  function stepNext() {
    if (!stepMoves.length) return;
    if (stepIdx < stepMoves.length - 1) stepIdx++;
    else stepDone = true;
    renderStep();
  }
  function stepBack() {
    if (stepDone) { stepDone = false; renderStep(); return; }
    if (stepIdx > 0) stepIdx--;
    renderStep();
  }
  function showStepper(sol, state54) {
    stepMoves = sol ? sol.split(' ') : [];
    stepState = state54;
    stepIdx = 0; stepDone = false;
    renderStep();
  }
  stepCard.addEventListener('click', function (e) { if (e.target !== backBtn) stepNext(); });
  backBtn.addEventListener('click', stepBack);
  var msgEl = $('msg'), hintEl = $('hint'), topEl = $('top');

  var FACE_HEX = { W: '#f4f4ec', Y: '#ffd500', O: '#ff7b00', R: '#d32f2f', G: '#1e9e30', B: '#1565c0' };
  var FACE_WORD = { F: 'BLUE', R: 'RED', B: 'GREEN', L: 'ORANGE', U: 'YELLOW', D: 'WHITE' };
  var ORDER = ['F', 'R', 'B', 'L', 'U', 'D'];
  var UP_FOR = { F: 'Y', R: 'Y', B: 'Y', L: 'Y', U: 'B', D: 'B' };
  // when face V is toward the camera, clockwise from TOP: where the other faces sit
  var AROUND = {
    F: ['U', 'R', 'D', 'L'],
    B: ['U', 'L', 'D', 'R'],
    L: ['U', 'F', 'D', 'B'],
    R: ['U', 'B', 'D', 'F'],
    U: ['B', 'R', 'F', 'L'],
    D: ['B', 'L', 'F', 'R']
  };
  var OPP = { U: 'D', D: 'U', F: 'B', B: 'F', L: 'R', R: 'L' };
  var colorOf = function (face) { return cl.COLOR_FOR_FACE[face]; };
  var faceOfColor = {};
  Object.keys(cl.COLOR_FOR_FACE).forEach(function (f) { faceOfColor[cl.COLOR_FOR_FACE[f]] = f; });

  function upWord(face) { return FACE_WORD[faceOfColor[UP_FOR[face]]]; }

  // where is target T relative to visible face V?
  function turnHint(V, T) {
    if (T === V) return 'hold still';
    if (T === OPP[V]) return 'it is on the BACK — flip the cube over';
    var a = AROUND[V];
    for (var i = 0; i < 4; i++) if (a[i] === T) {
      if (i === 0) return 'it is on TOP — tilt the cube toward you';
      if (i === 2) return 'it is on the BOTTOM — tilt the cube away from you';
      if (i === 1) return 'it is to your RIGHT — turn the cube LEFT';
      return 'it is to your LEFT — turn the cube RIGHT';
    }
    return 'rotate the cube to show it';
  }

  var captured = {};      // color -> {grid:3x3}
  var reading = false, running = false, stream = null;
  var stable = null, stableCount = 0, frameNo = 0;

  var S = 120;
  var aCan = document.createElement('canvas');
  var aCtx = aCan.getContext('2d', { willReadFrequently: true });

  function smallFrame() {
    var w = S, h = Math.max(1, Math.round(S * video.videoHeight / video.videoWidth));
    aCan.width = w; aCan.height = h;
    aCtx.drawImage(video, 0, 0, w, h);
    return aCtx.getImageData(0, 0, w, h);
  }
  function fullFrame() {
    var w = 520, h = Math.max(1, Math.round(w * video.videoHeight / video.videoWidth));
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(video, 0, 0, w, h);
    return { data: x.getImageData(0, 0, w, h), w: w, h: h };
  }

  // dominant sticker color in the center box of the small frame
  function frontColor(d) {
    var w = d.width, h = d.height, cx = w / 2, cy = h / 2;
    var r = Math.floor(Math.min(w, h) * 0.14);
    var cnt = [0, 0, 0, 0, 0, 0], ok = 0, tot = 0;
    for (var y = cy - r; y < cy + r; y += 2) for (var x = cx - r; x < cx + r; x += 2) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      var i = (y * w + x) * 4;
      tot++;
      if (!cl.stickerAt(d[i], d[i + 1], d[i + 2])) continue;
      ok++;
      var hv = cl.hsv(d[i], d[i + 1], d[i + 2]), s = hv[1], hh = hv[0];
      var k = s < 0.15 ? 0 : (hh < 12 || hh >= 345 ? 3 : (hh < 40 ? 2 : (hh < 70 ? 1 : (hh < 170 ? 4 : 5))));
      cnt[k]++;
    }
    var names = ['W', 'Y', 'O', 'R', 'G', 'B'];
    var best = -1, bv = 0;
    for (var k2 = 0; k2 < 6; k2++) if (cnt[k2] > bv) { bv = cnt[k2]; best = k2; }
    var cov = tot ? ok / tot : 0;
    return { color: (cov > 0.5 && bv > tot * 0.2) ? names[best] : null, cov: cov };
  }

  function remaining() { return ORDER.filter(function (f) { return !captured[colorOf(f)]; }); }

  function updateChips() {
    topEl.innerHTML = '';
    for (var i = 0; i < ORDER.length; i++) {
      var f = ORDER[i], c = colorOf(f), done = !!captured[c];
      var div = document.createElement('div');
      div.className = 'chip' + (done ? ' done' : '');
      div.style.background = done ? FACE_HEX[c] : '#222';
      div.style.color = (c === 'W' || c === 'Y') ? '#333' : '#fff';
      div.textContent = FACE_WORD[f][0];
      topEl.appendChild(div);
    }
  }

  function frame() {
    frameNo++;
    if (frameNo % 2) return; // ~30fps analysis
    var d = smallFrame();
    var fc = frontColor(d);
    var rem = remaining();
    if (rem.length === 0) { finish(); return; }
    var next = rem[0], need = colorOf(next);

    if (fc.color && fc.color === need) {
      if (fc.color === stable) stableCount++; else { stable = fc.color; stableCount = 1; }
      msgEl.textContent = 'HOLD STILL — reading soon';
      hintEl.textContent = next === 'U' || next === 'D' ? 'keep ' + upWord(next) + ' on top' : 'keep ' + upWord(next) + ' on top';
      if (stableCount >= 6 && fc.cov > 0.55) { capture(need, next); return; }
      return;
    }
    stable = null; stableCount = 0;

    if (fc.color) {
      var seen = faceOfColor[fc.color];
      msgEl.textContent = 'I see ' + FACE_WORD[seen] + ' — I need ' + FACE_WORD[next];
      hintEl.textContent = turnHint(seen, next) + '  (' + FACE_WORD[next] + ' forward, ' + upWord(next) + ' on top)';
    } else {
      msgEl.textContent = 'Show the ' + FACE_WORD[next] + ' face';
      hintEl.textContent = FACE_WORD[next] + ' forward, ' + upWord(next) + ' on top · hold the cube close so it fills the frame';
    }
  }

  function capture(color, face) {
    reading = true;
    msgEl.textContent = 'Reading ' + FACE_WORD[face] + ' face…';
    hintEl.textContent = 'hold still';
    setTimeout(function () {
      try {
        var f = fullFrame();
        var res = cl.readFace(f.data, f.w, f.h);
        if (res) {
          if (res.grid[1][1] !== color) {
            // center disagrees with the fast detector — don't trust this read
            msgEl.textContent = 'Read looks wrong — try again';
            hintEl.textContent = 'center should be ' + FACE_WORD[face];
          } else {
            captured[color] = { grid: res.grid };
            updateChips();
            stable = null; stableCount = 0;
            var rem = remaining();
            msgEl.textContent = 'Got ' + FACE_WORD[face] + '!';
            hintEl.textContent = rem.length ? 'next: ' + FACE_WORD[rem[0]] + ' forward, ' + upWord(rem[0]) + ' on top' : 'solving…';
          }
        } else {
          msgEl.textContent = 'Could not read — try again';
          hintEl.textContent = 'fill the frame with the ' + FACE_WORD[face] + ' face, ' + upWord(face) + ' on top';
        }
      } catch (e) { msgEl.textContent = 'Read error'; hintEl.textContent = String(e); }
      reading = false;
      if (running) requestAnimationFrame(frame);
    }, 60);
  }

  function buildFaceState() {
    var fof = {};
    for (var color in captured) fof[faceOfColor[color]] = captured[color];
    return fof;
  }

  function netCanvas(st) {
    var cv = $('net'), x = cv.getContext('2d');
    var LAYOUT = [['U', 1, 0], ['L', 0, 1], ['F', 1, 1], ['R', 2, 1], ['B', 3, 1], ['D', 1, 2]];
    var FIDX = { U: 0, D: 9, F: 18, B: 27, L: 36, R: 45 };
    var S = 34, G = 2, F = S * 3 + G * 2, PAD = 20;
    cv.width = 4 * F + PAD; cv.height = 3 * F + PAD;
    x.fillStyle = '#222'; x.fillRect(0, 0, cv.width, cv.height);
    for (var i = 0; i < LAYOUT.length; i++) {
      var fn = LAYOUT[i][0], col = LAYOUT[i][1], row = LAYOUT[i][2], base = FIDX[fn];
      for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
        var ch = st[base + r * 3 + c];
        x.fillStyle = FACE_HEX[ch];
        roundRect(x, PAD + col * F + c * (S + G), PAD + row * F + r * (S + G), S, S, 6); x.fill();
      }
    }
  }
  function roundRect(x, a, b, w, h, r) {
    x.beginPath();
    x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath();
  }

  var SOLVE_BUDGET = 10000; // the answer always arrives within this, hard state or not

  // a legal state for free: a random 10-20 move scramble of the solved cube
  function randomState() {
    var st = cl.SOLVED.split('');
    var n = 10 + (Math.random() * 11 | 0);
    for (var i = 0; i < n; i++) st = cl.applyMovePerm(st, cl.MOVES[Math.random() * 18 | 0].perm);
    return st.join('');
  }

  function solveAndShow(st) {
    var t0 = Date.now();
    cl.setProgress(function (nodes, now, cur) {
      var s = Math.round((now - t0) / 1000);
      var best = cur && cur.best < 1e9 ? cur.best : null;
      msgEl.textContent = 'Solving… ' + s + 's' + (best ? ' · best so far ' + best + ' moves' : '');
      hintEl.textContent = 'complex states take up to ' + Math.round(SOLVE_BUDGET / 1000) + 's';
    });
    // phase A: a valid solution fast (usually < 2s) — the floor answer + search seed
    var seed = cl.fastSolve(st, 1500);
    var seedLen = seed ? seed.split(' ').length : 0;
    // phase B: optimal search within the remaining budget
    var sol = cl.solve(st, Math.max(1000, SOLVE_BUDGET - (Date.now() - t0)), seedLen);
    var ms = Date.now() - t0;
    cl.setProgress(null);
    var answer, label;
    if (sol) { answer = sol; label = cl._timedOut() ? 'best within 10s' : 'optimal'; }
    else if (seed) { answer = seed; label = 'near-optimal (complex state)'; }
    else {
      msgEl.textContent = 'No solution in 10s';
      hintEl.textContent = 'try again';
      return;
    }
    resultEl.style.display = 'flex';
    $('resTitle').textContent = 'Solution · ' + answer.split(' ').length + ' moves · ' + label + ' · ' + ms + ' ms';
    $('moves').textContent = answer;
    showStepper(answer, st);
    $('resMeta').textContent = st;
    netCanvas(st);
  }

  function runTest() { // test mode: skip the camera, solve a random state
    msgEl.textContent = 'Solving…';
    hintEl.textContent = 'random cube';
    setTimeout(function () { solveAndShow(randomState()); }, 80);
  }

  function finish() {
    running = false;
    msgEl.textContent = 'Solving…';
    hintEl.textContent = 'first solve warms the solver tables';
    // let the message paint before the (blocking) table build + search
    setTimeout(function () {
      var st = cl.assemble(buildFaceState());
      if (!st) {
        msgEl.textContent = 'CV failed';
        hintEl.textContent = 'the reads don\'t form a legal cube — scan again';
        return;
      }
      solveAndShow(st);
    }, 80);
  }

  function loop() { if (running && !reading) frame(); if (running) requestAnimationFrame(loop); }

  function begin() {
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } }, audio: false
    }).then(function (s) {
      stream = s; video.srcObject = s;
      video.onloadedmetadata = function () {
        video.play();
        captured = {}; updateChips();
        startEl.style.display = 'none';
        running = true; requestAnimationFrame(loop);
      };
    }).catch(function (e) { msgEl.textContent = 'Camera error'; hintEl.textContent = String(e); });
  }

  $('begin').onclick = begin;
  $('testBtn').onclick = runTest;
  $('testAgain').onclick = function () { resultEl.style.display = 'none'; runTest(); };
  $('again').onclick = function () {
    resultEl.style.display = 'none';
    captured = {}; stable = null; stableCount = 0; updateChips();
    running = true; requestAnimationFrame(loop);
  };
})();
