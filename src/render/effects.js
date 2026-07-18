// Effects system — particles, explosions, floating text, and screen shake. Subscribes to game
// events to spawn juice; drawn by the renderer via state.fx.render(). Pooled to avoid GC.
// (Base implementation — the Juice content pass can expand particle variety and add trails.)
import { EV } from '../core/events.js';
import { THEME } from '../core/config.js';

const MAX = 1200;

export class EffectsSystem {
  constructor(state) {
    this.state = state;
    this.parts = [];
    this.texts = [];
    this.shakeMag = 0;
    this.shakeWX = 0; this.shakeWY = 0;
    this._lastT = 0;
    this._wire();
  }

  _wire() {
    const bus = this.state.bus;
    bus.on(EV.UNIT_KILLED, (e) => {
      const big = e.role === 'giant';
      this.burst(e.x, e.y, e.team === 1 ? THEME.enemy : THEME.friendly, big ? 22 : 9, big ? 7 : 4);
      if (big) { this.explosion(e.x, e.y, 2.2); this.shake(0.35); }
    });
    bus.on(EV.CORE_DAMAGED, () => this.shake(0.5));
    bus.on(EV.BUILD_PLACED, (b) => this.burst(b.x + b.w / 2, b.y + b.h / 2, THEME.accent2, 6, 2.5));
    bus.on(EV.WAVE_START, () => this.shake(0.4));
  }

  shake(m) { this.shakeMag = Math.min(1.2, this.shakeMag + m); }

  burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      if (this.parts.length >= MAX) break;
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.4 + Math.random() * 0.5, size: 0.06 + Math.random() * 0.12, color });
    }
  }

  explosion(x, y, scale) {
    for (let i = 0; i < 14; i++) {
      if (this.parts.length >= MAX) break;
      const a = Math.random() * Math.PI * 2;
      const sp = scale * (1 + Math.random() * 3);
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.5 + Math.random() * 0.6, size: 0.15 * scale + Math.random() * 0.2, color: Math.random() < 0.5 ? '#ffb347' : '#ff6a3c', glow: true });
    }
  }

  floatText(x, y, text, color) {
    this.texts.push({ x, y, text, color: color || THEME.accent, life: 0, max: 1.1 });
  }

  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life += dt;
      if (p.life >= p.max) { this.parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.92; p.vy *= 0.92;
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life += dt; t.y -= dt * 1.2;
      if (t.life >= t.max) this.texts.splice(i, 1);
    }
    if (this.shakeMag > 0) {
      this.shakeMag = Math.max(0, this.shakeMag - dt * 2.2);
      this.shakeWX = (Math.random() - 0.5) * this.shakeMag;
      this.shakeWY = (Math.random() - 0.5) * this.shakeMag;
    } else { this.shakeWX = 0; this.shakeWY = 0; }
  }

  render(ctx, t) {
    const dt = Math.min(0.05, Math.max(0, t - this._lastT));
    this._lastT = t;
    this.update(dt);
    for (const p of this.parts) {
      const k = 1 - p.life / p.max;
      ctx.globalAlpha = k;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.glow ? (0.6 + k) : 1), 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (this.texts.length) {
      ctx.textAlign = 'center';
      for (const tx of this.texts) {
        const k = 1 - tx.life / tx.max;
        ctx.globalAlpha = k;
        ctx.fillStyle = tx.color;
        ctx.font = '0.7px sans-serif';
        ctx.fillText(tx.text, tx.x, tx.y);
      }
      ctx.globalAlpha = 1;
    }
  }
}
