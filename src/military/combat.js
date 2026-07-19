// Combat system — Structure-of-Arrays unit simulation with emergent counters.
//
// The rock-paper-scissors is MECHANICAL, not scripted:
//   - shield absorbs ONE hit fully (any size) then regens  -> counters slow big hits, folds to rapid fire
//   - armor is FLAT per-hit reduction                       -> folds to rapid low-per-hit fire
//   - single-target overkill is wasted on cheap bodies      -> swarms beat single-target
//   - splash hits everything in a radius                    -> beats swarms, weak on lone giants
//   - ramp grows on one target, resets on target switch     -> kills giants, chaff distracts it
//   - target-type gating (ground/air/both)                  -> air needs anti-air
//   - munition loadout (kinetic/flak/incendiary)            -> the belt-fed ammo-typed counter
import { WORLD, THEME } from '../core/config.js';
import { UNITS } from './units.js';
import { getBuilding } from '../factory/buildings.js';
import { EV } from '../core/events.js';

export const TEAM = { PLAYER: 0, ENEMY: 1 };
const CAP = 2600;
const VISION = 16;           // tiles a unit can see to acquire a target
const SHIELD_REGEN_DELAY = 4; // seconds out of combat before a shield rebuilds
const RETARGET_EVERY = 12;    // ticks between staggered retargets

const BOUNTY = { chaff: 4, line: 9, artillery: 11, tank: 16, giant: 45, air: 8, support: 10 };
const MUNI = { normal: 0, kinetic: 1, flak: 2, incendiary: 3 };

export class UnitSystem {
  constructor(state, grid) {
    this.state = state;
    this.grid = grid;
    this.holdX = state.world.frontierX + 10; // player units hold here when no enemy is near

    // compile a type table for fast index access
    this.types = [];
    this.typeIdx = Object.create(null);
    for (const k in UNITS) { this.typeIdx[k] = this.types.length; this.types.push(UNITS[k]); }

    // SoA arrays
    this.alive = new Uint8Array(CAP);
    this.team = new Uint8Array(CAP);
    this.type = new Uint16Array(CAP);
    this.x = new Float32Array(CAP);
    this.y = new Float32Array(CAP);
    this.px = new Float32Array(CAP);
    this.py = new Float32Array(CAP);
    this.hp = new Float32Array(CAP);
    this.sh = new Float32Array(CAP);
    this.shTimer = new Float32Array(CAP);
    this.cd = new Float32Array(CAP);
    this.ramp = new Float32Array(CAP);
    this.rampTgt = new Int32Array(CAP).fill(-1);
    this.tgt = new Int32Array(CAP).fill(-1);
    this.tgtB = new Int32Array(CAP).fill(-1);
    this.loadout = new Uint8Array(CAP);
    this.burn = new Float32Array(CAP);
    this.burnType = new Uint8Array(CAP);
    this.dmgAura = new Float32Array(CAP).fill(1); // localized damage buff from accelerant support (decays to 1)
    this.count = 0;
    this.free = [];
    this._scratch = [];

    // projectiles (pooled plain objects)
    this.projectiles = [];
    this._projPool = [];
    // transient hit effects for the renderer/effects system
    this.flashes = []; // {x,y,r,t,life,color}
  }

  reset() {
    this.alive.fill(0); this.count = 0; this.free.length = 0;
    this.projectiles.length = 0; this.flashes.length = 0;
  }

  aliveCount(team) {
    let n = 0;
    for (let i = 0; i < CAP; i++) if (this.alive[i] && this.team[i] === team) n++;
    return n;
  }

