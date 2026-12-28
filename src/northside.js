/** North side of the square, measured from a photograph taken off the coast road: one tall corner house beside the church steps, the ochre house in the recess, and the colours of the fronts around them. */
import * as THREE from 'three';
import { hex } from './util.js';
import { K } from './materials.js';
import { frame } from './details.js';
import { casement, balcony, door } from './town.js';
import { plant } from './piazza.js';
const PL = K.PLASTER, Z = 4.62, EAVE = 20.9, TOP = 22.1, CREAM = hex('#ebe0ca'), WASH = hex('#f0ebe1'), WARM = hex('#e2bd82'), OCHRE = hex('#dfb482'), ATTIC = hex('#d98f35'), TRIM = hex('#f1e8d6'), OLD = hex('#a3947c'), WI = hex('#eeebe2'), DARK = hex('#17150f'), IRON = hex('#24282a'), GREEN = hex('#1f6a4c');
// the front from the corner by the steps to the recess, then the side that faces the steps
const P0 = [1.16, 14.23], P1 = [5.3, 14.95], P2 = [10.9, 17.45], P3 = [17.2, 19.16], W0 = [-.46, 24.26], E1 = [16.7, 23.83], DEEP = 1;
const FRONT = [[P0, P1], [P1, P2], [P2, P3]], EDGES = [[W0, P0], ...FRONT, [P3, E1]];
const near = (x, y, [a, b], r) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy); return t > -.05 && t < 1.05 && Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) < r; };
/** Openings the house builder leaves out here. */
export const northFront = (x, y) => (x > -1.5 && x < 18.5 && y > 13 && y < 24.4 && (EDGES.some((e) => near(x, y, e, .6)) || FRONT.some((e) => near(x, y, e, 2.1)) || (x > 8.6 && x < 11.2 && y < 21.3))) || (x > 21.5 && x < 23.6 && y > 19.4 && y < 22.8) || (x > 16.4 && x < 22 && y > 23.5 && y < 25);

/** Shapes and colours set before the houses are built. */
export function shapeNorth(W) {
  const pick = (x, y) => W.buildings.find((b) => Math.hypot(b.r[0][0][0] - x, b.r[0][0][1] - y) < .3), corner = pick(1.82, 24.57), east = pick(9.66, 24.19), recess = pick(21.85, 21.53), west = pick(-20.01, 22.41), lower = pick(-18.33, 6.2), wing = W.buildings.find((b) => Math.hypot(b.r[0][0][0] - 37.1, b.r[0][0][1] - 8.9) < .3);
  // the front wall itself is modelled below, a metre in front of the block behind it
  if (corner) { const r = corner.r[0], i = r.findIndex((p) => Math.hypot(p[0] - 1.16, p[1] - 14.23) < .1), j = r.findIndex((p) => Math.hypot(p[0] - 9.38, p[1] - 17.77) < .1); r.splice(i, j - i + 1, [1.0, 15.22], [5.0, 15.92], [9.33, 17.84]); corner.top = TOP; corner.tint = '#e6dac2'; }
  if (east) { const r = east.r[0], i = r.findIndex((p) => Math.hypot(p[0] - 10.95, p[1] - 18.12) < .1), j = r.findIndex((p) => Math.hypot(p[0] - 17.17, p[1] - 19.16) < .1); r.splice(i, j - i + 1, [10.86, 18.5], [17.08, 20.16]); east.top = TOP; east.tint = '#ebe3d2'; }
  if (recess) { recess.top = 20.6; recess.tint = '#dcb27c'; }
  if (west) { west.old = 1; west.tint = '#e3a48f'; }
  if (lower) lower.tint = '#e0a65f';
  if (wing) wing.tint = '#efe4d0';
}

