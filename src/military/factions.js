// Player factions. Each reshapes STYLE (starting kit + a passive bonus), not just numbers.
// Expanded by the Armory content pass. The base game ships the Ironclad Union fully playable;
// Arc Dynamics and Hive Foundry gain full rosters via military/roster.js (EXTRA_UNITS).
//
// Faction shape (see DESIGN.md §8):
//   { key, name, color, blurb, startCredits, startTech:[], bonus:{ desc, ...effects } }
// `bonus` carries passive multipliers the sim wires up. Fields beyond `desc` (buildingHp,
// researchMult, podSpeed, startUnits, ...) are data-only until the spine reads them — see the
// handoff report for which fields still need wiring.
export const FACTIONS = {
  ironclad: {
    key: 'ironclad', name: 'Ironclad Union', color: '#39c6ff',
    blurb: 'Robust, armored, kinetic. Forgiving units and a shallow production tree make the Union the place to learn the line — reinforced plate, honest cannons, and a Dreadnought that just will not fall.',
    startCredits: 140,
    startTech: [],
    bonus: {
      desc: '+15% structure HP on every building; your factory shrugs off breakthroughs.',
      buildingHp: 1.15,
      startUnits: ['crawler', 'arclight'],
    },
  },
  arc: {
    key: 'arc', name: 'Arc Dynamics', color: '#8affc1',
    blurb: 'Energy and air. Shields on nearly everything, chain-lightning and ramping beams that reach the sky, and a hunger for Aether and power. Brittle if caught off-guard, devastating once the grid is humming.',
    startCredits: 130,
    startTech: [],
    bonus: {
      desc: '+20% research generation and shields rebuild 50% faster between engagements.',
      researchMult: 1.2,
      shieldRegenMult: 1.5,
      startUnits: ['voltling', 'tesla'],
    },
  },
  hive: {
    key: 'hive', name: 'Hive Foundry', color: '#ffd166',
    blurb: 'Mass and fire. Cheap biomechanical swarms pour off the line, incendiary drip melts anything soft, and a War-Factory Hive Lord births more bodies mid-battle. Drown the front in numbers and flame.',
    startCredits: 150,
    startTech: [],
    bonus: {
      desc: '-15% unit-pod build time; the swarm never stops coming.',
      podSpeed: 1.15,
      startUnits: ['swarmling', 'ember'],
    },
  },
};

export function getFaction(key) {
  return FACTIONS[key] || FACTIONS.ironclad;
}
