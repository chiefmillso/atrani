import { hex, inRing } from './util.js';
import { K } from './materials.js';
const WHITE = hex('#efe9dc'), CREAM = hex('#e6dcc6'), TUFA = hex('#a58a68'), GREY = hex('#8d867a'), IRON = hex('#2a2c2c'), MAJ = hex('#b9a04a'), MAJG = hex('#4f7f57'), DARK = hex('#2b2620');
const arc = (r, z, n = 8, k = 1) => Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * Math.PI / 2; return [Math.cos(t) * r, z + Math.sin(t) * r * k]; });

export function buildLandmarks(W, T, vis, col, inst) {
  const both = (f) => { f(vis); f(col); };
  collegiata(W.special.collegiata, vis, both, T, inst); birecto(W.special.birecto, vis, both, T); ziro(W.special.ziro, vis, both, T); bando(W.special.bando, vis, both, T);
  { const d = W.special.duomo; both((g) => { g.prism(d.ring, d.z - 4, d.z + 15, CREAM, K.PLASTER, hex('#a8623f'), K.TILE); }); vis.box(d.c[0] + 26, d.c[1] + 16, d.z, d.z + 24, 7, 7, .15, WHITE, K.PLASTER); vis.lathe(d.c[0] + 26, d.c[1] + 16, [[2.6, d.z + 24], [2.6, d.z + 29], ...arc(2.6, d.z + 29, 6, 1.4)], 16, MAJG, K.MAJOLICA); }
  { let q = 5; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647); for (const [x, y, r] of W.searocks) boulder(vis, x, y, .1 + rnd() * .5, r, rnd, hex(['#7d766a', '#6a645a', '#8f887b'][Math.floor(rnd() * 3)])); }
  for (const l of W.groynes) both((g) => groyne(l, g)); for (const r of W.breakwaters) both((g) => rocks(r, g));
}
function rocks(ring, g) { const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]); let s = 5; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let x = Math.min(...xs); x < Math.max(...xs); x += 2.1) for (let y = Math.min(...ys); y < Math.max(...ys); y += 2.1) { const a = x + rnd(), b = y + rnd(); if (inRing(a, b, ring)) g.box(a, b, -4, .3 + rnd() * 1.5, 2 + rnd() * 1.4, 2 + rnd() * 1.2, rnd() * 3, hex(['#8f897d', '#7d786e', '#9c968a'][Math.floor(rnd() * 3)]), K.STONE); } }

function groyne(l, g) { let s = 9; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < l.length - 1; i++) { const [a, b] = [l[i], l[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.1); for (let k = 0; k < n; k++) for (const o of [-1.3, 0, 1.3]) { const t = (k + rnd() * .5) / n, z = Math.max(0, 2.3 - (i + t) * 1.1) + (o ? 0 : .5); boulder(g, a[0] + (b[0] - a[0]) * t + o * .9 + rnd() - .5, a[1] + (b[1] - a[1]) * t + rnd() - .5, z, .7 + rnd() * .5, rnd, hex(['#cfc9bd', '#bdb6a8', '#dcd7cc'][Math.floor(rnd() * 3)])); } } }
function boulder(g, x, y, z, r, rnd, c) { const j = () => .75 + rnd() * .5, R = [j(), j(), j(), j(), j(), j()].map((k) => k * r), top = Array.from({ length: 6 }, (_, i) => [x + Math.cos(i * 1.047) * R[i] * .72, y + Math.sin(i * 1.047) * R[i] * .72, z + r * (.45 + rnd() * .3)]), low = Array.from({ length: 6 }, (_, i) => [x + Math.cos(i * 1.047) * R[i] * 1.1, y + Math.sin(i * 1.047) * R[i] * 1.1, z - r * .9]); for (let i = 0; i < 6; i++) { const k = (i + 1) % 6; g.quad(low[i], low[k], top[k], top[i], c, K.ROOF); g.tri(top[i], top[k], [x, y, z + r * .75], c, K.ROOF); } }

