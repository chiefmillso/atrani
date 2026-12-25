"""Turn open map data into the compact world file the app loads.

Inputs (in --data): Overture GeoJSON extracts (see fetch_overture.py) and the
Copernicus GLO-30 tile covering N40 E014 as cop.tif.
Output: public/data/world.json + public/data/terrain.bin

Local frame: x = metres east, y = metres north of the origin; z = metres up.
Elevations marked ANCHOR are estimates, not survey data.
"""
import argparse, json, math, hashlib, random
import numpy as np, tifffile, shapely
from shapely.geometry import shape, Point, Polygon, LineString, MultiPolygon, box
from shapely.ops import unary_union, split, substring, nearest_points
from shapely.affinity import rotate
from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.ndimage import map_coordinates, distance_transform_edt, gaussian_filter

ap = argparse.ArgumentParser()
ap.add_argument('--data', required=True); ap.add_argument('--out', default='public/data')
A = ap.parse_args()
LON0, LAT0 = 14.60885, 40.63590
KX, KY = 111320 * math.cos(math.radians(LAT0)), 111050.0
def xy(lon, lat): return ((np.asarray(lon) - LON0) * KX, (np.asarray(lat) - LAT0) * KY)
def tr(g): return shapely.transform(g, lambda c: np.column_stack(xy(c[:, 0], c[:, 1])))
def load(n):
    for f in json.load(open(f'{A.data}/{n}.geojson'))['features']:
        yield tr(shape(f['geometry'])), f['properties']
name = lambda p: (p.get('names') or {}).get('primary') or ''

# ---------- base elevation ----------
dem = tifffile.imread(f'{A.data}/cop.tif').astype(float)
def dsm(x, y, order=1):
    lon, lat = LON0 + np.asarray(x) / KX, LAT0 + np.asarray(y) / KY
    return map_coordinates(dem, [(41 - lat) * 3600 , (lon - 14) * 3600], order=order, mode='nearest')

region = box(*xy(14.594, 40.627), *xy(14.625, 40.645))
ocean = unary_union([g.intersection(region) for g, p in load('water') if p.get('subtype') == 'ocean'])
beaches = [g for g, p in load('land') if p.get('class') == 'beach' and g.intersects(box(-250, -250, 350, 250))]
core = box(-330, -240, 330, 390)

# ---------- streets ----------
WID = dict(primary=6.6, secondary=5.5, tertiary=5.6, residential=4.4, service=4, steps=1.9, footway=2.2, path=1.4)
segs = []
for g, p in load('segment'):
    if p.get('subtype') != 'road' or g.geom_type != 'LineString' or not g.intersects(core): continue
    cuts = {0.0, 1.0}
    cov = []
    for f in p.get('road_flags') or []:
        b = f.get('between') or [0, 1]
        if set(f['values']) & {'is_tunnel', 'is_covered'}: cov.append(b); cuts |= {b[0], b[1]}
    bridge = any('is_bridge' in f['values'] for f in p.get('road_flags') or [])
    lv = max([l['value'] for l in p.get('level_rules') or []] or [0])
    cuts = sorted(cuts)
    cls = p.get('class')
    for a, b in zip(cuts, cuts[1:]):
        if b - a < 1e-4: continue
        s = substring(g, a, b, normalized=True)
        if s.length < .3: continue
        segs.append(dict(g=s, cls=cls, name=name(p), cov=any(c[0] <= (a + b) / 2 <= c[1] for c in cov), bridge=bridge, lv=lv,
                         w=WID.get(cls, 2)))
for s in segs:   # densify
    s['pts'] = np.array(shapely.segmentize(s['g'], 4).coords)
highway = [s for s in segs if s['cls'] == 'primary']

# node graph
nid = {}
def node(c):
    k = (round(c[0], 1), round(c[1], 1)); return nid.setdefault(k, len(nid))