const facing = (vis, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1]; return Object.assign(frame(vis, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [dy, -dx]), { h: Math.hypot(dx, dy) / 2 }); };
const wall = (g, F, a, b, z0, z1, c, d = 0) => { if (b - a > .001 && z1 - z0 > .001) g.wall(F.P(a, d), F.P(b, d), z0, z1, c, PL); };
/** A stretch of wall with openings through it: [centre, half width, sill, spring, rise]. No rise means a square head. */
function pierced(both, F, a0, a1, z0, z1, holes, c, deep = DEEP) {
  let u = a0; for (const [a, w, s, sp, rise = 0] of [...holes].sort((p, q) => p[0] - q[0])) {
    both((g) => {
      wall(g, F, u, a - w, z0, z1, c); wall(g, F, a - w, a + w, z0, s, c); const N = rise ? 14 : 1, pt = (i) => { const t = Math.PI * (1 - i / N); return rise ? [a + Math.cos(t) * w, sp + Math.sin(t) * rise] : [a - w + 2 * w * i / N, sp]; };
      for (let i = 0; i < N; i++) { const p = pt(i), q = pt(i + 1); g.quad(F.P(p[0], 0, p[1]), F.P(q[0], 0, q[1]), F.P(q[0], 0, z1), F.P(p[0], 0, z1), c, PL); g.quad(F.P(p[0], 0, p[1]), F.P(p[0], -deep, p[1]), F.P(q[0], -deep, q[1]), F.P(q[0], 0, q[1]), c, PL); }
      g.quad(F.P(a - w, 0, s), F.P(a - w, -deep, s), F.P(a - w, -deep, sp), F.P(a - w, 0, sp), c, PL); g.quad(F.P(a + w, -deep, s), F.P(a + w, 0, s), F.P(a + w, 0, sp), F.P(a + w, -deep, sp), c, PL); if (s > z0 + .01) g.quad(F.P(a - w, 0, s), F.P(a + w, 0, s), F.P(a + w, -deep, s), F.P(a - w, -deep, s), OLD, K.STEP);
    }); u = a + w;
  }
  both((g) => wall(g, F, u, a1, z0, z1, c));
}
const oculus = (F, a, z, r, d, sq = 1) => { F.ring(a, z, r, r + .12, d + .05, TRIM, PL, sq, 0, 6.2832, 20, .05); F.ring(a, z, 0, r, d + .02, hex('#2a231d'), K.PLAIN, sq, 0, 6.2832, 20); };
/** Wrought-iron panels: a rail with rings and scrolls between the bars. */
function lace(F, a0, a1, z, d, c = WI) { const n = Math.round((a1 - a0) / .42), w = (a1 - a0) / n; for (let i = 0; i < n; i++) { const a = a0 + (i + .5) * w; F.ring(a, z + .52, .1, .125, d, c, K.PLAIN, 1.15, 0, 6.2832, 8); for (const s of [-1, 1]) F.ring(a + s * w * .28, z + .28, .055, .078, d, c, K.PLAIN, 1, 0, 6.2832, 7); for (const s of [-1, 1]) F.ring(a + s * w * .28, z + .76, .055, .078, d, c, K.PLAIN, 1, 0, 6.2832, 7); } }
const shutters = (F, a, z, w, h, c) => { F.box(a, .03, z - .1, z + h + .12, w + .3, .06, TRIM, PL); F.rect(a - w / 2, a + w / 2, z, z + h, .075, c); for (let i = 1; i < 16; i++) F.box(a, .085, z + h * i / 16, z + h * i / 16 + .025, w - .08, .03, c.map((v) => v * .72)); F.box(a, .09, z, z + h, .035, .04, c.map((v) => v * .6)); };
const cloth = (vis, F, a0, a1, z, drop, d, c, dots) => { const n = 9; let q = null; for (let i = 0; i <= n; i++) { const t = i / n, o = d + .05 + .035 * Math.sin(t * 9 + a0 * 3), p = [F.P(a0 + (a1 - a0) * t, d + .03, z), F.P(a0 + (a1 - a0) * t + .04 * Math.sin(t * 5), o, z - drop * (.93 + .07 * Math.sin(t * 7 + a0)))]; if (q) { const k = c.map((v) => v * (dots && i % 2 ? .82 : 1)); vis.quad(q[1], p[1], p[0], q[0], k, K.CLOTH); } q = p; } };

