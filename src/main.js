import '@fontsource/alegreya-sans/latin-400.css'; import '@fontsource/alegreya-sans/latin-500.css'; import '@fontsource/alegreya-sans-sc/latin-400.css'; import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ScenePass } from './scenepass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Terrain, buildStreets, beachKind } from './world.js';
import { buildBuildings, instanceUnits, newUnits } from './buildings.js';
import { buildLandmarks } from './landmarks.js';
import { buildDetails } from './details.js';
import { buildTown } from './town.js';
import { buildDogi, tintDogi } from './dogi.js';
import { buildHead } from './townhead.js';
import { buildWalkway, buildAttic, buildVeliero } from './walkway.js';
import { buildProps, vegetation, CLUSTER } from './props.js';
import { makeMaterial, shared, buildLampField, K } from './materials.js';
import { Sky, sunDirection, atmosphere } from './sky.js';
import { Ocean } from './water.js';
import { Walker } from './player.js';
import { Boat } from './boat.js';
import { Ambience } from './audio.js';
import { bigMap } from './bigmap.js';
import { buildStains } from './ageing.js';
import { fleetMeshes } from './vehicles.js';
import { PLACES, NOTES } from './places.js';
import { Soup, clamp, inRing, smooth, rng } from './util.js';

const $ = (s) => document.querySelector(s), params = new URLSearchParams(location.search);
const Q = { low: { pr: 1, refl: 512, shadow: 2048, ao: false, lamps: 4, msaa: 2 }, medium: { pr: 1.25, refl: 1024, shadow: 4096, ao: false, lamps: 8, msaa: 4 }, high: { pr: 2, refl: 1536, shadow: 4096, ao: true, lamps: 8, msaa: 4 } };
const store = { get: (k) => { try { return localStorage.getItem('atrani.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('atrani.' + k, v); } catch { /* private mode */ } } };
let quality = params.get('q') || store.get('quality') || (matchMedia('(pointer: coarse)').matches ? 'low' : 'medium'); if (!Q[quality]) quality = 'medium';
const S = { mode: 'boat', hour: +(params.get('t') ?? 17.6), run: false, yaw: 0, pitch: 0, fly: new THREE.Vector3(120, 60, 160), muted: false, started: false, look: 0, hold: 0, frozen: params.has('freeze') };
{ const b = $('#built'), d = new Date(b.dateTime); if (!isNaN(d)) { b.textContent = d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); b.title = d.toISOString(); } } // when this version was built
const progress = (p) => { $('#load i').style.width = p + '%'; return new Promise((r) => setTimeout(r, 0)); };

const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), powerPreference: 'high-performance', antialias: false });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.AgXToneMapping; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .12, 15000); scene.fog = new THREE.FogExp2(0xffffff, 1e-4); camera.rotation.order = 'YXZ';
const sun = new THREE.DirectionalLight(); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -270, right: 270, top: 230, bottom: -230, near: 50, far: 1500 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .22; scene.add(sun, sun.target); sun.target.position.set(-30, 20, 0);
const fill = new THREE.HemisphereLight('#efe6d8', '#bfa88a', 0); scene.add(fill); // light bounced off pale walls and paving
const sky = new Sky(); scene.add(sky.mesh); const pm = new THREE.PMREMGenerator(renderer); let envRT;