for s in segs: s['n'] = [node(c) for c in s['pts']]
N = len(nid); P = np.array(list(nid)); base = dsm(P[:, 0], P[:, 1])
# ANCHOR heights (lon, lat, z)
ANCH = [(14.60883, 40.63592, 4.6), (14.60908, 40.63596, 4.7), (14.60876, 40.63600, 4.6), (14.60877, 40.63582, 4.0),
        (14.60865, 40.63648, 8.5), (14.60820, 40.63668, 12.0), (14.60765, 40.63705, 20.0), (14.60742, 40.63735, 27.0),
        (14.60848, 40.63545, 3.2), (14.60875, 40.63560, 2.9), (14.60845, 40.63480, 5.0), (14.60775, 40.63440, 9.5),
        (14.60822, 40.63495, 11.0), (14.60848, 40.63555, 11.2), (14.60900, 40.63580, 11.6), (14.60950, 40.63586, 12.2),
        (14.60995, 40.63568, 13.4), (14.61028, 40.63590, 14.8), (14.61022, 40.63650, 18.5), (14.60983, 40.63612, 21.5),
        (14.61010, 40.63611, 21.5), (14.60720, 40.63432, 12.0)]
R, C, V, Bv = [], [], [], []; eq = 0
def add(items, b, w):
    global eq
    for j, v in items: R.append(eq); C.append(j); V.append(v * w)
    Bv.append(b * w); eq += 1
inner = box(-190, -190, 190, 210)
for i in range(N):
    add([(i, 1)], base[i] - (4 if inner.contains(Point(P[i])) else 0), .05 if inner.contains(Point(P[i])) else .3)
for s in segs:
    for a, b in zip(s['n'], s['n'][1:]):
        if a == b: continue
        L = max(.5, np.hypot(*(P[a] - P[b])))
        add([(a, 1), (b, -1)], 0, (1.2 if s['cls'] == 'steps' else 9 if s['cls'] in ('footway', 'path') else 14) / L)
for lo, la, z in ANCH:
    q = np.array(xy(lo, la)); d = np.hypot(*(P - q).T)
    hw = {n for s in highway for n in s['n']}
    is_hw = z in (11.0, 11.2, 11.6, 12.2, 13.4, 14.8, 18.5, 12.0) and la != 40.63668
    cand = [i for i in np.argsort(d)[:60] if (i in hw) == is_hw]
    if cand and d[cand[0]] < 14: add([(cand[0], 1)], z, 12)
z = sparse.linalg.lsqr(sparse.csr_matrix((V, (R, C)), (eq, N)), np.array(Bv), iter_lim=8000)[0]
z = np.maximum(z, 1.6)
for s in segs: s['z'] = z[s['n']]
print('streets', len(segs), 'steepest', sorted([(round(float(np.max(np.abs(np.diff(s['z'])) / np.maximum(.4, np.hypot(*np.diff(s['pts'], axis=0).T)))), 2), s['cls'], s['name']) for s in segs if len(s['pts']) > 1 and inner.intersects(s['g'])], reverse=True)[:8])

piazza = [g for g, p in load('land_use') if name(p) == 'Piazza Umberto Primo'][0]
open_streets = [s for s in segs if not s['bridge'] and not (s['cls'] == 'primary' and s['cov'])]

# ---------- terrain grids ----------
def grid(x0, y0, x1, y1, st):
    xs = np.arange(x0, x1 + .01, st); ys = np.arange(y0, y1 + .01, st); X, Y = np.meshgrid(xs, ys); return X, Y
def seafloor(X, Y, st):
    sea = shapely.contains_xy(ocean, X, Y)
    return sea, distance_transform_edt(sea) * st, distance_transform_edt(~sea) * st
