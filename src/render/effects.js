// Effects system — particles, explosions, floating text, and screen shake. Subscribes to game
// events to spawn juice and reads the combat sim's transient lists (projectiles/flashes) each
// frame to add muzzle flashes, tracer glow and impact bursts. Drawn by the renderer via
// state.fx.render(ctx, t) INSIDE the world/camera transform, so everything is in TILE units.
//
// Performance/GC notes:
//  - One fixed pre-allocated particle pool (MAX). Spawning pulls from the pool; death is an O(1)
//    swap-remove. No per-frame allocation, no splice in the hot path, no per-particle strings
//    (fades use ctx.globalAlpha; colours are shared constant strings).
//  - Drawing is two passes (source-over then 'lighter') so the composite mode flips at most twice
//    a frame instead of per particle.
//  - Projectile muzzle/tracer/impact dedupe uses a per-frame generation stamp that survives the
//    combat pool reusing projectile objects; flash dedupe uses a plain boolean (flashes aren't pooled).
import { EV } from '../core/events.js';
import { THEME } from '../core/config.js';

const MAX = 1500;         // hard cap on live particles (spec: <=1500)
const AMBIENT_CAP = 70;   // sub-budget so drifting embers can never starve combat juice
const TEXT_CAP = 48;

// particle kinds
const K_SPARK = 0;   // additive dot, shrinks + fades
const K_DEBRIS = 1;  // source-over shrapnel streak, gravity + drag
const K_SMOKE = 2;   // source-over soft puff, grows + rises + fades
const K_EMBER = 3;   // additive slow rising glow, flickers (ambient)
const K_RING = 4;    // additive expanding stroked ring (shockwave)
const K_GLINT = 5;   // additive bright core + halo (muzzle / impact flash)

// bounty per role (mirror of combat.js BOUNTY) for "+N" kill text
const BOUNTY = { chaff: 4, line: 9, artillery: 11, tank: 16, giant: 45, air: 8, support: 10 };

// shared colour constants (no per-particle string allocation)
const FIRE_HOT = '#fff2c8', FIRE_1 = '#ffd27f', FIRE_2 = '#ff9838', FIRE_3 = '#ff5a2a';
const STEEL = '#8a94a4', RUBBLE = '#6b7280';
const SMOKE_DARK = '#33383f', SMOKE_LIGHT = '#7c8698';
const SHIELD_COL = '#bfeeff', SHIELD_SPARK = '#dff4ff';

export class EffectsSystem {
  constructor(state) {
    this.state = state;

    // pre-allocate the particle pool once
    this.pool = new Array(MAX);
    for (let i = 0; i < MAX; i++) {
      this.pool[i] = { kind: 0, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 0.1,
                       grow: 0, grav: 0, drag: 0.9, color: '#fff', a: 1, lw: 0, seed: 0, amb: 0 };
    }
    this.n = 0;          // active particle count -> occupies pool[0..n)
    this._ambN = 0;      // active ambient (ember) count, capped by AMBIENT_CAP

    this.texts = [];

    // screen shake (trauma model, smoothed). Renderer reads shakeWX/shakeWY as tile offsets.
    this.trauma = 0;
    this.maxShake = 0.5;      // tiles (spec: keep <= ~0.5)
    this.traumaDecay = 1.7;
    this.shakeFreq = 30;
    this._st = 0;
    this.shakeMag = 0;        // kept for compatibility
    this.shakeWX = 0; this.shakeWY = 0;

    // per-frame bookkeeping
    this._lastT = 0;
    this._gen = 1;            // frame generation for projectile dedupe
    this._alarm = 0;         // frontier warning glow timer (seconds)
    this._embAcc = 0;        // ember spawn accumulator

    // throttles
    this._textT = 0; this._chaffTextT = 0; this._deployT = 0;

    this._wire();
  }

  // ---------------- pool helpers ----------------
  _base(kind, x, y) {
    if (this.n >= MAX) return null;
    const p = this.pool[this.n++];
    p.kind = kind; p.x = x; p.y = y; p.vx = 0; p.vy = 0;
    p.life = 0; p.max = 0.4; p.size = 0.1; p.grow = 0; p.grav = 0; p.drag = 0.9;
    p.color = '#fff'; p.a = 1; p.lw = 0; p.seed = 0; p.amb = 0;
    return p;
  }

