import { TREAD_GLSL } from './tread.js';
import * as THREE from 'three';
import { SURF, surfSize } from './shore.js'; import { FLOOD_GLSL, floodState } from './floods.js';
import { rng } from './util.js';
// A sliver of leaf or rock can end up with no usable normal; one such pixel would blacken a whole patch of the sea's blurred reflection.
THREE.ShaderChunk.opaque_fragment += '\nif (!(dot(gl_FragColor.rgb, vec3(1.)) < 1e5)) gl_FragColor.rgb = diffuseColor.rgb*.25;\n';
// Surface kinds carried per vertex in aKind.
export const K = { PLASTER: 0, STONE: 1, ROOF: 2, TILE: 3, COBBLE: 4, ASPHALT: 5, TERRAIN: 6, MAJOLICA: 7, PLAIN: 8, SAND: 9, STEP: 10, WOOD: 11, BRICK: 12, LANTERN: 13, SCALLOP: 14, VAULT: 15, RUBBLE: 16, BLOCK: 17, SLAB: 18, CLOTH: 19, LIME: 20, CANE: 21, PAINT: 22, WORN: 23, WATER: 24, PANE: 25 };

/** A cluster of leaves: brightness in red, coverage in green. */
function leafTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(404); g.fillStyle = 'rgb(110,0,0)'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 330; i++) { const t = r() * 6.283, d = Math.sqrt(r()) * S * .40, x = S / 2 + Math.cos(t) * d, y = S / 2 + Math.sin(t) * d, l = S * (.026 + r() * .024), a = t + (r() - .5) * 2.2, v = Math.round(60 + 150 * (i / 330) * (.55 + .45 * r()) + r() * 40); g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${v},255,0)`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * .2, -l * .62, l, 0); g.quadraticCurveTo(-l * .2, l * .62, -l, 0); g.fill(); g.strokeStyle = `rgb(${Math.min(255, v + 40)},255,0)`; g.lineWidth = 1; g.beginPath(); g.moveTo(-l * .8, 0); g.lineTo(l * .8, 0); g.stroke(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function noiseTexture() {
  const S = 256, out = new Uint8Array(S * S * 4);
  for (let ch = 0; ch < 4; ch++) {
    const r = rng(11 + ch), acc = new Float32Array(S * S); let amp = 1;
    for (let f = 4 << (ch > 1 ? 2 : 0), o = 0; o < 5 && f <= 128; f *= 2, o++, amp *= 0.55) {
      const g = Float32Array.from({ length: f * f }, r);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = (x / S) * f, v = (y / S) * f, i = u | 0, j = v | 0; let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
        const q = (p, s) => g[(s % f) * f + (p % f)]; acc[y * S + x] += amp * ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b);
      }
    }
    let lo = 1e9, hi = -1e9; for (const v of acc) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < acc.length; i++) out[i * 4 + ch] = ((acc[i] - lo) / (hi - lo)) * 255;
  }
  const t = new THREE.DataTexture(out, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export const shared = { uHead: { value: new THREE.Vector4() }, uHeadD: { value: new THREE.Vector3(0, 0, -1) }, ...surfSize, ...floodState, uWet: { value: 0 }, uGust: { value: .25 },
  uNoise: { value: noiseTexture() }, uLeaf: { value: leafTexture() }, uLampTex: { value: null }, uLampGrid: { value: null }, uLampCount: { value: 1 }, uLampOn: { value: 0 }, uLampK: { value: 1 }, uAwake: { value: 1 },
  uGridBox: { value: new THREE.Vector4(-200, -250, 400, 450) }, uGridDim: { value: new THREE.Vector2(50, 56) },
  uOcc: { value: null }, uGnd: { value: null }, uGndBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uOccBox: { value: new THREE.Vector4(-200, -250, 400, 450) }, uNight: { value: 0 }, uTime: { value: 0 }, uBounce: { value: null }, uShore: { value: null }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunGlow: { value: new THREE.Color(0, 0, 0) }, uTread: { value: null }, uSpout: { value: new THREE.Vector4() },
};
/** Street lamps: each 8 m cell of a map-space grid stores its 8 most relevant lamps, so any fragment evaluates at most 8. */
export function buildLampField(lamps, tops) {
  const n = lamps.length, d = new Float32Array(n * 2 * 4);
  lamps.forEach((l, i) => { d.set([l[0], l[2], -l[1], l[5]], i * 4); d.set([l[3], -l[4], [15, 34, 9, 19, 9, 3.2, 4.6, 25, 5][l[5]] * (.72 + .56 * Math.abs(Math.sin(i * 12.9898))), 0], (n + i) * 4); });
  const t = new THREE.DataTexture(d, n, 2, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; shared.uLampTex.value = t; shared.uLampCount.value = n;
  const [x0, y0, w, h] = shared.uGridBox.value.toArray(), nx = shared.uGridDim.value.x, ny = shared.uGridDim.value.y, g = new Float32Array(nx * 2 * ny * 4).fill(-1);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cx = x0 + ((i + .5) * w) / nx, cy = y0 + ((j + .5) * h) / ny;
    lamps.map((l, k) => [Math.hypot(l[0] - cx, l[1] - cy) - (l[5] === 1 ? 6 : 0), k]).filter((a) => a[0] < 29).sort((a, b) => a[0] - b[0]).slice(0, 8).forEach(([, k], q) => { g[(j * nx * 2 + i * 2 + (q >> 2)) * 4 + (q & 3)] = k; });
  }
  const gt = new THREE.DataTexture(g, nx * 2, ny, THREE.RGBAFormat, THREE.FloatType); gt.needsUpdate = true; shared.uLampGrid.value = gt;
  const oc = new THREE.DataTexture(tops.data, tops.nx, tops.ny, THREE.RGBAFormat, THREE.HalfFloatType); oc.magFilter = oc.minFilter = THREE.LinearFilter; oc.needsUpdate = true; shared.uOcc.value = oc;
}

const PARS = /* glsl */`
varying vec3 vWPos; flat varying float vKind; varying vec3 vWNor;
uniform sampler2D uNoise, uLampTex, uLampGrid, uOcc, uGnd, uBounce; uniform vec3 uSunDir, uSunGlow; uniform vec4 uGndBox, uHead; uniform vec3 uHeadD; varying float vTop; uniform float uAwake; uniform float uLampCount, uLampK, uLampOn, uNight, uTime, uWet; uniform vec4 uGridBox, uOccBox; uniform vec2 uGridDim; uniform vec4 uSpout;
vec4 tri(vec3 p, vec3 n, float s){ vec3 w = pow(abs(n), vec3(4.)); w /= w.x+w.y+w.z; return texture2D(uNoise,p.zy*s)*w.x + texture2D(uNoise,p.xz*s)*w.y + texture2D(uNoise,p.xy*s)*w.z; }
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
// Curved rock needs fixed planes: turning the plane with each point's own normal squeezes any pattern into contour lines.
vec2 rockUV(vec3 p, vec3 n, float j){ vec3 a = abs(n)*vec3(1.,.8,1.); a.x += j; return a.y > max(a.x,a.z) ? p.xz : a.x > a.z ? p.zy : p.xy; }
vec2 wallUV(vec3 p, vec3 n){ return abs(n.y) > .7 ? p.xz : vec2(dot(p.xz, normalize(vec2(-n.z,n.x)+1e-5)), p.y); }
float brick(vec2 uv, vec2 sz, float gap, out float id){ uv /= sz; float r = floor(uv.y); uv.x += .5*mod(r,2.) + h21(vec2(r,3.))*.3; vec2 c = floor(uv), f = fract(uv); id = h21(c); vec2 e = min(f,1.-f)*sz; return smoothstep(0.,gap,min(e.x,e.y)); }
float cobble(vec2 p, out float id){ vec2 g = floor(p), f = fract(p); float a=8.,b=8.; id=0.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 o=vec2(i,j); vec2 q=o+.15+.7*vec2(h21(g+o),h21(g+o+7.))-f; float d=dot(q,q); if(d<a){b=a;a=d;id=h21(g+o+3.);} else if(d<b) b=d; } return smoothstep(.02,.16,sqrt(b)-sqrt(a)); }
/** Hollows left by feet, overlapping and with a pushed-up rim: slope in xy, height in z. */
vec3 dents(vec2 p, float seed){ vec2 g=floor(p), f=p-g; vec3 s=vec3(0.); for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 o=vec2(i,j), c=g+o+seed; float a=h21(c), b=h21(c+17.3), e=h21(c+5.1); vec2 q=f-o-.12-.76*vec2(a,b), ax=vec2(cos(e*6.283),sin(e*6.283)), ay=vec2(-ax.y,ax.x); float R=.32+.24*fract(e*7.); vec2 k=vec2(.8,1.35)/R; float u=dot(q,ax)*k.x, v=dot(q,ay)*k.y, x=u*u+v*v; if(x<1.){ float d=.35+.65*fract(a*9.), y=1.-x; s.z-=d*y*y*(1.-1.8*x); s.xy+=d*(2.*y*(1.-1.8*x)+1.8*y*y)*2.*(u*k.x*ax+v*k.y*ay); } } return s; }
/** Rounded stones lying loose: slope in xy, height in z, the shade they throw round them in w. dens: how many of the places are taken. */
vec4 stones(vec2 p, float dens, out float id){ vec2 g=floor(p), f=p-g; vec4 s=vec4(0.); id=0.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 o=vec2(i,j), c=g+o; float e=h21(c+3.7); if(e>dens) continue; float a=h21(c), b=h21(c+7.); vec2 q=f-o-.15-.7*vec2(a,b), ax=vec2(cos(a*40.),sin(a*40.)), ay=vec2(-ax.y,ax.x); float R=.2+.32*b*fract(e*31.+a); vec2 k=vec2(.85,1.25)/R; float u=dot(q,ax)*k.x, v=dot(q,ay)*k.y, x=u*u+v*v; if(x<1.){ float z=sqrt(1.-x); if(z>s.z){ s.xyz=vec3(-(u*k.x*ax+v*k.y*ay)*R/max(z,.45),z); id=fract(a*57.+b*13.)+.001; } } else s.w=max(s.w,1.-(x-1.)/.9); } return s; }
vec3 stoneCol(float id){ float t=fract(id*13.7); return (t<.5?vec3(.270,.262,.250):t<.72?vec3(.47,.45,.41):t<.965?vec3(.235,.180,.135):vec3(.36,.17,.10))*mix(.7,1.25,fract(id*71.)); }
TREADS_HERE
vec3 lampLight(vec3 P, vec3 N, vec3 V, float rough, out vec3 spec){
  vec3 sum = vec3(0.); spec = vec3(0.); if (uLampOn < .01) return sum;
  vec2 q = (vec2(P.x,-P.z)-uGridBox.xy)/uGridBox.zw; if (q.x<0.||q.y<0.||q.x>=1.||q.y>=1.) return sum;
  ivec2 c = ivec2(q*uGridDim);
  for (int k=0;k<LAMPS;k++){
    vec4 ids = texelFetch(uLampGrid, ivec2(c.x*2+k/4,c.y),0); int m = k - (k/4)*4; float id = m==0?ids.x:m==1?ids.y:m==2?ids.z:ids.w; if (id<0.) break;
    vec4 a = texelFetch(uLampTex, ivec2(int(id),0),0), b = texelFetch(uLampTex, ivec2(int(id),1),0);
    vec3 L = a.xyz-P; float d2 = dot(L,L); L *= inversesqrt(d2);
    float front = (a.w > .5 && a.w < 3.5) || a.w > 4.5 && a.w < 6.5 ? 1. : smoothstep(-1.,.35, dot(P.xz-a.xz, b.xy)+.25);
    float down = a.w > 4.5 ? 1. : mix(.12,1.,smoothstep(-.3,.55,L.y));
    float at = b.z*front*down/(d2+3.2)*pow(max(0.,1.-d2/520.),2.);
    vec3 col = a.w>7.5 ? vec3(.62,.92,.74) : a.w>.5&&a.w<1.5 ? vec3(1.,.50,.13) : vec3(1.,.46,.10);
    float nl = max(0.,dot(N,L)*.85+.15);
    sum += col*at*nl*1.3; vec3 Hh = normalize(L+V); spec += col*at*nl*pow(max(0.,dot(N,Hh)),mix(120.,8.,rough))*mix(1.5,.05,rough);
  }
  spec *= uLampK; return sum*uLampOn*uLampK;
}`;

const SURFACE = /* glsl */`
int kd = int(vKind+.5); vec3 wn = normalize(vWNor); vec3 WP = vWPos; float sRough = .9, sBump = 0.; vec2 sGrad = vec2(0.); vec4 nA = tri(WP,wn,.021), nB = mix(tri(WP,wn,.23), tri(WP.zyx*vec3(1.,1.3,1.)+7.,wn.zyx,.053), smoothstep(18.,110.,distance(cameraPosition,WP))), nC = mix(tri(WP,wn,1.1), tri(WP.zyx+3.,wn.zyx,.17), smoothstep(8.,45.,distance(cameraPosition,WP))); float id = 0., sBig = 0.; vec3 base = diffuseColor.rgb;
if (kd==0) { // lime plaster: sun-bleached, rain-streaked, damp at the foot
  vec2 uv = wallUV(WP,wn); float wk = 1.-clamp(vKind/.45,0.,1.); /* 1: long neglected, 0: freshly limed; each house has its own */ float streak = texture2D(uNoise, vec2(uv.x*.09, uv.y*.012+nA.r*.1)).r*.6+texture2D(uNoise, vec2(uv.x*.21, uv.y*.02)).b*.4; float pat = smoothstep(.55,.75,nA.r);
  base = mix(base,sqrt(base),.22)*mix(.93,1.07,nB.r); base = mix(base, base*vec3(.80,.77,.72), smoothstep(.56,.82,streak)*.42*mix(.35,1.,wk)*step(abs(wn.y),.5)); base = mix(base, vec3(dot(base,vec3(.33)))*vec3(1.02,.98,.92), pat*.16*wk);
  base *= mix(.93,1.03,nC.g)*mix(vec3(1.03,1.03,1.015),vec3(1.02,1.,.965),wk); base *= mix(1.,.86,smoothstep(.5,.95,nB.r)*smoothstep(.4,.8,nA.g)); sBump = nC.r*.006+nB.g*.012;
  if (abs(wn.y)<.5) { // no stretch of old limewash is one tone: coats of different ages, damp drawn up and dried, dirt washed down in runs
    float m1 = texture2D(uNoise, uv*vec2(.13,.10)+nB.rg*.07+wn.xz*.31).r, m2 = texture2D(uNoise, uv*vec2(.047,.055)+nB.ba*.05+wn.zx*.23).g, mt = (m1*.46+m2*.30+nC.g*.14+nB.g*.10-.5)*2.1+.5, am = mix(.45,1.,wk);
    base = mix(base, base*vec3(.74,.675,.575), smoothstep(.50,.68,mt)*.78*am); base = mix(base, base*vec3(.70,.70,.69), smoothstep(.45,.27,mt)*.62*am); base *= 1.-.13*am*smoothstep(.022,.0,abs(mt-.49-.03*nC.r));
    float wx = uv.x+(nB.g-.5)*.15+(nC.b-.5)*.07, dr = (texture2D(uNoise, vec2(wx*.61+wn.x*.2, uv.y*.047+m2*.09)).b*.6+texture2D(uNoise, vec2(wx*1.7, uv.y*.11)).r*.4-.5)*1.5+.5; base *= mix(vec3(1.), vec3(.62,.575,.50), smoothstep(.52,.86,dr)*smoothstep(.38,.62,m2)*mix(.35,1.,nC.g)*.72*am); }
  if (abs(wn.y)<.5) { float ru = texture2D(uNoise, vec2(uv.x*.55, uv.y*.016+.3)).g, wear = smoothstep(.35,.7,texture2D(uNoise, WP.xz*.013+.17).r); // run-off stains, and flakes of old render showing the coat beneath
    base *= mix(1., .7, smoothstep(.56,.8,ru)*smoothstep(.35,.7,nA.b)*(.45+.55*wear)*mix(.4,1.,wk)); float fl = smoothstep(.645,.70, nB.r*.55+nA.g*.3+nC.b*.2+wear*.06); base = mix(base, mix(vec3(.46,.40,.32),vec3(.68,.61,.50),nC.r), fl*.42*mix(.4,1.,wear)*mix(.25,1.,wk)); sBump -= fl*.0015;
    float old = mix(.3,1.,smoothstep(.38,.62,texture2D(uNoise,WP.xz*.0062+.41).b)); // some houses are freshly limed, others long neglected
    base = mix(base, base*vec3(1.,.885,.68), smoothstep(.48,.76,nA.g*.65+nB.b*.35)*mix(.10,.36,wk)); // ochre from the iron in the lime
    vec2 gq = (vec2(WP.x+wn.x*1.4,-(WP.z+wn.z*1.4))-uGndBox.xy)/uGndBox.zw; float foot = WP.y-texture2D(uGnd,gq).r-.25;
    float d1 = texture2D(uNoise,vec2(uv.x*.31+wn.x,.37)).b, d2 = texture2D(uNoise,vec2(uv.x*1.7,.71)).g, len = .22+3.4*pow(d1*.6+d2*.4,2.6); // rain carries dirt down from the coping
    float gr = smoothstep(len,len*.1,vTop)*mix(.45,1.,nC.r)*mix(.55,1.,nB.g); base *= mix(vec3(1.), vec3(.46,.415,.35), gr*.8*old*mix(.45,1.,wk));
    float fh = .3+1.5*nB.r*nB.r*2., dp = smoothstep(fh,fh*.35,foot)*step(-2.5,foot); base *= mix(vec3(1.), vec3(.74,.67,.56), dp*.85);
    float zone = texture2D(uNoise,vec2(uv.x*.043+wn.x*.37,uv.y*.061+WP.y*.007+.13)).g; float cr = smoothstep(.60,.70, tri(WP.yzx,wn.yzx,.093).b*.52+nB.g*.2+nC.r*.10+nA.b*.18+(zone-.56)*.42+.17*smoothstep(1.1,.1,abs(foot))+.05*smoothstep(1.2,.0,vTop)-.05*(1.-old)-.085*(1.-wk)); float edge = smoothstep(.02,.45,cr)*smoothstep(1.,.55,cr), mid; float rb = cobble(uv*vec2(4.2,5.6)+nC.rg*.7, mid); // where the render has fallen the rubble wall shows, with a pale broken lip round it
    vec3 rub = mix(vec3(.40,.35,.28), mix(vec3(.27,.23,.185),vec3(.50,.43,.33),mid)*mix(.8,1.15,nC.g), mix(rb,.7,smoothstep(10.,40.,distance(cameraPosition,WP)))); base = mix(base, rub, smoothstep(.35,.8,cr)*.85); base *= 1.+.10*edge; sBump += (rb*.012-.016)*smoothstep(.35,.8,cr); }
} else if (kd==1) { vec2 uv = wallUV(WP,wn); float b = brick(uv, vec2(.62,.3), .03, id); base *= mix(.55,1.,b)*mix(.72,1.18,id)*mix(.8,1.15,nB.r); sBump = b*.02+nC.r*.012; }
else if (kd==2) { float sm = wn.y>.8 ? 1.-smoothstep(.0,.035,abs(fract(WP.x*.31+WP.z*.95*.31)-.5)*3.) : 0., pd = smoothstep(.56,.68,nB.b*.6+nA.r*.4); base = mix(base, vec3(dot(base,vec3(.4))), .22+.35*smoothstep(.4,.7,nA.b*.5+nB.r*.5)); base *= mix(.66,1.1,nB.r)*mix(.8,1.1,nA.g)*(1.-.35*sm)*mix(1.,.62,pd)*mix(.86,1.1,nC.g); base = mix(base, vec3(.30,.29,.25), smoothstep(.58,.9,nB.g)*.5); sBump = nC.r*.01; }
else if (kd==3) { vec2 uv = WP.xz; float r = sin(uv.x*22.)*.5+.5, s = fract(uv.y*2.8); base *= mix(.55,1.1,r)*mix(.75,1.05,s)*mix(.65,1.2,h21(floor(vec2(uv.x*3.5,uv.y*2.8)))); sBump = r*.03; }
else if (kd==10||kd==20) { // stepped lanes: limewashed risers and edges, scuffed underfoot; irregular setts bedded in pale mortar
  float sc = smoothstep(.44,.74,nC.r*.45+nB.g*.4+nB.r*.15);
  if (wn.y<.5||kd==20) { base *= mix(.88,1.04,nB.r); base = mix(base, vec3(.46,.43,.38), sc*(kd==20?.7:.4)); base = mix(base, vec3(.30,.275,.235), smoothstep(.62,.8,nC.g*.6+nB.b*.4)*.35); sBump = nC.r*.006; }
  else { float cb = cobble(WP.xz*vec2(5.6,6.6)+nB.rg*.5, id); base *= mix(.72,1.22,id)*mix(.78,1.12,nC.r); base = mix(mix(vec3(.50,.47,.41),vec3(.34,.32,.28),nB.g), base, smoothstep(.12,.5,cb)); base *= mix(1.,.78,smoothstep(.5,.8,nB.r)); sBump = smoothstep(.05,.5,cb)*.014+nC.g*.004; sRough = mix(.92,.6,cb*nB.g); } }
