"""Build demoveil-2.1.zip from this folder. Keys, databases and your own websites are left out."""
import io, re, subprocess, sys, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NAME = 'demoveil-2.1'
SKIP = re.compile(r'(^|/)(node_modules|new-keys|run-[^/]*|\.git)/|(^|/)(pair\.key|owner\.sha256|stream-url\.txt|OWNER-KEY[^/]*|[^/]*\.sqlite[^/]*|\.env[^/]*)$')
OWN = re.compile(r'^((stream/projects|gate/guard-private/proofs)/(?!sample/)|gate/guard-private/sites/)')
TOP = ['README.md', 'LICENSE.md', 'NOTICE', 'START-HERE.md', 'HOSTING-CHECK.txt', 'MAINTENANCE.md', '.gitignore', 'gate', 'maintenance', 'stream', 'tests']


def files():
    for top in TOP:
        p = ROOT / top
        for f in sorted(p.rglob('*')) if p.is_dir() else [p]:
            name = f.relative_to(ROOT).as_posix()
            if f.is_file() and not SKIP.search(name) and not OWN.search(name):
                yield name, f.read_bytes()


def pack(entries):
    data = io.BytesIO()
    with zipfile.ZipFile(data, 'w', zipfile.ZIP_DEFLATED) as z:
        for name, body in entries:
            z.writestr(zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)), body, zipfile.ZIP_DEFLATED)
    return data.getvalue()


all_files = list(files())
def part(prefix, new):
    return pack([(new + n[len(prefix):], b) for n, b in all_files if n.startswith(prefix)])


upload = [
    ('upload/01-login-private.zip', part('gate/guard-private/', 'guard-private/')),
    ('upload/02-login-public.zip', part('gate/public/', '')),
    ('upload/03-stream-private.zip', part('stream/', 'dg2-stream/')),
]
out = Path.cwd() / (NAME + '.zip')
out.write_bytes(pack([(NAME + '/' + n, b) for n, b in all_files + upload]))
print('Wrote', out)
sys.exit(subprocess.run([sys.executable, str(ROOT / 'maintenance/check-package.py'), str(out)]).returncode)