  _sparks(x, y, color, count, speed, o) {
    o = o || {};
    const spread = o.spread != null ? o.spread : Math.PI * 2;
    const dir = o.dir || 0;
    const sz = o.size != null ? o.size : 0.09;
    const mx = o.max != null ? o.max : 0.4;
    const grav = o.grav || 0, drag = o.drag != null ? o.drag : 0.9, a = o.a != null ? o.a : 1;
    for (let i = 0; i < count; i++) {
      const p = this._base(K_SPARK, x, y); if (!p) break;
      const ang = dir + (Math.random() - 0.5) * spread;
      const sp = speed * (0.4 + Math.random() * 0.9);
      p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp;
      p.max = mx * (0.6 + Math.random() * 0.8);
      p.size = sz * (0.7 + Math.random() * 0.7); p.grow = -p.size * 0.5;
      p.grav = grav; p.drag = drag; p.color = color; p.a = a;
    }
  }

  _debris(x, y, count, speed, color) {
    for (let i = 0; i < count; i++) {
      const p = this._base(K_DEBRIS, x, y); if (!p) break;
      const ang = Math.random() * Math.PI * 2;
      const sp = speed * (0.5 + Math.random() * 0.9);
      p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp - speed * 0.3;
      p.max = 0.5 + Math.random() * 0.6;
      p.size = 0.04 + Math.random() * 0.05; p.grav = 3.2; p.drag = 0.96;
      p.color = color || STEEL;
    }
  }

  _smoke(x, y, size, max, rise, light) {
    const p = this._base(K_SMOKE, x, y); if (!p) return;
    p.vx = (Math.random() - 0.5) * 0.25; p.vy = rise != null ? rise : -0.2;
    p.max = max; p.size = size; p.grow = size * 0.7; p.drag = 0.93;
    p.color = light ? SMOKE_LIGHT : SMOKE_DARK; p.a = light ? 0.5 : 0.55;
  }

  _ring(x, y, color, r0, growTo, lw) {
    const p = this._base(K_RING, x, y); if (!p) return;
    p.max = 0.4; p.size = r0; p.grow = (growTo - r0) / p.max; p.lw = lw; p.color = color;
  }

  _glint(x, y, color, size, max) {
    const p = this._base(K_GLINT, x, y); if (!p) return;
    p.max = max || 0.16; p.size = size; p.grow = -size * 0.2; p.drag = 1; p.color = color;
  }

  _ember(x, y, active) {
    if (this._ambN >= AMBIENT_CAP) return;
    const p = this._base(K_EMBER, x, y); if (!p) return;
    p.vx = (Math.random() - 0.5) * 0.3 - 0.15; p.vy = -0.18 - Math.random() * 0.35;
    p.max = 1.6 + Math.random() * 2.4; p.size = 0.03 + Math.random() * 0.05; p.drag = 0.995;
    p.color = active && Math.random() < 0.5 ? FIRE_3 : THEME.frontier;
    p.a = active ? 0.5 : 0.3; p.seed = Math.random() * 6.28; p.amb = 1;
    this._ambN++;
  }

  // ---------------- public API (kept stable for combat.js and legacy callers) ----------------
  shake(m) { this.trauma = Math.min(1, this.trauma + m); }

  burst(x, y, color, count, speed) { this._sparks(x, y, color, count, speed, { size: 0.1, max: 0.6 }); }

  // Multi-layer explosion: flash core -> smoke puff(s) -> debris + fire sparks -> shockwave ring.
  explosion(x, y, scale) {
    scale = Math.max(0.35, Math.min(4, scale || 1));
    this._glint(x, y, FIRE_HOT, 0.32 * scale, 0.16);
    this._glint(x, y, FIRE_1, 0.6 * scale, 0.28);
    this._sparks(x, y, FIRE_2, Math.min(18, 6 + scale * 5), 3.4 * scale,
                 { size: 0.12 * scale, max: 0.55, grav: 1.4 * scale, drag: 0.9 });
    this._sparks(x, y, FIRE_3, Math.min(10, 3 + scale * 3), 2.2 * scale, { size: 0.1 * scale, max: 0.45 });
    this._debris(x, y, Math.min(12, 3 + Math.round(scale * 3)), 3 * scale, STEEL);
    const puffs = Math.min(4, 1 + Math.round(scale));
    for (let i = 0; i < puffs; i++)
      this._smoke(x + (Math.random() - 0.5) * scale * 0.4, y + (Math.random() - 0.5) * scale * 0.4,
                  0.35 * scale + Math.random() * 0.2 * scale, 0.7 + Math.random() * 0.4, -0.25 - Math.random() * 0.2);
    this._ring(x, y, FIRE_1, 0.18 * scale, 3.4 * scale, Math.min(0.18, 0.09 * scale));
  }