else if (kd==4) { vec2 uv = WP.xz; float b = kd==4 ? brick(uv, vec2(.55,.36), .025, id) : brick(uv, vec2(.9,.6), .02, id); base *= mix(.5,1.,b)*mix(.78,1.12,id)*mix(.75,1.12,nB.r); sBump = b*.012+nC.r*.004; sRough = mix(.85,.5,b*nB.g); }
else if (kd==5) { // sun-greyed tar: aggregate, patched trenches, sealed cracks, oil where cars stand
  float ag = texture2D(uNoise,WP.xz*3.1).b, big = texture2D(uNoise,WP.xz*.031+nB.rg*.02).g, lum = dot(base,vec3(.33)); base = base*1.85+.026*step(lum,.2); base *= mix(.80,1.18,nB.r)*mix(.90,1.10,nC.g)*mix(.84,1.16,ag)*mix(.80,1.22,big);
  float ck = 1.-smoothstep(.0,.022,abs(texture2D(uNoise,WP.xz*.047+nC.rg*.012).r-.5)); base *= 1.-.42*ck*smoothstep(.45,.6,nA.b*.5+nB.b*.5); vec2 pc = floor(WP.xz*vec2(.13,.21)); base *= mix(1.,.80,step(.86,h21(pc))); base *= mix(1.,.62,smoothstep(.64,.76,nB.g*.7+nC.b*.3)); sBump = nC.g*.005+ag*.004; sRough = mix(.92,.72,big); }
