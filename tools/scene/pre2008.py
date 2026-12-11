# The school as it stood before the 2008-13 rebuild (PR 4). Sources: AMO Heritage Impact Assessment v2 (2011-02-15),
# text only so far; gwulo.com photos 43143 (c.1950 entrance), 45678 (2001, MacDonnell Road) and 38533 (aerial, after 1971).
# - The 1927 main block is the one on MacDonnell Road (its south front, road at ~82.9 mPD, entrance at 3/F); the LandsD
#   model keeps the portico recess, so the portico goes back into it.
# - The 1971 T-shaped 7-storey East Wing stood where the 2011 building is (LandsD B343611520901063C0). Until the HIA
#   drawings are read, the 2011 building's own plan is kept and cut down to 7 storeys (provisional).
# Works in glb space: x = E - 834315, y = mPD - 62, z = -(N - 815195).
import numpy as np

EC, NC, H0 = 834315.0, 815195.0, 62.0
EAST_WING_SITE = 'B343611520901063C0'
EAST_WING_TOP = 91.0 - H0  # 7 storeys over Calder Path, about the main block's roof (provisional)
# 1927 block floors: 3/F at the road (82.9 mPD), 3.9 m storeys, so G/F lands at Tramway Path (~71 mPD)
OLD_STOREY, OLD_BASE = 3.9, 82.9 - H0 - 5 * 3.9
# plan of the 1927 block (E, N), from the LandsD walls: west face, north face, east face, MacDonnell Road front
# (the front taken 1.6 m out so the projecting portico bay counts)
MAIN_BLOCK = np.array([(834312.7, 815222.0), (834337.6, 815228.6), (834345.2, 815191.6), (834321.1, 815184.8)])
# the school crest the LandsD model carries on the front parapet; the scene shows no crest
CREST = ((834334.0, 834336.6), (815189.4, 815190.8), 92.2)
# portico: the bay front on MacDonnell Road runs from P0 along T; N points out to the road
P0 = np.array([834330.4 - EC, -(815188.8 - NC)])
T = np.array([0.963, -0.270]); N = np.array([0.276, 0.961])
OPEN = (3.22, 7.27)  # the recess along the bay front, metres from P0
RECESS = -1.45  # depth of the recess back wall
FLOOR = 82.9 - H0  # road and portico floor


def main_block(E, Nn):
    """mask over points (E, N): inside the 1927 block's plan"""
    inside = np.ones(len(E), bool)
    for (a, b), (c, d) in zip(MAIN_BLOCK, np.roll(MAIN_BLOCK, -1, 0)):
        inside &= (c - a) * (Nn - b) - (d - b) * (E - a) <= 0.3 * np.hypot(c - a, d - b)
    return inside


def crest(v):
    """mask over world triangles (m, 3, 3 as E, N, mPD) that make up the crest on the parapet"""
    (e0, e1), (n0, n1), h = CREST
    E, Nn, H = v[..., 0], v[..., 1], v[..., 2]
    return ((E > e0) & (E < e1) & (Nn > n0) & (Nn < n1) & (H > h)).all(1)


def portico_zone(x, z, y):
    """True where the facade must leave room for the portico (no windows or canopies)"""
    rel = np.array([x, z]) - P0
    s, o = rel @ T, rel @ N
    return OPEN[0] - 0.6 < s < OPEN[1] + 0.6 and -2.0 < o < 1.5 and FLOOR - 0.5 < y < FLOOR + 5.1


def _at(s, o, y):
    xz = P0 + s * T + o * N
    return np.array([xz[0], y, xz[1]])


def _faces(out, quads):
    for q, want in quads:
        a, b, c, d = q
        for tri in ((a, b, c), (a, c, d)):
            p = np.array(tri, float)
            if np.cross(p[1] - p[0], p[2] - p[0]) @ want < 0:
                p = p[[0, 2, 1]]
            out.append(p)


def box(out, s0, s1, o0, o1, y0, y1):
    """a box set square to the bay front"""
    c = [[_at(s, o, y) for y in (y0, y1)] for s in (s0, s1) for o in (o0, o1)]
    ts, no, up = np.array([T[0], 0, T[1]]), np.array([N[0], 0, N[1]]), np.array([0, 1.0, 0])
    _faces(out, [((c[0][0], c[1][0], c[3][0], c[2][0]), -up), ((c[0][1], c[1][1], c[3][1], c[2][1]), up),
                 ((c[0][0], c[2][0], c[2][1], c[0][1]), -no), ((c[1][0], c[3][0], c[3][1], c[1][1]), no),
                 ((c[0][0], c[1][0], c[1][1], c[0][1]), -ts), ((c[2][0], c[3][0], c[3][1], c[2][1]), ts)])


