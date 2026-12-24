// CV gate robustness: stickerAt must survive phone-camera color casts and
// exposure shifts (the old photo-calibrated RGB gate died on a phone camera).
const cl = require('../src/cubelib.js');
const STICKERS = {
  W: [230, 230, 220], Y: [245, 200, 15], O: [245, 120, 25],
  R: [220, 65, 45], G: [20, 185, 70], B: [30, 100, 160],
};
const CASTS = {
  none: [1.00, 1.00, 1.00], warm: [1.10, 1.00, 0.85], cool: [0.90, 1.00, 1.12],
  dim: [0.80, 0.80, 0.80], bright: [1.15, 1.15, 1.15],
};
let failed = 0;
for (const [cname, c] of Object.entries(CASTS))
  for (const [color, rgb] of Object.entries(STICKERS)) {
    const px = rgb.map((v, i) => Math.min(255, Math.round(v * c[i])));
    if (!cl.stickerAt(px[0], px[1], px[2])) { console.log('FAIL sticker', cname, color, px.join(',')); failed++; }
  }
// things that must stay rejected (dark / dull non-stickers)
const BG = [['dark room', 25, 22, 20], ['black plastic', 15, 15, 15], ['dim olive', 40, 45, 20]];
for (const [name, r, g, b] of BG)
  if (cl.stickerAt(r, g, b)) { console.log('FAIL bg accepted:', name); failed++; }
console.log(failed ? 'CV ROBUSTNESS FAILED' : 'CV ROBUSTNESS OK (30 cast/sticker combos + 3 non-stickers)');
process.exit(failed ? 1 : 0);
