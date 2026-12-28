/** Loose stones on the beach, real ones: seen only from near by, thickest round the boats and along the foot of the wall. */
import * as THREE from 'three';
import { K } from './materials.js';
import { hex, rng } from './util.js';
import { BERTHS } from './gozzi.js';
export function pebbles(T, mat, crowd, sand) {
  const r = rng(977), at = [], put = (x, y, s) => { if (!sand(x, y)) return; const h = T.height(x, y); if (h > .7 && h < 3.55) at.push([x, y, h, s]); };
  for (const [x, y, a, , l, , h] of BERTHS) if (h === undefined) for (let c = 0; c < 4; c++) { const u = (r() - .5) * l * 1.2, v = (r() < .5 ? -1 : 1) * (.55 + r() * .9), cx = x + Math.cos(a) * u - Math.sin(a) * v, cy = y + Math.sin(a) * u + Math.cos(a) * v, n = 8 + r() * 22; for (let i = 0; i < n; i++) { const d = r() * r() * .75, t = r() * 6.283; put(cx + Math.cos(t) * d, cy + Math.sin(t) * d, .018 + .045 * r() ** 3 + (r() < .06 ? .03 : 0)); } }
  for (let i = 0; i < 2600; i++) put(-33 + r() * 105, -100 + r() * 80, .016 + .06 * r() ** 4);
  const V = [0, 1, 2].map((k) => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + .16 * Math.sin(v.x * 2.7 + k * 2) * Math.cos(v.z * 2.3 + k) + .08 * Math.sin(v.y * 4 + v.x * 3 + k * 5); v.multiplyScalar(n); p.setXYZ(i, v.x, v.y, v.z); } const N = p.clone(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); N.setXYZ(i, v.x, v.y, v.z); } g.setAttribute('normal', N); g.deleteAttribute('uv'); for (const [n, w, c] of [['color', 3, 1], ['aKind', 1, K.PLAIN], ['aTop', 1, 99]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(p.count * w).fill(c), w)); return g; });
  const C = ['#8d8b86', '#7c7a77', '#a8a49a', '#c9c4b6', '#75624f', '#8b8579', '#805c4a', '#dcd8cc'].map((c) => new THREE.Color(...hex(c))), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  V.forEach((g, k) => { const L = at.filter((_, i) => i % 3 === k), m = new THREE.InstancedMesh(g, mat, L.length); L.forEach(([x, y, h, s], i) => { m.setMatrixAt(i, M.compose(new THREE.Vector3(x, h + s * .16, -y), Q.setFromEuler(E.set((r() - .5) * .5, r() * 6.283, (r() - .5) * .5)), new THREE.Vector3(s * (1 + r() * .5), s * (.5 + r() * .3), s))); m.setColorAt(i, C[Math.floor(r() * 1.0001 * 8) % 8]); }); m.receiveShadow = true; m.frustumCulled = false; crowd.add(m, { max: 16, area: 9, mirror: false }); });
}
