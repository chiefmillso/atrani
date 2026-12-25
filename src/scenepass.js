import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
/** Renders the scene with MSAA, then darkens creases using ambient occlusion rebuilt from depth. */
export class ScenePass extends Pass {
  constructor(scene, camera, { samples = 4, ao = true }) {
    super(); this.scene = scene; this.camera = camera; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples }); if (ao) this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
    this.u = { tC: { value: this.rt.texture }, tD: { value: this.rt.depthTexture }, uP: { value: camera.projectionMatrix }, uI: { value: camera.projectionMatrixInverse }, uR: { value: new THREE.Vector2(4, 4) } };
    this.q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, defines: ao ? { AO: 1 } : {}, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 v; uniform sampler2D tC; uniform highp sampler2D tD; uniform mat4 uP,uI; uniform vec2 uR;
      vec3 vp(vec2 c){ vec4 p=uI*vec4(vec3(c,texture2D(tD,c).r)*2.-1.,1.); return p.xyz/p.w; }
      void main(){ vec4 c=texture2D(tC,v);
      #ifdef AO
        float d=texture2D(tD,v).r; if(d<.99999){ vec3 P=vp(v); vec2 e=1./uR; vec3 a=vp(v+vec2(e.x,0.))-P,b=P-vp(v-vec2(e.x,0.)),f=vp(v+vec2(0.,e.y))-P,g=P-vp(v-vec2(0.,e.y)); vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(f.z)<abs(g.z)?f:g));
          float r=min(.9*uP[1][1]*.5/-P.z,.16), n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), o=0.; for(int i=0;i<14;i++){ float t=(float(i)+n)/14.,an=float(i)*2.39996+n*6.283; vec2 s=v+vec2(cos(an)*uR.y/uR.x,sin(an))*r*t; vec3 D=vp(s)-P; float l=dot(D,D); o+=max(0.,dot(N,D)-.02-.0012*-P.z)/(l+.03)*smoothstep(1.9,.5,sqrt(l)); }
          float k=clamp(1.-o*.115,.25,1.); c.rgb*=mix(k,1.,smoothstep(90.,320.,-P.z)); }
      #endif
        c.rgb=max(vec3(0.),mix(vec3(dot(c.rgb,vec3(.2126,.7152,.0722))),c.rgb,1.32)); c.rgb=pow(c.rgb/.42,vec3(1.16))*.42; gl_FragColor=c; }` }));
  }
  setSize(w, h) { this.rt.setSize(w, h); this.u.uR.value.set(w, h); }
  render(r, write) { r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.camera); r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
}
