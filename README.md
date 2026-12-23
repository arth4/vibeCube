# vibeCube

Scan a Rubik's cube with a phone camera, get an optimal (Kociemba two-phase, ≤ 20 HTM)
solution — as a single self-contained HTML file, with a desktop Python package for
photo-based solving.

## The phone app (index.html)

One self-contained file — no server, no dependencies. Open it over **HTTPS or
localhost** (browser rule: `getUserMedia` needs a secure context; e.g.
`npx serve`, or copy the file to any static host).

Flow:

1. Tap **Start Camera**.
2. The app tells you which face to show next and where it must sit
   (F/B/L/R forward with **yellow on top**; U/D forward with **green on top**).
   Holding the camera steady on the right face auto-captures it.
3. After all 6 faces: the solver warms its tables (a few seconds, once) and shows
   the solution move list plus a net preview of the state it read.

If the read faces don't form a legal cube, it says **CV failed** — rescan. No
fallback guessing, ever.

### Rebuild after editing src/

```
node build.js
```

inlines `src/cubelib.js` + `src/ui.js` into `src/shell.html` → `index.html`.

## Desktop package (photos → solution)

```
py desktop\solve.py --dir photos
```

Reads the face photos in `photos/`, does the same CV read, and solves with the
`cube_solver` Kociemba package (optimal mode). A persistent daemon
(`py desktop\solver_daemon.py`, port 8765) keeps the 1.6 GB pruning tables warm
for repeated solves.

Requires Python 3.12 + `numpy scipy pillow cube-solver`. Pruning tables live in
`desktop/tables/` (gitignored, ~1.6 GB, auto-created on first run).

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
node test\test_cubelib.js    # CV on the 6 reference photos + solve/round-trip
node test\verify_coords.js   # oracle-checks all 6 coordinate transition tables
node test\solver_bench.js    # table build time + solve times at depths 1..20
```

`test/ppm/` holds the 6 reference face photos (520 px PPM). `desktop\ref_solves.py`
generates `desktop\ref_solves.txt` — 41 optimal solves from the Python oracle, for
length comparison.

## Layout

```
index.html          built single-file app (regenerate with node build.js)
src/cubelib.js      CV + piece model + two-phase Kociemba (pure JS, node-testable)
src/ui.js           camera + guided-capture UI
src/shell.html      HTML template with /*__CUBLIB__*/ /*__UI__*/ placeholders
build.js            assembles index.html
test/               node tests + ppm fixtures
desktop/            Python: cv_read.py, solve.py, solver_daemon.py, cube_verify.py,
                    ref_solves.py, tables/ (gitignored)
photos/             the 6 face photos used for the desktop pipeline
node/               portable node (gitignored) for machines without one
```
