# Builds the Painted Valley data for the 圣保罗男女中学 preview from LandsD 3DVM GLTF0 sheets
# Terrain grid from terrain_ext.py, sheet inventory in tools/landsd/sheets.json.
# Site frame: X = E - 834315, Y = N - 815195 (HK1980 grid), height y = mPD - 62. glb space: (X, y, -Y).
# City buildings are split at NEAR_R metres from the school into spcc_city_near and spcc_city_far, so the
# pack step can simplify the far ring. Output is raw (float, flat normals); tools/pack makes the served files.
# Usage: python3 -I build_kit.py <raw scene out dir> <terrain_ext out dir> <sheet dir>...
import sys, os, json, struct, math, glob, zlib
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gltfio
import facade
import pre2008
import rail_cut
import landings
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

# ---- terrain and ground classes (terrain_ext.py, 1 m grid)
h = np.fromfile(os.path.join(KIT, 'height_1m.f32'), '<f4').reshape(GRID['rows'], GRID['cols'])

gc = np.fromfile(os.path.join(KIT, 'groundclass_1m.u8'), np.uint8).reshape(GRID['rows'], GRID['cols'])
json.dump(GRID, open(os.path.join(OUT, 'grid.json'), 'w'))
hat = lambda E, N: float(h[int(round(GRID['N1'] - N)), int(round(E - GRID['E0']))])

# Alignment traced in the LandsD ortho, in site metres from the Peak downhill.
stops = json.load(open(os.path.join(os.path.dirname(__file__), '../../data/tram.json')))
peak, barker, may, mac, kennedy, garden = [(s['X'], s['Y']) for s in stops]
TRAM = [(-841,-494), peak, (-750,-503), barker, (-565,-520), (-469,-532), (-447,-534),
        (-430,-532), (-413,-525), (-395,-511), (-369,-481), (-335,-436), (-303,-382),
        (-256,-310), may, (-165,-190), (-120,-110), (-98,-72), mac, (-81,-35),
        (-65,-5), (-51,12), (-32,37), (-15,63), (-4,81), (8,97), kennedy, (21,115),
        (33,130), (47,153), (75,200), (92,219), (109,230), garden, (146,240)]
pts = []
for a, b in zip(TRAM, TRAM[1:]):
    pts.extend(np.linspace(a, b, math.ceil(math.dist(a,b)/2), endpoint=False))
pts = np.array(pts + [TRAM[-1]])
def smooth(values, radius):
    return np.convolve(np.pad(values, radius, mode='edge'), np.ones(2*radius+1)/(2*radius+1), 'valid')
x, y = [smooth(axis, 4) for axis in pts.T]
ground = np.array([hat(EC+a, NC+b) for a,b in zip(x,y)])
z = np.maximum.accumulate(smooth(ground, 7)[::-1])[::-1]
# Smooth out road crossings and banks before laying the deck.
run = np.hypot(np.diff(x), np.diff(y))
for i in range(len(run)):
    z[i+1] = max(z[i+1], z[i] - .48*run[i])
z = smooth(z, 5) + .55
P = np.stack([x, z-H0, -y], 1).round(2)
indices = [int(np.argmin(np.hypot(x-s['X'], y-s['Y']))) for s in stops]
arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]
centre = (arc[indices[0]]+arc[indices[-1]])/2
t = np.clip((65-np.abs(arc-centre))/42,0,1)
offset = (1.82*t*t*(3-2*t)).round(3)
assert arc[indices[1]] < centre < arc[indices[2]]
json.dump(dict(points=P.tolist(), platforms=indices, offset=offset.tolist()), open(os.path.join(OUT, 'tram.json'), 'w'))
# Cut only high ground within the rail bed. Leave the valley below viaducts intact.
for a,b,c,w in zip(x,y,z,offset):
    i,j = round(EC+a-GRID['E0']),round(GRID['N1']-NC-b)
    patch=h[j-8:j+9,i-8:i+9]
    radius=np.hypot(*np.ogrid[-8:9,-8:9])-w
    np.minimum(patch,c-.22 + np.maximum(radius-2.7,0)*.63,out=patch,where=radius<6.3)
    gc[j-8:j+9,i-8:i+9][radius<3.5] = 5
