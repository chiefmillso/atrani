import * as THREE from 'three';
import { hex, inRing } from './util.js';
import { K } from './materials.js';
const WHITE = hex('#efe9dc'), CREAM = hex('#e6dcc6'), TUFA = hex('#a58a68'), GREY = hex('#8d867a'), IRON = hex('#2a2c2c'), MAJ = hex('#b9a04a'), MAJG = hex('#4f7f57'), DARK = hex('#2b2620');
const arc = (r, z, n = 8, k = 1) => Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * Math.PI / 2; return [Math.cos(t) * r, z + Math.sin(t) * r * k]; });

export function buildLandmarks(W, T, vis, col, inst) {
  const both = (f) => { f(vis); f(col); };
  collegiata(W.special.collegiata, vis, both, T, inst); birecto(W.special.birecto, vis, both, T); beachway(W.special.beachway, vis, both); ziro(W.special.ziro, vis, both, T); bando(W.special.bando, vis, both, T);
  { const d = W.special.duomo; both((g) => { g.prism(d.ring, d.z - 4, d.z + 15, CREAM, K.PLASTER, hex('#a8623f'), K.TILE); }); vis.box(d.c[0] + 26, d.c[1] + 16, d.z, d.z + 24, 7, 7, .15, WHITE, K.PLASTER); vis.lathe(d.c[0] + 26, d.c[1] + 16, [[2.6, d.z + 24], [2.6, d.z + 29], ...arc(2.6, d.z + 29, 6, 1.4)], 16, MAJG, K.MAJOLICA); }
  { let q = 5; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647); for (const [x, y, r, z] of W.searocks) both((g) => { const c = hex(['#5d574e', '#6e675c', '#4f4a43', '#7b7468'][Math.floor(rnd() * 4)]); if (g === vis) boulder(g, x, y, z ?? .1 + rnd() * .5, r, rnd, c); }); }
  headland(W.special.rampart, vis, both);
  W.groynes.forEach((l, i) => both((g) => groyne(l, g, T, i ? -1 : 1))); riverMouth(W, vis, both); for (const r of W.breakwaters) both((g) => rocks(r, g)); westQuay(W.special.westquay, vis, both, T); belvedere(W, vis, both, col); school(vis, both, inst); anchor(W.special.anchor, vis, col);
}
function rocks(ring, g) { const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]); let s = 5; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let x = Math.min(...xs); x < Math.max(...xs); x += 2.1) for (let y = Math.min(...ys); y < Math.max(...ys); y += 2.1) { const a = x + rnd(), b = y + rnd(); if (inRing(a, b, ring)) { let e = 1e9; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dy = q[1] - p[1], t = Math.min(1, Math.max(0, ((a - p[0]) * dx + (b - p[1]) * dy) / (dx * dx + dy * dy))); e = Math.min(e, Math.hypot(a - p[0] - dx * t, b - p[1] - dy * t)); }); // a ridge about 2.5 m clear of the sea
      boulder(g, a, b, Math.min(1.7, -1 + e * .62) + (rnd() - .5) * .7, 1.15 + rnd() * .75, rnd, hex(['#c9c0b1', '#b5ab9c', '#d6cec0', '#a69d8f'][Math.floor(rnd() * 4)]), K.BLOCK); } } }
/** The sailors' monument: a rusted Admiralty-pattern anchor upright on the rock, its stock folded down and leaning towards the sea. */
function anchor([X, Y, Z], vis, col) {
  const RUST = hex('#5b3226'), RUSTD = hex('#43261e'), A = 4.0, d = [Math.cos(A), Math.sin(A)], n = [-d[1], d[0]], P = (u, v, h) => [X + d[0] * u + n[0] * v, Y + d[1] * u + n[1] * v, Z + h]; // u runs along the arms, positive to seaward
  // sweep an elliptical section along a path of [u, v, h, half thickness in the arm plane, half width across it]
  const sweep = (S, m = 8, c = RUST) => { const R = S.map((s, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], tu = b[0] - a[0], th = b[2] - a[2], l = Math.hypot(tu, th) || 1; return Array.from({ length: m }, (_, k) => { const t = (k + .5) / m * Math.PI * 2; return P(s[0] - th / l * Math.cos(t) * s[3], s[1] + Math.sin(t) * s[4], s[2] + tu / l * Math.cos(t) * s[3]); }); });
    for (let i = 1; i < R.length; i++) for (let k = 0; k < m; k++) { const j = (k + 1) % m; vis.quad(R[i - 1][k], R[i][k], R[i][j], R[i - 1][j], c, K.WOOD); vis.quad(R[i - 1][j], R[i][j], R[i][k], R[i - 1][k], c, K.WOOD); }
    for (const r of [R[0], R.at(-1)]) for (let k = 1; k < m - 1; k++) { vis.tri(r[0], r[k], r[k + 1], c, K.WOOD); vis.tri(r[0], r[k + 1], r[k], c, K.WOOD); } };
  sweep([[0, 0, .05, .2, .15], [0, 0, .5, .17, .13], [0, 0, 2.9, .13, .1], [0, 0, 3.02, .17, .13], [0, 0, 3.3, .16, .12], [0, 0, 3.42, .08, .07]], 4); // shank and head
  const arm = Array.from({ length: 17 }, (_, i) => { const t = -1 + i / 8, a = Math.abs(t); return [t * 1.5, 0, .1 + 1.0 * a * a * (.75 + .25 * a), .19 - .12 * a, .15 - .07 * a]; }); sweep(arm, 6);
  for (const s of [-1, 1]) { // broad flukes lying on the inner face of each arm
    const F = [[.72, .02], [.86, .2], [1.02, .31], [1.18, .33], [1.34, .24], [1.52, .03]], up = (u) => { const a = u / 1.5; return .1 + a * a * (.75 + .25 * a) + .21 - .12 * a; };
    for (let i = 1; i < F.length; i++) { const [a, b] = [F[i - 1], F[i]], q = (f, e, o) => P(s * f[0], e * f[1], up(f[0]) + o), T4 = [q(a, -1, .04), q(b, -1, .04), q(b, 1, .04), q(a, 1, .04)], B4 = [q(a, -1, -.02), q(b, -1, -.02), q(b, 1, -.02), q(a, 1, -.02)]; for (const [p0, p1, p2, p3] of [T4, B4, [T4[0], T4[1], B4[1], B4[0]], [T4[3], T4[2], B4[2], B4[3]]]) { vis.quad(p0, p1, p2, p3, RUST, K.WOOD); vis.quad(p3, p2, p1, p0, RUST, K.WOOD); } } }
  // folded stock: bent over at the head, collars half way and near the foot, with a short prop
  sweep([[.02, .2, 2.95, .07, .07], [.14, .22, 3.06, .08, .08], [.3, .23, 3.0, .085, .085], [.45, .24, 2.72, .09, .09], [1.02, .28, 1.3, .1, .1], [1.62, .32, -.25, .11, .11], [1.81, .33, -.72, .11, .11]], 8);
  for (const f of [.42, .78, .9]) { const u = .45 + 1.17 * f, h = 2.72 - 2.97 * f, v = .24 + .08 * f; sweep([[u - .02, v, h + .05, .14, .14], [u + .02, v, h - .05, .14, .14]], 8, RUSTD); }
  sweep([[1.24, .2, .62, .045, .045], [1.52, .2, -.7, .045, .045]], 6, RUSTD);
  sweep([[-.34, .2, .02, .03, .03], [-.34, .2, .5, .03, .03], [.34, .2, .5, .03, .03], [.34, .2, .02, .03, .03]], 4, RUSTD);
  col.box(X, Y, Z - .2, Z + 3.3, .5, .5, A, RUST, K.PLAIN); col.box(X, Y, Z - .2, Z + .9, 2.9, .5, A, RUST, K.PLAIN);
}
/** Concrete promenade under the lower road at the west end: brick-ringed boat stores in the road wall, railing towards the sea. */
function westQuay(s, vis, both, T) {
  const Q = s.ring, z = s.z, CONC = hex('#c2bdb2'), EDGE = hex('#9f998d'), WALL = hex('#a1937d'), P = s.wall, n = P.length;
  both((g) => { g.poly(Q, [], z, CONC, K.ROOF); Q.forEach((p, i) => g.wall(p, Q[(i + 1) % Q.length], -2, z, EDGE, K.PLASTER)); });
  const E = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] + (b[1] - a[1]) / l * 2.95, p[1] - (b[0] - a[0]) / l * 2.95, p[2], (b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  // masonry face below the upper bend, with one large blind arch
  { const U = s.upper, m = U.length, F = U.map((p, i) => { const a = U[Math.max(0, i - 1)], b = U[Math.min(m - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l; return [p[0] - dy * 3, p[1] + dx * 3, p[2], dx, dy]; });
    for (let i = 1; i < m; i++) if (F[i][1] < -107.8) both((g) => g.wall(F[i], F[i - 1], Math.min(T.height(F[i][0] - F[i][4] * 2, F[i][1] + F[i][3] * 2), F[i][2] - 1) - 1, Math.min(F[i][2], F[i - 1][2]) + .02, hex('#b3a48b'), K.RUBBLE)); }
  for (let i = 1; i < n; i++) both((g) => g.wall(E[i - 1], E[i], z - .6, Math.min(E[i - 1][2], E[i][2]) + .02, WALL, K.RUBBLE));
  for (let i = 3; i < n - 3; i += 5) { const e = E[i], h = e[2] - z - .3; if (h < 1.3) continue; const r = Math.min(1.75, h * .92), sp = z + h - r, N = 10, at = (u, v, d) => [e[0] + e[3] * u + e[4] * d, e[1] + e[4] * u - e[3] * d, v]; for (const [R0, R1, c, k, d] of [[0, r, hex('#2c2723'), K.PLAIN, .05], [r, r + .3, hex('#9a5f42'), K.BRICK, .07]]) for (let j = 0; j < N; j++) { const p = Math.PI * j / N, q = Math.PI * (j + 1) / N; vis.quad(at(Math.cos(p) * R0, sp + Math.sin(p) * R0, d), at(Math.cos(p) * R1, sp + Math.sin(p) * R1, d), at(Math.cos(q) * R1, sp + Math.sin(q) * R1, d), at(Math.cos(q) * R0, sp + Math.sin(q) * R0, d), c, k); } if (sp > z) vis.quad(at(-r, z, .05), at(r, z, .05), at(r, sp, .05), at(-r, sp, .05), hex('#2c2723'), K.PLAIN); }
  Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), sea = (o) => o[1] < -96 && !P.some((w) => Math.hypot(w[0] - o[0], w[1] - o[1]) < 4.2); if (!sea(p) || !sea(q) || l < .4) return; const a = Math.atan2(q[1] - p[1], q[0] - p[0]), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; for (const h of [.35, .7, 1.05]) vis.box(m[0], m[1], z + h, z + h + .05, l, .05, a, IRON, K.PLAIN); for (let t = 0; t < l; t += 1.8) vis.box(p[0] + (q[0] - p[0]) * t / l, p[1] + (q[1] - p[1]) * t / l, z, z + 1.1, .07, .07, a, IRON, K.PLAIN); both((g) => { if (g !== vis) g.wall(p, q, z, z + 1.1, EDGE, 0); }); });
}

