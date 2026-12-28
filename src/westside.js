/** West side of the square, from a photograph taken above the church steps: the pink-panelled house over the arcade, and the old bare-plaster house beside the tunnel. */
import { hex } from './util.js';
import { K } from './materials.js';
import { frame } from './details.js';
import { casement, balcony } from './town.js';
import { plant } from './piazza.js';
const PL = K.PLASTER, WHITE = hex('#f1ede3'), PINK = hex('#e39a86'), TRIM = hex('#f5f1e7'), OLD = hex('#d6c8ad'), GREEN = hex('#144838'), DEEP = hex('#0d3328'), IRON = hex('#2a2c2c'), WI = hex('#ebe8df'), STONE = hex('#a39884'), TILES = ['#a8644a', '#b5735a', '#96573f', '#bd8468', '#8d5c48'].map(hex), PANE = hex('#2f3b40');
const Y0 = 5.93, Y1 = 14.5, Y2 = 21.48, TOP = 17.62;
/** Openings the house builder leaves out here. */
export const westFront = (x, y) => x > -10 && x < -7.9 && y > Y0 && y < Y2;
export function shapeWest(W) { const b = W.buildings.find((q) => Math.hypot(q.r[0][0][0] + 20.01, q.r[0][0][1] - 22.41) < .3); if (b) { b.old = 1; b.tint = '#eae2d2'; } }