else if (kd==6) {
  float dc = distance(cameraPosition,WP), sFar = 0.; if (dc>150.) { // far slopes: noise turned and mixed at sizes that never line up, so no pattern repeats across a hillside
    vec3 q1 = vec3(WP.x*.81-WP.z*.59,WP.y,WP.x*.59+WP.z*.81), q2 = vec3(WP.x*.34+WP.z*.94,WP.y,WP.z*.34-WP.x*.94); vec4 f1 = tri(q1,wn,.0083), f2 = tri(q2,wn.zyx,.0219), f3 = texture2D(uNoise,q2.xz*.0019); float k = smoothstep(150.,520.,dc);
    nB = mix(nB, clamp((f1.gbar*.45+f2*.35+f3*.2-.5)*1.7+.5,0.,1.), k); nC = mix(nC, clamp((f2.brga*.6+f1.brga*.4-.5)*1.5+.5,0.,1.), k);
    vec4 e1 = texture2D(uNoise,q1.xz*.00213), e2 = texture2D(uNoise,q2.xz*.0061); sFar = (abs(e1.r-.5)*46.+abs(e2.g-.5)*7.)*smoothstep(420.,1000.,dc); } // gullies and spurs finer than the terrain model holds
  float sl = 1.-wn.y; vec4 nD = tri(WP,wn,.0047); float strata = mix(texture2D(uNoise, vec2(WP.y*.045+nA.r*.35, .3+nD.g*.4)).r, tri(WP*vec3(1.,.16,1.),wn,.05).g, smoothstep(.25,.6,sl));
  // limestone: pale and buff blocks, dark in the joints and hollows, with grey water stains and scrub rooted in the cracks
  float cavi = diffuseColor.r, far6 = smoothstep(60.,420.,distance(cameraPosition,WP)), vf6 = smoothstep(500.,1100.,distance(cameraPosition,WP)); vec2 cu = rockUV(WP+vec3(nB.r,nB.g,nB.b)*1.6,wn,(nB.g-.5)*.5), cv = vec2(cu.x*.9+cu.y*.22,cu.y-cu.x*.16); float ci, cj, ck1 = cobble(cv*vec2(.24,.30)+nA.rg*2., ci), ck2 = cobble(cv*vec2(.95,1.25)+nB.rg*1.5, cj); ck1 = mix(ck1,1.,vf6);
  ci = mix(ci,.5,vf6); cj = mix(cj,.5,far6); float hi6 = smoothstep(9.,24.,WP.y); vec3 WD = WP+(nA.rgb-.5)*vec3(2.6,12.,2.6)+(nB.rgb-.5)*vec3(.7,5.,.7); vec4 v1 = tri(WD*vec3(1.,.34,1.),wn,.031), v2 = tri(WD*vec3(1.,.22,1.)+7.,wn,.105); float v3 = tri(WP*vec3(1.,.30,1.),wn,.37).r; // everything on the face runs downwards: ribs, stains and cracks
  float steep = smoothstep(.30,.62,sl)*hi6, tone = v1.r*.45+v2.g*.3+nB.r*.15+ci*.12+strata*.08; vec3 rock = mix(vec3(.21,.195,.175), vec3(.53,.495,.44), smoothstep(.32,.66,tone));
  rock = mix(rock, vec3(.50,.305,.155)*mix(.75,1.2,v2.r), smoothstep(.50,.66,v1.g*.62+nA.g*.38)*.72*steep); rock = mix(rock, vec3(.64,.585,.50), smoothstep(.56,.70,v2.b*.6+v1.b*.4)*.5*steep);
  float runs = smoothstep(.53,.68,v2.a*.5+v1.a*.5)*steep; rock = mix(rock, vec3(.085,.082,.078), runs*mix(.45,.85,v3)); float rib = 1.-abs(v2.r*2.-1.), crk = smoothstep(.90,.995,1.-abs(v2.g*2.-1.))*steep*smoothstep(.42,.6,nB.g); rock *= mix(1.,.62,crk*(1.-far6*.5)); rock = mix(mix(vec3(.125,.118,.108), vec3(.45,.413,.350), smoothstep(.37,.63,v2.r*.40+v1.g*.22+nB.g*.26+nC.g*.12))*mix(1.,.55,smoothstep(.55,.72,v2.b))*mix(.42,1.,smoothstep(.1,1.9,WP.y+nB.r*1.2)), rock, hi6); // by the sea: grey, streaked, black where it stays wet
  rock *= mix(.80,1.16,v3)*mix(.80,1.12,nC.r)*mix(.90,1.08,cj); rock *= mix(mix(.78,1.,ck1),1.,smoothstep(60.,240.,dc)*.9)*mix(mix(mix(.82,.58,hi6),1.,ck2),.90,far6)*mix(.86,1.12,ci); rock *= mix(.20,1.12,smoothstep(.20,.78,cavi)); rock *= mix(.5,1.,smoothstep(-.55,.05,wn.y))*.92;
  vec3 green = mix(vec3(.018,.034,.010), vec3(.066,.098,.026), nB.r); green = mix(green, vec3(.17,.16,.065), smoothstep(.62,.92,nA.g)*.45); green *= mix(.55,1.2,nC.g); { float fd = smoothstep(300.,1500.,distance(cameraPosition,WP)); vec4 nE = texture2D(uNoise,WP.xz*.0011); green = mix(green, mix(vec3(.020,.036,.013),vec3(.088,.100,.040),smoothstep(.35,.8,nD.r*.3+nE.g*.3+nB.r*.4)), fd*.85); }
  green *= 1.+1.9*uLampOn*(1.-uNight*uNight); // the eye still finds the green in the half-light
  float cid, crn = cobble(WP.xz*.30+nB.rg*1.3,cid); crn *= smoothstep(1400.,500.,dc); float ck = smoothstep(18.,60.,dc); green *= mix(1.,mix(.88,1.04,crn)*mix(.80,1.20,cid),ck)*mix(mix(.55,1.35,texture2D(uNoise,mat2(.8,.6,-.6,.8)*WP.xz*.53+nB.rg*.2).r)*mix(.62,1.32,texture2D(uNoise,mat2(.37,.93,-.93,.37)*(WP.xz+WP.y*.6)*1.37+nC.rg*.1).b),1.,smoothstep(12.,70.,dc)); // crowns packed side by side
  float g = smoothstep(.62,.42, sl + (nB.g-.5)*.62 + (nA.b-.5)*.42 - smoothstep(3.,14.,sFar)*0.) * smoothstep(9.,19.,WP.y+nB.r*5.);
  { float deep = 1.-smoothstep(.02,.20,cavi), crack = (1.-smoothstep(.25,.75,cavi))*(1.-deep), cl6 = smoothstep(.44,.57,nA.r*.55+nB.b*.45), lf = smoothstep(.30,.66,nC.g*.5+nB.r*.3+texture2D(uNoise,rockUV(WP,wn,0.)*2.3).b*.2); float sc = clamp(cl6*(.75+crack)*smoothstep(1.12,.6,sl)+crack*.6*smoothstep(.46,.6,nB.g),0.,1.)*lf*smoothstep(8.,20.,WP.y); g = max(g, sc*.92*(1.-vf6)); g *= 1.-deep; rock = mix(rock, mix(rock*.30,vec3(.052,.040,.030),.45)*mix(.6,1.25,nB.r), deep); } // nothing grows in the back of a cave
  { float tz = (WP.y+nA.r*5.)/2.9, w = max(.02,fwidth(tz)), on = smoothstep(.05,.13,sl)*smoothstep(.40,.27,sl)*smoothstep(.46,.56,texture2D(uNoise,WP.xz*.0031).g)*smoothstep(16.,26.,WP.y), ln = 1.-smoothstep(.16,.24+w,abs(fract(tz)-.5)); green = mix(green, mix(vec3(.25,.225,.18),vec3(.36,.33,.27),nC.r), ln*on*.8/(1.+w*2.)); } // dry-stone terraces of the lemon gardens
  base = mix(rock, green, g); { vec2 oq = (vec2(WP.x,-WP.z)-uOccBox.xy)/uOccBox.zw; float tw = smoothstep(.12,.34,texture2D(uOcc,oq).g)*step(0.,oq.x)*step(oq.x,1.)*step(0.,oq.y)*step(oq.y,1.)*smoothstep(.62,.40,sl); vec2 su = rockUV(WP,wn,0.); float sid, sb = brick(su, vec2(.7,.34), .04, sid); vec3 tg = vec3(.34,.31,.265)*mix(.6,1.15,nB.r)*mix(1.,mix(.5,1.,sb)*mix(.75,1.15,sid),smoothstep(.2,.45,sl)*smoothstep(90.,30.,distance(cameraPosition,WP))); tg = mix(tg, green*1.15, smoothstep(.44,.56,nA.b*.6+nB.g*.4)*.92); base = mix(base, tg, tw*.93); } base = mix(base, base*.38, smoothstep(1.3,.2,WP.y)); sBump = nC.r*.05+nB.r*.22+v3*.10*steep; sBig = sFar+(rib*.28+v1.r*1.5)*steep*(1.-g)*smoothstep(700.,250.,dc)+crn*1.1*g*ck*smoothstep(700.,200.,dc); if (sFar>0.) base *= mix(.62,1.12,smoothstep(0.,14.,sFar));
} else if (kd==7) { bool small = base.b<.05 && base.r>.5; float an = atan(wn.z,wn.x)*2.5465, zz = abs(fract(an)-.5)*1.5; float q = fract(WP.y*1.05+zz); vec3 g1 = vec3(.10,.27,.12), y1 = vec3(.62,.50,.13), w1 = vec3(.66,.68,.55); base = q<.42?g1:q<.72?y1:w1; { float ring = atan(wn.z,wn.x)*.15915, lat = asin(clamp(wn.y,-1.,1.)); if (small) { vec2 s = vec2(ring*22., lat*7.); s.x += .5*mod(floor(s.y),2.); float e = length(vec2(fract(s.x)-.5, fract(s.y)*.85)); base = mix(vec3(.66,.52,.20), vec3(.54,.40,.10), h21(floor(s))); base = mix(base, vec3(.20,.34,.20), smoothstep(.43,.52,e)*.6); } else { vec2 s = vec2(ring*14., lat*3.3); float m = abs(fract(s.x)-.5)+abs(fract(s.y)-.5), m2 = abs(fract(s.x+.5)-.5)+abs(fract(s.y+.5)-.5), d = min(m,m2); base = d<.09 ? vec3(.05,.20,.11) : d<.31 ? vec3(.74,.56,.10) : d<.37 ? vec3(.62,.66,.42) : vec3(.09,.33,.18); } } vec2 tl = vec2(an*7., WP.y*4.2); tl.x += .5*mod(floor(tl.y),2.); vec2 tf = fract(tl); base *= mix(.55,1.,smoothstep(0.,.16,min(tf.x,1.-tf.x))*smoothstep(0.,.18,tf.y))*mix(.75,1.2,h21(floor(tl))); sRough=.3; }
else if (kd==9) { // dark volcanic sand and shingle: tide lines, raked and trodden above, wet below
  vec2 P2 = WP.xz; float px = length(fwidth(P2)), h = WP.y+(nA.r-.5)*.5+(nB.r-.5)*.22, dry9 = smoothstep(.12,.62,h);
  base = mix(vec3(.176,.150,.127),vec3(.272,.234,.194),smoothstep(.3,.7,nA.g*.45+nB.r*.55)); base *= mix(.88,1.10,nC.r)*mix(.86,1.12,texture2D(uNoise,P2*.037+nB.rg*.04).b);
  // grain: every point its own shade and its own tilt
  vec4 g1 = texture2D(uNoise,P2*2.9), g2 = texture2D(uNoise,P2.yx*1.13+.37); float gf = smoothstep(.02,.002,px); base *= 1.+(g1.b-.5)*.62*gf+(g2.a-.5)*.42*smoothstep(.05,.006,px); sGrad += ((g1.rg-.5)*.42*gf+(g2.ba-.5)*.38*smoothstep(.05,.006,px))*mix(.35,1.,dry9);
  base *= 1.+(h21(floor(P2*310.))-.5)*.42*smoothstep(.007,.0016,px)+(h21(floor(P2.yx*121.)+9.)-.5)*.26*smoothstep(.018,.004,px);
  // trodden all over above the reach of the waves
  float tf = smoothstep(.95,1.5,h)*mix(.45,1.,smoothstep(.3,.6,nA.b*.6+nB.g*.4)), df = tf*smoothstep(.20,.05,px); if (df>.01) { vec2 w = P2+(nC.rg-.5)*.16; vec3 d1 = dents(w*2.9,0.), d2 = dents(mat2(.8,-.6,.6,.8)*w*4.9,41.); d2.xy = d2.xy*mat2(.8,-.6,.6,.8); sGrad += (d1.xy*.060*2.9+d2.xy*.024*4.9)*df; base *= 1.+(d1.z*.40+d2.z*.22)*df; } base *= 1.-.07*tf*(1.-smoothstep(.20,.05,px));
  // shingle: thrown up in a paler band by the water, thin patches higher; loose stones anywhere
  float band = smoothstep(.40,.60,nB.g*.45+nA.b*.55+.34*smoothstep(1.9,1.2,h)*smoothstep(.1,.45,h)-.10*smoothstep(1.5,2.2,h)), id2 = 0., sf = smoothstep(.034,.010,px); vec3 far9 = base*.45+vec3(.285,.272,.250)*.5*mix(.7,1.35,g2.b);
  if (sf>.01) { vec4 s1 = stones(P2*24.+nB.rg*1.5,.07+.91*band,id2); vec3 c = base*(1.-.45*s1.w*band-.2*s1.w); if (id2>0.) { c = stoneCol(id2)*mix(.72,1.08,s1.z)*mix(.85,1.1,g1.g); sGrad = mix(sGrad,s1.xy*.75,sf); } base = mix(mix(base,far9,band*.85),c,sf); } else base = mix(base,far9,band*.85);
  float bf = smoothstep(.09,.03,px); if (bf>.01) { vec4 s2 = stones(P2*6.3+3.,.022+.13*band,id2); base *= 1.-.45*s2.w*bf; if (id2>0.) { base = mix(base,stoneCol(id2)*mix(.65,1.12,s2.z)*mix(.8,1.12,nC.g),bf); sGrad = mix(sGrad,s2.xy*.85+(g1.rg-.5)*.15,bf); } }
  float tp = smoothstep(.05,.014,px); if (tp>.01) { vec3 tr = treads(vec2(WP.x,-WP.z),uTime,1.+7.*smoothstep(.55,.25,WP.y))*tp; float in9 = clamp(-tr.z,0.,1.); sGrad = sGrad*(1.-.7*in9)+vec2(tr.x,-tr.y)*.024; base *= 1.+tr.z*.30; } // your own steps, washed out sooner by the water
  float ln = smoothstep(.09,.0,abs(h-1.05-.25*nB.b))+.8*smoothstep(.06,.0,abs(h-.72-.2*nC.b)); base = mix(base, vec3(.066,.056,.040), clamp(ln*smoothstep(.42,.6,nC.g*.6+nB.b*.4)*smoothstep(.45,.6,g2.g+.12),0.,1.)*.75); // weed left by the last tide
  base = mix(base*.46, base, dry9); sRough = mix(.5,.95,smoothstep(.1,.6,h));
  vec4 so = shoreAt(vec2(WP.x,-WP.z)); if (so.y>.02) { float k,z; runup(so,uTime,k,z); float pk = .40*uSurfK*z-.09, wK = max(1.,uSurfK), y = WP.y+(nC.r-.5)*.035+(nB.g-.5)*.05, damp = smoothstep(.40*wK,.24*wK,y)*so.y, film = smoothstep(pk+.012,pk-.03,y)*smoothstep(.10,.26,k)*(1.-.75*smoothstep(.35,1.,k))*so.y; // each wave leaves a shining film that drains away
    base *= mix(1.,.62,damp)*mix(1.,.8,film); sGrad *= (1.-.5*damp)*(1.-.93*film); sRough = mix(mix(sRough,.42,damp),.13,film); base = mix(base, vec3(.50,.50,.47), .28*so.y*smoothstep(.03,.0,abs(y-pk))*smoothstep(.2,.3,k)*(1.-smoothstep(.45,1.,k))*smoothstep(.45,.6,nB.b)*smoothstep(-4.,-2.5,so.x)); } }