def drum(out, s, o, rings, sides=10):
    """a turned shape (column, urn): rings = [(y, radius), ...] bottom to top, closed at both ends"""
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    ctr = _at(s, o, 0)
    ring = lambda y, r: [ctr + [r * np.cos(a), y, r * np.sin(a)] for a in ang]
    R = [ring(y, r) for y, r in rings]
    for lo, hi in zip(R[:-1], R[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            want = (lo[i] + hi[j]) / 2 - ctr
            want[1] = 0
            _faces(out, [((lo[i], lo[j], hi[j], hi[i]), want)])
    for rr, (y, _), sgn in ((R[0], rings[0], -1), (R[-1], rings[-1], 1)):
        mid = ctr + [0, y, 0]
        for i in range(sides):
            _faces(out, [((mid, rr[i], rr[(i + 1) % sides], mid), np.array([0, sgn, 0.0]))])


def portico():
    """the MacDonnell Road portico (HIA p.6, 24, 39; photos c.1950 and 2001): granite step, two pairs of Ionic columns,
    entablature, solid balcony front with a stone urn on a pedestal at each end. Returns {material: triangles}"""
    stone, dark = [], []
    s0, s1 = OPEN
    box(stone, s0 - 0.3, s1 + 0.3, -0.2, 0.7, FLOOR - 0.15, FLOOR + 0.15)  # granite step
    for s in (s0 + 0.33, s0 + 0.93, s1 - 0.93, s1 - 0.33):
        box(stone, s - 0.28, s + 0.28, -0.53, 0.03, FLOOR + 0.15, FLOOR + 0.45)  # plinth
        drum(stone, s, -0.25, [(FLOOR + 0.45, 0.22), (FLOOR + 2.9, 0.19), (FLOOR + 3.0, 0.24)])  # shaft
        box(stone, s - 0.3, s + 0.3, -0.55, 0.05, FLOOR + 3.0, FLOOR + 3.3)  # Ionic capital, as a block
    box(stone, s0 - 0.2, s1 + 0.2, -0.05, 0.12, FLOOR + 3.3, FLOOR + 3.75)  # architrave
    box(stone, s0 - 0.45, s1 + 0.45, -0.05, 0.38, FLOOR + 4.8, FLOOR + 5.1)  # cornice
    box(stone, s0, s1, -0.25, 0.02, FLOOR + 5.1, FLOOR + 6.05)  # solid balcony front
    for s in (s0 + 0.15, s1 - 0.15):
        box(stone, s - 0.28, s + 0.28, -0.3, 0.1, FLOOR + 5.1, FLOOR + 6.25)  # pedestal
        drum(stone, s, -0.1, [(FLOOR + 6.25, 0.14), (FLOOR + 6.4, 0.2), (FLOOR + 6.65, 0.25),
                              (FLOOR + 6.9, 0.2), (FLOOR + 6.97, 0.12), (FLOOR + 7.05, 0.18), (FLOOR + 7.35, 0.02)])
    box(dark, (s0 + s1) / 2 - 0.75, (s0 + s1) / 2 + 0.75, RECESS + 0.02, RECESS + 0.05, FLOOR + 0.15, FLOOR + 2.75)  # doors
    box(dark, (s0 + s1) / 2 - 0.85, (s0 + s1) / 2 + 0.85, RECESS + 0.02, RECESS + 0.05, FLOOR + 5.3, FLOOR + 7.7)  # French window
    return {'stone': np.array(stone), 'glass': np.array(dark)}


def _clip_below(tri, top):
    """part of a triangle at or below y = top, as 0-2 triangles"""
    poly = []
    for i in range(3):
        a, b = tri[i], tri[(i + 1) % 3]
        if a[1] <= top:
            poly.append(a)
        if (a[1] - top) * (b[1] - top) < 0:
            poly.append(a + (b - a) * (top - a[1]) / (b[1] - a[1]))
    return [np.array([poly[0], poly[k], poly[k + 1]]) for k in range(1, len(poly) - 1)]


def _cap(g, top, r=0.5):
    """flat roof at y = top over every cell whose old roof stood higher (row runs of cells as quads)"""
    up = np.cross(g[:, 1] - g[:, 0], g[:, 2] - g[:, 0])[:, 1] > 1e-6
    U = g[up & (g[..., 1].max(1) > top)]
    x0, z0 = g[..., 0].min(), g[..., 2].min()
    nx, nz = int((g[..., 0].max() - x0) / r) + 1, int((g[..., 2].max() - z0) / r) + 1
    hit = np.zeros((nz, nx), bool)
    X, Z = np.meshgrid(x0 + (np.arange(nx) + .5) * r, z0 + (np.arange(nz) + .5) * r)
    for a, b, c in U:
        d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
        if abs(d) < 1e-9:
            continue
        l1 = ((b[2] - c[2]) * (X - c[0]) + (c[0] - b[0]) * (Z - c[2])) / d
        l2 = ((c[2] - a[2]) * (X - c[0]) + (a[0] - c[0]) * (Z - c[2])) / d
        hit |= (l1 >= 0) & (l2 >= 0) & (1 - l1 - l2 >= 0)
    out = []
    for j, row in enumerate(hit):
        cols = np.flatnonzero(np.diff(np.r_[0, row.astype(int), 0]))
        for i0, i1 in zip(cols[::2], cols[1::2]):
            xa, xb, za, zb = x0 + i0 * r, x0 + i1 * r, z0 + j * r, z0 + (j + 1) * r
            _faces(out, [(([xa, top, za], [xb, top, za], [xb, top, zb], [xa, top, zb]), np.array([0, 1.0, 0]))])
    return out


def east_wing(g):
    """the 2011 building cut down to the 1971 East Wing's 7 storeys: walls clipped, a flat roof where it was taller"""
    kept = [t for tri in g if tri[:, 1].min() < EAST_WING_TOP for t in (_clip_below(tri, EAST_WING_TOP) if tri[:, 1].max() > EAST_WING_TOP else [tri])]
    return np.concatenate([np.array(kept), np.array(_cap(g, EAST_WING_TOP))])
