// Recipe registry. A recipe = { in } -> { out } over `time` seconds (at 1x machine speed),
// crafted by a machine type. Unit-pod recipes are registered by units.js; EXTRA_RECIPES
// (catalog.js) are merged in. `tech` gates a recipe behind a research id (null = available).
import { EXTRA_RECIPES } from './catalog.js';

// machine: smelter | assembler | chemplant | unit_assembler
const BASE_RECIPES = [
  // ---- Smelting ----
  { id: 'smelt_ferron',  machine: 'smelter', time: 1.6, in: { ferron_ore: 1 },  out: { ferron_plate: 1 } },
  { id: 'smelt_cuprum',  machine: 'smelter', time: 1.6, in: { cuprum_ore: 1 },  out: { cuprum_plate: 1 } },
  { id: 'smelt_silicon', machine: 'smelter', time: 2.0, in: { silicon_ore: 1 }, out: { silicon_wafer: 1 } },
  { id: 'make_coke',     machine: 'smelter', time: 1.1, in: { carbon_ore: 1 },  out: { coke: 1 } },
  { id: 'smelt_steel',   machine: 'smelter', time: 4.8, in: { ferron_plate: 4 }, out: { steel_frame: 1 }, tech: 'steel' },

  // ---- Components (assembler) ----
  { id: 'make_wire',    machine: 'assembler', time: 0.5, in: { cuprum_plate: 1 }, out: { cuprum_wire: 2 } },
  { id: 'make_gear',    machine: 'assembler', time: 0.5, in: { ferron_plate: 2 }, out: { gear: 1 } },
  { id: 'make_circuit', machine: 'assembler', time: 0.8, in: { ferron_plate: 1, cuprum_wire: 3 }, out: { circuit: 1 } },
  { id: 'make_plastic', machine: 'chemplant', time: 1.0, in: { coke: 1 }, out: { plastic: 2 }, tech: 'chemistry' },
  { id: 'make_adv_circuit', machine: 'assembler', time: 3.0, in: { circuit: 2, plastic: 2 }, out: { adv_circuit: 1 }, tech: 'chemistry' },
  { id: 'make_processor',   machine: 'assembler', time: 5.0, in: { circuit: 4, adv_circuit: 2, silicon_wafer: 1 }, out: { processor: 1 }, tech: 'processors' },

  // ---- Munitions (the loadout materials) ----
  { id: 'make_kinetic',    machine: 'assembler', time: 1.0, in: { ferron_plate: 1, gear: 1 }, out: { kinetic_round: 2 } },
  { id: 'make_flak',       machine: 'assembler', time: 1.4, in: { steel_frame: 1, circuit: 1 }, out: { flak_shell: 2 }, tech: 'munitions' },
  { id: 'make_incendiary', machine: 'chemplant', time: 1.2, in: { plastic: 2, coke: 1 }, out: { incendiary_gel: 2 }, tech: 'munitions' },

  // ---- Science packs ----
  { id: 'make_sci_auto', machine: 'assembler', time: 3.0, in: { cuprum_plate: 1, gear: 1 }, out: { science_auto: 1 } },
  { id: 'make_sci_logi', machine: 'assembler', time: 4.0, in: { gear: 1, circuit: 1 }, out: { science_logi: 1 }, tech: 'logistics' },
  { id: 'make_sci_mil',  machine: 'assembler', time: 4.0, in: { steel_frame: 1, kinetic_round: 1 }, out: { science_mil: 1 }, tech: 'munitions' },
  { id: 'make_sci_chem', machine: 'assembler', time: 6.0, in: { adv_circuit: 1, plastic: 1 }, out: { science_chem: 1 }, tech: 'chemistry' },
];

export const RECIPES = Object.create(null);

function normalizeRecipe(r) {
  return { time: 1, in: {}, out: {}, tech: null, machine: 'assembler', ...r };
}

export function registerRecipe(r) {
  RECIPES[r.id] = normalizeRecipe(r);
  return RECIPES[r.id];
}

for (const r of BASE_RECIPES) registerRecipe(r);
for (const r of (EXTRA_RECIPES || [])) registerRecipe(r);

export function getRecipe(id) {
  return RECIPES[id];
}

// Recipes a given machine type can run (respecting unlocked tech).
export function recipesForMachine(machine, unlockedTech) {
  const out = [];
  for (const id in RECIPES) {
    const r = RECIPES[id];
    if (r.machine !== machine) continue;
    if (r.tech && unlockedTech && !unlockedTech.has(r.tech)) continue;
    out.push(r);
  }
  return out;
}
