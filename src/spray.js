import * as THREE from 'three';
import { waveHeight } from './water.js';
const MAX = 30, DROPS = 190, MIST = 24;
/** Big seas breaking on the rocks below the anchor and along the foot of the church wall. Each burst goes up when a crest really arrives there. */
export class Spray {
  /** solid(x, y): height of rock or sea bed at a point, x east, y north */
  constructor(solid, at) {
    const H = new Map(), h = (x, y) => { const k = `${x},${y}`; if (!H.has(k)) H.set(k, solid(x, y)); return H.get(k); }, G = 1.5, found = [];
    for (let i = -14; i <= 32; i++) for (let j = -16; j <= 26; j++) { const x = at[0] + i * G, y = at[1] + j * G; if (h(x, y) > -.35) continue; let nx = 0, ny = 0, top = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const q = h(x + a * G, y + b * G); if (q > .9) { nx -= a; ny -= b; top = Math.max(top, q); } } const m = Math.hypot(nx, ny); if (m < 1.5) continue; nx /= m; ny /= m; // looks out to sea, over deep water
      if (h(x + Math.round(nx * 5) * G, y + Math.round(ny * 5) * G) > -.55 || h(x + Math.round(nx * 9) * G, y + Math.round(ny * 9) * G) > -1) continue; found.push({ x, y, nx, ny, top, d: Math.hypot(x - at[0], y - at[1]), face: -ny }); }
    found.sort((a, b) => a.d - 9 * a.face - (b.d - 9 * b.face)); this.sites = []; for (const f of found) if (this.sites.length < MAX && !this.sites.some((s) => Math.hypot(s.x - f.x, s.y - f.y) < 3.2)) this.sites.push({ ...f, a: 0, b: 0, last: -9 });
    const P = [], S = [], I = [], N = DROPS + MIST; let q = 77; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; this.sites.forEach((s, i) => { for (let k = 0; k < N; k++) { P.push(r(), r(), r()); S.push(r(), r(), k < MIST ? 1 : 0); I.push(i); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('seed', new THREE.Float32BufferAttribute(S, 3)); g.setAttribute('site', new THREE.Float32BufferAttribute(I, 1)); const fill = () => Array.from({ length: MAX }, () => new THREE.Vector4(0, -99, 0, 0));
    this.u = { t: { value: 0 }, h: { value: 900 }, wind: { value: 0 }, tint: { value: new THREE.Color() }, place: { value: fill() }, hit: { value: fill() } }; this.sites.forEach((s, i) => this.u.place.value[i].set(s.x, -s.y, s.nx, -s.ny)); // hit: when, how hard, water level, seed
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: `attribute vec3 seed; attribute float site; uniform float t,h,wind; uniform vec4 place[${MAX}],hit[${MAX}]; varying float a,soft,turn;
      void main(){ vec4 p=place[int(site+.5)], w=hit[int(site+.5)]; vec3 r=fract(position+w.w*vec3(.37,.71,.53)); float str=w.y, mist=seed.z, age=t-w.x-seed.x*.30*(1.-r.y*.5); vec2 out2=p.zw, side=vec2(-out2.y,out2.x);
        float up=(4.4+9.6*pow(r.y,1.6))*mix(.55,1.,str)*mix(1.,.72,mist), sd=(r.x-.5)*mix(4.6,3.2,mist), back=mix(1.9,-1.5,r.z), k=mix(.35,1.25,mist), e=(1.-exp(-k*age))/k;
        vec3 q=vec3(p.x,w.z,p.y)+vec3(side.x,0.,side.y)*((r.x-.5)*3.0+sd*e)+vec3(out2.x,0.,out2.y)*(-.9+back*e); q.y+=up*e-mix(4.9,1.5,mist)*age*age; q.xz+=vec2(.45,-.9)*wind*age*age*mix(.7,1.9,mist);
        float life=mix(1.75,2.7,mist); a=str<.01||age<0.||age>life||q.y<w.z-.9?0.:smoothstep(0.,.08,age)*pow(1.-age/life,mix(.8,1.5,mist))*mix(.95,.62,mist)*mix(.6,1.,str)*smoothstep(.8,3.,-(viewMatrix*vec4(q,1.)).z); soft=mist; turn=seed.y;
        vec4 v=viewMatrix*vec4(q,1.); gl_Position=a<.004?vec4(9.,9.,9.,1.):projectionMatrix*v; gl_PointSize=min(mix(16.,420.,mist),mix(.05+.12*seed.y*seed.y+.03*age,1.0+1.7*age,mist)*h/max(.3,-v.z)); }`,
      fragmentShader: `uniform vec3 tint; varying float a,soft,turn; float hs(vec2 p){ return fract(sin(dot(p,vec2(12.7,78.2))+turn*40.)*4375.85); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+1.),f.x),f.y); }
      void main(){ vec2 q=gl_PointCoord*2.-1.; float d=length(q), k; if(soft>.5) k=smoothstep(.95,.35,d+(ns(q*2.6+3.)*.45+ns(q*6.)*.32+ns(q*15.)*.23-.42)*1.5); else k=smoothstep(1.,.35,d); if(k*a<.004) discard; gl_FragColor=vec4(tint,k*a); }` });
    this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.visible = false; this.live = false;
  }
  /** cap: how rough the sea is; hear(distance, strength) is told of every burst */
  step(t, cap, eye, hear) {
    this.u.t.value = t; if (cap < .12) { this.live = this.sites.some((s) => t - s.last < 3); return; } this.live = true;
    this.sites.forEach((s, i) => { const y = waveHeight(s.x + s.nx * 3, -s.y - s.ny * 3, t); if (s.a > y && s.a >= s.b && s.a > .42 && t - s.last > 2.2) { const str = Math.min(1, (s.a - .25) / 1.25); s.last = t; this.u.hit.value[i].set(t, str, Math.min(.7, s.a * .45), (t * 7.31 + i * .618) % 1); hear(Math.hypot(eye.x - s.x, eye.z + s.y, eye.y), str); } s.b = s.a; s.a = y; });
  }
}
