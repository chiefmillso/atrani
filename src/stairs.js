import { hex, rng, inRing, clamp } from './util.js';
import { K } from './materials.js';
import { plant } from './piazza.js';
// The stepped lanes, from street photographs: whitewashed risers and edges, grey setts in pale mortar with a strip of dark lava down one side,
// walls capped in stone or scrolled iron railings on the open side, vaulted passages under the houses, pots and climbers against the walls.
const LIME = hex('#e6e1d5'), SETT = hex('#a19a8c'), LAVA = hex('#57544f'), COPE = hex('#b5aa95'), WALL = hex('#ddd6c8'), IRON = hex('#1f2426'), STONE = hex('#9b9284');
const open = (s) => s.k === 'steps' && !s.cov && !s.br && !s.el;
const lerp3 = (a, b, t, z) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z ?? a[2] + (b[2] - a[2]) * t];
/** Number of steps between two points of a flight. */
const count = (a, b) => Math.max(1, Math.min(Math.round(Math.abs(b[2] - a[2]) / .17), Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .16)));

/** Buildings near a point, and the surface of the open flights, both looked up by grid. */
export function townIndex(W) {
  if (W._ix) return W._ix; const C = 8, key = (x, y) => Math.floor(x / C) + ',' + Math.floor(y / C), B = new Map(), F = new Map(), put = (m, x0, y0, x1, y1, v) => { for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(y0 / C); j <= Math.floor(y1 / C); j++) { const k = i + ',' + j; m.has(k) ? m.get(k).push(v) : m.set(k, [v]); } };
  for (const b of W.buildings) { const xs = b.r[0].map((p) => p[0]), ys = b.r[0].map((p) => p[1]); put(B, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), b); }
  for (const s of W.streets) if (open(s)) for (let i = 1; i < s.p.length; i++) { const a = s.p[i - 1], b = s.p[i], h = s.w / 2 + .2; put(F, Math.min(a[0], b[0]) - h, Math.min(a[1], b[1]) - h, Math.max(a[0], b[0]) + h, Math.max(a[1], b[1]) + h, [a, b, h]); }
  /** Height of the open flight at a point, or -1e9 where there is none. */
  const flight = (x, y) => { let z = -1e9; for (const [a, b, h] of F.get(key(x, y)) || []) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < .05) continue; const t = ((x - a[0]) * dx + (y - a[1]) * dy) / l / l; if (t < -.02 || t > 1.02 || Math.abs((x - a[0]) * dy - (y - a[1]) * dx) / l > h) continue; z = Math.max(z, a[2] + (b[2] - a[2]) * clamp(t)); } return z; };
  /** The house standing at a point at height z; `solid` ignores passages cut through it. */
  const house = (x, y, z = 1e9) => (B.get(key(x, y)) || []).find((b) => (z === 1e9 || b.top > z) && inRing(x, y, b.r[0]) && (!b.low || z > b.zc || b.low.some((r) => inRing(x, y, r[0]))));
  /** Distance from an edge point along n to the wall of the next house, up to m. */
  const gap = (x, y, z, n, m = .75) => { for (let d = -.3; d < m; d += .04) if (house(x + n[0] * d, y + n[1] * d, z)) return d - .02; return null; };
  const over = (x, y, z) => (B.get(key(x, y)) || []).find((b) => b.low && b.zc > z + 1.8 && inRing(x, y, b.r[0]) && !b.low.some((r) => inRing(x, y, r[0])));
  return (W._ix = { flight, house, over, gap });
}
/** A bar of rectangular section between two points, w across and h high, standing on the line. */
function beam(g, p, q, w, h, col, kind) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < .01) return; const nx = -(q[1] - p[1]) / l * w / 2, ny = (q[0] - p[0]) / l * w / 2, P = (o, s, u) => [o[0] + nx * s, o[1] + ny * s, o[2] + u]; g.quad(P(p, -1, h), P(q, -1, h), P(q, 1, h), P(p, 1, h), col, kind); g.quad(P(p, 1, 0), P(q, 1, 0), P(q, -1, 0), P(p, -1, 0), col, kind); for (const [s, a, b] of [[-1, p, q], [1, q, p]]) g.quad(P(a, s, 0), P(b, s, 0), P(b, s, h), P(a, s, h), col, kind); g.quad(P(p, 1, 0), P(p, -1, 0), P(p, -1, h), P(p, 1, h), col, kind); g.quad(P(q, -1, 0), P(q, 1, 0), P(q, 1, h), P(q, -1, h), col, kind); }
/** One stretch of steps between the edges R0-R1 (right) and L0-L1 (left). */
export function steps(vis, T, s, R0, R1, L0, L1, off, dz, r) {
  const mid0 = lerp3(R0, L0, .5), mid1 = lerp3(R1, L1, .5), m = count(mid0, mid1), len = Math.hypot(mid1[0] - mid0[0], mid1[1] - mid0[1]) || 1, rise = Math.abs(dz) / m, up = dz > 0, go = len / m, f = [(mid1[0] - mid0[0]) / len * (up ? 1 : -1), (mid1[1] - mid0[1]) / len * (up ? 1 : -1)], nose = Math.min(.085, go * .3), lip = .022, side = s.p[0][0] * 7 % 2 > 1 ? .84 : .16, plain = s.deep || s.w > 4 || Math.hypot(mid0[0], mid0[1]) > 190;
  for (let q = 0; q < m; q++) {
    const z = R0[2] + dz * (up ? q + 1 : q) / m, zp = z - rise, tF = (up ? q : q + 1) / m, tB = (up ? q + 1 : q) / m, F = (o, k) => { const a = lerp3(R0, R1, tF, z), b = lerp3(L0, L1, tF, z), p = lerp3(a, b, o, z); return [p[0] + f[0] * k, p[1] + f[1] * k, z]; }, Bk = (o) => lerp3(lerp3(R0, R1, tB, z), lerp3(L0, L1, tB, z), o, z), dn = (p, h) => [p[0], p[1], p[2] - h];
    const top = (a, b, c, d, cl, k) => (up ? vis.quad(a, b, c, d, cl, k) : vis.quad(d, c, b, a, cl, k)), v = .86 + r() * .24, sett = SETT.map((c) => c * v);
    // right to left as seen along the street; `up` keeps the faces turned outwards
    top(F(0, nose), Bk(0), Bk(plain ? 1 : side), F(plain ? 1 : side, nose), side < .5 && !plain ? LAVA.map((c) => c * v) : sett, K.STEP); if (!plain) top(F(side, nose), Bk(side), Bk(1), F(1, nose), side < .5 ? sett : LAVA.map((c) => c * v), K.STEP);
    const lime = LIME.map((c) => c * (.93 + r() * .09)); top(F(0, -lip), F(0, nose), F(1, nose), F(1, -lip), lime, K.LIME); const front = (a, b, h0, h1, k) => (up ? vis.quad(dn(b, h1), dn(a, h1), dn(a, h0), dn(b, h0), lime, k) : vis.quad(dn(a, h1), dn(b, h1), dn(b, h0), dn(a, h0), lime, k));
    front(F(0, -lip), F(1, -lip), 0, .035, K.STEP); front(F(0, 0), F(1, 0), .035, rise + .01, K.STEP); vis.quad(dn(F(0, -lip), .035), dn(F(1, -lip), .035), dn(F(1, 0), .035), dn(F(0, 0), .035), SETT, K.PLAIN);
    for (const [o, sg] of [[0, -1], [1, 1]]) { const a = F(o, 0), b = Bk(o), low = s.deep ? 2.6 : s.el ? zp - .3 : Math.min(zp - .4, T.height(a[0] + off[0] * sg * .5, a[1] + off[1] * sg * .5) - .3); vis.wall(up === (o === 0) ? a : b, up === (o === 0) ? b : a, low, z, s.deep ? STONE : WALL, s.deep ? K.STONE : K.PLASTER); }
  }
}
/** What stands along the edges of a flight: a limewashed foot on the house walls, and a capped wall or iron railing where the ground falls away. */
export function edges(W, vis, T, s, i, L, R, off, gate) {
  const ix = townIndex(W), P = s.p; if (s.deep || s.el || s.w > 2.6 || Math.hypot(P[0][0], P[0][1]) > 260) return;
  for (const [E, sg] of [[R, -1], [L, 1]]) {
    const a = E[i], b = E[i + 1], n = [off[0] * sg, off[1] * sg], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .1) continue; const N = Math.max(1, Math.round(l / .9)), h0 = rng(Math.round(Math.abs(P[0][0] * 31 + P[0][1] * 17)) + (sg > 0 ? 5 : 0))(), iron = h0 < .42; let run = null; const flush = (e) => { if (!run) return; const p = run, q = e; run = null; if (Math.hypot(q[0] - p[0], q[1] - p[1]) > .5) (iron ? railing : capped)(vis, p, q); };
    for (let j = 0; j < N; j++) { const p = lerp3(a, b, j / N), q = lerp3(a, b, (j + 1) / N), m = lerp3(p, q, .5), wall = ix.gap(m[0], m[1], m[2] + .5, n), wide = ix.house(m[0] + n[0] * .8, m[1] + n[1] * .8, m[2] + 1);
      if (wall !== null) { flush(p); const o = (c, u, h) => [c[0] + n[0] * u, c[1] + n[1] * u, c[2] + h], ga = ix.gap(p[0], p[1], p[2] + .5, n) ?? wall, gb = ix.gap(q[0], q[1], q[2] + .5, n) ?? wall, face = (u, v, h0, h1) => { const A = o(p, u, h0), B = o(q, v, h0), C = o(q, v, h1), E1 = o(p, u, h1); vis.quad(...(sg < 0 ? [B, A, E1, C] : [A, B, C, E1]), LIME, K.PLASTER); }; // a low kerb fills the gap to the wall, and the wall is limed to knee height
        if (wall > .05) { face(-.02, -.02, -.3, .1); vis.quad(o(p, -.02, .1), o(q, -.02, .1), o(q, gb, .1), o(p, ga, .1), LIME, K.LIME); } face(ga - .03, gb - .03, -.3, .42); vis.quad(o(p, ga - .03, .42), o(q, gb - .03, .42), o(q, gb + .04, .42), o(p, ga + .04, .42), LIME, K.PLASTER); continue; }
      const drop = T.height(m[0] + n[0] * .75, m[1] + n[1] * .75) < m[2] - .7, near = Math.max(ix.flight(m[0] + n[0] * .7, m[1] + n[1] * .7)) > m[2] - .6;
      if (!drop || wide || near || gate(...m, s) || gate(...lerp3(a, b, (j + .1) / N), s) || gate(...lerp3(a, b, (j + .9) / N), s)) { flush(p); continue; } run ||= p; }
    flush(b);
  }
}
function capped(vis, p, q) { const D = (c, h) => [c[0], c[1], c[2] + h]; beam(vis, D(p, -.35), D(q, -.35), .28, 1.2, WALL, K.PLASTER); beam(vis, D(p, .85), D(q, .85), .4, .09, COPE, K.PLASTER); }
function railing(vis, p, q) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), D = (c, h) => [c[0], c[1], c[2] + h], u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], sl = (q[2] - p[2]) / l; beam(vis, D(p, -.3), D(q, -.3), .26, .42, LIME, K.PLASTER); beam(vis, D(p, .22), D(q, .22), .03, .03, IRON, K.PLAIN); beam(vis, D(p, 1.0), D(q, 1.0), .055, .035, IRON, K.PLAIN);
  const n = Math.max(2, Math.round(l / .15)); for (let k = 0; k <= n; k++) { const c = lerp3(p, q, k / n), w = k === 0 || k === n || k % 12 === 0 ? .018 : .008; for (const [x, y] of [[u[0] * w, u[1] * w], [-u[1] * w, u[0] * w]]) vis.quad([c[0] - x, c[1] - y, c[2] + .1], [c[0] + x, c[1] + y, c[2] + .1], [c[0] + x, c[1] + y, c[2] + 1.0], [c[0] - x, c[1] - y, c[2] + 1.0], IRON, K.PLAIN); if (k < n) for (const h of [.84, .38]) { const o = lerp3(p, q, (k + .5) / n), R = .062, pt = (t, r) => [o[0] + u[0] * Math.cos(t) * r, o[1] + u[1] * Math.cos(t) * r, o[2] + h + Math.sin(t) * r + Math.cos(t) * r * sl]; for (let j = 0; j < 11; j++) { const t = j / 11 * 6.283, v = (j + 1) / 11 * 6.283; vis.quad(pt(t, R), pt(v, R), pt(v, R - .014), pt(t, R - .014), IRON, K.PLAIN); } } } }