else if (kd==11) { base *= mix(.7,1.15,texture2D(uNoise,vec2(WP.y*3.,WP.x*.6+WP.z*.6)).g); sRough=.6; }
else if (kd==12) { vec2 uv = wallUV(WP,wn); float b = brick(uv, vec2(.26,.085), .012, id); base *= mix(.7,1.,b)*mix(.7,1.2,id)*mix(.8,1.1,nB.r); }
else if (kd==17) { float cr = 1.-smoothstep(.0,.05,abs(nB.r-.5)); base *= mix(.8,1.12,nC.r)*mix(.82,1.12,nB.g)*mix(1.,.8,cr*.7); base = mix(base, base*vec3(1.05,.9,.74), smoothstep(.5,.75,nA.g)*.5); base = mix(base*vec3(.42,.42,.36), base, smoothstep(.05,.5,WP.y+nC.r*.25)); sBump = nC.r*.035+nB.r*.05-cr*.012; }
else if (kd==16) { vec2 uv = wallUV(WP,wn); float b = cobble(uv*vec2(3.6,4.6)+(nC.rg-.5)*1.1+(nB.rg-.5)*1.5, id); b = mix(b, .8, smoothstep(12.,60.,distance(cameraPosition,WP))); base *= mix(.72,1.,b)*mix(.66,1.26,id)*mix(.62,1.2,nB.r)*mix(.8,1.12,nA.g); base = mix(base, base*vec3(.62,.6,.58), smoothstep(.5,.85,texture2D(uNoise,vec2(uv.x*.12,uv.y*.018)).r)*.7); { float lm = texture2D(uNoise,uv*vec2(.043,.031)+nB.rg*.06).g, dk = texture2D(uNoise,vec2(uv.x*.37+nB.g*.1,uv.y*.05)).b; base = mix(base, base*mix(vec3(1.16,1.04,.86),vec3(.88,.93,.98),step(.5,fract(id*9.7))), .55); base = mix(base, vec3(.47,.44,.385)*mix(.75,1.15,nC.r), smoothstep(.54,.72,lm)*.55*smoothstep(.05,.14,dot(base,vec3(.33)))); base *= mix(1.,.60,smoothstep(.50,.72,dk)*smoothstep(.56,.40,lm)); } sBump = b*.03+nC.r*.01; } // lime leached from the joints, and dark weeping where water comes through
else if (kd==18) { vec2 uv = mat2(.7071,-.7071,.7071,.7071)*WP.xz; float b = brick(uv, vec2(.52,.27), .014, id); // worn lava slabs laid on the diagonal, joints filled with dust
  float bf = mix(b,.86,smoothstep(9.,30.,distance(cameraPosition,WP))); base = mix(vec3(.318,.299,.270),vec3(.292,.287,.277),fract(id*5.3))*mix(.88,1.11,id)*mix(.80,1.16,nB.r)*mix(.86,1.12,texture2D(uNoise,WP.xz*2.7).b); base = mix(vec3(.150,.136,.118)*mix(.8,1.4,nB.g), base, bf); { float ds = texture2D(uNoise,WP.xz*.071+nB.rg*.03).g; base = mix(base, vec3(.335,.312,.272)*mix(.85,1.1,nC.r), smoothstep(.50,.74,ds)*.42); base *= mix(1.,.72,smoothstep(.54,.40,ds)*smoothstep(.4,.7,nB.b)); } // dust in the hollows, polish and oil on the tracks
   sBump = b*.010+nC.r*.006; sRough = mix(.9,.62,b*nB.g); }
