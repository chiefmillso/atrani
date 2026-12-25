import * as THREE from 'three';
const WAVES = [[.9, .35, 23, .085], [.7, -.7, 13, .05], [-.2, 1, 7.4, .028], [1, .9, 4.3, .014]].map(([x, y, l, a]) => { const n = Math.hypot(x, y), k = 6.28318 / l; return { x: x / n, z: -y / n, k, a, w: Math.sqrt(9.81 * k) }; });
export const waveHeight = (x, z, t) => WAVES.reduce((s, w) => s + w.a * Math.sin(w.k * (w.x * x + w.z * z) - w.w * t), 0);

export class Ocean {
  constructor(terrain, river, size = 1024) {
    this.rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, samples: 0 }); this.rt.texture.generateMipmaps = true; this.rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
    const tex = (g) => { const d = new Float32Array(g.nx * g.ny).map((_, i) => g.d[i] * g.scale), h = new Uint16Array(d.length).map((_, i) => THREE.DataUtils.toHalfFloat(d[i])); const t = new THREE.DataTexture(h, g.nx, g.ny, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
    const box = (g) => new THREE.Vector4(g.x0, g.y0, (g.nx - 1) * g.step, (g.ny - 1) * g.step);
    this.cam = new THREE.PerspectiveCamera(); this.tm = new THREE.Matrix4();
    this.u = { uMirror: { value: this.rt.texture }, uTM: { value: this.tm }, uTime: { value: 0 }, uCore: { value: tex(terrain.g.core) }, uMid: { value: tex(terrain.g.mid) }, uCB: { value: box(terrain.g.core) }, uMB: { value: box(terrain.g.mid) }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() }, uDeep: { value: new THREE.Color('#083a50') }, uShal: { value: new THREE.Color('#1b747c') }, uAmb: { value: 1 }, uNoise: { value: null }, uFogC: { value: new THREE.Color() }, uFogD: { value: 1e-4 }, uBoat: { value: new THREE.Vector4(0, 0, 0, 0) } };
    const wv = WAVES.map((w) => `a = ${w.k.toFixed(5)}*(${w.x.toFixed(4)}*p.x+${w.z.toFixed(4)}*p.y)-${w.w.toFixed(4)}*uTime; h += ${w.a.toFixed(4)}*sin(a); g += vec2(${w.x.toFixed(4)},${w.z.toFixed(4)})*${(w.k * w.a).toFixed(5)}*cos(a);`).join('\n');
    const R0 = river.slice(1), f2 = (p) => `vec2(${p[0].toFixed(2)},${p[1].toFixed(2)})`; // still, dark water of the Dragone between its banks; fades into the sea at the bar
    const RIV = `float sd(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
      float river(vec2 p){ if(p.x<-8.||p.x>30.||p.y>-40.||p.y<-86.) return 0.; float d=99.; ${R0.slice(1).map((p, i) => `d=min(d,sd(p,${f2(R0[i])},${f2(p)}));`).join('')} return (1.-smoothstep(4.5,6.5,d))*(1.-smoothstep(17.,25.,p.x)); }`;
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, vertexShader: `${RIV} uniform float uTime; uniform mat4 uTM; varying vec3 vP; varying vec4 vM; varying vec2 vG;
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vec2 p=w.xz; float h=0.,a; vec2 g=vec2(0.); ${wv} float f=1.-smoothstep(150.,700.,distance(cameraPosition.xz,p)); f*=1.-river(vec2(p.x,-p.y)); vM=uTM*vec4(w.x,0.,w.z,1.); w.y=h*f; vG=g; vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `${RIV} uniform sampler2D uMirror,uCore,uMid,uNoise; uniform float uTime,uAmb,uFogD; uniform vec4 uCB,uMB,uBoat; uniform vec3 uSun,uSunC,uDeep,uShal,uFogC; varying vec3 vP; varying vec4 vM; varying vec2 vG;
      vec2 slope(vec2 p,float s,vec2 v){ vec2 e=vec2(1./256.,0.); vec2 u=p*s+v*uTime; float c=texture2D(uNoise,u).r; return vec2(texture2D(uNoise,u+e.xy).r-c,texture2D(uNoise,u+e.yx).r-c); }
      void main(){ vec2 mp=vec2(vP.x,-vP.z); vec2 a=(mp-uCB.xy)/uCB.zw,b=(mp-uMB.xy)/uMB.zw; float bed=-40.; if(b.x>0.&&b.y>0.&&b.x<1.&&b.y<1.) bed=texture2D(uMid,b).r; if(a.x>.01&&a.y>.01&&a.x<.99&&a.y<.99) bed=texture2D(uCore,a).r; float dep=max(0.,vP.y-bed);
        vec3 V=cameraPosition-vP; float D=length(V); V/=D; float nf=1./(1.+D*.012);
        vec2 s=vG*mix(.6,1.,nf); s+=(slope(vP.xz,.012,vec2(.006,.004))*1.6+slope(vP.zx,.037,vec2(-.011,.008))*1.7+slope(vP.xz,.11,vec2(.02,-.017))*1.5*nf+slope(vP.zx,.31,vec2(-.03,.026))*1.1*nf*nf)*mix(.7,1.25,nf);
        float rv=river(mp); if(rv>0.){ vec2 q=vec2(dot(vP.xz,vec2(.9,-.42)),dot(vP.xz,vec2(.42,.9))); vec2 fl=slope(vec2(q.x*2.2,q.y),.09,vec2(0.,-.022))*1.1+slope(q,.35,vec2(.004,-.05))*.5; s=mix(s,fl*mix(.35,1.5,smoothstep(.55,.2,dep)),rv); }
        vec3 N=normalize(vec3(-s.x,1.,-s.y)); float cv=max(dot(N,V),.02); float F=.02+.98*pow(1.-cv,5.); F=min(F,.8);
        // Reflection: micro-facets smear lights vertically, so take taps along the view-vertical axis.
        vec2 uv=vM.xy/vM.w; vec2 ds=vec2(s.x*.10,-(abs(s.y)+.35*s.y)*.22); float sp=mix(.02,.15,smoothstep(20.,260.,D)); vec3 R=vec3(0.); float wt=0.; for(int i=0;i<7;i++){ float f=float(i)/6.; float w=exp(-f*2.2); vec2 j=ds*(.45+f*1.1)+vec2(s.y*.03*(f-.4),-f*sp); R+=w*min(textureLod(uMirror,clamp(uv+j,.002,.998),1.2+f*1.5+1.6*smoothstep(40.,260.,D)).rgb,vec3(14.)); wt+=w; } R/=wt;
        float cl=exp(-dep*.33); vec3 body=mix(uDeep,uShal,cl*.8); body=mix(body,vec3(.42,.40,.33),exp(-dep*1.7)*.75); body=mix(body,mix(vec3(.20,.17,.115),vec3(.035,.042,.03),smoothstep(.05,.6,dep)),rv); body*=uAmb; body+=(1.-rv)*uShal*uAmb*.12*max(0.,vP.y*3.);
        vec3 H=normalize(V+uSun); float gl=pow(max(dot(N,H),0.),mix(900.,260.,smoothstep(20.,500.,D)))*9.; vec3 c=mix(body,R,F)+uSunC*gl*F*3.;
        float nz=texture2D(uNoise,vP.xz*.16+uTime*.013).r*.6+texture2D(uNoise,vP.zx*.41-uTime*.02).g*.4; float sw=sin(uTime*.75-dep*5.+nz*3.)*.5+.5; float foam=smoothstep(.62,.18,dep)*smoothstep(.35,.62,nz+sw*.25)+smoothstep(.22,.02,dep)*.6; foam*=1.-rv;
        vec2 bd=vP.xz-uBoat.xy; float cs=cos(uBoat.z),sn=sin(uBoat.z); vec2 bl=vec2(bd.x*cs-bd.y*sn,bd.x*sn+bd.y*cs); float beh=bl.y; float wk=exp(-pow((abs(bl.x)-.5-beh*.28)/(.35+beh*.06),2.))*step(0.,beh)*exp(-beh*.045)+exp(-bl.x*bl.x*1.6)*smoothstep(-.5,1.5,beh)*exp(-beh*.12); foam+=clamp(uBoat.w,0.,1.)*wk*smoothstep(.3,.6,nz);
        c=mix(c,vec3(.93,.95,.95)*uAmb,clamp(foam,0.,.88)); c=mix(uFogC,c,exp(-D*uFogD)); gl_FragColor=vec4(c,smoothstep(.0,.35,dep+.06)); }` });
    const pos = [], idx = [], R = 90, A = 160; for (let i = 0; i <= R; i++) { const r = i === 0 ? 0 : .6 * Math.pow(1.112, i) + i * .5; for (let j = 0; j < A; j++) { const t = (j / A) * 6.28318; pos.push(Math.cos(t) * r, 0, Math.sin(t) * r); } } for (let i = 0; i < R; i++) for (let j = 0; j < A; j++) { const a = i * A + j, b = i * A + ((j + 1) % A), c = a + A, d = b + A; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  resize(s) { this.rt.setSize(s, s); }
  reflect(renderer, scene, cam, hide = []) {
    if (cam.position.y < .05) return; cam.updateMatrixWorld(); const C = this.cam, p = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), dir = new THREE.Vector3(0, 0, -1).transformDirection(cam.matrixWorld), up = new THREE.Vector3(0, 1, 0).transformDirection(cam.matrixWorld);
    C.position.set(p.x, -p.y, p.z); C.up.set(up.x, -up.y, up.z); C.lookAt(p.x + dir.x, -(p.y + dir.y), p.z + dir.z); C.far = cam.far; C.updateMatrixWorld(); C.projectionMatrix.copy(cam.projectionMatrix);
    // lookAt gives an unflipped image; the biased matrix below maps world points straight into it
    this.tm.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(C.projectionMatrix).multiply(C.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), .02).applyMatrix4(C.matrixWorldInverse), v = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), m = C.projectionMatrix, e = m.elements, q = new THREE.Vector4((Math.sign(v.x) + e[8]) / e[0], (Math.sign(v.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); v.multiplyScalar(2 / v.dot(q)); e[2] = v.x; e[6] = v.y; e[10] = v.z + 1; e[14] = v.w; C.projectionMatrixInverse.copy(m).invert();
    const vis = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false)); this.mesh.visible = false; const sm = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; const old = renderer.getRenderTarget(); renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, C); renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = sm; this.mesh.visible = true; hide.forEach((o, i) => (o.visible = vis[i]));
  }
}