  floatText(x, y, text, color, o) {
    if (this.texts.length >= TEXT_CAP) return;
    o = o || {};
    this.texts.push({ x, y, text, color: color || THEME.accent, life: 0,
                      max: o.max || 1.1, size: o.big ? 2.4 : (o.size || 0.7),
                      rise: o.rise != null ? o.rise : 1.2 });
  }

  // ---------------- event wiring ----------------
  _wire() {
    const bus = this.state.bus;

    bus.on(EV.UNIT_KILLED, (e) => {
      const enemy = e.team === 1;
      const col = enemy ? THEME.enemy : THEME.friendly;
      const role = e.role;
      const big = role === 'giant', mid = role === 'tank' || role === 'artillery';
      const scale = big ? 2.4 : mid ? 1.5 : role === 'chaff' ? 0.7 : 1.0;
      this.explosion(e.x, e.y, scale);
      this._sparks(e.x, e.y, col, big ? 16 : mid ? 9 : 5, big ? 5 : 3.2,
                   { size: 0.1, max: 0.5, grav: 1.0, drag: 0.9 });
      this._debris(e.x, e.y, big ? 12 : mid ? 7 : 4, big ? 4 : 2.6, col);
      if (big) this.shake(0.28); else if (mid) this.shake(0.1);
      // "+N" bounty on enemy kills — throttled, and chaff (worth little, dies in swarms) rate-capped hard
      if (enemy) {
        const now = perfNow();
        const b = BOUNTY[role] || 6;
        const ok = role === 'chaff' ? now - this._chaffTextT > 550 : now - this._textT > 80;
        if (ok) {
          this._textT = now; if (role === 'chaff') this._chaffTextT = now;
          this.floatText(e.x, e.y - 0.3, '+' + b, big ? THEME.accent : THEME.accent, { big, rise: big ? 0.7 : 1.1, max: big ? 1.5 : 1.0 });
        }
      }
    });

    bus.on(EV.UNIT_DEPLOYED, (e) => {
      const U = this.state.units;
      if (!U || e.i == null || !U.alive[e.i]) return;
      const x = U.x[e.i], y = U.y[e.i];
      const enemy = e.team === 1;
      const col = enemy ? THEME.enemy : THEME.friendly;
      this._glint(x, y, enemy ? '#ffd6cf' : '#d8f4ff', 0.22, 0.14);
      const now = perfNow();
      if (now - this._deployT >= 45) { // heavier shimmer rate-capped (packs deploy together)
        this._deployT = now;
        this._ring(x, y, col, 0.12, 1.5, 0.06);
        this._sparks(x, y, col, 5, 1.8, { size: 0.06, max: 0.45, drag: 0.9, grav: -0.4 });
      }
    });

    bus.on(EV.BUILD_PLACED, (b) => {
      const w = b.w || 1, h = b.h || 1, cx = b.x + w / 2, cy = b.y + h / 2;
      this._smoke(cx, cy, Math.max(w, h) * 0.34, 0.55, -0.12, true);
      for (let s = 0; s < 3; s++)
        this._smoke(b.x + Math.random() * w, b.y + h - 0.1, 0.18, 0.5, -0.1, true);
      this._ring(cx, cy, THEME.accent2, 0.18, 1.3, 0.06);
      this._sparks(cx, cy, THEME.accent2, 4, 1.6, { size: 0.06, max: 0.35, grav: 0.8 });
    });

    bus.on(EV.BUILD_REMOVED, (b) => {
      const w = b.w || 1, h = b.h || 1, cx = b.x + w / 2, cy = b.y + h / 2;
      this._debris(cx, cy, 9, 3, RUBBLE);
      this._smoke(cx, cy, Math.max(w, h) * 0.4, 0.75, -0.2, false);
    });

    bus.on(EV.CORE_DAMAGED, () => {
      const c = this.state.core, x = (c.x || 0) + 2, y = (c.y || 0) + 2;
      this.shake(0.34);
      this._glint(x, y, '#ffd0c8', 0.4, 0.16);
      this._sparks(x, y, THEME.enemy, 8, 3.2, { size: 0.1, max: 0.4, grav: 1.0 });
    });

    bus.on(EV.WAVE_INCOMING, () => { this._alarm = Math.max(this._alarm, 1.4); });

    bus.on(EV.WAVE_START, (e) => {
      this.shake(0.32); this._alarm = 2.2;
      const W = this.state.world;
      const n = (e && e.number) || (this.state.wave && this.state.wave.number) || 1;
      this.floatText(W.frontierX + (W.w - W.frontierX) / 2, W.h / 2, 'WAVE ' + n, THEME.enemy,
                     { big: true, rise: 0.35, max: 1.9 });
    });

    bus.on(EV.WAVE_CLEARED, () => {
      this._alarm = 0;
      const W = this.state.world;
      this.floatText(W.frontierX + (W.w - W.frontierX) / 2, W.h / 2, 'WAVE CLEARED', THEME.accent2,
                     { big: true, rise: 0.35, max: 2.1 });
      for (let s = 0; s < 10; s++)
        this._sparks(W.frontierX + Math.random() * 3, Math.random() * W.h, THEME.accent, 2, 1.4,
                     { size: 0.06, max: 0.7, grav: -0.3 });
    });

    bus.on(EV.RESEARCH_DONE, () => {
      const c = this.state.core, x = (c.x || 0) + 2, y = (c.y || 0) + 2;
      this._ring(x, y, THEME.research, 0.2, 1.3, 0.06);
      this._sparks(x, y, THEME.research, 5, 1.6, { size: 0.06, max: 0.5, grav: -0.4 });
    });

    bus.on(EV.TECH_UNLOCKED, () => {
      const c = this.state.core, x = (c.x || 0) + 2, y = (c.y || 0) + 2;
      this._ring(x, y, THEME.accent2, 0.2, 1.6, 0.07);
      this._sparks(x, y, THEME.accent2, 8, 2.0, { size: 0.07, max: 0.6, grav: -0.4 });
    });

    bus.on(EV.VICTORY, () => {
      this.shake(0.4);
      const W = this.state.world, cx = W.frontierX * 0.5, cy = W.h * 0.5;
      for (let s = 0; s < 6; s++)
        this.explosion(cx + (Math.random() - 0.5) * 20, cy + (Math.random() - 0.5) * 16, 1.6);
    });

    bus.on(EV.GAME_OVER, () => { this.shake(0.5); });
  }