ST = 2.0
X, Y = grid(-330, -240, 330, 390, ST); H = dsm(X, Y, 3)
sea, ds, dl = seafloor(X, Y, ST)
rng = np.random.default_rng(4)
def fbm(X, Y, s, o=4):
    out = 0
    for k in range(o):
        n = rng.standard_normal((260, 260)); n = gaussian_filter(n, 1.0, mode='wrap'); n /= n.std()
        f = 2 ** k / s
        out = out + map_coordinates(n, [(Y * f) % 260, (X * f) % 260], order=1, mode='wrap') / 2 ** k
    return out
near = np.minimum(1, dl / 22)
H = np.maximum(H, .4 + dl * .25) if True else H
fix = np.full(H.shape, np.nan)
allg = shapely.STRtree([LineString(s['pts']) for s in open_streets])
pts = shapely.points(X, Y)
best = np.full(H.shape, 1e9)
for s in open_streets:
    L = LineString(s['pts']); m = shapely.dwithin(pts, L, s['w'] / 2 + 1.1)
    ii = np.argwhere(m); cum = np.r_[0, np.cumsum(np.hypot(*np.diff(s['pts'], axis=0).T))]
    for r, c in ii:
        d = L.distance(pts[r, c])
        if d < best[r, c]:
            best[r, c] = d; fix[r, c] = np.interp(L.project(pts[r, c]), cum, s['z']) - .18
pz = shapely.contains_xy(piazza.buffer(1.5), X, Y); fix[pz] = 4.5
beach = unary_union([b.buffer(1) for b in beaches])
bm = shapely.contains_xy(beach, X, Y) & ~sea; fix[bm & np.isnan(fix)] = np.minimum(2.6, .15 + dl[bm & np.isnan(fix)] * .085)
coll = [g for g, p in load('building') if name(p).startswith('Collegiata')][0]
cm = shapely.contains_xy(coll.buffer(.5), X, Y); fix[cm] = 21.2
shore = (~sea) & (dl <= ST * 1.01) & np.isnan(fix); fix[shore] = .5
# relax the correction field: exact at fixed cells, decaying to 0 over ~22 m
ny, nx = H.shape; idx = np.arange(ny * nx).reshape(ny, nx); fx = ~np.isnan(fix)
k = (ST / 22) ** 2
rows, cols, vals = [], [], []; b = np.zeros(ny * nx); cnt = np.zeros(ny * nx)
for (a, bb) in ((idx[:, :-1], idx[:, 1:]), (idx[:-1], idx[1:])):
    for p, q in ((a.ravel(), bb.ravel()), (bb.ravel(), a.ravel())):
        fr = ~fx.ravel()[p]; rows.append(p[fr]); cols.append(q[fr]); vals.append(-np.ones(fr.sum())); np.add.at(cnt, p[fr], 1)
diag = np.where(fx.ravel(), 1, cnt + k); b[fx.ravel()] = (fix - H)[fx]
rows.append(np.arange(ny * nx)); cols.append(np.arange(ny * nx)); vals.append(diag)
D = spsolve(sparse.csc_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols)))), b).reshape(ny, nx)
T = H + D
gy, gx = np.gradient(T, ST); steep = np.clip((np.hypot(gx, gy) - .45) / .8, 0, 1)
free = np.clip(np.where(fx, 0, distance_transform_edt(~fx) * ST) / 14, 0, 1)
T += free * steep * near * (fbm(X, Y, 26) * 2.0 + np.abs(fbm(X, Y, 9, 3)) * .9)
T[~sea] = np.maximum(T[~sea], .25)
T[sea] = -np.minimum(.25 + ds[sea] * .11, 24)
print('terrain core', T.shape, T.min(), T.max())

