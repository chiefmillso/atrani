import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeMaterial } from './materials.js';
// Parked vehicles. Each model is one smooth shell, instanced; glass, lamps, seams, plates and wheel arches are drawn on it in the shader, so they stay sharp and cost no triangles.
// Model space: x forward, y up, z to the right. aS = (station along the body, row round it, spare), or a negative first value for separate parts:
// -1 dark liner, -2 wheel (radius, angle), -3 painted part, -4 part in its own colour (roughness, metalness)
const mono = (v) => { const n = v.length, d = v.slice(1).map((q, i) => q - v[i]), m = v.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]))); return (s) => { const i = Math.min(n - 2, Math.max(0, Math.floor(s))), t = s - i, a = t * t, b = a * t; return v[i] * (2 * b - 3 * a + 1) + m[i] * (b - 2 * a + t) + v[i + 1] * (3 * a - 2 * b) + m[i + 1] * (b - a); }; };
/** Mesh over a grid of points, faced outwards. */
function skin(rows, sOf) {
  const m = rows[0].length, P = [], S = [], I = []; rows.forEach((r, i) => r.forEach((p, j) => { P.push(...p.slice(0, 3)); S.push(...sOf(i, j)); })); for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j; I.push(a, a + 1, a + m + 1, a, a + m + 1, a + m); }
  let v = 0; const at = (i) => P.slice(i * 3, i * 3 + 3), c = [0, .5, 0]; for (let k = 0; k < I.length; k += 3) { const [a, b, d] = [at(I[k]), at(I[k + 1]), at(I[k + 2])].map((q) => q.map((w, i) => w - c[i])); v += a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0]); } if (v < 0) for (let k = 0; k < I.length; k += 3) [I[k], I[k + 1]] = [I[k + 1], I[k]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3)); g.setIndex(I); g.computeVertexNormals(); return paint(g.toNonIndexed(), '#ffffff');
}
const paint = (g, c, s) => { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const n = g.attributes.position.count, C = new THREE.Color(c); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [C.r, C.g, C.b][i % 3]), 3)); if (s) g.setAttribute('aS', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => s[i % 3]), 3)); return g; };
const own = (g, c, rough = .6, metal = 0) => paint(g, c, [-4, rough, metal]), coat = (g) => paint(g, '#ffffff', [-3, 0, 0]);
const box = (w, h, d, x, y, z, r = .02) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z);
const rod = (a, b, r, n = 6) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return g.translate(...A.add(B).multiplyScalar(.5).toArray()); };
const ball = (rx, ry, rz, x, y, z, a = 12, b = 8) => new THREE.SphereGeometry(1, a, b).scale(rx, ry, rz).translate(x, y, z);
/** Tyre and rim turned about the axle; the rim pattern is drawn in the shader from radius and angle. */
function wheel(x, y, z, R, w, n = 18, one = 0) {
  const pr = [[0, .3], [R * .3, .36], [R * .64, .3], [R * .68, .47], [R * .8, .5], [R * .96, .44], [R, .25], [R, -.25], [R * .96, -.44], [R * .8, -.5], [R * .68, -.47], [R * .64, -.3], [R * .3, -.36], [0, -.3]].slice(0, one ? 8 : 14).map(([q, u]) => [q, one ? u * one : u]), P = [], S = [], I = [], m = pr.length;
  for (let j = 0; j <= n; j++) for (const [r, u] of pr) { const t = j / n * Math.PI * 2; P.push(x + Math.cos(t) * r, y + Math.sin(t) * r, z + u * w); S.push(-2, r / R, t); } for (let j = 0; j < n; j++) for (let i = 0; i < m - 1; i++) { const a = j * m + i; I.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); } if (one < 0) I.reverse();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3)); g.setIndex(I); g.computeVertexNormals(); return paint(g.toNonIndexed(), '#ffffff');
}
/** Keys along the car: 0 tail, 1 foot of the rear window, 2 rear edge of the roof, 3 middle pillar, 4 head of the windscreen, 5 its foot, 6 front of the bonnet, 7 nose. */
const CARS = {
  panda: { x: [-1.8, -1.77, -1.52, -.3, .5, 1.12, 1.66, 1.82], h: [.66, 1.02, 1.47, 1.53, 1.47, 1.0, .86, .66], belt: [.9, .98, .98, .95, .93, .92, .84, .62], w: .81, roof: .64, R: .29, ax: [-1.17, 1.17], tris: 0 },
  hatch: { x: [-1.98, -1.93, -1.45, -.3, .42, 1.18, 1.84, 2.02], h: [.66, 1.0, 1.4, 1.47, 1.41, .97, .8, .62], belt: [.88, .97, .96, .92, .9, .89, .79, .59], w: .86, roof: .62, R: .31, ax: [-1.26, 1.27] },
  estate: { x: [-2.12, -2.07, -1.8, -.35, .4, 1.15, 1.92, 2.12], h: [.7, 1.04, 1.48, 1.55, 1.49, 1.03, .88, .66], belt: [.93, 1.01, 1.0, .97, .95, .95, .87, .63], w: .88, roof: .66, R: .33, ax: [-1.33, 1.33] },
  nuova: { x: [-1.48, -1.36, -.86, -.15, .3, .7, 1.26, 1.46], h: [.56, .88, 1.24, 1.32, 1.26, .86, .72, .52], belt: [.74, .82, .82, .8, .79, .79, .69, .49], w: .66, roof: .5, R: .25, ax: [-.92, .92] },
};
function carShell(M) {
  const X = mono(M.x), H = mono(M.h), Bt = mono(M.belt), W = mono([.86, .95, .985, 1, 1, .985, .93, .8].map((k) => k * M.w)), Rf = mono([.7, .8, M.roof / M.w * .97, M.roof / M.w, M.roof / M.w * .98, .86, .8, .64].map((k) => k * M.w)), Lo = mono([.27, .22, .19, .18, .18, .19, .22, .26]);
  const st = []; for (let i = 0; i < 7; i++) for (const t of i === 3 || i === 2 ? [0, .5] : [0, .25, .5, .75]) st.push(i + t); st.push(6.9, 7);
  const ring = (s, k = 1) => { const x = X(s), h = H(s), b = Math.min(Bt(s), h - .025), w = W(s), r = Rf(s), lo = Lo(s), q = [[w * .86, lo], [w * .965, lo + .07], [w, lo + (b - lo) * .5], [w * .985, lo + (b - lo) * .84], [w * .95, b], [r + (w * .95 - r) * .5 + .012, b + (h - b) * .5], [r, h - Math.min(.05, (h - b) * .4)], [r * .84, h - .008], [r * .45, h + .012], [0, h + .018]]; return [...q.map((p) => [x, p[1], p[0] * k]), ...q.slice(0, -1).reverse().map((p) => [x, p[1], -p[0] * k])]; };
  const T = [0, 1, 2, 2.6, 3, 3.5, 4, 4.4, 5, 6], ts = [...T, ...T.slice(0, -1).reverse()], rows = [ring(0, 0), ring(0, .6), ...st.map((s) => ring(s)), ring(7, .6), ring(7, 0)], ss = [0, 0, ...st, 7, 7];
  return skin(rows, (i, j) => [ss[i], ts[j], 0]);
}
function car(M, old) {
  const parts = [carShell(M), paint(box(M.x[7] - M.x[0] - .3, .5, M.w * 1.42, (M.x[7] + M.x[0]) / 2, .44, 0), '#060607', [-1, 0, 0])], [a, b] = M.ax;
  for (const s of [-1, 1]) { for (const x of [a, b]) parts.push(wheel(x, M.R, s * (M.w - .1), M.R, .19, 16, s)); const mx = M.x[5] - .16, my = M.belt[4] + .1; parts.push(old ? own(ball(.02, .06, .07, mx, my, s * (M.w + .05), 8, 6), '#c9ccce', .15, .9) : coat(ball(.05, .058, .09, mx, my, s * (M.w + .07), 10, 7)), own(rod([mx, my - .05, s * M.w * .95], [mx, my - .02, s * (M.w + .04)], .014, 5), '#17181a')); }
  if (old) { for (const e of [0, 7]) parts.push(own(box(.05, .07, M.w * 1.72, M.x[e] + (e ? .03 : -.03), .4, 0, .03), '#c9ccce', .18, .9)); for (const s of [-1, 1]) parts.push(own(ball(.05, .085, .085, M.x[7] - .1, .63, s * M.w * .68), '#dfe6e8', .12, .1)); }
  else { parts.push(own(rod([M.x[2] + .15, M.h[2] + .02, 0], [M.x[2] - .12, M.h[2] + .24, 0], .006, 4), '#17181a')); for (const s of [-1, 1]) parts.push(own(rod([M.x[5] - .05, M.h[5] + .02, s * .1], [M.x[5] - .13, M.h[5] + .08, s * .1 + .42], .009, 4), '#101112')); }
  return mergeGeometries(parts);
}
/** The same keys with smooth curves between them. */
const ease = (L, k = 3) => { const f = L[0].map((_, i) => mono(L.map((q) => q[i]))); return Array.from({ length: (L.length - 1) * k + 1 }, (_, i) => f.map((g) => g(i / k))); };
/** Tube of elliptical rings: [x, y, half height, half width]. */
const loft = (L, n = 14) => skin(ease(L).map(([x, y, ry, rz]) => Array.from({ length: n + 1 }, (_, j) => { const t = j / n * Math.PI * 2; return [x, y + Math.sin(t) * ry, Math.cos(t) * rz]; })), () => [-3, 0, 0]);
/** Panel rising in y: [x, y, half thickness, half width]. */
const shield = (L, n = 14) => skin(ease(L, 2).map(([x, y, rx, rz]) => Array.from({ length: n + 1 }, (_, j) => { const t = j / n * Math.PI * 2, b = Math.cos(t); return [x + Math.sin(t) * rx - b * b * .035, y, b * rz]; })), () => [-3, 0, 0]);
const tint = (g, c, r, m) => own(g, c, r, m), CH = '#c4c8ca', BK = '#121314';
const FRONT = new Set([1, 7, 8, 9, 10, 11, 12, ...Array.from({ length: 10 }, (_, i) => 13 + i)]); // what turns with the handlebars
const vespa = () => mergeGeometries(vespaParts());
function vespaParts() {
  const R = .215; return [wheel(-.6, R, 0, R, .1, 16), wheel(.62, R, 0, R, .1, 16),
    loft([[-.96, .5, .01, .01], [-.94, .5, .12, .08], [-.85, .47, .2, .15], [-.68, .45, .25, .19], [-.5, .45, .25, .2], [-.34, .47, .22, .17], [-.2, .5, .18, .12], [-.12, .47, .02, .08]]), coat(box(.62, .05, .3, .08, .27, 0)), tint(box(.4, .02, .22, .08, .302, 0), '#26282a', .9), tint(box(.1, .3, .12, -.2, .36, 0), BK),
    shield([[.3, .26, .03, .06], [.33, .3, .03, .2], [.37, .5, .028, .215], [.41, .7, .026, .2], [.44, .86, .028, .15], [.455, .94, .03, .07]]), coat(ball(.23, .15, .085, .63, .34, 0, 14, 8)), tint(rod([.62, R, .07], [.47, .9, .045], .02), CH, .3, .8), coat(rod([.52, .5, 0], [.45, .98, 0], .04, 8)),
    coat(ball(.1, .075, .12, .44, 1.0, 0)), tint(ball(.035, .062, .062, .525, 1.0, 0), '#e3eaec', .1, .1), tint(rod([.42, 1.02, -.33], [.42, 1.02, .33], .014), CH, .25, .9), ...[-1, 1].flatMap((s) => [tint(rod([.42, 1.02, s * .23], [.41, 1.02, s * .35], .02, 8), BK, .85), tint(rod([.42, 1.03, s * .2], [.4, 1.2, s * .28], .006, 4), CH, .3, .9), tint(ball(.012, .05, .05, .4, 1.22, s * .29, 10, 6), '#30363a', .08, .5), tint(rod([.46, 1.0, s * .15], [.45, .99, s * .33], .005, 4), CH, .3, .9)]),
    tint(ball(.36, .06, .13, -.42, .745, 0, 14, 8), '#1a1614', .55), tint(ball(.2, .05, .115, -.17, .74, 0), '#1a1614', .55), tint(box(.03, .08, .1, -.945, .6, 0), '#a01414', .25), tint(box(.012, .15, .15, -.965, .42, 0, .004), '#dcdcd6', .5), tint(rod([-.55, .2, .12], [-.95, .24, .13], .035, 8), CH, .35, .8), tint(rod([-.05, .26, .1], [-.12, 0, .2], .012), BK)];
}
function maxi() {
  const R = .27; return mergeGeometries([wheel(-.66, R, 0, R, .12, 16), wheel(.68, R, 0, R, .1, 16),
    loft([[-1.0, .72, .01, .01], [-.97, .71, .05, .06], [-.8, .66, .1, .13], [-.55, .6, .15, .16], [-.3, .55, .18, .15], [-.16, .48, .16, .1], [-.1, .44, .02, .06]]), tint(box(.5, .2, .16, -.45, .36, 0, .05), BK), coat(box(.46, .1, .28, .1, .3, 0, .04)), tint(box(.36, .02, .24, .1, .355, 0), '#202224', .9),
    shield([[.32, .28, .05, .08], [.35, .4, .06, .17], [.39, .6, .07, .2], [.43, .8, .07, .18], [.46, .94, .06, .13], [.47, 1.02, .03, .06]]), tint(ball(.05, .05, .1, .52, .78, 0), '#dfe7ea', .1, .1), tint(ball(.22, .1, .07, .69, .47, 0, 12, 7), BK, .5), tint(rod([.68, R, .07], [.5, .86, .05], .024), CH, .35, .8), tint(rod([.68, R, -.07], [.5, .86, -.05], .024), CH, .35, .8),
    tint(ball(.08, .05, .16, .43, 1.06, 0), BK, .5), tint(rod([.4, 1.07, -.36], [.4, 1.07, .36], .014), BK), ...[-1, 1].flatMap((s) => [tint(rod([.4, 1.07, s * .25], [.39, 1.07, s * .38], .02, 8), BK, .9), tint(rod([.42, 1.08, s * .2], [.4, 1.24, s * .3], .007, 4), BK), tint(box(.03, .075, .12, .4, 1.26, s * .32), BK, .3)]),
    tint(ball(.4, .055, .14, -.45, .82, 0, 14, 8), '#141415', .6), tint(ball(.22, .05, .12, -.12, .76, 0), '#141415', .6), coat(box(.34, .28, .36, -.98, 1.0, 0, .07)), tint(box(.345, .02, .365, -.98, .99, 0, .005), BK), tint(box(.02, .07, .24, -1.155, .95, 0), '#9b1414', .25), tint(box(.03, .06, .2, -1.0, .74, 0), '#a01414', .25), tint(box(.012, .15, .15, -1.0, .52, 0, .004), '#dcdcd6', .5), tint(rod([-.5, .3, .15], [-1.0, .4, .16], .045, 8), '#5d6062', .4, .7), tint(rod([-.1, .28, .1], [-.16, 0, .22], .013), BK)]);
}
/** Three-wheeled van, the delivery vehicle of the narrow lanes. */
function ape() {
  const R = .22, GL = ['#0c1113', .06, 0]; return mergeGeometries([wheel(1.08, R, 0, R, .12, 14), wheel(-.85, R, .5, R, .14, 14), wheel(-.85, R, -.5, R, .14, 14),
    coat(box(.95, .72, 1.12, .72, .66, 0, .13)), coat(box(.78, .66, 1.04, .66, 1.24, 0, .11)), coat(ball(.2, .16, .1, 1.12, .36, 0)), own(box(.03, .42, .84, 1.045, 1.24, 0, .012), ...GL), ...[-1, 1].flatMap((s) => [own(box(.46, .38, .03, .66, 1.25, s * .51, .012), ...GL), own(box(.012, .66, .012, .36, .68, s * .558, .003), BK), own(ball(.03, .065, .065, 1.19, .7, s * .36), '#e3eaec', .1, .1), own(box(.03, .11, .07, 1.0, 1.12, s * .68), BK), own(rod([.98, 1.05, s * .52], [1.0, 1.1, s * .66], .008, 4), BK)]),
    own(box(1.6, .06, 1.24, -.6, .52, 0), '#3a3d3f', .7), own(box(1.3, .2, .5, -.6, .4, 0), BK), ...[-1, 1].map((s) => coat(box(1.56, .3, .035, -.6, .7, s * .61, .01))), coat(box(.035, .3, 1.24, -1.38, .7, 0, .01)), coat(box(.035, .5, 1.2, .16, .8, 0, .01)), own(box(.012, .13, .3, -1.405, .5, 0, .004), '#dcdcd6', .5), ...[-1, 1].map((s) => own(box(.02, .1, .12, -1.405, .52, s * .45), '#a01414', .25)),
    ...[[-1.0, -.3, '#c98d3a'], [-1.0, .25, '#7d8f3c'], [-.45, 0, '#c98d3a']].flatMap(([x, z, c]) => [own(box(.46, .26, .38, x, .69, z, .01), '#8a6a44', .9), own(box(.4, .05, .32, x, .82, z, .02), c, .8)]), own(ball(.09, .1, .1, 1.0, .99, .3), BK)]);
}
const MODELS = { ...Object.fromEntries(Object.entries(CARS).map(([k, M]) => [k, { make: () => car(M, k === 'nuova'), M, half: [(M.x[7] - M.x[0]) / 2, M.w], top: 1.4 }])), vespa: { make: vespa, half: [.9, .3], top: 1 }, maxi: { make: maxi, half: [1, .32], top: 1 }, ape: { make: ape, half: [1.35, .62], top: 1.4 } };
const FLEET = ['#dcdcd8', '#c9cbcc', '#a3a8ad', '#24272b', '#83201d', '#e4e4e0', '#4c6a88', '#5a6166', '#e9e6dc', '#1a1c20', '#8f9a86', '#2e4157'], OLD = ['#d9c79a', '#9fb8b0', '#a82a22', '#e6e0cf', '#7d97ac'], SCOOT = ['#e4e0d2', '#8e211c', '#9fbfae', '#2b2d31', '#5d7f99', '#c9cbcc', '#d9a441'];
/** Keeps a list of what is parked where; heading `a` and slope as on the map. */
export function newFleet(W, col) {
  W.fleet = Object.fromEntries(Object.keys(MODELS).map((k) => [k, []])); const pick = (L, h) => L[Math.floor(h * 997) % L.length], put = (k, x, y, z, a, sl, c, lean = 0) => { W.fleet[k].push([x, y, z, a, sl, c, lean]); const [l, w] = MODELS[k].half; col.box(x, y, z, z + MODELS[k].top, l * 2, w * 2, a, [.5, .5, .5], 0); };
  let n = 0; return { car: (x, y, z, a, sl, h, lane) => { const k = lane && ++n % 6 === 3 ? 'ape' : h < .3 ? 'panda' : h < .62 ? 'hatch' : h < .84 ? 'estate' : 'nuova'; put(k, x, y, z, a, sl, k === 'nuova' ? pick(OLD, h) : k === 'ape' ? pick(['#5d8f86', '#d9d6c9', '#3f6a8c'], h) : pick(FLEET, h)); }, scooter: (x, y, z, a, h) => put(h < .55 ? 'vespa' : 'maxi', x, y, z, a, 0, pick(SCOOT, h), .09) };
}
const GLSL = /* glsl */`
float ln(float d,float w){ float f=fwidth(d); return 1.-smoothstep(w-f*.5,w+f,abs(d)); }
float bx(vec2 p,vec2 c,vec2 h,float r){ vec2 q=abs(p-c)-h+r; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r, f=max(fwidth(d),.0005); return 1.-smoothstep(-f*.5,f*.5,d); }`;
const BODY = /* glsl */`
float vR=.5, vM=0.; { float s=vS.x, t=vS.y; vec3 p=vLp; float az=abs(p.z); vec3 paintC=diffuseColor.rgb;
if (s<-3.5) { vR=vS.y; vM=vS.z; }
else if (s<-2.5) { vR=.24; vM=.06; }
else if (s<-1.5) { float r=vS.y, a=vS.z, f=max(fwidth(r),.004); vec3 al=vec3(.50,.52,.54); float sp=abs(fract(a*.7957747+.5)-.5)/.7957747*r, spoke=1.-smoothstep(.09,.09+f*2.,sp-.05*(1.-r)); float rim=smoothstep(.66,.66-f,r), hub=smoothstep(.2,.2-f,r), lip=smoothstep(.56,.56+f,r)*rim; float m=max(max(spoke,hub),lip)*rim; diffuseColor.rgb=mix(vec3(.022),mix(vec3(.03),al,m),rim); vR=mix(.85,mix(.7,.32,m),rim); vM=m*rim*.7; diffuseColor.rgb*=1.-.25*rim*step(.12,r)*step(r,.15); }
else if (s<-.5) { diffuseColor.rgb=vec3(.008); vR=1.; }
else {
  vec2 wr=vec2(length(p.xy-vec2(uAx.x,uAx.z)), length(p.xy-vec2(uAx.y,uAx.z))); float wd=min(wr.x,wr.y)-uAx.z*1.17; if (wd<0.&&az>uDim.y*.5) discard;
  vR=.2; vM=.12; float old=uDim.w, nose=uDim.x, tail=uDim.z; diffuseColor.rgb*=mix(1.,.72,smoothstep(.55,.2,p.y)*.6); // road dust low on the doors
  // plastic sills and bumpers, a dark lip round the arches
  float clad=(1.-old)*max(1.-smoothstep(uLo,uLo+.006,p.y), 1.-smoothstep(.028,.032,wd)*1.); clad=max(clad, (1.-smoothstep(.245,.25,p.y))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.030,.031,.033),clad); vR=mix(vR,.75,clad); vM*=1.-clad;
  // seams: doors, bonnet, tailgate
  float side=step(az,99.)*smoothstep(1.05,1.1,t)*step(t,3.0), xB=uDoor.x, xF=uDoor.y, xR=uDoor.z; float seam=side*max(max(ln(p.x-xB,.004),ln(p.x-xF-.12*(p.y-.6),.004)), (1.-old)*ln(p.x-xR+.25*max(0.,.62-p.y),.004)*step(.1,wd));
  seam=max(seam, step(5.05,s)*step(s,6.6)*ln(t-4.35,.02)*step(3.5,t)); seam=max(seam, ln(s-6.62,.03)*step(4.2,t)); seam=max(seam, step(s,1.1)*ln(az-uDim.y*.8,.004)*step(.5,p.y)); diffuseColor.rgb*=1.-.8*seam;
  // handles
  float hd=side*max(bx(p.xy,vec2(xB+.13,uDoor.w),vec2(.075,.014),.012), (1.-old)*bx(p.xy,vec2(xR+.13,uDoor.w),vec2(.075,.014),.012)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.04),hd*.85);
  // glass
  float fs=fwidth(s), ft=fwidth(t); float sg=smoothstep(3.1,3.1+ft,t)*(1.-smoothstep(3.86,3.86+ft,t))*smoothstep(1.62,1.62+fs,s)*(1.-smoothstep(4.72,4.72+fs,s));
  float pill=max(ln(p.x-xB,.028), (1.-old)*ln(p.x-xR,.026)); float ws=smoothstep(4.07,4.07+fs,s)*(1.-smoothstep(4.95,4.95+fs,s))*smoothstep(4.12,4.12+ft,t), rw=smoothstep(1.12,1.12+fs,s)*(1.-smoothstep(1.86,1.86+fs,s))*smoothstep(4.2,4.2+ft,t);
  float gl=max(max(sg,ws),rw); vec3 gc=vec3(.012,.016,.018)+vec3(.02,.028,.028)*smoothstep(uDoor.w,uDoor.w+.6,p.y); // seats showing dimly behind the glass
  gc+=vec3(.03,.028,.026)*sg*(bx(p.xy,vec2(xB+.12,uDoor.w+.16),vec2(.09,.2),.06)+bx(p.xy,vec2(xB+.1,uDoor.w+.41),vec2(.06,.055),.04)); gc=mix(gc,vec3(.02),pill*sg); diffuseColor.rgb=mix(diffuseColor.rgb,gc,gl); vR=mix(vR,mix(.05,.5,pill*sg),gl); vM*=1.-gl;
  float rub=(smoothstep(3.02,3.05,t)*(1.-smoothstep(3.94,3.97,t))*smoothstep(1.5,1.55,s)*(1.-smoothstep(4.82,4.86,s)))*(1.-sg); diffuseColor.rgb=mix(diffuseColor.rgb,old>.5?vec3(.16):vec3(.02),rub); 
  // face and tail
  float fr=smoothstep(nose-.34,nose-.32,p.x), bk=1.-smoothstep(tail+.2,tail+.22,p.x); vec2 q=vec2(az,p.y); float hy=uDoor.w-.24;
  if (old<.5) { float L=fr*bx(q,vec2(uDim.y*.74,hy),vec2(.17,.075),.05); vec3 lc=vec3(.62,.66,.68)*(.55+.45*smoothstep(.02,.05,abs(length((q-vec2(uDim.y*.74,hy))*vec2(1.,1.1))-.055)))*(.8+.2*sin(p.z*160.)); diffuseColor.rgb=mix(diffuseColor.rgb,lc,L); vR=mix(vR,.08,L); vM=mix(vM,.35,L);
    float gr=fr*max(bx(vec2(p.z,p.y),vec2(0.,hy-.02),vec2(uDim.y*.42,.035),.02), bx(vec2(p.z,p.y),vec2(0.,.33),vec2(uDim.y*.55,.055),.03)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018)+.03*step(.5,fract(p.y*55.)),gr); vR=mix(vR,.6,gr); float bd=fr*bx(vec2(p.z,p.y),vec2(0.,hy+.0),vec2(.045,.045),.045); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55),bd); vM=mix(vM,.8,bd);
    float R=bk*bx(q,vec2(uDim.y*.84,uDoor.w-.08),vec2(.12,.13),.04); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.42,.012,.012),vec3(.55,.5,.46),step(abs(p.y-uDoor.w+.12),.022)),R); vR=mix(vR,.1,R); }
  else { float R=bk*bx(q,vec2(uDim.y*.72,.6),vec2(.035,.07),.03); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.012,.012),R); float vent=bk*bx(vec2(p.z,p.y),vec2(0.,.74),vec2(.2,.05),.02)*step(.5,fract(p.y*40.)); diffuseColor.rgb*=1.-.8*vent; }
  float py=fr>.5?.42:(old>.5?.52:.5); vec2 pq=vec2(p.z*(fr>.5?-1.:1.),p.y); float pl=max(fr*step(5.,s),bk*step(s,.6))*bx(pq,vec2(0.,py),vec2(.26,.056),.01); if (pl>.01) { vec2 g=vec2((pq.x+.2)/.4*7.,(p.y-py)/.036); float ch=step(0.,g.x)*step(g.x,7.)*step(abs(g.y),1.)*step(.16,fract(g.x))*step(fract(g.x),.84); float h=fract(sin(floor(g.x)*12.98+vSeedC*78.2+floor((g.y+1.)*2.5)*37.7+floor(fract(g.x)*3.4)*9.1)*43758.5); ch*=step(.42,h)*(abs(floor(g.x)-2.)<.1?1.:1.); vec3 pc=mix(vec3(.72,.72,.69),vec3(.03),ch); pc=abs(pq.x)>.225?vec3(.02,.08,.35):pc; diffuseColor.rgb=mix(diffuseColor.rgb,pc,pl); vR=mix(vR,.45,pl); vM*=1.-pl; }
} }`;
/** The Vespa one rides, in two pieces so that the handlebars turn. */
export function rideParts(colour) {
  const P = vespaParts(), P2 = [own(rod([.405, 1.055, 0], [.375, 1.075, 0], .062, 20), '#c4c8ca', .25, .9), own(rod([.4, 1.06, 0], [.372, 1.0775, 0], .052, 20), '#ece7d6', .35), own(rod([.3725, 1.079, -.03], [.3725, 1.082, .02], .004, 4), '#a01414', .5)], make = (parts) => { const [m] = fleetMeshes({ fleet: { vespa: [[0, 0, 0, 0, 0, colour, 0]] } }, mergeGeometries(parts)); return m; };
  return { body: make(P.filter((_, i) => !FRONT.has(i))), front: make([...P.filter((_, i) => FRONT.has(i)), ...P2]) };
}
export function fleetMeshes(W, shape) {
  const out = [], M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  for (const [k, L] of Object.entries(W.fleet)) { if (!L.length) continue; const { make, M } = MODELS[k], g = shape || make(), mat = makeMaterial({ roughness: .4 }, { lamps: 4, surface: false }), base = mat.onBeforeCompile;
    const U = { uAx: { value: new THREE.Vector3(M?.ax[0] ?? 9, M?.ax[1] ?? 9, M?.R ?? .1) }, uDim: { value: new THREE.Vector4(M?.x[7] ?? 1, M?.w ?? 1, M?.x[0] ?? -1, k === 'nuova' ? 1 : 0) }, uDoor: { value: M ? new THREE.Vector4(k === 'nuova' ? M.x[3] - .2 : M.x[3] + .06, M.x[5] - .12, M.x[2] + .42, M.belt[3] - .1) : new THREE.Vector4() }, uLo: { value: k === 'panda' ? .42 : k === 'estate' ? .4 : .3 } };
    mat.onBeforeCompile = (s) => { base(s); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aS; varying vec3 vS, vLp; flat varying float vSeedC;').replace('#include <color_vertex>', '#include <color_vertex>\nif (aS.x<-3.5) vColor.rgb=color.rgb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=aS; vLp=position; vSeedC=fract(instanceMatrix[3].x*.731+instanceMatrix[3].z*.317);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vS, vLp; flat varying float vSeedC; uniform vec3 uAx; uniform vec4 uDim, uDoor; uniform float uLo;' + GLSL).replace('#include <color_fragment>', '#include <color_fragment>\n' + BODY + '\n').replace('float sRough = roughness, sBump = 0.;', 'float sRough = vR, sBump = 0.;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vM;'); }; mat.customProgramCacheKey = () => 'fleet';
    const m = new THREE.InstancedMesh(g, mat, L.length); L.forEach((l, i) => { M4.compose(new THREE.Vector3(l[0], l[2], -l[1]), Q.setFromEuler(E.set(l[6], l[3], Math.atan(l[4] || 0), 'YZX')), one); m.setMatrixAt(i, M4); m.setColorAt(i, new THREE.Color(l[5])); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = k; out.push(m); }
  return out;
}