  spawn(key, team, x, y) {
    const ti = this.typeIdx[key];
    if (ti === undefined) return -1;
    let i = this.free.length ? this.free.pop() : (this.count < CAP ? this.count++ : -1);
    if (i < 0) return -1;
    const def = this.types[ti];
    this.alive[i] = 1; this.team[i] = team; this.type[i] = ti;
    this.x[i] = x; this.y[i] = y; this.px[i] = x; this.py[i] = y;
    this.hp[i] = def.hp; this.sh[i] = def.shield || 0; this.shTimer[i] = 0;
    this.cd[i] = Math.random() * 0.3; this.ramp[i] = 0; this.rampTgt[i] = -1;
    this.tgt[i] = -1; this.tgtB[i] = -1; this.burn[i] = 0; this.dmgAura[i] = 1;
    // loadout: units may carry a base munition matching their damage flavour
    this.loadout[i] = 0;
    // (unit production is counted in production.js when the pod is crafted, not on deploy)
    this.state.bus.emit(EV.UNIT_DEPLOYED, { i, key, team });
    return i;
  }

  kill(i, killerTeam) {
    if (!this.alive[i]) return;
    const def = this.types[this.type[i]];
    this.alive[i] = 0;
    this.free.push(i);
    this.flashes.push({ x: this.x[i], y: this.y[i], r: def.role === 'giant' ? 2.4 : 1.2, t: 0, life: 0.5, color: this.team[i] === TEAM.ENEMY ? THEME.enemy : THEME.friendly, big: def.role === 'giant' });
    if (this.team[i] === TEAM.ENEMY) {
      this.state.stats.enemiesKilled++;
      // Nomad Coalition salvages more credits from every wreck it downs.
      const salvage = (this.state.factionBonus && this.state.factionBonus.salvageMult) || 1;
      this.state.earn(Math.round((BOUNTY[def.role] || 6) * salvage));
      this.state.wave.alive = Math.max(0, this.state.wave.alive - 1);
    } else {
      this.state.stats.unitsLost++;
    }
    this.state.bus.emit(EV.UNIT_KILLED, { i, team: this.team[i], role: def.role, x: this.x[i], y: this.y[i] });
  }

  update(dt, tick) {
    const s = this.state, W = s.world;
    // rebuild spatial grid
    this.grid.clear();
    for (let i = 0; i < CAP; i++) if (this.alive[i]) this.grid.insert(i, this.x[i], this.y[i]);

    for (let i = 0; i < CAP; i++) {
      if (!this.alive[i]) continue;
      const def = this.types[this.type[i]];
      this.px[i] = this.x[i]; this.py[i] = this.y[i];

      // shield regen (faction shieldRegenMult speeds player shields back up)
      if (def.shield > 0 && this.sh[i] < def.shield) {
        this.shTimer[i] += dt;
        const delay = this.team[i] === TEAM.PLAYER
          ? SHIELD_REGEN_DELAY / (this.state.factionBonus.shieldRegenMult || 1)
          : SHIELD_REGEN_DELAY;
        if (this.shTimer[i] >= delay) this.sh[i] = def.shield;
      }
      // burn dot
      if (this.burn[i] > 0) {
        const b = Math.min(this.burn[i], def.hp * 0.06 * dt + 2 * dt);
        this.burn[i] -= b;
        this._damageRaw(i, b);
        if (!this.alive[i]) continue;
      }
      // accelerant damage-aura fades back to baseline when out of a supporter's radius
      if (this.dmgAura[i] > 1) this.dmgAura[i] = Math.max(1, this.dmgAura[i] - dt * 0.6);
      if (this.cd[i] > 0) this.cd[i] -= dt;

      // validate / acquire target (staggered)
      let tj = this.tgt[i];
      if (tj >= 0 && !this.alive[tj]) { tj = this.tgt[i] = -1; this._resetRamp(i); }
      if (tj < 0 || ((tick + i) % RETARGET_EVERY === 0)) {
        tj = this._acquire(i, def);
        if (tj !== this.tgt[i]) this._resetRamp(i);
        this.tgt[i] = tj;
      }

      if (tj >= 0) {
        const d = this._dist(i, tj);
        const mod = this.team[i] === TEAM.PLAYER ? this.state.unitMods[def.key] : null;
        const rt = def.rangeTiles + (mod ? mod.rangeAdd : 0);
        if (d <= rt + 0.05) {
          this._attackUnit(i, def, tj, dt);
        } else {
          this._moveToward(i, def, this.x[tj], this.y[tj], dt);
        }
      } else {
        // no unit target: enemies hunt buildings / core; players hold the line
        if (this.team[i] === TEAM.ENEMY) {
          this._enemyBuildingLogic(i, def, dt);
        } else {
          this._playerHold(i, def, dt);
        }
      }
      // support auras & spawner giants (staggered so they're cheap)
      if (def.support && (tick + i) % 10 === 0) {
        if (def.support.type === 'repair') this._repairPulse(i, def);
        else if (def.support.type === 'emp') this._empPulse(i, def);
        else if (def.support.type === 'accelerant') this._accelerantPulse(i, def);
      }
      if (def.spawns && (tick + i) % Math.max(20, Math.round((def.spawns.every || 5) * 20)) === 0) this._spawnPulse(i, def);
      // clamp to field
      if (this.y[i] < 0.4) this.y[i] = 0.4; else if (this.y[i] > W.h - 0.4) this.y[i] = W.h - 0.4;
      if (this.x[i] < 0.4) this.x[i] = 0.4; else if (this.x[i] > W.w - 0.4) this.x[i] = W.w - 0.4;
    }

    this._updateTurrets(dt);
    this._updateProjectiles(dt);
    this._updateFlashes(dt);
  }

