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

// ---- roster-unit upgrades (Arc / Hive / Cinder / Nomad + the extra Ironclad units) ----------
// The 8 starter Ironclad units above have bespoke trees. Every other unit draws two-to-three
// choices from this canonical archetype library so all 5 factions get a real specialist meta.
// Each archetype is a factory (returns a fresh object) so entries never share a mutable mod.
const A = {
  acid:              () => ({ id: 'acid', name: 'Acid Rounds', cost: { research: 20 }, desc: '+40% damage — dissolves armor and giants.', mod: { dmgMul: 1.4 } }),
  mass_produce:      () => ({ id: 'mass_produce', name: 'Mass Produce', cost: { research: 25 }, desc: '+50% HP so the swarm lasts longer.', mod: { hpMul: 1.5 } }),
  loose_formation:   () => ({ id: 'loose_formation', name: 'Loose Formation', cost: { research: 20 }, desc: '+30% speed — spreads out to dodge splash.', mod: { speedMul: 1.3 } }),
  energy_shield:     () => ({ id: 'energy_shield', name: 'Energy Shield', cost: { research: 25 }, desc: 'Adds a 70-pt shield — absorbs one hit of any size.', mod: { shieldAdd: 70 } }),
  reinforced:        () => ({ id: 'reinforced', name: 'Reinforced Plating', cost: { research: 30 }, desc: '+45% HP.', mod: { hpMul: 1.45 } }),
  energy_absorb:     () => ({ id: 'energy_absorb', name: 'Energy Absorption', cost: { research: 45 }, desc: '+60% HP — a nearly unkillable frontline.', mod: { hpMul: 1.6 } }),
  magnetic:          () => ({ id: 'magnetic', name: 'Magnetic Coils', cost: { research: 35 }, desc: '+35% damage.', mod: { dmgMul: 1.35 } }),
  elite:             () => ({ id: 'elite', name: 'Elite Training', cost: { research: 40 }, desc: '+40% damage.', mod: { dmgMul: 1.4 } }),
  charged_shot:      () => ({ id: 'charged_shot', name: 'Charged Shot', cost: { research: 30 }, desc: '+35% damage and +1 splash radius.', mod: { dmgMul: 1.35, splashAdd: 1 } }),
  range:             () => ({ id: 'range', name: 'Extended Optics', cost: { research: 30 }, desc: '+2.5 range.', mod: { rangeAdd: 2.5 } }),
  he_ammo:           () => ({ id: 'he_ammo', name: 'HE Ammo', cost: { research: 35 }, desc: '+1.1 splash radius to shred packs.', mod: { splashAdd: 1.1 } }),
  anti_air:          () => ({ id: 'anti_air', name: 'Anti-Air Rounds', cost: { research: 25 }, desc: 'Flak loadout — hard-counters air.', mod: { loadout: 2 } }),
  aerial_spec:       () => ({ id: 'aerial_spec', name: 'Aerial Spec', cost: { research: 30 }, desc: 'Flak loadout — devastating vs air.', mod: { loadout: 2 } }),
  ignition:          () => ({ id: 'ignition', name: 'Ignition Rounds', cost: { research: 22 }, desc: 'Hotter incendiary rounds — heavier burn on swarms.', mod: { loadout: 3 } }),
  emp_shot:          () => ({ id: 'emp_shot', name: 'EMP Shot', cost: { research: 35 }, desc: '+30% damage that punishes shielded targets.', mod: { dmgMul: 1.3 } }),
  emp:               () => ({ id: 'emp', name: 'EMP Payload', cost: { research: 35 }, desc: '+30% damage vs shielded targets.', mod: { dmgMul: 1.3 } }),
  lifesteal:         () => ({ id: 'lifesteal', name: 'Lifesteal Coating', cost: { research: 35 }, desc: '+45% HP — sustains through the grind.', mod: { hpMul: 1.45 } }),
  diffusion:         () => ({ id: 'diffusion', name: 'Diffusion Array', cost: { research: 40 }, desc: '+1.5 splash radius on the beam.', mod: { splashAdd: 1.5 } }),
  missile_intercept: () => ({ id: 'missile_intercept', name: 'Missile Intercept', cost: { research: 30 }, desc: 'Adds a 60-pt shield vs incoming fire.', mod: { shieldAdd: 60 } }),
};
// Each unit's advertised upgrade list (from its UnitDef) mapped to the archetype library.
const ROSTER_UPGRADES = {
  // Arc Dynamics
  zephyr: ['energy_shield', 'aerial_spec', 'missile_intercept'], spectre: ['emp_shot', 'elite', 'range'],
  voltling: ['energy_shield', 'loose_formation', 'mass_produce'], arcangel: ['range', 'energy_absorb', 'diffusion'],
  tesla: ['charged_shot', 'energy_shield', 'range'], disruptor: ['emp', 'energy_shield', 'range'],
  aegis: ['energy_shield', 'energy_absorb', 'reinforced'],
  // Cinder Legion
  pyrewing: ['ignition', 'aerial_spec', 'anti_air'], pyroclast: ['ignition', 'he_ammo', 'range'],
  slagling: ['acid', 'loose_formation', 'mass_produce'], caldera: ['ignition', 'reinforced', 'range'],
  magmaback: ['ignition', 'he_ammo', 'range'], crucible: ['ignition', 'range', 'elite'],
  basalt: ['reinforced', 'energy_absorb', 'magnetic'],
  // Hive Foundry
  wasp: ['ignition', 'aerial_spec', 'anti_air'], cinder: ['ignition', 'he_ammo', 'range'],
  swarmling: ['acid', 'loose_formation', 'mass_produce'], hivelord: ['ignition', 'reinforced', 'range'],
  reaver: ['magnetic', 'lifesteal', 'acid'], ember: ['ignition', 'he_ammo', 'range'],
  spore: ['ignition', 'range', 'elite'], roach: ['reinforced', 'energy_absorb', 'magnetic'],
  // Ironclad Union (extra units)
  dreadnought: ['reinforced', 'he_ammo', 'range'], hedgehog: ['anti_air', 'he_ammo', 'range'],
  demolisher: ['he_ammo', 'charged_shot', 'reinforced'], mender: ['reinforced', 'range', 'elite'],
  bulwark: ['reinforced', 'energy_shield', 'magnetic'],
  // Nomad Coalition
  mirage: ['energy_shield', 'aerial_spec', 'missile_intercept'], railkite: ['emp_shot', 'elite', 'range'],
  dustrunner: ['energy_shield', 'loose_formation', 'mass_produce'], overlander: ['range', 'energy_absorb', 'diffusion'],
  scrapjack: ['energy_shield', 'range', 'reinforced'], jammer: ['emp', 'energy_shield', 'range'],
  junkwall: ['reinforced', 'energy_shield', 'magnetic'],
};
for (const key in ROSTER_UPGRADES) {
  if (UNIT_UPGRADES[key]) continue; // never clobber a bespoke tree
  UNIT_UPGRADES[key] = ROSTER_UPGRADES[key].map((id) => (A[id] ? A[id]() : null)).filter(Boolean);
}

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
