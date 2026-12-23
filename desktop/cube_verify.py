import itertools, sys
from collections import Counter

# colors: W Y O R G B
COLORS = ['W','Y','O','R','G','B']

# ---------------- my visual reading of the photos ----------------
# Photo 1: top face A, left face C (thumb side), right face E. rows as seen, top->bottom, left->right.
A  = [['O','O','O'],['Y','Y','G'],['B','B','R']]          # top
C  = [['Y','O','R'],['G','B','Y'],['B','B','B']]          # left
E_v1 = [['R','G','O'],['B','O','B'],['R','O','O']]        # right (bottom row variant 1)
E_v2 = [['R','G','O'],['B','O','B'],['R','O','R']]        # right (bottom row variant 2)

# Photo 2: white face Wf (down, toward camera), left face P2L, right face P2R
Wf = [['W','W','W'],['W','W','W'],['W','W','W']]
P2L = [['G','O','O'],['G','R','R'],['R','R','R']]
P2R = [['Y','O','B'],['G','G','O'],['G','G','G']]

# ---------------- face conventions (Kociemba-style) ----------------
# U: row0 = B side, col0 = L side
# D: row0 = B side, col0 = L side
# F: row0 = U side, col0 = L side
# B: row0 = U side, col0 = R side
# L: row0 = U side, col0 = B side
# R: row0 = U side, col0 = F side
FACE_ORDER = ['U','D','F','B','L','R']
FIDX = {f:i for i,f in enumerate(FACE_ORDER)}

def pos_of(face, r, c):
    """3D position (x=right, y=up, z=front) of facelet (face,r,c)."""
    if face=='U': return (c-1, 1, r-1)
    if face=='D': return (c-1, -1, r-1)
    if face=='F': return (c-1, 1-r, 1)
    if face=='B': return (1-c, 1-r, -1)
    if face=='L': return (-1, 1-r, c-1)
    if face=='R': return (1, 1-r, 1-c)

# facelet normals
NORMAL = {'U':(0,1,0),'D':(0,-1,0),'F':(0,0,1),'B':(0,0,-1),'L':(-1,0,0),'R':(1,0,0)}

# build facelet table: (point, normal) -> index. Corner stickers share a 3D point,
# so the normal is required to identify a facelet uniquely.
POS = []      # index i = fi*9 + r*3 + c
KEY2I = {}
for fi,f in enumerate(FACE_ORDER):
    for r in range(3):
        for c in range(3):
            i = fi*9 + r*3 + c
            p = pos_of(f,r,c)
            POS.append(p)
            KEY2I[(p, NORMAL[f])] = i

# rotation matrices per move, derived from viewer conventions:
# U: UFR->ULF   D: DFR->DBR   R: UFR->UBR   L: ULF->DLF   F: UFR->DFR   B: UBL->DBL
def _rot(mv, v):
    """Pure rotation matrix of move mv (applied to points AND normals)."""
    x,y,z = v
    if mv=='U': return (-z, y, x)
    if mv=='u': return (z, y, -x)
    if mv=='D': return (z, y, -x)
    if mv=='d': return (-z, y, x)
    if mv=='R': return (x, z, -y)
    if mv=='r': return (x, -z, y)
    if mv=='L': return (x, -z, y)
    if mv=='l': return (x, z, -y)
    if mv=='F': return (y, -x, z)
    if mv=='f': return (-y, x, z)
    if mv=='B': return (-y, x, z)
    if mv=='b': return (y, -x, z)

LAYER = {'U':(1,1),'u':(1,1),'D':(1,-1),'d':(1,-1),
         'R':(0,1),'r':(0,1),'L':(0,-1),'l':(0,-1),
         'F':(2,1),'f':(2,1),'B':(2,-1),'b':(2,-1)}
