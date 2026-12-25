import * as THREE from 'three';
/** Only what can be seen is sent to the graphics card, and only as finely as the distance can show. */
const box = new THREE.Box3(), pt = new THREE.Vector3();
const sphereOf = (pos, idx, a, b) => { box.makeEmpty(); for (let i = a; i < b; i++) box.expandByPoint(pt.fromBufferAttribute(pos, idx[i])); return box.getBoundingSphere(new THREE.Sphere()); };

/** Cuts an indexed mesh into tiles that share its vertices, so tiles out of view cost nothing. */
export function tiles(mesh, size) {
  const g = mesh.geometry, p = g.attributes.position, I = g.index.array, by = new Map();
  for (let i = 0; i < I.length; i += 3) { const k = Math.floor(p.getX(I[i]) / size) * 4096 + Math.floor(p.getZ(I[i]) / size); let l = by.get(k); if (!l) by.set(k, l = []); l.push(I[i], I[i + 1], I[i + 2]); }
  return [...by.values()].map((l) => { const q = new THREE.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(l); q.boundingSphere = sphereOf(p, l, 0, l.length); const m = new THREE.Mesh(q, mesh.material); m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; return m; });
}

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
const pick = (g, corners, place) => { const q = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) { if (a.isInstancedBufferAttribute) continue; const s = a.itemSize, d = new Float32Array(corners.length * s); corners.forEach((v, i) => { const w = place && n === 'position' ? place(v) : v; for (let k = 0; k < s; k++) d[i * s + k] = a.getComponent(w, k); }); q.setAttribute(n, new THREE.BufferAttribute(d, s)); } return q; };
const corner = (g) => (g.index ? (i) => g.index.getX(i) : (i) => i), size = (g) => (g.index ? g.index.count : g.attributes.position.count);
/** The same unit without slivers too thin to see from afar, or the faces turned to its wall. */
export function thin(g, least = .1) { const p = g.attributes.position, at = corner(g), out = []; for (let i = 0; i < size(g); i += 3) { const v = [at(i), at(i + 1), at(i + 2)]; A.fromBufferAttribute(p, v[0]); B.fromBufferAttribute(p, v[1]); C.fromBufferAttribute(p, v[2]); const l = Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)); N.subVectors(B, A).cross(C.sub(A)); const d = N.length(); if (d / l < least || N.z < -.95 * d) continue; out.push(...v); } return pick(g, out); }
/** The same shape with corners closer than `cell` drawn together. */
export function coarse(g, cell) { const p = g.attributes.position, at = corner(g), rep = new Map(), id = (v) => { const k = [p.getX(v), p.getY(v), p.getZ(v)].map((c) => Math.round(c / cell)).join(); if (!rep.has(k)) rep.set(k, v); return rep.get(k); }, out = [], seen = new Set(); for (let i = 0; i < size(g); i += 3) { const v = [at(i), at(i + 1), at(i + 2)], r = v.map(id); if (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) continue; const k = [...r].sort((a, b) => a - b).join(); if (seen.has(k)) continue; seen.add(k); out.push(...v); } return pick(g, out, id); }

