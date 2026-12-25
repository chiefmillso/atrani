import * as THREE from 'three';
import { Soup, hex, inRing, clamp } from './util.js';
import { K } from './materials.js';

export class Terrain {
  constructor(meta, buf) { this.g = {}; for (const k of ['core', 'mid', 'far']) { const m = meta[k]; this.g[k] = { ...m, d: new Int16Array(buf, m.offset, m.nx * m.ny) }; } }
  sample(g, x, y) { const u = clamp((x - g.x0) / g.step, 0, g.nx - 1.001), v = clamp((y - g.y0) / g.step, 0, g.ny - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * g.nx + i, d = g.d; return ((d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + g.nx] * (1 - a) + d[o + g.nx + 1] * a) * b) * g.scale; }
  inCore(x, y, m = 0) { const g = this.g.core; return x > g.x0 + m && y > g.y0 + m && x < g.x0 + (g.nx - 1) * g.step - m && y < g.y0 + (g.ny - 1) * g.step - m; }
  height(x, y) { if (this.inCore(x, y)) return this.sample(this.g.core, x, y); const g = this.g.mid; return x > g.x0 && y > g.y0 && x < g.x0 + (g.nx - 1) * g.step && y < g.y0 + (g.ny - 1) * g.step ? this.sample(g, x, y) : this.sample(this.g.far, x, y); }
  mesh(which, skip, kindAt) {
    const g = this.g[which], pos = new Float32Array(g.nx * g.ny * 3), kind = new Float32Array(g.nx * g.ny), col = new Float32Array(g.nx * g.ny * 3).fill(1), idx = [];
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const o = j * g.nx + i, x = g.x0 + i * g.step, y = g.y0 + j * g.step, z = g.d[o] * g.scale; const edge = which !== 'far' && (!i || !j || i === g.nx - 1 || j === g.ny - 1); pos.set([x, edge ? z - (which === 'core' ? 4 : 15) : z, -y], o * 3); kind[o] = K.TERRAIN; const k = kindAt?.(x, y, z); if (k) { kind[o] = k.k; col.set(k.c, o * 3); } }
    for (let j = 0; j < g.ny - 1; j++) for (let i = 0; i < g.nx - 1; i++) { const x = g.x0 + i * g.step, y = g.y0 + j * g.step; if (skip?.(x, y, x + g.step, y + g.step)) continue; const a = j * g.nx + i, b = a + 1, c = a + g.nx, d = c + 1; if (Math.max(g.d[a], g.d[b], g.d[c], g.d[d]) * g.scale < -6) continue; idx.push(a, b, d, a, d, c); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(pos, 3)); q.setAttribute('aKind', new THREE.BufferAttribute(kind, 1)); q.setAttribute('color', new THREE.BufferAttribute(col, 3)); q.setIndex(idx); q.computeVertexNormals(); return q;
  }
  bounds(which) { const g = this.g[which]; return [g.x0, g.y0, g.x0 + (g.nx - 1) * g.step, g.y0 + (g.ny - 1) * g.step]; }
}

const STONE = hex('#9b9284'), PAVE = hex('#8d8880'), ASPH = hex('#55534f'), WALLC = hex('#d9d2c3'), IRON = hex('#23282a');