/** Pale limestone blocks along one bank of the Dragone, stepping down to the water. side: +1 when the river lies to the left of the line. */
function groyne(l, g, T, side) {
  let s = 9 + side; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), C = ['#d6cdbe', '#c4baa9', '#e0d8ca', '#b7ac9b', '#cdc1ae'].map((c) => hex(c)), east = side < 0, put = (x, y, r, dz) => boulder(g, x, y, T.height(x, y) + dz, r, rnd, C[Math.floor(rnd() * 5)], K.BLOCK);
  const row = (o, r0, r1, gap, dz) => { for (let i = 0; i < l.length - 1; i++) { const [a, b] = [l[i], l[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; for (let t = rnd() * .5; t < len; t += gap * (.8 + rnd() * .4)) { const q = o + (rnd() - .5) * .5; put(a[0] + d[0] * t - d[1] * side * q, a[1] + d[1] * t + d[0] * side * q, r0 + rnd() * (r1 - r0), dz + (rnd() - .5) * .25); } } };
  row(0, .45, .95, 1.15, .2); row(1.2, .4, 1.05, 1.2, .25); if (east) { row(.4, .5, 1, 1.3, .75); row(2.2, .35, .9, 1.2, .15); }
}
/** Culvert mouth and broad-topped wall along the seaward edge of the car park. */
function riverMouth(W, vis, both) {
  const P = [[8.85, -45.15], [1.15, -48.45], [-22.84, -58.7]], SW = hex('#b59f84'), TOPC = hex('#cdbb9f'), GAP = [15.2, 17.6];
  const seg = (a, b, t0, t1) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], m = (t0 + t1) / 2, x = a[0] + d[0] * m, y = a[1] + d[1] * m, an = Math.atan2(d[1], d[0]); both((g) => g.box(x, y, 2.3, 3.5, t1 - t0, .75, an, SW, K.STONE)); vis.box(x, y, 3.5, 3.6, t1 - t0 + .1, .95, an, TOPC, K.PLASTER); };
  const l1 = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]); seg(P[0], P[1], -.5, 8.7); seg(P[1], P[2], 0, GAP[0]); seg(P[1], P[2], GAP[1], l1);
  const d = [(P[2][0] - P[0][0]), (P[2][1] - P[0][1])], l = Math.hypot(...d), u = [d[0] / l, d[1] / l], n = [-u[1], u[0]], c = [1.05, -48.5], an = Math.atan2(u[1], u[0]), at = (a, o) => [c[0] + u[0] * a + n[0] * o, c[1] + u[1] * a + n[1] * o]; // n points out to sea
  const A = at(-3, .1), B = at(3, .1), q = (p, z) => [p[0], p[1], z]; vis.quad(q(A, -1), q(B, -1), q(B, 1.95), q(A, 1.95), hex('#0d0c0b'), K.PLAIN);
  { const p = at(0, .2); vis.box(p[0], p[1], 1.9, 2.4, 7.4, .5, an, hex('#a8977f'), K.PLASTER); for (const e of [-3.3, 0, 3.3]) { const p = at(e, .2); both((g) => g.box(p[0], p[1], -1, 2, e ? .7 : .45, .5, an, hex('#9b8b75'), K.STONE)); } }
}
const ICO = new THREE.IcosahedronGeometry(1, 1).attributes.position.array;
/** Irregular quarried block: a ball cut by random planes, stretched and turned. */
function boulder(g, x, y, z, r, rnd, c, k = K.ROOF) {
  const N = Array.from({ length: 9 }, () => { const w = rnd() * 2 - 1, a = rnd() * 6.283, h = Math.sqrt(1 - w * w); return [h * Math.cos(a), h * Math.sin(a), w, .58 + rnd() * .3]; }), a = rnd() * 6.283, ca = Math.cos(a), sa = Math.sin(a), sx = r * (1.1 + rnd() * .55), sy = r * (.85 + rnd() * .4), sz = r * (.75 + rnd() * .35);
  const at = (i) => { const u = ICO[i], v = ICO[i + 1], w = ICO[i + 2]; let k = 1; for (const n of N) { const d = u * n[0] + v * n[1] + w * n[2]; if (d > .01) k = Math.min(k, n[3] / d); } const X = u * k * sx, Y = v * k * sy; return [x + X * ca - Y * sa, y + X * sa + Y * ca, z + w * k * sz]; };
  for (let i = 0; i < ICO.length; i += 9) g.tri(at(i), at(i + 3), at(i + 6), c, k);
}

