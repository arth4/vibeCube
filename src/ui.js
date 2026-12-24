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
      playBtn = $('playBtn'),
      frontB = $('frontBefore'), frontA = $('frontAfter'),
      bCtx = frontB.getContext('2d'), aCtx = frontA.getContext('2d');
  var STEP_FACE = { U: 'TOP', D: 'BOTTOM', F: 'FRONT', B: 'BACK', L: 'LEFT', R: 'RIGHT' };
  // direction words and arrows are all from the FRONT view's point of view:
  // B (clockwise as seen from behind) is counter-clockwise as seen from the front
  var VIEW = { U: 'looking down from above', D: 'looking up from below', F: 'looking straight at the front',
               B: 'as seen from the front', L: 'looking at the left side', R: 'looking at the right side' };
  var stepMoves = [], stepIdx = 0, stepDone = false, stepState = null;

  // state54 after the first k moves have been done
  function stateUpto(k) {
    var st = stepState.split('');
    for (var i = 0; i < k; i++) st = cl.applyMovePerm(st, cl.MOVES.find(function (m) { return m.name === stepMoves[i]; }).perm);
    return st.join('');
  }

  // the 3x3 FRONT face (state54 base 18) on a canvas, margin included for arrows
  function drawFront(canvas, st, size) {
    var x = canvas.getContext('2d');
    var O = Math.round(size * 0.12), G = Math.max(2, Math.round(size * 0.02));
    var S = Math.floor((size - 2 * O - 2 * G) / 3);
    var block = 3 * S + 2 * G, ox = Math.round((size - block) / 2);
    x.clearRect(0, 0, size, size);
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      x.fillStyle = FACE_HEX[st[18 + r * 3 + c]];
      roundRect(x, ox + c * (S + G), ox + r * (S + G), S, S, Math.max(3, Math.round(S / 9))); x.fill();
    }
    x.strokeStyle = '#1118'; x.lineWidth = Math.max(2, Math.round(size * 0.02));
    x.strokeRect(ox - 2, ox - 2, block + 4, block + 4);
  }
  // per-face motion arrow on a front view: U/D get a straight arrow top/bottom,
  // L/R one on the left/right margin — all showing the visible motion of the
  // turning layer's edge of the front, as seen from the front; F/B get a
  // rotation arc over the face (B as viewed from the back, per the caption)
  function frontArrow(canvas, size, tok) {
    var face = tok[0], mod = tok.length > 1 ? tok[1] : '';
    var x = canvas.getContext('2d'), cx = size / 2, cy = size / 2, D = Math.PI / 180;
    var L = Math.round(size * 0.2), R = Math.round(size * 0.27), m = Math.round(size * 0.07);
    var H = Math.max(6, Math.round(size * 0.06)), lw1 = Math.max(3, size / 40), lw2 = Math.max(1.5, size / 80);
    var wS = Math.round(lw1 * 1.75), hS = Math.round(H * 1.5); // straight (U/D/L/R) arrows: chunkier than the arcs
    x.lineCap = 'round';
    function headAt(a, b, ang, h) {
      h = h || H;
      x.fillStyle = '#fff'; x.strokeStyle = '#111'; x.lineWidth = 2;
      x.beginPath();
      x.moveTo(a, b);
      x.lineTo(a - h * Math.cos(ang - 0.5), b - h * Math.sin(ang - 0.5));
      x.lineTo(a - h * Math.cos(ang + 0.5), b - h * Math.sin(ang + 0.5));
      x.closePath(); x.fill(); x.stroke();
    }
    function line(a0, b0, a1, b1, w) {
      w = w || lw1;
      x.lineWidth = w; x.strokeStyle = '#111';
      x.beginPath(); x.moveTo(a0, b0); x.lineTo(a1, b1); x.stroke();
      x.lineWidth = Math.max(1.5, w / 2); x.strokeStyle = '#fff';
      x.beginPath(); x.moveTo(a0, b0); x.lineTo(a1, b1); x.stroke();
    }
    function times2() { // "x2" badge at the view center, for half turns
      x.font = '700 ' + Math.round(size * 0.2) + 'px system-ui, Arial, sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.lineWidth = Math.max(3, size / 32); x.strokeStyle = '#111';
      x.strokeText('×2', cx, cy);
      x.fillStyle = '#fff';
      x.fillText('×2', cx, cy);
    }
    if (face === 'F' || face === 'B') {
      function arcTip(a0, a1, ccw) {
        x.lineWidth = lw1 + 1; x.strokeStyle = '#111';
        x.beginPath(); x.arc(cx, cy, R, a0 * D, a1 * D, ccw); x.stroke();
        x.lineWidth = lw2; x.strokeStyle = '#fff';
        x.beginPath(); x.arc(cx, cy, R, a0 * D, a1 * D, ccw); x.stroke();
        headAt(cx + R * Math.cos(a1 * D), cy + R * Math.sin(a1 * D),
               ccw ? a1 * D - Math.PI / 2 : a1 * D + Math.PI / 2);
      }
      var ccw = (mod === "'") !== (face === 'B'); // B drawn as seen from the front
      if (mod === '2') { arcTip(-170, -10, false); arcTip(10, 170, false); times2(); }
      else if (ccw) arcTip(20, -160, true);
      else arcTip(-160, 20, false);
      return;
    }
    if (face === 'U' || face === 'D') {
      var y = face === 'U' ? m : size - m;
      var s = (face === 'U' ? -1 : 1) * (mod === "'" ? -1 : 1); // U: front-top strip goes left, D: front-bottom goes right
      if (mod === '2') { line(cx - L, y, cx + L, y, wS); headAt(cx - L, y, Math.PI, hS); headAt(cx + L, y, 0, hS); times2(); }
      else { line(cx - L * s, y, cx + L * s, y, wS); headAt(cx + L * s, y, s > 0 ? 0 : Math.PI, hS); }
    } else {
      var xx = face === 'L' ? m : size - m;
      var s2 = (face === 'R') === (mod === "'") ? 1 : -1; // L: front column down, R: front column up (un-primed)
      if (mod === '2') { line(xx, cy - L, xx, cy + L, wS); headAt(xx, cy - L, -Math.PI / 2, hS); headAt(xx, cy + L, Math.PI / 2, hS); times2(); }
      else { line(xx, cy - L * s2, xx, cy + L * s2, wS); headAt(xx, cy + L * s2, s2 > 0 ? Math.PI / 2 : -Math.PI / 2, hS); }
    }
  }

  function renderStep() {
    var tok = (stepMoves.length && !stepDone) ? stepMoves[stepIdx] : null;
    if (stepMoves.length) {
      // current front, with the motion arrow, -> front after this step
      var k = stepDone ? stepMoves.length : stepIdx;
      drawFront(frontB, stateUpto(k), 160);
      if (tok) frontArrow(frontB, 160, tok);
      drawFront(frontA, stateUpto(k + (stepDone ? 0 : 1)), 160);
    } else {
      bCtx.clearRect(0, 0, 160, 160);
      aCtx.clearRect(0, 0, 160, 160);
    }
    if (!tok) {
      stepCount.textContent = stepMoves.length ? stepMoves.length + ' / ' + stepMoves.length : '';
      stepBig.textContent = '✓';
      stepFace.textContent = stepMoves.length ? 'All done — cube solved!' : 'Already solved!';
      stepTurn.textContent = '';
      nextBtn.textContent = 'done ✓';
      return;
    }
    var f = tok[0], mod = tok.length > 1 ? tok[1] : '';
    stepCount.textContent = (stepIdx + 1) + ' / ' + stepMoves.length;
    stepBig.textContent = tok;
    stepFace.textContent = STEP_FACE[f] + ' face (' + FACE_WORD[f].toLowerCase() + ')';
    var cw = (mod === "'") !== (f === 'B'); // matches the arrow: front-view direction
    stepTurn.textContent = (mod === '2' ? 'Turn it a half turn (180°)'
      : 'Turn it ' + (cw ? 'counter-clockwise' : 'clockwise') + ' (a quarter turn)')
      + ' — ' + VIEW[f];
    nextBtn.textContent = stepIdx === stepMoves.length - 1 ? 'done ✓' : 'next →';
  }
  function stepNext() {
    if (!stepMoves.length) return;
    setPlaying(false); // manual control stops auto-play
    if (stepIdx < stepMoves.length - 1) stepIdx++;
    else stepDone = true;
    renderStep();
  }
  function stepBack() {
    setPlaying(false);
    if (stepDone) { stepDone = false; renderStep(); return; }
    if (stepIdx > 0) stepIdx--;
    renderStep();
  }
  // auto-play: one step per PLAY_MS (time for a real physical move)
  var playTimer = null, PLAY_MS = 3000;
  function setPlaying(p) {
    if (playTimer) { clearTimeout(playTimer); playTimer = null; }
    playBtn.textContent = p ? '⏸ pause' : '▶ play';
    if (p) playTimer = setTimeout(playTick, PLAY_MS);
  }
  function playTick() {
    if (stepDone) { setPlaying(false); return; }
    if (stepIdx < stepMoves.length - 1) stepIdx++;
    else stepDone = true;
    renderStep();
    if (stepDone) setPlaying(false);
    else playTimer = setTimeout(playTick, PLAY_MS);
  }
  function togglePlay() {
    if (playTimer) { setPlaying(false); return; }
    if (!stepMoves.length) return;
    if (stepDone) { stepDone = false; stepIdx = 0; renderStep(); } // replay from the start
    setPlaying(true);
  }
  function showStepper(sol, state54) {
    stepMoves = sol ? sol.split(' ') : [];
    stepState = state54;
    stepIdx = 0; stepDone = false;
    setPlaying(false);
    renderStep();
  }
  stepCard.addEventListener('click', function (e) { if (e.target !== backBtn && e.target !== playBtn) stepNext(); });
  backBtn.addEventListener('click', stepBack);
  playBtn.addEventListener('click', togglePlay);
  var msgEl = $('msg'), hintEl = $('hint'), topEl = $('top'), barEl = $('bar');
  var errBox = $('err'), failNetEl = $('failNet'), solveWatchdog = null;
  var VCB_V = window.__VCB_V || '?'; // version from build.js (bumped on every push)
  var verEl = $('ver');
  if (verEl) verEl.textContent = 'v' + VCB_V;
  // every failure must be VISIBLE: the start/result overlays (z-20) cover #status
  // (z-6), so a message set there while returning to the start screen is invisible.
  // fail() shows the problem on the start screen itself; nothing may fail silently.
  function fail(title, detail) {
    running = false; reading = false;
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } // release the camera
    if (solveWatchdog) { clearTimeout(solveWatchdog); solveWatchdog = null; }
    resultEl.style.display = 'none';
    startEl.style.display = 'flex';
    msgEl.textContent = title; hintEl.textContent = String(detail || '');
    if (errBox) { errBox.textContent = title + (detail ? ' — ' + detail : '') + ' · v' + VCB_V; errBox.style.display = 'block'; }
  }
  function clearFail() {
    if (errBox) errBox.style.display = 'none';
    if (failNetEl) failNetEl.style.display = 'none';
  }

  var FACE_HEX = { W: '#f4f4ec', Y: '#ffd500', O: '#ff7b00', R: '#d32f2f', G: '#1e9e30', B: '#1565c0' };
  var FACE_WORD = { F: 'BLUE', R: 'RED', B: 'GREEN', L: 'ORANGE', U: 'YELLOW', D: 'WHITE' };
  // blue, red, green, orange — all with yellow on top: each is the same 90°
  // turn of the cube, no flips; then the two caps in the easiest holds: white
  // with orange on top (one tip back from the orange-forward hold), then yellow
  // with red on top (flip it over)
  var ORDER = ['F', 'R', 'B', 'L', 'D', 'U'];
  var UP_FOR = { F: 'Y', R: 'Y', B: 'Y', L: 'Y', U: 'R', D: 'O' };
  var colorOf = function (face) { return cl.COLOR_FOR_FACE[face]; };
  var faceOfColor = {};
  Object.keys(cl.COLOR_FOR_FACE).forEach(function (f) { faceOfColor[cl.COLOR_FOR_FACE[f]] = f; });

  function upWord(face) { return FACE_WORD[faceOfColor[UP_FOR[face]]]; }

  var captured = {};      // color -> {grid:3x3}
  var reading = false, running = false, stream = null;
  var frameNo = 0, guideFace = null, noteUntil = 0;

  var S = 120;
  var aCan = document.createElement('canvas');
  var aCtx = aCan.getContext('2d', { willReadFrequently: true });

  // the part of the sensor frame that is actually visible: object-fit:cover
  // crops the video to the element (in portrait that's a narrow center strip)
  function videoCrop() {
    var vw = video.videoWidth, vh = video.videoHeight;
    var ew = video.clientWidth, eh = video.clientHeight;
    if (!vw || !vh || !ew || !eh) return null;
    var scale = Math.max(ew / vw, eh / vh);
    var sw = ew / scale, sh = eh / scale;
    return [(vw - sw) / 2, (vh - sh) / 2, sw, sh];
  }
  function smallFrame() {
    var src = videoCrop() || [0, 0, video.videoWidth, video.videoHeight];
    var w = S, h = Math.max(1, Math.round(S * src[3] / src[2]));
    aCan.width = w; aCan.height = h;
    aCtx.drawImage(video, src[0], src[1], src[2], src[3], 0, 0, w, h);
    return aCtx.getImageData(0, 0, w, h);
  }
  function fullFrame() {
    var src = videoCrop() || [0, 0, video.videoWidth, video.videoHeight];
    var w = 520, h = Math.max(1, Math.round(w * src[3] / src[2]));
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(video, src[0], src[1], src[2], src[3], 0, 0, w, h);
    // .data — the raw pixel array (readFace indexes it directly; an ImageData object is not an array)
    return { data: x.getImageData(0, 0, w, h).data, w: w, h: h };
  }

  // the center sticker's color — the face's ground truth (a face is named by its
  // center). The box must stay INSIDE the center sticker: the face is 58% of the
  // smaller frame dim, so one sticker is ~0.193 of it; 0.07 leaves a safe margin.
  // (A bigger box let the neighboring stickers outvote the center on scrambled faces.)
  function frontColor(d) {
    // integer center: a fractional cy makes (y * w + x) land on the wrong column
    var data = d.data, w = d.width, h = d.height, cx = Math.round(w / 2), cy = Math.round(h / 2);
    var r = Math.floor(Math.min(w, h) * 0.07);
    // brightness is relative to the box's own brightest pixel (a fixed threshold
    // rejected whole faces in a dim room; a tap declares the face, so accept it)
    var vmax = 0;
    for (var y2 = cy - r; y2 < cy + r; y2 += 2) for (var x2 = cx - r; x2 < cx + r; x2 += 2) {
      if (x2 < 0 || y2 < 0 || x2 >= w || y2 >= h) continue;
      var i2 = (y2 * w + x2) * 4;
      var v2 = Math.max(data[i2], data[i2 + 1], data[i2 + 2]);
      if (v2 > vmax) vmax = v2;
    }
    var floor = vmax >= 20; // brightest pixel < 20/255: sensor noise, no color
    var th = vmax / 2;
    var cnt = [0, 0, 0, 0, 0, 0], ok = 0, tot = 0, sr = 0, sg = 0, sb = 0, srb = 0, sgb = 0, sbb = 0;
    for (var y = cy - r; y < cy + r; y += 2) for (var x = cx - r; x < cx + r; x += 2) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      var i = (y * w + x) * 4;
      tot++;
      sr += data[i]; sg += data[i + 1]; sb += data[i + 2];
      var hv = cl.hsv(data[i], data[i + 1], data[i + 2]);
      if (!floor || Math.max(data[i], data[i + 1], data[i + 2]) < th) continue;
      ok++;
      srb += data[i]; sgb += data[i + 1]; sbb += data[i + 2];
      var s = hv[1], hh = hv[0];
      // same white rule as nameColor: cast-white (e.g. cream under warm light) is
      // bright + low-saturation; real cube colors stay s >= ~0.7. "bright" is
      // relative (vs the box's max) so it holds in dim rooms too
      var k = s < 0.15 ? 0 : (s < 0.5 && hv[2] * 255 > vmax * 0.6 ? 0 : (hh < 12 || hh >= 345 ? 3 : (hh < 40 ? 2 : (hh < 70 ? 1 : (hh < 170 ? 4 : 5)))));
      cnt[k]++;
    }
    var names = ['W', 'Y', 'O', 'R', 'G', 'B'];
    var best = -1, bv = 0;
    for (var k2 = 0; k2 < 6; k2++) if (cnt[k2] > bv) { bv = cnt[k2]; best = k2; }
    var cov = tot ? ok / tot : 0;
    var color = (cov > 0.5 && bv > tot * 0.25) ? names[best] : null;
    // the hue buckets are only a first guess (they confuse red/orange under warm
    // light): once a color's reference is learned (that face's center, same
    // lighting), trust the hue+sat distance over the bucket
    if (color && ok) {
      var bavg = [srb / ok, sgb / ok, sbb / ok], bd = Infinity, bbest = null;
      for (var c in refs) { var d = cl.distHS(bavg, refs[c]); if (d < bd) { bd = d; bbest = c; } }
      if (bd < 300) color = bbest;
    }
    return { color: color, cov: cov, avg: tot ? [sr / tot, sg / tot, sb / tot] : [0, 0, 0] };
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

  // small 3D cube: front = the face to show — CENTER colored (the center sticker
  // names the face), the ring grey; top = what goes on top
  var guideCtx = $('cubeGuide').getContext('2d');
  function drawGuide(face) {
    var x = guideCtx, S = 56, ox = 12, oy = 32, d = 20;
    x.clearRect(0, 0, 96, 96);
    x.lineWidth = 2; x.strokeStyle = '#000';
    x.fillStyle = FACE_HEX[UP_FOR[face]];
    x.beginPath(); x.moveTo(ox, oy); x.lineTo(ox + S, oy); x.lineTo(ox + S + d, oy - d); x.lineTo(ox + d, oy - d); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = '#2a2a2a';
    x.beginPath(); x.moveTo(ox + S, oy); x.lineTo(ox + S + d, oy - d); x.lineTo(ox + S + d, oy + S - d); x.lineTo(ox + S, oy + S); x.closePath(); x.fill(); x.stroke();
    var m = 2, gp = 2, cs = (S - 2 * m - 2 * gp) / 3;
    for (var ri = 0; ri < 3; ri++) for (var ci = 0; ci < 3; ci++) {
      x.fillStyle = (ri === 1 && ci === 1) ? FACE_HEX[colorOf(face)] : '#5a5a5a';
      x.fillRect(ox + m + ci * (cs + gp), oy + m + ri * (cs + gp), cs, cs);
    }
    x.strokeRect(ox, oy, S, S);
    var tc = UP_FOR[face];
    x.fillStyle = (tc === 'W' || tc === 'Y') ? '#222' : '#fff';
    x.font = '700 11px system-ui, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('TOP', ox + S / 2 + d / 2, oy - d / 2);
  }

  function frame() {
    frameNo++;
    if (frameNo % 2) return; // ~30fps analysis
    var d = smallFrame();
    var fc = frontColor(d);
    var rem = remaining();
    if (rem.length === 0) { finish(); return; }
    var next = rem[0];
    if (next !== guideFace) { guideFace = next; drawGuide(next); }
    // a capture's result ("Got X!", "Could not read", "That is the X face", "Read
    // error") must stay on screen long enough to be read — the live preview would
    // otherwise erase it in ~16 ms and the tap would look unresponsive
    if (Date.now() < noteUntil) return;
    // live readout: a hint for the tap, plus on-device diagnosis of wrong colors
    var diag = fc.cov < 0.3 ? 'camera too dark'
      : 'cam ' + Math.round(fc.avg[0]) + ',' + Math.round(fc.avg[1]) + ',' + Math.round(fc.avg[2]) + ' · bright ' + Math.round(fc.cov * 100) + '%';

    if (fc.color === colorOf(next)) {
      msgEl.textContent = 'I see ' + FACE_WORD[next] + ' — TAP the screen';
      hintEl.textContent = 'tap when the face fills the square · ' + diag;
    } else if (fc.color) {
      var seen = faceOfColor[fc.color];
      msgEl.textContent = 'I see ' + FACE_WORD[seen] + ' — I need ' + FACE_WORD[next];
      hintEl.textContent = FACE_WORD[next] + ' forward, ' + upWord(next) + ' on top, then tap · ' + diag;
    } else {
      msgEl.textContent = 'Show the ' + FACE_WORD[next] + ' face';
      hintEl.textContent = FACE_WORD[next] + ' forward, ' + upWord(next) + ' on top · tap when it fills the square · ' + diag;
    }
  }

  // the learned reference for each color: the bright-pixel average of that face's
  // CENTER sticker — ground truth for how the color looks under this lighting.
  // All other stickers are named by nearest reference (no hue thresholds).
  var refs = {};

  function capture(color, face) {
    reading = true;
    msgEl.textContent = 'Reading ' + FACE_WORD[face] + ' face…';
    hintEl.textContent = 'hold still';
    setTimeout(function () {
      if (!running) { reading = false; return; } // a fail() stopped the flow mid-read
      try {
        var f = fullFrame();
        var res = cl.readFace(f.data, f.w, f.h);
        if (!res.gridRGB[1][1]) { // no bright pixels where the center sticker is: nothing to learn
          noteUntil = Date.now() + 3000;
          msgEl.textContent = 'Could not read — tap again';
          hintEl.textContent = 'fit the ' + FACE_WORD[face] + ' face inside the square, ' + upWord(face) + ' on top';
        } else {
          var center = res.gridRGB[1][1];
          var dup = null; // re-showing a face already captured? -> wrong face shown.
          // A face's center sticker is unique and never moves, so two different
          // faces ALWAYS have different center colors: a re-shown face must match
          // on the center, plus >= 6 of the 8 ring cells (the ring confirms it,
          // since a center-only check false-positives when the center box blends
          // with a neighbor sticker of an already-captured color under warm light;
          // a ring-only check false-positives on a partly-solved cube where two
          // faces share several same-colored ring stickers). distHS per cell:
          // exposure/white-balance-invariant. The center is never null here (the
          // null-center path above already rejected the capture).
          for (var c in captured) {
            var g = captured[c].gridRGB;
            if (cl.distHS(center, g[1][1]) >= 300) continue; // different center -> different face
            var match = 0;
            for (var r = 0; r < 3; r++) for (var q = 0; q < 3; q++) {
              if (r === 1 && q === 1) continue;
              var a = res.gridRGB[r][q], b = g[r][q];
              if ((!a && !b) || (a && b && cl.distHS(a, b) < 300)) match++;
            }
            if (match >= 6) { dup = c; break; }
          }
          if (dup) {
            noteUntil = Date.now() + 3000;
            msgEl.textContent = 'That is the ' + FACE_WORD[faceOfColor[dup]] + ' face — I need ' + FACE_WORD[face];
            hintEl.textContent = 'center should be ' + FACE_WORD[face] + ' · tap again when ready';
          } else {
            refs[color] = center;
            captured[color] = { grid: res.grid, gridRGB: res.gridRGB };
            updateChips();
            var rem = remaining();
            noteUntil = Date.now() + 1200;
            msgEl.textContent = 'Got ' + FACE_WORD[face] + '!';
            hintEl.textContent = rem.length ? 'next: ' + FACE_WORD[rem[0]] + ' forward, ' + upWord(rem[0]) + ' on top · tap when in the square' : 'solving…';
          }
        }
      } catch (e) { noteUntil = Date.now() + 3000; msgEl.textContent = 'Read error'; hintEl.textContent = String(e); }
      reading = false; // loop()'s next tick (~16ms) continues the analysis
    }, 60);
  }

  // cube net on a canvas (S = facelet size, pad = outer padding, rad = corner radius)
  function drawNet(canvas, st, S, pad, rad) {
    var x = canvas.getContext('2d');
    var LAYOUT = [['U', 1, 0], ['L', 0, 1], ['F', 1, 1], ['R', 2, 1], ['B', 3, 1], ['D', 1, 2]];
    var FIDX = { U: 0, D: 9, F: 18, B: 27, L: 36, R: 45 };
    var G = 2, F = S * 3 + G * 2;
    canvas.width = 4 * F + pad; canvas.height = 3 * F + pad;
    x.fillStyle = '#000'; x.fillRect(0, 0, canvas.width, canvas.height);
    for (var i = 0; i < LAYOUT.length; i++) {
      var fn = LAYOUT[i][0], col = LAYOUT[i][1], row = LAYOUT[i][2], base = FIDX[fn];
      for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
        x.fillStyle = FACE_HEX[st[base + r * 3 + c]];
        roundRect(x, pad + col * F + c * (S + G), pad + row * F + r * (S + G), S, S, rad); x.fill();
      }
    }
  }
  function netCanvas(st) { drawNet($('net'), st, 34, 20, 6); }
  // the predicted net on the start screen, shown when a scan fails legality —
  // the user can see exactly which stickers were read wrong
  function showFailNet(st) {
    if (!failNetEl) return;
    drawNet(failNetEl, st, 24, 10, 4);
    failNetEl.style.display = 'block';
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

  // the search runs in a Web Worker so the page stays live while it works:
  // the bar sweeps, the "best so far" text ticks, and the UI never freezes.
  // The worker keeps the pruning tables warm for every later solve.
  var solverWorker = null;
  function workerSolve(st, fastMs, maxMs, onProg, onDone, onError, onWarm) {
    if (!solverWorker) {
      var pump = 'self.onmessage=function(e){'
        + 'var d=e.data,last=0,cl=self.cubelib;'
        + 'cl.buildTables();self.postMessage({t:"w2"});' // first solve warms up; the time budget covers solving only
        + 'cl.setProgress(function(nodes,now,cur){if(now-last>200){last=now;self.postMessage({t:"p",best:(cur&&cur.best)||null});}});'
        + 'var t0=Date.now(),seed=cl.fastSolve(d.st,d.fastMs);'
        + 'if(!seed){var rem1=d.maxMs-(Date.now()-t0);if(rem1>2500)seed=cl.fastSolve(d.st,rem1-2500);}'
        + 'var sl=seed?seed.split(" ").length:0,'
        + 'sol=cl.solve(d.st,Math.max(1000,d.maxMs-(Date.now()-t0)),sl);'
        + 'cl.setProgress(null);'
        + 'self.postMessage({t:"done",sol:sol,seed:seed,timeout:cl._timedOut(),ms:Date.now()-t0});};';
      solverWorker = new Worker(URL.createObjectURL(
        new Blob([window.__CUBLIB_SRC, '\n', pump], { type: 'text/javascript' })));
    }
    solverWorker.onmessage = function (e) {
      var d = e.data;
      if (d.t === 'p') onProg(d);
      else if (d.t === 'w2') onWarm();
      else if (d.t === 'done') onDone(d.sol, d.seed, d.timeout, d.ms);
    };
    solverWorker.onerror = function (e) {
      // dead or broken: kill it so the next solve starts a fresh worker
      if (solverWorker) { try { solverWorker.terminate(); } catch (_) {} solverWorker = null; }
      onError(e);
    };
    // a killed worker (phone reclaims memory) may fire no error at all: if nothing
    // arrives within budget + generous warmup margin, say so instead of hanging
    if (solveWatchdog) clearTimeout(solveWatchdog);
    solveWatchdog = setTimeout(function () {
      onError(new Error('the solver stopped responding — the phone may have killed it (low memory). Try again.'));
    }, maxMs + 20000);
    solverWorker.postMessage({ st: st, fastMs: fastMs, maxMs: maxMs });
  }

  function solveAndShow(st, hint) {
    startEl.style.display = 'none';
    resultEl.style.display = 'none';
    barEl.style.width = '0%';
    hintEl.textContent = hint;
    var useWorker = typeof Worker !== 'undefined' && !!window.__CUBLIB_SRC;
    var best = 0, solved = false, warming = useWorker && !solverWorker;
    function startClock() { // wall-clock driven: paints even while the worker hammers
      if (solved || warming) return;
      var t0 = Date.now();
      (function clock() {
        if (solved) return;
        var el = Date.now() - t0;
        barEl.style.width = Math.min(100, el / SOLVE_BUDGET * 100) + '%';
        msgEl.textContent = 'Solving… ' + Math.round(el / 1000) + 's' + (best ? ' · best so far ' + best + ' moves' : '');
        requestAnimationFrame(clock);
      })();
    }
    if (warming) msgEl.textContent = 'Warming up the solver (first time only)…';
    else startClock();
    function done(sol, seed, timedOut, ms) {
      solved = true;
      if (solveWatchdog) { clearTimeout(solveWatchdog); solveWatchdog = null; }
      try {
        barEl.style.width = '100%';
        var answer, label;
        if (sol) { answer = sol; label = timedOut ? 'best within 10s' : 'optimal'; }
        // no better solution, and the search didn't time out => it proved nothing
        // shorter exists => the fast-mode seed is itself the optimum
        else if (seed) { answer = seed; label = timedOut ? 'near-optimal (complex state)' : 'optimal'; }
        else {
          fail('No solution in 10s', 'the state is too complex for the time budget — scan again; a cleaner read usually works');
          return;
        }
        resultEl.style.display = 'flex';
        $('resTitle').textContent = 'Solution · ' + answer.split(' ').length + ' moves · ' + label + ' · ' + ms + ' ms';
        $('moves').textContent = answer;
        showStepper(answer, st);
        $('resMeta').textContent = st;
        netCanvas(st);
      } catch (e) {
        fail('Show error', ((e && e.message) || String(e)) + ' · answer: ' + (sol || seed || 'none'));
      }
    }
    if (!useWorker) {
      // dev copy without the embedded lib: old blocking path
      var dt0 = Date.now();
      startClock();
      setTimeout(function () {
        var seed = cl.fastSolve(st, 3000);
        var sol = cl.solve(st, Math.max(1000, SOLVE_BUDGET - (Date.now() - dt0)), seed ? seed.split(' ').length : 0);
        done(sol, seed, cl._timedOut(), Date.now() - dt0);
      }, 80);
      return;
    }
    function err(e) {
      solved = true;
      fail('Solver error', ((e && e.message) || String(e)) + (e && e.lineno ? ' (worker line ' + e.lineno + ')' : ''));
    }
    try { workerSolve(st, 3000, SOLVE_BUDGET, function (p) { best = p.best; }, done, err,
      function () { warming = false; startClock(); }); }
    catch (e) { err(e); }
  }

  function runTest() { // test mode: skip the camera, solve a random state
    running = false;
    clearFail();
    solveAndShow(randomState(), 'random cube');
  }

  // 90° clockwise rotation of a 3x3 grid (new[r][c] = old[2-c][r])
  function rotCW(g) {
    var n = [];
    for (var r = 0; r < 3; r++) { n.push([]); for (var c = 0; c < 3; c++) n[r].push(g[2 - c][r]); }
    return n;
  }

  function finish() {
    running = false;
    try {
    // name every cell by 6-cluster k-means seeded by the 6 learned centers:
    // each color is re-estimated from all of its ~9 stickers, so one bad
    // center read (glare, box half on a neighbor) can't bias its whole face
    var fof = {}, cells = [], where = [];
    for (var color in captured) for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      cells.push(captured[color].gridRGB[r][c]);
      where.push([faceOfColor[color], r, c]);
    }
    var names = cl.clusterRGB(cells, refs);
    for (var i = 0; i < names.length; i++) {
      // a cell with no readable pixels is guessed as the face's own color
      names[i] = names[i] || cl.COLOR_FOR_FACE[where[i][0]];
    }
    // a legal cube has exactly 9 of each color — fix a boundary misassignment
    // (R 10 / O 8) instead of failing the scan; a broken scan needs more than
    // 3 such moves and still fails loudly below
    var rawCounts = {};
    for (var i3 = 0; i3 < names.length; i3++) rawCounts[names[i3]] = (rawCounts[names[i3]] || 0) + 1;
    var balanced = cl.balance9(names, cells, refs);
    for (var i2 = 0; i2 < names.length; i2++) {
      if (!fof[where[i2][0]]) fof[where[i2][0]] = { grid: [[null, null, null], [null, null, null], [null, null, null]] };
      fof[where[i2][0]].grid[where[i2][1]][where[i2][2]] = names[i2];
    }
    // the capture protocol holds D with orange up and U with red up, but the
    // 54-letter convention holds both with green up — that hold change is
    // exactly a 90° CCW turn of the camera view, so rotate the captured grid
    // back before assembly (CORNERS/EDGES/BASE stay as verified by _phys.js)
    fof.D = { grid: rotCW(fof.D.grid) };
    fof.U = { grid: rotCW(fof.U.grid) };
    var st = cl.assemble(fof);
    if (!st) {
      // show exactly what we read so the misread sticker is visible, and name the counts
      var counts = {}, s54 = '';
      for (var f in fof) for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
        var ch = fof[f].grid[r][c]; counts[ch] = (counts[ch] || 0) + 1;
      }
      for (var k2 = 0; k2 < 6; k2++) {
        var fn = 'UDFBLR'[k2], src = fof[fn];
        for (var r2 = 0; r2 < 3; r2++) for (var c2 = 0; c2 < 3; c2++) s54 += src ? src.grid[r2][c2] : '?';
      }
      // cells with no readable pixels were GUESSED as the face's own color —
      // say so, it is the usual cause of an off-by-one count in a dim room
      var nulled = 0;
      for (var color2 in captured) for (var r3 = 0; r3 < 3; r3++) for (var c3 = 0; c3 < 3; c3++)
        if (!captured[color2].gridRGB[r3][c3]) nulled++;
      showFailNet(s54);
      fail('CV failed', 'sticker counts ' + ['W', 'Y', 'O', 'R', 'G', 'B'].map(function (x) { return x + ' ' + (counts[x] || 0); })
        .join(' · ') + (nulled ? ' · ' + nulled + ' sticker(s) unreadable (too dark) and guessed — rescan with more light' : '')
        + (balanced ? ' · balanced ' + balanced + ' misread(s), raw counts ' + ['W', 'Y', 'O', 'R', 'G', 'B'].map(function (x) { return x + ' ' + (rawCounts[x] || 0); }).join(' · ') : '')
        + ' — a legal cube needs 9 of each; the net shows where the reads went wrong');
      return;
    }
    // free the camera while the solver runs: on a phone its stream + codec memory
    // is what pushes the first solve (table build) over the edge
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    solveAndShow(st, 'first solve warms the solver tables');
    } catch (e) { fail('Scan error', (e && e.message) || String(e)); }
  }

  function loop() {
    if (running && !reading) {
      try { frame(); } catch (e) { msgEl.textContent = 'Analysis error'; hintEl.textContent = String(e); }
    }
    if (running) requestAnimationFrame(loop);
  }

  var starting = false;
  function begin() {
    clearFail();
    if (running || starting) return; // one camera session at a time (a double-tap
    // must not open a second — iOS holds the camera against you)
    starting = true;
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } }, audio: false
    }).then(function (s) {
      starting = false;
      if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); }
      stream = s; video.srcObject = s;
      video.onloadedmetadata = function () {
        video.play();
        captured = {}; refs = {}; guideFace = null; noteUntil = 0; updateChips();
        startEl.style.display = 'none';
        running = true; requestAnimationFrame(loop);
      };
    }).catch(function (e) { starting = false; msgEl.textContent = 'Camera error'; hintEl.textContent = String(e); });
  }

  // last-resort net: any error that escapes to the page (uncaught script error,
  // rejected promise — e.g. video.play() on some Androids) is shown, never swallowed.
  // reporting: an error thrown WHILE reporting must not recurse — a recursive
  // handler overflows the stack and its RangeError replaces the original message.
  var reporting = false;
  function report(title, detail) {
    if (reporting) return;
    reporting = true;
    setTimeout(function () { reporting = false; }, 100);
    try { fail(title, detail); } catch (_) {}
  }
  function stackOf(o) {
    return o && o.stack ? ' — ' + String(o.stack).split('\n').slice(0, 4).join(' | ') : '';
  }
  if (window.addEventListener) {
    window.addEventListener('error', function (e) {
      if (e.target && e.target !== window) return; // resource load, not a script error
      report('Error', (e.message || 'unknown') + (e.lineno ? ' (line ' + e.lineno + ')' : '') + stackOf(e.error));
    });
    window.addEventListener('unhandledrejection', function (e) {
      report('Error', String((e.reason && (e.reason.message || e.reason)) || 'a promise was rejected') + stackOf(e.reason));
    });
  }
  $('begin').onclick = begin;
  // tap anywhere to capture the frame you are holding. The tap IS the
  // declaration (ground truth) — the app never vetoes it. Guards, in order:
  // the dup check rejects a face already captured, the 9-of-each-colors
  // legality rejects a corrupt scan (with the net + counts shown).
  $('wrap').addEventListener('pointerdown', function () {
    if (!running || reading) return;
    var rem = remaining();
    if (rem.length) capture(colorOf(rem[0]), rem[0]);
  });
  $('testBtn').onclick = runTest;
  $('testAgain').onclick = function () { resultEl.style.display = 'none'; runTest(); };
  $('again').onclick = function () {
    resultEl.style.display = 'none';
    captured = {}; refs = {}; guideFace = null; noteUntil = 0; updateChips();
    if (stream) { running = true; requestAnimationFrame(loop); }
    else begin(); // the camera was released for the solver — start it again
  };
})();
