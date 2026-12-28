import * as THREE from 'three';
/** Focal lengths as on a full-frame camera: the long side of the picture is 36 mm of film. mm 0: the usual view. */
export const LENSES = [[0, 'Standard view'], [12, '12mm ultra wide'], [16, '16mm wide'], [24, '24mm wide'], [35, '35mm street'], [50, '50mm normal'], [85, '85mm portrait'], [135, '135mm telephoto'], [200, '200mm telephoto']].map(([mm, name]) => ({ id: String(mm), mm, name }));
/** Vertical angle of view in degrees. */
export const angle = (mm, aspect) => (mm ? 360 / Math.PI * Math.atan(18 / mm / Math.max(1, aspect)) : aspect < 1 ? 76 : 62);
/** con: contrast, below 0 flatter; sat: colour; mono: 1 for one tone, weighing red, green and blue by w; lo and hi: what black and white turn into; hdr: shadows opened, highlights held and texture brought out. */
export const FILTERS = [
  { id: 'none', name: 'No filter' },
  { id: 'hdr', name: 'HDR', hdr: .36, sat: 1.07, con: .05 },
  { id: 'airy', name: 'Bright and airy', airy: 1 }, // a magazine look: pale silvery sea and sky, white walls, dusty reds, neutral stone and deep shade
  { id: 'contrast', name: 'High contrast', con: .75, sat: 1.06 },
  { id: 'muted', name: 'Muted', con: -.1, sat: .62, lo: [.06, .065, .075], hi: [.97, .96, .94] },
  { id: 'warm', name: 'Warm film', con: .18, sat: .95, lo: [.055, .035, .045], hi: [1.03, .97, .84] },
  { id: 'cool', name: 'Cool film', con: .2, sat: .82, lo: [.01, .035, .07], hi: [.93, .99, 1.03] },
  { id: 'mono', name: 'Black and white', con: .38, mono: 1, w: [.5, .4, .1] }, // as through a yellow-orange filter: the sky goes dark behind the town
  { id: 'noir', name: 'High contrast B&W', con: 1.25, mono: 1, w: [.64, .34, .02] }, // through a red filter, printed hard
  { id: 'sepia', name: 'Sepia', con: .1, mono: 1, w: [.4, .45, .15], lo: [.12, .07, .035], hi: [1, .92, .75] }
];
const V = (a, d) => new THREE.Vector3(...(a || d));
export const gradeState = { uFil: { value: new THREE.Vector4(0, 0, 1, 0) }, uFilW: { value: V(null, [.3, .6, .1]) }, uFilLo: { value: V(null, [0, 0, 0]) }, uFilHi: { value: V(null, [1, 1, 1]) }, uFilOn: { value: 0 }, uFilAiry: { value: 0 }, uAsp: { value: 1.6 } };
export function setGrade(f) { const G = gradeState; G.uFilOn.value = f.id === 'none' ? 0 : 1; G.uFilAiry.value = f.airy || 0; G.uFil.value.set(f.hdr || 0, f.con || 0, f.sat ?? 1, f.mono || 0); G.uFilW.value.copy(V(f.w, [.3, .6, .1])); G.uFilLo.value.copy(V(f.lo, [0, 0, 0])); G.uFilHi.value.copy(V(f.hi, [1, 1, 1])); }
export const GRADE_PARS = 'uniform vec4 uFil; uniform vec3 uFilW,uFilLo,uFilHi; uniform float uFilOn,uFilAiry,uAsp; uniform sampler2D uLum,uAvg;\n';
/** Works on the finished picture, c. uLum: how bright each part of the view is, very coarse; uAvg: the whole of it. */
export const GRADE = /* glsl */`
  if (uFilOn > .5) { vec3 c = gl_FragColor.rgb; const vec3 Y = vec3(.2126,.7152,.0722);
    if (uFil.x > 0.) { float loc = 0., near = 0.; for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++) loc += texture2D(uLum, vUv+vec2(i,j)*.045).r*(i==0?2.:1.)*(j==0?2.:1.)/16.;
      vec2 e = vec2(1./uAsp,1.)*.0045; for (int k=0;k<8;k++) { float a = float(k)*.7854; near += log(dot(texture2D(tDiffuse, vUv+vec2(cos(a),sin(a))*e*(mod(float(k),2.)<.5?1.:.5)).rgb,Y)+.004)/8.; }
      float fine = clamp(log(dot(texture2D(tDiffuse,vUv).rgb,Y)+.004)-near, -.7, .7), open = clamp((texture2D(uAvg,vec2(.5)).r-loc)*.34, -.38, .75);
      c *= exp(uFil.x*(open+.42*fine+.10)); vec3 over = max(vec3(0.),c-.72); c = min(c,vec3(.72))+over/(1.+over/.28); }
    if (uFilAiry > .5) { c = clamp(c,0.,1.); float l = dot(c,Y), hi = max(c.r,max(c.g,c.b))+.001;
      float blue = smoothstep(.0,.26,(c.b-c.r)/hi)*smoothstep(.1,.34,l), leaf = smoothstep(.0,.12,(c.g-max(c.r*.97,c.b))/hi), red = smoothstep(.26,.5,(c.r-c.b)/hi)*smoothstep(.02,.2,(c.r-c.g)/hi)*smoothstep(.12,.35,l);
      float s = l < .55 ? .55*pow(l/.55,1.4) : 1.-.45*pow((1.-l)/.45,1.75); // steeper through the middle: shade deepens and walls go white
      vec3 stone = mix(vec3(s), c*s/max(l,.001), mix(.6,1.05,leaf))*vec3(.99,.995,1.015), pale = pow(c,vec3(.43)); pale = mix(vec3(dot(pale,Y)),pale,.66)*vec3(1.012,1.,1.012);
      vec3 dusty = pow(c,vec3(.6)); dusty = mix(vec3(dot(dusty,Y)),dusty,.68); c = mix(mix(stone,dusty,red),pale,blue); }
    c = clamp(c,0.,1.); c = mix(vec3(dot(c,Y)), c, uFil.z); c = mix(c, vec3(dot(c,uFilW)), uFil.w);
    c = uFil.y > 0. ? clamp(mix(c, c*c*(3.-2.*c), uFil.y),0.,1.) : mix(c, vec3(.5), -uFil.y); gl_FragColor.rgb = clamp(uFilLo+c*(uFilHi-uFilLo),0.,1.); }
`;
