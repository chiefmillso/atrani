import * as THREE from 'three';
import { afloat } from './gozzi.js';
import { waveHeight, swell } from './water.js';
import { clamp } from './util.js';
let lods; // detailed near by, plain further off
const model = (mat) => { lods ||= [afloat(true), afloat(false)]; const l = new THREE.LOD(); lods.forEach((g, i) => { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; l.addLevel(m, i * 40); }); return l; };
export class Boat {
  constructor(mat, terrain) { this.T = terrain; this.mesh = model(mat); this.x = 40; this.z = 62; this.h = .9; this.v = 0; this.w = 0; this.throttle = 0; this.mesh.rotation.order = 'YXZ'; }
  update(dt, t, key, active) {
    const th = active ? (key('KeyW', 'ArrowUp') ? 1 : 0) - (key('KeyS', 'ArrowDown') ? .5 : 0) : 0, st = active ? (key('KeyA', 'ArrowLeft') ? 1 : 0) - (key('KeyD', 'ArrowRight') ? 1 : 0) : 0, fast = key('ShiftLeft', 'ShiftRight') ? 2.1 : 1;
    this.throttle += (th - this.throttle) * Math.min(1, dt * 1.6); this.v += (this.throttle * 5.2 * fast - this.v) * Math.min(1, dt * .55); this.w += (st * clamp(Math.abs(this.v) / 3 + .18, 0, 1) * .62 * (this.v < -.2 ? -1 : 1) - this.w) * Math.min(1, dt * 2.2); this.h += this.w * dt;
    const s = Math.sin(this.h), c = Math.cos(this.h), nx = this.x - s * this.v * dt, nz = this.z - c * this.v * dt; const ok = [-3.2, 0, 3.2].every((d) => this.T.height(nx - s * d, -(nz - c * d)) < -.55) && Math.hypot(nx, nz) < 2600; if (ok) { this.x = nx; this.z = nz; } else this.v *= -.25;
    const dep = -this.T.height(this.x, -this.z), W = (a, b) => waveHeight(this.x + a * c + b * s, this.z - a * s + b * c, t, dep), hB = W(0, -2.4), hS = W(0, 2.4), hP = W(-.9, 0), hR = W(.9, 0); const k = 1 - Math.exp(-dt * 5), m = this.mesh; m.position.set(this.x, m.position.y + ((hB + hS + hP + hR) / 4 + .1 + .16 * Math.min(1, Math.max(0, swell[0] * 4 + swell[5] - .34)) - m.position.y) * k, this.z); m.rotation.y = this.h; m.rotation.x += (Math.atan2(hB - hS, 4.8) + this.v * .012 - m.rotation.x) * k; m.rotation.z += (Math.atan2(hR - hP, 1.8) * .7 + this.w * this.v * .035 - m.rotation.z) * k;
  }
}
