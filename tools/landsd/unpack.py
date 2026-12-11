# Checks the Lands Department sheet zips in <raw dir> against sheets.json and unpacks each into
# <out dir>/<sheet id>/ (BUILDING/, INFRASTRUCTURE/, TERRAIN(TB)/ ...). Stops on a missing or changed zip.
# Usage: python3 -I unpack.py <raw dir> <out dir>
import sys, os, json, hashlib, zipfile

RAW, OUT = sys.argv[1], sys.argv[2]
SHEETS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sheets.json')))['sheets']


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def safe_extract(z, dest):
    root = os.path.realpath(dest)
    for name in z.namelist():
        target = os.path.realpath(os.path.join(dest, name))
        if not target.startswith(root + os.sep) and target != root:
            sys.exit('refusing %s: path leaves %s' % (name, dest))
    z.extractall(dest)


for s in SHEETS:
    path = os.path.join(RAW, s['file'])
    if not os.path.exists(path):
        sys.exit('missing %s (download sheet %s, see tools/README.md)' % (path, s['id']))
    if sha256(path) != s['sha256']:
        sys.exit('%s differs from the copy this scene was built from; check the release, then update sheets.json' % path)
    dest = os.path.join(OUT, s['id'])
    if os.path.isdir(dest):
        print('have', s['id']); continue
    with zipfile.ZipFile(path) as z:
        safe_extract(z, dest)
    print('unpacked', s['id'])
