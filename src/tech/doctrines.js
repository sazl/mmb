// Commander Doctrines — a Mechabellum-style opening strategic choice. After picking a faction the
// player commits to ONE doctrine that shapes the whole run via army-wide multipliers. Effects use
// the same types as tech/research effects (applied idempotently by recomputeEffects), so doctrines
// stack cleanly with tech and faction bonuses. Purely a strategic-choice layer — no new sim code.
export const DOCTRINES = {
  logistician: {
    id: 'logistician', name: 'Logistician', icon: '⇉',
    desc: 'Belts move ×1.6 faster and machines run ×1.15. Rush reinforcements to any front.',
    effects: [{ type: 'beltSpeed', v: 1.6 }, { type: 'machineSpeed', v: 1.15 }],
  },
  warmonger: {
    id: 'warmonger', name: 'Warmonger', icon: '⚔',
    desc: '+30% damage for all units and turrets — but −20% research. Win it on the field.',
    effects: [{ type: 'playerDamage', v: 1.3 }, { type: 'research', v: 0.8 }],
  },
  industrialist: {
    id: 'industrialist', name: 'Industrialist', icon: '⚙',
    desc: '+35% crafting speed and +30% income. Out-produce the Rift.',
    effects: [{ type: 'machineSpeed', v: 1.35 }, { type: 'income', v: 1.3 }],
  },
  vanguard: {
    id: 'vanguard', name: 'Vanguard', icon: '🛡',
    desc: '+3 armor and +12% damage on all units. A resilient, aggressive line.',
    effects: [{ type: 'playerArmor', v: 3 }, { type: 'playerDamage', v: 1.12 }],
  },
  technocrat: {
    id: 'technocrat', name: 'Technocrat', icon: '⚛',
    desc: '+50% research generation and +15% crafting speed. Race up the tech tree.',
    effects: [{ type: 'research', v: 1.5 }, { type: 'machineSpeed', v: 1.15 }],
  },
};

export function getDoctrine(id) { return DOCTRINES[id]; }
export function doctrineList() { return Object.values(DOCTRINES); }
