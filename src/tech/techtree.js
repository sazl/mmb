// Tech tree (a dependency DAG). Unlocking a tech adds its id to state.tech.unlocked, which
// ungates buildings/recipes/units that reference it, and applies army-wide `effects`.
// Costs are in research points (produced by Labs). Extendable by the Industry content pass.

export const TECHS = {
  start: {
    id: 'start', name: 'Field HQ', tier: 0, cost: {}, requires: [],
    desc: 'Your starting doctrine. Miners, belts, smelters, assemblers, foundries and gates.',
    effects: [],
  },
  steel: {
    id: 'steel', name: 'Steelworks', tier: 1, cost: { research: 30 }, requires: ['start'],
    desc: 'Smelt Steel Frames — the backbone of heavier units and munitions.',
    effects: [],
  },
  logistics: {
    id: 'logistics', name: 'Logistics I', tier: 1, cost: { research: 45 }, requires: ['start'],
    desc: 'Faster belts (×1.5) and Logistics science. Your supply lines move quicker.',
    effects: [{ type: 'beltSpeed', v: 1.5 }],
  },
  income: {
    id: 'income', name: 'War Economy', tier: 1, cost: { research: 55 }, requires: ['start'],
    desc: '+30% credits from every wave cleared and every kill bounty.',
    effects: [{ type: 'income', v: 1.3 }],
  },
  munitions: {
    id: 'munitions', name: 'Munitions', tier: 2, cost: { research: 75 }, requires: ['steel'],
    desc: 'Flak & Incendiary shells, turret loadouts, Stormcaller artillery, Warfare science.',
    effects: [],
  },
  chemistry: {
    id: 'chemistry', name: 'Chemistry', tier: 2, cost: { research: 105 }, requires: ['steel'],
    desc: 'Chem Plants, Plastics and Advanced Circuits — the mid-game economy.',
    effects: [],
  },
  overclock: {
    id: 'overclock', name: 'Overclocking', tier: 2, cost: { research: 90 }, requires: ['logistics'],
    desc: '+25% crafting speed across all machines.',
    effects: [{ type: 'machineSpeed', v: 1.25 }],
  },
  ballistics: {
    id: 'ballistics', name: 'Ballistics', tier: 3, cost: { research: 120 }, requires: ['munitions'],
    desc: '+20% damage for all your units and turrets.',
    effects: [{ type: 'playerDamage', v: 1.2 }],
  },
  plating: {
    id: 'plating', name: 'Composite Plating', tier: 3, cost: { research: 120 }, requires: ['munitions'],
    desc: '+2 armor on all your units — softens rapid-fire chip damage.',
    effects: [{ type: 'playerArmor', v: 2 }],
  },
  processors: {
    id: 'processors', name: 'Processors', tier: 3, cost: { research: 175 }, requires: ['chemistry'],
    desc: 'Fabricate Processors and field the Melting Point giant.',
    effects: [],
  },
  logistics2: {
    id: 'logistics2', name: 'Logistics II', tier: 3, cost: { research: 150 }, requires: ['logistics'],
    desc: 'Turbo belts (×2.2). Push the whole army faster to any front.',
    effects: [{ type: 'beltSpeed', v: 2.2 }],
  },
  fusion: {
    id: 'fusion', name: 'Fusion Grid', tier: 4, cost: { research: 220 }, requires: ['processors', 'overclock'],
    desc: 'Mastery of the line. +15% damage, +15% crafting speed.',
    effects: [{ type: 'playerDamage', v: 1.15 }, { type: 'machineSpeed', v: 1.15 }],
  },

  // ===== Industry content pass: extended DAG =====================================
  // Tier 1 — early automation branches
  prospecting: {
    id: 'prospecting', name: 'Deep-Core Drilling', tier: 1, cost: { research: 35 }, requires: ['start'],
    desc: 'Reinforced drill heads — unlocks the Pneumatic Drill, mining ore over twice as fast.',
    effects: [],
  },

  // Tier 2 — scale-up
  war_bonds: {
    id: 'war_bonds', name: 'War Bonds', tier: 2, cost: { research: 70 }, requires: ['income'],
    desc: '+25% credits on top of War Economy — bankroll a bigger, faster army.',
    effects: [{ type: 'income', v: 1.25 }],
  },
  combustion: {
    id: 'combustion', name: 'Combustion Turbines', tier: 2, cost: { research: 65 }, requires: ['steel'],
    desc: 'Coke-fired Combustion Turbines — big grid power for a growing factory (runs hot).',
    effects: [],
  },
  heavy_machinery: {
    id: 'heavy_machinery', name: 'Heavy Machinery', tier: 2, cost: { research: 110 }, requires: ['prospecting', 'steel'],
    desc: 'Bucket-wheel Terra Excavators that drain whole patches, plus +15% machine speed.',
    effects: [{ type: 'machineSpeed', v: 1.15 }],
  },

  // Tier 3 — mid-game specialisation
  mass_production: {
    id: 'mass_production', name: 'Mass Production', tier: 3, cost: { research: 130 }, requires: ['overclock'],
    desc: 'Assembly Machine II and +30% crafting speed across the whole factory.',
    effects: [{ type: 'machineSpeed', v: 1.3 }],
  },
  mech_assembly: {
    id: 'mech_assembly', name: 'Mech Assembly Lines', tier: 3, cost: { research: 100 }, requires: ['munitions'],
    desc: 'The Mech Foundry — stamps Unit Pods ~1.8× faster to keep the front reinforced.',
    effects: [],
  },
  siege_ordnance: {
    id: 'siege_ordnance', name: 'Siege Ordnance', tier: 3, cost: { research: 115 }, requires: ['munitions'],
    desc: 'Siege Mortars: extreme range, huge-splash shells that flatten packed swarms.',
    effects: [],
  },

  // Tier 4 — advanced / high-tech
  advanced_ballistics: {
    id: 'advanced_ballistics', name: 'Advanced Ballistics', tier: 4, cost: { research: 210 }, requires: ['ballistics'],
    desc: '+25% damage for all your units and turrets — stacks with Ballistics.',
    effects: [{ type: 'playerDamage', v: 1.25 }],
  },
  reactive_armor: {
    id: 'reactive_armor', name: 'Reactive Armour', tier: 4, cost: { research: 170 }, requires: ['plating'],
    desc: '+3 more armour on all your units — shrugs off rapid-fire chip damage.',
    effects: [{ type: 'playerArmor', v: 3 }],
  },
  logistics3: {
    id: 'logistics3', name: 'Logistics III', tier: 4, cost: { research: 200 }, requires: ['logistics2'],
    desc: 'Hyper belts (×3.0) and the wide Staging Gate. Move an army across the map in seconds.',
    effects: [{ type: 'beltSpeed', v: 3.0 }],
  },
  electrification: {
    id: 'electrification', name: 'Electrification', tier: 4, cost: { research: 190 }, requires: ['processors'],
    desc: 'Electric Furnaces — very fast, very clean smelting — and +20% machine speed.',
    effects: [{ type: 'machineSpeed', v: 1.2 }],
  },
  railguns: {
    id: 'railguns', name: 'Railguns', tier: 4, cost: { research: 200 }, requires: ['ballistics', 'processors'],
    desc: 'Railgun Emplacements: extreme-range, armour-shattering single shots. +15% damage.',
    effects: [{ type: 'playerDamage', v: 1.15 }],
  },
  aether_refining: {
    id: 'aether_refining', name: 'Aether Refining', tier: 4, cost: { research: 210 }, requires: ['processors'],
    desc: 'Refine Aether Crystals and fabricate Superconductors — the exotic materials of the endgame.',
    effects: [],
  },

  // Tier 5 — capstones
  aether_reactor: {
    id: 'aether_reactor', name: 'Aether Reactor', tier: 5, cost: { research: 300 }, requires: ['aether_refining', 'fusion'],
    desc: 'The Aether Reactor: colossal, clean, fuel-free power that never raises Threat.',
    effects: [],
  },
  singularity: {
    id: 'singularity', name: 'Singularity Doctrine', tier: 5, cost: { research: 380 }, requires: ['fusion', 'aether_refining', 'logistics3'],
    desc: 'Total industrial mastery — the grand capstone. +20% crafting speed and +20% damage.',
    effects: [{ type: 'machineSpeed', v: 1.2 }, { type: 'playerDamage', v: 1.2 }],
  },
};

export function techList() {
  return Object.values(TECHS);
}

export function getTech(id) {
  return TECHS[id];
}
