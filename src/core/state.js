// GameState — the single authoritative source of truth. Systems read and mutate this.
// Rebuildable caches (sprite cache, spatial grid, compiled belt segments, active lists) are
// attached at runtime by their systems and are NOT part of the serialized shape.
import { START, SAVE_VERSION } from './config.js';
import { RNG } from './rng.js';
import { EventBus, EV } from './events.js';
import { getBuilding } from '../factory/buildings.js';
import { getFaction } from '../military/factions.js';

let _uid = 1;
export function nextId() { return _uid++; }
export function resetIds(v = 1) { _uid = v; }

export class GameState {
  constructor({ world, seed = 12345, faction = 'ironclad' }) {
    this.version = SAVE_VERSION;
    this.seed = seed;
    this.rng = new RNG(seed ^ 0x9e3779b9);
    this.world = world;
    this.faction = faction;
    this.factionBonus = (getFaction(faction) || {}).bonus || {};
    this.doctrine = null;      // chosen Commander Doctrine (see tech/doctrines.js)
    this.researchMult = 1;     // set by recomputeEffects from doctrine 'research' effects
    this.buffs = { player: { until: 0 }, enemy: { until: 0 } }; // timed stratagem buffs
    this.stratCd = Object.create(null); // stratagem cooldowns

    this.tick = 0;
    this.time = 0; // seconds of sim time
    this.status = 'playing'; // 'playing' | 'defeat' | 'victory'

    // Economy
    this.credits = START.CREDITS;
    this.research = START.RESEARCH; // spendable research points

    // Physical item stockpile: itemKey -> count (raw + intermediate goods).
    this.stock = Object.create(null);

    // Buildings: id -> instance. Grid holds owning id per tile for spatial lookup.
    this.buildings = new Map();
    this.active = new Set(); // ids of buildings that currently need per-tick updates (sleep/wake)

    // Power snapshot (recomputed each tick by power system).
    this.power = { produced: 0, consumed: 0, satisfaction: 1, storedMJ: 0, capacityMJ: 0 };

    // Heat (pollution) & Threat (evolution factor 0..1).
    this.heat = 0;          // instantaneous heat output (per tick sum)
    this.heatAccum = 0;     // cumulative heat produced
    this.threat = 0;        // 0..1, drives wave scaling

    // Core / base — game over when hp <= 0.
    this.core = { hp: START.CORE_HP, maxHp: START.CORE_HP, x: 6, y: Math.floor(world.h / 2) };

    // Wave state (managed by waves.js).
    this.wave = {
      number: 0,
      state: 'peace',        // 'peace' | 'incoming' | 'active'
      timer: 25,             // seconds until next transition
      scouted: null,         // preview composition for the incoming wave
      alive: 0,              // living enemy count in current wave
      spawnedThisWave: 0,
      toSpawn: 0,
    };

    // Tech / research.
    this.tech = {
      unlocked: new Set(['start']),
      researching: null,     // techId
      progress: 0,           // 0..1 of current research
    };
    this.unitUpgrades = Object.create(null); // unitKey -> Set of upgradeIds
    this.unitMods = Object.create(null);     // unitKey -> stat modifier (from upgrades)
    this.unlockedUnits = new Set();
    this.unlockedBuildings = new Set();
    this.effects = Object.create(null); // army-wide effect accumulators (unit_cap, income_mult, ...)

    // Stats.
    this.stats = {
      unitsProduced: 0, unitsLost: 0, enemiesKilled: 0,
      wavesSurvived: 0, creditsEarned: 0, itemsCrafted: 0,
    };

    // Event bus.
    this.bus = new EventBus();

    // Runtime systems attach here (not serialized):
    this.beltNet = null;    // BeltNetwork
    this.units = null;      // UnitSystem (SoA)
    this.grid = null;       // SpatialGrid
    this.deploy = null;     // DeployManager
  }

  // ---- Stock helpers ----
  addStock(key, n = 1) {
    this.stock[key] = (this.stock[key] || 0) + n;
  }
  takeStock(key, n = 1) {
    const have = this.stock[key] || 0;
    if (have < n) return false;
    this.stock[key] = have - n;
    return true;
  }
  hasStock(key, n = 1) {
    return (this.stock[key] || 0) >= n;
  }
  stockOf(key) {
    return this.stock[key] || 0;
  }

  // ---- Economy helpers ----
  canAfford(cost) {
    if (!cost) return true;
    if (cost.credits && this.credits < cost.credits) return false;
    if (cost.research && this.research < cost.research) return false;
    for (const k in cost) {
      if (k === 'credits' || k === 'research') continue;
      if ((this.stock[k] || 0) < cost[k]) return false;
    }
    return true;
  }
  spend(cost) {
    if (!cost) return true;
    if (!this.canAfford(cost)) return false;
    if (cost.credits) this.credits -= cost.credits;
    if (cost.research) this.research -= cost.research;
    for (const k in cost) {
      if (k === 'credits' || k === 'research') continue;
      this.stock[k] -= cost[k];
    }
    return true;
  }
  earn(n) {
    const amt = n * (this.incomeMult || 1);
    this.credits += amt;
    this.stats.creditsEarned += amt;
  }

  // ---- Building lifecycle ----
  // Create and register a building instance. Returns the instance or null on failure.
  addBuilding(key, x, y, dir = 0, opts = {}) {
    const def = getBuilding(key);
    if (!def) return null;
    const w = def.w || 1, h = def.h || 1;
    const battleOk = def.category === 'military' || def.category === 'core';
    if (!opts.skipCheck &&
        !this.world.canPlace(x, y, w, h, { allowBattleZone: battleOk, needsOre: def.needsOre })) {
      return null;
    }
    const id = nextId();
    const b = {
      id, key, x, y, w, h, dir,
      hp: def.hp || 100, maxHp: def.hp || 100,
      // production state
      recipe: def.recipes ? def.recipes[0] : null,
      progress: 0,
      inbuf: Object.create(null),   // input item buffer
      outbuf: Object.create(null),  // output item buffer
      // per-type extras
      ore: opts.ore || 0,
      enabled: true,
      ...(def.initState ? def.initState() : {}),
    };
    this.buildings.set(id, b);
    this.world.setBuildingTiles(x, y, w, h, id);
    this.active.add(id);
    this.bus.emit(EV.BUILD_PLACED, b);
    if (this.beltNet && (def.isBelt || def.isInserter)) this.beltNet.markDirty();
    return b;
  }

  removeBuilding(id) {
    const b = this.buildings.get(id);
    if (!b) return false;
    const def = getBuilding(b.key);
    if (def && def.category === 'core') return false; // can't remove the core
    this.world.clearBuildingTiles(b.x, b.y, b.w, b.h);
    this.buildings.delete(id);
    this.active.delete(id);
    this.bus.emit(EV.BUILD_REMOVED, b);
    if (this.beltNet) this.beltNet.markDirty();
    return true;
  }

  buildingAt(x, y) {
    const id = this.world.buildingAt(x, y);
    return id >= 0 ? this.buildings.get(id) : null;
  }

  // Convenience: iterate building instances of a given key.
  *buildingsOfKey(key) {
    for (const b of this.buildings.values()) if (b.key === key) yield b;
  }

  gameOver(win) {
    if (this.status !== 'playing') return;
    this.status = win ? 'victory' : 'defeat';
    this.bus.emit(win ? EV.VICTORY : EV.GAME_OVER, this);
  }
}