/** Repeated units (windows, shutters, plants, cars), kept by area. `live` holds what this view needs; `twins` holds everything, for casting shadows. */
export class Crowd {
  constructor(reach = 1) { this.reach = reach; this.live = new THREE.Group(); this.twins = new THREE.Group(); this.twins.visible = false; this.kinds = []; this.small = []; this.fine = []; this.at = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3(); this.fov = 0; this.wet = null; }
  /** far: simpler unit used beyond `lod` metres; max: not drawn at all beyond this; shade: unit that casts the shadow; mirror: worth reflecting in the sea */
  add(mesh, { far = null, lod = Infinity, max = Infinity, area = 40, shade = null, mirror = true } = {}) {
    const n = mesh.count, src = [['instanceMatrix', mesh.instanceMatrix]], by = new Map(); if (mesh.instanceColor) src.push(['instanceColor', mesh.instanceColor]); for (const [k, a] of Object.entries(mesh.geometry.attributes)) if (a.isInstancedBufferAttribute) src.push([k, a]);
    const e = mesh.instanceMatrix.array; for (let i = 0; i < n; i++) { const k = Math.floor(e[i * 16 + 12] / area) * 4096 + Math.floor(e[i * 16 + 14] / area); let l = by.get(k); if (!l) by.set(k, l = []); l.push(i); }
    const order = [...by.values()].flat(), data = src.map(([k, a]) => { const s = a.itemSize, d = new Float32Array(n * s); order.forEach((o, i) => { for (let q = 0; q < s; q++) d[i * s + q] = a.array[o * s + q]; }); return [k, s, d]; }), M = data[0][2];
    mesh.geometry.computeBoundingSphere(); const ball = mesh.geometry.boundingSphere, R = ball.radius + ball.center.length(), cells = []; let i0 = 0;
    for (const l of by.values()) { let big = 0; box.makeEmpty(); for (let i = i0; i < i0 + l.length; i++) { box.expandByPoint(pt.set(M[i * 16 + 12], M[i * 16 + 13], M[i * 16 + 14])); for (const c of [0, 4, 8]) big = Math.max(big, Math.hypot(M[i * 16 + c], M[i * 16 + c + 1], M[i * 16 + c + 2])); } const s = box.getBoundingSphere(new THREE.Sphere()); s.radius += R * big; cells.push({ s, a: i0, n: l.length }); i0 += l.length; }
    const all = new THREE.Sphere().copy(cells[0].s); for (const c of cells) all.union(c.s);
    const make = (geo, still) => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(geo.attributes)) if (!a.isInstancedBufferAttribute) g.setAttribute(k, a); if (geo.index) g.setIndex(geo.index); const m = new THREE.InstancedMesh(g, mesh.material, 0), attrs = data.map(([k, s, d]) => { const a = new THREE.InstancedBufferAttribute(still ? d : new Float32Array(d.length), s); if (!still) a.setUsage(THREE.DynamicDrawUsage); if (k.startsWith('instance')) m[k] = a; else g.setAttribute(k, a); return { a, s, d }; }); m.boundingSphere = all; m.receiveShadow = mesh.receiveShadow; m.renderOrder = mesh.renderOrder; m.name = mesh.name; m.frustumCulled = still; m.count = still ? n : 0; m.visible = still; (still ? this.twins : this.live).add(m); return { m, attrs, was: '' }; };
    const near = make(mesh.geometry), away = far && make(far); if (mesh.castShadow) make(shade || mesh.geometry, true).m.castShadow = true;
    this.kinds.push({ cells, near, away, lod: lod * this.reach, max: max * this.reach }); if (!mirror) this.small.push(near.m, ...(away ? [away.m] : []));
  }
  /** A static mesh of thin detail, dropped when all of it is further than `max`. */
  detail(mesh, max) { this.fine.push([mesh, mesh.geometry.boundingSphere, max * this.reach]); this.small.push(mesh); }
  update(cam, wet, force) {
    cam.updateMatrixWorld(); cam.getWorldDirection(pt); if (!force && wet === this.wet && cam.fov === this.fov && cam.aspect === this.aspect && this.at.distanceToSquared(cam.position) < 4 && this.dir.dot(pt) > .9945) return; // under 6 degrees and 2 m: the margin covers it
    this.at.copy(cam.position); this.dir.copy(pt); this.fov = cam.fov; this.aspect = cam.aspect; this.wet = wet;
    const c = this.cam ||= new THREE.PerspectiveCamera(), t = Math.tan(cam.fov * Math.PI / 360), pad = Math.tan(.16); c.fov = 360 / Math.PI * Math.atan((t + pad) / (1 - Math.min(.8, t * pad))); const h = t * cam.aspect; c.aspect = (h + pad) / (1 - Math.min(.8, h * pad)) / Math.tan(c.fov * Math.PI / 360); c.near = .1; c.far = 15000; c.updateProjectionMatrix(); c.position.copy(cam.position); c.quaternion.copy(cam.quaternion); c.updateMatrixWorld();
    const F = (this.F ||= new THREE.Frustum()).setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)), s = new THREE.Sphere(), zoom = .6 / t, P = cam.position;
    for (const k of this.kinds) { const near = [], away = []; for (const q of k.cells) { s.copy(q.s); s.radius += 2; const d = (P.distanceTo(s.center) - s.radius) / zoom; if (d > k.max) continue; let on = F.intersectsSphere(s); if (!on && wet) { s.center.y *= -1; on = F.intersectsSphere(s); } if (on) (k.away && d > k.lod ? away : near).push(q); } this.fill(k.near, near); if (k.away) this.fill(k.away, away); }
    for (const [m, b, max] of this.fine) m.visible = (P.distanceTo(b.center) - b.radius) / zoom < max;
  }
  fill(t, cells) { const key = cells.map((c) => c.a).join(); if (key === t.was) return; t.was = key; let n = 0; for (const c of cells) { for (const { a, s, d } of t.attrs) a.array.set(d.subarray(c.a * s, (c.a + c.n) * s), n * s); n += c.n; } t.m.count = n; t.m.visible = n > 0; if (n) for (const { a, s } of t.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, n * s); a.needsUpdate = true; } }
  /** Runs f with every unit present, whatever the view. */
  whole(f) { const was = this.fine.map(([m]) => m.visible); this.live.visible = false; this.twins.visible = true; for (const [m] of this.fine) m.visible = true; f(); this.live.visible = true; this.twins.visible = false; this.fine.forEach(([m], i) => (m.visible = was[i])); }
}