  // Public: damage all units of `team` within radius r of (x,y). For abilities / orbital strikes.
  areaDamage(x, y, r, amount, team = TEAM.ENEMY) {
    const out = this.grid.query(x, y, r, this._scratch);
    let hits = 0;
    for (let k = 0; k < out.length; k++) {
      const j = out[k];
      if (!this.alive[j] || this.team[j] !== team) continue;
      if (Math.hypot(this.x[j] - x, this.y[j] - y) > r) continue;
      this._damageRaw(j, amount);
      hits++;
    }
    this.flashes.push({ x, y, r, t: 0, life: 0.5, color: THEME.accent, ring: true });
    if (this.state.fx) this.state.fx.explosion(x, y, r * 0.5);
    return hits;
  }

  // Heal friendly units within a repair-support unit's radius (called every ~0.5s).
  _repairPulse(i, def) {
    const r = def.support.radius || 4;
    const heal = (def.support.hps || 10) * 0.5; // 10-tick cadence = 0.5s of hps
    const out = this.grid.query(this.x[i], this.y[i], r, this._scratch);
    for (let k = 0; k < out.length; k++) {
      const j = out[k];
      if (!this.alive[j] || this.team[j] !== this.team[i]) continue;
      const jd = this.types[this.type[j]];
      if (jd.support && jd.support.type === 'repair') continue; // menders don't heal each other to full stalemate
      if (Math.hypot(this.x[j] - this.x[i], this.y[j] - this.y[i]) > r) continue;
      const mod = this.team[j] === TEAM.PLAYER ? this.state.unitMods[jd.key] : null;
      const maxHp = jd.hp * (mod ? mod.hpMul : 1);
      if (this.hp[j] < maxHp) this.hp[j] = Math.min(maxHp, this.hp[j] + heal);
    }
  }

  // EMP support (disruptor/jammer): strip shields and jam weapons of nearby enemies so they
  // can't return fire for `stun` seconds. Reuses the attack-cooldown timer (no per-unit stun state).
  _empPulse(i, def) {
    const r = def.support.radius || 3;
    const stun = def.support.stun || 1.0;
    const enemyTeam = this.team[i] === TEAM.PLAYER ? TEAM.ENEMY : TEAM.PLAYER;
    const out = this.grid.query(this.x[i], this.y[i], r, this._scratch);
    for (let k = 0; k < out.length; k++) {
      const j = out[k];
      if (!this.alive[j] || this.team[j] !== enemyTeam) continue;
      if (Math.hypot(this.x[j] - this.x[i], this.y[j] - this.y[i]) > r) continue;
      this.sh[j] = 0; this.shTimer[j] = 0;            // pop shields
      if (this.cd[j] < stun) this.cd[j] = stun;        // jam weapons (can't fire until it expires)
    }
    this.flashes.push({ x: this.x[i], y: this.y[i], r, t: 0, life: 0.3, color: '#8fe6ff', ring: true });
  }