else if (kd==14) { // piazza: rectangular lava slabs in courses, laid one way on the road and the other on the square, with a pale kerb line between them
  vec2 m = vec2(WP.x,-WP.z); float ln = m.x+3.32-(m.y-6.8)*.112, sq = step(0.,ln); vec2 ax = mix(vec2(.86,.51), vec2(.955,.297), sq), uv = vec2(dot(m,ax), dot(m,vec2(-ax.y,ax.x)));
  float b = brick(uv, vec2(.68,.34), max(.016,fwidth(uv.y)*1.3), id), far = smoothstep(10.,34.,distance(cameraPosition,WP)), id2; float old = smoothstep(.53,.60,texture2D(uNoise,m*.021+.31).g)*sq; if (old>.5) b = brick(uv.yx, vec2(.46,.25), .020, id2);
  base = mix(vec3(.292,.268,.238),vec3(.262,.246,.224),fract(id*5.3))*mix(.90,1.09,id)*mix(.82,1.15,nB.r)*mix(.88,1.10,texture2D(uNoise,WP.xz*2.7).b); base = mix(mix(vec3(.185,.166,.142),vec3(.345,.320,.282),smoothstep(.36,.64,texture2D(uNoise,WP.xz*.31).g)), base, mix(b,.88,far));
  { float ds = texture2D(uNoise,WP.xz*.071+nB.rg*.03).g; base = mix(base, vec3(.335,.306,.264)*mix(.85,1.1,nC.r), smoothstep(.50,.74,ds)*.38); base *= mix(1.,.76,smoothstep(.54,.40,ds)*smoothstep(.4,.7,nB.b)); } // dust in the hollows, polish and oil where people walk
  { // sixty years of wear: slabs relaid from another batch, chipped corners, spills, trodden gum, dirt held in the hollows and against the walls
    float nr = 1.-smoothstep(5.,22.,distance(cameraPosition,WP)), od = fract(id*17.31); base = mix(base, base*mix(vec3(.72,.71,.70),vec3(1.14,1.11,1.06),step(.94,od)), step(.82,od)*.42); base *= vec3(.93,.855,.775);
    float s1 = texture2D(uNoise,m*.043+nB.rg*.05).r, s2 = texture2D(uNoise,m*.117+nC.rg*.025+.4).b, s3 = texture2D(uNoise,vec2(dot(m,ax)*.05,dot(m,vec2(-ax.y,ax.x))*.012)+.7).g;
    base *= mix(1.,.60,smoothstep(.53,.68,s1)*mix(.55,1.,nB.b)); base *= mix(1.,.66,smoothstep(.60,.70,s2)*.9); base *= mix(1.,1.17,smoothstep(.54,.72,s3)); base *= mix(vec3(1.),vec3(.95,.87,.74),smoothstep(.50,.70,texture2D(uNoise,m*.029+.13).b)*.7);
    float ch = smoothstep(.54,.76,nC.g*.6+nB.g*.4); base = mix(base, base*vec3(.68,.66,.63), ch*.45*mix(.5,1.,nr)); 
    vec2 gc = floor(m*1.9), gp = fract(m*1.9)-vec2(.2+.6*h21(gc),.2+.6*h21(gc+31.)); float gr = .035+.05*h21(gc+7.), gm = (1.-smoothstep(gr*.7,gr,length(gp*vec2(1.,1.+.5*h21(gc+3.)))+(nC.r-.5)*.03))*step(.52,h21(gc+13.))*nr; base = mix(base, base*(h21(gc+5.)>.75?1.45:.45), gm*.7);
    vec2 pc = floor(m*.31), pp = fract(m*.31)-vec2(.3+.4*h21(pc+2.),.3+.4*h21(pc+9.)); float pr = .10+.13*h21(pc+4.), sp = 1.-smoothstep(pr*.55,pr,length(pp)+(nB.r-.5)*.16+(nC.g-.5)*.05); base *= mix(vec3(1.),vec3(.60,.585,.57),sp*step(.45,h21(pc+21.))); }
  if (m.y<14.2) { float w = abs(ln), aw = max(fwidth(ln),.004), kb = 1.-smoothstep(.085-aw,.085+aw,w), jt = smoothstep(0.,.012,abs(fract(m.y/.95)-.5)*.95); base = mix(base, mix(vec3(.30,.28,.25),mix(vec3(.62,.59,.53),vec3(.47,.27,.23),step(.72,h21(vec2(floor(m.y/.95+.5),4.)))),jt)*mix(.8,1.1,nB.r), kb*.92); }
  sBump = b*.006*(1.-smoothstep(3.,11.,distance(cameraPosition,WP)))+nC.r*.006+nB.g*.008+fract(id*3.7)*.0; sRough = mix(.92,.50,b*smoothstep(.35,.7,nB.g)*mix(.4,1.,nC.b)); }
