import * as THREE from 'three';
// Surf on the beach. A map of the distance to the waterline steers the swell, so waves turn parallel to the shore, slow down, steepen, break and run up the sand.
const X0 = -62, Y0 = -152, NX = 196, NY = 134; // one metre cells
export function shoreMap(T, river) {
  const h = (x, y) => T.height(x, y), P = [], inRiver = (x, y) => river.some((q, i) => { if (!i || x > 21) return false; const p = river[i - 1], dx = q[0] - p[0], dy = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t) < 8.5; });
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const x = X0 + i, y = Y0 + j, a = h(x, y); for (const [u, v] of [[1, 0], [0, 1]]) { const b = h(x + u, y + v); if ((a < 0) === (b < 0)) continue; const t = a / (a - b), px = x + u * t, py = y + v * t; if (inRiver(px, py)) continue; const s = Math.hypot(h(px + 2.5, py) - h(px - 2.5, py), h(px, py + 2.5) - h(px, py - 2.5)) / 5; P.push([px, py, s < .34 ? 1 : 0, .34 * Math.sin(px * .047 + py * .061) + .16 * Math.sin(px * .121 - py * .102 + 1.3)]); } }
  let F = new Float32Array(NX * NY * 4); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const x = X0 + i, y = Y0 + j; let m = 1e9, W = 0, b = 0, o = 0; for (const p of P) m = Math.min(m, (p[0] - x) ** 2 + (p[1] - y) ** 2); m = Math.sqrt(m); for (const p of P) { const e = Math.hypot(p[0] - x, p[1] - y) - m; if (e > 5) continue; const w = Math.exp(-e * 1.1); W += w; b += p[2] * w; o += p[3] * w; } F.set([(h(x, y) < 0 ? 1 : -1) * m, b / W, o / W, 0], (j * NX + i) * 4); }
  for (let k = 0; k < 2; k++) { const G = F.slice(); for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) for (let c = 0; c < 3; c++) { let s = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) s += F[((j + v) * NX + i + u) * 4 + c]; G[(j * NX + i) * 4 + c] = s / 9; } F = G; }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const o = (j * NX + i) * 4, x = X0 + i, y = Y0 + j, e = Math.min(1, Math.min(i, j, NX - 1 - i, NY - 1 - j) / 8); F[o + 1] *= e * (inRiver(x, y) ? 0 : 1); F[o + 3] = F[o + 1] > .12 && F[o] > -9.5 && F[o] < 22 ? 1 : 0; }
  // a fine sheet of water over the surf zone, dense enough to carry the shape of a breaking wave
  const S = .5, pos = [], idx = [], id = new Map(), v = (a, b) => { const k = a * 1e4 + b; if (!id.has(k)) { id.set(k, pos.length / 3); pos.push(X0 + a * S, 0, -(Y0 + b * S)); } return id.get(k); }; for (let b = 0; b < (NY - 1) / S; b++) for (let a = 0; a < (NX - 1) / S; a++) { const i = Math.round((a + .5) * S), j = Math.round((b + .5) * S); let on = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) on |= F[(Math.min(NY - 1, Math.max(0, j + q)) * NX + Math.min(NX - 1, Math.max(0, i + p))) * 4 + 3]; if (!on) continue; const A = v(a, b), B = v(a + 1, b), C = v(a, b + 1), E = v(a + 1, b + 1); idx.push(A, B, E, A, E, C); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const H = Uint16Array.from(F, (n) => THREE.DataUtils.toHalfFloat(n)), t = new THREE.DataTexture(H, NX, NY, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { tex: t, geometry: g };
}
/** Set by the weather: size of the breakers, and how many metres up the sand they reach. */
export const surfSize = { uSurfK: { value: 1 }, uRun: { value: 3.1 } };
export const SURF = /* glsl */`
uniform float uSurfK,uRun; uniform sampler2D uShore; const float TW = 6.8;
vec4 shoreAt(vec2 mp){ vec2 q=(mp-vec2(${X0}.,${Y0}.)+.5)/vec2(${NX}.,${NY}.); if(q.x<.005||q.y<.005||q.x>.995||q.y>.995) return vec4(99.,0.,0.,0.); return texture2D(uShore,q); }
float sh1(float n){ return fract(sin(n*91.345+4.1)*47453.545); }
float phase(vec4 s,float t){ return t/TW+s.z*2.2+1.15*log(1.+max(s.x,-3.)/9.); }
/** x: signed place on the wave (below 0 is its shoreward face), y: its size */
vec2 waveAt(vec4 s,float t){ float ph=phase(s,t), id=floor(ph+.5); return vec2(ph-id, .5+.5*sh1(id)); }
float runup(vec4 s,float t,out float k,out float size){ float ph=t/TW+s.z*2.2-.02, id=floor(ph); k=ph-id; size=.5+.5*sh1(id); return smoothstep(0.,.24,k)*(1.-smoothstep(.24,.98,k)); }
float surf(vec4 s,float t,out float crest){ vec2 w=waveAt(s,t); float br=smoothstep(7.5,3.,s.x); // the face steepens as it nears the sand, then collapses into a low roller
  crest = w.x<0. ? exp(-pow(w.x/mix(.075,.030,smoothstep(14.,6.,s.x)),2.)) : exp(-pow(w.x/.14,2.)); float a=.38*uSurfK*w.y*smoothstep(21.,8.,s.x)*smoothstep(-1.,4.5,s.x)*mix(1.,.62,br); float k,z,r=runup(s,t,k,z);
  return s.y*(crest*a + (.40*uSurfK*z*r-.09)*smoothstep(8.,.5,s.x)*smoothstep(-uRun,1.1-uRun,s.x)) - .25*smoothstep(1.1-uRun,-uRun,s.x)*s.y; }`;
