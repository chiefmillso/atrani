/** The street lamps, each built once and set out as repeated units: a detailed one with see-through glass for close up, a plain one for further off. */
import * as THREE from 'three';
import { Soup, hex } from './util.js';
import { K } from './materials.js';
const IRON = hex('#393a39'), DARK = hex('#15191a'), BRASS = hex('#7a6238'), PANE = hex('#ffffff'), S = 1.18, CORNER = [0, 1, 2, 3].map((i) => i * Math.PI / 2 + Math.PI / 4);
export const CLUSTER = [[0, .38], [.62, -.12, 0], [.62, -.12, 2.0944], [.62, -.12, 4.1888]];
const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** A round or square bar along a path; r may change from end to end. */
export function tube(g, P, r, n = 6, c = IRON, r1 = r) {
  let u = null; const rings = P.map((p, i) => { const t = unit(sub(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)])); u = unit(cross(cross(t, u || (Math.abs(t[2]) > .9 ? [1, 0, 0] : [0, 0, 1])), t)); const v = cross(t, u), k = r + (r1 - r) * i / (P.length - 1); return Array.from({ length: n }, (_, j) => { const a = (j + .5) / n * 6.28319, m = u.map((q, e) => q * Math.cos(a) + v[e] * Math.sin(a)); return [p.map((q, e) => q + m[e] * k), m]; }); });
  for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < n; j++) { const [a, b, d, e] = [rings[i][j], rings[i][(j + 1) % n], rings[i + 1][(j + 1) % n], rings[i + 1][j]]; if (n > 4) g.quad(a[0], b[0], d[0], e[0], c, K.PLAIN, a[1], b[1], d[1], e[1]); else g.quad(a[0], b[0], d[0], e[0], c, K.PLAIN); }
}
export const bez = (a, b, c, d, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = 1 - t; return a.map((_, k) => s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k]); });
export const spiral = (x, z, r, a0, turns, n, way = 1) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = a0 + way * t * turns * 6.28319, q = r * (1 - .78 * t); return [x + Math.cos(a) * q, z + Math.sin(a) * q]; });
export const ball = (g, x, y, z, r, c = IRON, n = 10) => g.lathe(x, y, Array.from({ length: 7 }, (_, i) => { const a = (i / 6 - .5) * Math.PI; return [Math.cos(a) * r, z + Math.sin(a) * r]; }), n, c, K.PLAIN);
/** The lantern: four leaning panes in an iron frame, a hipped cap with a vent and a mushroom knob, and the burner inside. z: its foot. glass: where the panes go. */
function fineLantern(g, glass, x, y, z, s) {
  const at = (r, h, i) => [x + Math.cos(CORNER[i % 4]) * r * s, y + Math.sin(CORNER[i % 4]) * r * s, z + h * s], bar = (a, b, w) => tube(g, [a, b], w * s, 4), ring = (r, h, w) => { for (let i = 0; i < 4; i++) bar(at(r, h, i), at(r, h, i + 1), w); };
  g.lathe(x, y, [[0, z - .07 * s], [.022 * s, z - .06 * s], [.03 * s, z - .035 * s], [.018 * s, z - .015 * s], [.028 * s, z + .005 * s], [.012 * s, z + .03 * s], [0, z + .03 * s]], 12, IRON, K.PLAIN);
  for (let i = 0; i < 4; i++) { const c = Math.cos(CORNER[i]), d = Math.sin(CORNER[i]), P = (r, h) => [x + c * r * s, y + d * r * s, z + h * s]; tube(g, bez(P(.012, -.01), P(.15, -.045), P(.19, .03), P(.15, .1), 9), .008 * s, 5); tube(g, spiral(.075, .045, .032, -1.6, 1.1, 9).map(([r, h]) => P(r, h)), .0055 * s, 5); }
  ring(.15, .1, .012); ring(.268, .53, .012); ring(.262, .43, .006);
  for (let i = 0; i < 4; i++) {
    bar(at(.15, .1, i), at(.268, .53, i), .0105); const [a, b, c, d] = [at(.146, .105, i), at(.146, .105, i + 1), at(.263, .53, i + 1), at(.263, .53, i)]; glass.quad(a, b, c, d, PANE, K.PLAIN);
    const e = [at(.315, .528, i), at(.315, .528, i + 1), at(.185, .645, i + 1), at(.185, .645, i)]; g.quad(...e, IRON, K.PLAIN); g.quad(at(.315, .528, i + 1), at(.315, .528, i), at(.25, .53, i), at(.25, .53, i + 1), DARK, K.PLAIN); g.quad(at(.18, .635, i + 1), at(.18, .635, i), at(.25, .53, i), at(.25, .53, i + 1), hex('#8f8d84'), K.PLAIN); // cap, eaves, and the pale lining that throws the light down
    bar(at(.315, .53, i), at(.315, .53, i + 1), .009); bar(at(.315, .53, i), at(.185, .645, i), .007); { const p = at(.315, .53, i), q = at(.34, .565, i); tube(g, [p, q], .009 * s, 5, IRON, .002 * s); }
    g.quad(at(.17, .645, i), at(.17, .645, i + 1), at(.15, .7, i + 1), at(.15, .7, i), DARK, K.PLAIN); g.quad(at(.19, .7, i), at(.19, .7, i + 1), at(.05, .755, i + 1), at(.05, .755, i), IRON, K.PLAIN); g.quad(at(.19, .7, i + 1), at(.19, .7, i), at(.14, .7, i), at(.14, .7, i + 1), DARK, K.PLAIN); bar(at(.186, .647, i), at(.186, .647, i + 1), .007);
    bar(at(.2, .3, i), at(.02, .3, i), .0035);
  }
  g.lathe(x, y, [[.05, .75], [.036, .775], [.036, .795], [.075, .81], [.082, .832], [.07, .858], [.04, .876], [.014, .884], [.012, .9], [0, .908]].map(([r, h]) => [r * s, z + h * s]), 14, IRON, K.PLAIN);
  g.lathe(x, y, [[.09, .105], [.09, .112], [.045, .12], [.03, .17], [.034, .185], [.016, .19], [.016, .225], [.026, .232], [0, .234]].map(([r, h]) => [r * s, z + h * s]), 10, BRASS, K.PLAIN); // burner
  g.lathe(x, y, [[.014, .232], [.036, .262], [.042, .305], [.034, .35], [.016, .378], [0, .384]].map(([r, h]) => [r * s, z + h * s]), 10, PANE, K.LANTERN);
}
/** The scrolled arm: a deep swan neck from the shaft to the foot of the lantern, filled with two volutes and leaf ends. l: how far it reaches. */
function fineArm(g, x, y, z, a, l) {
  const c = Math.cos(a), s = Math.sin(a), k = l / .62, W = ([u, h]) => [x + c * u * k, y + s * u * k, z + h], put = (P, r, r1, n = 6) => tube(g, P.map(W), r, n, IRON, r1);
  put(bez([.05, .16], [.03, -.36], [.5, -.52], [.62, .02], 18), .017, .0145); put(bez([.05, .16], [.06, .27], [.17, .28], [.165, .2], 8), .012, .008); ball(g, ...W([.165, .19]), .024);
  put(spiral(.335, -.105, .105, 2.3, 1.55, 20, -1), .011, .006); put(spiral(.47, -.165, .062, .4, 1.4, 14), .009, .005); put(spiral(.2, -.02, .06, 3.9, 1.35, 14, -1), .009, .005); ball(g, ...W([.335, -.105]), .02); ball(g, ...W([.47, -.165]), .013); ball(g, ...W([.2, -.02]), .013);
  for (const P of [[[.25, .0], [.29, .06], [.37, .09], [.4, .05]], [[.42, -.05], [.5, .0], [.55, -.02], [.56, -.07]], [[.1, -.1], [.02, -.17], [.03, -.25], [.1, -.26]], [[.3, -.29], [.33, -.35], [.42, -.36], [.45, -.31]]]) { put(bez(...P, 6), .009, .003, 5); ball(g, ...W(P[3]), .012, IRON, 6); }
}
const oct = (g, P) => { for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < 8; j++) { const q = (r, h, j) => [Math.cos((j + .5) * Math.PI / 4) * r * 1.05, Math.sin((j + .5) * Math.PI / 4) * r * 1.05, h]; g.quad(q(...P[i], j), q(...P[i], j + 1), q(...P[i + 1], j + 1), q(...P[i + 1], j), IRON, K.PLAIN); } };
/** Cast-iron candelabrum, foot at 0, arms at h: eight-sided plinth, leafy vase, ringed shaft, three arms and a raised lantern in the middle. */
function finePost(g, glass, h) {
  oct(g, [[.25, 0], [.25, .15], [.235, .19], [.205, .23], [.19, .27], [.172, .3], [.16, .74], [.172, .76], [.21, .79], [.21, .825], [.175, .85], [.14, .9], [.13, .97], [.145, .985], [.145, 1.01], [.12, 1.03]]);
  for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4, c = Math.cos(a), s = Math.sin(a), at = (r, w, z) => [c * r - s * w, s * r + c * w, z]; tube(g, [at(.172, -.045, .34), at(.172, .045, .34), at(.162, .04, .7), at(.162, -.04, .7), at(.172, -.045, .34)], .006, 4); } // sunk panels on the plinth
  const V = [[.12, 1.03], [.105, 1.06], [.122, 1.1], [.146, 1.17], [.15, 1.23], [.135, 1.3], [.108, 1.37], [.094, 1.42], [.12, 1.435], [.126, 1.455], [.12, 1.475], [.094, 1.49]]; g.lathe(0, 0, V, 20, IRON, K.PLAIN);
  for (let j = 0; j < 12; j++) { const a = j * Math.PI / 6, c = Math.cos(a), s = Math.sin(a); tube(g, [[.112, 1.08], [.137, 1.13], [.156, 1.19], [.157, 1.24], [.143, 1.3], [.13, 1.33]].map(([r, z]) => [c * r, s * r, z]), .017, 5, IRON, .004); }
  const R = (z) => .092 - .026 * (z - 1.49) / (h - 2.4), T = h - .92; for (let j = 0; j < 16; j++) { const q = (j, z) => { const a = j * Math.PI / 8, r = R(z) * (j % 2 ? .92 : 1.02); return [Math.cos(a) * r, Math.sin(a) * r, z]; }; g.quad(q(j, 1.49), q(j + 1, 1.49), q(j + 1, T), q(j, T), IRON, K.PLAIN); } // shallow flutes
  for (const z of [1.98, 2.02, T - .42]) g.lathe(0, 0, [[R(z), z - .018], [R(z) + .017, z - .01], [R(z) + .017, z + .01], [R(z), z + .018]], 16, IRON, K.PLAIN);
  g.lathe(0, 0, [[.066, T], [.085, T + .02], [.128, T + .1], [.132, T + .125], [.1, T + .14], [.074, T + .16], [.07, T + .22], [.088, T + .24], [.088, T + .26], [.074, T + .28], [.082, T + .33], [.098, T + .42], [.09, T + .5], [.07, T + .56], [.07, h - .3], [.084, h - .28], [.084, h - .06], [.07, h - .04], [.06, h + .06], [.075, h + .08], [.05, h + .11], [.04, h + .24], [.05, h + .26], [.028, h + .29], [.024, h + .32]], 18, IRON, K.PLAIN);
  for (let i = 1; i < 4; i++) { const [l, , a] = CLUSTER[i]; fineArm(g, 0, 0, h - .22, a, l); fineLantern(g, glass, Math.cos(a) * l, Math.sin(a) * l, h - .14, S); } fineLantern(g, glass, 0, 0, h + .36, S * 1.04);
}
/** Lantern on a scrolled bracket, .75 m out from the wall behind it; its light is at 0. */
function fineWall(g, glass) {
  g.box(-.742, 0, -.72, -.1, .02, .1, 0, IRON, K.PLAIN); for (const z of [-.67, -.15]) ball(g, -.73, 0, z, .014, DARK, 6); tube(g, [[-.735, -.05, -.1], [-.735, -.03, -.05], [-.735, 0, -.03], [-.735, .03, -.05], [-.735, .05, -.1]], .01, 5); fineArm(g, -.78, 0, -.34, 0, .78); fineLantern(g, glass, 0, 0, -.32, 1);
}
// ---- the plain ones ----
function lantern(g, x, y, z, s) {
  const q = (r, h, i) => [x + Math.cos(CORNER[i % 4]) * r * s, y + Math.sin(CORNER[i % 4]) * r * s, z + h * s];
  for (let i = 0; i < 4; i++) { g.quad(q(.146, .1, i), q(.146, .1, i + 1), q(.263, .53, i + 1), q(.263, .53, i), PANE, K.LANTERN); g.quad(q(.315, .53, i), q(.315, .53, i + 1), q(.16, .67, i + 1), q(.16, .67, i), IRON, K.PLAIN); g.quad(q(.315, .53, i + 1), q(.315, .53, i), q(.2, .53, i), q(.2, .53, i + 1), IRON, K.PLAIN); tube(g, [q(.15, .09, i), q(.27, .54, i)], .013 * s, 4); }
  g.lathe(x, y, [[.02, -.06], [.15, .07], [.15, .11]].map(([r, h]) => [r * s, z + h * s]), 4, IRON, K.PLAIN); g.lathe(x, y, [[.16, .67], [.05, .755], [.036, .79], [.08, .83], [0, .9]].map(([r, h]) => [r * s, z + h * s]), 6, IRON, K.PLAIN);
}
function arm(g, x, y, z, a, l) { const c = Math.cos(a), s = Math.sin(a), k = l / .62, W = ([u, h]) => [x + c * u * k, y + s * u * k, z + h]; tube(g, bez([.05, .16], [.03, -.36], [.5, -.52], [.62, .02], 9).map(W), .017, 4); tube(g, spiral(.335, -.105, .105, 2.3, 1.2, 9, -1).map(W), .012, 4); }
function post(g, h) { g.lathe(0, 0, [[.25, 0], [.25, .15], [.18, .27], [.16, .74], [.21, .8], [.13, .95], [.105, 1.06], [.15, 1.2], [.094, 1.42], [.12, 1.455], [.092, 1.5], [.068, h - .92], [.13, h - .8], [.074, h - .74], [.095, h - .5], [.07, h - .3], [.07, h - .04], [.03, h + .32]], 8, IRON, K.PLAIN); for (let i = 1; i < 4; i++) { const [l, , a] = CLUSTER[i]; arm(g, 0, 0, h - .22, a, l); lantern(g, Math.cos(a) * l, Math.sin(a) * l, h - .14, S); } lantern(g, 0, 0, h + .36, S * 1.04); }
function wall(g) { g.box(-.742, 0, -.72, -.1, .02, .1, 0, IRON, K.PLAIN); arm(g, -.78, 0, -.34, 0, .78); lantern(g, 0, 0, -.32, 1); }