else if (kd==15) { // beach passage: courses follow the vault; on the faces the bricks stand radially round the arch
  float t = (WP.z-4.73)/8.73; vec2 c = vec2(-6.33-.63*t, 6.55-.79*t), v = vec2(WP.x,WP.y)-c; float an = atan(v.y,v.x)*2.4, rr = length(v); float b = abs(wn.z)>.7 ? brick(vec2(rr*1.0001,an), vec2(.24,.075), .011, id) : brick(vec2(WP.z,an), vec2(.27,.078), .011, id);
  base = mix(vec3(.36,.20,.125), vec3(.50,.34,.22), id)*mix(.45,1.,b)*mix(.7,1.2,nB.r); base = mix(base, vec3(.5,.45,.38), smoothstep(.62,.95,nB.g)*.45); sBump = b*.012+nC.r*.006; }
else if (kd==19) { // canvas: slack folds, a woven surface, rain marks, and daylight glowing through
  float fo = texture2D(uNoise, vec2(WP.x+WP.z,WP.y)*.31).r; base *= mix(.82,1.06,fo)*mix(.9,1.05,nB.g)*(.965+.035*sin((WP.x+WP.z)*300.)*sin((WP.y+WP.x-WP.z)*300.)*smoothstep(.7,.3,distance(cameraPosition,WP))); base = mix(base, base*vec3(.78,.74,.66), smoothstep(.56,.8,nB.r)*.5); { float tm = texture2D(uNoise,vec2(WP.x+WP.z*.7,WP.y*1.6+WP.z*.3)*.47).g, rg = abs(tm-.52), dp = texture2D(uNoise,vec2((WP.x-WP.z)*1.3,WP.y*.22)).b; base *= mix(vec3(.80,.74,.64),vec3(1.),smoothstep(.0,.035,rg)*.55+.45); base *= mix(vec3(1.),vec3(.80,.77,.71),smoothstep(.52,.75,dp)*.8*step(.05,abs(wn.y)+.3)); base *= mix(.93,1.03,nC.r); } totalEmissiveRadiance += base*vec3(1.,.95,.84)*(1.-uNight)*mix(.34,.5,fo); sBump = fo*.02; sRough = .95; }