const PINK = hex('#dd9c8a'), PALEC = hex('#eadfc9'), TILE = hex('#b9623c'), GREEN = hex('#1f3a30');
/** Collegiata di Santa Maria Maddalena, proportioned from photographs: nave north-south, facade on the terrace, apse and domes over the sea. */
function collegiata(s, vis, both, T, inst) {
  const z = 27, B = (x, y, z0, z1, w, d, c, k = K.PLASTER, a = 0) => both((g) => g.box(x, y, z0, z1, w, d, a, c, k)), V = (x, y, z0, z1, w, d, c, k = K.PLASTER, a = 0) => vis.box(x, y, z0, z1, w, d, a, c, k);
  // the four-storey white block it stands on
  both((g) => g.prism(s.ring, 6, z, hex('#ece6da'), K.PLASTER, hex('#a39c90'), K.COBBLE)); vis.prism(s.ring.map(([x, y]) => [s.c[0] + (x - s.c[0]) * 1.015, s.c[1] + (y - s.c[1]) * 1.015]), z - .35, z + .05, WHITE, K.PLASTER);
  s.ring.forEach((a, i) => { const e = s.ring[(i + 1) % s.ring.length], dx = e[0] - a[0], dy = e[1] - a[1], l = Math.hypot(dx, dy); if ((a[1] + e[1]) / 2 > 12 || l < 2.4) return; const nx = dy / l, ny = -dx / l, n = Math.max(1, Math.floor(l / 3)); for (let q = 0; q < n; q++) { const t = (q + .5) / n, x = a[0] + dx * t + nx * .02, y = a[1] + dy * t + ny * .02; for (let f = 0; f < 4; f++) { const zf = 15.6 + f * 2.9; if (T.height(x + nx, y + ny) > zf - .5) continue; const h = Math.abs(Math.sin(x * 12.9 + y * 7.7 + f * 31)); inst[f === 1 || f === 2 ? (h < .75 ? 'window' : 'small') : 'small'].push([x, y, zf + .7, Math.atan2(nx, -ny), null, h]); } } });
  const cx = 90; // nave with clerestory, low aisles under raking buttresses
  B(cx, 5, z, z + 10.6, 12.5, 20, PINK); B(cx - 9, 5, z, z + 5.4, 6, 20, PINK); B(cx + 8.6, 4, z, z + 5.4, 5.4, 18, PINK);
  const roof = (a, b, c, d) => vis.quad(a, b, c, d, TILE, K.TILE);
  roof([cx - 6.7, -5, z + 10.5], [cx, -5, z + 13], [cx, 15.2, z + 13], [cx - 6.7, 15.2, z + 10.5]); roof([cx, -5, z + 13], [cx + 6.7, -5, z + 10.5], [cx + 6.7, 15.2, z + 10.5], [cx, 15.2, z + 13]);
  roof([cx - 12.4, -5, z + 5.3], [cx - 6.2, -5, z + 7.7], [cx - 6.2, 15.1, z + 7.7], [cx - 12.4, 15.1, z + 5.3]); roof([cx + 6.2, -5, z + 7.7], [cx + 11.6, -5, z + 5.3], [cx + 11.6, 13.1, z + 5.3], [cx + 6.2, 13.1, z + 7.7]);
  for (let i = 0; i < 5; i++) { const y = 14.4 - i * 4.5; for (const g of [vis]) for (const o of [-.22, .22]) g.quad([cx - 12.3, y + o, z + 5], [cx - 6.2, y + o, z + 5], [cx - 6.2, y + o, z + 10], [cx - 12.3, y + o, z + 6.1], PALEC, K.PLASTER); vis.quad([cx - 12.3, y - .22, z + 6.1], [cx - 6.2, y - .22, z + 10], [cx - 6.2, y + .22, z + 10], [cx - 12.3, y + .22, z + 6.1], TILE, K.TILE); if (i < 4) { lunette(vis, cx - 6.28, y - 2.25, z + 8.2, 1.05, -1); lunette(vis, cx - 12.03, y - 2.25, z + 3, .8, -1); } V(cx - 12.02, y, z, z + 5.4, .16, .7, PALEC); }
  V(cx - 12.05, 5, z + 5, z + 5.5, .3, 20.3, PALEC); V(cx - 6.3, 5, z + 10.1, z + 10.6, .3, 20.3, PALEC); V(cx - 12.02, 5, z, z + .5, .2, 20.2, PALEC);
  // polygonal choir
  const ap = [[80.5, -4], [80.8, -11.5], [84.5, -16.2], [89.5, -17.6], [96.2, -16.2], [101.5, -12], [103, -4]], hz = z + 12.2, ac = [91.5, -7.5]; both((g) => g.prism(ap, z, hz, PALEC, K.PLASTER));
  ap.forEach((a, i) => { const e = ap[(i + 1) % ap.length], o = (p, k) => [ac[0] + (p[0] - ac[0]) * k, ac[1] + (p[1] - ac[1]) * k]; vis.tri([...o(a, 1.06), hz - .1], [...o(e, 1.06), hz - .1], [...ac, hz + 3.3], TILE, K.TILE); vis.quad([...o(e, 1.06), hz - .1], [...o(a, 1.06), hz - .1], [...a, hz - .5], [...e, hz - .5], WHITE, K.PLASTER); if (i === 6) return; const l = Math.hypot(e[0] - a[0], e[1] - a[1]), an = Math.atan2(e[1] - a[1], e[0] - a[0]), m = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2]; vis.box(m[0], m[1], z + 1.1, hz - 1.4, l - 1.7, .16, an, i < 2 ? PINK : hex('#ecd9bd'), K.PLASTER); vis.box(m[0], m[1], z + 6.7, z + 9.4, 1.7, .36, an, WHITE, K.PLASTER); vis.box(m[0], m[1], z + 6.95, z + 9.15, 1.2, .42, an, DARK, K.PLAIN); });
  const dome = (x, y, base, r, dr) => { vis.lathe(x, y, [[r * 1.02, base - 3], [r * 1.02, base + dr], [r * 1.12, base + dr + .1], [r * 1.12, base + dr + .4], [r, base + dr + .5]], 24, PALEC, K.PLASTER); vis.lathe(x, y, arc(r, base + dr + .5, 12, 1), 32, MAJ, K.MAJOLICA); const t = base + dr + .5 + r; vis.lathe(x, y, [[r * .27, t - .2], [r * .25, t + r * .55], [r * .34, t + r * .57], [r * .34, t + r * .63]], 12, PALEC, K.PLASTER); vis.lathe(x, y, arc(r * .27, t + r * .63, 5, 1.3), 12, MAJ, K.MAJOLICA); vis.lathe(x, y, [[r * .05, t + r * .9], [r * .02, t + r * 1.45]], 6, IRON, K.PLAIN); for (let i = 0; i < 8; i++) { const a = i * .785 + .39; vis.box(x + Math.cos(a) * r, y + Math.sin(a) * r, base + dr * .3, base + dr * .85, .12, r * .28, a, DARK, K.PLAIN); } };
  dome(cx, -3.2, z + 12, 4.1, 2.6); B(79, -4, z - 3, z + 8.8, 5.4, 5.4, PINK); V(79, -4, z + 8.4, z + 8.9, 5.9, 5.9, PALEC); V(76.25, -4, z + 4.4, z + 6.6, .14, 1.2, DARK, K.PLAIN); for (const q of [-6.4, -1.6]) V(76.3, q, z - 3, z + 8.4, .2, .6, PALEC); dome(79, -4, z + 8.8, 2.15, 1.7);
  // facade and tower
  facade(vis, 89.6, 15.1, z); col1(both, vis, 89.6, 15.1, z);
  tower(vis, both, 104.3, 12.6, z);
  both((g) => g.poly([[76.5, 15], [107, 15], [107, 29], [76.5, 32]], [], z + .02, hex('#a29b8e'), K.COBBLE));
  // terrace railing over the sea
  for (const [x0, y0, x1, y1] of [[107, 16, 107, 21.3]]) { const l = Math.hypot(x1 - x0, y1 - y0); V((x0 + x1) / 2, (y0 + y1) / 2, z - .2, z + 1, x0 === x1 ? .3 : l, x0 === x1 ? l : .3, WHITE); }
}
const col1 = (both, vis, x, y, z) => both((g) => { if (g !== vis) g.box(x, y + .4, z, z + 10, 23, 1.6, 0, WHITE, 0); });
function lunette(g, x, y, z, r, s) { const n = 8, ring = (R, d, c) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI, b = (i + 1) / n * Math.PI; g.tri([x + s * d, y, z], [x + s * d, y - Math.cos(a) * R * s, z + Math.sin(a) * R], [x + s * d, y - Math.cos(b) * R * s, z + Math.sin(b) * R], c, K.PLAIN); } }; ring(r * 1.25, .04, WHITE); ring(r, .08, DARK); }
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
  const BR = hex('#7c5638'), PAN = hex('#e3dccb'), DK = hex('#5e4130'), S = (z0, z1, w, c, k = K.STONE) => vis.box(x, y, z0, z1, w, w, 0, c, k);
  both((g) => g.box(x, y, z - 14, z + 19.5, 5.4, 5.4, 0, PAN, K.PLASTER));
  const corners = (z0, z1, w) => { for (const a of [-1, 1]) for (const b of [-1, 1]) vis.box(x + a * (w / 2 - .45), y + b * (w / 2 - .45), z0, z1, 1.15, 1.15, 0, BR, K.STONE); };
  corners(z - 14, z + 9.4, 5.6); corners(z + 10.2, z + 18.6, 5.4); S(z, z + 1.1, 6.1, BR); S(z + 8.7, z + 9.2, 6, BR); S(z + 9.2, z + 9.9, 6.7, BR); S(z + 18.4, z + 18.9, 5.9, BR); S(z + 18.9, z + 19.7, 6.9, BR);
  const arch = (cx, cy, a, z0, h, w, c1, d) => { vis.box(cx + Math.cos(a) * d, cy + Math.sin(a) * d, z0 - .3, z0 + h + .45, .2, w + .8, a, BR, K.STONE); vis.box(cx + Math.cos(a) * d, cy + Math.sin(a) * d, z0, z0 + h, .3, w, a, c1, K.PLAIN); };
  for (let i = 0; i < 4; i++) { const a = i * 1.5708; arch(x, y, a, z + 12, 4.4, 1.7, DARK, 2.7); arch(x, y, a, z + 3, 3.4, 1.3, hex('#cfc6b3'), 2.7); }
  const oct = (r, z0, z1, c) => vis.lathe(x, y, [[r, z0], [r, z1], [0, z1]], 8, c, K.STONE);
  oct(2.55, z + 19.7, z + 24.6, DK); oct(3.1, z + 24.4, z + 24.9, BR); oct(2.25, z + 24.9, z + 29, DK); oct(2.85, z + 28.9, z + 29.4, BR); oct(1.9, z + 29.4, z + 30.4, DK); vis.lathe(x, y, [[2.2, z + 30.4], [2.3, z + 30.7], [1.3, z + 31.6], [.2, z + 32.1], [.05, z + 32.2], [.05, z + 34.4], [0, z + 34.4]], 8, DK, K.STONE); vis.box(x, y, z + 33.4, z + 33.55, 1, .1, 0, IRON, K.PLAIN);
  for (let i = 0; i < 8; i++) { const a = i * .7854 + .3927; vis.box(x + Math.cos(a) * 2.34, y + Math.sin(a) * 2.34, z + 20.6, z + 23.4, .16, .95, a, i % 2 ? DARK : hex('#8d7154'), K.PLAIN); vis.box(x + Math.cos(a) * 2.06, y + Math.sin(a) * 2.06, z + 25.6, z + 28, .16, .85, a, DARK, K.PLAIN); for (const [r, q0, q1] of [[2.6, 19.7, 24.4], [2.3, 24.9, 28.9]]) { const e = i * .7854; vis.box(x + Math.cos(e) * r, y + Math.sin(e) * r, z + q0, z + q1, .4, .4, e, BR, K.STONE); } }
}
function birecto(s, vis, both, T) {
  // white church at the head of the piazza, raised on a flight of steps
  const z = 8.4; both((g) => g.prism(s.ring, 3, z + 9, WHITE, K.PLASTER, hex('#b9b2a4'), K.ROOF)); const a = [-10.36, 24.46], b = [.95, 27.15], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = [Math.sin(ang), -Math.cos(ang)], at = (u, d) => [m[0] + Math.cos(ang) * u + n[0] * d, m[1] + Math.sin(ang) * u + n[1] * d];
  const steps = 20; for (let i = 0; i < steps; i++) { const d = .3 + (steps - i) * .3, w = 5.2 + (steps - i) * .06, p = at(0, d / 2); vis.box(p[0], p[1], 4, 4.62 + ((i + 1) * (z - 4.62)) / steps, w, d, ang, hex('#a19a8d'), K.STEP); }
  { const A = at(-2.9, 6.6), B = at(2.9, 6.6), C = at(2.9, 0), D = at(-2.9, 0); col4(both, vis, [...A, 4.62], [...B, 4.62], [...C, z + .02], [...D, z + .02]); }
  const bx = (u, d, z0, z1, w, t, c, k) => { const p = at(u, d); vis.box(p[0], p[1], z0, z1, w, t, ang, c, k); };
  bx(0, .15, z, z + 3.4, 2.7, .3, GREY, K.STONE); bx(0, .22, z, z + 2.9, 1.8, .3, hex('#46433a'), K.WOOD); for (const u of [-5, -2.6, 2.6, 5]) bx(u, .1, z, z + 8.4, .6, .28, CREAM, K.PLASTER); bx(0, .15, z + 8.4, z + 9, 11.6, .6, CREAM, K.PLASTER); bx(0, .06, z + 4.8, z + 6.9, 1.5, .1, DARK, K.PLAIN);
  // clock gable and little belfry
  bx(0, -.3, z + 9, z + 12.2, 4.4, .9, WHITE, K.PLASTER); bx(0, .2, z + 9.6, z + 11.3, 1.7, .1, hex('#f7f4ea'), K.PLAIN); bx(0, .27, z + 10.4, z + 11.15, .07, .05, DARK, K.PLAIN); bx(.25, .27, z + 10.4, z + 10.47, .5, .05, DARK, K.PLAIN); bx(-.85, -.3, z + 12.2, z + 14, .45, .8, WHITE, K.PLASTER); bx(.85, -.3, z + 12.2, z + 14, .45, .8, WHITE, K.PLASTER); bx(0, -.3, z + 14, z + 14.5, 2.5, 1, CREAM, K.PLASTER); const p = at(0, -.3); vis.lathe(p[0], p[1], [[.45, z + 12.7], [.3, z + 13.1], [.12, z + 13.6]], 10, IRON, K.PLAIN);
}
const col4 = (both, vis, a, b, c, d) => both((g) => { if (g !== vis) g.quad(a, b, c, d, WHITE, 0); });
function ziro(s, vis, both, T) { const z = T.height(...s.c); both((g) => { g.lathe(...s.c, [[5.6, z - 5], [5, z + 4], [4.7, z + 15], [4.7, z + 15.8], [4, z + 15.8], [4, z + 14]], 28, hex('#a39a88'), K.STONE); g.poly(Array.from({ length: 28 }, (_, i) => [s.c[0] + Math.cos(i / 28 * 6.283) * 4.2, s.c[1] + Math.sin(i / 28 * 6.283) * 4.2]), [], z + 14.2, GREY, K.STONE); }); both((g) => { g.box(s.c[0] + 9, s.c[1] + 2, z - 6, z + 5, 9, 1, .5, hex('#a39a88'), K.STONE); g.box(s.c[0] - 9, s.c[1] + 4, z - 6, z + 4.5, 9, 1, -.6, hex('#a39a88'), K.STONE); }); }
function bando(s, vis, both, T) { both((g) => g.prism(s.ring, s.z - 9, s.z + 6.5, WHITE, K.PLASTER, hex('#cfc9bc'), K.ROOF)); vis.box(s.c[0] + 5, s.c[1] - 3, s.z + 6.5, s.z + 9.6, 1.8, .7, .5, WHITE, K.PLASTER); }
