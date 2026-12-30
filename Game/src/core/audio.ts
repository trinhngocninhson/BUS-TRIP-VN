import { clamp } from '../world/noise.ts';
/** Fully synthesised sound: engine, tyres, wind, rain, insects, birds, horn, brakes, chimes, plus cave reverb. */
export class GameAudio {
  private ctx: AudioContext | null = null; private master!: GainNode; private dry!: GainNode; private wet!: GainNode; private eng!: { o: OscillatorNode[]; g: GainNode; f: BiquadFilterNode }; private loops: Record<string, GainNode> = {}; private noiseBuf!: AudioBuffer; private bird = 3; private fadeV = 1; volume = 0.7;
  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = new AudioContext(); this.ctx = c; this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(c.destination); this.dry = c.createGain(); this.dry.connect(this.master); this.wet = c.createGain(); this.wet.gain.value = 0;
    const ir = c.createBuffer(2, c.sampleRate * 2.6, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.6); } const cv = c.createConvolver(); cv.buffer = ir; this.wet.connect(cv); cv.connect(this.master);
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const n = this.noiseBuf.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    const g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220; g.gain.value = 0; f.connect(g); g.connect(this.dry); const o = [1, 1.5, 2.02, 0.5].map((_, i) => { const x = c.createOscillator(); x.type = i % 2 ? 'triangle' : 'sawtooth'; x.connect(f); x.start(); return x; }); this.eng = { o, g, f };
    const loop = (k: string, type: BiquadFilterType, freq: number, q = 0.7): void => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), ga = c.createGain(); s.buffer = this.noiseBuf; s.loop = true; fl.type = type; fl.frequency.value = freq; fl.Q.value = q; ga.gain.value = 0; s.connect(fl); fl.connect(ga); ga.connect(this.dry); s.start(); this.loops[k] = ga; };
    loop('tyre', 'lowpass', 420); loop('wind', 'bandpass', 380, 0.6); loop('rain', 'highpass', 2400); loop('insect', 'bandpass', 5200, 22); loop('drip', 'lowpass', 150);
  }
  private tone(freq: number[], dur: number, vol: number, type: OscillatorType = 'sine', attack = 0.01): void { const c = this.ctx; if (!c) return; const g = c.createGain(), t = c.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(this.dry); g.connect(this.wet); for (const f of freq) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + dur); } }
  private hiss(dur: number, vol: number, f: number): void { const c = this.ctx; if (!c) return; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noiseBuf; b.type = 'bandpass'; b.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b); b.connect(g); g.connect(this.dry); s.start(t, Math.random()); s.stop(t + dur); }
  horn(): void { this.tone([370, 466], 0.7, 0.16, 'sawtooth', 0.03); }
  /** Short dog bark: a falling pitch with a noisy edge, quieter with distance. */
  bark(dist: number): void { const c = this.ctx; if (!c) return; const v = 0.09 / (1 + dist / 12), t = c.currentTime, f0 = 520 + Math.random() * 160, o = c.createOscillator(), g = c.createGain(), b = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.45, t + 0.13); b.type = 'bandpass'; b.frequency.value = 900; b.Q.value = 1.4; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16); o.connect(b); b.connect(g); g.connect(this.dry); g.connect(this.wet); o.start(t); o.stop(t + 0.18); this.hiss(0.07, v * 0.8, 1400); }
  door(): void { this.hiss(0.9, 0.35, 2600); }
  chime(): void { this.tone([880], 0.7, 0.12); setTimeout(() => this.tone([660], 0.9, 0.12), 260); }
  bell(): void { for (const [f, v] of [[196, 0.16], [392.6, 0.08], [527, 0.05], [811, 0.03]] as const) this.tone([f], 6, v); }
  shutter(): void { this.hiss(0.09, 0.5, 3800); setTimeout(() => this.hiss(0.06, 0.4, 2600), 80); }
  step(cave: number): void { this.hiss(0.07, 0.07, 500 + Math.random() * 300); if (cave > 0.4) this.tone([110], 0.1, 0.02); }
  fade(v: 0 | 1): void { this.fadeV = v ? 0 : 1; }
  update(dt: number, s: { speed: number; accel: number; inside: boolean; road: boolean; wind: number; rain: number; cave: number; night: number; distBus: number }): void {
    const c = this.ctx; if (!c) return; const set = (p: AudioParam, v: number, k = 0.15): void => { p.setTargetAtTime(v, c.currentTime, k); };
    set(this.master.gain, this.volume * this.fadeV, 0.35); set(this.dry.gain, 1 - s.cave * 0.25); set(this.wet.gain, s.cave * 0.7);
    const gear = s.speed < 4 ? s.speed / 4 : ((s.speed - 4) % 5) / 5, rpm = 700 + (s.speed > 0.1 ? 350 + gear * 850 : 0) + Math.max(0, s.accel) * 160, f = rpm / 60 * 1.5, near = s.road ? clamp(1.4 - s.distBus / 25, 0.05, 1) : 0; this.eng.o.forEach((o, i) => set(o.frequency, f * [1, 1.5, 2.02, 0.5][i]!, 0.12)); set(this.eng.f.frequency, (s.inside ? 170 : 420) + s.speed * 9); set(this.eng.g.gain, near * (0.13 + Math.max(0, s.accel) * 0.05));
    set(this.loops.tyre!.gain, near * clamp(s.speed / 16, 0, 1) * (s.inside ? 0.11 : 0.25)); set(this.loops.wind!.gain, (1 - s.cave) * (0.012 + s.wind * 0.05) * (s.inside ? 0.4 : 1), 0.8); set(this.loops.rain!.gain, s.rain * (s.inside ? 0.05 : 0.12) * (1 - s.cave), 0.6); set(this.loops.insect!.gain, (1 - s.cave) * (1 - s.rain) * (s.inside ? 0.05 : 0.3) * (0.3 + s.night * 0.7), 0.8); set(this.loops.drip!.gain, s.cave * 0.1, 0.8);
    if ((this.bird -= dt) < 0) { this.bird = 2 + Math.random() * 7; if (s.night < 0.4 && s.rain < 0.3 && s.cave < 0.3 && !(s.road && s.speed > 3)) { const b = 2300 + Math.random() * 1600; for (let i = 0; i < 2 + Math.random() * 3; i++) setTimeout(() => this.tone([b * (1 + Math.random() * 0.15)], 0.11, 0.022), i * 130); } else if (s.cave > 0.5) this.tone([900 + Math.random() * 500], 0.12, 0.03); }
  }
}