else if (kd==22) { // boat paint: brushed on thick year after year, chipped to the wood, sun-dulled
  vec2 pq = vec2(WP.x-WP.z,WP.y*5.); float gr = texture2D(uNoise,pq*.7).g, ch = tri(WP,wn,3.7).r*.55+nC.g*.45; base *= mix(.86,1.06,nB.r)*mix(.92,1.06,gr); base = mix(base, base*vec3(.78,.70,.58), smoothstep(.5,.8,nC.r)*.4); base = mix(base, vec3(.36,.30,.23)*mix(.7,1.2,gr), smoothstep(.71,.735,ch)*.8); sRough = mix(.26,.5,nB.g); sBump = gr*.0025-smoothstep(.71,.735,ch)*.002; }
else if (kd==21) { // woven cane: flat strands over and under, dark in the gaps
  float px = fwidth(WP.x)+fwidth(WP.y)+fwidth(WP.z), fw = smoothstep(.012,.003,px); vec2 cw = vec2((abs(wn.x)>abs(wn.z)?WP.z:WP.x)*62., (abs(wn.y)>.7?(abs(wn.x)>abs(wn.z)?WP.x:WP.z):WP.y)*62.); vec2 cf = abs(fract(cw)-.5)*2.; float ov = mod(floor(cw.x)+floor(cw.y),2.); float st = ov>.5 ? 1.-pow(cf.x,4.) : 1.-pow(cf.y,4.);
  base *= mix(.72,mix(.30,1.12,st),fw)*mix(.82,1.12,nB.r)*mix(.72,1.22,ov*fw+.5*(1.-fw)); base = mix(base, base*vec3(.62,.55,.48), smoothstep(.55,.75,nC.g)*.45); sRough = .55; sBump = st*fw*.0016; }
else if (kd==23) { // old carved stone: pitted, black with lichen where rain lies, streaked where it runs down
  float px3 = distance(cameraPosition,WP), nr = smoothstep(14.,3.,px3); vec4 nD = tri(WP,wn,3.9), nE = tri(WP.zyx+5.,wn.zyx,11.); float up = smoothstep(.25,.85,wn.y), side = 1.-smoothstep(.3,.7,abs(wn.y)); float wx = smoothstep(.35,.65,abs(wn.x)/(abs(wn.x)+abs(wn.z)+1e-4));
  vec2 r1 = mix(texture2D(uNoise,vec2(WP.x*.9,WP.y*.045)).rg,texture2D(uNoise,vec2(WP.z*.9,WP.y*.045)).rg,wx), r2 = mix(texture2D(uNoise,vec2(WP.x*3.1,WP.y*.11)).rg,texture2D(uNoise,vec2(WP.z*3.1,WP.y*.11)).rg,wx); float run = r1.r*.6+r2.g*.4; base *= mix(.80,1.12,nB.r)*mix(.86,1.10,nC.g)*mix(1.,mix(.80,1.14,nD.r),nr); base = mix(base, base*vec3(1.08,.96,.84), smoothstep(.45,.75,nB.g)*.45);
  float grime = smoothstep(.50,.70,nC.r*.45+nD.g*.30+nB.b*.25+up*.10); base = mix(base, vec3(dot(base,vec3(.33)))*vec3(.40,.39,.37), grime*.72); base = mix(base, base*vec3(.52,.51,.50), side*smoothstep(.51,.68,run)*mix(.15,.95,smoothstep(.38,.62,nB.g*.6+nC.b*.4))); base = mix(base, base*vec3(1.16,1.14,1.12), side*smoothstep(.46,.34,run)*.45);
  base = mix(base, vec3(.56,.55,.48), smoothstep(.66,.74,nC.b*.5+nD.b*.5)*.55*nr); float pit = smoothstep(.36,.24,nD.r*.45+nE.g*.55)*nr; base *= 1.-.38*pit; sBump = (nD.r*.010+nE.g*.0035-pit*.004)*nr+nC.r*.010; sRough = mix(.92,.80,grime); }
else if (kd==24) { // the fountain's pool: dark, ringed where the water falls in
  float d1 = distance(WP.xz,uSpout.xy), d2 = distance(WP.xz,uSpout.zw), h1 = sin(d1*62.-uTime*11.)*exp(-d1*3.2)+.5*sin(d1*97.-uTime*17.)*exp(-d1*5.), h2 = sin(d2*62.-uTime*11.+1.)*exp(-d2*3.2)+.5*sin(d2*97.-uTime*17.)*exp(-d2*5.); float w1 = texture2D(uNoise,WP.xz*.9+uTime*.021).r+texture2D(uNoise,WP.zx*1.3-uTime*.017).g;
  base = mix(base, vec3(.12,.10,.035), smoothstep(.45,.75,nC.r)*.5); float d = min(d1,d2), fo = smoothstep(.10,.02,d+.05*texture2D(uNoise,WP.xz*7.+uTime*.9).r); base = mix(base, vec3(.62,.66,.64), fo*.7); sBump = (h1+h2)*.0022+w1*.006; sRough = mix(.13,.5,fo); }
else if (kd==25) { float up = texture2D(uNoise,WP.xz*.9+WP.y*.5).g; base *= mix(.8,1.3,up); sRough = .16; totalEmissiveRadiance += vec3(1.,.60,.27)*uLampOn*uAwake*mix(.05,.34,smoothstep(.35,.65,up)); } // window glass, lit from inside while people are up
else if (kd==13) { base = mix(vec3(.62,.60,.52), vec3(.9,.7,.4), uLampOn); sRough=.18; totalEmissiveRadiance += vec3(1.,.62,.27)*uLampOn*4.5; }
diffuseColor.rgb = base;`;

/** Rain darkens stone and leaves a sheen on whatever faces the sky; ground under arches and in tunnels stays dry. */
const RAINED = `
if (uWet>.01) { vec2 wq = (vec2(vWPos.x,-vWPos.z)-uOccBox.xy)/uOccBox.zw; vec4 wo = texture2D(uOcc,wq); float win = step(0.,wq.x)*step(wq.x,1.)*step(0.,wq.y)*step(wq.y,1.), dry = win*wo.b*smoothstep(wo.a+.4,wo.a-.2,vWPos.y);
  float up = smoothstep(.15,.8,normalize(vWNor).y), wt = uWet*(1.-dry), pool = smoothstep(.50,.66,texture2D(uNoise,vWPos.xz*.11).r*.7+texture2D(uNoise,vWPos.xz*.57).g*.3); diffuseColor.rgb *= mix(1.,mix(.80,.56,up),wt); sRough = mix(sRough,mix(sRough*.75,mix(.46,.20,pool),up),wt); sBump *= 1.-.8*up*wt; }
