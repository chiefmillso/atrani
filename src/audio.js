/** Sea, wind, rain, thunder, bells and engine are synthesised here; only the voices in the piazza come from files (see tools/build_voices.py). */
const TABLES = [[.3, 5.9], [10.5, 6.1], [3.4, 11.6]], TALK = 5.8, LEAD = .1; // where people sit, x east and y north, and how high their voices are
export class Ambience {
  start() {
    if (this.ctx) return this.ctx.resume(); const c = (this.ctx = new AudioContext()), out = (this.out = c.createGain()); out.gain.value = .7; out.connect(c.destination);
    const buf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = .97 * b + .03 * (Math.random() * 2 - 1); d[i] = b * 6; }
    const noise = (type, f, q = .5) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(out); s.start(0, Math.random() * 4); return g; };
    this.wave = noise('lowpass', 620); this.hiss = noise('bandpass', 2400, .4); this.wind = noise('lowpass', 210); this.gale = noise('bandpass', 520, 1.6); this.rain = noise('highpass', 1500, .3); this.patter = noise('bandpass', 5200, .7); this.boom = (() => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 110; const g = c.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(); return { f, g }; })(); this.voices();
    this.eng = c.createGain(); this.eng.gain.value = 0; const lp = c.createBiquadFilter(); lp.frequency.value = 260; this.osc = [1, 1.51, .5].map((m) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 38 * m; o.connect(lp); o.start(); return [o, m]; }); lp.connect(this.eng).connect(out);
    this.cr = c.createGain(); this.cr.gain.value = 0; this.cr.connect(out); for (const [f, r] of [[4150, 17], [4480, 13.4]]) { const o = c.createOscillator(), a = c.createGain(), l = c.createOscillator(), la = c.createGain(); o.frequency.value = f; l.type = 'square'; l.frequency.value = r; a.gain.value = .5; la.gain.value = .5; l.connect(la).connect(a.gain); o.connect(a).connect(this.cr); o.start(); l.start(); }
  }
  /** The files are fetched only once sound is on; until they arrive the square is simply quiet. */
  voices() {
    const c = this.ctx, load = async (name, to) => { try { const r = await fetch(new URL(`audio/${name}.mp3`, document.baseURI)); if (!r.ok) return; const b = await c.decodeAudioData(await r.arrayBuffer()), s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = LEAD; s.loopEnd = b.duration - LEAD * 3; s.connect(to); s.start(0, LEAD + Math.random() * (s.loopEnd - LEAD)); this.loaded = (this.loaded || 0) + 1; } catch { /* no voices, the rest still plays */ } };
    this.crowd = c.createGain(); this.crowd.gain.value = 0; this.crowd.connect(this.out); load('crowd', this.crowd); this.talk = c.createGain(); this.talk.gain.value = 0; this.talk.connect(this.out);
    TABLES.forEach(([x, y], i) => { const p = c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'exponential'; p.refDistance = 2.2; p.rolloffFactor = 1.7; p.positionX.value = x; p.positionY.value = TALK; p.positionZ.value = -y; p.connect(this.talk); load(`table-${i + 1}`, p); });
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
  thunder(wait, near) { if (!this.ctx) return; const { f, g } = this.boom, t = this.ctx.currentTime + wait, v = 1.5 * near; f.frequency.cancelScheduledValues(t); f.frequency.setValueAtTime(90 + 420 * near * near, t); f.frequency.exponentialRampToValueAtTime(70, t + 3.5); g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .09); for (let k = 1; k < 7; k++) g.gain.linearRampToValueAtTime(v * Math.exp(-k * .55) * (.5 + Math.random() * .8), t + k * .55); g.gain.linearRampToValueAtTime(0, t + 5.5); }
  bell(vol, n = 1) { const c = this.ctx; if (!c) return; for (let k = 0; k < n; k++) for (const [m, a, d] of [[.5, .5, 5], [1, 1, 3.6], [1.19, .6, 2.8], [1.5, .4, 2.2], [2, .5, 1.8], [2.74, .25, 1.1]]) { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + .05 + k * 1.9; o.frequency.value = 392 * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a * .13, t + .008); g.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(g).connect(this.out); o.start(t); o.stop(t + d); } }
  update({ shore, engine, speed, night, height, inland, sea = 1, wind = .25, rain = 0, t, hour, muted }) {
    if (!this.ctx) return; const n = this.ctx.currentTime, s = (g, v) => g.gain.setTargetAtTime(v, n, .15), sw = .55 + .45 * Math.sin(t * .75) * Math.sin(t * .21 + 1); this.out.gain.setTargetAtTime(muted ? 0 : .7, n, .1);
    s(this.wave, Math.min(.5, shore * shore * sw * .19 * sea)); s(this.hiss, shore * shore * Math.max(0, sw - .4) * .045 * sea); s(this.wind, Math.min(.35, .04 + height / 260) * (.6 + 1.6 * wind) + .25 * wind * wind); s(this.gale, wind * wind * .20 * (.6 + .4 * Math.sin(t * .37) * Math.sin(t * .83 + 2))); s(this.rain, rain * .30); s(this.patter, rain * .16); s(this.eng, engine ? .05 + speed * .012 : 0); this.osc.forEach(([o, m]) => o.frequency.setTargetAtTime((30 + speed * 5.5) * m, n, .2)); s(this.cr, night * inland * .009);
    const q = Math.floor(hour * 2); if (this.q !== undefined && q !== this.q && !muted) { const h = Math.floor(hour) % 12 || 12; this.bell(Math.max(.15, 1 - height / 300), q % 2 ? 1 : h); } this.q = q;
  }
}
