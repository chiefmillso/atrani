import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { waveHeight, swell } from './water.js';
import { clamp } from './util.js';
/** Sorrentine gozzo: lofted double-ended hull, wooden deck, inboard engine box. Bow points to -z. */
export function boatGeometry(hull = '#f2f1ec', band = '#1e4f7a') {
  const L = 6.4, N = 24, prof = [[0, -.42], [.45, -.3], [.8, -.02], [.95, .32], [1, .62]], P = [], C = [], quad = (a, b, c, d, col) => { for (const v of [a, b, c, a, c, d]) { P.push(...v); C.push(col.r, col.g, col.b); } };
  const c = (h) => new THREE.Color(h), at = (i, k, s) => { const u = i / N * 2 - 1, w = Math.pow(1 - Math.pow(Math.abs(u), 2.6), .62) * 1.08, sheer = .3 * u * u + (u < 0 ? .12 * u * u : 0); return [s * prof[k][0] * w, prof[k][1] + sheer * (k / 4) + (k < 2 ? .25 * u ** 6 : 0), u * L / 2]; };
  for (let i = 0; i < N; i++) { for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { const col = c(k === 3 ? band : k === 0 ? '#7d2f28' : hull), q = [at(i, k, s), at(i + 1, k, s), at(i + 1, k + 1, s), at(i, k + 1, s)]; s < 0 ? quad(...q, col) : quad(q[3], q[2], q[1], q[0], col); const inn = q.map((v) => [v[0] * .93, v[1] + .02, v[2] * .98]); s > 0 ? quad(...inn, c('#d8cdb6')) : quad(inn[3], inn[2], inn[1], inn[0], c('#d8cdb6')); }
    for (const s of [-1, 1]) { const a = at(i, 4, s), b = at(i + 1, 4, s), h = (v, k) => [v[0] * k, v[1] + .05, v[2]]; const q = [h(a, 1.04), h(b, 1.04), h(b, .86), h(a, .86)]; s < 0 ? quad(...q.reverse(), c('#8a5a30')) : quad(...q, c('#8a5a30')); }
    if (i < 8 || i > 20) quad(at(i, 4, -1), at(i + 1, 4, -1), at(i + 1, 4, 1), at(i, 4, 1), c('#a87442')); else { const f = (v, x) => [x * .8 * Math.abs(v[0]), .06, v[2]], a = at(i, 4, 1), b = at(i + 1, 4, 1); quad(f(a, -1), f(b, -1), f(b, 1), f(a, 1), c('#9c6f42')); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals();
  const box = (w, h, d, x, y, z, col) => { const b = new THREE.BoxGeometry(w, h, d).toNonIndexed(); b.translate(x, y, z); b.deleteAttribute('uv'); const k = c(col), n = b.attributes.position.count; b.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [k.r, k.g, k.b]).flat(), 3)); return b; };
  return mergeGeometries([g, box(.8, .5, 1, 0, .32, .3, '#ece6d8'), box(.86, .05, 1.06, 0, .59, .3, '#8a5a30'), box(1.7, .07, .4, 0, .48, 1.5, '#a87442'), box(1.7, .07, .36, 0, .48, -.75, '#a87442'), box(.07, .55, .07, 0, 1.05, -2.95, '#8a5a30'), box(.06, .06, 1, 0, .98, 2.7, '#8a5a30'), box(.12, .7, .3, 0, .6, 3.15, '#8a5a30')]);
}
export class Boat {
  constructor(mat, terrain) { this.T = terrain; this.mesh = new THREE.Mesh(boatGeometry(), mat); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.x = 40; this.z = 62; this.h = .9; this.v = 0; this.w = 0; this.throttle = 0; this.mesh.rotation.order = 'YXZ'; }
  update(dt, t, key, active) {
    const th = active ? (key('KeyW', 'ArrowUp') ? 1 : 0) - (key('KeyS', 'ArrowDown') ? .5 : 0) : 0, st = active ? (key('KeyA', 'ArrowLeft') ? 1 : 0) - (key('KeyD', 'ArrowRight') ? 1 : 0) : 0, fast = key('ShiftLeft', 'ShiftRight') ? 2.1 : 1;
    this.throttle += (th - this.throttle) * Math.min(1, dt * 1.6); this.v += (this.throttle * 5.2 * fast - this.v) * Math.min(1, dt * .55); this.w += (st * clamp(Math.abs(this.v) / 3 + .18, 0, 1) * .62 * (this.v < -.2 ? -1 : 1) - this.w) * Math.min(1, dt * 2.2); this.h += this.w * dt;
    const s = Math.sin(this.h), c = Math.cos(this.h), nx = this.x - s * this.v * dt, nz = this.z - c * this.v * dt; const ok = [-3.2, 0, 3.2].every((d) => this.T.height(nx - s * d, -(nz - c * d)) < -.55) && Math.hypot(nx, nz) < 2600; if (ok) { this.x = nx; this.z = nz; } else this.v *= -.25;
    const dep = -this.T.height(this.x, -this.z), W = (a, b) => waveHeight(this.x + a * c + b * s, this.z - a * s + b * c, t, dep), hB = W(0, -2.4), hS = W(0, 2.4), hP = W(-.9, 0), hR = W(.9, 0); const k = 1 - Math.exp(-dt * 5), m = this.mesh; m.position.set(this.x, m.position.y + ((hB + hS + hP + hR) / 4 + .1 + .16 * Math.min(1, Math.max(0, swell[0] * 4 + swell[5] - .34)) - m.position.y) * k, this.z); m.rotation.y = this.h; m.rotation.x += (Math.atan2(hB - hS, 4.8) + this.v * .012 - m.rotation.x) * k; m.rotation.z += (Math.atan2(hR - hP, 1.8) * .7 + this.w * this.v * .035 - m.rotation.z) * k;
  }
}
