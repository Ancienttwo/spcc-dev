# The walk grid: where a student can stand, on a 0.5 m grid over the walkable areas.
# A cell is walkable when it is inside an area or a path of data/walk/zones.json, the ground under it is no steeper
# than MAX_SLOPE (or a path's own max_slope where it has steps), it is not under a building (LandsD plan, ground class 7) or in water (class 6), it is not on the tram
# track (TRAM_CLEAR either side, where the track runs at ground level) and not on a tree trunk. Of what is left, only
# the cells joined to a teleport spot are kept, so a student can never land on an island. Until the interiors come
# (PR 6) the campus is in pieces: you go between its levels through the buildings.
# Usage: python3 -I walk_grid.py <raw scene dir> <data/walk dir>
# Writes data/walk/grid.json (grid header and the spots) and data/walk/grid.bits.gz (one bit a cell, rows from north,
# west to east, least significant bit first). Both are small and kept in git, so the walk checks run in CI without
# the Lands Department sheets; the pack step serves them as walk.json and walk.bits.gz.
import sys, os, json, gzip
import numpy as np
from collections import deque
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import landings

STEP = 0.5          # metres a cell
MAX_SLOPE = 35.0    # degrees
TRAM_CLEAR = 2.0    # metres either side of the tram centreline
TRUNK = 0.4         # metres, a tree's trunk radius
MARGIN = 2.0        # metres of grid round the zones


def load(scene):
    g = json.load(open(os.path.join(scene, 'grid.json')))
    shape = (g['rows'], g['cols'])
    h = np.fromfile(os.path.join(scene, 'height.f32'), np.float32).reshape(shape)
    gc = np.fromfile(os.path.join(scene, 'gc.u8'), np.uint8).reshape(shape)
    # 1 m data: cell centres at integer site X, Y; row 0 is the north edge
    return h, gc, g['E0'] - 834315.0, g['N1'] - 815195.0


def inside(poly, X, Y):
    """even-odd test of points (X, Y arrays) against a polygon of [X, Y] corners"""
    hit = np.zeros(X.shape, bool)
    for (xa, ya), (xb, yb) in zip(poly, poly[1:] + poly[:1]):
        cross = (ya > Y) != (yb > Y)
        xs = xa + (Y - ya) * (xb - xa) / np.where(yb == ya, 1e-9, yb - ya)
        hit ^= cross & (X < xs)
    return hit


def near_line(line, X, Y, r):
    """points within r of a polyline"""
    hit = np.zeros(X.shape, bool)
    for (xa, ya), (xb, yb) in zip(line, line[1:]):
        dx, dy = xb - xa, yb - ya
        t = np.clip(((X - xa) * dx + (Y - ya) * dy) / (dx * dx + dy * dy), 0, 1)
        hit |= (X - xa - t * dx) ** 2 + (Y - ya - t * dy) ** 2 <= r * r
    return hit


def bounds(zones):
    pts = [p for a in zones['areas'] for p in a['poly']] + [p for l in zones['paths'] for p in l['line']]
    pad = MARGIN + max([l['half_width'] for l in zones['paths']] + [0])
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return min(xs) - pad, max(xs) + pad, min(ys) - pad, max(ys) + pad


def sample(arr, X0, Y1, X, Y):
    """nearest 1 m cell of a site grid for points (X, Y)"""
    c = np.clip(np.rint(X - X0).astype(int), 0, arr.shape[1] - 1)
    r = np.clip(np.rint(Y1 - Y).astype(int), 0, arr.shape[0] - 1)
    return arr[r, c]


def slope_deg(h):
    gy, gx = np.gradient(h.astype(np.float64))
    return np.degrees(np.arctan(np.hypot(gx, gy)))


def tram_mask(tram, h, X0, Y1, X, Y):
    pts = np.array(tram['points'])  # glb space (X, y, -Y)
    line = [(p[0], -p[2]) for p in pts]
    on = near_line(line, X, Y, TRAM_CLEAR)
    # only where the track is at ground level: a bridge or cutting leaves the ground under or over it alone
    ground = sample(h, X0, Y1, pts[:, 0], -pts[:, 2])
    level = np.abs(pts[:, 1] - ground) < 2.0
    if level.all(): return on
    kept = [line[i] for i in range(len(line)) if level[i]]
    return on & near_line(kept, X, Y, TRAM_CLEAR + 1.0) if kept else on & False


def trunk_mask(trees, X, Y, box):
    m = np.zeros(X.shape, bool)
    x0, x1, y0, y1 = box
    for t in trees:
        tx, ty = t['site']
        if not (x0 <= tx <= x1 and y0 <= ty <= y1): continue
        m |= (X - tx) ** 2 + (Y - ty) ** 2 <= TRUNK * TRUNK
    return m


def flood(ok, start):
    """cells of ok joined (4-way) to start"""
    seen = np.zeros_like(ok)
    if not ok[start]: return seen
    q = deque([start]); seen[start] = True
    R, C = ok.shape
    while q:
        r, c = q.popleft()
        for rr, cc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= rr < R and 0 <= cc < C and ok[rr, cc] and not seen[rr, cc]:
                seen[rr, cc] = True; q.append((rr, cc))
    return seen


def cell_of(x0, y1, X, Y):
    return int(round((y1 - Y) / STEP)), int(round((X - x0) / STEP))