const base = import.meta.env.BASE_URL, get = async (u) => { const r = await fetch(base + u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r; };
const W = await (await get('data/world.json')).json(); await progress(25); const bin = await new Response((await get('data/terrain.dat')).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), T = new Terrain(W.terrain, bin); await progress(40);

// ---- static world ----
const cfg = Q[quality], solid = makeMaterial({ side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }, { lamps: cfg.lamps }), ground = makeMaterial({}, { lamps: cfg.lamps });
const vis = new Soup(), col = new Soup(); const inst = newUnits(); tintDogi(W); buildStreets(W, T, vis, col, inst); await progress(50); buildBuildings(W, T, vis, col, inst); await progress(62); buildLandmarks(W, T, vis, col, inst); buildHead(W, vis, col); W.lamps.push(...W.special.birecto.lamps); buildProps(W, T, vis, col); buildDetails(W, T, vis, col, inst); buildTown(W, T, vis, col); buildDogi(W, T, vis, col, inst); buildWalkway(W, vis, col); buildAttic(vis); buildVeliero(vis);
const town = new THREE.Mesh(vis.geometry(true), solid); town.castShadow = town.receiveShadow = true; scene.add(town);
const [cx0, cy0, cx1, cy1] = T.bounds('core'), [mx0, my0, mx1, my1] = T.bounds('mid');
const hole = new Uint8Array(bin, W.rock.hole.offset, W.rock.hole.n); const core = new THREE.Mesh(T.mesh('core', (a, b) => { const i = Math.round((a - cx0) / 2), j = Math.round((b - cy0) / 2), n = T.g.core.nx; return hole[j * n + i] && hole[j * n + i + 1] && hole[(j + 1) * n + i] && hole[(j + 1) * n + i + 1]; }, beachKind(W)), ground), rock = new THREE.Mesh(T.rock(W.rock, bin), ground), mid = new THREE.Mesh(T.mesh('mid', (a, b, c, d) => a >= cx0 + 1 && b >= cy0 + 1 && c <= cx1 - 1 && d <= cy1 - 1), ground), far = new THREE.Mesh(T.mesh('far', (a, b, c, d) => a >= mx0 + 5 && b >= my0 + 5 && c <= mx1 - 5 && d <= my1 - 5), ground);
core.castShadow = mid.castShadow = rock.castShadow = true; for (const m of [core, rock, mid, far]) { m.receiveShadow = m !== far; scene.add(m); } await progress(72);
const unitMat = makeMaterial({ roughness: .75, side: THREE.DoubleSide }, { lamps: 4, surface: false }); const obc = unitMat.onBeforeCompile;
unitMat.onBeforeCompile = (s) => { obc(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit,aSeed; varying float vLit,vSeed; varying vec3 vLp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit=aLit; vSeed=aSeed; vLp=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit,vSeed; uniform float uAwake; varying vec3 vLp; vec3 shopIn(vec2 p,float s){ vec2 g=vec2(p.x*4.6,p.y*2.6),c=floor(g),f=fract(g); float h=fract(sin(dot(c+s*31.,vec2(12.9898,78.233)))*43758.5453),k=fract(h*57.3); vec3 q=mix(vec3(.75,.55,.32),k<.33?vec3(.72,.2,.13):k<.6?vec3(.25,.42,.2):vec3(.85,.78,.62),.65)*(.35+.9*h); float w=.5-.36*fract(h*9.1); q*=step(w*.5,f.x)*step(f.x,1.-w*.5)*step(.12,f.y)*step(f.y,.35+.5*fract(h*23.)); q+=vec3(.16,.11,.07); q*=mix(.5,1.5,smoothstep(.6,2.4,p.y)); return p.y<.55?vec3(.1,.07,.05):q; }').replace('#include <color_fragment>', '#include <color_fragment>\n if(vLit>1.2) diffuseColor.rgb=mix(diffuseColor.rgb*.5,shopIn(vLp.xy,vSeed)*.4,.75); float cu=0.,cv=0.; if(vLit>.5&&vLit<1.2){ float q=fract(vSeed*7.31),w=q<.25?0.:q<.8?.1+.34*fract(vSeed*23.7):.62,sw=.02*sin(vLp.y*3.+vSeed*40.); cu=smoothstep(w+.012,w-.012,.52-abs(vLp.x)+sw)*step(.001,w); cv=.72+.28*sin(vLp.x*58.+sin(vLp.y*2.+vSeed*9.)*1.5); vec3 cl=fract(vSeed*3.7)<.75?vec3(.74,.71,.64):vec3(.62,.50,.36); diffuseColor.rgb=mix(vec3(.030,.032,.034)*(1.+1.6*smoothstep(1.4,.1,vLp.y)),cl*cv*.62,cu*.85); }').replace('float roughnessFactor = roughness;', '').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if(vLit>.5) roughnessFactor=mix(.12,.5,cu*.7);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if(vLit>.5){ float on=step(vSeed, vLit>1.2?.9*uAwake*uAwake:.42*uLampOn*uAwake); totalEmissiveRadiance += on*uLampOn*(vLit>1.2?shopIn(vLp.xy,vSeed)*2.6:mix(vec3(.30,.27,.23)*(.5+.9*smoothstep(.1,1.7,vLp.y))+vec3(1.4)*smoothstep(.2,.03,length(vLp.xy-vec2((fract(vSeed*5.3)-.5)*.5,1.25))),vec3(.95,.88,.76)*cv*(.55+.5*smoothstep(0.,1.4,vLp.y)),cu))*mix(vec3(1.,.55,.22),vec3(1.,.78,.5),fract(vSeed*17.))*(.5+fract(vSeed*41.))*(vLit>1.2?.55:.8)*mix(.35,1.1,texture2D(uNoise,vWPos.xy*.21+vWPos.zy*.17).r); }'); }; unitMat.customProgramCacheKey = () => 'unit';
for (const m of instanceUnits(inst, unitMat)) scene.add(m); scene.add(buildStains(inst, W.stains)); for (const m of fleetMeshes(W)) scene.add(m);
const veg = vegetation(W, T, makeMaterial({ roughness: 1 }, { lamps: 4, surface: false, wind: true })); veg.forEach((m) => scene.add(m)); await progress(80);

// ---- lamps ----
{ const nx = 200, ny = 225, st = 2, x0 = -200, y0 = -250, h = new Float32Array(nx * ny), cv = new Float32Array(nx * ny); for (const b of W.buildings) { const r = b.r[0], xs = r.map((p) => p[0]), ys = r.map((p) => p[1]); for (let j = Math.max(0, Math.floor((Math.min(...ys) - y0) / st)); j < Math.min(ny, (Math.max(...ys) - y0) / st); j++) for (let i = Math.max(0, Math.floor((Math.min(...xs) - x0) / st)); i < Math.min(nx, (Math.max(...xs) - x0) / st); i++) if (inRing(x0 + (i + .5) * st, y0 + (j + .5) * st, r)) { cv[j * nx + i] = 1; h[j * nx + i] = b.top; } }
  const d = new Uint16Array(nx * ny * 4), R = 3; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = 0, c = 0, n = 0; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const I = i + a, J = j + b; n++; if (I < 0 || J < 0 || I >= nx || J >= ny) continue; const o = J * nx + I; s += h[o] * cv[o]; c += cv[o]; } d[(j * nx + i) * 4] = THREE.DataUtils.toHalfFloat(c ? s / c : -50); d[(j * nx + i) * 4 + 1] = THREE.DataUtils.toHalfFloat(c / n); }
  for (const [R, half, up] of [[W.special.birecto.road, 4, 4.5], [W.special.beachway.road, 4, 4.5], [[[7.5, -1.5, 4.6], [9.98, -11.25, 3.58]], 3, 4.2], [W.special.tunnel.p, 6, 7.2]]) { const len = [0], X = R.map((p) => p[0]), Y = R.map((p) => p[1]), bb = [Math.min(...X) - 9, Math.max(...X) + 9, Math.min(...Y) - 9, Math.max(...Y) + 9]; R.forEach((p, i) => i && len.push(len[i - 1] + Math.hypot(p[0] - R[i - 1][0], p[1] - R[i - 1][1]))); const tot = len.at(-1); // daylight fades with distance from the tunnel mouths
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = -200 + (i + .5) * 400 / nx, y = -250 + (j + .5) * 450 / ny; if (x < bb[0] || x > bb[1] || y < bb[2] || y > bb[3]) continue; let bd = 1e9, bs = 0, bz = 0;
      for (let k = 1; k < R.length; k++) { const a = R[k - 1], b = R[k], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy; if (l2 < 1e-6) continue; const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)), q = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); if (q < bd) { bd = q; bs = len[k - 1] + t * (len[k] - len[k - 1]); bz = a[2] + (b[2] - a[2]) * t; } }
      const o = (j * nx + i) * 4, dep = Math.max(0, Math.min(bs, tot - bs) - .8); if (bd > half + 3) continue; if (bd < half) d[o + 2] = THREE.DataUtils.toHalfFloat((half > 5 ? .74 : .8) * (1 - Math.exp(-dep / (half > 5 ? 7 : 3.5)))); d[o + 3] = THREE.DataUtils.toHalfFloat(bz + up); } }
  buildLampField(W.lamps, { data: d, nx, ny }); }