widths = 4.6 + offset
for k in indices: widths[k-10:k+11] = 6.6
corridors = [(P, widths)]
streets = json.load(open(os.path.join(os.path.dirname(__file__), '../../data/walk/streets.json')))
park = json.load(open(os.path.join(os.path.dirname(__file__), '../../data/walk/park.json')))
radii = landings.plan(streets+park['paths'])
for (a,b,c),radius in radii.items():
    i,j = round(EC+a-GRID['E0']),round(GRID['N1']-NC-b)
    patch = h[j-6:j+7,i-6:i+7]
    cover = np.hypot(*np.ogrid[-6:7,-6:7]) < radius+.8
    np.minimum(patch,c+H0-.18,out=patch,where=cover)
    gc[j-6:j+7,i-6:i+7][cover] = 5
for street in streets + park['paths']:
    samples = []
    line = street['line']
    for a,b in zip(line,line[1:]):
        length = math.dist(a[:2],b[:2])
        start = landings.setback(radii,a,street['width'])
        end = length-landings.setback(radii,b,street['width'])
        if end<=start: raise ValueError('Overlapping landings on '+street['name'])
        points = np.linspace(a,b,math.ceil(length/1.5),endpoint=False)
        points[:,2] = np.interp(np.linalg.norm(points[:,:2]-a[:2],axis=1),[start,end],[a[2],b[2]])
        samples.extend(points)
    path = np.array(samples+[line[-1]])[:,[0,2,1]]
    path[:,2] *= -1
    corridors.append((path,np.full(len(path),street['width']/2+.65)))
    for a,c,b in path:
        i,j = round(EC+a-GRID['E0']),round(GRID['N1']-NC+b)
        patch = h[j-3:j+4,i-3:i+4]
        cover = np.hypot(*np.ogrid[-3:4,-3:4]) <= street['width']/2+.65
        np.minimum(patch,c+H0-.15,out=patch,where=cover)
        gc[j-3:j+4,i-3:i+4][cover] = 5
# Replace the modern solid conservatory with an accessible floor. Grade the
# six play terraces and the basin before scattering trees.
basin = Image.new('L', (GRID['cols'], GRID['rows']))
ImageDraw.Draw(basin).polygon([(EC+a-GRID['E0'],GRID['N1']-NC-b) for a,b in park['lake']['shore']],fill=1)
water = np.asarray(basin)>0
h[water] = park['lake']['level'] + H0 - 1.6
gc[water] = 6
def grade(cx,cy,rx,ry,level):
    i,j = int(EC+cx-GRID['E0']),int(GRID['N1']-NC-cy)
    patch = np.s_[j-ry:j+ry+1,i-rx:i+rx+1]
    h[patch] = level+H0-.12
    gc[patch] = 5
house = park['house']
grade(house['x'],house['y'],house['width']//2+2,house['depth']//2+2,house['level'])
play = park['play']
for k in range(play['levels']):
    grade(play['x']+8, play['y']+k*play['spacing'],7,play['spacing']//2,play['level']-k*play['rise'])
gc.tofile(os.path.join(OUT, 'gc.u8'))
(h - H0).astype('<f4').tofile(os.path.join(OUT, 'height.f32'))

inv = [{'cat': f.split(os.sep)[-3], 'id': os.path.basename(f)[:-5], 'file': f} for sd in SHEETS for f in sorted(glob.glob(os.path.join(sd, '*', '*', '*.gltf')))]
SCHOOL = 'B343351519501063C0'
WALLS = [(0.88, 0.87, 0.84), (0.84, 0.83, 0.79), (0.80, 0.80, 0.78)]
acc = {'%s_%s' % (k, r): ([], []) for k in ('wall0', 'wall1', 'wall2', 'roof') for r in ('near', 'far')}
acc['infra'] = ([], [])
school_prims = []
flat_normals = lambda T: np.repeat(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) / (np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1, keepdims=True) + 1e-12), 3, 0)
for m in inv:
    if m['cat'] == 'TERRAIN(TB)': continue
    if m['id'] == 'B345201537101063C0': continue  # footprint intersects the northern play terrace
    if m['id'] == 'B347501536501063C0': continue  # Forsgate Conservatory
    if m['id'] == 'I335371466005063C0': continue  # existing rail bed replaced by the continuous ribbon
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
        lo, hi = g.min((0,1)), g.max((0,1))
        for path, clearance in corridors:
            if ((path > lo-10) & (path < hi+10)).all(1).any():
                g, n = rail_cut.clear(g, n, path, clearance)
                if not len(g): break
        if not len(g): continue
        up = n[:,1] > .3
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

