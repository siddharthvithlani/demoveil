# Local maintenance

Keep this folder offline. The login host uses its own private key hash, and the login host and renderer use a shared random pairing key for short-lived signed authorizations. These are separate from the version 1 credentials.

## Rotate keys

The package contains no keys. Run `python keygen.py` on your own computer (Python 3, no extra installs). It writes a new folder, `new-keys/`, and prints file names only. It stops if `new-keys/` already exists, so move the old one away first.

To replace keys on a running setup: revoke all invitations and sign out. Upload `new-keys/login-host/owner.sha256` and `new-keys/login-host/pair.key` into guard-private/ on the login host, and `new-keys/stream-host/pair.key` into dg2-stream/ on the streaming host. Restart the Node app, sign in with the new OWNER-KEY-2.txt and run Check host. Save the owner key in a password manager, then delete `new-keys/` from your computer. The 2.0 zip contains a pairing key, so never use that key and do not share that zip.

## Before you share or archive a package

Run `python check-package.py PATH_TO_ZIP_OR_FOLDER`. It looks inside nested zips and fails if it finds a key file, a bare key or a database.

## Development tests

The tests are for a disposable copy of this folder. Run `python maintenance/keygen.py --layout` in it to make disposable keys. Run the tests as a normal user, because Chromium's sandbox does not start as root. You need PHP 8.2+ with PDO SQLite, GD WebP and cURL, Node 22+ and a compatible Chromium. In `stream/` run `npm install --omit=dev --offline --no-audit`. Set NODE_PATH to the absolute `stream/node_modules` directory and CHROME_BIN to the browser. Then run, from the top folder:

- `node tests/trace.cjs`: invitation log and names on pictures
- `node tests/site.cjs`: the real-website mode, including a copied session, a collecting script and revoke. Add `SUBFOLDER=/review` to test a folder
- `node tests/screen.cjs`: finding the person from a screenshot of the real website (needs Chromium)
- `node tests/hidden.cjs`: finding the reviewer from the hidden mark after erasing, cropping, resizing and recompressing (needs Chromium). Add `SIZE=phone`, `HARD=1` or `SUBFOLDER=/review` for more
- `node tests/limits.cjs --visual`: approval, limits and alerts with PHP alone
- `node tests/inputs.cjs`, `node tests/watermark.cjs`, `node tests/e2e.cjs` and `node tests/limits.cjs --stream`: the optional stream. Do not run the last two at the same time.

All tests use loopback addresses only and the sample site. Recheck HTTPS, caching, permissions, touch and speed on the real host.

## Build a package

Run `python maintenance/make-package.py`. It writes `demoveil-2.1.zip` from the files listed in the script, leaves out keys, databases, websites and pictures other than the sample, and then runs check-package.py on the result.

## Dependencies

Playwright Core 1.62.1 is packaged unmodified as a local npm dependency in vendor/. Its license, notice and third-party notices are inside the archive and installed by npm. Chromium and the operating system libraries are separate. Review browser and dependency security updates before ongoing public use. The app requires Chromium sandboxing. Do not disable the sandbox. The trusted demo site's original dependencies retain their existing licenses.
