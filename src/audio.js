/** Sea, wind, rain, thunder, bells, dogs and engine are synthesised here; only the voices in the piazza come from files (see tools/build_voices.py). */
const TABLES = [[.3, 5.9], [10.5, 6.1], [3.4, 11.6]], TALK = 5.8, LEAD = .1; // where people sit, x east and y north, and how high their voices are
const STROKE = 3.8, HUSH = 150; // seconds between strokes of the bell, and the least time from one striking of the hour to the next, however fast the clock is run
const YARD = [-47, 66, 15.6]; // the square in front of the school
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const DOGS = [[-70, 95, 38, 235, 1], [-95, 185, 55, 390, .8], [95, 95, 48, 300, .9], [-20, 60, 16, 610, .55], [-75, -60, 24, 440, .7]]; // yards about the town: x, y, height, pitch of the bark, loudness
/** Water falling into a pool: each bubble it drags under rings for a moment, rising as it closes, over a thin wash. The end runs on into the beginning. */
function trickle(R, secs = 7) {
  const n = R * secs, d = new Float32Array(n), TAU = 6.28319; let lp = 0, hp = 0; const wash = (i) => .8 + .2 * Math.sin(i / n * TAU * 3) * Math.sin(i / n * TAU * 5 + 1);
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; lp += .30 * (w - lp); hp += .06 * (lp - hp); d[i] = (lp - hp) * .035 * wash(i); }
  for (let k = 0; k < secs * 62; k++) { const u = Math.random(), f = 420 * Math.pow(7.5, u), q = 26 + f * .034, a = (.05 + .30 * Math.random() ** 3) * (1.15 - .75 * u), rise = 2 + Math.random() * 9, o = Math.floor(Math.random() * n), m = Math.min(n, Math.floor(R * 5 / q)); for (let i = 0; i < m; i++) { const t = i / R; d[(o + i) % n] += a * Math.sin(TAU * f * t * (1 + rise * t * .5)) * Math.exp(-q * t) * Math.min(1, t * 900); } }
  return d;
}
export class Ambience {
  start() {
    if (this.ctx) return this.ctx.resume(); const c = (this.ctx = new AudioContext()), out = (this.out = c.createGain()); out.gain.value = .7; out.connect(c.destination);
    const buf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = .97 * b + .03 * (Math.random() * 2 - 1); d[i] = b * 6; } this.noise = buf;
    const noise = (type, f, q = .5) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(out); s.start(0, Math.random() * 4); return g; };
    this.wave = noise('lowpass', 620); this.hiss = noise('bandpass', 2400, .4); this.wind = noise('lowpass', 210); this.gale = noise('bandpass', 520, 1.6); this.rain = noise('highpass', 1500, .3); this.patter = noise('bandpass', 5200, .7); this.boom = (() => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 110; const g = c.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(); return { f, g }; })(); this.voices(); this.pour();
    this.eng = c.createGain(); this.eng.gain.value = 0; const lp = c.createBiquadFilter(); lp.frequency.value = 260; this.osc = [1, 1.51, .5].map((m) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 38 * m; o.connect(lp); o.start(); return [o, m]; }); lp.connect(this.eng).connect(out);
    this.cr = c.createGain(); this.cr.gain.value = 0; this.cr.connect(out); for (const [f, r] of [[4150, 17], [4480, 13.4]]) { const o = c.createOscillator(), a = c.createGain(), l = c.createOscillator(), la = c.createGain(); o.frequency.value = f; l.type = 'square'; l.frequency.value = r; a.gain.value = .5; la.gain.value = .5; l.connect(la).connect(a.gain); o.connect(a).connect(this.cr); o.start(); l.start(); }
  }
  /** The fountain in the square, heard from each of its two spouts and lost within a few steps. at: [[x, height, z], ...] as three.js has them. */
  pour() {
    if (!this.spouts || !this.ctx) return; const c = this.ctx, d = trickle(c.sampleRate), b = c.createBuffer(1, d.length, c.sampleRate); b.copyToChannel(d, 0); this.jets = c.createGain(); this.jets.gain.value = 1.7; this.jets.connect(this.out);
    this.spouts.forEach(([x, y, z], i) => { const s = c.createBufferSource(), p = c.createPanner(); s.buffer = b; s.loop = true; s.playbackRate.value = i ? .93 : 1.04; p.panningModel = 'equalpower'; p.distanceModel = 'exponential'; p.refDistance = 1.6; p.rolloffFactor = 1.45; p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; s.connect(p).connect(this.jets); s.start(0, i * 3.1); });
  }
  /** The files are fetched only once sound is on; until they arrive the square is simply quiet. */
  voices() {
    const c = this.ctx, load = async (name, to) => { try { const r = await fetch(new URL(`audio/${name}.mp3`, document.baseURI)); if (!r.ok) return; const b = await c.decodeAudioData(await r.arrayBuffer()), s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = LEAD; s.loopEnd = b.duration - LEAD * 3; s.connect(to); s.start(0, LEAD + Math.random() * (s.loopEnd - LEAD)); this.loaded = (this.loaded || 0) + 1; } catch { /* no voices, the rest still plays */ } };
    this.crowd = c.createGain(); this.crowd.gain.value = 0; this.crowd.connect(this.out); load('crowd', this.crowd); this.talk = c.createGain(); this.talk.gain.value = 0; this.talk.connect(this.out);
    TABLES.forEach(([x, y], i) => { const p = c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'exponential'; p.refDistance = 2.2; p.rolloffFactor = 1.7; p.positionX.value = x; p.positionY.value = TALK; p.positionZ.value = -y; p.connect(this.talk); load(`table-${i + 1}`, p); });
    this.kids = c.createGain(); this.kids.gain.value = 0; const kp = c.createPanner(); kp.panningModel = 'equalpower'; kp.distanceModel = 'exponential'; kp.refDistance = 9; kp.rolloffFactor = 1.5; kp.positionX.value = YARD[0]; kp.positionY.value = YARD[2]; kp.positionZ.value = -YARD[1]; kp.connect(this.kids); this.kids.connect(this.out); load('school', kp);
  }
  /** Dinner in the piazza: loudest among the tables, a murmur in the lanes round about. */
  square(cam, people) {
    if (!this.crowd) return; const c = this.ctx, n = c.currentTime, L = c.listener, e = cam.matrixWorld.elements, at = cam.position, set = (k, v) => { if (L[k]) L[k].setTargetAtTime(v, n, .08); }; if (L.positionX) { set('positionX', at.x); set('positionY', at.y); set('positionZ', at.z); set('forwardX', -e[8]); set('forwardY', -e[9]); set('forwardZ', -e[10]); set('upX', e[4]); set('upY', e[5]); set('upZ', e[6]); } else { L.setPosition(at.x, at.y, at.z); L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); }
    const d = Math.hypot(Math.max(0, Math.abs(at.x - 5) - 8), Math.max(0, Math.abs(-at.z - 8) - 6), Math.max(0, at.y - 8)), near = Math.exp(-d / 9), p = Math.max(0, people); this.crowd.gain.setTargetAtTime(p * near * .42, n, .3); this.talk.gain.setTargetAtTime(Math.min(1, p * 1.6) * Math.min(1, near * 1.2) * .8, n, .3); this.people = p * near;
  }
  /** Vespas on the coast road, heard and not seen: a small two-stroke changing up through the gears, then going by. road: points [x east, y north, z]. */
  scooters(road) {
    const D = [0]; for (let i = 1; i < road.length; i++) D.push(D[i - 1] + Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1])); this.road = { p: road, D, len: D.at(-1) }; this.bikes = []; this.wait = 5;
  }
  putter() { // two seconds of exhaust at 75 strokes a second, no two quite alike; it loops, and its speed sets the pitch
    if (this.stroke) return this.stroke; const c = this.ctx, R = c.sampleRate, n = R * 2, b = c.createBuffer(1, n, R), d = b.getChannelData(0); for (let k = 0; k < 150; k++) { const a = (k % 2 ? .82 : 1) * (.8 + Math.random() * .4), o = Math.floor((k + (Math.random() - .5) * .07 + 1) / 75 * R); for (let i = 0; i < R * .03; i++) { const s = i / R; d[(o + i) % n] += a * (Math.sin(s * 1130) * Math.exp(-s * 130) + .55 * Math.sin(s * 2900) * Math.exp(-s * 210) + .28 * Math.sin(s * 6900) * Math.exp(-s * 300) + .22 * (Math.random() * 2 - 1) * Math.exp(-s * 260)); } } return (this.stroke = b);
  }
  bike(from = 0) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createPanner(); s.buffer = this.putter(); s.loop = true; f.type = 'lowpass'; g.gain.value = 0; p.panningModel = 'equalpower'; p.distanceModel = 'exponential'; p.refDistance = 7; p.rolloffFactor = 1.35; s.connect(f).connect(g).connect(p).connect(this.out); s.start(0, Math.random() * 2);
    const b = { s, f, g, p, at: from, dir: Math.random() < .5 ? 1 : -1, v: 9 + Math.random() * 4, tone: .9 + Math.random() * .25, shift: Math.random() * 6, horn: Math.random() < .3 ? .35 + Math.random() * .3 : 2, age: 0, last: null }; this.bikes.push(b); return b;
  }
  toot(to) { const c = this.ctx, t = c.currentTime + .05; for (const [o, l] of [[0, .11], [.19, .2]]) for (const f of [415, 523]) { const q = c.createOscillator(), g = c.createGain(); q.type = 'sawtooth'; q.frequency.value = f; g.gain.setValueAtTime(0, t + o); g.gain.linearRampToValueAtTime(.16, t + o + .012); g.gain.setValueAtTime(.16, t + o + l); g.gain.linearRampToValueAtTime(0, t + o + l + .03); q.connect(g).connect(to); q.start(t + o); q.stop(t + o + l + .05); } }
  /** often: 0 to 1, how busy the road is */
  traffic(cam, often, dt) {
    if (!this.ctx || !this.road || dt <= 0) return; const R = this.road, n = this.ctx.currentTime; if ((this.wait -= dt) < 0) { if (often > .02 && this.bikes.length < 2) this.bike(); this.wait = (12 + Math.random() * 22) / Math.max(.15, often); }
    for (const b of this.bikes) {
      b.age += dt; b.at += b.v * dt; const u = b.dir > 0 ? b.at : R.len - b.at; let i = 1; while (i < R.p.length - 1 && R.D[i] < u) i++; const k = Math.max(0, Math.min(1, (u - R.D[i - 1]) / (R.D[i] - R.D[i - 1] || 1))), [A, B] = [R.p[i - 1], R.p[i]], x = A[0] + (B[0] - A[0]) * k, y = A[2] + (B[2] - A[2]) * k + .6, z = -(A[1] + (B[1] - A[1]) * k), d = Math.hypot(x - cam.position.x, y - cam.position.y, z - cam.position.z);
      const away = b.last === null ? 0 : Math.max(-16, Math.min(16, (d - b.last) / dt)), gear = ((b.age + b.shift) % 7.5) / 7.5, first = b.last === null; b.last = d; const set = (q, v) => (first ? q.setValueAtTime(v, n) : q.setTargetAtTime(v, n, .14)); set(b.p.positionX, x); set(b.p.positionY, y); set(b.p.positionZ, z); set(b.s.playbackRate, b.tone * (.86 + .5 * Math.min(1, gear * 1.6)) * 343 / (343 + away)); set(b.f.frequency, 500 + 4200 * Math.exp(-d / 45));
      const end = Math.min(1, b.at / 40, (R.len - b.at) / 40); b.g.gain.setTargetAtTime(Math.max(0, end) * .55, n, .2); if (b.at / R.len > b.horn) { b.horn = 2; this.toot(b.p); } if (b.at >= R.len) { b.done = true; b.s.stop(n + .5); setTimeout(() => b.p.disconnect(), 900); }
    }
    this.bikes = this.bikes.filter((b) => !b.done);
  }
  /** A sea breaking on rock: a thud, then the hiss of falling water. */
  crash(d, s) { const c = this.ctx; if (!c || d > 170 || c.currentTime - (this.lastCrash || 0) < .22) return; this.lastCrash = c.currentTime; const t = c.currentTime + d / 343, v = s * Math.min(1, 9 / (d + 4)); for (const [type, f0, f1, g0, rise, len] of [['lowpass', 420, 120, .75, .05, 1.1], ['bandpass', 1500, 2600, .34, .22, 2.4]]) { const o = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); o.buffer = this.noise; o.loop = true; f.type = type; f.Q.value = .4; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * g0, t + rise); g.gain.exponentialRampToValueAtTime(1e-4, t + len); o.connect(f).connect(g).connect(this.out); o.start(t, Math.random() * 3); o.stop(t + len + .05); } }
  thunder(wait, near) { if (!this.ctx) return; const { f, g } = this.boom, t = this.ctx.currentTime + wait, v = 1.5 * near; f.frequency.cancelScheduledValues(t); f.frequency.setValueAtTime(90 + 420 * near * near, t); f.frequency.exponentialRampToValueAtTime(70, t + 3.5); g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .09); for (let k = 1; k < 7; k++) g.gain.linearRampToValueAtTime(v * Math.exp(-k * .55) * (.5 + Math.random() * .8), t + k * .55); g.gain.linearRampToValueAtTime(0, t + 5.5); }
  /** The hour, struck slowly. */
  bell(vol, n = 1) { const c = this.ctx; if (!c) return; for (let k = 0; k < n; k++) for (const [m, a, d] of [[.5, .5, 7.5], [1, 1, 5.4], [1.19, .6, 4], [1.5, .4, 3], [2, .5, 2.4], [2.74, .25, 1.3]]) { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + .05 + k * STROKE; o.frequency.value = 392 * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a * .13, t + .008); g.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(g).connect(this.out); o.start(t); o.stop(t + d); } }
  /** The cliffs answering: distinct echoes from either side of the valley, then a long tail. Made once, as a sound that everything sent to it is stretched along. */
  valley() {
    if (this.cliffs) return this.cliffs; const c = this.ctx, R = c.sampleRate, n = Math.floor(R * 3.2), b = c.createBuffer(2, n, R); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / R; lp += (.34 - .08 * t) * (Math.random() * 2 - 1 - lp); d[i] = lp * .10 * Math.exp(-t / .75) * Math.min(1, t / .12); }
      for (const [t, g, side] of [[.23, .55, 0], [.41, .5, 1], [.68, .36, 0], [.97, .27, 1], [1.38, .17, 0], [1.9, .1, 1]]) for (let k = 0; k < 26; k++) d[Math.floor((t + Math.random() * .022 * (1 + t)) * R)] += g * (side === ch ? 1 : .3) * (Math.random() < .5 ? -.24 : .34);
      const e = Math.sqrt(d.reduce((a, v) => a + v * v, 0)); for (let i = 0; i < n; i++) d[i] /= e; } // so that the echo is as strong as what is sent, no more
    const v = c.createConvolver(), g = c.createGain(), f = c.createBiquadFilter(); v.normalize = false; v.buffer = b; f.type = 'lowpass'; f.frequency.value = 1900; g.gain.value = .5; v.connect(f).connect(g).connect(this.out); return (this.cliffs = v);
  }
  /** One dog barking a few times from its yard; returns how long it goes on. */
  dog(which, cam, wait = 0, level = 1) {
    const c = this.ctx; if (!c) return 0; const [x, y, z, f0, loud] = DOGS[which], d = Math.hypot(x - cam.position.x, z - cam.position.y, y + cam.position.z), p = c.createPanner(), far = c.createBiquadFilter(), mix = c.createGain(), send = c.createGain();
    p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 45; p.rolloffFactor = 1.1; p.positionX.value = x; p.positionY.value = z; p.positionZ.value = -y; far.type = 'lowpass'; far.frequency.value = 700 + 3200 * Math.exp(-d / 120); mix.gain.value = loud * level; mix.connect(far); far.connect(p).connect(this.out); send.gain.value = 1 / (1 + d / 260); p.connect(send).connect(this.valley()); // the further off, the more of it is echo
    const N = 3 + Math.floor(Math.random() * 5), t0 = c.currentTime + .05 + wait; let t = t0, last;
    for (let k = 0; k < N; k++) { // a throat that snaps up and falls away, breath over it, shaped by the mouth
      const f = f0 * (.93 + Math.random() * .14), l = (.13 + Math.random() * .05) * (f0 < 320 ? 1.25 : 1), v = .75 + Math.random() * .25, o = c.createOscillator(), h = c.createBufferSource(), hg = c.createGain(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * .75, t); o.frequency.exponentialRampToValueAtTime(f * 1.45, t + l * .3); o.frequency.exponentialRampToValueAtTime(f * .7, t + l); h.buffer = this.noise; hg.gain.value = 1.1;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.setValueAtTime(v, t + l * .45); g.gain.exponentialRampToValueAtTime(1e-3, t + l + .05); h.connect(hg);
      const size = Math.sqrt(f0 / 390); for (const [F, Q, a] of [[720, 3, 1], [1350, 4, .7], [2700, 4, .3]]) { const b = c.createBiquadFilter(), w = c.createGain(); b.type = 'bandpass'; b.frequency.value = F * size; b.Q.value = Q; w.gain.value = a; o.connect(b); hg.connect(b); b.connect(w).connect(g); }
      g.connect(mix); o.start(t); o.stop(t + l + .06); h.start(t, Math.random() * 3); h.stop(t + l + .06); last = o; t += l + (Math.random() < .25 ? .75 + Math.random() * .7 : .2 + Math.random() * .2);
    }
    last.onended = () => setTimeout(() => p.disconnect(), 1500); this.barked = (this.barked || 0) + 1; return t - t0;
  }
  /** The Vespa under the rider. v: metres a second, gas: 0 to 1; Space sounds the horn. */
  ride(on, v, gas) {
    if (!this.ctx) return; const c = this.ctx, n = c.currentTime; if (!this.own) { if (!on) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.putter(); s.loop = true; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0; s.connect(f).connect(g).connect(this.out); s.start(); this.own = { s, f, g }; }
    const a = Math.abs(v), G = [0, 4, 7.4, 11, 99], k = a < G[1] ? 0 : a < G[2] ? 1 : a < G[3] ? 2 : 3, rev = [.42 + a * .19, .5 + a * .098, .5 + a * .074, .48 + a * .06][k]; this.own.g.gain.setTargetAtTime(on ? .10 + .11 * gas : 0, n, .12); this.own.s.playbackRate.setTargetAtTime(rev + gas * .1, n, .09); this.own.f.frequency.setTargetAtTime(700 + 1500 * gas + a * 70, n, .12);
  }
  horn() { const c = this.ctx; if (!c || c.currentTime - (this.lastToot || -9) < .5) return; this.lastToot = c.currentTime; if (!this.tooter) { this.tooter = c.createGain(); this.tooter.gain.value = .55; this.tooter.connect(this.out); } this.toot(this.tooter); }
  update({ cam, shore, engine, speed, night, height, inland, sea = 1, wind = .25, rain = 0, t, hour, muted }) {
    if (!this.ctx) return; const n = this.ctx.currentTime, s = (g, v) => g.gain.setTargetAtTime(v, n, .15), sw = .55 + .45 * Math.sin(t * .75) * Math.sin(t * .21 + 1); this.out.gain.setTargetAtTime(muted ? 0 : .7, n, .1);
    s(this.wave, Math.min(.5, shore * shore * sw * .19 * sea)); s(this.hiss, shore * shore * Math.max(0, sw - .4) * .045 * sea); s(this.wind, Math.min(.35, .04 + height / 260) * (.6 + 1.6 * wind) + .25 * wind * wind); s(this.gale, wind * wind * .20 * (.6 + .4 * Math.sin(t * .37) * Math.sin(t * .83 + 2))); s(this.rain, rain * .30); s(this.patter, rain * .16); s(this.eng, engine ? .05 + speed * .012 : 0); this.osc.forEach(([o, m]) => o.frequency.setTargetAtTime((30 + speed * 5.5) * m, n, .2)); s(this.cr, night * inland * .009);
    // only on the hour, by day, once the clock has come to rest or run on a moment
    const q = Math.floor(hour) % 24; if (this.q !== undefined && q !== this.q) this.due = n + 1.2; this.q = q;
    if (this.due && n > this.due) { this.due = 0; if (!muted && q >= 7 && q <= 22 && n - (this.rang ?? -HUSH) >= HUSH) { this.rang = n; this.bell(Math.max(.15, 1 - height / 300), q % 12 || 12); } }
    // the school: children arriving, lessons heard through the windows, break in the yard, and everyone let out at half past one
    if (this.kids) { const h = hour % 24, k = Math.max(.75 * smooth(7.8, 8.1, h) * (1 - smooth(8.4, 8.6, h)), .3 * smooth(8, 8.4, h) * (1 - smooth(13.3, 13.6, h)), smooth(10.2, 10.35, h) * (1 - smooth(11, 11.15, h)), .95 * smooth(13.1, 13.3, h) * (1 - smooth(13.7, 14, h))); this.play = k * (1 - Math.min(1, rain * 1.6)); s(this.kids, this.play * .62); }
    // now and then after dark a dog, and sometimes another answers from across the valley
    const town = smooth(-6, 26, -cam.position.z) * (1 - smooth(60, 150, height)); // heard up in the lanes, not down on the beach or out at sea
    if (night > .6 && rain < .3 && !muted && town > .15) { this.dogs ??= n + 8 + Math.random() * 14; if (n > this.dogs) { this.dogs = n + 45 + Math.random() * 75; const a = Math.floor(Math.random() * DOGS.length), len = this.dog(a, cam, 0, town); if (Math.random() < .4) this.dog((a + 1 + Math.floor(Math.random() * (DOGS.length - 1))) % DOGS.length, cam, len + .4 + Math.random() * 1.5, town); } } else this.dogs = undefined;
  }
}
