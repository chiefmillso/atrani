import * as THREE from 'three';
export function rng(seed) { let a = (seed * 2654435761) >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export function inRing(x, y, r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }

/** Growable triangle soup in map coordinates (x east, y north, z up) that becomes a three.js geometry (y up). */
export class Soup {
  constructor() { this.d = new Float32Array(11 * 4096); this.i = new Uint32Array(6 * 4096); this.nv = this.ni = 0; }
  vert(v, n, c, kind) { let o = this.nv * 11; if (o + 11 > this.d.length) { const d = new Float32Array(this.d.length * 2); d.set(this.d); this.d = d; } const d = this.d; d[o++] = v[0]; d[o++] = v[2]; d[o++] = -v[1]; d[o++] = n[0]; d[o++] = n[2]; d[o++] = -n[1]; d[o++] = c[0]; d[o++] = c[1]; d[o++] = c[2]; d[o++] = kind; d[o] = 99; return this.nv++; }
  face(a, b, c) { if (this.ni + 3 > this.i.length) { const i = new Uint32Array(this.i.length * 2); i.set(this.i); this.i = i; } this.i[this.ni++] = a; this.i[this.ni++] = b; this.i[this.ni++] = c; }
  normal(a, b, c) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); return l ? [x / l, y / l, z / l] : null; }
  tri(a, b, c, col, kind = 0, na, nb, nc) { if (!na) { na = nb = nc = this.normal(a, b, c); if (!na) return; } this.face(this.vert(a, na, col, kind), this.vert(b, nb, col, kind), this.vert(c, nc, col, kind)); }
  quad(a, b, c, d, col, kind = 0, na, nb, nc, nd) {
    if (!na) { const n = this.normal(a, b, c), m = this.normal(a, c, d); if (!n || !m || n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < .99999) { this.tri(a, b, c, col, kind); this.tri(a, c, d, col, kind); return false; } na = nb = nc = nd = n; }
    const i = this.vert(a, na, col, kind); this.vert(b, nb, col, kind); this.vert(c, nc, col, kind); this.vert(d, nd, col, kind); this.face(i, i + 1, i + 2); this.face(i, i + 2, i + 3); return true;
  }
  /** Vertical wall along a->b; outward is to the right of the direction of travel. */
  wall(a, b, z0, z1, col, kind) { if (this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], col, kind) && kind < .5 && z1 - z0 > .9) { const o = this.nv * 11 - 1; this.d[o - 33] = this.d[o - 22] = z1 - z0; this.d[o - 11] = this.d[o] = 0; } } // metres below the head of a plastered wall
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
  /** Positions and faces alone, for walking on. */
  surface() { const p = new Float32Array(this.nv * 3); for (let i = 0; i < this.nv; i++) p.set(this.d.subarray(i * 11, i * 11 + 3), i * 3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(this.i.slice(0, this.ni), 1)); return g; }
  /** Square tiles for drawing, each as [bulk, thin detail]: rails, mouldings and edges under `least` metres wide are kept apart so they can be left out at a distance. */
  tiles(size, least) {
    const { d, i: I, ni } = this, of = new Uint32Array(ni / 3), ids = new Map(), list = [];
    for (let t = 0; t < ni; t += 3) { const a = I[t] * 11, b = I[t + 1] * 11, c = I[t + 2] * 11, ux = d[b] - d[a], uy = d[b + 1] - d[a + 1], uz = d[b + 2] - d[a + 2], vx = d[c] - d[a], vy = d[c + 1] - d[a + 1], vz = d[c + 2] - d[a + 2], wx = vx - ux, wy = vy - uy, wz = vz - uz, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz), slim = x * x + y * y + z * z < least * least * l ? 1 : 0;
      const k = (Math.floor((d[a] + d[c]) / 2 / size) * 4096 + Math.floor((d[a + 2] + d[c + 2]) / 2 / size)) * 2 + slim; let n = ids.get(k); if (n === undefined) { ids.set(k, n = list.length); list.push({ slim, n: 0 }); } of[t / 3] = n; list[n].n++; }
    let at = 0; for (const q of list) { q.a = q.e = at; at += q.n; } const order = new Uint32Array(ni / 3); for (let t = 0; t < of.length; t++) order[list[of[t]].e++] = t;
    const map = new Int32Array(this.nv), stamp = new Int32Array(this.nv).fill(-1), from = new Uint32Array(this.nv);
    return list.map((q, n) => { const idx = new Uint32Array(q.n * 3); let nv = 0; for (let j = 0; j < q.n; j++) for (let k = 0; k < 3; k++) { const v = I[order[q.a + j] * 3 + k]; if (stamp[v] !== n) { stamp[v] = n; map[v] = nv; from[nv++] = v; } idx[j * 3 + k] = map[v]; }
      const p = new Float32Array(nv * 3), nm = new Int16Array(nv * 4), c = new Uint16Array(nv * 4), kt = new Float32Array(nv * 2); for (let v = 0; v < nv; v++) { const o = from[v] * 11; for (let k = 0; k < 3; k++) { p[v * 3 + k] = d[o + k]; nm[v * 4 + k] = Math.round(d[o + 3 + k] * 32767); c[v * 4 + k] = Math.round(Math.min(1, d[o + 6 + k]) * 65535); } kt[v * 2] = d[o + 9]; kt[v * 2 + 1] = d[o + 10]; }
      const g = new THREE.BufferGeometry(), col = new THREE.InterleavedBuffer(c, 4), kb = new THREE.InterleavedBuffer(kt, 2); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(nm, 4), 3, 0, true)); g.setAttribute('color', new THREE.InterleavedBufferAttribute(col, 3, 0, true)); g.setAttribute('aKind', new THREE.InterleavedBufferAttribute(kb, 1, 0)); g.setAttribute('aTop', new THREE.InterleavedBufferAttribute(kb, 1, 1)); g.setIndex(new THREE.BufferAttribute(nv < 65536 ? new Uint16Array(idx) : idx, 1)); g.computeBoundingSphere(); return [g, q.slim]; });
  }
}
export const hex = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
