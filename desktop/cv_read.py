import sys, os
import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
PH = os.path.join(HERE, '..', 'photos')
FILES = [f'photo{i:02d}.jpg' for i in range(9, 15)]

REF = np.array([[200, 202, 180],
                [245, 200, 15],
                [245, 120, 25],
                [220, 65, 45],
                [20, 185, 70],
                [30, 100, 160]], float)
REF_S = np.array([0.0, 0.85, 0.75, 0.60, 0.75, 0.55])


def rgb2hsv(A):
    a = A.astype(np.float32) / 255.0
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = a.max(2); mn = a.min(2); d = mx - mn
    dd = np.where(d > 0, d, 1.0)
    h = np.where(mx == r, ((g - b) / dd) % 6.0,
        np.where(mx == g, (b - r) / dd + 2.0, (r - g) / dd + 4.0))
    h = (h * 60.0) % 360.0
    s = np.where(mx > 0, d / np.maximum(mx, 1e-9), 0.0)
    return h, s, mx


def sticker_mask(A):
    """True where a pixel is a sticker (vivid colour, or bright low-sat white)."""
    Af = A.astype(float)
    d = np.linalg.norm(Af[:, :, None, :] - REF[None, None, :], axis=3)
    lab = d.argmin(2)
    mind = d.min(2)
    _, s, _ = rgb2hsv(A)
    ok = np.zeros(A.shape[:2], bool)
    for k in range(6):
        m = lab == k
        ok |= m & (s >= REF_S[k]) if REF_S[k] > 0 else m & (s < 0.15)
    return ok & (mind < 60)


def kmeans(X, k, iters=200, seed=1):
    rng = np.random.default_rng(seed)
    C = X[rng.choice(len(X), k, replace=False)].astype(float).copy()
    lab = np.zeros(len(X), dtype=int)
    for _ in range(iters):
        d2 = ((X[:, None, :] - C[None, :, :]) ** 2).sum(2)
        lab = d2.argmin(1)
        for i in range(6):
            m = lab == i
            if m.any():
                C[i] = X[m].mean(0)
    d2 = ((X[:, None, :] - C[None, :, :]) ** 2).sum(2)
    return d2.argmin(1), C


def name_color(rgb):
    h, s, v = rgb2hsv(np.uint8(rgb).reshape(1, 1, 3))
    s, h = float(s[0, 0]), float(h[0, 0])
    if s < 0.15:
        return 'W'
    if h < 12 or h >= 345:
        return 'R'
    if h < 40:
        return 'O'
    if h < 70:
        return 'Y'
    if h < 170:
        return 'G'
    return 'B'


def face_cov(D, ok, cx, cy, d3, th, H_, W_):
    """Coverage of the 8 grid-line segments (dark) and 9 cells (sticker)."""
    t = np.deg2rad(th); st, ct = np.sin(t), np.cos(t)
    # 8 line segments: 4 at u=+-0.5d3,+-1.5d3 (vary v), 4 at v=+-0.5d3,+-1.5d3 (vary u)
    line_pts = []
    for off in (0.5, 1.5):
        for sign in (-1, 1):
            u0 = sign * off * d3
            v = np.linspace(-1.5 * d3, 1.5 * d3, 16)
            line_pts.append((cx - u0 * st + v * ct, cy + u0 * ct + v * st))
            uu = np.linspace(-1.5 * d3, 1.5 * d3, 16)
            line_pts.append((cx + u0 * ct - uu * st, cy + u0 * st + uu * ct))
    L = []
    for X, Y in line_pts:
        Xi = np.round(X).astype(int); Yi = np.round(Y).astype(int)
        m = (Xi >= 0) & (Xi < W_) & (Yi >= 0) & (Yi < H_)
        if m.sum() == 0:
            L.append(0.0); continue
        L.append(float(D[Yi[m], Xi[m]].mean()))
    line_cov = float(np.mean(L))
    cell_cov = []
    r = int(0.30 * d3)
    for i in range(3):
        for j in range(3):
            ro = (i - 1) * d3; co = (j - 1) * d3
            x = int(round(cx + co * ct - ro * st))
            y = int(round(cy + co * st + ro * ct))
            x0, x1 = max(0, x - r), min(W_, x + r + 1)
            y0, y1 = max(0, y - r), min(H_, y + r + 1)
            if x1 <= x0 or y1 <= y0:
                cell_cov.append(0.0); continue
            cell_cov.append(float(ok[y0:y1, x0:x1].mean()))
    return line_cov, float(np.mean(cell_cov))