const PINK = hex('#dd9c8a'), PALEC = hex('#eadfc9'), TILE = hex('#b9623c'), GREEN = hex('#1f3a30');
/** Collegiata di Santa Maria Maddalena, proportioned from photographs: nave north-south, facade on the terrace, apse and domes over the sea. */
function collegiata(s, vis, both, T, inst) {
  const z = 27, B = (x, y, z0, z1, w, d, c, k = K.PLASTER, a = 0) => both((g) => g.box(x, y, z0, z1, w, d, a, c, k)), V = (x, y, z0, z1, w, d, c, k = K.PLASTER, a = 0) => vis.box(x, y, z0, z1, w, d, a, c, k);
  // the four-storey white block it stands on
  both((g) => g.prism(s.ring, 6, z, hex('#cdc5b5'), K.PLASTER, hex('#a39c90'), K.COBBLE)); vis.prism(s.ring.map(([x, y]) => [s.c[0] + (x - s.c[0]) * 1.015, s.c[1] + (y - s.c[1]) * 1.015]), z - .35, z + .05, WHITE, K.PLASTER);
  s.ring.forEach((a, i) => { const e = s.ring[(i + 1) % s.ring.length], dx = e[0] - a[0], dy = e[1] - a[1], l = Math.hypot(dx, dy); if ((a[1] + e[1]) / 2 > 12 || l < 2.4) return; const nx = dy / l, ny = -dx / l, n = Math.max(1, Math.floor(l / 3)); for (let q = 0; q < n; q++) { const t = (q + .5) / n, x = a[0] + dx * t + nx * .02, y = a[1] + dy * t + ny * .02; for (let f = 0; f < 4; f++) { const zf = 15.6 + f * 2.9; if (T.height(x + nx, y + ny) > zf - .5) continue; const h = Math.abs(Math.sin(x * 12.9 + y * 7.7 + f * 31)), G = new THREE.Color('#24483a'), an = Math.atan2(nx, -ny); if (h < .34) continue; if (h > .78) inst.small.push([x, y, zf + .7 + h, an, null, h]); else if (h > .6) inst.closed.push([x, y, zf + .5, an, G, 0]); else { inst.window.push([x, y, zf + .5, an, null, h]); if (h > .45) inst.shutters.push([x, y, zf + .5, an, G, 0]); } } } });
  const cx = 90; // nave with clerestory, low aisles under raking buttresses
  B(cx, 5, z, z + 10.6, 12.5, 20, PINK); B(cx - 9, 5, z, z + 5.4, 6, 20, PINK); B(cx + 8.6, 4, z, z + 5.4, 5.4, 18, PINK);
  const roof = (a, b, c, d) => vis.quad(a, b, c, d, TILE, K.TILE);
  roof([cx - 6.7, -5, z + 10.5], [cx, -5, z + 13], [cx, 15.2, z + 13], [cx - 6.7, 15.2, z + 10.5]); roof([cx, -5, z + 13], [cx + 6.7, -5, z + 10.5], [cx + 6.7, 15.2, z + 10.5], [cx, 15.2, z + 13]);
  roof([cx - 12.4, -5, z + 5.3], [cx - 6.2, -5, z + 7.7], [cx - 6.2, 15.1, z + 7.7], [cx - 12.4, 15.1, z + 5.3]); roof([cx + 6.2, -5, z + 7.7], [cx + 11.6, -5, z + 5.3], [cx + 11.6, 13.1, z + 5.3], [cx + 6.2, 13.1, z + 7.7]);
  for (let i = 0; i < 5; i++) { const y = 14.4 - i * 4.5; for (const g of [vis]) for (const o of [-.22, .22]) g.quad([cx - 12.3, y + o, z + 5], [cx - 6.2, y + o, z + 5], [cx - 6.2, y + o, z + 10], [cx - 12.3, y + o, z + 6.1], PALEC, K.PLASTER); vis.quad([cx - 12.3, y - .22, z + 6.1], [cx - 6.2, y - .22, z + 10], [cx - 6.2, y + .22, z + 10], [cx - 12.3, y + .22, z + 6.1], TILE, K.TILE); if (i < 4) { lunette(vis, cx - 6.28, y - 2.25, z + 8.2, 1.05, -1); lunette(vis, cx - 12.03, y - 2.25, z + 3, .8, -1); } V(cx - 12.02, y, z, z + 5.4, .16, .7, PALEC); }
  V(cx - 12.05, 5, z + 5, z + 5.5, .3, 20.3, PALEC); V(cx - 6.3, 5, z + 10.1, z + 10.6, .3, 20.3, PALEC); V(cx - 12.02, 5, z, z + .5, .2, 20.2, PALEC);
  // polygonal choir
  const ap = [[80.5, -4], [80.8, -11.5], [84.5, -16.2], [89.5, -17.6], [96.2, -16.2], [101.5, -12], [103, -4]], hz = z + 12.2, ac = [91.5, -7.5]; both((g) => g.prism(ap, z, hz, PALEC, K.PLASTER));
  ap.forEach((a, i) => { const e = ap[(i + 1) % ap.length], o = (p, k) => [ac[0] + (p[0] - ac[0]) * k, ac[1] + (p[1] - ac[1]) * k]; vis.tri([...o(a, 1.06), hz - .1], [...o(e, 1.06), hz - .1], [...ac, hz + 3.3], TILE, K.TILE); vis.quad([...o(e, 1.06), hz - .1], [...o(a, 1.06), hz - .1], [...a, hz - .5], [...e, hz - .5], WHITE, K.PLASTER); if (i === 6) return; const l = Math.hypot(e[0] - a[0], e[1] - a[1]), an = Math.atan2(e[1] - a[1], e[0] - a[0]), m = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2]; vis.box(m[0], m[1], z + 1.1, hz - 1.4, l - 1.7, .16, an, i < 2 ? PINK : hex('#ecd9bd'), K.PLASTER); vis.box(m[0], m[1], z + 6.7, z + 9.4, 1.7, .36, an, WHITE, K.PLASTER); vis.box(m[0], m[1], z + 6.95, z + 9.15, 1.2, .42, an, hex('#3a1d16'), K.PLAIN); for (let u = 0; u < 3; u++) for (let v = 0; v < 5; v++) { const o = (u - 1) * .39; vis.box(m[0] + Math.cos(an) * o, m[1] + Math.sin(an) * o, z + 7 + v * .43, z + 7.38 + v * .43, .33, .45, an, hex(u === 1 ? '#e2b45c' : v % 2 ? '#b9502c' : '#e8cf8c'), K.PLAIN); }
    for (let k = 0; k < 14; k++) for (const s of [-1, 1]) { const w = k % 2 ? .95 : .6, o = s * (l / 2 - w / 2 - .02); vis.box(m[0] + Math.cos(an) * o, m[1] + Math.sin(an) * o, z + .9 + k * .74, z + 1.6 + k * .74, w, .24, an, PALEC, K.PLASTER); } }); // quoins
  const dome = (x, y, base, r, dr) => { vis.lathe(x, y, [[r * 1.02, base - 3], [r * 1.02, base + dr], [r * 1.12, base + dr + .1], [r * 1.12, base + dr + .4], [r, base + dr + .5]], 24, PALEC, K.PLASTER); vis.lathe(x, y, arc(r, base + dr + .5, 12, 1), 32, MAJ, K.MAJOLICA); const t = base + dr + .5 + r; vis.lathe(x, y, [[r * .27, t - .2], [r * .25, t + r * .55], [r * .34, t + r * .57], [r * .34, t + r * .63]], 12, PALEC, K.PLASTER); vis.lathe(x, y, arc(r * .27, t + r * .63, 5, 1.3), 12, MAJ, K.MAJOLICA); vis.lathe(x, y, [[r * .05, t + r * .9], [r * .02, t + r * 1.45]], 6, IRON, K.PLAIN); for (let i = 0; i < 8; i++) { const a = i * .785 + .39; vis.box(x + Math.cos(a) * r, y + Math.sin(a) * r, base + dr * .3, base + dr * .85, .12, r * .28, a, DARK, K.PLAIN); } };
  dome(cx, -3.2, z + 12, 4.1, 2.6); B(79, -4, z - 3, z + 8.8, 5.4, 5.4, PINK); V(79, -4, z + 8.4, z + 8.9, 5.9, 5.9, PALEC); V(76.25, -4, z + 4.4, z + 6.6, .14, 1.2, DARK, K.PLAIN); for (const q of [-6.4, -1.6]) V(76.3, q, z - 3, z + 8.4, .2, .6, PALEC); dome(79, -4, z + 8.8, 2.15, 1.7); for (let i = 0; i < 8; i++) { const a = i * .785 + .39; vis.box(79 + Math.cos(a) * 2.2, -4 + Math.sin(a) * 2.2, z + 8.95, z + 10.35, .14, .95, a, hex(i % 2 ? '#5a2c1c' : '#2a1c18'), K.WOOD); }
  for (let k = 0; k < 15; k++) for (const [qx, qy] of [[76.3, -6.7], [76.3, -1.3], [81.7, -6.7]]) { const w = k % 2 ? .95 : .6; V(qx, qy, z - 2.9 + k * .75, z - 2.2 + k * .75, w, w, PALEC); }
  // facade and tower
  facade(vis, 89.6, 15.1, z); col1(both, vis, 89.6, 15.1, z);
  tower(vis, both, 104.3, 12.6, z);
  both((g) => g.poly([[76.5, 15], [107, 15], [107, 29], [76.5, 32]], [], z + .02, hex('#a29b8e'), K.COBBLE));
  // terrace railing over the sea
  for (const [x0, y0, x1, y1] of []) { const l = Math.hypot(x1 - x0, y1 - y0); V((x0 + x1) / 2, (y0 + y1) / 2, z - .2, z + 1, x0 === x1 ? .3 : l, x0 === x1 ? l : .3, WHITE); }
}
const col1 = (both, vis, x, y, z) => both((g) => { if (g !== vis) g.box(x, y + .4, z, z + 10, 23, 1.6, 0, WHITE, 0); });
function lunette(g, x, y, z, r, s) { const n = 8, ring = (R, d, c) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI, b = (i + 1) / n * Math.PI; g.tri([x + s * d, y, z], [x + s * d, y - Math.cos(a) * R * s, z + Math.sin(a) * R], [x + s * d, y - Math.cos(b) * R * s, z + Math.sin(b) * R], c, K.PLAIN); } }; ring(r * 1.25, .04, WHITE); ring(r, .08, hex('#1d2f5e')); // stained glass: an orange rosette with a red flower on blue
  const disc = (cy, cz, R, d, c, m = 12) => { for (let i = 0; i < m; i++) { const a = i / m * 6.2832, b = (i + 1) / m * 6.2832; g.tri([x + s * d, cy, cz], [x + s * d, cy - Math.cos(a) * R * s, cz + Math.sin(a) * R], [x + s * d, cy - Math.cos(b) * R * s, cz + Math.sin(b) * R], c, K.PLAIN); } };
  disc(y, z + r * .48, r * .42, .1, hex('#e0a052')); for (const [u, v] of [[0, .24], [0, -.24], [.24, 0], [-.24, 0]]) disc(y + u * r, z + r * (.48 + v), r * .13, .115, hex('#a83222'), 8); for (const u of [-.66, .66]) disc(y + u * r, z + r * .24, r * .2, .1, hex('#c8622e'), 8); }
