import { hex, inRing } from './util.js';
import { K } from './materials.js';
const WHITE = hex('#efe9dc'), CREAM = hex('#e6dcc6'), TUFA = hex('#a58a68'), GREY = hex('#8d867a'), IRON = hex('#2a2c2c'), MAJ = hex('#b9a04a'), MAJG = hex('#4f7f57'), DARK = hex('#2b2620');
const arc = (r, z, n = 8, k = 1) => Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * Math.PI / 2; return [Math.cos(t) * r, z + Math.sin(t) * r * k]; });

export function buildLandmarks(W, T, vis, col) {
  const both = (f) => { f(vis); f(col); };
  collegiata(W.special.collegiata, vis, both, T); birecto(W.special.birecto, vis, both, T); ziro(W.special.ziro, vis, both, T); bando(W.special.bando, vis, both, T);
  { const d = W.special.duomo; both((g) => { g.prism(d.ring, d.z - 4, d.z + 15, CREAM, K.PLASTER, hex('#a8623f'), K.TILE); }); vis.box(d.c[0] + 26, d.c[1] + 16, d.z, d.z + 24, 7, 7, .15, WHITE, K.PLASTER); vis.lathe(d.c[0] + 26, d.c[1] + 16, [[2.6, d.z + 24], [2.6, d.z + 29], ...arc(2.6, d.z + 29, 6, 1.4)], 16, MAJG, K.MAJOLICA); }
  for (const r of W.breakwaters) both((g) => rocks(r, g));
}
function rocks(ring, g) { const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]); let s = 5; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let x = Math.min(...xs); x < Math.max(...xs); x += 2.1) for (let y = Math.min(...ys); y < Math.max(...ys); y += 2.1) { const a = x + rnd(), b = y + rnd(); if (inRing(a, b, ring)) g.box(a, b, -4, .3 + rnd() * 1.5, 2 + rnd() * 1.4, 2 + rnd() * 1.2, rnd() * 3, hex(['#8f897d', '#7d786e', '#9c968a'][Math.floor(rnd() * 3)]), K.STONE); } }

function collegiata(s, vis, both, T) {
  const z = 21.2; both((g) => g.prism(s.ring.map(([x, y]) => [s.c[0] + (x - s.c[0]) * 1.02, s.c[1] + (y - s.c[1]) * 1.02]), 4, z, CREAM, K.STONE, hex('#a39c90'), K.COBBLE));
  // nave and aisles run north-south; the west side carries the tower
  both((g) => { g.box(92, 0, z, z + 9, 24, 29, 0, WHITE, K.PLASTER); g.box(92, 0, z + 9, z + 14, 12, 29, 0, WHITE, K.PLASTER); g.lathe(92, -13.5, [[8.5, 4], [8.5, z + 9.5], [0, z + 12]], 24, WHITE, K.PLASTER); });
  vis.quad([85.6, -15, z + 14], [98.4, -15, z + 14], [98.4, 14, z + 14], [85.6, 14, z + 14], hex('#a8623f'), K.TILE);
  facade(vis, 92, 14.7, z);
  // drum, majolica dome, lantern
  const dz = z + 13; vis.lathe(92, -5, [[6.3, dz - 2], [6.3, dz + 4.2], [6.8, dz + 4.4], [6.8, dz + 4.9], [6.1, dz + 5]], 24, WHITE, K.PLASTER); vis.lathe(92, -5, arc(6.1, dz + 5, 12, 1.05), 32, MAJ, K.MAJOLICA);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + .39; vis.box(92 + Math.cos(a) * 6.3, -5 + Math.sin(a) * 6.3, dz + .6, dz + 3.4, .12, 1.4, a, DARK, K.PLAIN); }
  vis.lathe(92, -5, [[1.1, dz + 11.1], [1.1, dz + 13.2], [1.35, dz + 13.3], ...arc(1.15, dz + 13.4, 5, 1.2), [.08, dz + 15.6], [0, dz + 16.4]], 16, WHITE, K.PLASTER);
  // tufa bell tower with two belfry stages
  const tx = 79.5, ty = 10.5; both((g) => g.box(tx, ty, z - 8, z + 19, 6.4, 6.4, 0, TUFA, K.STONE));
  for (const q of [z + 9, z + 13.8, z + 19]) vis.box(tx, ty, q, q + .5, 7.1, 7.1, 0, hex('#b9a383'), K.STONE);
  for (const [q, h] of [[z + 10.4, 2.9], [z + 15.2, 3]]) for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; vis.box(tx + Math.cos(a) * 3.18, ty + Math.sin(a) * 3.18, q, q + h, .14, 1.9, a, DARK, K.PLAIN); }
  both((g) => g.box(tx, ty, z + 19.5, z + 22.4, 4.6, 4.6, .785, TUFA, K.STONE)); vis.lathe(tx, ty, [[2.6, z + 22.4], ...arc(2.3, z + 22.5, 6, 1.2), [.06, z + 26]], 16, hex('#b9a383'), K.STONE);
}
function facade(g, cx, y, z) {
  const top = (u) => { const a = Math.abs(u); return a < 5.2 ? z + 16.2 + 1.8 * Math.sqrt(1 - (a / 5.2) ** 2) : a < 8 ? z + 10.6 + 4.4 * (1 - Math.sin(((a - 5.2) / 2.8) * 1.5708)) : z + 10.2 - (a - 8) * .12; };
  const N = 72, X = 12.4, d = .9; for (let i = 0; i < N; i++) { const u = -X + (2 * X * i) / N, v = -X + (2 * X * (i + 1)) / N, a = top(u), b = top(v); g.quad([cx + v, y + d, z], [cx + u, y + d, z], [cx + u, y + d, a], [cx + v, y + d, b], WHITE, K.PLASTER); g.quad([cx + u, y, z], [cx + v, y, z], [cx + v, y, b], [cx + u, y, a], WHITE, K.PLASTER); g.quad([cx + u, y + d + .25, a], [cx + u, y - .1, a], [cx + v, y - .1, b], [cx + v, y + d + .25, b], CREAM, K.PLASTER); }
  for (const u of [-11.6, -8, -4.9, 4.9, 8, 11.6]) { const h = Math.abs(u) < 5 ? 15.5 : 9.6; g.box(cx + u, y + d + .12, z, z + h, .85, .35, 0, CREAM, K.PLASTER); g.box(cx + u, y + d + .16, z + h - .5, z + h, 1.1, .5, 0, WHITE, K.PLASTER); }
  g.box(cx, y + d + .2, z + 9.4, z + 9.95, 24.8, .7, 0, WHITE, K.PLASTER); g.box(cx, y + d + .2, z + 15.5, z + 16, 11, .7, 0, WHITE, K.PLASTER);
  g.box(cx, y + d + .1, z, z + 4.3, 3.4, .5, 0, GREY, K.STONE); g.box(cx, y + d + .2, z, z + 3.7, 2.2, .4, 0, hex('#4c3a26'), K.WOOD); g.box(cx, y + d + .02, z + 11, z + 13.8, 1.9, .12, 0, DARK, K.PLAIN);
  for (const s of [-1, 1]) { g.box(cx + s * 6.5, y + d + .05, z, z + 3, 1.5, .2, 0, hex('#4c3a26'), K.WOOD); g.box(cx + s * 6.5, y + d + .04, z + 5.6, z + 7.6, 1.3, .1, 0, DARK, K.PLAIN); }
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
