// Audio system — fully synthesized WebAudio (no asset files). Subscribes to game events for
// discrete SFX and runs an adaptive ambient bed that intensifies during a wave. Must be enabled
// from a user gesture (main.js calls enable() inside the DEPLOY click).
//
// Anti-spam / perf:
//  - Per-category rate limits (gunfire/kills/deploy/shield) plus a small per-frame voice budget so
//    hundreds of units firing never becomes a wall of noise or a node storm.
//  - Slight random pitch on repeated sounds so bursts don't sound like one machine.
//  - A single cached white-noise buffer is shared by every noise voice (no per-shot buffer alloc).
//  - The ambient bed is a handful of persistent nodes modulated on wave events (no timers/polling);
//    the "war pulse" is oscillator-driven so it lives on the audio thread.
//
// Bridged from EffectsSystem (both are juice systems on `state`): gun() is called when a new
// projectile is spawned, shield() when a shield-pop flash appears — neither has a bus event.
import { EV } from '../core/events.js';

const MASTER_VOL = 0.3;

export class AudioSystem {
  constructor(state) {
    this.state = state;
    this.ctx = null;
    this.master = null;
    this.enabled = false;
    this.muted = false;
    this._noiseBuf = null;
    this.amb = null;

    // throttles (wall-clock ms)
    this._gunL = 0; this._gunC = 0; this._gunZ = 0;
    this._shieldT = 0; this._killLast = 0; this._deployT = 0;
    this._frameT = 0; this._frameVoices = 0;

    this._wire();
  }

