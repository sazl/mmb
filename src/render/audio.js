// Audio system — lightweight WebAudio synth (no asset files). Subscribes to game events and
// plays short synthesized SFX plus a subtle ambient drone. Must be enabled from a user gesture
// (browsers block audio otherwise). (Base implementation — the Juice pass can expand it.)
import { EV } from '../core/events.js';

export class AudioSystem {
  constructor(state) {
    this.state = state;
    this.ctx = null;
    this.master = null;
    this.enabled = false;
    this.muted = false;
    this._killAcc = 0; this._killLast = 0;
    this._wire();
  }

  enable() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
      this.enabled = true;
      this._ambient();
    } catch (e) {}
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.35; }

  _tone(freq, dur, type = 'sine', vol = 0.3, slideTo = null) {
    if (!this.enabled || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  _noise(dur, vol = 0.3, filterFreq = 800) {
    if (!this.enabled || this.muted) return;
    const t = this.ctx.currentTime;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  }

  _ambient() {
    if (!this.enabled) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = 46;
    g.gain.value = 0.04;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 200;
    o.connect(f); f.connect(g); g.connect(this.master);
    o.start();
  }

  _wire() {
    const bus = this.state.bus;
    bus.on(EV.BUILD_PLACED, () => this._tone(320, 0.08, 'square', 0.18, 220));
    bus.on(EV.UNIT_DEPLOYED, () => this._tone(180, 0.12, 'sawtooth', 0.12, 320));
    bus.on(EV.TECH_UNLOCKED, () => { this._tone(523, 0.12, 'sine', 0.25); setTimeout(() => this._tone(784, 0.18, 'sine', 0.22), 90); });
    bus.on(EV.WAVE_START, () => { this._tone(140, 0.5, 'sawtooth', 0.3, 90); this._noise(0.4, 0.15, 500); });
    bus.on(EV.WAVE_CLEARED, () => { [523, 659, 784].forEach((f, i) => setTimeout(() => this._tone(f, 0.2, 'sine', 0.22), i * 110)); });
    bus.on(EV.CORE_DAMAGED, () => this._noise(0.25, 0.35, 300));
    bus.on(EV.UNIT_KILLED, (e) => {
      // throttle kill blips to avoid a wall of sound
      const now = performance.now();
      if (now - this._killLast < 55) return;
      this._killLast = now;
      if (e.role === 'giant') this._noise(0.35, 0.4, 400);
      else this._noise(0.08, 0.12, 900);
    });
  }
}
