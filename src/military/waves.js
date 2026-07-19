// Wave manager — the escalating enemy. Threat (driven by your factory's Heat + time + waves
// survived) scales each wave's budget and composition. A scouting window reveals the incoming
// composition so you can retool and route counters (the prep window). An adaptive tilt punishes
// mono-builds by probing the archetype you've been leaning on.
import { WORLD } from '../core/config.js';
import { enemyUnits, UNITS } from './units.js';
import { TEAM } from './combat.js';
import { EV } from '../core/events.js';

// When each enemy archetype starts appearing (by wave number), its pick weight, and its whole-
// pack budget cost. Costs already account for packSize. New Rift variants (Armory content pass)
// each teach a specific counter lesson (air, armor, dive, shield, sniper, siege, ramp-giant).
const ENEMY_UNLOCK = {
  rift_crawler:  { from: 1, weight: 10, cost: 30 },
  rift_stinger:  { from: 2, weight: 5,  cost: 27 },
  rift_lancer:   { from: 2, weight: 6,  cost: 24 },
  rift_brute:    { from: 4, weight: 4,  cost: 40 },
  rift_spewer:   { from: 5, weight: 4,  cost: 34 },
  rift_wisp:     { from: 5, weight: 4,  cost: 70 },
  rift_wretch:   { from: 6, weight: 4,  cost: 90 },
  rift_shade:    { from: 6, weight: 3,  cost: 130 },
  rift_colossus: { from: 7, weight: 2,  cost: 62 },
  rift_hydra:    { from: 7, weight: 3,  cost: 130 },
  rift_warden:   { from: 8, weight: 2,  cost: 230 },
  rift_seer:     { from: 9, weight: 2,  cost: 150 },
  rift_bloom:    { from: 10, weight: 2, cost: 180 },
  rift_titan:    { from: 12, weight: 1, cost: 450 },
};

const PEACE_FIRST = 35;   // long first prep window (tutorial-friendly)
const PEACE_LATER = 26;   // prep window between later waves
const SCOUT_AT = 12;      // seconds before a wave that its composition is revealed

export class WaveManager {
  constructor(state, finalWave = 20) {
    this.state = state;
    this.finalWave = finalWave;
    this.spawnQueue = [];
    this.spawnTimer = 0;
  }

  updateThreat(dt) {
    const s = this.state;
    // Threat rises with waves survived (dominant) and cumulative factory Heat, with only a
    // slight time drift — so escalation is earned by progression, not a clock.
    const t = s.stats.wavesSurvived * 0.05 + s.heatAccum * 0.00001 + s.time * 0.0002;
    s.threat = Math.max(0, Math.min(1, t));
  }