def read_face(fn):
    path = fn if os.path.exists(fn) else os.path.join(PH, fn)
    img = Image.open(path).convert('RGB')
    img = img.resize((520, int(img.height * 520 / img.width)))
    A = np.asarray(img)
    H_, W_ = A.shape[:2]
    _, s, v = rgb2hsv(A)
    dark = (v < 0.72) & (s < 0.25)
    D = binary_dilation(dark, iterations=8)
    ok = sticker_mask(A)

    cx0, cy0 = W_ // 2, H_ // 2
    best = None
    # coarse
    for th in range(-30, 31, 3):
        for d3 in range(64, 96, 4):
            for dx in range(-64, 65, 8):
                for dy in range(-64, 65, 8):
                    lc, cc = face_cov(D, ok, cx0 + dx, cy0 + dy, d3, th, H_, W_)
                    if lc < 0.12 or cc < 0.85:
                        continue
                    score = cc * 100 + lc * 30
                    if best is None or score > best[0]:
                        best = (score, th, d3, cx0 + dx, cy0 + dy)
    if best is None:
        raise RuntimeError(fn + ': no face grid found')
    score, th, d3, cx, cy = best
    # fine
    for th2 in np.arange(th - 1.0, th + 1.01, 0.5):
        for d32 in range(d3 - 4, d3 + 5, 1):
            for dx in range(-6, 7, 2):
                for dy in range(-6, 7, 2):
                    lc, cc = face_cov(D, ok, cx + dx, cy + dy, d32, th2, H_, W_)
                    if lc < 0.12 or cc < 0.85:
                        continue
                    sc = cc * 100 + lc * 30
                    if sc > score:
                        score, th, d3, cx, cy = sc, th2, d32, cx + dx, cy + dy
    lc, cc = face_cov(D, ok, cx, cy, d3, th, H_, W_)
    print(fn, 'face at (%d,%d) d3=%d theta=%.1f line=%.2f cell=%.2f' % (cx, cy, d3, th, lc, cc))

    t = np.deg2rad(th); st, ct = np.sin(t), np.cos(t)
    cell = []
    for i in range(3):
        row = []
        for j in range(3):
            ro = (i - 1) * d3; co = (j - 1) * d3
            x = int(round(cx + co * ct - ro * st))
            y = int(round(cy + co * st + ro * ct))
            r = int(0.32 * d3)
            x0, x1 = max(0, x - r), min(W_, x + r + 1)
            y0, y1 = max(0, y - r), min(H_, y + r + 1)
            patch = A[y0:y1, x0:x1].reshape(-1, 3)
            row.append(np.asarray(patch[ok[y0:y1, x0:x1].reshape(-1)].mean(0)
                                  if ok[y0:y1, x0:x1].any() else patch.mean(0), dtype=int))
        cell.append(row)
    return cell


class CVError(RuntimeError):
    pass


def read_state(files, verbose=True):
    """Read 6 face photos -> validated 54-char state. Raises CVError on any failure."""
    p = lambda *a: print(*a) if verbose else None
    named = {}
    for fn in files:
        g = read_face(fn)
        named[fn] = [[name_color(c) for c in row] for row in g]

    counts = {}
    for fn in files:
        for row in named[fn]:
            for c in row:
                counts[c] = counts.get(c, 0) + 1
    p('\ncolor counts:', dict(sorted(counts.items())))
    if set(counts) != {'W', 'Y', 'O', 'R', 'G', 'B'} or sorted(counts.values()) != [9] * 6:
        raise CVError('color counts not 6 distinct x 9')

    face_of = {fn: named[fn][1][1] for fn in files}
    for fn in files:
        p(fn, '->', face_of[fn], '  ', ' '.join(' '.join(r) for r in named[fn]))
    if len(set(face_of.values())) != 6:
        raise CVError('two photos show the same face')

    COLOR_FOR_FACE = {'U': 'Y', 'D': 'W', 'F': 'B', 'B': 'G', 'L': 'O', 'R': 'R'}
    s54 = []
    for face in ['U', 'D', 'F', 'B', 'L', 'R']:
        fn = [k for k, v in face_of.items() if v == COLOR_FOR_FACE[face]][0]
        s54 += [c for row in named[fn] for c in row]
    s54 = ''.join(s54)
    p('\nstate54=' + s54)
    for n, face in enumerate(['U', 'D', 'F', 'B', 'L', 'R']):
        i = n * 9
        p(f'{face}: {s54[i:i+3]} {s54[i+3:i+6]} {s54[i+6:i+9]}')

    from cube_verify import is_valid
    if not is_valid(s54):
        raise CVError('assembled state is not a physically legal cube position')
    p('CV OK: state is a valid cube position')
    return s54, named


def main():
    try:
        read_state(FILES)
    except CVError as e:
        print('CV FAILED:', e)
        sys.exit(1)


if __name__ == '__main__':
    main()
