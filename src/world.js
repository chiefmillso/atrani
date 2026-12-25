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
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) { const o = j * g.nx + i, x = g.x0 + i * g.step, y = g.y0 + j * g.step, z = g.d[o] * g.scale; const edge = which !== 'far' && (!i || !j || i === g.nx - 1 || j === g.ny - 1); pos.set([x, edge ? z - (which === 'core' ? 45 : 15) : z, -y], o * 3); kind[o] = K.TERRAIN; const k = kindAt?.(x, y, z); if (k) { kind[o] = k.k; col.set(k.c, o * 3); } }
    for (let j = 0; j < g.ny - 1; j++) for (let i = 0; i < g.nx - 1; i++) { const x = g.x0 + i * g.step, y = g.y0 + j * g.step; if (skip?.(x, y, x + g.step, y + g.step)) continue; const a = j * g.nx + i, b = a + 1, c = a + g.nx, d = c + 1; if (Math.max(g.d[a], g.d[b], g.d[c], g.d[d]) * g.scale < -6) continue; idx.push(a, b, d, a, d, c); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(pos, 3)); q.setAttribute('aKind', new THREE.BufferAttribute(kind, 1)); q.setAttribute('color', new THREE.BufferAttribute(col, 3)); q.setIndex(idx); q.computeVertexNormals(); return q;
  }
  /** Voxel-meshed cliffs and sea rocks, extracted offline at 1 m. */
  rock(R, buf) { const cav = new Uint8Array(buf, R.cav.offset, R.cav.n), q = new Int16Array(buf, R.pos.offset, R.pos.n), n = q.length / 3, pos = new Float32Array(q.length); for (let i = 0; i < n; i++) { pos[i * 3] = q[i * 3] * R.scale; pos[i * 3 + 1] = q[i * 3 + 2] * R.scale; pos[i * 3 + 2] = -q[i * 3 + 1] * R.scale; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n).fill(K.TERRAIN), 1)); g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => cav[(i / 3) | 0] / 255), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, R.idx.offset, R.idx.n), 1)); g.computeVertexNormals(); return g; }
  bounds(which) { const g = this.g[which]; return [g.x0, g.y0, g.x0 + (g.nx - 1) * g.step, g.y0 + (g.ny - 1) * g.step]; }
}

const STONE = hex('#9b9284'), PAVE = hex('#8d8880'), BASALT = hex('#5f5d5a'), ASPH = hex('#55534f'), WALLC = hex('#d9d2c3'), IRON = hex('#23282a');