const glow = (() => { const p = [], k = [], hs = []; for (const l of W.lamps) { if (l[5] === 1 || l[5] === 3) { const a0 = Math.atan2(l[4], l[3]); for (const [r, h, a] of CLUSTER) { p.push(l[0] + (a === undefined ? 0 : Math.cos(a0 + a) * r), l[2] + h + .3, -(l[1] + (a === undefined ? 0 : Math.sin(a0 + a) * r))); k.push(.8); } } else { p.push(l[0], l[2] + (l[5] === 0 ? 0 : -.02), -l[1]); k.push(l[5] === 5 ? .28 : l[5] === 6 ? .4 : .9); } } const r = rng(5); for (const b of W.buildings) if (!b.t && r() < .5) { const q = b.r[0][0]; p.push(q[0], b.g + 4, -q[1]); hs[k.length] = r() * .98 + .02; k.push(.8); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(k, 1)); g.setAttribute('house', new THREE.Float32BufferAttribute(k.map((_, i) => hs[i] || 0), 1)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { awake: shared.uAwake, on: shared.uLampOn, h: { value: 900 } }, vertexShader: 'attribute float k,house; uniform float awake; varying float vk; varying float vf; uniform float h,on; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); v.z+=.25; gl_Position=projectionMatrix*v; float s=.42*k*h/-v.z; vf=min(1.,s/2.2); gl_PointSize=on<.02||house>awake?0.:max(2.2,s); vk=k; }', fragmentShader: 'varying float vk,vf; uniform float on; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.,.68,.34)*on*vk*9.*exp(-d*d*4.)*sqrt(vf),1.); }' }); const q = new THREE.Points(g, m); q.frustumCulled = false; scene.add(q); return q; })();