  // Accelerant support (spore/crucible): grant nearby friendlies a temporary damage boost that
  // decays once they leave the radius (see the dmgAura decay + _fire multiply).
  _accelerantPulse(i, def) {
    const r = def.support.radius || 4;
    const mul = def.support.dmgMul || 1.2;
    const out = this.grid.query(this.x[i], this.y[i], r, this._scratch);
    for (let k = 0; k < out.length; k++) {
      const j = out[k];
      if (!this.alive[j] || this.team[j] !== this.team[i] || j === i) continue;
      if (Math.hypot(this.x[j] - this.x[i], this.y[j] - this.y[i]) > r) continue;
      if (this.dmgAura[j] < mul) this.dmgAura[j] = mul;
    }
  }

  // War-Factory-style giants that periodically birth free units.
  _spawnPulse(i, def) {
    const key = def.spawns.unit;
    if (!this.typeIdx[key] && this.typeIdx[key] !== 0) return;
    const n = def.spawns.count || 1;
    for (let k = 0; k < n; k++) {
      const jx = this.x[i] + (Math.random() - 0.5) * 1.4;
      const jy = this.y[i] + (Math.random() - 0.5) * 1.4;
      this.spawn(key, this.team[i], jx, jy);
    }
  }

  // Active stratagem buff for a team (or null). Combat reads this each tick.
  _buff(team) {
    const b = team === TEAM.PLAYER ? this.state.buffs.player : this.state.buffs.enemy;
    return (b && b.until > this.state.time) ? b : null;
  }

  _resetRamp(i) { this.ramp[i] = 0; this.rampTgt[i] = -1; }

  _dist(i, j) {
    const dx = this.x[i] - this.x[j], dy = this.y[i] - this.y[j];
    return Math.sqrt(dx * dx + dy * dy);
  }

  _canHit(atkDef, j) {
    const jd = this.types[this.type[j]];
    if (jd.flying && atkDef.targets === 'ground') return false;
    if (!jd.flying && atkDef.targets === 'air') return false;
    return true;
  }

  _acquire(i, def) {
    const enemyTeam = this.team[i] === TEAM.PLAYER ? TEAM.ENEMY : TEAM.PLAYER;
    const out = this.grid.query(this.x[i], this.y[i], VISION, this._scratch);
    let best = -1, bestD = Infinity;
    for (let k = 0; k < out.length; k++) {
      const j = out[k];
      if (!this.alive[j] || this.team[j] !== enemyTeam) continue;
      if (!this._canHit(def, j)) continue;
      const dx = this.x[i] - this.x[j], dy = this.y[i] - this.y[j];
      const d = dx * dx + dy * dy;
      if (d < bestD || (d === bestD && j < best)) { bestD = d; best = j; }
    }
    return best;
  }

  _moveToward(i, def, tx, ty, dt) {
    let dx = tx - this.x[i], dy = ty - this.y[i];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    // light separation from same-team neighbours to reduce stacking
    const sep = this._separation(i);
    const mod = this.team[i] === TEAM.PLAYER ? this.state.unitMods[def.key] : null;
    const bf = this._buff(this.team[i]);
    const facSpd = this.team[i] === TEAM.PLAYER ? (this.state.factionBonus.moveSpeedMult || 1) : 1;
    const spd = def.speed * (mod ? mod.speedMul : 1) * (bf && bf.speedMult ? bf.speedMult : 1) * facSpd;
    this.x[i] += (dx + sep.x * 0.6) * spd * dt;
    this.y[i] += (dy + sep.y * 0.6) * spd * dt;
  }

