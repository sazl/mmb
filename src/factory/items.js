// Item registry: every good the factory moves — raw ore, materials, components, munitions,
// unit pods, and science packs. Items carry a small procedural icon (`draw`).
// Additive: EXTRA_ITEMS (from catalog.js, agent-owned) and unit pods (registered by units.js)
// merge into the registry, so content can grow without editing this file's core list.
import { EXTRA_ITEMS } from './catalog.js';

// category: material | component | munition | pod | science | fluid | raw
const BASE_ITEMS = [
  // ---- Raw ores ----
  { key: 'ferron_ore',  name: 'Ferron Ore',  category: 'raw', color: '#8a9bb0', tier: 0 },
  { key: 'cuprum_ore',  name: 'Cuprum Ore',  category: 'raw', color: '#c8794a', tier: 0 },
  { key: 'carbon_ore',  name: 'Carbon',      category: 'raw', color: '#3a4049', tier: 0 },
  { key: 'silicon_ore', name: 'Silicon Ore', category: 'raw', color: '#b9a86a', tier: 0 },
  { key: 'aether_ore',  name: 'Aether Ore',  category: 'raw', color: '#7d5cff', tier: 0 },

  // ---- Materials (smelted) ----
  { key: 'ferron_plate',  name: 'Ferron Plate',  category: 'material', color: '#acbdd2', tier: 1 },
  { key: 'cuprum_plate',  name: 'Cuprum Plate',  category: 'material', color: '#e0925c', tier: 1 },
  { key: 'silicon_wafer', name: 'Silicon Wafer', category: 'material', color: '#d8c982', tier: 1 },
  { key: 'coke',          name: 'Coke Fuel',     category: 'material', color: '#20242a', tier: 1 },
  { key: 'steel_frame',   name: 'Steel Frame',   category: 'material', color: '#7f8b9c', tier: 2 },

  // ---- Components ----
  { key: 'cuprum_wire', name: 'Cuprum Wire',      category: 'component', color: '#f2a978', tier: 1 },
  { key: 'gear',        name: 'Gear',             category: 'component', color: '#9aa7b8', tier: 1 },
  { key: 'plastic',     name: 'Plastic',          category: 'component', color: '#dfe6ee', tier: 2 },
  { key: 'circuit',     name: 'Circuit',          category: 'component', color: '#5ad17a', tier: 2 },
  { key: 'adv_circuit', name: 'Advanced Circuit', category: 'component', color: '#e06060', tier: 3 },
  { key: 'processor',   name: 'Processor',        category: 'component', color: '#5aa0ff', tier: 4 },

  // ---- Munitions (loadout materials for ammo-typed counters) ----
  { key: 'kinetic_round',  name: 'Kinetic Rounds',  category: 'munition', color: '#c9d4e0', tier: 2, damageType: 'kinetic' },
  { key: 'flak_shell',     name: 'Flak Shells',     category: 'munition', color: '#ffd166', tier: 2, damageType: 'flak' },
  { key: 'incendiary_gel', name: 'Incendiary Gel',  category: 'munition', color: '#ff7a3c', tier: 2, damageType: 'incendiary' },

  // ---- Science packs ----
  { key: 'science_auto', name: 'Automation Data', category: 'science', color: '#ff5a4d', tier: 1 },
  { key: 'science_logi', name: 'Logistics Data',  category: 'science', color: '#5ad17a', tier: 2 },
  { key: 'science_mil',  name: 'Warfare Data',    category: 'science', color: '#c9d4e0', tier: 2 },
  { key: 'science_chem', name: 'Chemical Data',   category: 'science', color: '#5aa0ff', tier: 3 },
];

export const ITEMS = Object.create(null);

function normalizeItem(d) {
  return { tier: 0, category: 'material', color: '#c9d4e0', ...d };
}

export function registerItem(def) {
  ITEMS[def.key] = normalizeItem(def);
  return ITEMS[def.key];
}

for (const d of BASE_ITEMS) registerItem(d);
for (const d of (EXTRA_ITEMS || [])) registerItem(d);

export function getItem(key) {
  return ITEMS[key];
}

export function itemColor(key) {
  const it = ITEMS[key];
  return it ? it.color : '#c9d4e0';
}

// All munition item keys (for loadout UI / feeding logic).
export const MUNITIONS = ['kinetic_round', 'flak_shell', 'incendiary_gel'];