MOVES = list('UuDrLlFfBb')
FACE_OF = [FACE_ORDER[i//9] for i in range(54)]
def apply_move(state, mv):
    axis, val = LAYER[mv]
    new = ['?']*54
    for i,p in enumerate(POS):
        n = NORMAL[FACE_OF[i]]
        if p[axis] != val:
            q, nq = p, n
        else:
            q, nq = _rot(mv, p), _rot(mv, n)
        new[KEY2I[(q, nq)]] = state[i]
    return new

def move_fn(mv):
    axis, val = LAYER[mv]
    def f(p):
        if p[axis] != val: return p
        return _rot(mv, p)
    return f

# self-test the move tables
def monochromatic(state):
    return all(len({state[fi*9+fi2] for fi2 in range(9)})==1 for fi in range(6))

solved = 'W'*9 + 'Y'*9 + 'G'*9 + 'O'*9 + 'B'*9 + 'R'*9   # U=W D=Y F=G B=O L=B R=R
assert monochromatic(solved)
for mv in MOVES:
    st = solved
    for _ in range(4): st = ''.join(apply_move(list(st), mv))
    assert st == solved, f"{mv}^4 != id"
    st1 = ''.join(apply_move(list(solved), mv))
    assert sorted(st1) == sorted(solved), f"{mv} loses stickers"
# spot-check known corner piece moves: UFR corner (1,1,1)
def apply_to_point(mv, p):
    fn = move_fn(mv)
    return fn(p)
assert apply_to_point('U',(1,1,1)) == (-1,1,1), 'U should send UFR->ULF'
assert apply_to_point('R',(1,1,1)) == (1,1,-1), 'R should send UFR->UBR'
assert apply_to_point('F',(1,1,1)) == (1,-1,1), 'F should send UFR->DFR'
assert apply_to_point('L',(-1,1,1)) == (-1,-1,1), 'L should send ULF->DLF'
assert apply_to_point('D',(1,-1,1)) == (1,-1,-1), 'D should send DFR->DBR'
assert apply_to_point('B',(-1,1,-1)) == (-1,-1,-1), 'B should send UBL->DBL'
# the 24 whole-cube rotations: signed permutation matrices with det +1
import math
def mapply(M, v):
    return tuple(sum(M[r][c]*v[c] for c in range(3)) for r in range(3))
def mcompose(A,B):
    return [[sum(A[r][k]*B[k][c] for k in range(3)) for c in range(3)] for r in range(3)]
def mdet(M):
    return (M[0][0]*(M[1][1]*M[2][2]-M[1][2]*M[2][1])
          - M[0][1]*(M[1][0]*M[2][2]-M[1][2]*M[2][0])
          + M[0][2]*(M[1][0]*M[2][1]-M[1][1]*M[2][0]))
MATS = []
for perm in itertools.permutations(range(3)):
    for s in itertools.product((1,-1), repeat=3):
        M = [[0,0,0] for _ in range(3)]
        for i in range(3):
            M[perm[i]][i] = s[i]
        if mdet(M) == 1:
            MATS.append(M)
assert len(MATS) == 24
# sanity: each matrix maps facelets bijectively and keeps solved monochromatic
ROT24 = []
for M in MATS:
    perm = [0]*54
    for i,p in enumerate(POS):
        n = NORMAL[FACE_OF[i]]
        perm[KEY2I[(mapply(M,p), mapply(M,n))]] = i
    assert len(set(perm)) == 54
    assert monochromatic(''.join(solved[i] for i in perm))
    ROT24.append(tuple(perm))

def canonical(state):
    best = None
    for p in ROT24:
        s = ''.join(state[i] for i in p)
        if best is None or s < best: best = s
    return best

# ---------------- target piece multiset ----------------
# Opposite pairs derived from the face CENTERS (consistent for all 4 yaw hypotheses):
# W-Y, B-R, O-G  (a non-standard but valid scheme: blue opposite red, orange opposite green)
OPP = [('W','Y'), ('B','G'), ('O','R')]
CORNERS_TGT = Counter(tuple(sorted(a+b+c))
    for a in OPP[0] for b in OPP[1] for c in OPP[2])
EDGES_TGT = Counter(tuple(sorted(a+b))
    for i in range(3) for j in range(i+1,3)
    for a in OPP[i] for b in OPP[j])

CORNER_POS = [
 ('UFL',[('U',2,0),('F',0,0),('L',0,2)]),
 ('UFR',[('U',2,2),('F',0,2),('R',0,0)]),
 ('UBR',[('U',0,2),('B',0,0),('R',0,2)]),
 ('ULB',[('U',0,0),('B',0,2),('L',0,0)]),
 ('DFL',[('D',2,0),('F',2,0),('L',2,2)]),
 ('DFR',[('D',2,2),('F',2,2),('R',2,0)]),
 ('DBR',[('D',0,2),('B',2,0),('R',2,2)]),
 ('DLB',[('D',0,0),('B',2,2),('L',2,0)]),
]
EDGE_POS = [
 ('UF',[('U',2,1),('F',0,1)]), ('UR',[('U',1,2),('R',0,1)]),
 ('UB',[('U',0,1),('B',0,1)]), ('UL',[('U',1,0),('L',0,1)]),
 ('DF',[('D',2,1),('F',2,1)]), ('DR',[('D',1,2),('R',2,1)]),
 ('DB',[('D',0,1),('B',2,1)]), ('DL',[('D',1,0),('L',2,1)]),
 ('FR',[('F',1,2),('R',1,0)]), ('FL',[('F',1,0),('L',1,2)]),
 ('BR',[('B',1,0),('R',1,2)]), ('BL',[('B',1,2),('L',1,0)]),
]
def facelet(state, f, r, c):
    return state[FIDX[f]*9 + r*3 + c]
def pieces_of(state):
    corners = [tuple(sorted(facelet(state,*t) for t in pos)) for _,pos in CORNER_POS]
    edges = [tuple(sorted(facelet(state,*t) for t in pos)) for _,pos in EDGE_POS]
    return corners, edges
def is_valid(state):
    corners, edges = pieces_of(state)
    return Counter(corners)==CORNERS_TGT and Counter(edges)==EDGES_TGT
def invalid_pieces(state):
    corners, edges = pieces_of(state)
    bad=[]
    for n,pos in CORNER_POS:
        t = tuple(sorted(facelet(state,*t) for t in pos))
        if t not in CORNERS_TGT: bad.append((n,t))
    for n,pos in EDGE_POS:
        t = tuple(sorted(facelet(state,*t) for t in pos))
        if t not in EDGES_TGT: bad.append((n,t))
    return bad

# ---------------- geometry enumeration ----------------
CYCLE = ['F','R','B','L']   # clockwise viewed from above
def rot_grid(g, k):
    g = [row[:] for row in g]
    for _ in range(k%4):
        g = [[g[2-j][i] for j in range(3)] for i in range(3)]
    return g

results = []   # (num_flips, flips, assignment_desc, state)
def build_and_check(E, verbose=False):
    base_counts = Counter(ch for row in itertools.chain(A,C,E,P2L,P2R,Wf) for ch in row)
    for c_idx in range(4):
        fC = CYCLE[c_idx]; fE = CYCLE[(c_idx+1)%4]
        p_idx = (c_idx+2)%4            # photo-2 pair is the complementary consecutive pair
        fP2L = CYCLE[p_idx]; fP2R = CYCLE[(p_idx+1)%4]
        for ru in range(4):
            for rw in range(4):
                for rl in range(4):
                    for rr in range(4):
                        faces = {
                            'U': rot_grid(A, ru),
                            'D': rot_grid(Wf, rw),
                            fC: [row[:] for row in C],
                            fE: [row[:] for row in E],
                            fP2L: rot_grid(P2L, rl),
                            fP2R: rot_grid(P2R, rr),
                        }
                        # sanity: every face assigned exactly once
                        assert set(faces)==set(FACE_ORDER), (set(faces), set(FACE_ORDER))
                        state = []
                        for f in FACE_ORDER:
                            state += faces[f][0] + faces[f][1] + faces[f][2]
                        state = ''.join(state)
                        bad = invalid_pieces(state)
                        if not bad:
                            desc = f"C={fC},E={fE},P2L={fP2L},P2R={fP2R} ru={ru} rw={rw} rl={rl} rr={rr}"
                            results.append((0, [], desc, state))
                        if verbose and not bad:
                            print("VALID:", desc, file=sys.stderr)
    # color counts for reporting
    return base_counts

def demo():
    bc = build_and_check(E_v1)
    print("photo1-E bottom row = R O O : counts:", dict(bc), "valid states:", len(results), file=sys.stderr)
    r1 = len(results)
    results.clear()
    build_and_check(E_v2)
    print("photo1-E bottom row = R O R : valid states:", len(results), file=sys.stderr)

    if results:
        # dedupe up to whole-cube rotation
        bycanon = {}
        for flips,fl,desc,state in results:
            can = canonical(state)
            bycanon.setdefault(can, []).append((flips,desc,state))
        print(f"\n== {len(bycanon)} distinct cube state(s) up to rotation ==")
        for can, lst in bycanon.items():
            st = lst[0][2]
            print(f"\ncanonical: {can}")
            for f in FACE_ORDER:
                i = FIDX[f]*9
                print(f"  {f}: {' '.join(st[i:i+3])} | {' '.join(st[i+3:i+6])} | {' '.join(st[i+6:i+9])}")
            print(f"  assignments: {len(lst)}")
            for fl,desc,_ in lst[:5]:
                print("   ", desc, "flips:", fl)
    else:
        print("\nNo fully valid state from raw reading. Color deficit:", file=sys.stderr)
        deficit = {c: bc[c]-9 for c in COLORS}
        print(dict(deficit), file=sys.stderr)
        # targeted flip search: find flips that fix color counts, then test piece validity
        print("running flip search...", file=sys.stderr)
        def search_flips(E, tag):
            base_counts = Counter(ch for row in itertools.chain(A,C,E,P2L,P2R,Wf) for ch in row)
            found = []
            # enumerate flip recipes (src->dst, count) with total <= 4 that zero the deficit
            need = {c: base_counts.get(c,0)-9 for c in COLORS}
            recipes = []
            def rec(rem, recipe):
                tot = sum(recipe.values())
                if tot > 4: return
                if all(v==0 for v in rem.values()):
                    if tot>0: recipes.append(dict(recipe))
                    return
                # pick first color with surplus
                src = next((c for c in COLORS if rem[c]>0), None)
                if src is None:
                    if tot>0: recipes.append(dict(recipe))
                    return
                for dst in COLORS:
                    if dst==src: continue
                    if rem[dst] < 0:
                        recipe[(src,dst)] = recipe.get((src,dst),0)+1
                        rem[src]-=1; rem[dst]+=1
                        rec(rem, recipe)
                        rem[src]+=1; rem[dst]-=1
                        if recipe[(src,dst)]==1: del recipe[(src,dst)]
            rec(need, {})
            print(f"[{tag}] recipes: {len(recipes)}", file=sys.stderr)
            # for each assignment frame, apply flips to specific stickers (incremental piece check)
            CSET = set(CORNERS_TGT); ESET = set(EDGES_TGT)
            ALLP = [(n,pos,1) for n,pos in CORNER_POS] + [(n,pos,0) for n,pos in EDGE_POS]
            t0 = __import__('time').time()
            checked = 0
            for c_idx in range(4):
                fC = CYCLE[c_idx]; fE = CYCLE[(c_idx+1)%4]
                p_idx = (c_idx+2)%4
                fP2L = CYCLE[p_idx]; fP2R = CYCLE[(p_idx+1)%4]
                desc = f"C={fC},E={fE},P2L={fP2L},P2R={fP2R}"
                for ru in range(4):
                    for rw in range(4):
                        for rl in range(4):
                            for rr in range(4):
                                faces = {
                                    'U': rot_grid(A, ru), 'D': rot_grid(Wf, rw),
                                    fC: [row[:] for row in C], fE: [row[:] for row in E],
                                    fP2L: rot_grid(P2L, rl), fP2R: rot_grid(P2R, rr),
                                }
                                # facelet -> piece index, and base piece tuples
                                flet2pi = {}; base_tup = []
                                for pi,(n,pos,isk) in enumerate(ALLP):
                                    base_tup.append(tuple(sorted(faces[f][r][c] for f,r,c in pos)))
                                    for (f,r,c) in pos: flet2pi[(f,r,c)] = pi
                                bad_base = {pi for pi in range(len(ALLP))
                                            if base_tup[pi] not in (CSET if ALLP[pi][2] else ESET)}
                                keys_by_color = {c: [] for c in COLORS}
                                for f,g in faces.items():
                                    for r in range(3):
                                        for c in range(3):
                                            if (r,c)==(1,1): continue   # centers are core-attached, not piece stickers
                                            keys_by_color[g[r][c]].append((f,r,c))
                                for recipe in recipes:
                                    src_lists = [list(itertools.combinations(keys_by_color[src], k))
                                                 for (src,dst),k in recipe.items()]
                                    for combo in itertools.product(*src_lists):
                                        checked += 1
                                        flips = {}
                                        for ((src, dst), _k), sel in zip(recipe.items(), combo):
                                            for pos_ in sel: flips[pos_] = dst
                                        aff = {flet2pi[k] for k in flips}
                                        if not bad_base.issubset(aff): continue
                                        # only affected pieces need re-checking; all base-bad ones must be covered
                                        for pi in aff:
                                            n,pos,isk = ALLP[pi]
                                            t = tuple(sorted(flips.get((f,r,c), faces[f][r][c])
                                                              for f,r,c in pos))
                                            if t not in (CSET if isk else ESET): break
                                        else:
                                            g2 = {f:[row[:] for row in g] for f,g in faces.items()}
                                            for (f,r,c),dst in flips.items(): g2[f][r][c] = dst
                                            state = []
                                            for f in FACE_ORDER:
                                                state += g2[f][0] + g2[f][1] + g2[f][2]
                                            found.append((len(flips),
                                                [(f,r,c,dst) for (f,r,c),dst in flips.items()],
                                                desc + f" ru={ru} rw={rw} rl={rl} rr={rr}",
                                                ''.join(state)))
            print(f"[{tag}] checked {checked} candidates in {__import__('time').time()-t0:.1f}s, "
                  f"found {len(found)}", file=sys.stderr)
            return found
        all_found = search_flips(E_v1, "E=R O O") + search_flips(E_v2, "E=R O R")
        if all_found:
            bycanon = {}
            for n,fl,desc,state in all_found:
                bycanon.setdefault(canonical(state), []).append((n,fl,desc,state))
            print(f"\n== {len(bycanon)} distinct corrected state(s) up to rotation ==")
            for can, lst in bycanon.items():
                st = lst[0][3]
                n,fl,desc,_ = min(lst)
                print(f"\ncanonical: {can}")
                for f in FACE_ORDER:
                    i = FIDX[f]*9
                    print(f"  {f}: {' '.join(st[i:i+3])} | {' '.join(st[i+3:i+6])} | {' '.join(st[i+6:i+9])}")
                print(f"  fewest flips: {n}: {fl}")
                print(f"  assignment: {desc}")
                print(f"  total assignments consistent: {len(lst)}")
        else:
            print("flip search found nothing (deficit pattern may be more complex)", file=sys.stderr)


if __name__ == '__main__':
    demo()