`;
export function makeMaterial(opts = {}, { lamps = 8, surface = true, wind = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, vertexColors: true, ...opts });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWPos; varying vec3 vWNor; flat varying float vKind; ${surface ? 'attribute float aKind, aTop;' : ''} ${wind ? 'attribute vec2 aLf; varying vec2 vLf;' : ''} varying float vTop; uniform float uTime, uGust;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n vec3 wnn = objectNormal;\n#ifdef USE_INSTANCING\n wnn = mat3(instanceMatrix)*wnn;\n#endif\n vWNor = normalize(mat3(modelMatrix)*wnn);`)
      .replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace('vec4 shadowWorldPosition;', '#ifdef DOUBLE_SIDED\n if (dot(shadowWorldNormal, cameraPosition-worldPosition.xyz)<0.) shadowWorldNormal=-shadowWorldNormal; // look the shadow up on the side being seen\n#endif\n vec4 shadowWorldPosition;'))
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vec4 wpp = vec4(transformed,1.);\n#ifdef USE_INSTANCING\n wpp = instanceMatrix*wpp;\n#endif\n vWPos = (modelMatrix*wpp).xyz; vKind = ${surface ? 'aKind' : '8.'}; vTop = ${surface ? 'aTop' : '99.'};${wind ? ' vLf = aLf; transformed.x += (sin(uTime*1.3+vWPos.x*.4+vWPos.z*.3)*(.02+.04*uGust)+uGust*uGust*.022*(1.+sin(uTime*3.1+vWPos.x*.9)*.6))*transformed.y;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n#define LAMPS ${lamps}\n${surface ? SURF : ''}\n${wind ? '#define LEAF\nuniform sampler2D uLeaf; varying vec2 vLf;\n' : ''}${surface || wind ? FLOOD_GLSL : ''}${PARS.replace('TREADS_HERE', surface ? TREAD_GLSL : '')}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${surface ? SURFACE + RAINED : (wind ? 'float sRough = roughness, sBump = 0.; if (vLf.x>-.5) { vec4 lt = texture2D(uLeaf,vLf); if (lt.g<.42) discard; diffuseColor.rgb *= mix(.26,1.12,lt.r)*vec3(.92,1.,.86); } else { vec3 an = abs(normalize(vWNor)); vec4 lt = texture2D(uLeaf,(an.y>.6?vWPos.xz:an.x>an.z?vWPos.zy:vWPos.xy)*.62); diffuseColor.rgb *= mix(.42,mix(.55,1.55,lt.r),lt.g); } { vec4 lf = tri(vWPos,normalize(vWNor),.9), lg = tri(vWPos,normalize(vWNor),.31); diffuseColor.rgb *= mix(.35,1.45,lf.r)*mix(.7,1.2,lg.g)*(1.+1.3*uLampOn*(1.-uNight*uNight)); }' : 'float sRough = roughness, sBump = 0.;')}`)
      .replace('#include <normal_fragment_begin>', wind ? '#include <normal_fragment_begin>\n normal = normalize(vNormal);' : '#include <normal_fragment_begin>')
      .replace('#include <roughnessmap_fragment>', surface ? 'float roughnessFactor = sRough;' : '#include <roughnessmap_fragment>')
      .replace('#include <normal_fragment_maps>', surface ? `#include <normal_fragment_maps>\n { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); float hx = dFdx(sBump), hy = dFdy(sBump); vec3 r1 = cross(dy,normal), r2 = cross(normal,dx); float det = dot(dx,r1); float fade = 1.-smoothstep(25.,120.,length(vViewPosition)); normal = normalize(abs(det)*normal - sign(det)*((fade*hx+dFdx(sBig))*r1+(fade*hy+dFdy(sBig))*r2)); if (kd==9) normal = normalize(normal-(viewMatrix*vec4(sGrad.x,0.,sGrad.y,0.)).xyz); }` : '#include <normal_fragment_maps>')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec2 oq = (vec2(vWPos.x,-vWPos.z)-uOccBox.xy)/uOccBox.zw; vec4 oc = texture2D(uOcc, oq); float inb = step(0.,oq.x)*step(0.,oq.y)*step(oq.x,1.)*step(oq.y,1.);
          float occ = 1.-inb*oc.g*.68*smoothstep(-1.,9.,oc.r-vWPos.y); vec3 warm = mix(vec3(1.), vec3(1.08,1.0,.90), inb*(1.-uNight)*smoothstep(.05,.4,oc.g)); { vec3 al = max(diffuseColor.rgb, vec3(.01)), ir = reflectedLight.indirectDiffuse/al; reflectedLight.indirectDiffuse = al*mix(ir, vec3(dot(ir, vec3(.33))), .8*(1.-uNight*uNight)) * mix(mix(vec3(1.12,1.05,.95), vec3(.95,1.02,1.07), uLampOn), vec3(1.), uNight*uNight); } float tunl = 1.-inb*oc.b*smoothstep(oc.a+.4,oc.a-.2,vWPos.y); occ *= tunl; reflectedLight.indirectDiffuse *= occ*warm; reflectedLight.indirectSpecular *= occ; ${surface ? 'if (kd==24) reflectedLight.indirectSpecular *= vec3(.50,.47,.36);' : ''}
          vec3 wN = inverseTransformDirection(normal, viewMatrix);
          ${surface ? 'if (uFlood>.01 && kd==6)' : wind ? 'if (uFlood>.01 && vWPos.y>24.)' : 'if (false)'} { ${surface || wind ? 'reflectedLight.directDiffuse += mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33))),.6)*floodLight(vWPos,wN);' : ''} }
          ${surface || wind ? 'if (uWash>.01 && vWPos.x>74. && vWPos.x<132. && vWPos.z>-98. && vWPos.z<20.) reflectedLight.directDiffuse += mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.4,.4,.2)))*1.25,.5)*washLight(vWPos,wN);' : ''}
          if (uHead.w>.01) { vec3 L = uHead.xyz-vWPos; float d2 = dot(L,L); if (d2<2500.) { L *= inversesqrt(d2); float c = dot(-L,uHeadD); reflectedLight.directDiffuse += diffuseColor.rgb*vec3(1.,.83,.58)*(smoothstep(.80,.985,c)+.25*smoothstep(.45,.9,c))*(max(0.,dot(wN,L))*.8+.2)*uHead.w*1.5/(1.+d2*.035)*pow(1.-d2/2500.,2.); } } // the lamp of the Vespa being ridden
          { vec2 od = vec2(wN.x,-wN.z)/uOccBox.zw; vec3 bn = textureLod(uBounce, oq+od*2.6, 2.4).rgb*.6+textureLod(uBounce, oq+od*8., 4.).rgb*.4; vec2 gq = (vec2(vWPos.x,-vWPos.z)-uGndBox.xy)/uGndBox.zw; float up = max(0.,vWPos.y-texture2D(uGnd,gq).r);
            reflectedLight.indirectDiffuse += diffuseColor.rgb*min(bn,vec3(2.))*(.53-.45*wN.y)*mix(.28,1.,exp(-up*.07))*inb*tunl*.95; }
          #ifdef LEAF
            { vec3 Lw = uSunDir; float thr = max(0.,dot(-wN,Lw))*.75+pow(max(0.,dot(normalize(vWPos-cameraPosition),Lw)),5.)*.6; reflectedLight.directDiffuse += directLight.color*diffuseColor.rgb*vec3(1.05,1.15,.45)*thr*RECIPROCAL_PI; } // sun coming through the leaf
          #endif
          vec3 sp; vec3 ll = lampLight(vWPos, wN, normalize(cameraPosition-vWPos), roughnessFactor, sp);
          reflectedLight.directDiffuse += ll*diffuseColor.rgb; reflectedLight.directSpecular += sp*.4; }`)
      .replace('#include <fog_fragment>', `{ // haze: thickest low down, scattering blue first, and glowing towards the sun
        vec3 rd = vWPos-cameraPosition; float D = length(rd); rd /= max(D,.01); float dy = (vWPos.y-cameraPosition.y)/700., hz = exp(-max(cameraPosition.y,0.)/700.)*(abs(dy)<.001?1.:(1.-exp(-dy))/dy); vec3 tr = exp(-D*fogDensity*.92*clamp(hz,.2,1.5)*vec3(.72,1.,1.42));
        vec3 fc = fogColor + uSunGlow*(pow(max(dot(rd,uSunDir),0.),7.)*.55+pow(max(dot(rd,uSunDir),0.),2.)*.10); gl_FragColor.rgb = mix(fc, gl_FragColor.rgb, tr); }`);
  };
  m.customProgramCacheKey = () => `atrani-${lamps}-${surface}-${wind}`;
  return m;
}