  // ---------------- per-frame combat reads ----------------
  // Muzzle flash + gunfire audio on newly-fired projectiles; a small impact burst as a non-splash
  // round reaches its target. Dedupe survives the combat projectile pool via a generation stamp.
  _readProjectiles() {
    const U = this.state.units; if (!U) return;
    const projs = U.projectiles, gen = this._gen, au = this.state.audio;
    for (let k = 0; k < projs.length; k++) {
      const p = projs[k];
      if (!p.active) continue;
      const beam = p.dtype === 'ramp';
      const heavy = p.splash > 0 || p.role === 'giant' || p.role === 'tank';
      if (p._fxg !== gen - 1) {
        // newly appeared this frame -> muzzle flash + one gunshot
        p._fxg = gen; p._fxhit = 0;
        const dir = Math.atan2(p.ty - p.y, p.tx - p.x);
        this._glint(p.x, p.y, p.team === 1 ? '#ffb3ab' : SHIELD_COL, heavy ? 0.32 : 0.2, 0.11);
        this._sparks(p.x, p.y, p.color, heavy ? 4 : 2, heavy ? 2.6 : 2.0,
                     { size: 0.07, max: 0.18, drag: 0.85, dir, spread: beam ? 0.5 : 1.0 });
        if (au && au.gun) au.gun(beam ? 'zap' : heavy ? 'cannon' : 'gun', p.team);
        continue;
      }
      p._fxg = gen;
      // impact burst as the round arrives (splash impacts are handled from the flash list instead)
      if (!p._fxhit && p.splash <= 0) {
        const dx = p.tx - p.x, dy = p.ty - p.y;
        if (dx * dx + dy * dy <= 0.55 * 0.55) {
          p._fxhit = 1;
          if (beam) {
            this._glint(p.tx, p.ty, '#dfffff', 0.3, 0.16);
            this._sparks(p.tx, p.ty, p.color, 5, 2.2, { size: 0.07, max: 0.24, drag: 0.85, grav: 0.5 });
          } else {
            this._glint(p.tx, p.ty, p.team === 1 ? '#ffd0c8' : '#d8f4ff', 0.16, 0.12);
            this._sparks(p.tx, p.ty, p.color, 3, 2.8, { size: 0.06, max: 0.2, drag: 0.85, grav: 0.8 });
          }
        }
      }
    }
  }

