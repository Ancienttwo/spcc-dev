# Procedural facades for the school massing (LandsD model has walls and roofs only).
# 1927 block: red brick with granite plinth, floor bands, cornice and window surrounds (AMO: "red brick and granite"),
# deep sash windows in a regular rhythm. Later wings: white plaster with wide window bands.
# Works in glb space (x = X, y = height, z = -Y). Preview-level detail.
# v2 (12-11) matched to gwulo photos (c.1950 entrance, 2001 street view): tall narrow sash windows with plain
# light lintels and sills, deep white concrete canopies at first-floor level, a deep white roof cornice.
import numpy as np

STOREY = 3.8
BASE = 0.5  # ground floor level of the 1927 block, 62.5 mPD - 62; all walls share these floor lines

def _top_raster(g, r=0.5):
    """max height of roof triangles on a plan grid, to tell inside from outside"""
    up = np.abs(np.cross(g[:, 1] - g[:, 0], g[:, 2] - g[:, 0])[:, 1]) > 1e-6
    T = g[up]; x0, z0 = T[..., 0].min() - 2, T[..., 2].min() - 2; x1, z1 = T[..., 0].max() + 2, T[..., 2].max() + 2
    nx, nz = int((x1 - x0) / r) + 1, int((z1 - z0) / r) + 1
    top = np.full((nz, nx), -1e9)
    cx = x0 + (np.arange(nx) + .5) * r; cz = z0 + (np.arange(nz) + .5) * r
    for a, b, c in T:
        i0, i1 = int((min(a[0], b[0], c[0]) - x0) / r), int((max(a[0], b[0], c[0]) - x0) / r)
        j0, j1 = int((min(a[2], b[2], c[2]) - z0) / r), int((max(a[2], b[2], c[2]) - z0) / r)
        d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
        if abs(d) < 1e-9: continue
        X, Z = np.meshgrid(cx[i0:i1 + 1], cz[j0:j1 + 1])
        l1 = ((b[2] - c[2]) * (X - c[0]) + (c[0] - b[0]) * (Z - c[2])) / d
        l2 = ((c[2] - a[2]) * (X - c[0]) + (a[0] - c[0]) * (Z - c[2])) / d
        l3 = 1 - l1 - l2; m = (l1 >= 0) & (l2 >= 0) & (l3 >= 0)
        y = l1 * a[1] + l2 * b[1] + l3 * c[1]
        s = top[j0:j1 + 1, i0:i1 + 1]; s[m] = np.maximum(s[m], y[m])
    return lambda x, z: top[min(nz - 1, max(0, int((z - z0) / r))), min(nx - 1, max(0, int((x - x0) / r)))]

def _quad(out, t, nh, d, s0, s1, y0, y1, off):
    """a rectangle on plane x·nh = d (+off), spanning s along t and y"""
    def P(s, y):
        xz = s * t + (d + off) * nh
        return [xz[0], y, xz[1]]
    a, b, c, e = P(s0, y0), P(s1, y0), P(s1, y1), P(s0, y1)
    out.append((a, b, c)); out.append((a, c, e))

def _tri(out, a, b, c, want):
    a, b, c = (np.asarray(v, float) for v in (a, b, c))
    if np.cross(b - a, c - a) @ want < 0: b, c = c, b
    out.append((a.tolist(), b.tolist(), c.tolist()))

def _box(out, t, nh, d, s0, s1, y0, y1, depth):
    """a slab sticking out of the wall: front, underside, top and two ends"""
    def P(s, y, o):
        xz = s * t + (d + o) * nh
        return [xz[0], y, xz[1]]
    up, dn = np.array([0, 1, 0.]), np.array([0, -1, 0.])
    fw = np.array([nh[0], 0, nh[1]]); sd = np.array([t[0], 0, t[1]])
    faces = [((P(s0, y0, depth), P(s1, y0, depth), P(s1, y1, depth), P(s0, y1, depth)), fw),
             ((P(s0, y0, 0), P(s1, y0, 0), P(s1, y0, depth), P(s0, y0, depth)), dn),
             ((P(s0, y1, 0), P(s1, y1, 0), P(s1, y1, depth), P(s0, y1, depth)), up),
             ((P(s0, y0, 0), P(s0, y0, depth), P(s0, y1, depth), P(s0, y1, 0)), -sd),
             ((P(s1, y0, 0), P(s1, y0, depth), P(s1, y1, depth), P(s1, y1, 0)), sd)]
    for (a, b, c, e), w in faces:
        _tri(out, a, b, c, w); _tri(out, a, c, e, w)

