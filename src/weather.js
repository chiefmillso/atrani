import * as THREE from 'three';
/**
 * Sea and sky together. amp: height of each wave train in metres, longest last (see WAVES in water.js); chop: small ripples; cap: white horses;
 * surf, run: size of the breakers and how far they climb the sand; cum: fair-weather heaps of cloud; over: grey sheet across the sky; dark: how heavy it is;
 * sun, light: what is left of the sunlight and of the sky light on the water; fog: haze; rain, wet, wind: 0 to 1.
 */
const P = (id, name, o) => ({ id, name, amp: [.085, .05, .028, .014, 0, 0], chop: 1, cap: 0, surf: 1, run: 3.1, cum: 0, over: 0, dark: 0, sun: 1, light: 1, fog: 1, rain: 0, wet: 0, wind: .25, ...o });
export const WEATHER = [
  P('calm', 'Calm sea', { amp: [.022, .014, .009, .005, 0, 0], chop: .42, surf: .4, run: 2.4, wind: .08 }),
  P('fair', 'Fair', {}),
  P('breezy', 'Breezy', { amp: [.20, .12, .06, .025, .10, .06], chop: 1.4, cap: .45, surf: 1.4, run: 4, cum: .62, sun: .94, wind: .55 }),
  P('swell', 'Big waves', { amp: [.16, .08, .03, .015, .42, .72], chop: 1.05, cap: .3, surf: 2.1, run: 5.6, cum: .34, wind: .4 }),
  P('overcast', 'Overcast', { amp: [.12, .07, .035, .016, .08, .05], chop: 1.15, cap: .08, surf: 1.15, run: 3.5, over: .94, dark: .3, sun: .10, light: .72, fog: 2.4, wind: .35 }),
  P('rain', 'Rain', { amp: [.15, .09, .045, .02, .14, .1], chop: 1.3, cap: .2, surf: 1.4, run: 4, over: 1, dark: .58, sun: .03, light: .55, fog: 6, rain: .5, wet: .9, wind: .45 }),
  P('storm', 'Storm', { amp: [.34, .20, .10, .035, .62, .95], chop: 1.9, cap: 1, surf: 2.6, run: 7, over: 1, dark: 1, sun: 0, light: .36, fog: 9, rain: 1, wet: 1, wind: 1 }),
];
const copy = (o) => ({ ...o, amp: [...o.amp] });
/** What the weather is now, moving towards what was chosen. */
export class Weather {
  constructor(id) { this.to = WEATHER.find((w) => w.id === id) || WEATHER[1]; this.now = copy(this.to); this.left = 0; this.drift = 0; this.flash = 0; this.next = 6; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; this.rain = rainfall(); }
  set(id, atOnce) { this.to = WEATHER.find((w) => w.id === id) || WEATHER[1]; this.left = atOnce ? 0 : 6; if (atOnce) Object.assign(this.now, copy(this.to)); }
  /** Returns true while the weather is still changing. */
  step(dt, thunder) {
    const n = this.now, o = this.to; this.drift += dt * (.002 + .010 * n.wind); this.flash *= Math.exp(-dt * 4.5); // one soft flash at a time, never a flicker
    if (n.dark > .9 && n.rain > .9 && (this.next -= dt) < 0) { const near = Math.random(); this.next = 11 + Math.random() * 18; if (!this.still) this.flash = .35 + .65 * near; thunder(1 + (1 - near) * 4, .35 + .65 * near); }
    if (this.left <= 0) return false; const k = this.left <= dt ? 1 : Math.min(1, dt / this.left * 1.6); this.left -= dt; for (const q in n) if (q === 'amp') n.amp.forEach((v, i) => (n.amp[i] += (o.amp[i] - v) * k)); else if (typeof n[q] === 'number') n[q] += (o[q] - n[q]) * k; return true;
  }
}
/** Falling drops in a box that follows the eye. */
function rainfall() {
  const N = 5200, p = [], e = []; let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < N; i++) { const a = [r(), r(), r()], q = r(); for (const t of [0, 1]) { p.push(...a); e.push(t, q); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(e, 2));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, amount: { value: 0 }, wind: { value: 0 }, eye: { value: new THREE.Vector3() }, tint: { value: new THREE.Color() } },
    vertexShader: 'attribute vec2 e; uniform float t,amount,wind; uniform vec3 eye; varying float a; void main(){ vec3 B=vec3(26.,15.,26.), v=vec3(wind*3.6,-9.5-e.y*2.,-wind*2.4); vec3 p=mod(position*B+v*t-eye,B)-.5*B+eye; p+=v*(.020+.016*amount)*e.x; float d=distance(p,eye); a=step(e.y,amount)*smoothstep(13.,8.,d)*smoothstep(.5,1.6,d); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
    fragmentShader: 'uniform vec3 tint; varying float a; void main(){ if(a<.01) discard; gl_FragColor=vec4(tint,a*.27); }' });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.visible = false; l.renderOrder = 9; return l;
}
