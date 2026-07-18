// Per-unit-type upgrades (Mechabellum "specialist tech"). Purchasing an upgrade applies a
// stat modifier to ALL units of that type (present via runtime lookups, future via spawn),
// stored per-game on state.unitMods so it resets cleanly between runs and survives save/load.
//
// mod fields: dmgMul, hpMul, rangeAdd, shieldAdd, loadout(1=kinetic,2=flak,3=incendiary),
//             splashAdd, speedMul. Combat & deploy read these.
import { EV } from '../core/events.js';

// A small, meaningful set per starter unit; the Armory content pass extends this.
export const UNIT_UPGRADES = {
  crawler: [
    { id: 'acid', name: 'Acid Fangs', cost: { research: 20 }, desc: '+40% damage — dissolves armor and giants.', mod: { dmgMul: 1.4 } },
    { id: 'mass_produce', name: 'Mass Produce', cost: { research: 25 }, desc: '+50% HP so the swarm lasts longer.', mod: { hpMul: 1.5 } },
    { id: 'blitz', name: 'Subterranean Blitz', cost: { research: 30 }, desc: '+40% speed to reach the backline fast.', mod: { speedMul: 1.4 } },
  ],
  fang: [
    { id: 'energy_shield', name: 'Energy Shield', cost: { research: 25 }, desc: 'Adds a 70-point shield — absorbs one hit of any size.', mod: { shieldAdd: 70 } },
    { id: 'anti_air', name: 'Anti-Air Rounds', cost: { research: 25 }, desc: 'Switch to Flak — devastating vs air.', mod: { loadout: 2 } },
    { id: 'ignition', name: 'Ignition Rounds', cost: { research: 20 }, desc: 'Switch to Incendiary — burns swarms.', mod: { loadout: 3 } },
  ],
  arclight: [
    { id: 'charged_shot', name: 'Charged Shot', cost: { research: 30 }, desc: '+35% damage and +1 splash radius.', mod: { dmgMul: 1.35, splashAdd: 1 } },
    { id: 'range', name: 'Extended Optics', cost: { research: 30 }, desc: '+2 range.', mod: { rangeAdd: 2 } },
  ],
  mustang: [
    { id: 'range', name: 'Long Barrels', cost: { research: 30 }, desc: '+2.5 range to farm from safety.', mod: { rangeAdd: 2.5 } },
    { id: 'he_ammo', name: 'HE Ammo', cost: { research: 35 }, desc: 'Adds splash to shred packs.', mod: { splashAdd: 1.1 } },
    { id: 'aerial', name: 'Aerial Spec', cost: { research: 30 }, desc: 'Flak loadout — hard-counters air.', mod: { loadout: 2 } },
  ],
  marksman: [
    { id: 'elite', name: 'Elite Marksman', cost: { research: 40 }, desc: '+40% damage — one-shots giants.', mod: { dmgMul: 1.4 } },
    { id: 'range', name: 'Recon Scope', cost: { research: 35 }, desc: '+2.5 range.', mod: { rangeAdd: 2.5 } },
  ],
  stormcaller: [
    { id: 'he_ammo', name: 'HE Warheads', cost: { research: 40 }, desc: '+1.2 splash radius vs clustered swarms.', mod: { splashAdd: 1.2 } },
    { id: 'range', name: 'Booster Rockets', cost: { research: 40 }, desc: '+2.5 range.', mod: { rangeAdd: 2.5 } },
  ],
  steelball: [
    { id: 'energy_absorb', name: 'Energy Absorption', cost: { research: 45 }, desc: '+60% HP — nearly unkillable frontline.', mod: { hpMul: 1.6 } },
    { id: 'magnetic', name: 'Magnetic Coils', cost: { research: 40 }, desc: '+35% damage on the charge.', mod: { dmgMul: 1.35 } },
  ],
  meltingpoint: [
    { id: 'range', name: 'Focusing Lens', cost: { research: 50 }, desc: '+3 range to burn giants from afar.', mod: { rangeAdd: 3 } },
    { id: 'overcharge', name: 'Overcharge', cost: { research: 60 }, desc: '+30% beam damage.', mod: { dmgMul: 1.3 } },
    { id: 'plating', name: 'Reactive Plating', cost: { research: 45 }, desc: '+40% HP.', mod: { hpMul: 1.4 } },
  ],
};

export function upgradesFor(unitKey) {
  return UNIT_UPGRADES[unitKey] || [];
}

export function ownsUpgrade(state, unitKey, id) {
  return state.unitUpgrades[unitKey] && state.unitUpgrades[unitKey].has(id);
}

export function getMod(state, unitKey) {
  return state.unitMods[unitKey];
}

// Purchase an upgrade: validate cost + not owned, spend, record, and merge its modifier.
export function purchaseUpgrade(state, unitKey, id) {
  const list = UNIT_UPGRADES[unitKey];
  if (!list) return false;
  const up = list.find((u) => u.id === id);
  if (!up) return false;
  if (ownsUpgrade(state, unitKey, id)) return false;
  if (!state.canAfford(up.cost)) return false;
  state.spend(up.cost);
  if (!state.unitUpgrades[unitKey]) state.unitUpgrades[unitKey] = new Set();
  state.unitUpgrades[unitKey].add(id);
  applyMod(state, unitKey, up.mod);
  state.bus.emit(EV.NOTIFY, { text: `${unitKey} upgraded: ${up.name}`, kind: 'good' });
  return true;
}

function applyMod(state, unitKey, mod) {
  const m = state.unitMods[unitKey] || { dmgMul: 1, hpMul: 1, rangeAdd: 0, shieldAdd: 0, loadout: 0, splashAdd: 0, speedMul: 1 };
  if (mod.dmgMul) m.dmgMul *= mod.dmgMul;
  if (mod.hpMul) m.hpMul *= mod.hpMul;
  if (mod.rangeAdd) m.rangeAdd += mod.rangeAdd;
  if (mod.shieldAdd) m.shieldAdd = Math.max(m.shieldAdd, mod.shieldAdd);
  if (mod.loadout) m.loadout = mod.loadout;
  if (mod.splashAdd) m.splashAdd += mod.splashAdd;
  if (mod.speedMul) m.speedMul *= mod.speedMul;
  state.unitMods[unitKey] = m;
}

// Recompute all mods from the owned-upgrade set (idempotent — call after load).
export function recomputeMods(state) {
  state.unitMods = Object.create(null);
  for (const unitKey in state.unitUpgrades) {
    for (const id of state.unitUpgrades[unitKey]) {
      const up = (UNIT_UPGRADES[unitKey] || []).find((u) => u.id === id);
      if (up) applyMod(state, unitKey, up.mod);
    }
  }
}
