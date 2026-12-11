# Builds the Painted Valley data for the 圣保罗男女中学 preview from LandsD 3DVM GLTF0 sheets
# (v1: 11-SW-8D, 9C, 13B, 14A, 13D, 14C; terrain grid from terrain_ext.py).
# Site frame: X = E - 834315, Y = N - 815195 (HK1980 grid), height y = mPD - 62. glb space: (X, y, -Y).
# City buildings are split at NEAR_R metres from the school into spcc_city_near and spcc_city_far, so the
# pack step can simplify the far ring. Output is raw (float, flat normals); tools/pack makes the served files.
# Usage: python3 -I build_kit.py <raw scene out dir> <terrain_ext out dir> <sheet dir>...
import sys, os, json, struct, math, glob, zlib
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gltfio
import facade
import pre2008
OUT, KIT, SHEETS = sys.argv[1], sys.argv[2], sys.argv[3:]
EC, NC, H0 = 834315.0, 815195.0, 62.0
NEAR_R = 450.0  # metres from the school; covers the campus, the tram and 香港公园
GRID = json.load(open(os.path.join(KIT, 'grid.json')))
os.makedirs(os.path.join(OUT, 'glb'), exist_ok=True)

def write_glb(path, prims):
    """prims: list of (name, rgb, P[n,3] float32 non-indexed, N[n,3])"""
    bins, views, accs, meshes_prims, mats = [], [], [], [], []
    off = 0
    def add(arr, target):
        nonlocal off
        b = arr.astype('<f4').tobytes(); pad = (-len(b)) % 4
        views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b), 'target': target})
        bins.append(b + b'\0' * pad); off += len(b) + pad
        return len(views) - 1
    for name, rgb, P, Nn in prims:
        if len(P) == 0: continue
        vp = add(P, 34962); vn = add(Nn, 34962)
        accs.append({'bufferView': vp, 'componentType': 5126, 'count': len(P), 'type': 'VEC3', 'min': P.min(0).tolist(), 'max': P.max(0).tolist()})
        accs.append({'bufferView': vn, 'componentType': 5126, 'count': len(P), 'type': 'VEC3'})
        mats.append({'name': name, 'pbrMetallicRoughness': {'baseColorFactor': [*rgb, 1], 'metallicFactor': 0, 'roughnessFactor': 1}, 'doubleSided': True})
        meshes_prims.append({'attributes': {'POSITION': len(accs) - 2, 'NORMAL': len(accs) - 1}, 'material': len(mats) - 1})
    g = {'asset': {'version': '2.0', 'generator': 'school_metaverse build_kit'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
         'nodes': [{'mesh': 0, 'name': os.path.basename(path)[:-4]}], 'meshes': [{'primitives': meshes_prims}],
         'materials': mats, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': off}]}
    js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
    blob = b''.join(bins)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(blob)

def tris_of(W, I):
    """world E,N,mPD triangles -> glb-space vertices (n*3,3) and flat normals"""
    v = W[I]  # (m,3,3) E,N,H
    g = np.stack([v[..., 0] - EC, v[..., 2] - H0, -(v[..., 1] - NC)], -1)
    n = np.cross(g[:, 1] - g[:, 0], g[:, 2] - g[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    return g, n

def split(g, n, groups):
    """groups: list of (name, rgb, mask over triangles)"""
    out = []
    for name, rgb, m in groups:
        P = g[m].reshape(-1, 3); Nn = np.repeat(n[m], 3, axis=0)
        out.append((name, rgb, P, Nn))
    return out

inv = [{'cat': f.split(os.sep)[-3], 'id': os.path.basename(f)[:-5], 'file': f} for sd in SHEETS for f in sorted(glob.glob(os.path.join(sd, '*', '*', '*.gltf')))]
SCHOOL = 'B343351519501063C0'
WALLS = [(0.88, 0.87, 0.84), (0.84, 0.83, 0.79), (0.80, 0.80, 0.78)]
acc = {'%s_%s' % (k, r): ([], []) for k in ('wall0', 'wall1', 'wall2', 'roof') for r in ('near', 'far')}
acc['infra'] = ([], [])
school_prims = []
flat_normals = lambda T: np.repeat(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) / (np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1, keepdims=True) + 1e-12), 3, 0)
for m in inv:
    if m['cat'] == 'TERRAIN(TB)': continue
    f = m['file']
    for W, I, C in gltfio.load(f):
        g, n = tris_of(W, I)
        up = n[:, 1] > 0.3
        if m['id'] == SCHOOL:
            gone = pre2008.later_additions(W[I])  # the lift tower and the saw-tooth glass roof, added after 2008
            patch = pre2008.patches(g[gone])
            keep = ~pre2008.crest(W[I]) & ~gone; I = I[keep]; g, n = g[keep], n[keep]; up = up[keep]
            pn = np.cross(patch[:, 1] - patch[:, 0], patch[:, 2] - patch[:, 0]); pn /= np.linalg.norm(pn, axis=1, keepdims=True) + 1e-12
            g, n, up = np.concatenate([g, patch]), np.concatenate([n, pn]), np.concatenate([up, pn[:, 1] > 0.3])
            pW = np.stack([patch[..., 0] + pre2008.EC, -patch[..., 2] + pre2008.NC, patch[..., 1] + pre2008.H0], -1)
            cE = np.r_[W[I][:, :, 0].mean(1), pW[..., 0].mean(1)]; cN = np.r_[W[I][:, :, 1].mean(1), pW[..., 1].mean(1)]
            old = pre2008.main_block(cE, cN)  # the 1927 block on MacDonnell Road; flat roof since 1985 (HIA)
            school_prims += split(g, n, [
                ('m_wall_red', (0.56, 0.25, 0.18), old & ~up), ('m_roof_flat', (0.55, 0.55, 0.53), old & up),
                ('m_plaster_white', (0.90, 0.86, 0.76), ~old & ~up), ('m_stone', (0.70, 0.70, 0.68), ~old & up)])
            fac = facade.build(g, n, old, (pre2008.OLD_BASE, pre2008.OLD_STOREY), pre2008.portico_zone)
            for key, tris in pre2008.portico().items():
                fac[key] = (np.concatenate([fac[key][0], tris.reshape(-1, 3)]), np.concatenate([fac[key][1], flat_normals(tris)]))
            for key, name, rgb in (('stone', 'm_granite', (0.76, 0.74, 0.69)), ('glass', 'm_glass_dark', (0.15, 0.19, 0.23)),
                                   ('glass_new', 'm_glass_blue', (0.30, 0.40, 0.46)), ('band_white', 'm_concrete_white', (0.88, 0.87, 0.83))):
                if key in fac: school_prims.append((name, rgb, *fac[key]))
            print('facade', {k: len(v[0]) // 3 for k, v in fac.items()})
            continue
        if m['id'] == pre2008.EAST_WING_SITE:  # the 2011 building gives way to the 1971 T-shaped East Wing (estimate)
            ew = pre2008.east_wing(); en = np.cross(ew[:, 1] - ew[:, 0], ew[:, 2] - ew[:, 0]); en /= np.linalg.norm(en, axis=1, keepdims=True) + 1e-12
            eup = en[:, 1] > 0.3  # walls pale grey-green as in the HIA entrance photo (p.32)
            school_prims += split(ew, en, [('m_plaster_green', (0.76, 0.79, 0.72), ~eup), ('m_stone', (0.66, 0.66, 0.64), eup)])
            efac = facade.build(ew, en, np.zeros(len(ew), bool), new_floors=pre2008.EAST_WING_FLOORS)
            if 'glass_new' in efac: school_prims.append(('m_glass_blue', (0.30, 0.40, 0.46), *efac['glass_new']))
            continue
        if m['cat'].startswith('INFRA'):
            acc['infra'][0].append(g.reshape(-1, 3)); acc['infra'][1].append(np.repeat(n, 3, 0)); continue
        k = 'wall%d' % (zlib.crc32(m['id'].encode()) % 3)  # stable across runs, unlike hash()
        ring = 'near' if math.hypot(*g[..., [0, 2]].reshape(-1, 2).mean(0)) < NEAR_R else 'far'
        acc[k + '_' + ring][0].append(g[~up].reshape(-1, 3)); acc[k + '_' + ring][1].append(np.repeat(n[~up], 3, 0))
        acc['roof_' + ring][0].append(g[up].reshape(-1, 3)); acc['roof_' + ring][1].append(np.repeat(n[up], 3, 0))
cat = lambda a: (np.concatenate(a[0]), np.concatenate(a[1]))
write_glb(os.path.join(OUT, 'glb/spcc_school.glb'), school_prims)
for ring in ('near', 'far'):
    write_glb(os.path.join(OUT, 'glb/spcc_city_%s.glb' % ring), [('m_plaster_white', WALLS[i], *cat(acc['wall%d_%s' % (i, ring)])) for i in range(3)]
              + [('m_roof_metal', (0.64, 0.64, 0.62), *cat(acc['roof_' + ring]))])
write_glb(os.path.join(OUT, 'glb/spcc_infra.glb'), [('m_stone', (0.60, 0.60, 0.58), *cat(acc['infra']))])

# ---- terrain and ground classes (terrain_ext.py, 1 m grid)
h = np.fromfile(os.path.join(KIT, 'height_1m.f32'), '<f4').reshape(GRID['rows'], GRID['cols'])
(h - H0).astype('<f4').tofile(os.path.join(OUT, 'height.f32'))
gc = np.fromfile(os.path.join(KIT, 'groundclass_1m.u8'), np.uint8).reshape(GRID['rows'], GRID['cols'])
gc.tofile(os.path.join(OUT, 'gc.u8'))
json.dump(GRID, open(os.path.join(OUT, 'grid.json'), 'w'))
hat = lambda E, N: float(h[int(round(GRID['N1'] - N)), int(round(E - GRID['E0']))])

# ---- Peak Tram: centreline traced on the orthophoto (2026-12-11), heights from the terrain, smoothed, rising south
TRAM = [(834150, 815005), (834195, 815085), (834217, 815123), (834234, 815160), (834250, 815190), (834264, 815207), (834283, 815232),
        (834300, 815258), (834311, 815276), (834323, 815292), (834336, 815310), (834348, 815325), (834362, 815348), (834390, 815395), (834430, 815440)]
pts = []
for (a, b), (c, d) in zip(TRAM[:-1], TRAM[1:]):
    L = math.hypot(c - a, d - b); k = max(1, int(L / 2))
    for i in range(k): pts.append((a + (c - a) * i / k, b + (d - b) * i / k))
pts.append(TRAM[-1]); pts = np.array(pts)
z = np.array([hat(E, N) for E, N in pts])
z = np.convolve(np.pad(z, 6, mode='edge'), np.ones(13) / 13, 'valid')
z = np.maximum.accumulate(z[::-1])[::-1] + 0.4  # never descends going south
P = np.stack([pts[:, 0] - EC, z - H0, -(pts[:, 1] - NC)], 1)
json.dump({'note': 'Peak Tram centreline, glb space (X, y, -Y), metres', 'points': P.round(2).tolist()}, open(os.path.join(OUT, 'tram.json'), 'w'))
def ribbon(P, w, y0, y1):
    """a solid strip along P, width w, from y0 to y1 above the line (deck)"""
    tris = []
    for i in range(len(P) - 1):
        a, b = P[i], P[i + 1]; d = b - a; s = np.array([-d[2], 0, d[0]]); s /= np.linalg.norm(s) + 1e-9; s *= w / 2
        q = [a - s, a + s, b + s, b - s]
        top = [p + [0, y1, 0] for p in q]; bot = [p + [0, y0, 0] for p in q]
        tris += [(top[0], top[1], top[2]), (top[0], top[2], top[3])]
        for j in (0, 1):  # the two sides
            u, v = (0, 3) if j == 0 else (1, 2)
            tris += [(bot[u], bot[v], top[v]), (bot[u], top[v], top[u])]
    T = np.array(tris, float); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    return T.reshape(-1, 3), np.repeat(n, 3, 0)
deck = ribbon(P, 4.2, -1.2, 0.0); rails = ribbon(P, 1.6, 0.0, 0.18)
def box(c, fwd, w, hgt, L, y0=0):
    """an oriented box: centre c (bottom centre), fwd unit vector along the track (may slope)"""
    f = np.array(fwd, float); f /= np.linalg.norm(f); s = np.cross([0, 1, 0], f); s /= np.linalg.norm(s); u = np.cross(f, s)
    corners = [c + f * (L / 2) * i + s * (w / 2) * j + u * (y0 + hgt * k) for i in (-1, 1) for j in (-1, 1) for k in (0, 1)]
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    T = []
    for a, b, cc, d in F: T += [(corners[a], corners[b], corners[cc]), (corners[a], corners[cc], corners[d])]
    T = np.array(T); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    return T.reshape(-1, 3), np.repeat(n, 3, 0)
# one tram (two cars coupled) beside the school, the other on the passing loop's far side: here just up the line
cars = {'m_wall_red': [], 'm_plaster_white': [], 'm_plaque_black': []}
def tram_at(i):
    a, b = P[i - 8], P[i + 8]; f = b - a; c = P[i]
    for off in (-7.0, 7.0):
        cc = c + f / np.linalg.norm(f) * off
        cars['m_wall_red'].append(box(cc + [0, 0.5, 0], f, 2.5, 1.2, 13.0))      # lower body
        cars['m_plaque_black'].append(box(cc + [0, 1.7, 0], f, 2.46, 1.1, 12.6))  # window band
        cars['m_plaster_white'].append(box(cc + [0, 2.8, 0], f, 2.5, 0.45, 13.0)) # roof
near = int(np.argmin(np.hypot(P[:, 0] - (834274 - EC), P[:, 2] + (815215 - NC))))
tram_at(near)
prims = [('m_stone', (0.48, 0.47, 0.45), *deck), ('m_brick_grey', (0.30, 0.30, 0.31), *rails)]
for k, rgb in (('m_wall_red', (0.62, 0.10, 0.10)), ('m_plaster_white', (0.92, 0.91, 0.88)), ('m_plaque_black', (0.10, 0.11, 0.13))):
    prims.append((k, rgb, np.concatenate([a for a, _ in cars[k]]), np.concatenate([b for _, b in cars[k]])))
write_glb(os.path.join(OUT, 'glb/spcc_tram.glb'), prims)

# ---- trees: on vegetation cells, about one per 9 m (15 m on the added sheets), off building plans, kinds by place
rng = np.random.default_rng(7)
trees = []
ys, xs = np.where(gc == 1)
order = rng.permutation(len(xs))
TX, TY = P[:, 0], -P[:, 2]  # tram centreline in site X, Y
taken = set()
for k in order:
    i, j = xs[k], ys[k]; sp = 9 if 815000 <= GRID['N1'] - j <= 815600 else 15  # denser near the site, sparser beyond
    key = (sp, i // sp, j // sp)
    if key in taken: continue
    taken.add(key)
    E, N = GRID['E0'] + i, GRID['N1'] - j
    r = rng.random()
    sp, H, R = ('camphor', 11 + 6 * rng.random(), 6 + 3 * rng.random()) if r < 0.45 else ('huai', 8 + 4 * rng.random(), 3.5 + 1.5 * rng.random()) if r < 0.85 else ('guihua', 4 + 2 * rng.random(), 2.2)
    if np.min(np.hypot(TX - (E - EC), TY - (N - NC))) < R + 3.0: continue  # keep the tram corridor clear
    if -18 - R < E - EC < 5 + R and -8 - R < N - NC < 14 + R: continue  # the 1927 courtyard stays open (preview choice, not surveyed)
    trees.append({'species': sp, 'site': [round(E - EC, 1), round(N - NC, 1)], 'size': {'H': round(H, 1), 'R': round(R, 1)}})
json.dump({'trees': trees}, open(os.path.join(OUT, 'params_trees.json'), 'w'))
json.dump([{'file': 'glb/%s.glb' % n, 't': [0, 0, 0], 'name': n} for n in ('spcc_school', 'spcc_city_near', 'spcc_city_far', 'spcc_infra', 'spcc_tram')], open(os.path.join(OUT, 'buildings.json'), 'w'), indent=1)
print('trees', len(trees), {s: sum(t['species'] == s for t in trees) for s in ('camphor', 'huai', 'guihua')})
print('tram points', len(P), 'tram near idx', near)