/** Old glass, a little milky: clear enough to see the burner and the sky behind it, lit through from inside after dark. */
export const glassMat = new THREE.MeshStandardMaterial({ color: '#dde5e4', roughness: .12, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide, emissive: '#ffb765', emissiveIntensity: 0 });
export function lightGlass(on) { glassMat.opacity = .3 + .24 * on; glassMat.emissiveIntensity = on * .8; }
export const geo = (f) => { const s = new Soup(), g = new Soup(); f(s, g); return [s, g].map((q) => { const d = q.d, n = q.nv, o = new THREE.BufferGeometry(); for (const [name, at, w] of [['position', 0, 3], ['normal', 3, 3], ['color', 6, 3], ['aKind', 9, 1], ['aTop', 10, 1]]) { const a = new Float32Array(n * w); for (let i = 0; i < n; i++) for (let k = 0; k < w; k++) a[i * w + k] = d[i * 11 + at + k]; o.setAttribute(name, new THREE.BufferAttribute(a, w)); } o.setIndex(new THREE.BufferAttribute(q.i.slice(0, q.ni), 1)); return o; }); };
export const NEAR = 22;
/** Adds every post and bracket to the crowd, which shows the detailed one within NEAR metres. */
export function streetLamps(lamps, mat, crowd) {
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  for (const [h, kinds] of [[4.1, [1]], [3.6, [3]], [0, [0]]]) {
    const list = lamps.filter((l) => kinds.includes(l[5])); if (!list.length) continue; const [near, panes] = geo((s, g) => (h ? finePost(s, g, h) : fineWall(s, g))), [far] = geo((s) => (h ? post(s, h) : wall(s)));
    const mesh = (g, m) => { const q = new THREE.InstancedMesh(g, m, list.length); list.forEach((l, i) => q.setMatrixAt(i, M.compose(new THREE.Vector3(l[0], l[2] - h, -l[1]), Q.setFromAxisAngle(Y, Math.atan2(l[4], l[3])), one))); q.frustumCulled = false; return q; };
    const iron = mesh(near, mat), glass = mesh(panes, glassMat); iron.castShadow = iron.receiveShadow = true; glass.renderOrder = 3; crowd.add(iron, { far, lod: NEAR, area: 9, shade: far, max: 420 }); crowd.add(glass, { area: 9, max: NEAR, mirror: false });
  }
}
