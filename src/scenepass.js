import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const quad = (uniforms, fragmentShader, defines = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, defines, depthTest: false, depthWrite: false, vertexShader: VS, fragmentShader }));
const target = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
/** Renders the scene with MSAA; darkens creases with ambient occlusion worked out at half size and smoothed; and lets the exposure settle to the light, as an eye does. */
export class ScenePass extends Pass {
  constructor(scene, camera, { samples = 4, ao = 10 }) {
    super(); this.scene = scene; this.camera = camera; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples }); this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType); this.instant = false; this.first = true; this.t = 0;
    this.a = target(4, 4); this.b = target(4, 4); this.lum = target(24, 24, { type: THREE.HalfFloatType }); this.ad = [0, 1].map(() => target(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    const tD = { value: this.rt.depthTexture }, uP = { value: camera.projectionMatrix }, uI = { value: camera.projectionMatrixInverse }, uR = this.uR = { value: new THREE.Vector2(4, 4) }, uH = this.uH = { value: new THREE.Vector2(2, 2) }, Z = 'uniform highp sampler2D tD; uniform mat4 uP,uI; float vz(vec2 c){ float d=texture2D(tD,c).r*2.-1.; return uP[3][2]/(d+uP[2][2]); }';   // distance in front of the camera
    this.qA = quad({ tD, uP, uI, uR, uH }, `uniform vec2 uR,uH; ${Z}
      vec3 vp(vec2 c){ c=(floor(c*uR)+.5)/uR; vec4 p=uI*vec4(vec3(c,texture2D(tD,c).r)*2.-1.,1.); return p.xyz/p.w; }
      void main(){ vec2 v=(floor(gl_FragCoord.xy)*2.+.5)/uR; float d=texture2D(tD,v).r; // the middle of one full-size pixel: half-size centres fall on the edge between pixels, where rounding picks a side and draws bands across the screen
        if(d>.99999){ gl_FragColor=vec4(1.); return; } vec3 P=vp(v); vec2 e=1./uR; vec3 a=vp(v+vec2(e.x,0.))-P,b=P-vp(v-vec2(e.x,0.)),f=vp(v+vec2(0.,e.y))-P,g=P-vp(v-vec2(0.,e.y)); vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(f.z)<abs(g.z)?f:g));
        float r=min(1.15*uP[1][1]*.5/-P.z,.2), o=0.; vec2 q=mod(floor(gl_FragCoord.xy),4.); float n=fract((q.x*4.+q.y)*.6180340+.03), n2=fract((q.y*4.+q.x)*.7548777);   // the pattern repeats every 4 pixels, so a 4 by 4 average removes it
        for(int i=0;i<TAPS;i++){ float t=(float(i)+n)/float(TAPS), an=float(i)*2.39996+n2*6.283; vec2 s=v+vec2(cos(an)*uR.y/uR.x,sin(an))*r*t; vec3 D=vp(s)-P; float l=dot(D,D); o+=max(0.,dot(N,D)-.02-.0016*-P.z)/(l+.035)*smoothstep(2.3,.5,sqrt(l)); }
        gl_FragColor=vec4(mix(clamp(1.-o*1.22/float(TAPS),.3,1.),1.,smoothstep(110.,340.,-P.z))); }`, { TAPS: ao });
    this.qB = quad({ tA: { value: this.a.texture }, tD, uP, uH, uR }, `uniform sampler2D tA; uniform vec2 uH,uR; ${Z.replace(',uI', '')}
      void main(){ vec2 g=floor(gl_FragCoord.xy); float z=vz((g*2.+.5)/uR), s=0., w=0.; for(int j=0;j<4;j++) for(int i=0;i<4;i++){ vec2 q=clamp(g+vec2(i,j)-2.,vec2(0.),uH-1.); float k=max(1e-3,1.-abs(vz((q*2.+.5)/uR)-z)/(.04*z+.05)); s+=texture2D(tA,(q+.5)/uH).r*k; w+=k; } gl_FragColor=vec4(s/w); }`);
    this.qL = quad({ tC: { value: this.rt.texture } }, `varying vec2 v; uniform sampler2D tC; void main(){ float s=0.; for(int j=0;j<3;j++) for(int i=0;i<3;i++){ vec3 c=min(texture2D(tC,v+(vec2(i,j)-1.)/72.).rgb,vec3(6.)); s+=log(max(dot(c,vec3(.2126,.7152,.0722)),1e-4)); } gl_FragColor=vec4(s/9.); }`);
    this.qE = quad({ tL: { value: this.lum.texture }, tO: { value: null }, uK: { value: 1 } }, `uniform sampler2D tL,tO; uniform float uK; void main(){ float s=0.,w=0.; for(int j=0;j<12;j++) for(int i=0;i<12;i++){ vec2 c=(vec2(i,j)+.5)/12., d=c-vec2(.5,.45); float k=exp(-dot(d,d)*5.); s+=texture2D(tL,c).r*k; w+=k; } gl_FragColor=vec4(mix(texture2D(tO,vec2(.5)).r,s/w,uK)); }`);
    this.u = { tC: { value: this.rt.texture }, tA: { value: this.b.texture }, tD, uP, uH, tE: { value: null }, uKey: { value: .2 }, uSat: { value: 1.14 }, uGold: { value: 0 } };
    this.q = quad(this.u, `varying vec2 v; uniform sampler2D tC,tA,tE; uniform vec2 uH; uniform float uKey,uSat,uGold; ${Z.replace(',uI', '')}
      void main(){ vec4 c=texture2D(tC,v); float z=vz(v), s=0., w=0.; vec2 e=.5/uH; for(int i=0;i<4;i++){ vec2 q=v+vec2(i==0||i==3?-e.x:e.x,i<2?-e.y:e.y); float k=max(1e-3,1.-abs(vz(q)-z)/(.03*z+.03)); s+=texture2D(tA,q).r*k; w+=k; } float k=s/w, l=dot(c.rgb,vec3(.2126,.7152,.0722));
        k=mix(k,1.,smoothstep(.45,1.6,l)*.45); c.rgb*=pow(vec3(k),vec3(.86,1.,1.14)); // light caught in a crease has bounced off warm walls, and sunlight falls there undimmed
        float av=exp(texture2D(tE,vec2(.5)).r); c.rgb*=clamp(pow(uKey/av,.42),.78,1.55);
        c.rgb=max(vec3(0.),mix(vec3(dot(c.rgb,vec3(.2126,.7152,.0722))),c.rgb,uSat)); { float wl=dot(c.rgb,vec3(.2126,.7152,.0722)), sunny=smoothstep(-.12,.22,(c.r-c.b)/(wl+.02)); c.rgb*=mix(vec3(1.),mix(vec3(.98,.97,1.04),vec3(1.30,1.02,.68),sunny),uGold); } c.rgb=pow(c.rgb/.42,vec3(1.27))*.42; vec2 d=(v-.5)*vec2(1.1,1.); c.rgb*=1.-.42*dot(d,d); gl_FragColor=c; }`);
  }
  setSize(w, h) { const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); this.rt.setSize(w, h); this.a.setSize(a, b); this.b.setSize(a, b); this.uR.value.set(w, h); this.uH.value.set(a, b); }
  render(r, write) {
    const go = (t, q) => { r.setRenderTarget(t); q.render(r); }; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.camera);
    const now = performance.now(), dt = Math.min(.1, (now - this.t) / 1000); this.t = now; go(this.lum, this.qL); this.qE.material.uniforms.tO.value = this.ad[0].texture; this.qE.material.uniforms.uK.value = this.instant || this.first ? 1 : 1 - Math.exp(-dt * 1.7); this.first = false; go(this.ad[1], this.qE); this.ad.reverse(); this.u.tE.value = this.ad[0].texture;
    go(this.a, this.qA); go(this.b, this.qB); go(this.renderToScreen ? null : write, this.q);
  }
}