/** Barrel vaults over the passages that run beneath the houses, with a rounded mouth at each end. */
function vaults(W, vis) {
  const ix = townIndex(W); for (const s of W.streets) { if (!s.cov || s.w > 3 || !['steps', 'footway'].includes(s.k)) continue; const Q = []; for (let i = 1; i < s.p.length; i++) { const a = s.p[i - 1], b = s.p[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / .25)); for (let j = i > 1 ? 1 : 0; j <= n; j++) Q.push(lerp3(a, b, j / n)); }
    const S = Q.map((p, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, o = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], h = ix.over(p[0], p[1], p[2]); if (!h) return null; const side = (sg) => { for (let d = .5; d < 2.3; d += .1) { const x = p[0] + o[0] * d * sg, y = p[1] + o[1] * d * sg; if (!ix.over(x, y, p[2])) return d + .02; } return 0; }, wl = side(1), wr = side(-1); if (!wl || !wr) return null; const crown = Math.min(h.zc - .06, p[2] + 3.1), rs = Math.min((wl + wr) / 2, crown - p[2] - 1.75); return rs < .25 ? null : { p, o, wl, wr, crown, rs, top: h.zc }; });
    const M = 16, nrm = (e, k) => { const t = Math.PI * k / 16; return [-e.o[0] * Math.cos(t), -e.o[1] * Math.cos(t), -Math.sin(t)]; }, at = (e, k) => { const t = Math.PI * k / M, w = (e.wl + e.wr) / 2, m = (e.wl - e.wr) / 2, u = m + Math.cos(t) * w; return [e.p[0] + e.o[0] * u, e.p[1] + e.o[1] * u, e.crown - e.rs + Math.sin(t) * e.rs]; }, c = hex('#d8d0bf');
    S.forEach((e, i) => { const g = S[i + 1]; if (!e) return; if (g) for (let k = 0; k < M; k++) vis.quad(at(e, k), at(e, k + 1), at(g, k + 1), at(g, k), c, K.PLASTER, nrm(e, k), nrm(e, k + 1), nrm(g, k + 1), nrm(g, k));
      if (!g || !S[i - 1]) for (let k = 0; k < M; k++) { const a = at(e, k), b = at(e, k + 1); vis.quad(a, b, [b[0], b[1], e.top + .05], [a[0], a[1], e.top + .05], c, K.PLASTER); } }); }
}
/** Terracotta pots standing on the treads and climbers trained up the walls. */
function greenery(W, vis) {
  const ix = townIndex(W), r = rng(515), RED = [['#c0262d', '#d8453a'], ['#d86a8a', '#f0d9dd'], ['#f1efe8'], ['#e2a83a', '#d8453a'], []], TERRA = hex('#a4603f'), LEAF = ['#3f5f24', '#4f7230', '#33501f', '#5d7d35'].map(hex), BLOOM = ['#c2286e', '#d43f84', '#a81f63'].map(hex);
  for (const s of W.streets) if (open(s) && s.w < 2.6 && Math.hypot(s.p[0][0], s.p[0][1]) < 230) for (let i = 1; i < s.p.length; i++) { const a = s.p[i - 1], b = s.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dz = b[2] - a[2]; if (l < .8) continue; const m = count(a, b), o = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    for (let t = .3; t < l - .2; t += .75) { if (r() > .3) continue; const sg = r() < .5 ? 1 : -1, q = Math.min(m - 1, Math.floor(t / l * m)), c = lerp3(a, b, Math.abs(dz) > .12 ? (q + .5) / m : t / l), z = Math.abs(dz) > .12 ? a[2] + dz * (dz > 0 ? q + 1 : q) / m : c[2], P = (d) => [c[0] + o[0] * d * sg, c[1] + o[1] * d * sg], w = P(s.w / 2), gp = ix.gap(w[0], w[1], z + .6, [o[0] * sg, o[1] * sg], .45); if (gp === null) continue; const D = s.w / 2 + gp; const go = l / m, k = Math.min(.62, .36 + r() * .3, Math.abs(dz) > .12 ? go * 1.7 : 1), [x, y] = P(Math.min(s.w / 2, D) - .27 * k - .05);
      vis.lathe(x, y, [[.16 * k, z], [.24 * k, z + .34 * k], [.27 * k, z + .35 * k], [.27 * k, z + .43 * k], [.22 * k, z + .43 * k], [0, z + .4 * k]], 10, TERRA, K.ROOF); plant(vis, x, y, z + .4 * k, .4 * k, (.5 + r() * .7) * k * 1.3, Math.round(130 * k + 30), RED[Math.floor(r() * 5)], .22);
      if (r() < .13) { const H = 2 + r() * 1.8, W0 = .5 + r() * .5, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], bl = r() < .6; for (let j = 0; j < 420; j++) { const v = Math.pow(r(), .7), spread = (.12 + W0 * v * v) * (1 + .3 * Math.sin(v * 9 + i)), e = (r() - .5) * 2 * spread, off = D - .05 - r() * .2 * (.4 + v), [X, Y] = P(off), zz = z + .3 + v * H, sz = .05 + r() * .05, an = r() * 6.283, cs = Math.cos(an) * sz, sn = Math.sin(an) * sz, tl = (r() - .5) * sz, cc = (bl && v > .35 && r() < .45 ? BLOOM[Math.floor(r() * 3)] : LEAF[Math.floor(r() * 4)]).map((q) => q * (.6 + r() * .6)), V = (h, g, d) => [X + u[0] * (e + h) - o[0] * sg * d, Y + u[1] * (e + h) - o[1] * sg * d, zz + g]; vis.quad(V(-cs, -sn, 0), V(sn * .6, -cs * .6, tl), V(cs, sn, tl), V(-sn * .6, cs * .6, 0), cc, K.PLAIN); } } } }
}
export function buildStairs(W, vis) { vaults(W, vis); greenery(W, vis); }