const ocean = new Ocean(T, W.special.river, cfg.refl); ocean.u.uNoise.value = shared.uNoise.value; shared.uGnd.value = ocean.u.uCore.value; shared.uGndBox.value.copy(ocean.u.uCB.value); scene.add(ocean.mesh);
const boatMat = makeMaterial({ roughness: .45 }, { lamps: 4, surface: false }); boatMat.side = THREE.DoubleSide; const boat = new Boat(boatMat, T); scene.add(boat.mesh);
const moored = [[30, -92, .4], [52, -74, 1.9], [74, -96, 2.6], [22, -112, .9], [92, -70, -.4], [-38, -168, 1.2], [-46, -176, 1.3], [-52, -186, 1.1], [-12, -164, 1.3], [2, -160, 1.4], [16, -156, 1.2], [-58, -197, 1.2], [30, -152, 1.3]].map(([x, y, h], i) => { const b = new Boat(boatMat, T); b.x = x; b.z = -y; b.h = h; b.mesh.position.set(x, 0, -y); scene.add(b.mesh); return b; }); await progress(88);
const rockCol = rock.geometry.toNonIndexed(); const colGeo = mergeGeometries([col.geometry(), rockCol]); const walker = new Walker(colGeo, T), sound = new Ambience(); await progress(96);

// ---- post ----
const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })); comp.addPass(new ScenePass(scene, camera, { samples: cfg.msaa, ao: cfg.ao }));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .22, .55, 1.0); comp.addPass(bloom); comp.addPass(new OutputPass());
function resize() { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, Q[quality].pr); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); comp.setPixelRatio(pr); comp.setSize(w, h); camera.aspect = w / h; camera.fov = w < h ? 76 : 62; camera.updateProjectionMatrix(); glow.material.uniforms.h.value = h * pr * .8; } addEventListener('resize', resize); resize();
sun.shadow.mapSize.set(cfg.shadow, cfg.shadow);

// the clock over the piazza keeps the time shown on the slider
const hands = (() => { const c = W.special.birecto.clock, g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#1d1b19', roughness: .6 }), hand = (len, tail, w, z) => { const q = new THREE.Shape([[-w / 2, -tail], [w / 2, -tail], [w * .62, len * .55], [0, len], [-w * .62, len * .55]].map((p) => new THREE.Vector2(...p))), o = new THREE.Mesh(new THREE.ShapeGeometry(q), m); o.position.z = z; g.add(o); return o; };
  g.position.set(c.at[0], c.at[2], -c.at[1]); g.rotation.y = c.a; const r = { hour: hand(.54, .1, .085, 0), minute: hand(.84, .14, .055, .008) }; scene.add(g); return r; })();
function setHands() { hands.minute.rotation.z = -(S.hour % 1) * Math.PI * 2; hands.hour.rotation.z = -(S.hour % 12) / 12 * Math.PI * 2; }

