import { hex } from './util.js';
import { K } from './materials.js';
import { frame } from './details.js';
import { casement, balcony } from './town.js';
// The walkway from the coast road up to the Collegiata, from street and aerial photographs: broad steps on a wall of dark rubble with a white balustrade.
const WHT = hex('#f1ede3'), CAP = hex('#f6f2ea'), RUB = hex('#77706a'), BAND = hex('#9a958c'), IRON = hex('#24282a');
export function buildWalkway(W, vis, col) {
  const { wall: A, inner: N, up, lz, sq } = W.special.walkway, both = (f) => { f(vis); f(col); }; let run = 0;
  // retaining wall and balustrade along the road; the wall faces the road, on the right going up
  for (let i = 0; i < A.length - 1; i++) {
    const [a, b] = [A[i], A[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [d[1], -d[0]], q = (p, o, z) => [p[0] + n[0] * o, p[1] + n[1] * o, z], an = Math.atan2(d[1], d[0]); if (a[3] - a[2] < -.2) continue;
    both((g) => { g.quad(q(a, 0, a[2] - .6), q(b, 0, b[2] - .6), q(b, 0, b[3] - .2), q(a, 0, a[3] - .2), RUB, K.RUBBLE); g.quad(q(b, -.3, b[3] - .5), q(a, -.3, a[3] - .5), q(a, -.3, a[3]), q(b, -.3, b[3]), WHT, K.PLASTER); });
    vis.quad(q(a, .06, a[3] - .24), q(b, .06, b[3] - .24), q(b, .06, b[3]), q(a, .06, a[3]), BAND, K.ROOF); vis.quad(q(a, .06, a[3]), q(b, .06, b[3]), q(b, -.3, b[3]), q(a, -.3, a[3]), BAND, K.ROOF); vis.quad(q(b, .06, b[3] - .24), q(a, .06, a[3] - .24), q(a, 0, a[3] - .24), q(b, 0, b[3] - .24), BAND, K.ROOF);
    const bar = (o0, o1, z0, z1) => { for (const [x, y, u, v] of [[a, b, o1, o1], [b, a, o0, o0]]) vis.quad(q(x, u, x[3] + z0), q(y, v, y[3] + z0), q(y, v, y[3] + z1), q(x, u, x[3] + z1), CAP, K.PLASTER); vis.quad(q(a, o1, a[3] + z1), q(b, o1, b[3] + z1), q(b, o0, b[3] + z1), q(a, o0, a[3] + z1), CAP, K.PLASTER); vis.quad(q(b, o1, b[3] + z0), q(a, o1, a[3] + z0), q(a, o0, a[3] + z0), q(b, o0, b[3] + z0), CAP, K.PLASTER); };
    bar(-.24, 0, 0, .2); bar(-.27, .03, .84, 1.02); col.quad(q(a, 0, a[3]), q(b, 0, b[3]), q(b, 0, b[3] + 1.02), q(a, 0, a[3] + 1.02), WHT, 0); col.quad(q(b, -.27, b[3]), q(a, -.27, a[3]), q(a, -.27, a[3] + 1.02), q(b, -.27, b[3] + 1.02), WHT, 0);
    for (let t = .13; t < l; t += .27) { const p = [a[0] + d[0] * t - n[0] * .12, a[1] + d[1] * t - n[1] * .12], z = a[3] + (b[3] - a[3]) * t / l; vis.box(p[0], p[1], z + .16, z + .3, .2, .13, an, CAP, K.PLASTER); vis.box(p[0], p[1], z + .3, z + .72, .13, .12, an, CAP, K.PLASTER); vis.box(p[0], p[1], z + .72, z + .88, .2, .13, an, CAP, K.PLASTER); }
    run += l; if (i % 4 === 0) { const p = q(a, -.12, 0); both((g) => g.box(p[0], p[1], a[3] - .2, a[3] + 1.08, .42, .36, an, CAP, K.PLASTER)); }
  }
  { const a = A[0], b = A[1], an = Math.atan2(b[1] - a[1], b[0] - a[0]); both((g) => g.box(a[0], a[1], a[2] - .4, a[3] + 1.25, .6, .5, an, CAP, K.PLASTER)); vis.box(a[0], a[1], a[3] + 1.25, a[3] + 1.36, .74, .64, an, CAP, K.PLASTER); }
  // doors of the vaults under the landing, at road level
  const at = (y) => { const i = A.findIndex((p) => p[1] > y), a = A[i - 1], b = A[i]; return [frame(vis, [a[0], a[1]], [b[1] - a[1], -(b[0] - a[0])]), a[2]]; };
  { const [F, z] = at(20), h = 2.75; F.box(0, .03, z - .1, z + h + .15, 1.5, .1, hex('#a89d8c'), K.PLASTER); F.rect(-.55, .55, z, z + h - .2, .1, hex('#4a3527'), K.WOOD); F.ring(0, z + h - .2, 0, .55, .1, hex('#4a3527'), K.WOOD, .4); }
  { const [F, z] = at(25), G = hex('#7f8481'); F.box(0, .03, z - .1, z + 2.5, 2.7, .1, hex('#bdb6a8'), K.PLASTER); F.rect(-1.1, 1.1, z, z + 2.3, .1, G); for (let i = 1; i < 11; i++) F.box(0, .1, z + i * .21, z + i * .21 + .03, 2.2, .03, hex('#666b69')); F.box(0, .03, z + 2.85, z + 3.95, 1.2, .1, hex('#bdb6a8'), K.PLASTER); F.rect(-.42, .42, z + 2.95, z + 3.85, .1, hex('#262d30')); F.box(0, .11, z + 2.95, z + 3.85, .05, .03, WHT); }
  { const [F, z] = at(37); F.box(0, .03, z - .1, z + 2.35, 3.1, .1, hex('#bdb6a8'), K.PLASTER); F.rect(-1.35, 1.35, z, z + 2.2, .1, hex('#8d918c')); for (let i = 1; i < 10; i++) F.box(0, .1, z + i * .22, z + i * .22 + .03, 2.7, .03, hex('#6d716d')); }
  // white wall on the hill side of the steps
  for (let i = 0; i < N.length - 1; i++) { const a = N[i], b = N[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], q = (p, o, z) => [p[0] - n[0] * o, p[1] - n[1] * o, z], h = (p) => p[2] + 1.15; if (l < .05 || b[1] > up[1] - 2.6) continue; both((g) => { g.quad(q(a, 0, a[2] - 1), q(b, 0, b[2] - 1), q(b, 0, h(b)), q(a, 0, h(a)), WHT, K.PLASTER); g.quad(q(b, .3, b[2] - 2), q(a, .3, a[2] - 2), q(a, .3, h(a)), q(b, .3, h(b)), WHT, K.PLASTER); g.quad(q(a, -.03, h(a)), q(b, -.03, h(b)), q(b, .33, h(b)), q(a, .33, h(a)), CAP, K.PLASTER); }); }
  { const a = N[0], b = N[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; both((g) => g.box(a[0] - n[0] * .15, a[1] - n[1] * .15, a[2] - 1, a[2] + 1.3, .5, .5, Math.atan2(b[1] - a[1], b[0] - a[0]), CAP, K.PLASTER)); }
  { const a = N[0], b = [105.9, -10.2]; const kerb = [[95.9, -20.2], [100.1, -18.9], [103.1, -17.7], [106.2, -17.4], [109, -18.6]]; both((g) => { for (let i = 1; i < 5; i++) g.wall(kerb[i - 1], kerb[i], a[2] - .9, a[2] + .02, hex('#b8b0a1'), K.STONE); g.wall([a[0], a[1]], b, a[2] - 1, a[2] + 1.9, WHT, K.PLASTER); g.wall(b, [a[0], a[1]], a[2] - 1, a[2] + 1.9, WHT, K.PLASTER); g.poly([...kerb, [112.2, -16.9], [a[0] + 4.2, a[1] - 1.5], [a[0], a[1]], [105.6, -10], [102, -14.6], [96.2, -16.4]], [], a[2] + .02, hex('#a59f93'), K.COBBLE); }); }
  // terrace below the bell tower, its wall sloping down beside the upper flight
  const x0 = 104.9, x1 = 110.3, y0 = 9.4, y1 = up[1] - 2.45, tz = 26.95, W1 = hex('#e9e4d8');
  both((g) => { g.quad([x0, y0, tz], [x1, y0, tz], [x1, y1, tz], [x0, y1, tz], hex('#a39d92'), K.ROOF); g.wall([x1, y0], [x1, y1], 14, tz + .9, W1, K.PLASTER); g.wall([x0, y0], [x1, y0], 14, tz + .9, W1, K.PLASTER); g.wall([x1 - .3, y1], [x1 - .3, y0 + .3], tz, tz + .9, W1, K.PLASTER); g.wall([x1 - .3, y0 + .3], [x0, y0 + .3], tz, tz + .9, W1, K.PLASTER); g.quad([x1 - .3, y0, tz + .9], [x1, y0, tz + .9], [x1, y1, tz + .9], [x1 - .3, y1, tz + .9], CAP, K.PLASTER); g.quad([x0, y0, tz + .9], [x1, y0, tz + .9], [x1, y0 + .3, tz + .9], [x0, y0 + .3, tz + .9], CAP, K.PLASTER); });
  both((g) => g.quad([106.6, up[1] - 2.4, 27.02], [up[2] + .02, up[1] - 2.4, 27], [up[2] + .02, up[1] + 2.4, 27], [106.6, up[1] + 2.4, 27.02], hex('#a59f93'), K.COBBLE));
  // parapets either side of the flight up to the churchyard
  const slope = (y, t, x2) => both((g) => { const xe = x2, zt = (x) => lz + (27 - lz) * Math.min(1, Math.max(0, (up[0] - x) / (up[0] - up[2]))) + 1.05, S = [[106.9, zt(106.9)], [xe, zt(xe)]]; for (const [o, f] of [[y + t / 2, 1], [y - t / 2, 0]]) { const q = [[S[1][0], o, lz - 3], [S[0][0], o, lz - 3], [S[0][0], o, S[0][1]], [S[1][0], o, S[1][1]]]; g.quad(...(f ? q : q.reverse()), W1, K.PLASTER); } g.quad([S[0][0], y - t / 2 - .04, S[0][1]], [S[1][0], y - t / 2 - .04, S[1][1]], [S[1][0], y + t / 2 + .04, S[1][1]], [S[0][0], y + t / 2 + .04, S[0][1]], CAP, K.PLASTER); g.quad([S[1][0], y - t / 2, lz - 3], [S[1][0], y + t / 2, lz - 3], [S[1][0], y + t / 2, S[1][1]], [S[1][0], y - t / 2, S[1][1]], W1, K.PLASTER); });
  slope(up[1] - 2.55, .32, up[0] - .2); slope(up[1] + 2.55, .32, up[0] - .2);
  // small white lodge between the upper flight and the house, door to the landing side
  { const x = 111.2, y = up[1] + 5.0, w = 5.2, d = 4.4, h = 27.7; both((g) => g.box(x, y, 19.5, h, w, d, 0, WHT, K.PLASTER)); vis.box(x, y, h, h + .14, w + .3, d + .3, 0, CAP, K.PLASTER); const F = frame(vis, [x + w / 2, y], [1, 0]); F.box(.9, .03, sq, sq + 2.3, 1.25, .08, CAP, K.PLASTER); F.rect(.4, 1.4, sq, sq + 2.15, .09, hex('#1f5a44')); F.box(-.9, .03, sq + 3.1, sq + 4.3, 1.1, .08, CAP, K.PLASTER); F.rect(-1.35, -.45, sq + 3.2, sq + 4.2, .09, hex('#2f3a40')); F.box(-.9, .1, sq + 3.2, sq + 4.2, .05, .03, CAP); }
  // vaulted store under the white house, open to the upper street and lit from within; its roof is a terrace
  { const x0 = 107.9, x1 = 111.4, y0 = 30.6, y1 = 42.2, z0 = sq - 1.2, z1 = 24.5, c = 36, hw = 2.3, sp = 22.1, TU = hex('#b9a88c'), IN = hex('#f3e6c8'), n = 14, A = [[c + hw, sq], ...Array.from({ length: n + 1 }, (_, i) => [c + Math.cos(i / n * Math.PI) * hw, sp + Math.sin(i / n * Math.PI) * 1.75]), [c - hw, sq]];
    both((g) => { g.wall([x1, y0], [x1, c - hw], z0, z1, TU, K.RUBBLE); g.wall([x1, c + hw], [x1, y1], z0, z1, TU, K.RUBBLE); g.wall([x0, y0], [x1, y0], z0, z1, TU, K.RUBBLE); g.wall([x1, y1], [x0, y1], z0, z1, TU, K.RUBBLE); g.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], hex('#a39d92'), K.ROOF); });
    for (let i = 1; i < A.length; i++) { const [p, q] = [A[i - 1], A[i]]; if (i > 1 && i < A.length - 1) vis.quad([x1, p[0], p[1]], [x1, p[0], z1], [x1, q[0], z1], [x1, q[0], q[1]], TU, K.RUBBLE); vis.quad([x1, p[0], p[1]], [x1, q[0], q[1]], [x0 + 1, q[0], q[1]], [x0 + 1, p[0], p[1]], IN, K.PLASTER); vis.tri([x0 + 1, c, sq], [x0 + 1, p[0], p[1]], [x0 + 1, q[0], q[1]], IN, K.PLASTER); }
    both((g) => { g.quad([x0 + 1, c - hw, sq + .03], [x1 + .6, c - hw, sq + .03], [x1 + .6, c + hw, sq + .03], [x0 + 1, c + hw, sq + .03], hex('#a59f93'), K.COBBLE); g.wall([x0 + 1, c - hw], [x0 + 1, c + hw], sq, z1, IN, K.PLAIN); }); vis.box(x1 - .1, (y0 + y1) / 2, z1, z1 + .85, .24, y1 - y0, 0, WHT, K.PLASTER); vis.box(x1 - .1, (y0 + y1) / 2, z1 + .85, z1 + .95, .34, y1 - y0 + .1, 0, CAP, K.PLASTER); }
  // glazed white kiosk on the upper street
  { const x = 108.7, y = 55.4, FR = hex('#eef0ea'); both((g) => g.box(x, y, sq - .5, sq + .8, 1.7, 5.4, 0, FR, K.PLASTER)); vis.box(x - .1, y, sq + .8, sq + 2.3, 1.4, 5.2, 0, hex('#7fc79b'), K.PLASTER); for (let i = 0; i < 6; i++) vis.box(x + .78, y - 2.65 + i * 1.06, sq + .8, sq + 2.3, .1, .1, 0, FR, K.PLAIN); vis.box(x, y, sq + 2.3, sq + 2.65, 2.1, 5.9, 0, FR, K.PLASTER); }
  for (const [px, py, pz] of [[109.5, 48.6, 24.9], [108.5, 62, 25.5], [109.2, 76.5, 25.4]]) vis.box(px, py, 20.5, pz, .09, .09, 0, hex('#2a2c2c'), K.PLAIN); // poles of the lamps along the hill side
  void IRON; void run;
}

// The long white front beside the clock seen from the belvedere: tiled cornice, ochre attic with oval openings, balustered roof terrace.
const ATTIC = [[[1.2, 14.2], [4.5, 14.8]], [[4.3, 16.7], [9.2, 17.6]], [[10.9, 18.1], [17.2, 19.2]]];
export const atticFront = (x, y, z) => z > 15.9 && ATTIC.some(([a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy); return t > -.05 && t < 1.05 && Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) < .8; });
export function buildAttic(vis) {
  for (const [a, b] of ATTIC) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), F = frame(vis, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]), OC = hex('#e2a765'), z = 17.72;
    F.box(0, .03, z, z + 1.3, l, .08, OC, K.PLASTER); F.box(0, .1, z - .28, z - .06, l + .1, .3, CAP, K.PLASTER); F.box(0, .06, z + 1.24, z + 1.42, l + .1, .3, hex('#8d877c'), K.ROOF);
    for (let u = -l / 2 + .09; u < l / 2; u += .18) { F.box(u, .2, z - .06, z + .04, .15, .5, hex(Math.round(u * 50) % 3 ? '#b5603f' : '#9c553a'), K.PLASTER); }
    const m = Math.max(1, Math.round(l / 4.6)); for (let i = 0; i < m; i++) { const u = -l / 2 + (i + .5) * l / m; F.ring(u, z + .62, .3, .46, .1, CAP, K.PLASTER, .62, 0, 6.2832, 20, .05); F.ring(u, z + .62, 0, .31, .085, hex('#1f1b18'), K.PLAIN, .62, 0, 6.2832, 20); if (i) F.box(u - l / m / 2, .06, z, z + 1.26, .14, .1, CAP, K.PLASTER); }
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) F.box(s * (l / 2 - .22 - (i % 2) * .06), .03, 12.6 + i * .52, 13.04 + i * .52, .44 + (i % 2) * .12, .07, CAP, K.PLASTER);
  }
}