X2, Y2 = grid(-1200, -960, 1360, 960, 10.0); s2, ds2, dl2 = seafloor(X2, Y2, 10.0)
T2 = np.maximum(dsm(X2, Y2, 3), 1.2); st2 = np.clip((np.hypot(*np.gradient(T2, 10)) - .4), 0, 1)
T2 += st2 * fbm(X2, Y2, 70) * 5 * np.minimum(1, dl2 / 50); T2 = np.maximum(T2, 1.2); T2[s2] = -np.minimum(1.5 + ds2[s2] * .11, 40)
X3, Y3 = grid(-8000, -5000, 10000, 8000, 60.0); T3 = dsm(X3, Y3, 1); T3 = np.where(T3 < .6, -30, T3)
bio = b''
def blob(M, X, Y, st):
    global bio
    q = np.clip(np.round(M * 20), -32768, 32767).astype('<i2'); o = len(bio); bio += q.tobytes()
    return dict(offset=o, nx=M.shape[1], ny=M.shape[0], x0=float(X[0, 0]), y0=float(Y[0, 0]), step=st, scale=.05)
terr = dict(core=blob(T, X, Y, ST), mid=blob(T2, X2, Y2, 10.0), far=blob(T3, X3, Y3, 60.0))
def ground(x, y):
    x, y = np.atleast_1d(x), np.atleast_1d(y)
    return map_coordinates(T, [(y + 240) / ST, (x + 330) / ST], order=1, mode='nearest')
def ground2(x, y): return map_coordinates(T2, [(np.atleast_1d(y) + 960) / 10, (np.atleast_1d(x) + 1200) / 10], order=1, mode='nearest')

# ---------- buildings ----------
SPECIAL = {'Collegiata di Santa Maria Maddalena': 'collegiata', 'San Salvatore de Birecto': 'birecto', 'Torre dello Ziro': 'ziro',
           'Santuario di Santa Maria del Bando': 'bando', 'Luna Rossa': 'skip', 'Duomo di Amalfi': 'duomo'}
passages = [s for s in segs if s['cov']]
opens = unary_union([LineString(s['pts']).buffer(s['w'] / 2 - .15, cap_style='flat') for s in segs if not s['cov'] and not s['bridge']])
roadclear = unary_union([LineString(s['pts']).buffer(3.6, cap_style='flat') for s in highway if not s['cov']])
def polys(g): return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 5]
def cells(p, rnd, lim):
    if p.area < lim: return [p]
    c = np.array(p.minimum_rotated_rectangle.exterior.coords); e = np.diff(c, axis=0); l = np.hypot(*e.T); i = int(np.argmax(l[:2]))
    m = np.array(p.minimum_rotated_rectangle.centroid.coords[0]) + e[i] * rnd.uniform(-.12, .12); n = np.array([-e[i][1], e[i][0]]) / l[i] * 200
    return [q for h in split(p, LineString([m - n, m + n])).geoms for r in polys(h) for q in cells(r, rnd, lim)]
