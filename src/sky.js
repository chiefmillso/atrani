import * as THREE from 'three';
import { clamp, lerp, smooth } from './util.js';
const LAT = 40.6359 * Math.PI / 180;
/** Sun direction (x east, y up, z south) for local summer time on a mid-September day. */
export function sunDirection(hour) { const dec = 3 * Math.PI / 180, H = ((hour - 12.94) * 15 * Math.PI) / 180; const s = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H); const e = -Math.cos(dec) * Math.sin(H), n = Math.cos(LAT) * Math.sin(dec) - Math.sin(LAT) * Math.cos(dec) * Math.cos(H); return new THREE.Vector3(e, s, -n).normalize(); }
// keyframes by sun elevation (degrees): zenith, horizon, glow, sun colour, sun intensity, ambient
const KF = [
  [-18, '#060b1a', '#131d33', '#131d33', '#8fa8d8', .0, .52], [-9, '#0a1734', '#26365c', '#5a4a5c', '#8fa8d8', .0, .52], [-4, '#23416a', '#b78d86', '#e87f58', '#ff9a5a', .0, .5], [0, '#416196', '#e3a48e', '#ff9d55', '#ff8a45', .5, .75],
  [6, '#3f74b5', '#dcc7ad', '#ffc98a', '#ffb070', 2.4, .9], [18, '#3a78c4', '#c4d6e4', '#ffe9c8', '#ffdcb0', 4.0, 1.0], [50, '#2c6cc0', '#a9c9e6', '#fff6e4', '#fff1dc', 4.8, 1.05]];
export function atmosphere(el) { let i = 0; while (i < KF.length - 2 && el > KF[i + 1][0]) i++; const a = KF[i], b = KF[i + 1], t = clamp((el - a[0]) / (b[0] - a[0])), C = (k) => new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), t); return { zenith: C(1), horizon: C(2), glow: C(3), sun: C(4), sunI: lerp(a[5], b[5], t), amb: lerp(a[6], b[6], t), night: 1 - smooth(-7, 1.5, el) }; }

export class Sky {
  constructor() {
    this.u = { uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uMoon: { value: new THREE.Vector3(.35, .42, .62).normalize() }, uNight: { value: 0 }, uDisc: { value: 1 }, uTime: { value: 0 }, uTown: { value: 0 }, uTurn: { value: 0 }, uCum: { value: 0 }, uOver: { value: 0 }, uDark: { value: 0 }, uDrift: { value: 0 }, uFlash: { value: 0 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position = p.xyww; }`,
      fragmentShader: `varying vec3 vD; uniform vec3 uZen,uHor,uGlow,uSun,uMoon; uniform float uNight,uDisc,uTime,uTurn,uCum,uOver,uDark,uDrift,uFlash;
      float h(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); } float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p=p*2.03+7.; a*=.5; } return s; }
      void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); float s=max(dot(d,uSun),0.);
        vec3 c = mix(uHor,uZen,pow(1.-pow(1.-y,3.2),.75)); float az = pow(max(dot(normalize(d.xz),normalize(uSun.xz)),0.),2.5);
        c = mix(c,uGlow,az*exp(-y*6.5)*.72*(1.-uNight*.6)); c += uGlow*(pow(s,9.)*.16+pow(s,90.)*.45)*uDisc;
        vec2 q=d.xz/(d.y+.16)*1.1; float cl = smoothstep(.52,.92,fb(q*vec2(1.9,2.7)+fb(q*1.3)*1.4+uTime*.002)); vec3 cc = mix(uHor*1.12+uGlow*.22, uGlow*1.35, pow(s,3.)*.7); c = mix(c,cc,cl*.5*smoothstep(.02,.3,d.y)*(1.-uNight*.75));
        c += uDisc*smoothstep(.99985,.99993,s)*uGlow*24.;
        float cu=0.; if(uCum>.01){ vec2 p=q*1.25+vec2(uDrift,uDrift*.35), sd=normalize(uSun.xz+vec2(.001))*.10; float lo=.70-.24*uCum, f=fb(p+fb(p*2.1)*.35), f2=fb(p+sd+fb((p+sd)*2.1)*.35); cu=smoothstep(lo,lo+.13,f)*smoothstep(.015,.14,d.y); // heaps of cloud, bright on the side towards the sun
          float lit=clamp(.55+(f-f2)*3.4-(f-lo)*1.1,0.,1.); vec3 hi=(uHor*.75+uGlow*.62)*(1.+pow(s,6.)*.5), sh=mix(uHor,uZen,.35)*.74; c=mix(c,mix(sh,hi,lit)*(1.-.6*uNight),cu*mix(.94,.6,smoothstep(.2,.03,d.y))); }
        if(uNight>.02){ vec3 ax=vec3(0.,.65124,-.75887); float ct=cos(uTurn), sn=sin(uTurn); vec3 e=d*ct+cross(ax,d)*sn+ax*dot(ax,d)*(1.-ct); // the sphere of stars turns about the pole
          vec3 g=floor(e*210.); float r=h(g), ph=h(g+5.); vec3 f=fract(e*210.)-.5; float tw=1.+mix(.75,.3,smoothstep(.1,.7,d.y))*sin(uTime*(.7+2.1*ph)+ph*60.)*(.6+.4*sin(uTime*.43+ph*25.));
          c += uNight*uNight*tw*step(.9965,r)*smoothstep(.42,.0,length(f))*(.35+.9*h(g+3.))*mix(vec3(.75,.85,1.),vec3(1.,.9,.75),h(g+9.))*smoothstep(.02,.22,d.y)*(1.-cl)*(1.-cu);
          float mo=dot(d,uMoon); c += uNight*(smoothstep(.99990,.99994,mo)*vec3(2.6,2.5,2.2) + pow(max(mo,0.),220.)*.09*vec3(.8,.9,1.)); }
        if(uOver>.01){ vec2 p=q*.62+vec2(uDrift,uDrift*.35); float f=fb(p*1.6+fb(p*1.1+uDrift*.4)*1.7), g=fb(p*4.3+f*2.), L=dot(uHor*.8+uZen*.2,vec3(.3,.59,.11)); // a low sheet of cloud, darker and more ragged as it thickens
          vec3 gr=L*mix(vec3(.98,1.,1.03),vec3(.90,.99,1.07),uDark)*mix(1.02,.36,uDark)*mix(1.,mix(.50,1.42,smoothstep(.25,.78,f*.75+g*.25)),.35+.6*uDark); gr=mix(gr,L*vec3(1.,1.01,1.02)*mix(1.02,.60,uDark),exp(-y*5.)*.95); c=mix(c,gr+uHor*.05,uOver); c+=uFlash*vec3(.50,.56,.74)*(.12+.88*smoothstep(.3,.8,f))*mix(1.,.45,uNight); }
        gl_FragColor=vec4(max(c,0.),1.); }` });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
    this.envScene = new THREE.Scene(); this.envMesh = new THREE.Mesh(this.mesh.geometry, m); this.envMesh.frustumCulled = false; this.envScene.add(this.envMesh);
  }
  update(dir, A) { const u = this.u; u.uZen.value.copy(A.zenith); u.uHor.value.copy(A.horizon); u.uGlow.value.copy(A.glow); u.uSun.value.copy(dir); u.uNight.value = A.night; u.uDisc.value = smooth(-3, 1, dir.y * 57.3); }
}