def build(scene, walk_dir):
    h, gc, X0, Y1 = load(scene)
    zones = json.load(open(os.path.join(walk_dir, 'zones.json')))
    spots = json.load(open(os.path.join(walk_dir, 'spots.json')))
    tram = json.load(open(os.path.join(scene, 'tram.json')))
    trees = json.load(open(os.path.join(scene, 'params_trees.json')))['trees']
    streets = json.load(open(os.path.join(walk_dir, 'streets.json')))
    stations = json.load(open(os.path.join(walk_dir, '../tram.json')))
    decks = []
    park = json.load(open(os.path.join(walk_dir,'park.json')))
    for street in streets + park['paths']:
        line = [p[:2] for p in street['line']]
        decks.append(dict(line=line, half_width=street['width']/2-.25))
        for key, end, neighbour in [('stationStart',0,1), ('stationEnd',-1,-2)]:
            if key not in street: continue
            stop = next(st for st in stations if st['id']==street[key])
            face = [round(b-a, 3) for a,b in zip(line[end],line[neighbour])]
            spots['spots'].append(dict(id=stop['access'],zh=stop['zh']+'站',en=stop['en']+' station',at=line[end],face=face))
    x0, x1, y0, y1 = bounds(dict(areas=zones['areas'], paths=zones['paths']+decks))
    cols, rows = int((x1 - x0) / STEP) + 1, int((y1 - y0) / STEP) + 1
    X, Y = np.meshgrid(x0 + np.arange(cols) * STEP, y1 - np.arange(rows) * STEP)
    zone = np.zeros(X.shape, bool)
    for a in zones['areas']: zone |= inside(a['poly'], X, Y)
    for p in zones['paths']: zone |= near_line(p['line'], X, Y, p['half_width'])
    cls = sample(gc, X0, Y1, X, Y)
    slope = sample(slope_deg(h), X0, Y1, X, Y)
    slope_ok = slope <= MAX_SLOPE
    for p in zones['paths']:  # a path with steps may be steeper than open ground, along its own width only
        if 'max_slope' in p: slope_ok |= near_line(p['line'], X, Y, p['half_width']) & (slope <= p['max_slope'])
    ok = zone & slope_ok & (cls != 7) & (cls != 6)
    ok &= ~tram_mask(tram, h, X0, Y1, X, Y)
    # A built deck has its own surface, including the crossing above the railway.
    deck_cells = np.zeros_like(ok)
    for deck in decks:
        deck_cells |= near_line(deck['line'], X, Y, deck['half_width'])
    # Keep the fenced edge of the elevated path separate from the ground below it.
    gate = next(s['at'] for s in spots['spots'] if s['id']=='back_gate')
    fenced = next(street for street in streets if street['name']=='Tramway Path')
    railing = near_line([p[:2] for p in fenced['line']], X, Y, fenced['width']/2+.6)
    ok &= ~railing | (np.hypot(X-gate[0],Y-gate[1]) < 2.8)
    house, play = park['house'], park['play']
    # Only the central aisle crosses the planted bays. Keep the player on
    # the elevated boardwalk above the aviary valley.
    ok &= ~((abs(X-house['x'])<=house['width']/2+.5)&(abs(Y-house['y'])<=house['depth']/2+.5))
    ok &= ~inside(park['lake']['shore'], X,Y)
    for path in park['paths']:
        if path['name']=='Lakeside': continue
        line = [p[:2] for p in path['line']]
        if path['name']=='Valley entrance': line=line[1:]
        # Keep the level apron open at the garden end of the fenced flight.
        if path.get('groundExit'): line=line[:-1]
        ok &= ~near_line(line,X,Y,path['width']/2+1)
    ok &= ~((X>=play['x']) & (X<=play['x']+15) & (Y>play['y']-5) &
            (Y<play['y']+(play['levels']-1)*play['spacing']+5))
    radii = landings.plan(streets+park['paths'])
    for (x,y,_), radius in radii.items():
        deck_cells |= (X-x)**2+(Y-y)**2 <= (radius-.35)**2
    ok |= deck_cells
    for k in range(play['levels']):
        row = play['y']+play['spacing']*k
        ok &= ~((X>=play['x']+1.5) & (X<play['x']+2) & (abs(Y-row)<5))
        ok |= (X>=play['x']+2) & (X<=play['x']+14) & (abs(Y-row)<3.9)
        ok |= (X>=play['x']) & (X<=play['x']+2) & (Y>=row) & (Y<=row+1)
        ok &= ~((X>play['x']+4) & (X<play['x']+13) & (abs(Y-row)<2.6))
    ok &= ~trunk_mask(trees, X, Y, (x0, x1, y0, y1))
    walk = np.zeros_like(ok)
    for s in spots['spots']:
        rc = cell_of(x0, y1, *s['at'])
        if not walk[rc]: walk |= flood(ok, rc)
    return walk, {'x0': x0, 'y1': y1, 'step': STEP, 'cols': cols, 'rows': rows,
                  'landingRadii': {','.join(map(str,p)): r for p,r in radii.items()}}, spots


def pack(walk):
    return np.packbits(walk.reshape(-1), bitorder='little').tobytes()


def main():
    scene, walk_dir = sys.argv[1], sys.argv[2]
    walk, grid, spots = build(scene, walk_dir)
    with open(os.path.join(walk_dir, 'grid.bits.gz'), 'wb') as f:
        f.write(gzip.compress(pack(walk), compresslevel=9, mtime=0))
    out = {'note': 'made by tools/scene/walk_grid.py; site metres, rows from y1 down, least significant bit first',
           **grid, 'start': spots['start'], 'spots': spots['spots']}
    with open(os.path.join(walk_dir, 'grid.json'), 'w') as f:
        json.dump(out, f, ensure_ascii=False, indent=1); f.write('\n')
    lost = [s['id'] for s in spots['spots'] if not walk[cell_of(grid['x0'], grid['y1'], *s['at'])]]
    print('walk grid', grid['cols'], 'x', grid['rows'], 'cells', int(walk.sum()), f'({walk.sum() * STEP * STEP / 1e4:.2f} ha)',
          'spots off the grid:', lost or 'none')


if __name__ == '__main__':
    main()
