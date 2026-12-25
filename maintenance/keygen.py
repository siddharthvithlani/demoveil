"""Make fresh DemoVeil keys. Run on your own computer, never on the server.

  python keygen.py            writes a new folder, new-keys/, ready to upload
  python keygen.py --layout   writes into gate/ and stream/ for the local tests

Keys are never printed, and an existing new-keys/ folder is never overwritten.
"""
from pathlib import Path
import hashlib, os, secrets, sys


def save(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='ascii')
    os.chmod(path, 0o600)


def main():
    args = sys.argv[1:]
    if args not in ([], ['--layout']):
        sys.exit(__doc__)
    owner = secrets.token_urlsafe(32)
    pair = secrets.token_hex(32)
    owner_hash = hashlib.sha256(owner.encode()).hexdigest()
    if args:
        gate, stream = Path('gate/guard-private'), Path('stream')
        if not gate.is_dir() or not stream.is_dir():
            sys.exit('--layout needs gate/guard-private/ and stream/ in this folder. See MAINTENANCE.md.')
        out = Path('.')
    else:
        out = Path('new-keys')
        if out.exists():
            sys.exit('new-keys/ already exists. Move or delete it first, so that keys in use are not lost.')
        gate, stream = out / 'login-host', out / 'stream-host'
    save(out / 'OWNER-KEY-2.txt', owner + '\n')
    save(gate / 'owner.sha256', owner_hash)
    save(gate / 'pair.key', pair)
    save(stream / 'pair.key', pair)
    print('New keys written (not shown here):')
    print(f'  {out / "OWNER-KEY-2.txt"}: your sign-in key. Keep it in a password manager, never on a server.')
    print(f'  {gate}: owner.sha256 and pair.key go into guard-private/ on the login host.')
    print(f'  {stream}: pair.key goes into dg2-stream/ on the streaming host.')


if __name__ == '__main__':
    main()