  // Splash blasts, shield pops and area strikes leave flashes in the combat sim — turn them into
  // richer bursts (and shield-pop audio). Kill flashes (no ring) are handled via UNIT_KILLED.
  _readFlashes() {
    const U = this.state.units; if (!U) return;
    const fl = U.flashes, au = this.state.audio;
    for (let k = 0; k < fl.length; k++) {
      const f = fl[k];
      if (f._fxs || !f.ring) { f._fxs = 1; continue; }
      f._fxs = 1;
      if (f.color === SHIELD_COL) { // shield absorbs a hit
        this._ring(f.x, f.y, SHIELD_COL, 0.28, 2.1, 0.08);
        this._sparks(f.x, f.y, SHIELD_SPARK, 5, 2.4, { size: 0.06, max: 0.25, drag: 0.86 });
        if (au && au.shield) au.shield();
      } else { // splash / area shockwave
        const r = f.r || 1;
        const big = r >= 1.6;
        this._ring(f.x, f.y, f.color, r * 0.4, r * 3.0, Math.min(0.16, 0.08 * r));
        this._smoke(f.x, f.y, r * 0.5, 0.7, -0.3, false);
        this._sparks(f.x, f.y, FIRE_2, big ? 10 : 6, r * 1.9, { size: 0.1, max: 0.4, grav: 1.0, drag: 0.9 });
        this._debris(f.x, f.y, Math.min(8, 3 + Math.round(r * 2)), r * 2.1, STEEL);
      }
    }
  }

  _ambient(dt) {
    if (this._alarm > 0) this._alarm -= dt;
    const W = this.state.world; if (!W) return;
    const active = this.state.wave && this.state.wave.state === 'active';
    this._embAcc += dt * (active ? 5 : 1.6);
    let guard = 0;
    while (this._embAcc >= 1 && guard++ < 6) {
      this._embAcc -= 1;
      const x = W.frontierX + Math.random() * (W.w - W.frontierX);
      const y = Math.random() * W.h;
      this._ember(x, y, active);
    }
  }

