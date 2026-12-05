// Procedural kitchen sound: sizzle (steam bursting from hot surfaces), boiling,
// gas burner hiss, charcoal fire crackle and oven fan — all synthesised with WebAudio.
export class KitchenAudio {
  constructor() { this.enabled = false; this.ctx = null; }
  start() {
    if (this.ctx) { this.ctx.resume(); this.enabled = true; return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.6; this.master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const chain = (type, freq, q) => {
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.loopStart = Math.random();
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.master); src.start();
      return { f, g };
    };
    this.sizzle = chain('highpass', 3200, 0.5);
    this.sizzle2 = chain('bandpass', 6500, 0.8);
    this.boil = chain('lowpass', 380, 0.8);
    this.hiss = chain('bandpass', 1400, 0.6);
    this.fire = chain('lowpass', 700, 0.7);
    this.fan = ctx.createOscillator(); this.fan.type = 'triangle'; this.fan.frequency.value = 96;
    this.fanG = ctx.createGain(); this.fanG.gain.value = 0; this.fan.connect(this.fanG); this.fanG.connect(this.master); this.fan.start();
    this.enabled = true;
  }
  stop() { this.enabled = false; if (this.ctx) this.ctx.suspend(); }
  set(node, v, t = 0.15) { if (!node) return; node.g.gain.setTargetAtTime(v, this.ctx.currentTime, t); }
  pop(freq, dur, vol, type = 'sine') {
    const ctx = this.ctx; const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, ctx.currentTime); o.frequency.exponentialRampToValueAtTime(freq * 2.2, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g); g.connect(this.master); o.start(); o.stop(ctx.currentTime + dur + 0.02);
  }
  crackle(vol) {
    const ctx = this.ctx; const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2000 + Math.random() * 5000; f.Q.value = 2;
    const g = ctx.createGain(); const t = ctx.currentTime; const dur = 0.01 + Math.random() * 0.03;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t, Math.random()); src.stop(t + dur + 0.01);
  }
  // levels: { sizzle 0..1, boil 0..1, hiss 0..1, fire 0..1, fan 0..1 } already weighted by proximity
  update(dt, L) {
    if (!this.enabled || !this.ctx) return;
    this.set(this.sizzle, L.sizzle * 0.22); this.set(this.sizzle2, L.sizzle * 0.12);
    this.set(this.boil, L.boil * 0.35); this.set(this.hiss, L.hiss * 0.05); this.set(this.fire, L.fire * 0.25);
    this.fanG.gain.setTargetAtTime(L.fan * 0.02, this.ctx.currentTime, 0.3);
    const crack = L.sizzle * 40 + L.fire * 14;
    let n = crack * dt; while (n > 0) { if (Math.random() < n) this.crackle(0.08 + Math.random() * 0.15 * Math.max(L.sizzle, L.fire)); n -= 1; }
    let b = L.boil * 18 * dt; while (b > 0) { if (Math.random() < b) this.pop(120 + Math.random() * 260, 0.05 + Math.random() * 0.05, 0.05 * L.boil); b -= 1; }
  }
}
