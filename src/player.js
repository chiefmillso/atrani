import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
THREE.Mesh.prototype.raycast = acceleratedRaycast;
const R = .32, LEAP = 3.25, LOW = [.42, 1, 1.6], HIGH = [1, 1.6]; // a leap rises just over half a metre: over a table, not over the railings above the sea
export const STANCE = [[1.66, 1], [.82, .6], [.2, .32]]; // eye height and pace: standing, crouched, down on the ground
export class Walker {
  constructor(geo, terrain) { geo.boundsTree = new MeshBVH(geo); this.bvh = geo.boundsTree; this.T = terrain; this.p = new THREE.Vector3(); this.vy = 0; this.ray = new THREE.Ray(); this.bob = 0; this.vel = new THREE.Vector3(); this.low = 0; this.tall = STANCE[0][0]; }
  /** Down a step, and up again after the lowest. */
  crouch(n = (this.low + 1) % STANCE.length) { this.low = n; }
  hit(o, d, far) { this.ray.origin.copy(o); this.ray.direction.copy(d); return this.bvh.raycastFirst(this.ray, THREE.DoubleSide, 0, far); }
  ground(x, y, z) { const h = this.hit(new THREE.Vector3(x, y + .95, z), new THREE.Vector3(0, -1, 0), 60); const t = this.T.height(x, -z); return h ? Math.max(h.point.y, t) : t; }
  set(x, y, z) { this.p.set(x, y, z); this.p.y = this.ground(x, y, z); this.vy = 0; this.air = false; this.vel.set(0, 0, 0); }
  jump() { if (this.low) { this.low = 0; this.rest = .35; } else if (!this.air && !(this.rest > 0)) { this.air = true; this.vy = LEAP; } }
  move(wx, wz, dt) {
    this.tall += (STANCE[this.low][0] - this.tall) * Math.min(1, dt * 9); if (this.rest > 0) this.rest -= dt; wx *= STANCE[this.low][1]; wz *= STANCE[this.low][1];
    this.vel.x += (wx - this.vel.x) * Math.min(1, dt * 10); this.vel.z += (wz - this.vel.z) * Math.min(1, dt * 10); const n = Math.max(1, Math.ceil((Math.hypot(this.vel.x, this.vel.z) * dt) / .12));
    for (let i = 0; i < n; i++) { const st = new THREE.Vector3(this.vel.x * dt / n, 0, this.vel.z * dt / n);
      let n0 = null; for (let k = 0; k < 2; k++) { const l = st.length(); if (l < 1e-6) break; const d = st.clone().divideScalar(l); let hit = null; for (const h of this.air || this.low ? LOW : HIGH) for (const a of [-.6, 0, .6]) { const dd = d.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, a), q = this.hit(new THREE.Vector3(this.p.x, this.p.y + h, this.p.z), dd, l + R); if (q && Math.abs(q.face.normal.y) < .3 && (!hit || q.distance < hit.distance)) { const m = q.face.normal.clone().setY(0).normalize(); if (m.dot(dd) > 0) m.negate(); if (m.dot(d) < 0) { hit = q; hit.nn = m; } } }
        if (!hit) break; const nn = hit.nn; st.addScaledVector(nn, -st.dot(nn) + .002); if (n0 && st.dot(n0) < 0) st.set(0, 0, 0); n0 = nn; }
      let nx = this.p.x + st.x, nz = this.p.z + st.z, g = this.ground(nx, this.p.y, nz); const s = st.length(); if (g < -.7 || g - this.p.y > .3 + s * 4) { if (!this.air) return; nx = this.p.x; nz = this.p.z; g = this.ground(nx, this.p.y, nz); } this.p.x = nx; this.p.z = nz;
      if (this.air) { const h = dt / n; if (this.vy > 0 && this.hit(new THREE.Vector3(nx, this.p.y + 1.5, nz), THREE.Object3D.DEFAULT_UP, .4)) this.vy = 0; this.p.y += this.vy * h; this.vy -= 9.8 * h; if (this.p.y <= g && (this.vy <= 0 || g - this.p.y > .02)) { this.p.y = Math.max(this.p.y, g - .3); this.vy = 0; this.air = false; } continue; }
      if (g >= this.p.y - .45 && this.vy <= 0) { this.p.y += (g - this.p.y) * Math.min(1, (dt / n) * 16 + (g > this.p.y ? s * 1.5 : 0)); this.vy = 0; if (this.p.y < g - .4) this.p.y = g - .4; } else { this.vy -= 9.8 * dt / n; this.p.y = Math.max(g, this.p.y + this.vy * dt / n); if (this.p.y === g) this.vy = 0; } }
    const sp = Math.hypot(this.vel.x, this.vel.z); this.bob += sp * dt * 2.1; return sp;
  }
  eye(o) { return o.set(this.p.x, this.p.y + this.tall + Math.sin(this.bob * 2) * .011 * this.tall * Math.min(1, Math.hypot(this.vel.x, this.vel.z)), this.p.z); }
}