/** The tall white house closing the east end of the square, upper floors: a pair of windows a floor, the third with one long balcony. */
export function buildVeliero(vis) {
  const F = frame(vis, [23.5, 12.5], [-.9993, -.0377]), z = 4.62, W1 = hex('#eeebe2'), l = -3.7, r = 1.05, top = 21.6;
  casement(F, l, z + 4.15, 1.1, 1.35, 1);
  casement(F, l, z + 6.75, 1.15, 1.75, 1); casement(F, r, z + 6.35, 1.2, 2.2, 0); balcony(F, vis, r, z + 6.3, 1.9, .7, W1, 0);
  F.box(-1.3, .06, z + 9.28, z + 9.5, 10.2, .16, W1, K.PLASTER); for (const a of [l, r]) { casement(F, a, z + 9.6, 1.2, 2.2, 1); balcony(F, vis, a, z + 9.55, 2.1, .7, W1, 0); }
  for (const a of [l, r]) { casement(F, a, z + 13.05, 1.2, 2.2, a === l ? 0 : 1); balcony(F, vis, a, z + 13, 2.2, .75, W1, 0); }
  F.ring(-1.35, z + 10.9, .16, .26, .05, hex('#6d7276'), K.PLAIN, 1, 0, 6.2832, 14);
  F.box(0, .12, top - .75, top - .5, 10.8, .4, CAP, K.PLASTER); F.box(0, .06, top - .95, top - .75, 10.7, .2, CAP, K.PLASTER);
  for (const [a, y0, y1] of [[-2.2, 6.1, 8.7], [2.6, 10.2, 12.6]]) for (let i = 0; i < 8; i++) { const t = i / 8, u = a + Math.sin(t * 2.2) * .45; F.box(u, .02, z + y0 + (y1 - y0) * t, z + y0 + (y1 - y0) * (t + .14), .03, .02, IRON); }
  F.box(-5.15, .08, z, top - .9, .1, .1, hex('#8a8577')); F.box(5.05, .08, z + 3, top - .9, .09, .1, hex('#8a8577'));
}
