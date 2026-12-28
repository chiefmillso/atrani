/** Beach umbrellas, open and furled, and the tall one tied up in the square: a full model close by, a plain one further off. */
import * as THREE from 'three';
import { hex } from './util.js';
import { K } from './materials.js';
import { shade } from './town.js';
import { GLYPH } from './landmarks.js';
import { tube, ball, geo } from './lanterns.js';
const list = []; // filled while the town is furnished: [kind, x, y, z, size, turn]
export const sunshade = (...a) => list.push(a);
const STEEL = hex('#b9bcbc'), POLE = hex('#e9e5db'), WHITE = '#e6e6e0', tone = (c, k) => c.map((v) => v * k);
const KINDS = { blue: { a: WHITE, b: '#3a7ea8' }, sand: { a: WHITE, b: '#c9b48a' }, shutBlue: { shut: '#4d86a8' }, shutPale: { shut: '#ddd8ca' }, tall: { tall: '#e9e3d3' } };
/** A surface F(u, v) with u, v from 0 to 1, shaded smoothly. */
function skin(g, F, us, vs, col, kind) {
  const way = Math.sign((us[1] - us[0]) * (vs[1] - vs[0])); // the light must fall on the side that faces out
  const N = (u, v) => { const e = .004, a = F(u - e, v), b = F(u + e, v), c = F(u, Math.max(0, v - e)), d = F(u, Math.min(1, v + e)), x = b.map((k, i) => k - a[i]), y = d.map((k, i) => k - c[i]), n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...n) || 1; return n.map((k) => way * k / l); };
  const P = vs.map((v) => us.map((u) => [F(u, v), N(u, v)])); for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < us.length - 1; i++) { const [a, b, c, d] = [P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]]; g.quad(a[0], b[0], c[0], d[0], col, kind, a[1], b[1], c[1], d[1]); }
}
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
function open(g, { a, b }, fine) {
  const A = hex(a), B = hex(b), R = 1.12, H = 1.95, Z = fine ? K.CLOTH : K.PLAIN, us = steps(0, 1, fine ? 64 : 16);
  const top = (u, q, lift = 0) => { const f = u * 8 - Math.floor(u * 8), w = Math.sin(f * Math.PI), t = u * 6.28319, r = R * q * (1 - .032 * w * q); return [Math.cos(t) * r, Math.sin(t) * r, H + .43 * (1 - q ** 1.9) - .028 * w * q * (1.4 - q) + lift]; }; // cloth hollows a little from rib to rib
  for (const [q0, q1, c, n] of [[.02, .62, A, 7], [.62, .82, B, 3], [.82, 1, A, 3]]) skin(g, (u, v) => top(u, q0 + (q1 - q0) * v), us, steps(0, 1, fine ? n : 1).reverse(), c, Z);
  const hem = (u, v) => { const p = top(u, 1), t = u * 6.28319, s = Math.abs(Math.sin(u * 8 * 3 * Math.PI)), o = 1 + (.012 * Math.sin(u * 150.8) + .01) * v; return [p[0] * o, p[1] * o, p[2] - v * (.13 + (fine ? .035 * s : .02))]; }; skin(g, hem, fine ? steps(0, 1, 144) : us, fine ? [1, .5, 0] : [1, 0], B, Z);
  if (!fine) { g.lathe(0, 0, [[.02, -.1], [.02, H + .4]], 5, POLE, K.PLAIN); return; }
  skin(g, (u, v) => top(u, .01 + .15 * v, .035 - .012 * v), us, steps(0, 1, 2).reverse(), B, Z); // the little cap over the vent
  for (const [q, l] of [[1, .002], [.82, .002], [.62, .002]]) tube(g, us.map((u) => top(u, q, l)), q === 1 ? .007 : .0025, 4, q === 1 ? A : tone(B, .8)); tube(g, steps(0, 1, 144).map((u) => hem(u, 1)), .0045, 4, A);
  g.lathe(0, 0, [[.021, -.15], [.021, .98], [.027, .985], [.027, 1.1], [.018, 1.105], [.018, H + .42], [.03, H + .44], [.026, H + .475], [0, H + .48]], 16, POLE, K.PLAIN); g.lathe(0, 0, [[.034, .99], [.034, 1.09]], 14, STEEL, K.PLAIN); ball(g, 0, 0, H + .505, .03, POLE, 12); tube(g, [[.02, 0, 1.04], [.075, 0, 1.04]], .007, 6, STEEL);
  g.lathe(0, 0, [[.02, H - .1], [.042, H - .095], [.045, H - .05], [.02, H - .04]], 14, POLE, K.PLAIN); g.lathe(0, 0, [[.02, H + .34], [.045, H + .345], [.045, H + .375], [.02, H + .38]], 14, POLE, K.PLAIN);
  for (let i = 0; i < 8; i++) { const u = i / 8, t = u * 6.28319, c = Math.cos(t), s = Math.sin(t); tube(g, [[c * .04, s * .04, H + .36], ...steps(.12, 1, 8).map((q) => top(u, q, -.014))], .0065, 5, STEEL); const p = top(u, .5, -.02); tube(g, [[c * .04, s * .04, H - .07], p], .0055, 5, STEEL); ball(g, ...p, .011, STEEL, 6); ball(g, ...top(u, 1, -.004), .013, POLE, 8); }
}
/** Cloth gathered round the pole in folds; prof: radius and height from the hem up. */
function furled(g, prof, folds, col, fine, band) {
  const n = prof.length - 1, at = (v) => { const x = Math.min(n - 1e-6, Math.max(0, v * n)), i = Math.floor(x), f = x - i, p = (k) => prof[Math.max(0, Math.min(n, k))], cr = (e) => .5 * (2 * p(i)[e] + (p(i + 1)[e] - p(i - 1)[e]) * f + (2 * p(i - 1)[e] - 5 * p(i)[e] + 4 * p(i + 1)[e] - p(i + 2)[e]) * f * f + (3 * p(i)[e] - p(i - 1)[e] - 3 * p(i + 1)[e] + p(i + 2)[e]) * f ** 3); return [Math.max(.004, cr(0)), cr(1)]; };
  const F = (u, v) => { const [r, z] = at(v), a = u * 6.28319, tw = v * .9, k = Math.cos(folds * (a + tw)) * (1 - .75 * Math.exp(-(((v - band) / .05) ** 2))), q = r * (1 + (.26 * k - .1 * k * k) * (1 - v * .5) + .05 * Math.sin(a * 3 + v * 9)); return [Math.cos(a) * q, Math.sin(a) * q, z + .018 * k * (1 - v) * (1 - v)]; };
  skin(g, F, steps(0, 1, fine ? folds * 9 : 10), steps(0, 1, fine ? 26 : n), col, fine ? K.CLOTH : K.PLAIN); if (!fine) return;
  skin(g, (u, v) => { const p = F(u, 0), k = 1 - v * .75; return [p[0] * k, p[1] * k, p[2] + v * .05]; }, steps(0, 1, folds * 9), [1, 0], tone(col, .55), K.CLOTH); // dark up inside the folds
  tube(g, steps(0, 1, 40).map((u) => { const p = F(u, band), r = at(band)[0] * 1.06 + .006, a = u * 6.28319; return [Math.cos(a) * r, Math.sin(a) * r, p[2]]; }), .012, 6, tone(col, .72)); tube(g, [0, .5, 1].map((v) => { const [r, z] = at(band); return [r + .015 + v * .012, .01 * v, z - v * .16]; }), .006, 5, tone(col, .72));
}
function unit(k, fine) {
  return geo((g) => { if (k.a) return open(g, k, fine); const s = fine ? 16 : 6;
    if (k.shut) { const h = 2.2; g.lathe(0, 0, [[.021, -.15], [.021, h * .6]], s, hex('#8a8478'), K.PLAIN); furled(g, [[.085, h * .42], [.15, h * .465], [.135, h * .56], [.105, h * .68], [.12, h * .78], [.085, h * .9], [.04, h * 1.0], [.012, h * 1.04]], 8, hex(k.shut), fine, .46); if (fine) ball(g, 0, 0, h * 1.05, .022, POLE, 10); return; }
    g.lathe(0, 0, fine ? [[.31, 0], [.325, .012], [.325, .062], [.31, .08], [.07, .092], [.055, .1], [.055, .24], [.036, .25], [.036, 3.93], [.03, 3.95]] : [[.32, 0], [.32, .08], [.035, .1], [.035, 3.95]], fine ? 40 : 10, hex('#d8d3c6'), K.PLAIN); if (fine) { ball(g, 0, 0, 3.985, .045, hex('#9a7b55'), 14); tube(g, [[.05, 0, .18], [.1, 0, .18]], .008, 6, STEEL); }
    furled(g, [[.15, 1.05], [.225, 1.14], [.235, 1.36], [.175, 1.74], [.2, 2.15], [.165, 2.75], [.1, 3.4], [.045, 3.82]], 8, hex(k.tall), fine, .43); })[0];
}
/** The square cafe parasol close up: cloth slack between the ribs, piped edges, round scallops, painted letters. */
function cafe(g, text, s) {
  const c = hex('#e4d9c0'), RIB = hex('#9a7b55'), POST = hex('#b08c60'), CAP = hex('#8b8478'), INK = hex('#3a4f7c');
  const rod = (p, e, r, col = RIB) => { const d = e.map((v, i) => v - p[i]), l = Math.hypot(...d), a = d.map((v) => v / l), h = Math.hypot(a[0], a[1]) || 1, x = [-a[1] / h, a[0] / h, 0], y = [a[1] * x[2] - a[2] * x[1], a[2] * x[0] - a[0] * x[2], a[0] * x[1] - a[1] * x[0]]; skin(g, (u, v) => p.map((q, i) => q + d[i] * v + (x[i] * Math.cos(u * 6.28319) + y[i] * Math.sin(u * 6.28319)) * r), steps(0, 1, 8), [0, 1], col, K.WOOD); };
  g.lathe(0, 0, [[.045, .1], [.045, 3.1], [.05, 3.12], [.05, 3.15], [.02, 3.18], [.034, 3.215], [.03, 3.25], [0, 3.27]], 18, POST, K.WOOD); g.box(0, 0, 0, .085, .8, .8, 0, hex('#8d897f'), K.ROOF); g.box(0, 0, .085, .1, .77, .77, 0, hex('#8d897f'), K.ROOF); g.lathe(0, 0, [[.085, .1], [.085, .115], [.06, .12], [.06, .36], [.047, .37]], 18, CAP, K.PLAIN); tube(g, [[.06, 0, .27], [.105, 0, .27]], .009, 6, STEEL);
  for (const z of [2.0, 2.97]) g.lathe(0, 0, [[.046, z - .06], [.082, z - .055], [.088, z - .03], [.088, z + .03], [.08, z + .05], [.046, z + .055]], 18, CAP, K.PLAIN);
  const top = (r, t) => 3.08 - .7 * r ** 1.12 - .05 * r * Math.sin(((t * 2) % 1) * Math.PI) ** 1.5, n = 14, low = (t) => 2.12 - .06 * Math.sin(((t * n) % 1) * Math.PI) ** .8, wave = (t, k) => k * (.014 * Math.sin(t * 31) + .008 * Math.sin(t * 67 + 1));
  for (let i = 0; i < 4; i++) { const ca = [1, 0, -1, 0][i], sa = [0, 1, 0, -1][i], P = (x, y, z) => [x * ca - y * sa, x * sa + y * ca, z];
    const roof = (t, r) => { const q = Math.max(0, Math.min(1, t)); return P((q * 2 - 1) * s * r, -s * r, top(r, q % 1)); }, hang = (t, v) => P((t * 2 - 1) * s, -s - .004 - wave(t, v), top(1, Math.min(.99999, Math.max(0, t))) * (1 - v) + low(Math.min(.99999, Math.max(0, t))) * v);
    for (const h of [0, .5]) skin(g, (t, r) => { const q = Math.max(h + 1e-5, Math.min(h + .49999, t)); return roof(q, r); }, steps(h + .005, h + .495, 14).map((t, k, L) => (k === 0 ? h + 1e-4 : k === L.length - 1 ? h + .4999 : t)), steps(.012, 1, 12), c, K.CLOTH);
    skin(g, hang, steps(0, 1, n * 10), [1, .66, .33, 0], c, K.CLOTH); tube(g, steps(.0001, .9999, 56).map((t) => { const p = roof(t, 1); return [p[0], p[1], p[2] + .003]; }), .009, 5, c); tube(g, steps(.0001, .9999, n * 10).map((t) => hang(t, 1)), .0045, 4, hex('#8fa3c4'));
    for (const t of [0, .5]) { const f = (r, d) => P((t * 2 - 1) * s * r, -s * r, top(r, t) - d); let a = f(.03, .035); for (let k = 1; k <= 6; k++) { const b = f(.03 + .955 * k / 6, .03); rod(a, b, .0165); a = b; } rod(f(.02, 1.07), f(.5, .055), .012); ball(g, ...f(.5, .055), .02, CAP, 8); ball(g, ...f(.99, .02), .02, RIB, 10); tube(g, [f(.03, -.006), f(.35, -.006), f(.7, -.006), f(1, -.006)], .006, 4, c.map((v) => v * .93)); }
    // letters and the painted line, lying on the cloth
    const on = (x, z) => { const t = x / s / 2 + .5, a = top(1, Math.min(.99999, Math.max(0, t))), b = low(Math.min(.99999, Math.max(0, t))); return P(x, -s - .007 - wave(t, (a - z) / (a - b)), z); };
    const ribbon = (L, w) => { const M = L.map((p, k) => { const a = L[Math.max(0, k - 1)], b = L[Math.min(L.length - 1, k + 1)], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1, m = [-(u[1] / lu + v[1] / lv), u[0] / lu + v[0] / lv], lm = Math.hypot(...m) || 1, e = [-(v[1] / lv || u[1] / lu), v[0] / lv || u[0] / lu], k2 = w / Math.max(.4, Math.abs(m[0] / lm * e[0] + m[1] / lm * e[1])); return [m[0] / lm * k2, m[1] / lm * k2]; }), N = P(0, -1, 0); for (let k = 0; k < L.length - 1; k++) { const p = L[k], q = L[k + 1], a = M[k], b = M[k + 1]; g.quad(on(p[0] - a[0], p[1] - a[1]), on(q[0] - b[0], q[1] - b[1]), on(q[0] + b[0], q[1] + b[1]), on(p[0] + a[0], p[1] + a[1]), INK, K.PLAIN, N, N, N, N); } };
    ribbon(steps(-s + .01, s - .01, 60).map((x) => [x, 2.135]), .005);
    const S = .13 / 6, wide = 5.6 * S; let x = -(text.length * wide - 1.6 * S) / 2; for (const ch of text) { for (const G of GLYPH[ch] ?? []) { let L = []; for (let k = 0; k < G.length; k += 2) L.push([x + G[k] * S, 2.163 + G[k + 1] * S]); const shut = L.length > 3 && L[0][0] === L.at(-1)[0] && L[0][1] === L.at(-1)[1]; for (let pass = 0; pass < 2; pass++) { const O = [L[0]]; for (let k = 1; k < L.length - 1; k++) { const [a, p, b] = [L[k - 1], L[k], L[k + 1]], u = Math.atan2(p[1] - a[1], p[0] - a[0]), v = Math.atan2(b[1] - p[1], b[0] - p[0]), turn = Math.abs(((v - u + 9.42478) % 6.28319) - 3.14159); if (turn > .1 && turn < 1) O.push(p.map((e, i) => e + (a[i] - e) * .25), p.map((e, i) => e + (b[i] - e) * .25)); else O.push(p); } O.push(L.at(-1)); L = O; } if (shut) L.push(L[1]); ribbon(L, .0072); } x += wide; } }
}
export function buildSunshades(mat, crowd) {
  for (const [kind, x, y, z, , a, text, s] of list) if (kind === 'cafe') { const far = geo((g) => shade(g, 0, 0, 0, 0, text, s))[0], m = new THREE.InstancedMesh(geo((g) => cafe(g, text, s))[0], mat, 1); m.setMatrixAt(0, new THREE.Matrix4().makeRotationY(a).setPosition(x, z, -y)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'sunshade-cafe'; crowd.add(m, { far, lod: 18, area: 20, shade: far }); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0); for (const [kind, k] of Object.entries(KINDS)) { const L = list.filter((l) => l[0] === kind); if (!L.length) continue; const far = unit(k, false), m = new THREE.InstancedMesh(unit(k, true), mat, L.length); L.forEach(([, x, y, z, s, a], i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(x, z, -y), Q.setFromAxisAngle(Y, a), new THREE.Vector3(s, s, s)))); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'sunshade-' + kind; crowd.add(m, { far, lod: 18, area: 6, shade: far }); }
}