export function buildNorth(W, vis, col) {
  { const r = W.piazza, i = r.findIndex((p) => Math.hypot(p[0] - 17.17, p[1] - 19.16) < .1), j = r.findIndex((p) => Math.hypot(p[0] - .63, p[1] - 14.05) < .1); if (i >= 0 && j > i) r.splice(i, j - i + 1, P3, P2, P1, [P0[0], P0[1] - .1]); } // the open square now stops at the new front; its paving already runs on into the shops
  const both = (f) => { f(vis); f(col); }, A = facing(vis, P0, P1), B = facing(vis, P1, P2), C = facing(vis, P2, P3), S = facing(vis, W0, P0), E = facing(vis, P3, E1);
  // ---- the corner bay: green door, small casement, shuttered window, and the arched loggia at the top ----
  pierced(both, A, -A.h, A.h, Z - .1, 8.3, [[.55, .62, Z, 7.35]], WASH); pierced(both, A, -A.h, A.h, 8.3, 11.4, [], WASH); pierced(both, A, -A.h, A.h, 11.4, 15.3, [], hex('#e8cfa2')); pierced(both, A, -A.h, A.h, 15.3, EAVE, [[.12, 1.12, 15.42, 17.55, 1.12]], CREAM, .95);
  { const d = -.3; both((g) => g.quad(A.P(-.07, d, Z), A.P(1.17, d, Z), A.P(1.17, d, 7.35), A.P(-.07, d, 7.35), GREEN, K.WOOD)); for (const s of [-1, 1]) for (const [h0, h1] of [[.12, .85], [.98, 1.75]]) A.box(.55 + s * .3, d + .03, Z + h0, Z + h1, .44, .04, hex('#195a40'), K.WOOD); A.box(.55, d + .04, Z + 1.95, Z + 2.03, 1.24, .06, TRIM, PL); for (let i = -3; i <= 3; i++) A.box(.55 + i * .16, d + .03, Z + 2.05, 7.3, .03, .03, IRON); A.box(.55, .1, 7.42, 7.52, 1.6, .5, OLD, PL); }
  { const a = -.75; A.box(a, .05, Z + .9, Z + 2.0, .62, .06, hex('#2b2e2d')); A.rect(a - .25, a + .25, Z + 1.0, Z + 1.9, .085, hex('#ece7da')); for (let i = 0; i < 6; i++) A.box(a, .09, Z + 1.12 + i * .12, Z + 1.14 + i * .12, .34, .006, hex('#77716a')); }
  casement(A, .72, 8.75, .95, 1.75, 0); A.box(0, .1, 8.22, 8.36, 2 * A.h + .1, .24, TRIM, PL);
  shutters(A, .3, 12.05, 1.0, 1.95, hex('#5d6a58')); balcony(A, vis, .3, 12.0, 1.6, .62, WI, 0); lace(A, -.5, 1.1, 12, .61); A.box(0, .08, 11.34, 11.46, 2 * A.h + .1, .2, hex('#c9b692'), PL);
  { // loggia: door, plates and pots on its back wall
    const d = -.93; A.rect(-1.0, 1.24, 15.42, 17.55, d, WASH, PL); A.ring(.12, 17.55, 0, 1.12, d, WASH, PL, 1, 0, Math.PI, 14); A.rect(-.62, .3, 15.45, 17.7, d + .02, GREEN); for (const s of [-1, 1]) A.rect(-.16 + s * .21 - .15, -.16 + s * .21 + .15, 15.6, 17.55, d + .03, hex('#2f3a40'), K.PANE); A.box(-.16, d + .03, 17.7, 17.82, 1.15, .06, TRIM, PL); for (const [a, z, r, c] of [[.62, 17.1, .11, '#b56a4a'], [.92, 16.75, .13, '#d8c9a2'], [.62, 16.6, .09, '#6c8a9a'], [-.2, 18.1, .1, '#b5493a']]) { A.ring(a, z, 0, r, d + .03, hex(c), K.PLAIN, 1, 0, 6.2832, 12); } for (const [a, z] of [[1.0, 17.25], [1.02, 16.25]]) { const p = A.P(a, d + .14); vis.lathe(p[0], p[1], [[.05, z], [.09, z + .14], [0, z + .14]], 7, hex('#a65f3e'), K.ROOF); plant(vis, p[0], p[1], z + .12, .16, .2, 40, ['#c0262d']); }
    A.ring(.12, 17.55, 1.14, 1.3, .07, TRIM, PL, 1, 0, Math.PI, 18, .07); balcony(A, vis, .12, 15.42, 2.75, .55, WI, 0); lace(A, -1.2, 1.44, 15.42, .54); oculus(A, .12, 19.75, .2, .02); }
  for (let i = 0; i < 11; i++) for (const [F, a] of [[A, -A.h + .3], [S, S.h - .3]]) F.box(a, .02, 15.5 + i * .47, 15.92 + i * .47, .6 + (i % 2) * .12, .05, CREAM, PL);
  // the great scrolled corbel that takes the corner over the steps
  { const a0 = -A.h + .1, T = Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [15.1 - t * 3.0, .62 * t * t * (1.6 - .6 * t), .12 + .22 * Math.sin(t * Math.PI * .9)]; }); for (let k = 0; k < 4; k++) for (let i = 0; i < 12; i++) { const [z1, u1, d1] = T[i], [z0, u0, d0] = T[i + 1], q = (u, d, z) => A.P(a0 + .2 * k + u, d, z), c = k % 2 ? hex('#dcc69c') : hex('#efe0c0'), e = k % 2 ? -.05 : 0; vis.quad(q(u0, d0 + e, z0), q(u0 + .2, d0 + e, z0), q(u1 + .2, d1 + e, z1), q(u1, d1 + e, z1), c, PL); for (const s of [0, .2]) vis.quad(q(u0 + s, 0, z0), q(u0 + s, d0 + e, z0), q(u1 + s, d1 + e, z1), q(u1 + s, 0, z1), hex('#c9b083'), PL); }
    A.box(-A.h + .5, .15, 15.08, 15.26, 1.05, .36, TRIM, PL); A.box(-A.h + .72, .17, 11.86, 12.1, 1.35, .4, TRIM, PL); A.ring(-A.h + .22, 12.42, .0, .3, .24, hex('#e9d8b4'), PL, 1, 0, 6.2832, 16, .2); A.ring(-A.h + .22, 12.42, .1, .16, .25, hex('#a88f66'), PL, 1, 0, 6.2832, 14); }

  // ---- the long front: shops, a full-length iron balcony, two floors of green shutters ----
  pierced(both, B, -B.h, B.h, Z - .1, 9.35, [[-1.75, .95, Z, 7.2], [.55, .95, Z, 7.35], [2.42, .56, Z, 6.95, .56]], WASH); pierced(both, C, -C.h, C.h, Z - .1, 9.35, [[-.2, .85, Z, 7.45], [1.85, .7, Z, 7.45]], WASH);
  for (const F of [B, C]) { pierced(both, F, -F.h, F.h, 9.35, 12.25, [], WASH); pierced(both, F, -F.h, F.h, 12.25, EAVE, [], CREAM); F.box(0, .05, 12.2, 12.32, 2 * F.h + .04, .14, hex('#cbbd9f'), PL); F.box(0, .02, 16.45, 16.52, 2 * F.h, .06, hex('#c4b698'), PL); balcony(F, vis, 0, 9.55, 2 * F.h, .85, WI, 0); lace(F, -F.h, F.h, 9.55, .84); for (let a = -F.h + .5; a < F.h; a += 1.05) F.box(a, .3, 9.12, 9.42, .16, .56, OLD, PL); }
  const back = (F, a, w, z1, c = DARK) => both((g) => g.quad(F.P(a - w, -.86, Z), F.P(a + w, -.86, Z), F.P(a + w, -.86, z1), F.P(a - w, -.86, z1), c, K.PLAIN)); back(B, -1.75, .95, 7.2, hex('#241c14')); B.rect(-2.5, -1.0, Z + 1.35, 6.9, -.84, hex('#2a2018'), K.PANE); back(B, .55, .95, 7.35); back(C, -.2, .85, 7.45, hex('#20211f')); back(C, 1.85, .7, 7.45, hex('#1d3a30'));
  { // greengrocer under a cream awning, fruit in raked boxes
    const c = hex('#e6dcc7'), a0 = -2.95, a1 = -.7, y1 = Z + 2.45, y0 = Z + 3.05, d = 1.35; for (let i = 0; i < 6; i++) { const u = a0 + (a1 - a0) * i / 6, v = a0 + (a1 - a0) * (i + 1) / 6; vis.quad(B.P(u, d, y1), B.P(v, d, y1), B.P(v, .04, y0), B.P(u, .04, y0), c, PL); B.rect(u, v, y1 - .22, y1, d, c, PL); B.shape([[u, y1 - .22], [u + .08, y1 - .28], [v - .08, y1 - .28], [v, y1 - .22]], d, c, PL); } for (const s of [a0, a1]) vis.tri(B.P(s, d, y1), B.P(s, .04, y1), B.P(s, .04, y0), c, PL); B.text('FRUITS - DRINKS', (a0 + a1) / 2, y1 - .18, .13, d + .012, hex('#4a3a30'));
    const FR = ['#d98a2a', '#e4c33a', '#b5322c', '#6f8f3a', '#e2d06a', '#8c3a4a']; for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) { const a = -2.5 + i * .5, z = Z + .35 + r * .3, e = .2 - r * .28; B.box(a, e, z, z + .16, .46, .3, hex('#8a6238'), K.WOOD); for (let k = 0; k < 6; k++) { const p = B.P(a - .15 + (k % 3) * .15, e - .07 + Math.floor(k / 3) * .14); vis.lathe(p[0], p[1], [[0, z + .12], [.065, z + .17], [.05, z + .22], [0, z + .24]], 6, hex(FR[(i * 2 + r) % 6]), K.PLAIN); } } B.box(-1.75, -.1, Z, Z + .35, 1.9, .5, hex('#5b4028'), K.WOOD); }
  { // shop with a glazed door between dark boards
    const d = -.5; B.rect(-.4, 1.5, Z, 7.35, d - .02, hex('#2a2d2b')); B.rect(.1, .95, Z + .1, 6.85, d, hex('#56625f'), K.PANE); for (const u of [.1, .52, .95]) B.box(u, d + .03, Z, 6.9, .07, .06, WI); B.box(.52, d + .03, 6.83, 6.9, .9, .06, WI); B.box(.55, .06, 7.42, 7.86, 1.9, .08, hex('#26302c'), K.WOOD); }
  { // tall doors with an arched white light
    const d = -.55; C.rect(-.72, .32, Z, 6.6, d, WI, K.WOOD); C.ring(-.2, 6.6, 0, .52, d, WI, K.WOOD, 1, 0, Math.PI, 12); for (const s of [-1, 1]) { C.rect(-.2 + s * .25 - .17, -.2 + s * .25 + .17, Z + .8, 6.5, d + .02, hex('#33413f'), K.PANE); C.box(-.2 + s * 1.12, .05, Z, 7.4, .5, .07, hex('#28332e'), K.WOOD); } C.ring(-.2, 6.65, .1, .42, d + .02, hex('#33413f'), K.PANE, 1, .12, Math.PI - .12, 10); for (const s of [-1, 1]) C.box(1.85 + s * .36, -.4, Z, 7.4, .66, .06, hex('#23463a'), K.WOOD); C.box(1.85, .04, 7.5, 7.9, 1.7, .08, hex('#3a3128'), K.WOOD); }
  for (const [F, a] of [[B, 1.65], [C, -1.35], [C, 2.85]]) { F.box(a, .08, Z, 9.1, .26, .18, WASH, PL); F.box(a, .1, Z, Z + .5, .34, .24, OLD, PL); F.box(a, .1, 8.9, 9.12, .36, .24, TRIM, PL); }
  shutters(B, -.55, 9.6, 1.05, 2.15, GREEN); shutters(C, -1.75, 9.6, .75, 2.1, hex('#2a5a48')); casement(C, 1.7, 9.6, .85, 2.1, 1); C.text('PENSIONE', -1.75, 11.93, .13, .03, hex('#6d6558')); oculus(C, -1.75, 12.0 + .42, .11, .02);
  for (const [F, a, c] of [[B, .5, '#4f5a50'], [C, 1.6, '#3a4642']]) { shutters(F, a, 13.0, .95, 2.2, hex(c)); balcony(F, vis, a, 12.95, 1.7, .62, WI, 0); lace(F, a - .85, a + .85, 12.95, .61); }
  for (const [F, a] of [[B, .5], [C, 1.6]]) { shutters(F, a, 16.95, .95, 2.2, hex('#2c7a56')); balcony(F, vis, a, 16.9, 1.6, .58, WI, 0); lace(F, a - .8, a + .8, 16.9, .57); }
  cloth(vis, C, .85, 2.2, 13.95, 1.0, .62, hex('#c8323a')); cloth(vis, C, .85, 2.2, 13.35, .22, .69, hex('#e88f8a')); cloth(vis, C, .85, 2.2, 13.0, .14, .7, hex('#f0ddd6'));
  B.box(-B.h + .12, .06, 12.3, EAVE, .09, .1, hex('#8c8270')); C.box(C.h - .2, .06, Z, EAVE, .09, .1, hex('#8c8270'));

  // ---- the side above the church steps ----
  const s = (q) => S.h - q; wall(vis, S, -S.h, S.h, Z - .1, 10.9, hex('#e9e1d1'), .03); wall(vis, S, -S.h, S.h, 10.9, EAVE, OCHRE, .03); both((g) => wall(g, S, S.h - DEEP - .1, S.h, Z - .1, EAVE, OCHRE, 0)); S.box(0, .06, 10.84, 10.98, 2 * S.h, .16, hex('#cdb68c'), PL); S.box(0, .06, 14.95, 15.09, 2 * S.h, .16, hex('#cdb68c'), PL);
  for (const [q, z, h] of [[3.5, 15.85, 1.95], [7.35, 15.85, 1.95], [3.2, 11.65, 1.95]]) { const a = s(q); S.box(a, .05, z - .08, z + h + .1, 1.02, .08, hex('#d8bd8c'), PL); S.rect(a - .36, a + .36, z, z + h, .1, hex('#23211d')); for (const u of [-.18, .18]) S.rect(a + u - .13, a + u + .13, z + .08, z + h - .08, .11, hex('#2f3432'), q > 7 || h > 5 ? K.PLAIN : K.PANE); S.box(a, .1, z + h + .32, z + h + .72, 1.16, .16, hex('#e3cb9c'), PL); S.box(a, .16, z + h + .72, z + h + .84, 1.5, .34, TRIM, PL); for (const u of [-.6, .6]) S.box(a + u, .12, z + h + .4, z + h + .72, .16, .24, TRIM, PL); S.box(a, .1, z - .18, z - .06, 1.1, .24, hex('#a08a64'), PL); }
  { const a = s(6.95); S.rect(a - .45, a + .45, 9.75, 11.5, .07, hex('#1d1a17')); S.ring(a, 11.5, 0, .45, .07, hex('#1d1a17'), K.PLAIN, 1.2, 0, Math.PI, 12); S.ring(a, 11.5, .45, .58, .08, TRIM, PL, 1.15, 0, Math.PI, 12, .05); for (let i = -2; i <= 2; i++) S.box(a + i * .17, .09, 9.8, 11.7, .025, .02, IRON); S.box(a, .3, 9.2, 9.72, 1.5, .55, WASH, PL); for (const [u, k] of [[-.55, .22], [.5, .26], [.85, .2]]) { const p = S.P(a + u, .42); vis.lathe(p[0], p[1], [[.1, 9.72], [.15, 9.94], [0, 9.94]], 8, hex('#7a4a34'), K.ROOF); plant(vis, p[0], p[1], 9.92, k, k * 1.6, 60, []); } }
  { const a = s(2.9); S.box(a, .05, 7.0, 9.1, .8, .06, TRIM, PL); S.rect(a - .32, a + .32, 7.08, 9.02, .09, hex('#22563f')); S.rect(a - .02, a + .02, 7.08, 9.02, .1, hex('#163a2b')); } S.box(s(1.05), .06, 15.5, 16.5, .5, .08, TRIM, PL); for (const q of [3.5, 7.35]) oculus(S, s(q), 19.55, .19, .04);
  wall(vis, E, -E.h, E.h, Z - .1, EAVE, WASH, .02);

  // ---- tiled cornice, ochre attic with round openings, rail round the roof ----
  for (const F of [A, B, C, S, E]) { const l = 2 * F.h; both((g) => F === S || F === E ? 0 : wall(g, F, -F.h, F.h, EAVE, TOP, ATTIC)); wall(vis, F, -F.h, F.h, EAVE, TOP, ATTIC, .05); F.box(0, .1, EAVE - .3, EAVE - .02, l + .1, .3, TRIM, PL); F.box(0, .05, EAVE - .52, EAVE - .3, l + .05, .16, TRIM, PL); F.box(0, .02, TOP - .04, TOP + .12, l + .14, .4, hex('#8d877c'), K.ROOF);
    for (let u = -F.h + .09; u < F.h; u += .18) F.box(u, .24, EAVE - .02, EAVE + .08, .15, .56, hex(Math.round(u * 50) % 3 ? '#a8704f' : '#8f5a40'), PL); const m = Math.max(1, Math.round(l / 3.2)); if (F !== E) for (let i = 0; i < m; i++) { const u = -F.h + (i + .5) * l / m; if (i % 2 === 0 || F === S) oculus(F, u, EAVE + .62, .22, .06); if (i) F.box(u - l / m / 2, .07, EAVE, TOP, .12, .08, TRIM, PL); }
    for (const h of [.35, .7, 1.02]) F.box(0, -.12, TOP + h, TOP + h + .035, l, .035, IRON); for (let u = -F.h; u <= F.h + .01; u += l / Math.round(l / .9)) F.box(u, -.12, TOP, TOP + 1.05, .045, .045, IRON); }
  // roof over the wall's own thickness, and the span across the lane between the two parts of the house
  both((g) => { for (const F of [A, B, C]) g.quad(F.P(-F.h, 0, TOP - .02), F.P(F.h, 0, TOP - .02), F.P(F.h, -DEEP - .05, TOP - .02), F.P(-F.h, -DEEP - .05, TOP - .02), hex('#c9bca4'), K.ROOF);
    const q = [[9.2, 17.7], [11, 18.4], [9.8, 24], [7.9, 23.6]], z0 = 14.2; g.poly(q, [], z0, hex('#cfc4ae'), PL, false); g.poly(q, [], TOP - .05, hex('#c9bca4'), K.ROOF); g.wall(q[2], q[3], z0, TOP - .05, CREAM, PL); g.quad([9.2, 17.74, z0], [9.2, 17.74, 7.6], [11, 18.45, 7.6], [11, 18.45, z0], hex('#e2d8c4'), PL); });

  // ---- the ochre house in the recess: an upper part over the steps, a door behind a little terrace, a tall arch beside the restaurant ----
  { const R = facing(vis, [19.3, 19.75], [23.25, 20.05]), R0 = 9.7, RT = 21.2, ring = [[19.3, 19.75], [23.25, 20.05], [22.95, 24.4], [18.9, 23.9]]; both((g) => { ring.forEach((a, i) => { const b = ring[(i + 1) % 4]; g.wall(a, b, i ? R0 : 14.6, i ? RT : 18.6, OCHRE, PL); }); g.wall(ring[0], ring[1], 18.6, RT, hex('#e8dcc4'), PL); g.wall(ring[0], ring[1], R0, 14.6, hex('#dfb480'), PL); g.poly(ring, [], R0, hex('#cfc4ae'), PL, false); g.poly(ring, [], RT, hex('#b9ad97'), K.ROOF); });
    pierced(both, R, -R.h, R.h, Z - .1, R0, [[-.55, .48, 5.5, 7.6]], hex('#e9e2d4'), .45); both((g) => g.wall(R.P(R.h, -.45), R.P(-R.h, -.45), Z - .1, R0, WASH, PL)); R.rect(-1.03, -.07, 5.5, 7.6, -.2, hex('#1c3d33'), K.WOOD); casement(R, -.55, 8.3, .55, .6, 0);
    for (const h of [18.56, 14.5]) R.box(0, .05, h, h + .14, 2 * R.h, .16, hex('#b98b52'), PL); shutters(R, .15, 15.6, .9, 1.7, hex('#3a3f34')); casement(R, .15, 11.35, .95, 1.75, 2); balcony(R, vis, .15, 11.3, 1.9, .55, WI, 0); lace(R, -.8, 1.1, 11.3, .54); R.box(R.h - .16, .07, 9.7, RT, .1, .1, hex('#5b4a3a'));
    // terrace with an iron rail and a red jar
    const t = [[19.4, 18.95], [22.3, 19.2], [22.25, 19.95], [19.35, 19.75]]; both((g) => g.prism(t, Z - .1, 5.5, WASH, PL, hex('#8f887c'), K.STEP)); const G = facing(vis, t[0], t[1]); for (const h of [.12, .85]) G.box(0, -.06, 5.5 + h, 5.54 + h, 2 * G.h, .035, IRON); for (let u = -G.h; u <= G.h; u += .145) G.box(u, -.06, 5.5, 6.36, .02, .02, IRON); const p = G.P(-1.05, -.35); vis.lathe(p[0], p[1], [[.09, 5.5], [.2, 5.72], [.19, 5.9], [.1, 6.02], [.12, 6.08], [0, 6.08]], 12, hex('#b5261f'), K.PLAIN); G.box(.1, .04, 5.65, 6.5, .55, .04, hex('#d8e2e2'));
    // arch over the flight that climbs beside the restaurant
    const H = facing(vis, [23.27, 20.05], [23.3, 17.8]); pierced(both, H, -H.h, H.h, Z, 13, [[0, .8, Z, 7.7, .8]], hex('#e6d9bd'), .5); }
}

