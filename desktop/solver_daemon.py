import sys, os, time, json, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import http.server

t0 = time.time()
from cube_solver import Cube, Kociemba
from cube_verify import apply_move, monochromatic
solver = Kociemba()
print(f'solver warm in {time.time() - t0:.1f}s', flush=True)

def to_repr(s54):
    U, D, F, B, L, R = [s54[i * 9:i * 9 + 9] for i in range(6)]
    drows = [D[i * 3:i * 3 + 3] for i in range(3)]
    return U + L + F + R + B + ''.join(drows[::-1])

def replay_ok(s54, sol):
    st = list(s54)
    for tok in re.findall(r"[UDFBLRudfblr](?:2|')", sol):
        times = 2 if tok.endswith('2') else (3 if tok.endswith("'") else 1)
        for _ in range(times):
            st = apply_move(st, tok[0])
    return monochromatic(''.join(st))

class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        s54 = self.rfile.read(int(self.headers['Content-Length'])).decode().strip()
        t0 = time.time()
        sol = solver.solve(Cube(repr=to_repr(s54)), optimal=True)
        out = json.dumps({'sol': sol, 'ms': int((time.time() - t0) * 1000),
                          'verified': replay_ok(s54, sol)})
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(out.encode())
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/plain')
        self.end_headers()
        self.wfile.write(b'ready')

    def log_message(self, *a):
        pass

http.server.ThreadingHTTPServer(('127.0.0.1', 8765), H).serve_forever()