let lastHour = -9;
function applyTime(force) {
  if (!force && Math.abs(S.hour - lastHour) < .02) { setHands(); return; } lastHour = S.hour; const d = sunDirection(S.hour), el = Math.asin(d.y) * 57.3, A = atmosphere(el); sky.update(d, A);
  const night = A.night, moon = sky.u.uMoon.value; const useMoon = el < -5; sun.position.copy(useMoon ? moon : d).multiplyScalar(700).add(sun.target.position); if (!useMoon && d.y < .03) sun.position.y = sun.target.position.y + 21; sun.color.copy(useMoon ? new THREE.Color('#9db4e0') : A.sun); sun.intensity = useMoon ? .16 * smooth(-5, -11, el) : A.sunI;
  scene.environmentIntensity = A.amb * .78; fill.intensity = .5 * smooth(-4, 12, el); const old = envRT; envRT = pm.fromScene(sky.envScene, 0, .1, 10); scene.environment = envRT.texture; old?.dispose();
  scene.fog.color.copy(A.horizon).lerp(A.zenith, .25); scene.fog.density = 1.05e-4; ocean.u.uFogC.value.copy(scene.fog.color); ocean.u.uFogD.value = 1.05e-4; ocean.u.uSun.value.copy(useMoon ? moon : d).normalize(); ocean.u.uSunC.value.copy(sun.color).multiplyScalar(useMoon ? .12 : A.sunI); ocean.u.uAmb.value = THREE.MathUtils.lerp(clamp(.18 + el / 26, .1, 1), .035, night);
  shared.uNight.value = night; { const h = S.hour % 24; shared.uAwake.value = h > 12 ? 1 : h < 4.5 ? 1 - .93 * smooth(0, 1.75, h) : .07 + .93 * smooth(4.5, 7, h); } setHands(); shared.uLampOn.value = S.hour > 12 ? smooth(2.5, -1.5, el) : smooth(-1, -4.5, el); renderer.toneMappingExposure = THREE.MathUtils.lerp(1.0, 1.9, night) * (1 + .85 * Math.exp(-(((el + 1) / 5) ** 2))); bloom.strength = .08 + night * .07; bloom.threshold = 1.9 - night * .9; renderer.shadowMap.needsUpdate = true;
  const h = Math.floor(S.hour % 24), m = Math.floor((S.hour % 1) * 60); $('#clock').value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; $('#hour').value = S.hour;
}

