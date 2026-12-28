/** Footprints on the beach: one small table of the latest print in every half metre of sand, which the sand shader looks up. Each fades after about a minute. */
import * as THREE from 'three';
import { shared, K } from './materials.js';
const X0 = -36, Y0 = -122, C = .5, NX = 232, NY = 208;
export class Tread {
  constructor(T, kind) { this.T = T; this.kind = kind; this.d = new Float32Array(NX * NY * 4).fill(-1e4); this.tex = new THREE.DataTexture(this.d, NX, NY, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; shared.uTread.value = this.tex; this.gone = 0; this.side = 1; this.x = this.y = null; }
  put(x, y, a, side, t) { const px = x - Math.sin(a) * side * .095, py = y + Math.cos(a) * side * .095, u = (px - X0) / C, v = (py - Y0) / C, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= NX || j >= NY) return; const o = (j * NX + i) * 4; this.d[o] = u - i; this.d[o + 1] = v - j; this.d[o + 2] = ((a % 6.28319) + 6.28319) % 6.28319 + (side > 0 ? 10 : 0); this.d[o + 3] = t; this.tex.needsUpdate = true; }
  /** Called for every moment on foot. */
  walk(w, t) {
    const x = w.p.x, y = -w.p.z; if (this.x === null || Math.hypot(x - this.x, y - this.y) > 1.5) { this.x = x; this.y = y; this.gone = 0; return; }
    const dx = x - this.x, dy = y - this.y, l = Math.hypot(dx, dy); this.x = x; this.y = y; const landed = this.up && !w.air; this.up = w.air; if (w.air) return; if (l > 1e-5) this.a = Math.atan2(dy, dx); this.gone += l;
    const v = Math.hypot(w.vel.x, w.vel.z), stride = Math.min(1.15, .42 + v * .17); if (!landed && this.gone < stride) return; this.gone = 0; const h = this.T.height(x, y); if (h < .05 || Math.abs(w.p.y - h) > .15 || this.kind(x, y, h)?.k !== K.SAND) return; if (landed) this.put(x, y, this.a ?? 0, -this.side, t); this.put(x, y, this.a ?? 0, this.side, t); this.side = -this.side;
  }
}
export const TREAD_GLSL = /* glsl */`
uniform highp sampler2D uTread;
float sole(vec2 q){ float d = min(length((q-vec2(.006,.058))/vec2(.049,.090))-1., min(length((q-vec2(0.,-.092))/vec2(.036,.048))-1., length((q-vec2(.004,-.02))/vec2(.031,.085))-1.)); return .32*exp(-pow((d-.30)/.17,2.))-smoothstep(.14,-.30,d)*(1.-.045*sin(q.y*250.)); }
/** Slope in xy (east, north), height in z, all faded by age. */
vec3 treads(vec2 p, float t, float wash){ vec2 u = (p-vec2(${X0.toFixed(1)},${Y0.toFixed(1)}))/${C}; vec3 s = vec3(0.); ivec2 b = ivec2(floor(u-.5)); for(int j=0;j<2;j++) for(int i=0;i<2;i++){ ivec2 c = b+ivec2(i,j); if(c.x<0||c.y<0||c.x>=${NX}||c.y>=${NY}) continue; vec4 k = texelFetch(uTread,c,0); float age = t-k.w; if(age<0.||age>75.) continue; float life = 1.-smoothstep(45.,75.,age*wash); if(life<=0.) continue;
  vec2 o = (u-vec2(c)-k.xy)*${C}; if(dot(o,o)>.045) continue; float sd = k.z>9.?1.:-1., a = k.z>9.?k.z-10.:k.z, ca = cos(a), sa = sin(a); vec2 q = vec2((o.x*sa-o.y*ca)*sd, o.x*ca+o.y*sa); float h = sole(q), gx = (sole(q+vec2(.004,0.))-h)*250.*sd, gy = (sole(q+vec2(0.,.004))-h)*250.; s += vec3(gx*sa+gy*ca, -gx*ca+gy*sa, h)*life; } return s; }
`;
