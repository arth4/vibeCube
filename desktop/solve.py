r"""One command: 6 cube face photos -> optimal solution.

    py desktop\solve.py --dir photos
    py desktop\solve.py photo09.jpg ... photo14.jpg

Reads the cube with CV (stops on an invalid state), then solves with Kociemba.
The solver runs as a warm daemon on 127.0.0.1:8765 so solves of ANY
configuration are fast; the daemon is auto-started (detached) on first use and
stays warm afterwards.
"""
import sys, os, time, json, subprocess, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import cv_read
from make_preview import make_svg

HOST, PORT = '127.0.0.1', 8765


def ping(timeout=5):
    """True iff a warm daemon answers the GET readiness ping."""
    try:
        req = urllib.request.Request('http://%s:%d/' % (HOST, PORT), method='GET')
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read() == b'ready'
    except Exception:
        return False


def kill_on_port():
    """Terminate whatever is listening on PORT (a stale/hung daemon)."""
    try:
        out = subprocess.check_output(
            ['powershell', '-NoProfile', '-Command',
             'foreach($c in Get-NetTCPConnection -LocalPort %d -State Listen){$c.OwningProcess}' % PORT],
            stderr=subprocess.DEVNULL).decode()
        for pid in {p.strip() for p in out.split() if p.strip().isdigit()}:
            if int(pid) != os.getpid():
                subprocess.run(['taskkill', '/F', '/PID', pid],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception:
        pass


def start_daemon(timeout=600):
    kill_on_port()
    log = open(os.path.join(HERE, 'daemon.log'), 'a')  # daemon stdout+stderr land here
    kwargs = dict(stdout=log, stderr=log, stdin=subprocess.DEVNULL)
    if os.name == 'nt':
        kwargs['creationflags'] = 0x00000008 | 0x00000200  # DETACHED | NEW_PROCESS_GROUP
    else:
        kwargs['start_new_session'] = True
    # cwd=HERE: the C solver resolves its pruning tables relative to the CWD,
    # so the daemon must run from desktop/ where tables/ lives
    subprocess.Popen([sys.executable or 'python', os.path.join(HERE, 'solver_daemon.py')],
                     cwd=HERE, **kwargs)
    t0 = time.time()
    print('starting warm solver (one-time table load)...', flush=True)
    while time.time() - t0 < timeout:
        if ping(timeout=3):
            return True
        time.sleep(1)
    return False


def solve(s54):
    data = s54.encode()
    for attempt in range(2):
        if not ping():
            if not start_daemon():
                raise RuntimeError('solver daemon failed to start')
        try:
            req = urllib.request.Request('http://%s:%d/' % (HOST, PORT), data=data, method='POST')
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception:
            if attempt == 0:
                kill_on_port()  # daemon died mid-solve; next pass restarts fresh
    raise RuntimeError('solver daemon unavailable')


def gather(args):
    if args.dir:
        d = args.dir
        files = sorted(os.path.join(d, f) for f in os.listdir(d)
                       if f.lower().endswith(('.jpg', '.jpeg', '.png')))
        return files
    return list(args.photos)


def main():
    import argparse
    ap = argparse.ArgumentParser(description='Read 6 cube face photos -> optimal solution.')
    ap.add_argument('photos', nargs='*', help='6 face photos')
    ap.add_argument('--dir', help='directory holding the 6 photos')
    ap.add_argument('-o', '--out', help='output SVG path for the net')
    ap.add_argument('--no-svg', action='store_true', help='skip writing the net SVG')
    args = ap.parse_args()

    files = gather(args)
    if len(files) != 6:
        print('need exactly 6 photos, got %d' % len(files))
        sys.exit(2)

    try:
        s54, _named = cv_read.read_state(files)
    except cv_read.CVError as e:
        print('\nCV FAILED:', e)
        sys.exit(1)

    res = solve(s54)
    sol = res['sol']
    print('\nSOLVE: ' + sol)
    print('solve time: %s ms   verified: %s' % (res.get('ms'), res.get('verified')))

    if not args.no_svg:
        out = args.out or os.path.join(HERE, 'cv_state.svg')
        print('wrote', make_svg(s54, out))


if __name__ == '__main__':
    main()
