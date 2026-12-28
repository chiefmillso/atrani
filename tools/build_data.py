"""Turn open map data into the compact world file the app loads.

Inputs (in --data): Overture GeoJSON extracts (see fetch_overture.py) and the
Copernicus GLO-30 tile covering N40 E014 as cop.tif.
Output: public/data/world.json + public/data/terrain.dat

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
# the pavement beside the sea road is drawn as part of the deck, not as a separate lane at ground level
bridge_line = unary_union([s['g'] for s in segs if s['bridge']])
segs = [s for s in segs if s['bridge'] or s['cls'] == 'primary' or not (s['cls'] == 'path' and s['g'].distance(bridge_line) < 3) and not (s['cls'] == 'footway' and s['g'].length > 9 and s['g'].intersection(bridge_line.buffer(5.6)).length > .75 * s['g'].length)]
for s in segs:   # densify
    s['pts'] = np.array(shapely.segmentize(s['g'], 4).coords)
highway = [s for s in segs if s['cls'] == 'primary']

# node graph
nid = {}
def node(c):
    k = (round(c[0], 1), round(c[1], 1)); return nid.setdefault(k, len(nid))
for s in segs: s['n'] = [node(c) for c in s['pts']]
# The elevation model is a surface model: in town it includes the houses, and it smears the cliff behind them into the back rows. Measured against
# street photographs from the belvedere the upper houses stand about half as far above the valley street as it says, with the rock face rising straight behind.
_bt = [g for g, p in load('building') if g.intersects(box(-190, -40, 118, 262)) and dsm(np.array([g.centroid.x]), np.array([g.centroid.y]))[0] < 100]
_cl = unary_union([g.buffer(9) for g in _bt]); _cl = max(getattr(_cl, 'geoms', [_cl]), key=lambda g: g.area).buffer(-7); shapely.prepare(_cl); print('town cluster', _cl.bounds, round(_cl.area))
VAL = np.array([(60, 12, 4.6), (10, 14, 4.6), (-12, 46, 7), (-65, 93, 14), (-101, 128, 20), (-121, 161, 27), (-143, 209, 29), (-150, 260, 34)], float); _vl = LineString(VAL[:, :2]); _vc = np.r_[0, np.cumsum(np.hypot(*np.diff(VAL[:, :2], axis=0).T))]
# The valley behind the town. GLO-30 fills the narrow gorge to 80-120 m, so it ended in a wall at the last houses; SRTM resolves the floor, climbing steadily from the lane's end
# between two cliff faces, and Sentinel-2 images show fields and terraces all the way up it.
GORGE = np.array([(-143, 209, 28), (-138, 240, 42), (-148, 270, 56), (-153, 303, 69), (-160, 337, 80), (-160, 370, 88), (-152, 407, 94), (-152, 450, 100), (-155, 490, 105), (-157, 540, 110), (-165, 593, 114), (-185, 640, 119.5)], float)
_gl = LineString(GORGE[:, :2]); _gc = np.r_[0, np.cumsum(np.hypot(*np.diff(GORGE[:, :2], axis=0).T))]
def gorge(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float); p = shapely.points(x, y); t = shapely.line_locate_point(_gl, p); d = shapely.distance(_gl, p); east = x > np.interp(t, _gc, GORGE[:, 0]); w = np.where(east, 48, 40)
    return np.interp(t, _gc, GORGE[:, 2]) + np.where(east, .5, .28) * np.clip(d - 10, 0, w - 10) + 2.3 * np.maximum(0, d - w) + 12 * np.exp(-((x + 80) ** 2 + (y - 225) ** 2) / 900) + 4 * np.maximum(0, 214 - y)
def settle(x, y, z_):
    p = shapely.points(x, y); w = np.clip(1 - shapely.distance(_cl, p) / 11, 0, 1); w = w * w * (3 - 2 * w)
    zt = np.interp(shapely.line_locate_point(_vl, p), _vc, VAL[:, 2]) + 14 + 10 * np.clip((np.asarray(x, float) - 45) / 30, 0, 1)
    # the Carmine and its steps come down with the houses below them, easing out into the hillside behind
    v = np.clip((52 - shapely.distance(LineString([(-79, 186), (-82, 215)]), p)) / 40, 0, 1); v = 20 * v * v * (3 - 2 * v)
    return np.minimum(z_ - np.maximum(np.maximum(0, z_ - zt) * .5 * w, np.minimum(v, np.maximum(0, z_ - 45))), gorge(x, y))
N = len(nid); P = np.array(list(nid)); base = settle(P[:, 0], P[:, 1], dsm(P[:, 0], P[:, 1]))
# ANCHOR heights (lon, lat, z)
ANCH = [(14.60883, 40.63592, 4.6, 0), (14.60908, 40.63596, 4.7, 0), (14.60876, 40.63600, 4.6, 0), (14.60877, 40.63582, 4.0, 0),
        (14.60865, 40.63648, 8.5, 0), (14.608704, 40.636315, 7.1, 0), (14.60820, 40.63668, 12.0, 0), (14.60765, 40.63705, 20.0, 0), (14.60742, 40.63735, 27.0, 0),
        (14.60848, 40.63545, 3.0, 0), (14.60875, 40.63560, 3.0, 0), (14.60845, 40.63480, 5.0, 0), (14.60775, 40.63440, 9.5, 0),
        (14.60822, 40.63495, 13.0, 1), (14.60848, 40.63555, 13.4, 1), (14.60900, 40.63580, 13.6, 1), (14.60950, 40.63586, 13.9, 1),
        (14.60995, 40.63568, 14.6, 1), (14.61028, 40.63590, 15.6, 1), (14.61022, 40.63650, 18.5, 1), (14.60720, 40.63432, 12.0, 1),
        (14.60983, 40.63612, 27.0, 0), (14.61010, 40.63611, 27.0, 0), (14.61022, 40.63611, 26.0, 0)]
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
for lo, la, z, is_hw in ANCH:
    q = np.array(xy(lo, la)); d = np.hypot(*(P - q).T)
    hw = {n for s in highway for n in s['n']}
    cand = [i for i in np.argsort(d)[:60] if (i in hw) == bool(is_hw)]
    if cand and d[cand[0]] < 14: add([(cand[0], 1)], z, 12)
# the playground square on Via dei Dogi (mapped playground) is level, so the path along its back is held at the height where it leaves the street
PLAYZ = 26.7
for s in segs:
    q_ = np.asarray(s['pts'])
    if s['cls'] == 'footway' and np.hypot(*(q_ - [-108.5, 161]).T).min() < 3 and np.hypot(*(q_ - [-96, 148]).T).min() < 4:
        backpath = q_
        for i in s['n']: add([(i, 1)], PLAYZ, 14)
# the coast road beyond the tunnel towards Amalfi: an even grade round the cape (the elevation model follows the cliff tops there)
for s in highway:
    q_ = np.asarray(s['pts'])
    if not s['cov'] and q_[:, 0].max() < -115 and q_[:, 0].min() > -380 and q_[:, 1].max() < -160:
        c_ = np.r_[0, np.cumsum(np.hypot(*np.diff(q_, axis=0).T))]; c_ = c_ if q_[0, 0] > q_[-1, 0] else c_[-1] - c_
        for i, t in zip(s['n'], c_): add([(i, 1)], float(np.interp(t, [0, 90, 190, c_.max()], [12.5, 14.0, 13.6, 9.5])), 40)
# steps up to the Carmine: a broad flight that levels out along the church front
for q_, h_ in (((-79, 197), 78.3), ((-81, 201), 80.0), ((-82, 209), 82.9), ((-78, 213), 83.1), ((-73, 218), 84.4)):
    i = int(np.argmin(np.hypot(*(P - np.array(q_)).T))); add([(i, 1)], float(settle(np.array([q_[0]]), np.array([q_[1]]), np.array([h_]))[0]), 14)
z = sparse.linalg.lsqr(sparse.csr_matrix((V, (R, C)), (eq, N)), np.array(Bv), iter_lim=8000)[0]
z = np.maximum(z, 1.6)
piazza = [g for g, p in load('land_use') if name(p) == 'Piazza Umberto Primo'][0]
for i in range(N):
    if piazza.buffer(.4).contains(Point(P[i])): z[i] = 4.6
for s in segs: s['z'] = z[s['n']]
# San Salvatore de' Birecto: Via dei Dogi runs under the church (OSM building_passage) with the church stairs beside it.
# Frame: u along the church front from its west corner, d out towards the piazza.
BA, BO = .16, np.array([-11.0, 24.3])
bat = lambda u, d: tuple(BO + u * np.array([math.cos(BA), math.sin(BA)]) + d * np.array([math.sin(BA), -math.cos(BA)]))
stair_zone = Polygon([bat(6.7, 0), bat(6.7, 12.1), bat(10.4, 12.1), bat(10.4, 0)]); church_front = Polygon([bat(0, 0), bat(11, 0), bat(11, -3), bat(0, -3)])
segs = [s for s in segs if not (s['cls'] == 'steps' and LineString(s['pts']).intersection(stair_zone).length > 5)]
tunnel = min((s for s in segs if s['cov'] and s['name'] == 'Via dei Dogi'), key=lambda s: LineString(s['pts']).distance(Point(-7, 29)))
def ramp(s, i, j):
    c = np.r_[0, np.cumsum(np.hypot(*np.diff(s['pts'], axis=0).T))]; z[s['n'][i:j + 1]] = np.interp(c[i:j + 1], [c[i], c[j]], [z[s['n'][i]], z[s['n'][j]]])
ramp(tunnel, 0, len(tunnel['n']) - 1); tunnel['w'] = 4.7
for s in segs:   # level the beach end with the car park so a car can roll straight out
    if s['cls'] == 'tertiary' and not s['bridge'] and np.mean(s['pts'][:, 1]) > -56: z[s['n']] = 3.06
beachway = min((s for s in segs if s['cov'] and s['name'] == 'Via dei Dogi'), key=lambda s: LineString(s['pts']).distance(Point(-6.6, -9))); beachway['w'] = 4.7   # passage under the piazza's south range
for s in segs:
    if s['name'] == 'Via dei Dogi' and s is not beachway and -22 < np.mean(s['pts'][:, 1]) < -13: lower = s
j = int(np.argmin(beachway['pts'][:, 1])); z[beachway['n'][j]] = 3.65; ramp(beachway, 0, len(beachway['n']) - 1); z[lower['n'][int(np.argmin(lower['pts'][:, 1]))]] = 3.06; ramp(lower, 0, len(lower['n']) - 1)
for s in segs:
    if s['name'] == 'Vicolo Montone': q = np.asarray(s['pts']); ramp(s, *sorted((int(np.argmin(np.hypot(*(q - k).T))) for k in ([-26.2, 26.2], [-9.4, 22.4]))))
# Via dei Dogi climbs at an even grade from the passage to the point where the level square in front of the school meets it
TZ = 13.92
dogi = next(s for s in segs if s['name'] == 'Via dei Dogi' and not s['cov'] and min(np.hypot(*(np.asarray(s['pts'])[k] - [-12.29, 46.11])) for k in (0, -1)) < 1.5 and s['g'].length > 40)
_q = np.asarray(dogi['pts']); _s = 1 if _q[0, 1] < _q[-1, 1] else -1; dq = _q[::_s]; dn = dogi['n'][::_s]; DG = LineString(dq); z[dn[-1]] = TZ
dz_ = lambda p: float(np.interp(DG.project(Point(p)), [0, DG.length], [z[dn[0]], TZ])); print('dogi', dq[0].round(1), dq[-1].round(1), 'rise', round(TZ - z[dn[0]], 2), 'over', round(DG.length))
old_ = z.copy()
for n_, p_ in zip(dn, dq): z[n_] = dz_(p_)
for s in segs:
    q = np.asarray(s['pts'])
    if s['name'] == 'Piazzale Europa': z[s['n']] = np.where(np.asarray(s['n']) == dn[-1], TZ, TZ - .02)
    elif s['cls'] == 'footway' and max(DG.distance(Point(p)) for p in q) < 13 and np.mean(z[s['n']]) < 14 and q[:, 1].min() > 55: z[s['n']] = [dz_(p) for p in q]
    elif s['name'] == 'Via dei Dogi' and s is not dogi and dn[-1] in s['n']:   # ease the next stretch uphill into the lower meeting point
        L_ = LineString(q); t0_ = L_.project(Point(dq[-1])); z[s['n']] = [z[n_] if n_ == dn[-1] else z[n_] - (old_[dn[-1]] - TZ) * max(0, 1 - abs(L_.project(Point(p)) - t0_) / 45) for n_, p in zip(s['n'], q)]
for s in segs:   # stairs that start from these streets keep their upper end and meet the new level at the bottom
    if s['cls'] == 'steps':
        q = np.asarray(s['pts']); d_ = z[s['n']] - old_[s['n']]; k = np.flatnonzero(np.abs(d_) > .05); c = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
        if len(k) and len(k) < len(q): z[s['n']] = [z[n_] if i in k else old_[n_] + d_[k[0]] * max(0, 1 - abs(c[i] - c[k[0]]) / 9) for i, n_ in enumerate(s['n'])]
for s in segs: s['z'] = z[s['n']]
# the stair beside the passage mouth lands in the recess between the gable and the house, clear of the carriageway
for s in segs:
    q = np.asarray(s['pts'])
    if s['cls'] == 'steps' and np.hypot(*(q - [-12.3, 46.1]).T).min() < .8 and np.hypot(*(q - [2.6, 50.8]).T).min() < .8:
        L_ = LineString(q); a_, b_ = sorted((L_.project(Point(-8.6, 47.27)), L_.project(Point(2.6, 50.8)))); t_ = np.linspace(a_, b_, 9); hi, lo = float(s['z'].max()), 7.2; up_ = L_.interpolate(a_).x < L_.interpolate(b_).x
        s['pts'] = np.array([L_.interpolate(v).coords[0] for v in t_]); s['z'] = np.linspace(lo, hi, 9) if up_ else np.linspace(hi, lo, 9); s['g'] = LineString(s['pts']); print('passage stair', s['pts'][0].round(1), s['pts'][-1].round(1))
# ---------- the walkway to the Collegiata: broad steps on a masonry wall along the coast road, a landing, a flight up to the churchyard and one down to Largo Maddalena ----------
_hw = np.concatenate([np.asarray(s['pts']) if np.asarray(s['pts'])[0, 0] < np.asarray(s['pts'])[-1, 0] or np.asarray(s['pts'])[0, 1] < np.asarray(s['pts'])[-1, 1] else np.asarray(s['pts'])[::-1] for s in segs if s['cls'] == 'primary' and not s['cov'] and 60 < np.asarray(s['pts'])[:, 0].max() < 135 and np.asarray(s['pts'])[:, 1].max() > -10 and np.asarray(s['pts'])[:, 1].min() < 80])
_hs = [s for s in segs if s['cls'] == 'primary' and not s['cov']]; _ln = shapely.line_merge(unary_union([s['g'] for s in _hs])); _ln = min(getattr(_ln, 'geoms', [_ln]), key=lambda g: g.distance(Point(122.5, 15)))
if _ln.project(Point(118, -11.7)) > _ln.project(Point(122, 30)): _ln = LineString(list(_ln.coords)[::-1])
_hp = np.concatenate([np.asarray(s['pts']) for s in _hs]); _hz = np.concatenate([s['z'] for s in _hs])
def road_z(t): p = _ln.interpolate(t); d = np.hypot(*(_hp - [p.x, p.y]).T); i = np.argsort(d)[:2]; w = 1 / (d[i] + .01); return float((_hz[i] * w).sum() / w.sum())
def beside(t, o): e_ = 1.2 + 5 * max(0, 1 - max(0, t - _ln.project(Point(115.6, -15.1))) / 16); a, b = np.array(_ln.interpolate(t - e_).coords[0]), np.array(_ln.interpolate(t + e_).coords[0]); d = (b - a) / np.hypot(*(b - a)); return np.array(_ln.interpolate(t).coords[0]) + np.array([-d[1], d[0]]) * o
WO, SW, LZ, SQ = 3.85, 4.4, 22.3, 21.0; rt_ = lambda x, y: _ln.project(Point(x, y)); tA, tB, tC, tD, tE, tF = rt_(115.6, -15.1), rt_(122.6, 19.0), rt_(122.4, 26.0), rt_(122.1, 30.0), rt_(119.2, 58.3), rt_(114.4, 81.6)
zA = road_z(tA) + .02; ts_ = np.arange(tA, tB, 1.05); ts_ = np.r_[ts_[:-1], tB]; h_ = np.interp(ts_ - tA, [0, 7.4, tB - tA], [zA, zA + 3, LZ])
mk = lambda cls, pts, z_, w, nm='': dict(name=nm, cls=cls, pts=np.array(pts, float), z=np.array(z_, float), w=w, g=LineString(pts), cov=False, bridge=False, n=[])
mid_ = WO + SW / 2; foot_ = beside(tA, mid_); _r0 = np.array(_ln.interpolate(rt_(111.6, -17.6)).coords[0])
gone = lambda s: (lambda q: s['cls'] in ('steps', 'footway', 'residential') and not s['cov'] and ((s['cls'] == 'steps' and q[:, 0].min() > 105 and q[:, 0].max() < 118 and q[:, 1].min() > -21 and q[:, 1].max() < 32) or (s['cls'] == 'residential' and np.hypot(*(q - [115.9, 30.7]).T).min() < 1.5)))(np.asarray(s['pts']))
print('walkway replaces', [(s['cls'], np.asarray(s['pts'])[0].round()) for s in segs if gone(s)]); segs = [s for s in segs if not gone(s)]
tl2 = np.arange(tD, tF - 1, 2.6); tl2 = np.r_[tl2, tF]; lo2 = np.interp(tl2, [tD, tE, tF - 3.5, tF], [WO + 3.1, WO + 3.1, WO + 1.1, WO - .3]); lane2 = mk('residential', [beside(t, o) if o > .1 else _ln.interpolate(t).coords[0] for t, o in zip(tl2, lo2)], np.interp(tl2, [tD, tE, tF], [SQ, SQ, road_z(tF)]), 6.2, 'Largo Maddalena')
lane2['wl'] = np.full(len(tl2), 3.1); lane2['wr'] = np.clip(lo2 - WO + .0, .4, 3.1)
LX = beside((tB + tC) / 2, WO + SW - .3)
walk_ = [mk('footway', [_r0, (_r0 + foot_) / 2, foot_], [road_z(rt_(111.6, -17.6)), zA, zA], 1.6), mk('steps', [beside(t, mid_) for t in ts_], h_, SW), mk('footway', [beside(t, mid_) for t in np.linspace(tB, tC, 5)], [LZ] * 5, SW),
         mk('steps', [beside(t, mid_) for t in np.linspace(tC, tD, 4)], np.linspace(LZ, SQ, 4), SW), mk('steps', [LX + (np.array([108.7, 22.6]) - LX) * f for f in np.linspace(0, 1, 6)], np.linspace(LZ, 27.0, 6), 4.8), lane2]
segs += walk_; tw_ = np.arange(tA, tF - 4.5, 1.05); zw_ = np.interp(tw_, np.r_[ts_, tC, tD, tE, tF], np.r_[h_, LZ, SQ, SQ, road_z(tF)])
walkway = dict(wall=[[round(float(v), 2) for v in (*beside(t, WO - .1), road_z(t), z_)] for t, z_ in zip(tw_, zw_)], inner=[[round(float(v), 2) for v in (*beside(t, WO + SW), z_)] for t, z_ in zip(ts_, h_)], up=[*LX.round(2).tolist(), 108.7, 22.6], lz=LZ, sq=SQ)
_wl = LineString([p[:2] for p in walkway['wall']]); _in = LineString([p[:2] for p in walkway['inner']])
print('streets', len(segs), 'steepest', sorted([(round(float(np.max(np.abs(np.diff(s['z'])) / np.maximum(.4, np.hypot(*np.diff(s['pts'], axis=0).T)))), 2), s['cls'], s['name']) for s in segs if len(s['pts']) > 1 and inner.intersects(s['g'])], reverse=True)[:8])

park = [g for g, p in load('infrastructure') if p.get('class') == 'parking' and g.geom_type == 'Polygon' and box(-60, -80, 40, 5).contains(g.centroid)]
# Walkway from the coast road down to the car park: mapped on layers 3, 2 and 1, so it crosses above Via dei Dogi rather than landing on it
DECKS = [((-.88, -12.26), 13.4), ((-7.98, -13.66), 9.5), ((-16.05, -14.01), 9.5), ((-17.18, -14.01), 8.8), ((-19.64, -14.04), 8.8), ((-21.53, -17.07), 6.4), ((-21.45, -17.7), 6.4), ((-19.36, -20.94), 3.7)]
for (a, za), (b, zb) in zip(DECKS, DECKS[1:]):
    for s in segs:
        q = np.asarray(s['pts']); e = lambda i, p: np.hypot(*(q[i] - p)) < 1.2
        if s['cls'] in ('steps', 'footway') and ((e(0, a) and e(-1, b)) or (e(0, b) and e(-1, a))):
            c = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; s['z'] = np.interp(c, [0, c[-1]], [za, zb] if e(0, a) else [zb, za]); s['el'] = 1; print('raised walkway', s['cls'], s['z'].round(1).tolist())
# the painted passage: whitewashed vault from the piazza down to the beach, below the belvedere
mermaid = min((s for s in segs if s['cov'] and s['name'] != 'Via dei Dogi' and s['cls'] == 'footway'), key=lambda s: LineString(s['pts']).distance(Point(9.5, -8)))
_q = np.asarray(mermaid['pts']); _c = np.r_[0, np.cumsum(np.hypot(*np.diff(_q, axis=0).T))]; mermaid['z'] = np.interp(_c if _q[0, 1] > _q[-1, 1] else _c[-1] - _c, [0, 9, _c[-1]], [4.6, 3.6, 3.08]); mermaid['w'] = 4.4; print('mermaid', _q.round(1).tolist())
seasteps = min((s for s in segs if s['cls'] == 'steps' and not s['cov']), key=lambda s: LineString(s['pts']).distance(Point(62, 1)) + LineString(s['pts']).distance(Point(71, -16))); seasteps['w'] = 2.8
for _i in range(len(seasteps['pts'])):  # level with the road until its kerb
    _r = min((r for r in segs if r['cls'] == 'primary' and not r['cov']), key=lambda r: LineString(r['pts']).distance(Point(seasteps['pts'][_i]))); _d = LineString(_r['pts']).distance(Point(seasteps['pts'][_i]))
    if _d < 3.2: seasteps['z'][_i] = np.interp(LineString(_r['pts']).project(Point(seasteps['pts'][_i])), np.r_[0, np.cumsum(np.hypot(*np.diff(np.asarray(_r['pts']), axis=0).T))], _r['z']); print('sea steps meet the road', _i, round(float(seasteps['z'][_i]), 2))
tn = max((s for s in segs if s['cls'] == 'primary' and s['cov'] and np.mean(s['pts'][:, 0]) > -130 and np.mean(s['pts'][:, 0]) < -50), key=lambda s: s['g'].length); print('road tunnel', round(tn['g'].length), 'm')
open_streets = [s for s in segs if not s.get('el') and not s['bridge'] and not (s['cls'] == 'primary' and s['cov'])]
# ---------- lanes run wall to wall: at every point, reach out to the houses on either side ----------
_b = unary_union([g for g, p in load('building') if g.intersects(box(-200, -60, 130, 230))]); shapely.prepare(_b)
_pk = [g for g, p in load('infrastructure') if p.get('class') == 'parking' and g.geom_type == 'Polygon' and g.contains(Point(-50, 76))][0]
terrace = _pk.intersection(box(-61.5, 40, -20, 120)).difference(_b.buffer(.05)); terrace = max(getattr(terrace, 'geoms', [terrace]), key=lambda g: g.area)   # the raised square with the playground, above Via dei Dogi
_e = [s for s in open_streets if s['name'] == 'Piazzale Europa']; _d = [s for s in open_streets if s['name'] == 'Via dei Dogi']
terrace = terrace.difference(unary_union([LineString(s['pts']).buffer(s['w'] / 2 + .4) for s in _d])); terrace = max(getattr(terrace, 'geoms', [terrace]), key=lambda g: g.area)
_dl = unary_union([LineString(s['pts']) for s in _d]); _dq = np.array([p for s in _d for p in np.asarray(s['pts']) if 141 < p[1] < 160 and p[0] < -105]); _dq = _dq[np.argsort(_dq[:, 1])]
playsq = Polygon(np.r_[_dq, backpath[np.argsort(backpath[:, 0])]]).buffer(0).union(LineString(backpath).buffer(1.6)).intersection(box(-124, 138, -94, 170)).difference(_dl.buffer(2.7)).difference(_b.buffer(.05)); playsq = max(getattr(playsq, 'geoms', [playsq]), key=lambda g: g.area).buffer(-.3).buffer(.3); print('playground square', round(playsq.area))
for s in _e: s['z'] = np.minimum(s['z'], TZ - .02)
_town = box(-150, 20, 100, 215); strips = []
for s in open_streets:
    if s['cls'] in ('primary', 'secondary', 'tertiary', 'steps') or s['cov'] or not _town.intersects(s['g']) or s['g'].intersection(playsq).length > .5 * s['g'].length: continue
    q0 = np.asarray(s['pts']); c0 = np.r_[0, np.cumsum(np.hypot(*np.diff(q0, axis=0).T))]
    if c0[-1] < 2: continue
    q = np.array(shapely.segmentize(LineString(q0), 1.6).coords); c1 = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; s['z'] = np.interp(c1, c0, s['z']); s['pts'] = q
    wide = s['name'] in ('Via dei Dogi', 'Piazzale Europa'); far = 6.5 if wide else 2.8; hw = s['w'] / 2; W_ = [np.full(len(q), hw), np.full(len(q), hw)]
    low = []; me = LineString(q)   # leave room for stairs and lanes that come up from below
    for o in open_streets:
        if o is s or o['g'].distance(me) > far + 2: continue
        op = np.asarray(o['pts']); oc = np.r_[0, np.cumsum(np.hypot(*np.diff(op, axis=0).T))]
        for t in np.arange(0, oc[-1] + .01, .5):
            p = Point(np.interp(t, oc, op[:, 0]), np.interp(t, oc, op[:, 1]))
            if me.distance(p) < far + 2 and np.interp(t, oc, o['z']) < np.interp(me.project(p), c1, s['z']) - (.15 if o['cls'] == 'steps' else .5): low.append(p)
    stop = unary_union([_b, *([] if s in _e else [terrace]), playsq, piazza, *[p.buffer(1.4) for p in low]])
    for i in range(len(q)):
        t = q[min(i + 1, len(q) - 1)] - q[max(i - 1, 0)]; t = t / (np.hypot(*t) + 1e-9)
        for k, n in enumerate(((-t[1], t[0]), (t[1], -t[0]))):
            if s in _e and terrace.contains(Point(q[i] + np.array(n) * 5)): continue   # the open side is the terrace itself
            ray = LineString([q[i], q[i] + np.array(n) * far]).intersection(stop) if not (s is dogi and 47 < q[i][1] < 72) else LineString([q[i], q[i] + np.array(n) * 9.5]).intersection(stop); W_[k][i] = max(hw * .8, Point(q[i]).distance(ray) + .12) if not ray.is_empty else 4.6 if wide else hw
    for k in (0, 1):   # no single-point spikes, and the strip closes to the plain lane at its ends
        w = W_[k]; m = np.minimum(np.minimum(np.r_[w[1:], w[-1]], np.r_[w[0], w[:-1]]) + 1.2, w); W_[k] = m
    s['wl'], s['wr'] = W_; Ln = q + np.array([[-t[1], t[0]] for t in np.gradient(q, axis=0) / np.hypot(*np.gradient(q, axis=0).T)[:, None]]) * W_[0][:, None]; Rn = q - np.array([[-t[1], t[0]] for t in np.gradient(q, axis=0) / np.hypot(*np.gradient(q, axis=0).T)[:, None]]) * W_[1][:, None]
    strips.append((s, unary_union([Polygon([Ln[i], Ln[i + 1], Rn[i + 1], Rn[i]]).buffer(.01).buffer(0) for i in range(len(q) - 1)])))
# side lanes are mapped to the middle of the street they join: start them at its edge instead of laying them across it
_main = unary_union([g for s, g in strips if s is dogi or (s['name'] == 'Piazzale Europa')]).buffer(-.25)
for s in segs:
    if s['cls'] not in ('steps', 'footway') or not s['g'].intersects(_main) or s['name'] in ('Via dei Dogi', 'Piazzale Europa'): continue
    q = np.asarray(s['pts']); L = LineString(q); out_ = L.difference(_main); out_ = max(getattr(out_, 'geoms', [out_]), key=lambda g: g.length)
    if out_.is_empty or out_.length < 1.5:
        if L.length < 14: s['drop'] = 1
        continue
    if L.length - out_.length < .4: continue
    c = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; a, b = sorted(L.project(Point(out_.coords[i])) for i in (0, -1)); t = np.r_[a, c[(c > a + .3) & (c < b - .3)], b]; h = np.interp(t, c, s['z'])
    on = lambda v: float(np.interp(DG.project(L.interpolate(v)), [0, DG.length], [dogi['z'][0 if _s > 0 else -1], TZ])) if DG.distance(L.interpolate(v)) < 8 else None
    for i, e in ((0, a), (-1, b)):   # the foot sits at street level; the climb is taken up over the next stretch
        if (e > .4 if i == 0 else e < L.length - .4) and on(e) is not None: d_ = h[i] - on(e); h = h - d_ * np.clip(1 - np.abs(t - e) / 9, 0, 1)
    print('trim', s['cls'], q[0].round(0), round(L.length, 1), '->', round(b - a, 1)); s['pts'] = np.array([L.interpolate(v).coords[0] for v in t]); s['z'] = h; s['g'] = LineString(s['pts'])
    for k in ('wl', 'wr'):
        if k in s: s[k] = np.interp(t, c, s[k])
segs = [s for s in segs if 'drop' not in s]; open_streets = [s for s in open_streets if 'drop' not in s]; strips = [x for x in strips if 'drop' not in x[0]]
strips = [(s, g if g.intersection(_main).area < 1 or s is dogi or s['name'] == 'Piazzale Europa' else g.difference(_main)) for s, g in strips]
print('strips', len(strips), 'terrace', round(terrace.area))

# ---------- terrain grids ----------
def grid(x0, y0, x1, y1, st):
    xs = np.arange(x0, x1 + .01, st); ys = np.arange(y0, y1 + .01, st); X, Y = np.meshgrid(xs, ys); return X, Y
def seafloor(X, Y, st):
    sea = shapely.contains_xy(ocean, X, Y)
    return sea, distance_transform_edt(sea) * st, distance_transform_edt(~sea) * st
ST = 2.0
X, Y = grid(-330, -240, 330, 390, ST); H = settle(X, Y, dsm(X, Y, 3))
sea, ds, dl = seafloor(X, Y, ST)
exact = shapely.distance(ocean.intersection(core.buffer(60)).boundary, shapely.points(X, Y)); nearc = exact < 24; ds = np.where(nearc & sea, exact, ds); dl = np.where(nearc & ~sea, exact, dl)
rng = np.random.default_rng(4)
def fbm(X, Y, s, o=4):
    out = 0
    for k in range(o):
        n = rng.standard_normal((260, 260)); n = gaussian_filter(n, 1.0, mode='wrap'); n /= n.std()
        f = 2 ** k / s
        out = out + map_coordinates(n, [(Y * f) % 260, (X * f) % 260], order=1, mode='wrap') / 2 ** k
    return out
near = np.minimum(1, dl / 22)
H = np.maximum(H, np.minimum(.4 + dl * .25, gorge(X, Y)))   # low ground rises from the shore, but must not fill the valley
ONFACE = Polygon([(40, 145), (58, 145), (58, 162), (40, 162)]).centroid.buffer(9)   # a mapped outline that falls on the sheer face
blds = unary_union([g for g, p in load('building') if g.intersects(core) and not (g.centroid.within(ONFACE))]); shapely.prepare(blds)
lanes = unary_union([s['g'] for s in open_streets])
clear = np.minimum(shapely.distance(blds, shapely.points(X, Y)), shapely.distance(lanes, shapely.points(X, Y)))
# hillsides that photographs show as stepped lemon terraces: above the west side of town, round the Carmine, and under the eastern cliff
TERRZ = unary_union([Polygon([(-62, -104), (-60, -40), (-72, 20), (-96, 70), (-128, 120), (-150, 190), (-228, 200), (-232, 40), (-205, -60), (-130, -110)]), Polygon([(-118, 168), (-60, 150), (-20, 190), (-50, 260), (-120, 300), (-160, 250)]), Polygon([(34, 62), (60, 50), (110, 70), (142, 110), (140, 212), (92, 214), (52, 130)]), Polygon([(-140, 184), (-104, 180), (-84, 196), (-90, 240), (-142, 240)]), Polygon([(-176, 232), (-100, 232), (-98, 300), (-112, 392), (-196, 392), (-188, 300)])]); shapely.prepare(TERRZ)
def TERR(X, Y): return shapely.contains_xy(TERRZ, X, Y)
def TTOP(X, Y): return np.where(((X > -212) & (X < -128) & (Y > 48) & (Y < 180)), 178, np.where((X < -58) & (Y < 60), 128, np.where(X > 20, 58, np.where(Y > 232, 126, 92))))   # mapped orchards run right up the slope
def cliffs(H, X, Y, clear):
    # GLO-30 smears sheer limestone faces into 45 degree slopes; photographs show near-vertical walls between shelves
    gy, gx = np.gradient(H, abs(Y[1, 0] - Y[0, 0])); sl = np.clip((np.hypot(gx, gy) - .45) / .35, 0, 1)
    h = H + fbm(X, Y, 48, 3) * 7; lo, hi = 42, 126; mid = 66 + 14 * np.clip((-X - 60) / 40, 0, 1)   # the eastern face stands close behind the last houses
    c = lo + (hi - lo) / (1 + np.exp(-(h - mid) / 2.1)); w = np.clip((clear - 7) / 11, 0, 1) * sl * ((H > 40) & (H < 150)) * np.clip((H - 40) / 12, 0, 1) * np.clip((150 - H) / 18, 0, 1)
    w = w * (1 - np.clip(gaussian_filter((TERR(X, Y) & (H < TTOP(X, Y))).astype(float), 3.5), 0, 1))
    r = H + (c - H) * w * .97
    from scipy.ndimage import grey_opening
    o = gaussian_filter(grey_opening(r, size=(9, 9)), 1); return np.where((r - o > 3.5) & (H > 40) & (clear > 6), o + 3.5 * np.tanh((r - o) / 7), r)   # no needles along the crest
H = cliffs(H, X, Y, np.where((X > -10) & (Y > 55), np.minimum(np.maximum(clear, 18 * (H > 76)), shapely.distance(_cl, shapely.points(X, Y))), clear))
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
for s, g in strips:
    m = shapely.contains_xy(g.buffer(.9).union(g.buffer(2.4).intersection(_b)), X, Y) & (best > 1.5); L = LineString(s['pts']); cum = np.r_[0, np.cumsum(np.hypot(*np.diff(s['pts'], axis=0).T))]; v = np.interp(shapely.line_locate_point(L, pts[m]), cum, s['z']) - .18; fix[m] = np.where(np.isnan(fix[m]), v, np.minimum(fix[m], v))
m = shapely.contains_xy(terrace.buffer(-.6), X, Y); fix[m] = TZ - .2
m = shapely.contains_xy(playsq.buffer(1.6).difference(_dl.buffer(3.4)).union(playsq.buffer(3).intersection(_b)), X, Y); fix[m] = PLAYZ - .2
pz = shapely.contains_xy(piazza.buffer(1.5), X, Y); fix[pz] = 4.5
tl = LineString(tunnel['pts']); tc = np.r_[0, np.cumsum(np.hypot(*np.diff(tunnel['pts'], axis=0).T))]
m = shapely.dwithin(pts, tl, 5) | shapely.contains_xy(stair_zone.union(church_front).buffer(1), X, Y); fix[m] = np.interp(shapely.line_locate_point(tl, pts[m]), tc, tunnel['z']) - .35
drive = [s for s in segs if (s['name'] == 'Via dei Dogi' and -22 < np.mean(s['pts'][:, 1]) < -4) or (s['cls'] == 'tertiary' and np.mean(s['pts'][:, 1]) > -45)] if hasattr(segs[0]['pts'], 'shape') else []
for s in drive:   # keep the ground below the carriageway across its full width
    dl_ = LineString(s['pts']); dc_ = np.r_[0, np.cumsum(np.hypot(*np.diff(s['pts'], axis=0).T))]; m = shapely.dwithin(pts, dl_, s['w'] / 2 + 2.2) & ~sea
    fix[m] = np.fmin(fix[m], np.interp(shapely.line_locate_point(dl_, pts[m]), dc_, s['z']) - .3)
print('drive', len(drive))
m = shapely.contains_xy(Polygon([(-15, -13), (4, -9), (4, -21), (-15, -25)]), X, Y) & ~sea; fix[m] = np.fmin(fix[m], 2.95)   # open ground behind and below the arches at the lane
beach = unary_union([b.buffer(1) for b in beaches])
bm = shapely.contains_xy(beach, X, Y) & ~sea; fix[bm & np.isnan(fix)] = np.minimum(2.6, .02 + dl[bm & np.isnan(fix)] * .1)
coll = [g for g, p in load('building') if name(p).startswith('Collegiata')][0]
cm = shapely.contains_xy(coll.buffer(-2.4), X, Y) | (shapely.contains_xy(coll.buffer(1), X, Y) & (Y > 13)); fix[cm] = 26.7
for g in park: fix[shapely.contains_xy(g.buffer(1), X, Y)] = 2.8
# the sea road stands proud of the ground: beach level in front of the arcade, open rampart and rocks below the Collegiata
deck = np.concatenate([s['pts'] for s in segs if s['bridge']]); dz = np.concatenate([s['z'] for s in segs if s['bridge']]); DL = LineString(deck); cum = np.r_[0, np.cumsum(np.hypot(*np.diff(deck, axis=0).T))]; cum_deck = cum
def arch0(c): i = next(i for i in range(len(deck) - 1) if deck[i, 0] <= -7.3 < deck[i + 1, 0]); return c[i] + (c[i + 1] - c[i]) * (-7.3 - deck[i, 0]) / (deck[i + 1, 0] - deck[i, 0])   # one arch is centred on Via dei Dogi
PT = shapely.points(X, Y); dd = shapely.distance(DL, PT); fr = np.isnan(fix) & ~sea
upto = np.argmax(deck[:, 1] > 30); seaward = Polygon([*deck[:upto], (400, 30), (400, -400), (-60, -400)]).buffer(0); shapely.prepare(seaward)
front = (dd < 11) & shapely.contains_xy(seaward, X, Y)
on = fr & (dd < 3.4) & (X > -38); fix[on] = np.where(X[on] < 64, 2.9, 3.4)
m = fr & front & (dd >= 3.4) & (X > -38) & (Y < 26); fix[m] = np.where(X[m] < 64, 2.8, np.maximum(1.2, 4.6 - dd[m] * .3))
m = np.isnan(fix) & (shapely.distance(coll.buffer(-2.3), PT) > .1) & (shapely.distance(coll, PT) < 9) & (Y < 9) & ~front & (dd >= 3.4); fix[m] = np.interp(DL.project(PT[m]), cum, dz) - .1
shore = (~sea) & (dl <= ST * 1.01) & np.isnan(fix); fix[shore] = .1 + dl[shore] * .3
# ---------- headland below the Collegiata, laid out from photographs ----------
# Three large arches (dark opening at the bend, one round a rock pillar, one on the seaward corner), and a flat concrete quay along the foot of the wall.
def on_deck(x): i = next(i for i in range(len(deck) - 1) if deck[i, 0] <= x < deck[i + 1, 0] and deck[i, 1] < 9); return cum_deck[i] + (cum_deck[i + 1] - cum_deck[i]) * (x - deck[i, 0]) / (deck[i + 1, 0] - deck[i, 0])
def seaside(t, off):
    a, b = (np.array(DL.interpolate(v).coords[0]) for v in (t - .5, t + .5)); d = (b - a) / np.hypot(*(b - a)); n = np.array([d[1], -d[0]]); return (a + b) / 2 + n * off
RAMP = [(on_deck(64.5), 4.0), (on_deck(84), 4.2), (on_deck(99.5), 4.4)]; QZ = 2.9
quay_out = [(56.5, -13.2), (57.5, -15.4), (60.8, -15.9), (63.5, -20), (68, -25), (72.5, -29.5), (76.5, -33.5), (80, -38.5), (85, -40.6), (93, -39.6), (99, -37.2), (103, -32.5), (105.2, -27.5)]
quay = Polygon(quay_out + [tuple(seaside(t, -.6)) for t in np.arange(on_deck(105.5), on_deck(61.5), -1.5)]).buffer(0); quay = max(getattr(quay, 'geoms', [quay]), key=lambda g: g.area)
spit = LineString([(80, -44.5), (74, -52), (66, -61.5)])
beach = unary_union([beach, Polygon([(52, -39), (68, -22), (74, -29), (81, -38), (81, -44), (75, -50), (66, -47), (60, -41)]).difference(ocean.buffer(.1))]).buffer(0)
beaches = [b.union(beach.intersection(box(50, -52, 84, -20))).buffer(.05) if b.intersects(box(50, -45, 72, -25)) else b for b in beaches]; beaches = [max(getattr(b, 'geoms', [b]), key=lambda g: g.area) for b in beaches]
m = (X > 61) & (Y < 8) & (dd < 34) & shapely.contains_xy(seaward, X, Y) & ~sea; fix[m] = np.minimum(2.2, .05 + dl[m] * .11)
m = shapely.contains_xy(quay.buffer(1.2), X, Y); fix[m & ~sea] = 1.9; print('quay', round(quay.area), 'm2')
# concrete promenade below the lower road at the west end, with boat stores under the road, from aerial photographs
low_road = next(s for s in open_streets if s['cls'] == 'tertiary' and s['pts'][0][0] < -50)
def seaward_(p): p = np.asarray(p, float); w = np.clip((-50 - p[..., 0]) / 14, 0, 1); w = w * w * (3 - 2 * w); return p + (w * (p[..., 1] < -138))[..., None] * 2.1 * np.array([.42, -.91])
for s in segs:   # both legs of the hairpin stand two metres further out, which leaves the upper one its full width in front of the rock over the road tunnel
    if s is low_road or (s['cls'] in ('path', 'steps') and np.hypot(*(np.asarray(s['pts'], float)[-1] - (-93.62, -161.76))) < .2):
        q = np.asarray(s['pts'], float).copy(); k = slice(None) if s is low_road else slice(-1, None); q[k] = seaward_(q[k]); s['pts'] = q; s['g'] = LineString(q)
for s in segs:   # the promenade path ends at the raised walk along the car park, not across the way in
    q = np.asarray(s['pts'], float)
    if s['cls'] == 'footway' and np.hypot(*(q - (-31.4, -57.8)).T).min() < .4 and len(q) > 20:
        if q[0, 1] > q[-1, 1]: q = q[::-1]; s['z'] = np.asarray(s['z'])[::-1]
        k = q[:, 1] < -63.5; s['pts'] = np.vstack([q[k], (-30.6, -62.9)]); s['z'] = np.r_[np.asarray(s['z'], float)[k], 3.2]; s['g'] = LineString(s['pts']); print('promenade path ends', s['pts'][-2:].round(1).tolist())
_x = lambda s: s['cls'] == 'footway' and len(s['pts']) == 2 and min(np.hypot(*(np.asarray(s['pts'], float) - (-30.4, -53.4)).T)) < .3; segs = [s for s in segs if not _x(s)]; open_streets = [s for s in open_streets if not _x(s)]
LR = LineString(low_road['pts']); LC = np.r_[0, np.cumsum(np.hypot(*np.diff(low_road['pts'], axis=0).T))]
WZ = 2.75; west = Polygon([(-38.5, -74.8), (-41.9, -89.5), (-43.8, -100), (-39.8, -111), (-34.9, -120.6), (-33.4, -127.3), (-34.9, -134.4), (-38.5, -143), (-42.5, -146.5), (-37, -152), (-30, -149), (-24.8, -141), (-22.6, -130), (-23, -117), (-26.5, -105), (-29, -94), (-29.6, -75)]).difference(LR.buffer(low_road['w'] / 2 + .1)); west = max(getattr(west, 'geoms', [west]), key=lambda g: g.area)
m = shapely.contains_xy(west.buffer(.8), X, Y) & ~shapely.contains_xy(LR.buffer(low_road['w'] / 2), X, Y); fix[m] = 1.9; sea = sea & ~m
wwall = [[round(float(v), 2) for v in (*LR.interpolate(t).coords[0], np.interp(t, LC, low_road['z']))] for t in np.arange(LR.project(Point(-38.5, -143)), LR.project(Point(-39.4, -78.5)), 1.0)]
yard = Polygon([(81, 17), (107, 15), (107, 28.6), (82, 28.6)]); fix[shapely.contains_xy(yard, X, Y)] = 26.7   # churchyard in front of the Collegiata
# beach level carries on under the open arches to the foot of the steps that climb to the road
_sq = np.asarray(seasteps['pts']); _sq = _sq if _sq[0, 0] < _sq[-1, 0] else _sq[::-1]; _sp = _sq[(_sq[:, 0] < 66.5)]
under = Polygon([*[(a - .15, b - .15) for a, b in _sp], (65, -5.5), (60, -3), (43, -3.5), (41, 3), (46, 8.5), (50, 11)]).buffer(0); fix[shapely.contains_xy(under, X, Y)] = 2.9
# ground beside and beneath the walkway: road level under it, a planted strip behind it
_d = shapely.distance(_ln, PT); _t = shapely.line_locate_point(_ln, PT); _rz = np.array([road_z(t) for t in np.arange(0, _ln.length, 2.)]); _rz = np.interp(_t, np.arange(0, _ln.length, 2.), _rz); _west = shapely.contains_xy(Polygon([*[tuple(beside(t, 0)) for t in np.arange(tA, tF, 2)], (60, 81), (60, -10), (108, -14)]).buffer(0), X, Y)
_zs = np.interp(_t, np.r_[ts_, tC, tD, tE, tF], np.r_[h_, LZ, SQ, SQ, road_z(tF)])
m = _west & (_t > tA) & (_t < tF - 14) & (_d < WO + SW - 1.6); fix[m] = _rz[m] - .4
m = _west & (_t > tA) & (_t < tB + 1) & (_d >= WO + SW - 1.6) & (_d < WO + SW + 9) & (X > 106.8) & ~shapely.contains_xy(yard, X, Y); fix[m] = _zs[m] - .35
m = _west & (_t >= tC) & (_t < tF - 14) & (_d >= WO + SW - 1.6) & (_d < WO + 7.6); fix[m] = SQ - .3
m = shapely.dwithin(PT, walk_[4]['g'], 3.4) & (X > 107.6) & (_d > WO + SW - 1.6); fix[m] = np.interp(X[m], [107.6, LX[0]], [26.6, LZ - .4]) - .3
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
T += free * steep * near * (fbm(X, Y, 26) * 1.8 + np.abs(fbm(X, Y, 8, 3)) * 1.5)
T[~sea] = np.maximum(T[~sea], .02 + np.minimum(dl[~sea], 8) * .03)
T[sea] = -np.minimum(.02 + ds[sea] * .12, 24)
for g, p in load('infrastructure'):   # rubble breakwater: shoals up to just below its crest, so boats run aground on it
    if p.get('class') == 'breakwater' and g.geom_type == 'Polygon' and g.intersects(core):
        e = np.where(shapely.contains_xy(g, X, Y), 1, -1) * shapely.distance(g.boundary, PT); T = np.where(sea, np.maximum(T, np.minimum(-1.2 + e * .5, .6)), T)
# the Dragone comes out from under the car park, pools between two boulder banks and slips through the sand bar to the sea (OSM stream line, eased)
RIVER = [(-.6, -44.8, 3.0), (.9, -48.5, 3.1), (5, -59, 3.3), (9.6, -67, 3.0), (14.5, -72.6, 1.7), (20, -75.6, 1.6), (28, -78.5, 2.6)]
rl = LineString([p[:2] for p in RIVER]); rc = np.r_[0, np.cumsum(np.hypot(*np.diff([p[:2] for p in RIVER], axis=0).T))]
rd, rt = shapely.distance(rl, pts), shapely.line_locate_point(rl, pts); rw = np.interp(rt, rc, [p[2] for p in RIVER]); m = rd < 14
T[m] = np.minimum(T[m], np.interp(rt[m], [0, rc[3], rc[4], rc[-1]], [-.75, -.7, -.45, -.8]) + np.maximum(0, rd[m] - rw[m]) * np.interp(rt[m], [0, rc[3], rc[4], rc[-1]], [1.15, .9, .42, .3]))
print('terrain core', T.shape, T.min(), T.max())

# ---------- cliffs and sea rocks: 1 m voxels, meshed offline ----------
from skimage.measure import marching_cubes
from scipy.ndimage import binary_closing, binary_dilation, binary_erosion, label
# ---------- the road tunnel: ground is trenched along the bore and the hill above it kept as a separate lid ----------
tl_ = LineString(tn['pts']); tcum = np.r_[0, np.cumsum(np.hypot(*np.diff(tn['pts'], axis=0).T))]; td, tt = shapely.distance(tl_, pts), shapely.line_locate_point(tl_, pts); within = (tt > .01) & (tt < tl_.length - .01); tz_ = np.interp(tt, tcum, tn['z'])
m = within & (td < 24) & (~fx | (td < 5)) & ~sea; T[m] = np.maximum(T[m], tz_[m] + 8.6 - np.maximum(0, td[m] - 10) * 1.15 + np.sin(X[m] * .7) * np.cos(Y[m] * .6) * .5); TG = T.copy()
trench = within & (td < 7.4); T[trench] = tz_[trench] - .35; m = ~within & (td < 6.5); T[m] = np.minimum(T[m], tz_[m] - .2); TG[~trench] = T[~trench]
# below the junction the ground stays at the level of the low road, behind the masonry, instead of sloping through it
def seaside_of(L, ref):
    def side(p):
        t = shapely.line_locate_point(L, p); a, b = shapely.line_interpolate_point(L, np.maximum(0, t - .5)), shapely.line_interpolate_point(L, np.minimum(L.length, t + .5)); ax_, ay_, bx_, by_ = shapely.get_x(a), shapely.get_y(a), shapely.get_x(b), shapely.get_y(b)
        return (bx_ - ax_) * (shapely.get_y(p) - ay_) - (by_ - ay_) * (shapely.get_x(p) - ax_)
    return side(pts) * np.sign(side(shapely.points([ref]))[0]) > 0
_up = LineString([(-39.4, -134), (-38.7, -128), (-40, -123), (-41.8, -118.5), (-44.5, -114.3), (-47.9, -109.4), (-51.8, -104.9), (-51.2, -98), (-50, -92), (-49, -86), (-47, -80), (-46, -73)])
_lowline = LineString([p for p in np.asarray(LR.coords) if -141 < p[1] < -70 and p[0] > -45 and np.interp(LR.project(Point(p)), LC, low_road['z']) < 6.6]); _lz = np.interp(shapely.line_locate_point(LR, shapely.line_interpolate_point(_lowline, shapely.line_locate_point(_lowline, pts))), LC, low_road['z'])
m = seaside_of(_up, (-36, -100)) & (shapely.distance(_up, pts) < 14) & (Y > -133) & (Y < -74) & ~seaside_of(_lowline, (-30, -100)) & (_lz < 6.6); T[m] = np.minimum(T[m], _lz[m] - .25); TG[m] = T[m]
m = seaside_of(_lowline, (-30, -100)) & (shapely.distance(_lowline, pts) > .8) & (shapely.distance(_lowline, pts) < 6) & (Y > -138) & (Y < -80) & (_lz < 6.6); T[m] = np.minimum(T[m], 1.9); TG[m] = T[m]
for s in segs:
    if s['cls'] == 'steps' and np.hypot(*(np.asarray(s['pts']) - [-40, -118]).T).min() < 2:
        s['deep'] = 1; _q = np.asarray(s['pts'], float); _rd = min((r for r in segs if r['cls'] == 'tertiary'), key=lambda r: LineString(r['pts']).distance(Point(-47.3, -110.2))); _rl = LineString(_rd['pts'])
        for i in range(len(_q) - 1):  # beside the road above, not under its edge
            c = _rl.interpolate(_rl.project(Point(_q[i]))); v = _q[i] - [c.x, c.y]; _q[i] = [c.x, c.y] + v / np.hypot(*v) * max(np.hypot(*v), 4.1)
        for r in segs:  # the path that arrives at its foot follows it
            if r['cls'] == 'footway' and np.hypot(*(np.asarray(r['pts'])[-1] - s['pts'][0])) < .3: r['pts'] = np.vstack([np.asarray(r['pts'])[:-1], _q[0]]); r['g'] = LineString(r['pts'])
        s['pts'] = _q; s['g'] = LineString(_q)
_c = trench[:-1, :-1] | trench[1:, :-1] | trench[:-1, 1:] | trench[1:, 1:]; _a = ~within & (td < 9); _c &= ~(_a[:-1, :-1] | _a[1:, :-1] | _a[:-1, 1:] | _a[1:, 1:]); rr, cc_ = np.nonzero(_c); r0, r1, c0, c1 = rr.min(), rr.max() + 2, cc_.min(), cc_.max() + 2
lid = dict(x0=float(X[0, c0]), y0=float(Y[r0, 0]), nx=int(c1 - c0), h=[round(float(v), 2) for v in TG[r0:r1, c0:c1].ravel()], on=[int(v) for v in np.pad(_c, ((0, 1), (0, 1)))[r0:r1, c0:c1].ravel()]); print('tunnel lid', _c.sum(), 'cells')
def voxel_cliffs(T, X, Y, clear, soft):
    gy, gx = np.gradient(gaussian_filter(T, .8), ST); sl = np.hypot(gx, gy)
    m = ((sl > .95) & (T > 14)) | ((sl > .5) & (T > .2) & (T <= 14) & (dl < 26)); m &= ~fx & ~bm & (clear > 1.5) & ~soft
    m = binary_closing(m, iterations=2) & ~fx & ~bm & (clear > 1.5); lab, n = label(m); size = np.bincount(lab.ravel()); m = (size[lab] > 45) & (lab > 0)
    m = binary_dilation(m, iterations=2) & (clear > 1) & ~bm; m[:3] = m[-3:] = 0; m[:, :3] = m[:, -3:] = 0
    inside = distance_transform_edt(m) * ST; w = np.clip((inside - 3) / 6, 0, 1) * np.clip((clear - 2.5) / 6, 0, 1)
    vol = [gaussian_filter(rng.standard_normal((72, 72, 72)).astype(np.float32), 1.0, mode='wrap') for _ in range(3)]; vol = [v / v.std() for v in vol]
    n3 = lambda k, x, y, z, s, sz: map_coordinates(vol[k], [(z / sz) % 72, (y / s) % 72, (x / s) % 72], order=1, mode='grid-wrap')
    hs = lambda M, x, y: map_coordinates(M, [(y - Y[0, 0]) / ST, (x - X[0, 0]) / ST], order=1)
    V, F, off, CH, AO = [], [], 0, 40, []
    # the large caves: wide mouths under an overhanging brow, on the broadest bare faces that look towards the town and the sea
    cs_ = np.argwhere((w > .97) & (sl > 1.5) & (T > 48) & (T < 128) & (gy > -.35 * sl)); cs_ = cs_[np.argsort(-(inside[tuple(cs_.T)] + np.random.default_rng(6).uniform(0, 5, len(cs_))))]; CAVES = []; cr_ = np.random.default_rng(8)
    for j, i in cs_:
        x, y, z = float(X[j, i]), float(Y[j, i]), float(T[j, i])
        if len(CAVES) < 14 and all(math.dist((x, y, z * 1.2), (c[0], c[1], c[2] * 1.2)) > 40 for c in CAVES): s_ = cr_.uniform(.7, 1.25); CAVES.append((x, y, z, 10.5 * s_, 7.6 * s_, 8.5 * s_))
    print('caves', [tuple(round(v) for v in c) for c in CAVES])
    # jointed limestone: two sizes of irregular block, each standing proud of its neighbours or set back from them, with an open joint between
    from scipy.spatial import cKDTree
    def blocks(sx, sz, seed):
        g_ = np.random.default_rng(seed); nx, ny, nz = int((X[0, -1] - X[0, 0] + 12) / sx) + 2, int((Y[-1, 0] - Y[0, 0] + 12) / sx) + 2, int(190 / sz) + 2
        k, j, i = np.meshgrid(np.arange(nz), np.arange(ny), np.arange(nx), indexing='ij'); c_ = np.stack([i, j, k], -1).reshape(-1, 3) + g_.uniform(-.48, .48, (nx * ny * nz, 3)); return cKDTree(c_.astype(np.float32)), g_.uniform(-1, 1, len(c_)), sx, sz
    def block(B, a, b, c):
        t_, o_, sx, sz = B; dd_, ii = t_.query(np.c_[(a - X[0, 0] + 6) / sx, (b - Y[0, 0] + 6) / sx, (c + 10) / sz].astype(np.float32), k=2, workers=-1); return o_[ii[:, 0]], np.exp(-(dd_[:, 1] - dd_[:, 0]) * 7)
    B1, B2 = blocks(12, 15, 3), blocks(4.6, 3.7, 4)
    for cy in np.arange(Y[0, 0], Y[-1, 0], CH):
        for cx in np.arange(X[0, 0], X[0, -1], CH):
            sub = (X >= cx - 2) & (X <= cx + CH + 2) & (Y >= cy - 2) & (Y <= cy + CH + 2)
            if not m[sub].any(): continue
            z0, z1 = math.floor(max(-6, T[sub & m].min() - 6)), math.ceil(T[sub & m].max() + 6)
            ax, ay, az = np.arange(cx, cx + CH + 1), np.arange(cy, cy + CH + 1), np.arange(z0, z1 + 1); yy, xx = np.meshgrid(ay, ax, indexing='ij')
            h, s2, ww = hs(T, xx, yy), hs(sl, xx, yy), hs(w, xx, yy)
            z3 = az[:, None, None] * np.ones_like(xx)[None]; x3 = np.broadcast_to(xx, z3.shape); y3 = np.broadcast_to(yy, z3.shape)
            d = (h[None] - z3) / np.sqrt(1 + s2 ** 2)[None]; near_ = np.abs(d) < 14
            q = np.zeros(d.shape); a, b, c = x3[near_], y3[near_], z3[near_]
            blocky = n3(0, a, b, c, 9, 24) * 1.1 + (.5 - np.abs(n3(1, a, b, c, 5.5, 9))) * .5 + n3(2, a, b, c, 2.4, 2.8) * .32
            wa, wb = n3(1, a, b, c, 15, 26) * 1.5, n3(2, a, b, c, 15, 26) * 1.5; flute = (.62 - np.abs(n3(0, a + wa, b + wb, c, 8.2, 34))) * 1.5 + (.62 - np.abs(n3(2, a + wb, b + wa, c, 3.4, 13))) * .55   # rain has cut the face into tall ribs and gullies
            bed = np.sin(c / 2.6 + n3(1, a, b, c, 22, 22) * 1.6); u1, u2 = n3(1, a, b, c, 7, 7) * 1.7, n3(2, a, b, c, 6, 6) * 1.7; dip = c + (a * .5 - b * .8) * .16
            o1, j1 = block(B1, a + u1, b + u2, dip + u1); o2, j2 = block(B2, a + u2 * .6, b + u1 * .6, dip + u2 * .5)
            but = n3(1, a + wa, b + wb, c, 21, 30) * 2.5 + (.6 - np.abs(n3(2, a, b, c, 13, 17))) * 2.4; cave = np.zeros(a.shape)   # buttresses and bays
            for x_, y_, z_, rx_, rz_, dp_ in CAVES:
                if abs(x_ - cx - CH / 2) < CH and abs(y_ - cy - CH / 2) < CH:
                    dz_ = c - z_; rr_ = np.sqrt(((a - x_) ** 2 + (b - y_) ** 2) / rx_ ** 2 + (dz_ / np.where(dz_ > 0, rz_, rz_ * .6)) ** 2) + (n3(2, a, b, c, 4, 4)) * .10; cave = np.maximum(cave, dp_ * np.clip((1.05 - rr_) / .45, 0, 1) ** .7)
            small_ = np.clip(n3(0, a, b, c, 13, 9) - 1.05, 0, 1.4) * 4.8
            q[near_] = but - cave + blocky * 1.05 + np.sign(bed) * np.abs(bed) ** .4 * .55 + flute + o1 * 1.5 - j1 * .8 + o2 * .5 - j2 * .4 - small_   # the last term hollows out caves
            ins_ = np.maximum(0, hs(inside, xx, yy) - 5)[None] * .8; q = np.clip(q * ww[None], -ins_, ins_)   # never carved so deep that the face leaves its own ground
            d = d + q; tone_ = np.zeros(d.shape); tone_[near_] = np.where(cave + small_ > 2.2, -3 + .5 * np.clip(4 - cave - small_, 0, 2), np.maximum((q[near_] - but) * .8 + .15, -1.45)); tone_ = gaussian_filter(tone_, .7)
            if d.min() >= 0 or d.max() <= 0: continue
            v, f, _, _ = marching_cubes(d.astype(np.float32), 0.0); v = np.column_stack([v[:, 2] + cx, v[:, 1] + cy, v[:, 0] + z0]); g = v[f].mean(1)
            f = f[m[np.clip(np.round((g[:, 1] - Y[0, 0]) / ST).astype(int), 0, m.shape[0] - 1), np.clip(np.round((g[:, 0] - X[0, 0]) / ST).astype(int), 0, m.shape[1] - 1)]]
            AO.append(map_coordinates(tone_, [v[:, 2] - z0, v[:, 1] - cy, v[:, 0] - cx], order=1)); V.append(v); F.append(f + off); off += len(v)
    V_ = V; V, F = np.concatenate(V), np.concatenate(F); u, inv = np.unique(np.round(V / .02).astype(int), axis=0, return_inverse=True); F = inv.reshape(-1)[F]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    _, part = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(u), len(u))), directed=False); big_ = np.bincount(part)[part] > 250; print('loose fragments dropped', int((~big_[F[:, 0]]).sum()), 'triangles'); F = F[big_[F[:, 0]]]   # nothing hangs in the air
    used, F = np.unique(F, return_inverse=True); F = F.reshape(-1, 3); u = u[used]
    p = u * .02; nn = np.cross(p[F[:, 1]] - p[F[:, 0]], p[F[:, 2]] - p[F[:, 0]])
    if nn[:, 2].sum() < 0: F = F[:, ::-1]; nn = -nn
    nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9; cen = p[F].mean(1); r = rng.random(len(F))
    tuft = np.sin(cen[:, 0] * .13 + 2 * np.sin(cen[:, 1] * .07)) * np.sin(cen[:, 2] * .17 + cen[:, 1] * .09) > -.25   # plants gather in some parts of the face and leave others bare
    led = cen[(((nn[:, 2] > .62) & (r < .055)) | ((nn[:, 2] > .2) & tuft & (r < .014))) & (cen[:, 2] > 9)]; global cavity; cavity = (cKDTree(np.concatenate(V_).astype(np.float32)), np.concatenate(AO))
    return u, F, binary_erosion(m, iterations=1), led
def simplify(u, F, keep):
    import fast_simplification
    p, f = fast_simplification.simplify((u * .02).astype(np.float32), F.astype(np.int32), 1 - keep); return np.round(p / .02).astype(int), f

def headland(T):
    '''Natural rock around the Collegiata at 0.5 m: foot of the rampart, masses pushing out of its blind arches, rough ground west of the church.'''
    h_ = .5; ax, ay, az = np.arange(58, 136.1, h_), np.arange(-50, 88.1, h_), np.arange(-4, 26.1, h_); yy, xx = np.meshgrid(ay, ax, indexing='ij'); P2 = shapely.points(xx, yy)
    t0 = map_coordinates(T, [(yy + 240) / ST, (xx + 330) / ST], order=1); dk = shapely.distance(DL, P2); st_ = DL.project(P2)
    off = np.where(shapely.contains_xy(seaward, xx, yy) | ((yy > 26) & (xx > np.interp(yy, deck[-16:, 1], deck[-16:, 0]))), dk, -dk)   # + seaward
    coast = shapely.distance(ocean.intersection(core).boundary, P2) * np.where(shapely.contains_xy(ocean, xx, yy), -1, 1); road = np.interp(st_, cum, dz); dc = shapely.distance(coll, P2); cl = np.minimum(shapely.distance(blds.difference(coll.buffer(1)), P2), shapely.distance(lanes.difference(bridge_line.buffer(.5)), P2))
    tA, tB, tC = (r[0] for r in RAMP); pA, pA2, pB, pC = seaside(tA + 7.6, 5.2), seaside(tA + 12.5, 5.4), seaside(tB - .7, 1.1), seaside(tC + .6, 1.0)
    EAST = [(*seaside(on_y, 3.3 + 1.1 * math.sin(on_y * .37)), 3.2 + math.sin(on_y * 1.7), 5.6 + .9 * math.sin(on_y * .9), 5.6, float(np.interp(on_y, cum, dz)) - 1.6 + 1.6 * math.sin(on_y * .61), math.pi / 2) for on_y in np.arange(on_deck(121.4) + 10, DL.length - 4, 4.3)]
    # past the arches the wall stands on the living rock, which climbs higher up it towards the point and runs out into the sea in broken ribs
    FOOT = []; t0_, t1_ = tC + 7.2, on_deck(121.4) + 11
    for i, s in enumerate(np.arange(t0_, t1_, 3.1)):
        k = (s - t0_) / (t1_ - t0_); a, b = seaside(s, 0), seaside(s + .5, 0); an = math.atan2(b[1] - a[1], b[0] - a[0]); top = 5.2 + 6.3 * k + .8 * math.sin(i * 2.1); w = math.sin(i * 1.7)
        FOOT += [(*seaside(s, 4.3 + .7 * w), .6, 4.0 + .6 * w, 3.1, top, an + .25 * w), (*seaside(s + 1.4, 8.6 + 1.3 * math.sin(i * 2.9)), 0, 2.5 + .7 * w, 3.3, top * .56 + 1.1 * math.sin(i * 3.7), an + .5 * w)]
        if i % 2 == 0: FOOT.append((*seaside(s, 12.6 + 1.2 * w), -.6, 2.3, 3.4, 2.7 + 1.0 * w, an + 1.2))
    ROCKS = EAST + [(*pA, 1.2, 4.9, 3.4, 7.2, -.75), (*pA2, 1, 3.8, 2.4, 3.8, -.6), (*pB, 2.5, 4.3, 3.6, 10.4, -.05), (77.6, -42.3, .6, 6.8, 4.2, 5.8, .35), (72.5, -46.5, 0, 2.6, 2.0, 1.9, .5), (124, 1.5, 1.5, 3.4, 7.5, 6.5, .1)] + [(*pC, 2.2, 4.2, 3.4, 5.6, .3)] + FOOT   # new rocks last, so the others keep their shape
    act = np.zeros(xx.shape, bool); H2 = t0 - .9; s2 = np.zeros(xx.shape)
    Z = az[:, None, None] * np.ones_like(xx)[None]; X3 = np.broadcast_to(xx, Z.shape); Y3 = np.broadcast_to(yy, Z.shape)
    vol = [gaussian_filter(rng.standard_normal((64, 64, 64)), 1.0, mode='wrap') for _ in range(3)]; vol = [v / v.std() for v in vol]; n3 = lambda k, sc, sz: map_coordinates(vol[k], [(Z / sz) % 64, (Y3 / sc) % 64, (X3 / sc) % 64], order=1, mode='grid-wrap')
    rough = n3(0, 1.3, 2.2) * .5 + (.6 - np.abs(n3(1, .8, 1.7))) * .7 + n3(2, .5, .6) * .2; rg = np.random.default_rng(21)
    d = H2[None] - Z
    for x, y, z, rx, ry, rz, an in ROCKS:
        u, w = (xx - x) * math.cos(an) + (yy - y) * math.sin(an), -(xx - x) * math.sin(an) + (yy - y) * math.cos(an); q = np.sqrt((u / rx)[None] ** 2 + (w / ry)[None] ** 2 + ((Z - z) / rz) ** 2) * .84
        for _ in range(16):   # fracture planes give the block flat, angular faces
            n = rg.normal(size=3); n[2] = abs(n[2]) * .8; n /= np.linalg.norm(n); q = np.maximum(q, ((u / rx)[None] * n[0] + (w / ry)[None] * n[1] + (Z - z) / rz * n[2]) / rg.uniform(.62, .98))
        d = np.maximum(d, 1.15 * min(rx, ry) * (1 - q) + .25 + rough * .62); act |= np.hypot(u / (rx * 1.35), w / (ry * 1.35)) < 1
    d = np.where((act & (xx > 116) & (yy > 4))[None], np.minimum(d, np.minimum(road - 1.1 + np.sin(st_ * .8) * .5, 40)[None] - Z), d); d = np.where(act[None], d, H2[None] - Z)
    open_ = np.zeros(xx.shape, bool); sof = np.full(xx.shape, -99.); arches = 0
    for t, r in RAMP:
        arches += 1; al = st_ - t; m = np.abs(al) < r - .08; open_ |= m; sof = np.where(m, np.interp(t, cum, dz) - 1.35 - r + np.sqrt(np.maximum(0, r * r - al ** 2)), sof)
    wall = np.abs(off) < 3.42; d = np.where(wall[None] & ~open_[None], -1, d); d = np.where(wall[None] & open_[None] & ((Z > sof[None]) | (off < -1)[None]), -1, d); d = np.where((off <= -3.42)[None] & ~shapely.contains_xy(coll, xx, yy)[None], np.minimum(d, (t0[None] - .6 - Z)), d)
    v, f, _, _ = marching_cubes(d.astype(np.float32), 0.0); v = np.column_stack([v[:, 2] * h_ + ax[0], v[:, 1] * h_ + ay[0], v[:, 0] * h_ + az[0]]); g = v[f].mean(1); near_ = act; f = f[near_[np.round((g[:, 1] - ay[0]) / h_).astype(int), np.round((g[:, 0] - ax[0]) / h_).astype(int)]]
    used, f = np.unique(f, return_inverse=True); f = f.reshape(-1, 3); v = v[used]; nn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); flip = nn[:, 2].sum() < 0
    if flip: f = f[:, ::-1]; nn = -nn
    nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9; cen = v[f].mean(1); sel = (nn[:, 2] > .75) & (cen[:, 2] > 5) & (np.hypot(cen[:, 0] - pA[0], cen[:, 1] - pA[1]) < 4) & (rng.random(len(f)) < .03)
    face = (cen[:, 0] > 118) & (cen[:, 1] > 4) & (cen[:, 2] > 3) & (nn[:, 2] > -.1); patch = np.sin(cen[:, 1] * .31 + 1) + np.sin(cen[:, 1] * .13 + cen[:, 2] * .12) > .35; sel |= face & patch & (rng.random(len(f)) < .05); sel |= face & (rng.random(len(f)) < .006)
    T2_ = T
    print('headland', len(v), len(f), 'arches', arches, 'plants', sel.sum()); return np.round(v / .02).astype(int), f, cen[sel], T2_
hv, hf_, hl, T = headland(T)
# the sailors' anchor stands on the outcrop between the quay and the spit; seat it on the rock surface as built
_r = hv * .02; _n = np.hypot(_r[:, 0] - 77.6, _r[:, 1] + 42.3); _c = _r[_n < 3.4]; _top = lambda x, y: max(_r[np.hypot(_r[:, 0] - x, _r[:, 1] - y) < .7][:, 2], default=-9); _p = max(_c, key=lambda p: min(p[2], _top(p[0] + 1.62 * math.cos(4), p[1] + 1.62 * math.sin(4)) + .35)); _q = _r[np.hypot(_r[:, 0] - _p[0], _r[:, 1] - _p[1]) < .8]
# the hill laid over the road tunnel must not spill across the ramp that passes beside it
for s in open_streets:
    if s['cls'] != 'tertiary': continue
    L = LineString(s['pts']); c_ = np.r_[0, np.cumsum(np.hypot(*np.diff(s['pts'], axis=0).T))]; m = (shapely.distance(L, pts) < s['w'] / 2 + 2.1) & ~sea; v = np.interp(shapely.line_locate_point(L, pts[m]), c_, s['z']) - .25; print('ramp cleared', int((T[m] > v).sum())); T[m] = np.minimum(T[m], v); TG[m] = np.minimum(TG[m], v)
# the hairpin down to the beach, from street photographs: a clean cut on the hill side, a plain wall between the two levels, open water outside the lower one
_t = shapely.line_locate_point(LR, pts); _a, _b = [shapely.get_coordinates(shapely.line_interpolate_point(LR, np.clip(_t + e, 0, LR.length))).reshape(*T.shape, 2) for e in (-.6, .6)]; _hz = np.interp(_t, LC, low_road['z']); _off = shapely.distance(LR, pts)
_right = (_b[..., 0] - _a[..., 0]) * (Y - _a[..., 1]) - (_b[..., 1] - _a[..., 1]) * (X - _a[..., 0]) < 0; _tH = LR.project(Point(-93.6, -165.6)); _tA, _tB = LR.project(Point(-41.74, -118.68)), LR.project(Point(-36.59, -116.84))
m = _right & (_t > LR.project(Point(-56, -144))) & (_t < _tH - 3) & (_off < 6.2); T[m] = np.minimum(T[m], _hz[m] - .25); TG[m] = np.minimum(TG[m], T[m])
m = shapely.contains_xy(Polygon([(-37, -76), (-28.5, -76), (-28.5, -62), (-32, -60), (-32, -44), (-36.5, -52)]), X, Y); T[m] = np.minimum(T[m], 2.7); TG[m] = np.minimum(TG[m], 2.7)   # under the way into the car park
_low = LineString([LR.interpolate(t) for t in np.linspace(_tH, _tB, 160)]); _lowz = np.interp(_tH + shapely.line_locate_point(_low, pts), LC, low_road['z']); _loop = Polygon([LR.interpolate(t) for t in np.linspace(_tA, _tB, 320)]).buffer(0)
m = shapely.contains_xy(_loop, X, Y); v = np.minimum(_lowz[m], _hz[m]) - .25; T[m] = np.minimum(T[m], v); TG[m] = np.minimum(TG[m], v)
m = shapely.contains_xy(Polygon([(-106, -169), (-96, -169), (-95.5, -164.8), (-99.5, -162.8), (-103, -163.5)]).buffer(.8), X, Y); T[m] = np.minimum(T[m], 9.6); TG[m] = np.minimum(TG[m], 9.6)   # the rock stops short of the pavilion's windows
m = _right & (_t > _tH + 7) & (X < -52) & (_off < 34) & (Y < -148) & ~shapely.contains_xy(_loop, X, Y); v = -.5 - .19 * np.clip(_off[m] - 4, 0, 10); T[m] = np.minimum(T[m], v); TG[m] = np.minimum(TG[m], v); SEAARCH = [[-73.0, -162.6, 13.4, .95, .3], [-55.2, -154.6, 2.1, 1.7, 1.0]]
_c = [LR.project(Point(q[:2])) for q in SEAARCH]; k = (np.abs(_t - _c[0]) < 13) & (_off < 3.2); T[k] = np.minimum(T[k], -.6); TG[k] = np.minimum(TG[k], -.6)   # the water runs in under the great arch
k = (X > 107.2) & (X < 112.4) & (Y > 32.4) & (Y < 39.6); T[k] = np.minimum(T[k], 20.6); TG[k] = np.minimum(TG[k], 20.6)   # the vaulted store under the white house is dug into the bank
lid['h'] = [round(float(v), 2) for v in TG[r0:r1, c0:c1].ravel()]; print('hairpin: opened to the sea', int(m.sum()))
# the drive up to the hotel forks off at a shallow angle: it starts where it is clear of the coast road, which keeps its level right across
FORK = (-141.63, -191.48); _road = unary_union([LineString(s['pts']) for s in segs if s['cls'] == 'primary' and not s['cov']])
for s in segs:   # the stair by the tunnel comes down along the house wall and ends at the edge of the road
    q = np.asarray(s['pts'], float); k = np.hypot(*(q - (-54.17, -99.08)).T) < .3
    if s['cls'] == 'steps' and k.any():
        if k[0]: q, s['z'] = q[::-1], np.asarray(s['z'])[::-1]
        s['pts'] = np.vstack([q[:-2], (-56.0, -98.9)]); s['z'] = np.r_[np.asarray(s['z'], float)[:-2], 13.05]; s['g'] = LineString(s['pts']); s['w'] = 1.4; print('tunnel stair', s['pts'][-3:].round(1).tolist(), s['z'][-3:])
    elif s['cls'] == 'footway' and k.any(): q[k] = (-56.0, -98.9); s['pts'] = q; s['z'] = np.where(k, 13.05, np.asarray(s['z'], float)); s['g'] = LineString(q)
for s in segs:   # nor may a stair begin in the middle of the carriageway
    if s['cls'] == 'steps' and s['g'].length > 12 and 140 < np.asarray(s['pts'])[:, 0].min():
        q = np.asarray(s['pts']); L = LineString(q); c_ = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; a, b = 0, L.length
        while a < 6 and _road.distance(L.interpolate(a)) < 3.7: a += .2
        while L.length - b < 6 and _road.distance(L.interpolate(b)) < 3.7: b -= .2
        if a > 0 or b < L.length: t = np.r_[a, c_[(c_ > a + .3) & (c_ < b - .3)], b]; s['z'] = np.interp(t, c_, s['z']); s['pts'] = np.array([L.interpolate(v).coords[0] for v in t]); s['g'] = LineString(s['pts']); print('stair starts beside the road', s['pts'][0].round(1), round(a, 1), round(L.length - b, 1))
for s in segs:
    if s['cls'] == 'service':
        q = np.asarray(s['pts']); e = [math.dist(q[0], FORK) < 1, math.dist(q[-1], FORK) < 1]
        if any(e): k = np.hypot(*(q - FORK).T) > 10; s['pts'] = q[k]; s['z'] = np.asarray(s['z'])[k]; s['g'] = LineString(s['pts']); print('fork trimmed', len(q), '->', int(k.sum()))
    if s['cls'] == 'primary' and not s['cov'] and s['g'].intersects(core):   # nor may the hillside lean over the carriageway anywhere
        L = LineString(s['pts']); c_ = np.r_[0, np.cumsum(np.hypot(*np.diff(s['pts'], axis=0).T))]; m = (shapely.distance(L, pts) < np.where((shapely.get_x(pts) > -62) & (shapely.get_x(pts) < -10) & (shapely.get_y(pts) < -10) & (shapely.get_y(pts) > -103), 7.2, s['w'] / 2 + 1.3)) & ~sea   # west of the belvedere the houses stand right on the pavement
        v = np.interp(shapely.line_locate_point(L, pts[m]), c_, s['z']) - .22; print('coast road cleared', int((T[m] > v).sum())); T[m] = np.minimum(T[m], v); TG[m] = np.minimum(TG[m], v)
# in town no ground may stand proud of a lane: every grid point close enough to lean over the paving is held below it
m_ = np.full(T.shape, np.inf); _tb = box(-150, 24, 60, 215)
for s, g in [*strips, *[(s, LineString(s['pts']).buffer(s['w'] / 2)) for s in open_streets if s['cls'] == 'steps' and _tb.intersects(s['g'])]]:
    r_ = np.flatnonzero((shapely.distance(g, pts) < (2.95 if s['name'] in ('Via dei Dogi', 'Piazzale Europa') else 2.2)).ravel()); L = LineString(s['pts']); cum = np.r_[0, np.cumsum(np.hypot(*np.diff(s['pts'], axis=0).T))]; v = np.interp(np.maximum(0, shapely.line_locate_point(L, pts.ravel()[r_]) - (1.2 if s['cls'] == 'steps' else .6)), cum, s['z']); v = np.minimum(v, np.interp(shapely.line_locate_point(L, pts.ravel()[r_]) + (1.2 if s['cls'] == 'steps' else .6), cum, s['z'])); m_.ravel()[r_] = np.minimum(m_.ravel()[r_], v - .3)
print('held below the lanes', int((T > m_).sum())); T = np.minimum(T, m_); TG = np.minimum(TG, m_ + .12)
special_anchor = [round(float(v), 2) for v in (_p[0], _p[1], np.percentile(_q[_q[:, 2] > _p[2] - 1.2][:, 2], 60))]; print('anchor', special_anchor, 'top', _p[2])
# ---------- the sports pitch by the Carmine sits on a walled platform ----------
pit = Polygon([(-74.4, 193.3), (-63.9, 206.1), (-41.5, 187.8), (-52.0, 175.0)]); m = shapely.contains_xy(pit.buffer(1), X, Y); PITZ = round(float(np.median(TG[m])), 2); T[m] = np.minimum(T[m], PITZ - .3); TG[m] = np.minimum(TG[m], PITZ); m = ~m & (shapely.distance(pit, pts) < 5) & ~fx; T[m] = np.minimum(T[m], PITZ + .4); TG[m] = np.minimum(TG[m], PITZ + .4)
m = (shapely.distance(LineString([(-50.75, -80.2), (-49.45, -72.8), (-48.15, -65.2), (-46.1, -54.8)]), pts) < 3.4) & (T > 13); T[m] = np.minimum(T[m], 12.9); TG[m] = T[m]
# The slope on the right where Via dei Dogi ends: a path on a low wall, then gardens stepping up to the Carmine, from street photographs
_ds = LineString(next(s['pts'] for s in open_streets if s['name'] == 'Via dei Dogi' and max(p[1] for p in s['pts']) > 205)); _q = np.asarray(_ds.coords); _q = _q if _q[0, 1] > _q[-1, 1] else _q[::-1]; HEADL = LineString(_q[:16]); _e = _q[0]; _u = (_q[0] - _q[5]) / np.hypot(*(_q[0] - _q[5])); _r = np.array([_u[1], -_u[0]])
_a = (X - _e[0]) * _u[0] + (Y - _e[1]) * _u[1]; _b = (X - _e[0]) * _r[0] + (Y - _e[1]) * _r[1]; _dd = np.where(_a < 0, shapely.distance(_ds, pts), _b); _tt = shapely.line_locate_point(LineString(_q), pts)
_cap = 27.3 + np.interp(_dd, [0, 7.4, 9.6, 60], [0, 0, 4.2, 47]) + np.maximum(0, _tt - 17) * 2.2 + np.maximum(0, _a) * .55; m = (_b > 0) & (_dd < 60) & (_tt < 45) & (_a < 40) & ~fx & (shapely.distance(pit, pts) > 5); print('garden slope', int((T[m] > _cap[m]).sum())); T[m] = np.minimum(T[m], _cap[m]); TG[m] = np.minimum(TG[m], _cap[m])
# ---------- lemon terraces: beds cut along the contours, with a dry-stone wall under each ----------
import contourpy
def polys(g): return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 5]
TH = 2.7; S_ = gaussian_filter(TG, 1.3); gy, gx = np.gradient(S_, ST); sl_ = np.hypot(gx, gy)
_brk = gaussian_filter(np.random.default_rng(8).standard_normal(X.shape), 5); _brk /= _brk.std()   # outcrops and scrub interrupt the beds
m = TERR(X, Y) & (sl_ > .2) & (sl_ < 1.45) & (S_ > 13) & (S_ < TTOP(X, Y) + 8 + 9 * _brk) & (_brk < 1.15) & ~fx & ~sea & (clear > 1.6) & (td > 13) & (shapely.distance(pit, pts) > 1.5)
m = binary_dilation(binary_erosion(m), iterations=1); hs_ = ST / 2
tz = unary_union([box(a - hs_, b - hs_, a + hs_, b + hs_) for a, b in zip(X[m], Y[m])]).buffer(1.6).buffer(-2.9).buffer(1.1).simplify(.5); tz = tz.difference(lanes.buffer(1.6)).difference(blds.buffer(.9)).difference(HEADL.buffer(10.4))
tz = unary_union([g for g in polys(tz) if g.area > 90]); shapely.prepare(tz)
_ny, _nx = np.mgrid[0:(X.shape[0] - 1) * 2 + 1, 0:(X.shape[1] - 1) * 2 + 1] / 2; SF = map_coordinates(S_, [_ny, _nx], order=1); CG = contourpy.contour_generator(X[0, 0] + _nx * ST, Y[0, 0] + _ny * ST, SF, fill_type='OuterOffset'); beds = []; tr_ = random.Random(3)
def sat(x, y): return map_coordinates(S_, [(np.atleast_1d(y) + 240) / ST, (np.atleast_1d(x) + 330) / ST], order=1)
for k in range(4, 71):
    pp, oo = CG.filled(k * TH, (k + 1) * TH)
    for P_, O_ in zip(pp, oo):
        rr_ = [P_[a:b] for a, b in zip(O_[:-1], O_[1:])]
        g = Polygon(rr_[0], rr_[1:]).buffer(0)
        if not g.intersects(tz): continue
        for q in polys(g.intersection(tz).simplify(.3)):
            if q.area < 9 or q.buffer(-.55).is_empty: continue
            z_ = round((k + .5) * TH, 2); R_, W_ = [], []
            for c in [q.exterior, *q.interiors]:
                p_ = np.asarray(c.coords)[:-1]; e_ = np.roll(p_, -1, 0); mid_ = (p_ + e_) / 2; R_.append([int(round(v * 10)) for v in p_.ravel()]); W_.append([int(v < (k + .75) * TH) for v in sat(mid_[:, 0], mid_[:, 1])])
            beds.append((q, dict(z=z_, r=R_, w=W_, **({'n': 1} if 14 < q.area < 260 and tr_.random() < .2 else {}))))
m = shapely.contains_xy(tz.buffer(-.4), X, Y); T[m] = np.minimum(T[m], S_[m]) - TH * .5 - .5
print('terraces', round(tz.area), 'm2', len(beds), 'beds')
rock_v, rock_f, hole, ledge = voxel_cliffs(T, X, Y, np.where((td < 18) | (shapely.distance(tz, pts) < 1.5), 0, clear), (X > 60) & (X < 128) & (Y > -48) & (Y < 32))
rock_v, rock_f = simplify(rock_v, rock_f, .5); hv, hf_ = simplify(hv, hf_, .6)
rock_f = np.concatenate([rock_f, hf_ + len(rock_v)]); rock_v = np.concatenate([rock_v, hv]); ledge = np.concatenate([ledge, hl])
print('voxel cliffs', len(rock_v), 'vertices', len(rock_f), 'triangles', len(ledge), 'ledge plants')

X2, Y2 = grid(-1200, -960, 1360, 960, 10.0); s2, ds2, dl2 = seafloor(X2, Y2, 10.0)
T2 = np.maximum(np.minimum(dsm(X2, Y2, 3), np.where(Y2 > 212, gorge(X2, Y2), 1e4)), 1.2); st2 = np.clip((np.hypot(*np.gradient(T2, 10)) - .4), 0, 1)
T2 += st2 * fbm(X2, Y2, 70) * 5 * np.minimum(1, dl2 / 50); T2 = np.maximum(T2, 1.2); T2[s2] = -np.minimum(1.5 + ds2[s2] * .11, 40)
for s in highway:   # a shelf for the coast road where it leaves the fine grid
    q_ = np.asarray(s['pts'])
    if not s['cov'] and q_[:, 0].max() < -115 and q_[:, 0].min() > -380 and q_[:, 1].max() < -160:
        l_ = LineString(q_); c_ = np.r_[0, np.cumsum(np.hypot(*np.diff(q_, axis=0).T))]; p_ = shapely.points(X2, Y2); d_ = shapely.distance(l_, p_); r_ = np.interp(shapely.line_locate_point(l_, p_), c_, s['z']); m = (d_ < 13) & (~s2 | (d_ < 6)); T2[m] = r_[m] - .6; m = (d_ >= 13) & (d_ < 40) & ~s2; T2[m] = np.minimum(T2[m], r_[m] + (d_[m] - 9) * 1.5)
X3, Y3 = grid(-7000, -4500, 11000, 8000, 45.0); T3 = dsm(X3, Y3, 1); T3 = np.where(T3 < .6, -30, T3)
_e = np.clip(np.minimum(np.minimum(X2 + 1200, 1360 - X2), np.minimum(Y2 + 960, 960 - Y2)) / 110, 0, 1); _f = map_coordinates(T3, [(Y2 + 4500) / 45, (X2 + 7000) / 45], order=1); T2 = np.where((T2 > 1) & (_f > 1), T2 * _e + (_f + .5) * (1 - _e), T2)   # the two grids meet at the same height
bio = b''
def blob(M, X, Y, st):
    global bio
    q = np.clip(np.round(M * 20), -32768, 32767).astype('<i2'); o = len(bio); bio += q.tobytes()
    return dict(offset=o, nx=M.shape[1], ny=M.shape[0], x0=float(X[0, 0]), y0=float(Y[0, 0]), step=st, scale=.05)
terr = dict(core=blob(T, X, Y, ST), mid=blob(T2, X2, Y2, 10.0), far=blob(T3, X3, Y3, 45.0))
def raw(a, t):
    global bio
    bio += b'\0' * (-len(bio) % 4); o = len(bio); a = a.astype(t); bio += a.tobytes(); return dict(offset=o, n=int(a.size))
_d, _i = cavity[0].query(rock_v.astype(np.float32) * .02, workers=-1); _q = np.where(_d < 1.5, cavity[1][_i], .8); print('relief', np.percentile(_q, [5, 25, 50, 75, 95]).round(2))
rock = dict(scale=.02, pos=raw(rock_v, '<i2'), idx=raw(rock_f, '<u4'), hole=raw(hole, 'u1'), cav=raw(np.clip((_q + 3) / 4.2 * 255, 0, 255).astype(np.uint8), 'u1'))
def ground(x, y):
    x, y = np.atleast_1d(x), np.atleast_1d(y)
    return map_coordinates(TG, [(y + 240) / ST, (x + 330) / ST], order=1, mode='nearest')
def ground2(x, y): return map_coordinates(T2, [(np.atleast_1d(y) + 960) / 10, (np.atleast_1d(x) + 1200) / 10], order=1, mode='nearest')

# ---------- buildings ----------
SPECIAL = {'Collegiata di Santa Maria Maddalena': 'collegiata', 'San Salvatore de Birecto': 'birecto', 'Torre dello Ziro': 'ziro',
           'Santuario di Santa Maria del Bando': 'bando', 'Luna Rossa': 'skip', 'Duomo di Amalfi': 'duomo'}   # the Carmine has no name on its footprint, so it is picked out by position below
passages = [s for s in segs if s['cov']]
opens = unary_union([LineString(s['pts']).buffer(s['w'] / 2 - .15, cap_style='flat') for s in segs if not s['cov'] and not s['bridge']])
opens = opens.union(stair_zone)
roadclear = unary_union([LineString(s['pts']).buffer(3.6, cap_style='flat') for s in highway if not s['cov']])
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
    if g.centroid.within(ONFACE): continue
    if g.distance(Point(-86, 216)) < 1 and g.area > 150: carmine = ring(polys(g)[0].exterior); continue
    if kind:
        zz = (ground if incore else ground2)(c.x, c.y)[0]
        special[kind] = dict(ring=ring(polys(g)[0].exterior), z=round(float(zz), 2), c=[round(c.x, 2), round(c.y, 2)])
        if kind == 'birecto':
            back = polys(g)[0].intersection(Polygon([bat(-9, -3), bat(30, -3), bat(30, -60), bat(-9, -60)])); q = LineString(tunnel['pts'])
            special[kind].update(o=BO.tolist(), a=BA, ring=ring(polys(back)[0].exterior), low=[ring(r.exterior) for r in polys(back.difference(q.buffer(2.45, cap_style='square')))], road=[[round(float(v), 2) for v in (*a, b)] for a, b in zip(tunnel['pts'], tunnel['z'])])
        continue
    rnd = random.Random(int(hashlib.md5(p['id'].encode()).hexdigest()[:8], 16)); town = box(-150, -130, 100, 185).contains(c)
    for q in polys(g):
        q = q.simplify(.15)
        if incore:
            q = q.difference(opens).difference(roadclear)
            q = unary_union([r.buffer(-.25).buffer(.25, join_style='mitre') for r in polys(q)])
        big = box(50, 20, 80, 58).contains(c) and g.area > 400   # the pink palazzo beside the church: one long front, as photographed
        for r in polys(q):
            for cell in cells(r, rnd, 9999 if big else 190 if town else 420):
                if cell.area < 7: continue
                cx = np.array(cell.exterior.coords); gz = (ground if incore else ground2)(cx[:, 0], cx[:, 1]); lo, hi = float(gz.min()), float(gz.max())
                cc = cell.centroid
                if town and lo > 15: fl = rnd.choice([2, 2, 2, 3, 3]) if cell.area > 45 else rnd.choice([1, 1, 2, 2])
                elif town: fl = rnd.choice([2, 2, 3, 3, 3, 4]) if cell.area > 45 else rnd.choice([1, 2, 2, 3])
                else: fl = rnd.choice([1, 2, 2, 3]) if cell.area < 260 else 3
                if box(-45, -30, 62, 45).contains(cc) and cell.area > 40: fl = max(fl, 4 if rnd.random() < .5 else 3)
                top = lo + 3.15 * fl if hi - lo < 3 else max(lo + 3.15 * fl, hi + 3.15 * rnd.choice([1, 1, 2]))
                if not town: mid = float((ground if incore else ground2)(cc.x, cc.y)[0]); top = max(mid + 3.15 * min(fl, 2), lo + 3.6)
                top = min(top, lo + (16 if incore and lo > 15 else 24)) + rnd.uniform(-.3, .5)
                # stay clear beneath: highway-side buildings rise above the road
                rec = dict(z0=round(lo - 1.2, 2), g=round(lo, 2), top=round(top, 2), s=rnd.randrange(1 << 16), t=int(town), c=int(incore))
                if big: rec['pal'] = 1; rec['top'] = round(max(hi + 5.4, lo + 15), 2); print('palazzo', round(c.x), round(c.y), round(g.area), lo, hi, rec['top'])
                cut = []
                if incore:
                    for s in passages:
                        L = LineString(s['pts'])
                        if s is beachway:
                            c0, c1 = np.array(L.coords[0]), np.array(L.coords[-1]); v = (c1 - c0) / np.hypot(*(c1 - c0)); B_ = LineString([c0 - v * 1.2, c1 + v * 1.2]).buffer(2.6, cap_style='flat')
                            if B_.intersection(cell).area > 1 and cc.y < -4.5: cut.append((B_, 0, 9.15))
                            continue
                        if s is mermaid:
                            a_, b_ = np.array([7.5, -1.5]), np.array([9.98, -11.25]); B_ = LineString([a_ - (b_ - a_) * .1, b_ + (b_ - a_) * .1]).buffer(2.35, cap_style='flat')
                            if B_.intersection(cell).area > 1 and cc.y < 2: cut.append((B_, 0, 8.6))
                            continue
                        if L.intersects(cell):
                            cum = np.r_[0, np.cumsum(np.hypot(*np.diff(s['pts'], axis=0).T))]; I = L.intersection(cell)
                            zs = [np.interp(L.project(Point(a)), cum, s['z']) for part in getattr(I, 'geoms', [I]) for a in part.coords]
                            h = 8.2 if s['cls'] in ('primary',) else 3.4 if s['w'] > 4 else 2.75
                            cut.append((L.buffer(5.6, cap_style='flat') if s['cls'] == 'primary' else L.buffer(s['w'] / 2 - (.0 if s['w'] > 4 else .2), cap_style='square'), min(zs), max(zs) + h))
                if cut:
                    zc = max(k for _, _, k in cut); low = cell
                    for bf, _, _ in cut: low = low.difference(bf)
                    rec['zc'] = round(zc, 2); rec['top'] = round(max(rec['top'], zc + 3.0), 2)
                    rec['low'] = [rings(r2) for r2 in polys(low)]
                if cell.distance(piazza) < 9: rec['old'] = 2 if box(-6, -14, 20, 3).contains(cc) or (box(-19, -14, 0, -3).contains(cc)) else 1   # weathered cream and faded pink with green shutters, as photographed
                if rec.get('old') and cell.area > 40: rec['top'] = round(max(rec['top'], rnd.uniform(16.8, 19.4) if rec['old'] == 1 else 15.6), 2)   # the square is closed in by three and four storeys
                rec['r'] = rings(cell); out.append(rec)
                if town: walls.append((cell, rec))
special['beachway'] = dict(road=[[round(float(v), 2) for v in (*a, b)] for a, b in zip(beachway['pts'], beachway['z'])])
special['walkway'] = walkway
for o in out:   # the long front beside the clock carries one cornice and attic
    if any(Polygon(o['r'][0]).contains(Point(p)) for p in ((4.5, 20), (14, 21))): o['top'] = 19.1; o['pz'] = 1
special['rampart'] = dict(arches=[[*map(lambda v: round(float(v), 2), DL.interpolate(t).coords[0]), r] for t, r in RAMP], quay=ring(quay.exterior), z=QZ)
# long white building against the road wall at the car park (missing from the map, plain in every photograph)
tc = np.linspace(on_deck(-38.2), on_deck(-23.6), 7); cp = Polygon([seaside(t, 3.45) for t in tc] + [seaside(t, 7.4) for t in tc[::-1]]).buffer(0)
out.append(dict(z0=2.0, g=3.05, top=11.9, s=4242, t=1, c=1, cp=1, r=[ring(cp.exterior)])); print('car park building', cp.area)
print('building cells', len(out), 'with passages', sum('zc' in o for o in out), 'special', list(special))

# ---------- the belvedere: the south range of the piazza is roofed by a paved terrace level with the coast road ----------
_road = LineString([p for s in highway for p in np.asarray(s['pts']) if s['bridge'] and -45 < p[0] < 75]) if False else unary_union([s['g'] for s in highway if s['bridge']]).intersection(box(-45, -60, 75, 20)); cells = []
for o in out:
    g = Polygon(o['r'][0]).buffer(0); c = g.representative_point()
    if o.get('old') and box(-5.5, -14, 42, 3).contains(c) and g.distance(_road) < 7 and g.centroid.y < 2.4: o['bel'] = 1; o['old'] = 2; o['top'] = 13.3; cells.append(g)
    elif o.get('old') and Point(31, 9).distance(g.centroid) < 5: o['top'] = 21.6
    elif o.get('old') == 2: o['old'] = 1; o['top'] = 17.4   # the house closing the west end
    if g.exterior.distance(LineString(backpath)) < 3 and c.x < -96 and c.y > 150: o['cream'] = 1   # smooth cream house with red-brown frames behind the playground
    if o['top'] > 20 and Point(-102, -166.3).distance(g.centroid) < 5: o['top'] = 19.4   # low pavilion above the hairpin
    if g.buffer(.5).contains(Point(-100, 142)): o['top'] = 33.0; o['cream'] = 2
    if g.distance(Point(-54, 66)) < 6 and max(g.exterior.distance(Point(p)) for p in [(-54, 72)]) < 3 and c.x < -48 or g.exterior.distance(Point(-60, 76.5)) < 1.2: o['sch'] = 1
belv = unary_union(cells).buffer(.02); belv = belv.union(belv.buffer(4.5).intersection(_road.buffer(6))).difference(_road.buffer(3.28, cap_style=2)).difference(LineString([p for p, _ in DECKS[:3]]).buffer(1.2, cap_style=2)).difference(unary_union([Polygon(o['r'][0]).buffer(.02) for o in out if not o.get('bel') and Polygon(o['r'][0]).distance(belv) < 6])); belv = max(getattr(belv, 'geoms', [belv]), key=lambda g: g.area).buffer(-.25, join_style=2).buffer(.25, join_style=2).simplify(.12); print('belvedere', round(belv.area), [round(v) for v in belv.bounds], 'cells', len(cells), 'school', [(o['s'], o['top']) for o in out if o.get('sch')])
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
        if s is tunnel: continue   # its lamps hang on the walls, above the doorways
        if s['cov']:
            lamps.append([p.x, p.y, zz + (5.85 if s['cls'] == 'primary' else 2.95 if s is mermaid else 2.45), 0, 0, 2]); continue
        if s['cls'] in ('primary', 'tertiary') or s['bridge']:
            e = np.array([p.x, p.y]) + nrm * -(s['w'] / 2 + .35); lamps.append([*e, zz + 4.1, *nrm, 1]); continue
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
lamps = [l for l in lamps if not (l[5] == 1 and -8 < l[0] < 48 and l[2] > 16)]   # here the lamps stand on the belvedere side
_bl = _road if _road.geom_type == 'LineString' else shapely.line_merge(_road)
for x in (2.1, 14.8, 29.2):   # three, on the town side of the road, as in the street photographs
    p = nearest_points(_bl, Point(x, -4))[0]; q = nearest_points(belv.buffer(-1.0), p)[0]; lamps.append([q.x, q.y, 13.6 + 4.1, 0, 1, 1])
for sq, zz, side in ((terrace, TZ, _d), (playsq, PLAYZ, _d)):   # squares: along the edge above Via dei Dogi
    e = sq.buffer(-.75).exterior; k = 0
    for t in np.arange(1.5, e.length, 1.0):
        p = e.interpolate(t)
        if _dl.distance(p) < 5.2 and far_enough(p.x, p.y, zz + 4.1, 9.5): lamps.append([p.x, p.y, zz + 4.1, 0, 1, 1])
lamps = [l for l in lamps if not (l[5] != 2 and LineString([(-13, 50), (-16, 57), (-21, 65)]).distance(Point(l[0], l[1])) < 4.5) and not (_wl.distance(Point(l[0], l[1])) < 6 and -16 < l[1] < 66 and l[2] > 20.9)]
for t in (tB - 14, (tB + tC) / 2, tD + 9, tD + 24): p = beside(t, WO + .55); lamps.append([round(float(p[0]), 2), round(float(p[1]), 2), round(float(np.interp(t, np.r_[ts_, tC, tD], np.r_[h_, LZ, SQ])) + 4.1, 2), 0, 1, 1])
lamps = [l for l in lamps if not (l[5] == 3 and math.hypot(l[0] - 9.2, l[1] - 7.3) < 3)]   # the middle of the square is open
_t0, _t1 = arch0(cum_deck), DL.project(Point(10.55, -13.4)); ARC = sorted([(_t0, 3.75, 1), ((_t0 + _t1) / 2, 3.25, 0), (_t1, 3.25, 1)] + [(_t0 - .5 - 8.1 * k, 3.25, 0) for k in range(1, 9)] + [(_t1 + 8.1 * k, 3.25, int(k > 3)) for k in range(1, 12)])
special['arcade'] = [[*[round(float(v), 2) for v in DL.interpolate(t).coords[0]], r, o_] for t, r, o_ in ARC if t > 1]   # one arch stands in front of each passage from the piazza, the rest are spaced from those
ph = arch0(cum_deck)   # sconces on the arcade piers, facing the beach
for (ta_, ra_, _), (tb_, rb_, _) in zip(ARC, ARC[1:]):
    t = (ta_ + ra_ + tb_ - rb_) / 2;
    if t < 1: continue
    q, q1 = DL.interpolate(t), DL.interpolate(t + .5); d = np.array([q1.x - q.x, q1.y - q.y]); d /= np.hypot(*d); o = np.array([d[1], -d[0]])
    if -45 < q.x < 62: e = np.array([q.x, q.y]) + o * 3.62; lamps.append([*e, max(3.0, float(ground(*e)[0])) + 4.2, *o, 4])
for x, y in [(-14, -30), (-2.6, -26), (24, -25), (44, -17)]: lamps.append([x, y, 3.0 + 4.1, 0, 1, 1])   # car park and promenade
for x, y in [(67.2, -23.2), (75.2, -31.2), (98.5, -30.5)]: lamps.append([x, y, QZ + 4.1, 0, 1, 1])   # along the quay
bl = LineString(beachway['pts']); lamps = [l for l in lamps if not (l[5] == 2 and bl.distance(Point(l[:2])) < 2)]   # the passage is lit by uplights at the foot of its walls
for t in (1.6, 4.4, 7.2):
    q, q1 = bl.interpolate(t), bl.interpolate(t + .3); d = np.array([q1.x - q.x, q1.y - q.y]) / .3; zz = float(np.interp(q.y, *zip(*sorted((float(a[1]), float(b)) for a, b in zip(beachway['pts'], beachway['z'])))))
    for sg in (-1, 1): o = np.array([d[1], -d[0]]) * sg; lamps.append([q.x + o[0] * 2.12, q.y + o[1] * 2.12, zz + .12, *o, 5])
lamps = [l for l in lamps if not (yard.buffer(1).contains(Point(l[0], l[1])) and l[2] > 26) and not (td_ := Point(l[0], l[1])).distance(tl_) < 6.5 or l[5] == 2]
lamps += [[106.1, 19.7, 26.95 + 4.1, 1, 0, 1], [106.1, 26.3, 26.95 + 4.1, 1, 0, 1], [83.4, 17.9, 31.6, 0, 1, 2], [96.4, 18.2, 31.6, 0, 1, 2], [-75.3, 214.3, 66.6, -.7, .7, 0], [-51.2, -111.8, 12.7 + 4.1, 0, 1, 1]]
_sea = LineString([(-12, -18.9), (8, -14.1), (53.6, -4.06), (60.7, -6.5), (74.1, -19.1)])   # and none on the sea side from there to the bend
lamps = [l for l in lamps if not (l[5] == 1 and l[2] > 16 and -13 < l[0] < 75 and _sea.distance(Point(l[:2])) < 6 and min((q_ := _sea.interpolate(_sea.project(Point(l[:2])))).y - l[1], 9) > 0)]
_west = LineString([(-51.2, -96.2), (-46.7, -76.5), (-42.4, -56.2), (-38.4, -43.9), (-34.3, -36.3), (-25.2, -25.7), (-12, -18.9)])   # from the belvedere to the tunnel the light comes from brackets on the houses, not posts by the sea
lamps = [l for l in lamps if not (l[5] == 1 and l[2] > 16.5 and _west.distance(Point(l[:2])) < 6 and -92 < l[1] < -18 and l[0] < -12)]   # but one post by the tunnel mouth
for q_ in ((-34.3, -36.3), (-40.3, -49.5)):
    p_ = Point(q_); w_ = min((nearest_points(Polygon(b_['r'][0]).exterior, p_)[0] for b_ in out if b_['top'] > 18), key=p_.distance); n_ = np.array([q_[0] - w_.x, q_[1] - w_.y]); n_ /= np.hypot(*n_); print('bracket', round(w_.x, 1), round(w_.y, 1), round(p_.distance(w_), 1)); lamps.append([w_.x + n_[0] * .75, w_.y + n_[1] * .75, 13.4 + 3.6, *n_, 0])
lamps = [l for l in lamps if not (l[5] == 1 and l[2] < 14 and l[1] < -118 and LR.distance(Point(l[:2])) < 7)] + [[-57.75, -150.4, 10.5, .42, -.91, 0]]   # no posts on the hairpin: one bracket on the wall between its levels
lamps = [l for l in lamps if not (l[5] == 1 and abs(l[0] + 9.2) < 1 and abs(l[1] + 45.7) < 1)] + [[-30.0 + .92 * t + .2, -61.8 + .392 * t - .46, 3.2 + 4.1, 0, 1, 1] for t in (3, 14, 26, 39)]   # along the walk on the beach side of the car park
lamps.append([58.3, -.85, 13.93 + 4.1, 0, 1, 1])   # the fourth: on the town side of the bend, on a pier outside the railing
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
occupied = unary_union([Polygon(o['r'][0]).buffer(1.2) for o in out if o['c']] + [LineString(s['pts']).buffer(s['w'] / 2 + .8) for s in segs] + [piazza, beach, coll.buffer(3), terrace.buffer(1), playsq.buffer(1), *[g.buffer(.8) for _, g in strips], *park] + [Polygon(v['ring']).buffer(2) for v in special.values() if 'ring' in v])
shapely.prepare(occupied); lemons = [l for l in lemons if not occupied.contains(Point(l))]
lemons = [l for l in lemons if not tz.contains(Point(l)) and map_coordinates(sl_, [[(l[1] + 240) / ST], [(l[0] + 330) / ST]], order=1)[0] < 1.0]
for q, b in beds:
    i_ = q.buffer(-.75)
    if i_.is_empty: continue
    for a, b_ in inside(i_, 2.5, rnd, .3):
        if rnd.random() < .86: lemons.append([round(a, 1), round(b_, 1), b['z']])
special['pitch'] = dict(c=[-57.95, 190.55], a=-.685, l=28.9, w=16.6, z=PITZ)
shapely.prepare(ocean); bush = []
for a, b_ in inside(core, 4.0, rnd, .5):
    if occupied.contains(Point(a, b_)) or ocean.contains(Point(a, b_)): continue
    e = 2; sl = math.hypot(*(ground(a + e, b_) - ground(a - e, b_)), *(ground(a, b_ + e) - ground(a, b_ - e))) / 4
    if hole[int(round((b_ + 240) / ST)), int(round((a + 330) / ST))]: continue
    if Point(a, b_).distance(tl_) < 11 or Point(a, b_).distance(HEADL) < 9 or Point(a, b_).distance(Polygon(carmine)) < 4 or math.hypot(a + 80, b_ - 203) < 9 or yard.distance(Point(a, b_)) < 4: continue
    if tz.contains(Point(a, b_)) and rnd.random() > .3 or pit.distance(Point(a, b_)) < 3: continue
    if ground(a, b_)[0] < 5 or sl > 1.9 or rnd.random() < sl * .33: continue
    bush.append([round(a, 1), round(b_, 1)])
# broad-leaved trees over the gardens and lower slopes at the head of the town
trees = []
for a, b_ in inside(Polygon([(-150, 176), (-88, 176), (-84, 215), (-104, 262), (-120, 330), (-200, 330), (-196, 240), (-176, 200)]), 5.2, rnd, .45):
    p_ = Point(a, b_)
    if occupied.contains(p_) or p_.distance(HEADL) < 9.5 or p_.distance(tl_) < 6 or p_.distance(Polygon(carmine)) < 5 or hole[int(round((b_ + 240) / ST)), int(round((a + 330) / ST))]: continue
    sl = math.hypot(ground(a + 2, b_)[0] - ground(a - 2, b_)[0], ground(a, b_ + 2)[0] - ground(a, b_ - 2)[0]) / 4
    if sl > 1.6 or rnd.random() > (.8 if a > -140 else .5): continue
    trees.append([round(a, 1), round(b_, 1), round(float(ground(a, b_)[0]), 1)])
print('broadleaf', len(trees)); lemons = [l for l in lemons if all(math.hypot(l[0] - t[0], l[1] - t[1]) > 2.2 for t in trees)]
groynes = [[[round(a, 1), round(b_, 1)] for a, b_ in g.coords] for g, p in load('infrastructure') if p.get('class') == 'breakwater' and g.geom_type == 'LineString' and g.intersects(core)]
# banks as mapped, carried on to the waterline as photographed; the first runs along the west side, the second along the east
groynes = [[*groynes[0][:2], [8.2, -83.5], [10.5, -90.5]], [*groynes[1], [20.2, -70.2]]]; assert groynes[0][0][0] < groynes[1][0][0]; special['river'] = [list(p) for p in RIVER]
fount = [[round(g.centroid.x, 1), round(g.centroid.y, 1)] for g, p in load('infrastructure') if p.get('class') == 'fountain' and piazza.buffer(4).contains(g.centroid)]
fount = [[19.1, 11.6]]   # set in front of the restaurant at the east end, as in street photographs
print('groynes', groynes, 'fountain', fount, 'parking', [ring(g.exterior) for g in park])
UC = LR.project(Point(-41, -138)); _pp = playsq.buffer(-1).difference(LineString(backpath).buffer(3.2)); _pp = max(getattr(_pp, 'geoms', [_pp]), key=lambda g: g.area); special['squares'] = [dict(ring=ring(terrace.exterior), z=TZ), dict(ring=ring(playsq.exterior), z=PLAYZ, play=ring(_pp.exterior))]; special['belvedere'] = ring(belv.exterior); special['anchor'] = special_anchor; special['seaarch'] = SEAARCH; special['westquay'] = dict(ring=ring(west.exterior), z=WZ, wall=wwall, upper=[[round(float(v), 2) for v in (*LR.interpolate(t).coords[0], np.interp(t, LC, low_road['z']))] for t in np.arange(1, UC + 4, 1.0)])
special['tunnel'] = dict(p=[[round(float(v), 2) for v in (*a, b)] for a, b in zip(tn['pts'], tn['z'])], lid=lid); special['carmine'] = dict(front=[[-86.5, 206.1], [-76.5, 217.5]], z=round(float(settle(np.array([-81.5]), np.array([211.]), np.array([83.12]))[0]), 2)); special['seasteps'] = [[round(float(v), 2) for v in (*a, b)] for a, b in zip(seasteps['pts'], seasteps['z'])]
for o in out:
    q_ = np.mean(np.array(o['r'][0]), axis=0)
    if 82 < q_[0] < 109 and 28 < q_[1] < 50: o['cream'] = 2   # the white convent buildings facing the Collegiata
breakw = [ring(polys(g)[0].exterior) for g, p in load('infrastructure') if p.get('class') == 'breakwater' and g.geom_type == 'Polygon' and g.intersects(region)]
_g = np.hypot(*np.gradient(gaussian_filter(T, 1), ST)); _cm = (_g > 1.25) & (T > 34); _cm = binary_dilation(_cm & (gaussian_filter(_cm.astype(float), 2) > .35), iterations=1); _cd = distance_transform_edt(~_cm) * ST; wood = []; _wr = random.Random(11); streets_near = shapely.distance(unary_union([LineString(s['pts']) for s in open_streets]), pts) < 11
for j in range(4, T.shape[0] - 4, 2):   # woodland crowds the foot, the shelves and the crest of every cliff
    for i in range(4, T.shape[1] - 4, 2):
        a, b_ = X[j, i] + _wr.uniform(-1.9, 1.9), Y[j, i] + _wr.uniform(-1.9, 1.9); q_ = _cd[j, i]
        if T[j, i] < 24 or _g[j, i] > 1.5 or clear[j, i] < 5 or streets_near[j, i] or hole[min(j, hole.shape[0] - 1), min(i, hole.shape[1] - 1)] or _wr.random() > (.85 if q_ < 13 else .34 if q_ < 40 else .10): continue
        p_ = Point(a, b_)
        if occupied.contains(p_) or tz.distance(p_) < 1.5: continue
        wood.append([round(float(a), 1), round(float(b_), 1), round((.55 + _wr.random() * .75) * (1 if q_ < 13 else .8), 2)])
print('wood', len(wood)); print('lemons', len(lemons), 'bush', len(bush), 'breakwaters', len(breakw))

# a flight that meets the side of a path stays level until it is clear of that path's edge
for (x_, y_), lv_ in [((-40.5, 93.6), {1: -.26, 2: -2.15}), ((80.7, 30.7), {1: -.02, 2: -2.65}), ((-55.2, 104.9), {1: -1.6})]:
    s = min((s for s in segs if s['cls'] == 'steps'), key=lambda s: min(np.hypot(*(np.asarray(s['pts'])[k] - [x_, y_])) for k in (0, -1))); fl = np.hypot(*(np.asarray(s['pts'])[0] - [x_, y_])) > 1; P_, Z_ = np.asarray(s['pts'], float), np.array(s['z'], float)
    if fl: P_, Z_ = P_[::-1], Z_[::-1]
    for k, d_ in lv_.items(): Z_[k] = max(Z_[k], Z_[0] + d_)
    if len(lv_) == 2 and x_ > 0: P_[1] = P_[0] + (P_[1] - P_[0]) * 1.2 / np.hypot(*(P_[1] - P_[0]))
    if len(lv_) == 1: e_ = (P_[1] - P_[0]) / np.hypot(*(P_[1] - P_[0])); P_ = np.insert(P_, 1, P_[0] + e_ * 1.12, 0); Z_ = np.insert(Z_, 1, Z_[0] - .02)
    print('level landing', P_[:3].round(1).tolist(), Z_[:4].round(2)); s['pts'], s['z'] = (P_[::-1], Z_[::-1]) if fl else (P_, Z_)
S = [dict(p=[[round(float(a), 2), round(float(b_), 2), round(float(c), 2)] for (a, b_), c in zip(s['pts'], s['z'])], w=s['w'], k=s['cls'], n=s['name'],
          cov=int(s['cov']), br=int(s['bridge']), **({'el': 1} if s.get('el') else {}), **({'deep': 1} if s.get('deep') else {}), **({'wl': [round(float(v), 2) for v in s['wl']], 'wr': [round(float(v), 2) for v in s['wr']]} if 'wl' in s else {})) for s in segs]
cb = ocean.intersection(core).boundary; sr = [[round(q.x + rnd.uniform(-1.5, 1.5), 1), round(q.y + rnd.uniform(-1.5, 1.5), 1), round(rnd.uniform(.5, 1.5), 2)] for g in getattr(cb, 'geoms', [cb]) for t in np.arange(0, g.length, 1.1) for q in [g.interpolate(t)] if 60 < q.x < 150 and q.y < 60 and not beach.buffer(2).contains(q) and q.y > -4 and rnd.random() < .75]
def heap(line, w, h, lo, hi, gap):   # rip-rap: overlapping blocks in a low ridge
    o = []
    for t in np.arange(0, line.length, gap):
        q, q1 = line.interpolate(t), line.interpolate(t + .3); d = np.array([q1.x - q.x, q1.y - q.y]); d = d / (np.hypot(*d) or 1); taper = 1 if line is not spit else min(1, .45 + (line.length - t) / 9)
        for u in np.arange(-w, w + .01, gap): f = max(0, 1 - (u / (w + .6)) ** 2) * h * taper; o.append([round(q.x - d[1] * u * taper + rnd.uniform(-.45, .45), 1), round(q.y + d[0] * u * taper + rnd.uniform(-.45, .45), 1), round(rnd.uniform(lo, hi), 2), round(f - .5 + rnd.uniform(-.25, .25), 2)])
    return o
sr += heap(spit, 4.6, 2.3, .75, 1.25, 1.45) + heap(LineString([(80.5, -43.4), (86, -43.6), (95, -42.4), (104.4, -39.6), (112.3, -28.3), (120, -16.5), (126, -7.5), (125.6, -1)]), 1.9, 1.9, .65, 1.2, 1.4)
lamps = [l for l in lamps if not cp.buffer(.6).contains(Point(l[0], l[1])) or l[2] > 12]
W = dict(origin=[LON0, LAT0], terrain=terr, rock=rock, ledge=[[round(float(v), 1) for v in l] for l in ledge if HEADL.distance(Point(l[0], l[1])) > 9.8], buildings=out, special=special, streets=S, lamps=lamps, terraces=dict(h=TH, beds=[b for _, b in beds]), lemons=lemons, bush=bush, wood=wood, broadleaf=trees, breakwaters=breakw, groynes=groynes, searocks=sr, fountain=fount, parking=[ring(g.exterior) for g in park],
         piazza=ring(piazza.exterior), beach=[ring(b.exterior) for b in beaches])
json.dump(W, open(f'{A.out}/world.json', 'w'), separators=(',', ':')); import gzip; open(f'{A.out}/terrain.dat', 'wb').write(gzip.compress(bio, 9, mtime=0))  # gzip; the app inflates it itself
