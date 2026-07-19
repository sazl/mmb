// Player factions. Each reshapes STYLE (starting kit + a passive bonus), not just numbers.
// Expanded by the Armory content pass. The base game ships the Ironclad Union fully playable;
// the other four (Arc Dynamics, Hive Foundry, Cinderguard, Nomad Coalition) gain full rosters
// via military/roster.js (EXTRA_UNITS) — a teammate builds those against the keys below, so the
// FACTION KEYS ('ironclad','arc','hive','cinder','nomad') are a contract and must not change.
//
// Faction shape (see DESIGN.md §8):
//   { key, name, color, blurb, startCredits, startTech:[], bonus:{ desc, ...effects } }
// `bonus` carries passive multipliers the sim reads up.
//   WIRED today:  buildingHp (main.js placeBuilding) · researchMult (tech/research.js)
//                 podSpeed (factory/production.js) · shieldRegenMult (military/combat.js)
//   DATA-ONLY (still need wiring): startUnits, plus the new thematic fields below —
//                 heatMult & incendiaryBonus (Cinderguard), moveSpeedMult & salvageMult (Nomad).
//   See the handoff report for the exact wiring notes.
export const FACTIONS = {
  ironclad: {
    key: 'ironclad', name: 'Ironclad Union', color: '#39c6ff',
    blurb: 'The colonists who refused to abandon the Verge. Robust, armored, kinetic — forgiving units and a shallow production tree make the Union the place to learn the line. Reinforced plate, honest cannons, and a Dreadnought that simply will not fall. They do not out-think the Rift; they outlast it.',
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
    blurb: 'Technocrats who believe the Rift can be understood — and therefore ended. Energy and air: shields on nearly everything, chain-lightning and ramping beams that reach the sky, and a bottomless hunger for Aether and power. Brittle if caught off-guard, devastating once the grid is humming.',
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
    blurb: 'They answer infinity with infinity. Cheap biomechanical swarms pour off the line, incendiary drip melts anything soft, and a War-Factory Hive Lord births fresh bodies mid-battle. The swarm does not mourn — it replaces. Drown the front in numbers and flame.',
    startCredits: 150,
    startTech: [],
    bonus: {
      desc: '-15% unit-pod build time; the swarm never stops coming.',
      podSpeed: 1.15,
      startUnits: ['swarmling', 'ember'],
    },
  },
  cinder: {
    key: 'cinder', name: 'Cinderguard', color: '#ff6a2c',
    blurb: 'The deep-smeltery order that never lets the fires die. Molten-industrial siege: the heaviest armor on the Front, rolling bombards, and incendiary payloads that turn the ground to slag. Where others fear Heat, the Cinderguard feed on it — advancing behind a wall of flame that does not cool and does not stop.',
    startCredits: 155,
    startTech: [],
    bonus: {
      desc: 'Forges built to run molten: +25% structure HP, incendiary burn bites 30% harder, and machines vent 25% less Heat into the Rift’s Threat.',
      buildingHp: 1.25,          // wired — main.js placeBuilding scales maxHp
      incendiaryBonus: 1.3,      // NEEDS WIRING — ×damage on player incendiary / burn (dot)
      heatMult: 0.75,            // NEEDS WIRING — ×this faction's per-machine Heat contribution
      startUnits: ['slagling', 'bombard'],
    },
  },
  nomad: {
    key: 'nomad', name: 'Nomad Coalition', color: '#a884ff',
    blurb: 'Exiles who lost everything to the Rift and now live off its wrecks. Scrappy hover-raiders: fast, shielded, and armed with EMP disruptors that blind the Corruption’s signal. They own no ground and defend none — they strike, strip the dead for salvage, and are gone before the counter-blow lands. The Rift cannot corrupt what it cannot catch.',
    startCredits: 120,
    startTech: [],
    bonus: {
      desc: 'Hit and run: +20% unit move speed, +50% salvage reclaimed from wrecks, and shields that rebuild 35% faster between raids.',
      shieldRegenMult: 1.35,     // wired — military/combat.js shield regen delay
      moveSpeedMult: 1.2,        // NEEDS WIRING — ×player unit move speed
      salvageMult: 1.5,          // NEEDS WIRING — ×credits reclaimed from wrecks / demolition refund
      startUnits: ['skiff', 'jammer'],
    },
  },
};

export function getFaction(key) {
  return FACTIONS[key] || FACTIONS.ironclad;
}
