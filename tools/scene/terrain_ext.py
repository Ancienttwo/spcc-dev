# Terrain, orthophoto and ground classes on a 1 m grid from LandsD 3DVM GLTF0 sheets (any number of sheet folders).
# Grid cell centres at integer E, N; rows run from N1 down to N0. Writes height_1m.f32 (mPD), ortho_1m.png,
# groundclass_1m.u8 (1 trees, 5 paved, 6 water, 7 building plan) and grid.json into <out dir>.
# Usage: python3 -I terrain_ext.py <out dir> <sheet dir>...
import sys, os, glob, json
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gltfio
Image.MAX_IMAGE_PIXELS = None
OUT, SHEETS = sys.argv[1], sys.argv[2:]
E0, E1, N0, N1 = 833750, 835250, 814400, 816150
W, H = E1 - E0 + 1, N1 - N0 + 1

def raster(dst, P, I, value=None, K=8):
    """barycentric fill of triangles P[I] (E, N, z) into dst at cell centres; value overrides z"""
    a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]
    x0 = np.floor(np.minimum.reduce([a[:, 0], b[:, 0], c[:, 0]])).astype(int)
    y0 = np.floor(np.minimum.reduce([a[:, 1], b[:, 1], c[:, 1]])).astype(int)
    x1 = np.ceil(np.maximum.reduce([a[:, 0], b[:, 0], c[:, 0]])).astype(int)
    y1 = np.ceil(np.maximum.reduce([a[:, 1], b[:, 1], c[:, 1]])).astype(int)
    big = ((x1 - x0) > K) | ((y1 - y0) > K)
    det = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
    good = np.abs(det) > 1e-9
    def fill(sel, X, Y):
        A, B, C, D = a[sel], b[sel], c[sel], det[sel]
        l1 = ((B[:, 1] - C[:, 1]) * (X - C[:, 0]) + (C[:, 0] - B[:, 0]) * (Y - C[:, 1])) / D
        l2 = ((C[:, 1] - A[:, 1]) * (X - C[:, 0]) + (A[:, 0] - C[:, 0]) * (Y - C[:, 1])) / D
        l3 = 1 - l1 - l2
        ins = (l1 >= -1e-6) & (l2 >= -1e-6) & (l3 >= -1e-6)
        i = (X - E0).astype(int); j = (N1 - Y).astype(int)
        ok = ins & (i >= 0) & (i < W) & (j >= 0) & (j < H)
        dst[j[ok], i[ok]] = value if value is not None else (l1 * A[:, 2] + l2 * B[:, 2] + l3 * C[:, 2])[ok]
    sel = np.where(good & ~big)[0]
    for dx in range(K + 1):
        for dy in range(K + 1):
            s = sel[(x0[sel] + dx <= x1[sel]) & (y0[sel] + dy <= y1[sel])]
            fill(s, (x0[s] + dx).astype(float), (y0[s] + dy).astype(float))
    for t in np.where(good & big)[0]:
        X, Y = np.meshgrid(np.arange(x0[t], x1[t] + 1), np.arange(y0[t], y1[t] + 1))
        X = X.ravel().astype(float); Y = Y.ravel().astype(float)
        fill(np.full(X.size, t), X, Y)

h = np.full((H, W), np.nan)
ortho = np.zeros((H, W, 3), np.float32); have = np.zeros((H, W), bool)
plan = np.zeros((H, W), np.uint8)
gE, gN = np.meshgrid(np.arange(E0, E1 + 1, dtype=float), np.arange(N1, N0 - 1, -1, dtype=float))
for sd in SHEETS:
    for f in glob.glob(os.path.join(sd, 'TERRAIN(TB)', '*', '*.gltf')):
        for P, I, _ in gltfio.load(f): raster(h, P, I)
        # orthophoto: fit u, v to E, N from the tile's own texture coordinates, then sample a 1 m box-filtered copy
        g = json.load(open(f)); binb = open(f[:-5] + '.bin', 'rb').read()
        pr = g['meshes'][0]['primitives'][0]
        Pl = gltfio.acc(g, binb, pr['attributes']['POSITION']).astype(float)
        UV = gltfio.acc(g, binb, pr['attributes']['TEXCOORD_0']).astype(float)
        m = g['nodes'][0]['matrix']; Ew = Pl[:, 0] + m[12]; Nw = Pl[:, 1] - m[14]
        su = np.polyfit(Ew[::50], UV[::50, 0], 1); sv = np.polyfit(Nw[::50], UV[::50, 1], 1)
        im = Image.open(os.path.join(os.path.dirname(f), g['images'][0]['uri'])).convert('RGB')
        iw, ih = im.size; small = np.asarray(im.resize((iw // 10, ih // 10), Image.BOX), np.float32)
        u = np.polyval(su, gE); v = np.polyval(sv, gN)
        inside = (u >= 0) & (u < 1) & (v >= 0) & (v < 1) & (gE >= Ew.min()) & (gE <= Ew.max()) & (gN >= Nw.min()) & (gN <= Nw.max())
        px = np.clip((u * small.shape[1]).astype(int), 0, small.shape[1] - 1); py = np.clip((v * small.shape[0]).astype(int), 0, small.shape[0] - 1)
        ortho[inside] = small[py[inside], px[inside]]; have |= inside
        print(os.path.basename(f), 'u=%.6fE%+.2f v=%.6fN%+.2f' % (su[0], su[1], sv[0], sv[1]), 'cells', int(inside.sum()))
    for f in glob.glob(os.path.join(sd, 'BUILDING', '*', '*.gltf')):
        for P, I, _ in gltfio.load(f): raster(plan, P, I, value=1)
m = np.isnan(h); print('height empty', m.mean(), 'range', np.nanmin(h), np.nanmax(h), 'ortho cover', have.mean())
while m.any():
    p = np.pad(h, 1, mode='edge'); nb = np.stack([p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
    v = np.nanmean(nb, 0); h[m] = v[m]; m = np.isnan(h)
# ground classes from the photo colour outside building plans: green chromaticity > 0.34 is vegetation (tuned
# on the 13B/14A classes, whose trees sit at 0.34-0.38 and paving at 0.32-0.34); water must be blue and solid
s3 = ortho.sum(2) + 1; gch = ortho[..., 1] / s3; bch = ortho[..., 2] / s3; mx = ortho.max(2)
green = gch > 0.34
wet = ((bch > 0.40) & (gch < 0.34) & (mx > 60)).astype(np.float32)
k = 7; c = np.pad(wet, k // 2, mode='edge').cumsum(0).cumsum(1); c = np.pad(c, ((1, 0), (1, 0)))
box = (c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]) / (k * k)
water = box > 0.8
gc = np.full((H, W), 5, np.uint8); gc[green] = 1; gc[water & ~green] = 6; gc[h < 1.5] = 6  # harbour corner
gc[plan == 1] = 7
print('classes', {k: int((gc == k).sum()) for k in (1, 5, 6, 7)})
os.makedirs(OUT, exist_ok=True)
h.astype('<f4').tofile(os.path.join(OUT, 'height_1m.f32'))
gc.tofile(os.path.join(OUT, 'groundclass_1m.u8'))
Image.fromarray(np.clip(ortho, 0, 255).astype(np.uint8)).save(os.path.join(OUT, 'ortho_1m.png'))
json.dump({'E0': E0, 'E1': E1, 'N0': N0, 'N1': N1, 'cols': W, 'rows': H, 'note': 'cell centres at integer E,N; rows from N1 down'}, open(os.path.join(OUT, 'grid.json'), 'w'))