ring = lambda r: [[round(a, 2), round(b, 2)] for a, b in list(shapely.geometry.polygon.orient(Polygon(r)).exterior.coords)[:-1]]
def rings(p): return [ring(p.exterior)] + [ring(h)[::-1] for h in p.interiors if Polygon(h).area > 1]
out, special, walls = [], {}, []
for g, p in load('building'):
    if not g.intersects(region): continue
    kind = SPECIAL.get(name(p)); c = g.centroid; incore = core.contains(c)
    if kind == 'skip': continue
    if kind:
        zz = (ground if incore else ground2)(c.x, c.y)[0]
        special[kind] = dict(ring=ring(polys(g)[0].exterior), z=round(float(zz), 2), c=[round(c.x, 2), round(c.y, 2)])
        continue
    rnd = random.Random(int(hashlib.md5(p['id'].encode()).hexdigest()[:8], 16)); town = box(-150, -130, 100, 185).contains(c)
    for q in polys(g):
        q = q.simplify(.15)
        if incore:
            q = q.difference(opens).difference(roadclear)
            q = unary_union([r.buffer(-.25).buffer(.25, join_style='mitre') for r in polys(q)])
        for r in polys(q):
            for cell in cells(r, rnd, 190 if town else 420):
                if cell.area < 7: continue
                cx = np.array(cell.exterior.coords); gz = (ground if incore else ground2)(cx[:, 0], cx[:, 1]); lo, hi = float(gz.min()), float(gz.max())
                cc = cell.centroid
                if town: fl = rnd.choice([2, 2, 3, 3, 3, 4]) if cell.area > 45 else rnd.choice([1, 2, 2, 3])
                else: fl = rnd.choice([1, 2, 2, 3]) if cell.area < 260 else 3
                if box(-45, -30, 62, 45).contains(cc) and cell.area > 40: fl = max(fl, 4 if rnd.random() < .5 else 3)
                top = lo + 3.15 * fl if hi - lo < 3 else max(lo + 3.15 * fl, hi + 3.15 * rnd.choice([1, 1, 2]))
                top = min(top, lo + 24) + rnd.uniform(-.3, .5)
                # stay clear beneath: highway-side buildings rise above the road
                rec = dict(z0=round(lo - 1.2, 2), g=round(lo, 2), top=round(top, 2), s=rnd.randrange(1 << 16), t=int(town), c=int(incore))
                cut = []
                if incore:
                    for s in passages:
                        L = LineString(s['pts'])
                        if L.intersects(cell):
                            cum = np.r_[0, np.cumsum(np.hypot(*np.diff(s['pts'], axis=0).T))]; I = L.intersection(cell)
                            zs = [np.interp(L.project(Point(a)), cum, s['z']) for part in getattr(I, 'geoms', [I]) for a in part.coords]
                            h = 5.0 if s['cls'] in ('primary',) else 3.4 if s['w'] > 4 else 2.75
                            cut.append((L.buffer(s['w'] / 2 - (.0 if s['w'] > 4 else .2), cap_style='square'), min(zs), max(zs) + h))
                if cut:
                    zc = max(k for _, _, k in cut); low = cell
                    for bf, _, _ in cut: low = low.difference(bf)
                    rec['zc'] = round(zc, 2); rec['top'] = round(max(rec['top'], zc + 3.0), 2)
                    rec['low'] = [rings(r2) for r2 in polys(low)]
                rec['r'] = rings(cell); out.append(rec)
                if town: walls.append((cell, rec))
print('building cells', len(out), 'with passages', sum('zc' in o for o in out), 'special', list(special))

# ---------- lamps ----------
tree = shapely.STRtree([w[0].exterior for w in walls]); lamps = []
def far_enough(x, y, z, d): return all((x - l[0]) ** 2 + (y - l[1]) ** 2 + (z - l[2]) ** 2 > d * d for l in lamps)
for s in sorted(segs, key=lambda s: -s['w']):
    if not box(-190, -200, 190, 230).intersects(s['g']): continue
    L = LineString(s['pts']); cum = np.r_[0, np.cumsum(np.hypot(*np.diff(s['pts'], axis=0).T))]
    gap = 22 if s['cls'] in ('primary', 'tertiary') else 14
    for t in np.arange(gap * .3, L.length, 2.5):
        p = L.interpolate(t); zz = float(np.interp(t, cum, s['z']))
        if not far_enough(p.x, p.y, zz + 3, gap): continue
        q = L.interpolate(min(t + .5, L.length)); o = L.interpolate(max(0, t - .5)); d = np.array([q.x - o.x, q.y - o.y]); d /= np.hypot(*d) + 1e-9; nrm = np.array([-d[1], d[0]])
        if s['cov']:
            lamps.append([p.x, p.y, zz + (4.6 if s['cls'] == 'primary' else 2.45), 0, 0, 2]); continue
        if s['cls'] in ('primary', 'tertiary') or s['bridge']:
            e = np.array([p.x, p.y]) + nrm * -(s['w'] / 2 + .35); lamps.append([*e, zz + 6.0, *nrm, 1]); continue
        i = tree.nearest(p); w = nearest_points(walls[i][0].exterior, p)[0]; dv = np.array([p.x - w.x, p.y - w.y]); dd = np.hypot(*dv)
        if dd < .3 or dd > 5: 
            if s['w'] > 2: 
                e = np.array([p.x, p.y]) + nrm * s['w'] / 2; lamps.append([*e, zz + 3.6, *(-nrm), 3])
            continue
        dv /= dd; h = min(zz + 3.7, walls[i][1]['top'] - .4)
        lamps.append([w.x + dv[0] * .75, w.y + dv[1] * .75, max(h, zz + 2.6), *dv, 0])
