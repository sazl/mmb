// Player factions. Each reshapes STYLE (starting kit + a passive bonus), not just numbers.
// Expanded by the Armory content pass; the base game ships the Ironclad Union fully playable.
export const FACTIONS = {
  ironclad: {
    key: 'ironclad', name: 'Ironclad Union', color: '#39c6ff',
    blurb: 'Robust, armored, kinetic. Straightforward production and forgiving units — the place to learn the line.',
    startCredits: 140,
    startTech: [],
    bonus: { desc: '+15% structure HP on all buildings.', buildingHp: 1.15 },
  },
  arc: {
    key: 'arc', name: 'Arc Dynamics', color: '#8affc1',
    blurb: 'Energy and air. Shields and ramping beams, hungry for Aether and power. High skill ceiling.',
    startCredits: 130,
    startTech: [],
    bonus: { desc: '+20% research point generation.', researchMult: 1.2 },
  },
  hive: {
    key: 'hive', name: 'Hive Foundry', color: '#ffd166',
    blurb: 'Mass and fire. Cheap swarms and incendiary drip. Overwhelm the front with sheer throughput.',
    startCredits: 150,
    startTech: [],
    bonus: { desc: '-15% unit pod build time.', podSpeed: 1.15 },
  },
};

export function getFaction(key) {
  return FACTIONS[key] || FACTIONS.ironclad;
}
