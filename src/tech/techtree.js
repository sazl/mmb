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
};

export function techList() {
  return Object.values(TECHS);
}

export function getTech(id) {
  return TECHS[id];
}
