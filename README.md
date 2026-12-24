# vibeCube

Scan a Rubik's cube with a phone camera, get an optimal (Kociemba two-phase, ≤ 20 HTM)
solution — as a single self-contained HTML file.

## The web app (index.html)

One self-contained file — no server, no dependencies. Served from GitHub Pages
(`arth4.github.io/vibeCube`), or open the file over **HTTPS or localhost** (browser
rule: `getUserMedia` needs a secure context; e.g. `npx serve`).

Flow:

1. Tap **Start Camera**.
2. The app tells you which face to show next and where it must sit:
   - blue, red, green, orange forward, all with **yellow on top** (same 90° turn each time)
   - white forward with **orange on top**, then yellow forward with **red on top**
   Fill the face into the centered square and **tap** — the tap declares the face
   (ground truth, never vetoed).
3. After all 6 faces: the solver warms its tables (a few seconds, once) and shows
   the solution move list plus a net preview of the state it read, within 10 s.

Color naming is k-means over all 54 stickers (seeded by the 6 face centers, exposure-
and white-balance-invariant), with an exactly-nine balance pass for boundary
misreads. If the reads don't form a legal cube, it says **CV failed** with the
sticker counts and a predicted net — rescan. No fallback guessing, ever.

The start screen shows the app version (e.g. `v1.10`); every failure message carries
it too. The version lives in `build.js` (`VCB_VER`), bumped on every push.

### Rebuild after editing src/

```
node build.js
```

inlines `src/cubelib.js` + `src/ui.js` into `src/shell.html` → `index.html`.

## Solver (pure JS, in src/cubelib.js)

Faithful two-phase Kociemba:

- **Phase 1**: all 18 HTM moves to G1 = ⟨U, D, R2, L2, F2, B2⟩ (corners untwisted,
  edges unflipped, equator edges home). Pruning: pairwise BFS distance tables
  (co·eo 2187×2048, co·eec 2187×495, eo·eec 2048×495).
- **Phase 2**: 10 G1 moves to solved. Pruning: (cp·eep) 40320×24 and
  (msep·eep) 40320×24 pair tables + a cp-only fast-reject. The 1.6 GB cp·msep
  table is intentionally not built (a phone can't hold it).
- **Optimal mode**: phase-1 solutions enumerated by increasing length, optimal
  phase-2 from each, shortest total kept; stops once the phase-1 length reaches
  the best total → provably ≤ 20 HTM.

Corner orientation uses the true (Kociemba) twist: the per-slot chirality
`K_SLOTS` in `cubelib.js` converts the facelet-triple twist into it, so the
coordinate transition is a well-defined slot-perm + constant delta.

## Tests

```
node test\build_check.js   # built index.html parses, both scripts syntax-check
node test\cv_fill.js       # readFace + naming contract (casts, dim, tilt, clusters, balance9)
node test\cam_sim.js       # full scan through the REAL ui.js: clean, dark-center,
                           #   warm-cast, shadow-repaired, shadow-failed + retry, dim room
node test\ui_sim.js        # test mode: random cube → solution screen (seeded)
node test\_phys.js         # 54-letter convention guard (face views, move tables)
node test\test_cubelib.js  # solver: fixed hard state + seeded scrambles, round-trips
node test\worker_sim.js    # the Web Worker solve path with its 10 s budget
node test\solver_bench.js  # (optional, slow) table build + solve times at depths 1..20
```

## Layout

```
index.html          built single-file app (regenerate with node build.js)
src/cubelib.js      CV + piece model + two-phase Kociemba (pure JS, node-testable)
src/ui.js           camera + guided-capture UI
src/shell.html      HTML template with /*__CUBLIB__*/ /*__UI__*/ placeholders
build.js            assembles index.html (+ VCB_VER version stamp)
test/               node tests (see above)
node/               portable node (gitignored) for machines without one
```
