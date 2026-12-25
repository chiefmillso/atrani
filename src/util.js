import * as THREE from 'three';
export function rng(seed) { let a = (seed * 2654435761) >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export function inRing(x, y, r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }

/** Growable triangle soup in map coordinates (x east, y north, z up) that becomes a three.js geometry (y up). */
export class Soup {
  constructor() { this.p = []; this.c = []; this.k = []; this.n = []; this.t = []; }
  tri(a, b, c, col, kind = 0, na, nb, nc) {
    if (!na) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; na = nb = nc = [x / l, y / l, z / l]; }
    for (const [v, n] of [[a, na], [b, nb], [c, nc]]) { this.p.push(v[0], v[2], -v[1]); this.n.push(n[0], n[2], -n[1]); this.c.push(col[0], col[1], col[2]); this.k.push(kind); this.t.push(99); }
  }
  quad(a, b, c, d, col, kind, na, nb, nc, nd) { this.tri(a, b, c, col, kind, na, nb, nc); this.tri(a, c, d, col, kind, na, nc, nd); }
  /** Vertical wall along a->b; outward is to the right of the direction of travel. */
  wall(a, b, z0, z1, col, kind) { this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], col, kind); if (kind < .5 && z1 - z0 > .9) { const n = this.t.length, h = z1 - z0; this.t[n - 6] = this.t[n - 5] = this.t[n - 3] = h; this.t[n - 4] = this.t[n - 2] = this.t[n - 1] = 0; } } // metres below the head of a plastered wall
  poly(ring, holes, z, col, kind, up = true) {
    const V = (r) => r.map((p) => new THREE.Vector2(p[0], p[1])); const all = ring.concat(...holes);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(V(ring), holes.map(V))) {
      const A = [...all[a].slice(0, 2), z], B = [...all[b].slice(0, 2), z], C = [...all[c].slice(0, 2), z];
      const ccw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0; ccw === up ? this.tri(A, B, C, col, kind) : this.tri(A, C, B, col, kind);
    }
  }
  /** Prism from a counter-clockwise ring. */
  prism(ring, z0, z1, col, kind, topCol = col, topKind = kind) { ring.forEach((a, i) => this.wall(a, ring[(i + 1) % ring.length], z0, z1, col, kind)); this.poly(ring, [], z1, topCol, topKind); }
  box(cx, cy, z0, z1, w, d, ang, col, kind) { const c = Math.cos(ang), s = Math.sin(ang); this.prism([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [cx + (u * w / 2) * c - (v * d / 2) * s, cy + (u * w / 2) * s + (v * d / 2) * c]), z0, z1, col, kind); }
  /** Surface of revolution; prof = [[radius, z], ...] from bottom to top. */
  lathe(cx, cy, prof, seg, col, kind, sx = 1, sy = 1) {
    const at = (i, j) => { const a = (j / seg) * Math.PI * 2; return [cx + Math.cos(a) * prof[i][0] * sx, cy + Math.sin(a) * prof[i][0] * sy, prof[i][1]]; };
    const nn = (i, j) => { const p = prof[Math.max(0, i - 1)], q = prof[Math.min(prof.length - 1, i + 1)], a = (j / seg) * Math.PI * 2; let r = q[1] - p[1], z = p[0] - q[0]; const l = Math.hypot(r, z) || 1; return [Math.cos(a) * r / l, Math.sin(a) * r / l, z / l]; };
    for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) this.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), col, kind, nn(i, j), nn(i, j + 1), nn(i + 1, j + 1), nn(i + 1, j));
  }
  geometry(tops) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(this.k, 1)); if (tops) g.setAttribute('aTop', new THREE.Float32BufferAttribute(this.t, 1)); return g; }
}
export const hex = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
