// Synthesised sound: engine, siren, tyre squeal, rain and impacts. No audio files.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = 0.5; this.master.connect(c.destination);
    const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = noise;
    const loop = () => { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.start(); return s; };
    // engine: two detuned saws through a low-pass
    this.eg = c.createGain(); this.eg.gain.value = 0; this.ef = c.createBiquadFilter(); this.ef.type = 'lowpass'; this.ef.frequency.value = 500;
    this.e1 = c.createOscillator(); this.e1.type = 'sawtooth'; this.e2 = c.createOscillator(); this.e2.type = 'square';
    const g2 = c.createGain(); g2.gain.value = 0.4;
    this.e1.connect(this.ef); this.e2.connect(g2); g2.connect(this.ef); this.ef.connect(this.eg); this.eg.connect(this.master); this.e1.start(); this.e2.start();
    // siren: a wailing tone
    this.sg = c.createGain(); this.sg.gain.value = 0; this.so = c.createOscillator(); this.so.type = 'sawtooth'; this.so.frequency.value = 850;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.55; const lg = c.createGain(); lg.gain.value = 260; lfo.connect(lg); lg.connect(this.so.frequency); lfo.start();
    const sf = c.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 1100; sf.Q.value = 1.2;
    this.so.connect(sf); sf.connect(this.sg); this.sg.connect(this.master); this.so.start();
    // tyres and rain: filtered noise
    this.kg = c.createGain(); this.kg.gain.value = 0; const kf = c.createBiquadFilter(); kf.type = 'bandpass'; kf.frequency.value = 1900; kf.Q.value = 3;
    loop().connect(kf); kf.connect(this.kg); this.kg.connect(this.master);
    this.rg = c.createGain(); this.rg.gain.value = 0; const rf = c.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 2500;
    loop().connect(rf); rf.connect(this.rg); this.rg.connect(this.master);
  }
  update(rpm, throttle, skid, sirenDist, active, rain = 0) {
    const c = this.ctx; if (!c) return; const t = c.currentTime, f = 48 + rpm * 135;
    this.e1.frequency.setTargetAtTime(f, t, 0.04); this.e2.frequency.setTargetAtTime(f * 0.5, t, 0.04);
    this.ef.frequency.setTargetAtTime(300 + rpm * 900 + throttle * 700, t, 0.06);
    this.eg.gain.setTargetAtTime(active ? 0.09 + throttle * 0.1 : 0.03, t, 0.08);
    this.rg.gain.setTargetAtTime(rain * 0.06, t, 0.5);
    this.kg.gain.setTargetAtTime(active ? Math.min(0.22, skid * 0.22) : 0, t, 0.05);
    this.sg.gain.setTargetAtTime(active && sirenDist < 220 ? 0.07 * Math.max(0.15, 1 - sirenDist / 220) : 0, t, 0.2);
  }
  crash(strength) {
    const c = this.ctx; if (!c) return; const t = c.currentTime, v = Math.min(1, strength / 18);
    const s = c.createBufferSource(); s.buffer = this.noise; const g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700 + v * 2500;
    g.gain.setValueAtTime(0.5 * v + 0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25 + v * 0.4);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + 0.8);
    const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.2);
    og.gain.setValueAtTime(0.5 * v, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.25); o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 0.3);
  }
  toggle() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 0.5; return this.muted; }
}
