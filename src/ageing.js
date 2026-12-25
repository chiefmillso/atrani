import * as THREE from 'three';
import { rng } from './util.js';
// Stains that belong to one spot on a wall: rust and rain below sills and balconies, old repairs, patches of lost render. Drawn once into an atlas and multiplied over the wall.
const N = 12;
function atlas() {
  const S = 256, H = 512, c = document.createElement('canvas'); c.width = S * N; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, H); const r = rng(77);
  const streaks = (k, n, spread, rgb, a) => { for (let i = 0; i < n; i++) { const edge = r() < .55, x = S * (k + .5 + (edge ? (r() < .5 ? -1 : 1) * (spread - r() * .07) : (r() * 2 - 1) * spread)), w = 3 + r() * r() * 26, l = H * (.2 + .72 * r() * (edge ? 1 : .7)), s = g.createLinearGradient(0, 0, 0, l), q = a * (.35 + .65 * r()); s.addColorStop(0, `rgba(${rgb},${q})`); s.addColorStop(.25, `rgba(${rgb},${q * .75})`); s.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = s; g.beginPath(); g.moveTo(x - w / 2, 0); g.lineTo(x + w / 2, 0); g.lineTo(x + w * (.1 + r() * .3), l); g.lineTo(x - w * (.1 + r() * .3), l); g.fill(); } };
  g.filter = 'blur(3px)'; streaks(0, 26, .33, '96,86,72', .42); streaks(1, 14, .33, '120,92,60', .45); streaks(1, 10, .3, '84,80,74', .3); streaks(2, 46, .4, '78,74,66', .42);
  const blob = (k, cy, R, seed, ry) => { const q = rng(seed), P = []; for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283, m = R * (.62 + .22 * Math.sin(a * 2 + seed) + .14 * Math.sin(a * 5 + seed * 2) + .16 * q()); P.push([S * (k + .5) + Math.cos(a) * m, cy + Math.sin(a) * m * ry]); } g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); };
  // lost render over rubble, over brick, and a grey cement repair
  for (const [k, stone] of [[3, 0], [4, 1], [6, 0], [7, 0], [8, 1], [9, 0]]) { g.save(); g.filter = 'none'; blob(k, H / 2, S * .52, k * 7, 1.7); g.fillStyle = 'rgb(172,154,130)'; g.fill(); g.clip(); const h = stone ? 15 : 30; for (let y = 0, j = 0; y < H; y += h, j++) for (let x = -(j % 2) * (stone ? 20 : 24) - r() * (stone ? 2 : 18); x < S;) { const w = stone ? 40 : 26 + r() * 44, v = .72 + r() * .4, t = stone ? [158, 124, 102] : [160, 147, 126]; g.fillStyle = `rgb(${t.map((q) => Math.round(q * v)).join()})`; g.beginPath(); g.roundRect(S * k + x + 1.5, y + 1.5 + (stone ? 0 : r() * 3), w - 3, h - 3 - (stone ? 0 : r() * 4), stone ? 1 : 8); g.fill(); x += w; } for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(205,192,168,${.35 + r() * .5})`; g.beginPath(); g.ellipse(S * (k + r()), H * r(), 8 + r() * 26, 6 + r() * 20, r() * 3, 0, 6.3); g.fill(); } g.restore(); g.filter = 'blur(1.2px)'; blob(k, H / 2 - 2, S * .52, k * 7, 1.7); g.strokeStyle = 'rgba(70,58,46,.55)'; g.lineWidth = 4; g.stroke(); }
  for (const [k, sd, tone] of [[5, 9, '206,203,196'], [10, 14, '188,180,166'], [11, 23, '216,206,186']]) { g.save(); g.beginPath(); g.rect(S * k, 0, S, H); g.clip(); g.filter = 'blur(2px)'; blob(k, H / 2, S * .5, sd, 1.5); g.fillStyle = `rgb(${tone})`; g.fill(); g.strokeStyle = 'rgba(150,142,130,.6)'; g.lineWidth = 3; g.stroke(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
/** list: [x, y, z of the top edge, angle, width, height, cell, strength] */
function mesh(list) {
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, -.5, .012); g.setAttribute('aCell', new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap((l, i) => [l[6], l[7] * (Math.sin(i * 12.9) < 0 ? -1 : 1)])), 2));
  const m = new THREE.ShaderMaterial({ uniforms: { map: { value: atlas() } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'attribute vec2 aCell; varying vec2 vU; varying float vS; void main(){ vU=vec2(((aCell.y<0.?1.-uv.x:uv.x)*.97+.015+aCell.x)/' + N + '.,uv.y); vS=abs(aCell.y); gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vU; varying float vS; void main(){ vec3 c=texture2D(map,vU).rgb; gl_FragColor=vec4(mix(vec3(1.),c*mix(vec3(1.),c,.5),vS),1.); }' });
  const o = new THREE.InstancedMesh(g, m, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0); list.forEach((l, i) => { M.compose(new THREE.Vector3(l[0], l[2], -l[1]), Q.setFromAxisAngle(Y, l[3]), new THREE.Vector3(l[4], l[5], 1)); o.setMatrixAt(i, M); }); o.frustumCulled = false; o.renderOrder = 1; o.name = 'stains'; return o;
}
export function buildStains(inst, extra) {
  const r = rng(903), L = [], add = (k, w, h, dz, cells, p) => { for (const l of inst[k]) if (r() < p) L.push([l[0], l[1], l[2] + dz, l[3], w * (.9 + r() * .3), h * (.5 + r()), cells[Math.floor(r() * cells.length)], .45 + r() * .55]); };
  for (const k of ['window', 'closed', 'arched']) add(k, 1.75, 1.5, -.09, [0, 0, 1], .85); add('small', 1.05, 1.0, -.06, [0, 1], .8); add('tall', 1.6, 1.0, -.02, [0], .6); for (const k of ['balcony', 'lace']) add(k, 2.3, 1.7, -.17, [2], .9); add('ac', 1, 1.6, .02, [1], 1);
  return mesh([...L, ...extra]);
}
