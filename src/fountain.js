/** The stone fountain of Piazza Umberto I: chipped coping on a rendered basin, two scrolls that spout water, and a petalled urn on a moulded pedestal. One model close by, a lighter cut of the same one further off.
 *  Built round its own middle: x to the right for someone in the square, y away from them, z up. */
import * as THREE from 'three';
import { hex, rng } from './util.js';
import { K, shared } from './materials.js';
import { tube, bez, ball, geo } from './lanterns.js';
const STONE = hex('#b9aea0'), PALE = hex('#cbc1b3'), RENDER = hex('#cdc3b8'), LAVA = hex('#5b5957'), MOSS = hex('#3a3d22'), OCHRE = hex('#7d6526'), DARK = hex('#2b2a24'), IRON = hex('#2c2b2a');
const O = [[-2.45, -.85], [-1.55, -1.65], [1.55, -1.65], [2.45, -.85], [2.45, .85], [1.55, 1.65], [-1.55, 1.65], [-2.45, .85]], POOL = .74, EYE = [1.42, 1.6], TAU = 6.28319;
const mix = (a, b, t) => a + (b - a) * t, blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise from -1 to 1. */
function noise(x, y, z) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t)); let s = 0; for (let c = 0; c < 8; c++) { const a = c & 1, b = (c >> 1) & 1, d = c >> 2; s += hash(i + a, j + b, k + d) * (a ? f[0] : 1 - f[0]) * (b ? f[1] : 1 - f[1]) * (d ? f[2] : 1 - f[2]); } return s * 2 - 1; }
const worn = (x, y, z) => .006 * noise(x * 7, y * 7, z * 7) + .0035 * noise(x * 19, y * 19, z * 19);
/** A curved face F(u, v), smoothly shaded; col may change from point to point. */
function surf(g, F, us, vs, col, kind = K.WORN) {
  const way = Math.sign((us[1] - us[0]) * (vs[1] - vs[0])), e = .003, P = vs.map((v) => us.map((u) => { const p = F(u, v), a = F(u - e, v), b = F(u + e, v), c = F(u, Math.max(0, v - e)), d = F(u, Math.min(1, v + e)), x = b.map((q, i) => q - a[i]), y = d.map((q, i) => q - c[i]), n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...n) * way || 1; return [p, n.map((q) => q / l), typeof col === 'function' ? col(p, u, v) : col]; }));
  const at = P.map((l) => l.map(([p, n, c]) => g.vert(p, n, c, kind))); for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < us.length - 1; i++) { const [a, b, c, d] = [at[j][i], at[j][i + 1], at[j + 1][i + 1], at[j + 1][i]]; g.face(a, b, c); g.face(a, c, d); } // neighbours share their points
}
/** Points along a list, by a share of its length in steps. */
const along = (L, v) => { const x = Math.max(0, Math.min(L.length - 1.000001, v * (L.length - 1))), i = Math.floor(x); return L[i].map((q, k) => mix(q, L[i + 1][k], x - i)); };
/** Samples that keep each corner of a moulding crisp. */
const crisp = (n, sub) => { const s = []; for (let i = 0; i < n; i++) for (const t of sub) s.push((i + t) / n); s.push(1); return s; };
/** A moulding turned round the middle; sides: how eight-sided it is (0 round, 1 sharp). */
function turned(g, prof, sides, col, fine) { const F = (u, v) => { const [r, z] = along(prof, v), t = u * TAU + Math.PI / 8, m = ((t + Math.PI / 8 + TAU) % (Math.PI / 4)) - Math.PI / 8, q = r * mix(1.04, 1 / Math.cos(m), sides), x = Math.cos(t) * q, y = Math.sin(t) * q, w = worn(x, y, z) * (r > .05 ? 1 : 0); return [x + Math.cos(t) * w, y + Math.sin(t) * w, z + w * .5]; }; surf(g, F, crisp(8, fine ? [0, .06, .5, .94] : [0, .5]), crisp(prof.length - 1, fine ? [0, .15, .85] : [0]), (p, u, v) => { const c = typeof col === 'function' ? col(p) : col, e = .9 / (prof.length - 1), a = along(prof, v), b = along(prof, Math.max(0, v - e)), d = along(prof, Math.min(1, v + e)), dent = (b[0] + d[0]) / 2 - a[0], under = d[0] - b[0]; return blend(c, DARK, Math.min(.72, Math.max(0, dent * 14) + Math.max(0, under) * 2.2 + .25 * sm(.1, .7, noise(p[0] * 6, p[1] * 6, p[2] * 9)))); }); }
const corner = O.map((p, i) => { const n = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }, a = n(O[(i + 7) % 8], p), b = n(p, O[(i + 1) % 8]), k = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / k, (a[1] + b[1]) / k]; });
/** On side i of the basin, a share t along it and q metres out from its face. */
const rim = (i, t, q) => { const j = (i + 1) % 8; return [0, 1].map((k) => mix(O[i][k] + corner[i][k] * q, O[j][k] + corner[j][k] * q, t)); };
const damp = (p, c) => { const w = sm(1.12, .74, p[2] + .13 * noise(p[0] * 5, p[1] * 5, p[2] * 5)), o = sm(.1, .6, noise(p[0] * 3 + 9, p[1] * 3, p[2] * 4)) * sm(.95, .78, p[2]); return blend(blend(c, MOSS, w * .9), OCHRE, o * .7); };
function basin(g, fine) {
  const r = rng(61);
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, L = Math.hypot(O[j][0] - O[i][0], O[j][1] - O[i][1]);
    // rendered wall, cracked along the lift line
    const wall = (t, v) => { const h = v * .92, a = rim(i, t, 0), line = .36 + .012 * noise(a[0] * 4, a[1] * 4, 3), q = .014 * noise(a[0] * 1.7, a[1] * 1.7, h * 1.7) + worn(a[0], a[1], h) * .7 - .010 * Math.exp(-(((h - line) / .008) ** 2)) + .018 * sm(.05, 0, h); return [...rim(i, t, q), h]; };
    surf(g, wall, steps(0, 1, Math.ceil(L * (fine ? 7 : 2))), fine ? [0, .05, .2, .36, .38, .391, .402, .42, .6, .8, .92, 1] : [0, .4, 1], (p) => blend(blend(RENDER, STONE, sm(.1, .6, noise(p[0] * 2.3, p[1] * 2.3, p[2] * 2.3)) * .6), DARK, Math.min(1, sm(.16, 0, p[2]) * .45 + sm(.77, .86, p[2]) * .5)));
    // coping: separate stones, each broken away below in its own way
    const n = L > 2.5 ? 4 : 2, cut = [0]; for (let k = 1; k < n; k++) cut.push((k + (r() - .5) * .35) / n); cut.push(1);
    for (let k = 0; k < n; k++) { const s = r() * 90, up = (r() - .5) * .018, out = (r() - .5) * .016, c = i === 1 && k === 2 ? LAVA : blend(STONE, r() < .5 ? PALE : hex('#8f877c'), r() * .8), w = (cut[k + 1] - cut[k]) * L;
      const F = (u, v) => { const t = mix(cut[k], cut[k + 1], u), a = rim(i, t, 0), x = a[0] + a[1] * .7, low = .845 + .055 * noise(x * 3.4 + s, s, 1) + .030 * noise(x * 11 + s, 2, s) + .012 * noise(x * 31, s, 4), d = Math.min(u, 1 - u) * w, gap = Math.exp(-((d / .011) ** 2)) * (d < w ? 1 : 0), [q0, h0] = along([[-.325, .66], [-.33, .90], [-.318, .965], [-.285, .993], [-.16, 1.0], [-.02, .998], [.03, .985], [.058, .95], [.064, .90], [.058, low + .02], [.035, low], [-.004, low + .012]], v), f = rim(i, t, q0), e = .010 * noise(f[0] * 6, f[1] * 6, h0 * 6) + .006 * noise(f[0] * 17, f[1] * 17, h0 * 17), face = q0 > 0 ? 1 : q0 < -.29 ? -1 : 0; return [...rim(i, t, q0 + face * (e + out - gap * .014)), h0 + (h0 > .94 ? e * .7 + up - gap * .016 : 0)]; };
      surf(g, F, fine ? [0, .008, .02, ...steps(.05, .95, Math.ceil(w * 18)), .98, .992, 1] : steps(0, 1, 3), fine ? crisp(11, [0, .5]) : [0, 2, 4, 6, 8, 10, 11].map((q) => q / 11), (p, u, v) => (v < .25 ? damp(p, c) : blend(c, DARK, .5 * sm(.78, 1, v) + .4 * sm(.03, 0, Math.min(u, 1 - u) * w)))); }
    // slabs laid round the foot
    for (let k = 0, m = Math.max(1, Math.round(L / .75)); k < m; k++) for (const [a, b] of [[.02, .40], [.41, .74]]) { const e = .006 / L, q = [[k / m + e, b], [(k + 1) / m - e, b], [(k + 1) / m - e, a], [k / m + e, a]].map(([t, d]) => [...rim(i, t, d), .014]); g.quad(...q, blend(hex('#83817d'), hex('#a09b92'), r()), K.WORN); }
  }
  const P = O.map((_, i) => [...rim(i, 0, -.31), POOL]); for (let i = 1; i < 7; i++) g.tri(P[0], P[i], P[i + 1], hex('#1d2a24'), K.WATER);
  for (const [x, y, w, d] of [[-1.75, -1.98, .46, .3], [.75, -2.02, .5, .32]]) { g.box(x, y, 0, .018, w, d, 0, hex('#14130f'), K.PLAIN); for (let k = 0; k < 9; k++) g.box(x - w / 2 + (k + .5) * w / 9, y, .018, .026, .022, d - .03, 0, IRON, K.PLAIN); for (const s of [-1, 1]) { g.box(x, y + s * d / 2, .012, .028, w + .04, .03, 0, IRON, K.PLAIN); g.box(x + s * w / 2, y, .012, .028, .03, d + .03, 0, IRON, K.PLAIN); } }
}
function pedestal(g, fine) {
  turned(g, [[.60, .66], [.60, .9], [.598, 1.15], [.615, 1.165]], 1, (p) => damp(p, blend(RENDER, PALE, .5)), fine);
  turned(g, [[.615, 1.165], [.64, 1.18], [.655, 1.22], [.70, 1.245], [.742, 1.275], [.75, 1.30], [.75, 1.345], [.735, 1.365], [.60, 1.385]], 1, STONE, fine);
  turned(g, [[.595, 1.38], [.622, 1.41], [.637, 1.455], [.630, 1.51], [.60, 1.55], [.50, 1.565]], .9, blend(STONE, LAVA, .12), fine);
  turned(g, [[.50, 1.56], [.50, 1.69], [.515, 1.70], [.54, 1.72], [.54, 1.755], [.51, 1.785], [.30, 1.80]], 1, STONE, fine);
  turned(g, [[.30, 1.795], [.30, 1.925], [.285, 1.945], [.20, 1.95]], 1, PALE, fine);
  turned(g, [[.225, 1.945], [.262, 1.975], [.286, 2.025], [.294, 2.085], [.280, 2.15], [.245, 2.22], [.208, 2.29], [.188, 2.36], [.184, 2.42], [.200, 2.49], [.235, 2.545]], .55, blend(PALE, hex('#c9a987'), .35), fine);
  turned(g, [[.235, 2.54], [.268, 2.553], [.277, 2.575], [.272, 2.60], [.250, 2.612], [.250, 2.645], [.225, 2.665]], .5, STONE, fine);
  // the bowl: twenty rounded petals standing out from the stone
  const N = 20, cup = [[.215, 2.655], [.275, 2.685], [.335, 2.735], [.382, 2.80], [.410, 2.87], [.424, 2.945]];
  surf(g, (u, v) => { const [r, z] = along(cup, v), f = Math.abs(((u * N) % 1 + 1) % 1 * 2 - 1), tip = .80 + .14 * Math.sqrt(1 - Math.min(1, f) ** 2), k = sm(1, .72, f) * sm(tip + .05, tip - .02, v) * sm(-.05, .12, v), ridge = .35 * Math.exp(-((f / .16) ** 2)) * k, t = u * TAU, q = r - .006 + .030 * k - .010 * ridge, w = worn(Math.cos(t) * q, Math.sin(t) * q, z) * .7; return [Math.cos(t) * (q + w), Math.sin(t) * (q + w), z]; }, steps(0, 1, N * (fine ? 8 : 2)), steps(0, 1, fine ? 20 : 4), (p, u, v) => { const f = Math.abs((u * N) % 1 * 2 - 1); return blend(STONE, DARK, .55 * sm(.72, 1, f) * sm(.95, .8, v)); });
  turned(g, [[.422, 2.94], [.440, 2.952], [.452, 2.975], [.452, 3.015], [.440, 3.034], [.392, 3.036], [.378, 3.02], [.374, 2.985]], .12, blend(STONE, PALE, .4), fine); g.lathe(0, 0, [[.38, 2.985], [0, 3.0]], 16, hex('#4a3b2b'), K.PLAIN);
  const r = rng(17); for (let i = 0; i < 15; i++) { const a = i * 2.4, d = .31 * Math.sqrt((i + .3) / 15), s = .052 + r() * .035, x = Math.cos(a) * d, y = Math.sin(a) * d, green = r(); surf(g, (u, v) => { const t = u * TAU, e = (v - .5) * Math.PI * .98, q = s * Math.cos(e) * (1 + .09 * Math.cos(t * 13)); return [x + Math.cos(t) * q, y + Math.sin(t) * q, 2.995 + s * .75 + Math.sin(e) * s * 1.05]; }, steps(0, 1, fine ? 39 : 6), steps(0, 1, fine ? 5 : 3), (p, u, v) => blend(blend(hex('#56602f'), hex('#7d7436'), green), hex('#b5a263'), sm(.6, 1, v) * .7 + (fine ? .13 * (.5 + .5 * Math.cos(u * TAU * 13)) : .1)), K.PLAIN); } // little round cacti
}
/** One scroll wall, on the right-hand side; turned half round it is the other. */
function scroll(g, fine) {
  const n = fine ? 1 : .3, c = (k) => Math.max(3, Math.round(k * n)), wind = (x, z, r0, r1, a0, turns, k) => steps(0, 1, k).map((t) => { const a = a0 - t * turns * TAU, r = mix(r0, r1, t ** .8); return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
  const A = bez([1.42, 1.862], [1.2, 1.862], [1.09, 1.665], [.88, 1.65], c(16)), B = bez([.88, 1.65], [.70, 1.637], [.505, 1.69], [.505, 1.86], c(14)), path = [...wind(...EYE, .262, .10, Math.PI / 2, 1.45, c(52)).reverse(), ...A.slice(1), ...B.slice(1), ...wind(.632, 1.86, .127, .035, Math.PI, 1.5, c(38)).slice(1)], S = [...A, ...B.slice(1)];
  const top = (a) => { if (a > EYE[0]) return a < 1.665 ? EYE[1] + Math.sqrt(Math.max(0, .06 - (a - EYE[0]) ** 2)) : mix(1.60, 1.24, sm(1.665, 1.72, a)); for (let i = 0; i < S.length - 1; i++) if (a <= S[i][0] && a >= S[i + 1][0]) return mix(S[i][1], S[i + 1][1], (S[i][0] - a) / (S[i][0] - S[i + 1][0] || 1)); return 1.8; };
  // the band that runs over the top and winds up at both ends
  const W = .272, sec = [[-W, -.028], [-W, .016], [-W + .014, .030], [0, .034], [W - .014, .030], [W, .016], [W, -.028], [0, -.030], [-W, -.028]], M = path.length - 1;
  surf(g, (u, v) => { const x = Math.max(0, Math.min(1, u)), p = along(path, x), a = along(path, Math.max(0, x - .5 / M)), b = along(path, Math.min(1, x + .5 / M)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, m = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], [y, h] = along(sec, v), w = worn(p[0], y, p[1]), k = h + w; return [p[0] + m[0] * k, y + Math.sign(y) * w * .6, p[1] + m[1] * k]; }, steps(0, 1, M), crisp(8, fine ? [0, .2] : [0]), (p) => blend(STONE, LAVA, .25 * sm(0, .6, noise(p[0] * 5, p[1] * 5, p[2] * 5))));
  for (const e of [-1, 1]) {
    const face = (u, v) => { const a = mix(.505, 1.80, u), h = mix(.66, top(Math.max(.506, Math.min(1.7999, a))), v), ledge = 1.235 + .022 * noise(a * 6, e, 2) + .010 * noise(a * 19, e, 5), y = .192 + .046 * sm(ledge + .010, ledge - .006, h) + 1.3 * worn(a, e * 3, h) - .012 * Math.exp(-(((h - 1.02 - .03 * noise(a * 3, e, 7)) / .009) ** 2)); return [a, e * y, h]; };
    const stain = (p) => { const s = Math.exp(-(((p[0] - EYE[0]) / .075) ** 2)) * sm(1.58, 1.45, p[2]); return damp(p, blend(STONE, DARK, s * .55)); }; const shade = (p, u, v) => { const t = top(Math.max(.506, Math.min(1.7999, p[0]))); return blend(stain(p), DARK, .55 * sm(.16, .02, t - p[2]) + .35 * sm(.035, 0, Math.abs(p[2] - 1.245))); }; surf(g, face, e < 0 ? steps(0, 1, c(32)) : steps(1, 0, c(32)), fine ? [0, .08, .16, .24, .30, .33, .36, .40, .46, ...steps(.50, .72, 14), .78, .84, .92, 1] : steps(0, 1, 5), shade);
    // the eyes of the scrolls
    for (const [x, z, R, rings] of [[...EYE, .235, 1], [.632, 1.86, .105, 0]]) { const pr = rings ? [[R, .190], [.168, .194], [.158, .238], [.150, .246], [.112, .248], [.102, .238], [.096, .206], [.072, .206], [.064, .244], [.036, .258], [.022, .238], [0, .232]] : [[R, .200], [.05, .208], [.042, .245], [0, .262]]; surf(g, (u, v) => { const [r, y] = along(pr, v), t = u * TAU * -e; return [x + Math.cos(t) * r, e * (y + worn(x + Math.cos(t) * r, e, z + Math.sin(t) * r) * .5), z + Math.sin(t) * r]; }, steps(1, 0, c(24)).reverse(), crisp(pr.length - 1, fine ? [0, .15, .85] : [0]), (p) => blend(STONE, DARK, .75 * sm(.232, .200, Math.abs(p[1])))); }
  }
  surf(g, (u, v) => { const h = mix(.66, 1.60, v), a = 1.80 - .115 * sm(1.215, 1.27, h) + worn(2, u * .47, h) * 1.5; return [a, mix(-.236, .236, u), h]; }, steps(0, 1, c(8)), steps(0, 1, c(30)), (p) => damp(p, STONE));
}
/** Falls in a curve from each mouth. */
const fall = (s) => steps(0, 1, 14).map((t) => [s * EYE[0] + s * .015 * t, -.335 - .20 * t, EYE[1] - .012 - (EYE[1] - POOL - .012) * t * t]);
function model(fine) {
  return geo((g, w) => { basin(g, fine); pedestal(g, fine); const a = g.nv; scroll(g, fine); const b = g.nv; scroll(g, fine); for (let i = b; i < g.nv; i++) for (const k of [0, 2, 3, 5]) g.d[i * 11 + k] *= -1; // half a turn
    for (const s of [-1, 1]) { tube(g, [[s * EYE[0], -.2, EYE[1]], [s * EYE[0], -.29, EYE[1]], [s * EYE[0], -.335, EYE[1] - .008]], .019, fine ? 12 : 5, IRON); if (fine) { tube(g, [[s * EYE[0], -.325, EYE[1] - .006], [s * EYE[0], -.338, EYE[1] - .009]], .024, 12, IRON); ball(g, s * EYE[0], -.337, EYE[1] - .009, .013, DARK, 8); } tube(w, fall(s), .0075, 8, hex('#ffffff'), .0045); if (fine) tube(w, fall(s).map(([x, y, z], i) => [x + .006 * Math.sin(i * 1.7), y + .006 * Math.cos(i * 1.3), z]), .004, 5, hex('#ffffff'), .008); } });
}
export function buildFountain(W, mat, crowd) {
  const [x, y] = W.fountain[0], l = Math.hypot(1, .04), u = [.04 / l, -1 / l], M = new THREE.Matrix4().makeRotationY(Math.atan2(u[1], u[0])).setPosition(x, 4.62, -y), [near, water] = model(true), [far, thin] = model(false);
  const one = (g, m) => { const q = new THREE.InstancedMesh(g, m, 1); q.setMatrixAt(0, M); q.frustumCulled = false; q.name = 'fountain'; return q; }, stone = one(near, mat); stone.castShadow = stone.receiveShadow = true; crowd.add(stone, { far, lod: 12, area: 20, shade: far });
  const jet = new THREE.MeshStandardMaterial({ color: '#dfeaec', roughness: .06, transparent: true, opacity: .42, depthWrite: false }); jet.onBeforeCompile = (s) => { s.uniforms.uTime = shared.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normal*(.0032*sin(position.y*46.+uTime*21.)+.0022*sin(position.y*91.+uTime*37.)); transformed.x += .004*sin(uTime*5.+position.y*7.)*(1.6-position.y);'); }; crowd.add(one(water, jet), { far: thin, lod: 12, area: 20 });
  const p = [-1, 1].map((s) => { const [a, b] = fall(s).at(-1), v = new THREE.Vector3(a, 0, -b).applyMatrix4(M); return [v.x, v.z]; }); shared.uSpout.value.set(...p[0], ...p[1]);
}