/** The restaurant's house, painted as in the photograph: salmon above a cream string, worn ochre plaster below, washing out on the long balcony. */
export function dressVeliero(vis) {
  const F = frame(vis, [23.5, 12.5], [-.9993, -.0377]), h = 5.26, SAL = hex('#dd9a88'); wall(vis, F, -h, h - .35, 14.15, 20.7, SAL, .055); wall(vis, F, h - .35, h + .02, 14.0, 20.7, TRIM, .075); { const c = hex('#ead6ab'); wall(vis, F, -h, h, 9.25, 14.15, c, .055); wall(vis, F, -h, -.3, 8.3, 9.25, c, .055); wall(vis, F, 2.4, h, 8.3, 9.25, c, .055); } F.box(0, .06, 17.35, 17.5, 2 * h, .1, TRIM, PL);
  F.box(-.65, .44, 14.02, 14.17, 9.1, .88, hex('#a89d8b'), PL); lace(F, -5.2, 3.9, 14.17, .87); for (const k of [.06, .97]) F.box(-.65, .86, 14.17 + k, 14.21 + k, 9.1, .04, WI); for (let u = -5.2; u < 3.95; u += .13) F.box(u, .86, 14.17, 15.15, .018, .018, WI);
  for (const [a, b, d, c, k] of [[-5.05, -3.75, 1.25, '#7fb0d6', 0], [-3.6, -2.0, 1.45, '#d8cabb', 1], [-1.35, .75, 1.15, '#e6dccd', 1]]) cloth(vis, F, a, b, 15.2, d, .88, hex(c), k);
  for (const y of [.4, .95]) F.box(0, -.3, 21.6 + y, 21.63 + y, 2 * h, .035, hex('#b9b5aa')); for (let u = -h; u <= h; u += .7) F.box(u, -.3, 21.6, 22.6, .035, .035, hex('#b9b5aa'));
  // the cream-grey house further along the west side, between the pink one and the tunnel
  const V = facing(vis, [-9.34, 14.56], [-9.35, 21.48]); wall(vis, V, V.h, -V.h, 9.4, 9.4, TRIM); void THREE; void door;
}