/** White curving two-storey front, with green doors, grey surrounds and a dark plinth. */
function facade(g, cx, y, z) {
  const X = 11.6, up = 5.9, bulge = (u) => { const a = Math.abs(u); return y + .9 + (a < 5 ? 1.15 * Math.cos((a / 5) * 1.5708) : .55 * Math.sin(((a - 5) / (X - 5)) * Math.PI)); };
  const top = (u) => { const a = Math.abs(u); if (a < up) return z + 14.1 + 2.3 * Math.pow(Math.cos((a / up) * 1.5708), .7); const q = (a - up) / (X - up); return z + 8.77 + 4.6 * Math.pow(1 - q, 2.2) + .7 * Math.max(0, Math.cos((q - .72) * 7)); };
  const N = 84; for (let i = 0; i < N; i++) { const u = -X + (2 * X * i) / N, v = -X + (2 * X * (i + 1)) / N, a = top(u), b = top(v), A = bulge(u), B2 = bulge(v), Q = (z0, z1, d, c, k = K.PLASTER) => { g.quad([cx + v, B2 + d, z0], [cx + u, A + d, z0], [cx + u, A + d, z1], [cx + v, B2 + d, z1], c, k); g.quad([cx + v, B2 + d, z1], [cx + u, A + d, z1], [cx + u, y, z1], [cx + v, y, z1], c, k); };
    g.quad([cx + v, B2, z], [cx + u, A, z], [cx + u, A, a], [cx + v, B2, b], WHITE, K.PLASTER); g.quad([cx + u, y, z], [cx + v, y, z], [cx + v, y, b], [cx + u, y, a], WHITE, K.PLASTER); g.quad([cx + v, B2 + .35, b], [cx + u, A + .35, a], [cx + u, y - .1, a], [cx + v, y - .1, b], WHITE, K.PLASTER); g.quad([cx + v, B2 + .35, b - .4], [cx + u, A + .35, a - .4], [cx + u, A + .35, a], [cx + v, B2 + .35, b], WHITE, K.PLASTER);
    Q(z, z + 1.05, .16, hex('#3c3a3c'), K.PLAIN); Q(z + 7.91, z + 8.38, .4, WHITE); Q(z + 7.22, z + 7.44, .18, WHITE); }
  const f = (u, d, z0, z1, w, t, c, k = K.PLASTER) => g.box(cx + u, bulge(u) + d, z0, z1, w, t, 0, c, k);
  for (const u of [-11, -8.6, -5.1, -3.3, 3.3, 5.1, 8.6, 11]) { f(u, .1, z + 1, z + 7.91, .75, .4, WHITE); f(u, .16, z + 6.97, z + 7.57, 1, .55, WHITE); if (Math.abs(u) < 5.3) { f(u, .1, z + 8.34, z + 13.76, .7, .4, WHITE); f(u, .16, z + 13.07, z + 13.59, .95, .5, WHITE); } }
  for (const [u, w, h] of [[0, 2.5, 5], [-7, 1.7, 3.7], [7, 1.7, 3.7]]) { f(u, .15, z, z + h + .5, w + .95, .45, hex('#a49c8c'), K.STONE); f(u, .25, z, z + h, w, .4, GREEN, K.WOOD); f(u, .28, z, z + h, .06, .42, DARK, K.PLAIN); }
  for (const s of [-1, 1]) for (const [a, b, r] of [[-.45, -.1, .5], [.45, -.1, .5], [0, .42, .5]]) for (let i = 0; i < 14; i++) { const t = (v) => [cx + s * 7 + a + Math.cos(v) * r, bulge(s * 7) + .12, z + 5.7 + b + Math.sin(v) * r]; g.tri([cx + s * 7 + a, bulge(s * 7) + .12, z + 5.7 + b], t(((i + 1) / 14) * 6.2832), t((i / 14) * 6.2832), DARK, K.PLAIN); }
  f(0, .02, z + 9.63, z + 12.04, 1.5, .1, hex('#cfc7b6')); f(0, .12, z + 9.72, z + 11.35, .55, .3, WHITE); f(0, .12, z + 12.04, z + 12.38, 2.1, .4, WHITE); f(0, .1, z + 5.5, z + 7.05, 1.5, .4, hex('#ddd6c8'));
}
function tower(vis, both, x, y, z) {
  const BR = hex('#5f4b3c'), PAN = hex('#e3dccb'), DK = hex('#523f33'), S = (z0, z1, w, c, k = K.STONE) => vis.box(x, y, z0, z1, w, w, 0, c, k);
  both((g) => g.box(x, y, z - 14, z + 19.5, 5.4, 5.4, 0, PAN, K.PLASTER));
  const corners = (z0, z1, w) => { for (const a of [-1, 1]) for (const b of [-1, 1]) vis.box(x + a * (w / 2 - .45), y + b * (w / 2 - .45), z0, z1, 1.15, 1.15, 0, BR, K.STONE); };
  corners(z - 14, z + 9.4, 5.6); corners(z + 10.2, z + 18.6, 5.4); S(z, z + 1.1, 6.1, BR); S(z + 8.7, z + 9.2, 6, BR); S(z + 9.2, z + 9.9, 6.7, BR); S(z + 18.4, z + 18.9, 5.9, BR); S(z + 18.9, z + 19.7, 6.9, BR);
  const arch = (cx, cy, a, z0, h, w, c1, d) => { vis.box(cx + Math.cos(a) * d, cy + Math.sin(a) * d, z0 - .3, z0 + h + .45, .2, w + .8, a, BR, K.STONE); vis.box(cx + Math.cos(a) * d, cy + Math.sin(a) * d, z0, z0 + h, .3, w, a, c1, K.PLAIN); };
  for (let i = 0; i < 4; i++) { const a = i * 1.5708; arch(x, y, a, z + 12, 4.4, 1.7, DARK, 2.7); arch(x, y, a, z + 3, 3.4, 1.3, hex('#cfc6b3'), 2.7); }
  const oct = (r, z0, z1, c) => vis.lathe(x, y, [[r, z0], [r, z1], [0, z1]], 8, c, K.STONE);
  oct(2.55, z + 19.7, z + 24.6, DK); oct(3.1, z + 24.4, z + 24.9, BR); oct(2.25, z + 24.9, z + 29, DK); oct(2.85, z + 28.9, z + 29.4, BR); oct(1.9, z + 29.4, z + 30.4, DK); vis.lathe(x, y, [[2.5, z + 30.4], [2.6, z + 30.8], [1.7, z + 30.9], [1.7, z + 31.5], [0, z + 31.6]], 8, DK, K.STONE);
  for (let i = 0; i < 8; i++) { const a = i * .7854 + .3927; vis.box(x + Math.cos(a) * 2.34, y + Math.sin(a) * 2.34, z + 20.6, z + 23.4, .16, .95, a, i % 2 ? DARK : PAN, K.PLAIN); vis.box(x + Math.cos(a) * 2.06, y + Math.sin(a) * 2.06, z + 25.6, z + 28, .16, .85, a, DARK, K.PLAIN); for (const [r, q0, q1] of [[2.6, 19.7, 24.4], [2.3, 24.9, 28.9]]) { const e = i * .7854; vis.box(x + Math.cos(e) * r, y + Math.sin(e) * r, z + q0, z + q1, .4, .4, e, BR, K.STONE); } }
}
/** San Salvatore de' Birecto. Via dei Dogi passes under it in a vaulted tunnel; stairs beside the tunnel climb to the gate, with a terrace, clock and belfry above.
 *  Local frame: u runs east along the front, d out towards the piazza (negative is into the building). */