def _runs(row, cs, r, minlen):
    i, ns = 0, len(row)
    while i < ns:
        if not row[i]: i += 1; continue
        k = i
        while k < ns and row[k]: k += 1
        if (k - i) * r > minlen: yield cs[i] - r / 2, cs[k - 1] + r / 2
        i = k

def build(g, n, old, old_floors=(BASE, STOREY), keep_clear=None, new_floors=(BASE, STOREY)):
    """g: (m,3,3) school triangles, n: normals, old: mask of 1927 triangles. old_floors: (base, storey) of the 1927
    block, new_floors: the same for the later walls. keep_clear(x, z, y): True where no window or canopy may go (the
    portico). Returns {material: (P, N)}"""
    clear = keep_clear or (lambda x, z, y: False)
    inside = _top_raster(g)
    wall = (np.abs(n[:, 1]) < 0.2) & (np.linalg.norm(np.cross(g[:, 1] - g[:, 0], g[:, 2] - g[:, 0]), axis=1) > 0.2)
    groups = {}
    for k in np.where(wall)[0]:
        nh = n[k, [0, 2]]; nh = nh / (np.linalg.norm(nh) + 1e-12)
        th = round(np.degrees(np.arctan2(nh[1], nh[0])) / 2) * 2
        d = round(float(g[k, 0, [0, 2]] @ nh) / 0.3)
        groups.setdefault((th, d, bool(old[k])), []).append(k)
    out = {'stone': [], 'glass': [], 'band_white': [], 'glass_new': []}
    for (th, _, is_old), ks in groups.items():
        T = g[ks]; nh = np.array([np.cos(np.radians(th)), np.sin(np.radians(th))])
        t = np.array([-nh[1], nh[0]])
        d = float(np.mean(T[..., [0, 2]].reshape(-1, 2) @ nh))
        S = T[..., [0, 2]] @ t; Y = T[..., 1]
        smin, smax, ymin, ymax = S.min(), S.max(), Y.min(), Y.max()
        if smax - smin < 2.5 or ymax - ymin < 3: continue
        r = 0.25; ns, ny = int((smax - smin) / r) + 1, int((ymax - ymin) / r) + 1
        M = np.zeros((ny, ns), bool)
        cs = smin + (np.arange(ns) + .5) * r; cy = ymin + (np.arange(ny) + .5) * r
        for (sa, sb, sc), (ya, yb, yc) in zip(S, Y):
            dd = (yb - yc) * (sa - sc) + (sc - sb) * (ya - yc)
            if abs(dd) < 1e-9: continue
            Sg, Yg = np.meshgrid(cs, cy)
            l1 = ((yb - yc) * (Sg - sc) + (sc - sb) * (Yg - yc)) / dd
            l2 = ((yc - ya) * (Sg - sc) + (sa - sc) * (Yg - yc)) / dd
            M |= (l1 >= -1e-3) & (l2 >= -1e-3) & (1 - l1 - l2 >= -1e-3)
        # outward: step half a metre along nh from the wall's middle; inside the plan below the roof means flip
        sm, ym = (smin + smax) / 2, (ymin + ymax) / 2
        px = sm * t + (d + 0.6) * nh
        if inside(px[0], px[1]) > ym: nh, t, d = -nh, -t, -d; S = -S; smin, smax = -smax, -smin; M = M[:, ::-1]; cs = -cs[::-1]
        cov = lambda s0, s1, y0, y1: M[max(0, int((y0 - ymin) / r)):int(np.ceil((y1 - ymin) / r)), max(0, int((s0 - smin) / r)):int(np.ceil((s1 - smin) / r))].all() and s0 >= smin and s1 <= smax and y0 >= ymin and y1 <= ymax
        W = smax - smin
        base, storey = old_floors if is_old else new_floors
        f0 = int(np.ceil((ymin - base) / storey - 1e-6)); f1 = int((ymax - base) / storey)
        levels = [base + f * storey for f in range(f0, f1 + 1)]
        at = lambda s, y: (*(s * t + d * nh), y)
        if is_old:
            bay, ww, wh, sill = 3.6, 1.05, 1.85, 0.95
        else:
            bay, ww, wh, sill = 3.4, 2.6, 1.6, 1.0
        nb = int((W - 1.4) / bay)
        if nb >= 1:
            s_start = smin + (W - (nb - 1) * bay) / 2
            for fl in levels:
                y0 = fl + sill
                for b in range(nb):
                    sc_ = s_start + b * bay
                    if not cov(sc_ - ww / 2 - 0.3, sc_ + ww / 2 + 0.3, y0 - 0.3, y0 + wh + 0.3) or clear(*at(sc_, y0 + wh / 2)): continue
                    if is_old:
                        _quad(out['stone'], t, nh, d, sc_ - ww / 2 - 0.18, sc_ + ww / 2 + 0.18, y0 + wh, y0 + wh + 0.32, 0.06)  # lintel
                        _quad(out['stone'], t, nh, d, sc_ - ww / 2 - 0.12, sc_ + ww / 2 + 0.12, y0 - 0.14, y0, 0.08)  # sill
                        for e in (-1, 1):  # thin jambs
                            _quad(out['stone'], t, nh, d, sc_ + e * ww / 2 - (0.08 if e > 0 else 0), sc_ + e * ww / 2 + (0.08 if e < 0 else 0), y0, y0 + wh, 0.04)
                        _quad(out['glass'], t, nh, d, sc_ - ww / 2, sc_ + ww / 2, y0, y0 + wh, 0.03)
                    else:
                        _quad(out['glass_new'], t, nh, d, sc_ - ww / 2, sc_ + ww / 2, y0, y0 + wh, 0.05)
        if is_old:  # granite plinth, thin floor bands, first-floor canopy, deep roof cornice
            row_at = lambda y0, y1: M[int((y0 - ymin) / r):max(int((y0 - ymin) / r) + 1, int(np.ceil((y1 - ymin) / r)))].all(0)
            for y0, y1 in [(ymin, ymin + 1.1)] + [(fl - 0.1, fl + 0.12) for fl in levels if fl > ymin + 1.5]:
                if y1 > ymax: continue
                for a, b in _runs(row_at(y0, y1), cs, r, 1.0): _quad(out['stone'], t, nh, d, a, b, y0, y1, 0.05)
            canopy = [fl for fl in levels if fl > ymin + 3.0][:1]
            for fl in canopy:
                if fl + 0.3 > ymax - 1.0: continue
                for a, b in _runs(row_at(fl - 0.45, fl + 0.1), cs, r, 4.0):
                    if any(clear(*at(sv, fl)) for sv in np.linspace(a, b, 9)): continue
                    _box(out['band_white'], t, nh, d, a, b, fl - 0.45, fl + 0.1, 1.5)
            if ymax - ymin > 4:
                for a, b in _runs(row_at(ymax - 0.6, ymax - 0.01), cs, r, 1.5): _box(out['band_white'], t, nh, d, a - 0.3, b + 0.3, ymax - 0.6, ymax + 0.05, 0.7)
    res = {}
    for k, tris in out.items():
        if not tris: continue
        T = np.array(tris, float); nn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12
        res[k] = (T.reshape(-1, 3), np.repeat(nn, 3, 0))
    return res