for x, y in np.array([(6, 13), (24, 16), (12, -2), (28, 2), (2, 4)]):   # piazza
    i = tree.nearest(Point(x, y)); w = nearest_points(walls[i][0].exterior, Point(x, y))[0]; dv = np.array([x - w.x, y - w.y]); dv /= np.hypot(*dv) + 1e-6
    if not any(piazza.contains(Point(w.x + dv[0] * k, w.y + dv[1] * k)) for k in (.75, 1.5)): continue
    lamps.append([w.x + dv[0] * .75, w.y + dv[1] * .75, 9.0, *dv, 0])
lamps = [[round(float(v), 2) for v in l] for l in lamps]
print('lamps', len(lamps))

# ---------- greenery, water structures ----------
def inside(g, step, rnd, j=.45):
    x0, y0, x1, y1 = g.bounds
    for a in np.arange(x0, x1, step):
        for bb in np.arange(y0, y1, step):
            q = (a + rnd.uniform(-j, j) * step, bb + rnd.uniform(-j, j) * step)
            if g.contains(Point(q)): yield q
rnd = random.Random(7); lemons = []
for g, p in load('land_use'):
    if p.get('class') in ('orchard', 'garden', 'vineyard') and g.intersects(core):
        lemons += [[round(a, 1), round(b_, 1)] for a, b_ in inside(g.intersection(core), 4.2, rnd)]
occupied = unary_union([Polygon(o['r'][0]).buffer(1.2) for o in out if o['c']] + [LineString(s['pts']).buffer(s['w'] / 2 + .8) for s in segs] + [piazza, beach, coll.buffer(3)])
shapely.prepare(occupied); lemons = [l for l in lemons if not occupied.contains(Point(l))]
shapely.prepare(ocean); bush = []
for a, b_ in inside(core, 5.2, rnd, .5):
    if occupied.contains(Point(a, b_)) or ocean.contains(Point(a, b_)): continue
    e = 2; sl = math.hypot(*(ground(a + e, b_) - ground(a - e, b_)), *(ground(a, b_ + e) - ground(a, b_ - e))) / 4
    if ground(a, b_)[0] < 5 or sl > 1.9 or rnd.random() < sl * .33: continue
    bush.append([round(a, 1), round(b_, 1)])
breakw = [ring(polys(g)[0].exterior) for g, p in load('infrastructure') if p.get('class') == 'breakwater' and g.geom_type == 'Polygon' and g.intersects(region)]
print('lemons', len(lemons), 'bush', len(bush), 'breakwaters', len(breakw))

S = [dict(p=[[round(float(a), 2), round(float(b_), 2), round(float(c), 2)] for (a, b_), c in zip(s['pts'], s['z'])], w=s['w'], k=s['cls'], n=s['name'],
          cov=int(s['cov']), br=int(s['bridge'])) for s in segs]
W = dict(origin=[LON0, LAT0], terrain=terr, buildings=out, special=special, streets=S, lamps=lamps, lemons=lemons, bush=bush, breakwaters=breakw,
         piazza=ring(piazza.exterior), beach=[ring(b.exterior) for b in beaches])
json.dump(W, open(f'{A.out}/world.json', 'w'), separators=(',', ':')); open(f'{A.out}/terrain.bin', 'wb').write(bio)