// ---- controls ----
const keys = new Set(), key = (...k) => k.some((x) => keys.has(x)), stick = { x: 0, y: 0 };
addEventListener('keydown', (e) => { if (e.target.matches('input,select')) return; keys.add(e.code); if (e.code === 'KeyE') board(); if (e.code === 'KeyI' && !e.repeat && !e.ctrlKey && !e.metaKey) setInvert(!invertY); if (e.code === 'KeyH') $('#hud').hidden = !$('#hud').hidden; if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const view = $('#view'); let drag = null, invertY = store.get('invertY') === '1'; const mouseY = (dy) => (invertY ? -dy : dy);   // mouse only: touch dragging keeps its direction
function setInvert(v) { invertY = v; store.set('invertY', v ? '1' : '0'); $('#invert').setAttribute('aria-pressed', v); $('#invert').textContent = v ? 'Mouse Y inverted' : 'Mouse Y normal'; }
const look = (dx, dy) => { S.yaw -= dx * .0024; S.pitch = clamp(S.pitch - dy * .0024, -1.45, 1.45); };
view.addEventListener('pointerdown', (e) => { view.focus(); if (e.pointerType === 'mouse' && !params.has('nolock')) view.requestPointerLock?.()?.catch?.(() => {}); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; }); addEventListener('pointermove', (e) => { if (document.pointerLockElement === view) look(e.movementX, mouseY(e.movementY)); else if (drag?.id === e.pointerId) { const dy = (e.clientY - drag.y) * -1.6; look((e.clientX - drag.x) * -1.6, e.pointerType === 'mouse' ? mouseY(dy) : dy); drag.x = e.clientX; drag.y = e.clientY; } }); addEventListener('pointerup', (e) => { if (drag?.id === e.pointerId) drag = null; });
{ const s = $('#stick'), k = s.firstElementChild; const mv = (e) => { const b = s.getBoundingClientRect(); let x = (e.clientX - b.left) / b.width * 2 - 1, y = (e.clientY - b.top) / b.height * 2 - 1; const l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; k.style.transform = `translate(${stick.x * 36}px,${stick.y * 36}px)`; }; s.addEventListener('pointerdown', (e) => { s.setPointerCapture(e.pointerId); mv(e); }); s.addEventListener('pointermove', (e) => s.hasPointerCapture(e.pointerId) && mv(e)); s.addEventListener('pointerup', () => { stick.x = stick.y = 0; k.style.transform = ''; }); }
function setMode(m) { if (m === S.mode && S.started) return; if (m === 'walk' && S.mode !== 'walk') { walker.set(16, 6, -6); } if (m === 'fly') S.fly.copy(camera.position); if (m === 'boat') S.yaw = 0; S.mode = m; ui(); }
function goto(p) { S.mode = p.mode; const [x, y, z] = p.at; if (p.mode === 'boat') { boat.x = x; boat.z = -y; boat.v = 0; boat.h = Math.atan2(-(p.look[0] - x), p.look[1] - y); boat.mesh.rotation.y = boat.h; S.yaw = 0; S.pitch = .06; } else { if (p.mode === 'walk') { walker.set(x, z ?? T.height(x, y) + 8, -y); if (p.y) walker.p.y = p.y; } else S.fly.set(x, z, -y); const e = p.mode === 'walk' ? walker.p.clone().setY(walker.p.y + 1.66) : S.fly; S.yaw = Math.atan2(-(p.look[0] - e.x), p.look[1] + e.z); S.pitch = Math.atan2(p.look[2] - e.y, Math.hypot(p.look[0] - e.x, p.look[1] + e.z)); } ui(); }
function board() { if (S.mode === 'boat') { let best = null; for (let r = 3; r < 26 && !best; r += 1.5) for (let a = 0; a < 6.28; a += .3) { const x = boat.x + Math.cos(a) * r, z = boat.z + Math.sin(a) * r, h = T.height(x, -z); if (h > .1 && h < 3.5) { best = [x, z]; break; } } if (!best) return; const y = S.yaw + boat.h; S.mode = 'walk'; walker.set(best[0], 5, best[1]); S.yaw = y; } else if (S.mode === 'walk' && nearBoat()) { S.mode = 'boat'; S.yaw = 0; } ui(); }
const nearBoat = () => Math.hypot(walker.p.x - boat.x, walker.p.z - boat.z) < 26 && walker.p.y < 4;
const nearShore = () => { for (let a = 0; a < 6.28; a += .5) for (const r of [8, 16, 24]) { const h = T.height(boat.x + Math.cos(a) * r, -(boat.z + Math.sin(a) * r)); if (h > .1 && h < 3.5) return true; } return false; };
function ui() { document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === S.mode)); }
document.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { if (b.dataset.mode === 'boat' && Math.hypot(boat.x, boat.z) > 900) goto(PLACES[1]); else setMode(b.dataset.mode); view.focus(); }));
$('#hour').oninput = (e) => { S.hour = +e.target.value % 24; applyTime(); }; $('#play').onclick = (e) => { S.run = !S.run; e.target.setAttribute('aria-pressed', S.run); e.target.textContent = S.run ? 'Pause time' : 'Run time'; };
PLACES.forEach((p) => $('#places').add(new Option(p.name, p.id))); $('#places').onchange = (e) => { goto(PLACES.find((p) => p.id === e.target.value)); e.target.value = ''; view.focus(); };
setInvert(invertY); $('#invert').onclick = () => setInvert(!invertY); $('#quality').value = quality; $('#quality').onchange = (e) => { store.set('quality', e.target.value); const u = new URL(location); u.searchParams.delete('q'); location.replace(u); }; $('#sound').onclick = (e) => { S.muted = !S.muted; e.target.textContent = S.muted ? 'Sound off' : 'Sound on'; e.target.setAttribute('aria-pressed', !S.muted); };
document.querySelectorAll('[data-start]').forEach((b) => (b.onclick = () => { goto(PLACES[b.dataset.start === 'boat' ? 0 : 2]); S.started = true; $('#intro').classList.add('off'); $('#hud').hidden = false; sound.start(); view.focus(); }));

