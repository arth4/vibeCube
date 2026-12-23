import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from cube_verify import apply_move, MOVES

# For each move, dump perm where new[j] = old[perm[j]]  (matches apply_move: new[j]=state[i])
def perm_of(mv):
    base = list(range(54))
    new = ['?'] * 54
    # apply to an identity-state where state[i]=i, then new[j] = source i
    st = list(range(54))
    new = apply_move(st, mv)
    perm = new  # new[j] = source index
    return perm

out = {}
for mv in ['U', 'D', 'F', 'B', 'L', 'R']:
    out[mv] = perm_of(mv)
    # sanity: 4x returns identity
    st = list(range(54))
    for _ in range(4):
        st = apply_move(st, mv)
    assert st == list(range(54)), mv
print(json.dumps(out))