/** Streets, stairs, sea road and its arches. `vis` is drawn, `col` is collision only (ramps instead of steps). */
export function buildStreets(W, T, vis, col) {
  for (const s of W.streets) {
    if (s.k === 'primary' && s.p[0][0] < -330) continue;
    const road = ['primary', 'secondary', 'tertiary'].includes(s.k), c = road ? ASPH : PAVE, k = road ? K.ASPHALT : K.COBBLE, hw = s.w / 2, P = s.p, n = P.length;
    const off = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
    const L = P.map((p, i) => [p[0] + off[i][0] * hw, p[1] + off[i][1] * hw, p[2]]), R = P.map((p, i) => [p[0] - off[i][0] * hw, p[1] - off[i][1] * hw, p[2]]);
    for (let i = 0; i < n - 1; i++) {
      col.quad(R[i], R[i + 1], L[i + 1], L[i], c, k);
      const dz = P[i + 1][2] - P[i][2], len = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
      if (s.k === 'steps' && Math.abs(dz) > .12) {
        const m = Math.max(1, Math.min(Math.round(Math.abs(dz) / .17), Math.ceil(len / .16))), mix = (A, B, t, z) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, z];
        for (let q = 0; q < m; q++) { const t0 = q / m, t1 = (q + 1) / m, z = P[i][2] + dz * (dz > 0 ? t1 : t0) , zp = z - Math.abs(dz) / m; const a = mix(R[i], R[i + 1], t0, z), b = mix(R[i], R[i + 1], t1, z), d = mix(L[i], L[i + 1], t1, z), e = mix(L[i], L[i + 1], t0, z);
          vis.quad(a, b, d, e, PAVE, K.STEP); if (dz > 0) vis.wall(e, a, zp, z, PAVE, K.STEP); else vis.wall(b, d, zp, z, PAVE, K.STEP); vis.wall(a, b, zp - .4, z, STONE, K.STONE); vis.wall(d, e, zp - .4, z, STONE, K.STONE); }
      } else { vis.quad(R[i], R[i + 1], L[i + 1], L[i], c, k); if (!s.br) { const lo = Math.min(P[i][2], P[i + 1][2]); vis.wall(R[i], R[i + 1], lo - .7, lo, STONE, K.STONE); vis.wall(L[i + 1], L[i], lo - .7, lo, STONE, K.STONE); } }
    }
    if (!s.br) for (const p of [0, n - 1]) for (let a = 0; a < 10; a++) { const t = (v) => [P[p][0] + Math.cos(v) * hw, P[p][1] + Math.sin(v) * hw, P[p][2] - .012]; const A = [P[p][0], P[p][1], P[p][2] - .012], B = t((a / 10) * 6.2832), C = t(((a + 1) / 10) * 6.2832); vis.tri(A, B, C, c, k); col.tri(A, B, C, c, k); }
    if (s.br) viaduct(P, L, R, T, [vis, col]);
    else if (s.k === 'primary' && !s.cov || s.k === 'tertiary') for (const [E, sg] of [[R, 1], [L, -1]]) for (let i = 0; i < n - 1; i++) {
      const o = off[i], mx = E[i][0] - o[0] * sg * 1.6, my = E[i][1] - o[1] * sg * 1.6; if (T.height(mx, my) > E[i][2] - .8) continue; // parapet only where the ground drops away
      parapet(E[i], E[i + 1], [vis, col]);
    }
  }
  const pz = W.piazza; for (const g of [vis, col]) g.poly(pz, [], 4.62, hex('#99938a'), K.COBBLE);
  pz.forEach((a, i) => vis.wall(a, pz[(i + 1) % pz.length], 3.6, 4.62, STONE, K.STONE));
}
function parapet(a, b, G) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < .05) return; const nx = (-dy / l) * .16, ny = (dx / l) * .16, z0 = Math.min(a[2], b[2]) - .3, h = .95; const p = (q, s) => [q[0] + nx * s, q[1] + ny * s, q[2] + h];
  for (const g of G) { g.quad(p(a, -1), p(b, -1), p(b, 1), p(a, 1), WALLC, K.PLASTER); for (const s of [-1, 1]) { const A = p(a, s), B = p(b, s); const q = s < 0 ? [A, B] : [B, A]; g.quad([q[0][0], q[0][1], z0], [q[1][0], q[1][1], z0], q[1], q[0], WALLC, K.PLASTER); } } }

/** The SS163 on its arches: open spans where the deck is high above ground, solid retaining wall elsewhere. */
function viaduct(P, L, R, T, G) {
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = (A, t) => { let i = 0; while (i < cum.length - 2 && cum[i + 1] < t) i++; const f = clamp((t - cum[i]) / (cum[i + 1] - cum[i] || 1)); return [0, 1, 2].map((k) => A[i][k] + (A[i + 1][k] - A[i][k]) * f); };
  // centre one opening on Via dei Dogi (x = -7), where the piazza meets the beach
  let phase = 0; P.forEach((p, i) => { if (Math.abs(p[0] + 7) < Math.abs(P[phase][0] + 7)) phase = i; }); phase = cum[phase];
  const SP = 8.4, OPEN = 6.8, tot = cum.at(-1), lowAt = (t) => Math.min(...[L, R].map((A) => { const q = at(A, t); return T.height(q[0], q[1]); }));
  const soffit = (t) => { const k = Math.round((t - phase) / SP), u = t - phase - k * SP, c = at(P, clamp(phase + k * SP, 0, tot)); if (Math.abs(u) > OPEN / 2 || c[0] < -26 || c[0] > 62 || c[2] - lowAt(clamp(phase + k * SP, 0, tot)) < 5) return null; const r = OPEN / 2; return c[2] - 1.15 - r + Math.sqrt(r * r - u * u); };
  const dt = .3; let prev = null;
  for (let t = 0; t < tot; t += dt) {
    const t1 = Math.min(tot, t + dt), a = [at(L, t), at(R, t)], b = [at(L, t1), at(R, t1)], s = soffit((t + t1) / 2), low = lowAt(t) - 2, zb = s ?? low;
    for (const g of G) { g.quad(a[1], b[1], b[0], a[0], ASPH, K.ASPHALT); g.wall(a[1], b[1], zb, a[1][2], WALLC, K.STONE); g.wall(b[0], a[0], zb, a[0][2], WALLC, K.STONE);
      if (s !== null) g.quad([...a[0].slice(0, 2), s], [...b[0].slice(0, 2), s], [...b[1].slice(0, 2), s], [...a[1].slice(0, 2), s], STONE, K.STONE);
      const pz = prev ?? low; if (Math.abs(zb - pz) > .001 && t > 0) { const [lo, hi] = [Math.min(zb, pz), Math.max(zb, pz)]; zb > pz ? g.wall(a[1], a[0], lo, hi, STONE, K.STONE) : g.wall(a[0], a[1], lo, hi, STONE, K.STONE); } }
    prev = s;
  }
  for (const E of [L, R]) for (let i = 0; i < P.length - 1; i++) parapet(E[i], E[i + 1], G);
}
export { IRON, WALLC, STONE, PAVE };
export const beachKind = (W) => (x, y, z) => (z < 3.6 && z > -4 && W.beach.some((r) => inRing(x, y, r)) ? { k: K.SAND, c: hex('#8a8072') } : z < 0 ? { k: K.SAND, c: hex('#6d7a70') } : null);
