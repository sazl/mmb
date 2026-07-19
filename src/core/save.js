// Save / load. Serializes the authoritative sim state (world ore, buildings, stock, economy,
// tech, wave, core, stats) to localStorage. Transient state (live units, projectiles, belt item
// positions) is not persisted — on load the game resumes in a peace window. Versioned with a
// migration hook for forward compatibility.
import { SAVE_KEY, SAVE_VERSION } from './config.js';
import { World } from '../world/grid.js';
import { GameState, resetIds, nextId } from './state.js';
import { getBuilding } from '../factory/buildings.js';
import { recomputeEffects } from '../tech/research.js';
import { recomputeMods } from '../military/upgrades.js';
import { getDoctrine } from '../tech/doctrines.js';

export function hasSave() {
  try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
}

export function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
}

export function saveGame(state) {
  const buildings = [];
  for (const b of state.buildings.values()) {
    buildings.push({
      key: b.key, x: b.x, y: b.y, dir: b.dir, hp: b.hp, maxHp: b.maxHp,
      recipe: b.recipe, progress: b.progress,
      inbuf: b.inbuf, outbuf: b.outbuf,
      pods: b.pods, ammoCount: b.ammoCount, loadout: b.loadout, fuel: b.fuel,
      items: b.items,
    });
  }
  const data = {
    version: SAVE_VERSION,
    faction: state.faction,
    doctrine: state.doctrine ? state.doctrine.id : null,
    seed: state.seed,
    time: state.time,
    credits: state.credits,
    research: state.research,
    heatAccum: state.heatAccum,
    threat: state.threat,
    orbitalStrikes: state.orbitalStrikes || 0,
    stock: state.stock,
    tech: [...state.tech.unlocked],
    unitUpgrades: Object.fromEntries(Object.entries(state.unitUpgrades).map(([k, v]) => [k, [...v]])),
    wave: { number: state.wave.number },
    core: { hp: state.core.hp },
    stats: state.stats,
    world: state.world.serialize(),
    buildings,
    savedAt: Math.floor(state.time),
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  return true;
}

export function loadGame() {
  let raw;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return null; }
  if (!raw) return null;
  let data;
  try { data = JSON.parse(raw); } catch (e) { return null; }
  if (!data || data.version > SAVE_VERSION) return null;

  resetIds();
  const world = World.deserialize(data.world);
  const state = new GameState({ world, seed: data.seed, faction: data.faction });
  state.doctrine = data.doctrine ? (getDoctrine(data.doctrine) || null) : null;
  state.time = data.time || 0;
  state.credits = data.credits || 0;
  state.research = data.research || 0;
  state.heatAccum = data.heatAccum || 0;
  state.threat = data.threat || 0;
  state.orbitalStrikes = data.orbitalStrikes || 0;
  state.stock = data.stock || Object.create(null);
  state.tech.unlocked = new Set(data.tech || ['start']);
  state.unitUpgrades = Object.create(null);
  for (const k in (data.unitUpgrades || {})) state.unitUpgrades[k] = new Set(data.unitUpgrades[k]);
  state.stats = Object.assign(state.stats, data.stats || {});
  state.core.hp = (data.core && data.core.hp) || state.core.maxHp;

  // rebuild building instances
  for (const sb of (data.buildings || [])) {
    const def = getBuilding(sb.key);
    if (!def) continue;
    const id = nextId();
    const b = {
      id, key: sb.key, x: sb.x, y: sb.y, w: def.w || 1, h: def.h || 1, dir: sb.dir || 0,
      hp: sb.hp != null ? sb.hp : (def.hp || 100), maxHp: sb.maxHp || def.hp || 100,
      recipe: sb.recipe || (def.recipes ? def.recipes[0] : null),
      progress: sb.progress || 0,
      inbuf: sb.inbuf || Object.create(null),
      outbuf: sb.outbuf || Object.create(null),
      pods: sb.pods || undefined, ammoCount: sb.ammoCount || 0,
      loadout: sb.loadout || undefined, fuel: sb.fuel || 0,
      items: sb.items || (def.isBelt ? [] : undefined),
      enabled: true,
    };
    state.buildings.set(id, b);
    world.setBuildingTiles(b.x, b.y, b.w, b.h, id);
    state.active.add(id);
  }

  // resume in a peace window; live combat is not persisted
  state.wave.number = (data.wave && data.wave.number) || 0;
  state.wave.state = 'peace';
  state.wave.timer = 20;
  state.wave.scouted = null;
  state.wave.alive = 0;

  recomputeEffects(state);
  recomputeMods(state);
  return { faction: state.faction, state };
}