const at = (a, b, x) => Object.assign(frame(at.vis, [x, (a + b) / 2], [1, 0]), { h: (b - a) / 2 });
/** Little roof of old curved tiles over an opening. */
const hood = (F, a, z, w, d = .42) => { const n = Math.round(w / .16); F.box(a, d * .4, z - .07, z, w, d * .8, STONE, PL); for (let i = 0; i < n; i++) { const u = a - w / 2 + (i + .5) * w / n, k = .02 * Math.sin(i * 7.3), c = TILES[(i * 3 + Math.round(a * 5 + 40)) % 5]; F.vis.quad(F.P(u - .075, d + k, z + .0), F.P(u, d + k, z + .06), F.P(u, .02, z + .24), F.P(u - .075, .02, z + .18), c, PL); F.vis.quad(F.P(u, d + k, z + .06), F.P(u + .075, d + k, z + .0), F.P(u + .075, .02, z + .18), F.P(u, .02, z + .24), c, PL); F.box(u, d + k - .01, z - .015, z + .035, .12, .02, c, PL); } };
/** Eave: a mortar bed and two staggered rows of tiles, none quite in line. */
const eave = (F, a0, a1, z, d) => { const n = Math.round((a1 - a0) / .19); F.box((a0 + a1) / 2, d * .45, z - .06, z, a1 - a0, d * .9, STONE, PL); for (let i = 0; i < n; i++) { const u = a0 + (i + .5) * (a1 - a0) / n, k = .035 * Math.sin(i * 12.9) + .02 * Math.sin(i * 4.1), dz = .022 * Math.sin(i * 1.7), c = TILES[(i * 7 + (i >> 2)) % 5]; for (const [s0, z0] of [[-.095, 0], [0, .085]]) { const s1 = s0 + .095, z1 = s0 ? .085 : 0; F.vis.quad(F.P(u + s0, d + k, z + z0 + dz), F.P(u + s1, d + k, z + z1 + dz), F.P(u + s1, -.35, z + z1 + dz + .2), F.P(u + s0, -.35, z + z0 + dz + .2), c, PL); } F.box(u, d + k - .02, z + dz - .02, z + dz + .045, .13, .02, hex('#5b3d31'), PL); } };
/** Louvred shutters standing in a deep green frame. */
const louvre = (F, a, z, w, h, d = .07) => { F.box(a, d, z, z + h, w + .12, .05, DEEP); for (const s of [-1, 1]) { const u = a + s * w / 4; F.rect(u - w / 4 + .015, u + w / 4 - .015, z + .05, z + h - .05, d + .035, GREEN); const n = Math.round(h / .075); for (let i = 1; i < n; i++) F.box(u, d + .045, z + h * i / n, z + h * i / n + .02, w / 2 - .14, .025, i % 9 === 4 ? DEEP : hex('#1b5a46')); for (const e of [-1, 1]) F.box(u + e * (w / 4 - .045), d + .05, z + .04, z + h - .04, .06, .03, GREEN); for (const q of [.06, h / 2, h - .1]) F.box(u, d + .05, z + q - .03, z + q + .05, w / 2 - .05, .03, GREEN); } };
/** Glazed french window, one leaf standing open. */
const french = (F, a, z, w, h, open) => { F.box(a, .05, z, z + h, w + .14, .08, DEEP); F.rect(a - w / 2, a + w / 2, z, z + h, .095, hex('#1b1f1f')); for (const s of [-1, 1]) { const u = a + s * w / 4; if (open && s === open) { const hinge = a + s * w / 2, p = (v, q, o = 0) => F.P(hinge + s * .1 * v + o, .1 + v * w * .46, z + q); F.vis.quad(p(0, .02), p(1, .02), p(1, h - .02), p(0, h - .02), GREEN, K.PLAIN); F.vis.quad(p(1, .02), p(0, .02), p(0, h - .02), p(1, h - .02), GREEN, K.PLAIN); continue; } F.rect(u - w / 4 + .08, u + w / 4 - .08, z + .7, z + h - .12, .11, PANE, K.PANE); for (const e of [-1, 1]) F.box(u + e * (w / 4 - .045), .115, z, z + h, .075, .04, GREEN); for (const [q, t] of [[0, .62], [h - .1, .1], [h * .62, .05]]) F.box(u, .115, z + q, z + q + t, w / 2, .04, GREEN); } };
/** White iron with scrolls, as on the pink house. */
const scrolls = (F, a0, a1, z, d) => { const n = Math.round((a1 - a0) / .5), w = (a1 - a0) / n; for (let i = 0; i < n; i++) { const a = a0 + (i + .5) * w; for (const s of [-1, 1]) { F.ring(a + s * w * .23, z + .66, .075, .1, d, WI, K.PLAIN, 1.2, 0, 6.2832, 9); F.ring(a + s * w * .23, z + .34, .075, .1, d, WI, K.PLAIN, 1.2, 0, 6.2832, 9); } } };
const pot = (F, a, d, z, k, bloom) => { const p = F.P(a, d); F.vis.lathe(p[0], p[1], [[.1 * k, z], [.16 * k, z + .24 * k], [.17 * k, z + .28 * k], [0, z + .26 * k]], 9, hex('#a65f3e'), K.ROOF); plant(F.vis, p[0], p[1], z + .22 * k, .26 * k, .5 * k, Math.round(120 * k), bloom, .3); };
/** Washing on a line: each piece its own width, length and hang. */
const line = (F, a0, a1, z, d, list) => { F.box((a0 + a1) / 2, d, z, z + .008, a1 - a0, .008, IRON); let u = a0 + .06; for (const [w, h, c, taper] of list) { const N = 6, M = 4, V = (i, j) => { const s = i / N, t = j / M, k = 1 - taper * t; return F.P(u + w / 2 + (s - .5) * w * k, d + .035 * t * Math.sin(s * 7 + u * 5) + .02 * Math.sin(t * 4 + u), z - h * t * (1 - .05 * Math.sin(s * 5 + u * 3)) - .03 * Math.sin(s * 9.4) ** 2 * (1 - t)); }; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = hex(c).map((v) => v * (.9 + .12 * Math.sin(i * 1.9 + u * 3))); F.vis.quad(V(i, j + 1), V(i + 1, j + 1), V(i + 1, j), V(i, j), q, K.CLOTH); } u += w + .07; } };

