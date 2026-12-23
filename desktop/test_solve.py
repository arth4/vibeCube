import sys, os, time, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
t0 = time.time()
from cube_solver import Cube, Kociemba
from cube_verify import apply_move, monochromatic
solver = Kociemba()
warm = time.time() - t0
s54 = 'OYGYYRBBYWWWWWWWWWYORGBYBBBYOBYGOGGGYRRGOROOOGBOGRBRRR'
U, D, F, B, L, R = [s54[i*9:i*9+9] for i in range(6)]
drows = [D[i*3:i*3+3] for i in range(3)]
rep = U + L + F + R + B + ''.join(drows[::-1])
t1 = time.time()
sol = solver.solve(Cube(repr=rep), optimal=True)
ms = (time.time() - t1) * 1000
solstr = str(sol)
st = list(s54)
for tok in re.findall(r"[UDFBLRudfblr](?:2|')", solstr):
    times = 2 if tok.endswith('2') else (3 if tok.endswith("'") else 1)
    for _ in range(times):
        st = apply_move(st, tok[0])
print('warmup %.1fs  solve %.0fms' % (warm, ms))
print('sol:', solstr)
print('moves:', len(re.findall(r"[UDFBLRudfblr](?:2|')", solstr)))
print('verified:', monochromatic(''.join(st)))