  enable() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = MASTER_VOL;
      this.master.connect(this.ctx.destination);
      // one shared noise buffer reused by every noise voice
      const n = Math.floor(this.ctx.sampleRate * 0.5);
      const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this._noiseBuf = buf;
      this.enabled = true;
      this._ambient();
    } catch (e) { /* audio unavailable — stay silent, never throw */ }
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : MASTER_VOL; }

  // ---------------- low-level voices ----------------
  // Pitched blip with optional exponential slide and optional filter. Short-lived nodes GC after stop.
  _pew(f, to, dur, type, vol, filterType, filterFreq, q) {
    if (!this.enabled || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (filterType) {
      const fl = this.ctx.createBiquadFilter();
      fl.type = filterType; fl.frequency.value = filterFreq; if (q) fl.Q.value = q;
      o.connect(fl); node = fl;
    }
    node.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // Noise burst using the shared buffer (random offset for variation), filtered + enveloped.
  _noiseHit(dur, vol, filterFreq, type, q) {
    if (!this.enabled || this.muted || !this._noiseBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    const off = Math.max(0, Math.random() * (this._noiseBuf.duration - dur - 0.02));
    const f = this.ctx.createBiquadFilter();
    f.type = type || 'lowpass'; f.frequency.value = filterFreq || 800; if (q) f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, off, dur + 0.03);
  }

  // small per-frame voice budget shared by the high-frequency combat sounds
  _budget() {
    const now = perfNow();
    if (now - this._frameT > 16) { this._frameT = now; this._frameVoices = 0; }
    if (this._frameVoices >= 3) return false;
    this._frameVoices++;
    return true;
  }

  // ---------------- combat SFX (bridged from EffectsSystem; no bus event exists for firing) ----------------
  gun(kind, team) {
    if (!this.enabled || this.muted) return;
    const now = perfNow();
    const pv = 0.9 + Math.random() * 0.2; // pitch variation
    if (kind === 'zap') {
      if (now - this._gunZ < 60 || !this._budget()) return; this._gunZ = now;
      this._pew(720 * pv, 240, 0.11, 'sawtooth', 0.09, 'bandpass', 1200, 4);
    } else if (kind === 'cannon') {
      if (now - this._gunC < 70 || !this._budget()) return; this._gunC = now;
      this._pew(170 * pv, 60, 0.13, 'square', 0.15, 'lowpass', 900);
      this._noiseHit(0.09, 0.09, 700, 'lowpass');
    } else {
      if (now - this._gunL < 42 || !this._budget()) return; this._gunL = now;
      this._pew(430 * pv, 200, 0.05, 'square', 0.06);
    }
  }

  shield() {
    if (!this.enabled || this.muted) return;
    const now = perfNow();
    if (now - this._shieldT < 45) return; this._shieldT = now;
    this._pew(1500, 900, 0.12, 'sine', 0.06);
    this._pew(2100, 1300, 0.1, 'triangle', 0.04);
    this._noiseHit(0.05, 0.05, 3000, 'bandpass', 3);
  }

  _boom(scale) {
    // low sine drop + filtered noise body; giants get a longer sub-rumble tail
    this._pew(120 * scale + 40, 40, 0.25 + 0.25 * scale, 'sine', 0.22 * Math.min(1, 0.5 + scale * 0.5));
    this._noiseHit(0.18 + 0.2 * scale, 0.18 * Math.min(1, 0.4 + scale * 0.6), 300 + 200 * scale, 'lowpass');
    if (scale >= 1) this._noiseHit(0.4, 0.11, 150, 'lowpass');
  }

  _crackle() { this._noiseHit(0.06, 0.08, 1200, 'highpass'); }

  // ---------------- adaptive ambient bed ----------------
  _ambient() {
    if (!this.enabled) return;
    const ctx = this.ctx, t = ctx.currentTime;

    const amb = ctx.createGain(); amb.gain.value = 0.0; amb.connect(this.master);
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 160; filt.Q.value = 0.8;
    filt.connect(amb);

    const drone = (type, freq, detune, gain) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
      const g = ctx.createGain(); g.gain.value = gain;
      o.connect(g); g.connect(filt); o.start();
    };
    drone('sawtooth', 55, 0, 0.5);
    drone('triangle', 55, 6, 0.4);
    drone('sine', 36.7, 0, 0.7);
    drone('sawtooth', 82.4, -4, 0.18);

    // slow evolving cutoff (peace drift)
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.05;
    const lg = ctx.createGain(); lg.gain.value = 45;
    lfo.connect(lg); lg.connect(filt.frequency); lfo.start();

    // war pulse: a low tone gated by an LFO whose depth opens up during a wave (heartbeat)
    const pulseOsc = ctx.createOscillator(); pulseOsc.type = 'sine'; pulseOsc.frequency.value = 48;
    const pulseVCA = ctx.createGain(); pulseVCA.gain.value = 0.0;
    pulseOsc.connect(pulseVCA); pulseVCA.connect(this.master); pulseOsc.start();
    const pulseLFO = ctx.createOscillator(); pulseLFO.type = 'triangle'; pulseLFO.frequency.value = 1.6;
    const pulseDepth = ctx.createGain(); pulseDepth.gain.value = 0.0;
    pulseLFO.connect(pulseDepth); pulseDepth.connect(pulseVCA.gain); pulseLFO.start();

    // tension bed: a thin bandpassed reed that swells during a wave
    const ten = ctx.createOscillator(); ten.type = 'sawtooth'; ten.frequency.value = 138;
    const tenf = ctx.createBiquadFilter(); tenf.type = 'bandpass'; tenf.frequency.value = 600; tenf.Q.value = 2;
    const teng = ctx.createGain(); teng.gain.value = 0.0;
    ten.connect(tenf); tenf.connect(teng); teng.connect(this.master); ten.start();

    this.amb = { amb, filt, pulseDepth, teng };
    amb.gain.setTargetAtTime(0.12, t, 2.0); // fade in to peace level
  }

  _setIntensity(active) {
    if (!this.enabled || !this.amb) return;
    const t = this.ctx.currentTime, A = this.amb;
    if (active) {
      A.amb.gain.setTargetAtTime(0.17, t, 1.2);
      A.filt.frequency.setTargetAtTime(300, t, 1.5);
      A.pulseDepth.gain.setTargetAtTime(0.05, t, 1.0);
      A.teng.gain.setTargetAtTime(0.02, t, 2.0);
    } else {
      A.amb.gain.setTargetAtTime(0.12, t, 3.0);
      A.filt.frequency.setTargetAtTime(160, t, 3.0);
      A.pulseDepth.gain.setTargetAtTime(0.0, t, 2.0);
      A.teng.gain.setTargetAtTime(0.0, t, 3.0);
    }
  }

  // convenience UI click (exposed for callers; no bus event currently drives it)
  click() { this._pew(660, 480, 0.04, 'square', 0.08); }

  // ---------------- event wiring ----------------
  _wire() {
    const bus = this.state.bus;

    bus.on(EV.BUILD_PLACED, () => {
      this._pew(340, 220, 0.07, 'square', 0.16);
      this._noiseHit(0.04, 0.06, 1500, 'highpass');
    });
    bus.on(EV.BUILD_REMOVED, () => {
      this._pew(180, 90, 0.12, 'square', 0.13);
      this._noiseHit(0.12, 0.1, 500, 'lowpass');
    });

    bus.on(EV.UNIT_DEPLOYED, () => {
      const now = perfNow();
      if (now - this._deployT < 55) return; this._deployT = now; // packs deploy together
      this._pew(180, 420, 0.16, 'sawtooth', 0.08);
      this._noiseHit(0.16, 0.07, 900, 'bandpass', 1);
    });

    bus.on(EV.TECH_UNLOCKED, () => {
      [523, 659, 784].forEach((f, i) => setTimeout(() => this._pew(f, null, 0.16, 'triangle', 0.14), i * 70));
    });
    bus.on(EV.RESEARCH_DONE, () => {
      this._pew(523, null, 0.14, 'sine', 0.1);
      setTimeout(() => this._pew(784, null, 0.16, 'sine', 0.09), 90);
    });

    bus.on(EV.WAVE_INCOMING, () => { this._pew(220, null, 0.25, 'sine', 0.1); });

    bus.on(EV.WAVE_START, () => {
      this._pew(150, 110, 0.5, 'sawtooth', 0.22);
      this._noiseHit(0.4, 0.1, 500, 'lowpass');
      setTimeout(() => this._pew(120, 90, 0.4, 'sawtooth', 0.18), 160);
      this._setIntensity(true);
    });

    bus.on(EV.WAVE_CLEARED, () => {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this._pew(f, null, 0.22, 'sine', 0.16), i * 100));
      this._setIntensity(false);
    });

    bus.on(EV.CORE_DAMAGED, () => {
      this._pew(90, 40, 0.3, 'sine', 0.24);
      this._noiseHit(0.22, 0.16, 260, 'lowpass');
    });

    bus.on(EV.UNIT_KILLED, (e) => {
      const now = perfNow();
      if (e.role === 'giant') { this._killLast = now; this._boom(1.0); return; }
      if (now - this._killLast < 55) return; this._killLast = now;
      if (e.role === 'tank' || e.role === 'artillery') this._boom(0.5);
      else this._crackle();
    });

    bus.on(EV.VICTORY, () => {
      [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => this._pew(f, null, 0.4, 'triangle', 0.16), i * 120));
      this._setIntensity(false);
    });
    bus.on(EV.GAME_OVER, () => {
      this._pew(220, 55, 1.2, 'sawtooth', 0.2);
      this._noiseHit(0.8, 0.1, 300, 'lowpass');
      this._setIntensity(false);
    });
  }
}

// wall-clock helper for throttles (browser); guarded for non-DOM contexts
function perfNow() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}