// ---- map ----
const map = $('#map'), mc = map.getContext('2d'), mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = 380; const MS = 380 / 440, mx = (x) => (x + 200) * MS, my = (y) => (230 - y) * MS;
{ const c = mapBase.getContext('2d'), im = c.createImageData(380, 380); for (let j = 0; j < 380; j++) for (let i = 0; i < 380; i++) { const z = T.height(i / MS - 200, 230 - j / MS), o = (j * 380 + i) * 4, v = z < 0 ? [22, 74, 96] : [96 + z * .25, 104 + z * .2, 84 + z * .2]; im.data.set([...v, 235], o); } c.putImageData(im, 0, 0); const poly = (r, f) => { c.fillStyle = f; c.beginPath(); r.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](mx(p[0]), my(p[1]))); c.fill(); }; W.streets.forEach((s) => { c.strokeStyle = s.k === 'primary' ? '#f0c878' : '#cfc7b6'; c.lineWidth = Math.max(1.2, s.w * MS * .8); c.beginPath(); s.p.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](mx(p[0]), my(p[1]))); c.stroke(); }); poly(W.piazza, '#e8dfca'); W.buildings.forEach((b) => poly(b.r[0], '#f3eee2')); poly(W.special.collegiata.ring, '#e2bd62'); poly(W.special.birecto.ring, '#e2bd62'); }
// Where a click puts you: on the lane or square you pointed at, or the nearest one if you pointed at a roof.
function land(x, y) {
  let best = null; const near = (max) => { for (const s of W.streets) for (let i = 1; i < s.p.length; i++) { const a = s.p[i - 1], b = s.p[i], dx = b[0] - a[0], dy = b[1] - a[1], q = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)), px = a[0] + dx * q, py = a[1] + dy * q, d = Math.hypot(x - px, y - py), over = Math.max(0, d - s.w / 2 + .45), z = a[2] + (b[2] - a[2]) * q; if (over > max) continue; const k = over + (s.cov ? .3 : 0); if (!best || k < best.k - .01 || (Math.abs(k - best.k) < .01 && z > best.z)) { const f = d > s.w / 2 - .45 ? Math.max(0, s.w / 2 - .45) / (d || 1) : 1; best = { k, x: px + (x - px) * f, y: py + (y - py) * f, z }; } } };
  if (inRing(x, y, W.piazza)) return { x, y, z: 4.62 }; near(0); if (best) return best;
  const roof = W.buildings.some((b) => inRing(x, y, b.r[0])) || [W.special.collegiata.ring, W.special.birecto.ring].some((q) => inRing(x, y, q)); if (roof) near(60); return best || { x, y, z: Math.max(T.height(x, y), 0) + 1.2 };
}
function travel(x, y) { const h = T.height(x, y), yaw = S.yaw + (S.mode === 'boat' ? boat.h : 0), dx = -Math.sin(yaw) * 20, dy = Math.cos(yaw) * 20; if (h < -1 && !W.streets.some((s) => s.p.some((p) => Math.hypot(p[0] - x, p[1] - y) < 4))) goto({ mode: 'boat', at: [x, y], look: [x + dx, y + dy, 1] }); else { const q = land(x, y); goto({ mode: 'walk', at: [q.x, q.y, q.z + .3], look: [q.x + dx, q.y + dy, q.z + 1.7] }); } view.focus(); }
map.onclick = (e) => travel((e.offsetX / map.clientWidth) * 440 - 200, 230 - (e.offsetY / map.clientHeight) * 440);
const big = bigMap({ W, T, travel, here: () => [camera.position.x, -camera.position.z, S.yaw + (S.mode === 'boat' ? boat.h : 0)] }); $('#mapopen').onclick = () => big.toggle(true);
addEventListener('keydown', (e) => { if (e.target.matches('input,select') || !S.started) return; if (e.code === 'KeyM' && !e.repeat) big.toggle(); });
function drawMap() { mc.clearRect(0, 0, 380, 380); mc.drawImage(mapBase, 0, 0); const a = S.yaw + (S.mode === 'boat' ? boat.h : 0); mc.fillStyle = '#d8412f'; mc.strokeStyle = '#fff'; mc.lineWidth = 2.5; mc.save(); mc.translate(clamp(mx(camera.position.x), 8, 372), clamp(my(-camera.position.z), 8, 372)); mc.rotate(-a); mc.beginPath(); mc.moveTo(0, -13); mc.lineTo(8, 9); mc.lineTo(-8, 9); mc.closePath(); mc.fill(); mc.stroke(); mc.restore(); }