export function buildWest(W, vis, col) {
  at.vis = vis; const F = Object.assign(at(Y0, Y1, -8.33), { vis }), V = Object.assign(at(14.6, Y2, -9.345), { vis }), stain = (G, a, z, w, h, c, s) => { const p = G.P(a, .115); W.stains.push([p[0], p[1], z, Math.PI / 2, w, h, c, s]); };
  // ---- pink house: panels of colour framed in white ----
  const h = F.h, face = (a0, a1, z0, z1, d, c, k = PL) => F.rect(a0, a1, z0, z1, d, c, k), BAY = [-2.86, 0, 2.86], CORN = 16.72;
  face(-h, h, 8.1, 10.95, .07, WHITE); face(-h, h, 10.95, TOP, .05, PINK);
  for (const [z0, z1] of [[10.95, 11.12], [13.12, 13.78], [CORN - .24, TOP]]) F.box(0, .06, z0, z1, 2 * h, .11, WHITE, PL);
  for (const u of [-h + .16, -1.43, 1.43, h - .16]) F.box(u, .06, 10.95, CORN, Math.abs(u) > 3 ? .34 : .46, .11, WHITE, PL);
  F.box(0, .1, 10.86, 10.97, 2 * h + .04, .16, TRIM, PL); F.box(0, .1, 13.66, 13.78, 2 * h + .02, .14, TRIM, PL);
  for (const [z0, z1, d] of [[CORN - .02, CORN + .07, .2], [CORN + .36, CORN + .46, .34], [CORN + .46, CORN + .56, .46]]) F.box(0, d / 2, z0, z1, 2 * h + .06, d, TRIM, PL); for (let i = 0, n = 52; i < n; i++) { const u = -h + (i + .5) * 2 * h / n; F.box(u, .17, CORN + .07, CORN + .36, .085, .1, TRIM, PL); }
  eave(F, -h - .05, h + .08, CORN + .6, .62);
  BAY.forEach((a, i) => { // top floor: shuttered doors on one long balcony; below, windows with a scrap of iron; at the bottom, blinds under tiles
    F.box(a, .08, 13.8, 16.14, 1.26, .07, TRIM, PL); louvre(F, a, 13.84, 1.0, 2.2, .12);
    F.box(a, .08, 11.4, 13.02, 1.2, .07, TRIM, PL); if (i === 1) louvre(F, a, 11.5, .94, 1.42, .12); else { F.box(a, .1, 11.48, 12.94, 1.0, .07, DEEP); F.rect(a - .4, a + .4, 11.58, 12.86, .14, PANE, K.PANE); F.rect(a - .36, a - .06, 11.58, 12.7, .143, hex('#cfccc0')); F.box(a, .15, 11.52, 12.9, .1, .04, GREEN); for (const s of [-1, 1]) F.box(a + s * .45, .15, 11.5, 12.92, .1, .04, GREEN); }
    F.box(a, .16, 11.3, 11.4, 1.34, .26, STONE, PL); if (i !== 1) { for (const q of [.03, .32]) F.box(a, .34, 11.4 + q, 11.42 + q, 1.3, .02, IRON); for (let u = -.62; u <= .63; u += .124) F.box(a + u, .34, 11.4, 11.74, .015, .015, IRON); for (const s of [-1, 1]) F.box(a + s * .64, .2, 11.7, 11.72, .02, .28, IRON); }
    if (i) { louvre(F, a, 8.95, .98, 1.5, .1); F.box(a, .14, 8.82, 8.93, 1.2, .2, STONE, PL); hood(F, a, 10.52, 1.42); } else { casement(F, a, 8.95, .9, 1.45, 0); hood(F, a, 10.52, 1.42); }
    stain(F, a, 11.28, 1.5, 1.7, 0, .6); stain(F, a, 8.8, 1.4, 1.0 + i * .3, i % 2, .7); });
  F.box(1.43, .5, 13.64, 13.76, 5.5, .96, hex('#d9d2c4'), PL); F.box(1.43, .5, 13.56, 13.64, 5.3, .8, STONE, PL); for (const s of [-1.0, .7, 2.4, 3.9]) F.box(s, .35, 13.28, 13.58, .16, .62, TRIM, PL);
  for (const q of [.07, .16, .95]) F.box(1.43, .95, 13.76 + q, 13.785 + q, 5.46, .03, WI); for (const u of [-1.29, 4.15]) for (const q of [.07, .95]) F.box(u, .5, 13.76 + q, 13.785 + q, .03, .9, WI); for (let u = -1.29; u <= 4.16; u += .1235) F.box(u, .95, 13.76, 14.71, .014, .014, WI); for (const e of [-1.29, 4.15]) for (let v = .1; v < .95; v += .12) F.box(e, v, 13.76, 14.71, .014, .014, WI); scrolls(F, -1.25, 4.1, 13.76, .965);
  for (const [a, k, b] of [[-.95, 1.5, ['#e8c94a']], [.9, .9, ['#d8445a', '#e9e2da']], [1.35, 1.1, []], [3.75, 1.2, ['#d8445a']]]) pot(F, a, .66, 13.77, k, b);
  balcony(F, vis, -2.86, 13.74, 1.6, .55, WI, 0); scrolls(F, -3.62, -2.1, 13.74, .54);
  stain(F, -1.1, 13.1, 1.6, 2.2, 2, .55); stain(F, 1.5, 13.1, 1.8, 1.9, 2, .5); stain(F, 3.4, 8.1, 1.1, 1.6, 3, .55); stain(F, -.9, 8.4, 1.3, 1.5, 11, .5);
  line(F, -.7, 4.0, 8.62, .5, [[.42, .72, '#e9e6dd', .1], [.34, .6, '#cfe0e6', .16], [.5, .95, '#d9c7a2', .04], [.3, .5, '#b7403a', .2], [.38, .66, '#f0ede6', .1], [.62, .9, '#7fa9b8', .03], [.3, .52, '#e6dfd0', .18], [.44, .8, '#eceae4', .06]]); for (const u of [-.7, 4.0]) F.box(u, .26, 8.6, 8.63, .02, .52, IRON);
  { const pipe = hex('#c9c2b4'); F.box(-h + .42, .15, 8.1, CORN, .085, .085, pipe, PL); for (const z of [9, 10.6, 12.4, 14.6, 16]) F.box(-h + .42, .15, z, z + .05, .13, .12, STONE); for (const [z, sag] of [[8.32, .05], [10.78, .03]]) for (let i = 0; i < 16; i++) { const u0 = -h + i * 2 * h / 16, u1 = u0 + 2 * h / 16, y = (u) => z - sag * Math.sin((u + h) * 2.2) ** 2; vis.quad(F.P(u0, .13, y(u0)), F.P(u1, .13, y(u1)), F.P(u1, .13, y(u1) + .02), F.P(u0, .13, y(u0) + .02), IRON, K.PLAIN); } F.box(1.7, .14, 9.6, 9.85, .24, .14, hex('#8b887e')); }
  // the house's return where the lane narrows
  { const q = Object.assign(frame(vis, [-8.88, 14.52], [0, 1]), { vis }); q.rect(-.5, .5, 4.5, 10.95, .03, WHITE, PL); q.rect(-.5, .5, 10.95, CORN, .03, PINK, PL); q.box(0, .06, 10.9, 11.1, 1, .12, TRIM, PL); q.box(0, .12, CORN, CORN + .5, 1.1, .3, TRIM, PL); }

  // ---- the old house: render gone to patches, narrow green windows under stone brows ----
  const v = V.h, E = 16.95, wear = .02; V.rect(-v, v, 8.2, E, .05, OLD, wear); V.rect(-v, v, 4.5, 8.2, .035, hex('#e6dfd0'), .12); V.box(0, .08, 8.14, 8.26, 2 * v, .1, STONE, PL); V.rect(-v, v, E, TOP, .05, hex('#d2c19f'), wear); eave(V, -v, v, E + .28, .5); V.box(0, .1, E + .08, E + .24, 2 * v, .2, STONE, PL);
  for (const [a, k] of [[-1.75, 1], [1.7, -1]]) {
    french(V, a, 8.42, .98, 2.5, k); V.box(a, .06, 10.92, 11.0, 1.24, .1, OLD, .02); hood(V, a, 11.32, 1.35, .3); V.box(a, .16, 11.2, 11.3, 1.5, .3, STONE, PL); balcony(V, vis, a, 8.4, k > 0 ? 2.5 : 1.7, .72, WI, 0);
    french(V, a, 12.55, .88, 1.95, 0); V.box(a, .13, 12.42, 12.54, 1.15, .22, STONE, PL); V.box(a, .16, 14.8, 14.9, 1.3, .3, STONE, PL); hood(V, a, 14.92, 1.2, .28);
    for (const [z, w, hh, c, s] of [[12.4, 1.4, 1.5, 0, .9], [8.2, 2.3, 1.8, 2, .9], [14.75, 1.7, 1.1, 1, .7], [11.15, 1.7, 1.0, 1, .8]]) stain(V, a, z, w, hh, c, s); }
  for (const [a, z, w, hh, c, s] of [[0, 12.4, 1.2, 1.9, 6, .8], [-2.9, 14.6, .9, 1.4, 3, .75], [.2, 16.4, 1.7, 1.3, 7, .65], [2.95, 11.6, .9, 1.9, 9, .75], [.05, 10.4, 1.0, 1.5, 11, .8], [-.3, 15.2, 1.1, 1.2, 10, .7], [2.9, 15.9, .8, 1.1, 5, .7], [0, 6.6, 1.3, 1.6, 3, .7], [-3.0, 6.2, .8, 1.3, 7, .7], [0, 16.9, 3, 1.6, 2, .8], [2.4, 16.9, 2, 1.8, 2, .8], [-2.4, 16.9, 2, 1.7, 2, .8]]) stain(V, a, z, w, hh, c, s);
  V.ring(0, 11.75, 0, .17, .08, hex('#8f8778'), PL, 1.3, 0, 6.2832, 12);
  V.box(v - .14, .12, 4.6, E, .1, .1, hex('#a59a86'), PL); for (const z of [6, 8.7, 11, 13.4, 15.8]) V.box(v - .14, .12, z, z + .05, .15, .14, hex('#6f6758'));
  for (const [a, w, zt] of [[-1.85, 1.2, 7.35], [1.35, 1.1, 7.1]]) { V.box(a, .08, 4.5, zt + .22, w + .5, .1, STONE, PL); V.rect(a - w / 2, a + w / 2, 4.5, zt, .135, hex('#12291f')); for (const s of [-1, 1]) for (let r = 0; r < 4; r++) V.box(a + s * w / 4, .15, 4.62 + r * (zt - 4.7) / 4, 4.5 + (r + 1) * (zt - 4.6) / 4, w / 2 - .09, .04, r % 2 ? GREEN : hex('#123f32'), K.WOOD); }
  V.box(-1.85, .19, 7.62, 7.98, 1.55, .06, hex('#4a3320'), K.WOOD); V.text('MARKET', -1.85, 7.71, .17, .226, hex('#d9a94a'));
  { const z0 = 5.75; V.box(-3.02, .07, z0, z0 + .95, .5, .04, hex('#dfeceb')); V.box(-3.02, .08, z0 + .95, z0 + 1.06, .3, .04, hex('#dfeceb')); 'MARKET|COLAZIONI|PANINI|DRINKS|LIMONCELLO'.split('|').forEach((t, i) => V.text(t, -3.02, z0 + .78 - i * .17, i % 2 || i > 3 ? .052 : .075, .095, hex('#2d6a86'))); }
  // terrace rail and pots on the old house, chimneys and a vine frame behind the pink one: no straight edge against the sky
  for (const [a, w, k] of [[-2.4, .5, .9], [2.6, .62, 1.2]]) { const p = F.P(a, -2.2 - k); vis.box(p[0], p[1], TOP - .6, TOP + k, w, .55, 0, WHITE, PL); vis.box(p[0], p[1], TOP + k, TOP + k + .08, w + .2, .75, 0, TILES[1], PL); }
  for (const q of [.12, .95]) V.box(0, -.28, TOP + q, TOP + q + .03, 2 * v, .03, WI); for (let u = -v; u <= v; u += .13) V.box(u, -.28, TOP, TOP + .96, .016, .016, WI); for (const [a, k, b] of [[-2.6, 1.5, []], [-1.1, 1.1, ['#d8445a']], [.7, 1.7, ['#e9d36a']], [2.3, 1.2, ['#d86a8a']]]) pot(V, a, -.75, TOP - .5, k, b);
  // the ochre house beside them gets the same mortared eave
  { const o = Object.assign(frame(vis, [-8.44, .655], [1, -.015]), { vis }); o.box(0, .1, 18.12, 18.3, 10.5, .2, TRIM, PL); o.box(0, .05, 17.9, 18.12, 10.5, .11, TRIM, PL); eave(o, -5.35, 5.35, 18.42, .5); }
  void col;
}
