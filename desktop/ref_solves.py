import sys, os, time, random, re
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from cube_solver import Cube, Kociemba
from cube_verify import apply_move, monochromatic

solved = 'Y'*9 + 'W'*9 + 'B'*9 + 'G'*9 + 'O'*9 + 'R'*9

def to_repr(s54):
    U, D, F, B, L, R = [s54[i*9:i*9+9] for i in range(6)]
    drows = [D[i*3:i*3+3] for i in range(3)]
    return U + L + F + R + B + ''.join(drows[::-1])

t0 = time.time()
solver = Kociemba()
print('warm %.1fs' % (time.time()-t0), flush=True)

test = 'OYGYYRBBYWWWWWWWWWYORGBYBBBYOBYGOGGGYRRGOROOOGBOGRBRRR'
random.seed(7)
moves = 'UDFBLR'
cases = []
for i in range(40):
    st = list(solved)
    for _ in range(20):
        st = apply_move(st, random.choice(moves))
    cases.append(('scram%02d' % i, ''.join(st)))
cases.append(('test', test))  # last: this state is pathological for the C optimal solver

# name<TAB>len<TAB>ok|BAD<TAB>state54<TAB>sol  (one line per case, flushed)
f = open(os.path.join(HERE, 'ref_solves.txt'), 'w')
for name, s in cases:
    try:
        sol = str(solver.solve(Cube(repr=to_repr(s)), optimal=True))
        st = list(s)
        for tok in re.findall(r"[UDFBLRudfblr](?:2|')", sol):
            times = 2 if tok.endswith('2') else (3 if tok.endswith("'") else 1)
            for _ in range(times):
                st = apply_move(st, tok[0])
        ok = monochromatic(''.join(st))
        n = len(re.findall(r"[UDFBLRudfblr](?:2|')", sol))
        f.write('%s\t%d\t%s\t%s\t%s\n' % (name, n, 'ok' if ok else 'BAD', s, sol))
        f.flush()
        print('%s %d %s' % (name, n, 'ok' if ok else 'BAD'), flush=True)
    except Exception as e:
        f.write('%s\tERR\t%s\t%s\n' % (name, s, e))
        f.flush()
        print(name, 'ERR', e, flush=True)
f.close()
print('done -> ref_solves.txt', flush=True)