  _separation(i) {
    const out = this.grid.query(this.x[i], this.y[i], 1.1, this._scratch);
    let sx = 0, sy = 0, n = 0;
    for (let k = 0; k < out.length; k++) {
      const j = out[k];
      if (j === i || !this.alive[j] || this.team[j] !== this.team[i]) continue;
      const dx = this.x[i] - this.x[j], dy = this.y[i] - this.y[j];
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.0001 && d2 < 1.2) { const inv = 1 / Math.sqrt(d2); sx += dx * inv; sy += dy * inv; n++; }
    }
    if (n > 0) { sx /= n; sy /= n; }
    return { x: sx, y: sy };
  }

  _playerHold(i, def, dt) {
    // advance to the hold line, then wait for enemies
    if (this.x[i] < this.holdX) this._moveToward(i, def, this.holdX, this.y[i] + (Math.sin(i) * 0.01), dt);
  }

  _enemyBuildingLogic(i, def, dt) {
    const s = this.state, W = s.world;
    // find nearest player building within range/vision by scanning tiles toward the core
    let target = null, bestD = Infinity;
    const r = Math.max(2, Math.ceil(def.rangeTiles) + 1);
    const cx = Math.floor(this.x[i]), cy = Math.floor(this.y[i]);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const id = W.buildingAt(cx + dx, cy + dy);
        if (id < 0) continue;
        const b = s.buildings.get(id);
        if (!b) continue;
        const bcx = b.x + b.w / 2, bcy = b.y + b.h / 2;
        const dd = (bcx - this.x[i]) ** 2 + (bcy - this.y[i]) ** 2;
        if (dd < bestD) { bestD = dd; target = b; }
      }
    }
    if (target && Math.sqrt(bestD) <= def.rangeTiles + Math.max(target.w, target.h) / 2 + 0.3) {
      this.tgtB[i] = target.id;
      this._attackBuilding(i, def, target, dt);
    } else {
      // advance toward core
      this._moveToward(i, def, s.core.x + 2, s.core.y + 2, dt);
    }
  }

  _attackUnit(i, def, j, dt) {
    // ramp accumulation while locked on the same target
    if (def.damage === 'ramp') {
      if (this.rampTgt[i] !== j) { this.ramp[i] = 0; this.rampTgt[i] = j; }
      this.ramp[i] = Math.min(1, this.ramp[i] + (def.rampRate || 0.5) * dt);
    }
    if (this.cd[i] > 0) return;
    const bf = this._buff(this.team[i]);
    this.cd[i] = def.atkInterval / (bf && bf.fireMult ? bf.fireMult : 1);
    this._fire(i, def, this.x[j], this.y[j], j, -1);
  }

  _attackBuilding(i, def, b, dt) {
    if (this.cd[i] > 0) return;
    const bf = this._buff(this.team[i]);
    this.cd[i] = def.atkInterval / (bf && bf.fireMult ? bf.fireMult : 1);
    this._fire(i, def, b.x + b.w / 2, b.y + b.h / 2, -1, b.id);
  }

  _fire(i, def, tx, ty, tgtUnit, tgtB) {
    let dmg = def.damagePerHit;
    if (def.damage === 'ramp') dmg *= 1 + this.ramp[i] * ((def.rampMax || 4) - 1);
    const mod = this.team[i] === TEAM.PLAYER ? this.state.unitMods[def.key] : null;
    if (this.team[i] === TEAM.PLAYER) dmg *= this.state.playerDamageMult || 1;
    if (mod) dmg *= mod.dmgMul;
    const fbf = this._buff(this.team[i]);
    if (fbf && fbf.dmgMult) dmg *= fbf.dmgMult;
    if (this.dmgAura[i] > 1) dmg *= this.dmgAura[i]; // accelerant support boost
    const p = this._projPool.pop() || {};
    p.active = 1; p.x = this.x[i]; p.y = this.y[i];
    p.tx = tx; p.ty = ty; p.tgt = tgtUnit; p.tgtB = tgtB;
    p.team = this.team[i]; p.dmg = dmg; p.dtype = def.damage;
    p.muni = this.loadout[i]; p.splash = (def.splashRadius || 0) + (mod ? mod.splashAdd : 0);
    p.melee = def.rangeTiles <= 1.1;
    p.speed = p.melee ? 40 : (def.damage === 'ramp' ? 60 : 26);
    p.role = def.role; p.life = 2.5; p.t = 0; p._sfx = 0;
    p.color = this.team[i] === TEAM.ENEMY ? THEME.enemy : THEME.friendly;
    this.projectiles.push(p);
  }

  _updateProjectiles(dt) {
    const list = this.projectiles;
    for (let k = list.length - 1; k >= 0; k--) {
      const p = list[k];
      // home onto a live unit target
      if (p.tgt >= 0 && this.alive[p.tgt]) { p.tx = this.x[p.tgt]; p.ty = this.y[p.tgt]; }
      const dx = p.tx - p.x, dy = p.ty - p.y;
      const d = Math.hypot(dx, dy);
      const step = p.speed * dt;
      p.t += dt;
      if (d <= step || p.melee || p.t > p.life) {
        this._impact(p);
        p.active = 0;
        list.splice(k, 1);
        this._projPool.push(p);
      } else {
        p.x += (dx / d) * step; p.y += (dy / d) * step;
      }
    }
  }

  _impact(p) {
    if (p.splash > 0) {
      const out = this.grid.query(p.tx, p.ty, p.splash, this._scratch);
      const enemyTeam = p.team === TEAM.PLAYER ? TEAM.ENEMY : TEAM.PLAYER;
      for (let k = 0; k < out.length; k++) {
        const j = out[k];
        if (!this.alive[j] || this.team[j] !== enemyTeam) continue;
        const dd = Math.hypot(this.x[j] - p.tx, this.y[j] - p.ty);
        if (dd > p.splash) continue;
        const fall = 1 - (dd / p.splash) * 0.5;
        this._applyHit(j, p.dmg * fall, p);
      }
      this.flashes.push({ x: p.tx, y: p.ty, r: p.splash, t: 0, life: 0.35, color: p.color, ring: true });
    } else if (p.tgt >= 0 && this.alive[p.tgt]) {
      this._applyHit(p.tgt, p.dmg, p);
    } else if (p.tgtB >= 0) {
      const b = this.state.buildings.get(p.tgtB);
      if (b) this._damageBuilding(b, p.dmg);
    }
  }

  // Apply a hit with counter math (loadout bonus, role multiplier, shield, armor).
  _applyHit(j, dmg, p) {
    const jd = this.types[this.type[j]];
    // munition / loadout bonuses (the ammo-typed counter)
    if (p.muni === MUNI.flak && jd.flying) dmg *= 2.0;
    else if (p.muni === MUNI.flak && !jd.flying) dmg *= 0.5;
    if (p.muni === MUNI.incendiary && (jd.role === 'chaff' || jd.role === 'line')) dmg *= 1.4;
    if (p.muni === MUNI.kinetic && (jd.role === 'tank' || jd.role === 'giant')) dmg *= 1.4;
    // Cinderguard doctrine: hotter incendiary / burn damage
    if (p.team === TEAM.PLAYER && (p.muni === MUNI.incendiary || p.dtype === 'dot') && this.state.factionBonus.incendiaryBonus) dmg *= this.state.factionBonus.incendiaryBonus;
    // damage-profile role nudges on top of the emergent mechanics
    if (p.dtype === 'splash' && jd.role === 'chaff') dmg *= 1.15;
    if (p.dtype === 'splash' && jd.role === 'giant') dmg *= 0.7;
    if (p.dtype === 'single' && (jd.role === 'giant' || jd.role === 'tank')) dmg *= 1.12;
    // burn/DoT is the fire counter to massed light targets (fire spreads through swarms)
    if (p.dtype === 'dot' && (jd.role === 'chaff' || jd.role === 'line')) dmg *= 1.15;

    // shield absorbs one hit fully
    if (this.sh[j] > 0) {
      this.sh[j] = 0; this.shTimer[j] = 0;
      this.flashes.push({ x: this.x[j], y: this.y[j], r: 0.8, t: 0, life: 0.2, color: '#bfeeff', ring: true });
      return;
    }
    // armor flat reduction (player units gain researched armor bonus)
    let armor = jd.armor || 0;
    if (this.team[j] === TEAM.PLAYER) armor += this.state.playerArmorBonus || 0;
    const dbf = this._buff(this.team[j]);
    if (dbf && dbf.armorAdd) armor += dbf.armorAdd;
    let final = dmg - armor;
    if (final < 1) final = 1;
    // incendiary ammo AND intrinsically-incendiary units (damage:'dot') light a burn.
    // `final` already carries the Cinderguard incendiaryBonus (applied above), so the burn
    // pool inherits that scaling — hotter factions burn longer.
    if (p.muni === MUNI.incendiary || p.dtype === 'dot') { this.burn[j] += final * 0.5; this.burnType[j] = 1; }
    this._damageRaw(j, final);
    this.shTimer[j] = 0;
  }

  _damageRaw(j, amount) {
    this.hp[j] -= amount;
    if (this.hp[j] <= 0) this.kill(j, TEAM.PLAYER);
  }

  _damageBuilding(b, dmg) {
    const def = getBuilding(b.key);
    b.hp -= dmg;
    if (b.hp <= 0) {
      if (def && def.category === 'core') {
        this.state.core.hp = 0;
        this.state.gameOver(false);
      } else {
        this.state.removeBuilding(b.id);
        this.state.bus.emit(EV.NOTIFY, { text: `${def ? def.name : 'Building'} destroyed!`, kind: 'danger' });
      }
    }
    if (def && def.category === 'core') {
      // core damage tracked separately for the HUD
      this.state.core.hp = Math.max(0, b.hp);
      this.state.bus.emit(EV.CORE_DAMAGED, { hp: b.hp });
      if (b.hp <= 0) this.state.gameOver(false);
    }
  }

  _updateTurrets(dt) {
    const s = this.state;
    for (const b of s.buildings.values()) {
      const def = getBuilding(b.key);
      if (!def || !def.isTurret) continue;
      b._cd = (b._cd || 0) - dt;
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      // acquire nearest enemy in range that this turret can target (ground/air/both)
      const tgts = def.targets || 'both';
      const out = this.grid.query(cx, cy, def.range, this._scratch);
      let best = -1, bestD = Infinity;
      for (let k = 0; k < out.length; k++) {
        const j = out[k];
        if (!this.alive[j] || this.team[j] !== TEAM.ENEMY) continue;
        const flying = this.types[this.type[j]].flying;
        if (tgts === 'ground' && flying) continue;
        if (tgts === 'air' && !flying) continue;
        const dd = (this.x[j] - cx) ** 2 + (this.y[j] - cy) ** 2;
        if (dd < bestD) { bestD = dd; best = j; }
      }
      if (best < 0) { b._aim = b._aim || 0; continue; }
      b._aim = Math.atan2(this.y[best] - cy, this.x[best] - cx);
      if (b._cd > 0) continue;
      b._cd = def.atkInterval;
      // ammo / loadout: consume a fed munition if present, else basic kinetic
      let muni = MUNI.kinetic;
      if (b.ammoCount > 0) { b.ammoCount--; muni = MUNI[b.loadout] || MUNI.kinetic; }
      const p = this._projPool.pop() || {};
      p.active = 1; p.x = cx; p.y = cy; p.tx = this.x[best]; p.ty = this.y[best];
      p.tgt = best; p.tgtB = -1; p.team = TEAM.PLAYER;
      p.dmg = def.dps * def.atkInterval * (s.playerDamageMult || 1);
      p.dtype = 'single'; p.muni = muni; p.splash = def.splashRadius || 0; p.melee = false;
      p.speed = 32; p.role = 'turret'; p.life = 2; p.t = 0; p._sfx = 0; p.color = THEME.friendly;
      this.projectiles.push(p);
    }
  }

  _updateFlashes(dt) {
    for (let k = this.flashes.length - 1; k >= 0; k--) {
      const f = this.flashes[k];
      f.t += dt;
      if (f.t >= f.life) this.flashes.splice(k, 1);
    }
  }
}
