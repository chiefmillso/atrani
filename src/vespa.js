import * as THREE from 'three';
import { clamp } from './util.js';
import { rideParts } from './vehicles.js';
import { shared } from './materials.js';
const BASE = .61, STEEP = .42, ROADS = new Set(['primary', 'residential', 'tertiary', 'service']);
/** A Vespa to ride: up and down the coast road, down the ramp to the piazza and on up Via dei Dogi. Kept to ground that wheels can follow, so stairs and drops stop it. */
export class Vespa {
  constructor(W, walker) {
    this.w = Object.assign(Object.create(walker), { p: new THREE.Vector3(), vel: new THREE.Vector3(), ray: new THREE.Ray(), air: false, vy: 0, bob: 0 }); this.p = this.w.p; this.roads = W.streets.filter((s) => ROADS.has(s.k) && s.w >= 4); this.v = this.h = this.steer = this.lean = this.pitch = this.gas = 0; this.dir = new THREE.Vector3(); this.o = new THREE.Vector3();
    const { body, front } = rideParts('#a9c7b8'); this.mesh = new THREE.Group(); this.mesh.rotation.order = 'YXZ'; this.fork = new THREE.Group(); this.fork.position.set(.47, .9, 0); front.position.set(-.47, -.9, 0); this.fork.add(front); this.mesh.add(body, this.fork); this.rake = new THREE.Vector3(-.15, .685, 0).normalize(); this.park(-62, -100, -1.2);
  }
  /** The nearest point of a road that wheels can use, on the right hand side of the coast road. yaw: which way one would like to face. */
  nearest(x, y, yaw) {
    let b = null; for (const s of this.roads) for (let i = 1; i < s.p.length; i++) { const [A, B] = [s.p[i - 1], s.p[i]], dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy; if (L < .04) continue; const k = clamp(((x - A[0]) * dx + (y - A[1]) * dy) / L, 0, 1), X = A[0] + dx * k, Y = A[1] + dy * k, d = Math.hypot(X - x, Y - y); if (!b || d < b.d) b = { d, x: X, y: Y, z: A[2] + (B[2] - A[2]) * k, h: Math.atan2(-dx, dy), big: s.k === 'primary' }; }
    if (Math.cos(b.h - yaw) < 0) b.h += Math.PI; if (b.big) { b.x += Math.cos(b.h) * 1.4; b.y += Math.sin(b.h) * 1.4; } return b;
  }
  park(x, y, yaw) { const b = this.nearest(x, y, yaw); this.w.set(b.x, b.z + .4, -b.y); this.h = b.h; this.v = this.steer = this.lean = this.gas = 0; this.pitch = this.slope(this.p.x, this.p.z, this.p.y); this.pose(); return b; }
  slope(x, z, y) { const s = Math.sin(this.h) * BASE, c = Math.cos(this.h) * BASE; return (this.w.ground(x - s, y, z - c) - this.w.ground(x + s, y, z + c)) / (BASE * 2); }
  ride(dt, kk, fast) {
    const f = (kk('KeyW', 'ArrowUp') ? 1 : 0) - (kk('KeyS', 'ArrowDown') ? 1 : 0), st = (kk('KeyA', 'ArrowLeft') ? 1 : 0) - (kk('KeyD', 'ArrowRight') ? 1 : 0), top = fast ? 14 : 8.4, V = Math.abs(this.v);
    this.gas += (Math.max(0, f) - this.gas) * Math.min(1, dt * 5); if (f > 0) this.v += (this.v < 0 ? 7 : 3.6 * Math.max(0, 1 - this.v / top) + (this.v > top ? -1.5 : .3)) * dt; else if (f < 0) this.v = this.v > .1 ? Math.max(0, this.v - 7.5 * dt) : Math.max(-1.4, this.v - 2 * dt); else this.v -= Math.sign(this.v) * Math.min(V, (.7 + V * .12) * dt); this.v = Math.min(this.v, Math.max(top, this.v - 2 * dt));
    this.steer += (st * Math.min(.62, 5.4 / (V * V + 4)) - this.steer) * Math.min(1, dt * (st ? 4 : 7)); const turn = this.v * Math.tan(this.steer) / (BASE * 2), was = this.h; this.h += turn * dt; this.lean += (clamp(Math.atan(this.v * turn / 9.8), -.5, .5) - this.lean) * Math.min(1, dt * 6);
    if (V > .01) {
      const s = Math.sign(this.v), d = this.dir.set(-Math.sin(this.h) * s, 0, -Math.cos(this.h) * s), far = .95 + V * dt; let stop = false;
      for (const h of [.5, 1.05]) { const q = this.w.hit(this.o.set(this.p.x, this.p.y + h, this.p.z), d, far); if (!q || Math.abs(q.face.normal.y) > .45) continue; const n = q.face.normal, m = Math.hypot(n.x, n.z) || 1; let nx = n.x / m, nz = n.z / m, c = nx * d.x + nz * d.z; if (c > 0) { nx = -nx; nz = -nz; c = -c; }
        if (c < -.72 || s < 0) stop = true; else { const tx = d.x - nx * c, tz = d.z - nz * c; let a = Math.atan2(-tx, -tz) - this.h; a = Math.atan2(Math.sin(a), Math.cos(a)); this.h += clamp(a + Math.sign(a) * .06, -2.6 * dt, 2.6 * dt); this.v *= Math.exp(-dt * 2.2); } break; } // a glancing touch turns the wheel along the wall
      const x = this.p.x + d.x * V * dt, z = this.p.z + d.z * V * dt, sl = this.slope(x, z, this.p.y), lift = sl * s, now = this.slope(this.p.x, this.p.z, this.p.y); if (Math.abs(sl) > STEEP && Math.abs(sl) >= Math.abs(now) - .01) stop = true;
      const g = this.w.ground(x + d.x * .7, this.p.y, z + d.z * .7); if (g < this.p.y - .55 || g < .25 || this.w.ground(x, this.p.y, z) < this.p.y - .42) stop = true; // no riding off an edge, nor into the sea
      const out = Math.max(Math.abs(x) - 318, -z - 380, z - 228); if (out > 0 && out > Math.max(Math.abs(this.p.x) - 318, -this.p.z - 380, this.p.z - 228)) { stop = true; this.end = 1; } // the modelled coast ends here
      if (stop) { this.v = V > 2 ? -s * .5 : 0; this.h = was; this.w.vel.set(0, 0, 0); this.held = 1; if (V > 2) this.bump = V; } else { const X = this.p.x, Z = this.p.z; this.v -= 2.2 * lift * s * dt * (f ? .6 : 1); this.w.vel.set(d.x * V, 0, d.z * V); this.w.move(d.x * V, d.z * V, dt); const went = ((this.p.x - X) * d.x + (this.p.z - Z) * d.z) / dt; if (went < V * .7) this.v = s * Math.max(0, went); }
    } else this.w.move(0, 0, dt);
    const sl = this.slope(this.p.x, this.p.z, this.p.y); this.pitch += (clamp(sl, -.5, .5) - this.pitch) * Math.min(1, dt * 9); this.pose();
  }
  pose() { const m = this.mesh; m.position.copy(this.p); m.rotation.set(0, this.h + Math.PI / 2, 0); m.rotateZ(Math.atan(this.pitch)); m.rotateX(-this.lean); this.fork.quaternion.setFromAxisAngle(this.rake, this.steer); m.updateMatrixWorld(true); }
  /** Where the rider's eyes are */
  eye(o) { return this.mesh.localToWorld(o.set(-.46, 1.5, 0)); }
  lamp(on) { const L = shared.uHead.value; if (on < .02) { L.w = 0; return; } this.mesh.localToWorld(this.o.set(.62, 1, 0)); L.set(this.o.x, this.o.y, this.o.z, on); this.mesh.localToWorld(this.dir.set(1.62, .87, -Math.sin(this.steer) * 0)).sub(this.o); shared.uHeadD.value.copy(this.dir).normalize(); }
}
