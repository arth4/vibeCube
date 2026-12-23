import sys
sys.path.insert(0, r'C:\Users\arthu\AppData\Local\Temp\opencode\cube')
from cube_verify import FACE_ORDER, FIDX

# state string in internal order: U D F B L R (each 3x3, U/D row0 = B side)
COLORS = {'W':'#ffffff','Y':'#ffd500','O':'#ff7b00','R':'#d32f2f','G':'#1e9e30','B':'#1565c0'}
OUTLINE = {'W':'#9e9e9e'}
# net layout (classic cross), each cell = 3x3 face. Layout positions (col,row) in 4x6 grid of faces:
#        [ U ]
#   [ L ][ F ][ R ][ B ]
#        [ D ]
# but our D has row0=B side; in the net D's row0 (top) should be F side -> flip D rows.
LAYOUT = [('U',1,0),('L',0,1),('F',1,1),('R',2,1),('B',3,1),('D',1,2)]

def make_svg(st, out):
    assert len(st)==54
    faces = {}
    for f in FACE_ORDER:
        i = FIDX[f]*9
        faces[f] = [list(st[i:i+3]), list(st[i+3:i+6]), list(st[i+6:i+9])]
    # convert to net orientation (each face: top row = away from F for U/D)
    # U: row0 = B side = top in net (F is below) -> as is
    # D: row0 = B side, but net D top row = F side -> reverse rows
    faces['D'] = faces['D'][::-1]
    S = 40  # sticker size
    G = 2   # gap
    F = S*3 + G*2  # face size
    PAD = 26
    W = 4*F + PAD
    H = 3*F + PAD
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">']
    svg.append(f'<rect width="{W}" height="{H}" fill="#333"/>')
    for f, col, row in LAYOUT:
        x0 = PAD + col*F
        y0 = PAD + row*F
        svg.append(f'<text x="{x0+F/2}" y="{y0-8}" fill="#fff" font-family="monospace" font-size="14" text-anchor="middle">{f}</text>')
        for r in range(3):
            for c in range(3):
                ch = faces[f][r][c]
                x = x0 + c*(S+G); y = y0 + r*(S+G)
                svg.append(f'<rect x="{x}" y="{y}" width="{S}" height="{S}" rx="6" '
                           f'fill="{COLORS[ch]}" stroke="{OUTLINE.get(ch,"#000")}" stroke-width="1.5"/>')
    svg.append('</svg>')
    open(out, 'w').write('\n'.join(svg))
    return out


def main():
    st = sys.argv[1] if len(sys.argv) > 1 else ''
    out = sys.argv[2] if len(sys.argv) > 2 else 'cube_preview.svg'
    print('wrote', make_svg(st, out))


if __name__ == '__main__':
    main()
