import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
export const STOPS = [[0, 'All in focus'], ...[.95, 1.2, 1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22].map((n) => [n, `f/${n}`])].map(([n, name]) => ({ id: String(n), n, name }));
const FAR = 5000;
/** Turning the focus ring by k: even steps by feel, so finer close up; past 400 m everything is far away. */
export const turnFocus = (m, k) => { const d = Math.max(.5, Math.min(m, 400) * Math.exp(k)); return d >= 400 ? FAR : +d.toPrecision(3); };
/** m 0: whatever is in the middle of the picture. */
export const FOCUS = [[0, 'Focus: centre'], ...[1, 2, 5, 10, 20, 50, 100].map((m) => [m, `Focus: ${m} m`]), [FAR, 'Focus: far away']].map(([m, name]) => ({ id: String(m), m, name }));
/** How far lamps are drawn out into stars: light bends round the edges of the blades more, the smaller the hole. */
export const starriness = (n) => (n < 5 ? 0 : Math.min(1, Math.log2(n / 4) / 2.46));
const BOOST = 2; // twice the blur a real lens gives, so that it shows on a screen with the wide lenses used here
const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const quad = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: VS, fragmentShader }));
const target = (w, h, f = THREE.LinearFilter) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: f, magFilter: f });
/** Depth of field: each point off the plane of focus spreads into a disc, worked out at half size from the focal length, the f-number and the distance. */
export class Aperture extends Pass {
  constructor(camera, depth) {
    super(); this.camera = camera; this.n = 0; this.m = 0; this.enabled = false; this.instant = false; this.first = true; this.t = 0; this.h = [0, 1].map(() => target(4, 4)); this.f = [0, 1].map(() => target(1, 1, THREE.NearestFilter));
    const u = (this.u = { tC: { value: null }, tH: { value: null }, tD: { value: depth }, tF: { value: null }, uP: { value: camera.projectionMatrix }, uK: { value: 0 }, uM: { value: 0 }, uE: { value: 1 }, uMax: { value: .03 }, uPx: { value: new THREE.Vector2(4, 4) } });
    const Z = 'varying vec2 v; uniform sampler2D tC,tH,tF; uniform highp sampler2D tD; uniform mat4 uP; uniform float uK,uM,uE,uMax; uniform vec2 uPx; float vz(vec2 c){ return uP[3][2]/(texture2D(tD,c).r*2.-1.+uP[2][2]); }\n float coc(float d, float s){ return clamp(uK*(1./s-1./d),-uMax,uMax); }'; // radius as a part of the height of the picture; below nought in front of the plane of focus
    this.qF = quad(u, `${Z} void main(){ float s=0.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) s+=1./vz(vec2(.5)+vec2(i,j)*.012)/9.; gl_FragColor=vec4(uM>0.?1./uM:mix(texture2D(tF,vec2(.5)).r,s,uE)); }`);
    this.qP = quad(u, `${Z} void main(){ float s=1./max(texture2D(tF,vec2(.5)).r,1e-4); vec2 e=.5/uPx; vec3 c=vec3(0.); for(int i=0;i<4;i++) c+=min(texture2D(tC,v+vec2(i==0||i==3?-e.x:e.x,i<2?-e.y:e.y)*.5).rgb,vec3(14.))*.25; gl_FragColor=vec4(c,coc(vz(v),s)); }`);
    this.qG = quad(u, `${Z} void main(){ vec4 c=texture2D(tH,v); float me=abs(c.a), near=0., tot=1.; vec3 s=c.rgb; vec2 as=vec2(uPx.y/uPx.x,1.); float px=1./uPx.y, R=max(me*1.15,px*1.5);
        for(int i=0;i<24;i++){ float r=sqrt((float(i)+.7)/24.)*uMax, a=float(i)*2.39996+1.; vec4 q=texture2D(tH,v+vec2(cos(a),sin(a))*as*r); if(q.a<c.a&&-q.a>r*.8) R=max(R,-q.a); } // something nearer may be spreading over this point
        float N=clamp(72.*R/.03,72.,156.); /* the widest blur needs more points to stay smooth */
        for(int i=1;i<156;i++){ if(float(i)>=N) break; float r=sqrt(float(i)/N)*R, a=float(i)*2.39996; vec4 q=texture2D(tH,v+vec2(cos(a),sin(a))*as*r); float z=abs(q.a); if(q.a>c.a) z=min(z,me*1.5); /* what lies behind does not spill over what is in front */
          float m=smoothstep(r-px*1.5,r+px*1.5,z); s+=mix(s/tot,q.rgb,m); tot+=1.; if(q.a<c.a) near+=m*step(px,-q.a); }
        gl_FragColor=vec4(s/tot,max(me,min(1.,near*4./N)*R)); }`);
    this.qB = quad(u, `${Z} void main(){ vec4 c=texture2D(tH,v), s=c*2.; vec2 as=vec2(uPx.y/uPx.x,1.); float g=c.a*.12; for(int i=0;i<8;i++){ float a=float(i)*.7854; s+=texture2D(tH,v+vec2(cos(a),sin(a))*as*g*(i-(i/2)*2==0?1.:.55)); } gl_FragColor=vec4(s.rgb/10.,c.a); }`);
    this.qC = quad(u, `${Z} void main(){ vec4 c=texture2D(tC,v), b=texture2D(tH,v); float f=abs(coc(vz(v),1./max(texture2D(tF,vec2(.5)).r,1e-4))); gl_FragColor=vec4(mix(c.rgb,b.rgb,smoothstep(.4,1.6,max(f,b.a*step(f+1./uPx.y,b.a))*uPx.y*2.)),c.a); }`);
  }
  set(n, m) { if (n !== this.n) this.first = true; this.n = n; this.m = m; this.enabled = n > 0; }
  /** Distance in focus now, in metres, also when it is found by itself. */
  distance(r) { if (this.m) return this.m; const p = new Uint16Array(4); r.readRenderTargetPixels(this.f[0], 0, 0, 1, 1, p); return Math.min(FAR, 1 / Math.max(1e-4, THREE.DataUtils.fromHalfFloat(p[0]))); }
  setSize(w, h) { const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); this.h.forEach((t) => t.setSize(a, b)); this.u.uPx.value.set(a, b); }
  render(r, write, read) {
    const u = this.u, c = this.camera, go = (t, q) => { r.setRenderTarget(t); q.render(r); }, now = performance.now(), dt = Math.min(.1, (now - this.t) / 1000); this.t = now;
    const film = 36 / Math.max(1, c.aspect), f = film / 2 / Math.tan(c.fov * Math.PI / 360); // focal length in millimetres
    u.uK.value = BOOST * f * f / this.n / 1000 / 2 / film; u.uMax.value = Math.min(.065, Math.max(1.5 / u.uPx.value.y, u.uK.value / (this.m || .8), u.uK.value / .6)); u.uM.value = this.m; u.uE.value = this.instant || this.first ? 1 : 1 - Math.exp(-dt * 5); this.first = false; u.tC.value = read.texture;
    u.tF.value = this.f[0].texture; go(this.f[1], this.qF); this.f.reverse(); u.tF.value = this.f[0].texture; go(this.h[0], this.qP); u.tH.value = this.h[0].texture; go(this.h[1], this.qG); u.tH.value = this.h[1].texture; go(this.h[0], this.qB); u.tH.value = this.h[0].texture; go(this.renderToScreen ? null : write, this.qC);
  }
}