/** Streets, stairs, sea road and its arches. `vis` is drawn, `col` is collision only (ramps instead of steps). */
export function buildStreets(W, T, vis, col, inst) {
  // where stairs and paths meet a road, its parapet stays open
  const ways = W.streets.filter((s) => !['primary', 'secondary', 'tertiary'].includes(s.k) && !s.el && !s.cov), gate = (x, y, z, own) => ways.some((s) => s !== own && s.p.some((q, i) => { if (!i) return false; const a = s.p[i - 1], dx = q[0] - a[0], dy = q[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) < (s.k === 'steps' || s.k === 'footway' ? Math.max(1.15, s.w / 2 + .1) : .9) && Math.abs(a[2] + (q[2] - a[2]) * t - z) < .9; }));
  // a landing is rounded off, but never out over the flight that goes down from it
  const flights = W.streets.filter((s) => s.k === 'steps' && !s.br), landing = (c, hw) => { let q = Array.from({ length: 10 }, (_, a) => [c[0] + Math.cos(a * .62832) * hw, c[1] + Math.sin(a * .62832) * hw]);
    for (const s of flights) for (const [e, f] of [[s.p[0], s.p[1]], [s.p.at(-1), s.p.at(-2)]]) { if (Math.hypot(e[0] - c[0], e[1] - c[1]) > .2 || Math.abs(e[2] - c[2]) > .3 || e[2] - f[2] < .12) continue; const l = Math.hypot(f[0] - e[0], f[1] - e[1]) || 1, side = (p) => ((p[0] - c[0]) * (f[0] - e[0]) + (p[1] - c[1]) * (f[1] - e[1])) / l - .02;
      q = q.flatMap((p, i) => { const n = q[(i + 1) % q.length], a = side(p), b = side(n), o = a <= 0 ? [p] : []; if (a * b < 0) o.push([p[0] + (n[0] - p[0]) * a / (a - b), p[1] + (n[1] - p[1]) * a / (a - b)]); return o; }); }
    return q; };
  const town = (s) => s.p[0][0] > -110 && s.p[0][0] < 40 && s.p[0][1] > 28 && s.p[0][1] < 180;
  for (const s of W.streets) {
    if (s.p.every((p) => inRing(p[0], p[1], W.piazza))) continue;
    const road = ['primary', 'secondary', 'tertiary'].includes(s.k), c = road ? ASPH : s.n === 'Via dei Dogi' ? BASALT : PAVE, k = road ? K.ASPHALT : s.n === 'Via dei Dogi' || s.n === 'Piazzale Europa' ? K.SLAB : K.COBBLE, hw = s.w / 2, P = s.p, n = P.length;
    const off = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
    const wl = (i) => s.wl?.[i] ?? hw, wr = (i) => s.wr?.[i] ?? hw, L = P.map((p, i) => [p[0] + off[i][0] * wl(i), p[1] + off[i][1] * wl(i), p[2]]), R = P.map((p, i) => [p[0] - off[i][0] * wr(i), p[1] - off[i][1] * wr(i), p[2]]);
    for (let i = 0; i < n - 1; i++) {
      col.quad(R[i], R[i + 1], L[i + 1], L[i], c, k);
      const dz = P[i + 1][2] - P[i][2], len = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
      if (s.k === 'steps' && Math.abs(dz) > .12) {
        const m = Math.max(1, Math.min(Math.round(Math.abs(dz) / .17), Math.ceil(len / .16))), mix = (A, B, t, z) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, z];
        for (let q = 0; q < m; q++) { const t0 = q / m, t1 = (q + 1) / m, z = P[i][2] + dz * (dz > 0 ? t1 : t0) , zp = z - Math.abs(dz) / m; const a = mix(R[i], R[i + 1], t0, z), b = mix(R[i], R[i + 1], t1, z), d = mix(L[i], L[i + 1], t1, z), e = mix(L[i], L[i + 1], t0, z);
          vis.quad(a, b, d, e, PAVE, K.STEP); if (dz > 0) vis.wall(e, a, zp, z, PAVE, K.STEP); else vis.wall(b, d, zp, z, PAVE, K.STEP); const low = (p, sg) => Math.min(zp - .4, T.height(p[0] + off[i][0] * sg * .5, p[1] + off[i][1] * sg * .5) - .3), zr = s.deep ? 2.6 : s.el ? zp - .3 : low(a, -1), zl = s.deep ? 2.6 : s.el ? zp - .3 : low(e, 1); vis.wall(a, b, zr, z, s.deep ? STONE : WALLC, s.deep ? K.STONE : K.PLASTER); vis.wall(d, e, zl, z, s.deep ? STONE : WALLC, s.deep ? K.STONE : K.PLASTER); }
        if (town(s)) for (const [E, sg] of [[R, -1], [L, 1]]) { const a = E[i], b = E[i + 1], x = (a[0] + b[0]) / 2 + off[i][0] * sg * .7, y = (a[1] + b[1]) / 2 + off[i][1] * sg * .7; if (T.height(x, y) < Math.min(a[2], b[2]) - .7 && ![.05, .35, .65, .95].some((f) => gate(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, s))) parapet(a, b, [vis]); }
      } else { vis.quad(R[i], R[i + 1], L[i + 1], L[i], c, k); if (!s.br) { const lo = Math.min(P[i][2], P[i + 1][2]); const dp = s.k === 'primary' && !s.cov ? 7 : s.n === 'Via dei Dogi' || s.n === 'Piazzale Europa' ? 1.6 : .9; vis.wall(R[i], R[i + 1], lo - dp, lo, STONE, K.STONE); vis.wall(L[i + 1], L[i], lo - dp, lo, STONE, K.STONE); } }
    }
    if (s.k === 'primary' && !s.br) for (let i = 0; i < n - 1; i++) { const q = (j, o, h = .02) => [P[j][0] + off[j][0] * o, P[j][1] + off[j][1] * o, P[j][2] + h], LN = hex('#cfccc4'); for (const o of [-hw + .3, hw - .42]) vis.quad(q(i, o), q(i + 1, o), q(i + 1, o + .12), q(i, o + .12), LN, K.ASPHALT); if (i % 2) vis.quad(q(i, -.06), q(i + 1, -.06), q(i + 1, .06), q(i, .06), LN, K.ASPHALT); }
    if (s.el) for (let i = 0; i < n - 1; i++) { const dn = (p, h) => [p[0], p[1], p[2] + h]; // raised walkway: slab and railings
      for (const g of [vis, col]) { g.quad(dn(L[i], -.4), dn(L[i + 1], -.4), dn(R[i + 1], -.4), dn(R[i], -.4), WALLC, K.PLASTER); for (const [a, b] of [[R[i], R[i + 1]], [L[i + 1], L[i]]]) g.quad(dn(a, -.4), dn(b, -.4), dn(b, 0), dn(a, 0), WALLC, K.PLASTER); }
      for (const E of [L, R]) { const [a, b] = [E[i], E[i + 1]]; col.quad(a, b, dn(b, 1.05), dn(a, 1.05), WALLC, 0); for (const h of [.5, 1]) vis.quad(dn(a, h), dn(b, h), dn(b, h + .045), dn(a, h + .045), IRON, K.PLAIN); for (const h of [a, b]) vis.box(h[0], h[1], h[2], h[2] + 1.04, .05, .05, 0, IRON, K.PLAIN); } }
    if (!s.br && !s.el && !(s.k === 'steps' && s.w > 4)) for (const p of [0, n - 1]) { const z = P[p][2] - .012, q = landing(P[p], hw); for (let a = 1; a < q.length - 1; a++) for (const g of [vis, col]) g.tri([...q[0], z], [...q[a], z], [...q[a + 1], z], c, k); }
    if (s.br) viaduct(P, L, R, T, [vis, col], inst, { ...W.special.rampart, arcade: W.special.arcade }, gate);
    else if (s.k === 'primary' && !s.cov || s.k === 'tertiary') for (const [E, sg] of [[R, 1], [L, -1]]) for (let i = 0; i < n - 1; i++) {
      if (s.k === 'primary' && sg < 0 && E[i][0] > 100 && E[i][1] > -17 && E[i][1] < 82) continue; const o = off[i], mx = E[i][0] - o[0] * sg * 1.6, my = E[i][1] - o[1] * sg * 1.6; if (T.height(mx, my) > E[i][2] - .8 ) continue; // parapet only where the ground drops away
      const m = Math.ceil(Math.hypot(E[i + 1][0] - E[i][0], E[i + 1][1] - E[i][1]) / .5), at = (f) => [0, 1, 2].map((h) => E[i][h] + (E[i + 1][h] - E[i][h]) * f); let from = 0; // and in short lengths, so that it stops cleanly at the head of a stair
      for (let q = 0; q <= m; q++) if (q === m || gate(...at((q + .5) / m))) { if (q > from) parapet(at(from / m), at(q / m), [vis, col]); from = q + 1; }
    }
  }
  for (const r of W.parking) for (const g of [vis, col]) { g.poly(r, [], 3.02, ASPH, K.ASPHALT); r.forEach((a, i) => g.wall(a, r[(i + 1) % r.length], -1.2, 3.02, STONE, K.STONE)); }
  const pz = W.piazza; for (const g of [vis, col]) g.poly(pz, [], 4.62, hex('#6b6864'), K.SCALLOP);
  pz.forEach((a, i) => vis.wall(a, pz[(i + 1) % pz.length], 3.6, 4.62, STONE, K.STONE));
}
function parapet(a, b, G) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < .05) return; const nx = (-dy / l) * .16, ny = (dx / l) * .16, z0 = Math.min(a[2], b[2]) - .3, h = .95; const p = (q, s) => [q[0] + nx * s, q[1] + ny * s, q[2] + h];
  for (const g of G) { g.quad(p(a, -1), p(b, -1), p(b, 1), p(a, 1), WALLC, K.PLASTER); for (const s of [-1, 1]) { const A = p(a, s), B = p(b, s); const q = s < 0 ? [A, B] : [B, A]; g.quad([q[0][0], q[0][1], z0], [q[1][0], q[1][1], z0], q[1], q[0], WALLC, K.PLASTER); } } }

