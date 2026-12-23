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
cases = [('test', test)]
random.seed(7)
moves = 'UDFBLR'
for i in range(40):
    st = list(solved)
    for _ in range(20):
        st = apply_move(st, random.choice(moves))
    cases.append(('scram%02d' % i, ''.join(st)))

out = []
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
        out.append('%s\t%d\t%s\t%s' % (name, n, 'ok' if ok else 'BAD', sol))
        print('%s %d %s' % (name, n, 'ok' if ok else 'BAD'), flush=True)
    except Exception as e:
        out.append('%s\tERR\t%s' % (name, e))
        print(name, 'ERR', e, flush=True)

open(os.path.join(HERE, 'ref_solves.txt'), 'w').write('\n'.join(out))
print('done -> ref_solves.txt', flush=True)