  update(dt) {
    const s = this.state, wv = s.wave;
    this.updateThreat(dt);
    if (s.status !== 'playing') return;

    if (wv.state === 'peace') {
      wv.timer -= dt;
      if (wv.timer <= SCOUT_AT && !wv.scouted) {
        wv.scouted = this._composeWave(wv.number + 1);
        s.bus.emit(EV.WAVE_INCOMING, { number: wv.number + 1, comp: wv.scouted });
      }
      if (wv.timer <= 0) this._startWave();
    } else if (wv.state === 'active') {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.spawnQueue.length > 0) {
        this._spawnBatch();
        this.spawnTimer = 0.55;
      }
      if (this.spawnQueue.length === 0 && wv.alive <= 0) {
        this._clearWave();
      }
    }
  }

  _composeWave(number) {
    const s = this.state;
    const budget = 42 + number * 24 + s.threat * 300;
    const avail = [];
    for (const u of enemyUnits()) {
      const info = ENEMY_UNLOCK[u.key];
      if (!info || number < info.from) continue;
      avail.push({ key: u.key, role: u.role, weight: info.weight });
    }
    if (avail.length === 0) avail.push({ key: 'rift_crawler', role: 'chaff', weight: 1 });

    // Adaptive tilt: probe the player's least-covered answer.
    const tilt = this._probe();
    const comp = {}; // unitKey -> count
    let spent = 0, guard = 0;
    while (spent < budget && guard++ < 400) {
      let pick = this._weightedPick(avail, tilt);
      const cost = (ENEMY_UNLOCK[pick] && ENEMY_UNLOCK[pick].cost) || 30;
      if (spent + cost > budget * 1.1) { if (guard > 20) break; else continue; }
      comp[pick] = (comp[pick] || 0) + 1;
      spent += cost;
    }
    if (Object.keys(comp).length === 0) comp['rift_crawler'] = 2;
    // Climactic final wave — the Rift Apex throws its heaviest units for a boss finish.
    if (number >= this.finalWave) {
      comp['rift_titan'] = (comp['rift_titan'] || 0) + 2;
      comp['rift_colossus'] = (comp['rift_colossus'] || 0) + 3;
      comp['rift_warden'] = (comp['rift_warden'] || 0) + 2;
    }
    return comp;
  }

  // Look at what the player fields/produces and bias the wave toward what they answer worst.
  _probe() {
    const s = this.state;
    // Count player unit archetypes currently alive to find gaps.
    let hasAA = false, hasSplash = false, hasSingle = false;
    if (s.units) {
      for (let i = 0; i < s.units.alive.length; i++) {
        if (!s.units.alive[i] || s.units.team[i] !== TEAM.PLAYER) continue;
        const d = s.units.types[s.units.type[i]];
        if (d.targets === 'air' || d.targets === 'both') hasAA = true;
        if (d.damage === 'splash') hasSplash = true;
        if (d.damage === 'single' && (d.range === 'long' || d.range === 'vlong')) hasSingle = true;
      }
    }
    return {
      air: hasAA ? 1 : 2.2,        // no anti-air => send more air
      swarm: hasSplash ? 1 : 1.8,  // no splash => send more swarm
      giant: hasSingle ? 1 : 1.7,  // no long single-target => send giants
    };
  }

  _weightedPick(avail, tilt) {
    let total = 0;
    const weights = avail.map((a) => {
      let w = a.weight;
      if (a.role === 'air') w *= tilt.air;
      if (a.role === 'chaff') w *= tilt.swarm;
      if (a.role === 'giant' || a.role === 'tank') w *= tilt.giant;
      total += w;
      return w;
    });
    let r = this.state.rng.next() * total;
    for (let i = 0; i < avail.length; i++) { r -= weights[i]; if (r <= 0) return avail[i].key; }
    return avail[avail.length - 1].key;
  }

  _startWave() {
    const s = this.state, wv = s.wave;
    wv.number++;
    wv.state = 'active';
    const comp = wv.scouted || this._composeWave(wv.number);
    this.spawnQueue = [];
    for (const key in comp) {
      const packs = comp[key];
      for (let n = 0; n < packs; n++) this.spawnQueue.push(key);
    }
    this.state.rng.shuffle(this.spawnQueue);
    // count total units (accounting for pack sizes)
    let total = 0;
    for (const key of this.spawnQueue) total += (UNITS[key].packSize || 1);
    wv.alive = total;
    wv.toSpawn = this.spawnQueue.length;
    wv.scouted = comp;
    this.spawnTimer = 0.3;
    s.bus.emit(EV.WAVE_START, { number: wv.number, total });
  }

  _spawnBatch() {
    const s = this.state, wv = s.wave;
    const batch = Math.min(this.spawnQueue.length, 2 + Math.floor(wv.number / 3));
    for (let b = 0; b < batch; b++) {
      const key = this.spawnQueue.pop();
      const u = UNITS[key];
      const n = u.packSize || 1;
      const sx = WORLD.W - WORLD.SPAWN_MARGIN - 1;
      const sy = 3 + this.state.rng.next() * (s.world.h - 6);
      for (let k = 0; k < n; k++) {
        const jy = (k - (n - 1) / 2) * 0.7;
        s.units.spawn(key, TEAM.ENEMY, sx - this.state.rng.next() * 1.5, sy + jy);
      }
    }
  }

  _clearWave() {
    const s = this.state, wv = s.wave;
    wv.state = 'peace';
    wv.scouted = null;
    s.stats.wavesSurvived++;
    // reward: credits + research scaling with wave
    const reward = 60 + wv.number * 20;
    s.earn(reward);
    s.research += 15 + wv.number * 5;
    wv.timer = PEACE_LATER;
    s.bus.emit(EV.WAVE_CLEARED, { number: wv.number, reward });
    if (wv.number >= this.finalWave) {
      s.gameOver(true);
    }
  }
}
