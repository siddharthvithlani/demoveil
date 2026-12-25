"""Fail if a DemoVeil package contains keys or live data.

  python check-package.py PATH_TO_ZIP_OR_FOLDER

Looks inside nested zips. Prints file names only, never contents.
"""
import io, re, sys, zipfile
from pathlib import Path

NAMES = re.compile(r'(^|/)(pair\.key|owner\.sha256|owner-key[^/]*|new-keys/.*|\.env[^/]*|[^/]*\.sqlite[^/]*)$', re.I)
BARE_KEY = re.compile(rb'\s*[0-9a-fA-F]{64}\s*')


def scan(name, data, found):
    if NAMES.search(name) or BARE_KEY.fullmatch(data):
        found.append(name)
    if name.lower().endswith('.zip'):
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            for entry in z.infolist():
                if not entry.is_dir():
                    scan(name + '/' + entry.filename, z.read(entry), found)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    target, found = Path(sys.argv[1]), []
    if target.is_dir():
        for p in sorted(target.rglob('*')):
            if p.is_file():
                scan(p.relative_to(target).as_posix(), p.read_bytes(), found)
    else:
        scan(target.name, target.read_bytes(), found)
    if found:
        print('Do not share this package. Remove:')
        print('\n'.join('  ' + n for n in found))
        sys.exit(1)
    print('OK: no key files or databases found.')


if __name__ == '__main__':
    main()
