# one-shot: solve the 54-char state with the C Kociemba solver, print time + solution
import sys, os, time, re
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from cube_solver import Cube, Kociemba
from cube_verify import apply_move, monochromatic

def to_repr(s54):
    U, D, F, B, L, R = [s54[i*9:i*9+9] for i in range(6)]
    drows = [D[i*3:i*3+3] for i in range(3)]
    return U + L + F + R + B + ''.join(drows[::-1])

s = 'OYGYYRBBYWWWWWWWWWYORGBYBBBYOBYGOGGGYRRGOROOOGBOGRBRRR'
t0 = time.time()
solver = Kociemba()
t1 = time.time()
sol = str(solver.solve(Cube(repr=to_repr(s)), optimal=True))
t2 = time.time()
st = list(s)
for tok in re.findall(r"[UDFBLRudfblr](?:2|')", sol):
    times = 2 if tok.endswith('2') else (3 if tok.endswith("'") else 1)
    for _ in range(times):
        st = apply_move(st, tok[0])
n = len(re.findall(r"[UDFBLRudfblr](?:2|')", sol))
print('warm %.1fs  solve %.1fs' % (t1 - t0, t2 - t1), flush=True)
print('sol: ' + sol)
print('moves=%d  verified=%s' % (n, monochromatic(''.join(st))))