/** The SS163 on its arcade. Arches run along the beach with whitewashed walls set back inside them; the rampart below the Collegiata has blind arches. */
function viaduct(P, L, R, T, G, inst, ramp, gate) {
  const [vis] = G, cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = (A, t) => { let i = 0; while (i < cum.length - 2 && cum[i + 1] < t) i++; const f = clamp((t - cum[i]) / (cum[i + 1] - cum[i] || 1)); return [0, 1, 2].map((k) => A[i][k] + (A[i + 1][k] - A[i][k]) * f); };
  const tot = cum.at(-1), lowAt = (t) => Math.min(...[L, R].map((A) => { const q = at(A, t); return T.height(q[0], q[1]); }));
  // openings: the regular arcade along the beach, then the three large arches below the Collegiata
  const AR = [], nearest = (q) => { let bt = 0, bd = 1e9; for (let t = 0; t < tot; t += .1) { const c = at(P, t), e = Math.hypot(c[0] - q[0], c[1] - q[1]); if (e < bd) { bd = e; bt = t; } } return bt; };
  const BIG = ramp.arches.map((q, i) => ({ t: nearest(q), r: q[2], v: 3 + i }));
  for (const [k, [ax, ay, r, thru]] of ramp.arcade.entries()) { const t = nearest([ax, ay]); if (t < 4 || t > tot - 4 || t + r + 1.2 > BIG[0].t - BIG[0].r) continue; const c = at(P, t), h = c[2] - Math.min(T.height(...at(R, t)), T.height(...at(P, t))); if (h > 6.2 && c[0] < 63 && c[0] > -48) AR.push({ t, r, k, v: thru ? 2 : 1 }); }
  AR.push(...BIG); const arch = (t) => AR.find((q) => Math.abs(t - q.t) < q.r);
  const soffit = (t) => { const q = arch(t); if (!q) return null; const c = at(P, q.t), u = t - q.t; return c[2] - 1.25 - q.r + Math.sqrt(q.r * q.r - u * u); };
  const RUB = hex('#81766a'), RING = hex('#a5785a'), RED = hex('#a4583a'), PALE = hex('#c9c3b6'), WASH = hex('#e9e5db'), dt = .25; let prev = null;
  const out = (t, d) => { const q = at(R, t), c = at(P, t), l = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1; return [q[0] + (q[0] - c[0]) / l * d, q[1] + (q[1] - c[1]) / l * d, q[2]]; };
  const stops = []; for (let t = 0; t < tot; t += dt) stops.push(t); for (const q of AR) for (const e of [-q.r, q.r]) stops.push(q.t + e); stops.sort((x, y) => x - y); stops.push(tot);
  for (let i = 0; i < stops.length - 1; i++) {
    const t = stops[i], t1 = stops[i + 1]; if (t1 - t < 1e-4) continue; const m = (t + t1) / 2, a = [at(L, t), at(R, t)], b = [at(L, t1), at(R, t1)], open = soffit(m) !== null, s0 = open ? soffit(t + 1e-4) ?? soffit(m) : 0, s1 = open ? soffit(t1 - 1e-4) ?? soffit(m) : 0, low = Math.min(lowAt(t), lowAt(t1)) - 2, q = arch(m), big = q && q.v > 2, z0 = open ? s0 : low, z1 = open ? s1 : low;
    for (const g of G) { g.quad(a[1], b[1], b[0], a[0], ASPH, K.ASPHALT); const w = (p, q, zp, zq) => g.quad([p[0], p[1], zp], [q[0], q[1], zq], q, p, RUB, K.RUBBLE); w(a[1], b[1], z0, z1); w(b[0], a[0], z1, z0);
      if (open) { g.quad([a[0][0], a[0][1], s0], [b[0][0], b[0][1], s1], [b[1][0], b[1][1], s1], [a[1][0], a[1][1], s0], big ? RED : WASH, big ? K.BRICK : K.PLASTER); if (q.v !== 2) { const f = q.v === 1 ? .36 : .3, bc = q.v === 1 ? WASH : q.v === 3 ? hex('#3a332c') : q.v === 4 ? hex('#dfe3e4') : hex('#6d6255'), bk = q.v === 1 || q.v === 4 ? K.PLASTER : K.RUBBLE; const A = [a[0][0] + (a[1][0] - a[0][0]) * f, a[0][1] + (a[1][1] - a[0][1]) * f], B = [b[0][0] + (b[1][0] - b[0][0]) * f, b[0][1] + (b[1][1] - b[0][1]) * f]; g.quad([...A, low], [...B, low], [...B, s1], [...A, s0], bc, bk); } }
      if (open !== (prev !== null)) { const z = open ? s0 : prev, e = arch(m) || arch(m - .3), sc = !e || e.v < 3 ? WASH : e.v === 3 && !open ? hex('#e4e0d6') : RUB, sk = sc === RUB ? K.RUBBLE : K.PLASTER; open ? g.wall(a[0], a[1], low, z, sc, sk) : g.wall(a[1], a[0], low, z, sc, sk); } }
    if (open) { const A = out(t, .07), B = out(t1, .07); vis.quad([A[0], A[1], s0], [B[0], B[1], s1], [B[0], B[1], s1 + (big ? .75 : .42)], [A[0], A[1], s0 + (big ? .75 : .42)], big ? RED : RING, K.BRICK); }
    { const A = out(t, .22), B = out(t1, .22), a0 = at(R, t), b0 = at(R, t1); vis.quad([A[0], A[1], A[2] - .45], [B[0], B[1], B[2] - .45], [B[0], B[1], B[2] + .22], [A[0], A[1], A[2] + .22], PALE, K.PLASTER); vis.quad([A[0], A[1], A[2] + .22], [B[0], B[1], B[2] + .22], [b0[0], b0[1], b0[2] + .22], [a0[0], a0[1], a0[2] + .22], PALE, K.PLASTER); vis.quad([a0[0], a0[1], A[2] - .45], [b0[0], b0[1], B[2] - .45], [B[0], B[1], B[2] - .45], [A[0], A[1], A[2] - .45], PALE, K.PLASTER); if (!gate((a0[0] + b0[0]) / 2, (a0[1] + b0[1]) / 2, a0[2])) G[1].wall(a0, b0, a0[2] - .3, a0[2] + 1.05, PALE, 0); }
    prev = open ? s1 : null;
  }
  // brick jambs, sea-side railing on stone posts, and the odd door or window inside the niches
  for (const n of AR) for (const e of [-n.r, n.r]) { const t = n.t + e, d = Math.sign(e) * (n.v > 2 ? .6 : .42), A = out(t, .07), B = out(t + d, .07), z = A[2] - 1.25 - n.r; const [p, q] = d > 0 ? [A, B] : [B, A]; vis.quad([p[0], p[1], lowAt(clamp(t, 0, tot)) - .5], [q[0], q[1], lowAt(clamp(t, 0, tot)) - .5], [q[0], q[1], z + (d > 0 ? .2 : 0) + .1], [p[0], p[1], z + .1], n.v > 2 ? RED : RING, K.BRICK); }
  for (const { t, k, v } of AR) if (v === 1) { const a = at(L, t), b = at(R, t), l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[0] - a[0]) / l, ny = (b[1] - a[1]) / l, x = a[0] + nx * (l * .36 + .03), y = a[1] + ny * (l * .36 + .03), g = Math.max(T.height(x + nx, y + ny), 2.6); if (a[0] > 63 || g > a[2] - 4) continue; const ang = Math.atan2(nx, -ny); inst.door.push([x - ny * 1.4, y + nx * 1.4, g, ang, null, 0]); inst.small.push([x + ny * 1.3, y - nx * 1.3, g + 1.5, ang, null, .2]); if (k % 3) for (const s of [-1.1, 1.1]) inst.window.push([x - ny * s, y + nx * s, g + 4, ang, null, (k * .37 + s) % 1]); }
  // white pillars with black bases and pyramid caps, iron balusters between; edge lines and a crossing on the road
  const line = (E, d, w) => { for (let t = 0; t < tot - 1.5; t += 1.5) { const q = (t, o) => { const a = at(L, t), b = at(R, t), l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = (E ? l - o : o) / l; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + .025]; }; vis.quad(q(t, d), q(t + 1.5, d), q(t + 1.5, d + w), q(t, d + w), hex('#cfccc4'), K.ASPHALT); } }; line(0, .3, .12); line(1, .45, .12);
  { let t0 = 0; for (let t = 0; t < tot; t += .5) if (at(P, t)[0] < -40.4) t0 = t; for (let k = 0; k < 7; k++) { const q = (t, u) => { const a = at(L, t), b = at(R, t); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + .03]; }, u = .1 + k * .12; vis.quad(q(t0, u), q(t0 + 3, u), q(t0 + 3, u + .065), q(t0, u + .065), hex('#d6d3cb'), K.ASPHALT); } }
  for (let t = 1; t < tot; t += 3.3) { const c = out(t, .02), c1 = out(Math.min(tot, t + 3.3), .02), an = Math.atan2(c1[1] - c[1], c1[0] - c[0]), CAP = hex('#26282a'), l = Math.hypot(c1[0] - c[0], c1[1] - c[1]); vis.box(c[0], c[1], c[2], c[2] + .24, .52, .5, an, CAP, K.PLASTER); vis.box(c[0], c[1], c[2] + .24, c[2] + 1.02, .44, .42, an, PALE, K.PLASTER); vis.box(c[0], c[1], c[2] + 1.02, c[2] + 1.14, .58, .56, an, CAP, K.PLASTER);
    const cr = [[-.27, -.26], [.27, -.26], [.27, .26], [-.27, .26]].map(([u, v]) => [c[0] + u * Math.cos(an) - v * Math.sin(an), c[1] + u * Math.sin(an) + v * Math.cos(an), c[2] + 1.14]); cr.forEach((p, i) => vis.tri(p, cr[(i + 1) % 4], [c[0], c[1], c[2] + 1.36], CAP, K.PLASTER));
    for (let u = .4; u < l - .3; u += .17) { const k = u / l, x = c[0] + (c1[0] - c[0]) * k, y = c[1] + (c1[1] - c[1]) * k, z = c[2] + (c1[2] - c[2]) * k, ex = Math.cos(an) * .014, ey = Math.sin(an) * .014; if (gate(x, y, z)) continue; vis.quad([x - ex, y - ey, z + .12], [x + ex, y + ey, z + .12], [x + ex, y + ey, z + .95], [x - ex, y - ey, z + .95], IRON, K.PLAIN); } for (let u = 0; u < l; u += .33) { const q = (t, h) => [0, 1, 2].map((j) => c[j] + (c1[j] - c[j]) * Math.min(1, t / l) + (j === 2 ? h : 0)); if (!gate(...q(u + .16, 0))) for (const h of [.12, .95]) vis.quad(q(u, h), q(u + .33, h), q(u + .33, h + .05), q(u, h + .05), IRON, K.PLAIN); } }
  for (let i = 0; i < P.length - 1; i++) { const a = L[i], b = L[i + 1]; if (!(a[0] > 75 && a[0] < 96 && a[1] < -10 || a[0] < -45)) continue; const m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .5), at = (f) => [0, 1, 2].map((h) => a[h] + (b[h] - a[h]) * f); for (let q = 0; q < m; q++) if (!gate(...at((q + .5) / m))) parapet(at(q / m), at((q + 1) / m), G); }
}
export { IRON, WALLC, STONE, PAVE };
export const beachKind = (W) => (x, y, z) => (z < 3.6 && z > -4 && (W.beach.some((r) => inRing(x, y, r)) || (z < 1.4 && x > -29 && x < 72 && y < -36 && y > -118)) ? { k: K.SAND, c: hex('#6d6459') } : z < 0 ? { k: K.SAND, c: hex('#6d7a70') } : null);