// ---- loop ----
let t = 20, frame = 0, note = null; const tmp = new THREE.Vector3(), clock = new THREE.Timer();
function step(dt) {
  t += dt; shared.uTime.value = ocean.u.uTime.value = sky.u.uTime.value = t; sky.u.uTurn.value = S.hour * Math.PI / 12 + t * .0015; if (S.run) { S.hour = (S.hour + dt * .12) % 24; applyTime(); }
  const inBoat = S.mode === 'boat', kk = (...a) => (!big.open && key(...a)) || (a[0] === 'KeyW' && stick.y < -.3) || (a[0] === 'KeyS' && stick.y > .3) || (a[0] === 'KeyA' && stick.x < -.3) || (a[0] === 'KeyD' && stick.x > .3); boat.update(dt, t, kk, inBoat); moored.forEach((b) => b.update(dt, t, () => false, false));
  if (inBoat) { tmp.set(.0, 1.75, 1.15).applyEuler(boat.mesh.rotation).add(boat.mesh.position); camera.position.copy(tmp); camera.rotation.set(S.pitch + boat.mesh.rotation.x * .5, boat.h + S.yaw, boat.mesh.rotation.z * .45); }
  else { const f = (kk('KeyW', 'ArrowUp') ? 1 : 0) - (kk('KeyS', 'ArrowDown') ? 1 : 0), r = (kk('KeyD', 'ArrowRight') ? 1 : 0) - (kk('KeyA', 'ArrowLeft') ? 1 : 0), l = Math.hypot(f, r) || 1, sh = key('ShiftLeft', 'ShiftRight') ? 2.4 : 1, s = Math.sin(S.yaw), c = Math.cos(S.yaw);
    if (S.mode === 'walk') { const v = 1.9 * sh; walker.move(((-s * f + c * r) / l) * v, ((-c * f - s * r) / l) * v, dt); walker.eye(camera.position); } else { const v = 22 * sh * dt, cp = Math.cos(S.pitch); S.fly.x += ((-s * cp * f + c * r) / l) * v; S.fly.z += ((-c * cp * f - s * r) / l) * v; S.fly.y += ((Math.sin(S.pitch) * f) / l + (key('Space') ? 1 : 0) - (key('KeyC') ? 1 : 0)) * v; S.fly.y = Math.max(S.fly.y, T.height(S.fly.x, -S.fly.z) + 1.5, 1.2); camera.position.copy(S.fly); }
    camera.rotation.set(S.pitch, S.yaw, 0); }
  ocean.u.uBoat.value.set(boat.x, boat.z, boat.h, clamp(Math.abs(boat.v) / 5)); const gx = Math.round(camera.position.x), gz = Math.round(camera.position.z); ocean.mesh.position.set(gx, 0, gz); sky.mesh.position.copy(camera.position);
}
function render() { renderer.info.reset(); ocean.reflect(renderer, scene, camera, [veg[2]].filter(Boolean)); comp.render(); }
function slow() {
  const x = camera.position.x, y = -camera.position.z; const n = NOTES.find((q) => S.mode !== 'fly' && Math.hypot(q.at[0] - x, q.at[1] - y) < q.r && (q.at[0] !== 8 || camera.position.y < 9)); if (n !== note) { note = n; $('#card').hidden = !n; if (n) { $('#card h2').textContent = n.title; $('#card p').textContent = n.text; } }
  $('#where').textContent = S.mode === 'boat' ? `Gulf of Salerno, ${Math.abs(boat.v * 1.94).toFixed(0)} knots` : S.mode === 'fly' ? 'Above the town' : ''; $('#hint').textContent = S.mode === 'walk' && nearBoat() ? 'Press E to board the boat' : S.mode === 'boat' && Math.abs(boat.v) < 2.5 && nearShore() ? 'Press E to step ashore' : '';
  let sh = 1e9; for (let a = 0; a < 6.28; a += .8) for (const r of [5, 20, 45, 90]) if (T.height(x + Math.cos(a) * r, y + Math.sin(a) * r) < 0) sh = Math.min(sh, r); sound.update({ shore: clamp(1 - sh / 130) * clamp(1 - camera.position.y / 120), engine: S.mode === 'boat', speed: Math.abs(boat.v), night: shared.uNight.value, height: camera.position.y, inland: clamp(sh / 40), t, hour: S.hour, muted: S.muted }); drawMap();
}
window.atrani = { land, travel, big, S, W, T, walker, boat, camera, goto, renderer, PLACES, step, setHour: (h) => { S.hour = h; applyTime(true); }, async shot(p, h) { S.frozen = true; if (h !== undefined) this.setHour(h); goto(p); for (let i = 0; i < 40; i++) step(.02); if (p.fov) { camera.fov = p.fov; camera.updateProjectionMatrix(); } renderer.shadowMap.needsUpdate = true; render(); return camera.position.toArray(); } };
goto(PLACES[0]); applyTime(true); $('#load').classList.add('done'); $('#starts').hidden = false; ui(); step(.01); window.atraniReady = true;
// frames actually drawn, averaged over half a second; time spent in another tab is not counted
let fpsN = 0, fpsT = performance.now(); document.addEventListener('visibilitychange', () => { fpsN = 0; fpsT = performance.now(); });
const countFrame = () => { fpsN++; const now = performance.now(), q = now - fpsT; if (q < 500) return; const f = fpsN * 1000 / q; $('#fps').textContent = `${f < 10 ? f.toFixed(1) : Math.round(f)} fps`; fpsN = 0; fpsT = now; };
renderer.setAnimationLoop(() => { clock.update(); const dt = Math.min(.05, clock.getDelta()); if (S.frozen) return; if (!S.started) S.yaw = Math.sin(t * .05) * .12; step(dt); render(); countFrame(); if (frame++ % 12 === 0) slow(); });
