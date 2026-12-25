/** All sound is synthesised, so there are no audio files to ship. */
export class Ambience {
  start() {
    if (this.ctx) return this.ctx.resume(); const c = (this.ctx = new AudioContext()), out = (this.out = c.createGain()); out.gain.value = .7; out.connect(c.destination);
    const buf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = .97 * b + .03 * (Math.random() * 2 - 1); d[i] = b * 6; }
    const noise = (type, f, q = .5) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(out); s.start(0, Math.random() * 4); return g; };
    this.wave = noise('lowpass', 620); this.hiss = noise('bandpass', 2400, .4); this.wind = noise('lowpass', 210);
    this.eng = c.createGain(); this.eng.gain.value = 0; const lp = c.createBiquadFilter(); lp.frequency.value = 260; this.osc = [1, 1.51, .5].map((m) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 38 * m; o.connect(lp); o.start(); return [o, m]; }); lp.connect(this.eng).connect(out);
    this.cr = c.createGain(); this.cr.gain.value = 0; this.cr.connect(out); for (const [f, r] of [[4150, 17], [4480, 13.4]]) { const o = c.createOscillator(), a = c.createGain(), l = c.createOscillator(), la = c.createGain(); o.frequency.value = f; l.type = 'square'; l.frequency.value = r; a.gain.value = .5; la.gain.value = .5; l.connect(la).connect(a.gain); o.connect(a).connect(this.cr); o.start(); l.start(); }
  }
  bell(vol, n = 1) { const c = this.ctx; if (!c) return; for (let k = 0; k < n; k++) for (const [m, a, d] of [[.5, .5, 5], [1, 1, 3.6], [1.19, .6, 2.8], [1.5, .4, 2.2], [2, .5, 1.8], [2.74, .25, 1.1]]) { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + .05 + k * 1.9; o.frequency.value = 392 * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a * .13, t + .008); g.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(g).connect(this.out); o.start(t); o.stop(t + d); } }
  update({ shore, engine, speed, night, height, inland, t, hour, muted }) {
    if (!this.ctx) return; const n = this.ctx.currentTime, s = (g, v) => g.gain.setTargetAtTime(v, n, .15), sw = .55 + .45 * Math.sin(t * .75) * Math.sin(t * .21 + 1); this.out.gain.setTargetAtTime(muted ? 0 : .7, n, .1);
    s(this.wave, shore * sw * .55); s(this.hiss, shore * Math.max(0, sw - .4) * .13); s(this.wind, Math.min(.35, .04 + height / 260)); s(this.eng, engine ? .05 + speed * .012 : 0); this.osc.forEach(([o, m]) => o.frequency.setTargetAtTime((30 + speed * 5.5) * m, n, .2)); s(this.cr, night * inland * .009);
    const q = Math.floor(hour * 2); if (this.q !== undefined && q !== this.q && !muted) { const h = Math.floor(hour) % 12 || 12; this.bell(Math.max(.15, 1 - height / 300), q % 2 ? 1 : h); } this.q = q;
  }
}