  // ---------------- simulation ----------------
  update(dt) {
    // integrate particles with O(1) swap-remove on death
    let i = 0;
    while (i < this.n) {
      const p = this.pool[i];
      p.life += dt;
      if (p.life >= p.max) {
        if (p.amb) { this._ambN--; p.amb = 0; }
        this.n--;
        const last = this.pool[this.n];
        this.pool[this.n] = p; this.pool[i] = last;
        continue; // process swapped-in particle without advancing i
      }
      p.vy += p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= p.drag; p.vy *= p.drag;
      if (p.grow) { p.size += p.grow * dt; if (p.size < 0) p.size = 0; }
      i++;
    }

    for (let k = this.texts.length - 1; k >= 0; k--) {
      const t = this.texts[k];
      t.life += dt; t.y -= t.rise * dt;
      if (t.life >= t.max) this.texts.splice(k, 1);
    }

    // smoothed trauma-based shake (renderer reads shakeWX/shakeWY as tile offsets)
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * this.traumaDecay);
      const amp = this.maxShake * this.trauma * this.trauma;
      this._st += dt * this.shakeFreq;
      const nx = Math.sin(this._st) + 0.5 * Math.sin(this._st * 2.3 + 1.7);
      const ny = Math.cos(this._st * 1.1 + 0.5) + 0.5 * Math.sin(this._st * 1.9 + 3.1);
      this.shakeWX = amp * nx * 0.6;
      this.shakeWY = amp * ny * 0.6;
      this.shakeMag = this.trauma;
    } else {
      this.shakeWX = 0; this.shakeWY = 0; this.shakeMag = 0;
    }
  }

  // ---------------- render (called every frame, already inside world transform) ----------------
  render(ctx, t) {
    const dt = Math.min(0.05, Math.max(0, t - this._lastT));
    this._lastT = t;
    this._gen = (this._gen + 1) | 0;

    this._readProjectiles();
    this._readFlashes();
    this._ambient(dt);
    this.update(dt);

    const pool = this.pool, n = this.n;

    // pass 1 — source-over: smoke puffs then shrapnel streaks
    for (let i = 0; i < n; i++) {
      const p = pool[i];
      if (p.kind === K_SMOKE) {
        const k = 1 - p.life / p.max;
        const r = p.size; if (r <= 0) continue;
        ctx.globalAlpha = k * p.a;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
      } else if (p.kind === K_DEBRIS) {
        const k = 1 - p.life / p.max;
        ctx.globalAlpha = k * p.a;
        ctx.strokeStyle = p.color; ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
        ctx.stroke();
      }
    }

    // pass 2 — additive: sparks, embers, rings, glints, then projectile tracers + alarm glow
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const p = pool[i];
      const k = 1 - p.life / p.max;
      if (p.kind === K_SPARK) {
        const r = p.size * (0.4 + 0.6 * k); if (r <= 0.0005) continue;
        ctx.globalAlpha = k * p.a; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
      } else if (p.kind === K_EMBER) {
        const fl = 0.6 + 0.4 * Math.sin(p.life * 9 + p.seed);
        ctx.globalAlpha = k * p.a * fl; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
      } else if (p.kind === K_RING) {
        const r = p.size; if (r <= 0.0005) continue;
        ctx.globalAlpha = k * p.a; ctx.strokeStyle = p.color;
        ctx.lineWidth = p.lw * (0.3 + 0.7 * k);
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.stroke();
      } else if (p.kind === K_GLINT) {
        const core = p.size * (0.35 + 0.65 * k); if (core <= 0.0005) continue;
        ctx.fillStyle = p.color;
        ctx.globalAlpha = k * p.a;
        ctx.beginPath(); ctx.arc(p.x, p.y, core, 0, 7); ctx.fill();
        ctx.globalAlpha = k * p.a * 0.32;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.1 + 0.9 * (1 - k)), 0, 7); ctx.fill();
      }
    }
    this._drawTracers(ctx);
    this._drawAlarm(ctx);

    // reset for the renderer's subsequent draws + floating text
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    this._drawText(ctx);
    ctx.globalAlpha = 1;
  }

  // additive glow over the renderer's own projectile lines: tracer streaks + beam bloom
  _drawTracers(ctx) {
    const U = this.state.units; if (!U) return;
    const projs = U.projectiles;
    for (let k = 0; k < projs.length; k++) {
      const p = projs[k];
      if (!p.active) continue;
      if (p.dtype === 'ramp') {
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = 0.5; ctx.lineWidth = 0.1;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.tx, p.ty); ctx.stroke();
        ctx.globalAlpha = 0.2; ctx.lineWidth = 0.26;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.tx, p.ty); ctx.stroke();
        ctx.globalAlpha = 0.8; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, 0.12, 0, 7); ctx.fill();
      } else {
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy) || 1;
        const ux = dx / d, uy = dy / d, len = p.splash > 0 ? 0.7 : 0.9;
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = 0.35; ctx.lineWidth = p.splash > 0 ? 0.14 : 0.07;
        ctx.beginPath(); ctx.moveTo(p.x - ux * len, p.y - uy * len); ctx.lineTo(p.x, p.y); ctx.stroke();
        ctx.globalAlpha = 0.85; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.splash > 0 ? 0.11 : 0.06, 0, 7); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  _drawAlarm(ctx) {
    if (this._alarm <= 0) return;
    const W = this.state.world; if (!W) return;
    const a = Math.min(1, this._alarm / 2.2) * 0.22;
    ctx.globalAlpha = a; ctx.strokeStyle = THEME.enemy; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(W.frontierX, 0); ctx.lineTo(W.frontierX, W.h); ctx.stroke();
    ctx.globalAlpha = a * 0.5; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(W.frontierX, 0); ctx.lineTo(W.frontierX, W.h); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  _drawText(ctx) {
    if (!this.texts.length) return;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    for (const tx of this.texts) {
      const k = 1 - tx.life / tx.max;
      ctx.globalAlpha = Math.min(1, k * 1.4);
      ctx.font = tx.size + 'px sans-serif';
      ctx.lineWidth = tx.size * 0.14; ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.strokeText(tx.text, tx.x, tx.y);
      ctx.fillStyle = tx.color;
      ctx.fillText(tx.text, tx.x, tx.y);
    }
  }
}

// wall-clock helper for throttles (browser); guarded for non-DOM contexts
function perfNow() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}
