import * as THREE from 'three';
/** Floodlights at the foot of the cliffs, shining up the rock on winter nights. Set on the broadest steep faces round the town and coloured by the Intensity menu. */
export const FLOODS = 16;
const HUES = ['#ffa24a', '#ff6a78', '#6f8dff', '#ffb45a', '#b57aff', '#ffa24a', '#4fb8d8'], WARM = new THREE.Color('#ffa552');
/** Warm projectors on the Collegiata, lit every night whatever the intensity: where each stands and what it is turned on (x east, y north, height), and its strength. */
const WASH = [[[66, 11, 24], [80, 10, 32], .42], [[66, 2, 23], [80, 2, 33], .42], [[69, -12, 21], [79, -4, 34], .3], [[92, 27, 28], [103.5, 14, 47], .3], [[84.5, -8, 38], [90, -3.2, 44], .12],
  [[152, 92, 4], [121, 66, 12], -.42], [[146, 52, 6], [123, 42, 11], -.24]]; // below nought: the amber light on the cliff under the road
const at3 = ([x, y, z]) => new THREE.Vector3(x, z, -y);
export const floodState = { uWash: { value: 0 }, uWaP: { value: WASH.map(([p, , k]) => new THREE.Vector4(...at3(p), k)) }, uWaD: { value: WASH.map(([p, q]) => at3(q).sub(at3(p)).normalize()) }, uFlood: { value: 0 }, uFlP: { value: Array.from({ length: FLOODS }, () => new THREE.Vector4(0, -999, 0, 1)) }, uFlD: { value: Array.from({ length: FLOODS }, () => new THREE.Vector3(0, 1, 0)) }, uFlC: { value: Array.from({ length: FLOODS }, () => WARM.clone()) } };
export function placeFloods(geo, T) {
  const p = geo.attributes.position.array, q = geo.index.array, C = 14, bins = new Map(); for (let i = 0; i < q.length; i += 3) {
    const [a, b, c] = [q[i] * 3, q[i + 1] * 3, q[i + 2] * 3], u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = Math.hypot(...n); if (m < 1e-6 || Math.abs(n[1]) > m * .5) continue; const x = p[a], y = p[a + 1], z = p[a + 2]; if (y < 30 || Math.hypot(x, z) > 330) continue;
    const k = `${Math.round(x / C)},${Math.round(y / C)},${Math.round(z / C)}`, o = bins.get(k) || bins.set(k, { s: 0, x: 0, y: 0, z: 0, n: [0, 0, 0] }).get(k); o.s += m; o.x += x * m; o.y += y * m; o.z += z * m; for (let j = 0; j < 3; j++) o.n[j] += n[j]; }
  const all = [...bins.values()].map((o) => { const h = Math.hypot(o.n[0], o.n[2]) || 1; return { x: o.x / o.s, y: o.y / o.s, z: o.z / o.s, nx: o.n[0] / h, nz: o.n[2] / h, s: Math.min(o.s, 700) * (h / o.s) * Math.max(.15, (() => { const dx = 20 - o.x / o.s, dz = 170 - o.z / o.s; return (o.n[0] * dx + o.n[2] * dz) / (h * Math.hypot(dx, dz)); })()) }; }).filter((o) => o.s > 40).sort((a, b) => b.s - a.s), got = [];
  for (const o of all) { if (got.length >= FLOODS) break; if (got.some((g) => Math.hypot(g.x - o.x, (g.y - o.y) * .8, g.z - o.z) < 40)) continue; got.push(o); }
  got.sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x)); got.forEach((o, i) => { const x = o.x + o.nx * 25, z = o.z + o.nz * 25, y = Math.max(o.y - 30, T.height(x, -z) + 1.5); floodState.uFlP.value[i].set(x, y, z, 1); floodState.uFlD.value[i].set(o.x - x, Math.max(10, o.y + 12 - y), o.z - z).normalize(); }); return got.length;
}
/** level: 0 off, .5 warm light only, 1 brighter and in colours */
export function setWash(k) { floodState.uWash.value = k; }
export function setFloods(level, dark) { floodState.uFlood.value = level > 0 ? dark * (1.0 + .9 * level) : 0; const k = Math.max(0, level * 2 - 1); floodState.uFlC.value.forEach((c, i) => c.copy(WARM).lerp(new THREE.Color(HUES[i % HUES.length]), k)); }
export const FLOOD_GLSL = /* glsl */`
uniform float uFlood; uniform vec4 uFlP[${FLOODS}]; uniform vec3 uFlD[${FLOODS}], uFlC[${FLOODS}];
vec3 floodLight(vec3 P, vec3 N){ vec3 s = vec3(0.); for (int i=0;i<${FLOODS};i++){ vec3 L = uFlP[i].xyz-P; float d2 = dot(L,L); if (d2>16900.) continue; L *= inversesqrt(d2); float c = smoothstep(.12,.92,dot(-L,uFlD[i])); s += uFlC[i]*c*max(0.,dot(N,L)*.7+.3)/(1.+d2/1500.)*pow(1.-d2/16900.,2.); } return s*uFlood; }
uniform float uWash; uniform vec4 uWaP[${WASH.length}]; uniform vec3 uWaD[${WASH.length}];
vec3 washLight(vec3 P, vec3 N){ float s = 0.; for (int i=0;i<${WASH.length};i++){ vec3 L = uWaP[i].xyz-P; float d2 = dot(L,L); L *= inversesqrt(d2); s += abs(uWaP[i].w)*(uWaP[i].w<0. ? 1.6*smoothstep(25.,17.,P.y) : smoothstep(20.,28.,P.y))*smoothstep(.74,.97,dot(-L,uWaD[i]))*max(0.,dot(N,L)*.8+.2)/(1.+d2/500.)*step(-.1,dot(N,L)); } return vec3(1.,.47,.10)*s*uWash; }`;