def ribbon(P, w, y0, y1):
    """a solid strip along P, width w, from y0 to y1 above the line (deck)"""
    # Share both edge vertices at every bend, so the outside of a curve cannot open up.
    tangent = np.gradient(P, axis=0)
    sides = np.stack([-tangent[:, 2], np.zeros(len(P)), tangent[:, 0]], axis=1)
    sides *= (w / 2) / np.linalg.norm(sides, axis=1, keepdims=True)
    left, right = P - sides, P + sides
    tris = []
    for i in range(len(P) - 1):
        q = [left[i], right[i], right[i + 1], left[i + 1]]
        top = [p + [0, y1, 0] for p in q]; bot = [p + [0, y0, 0] for p in q]
        tris += [(top[0], top[1], top[2]), (top[0], top[2], top[3])]
        for j in (0, 1):  # the two sides
            u, v = (0, 3) if j == 0 else (1, 2)
            tris += [(bot[u], bot[v], top[v]), (bot[u], top[v], top[u])]
    T = np.array(tris, float); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    return T.reshape(-1, 3), np.repeat(n, 3, 0)
# The car, sleepers and paired rails are placed on the same centreline by the walk renderer.
deck = ribbon(P, 4.2 + 2*offset[:,None], -1.2, 0.0)
write_glb(os.path.join(OUT, 'glb/spcc_tram.glb'), [('m_stone', (0.36, 0.34, 0.31), *deck)])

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
    if np.min(np.hypot(TX - (E - EC), TY - (N - NC)) - offset) < R + 5.0: continue  # keep the tram corridor clear
    if -18 - R < E - EC < 5 + R and -8 - R < N - NC < 14 + R: continue  # the 1927 courtyard stays open (preview choice, not surveyed)
    if any(np.min(np.hypot(path[:,0]-(E-EC),path[:,2]+(N-NC))) < R+2 for path,_ in corridors[1:]): continue
    if abs(E-EC-house['x']) < house['width']/2+R and abs(N-NC-house['y']) < house['depth']/2+R: continue
    if abs(E-EC-play['x']-8)<8+R and play['y']-6-R<N-NC<play['y']+play['levels']*play['spacing']+R: continue
    trees.append({'species': sp, 'site': [round(E - EC, 1), round(N - NC, 1)], 'size': {'H': round(H, 1), 'R': round(R, 1)}})

# Fill the aviary valley from below the walkway. Match the existing instanced
# trees and keep crowns outside the deck and its swept camera corridor.
canopy = next(path for path in park['paths'] if path['name']=='Canopy walk')
grove = np.random.default_rng(258)
for a,b in zip(canopy['line'],canopy['line'][1:]):
    if a[2]!=b[2]: continue
    along = np.subtract(b[:2],a[:2])
    normal = np.array([-along[1],along[0]]) / np.linalg.norm(along)
    for side in (-1,1):
        for fraction in (.2,.72):
            tx,ty = np.round(a[:2] + along*(fraction+grove.uniform(-.12,.12)) +
                             normal*side*grove.uniform(6.4,10.4),1)
            ground = hat(EC+tx,NC+ty)-H0
            H = min(15.,a[2]-ground+grove.uniform(2.4,6.3))
            if H<5: continue
            R = min(4.8,H*.35)
            if any(np.min(np.hypot(path[:,0]-tx,path[:,2]+ty)) < R+3 for path,_ in corridors): continue
            if any(math.dist(t['site'],(tx,ty))<3.6 for t in trees): continue
            trees.append(dict(species='huai' if H>8 else 'guihua',
                              site=[float(tx),float(ty)], size=dict(H=round(H,1),R=round(R,1))))

json.dump({'trees': trees}, open(os.path.join(OUT, 'params_trees.json'), 'w'))
json.dump([{'file': 'glb/%s.glb' % n, 't': [0, 0, 0], 'name': n} for n in ('spcc_school', 'spcc_city_near', 'spcc_city_far', 'spcc_infra', 'spcc_tram')], open(os.path.join(OUT, 'buildings.json'), 'w'), indent=1)
print('trees', len(trees), {s: sum(t['species'] == s for t in trees) for s in ('camphor', 'huai', 'guihua')})
print('tram points', len(P))