function birecto(s, vis, both, T) {
  const C = Math.cos(s.a), S = Math.sin(s.a), at = (u, d, z) => { const p = [s.o[0] + C * u + S * d, s.o[1] + S * u - C * d]; if (z !== undefined) p.push(z); return p; };
  const OLD = hex('#e2d4ba'), WASH = hex('#efece4'), BRONZE = hex('#1d5347'), TREAD = hex('#4f4c48'), RISER = hex('#f3efe6'), PL = K.PLASTER, G0 = 4.62, LAND = 9.38, TERR = 10.2, W = 11;
  const bx = (g, u, d, z0, z1, w, t, c, k = PL) => { const p = at(u, d); g.box(p[0], p[1], z0, z1, w, t, s.a, c, k); };
  // a wall in plane d pierced by one arch; `deep` adds the reveal and soffit behind it
  const arch = (g, u0, u1, uc, hw, z0, zs, zc, zt, d, c, deep = 0, back = false) => {
    const f = (p, q, r, t) => (back ? g.quad(q, p, t, r, c, PL) : g.quad(p, q, r, t, c, PL)); if (uc - hw > u0) f(at(u0, d, z0), at(uc - hw, d, z0), at(uc - hw, d, zt), at(u0, d, zt)); if (uc + hw < u1) f(at(uc + hw, d, z0), at(u1, d, z0), at(u1, d, zt), at(uc + hw, d, zt));
    const N = 14, A = Array.from({ length: N + 1 }, (_, i) => { const t = Math.PI * (1 - i / N); return [uc + Math.cos(t) * hw, zs + Math.sin(t) * (zc - zs)]; });
    for (let i = 0; i < N; i++) { const [p, q] = [A[i], A[i + 1]]; f(at(p[0], d, p[1]), at(q[0], d, q[1]), at(q[0], d, zt), at(p[0], d, zt)); if (deep) g.quad(at(p[0], d, p[1]), at(p[0], d - deep, p[1]), at(q[0], d - deep, q[1]), at(q[0], d, q[1]), c, PL); }
    if (deep) { g.quad(at(uc - hw, d, z0), at(uc - hw, d - deep, z0), at(uc - hw, d - deep, zs), at(uc - hw, d, zs), c, PL); g.quad(at(uc + hw, d - deep, z0), at(uc + hw, d, z0), at(uc + hw, d, zs), at(uc + hw, d - deep, zs), c, PL); }
  };
  const disc = (g, u, z, d, r, c, k = K.PLAIN, r0 = 0, n = 28) => { for (let i = 0; i < n; i++) { const p = (a, q) => at(u + Math.cos(a) * q, d, z + Math.sin(a) * q), a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832; g.quad(p(a0, r0), p(a0, r), p(a1, r), p(a1, r0), c, k); } };
  const bar = (g, u0, z0, u1, z1, w, d, c) => { const l = Math.hypot(u1 - u0, z1 - z0), x = -(z1 - z0) / l * w / 2, y = (u1 - u0) / l * w / 2; g.quad(at(u0 - x, d, z0 - y), at(u1 - x, d, z1 - y), at(u1 + x, d, z1 + y), at(u0 + x, d, z0 + y), c, K.PLAIN); };

  // ---- tunnel ----
  const UC = 4, HW = 2.4, R = s.road.map((p) => p.slice()); if (R[0][1] > R.at(-1)[1]) R.reverse(); const inside = R.filter((p) => S * (p[0] - s.o[0]) - C * (p[1] - s.o[1]) < -1.2);
  const st = [[...at(UC, 0), G0], ...inside], n = st.length, spr = (i) => st[i][2] + 2.6 - .4 * i / (n - 1), crown = (i) => st[i][2] + 4.4 - .8 * i / (n - 1);
  const across = (i) => { if (!i) return [C, S]; const a = st[Math.max(0, i - 1)], b = st[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return i === n - 1 ? [.953, .303] : [dy / l, -dx / l]; };
  const M = 14, sec = st.map((c, i) => { const [ax, ay] = across(i), P = (u, z) => [c[0] + ax * u, c[1] + ay * u, z], hw = HW - .1 * Math.min(1, i); return [P(-hw, c[2] - .7), ...Array.from({ length: M + 1 }, (_, j) => { const t = Math.PI * (1 - j / M); return P(Math.cos(t) * hw, spr(i) + Math.sin(t) * (crown(i) - spr(i))); }), P(hw, c[2] - .7)]; });
  both((g) => { for (let i = 0; i < n - 1; i++) for (let j = 0; j < sec[i].length - 1; j++) g.quad(sec[i][j], sec[i + 1][j], sec[i + 1][j + 1], sec[i][j + 1], hex('#cfc4ae'), PL); });
  arch(vis, 0, 6.7, UC, HW, 3.8, spr(0), crown(0), TERR + .06, 0, OLD); both((g) => { if (g !== vis) arch(g, 0, 6.7, UC, HW, 3.8, spr(0), crown(0), TERR + .06, 0, OLD); });
  const top = crown(n - 1) + .35; both((g) => { for (const r of s.low) r.forEach((p, i) => g.wall(p, r[(i + 1) % r.length], 3, top, OLD, PL)); g.prism(s.ring, top, 14.9, OLD, PL, hex('#b9b2a4'), K.ROOF); });
  { const e = st[n - 1], [ax, ay] = across(n - 1), L = sec[n - 1]; for (let j = 0; j < L.length - 1; j++) vis.quad(L[j + 1], L[j], [L[j][0], L[j][1], top], [L[j + 1][0], L[j + 1][1], top], OLD, PL); for (const q of [-1, 1]) { const p = (u) => [e[0] + ax * u * q, e[1] + ay * u * q]; q > 0 ? vis.wall(p(HW + .5), p(HW - .1), 3, top, OLD, PL) : vis.wall(p(HW - .1), p(HW + .5), 3, top, OLD, PL); } }
  bx(vis, UC, .06, 9.32, 9.98, .5, .14, hex('#b7a98e')); bx(vis, UC, .1, 9.4, 9.88, .3, .12, hex('#5f93a8'), K.PLAIN); { const p = at(UC, .14); vis.tri([...at(UC - .3, .1), 9.98], [...at(UC + .3, .1), 9.98], [...p, 10.3], hex('#b7a98e'), PL); }

  // ---- terrace, stairs and their walls ----
  both((g) => { g.quad(at(0, 0, TERR), at(6.7, 0, TERR), at(6.7, -3, TERR), at(0, -3, TERR), hex('#a89c86'), K.COBBLE); }); bx(vis, 3.35, .02, TERR - .02, TERR + .14, 6.7, .3, OLD);
  const NS = 28, D0 = 11.7, D1 = .9, U0 = 7, U1 = 10.35, rise = (LAND - G0) / NS, run = (D0 - D1) / NS;
  for (let i = 0; i < NS; i++) { const d = D0 - i * run, z = G0 + (i + 1) * rise; vis.quad(at(U0, d, z - rise), at(U1, d, z - rise), at(U1, d, z), at(U0, d, z), RISER, PL); vis.quad(at(U0, d, z), at(U1, d, z), at(U1, d - run - .02, z), at(U0, d - run - .02, z), TREAD, K.STEP); }
  vis.quad(at(U0, D1, LAND), at(W, D1, LAND), at(W, -2.6, LAND), at(U0, -2.6, LAND), TREAD, K.STEP);
  both((g) => { if (g !== vis) { g.quad(at(U0, D0, G0), at(U1, D0, G0), at(U1, D1, LAND), at(U0, D1, LAND), WHITE, 0); g.quad(at(U0, D1, LAND), at(W, D1, LAND), at(W, -2.6, LAND), at(U0, -2.6, LAND), WHITE, 0); }
    for (const [a, b, h] of [[6.7, U0, .72], [U1, W, .5]]) { const zt = (d) => G0 + h + clamp01((D0 - d) / (D0 - D1)) * (LAND - G0), ds = [D0 + .35, D0, D1, 0]; g.quad(at(a, ds[0], 3.8), at(b, ds[0], 3.8), at(b, ds[0], zt(D0)), at(a, ds[0], zt(D0)), WASH, PL);
      for (let i = 0; i < 3; i++) { const p = ds[i], q = ds[i + 1]; g.quad(at(a, p, zt(p)), at(b, p, zt(p)), at(b, q, zt(q)), at(a, q, zt(q)), WASH, PL); g.quad(at(a, q, 3.8), at(a, p, 3.8), at(a, p, zt(p)), at(a, q, zt(q)), WASH, PL); g.quad(at(b, p, 3.8), at(b, q, 3.8), at(b, q, zt(q)), at(b, p, zt(p)), WASH, PL); } } });

  // ---- white gate house at the head of the stairs ----
  const GU = 8.75; both((g) => { arch(g, 6.7, W, GU, .9, LAND, 11.2, 12, 12.95, 0, WASH, .45); g.quad(at(6.7, -3, TERR), at(6.7, 0, TERR), at(6.7, 0, 12.95), at(6.7, -3, 12.95), WASH, PL); g.quad(at(6.7, 0, 12.95), at(W, 0, 12.95), at(W, -3, 12.95), at(6.7, -3, 12.95), WASH, PL); });
  bx(vis, 8.85, .02, 12.72, 12.98, 4.4, .3, WASH); bx(vis, 8.85, .02, 12.1, 12.2, 4.3, .14, WASH); for (const u of [7, 10.6]) bx(vis, u, .04, LAND, 12.1, .34, .12, WASH);
  for (const u of [GU - 1.02, GU + 1.02]) bx(vis, u, .05, LAND, 11.2, .2, .14, WASH); vis.quad(at(7, -2.5, LAND), at(10.8, -2.5, LAND), at(10.8, -2.5, 12.6), at(7, -2.5, 12.6), hex('#8d887c'), PL); both((g) => { if (g !== vis) bx(g, GU, -.2, LAND, 12, 1.8, .1, WASH); });
  { const d = -.2, GR = hex('#1f6f52'), IR = hex('#c9c8c0'); bar(vis, GU, LAND, GU, 11.98, .13, d + .02, GR); bar(vis, GU - .9, 11.05, GU + .9, 11.05, .12, d + .02, GR); bar(vis, GU - .9, LAND + .1, GU + .9, LAND + .1, .07, d, IR); bar(vis, GU - .9, 10.5, GU + .9, 10.5, .05, d, IR);
    for (let i = -6; i <= 6; i++) if (i) bar(vis, GU + i * .135, LAND, GU + i * .135, 10.5 + (Math.abs(i) % 2) * .12, .028, d, IR); for (const q of [-1, 1]) for (const v of [-1, 1]) { disc(vis, GU + q * .28, 11.05 + v * .3, d, .2, GR, K.PLAIN, .165, 16); disc(vis, GU + q * .28, 11.05 + v * .3, d, .09, GR, K.PLAIN, .055, 12); disc(vis, GU + q * .64, 11.05 + v * .22, d, .15, GR, K.PLAIN, .118, 14); } }

  // ---- church front behind the terrace: two big arches, the bronze door in the left one ----
  both((g) => { arch(g, 0, 6.45, 3.35, 2.45, TERR, 12.2, 14.05, 14.95, -1.5, OLD, 1.5); arch(g, 6.45, W, 8.8, 1.95, 12.9, 12.92, 14.35, 14.95, -1.5, OLD, 1.5); g.quad(at(0, -2.98, TERR - .5), at(W, -2.98, TERR - .5), at(W, -2.98, 14.95), at(0, -2.98, 14.95), hex('#e9dfcb'), PL); g.quad(at(0, -1.5, 14.95), at(W, -1.5, 14.95), at(W, -3.2, 14.95), at(0, -3.2, 14.95), OLD, K.ROOF); });
  bx(vis, W / 2, -1.45, 14.82, 15.02, W, .34, OLD);
  { const u = 3, d = -2.95, z = TERR; bx(vis, u, d, z, z + 2.55, 1.5, .12, BRONZE, K.PLAIN); for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) bx(vis, u - .54 + i * .36, d + .06, z + .12 + j * .4, z + .42 + j * .4, .27, .05, hex(j % 2 ? '#24604f' : '#1a4a40'), K.PLAIN); for (const q of [-1, 1]) { bx(vis, u + q * .95, d + .02, z, z + 2.65, .3, .22, hex('#cfc0a2')); bx(vis, u + q * .75, d + .05, z + 2.98, z + 3.16, .7, .3, hex('#cfc0a2')); bx(vis, u + q * .95, d + .05, z + 3.14, z + 3.32, .32, .3, hex('#cfc0a2')); } bx(vis, u, d + .05, z + 2.62, z + 2.95, 2.3, .28, hex('#cfc0a2')); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI / 2, b = (i + 1) / 8 * Math.PI / 2; vis.tri(at(10.3, -2.93, 13), at(10.3 - Math.cos(b) * 1.5, -2.93, 13 + Math.sin(b) * .95), at(10.3 - Math.cos(a) * 1.5, -2.93, 13 + Math.sin(a) * .95), DARK, K.PLAIN); }

  // ---- clock tower ----
  const U = 6.6, D = -2.9, F = D + 1.05, z = 15; bx(vis, U, D, z - .1, z + 4.3, 4.2, 2.1, OLD); bx(vis, U, D, z + 1.2, z + 1.36, 4.4, 2.3, OLD); bx(vis, U, D, z + 4.1, z + 4.3, 4.55, 2.45, OLD); bx(vis, U, D, z + 4.3, z + 4.44, 4.8, 2.7, CREAM);
  for (const q of [-1.9, -1.42, 1.42, 1.9]) bx(vis, U + q, F + .02, z + 1.36, z + 4.1, .3, .12, OLD); bx(vis, U, F + .02, z + .25, z + 1, 2.1, .08, CREAM); for (const q of [-1.6, 1.6]) bx(vis, U + q, F + .02, z + .25, z + 1, .6, .08, CREAM);
  const cz = z + 2.72; disc(vis, U, cz, F + .06, 1.14, CREAM, PL); disc(vis, U, cz, F + .09, 1.0, hex('#f4f2ec')); disc(vis, U, cz, F + .1, 1.0, hex('#8f897d'), K.PLAIN, .965);
  for (let i = 0; i < 60; i++) { const a = i / 60 * 6.2832, c = Math.cos(a), q = Math.sin(a), h = i % 5 === 0; bar(vis, U + c * (h ? .66 : .9), cz + q * (h ? .66 : .9), U + c * (h ? .86 : .94), cz + q * (h ? .86 : .94), h ? .085 : .018, F + .105, hex('#3a3733')); }
  bar(vis, U, cz, U - .47, cz - .27, .075, F + .12, DARK); bar(vis, U, cz - .1, U + .03, cz + .82, .05, F + .125, DARK); disc(vis, U, cz, F + .13, .07, DARK, K.PLAIN, 0, 12);

  // ---- belfry ----
  const bz = z + 4.44, B0 = D + .45; for (const [d, k] of [[B0, false], [B0 - .8, true]]) arch(vis, U - 1.2, U + 1.2, U, .66, bz, bz + 1.5, bz + 2.12, bz + 2.6, d, OLD, k ? 0 : .8, k);
  vis.quad(at(U - 1.2, B0 - .8, bz), at(U - 1.2, B0, bz), at(U - 1.2, B0, bz + 2.6), at(U - 1.2, B0 - .8, bz + 2.6), OLD, PL); vis.quad(at(U + 1.2, B0, bz), at(U + 1.2, B0 - .8, bz), at(U + 1.2, B0 - .8, bz + 2.6), at(U + 1.2, B0, bz + 2.6), OLD, PL);
  bx(vis, U, B0 - .4, bz + 2.55, bz + 2.72, 2.75, 1.1, CREAM); { const e = 1.38, zt = bz + 2.72, h = .62, f = B0 + .15, k = B0 - .95; vis.tri(at(U - e, f, zt), at(U + e, f, zt), at(U, f, zt + h), OLD, PL); vis.tri(at(U + e, k, zt), at(U - e, k, zt), at(U, k, zt + h), OLD, PL); vis.quad(at(U + e, f, zt), at(U + e, k, zt), at(U, k, zt + h), at(U, f, zt + h), CREAM, PL); vis.quad(at(U - e, k, zt), at(U - e, f, zt), at(U, f, zt + h), at(U, k, zt + h), CREAM, PL); }
  for (const q of [-1, 1]) { bx(vis, U + q * .98, B0 + .03, bz, bz + 2.5, .24, .1, CREAM); bx(vis, U + q * 1.55, B0 - .3, bz, bz + .5, .75, .5, OLD); disc(vis, U + q * 1.52, bz + .52, B0 - .02, .38, OLD, PL); disc(vis, U + q * 1.52, bz + .52, B0, .34, CREAM, PL, .24, 18); disc(vis, U + q * 1.52, bz + .52, B0, .15, CREAM, PL, .07, 14); const p = at(U + q * 2.1, B0 - .3); vis.lathe(p[0], p[1], [[.17, bz], [.17, bz + .4], [.22, bz + .45], [.1, bz + .55], [.15, bz + .72], [0, bz + .95]], 8, OLD, PL); }
  for (const q of [-.3, .3]) { const p = at(U + q, B0 - .4); vis.lathe(p[0], p[1], [[.25, bz + .75], [.2, bz + .85], [.14, bz + 1.1], [.05, bz + 1.2]], 10, IRON, K.PLAIN); } bx(vis, U, B0 - .4, bz + 1.2, bz + 1.27, 1.35, .07, IRON, K.PLAIN);

  // tiled range behind the gate house
  bx(vis, 9.6, -6.6, 14.8, 16.2, 2.8, 5.2, hex('#e7e1d4')); vis.quad(at(8.1, -3.8, 16.1), at(11.1, -3.8, 16.1), at(11.1, -9.3, 17.7), at(8.1, -9.3, 17.7), hex('#9c6a4c'), K.TILE); vis.quad(at(8.2, -9.2, 14.8), at(8.2, -4, 14.8), at(8.2, -4, 16.1), at(8.2, -9.2, 17.6), hex('#e7e1d4'), PL);
}
/** Concrete quay round the foot of the rampart, and the old retaining wall that props the terrace west of the church. */
function headland(s, vis, both) {
  const Q = s.quay, z = s.z, CONC = hex('#c6c0b3'), EDGE = hex('#a39d91'), area = Q.reduce((t, p, i) => { const q = Q[(i + 1) % Q.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0), R = area > 0 ? Q : [...Q].reverse();
  both((g) => { g.poly(R, [], z, CONC, K.ROOF); R.forEach((p, i) => g.wall(p, R[(i + 1) % R.length], -1.5, z, EDGE, K.PLASTER)); });
  // low kerb on the beach side, and steps down to the sand
  const K1 = [[60.8, -15.5], [63.5, -20], [68, -25], [72.5, -29.5], [76.5, -33.5]]; K1.forEach((p, i) => { if (!i) return; const o = K1[i - 1], l = Math.hypot(p[0] - o[0], p[1] - o[1]); vis.box((p[0] + o[0]) / 2, (p[1] + o[1]) / 2, z - .3, z + .16, l + .2, .34, Math.atan2(p[1] - o[1], p[0] - o[0]), hex('#b3ada0'), K.PLASTER); });
  { const a = Math.atan2(-5, 3.5), n = [Math.sin(a), -Math.cos(a)]; for (let i = 0; i < 6; i++) { const d = .2 + i * .34; both((g) => g.box(78.2 + n[0] * d, -36 + n[1] * d, 0, z - .24 * (i + 1), 2, .36, a, EDGE, K.STEP)); } }
  // retaining wall between the houses and the church
  const TOP = 23.6, OLDW = hex('#b7a98f'), ring = [[66.4, 6.2], [75.9, -10.2], [77.6, -10.3], [77.2, -3.6], [76.2, 8.8], [70, 8.2]], f = [(75.9 - 66.4) / 18.95, -16.4 / 18.95], n = [f[1], -f[0]], at = (t, d) => [66.4 + f[0] * t + n[0] * d, 6.2 + f[1] * t + n[1] * d], ang = Math.atan2(f[1], f[0]);
  both((g) => g.prism(ring, 6, TOP, OLDW, K.RUBBLE, hex('#a59b88'), K.ROOF)); const bx = (t, d, z0, z1, w, th, c, k = K.PLASTER) => { const p = at(t, d); both((g) => g.box(p[0], p[1], z0, z1, w, th, ang, c, k)); };
  bx(9.4, -.1, TOP - .05, TOP + .8, 18.6, .35, hex('#d8cfbd')); 
  both((g) => { const q = (t, d, h) => [...at(t, d), h], a = 9.6, b = 11.4, C = hex('#7d7364'); g.quad(q(a, 1.9, 9), q(b, 1.9, 9), q(b, .05, 21.5), q(a, .05, 21.5), C, K.RUBBLE); g.tri(q(a, 0, 9), q(a, 1.9, 9), q(a, .05, 21.5), C, K.RUBBLE); g.tri(q(b, 1.9, 9), q(b, 0, 9), q(b, .05, 21.5), C, K.RUBBLE); });
  bx(15.2, .25, 9, 16.6, 6.6, .7, hex('#e9e4d8')); bx(14.6, .05, 17, 22.6, 5, .3, hex('#e4dccb')); { const p = at(14.6, .24); vis.box(p[0], p[1], 18.2, 20.6, 1.6, .1, ang, DARK, K.PLAIN); vis.box(p[0] + n[0] * .5, p[1] + n[1] * .5, 18, 18.15, 2.4, 1, ang, hex('#cfc6b4'), K.PLASTER); }
  // small white houses with tiled roofs on the terrace above it
  for (const [t, d, w, dp, h] of [[4.6, -3.3, 5.4, 4.4, 3.4], [13.4, -2.2, 6.2, 3, 4.4]]) { bx(t, d, TOP - .1, TOP + h, w, dp, hex('#ece7db')); const q = (u, v, z0) => [...at(t + u, d + v), z0], e = w / 2 + .2, k = dp / 2 + .2; vis.quad(q(-e, k, TOP + h), q(e, k, TOP + h), q(e, -k, TOP + h + 1.3), q(-e, -k, TOP + h + 1.3), TILE, K.TILE); vis.quad(q(e, -k, TOP + h), q(-e, -k, TOP + h), q(-e, -k, TOP + h + 1.3), q(e, -k, TOP + h + 1.3), hex('#ece7db'), K.PLASTER); vis.tri(q(-e, -k, TOP + h), q(-e, k, TOP + h), q(-e, -k, TOP + h + 1.3), hex('#ece7db'), K.PLASTER); vis.tri(q(e, k, TOP + h), q(e, -k, TOP + h), q(e, -k, TOP + h + 1.3), hex('#ece7db'), K.PLASTER); for (const u of [-1.3, 1.3]) { const p = at(t + u, d + dp / 2 + .03); vis.box(p[0], p[1], TOP + 1.2, TOP + 2.6, .8, .06, ang, DARK, K.PLAIN); } }
}
/** Via dei Dogi's passage from the piazza to the beach: a brick barrel vault on plastered walls, wide enough for a car, with brick arches on both faces. */
function beachway(s, vis, both) {
  const R = s.road.filter((p, i) => !i || Math.hypot(p[0] - s.road[i - 1][0], p[1] - s.road[i - 1][1]) > .1), a = R[0], b = R.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], HW = 2.4, SP = 1.95, OLD = hex('#e3d3b4'), BASE = hex('#b9ab92'), BR = hex('#8a5a3c'), N = 20, G = 8;
  const at = (t, u, h) => { const f = t / l; return [a[0] + d[0] * t + d[1] * u, a[1] + d[1] * t - d[0] * u, a[2] + (b[2] - a[2]) * Math.min(1, Math.max(0, f)) + h]; }, T0 = -.12, T1 = l + .12; // u is positive to the west
  const A = Array.from({ length: N + 1 }, (_, i) => { const t = Math.PI * i / N; return [-Math.cos(t), Math.sin(t)]; });
  both((g) => { for (let k = 0; k < G; k++) { const p = T0 + (T1 - T0) * k / G, q = T0 + (T1 - T0) * (k + 1) / G;
    for (let i = 0; i < N; i++) { const [x, y] = A[i], [X, Y] = A[i + 1]; g.quad(at(p, x * HW, SP + y * HW), at(q, x * HW, SP + y * HW), at(q, X * HW, SP + Y * HW), at(p, X * HW, SP + Y * HW), BR, K.VAULT); }
    for (const e of [-1, 1]) { const w = (h0, h1, u0, u1, c, m) => g.quad(at(p, e * u0, h0), at(q, e * u0, h0), at(q, e * u1, h1), at(p, e * u1, h1), c, m); w(-.8, SP - .1, HW, HW, BASE, K.PLASTER); w(SP - .1, SP - .1, HW, HW - .08, BR, K.BRICK); w(SP - .1, SP + .02, HW - .08, HW - .08, BR, K.BRICK); w(SP + .02, SP + .02, HW - .08, HW, BR, K.BRICK); } }
    for (const [t, o] of [[T0, -1], [T1, 1]]) { const top = 9.2 - at(t, 0, 0)[2], F = 2.75, W = 2.4 + .42; const f = (u0, h0, u1, h1, h2, h3, c, m, z = 0) => g.quad(at(t + o * z, u0, h0), at(t + o * z, u1, h1), at(t + o * z, u1, h2), at(t + o * z, u0, h3), c, m);
      for (const e of [-1, 1]) f(e * HW, -.8, e * F, -.8, top, top, OLD, K.PLASTER);
      for (let i = 0; i < N; i++) { const [x, y] = A[i], [X, Y] = A[i + 1]; f(x * HW, SP + y * HW, X * HW, SP + Y * HW, top, top, OLD, K.PLASTER); f(x * HW, SP + y * HW, X * HW, SP + Y * HW, SP + Y * W, SP + y * W, BR, K.VAULT, .06); // brick ring
        g.quad(at(t + o * .06, x * HW, SP + y * HW), at(t, x * HW, SP + y * HW), at(t, X * HW, SP + Y * HW), at(t + o * .06, X * HW, SP + Y * HW), BR, K.VAULT); } } });
  // outer half of the brick ring
  for (const [t, o] of [[T0, -1], [T1, 1]]) for (let i = 0; i < N; i++) { const [x, y] = A[i], [X, Y] = A[i + 1], W = HW + .42, p = at(t + o * .07, x * HW, SP + y * HW), q = at(t + o * .07, X * HW, SP + Y * HW), r = at(t + o * .07, X * W, SP + Y * W), v = at(t + o * .07, x * W, SP + y * W); vis.quad(p, q, r, v, BR, K.VAULT); }
  { const p = at(T0 - .06, .2, 0); vis.box(p[0], p[1], 9.05, 9.3, 6, .3, 0, hex('#efe8da'), K.PLASTER); }
  for (const u of [-3.4, -4.6]) { const p = at(-.75, u, 0), z = 4.62; vis.box(p[0], p[1], z, z + .55, .7, .7, .1, hex('#a9a08f'), K.PLASTER); for (let i = 0; i < 7; i++) { const c = i * .9, r = .2 + (i % 3) * .05; vis.lathe(p[0] + Math.cos(c) * r, p[1] + Math.sin(c) * r, [[0, z + .5], [.17, z + .66], [.13, z + .86], [0, z + .95]], 5, hex(i % 3 ? '#3b5a2c' : '#a8262a'), K.PLAIN); } }
}
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const col4 = (both, vis, a, b, c, d) => both((g) => { if (g !== vis) g.quad(a, b, c, d, WHITE, 0); });
function ziro(s, vis, both, T) { const z = T.height(...s.c); both((g) => { g.lathe(...s.c, [[5.6, z - 5], [5, z + 4], [4.75, z + 13.4], [3.95, z + 13.4], [3.95, z + 12]], 28, hex('#94816a'), K.STONE); let sd = 7; for (let i = 0; i < 28; i++) { sd = (sd * 16807) % 2147483647; const a = (i + .5) / 28 * 6.283, h = Math.max(.15, 1.5 + Math.sin(a * 2 + 1) * 1.1 + (sd / 2147483647 - .5) * .9 - (i % 9 === 4 ? 1.6 : 0)); g.box(s.c[0] + Math.cos(a) * 4.35, s.c[1] + Math.sin(a) * 4.35, z + 13.2, z + 13.4 + h, .82, 1.02, a, hex('#94816a'), K.STONE); } g.poly(Array.from({ length: 28 }, (_, i) => [s.c[0] + Math.cos(i / 28 * 6.283) * 4.2, s.c[1] + Math.sin(i / 28 * 6.283) * 4.2]), [], z + 12.2, GREY, K.STONE); }); both((g) => { g.box(s.c[0] + 9, s.c[1] + 2, z - 6, z + 5, 9, 1, .5, hex('#a39a88'), K.STONE); g.box(s.c[0] - 9, s.c[1] + 4, z - 6, z + 4.5, 9, 1, -.6, hex('#a39a88'), K.STONE); }); }
function bando(s, vis, both, T) { both((g) => g.prism(s.ring, s.z - 9, s.z + 6.5, WHITE, K.PLASTER, hex('#cfc9bc'), K.ROOF)); vis.box(s.c[0] + 5, s.c[1] - 3, s.z + 6.5, s.z + 9.6, 1.8, .7, .5, WHITE, K.PLASTER); }

/** The paved belvedere over the south range of the piazza, level with the coast road: rail over the square, benches facing the sea, bus shelter. Lamps come from the data. */
function belvedere(W, vis, both, col) {
  const Q = W.special.belvedere, zAt = (x) => 13.56 + Math.max(0, Math.min(1, (x + 2) / 45)) * .3, WALL = hex('#d9b57c'), SL = hex('#a59c8e'), IR = hex('#24282a'), road = W.streets.filter((s) => s.k === 'primary' && s.br).flatMap((s) => s.p), dR = (x, y) => { let m = 1e9; for (let i = 1; i < road.length; i++) { const a = road[i - 1], b = road[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy; if (l2 > 60) continue; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (l2 || 1))); m = Math.min(m, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t)); } return m; };
  const area = Q.reduce((t, p, i) => { const q = Q[(i + 1) % Q.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0), R = area > 0 ? Q : [...Q].reverse(), P3 = (p) => [p[0], p[1], zAt(p[0])];
  const V = R.map((p) => new THREE.Vector2(p[0], p[1])); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(V, [])) both((g) => g.tri(P3(R[a]), P3(R[b]), P3(R[c]), SL, K.SLAB));
  const houses = W.buildings.filter((b) => !b.bel && b.top > 14.5 && Math.abs(b.r[0][0][0] - 15) < 45 && Math.abs(b.r[0][0][1]) < 30), blocked = (x, y) => houses.some((b) => inRing(x, y, b.r[0]));
  R.forEach((p, i) => { const q = R[(i + 1) % R.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < .05) return; const d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], o = [d[1], -d[0]], A = P3(p), B = P3(q); both((g) => g.quad([p[0], p[1], 12.9], [q[0], q[1], 12.9], B, A, WALL, K.PLASTER));
    const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], a = Math.atan2(d[1], d[0]), z = zAt(m[0]); if (Math.hypot(m[0] + .88, m[1] + 12.26) < 1.4 || (dR(m[0], m[1]) < 4 && m[0] > -1.6) || blocked(m[0] + o[0] * .6, m[1] + o[1] * .6)) return;
    vis.box(m[0] - o[0] * .12, m[1] - o[1] * .12, z, z + .3, l, .26, a, hex('#d8cfbd'), K.PLASTER); col.box(m[0] - o[0] * .12, m[1] - o[1] * .12, z, z + 1.1, l, .26, a, IR, 0); for (const h of [.42, 1.04]) vis.box(m[0] - o[0] * .12, m[1] - o[1] * .12, z + h, z + h + .05, l, .05, a, IR, K.PLAIN); for (let t = .07; t < l; t += .15) vis.box(p[0] + d[0] * t - o[0] * .12, p[1] + d[1] * t - o[1] * .12, z + .3, z + 1.06, .018, .018, a, IR, K.PLAIN); });
  // benches between the lamps, looking out over the road to the beach
  const A = .215, U = [Math.cos(A), Math.sin(A)], N = [Math.sin(A), -Math.cos(A)], line = (x) => { let y = 8; while (y > -20 && !(dR(x, y) < 5.6 && inRing(x, y, Q))) y -= .1; return y; };
  for (const x of [9.5, 14.5, 17.5, 24.5, 28]) { const y = line(x), z = zAt(x), P = (u, v) => [x + U[0] * u + N[0] * v, y + U[1] * u + N[1] * v]; if (y < -19) continue;
    for (const v of [-.18, -.02, .14]) vis.box(...P(0, v), z + .43, z + .47, 1.7, .13, A, hex('#6d4a2c'), K.WOOD); for (const [v, h] of [[-.31, .6], [-.35, .77]]) vis.box(...P(0, v), z + h, z + h + .13, 1.7, .035, A, hex('#6d4a2c'), K.WOOD);
    for (const u of [-.68, .68]) { vis.box(...P(u, .16), z, z + .43, .05, .06, A, IR, K.PLAIN); vis.box(...P(u, -.24), z, z + .43, .05, .07, A, IR, K.PLAIN); vis.box(...P(u, 0), z + .39, z + .43, .05, .5, A, IR, K.PLAIN); vis.box(...P(u, -.33), z + .43, z + .92, .05, .045, A, IR, K.PLAIN); vis.box(...P(u, -.04), z + .02, z + .07, .05, .56, A, IR, K.PLAIN); } col.box(...P(0, -.08), z, z + .9, 1.7, .55, A, IR, 0); }
  { const x = 5.6, y = line(x) + .5, z = zAt(x), P = (u, v) => [x + U[0] * u + N[0] * v, y + U[1] * u + N[1] * v], G = hex('#2c3532'); for (const u of [-1.5, 1.5]) for (const v of [-.6, .6]) vis.box(...P(u, v), z, z + 2.35, .07, .07, A, G, K.PLAIN); vis.box(...P(0, 0), z + 2.35, z + 2.5, 3.4, 1.6, A, G, K.PLAIN); vis.box(...P(0, -.6), z + .35, z + .4, 3, .04, A, G, K.PLAIN); vis.box(...P(0, -.45), z + .42, z + .47, 2.6, .35, A, hex('#6d4a2c'), K.WOOD); vis.box(...P(1.5, 0), z + .3, z + 2.1, .1, 1.1, A, hex('#d8c7a0'), K.PLAIN); vis.box(...P(1.56, 0), z + .75, z + 1.5, .02, .8, A, hex('#8a6a48'), K.PLAIN); col.box(...P(1.5, 0), z, z + 2.3, .15, 1.3, A, G, 0); col.box(...P(0, -.6), z, z + 2.3, 3, .1, A, G, 0); }
}
// stroke lettering for painted signs: each glyph is a set of polylines on a 4 x 6 grid
export const GLYPH = { Z: [[0, 6, 4, 6, 0, 0, 4, 0]], V: [[0, 6, 2, 0, 4, 6]], B: [[0, 3, 3, 3, 4, 4, 4, 5, 3, 6, 0, 6, 0, 0, 3, 0, 4, 1, 4, 2, 3, 3]], S: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]], C: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1]], U: [[0, 6, 0, 1, 1, 0, 3, 0, 4, 1, 4, 6]], O: [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]], L: [[0, 6, 0, 0, 4, 0]], A: [[0, 0, 2, 6, 4, 0], [.8, 2.2, 3.2, 2.2]], P: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3]], R: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3], [2, 3, 4, 0]], I: [[2, 0, 2, 6]], M: [[0, 0, 0, 6, 2, 3, 4, 6, 4, 0]], E: [[4, 0, 0, 0, 0, 6, 4, 6], [0, 3, 3, 3]], N: [[0, 0, 0, 6, 4, 0, 4, 6]], T: [[0, 6, 4, 6], [2, 6, 2, 0]] };
/** Scuola primaria Enrico Proto on Piazzale Europa: white ends, yellow centre of seven bays under a curved gable. Bays counted from a night photograph. */
function school(vis, both, inst) {
  const O = [-43.9, 60.6], E = [-64.2, 79.6], len = Math.hypot(E[0] - O[0], E[1] - O[1]), u = [(E[0] - O[0]) / len, (E[1] - O[1]) / len], n = [u[1], -u[0]].map((v) => (u[1] > 0 ? v : -v)), z = 16.05, an = Math.atan2(u[1], u[0]), ang = Math.atan2(n[0], -n[1]), P = (t, d) => [O[0] + u[0] * t + n[0] * d, O[1] + u[1] * t + n[1] * d], bay = len / 11, YEL = hex('#dda23a'), WH = hex('#efe5d4'), GR = hex('#2f6b4c'), box = (t, d, z0, z1, w, dp, c, k = K.PLASTER) => vis.box(...P(t, d), z0, z1, w, dp, an, c, k), f1 = z + 4.3, f2 = z + 8.2, top = z + 12.3;
  const mid = bay * 4.5; box(mid, .05, f1 - .5, top - .1, bay * 7, .14, YEL); box(mid, .1, f1 - .62, f1 - .46, bay * 7, .3, WH); // painted centre and string course
  for (const [a, b] of [[0, 1], [1, 8], [8, 11]]) box((a + b) / 2 * bay, .2, top - .12, top + .12, (b - a) * bay, .5, WH);
  { const R = 2.0, S = 14, c = [], q = (a, k, d) => [...P(mid + Math.cos(a) * R * k, d), top - .15 + Math.sin(a) * R * .62 * k]; for (let i = 0; i < S; i++) { const a = i / S * Math.PI, b = (i + 1) / S * Math.PI; for (const [d, flip] of [[.13, 0], [-.2, 1]]) { const t = [[...P(mid, d), top - .15], q(a, 1, d), q(b, 1, d)]; flip ? vis.tri(t[2], t[1], t[0], YEL, K.PLASTER) : vis.tri(t[0], t[2], t[1], YEL, K.PLASTER); vis.tri(t[2], t[1], t[0], YEL, K.PLASTER); } vis.quad(q(a, 1.12, .3), q(b, 1.12, .3), q(b, 1.12, -.25), q(a, 1.12, -.25), WH, K.PLASTER); vis.quad(q(a, 1.12, -.25), q(b, 1.12, -.25), q(b, 1.12, .3), q(a, 1.12, .3), WH, K.PLASTER); vis.quad(q(a, 1, .3), q(b, 1, .3), q(b, 1.12, .3), q(a, 1.12, .3), WH, K.PLASTER); vis.quad(q(a, 1.12, .3), q(b, 1.12, .3), q(b, 1, .3), q(a, 1, .3), WH, K.PLASTER); } }
  for (let i = 0; i < 11; i++) { const t = (i + .5) * bay; for (const f of [f1, f2]) { const h = ((i * 37 + f * 11) % 10) / 10; if (i === 4) { inst.arched.push([...P(t, .13), f - .15, ang, null, h]); box(t, .55, f - .3, f - .16, 2, .95, WH); for (const y of [0, .9]) box(t, 1.0, f - .16 + y, f - .11 + y, 2, .05, GR, K.PLAIN); for (let k = -.95; k <= .96; k += .19) box(t + k, 1.0, f - .16, f + .74, .025, .025, GR, K.PLAIN); for (const s of [-1, 1]) for (const y of [0, .9]) box(t + s, .55, f - .16 + y, f - .11 + y, .05, .9, GR, K.PLAIN); } else inst.arched.push([...P(t, i > 0 && i < 8 ? .13 : .03), f, ang, null, h]); }
    if (i % 5 === 2) { inst.door.push([...P(t, .03), z, ang, null, 0]); inst.surround.push([...P(t, .03), z, ang, null, 0]); } else if (i % 2) inst.small.push([...P(t, .03), z + 1.7, ang, null, .5]); }
  const word = (w, t0, h) => { [...w].forEach((ch, i) => { for (const L of GLYPH[ch] || []) for (let k = 0; k < L.length - 2; k += 2) { const s = h / 6, A = [t0 + (i * 5.6 + L[k]) * s, f2 - .95 + L[k + 1] * s], B = [t0 + (i * 5.6 + L[k + 2]) * s, f2 - .95 + L[k + 3] * s], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, w2 = .035, nx = -(B[1] - A[1]) / l * w2, ny = (B[0] - A[0]) / l * w2, V = (q, g) => [...P(q[0] + nx * g, .135), q[1] + ny * g]; vis.quad(V(A, -1), V(B, -1), V(B, 1), V(A, 1), hex('#3a2a1c'), K.PLAIN); vis.quad(V(A, 1), V(B, 1), V(B, -1), V(A, -1), hex('#3a2a1c'), K.PLAIN); } }); };
  word('SCUOLE PRIMARIE', bay * 1.12, .42); word('ENRICO PROTO', bay * 5.25, .42);
}
