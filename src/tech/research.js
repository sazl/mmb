// Research system: Labs consume science packs (belt-delivered or from stock) to produce research
// points; the player spends points to unlock techs. Army-wide effects are recomputed from the
// unlocked set (idempotent — safe across save/load).
import { getBuilding } from '../factory/buildings.js';
import { TECHS, getTech } from './techtree.js';
import { EV } from '../core/events.js';

const LAB_RATE = 0.7; // science packs consumed per second per lab
const PACK_POINTS = { science_auto: 4, science_logi: 7, science_mil: 7, science_chem: 14 };

export class ResearchSystem {
  constructor(state) {
    this.state = state;
    recomputeEffects(state);
  }

  update(dt) {
    const s = this.state;
    for (const b of s.buildings.values()) {
      const def = getBuilding(b.key);
      if (!def || !def.isLab) continue;
      b._consume = (b._consume || 0) + LAB_RATE * dt * (s.machineSpeedMult || 1);
      b._working = false;
      while (b._consume >= 1) {
        const packKey = this._nextPack(b);
        if (!packKey) { b._consume = 0; break; }
        b._consume -= 1;
        s.research += (PACK_POINTS[packKey] || 3) * (s.factionBonus.researchMult || 1) * (s.researchMult || 1);
        b._working = true;
      }
    }
  }

  _nextPack(b) {
    // belt-delivered science first, then global stock. Prefer higher-value packs.
    const order = ['science_chem', 'science_mil', 'science_logi', 'science_auto'];
    if (b.science) {
      for (const k of order) if (b.science[k] > 0) { b.science[k]--; return k; }
    }
    for (const k of order) if (this.state.stockOf(k) > 0) { this.state.takeStock(k, 1); return k; }
    return null;
  }

  canResearch(techId) {
    const s = this.state, t = getTech(techId);
    if (!t || s.tech.unlocked.has(techId)) return false;
    for (const req of t.requires) if (!s.tech.unlocked.has(req)) return false;
    return true;
  }

  purchase(techId) {
    const s = this.state, t = getTech(techId);
    if (!this.canResearch(techId)) return false;
    if ((t.cost.research || 0) > s.research) return false;
    s.research -= t.cost.research || 0;
    s.tech.unlocked.add(techId);
    recomputeEffects(s);
    s.bus.emit(EV.TECH_UNLOCKED, { id: techId, name: t.name });
    s.bus.emit(EV.NOTIFY, { text: `Researched: ${t.name}`, kind: 'good' });
    return true;
  }

  available() {
    const out = [];
    for (const id in TECHS) if (this.canResearch(id)) out.push(TECHS[id]);
    return out;
  }
}

// Recompute all army-wide multipliers from the unlocked tech set + chosen doctrine (idempotent).
export function recomputeEffects(s) {
  s.beltSpeedMult = 1;
  s.machineSpeedMult = 1;
  s.incomeMult = 1;
  s.playerDamageMult = 1;
  s.playerArmorBonus = 0;
  s.researchMult = 1;
  const apply = (effects) => {
    for (const eff of (effects || [])) {
      switch (eff.type) {
        case 'beltSpeed': s.beltSpeedMult = Math.max(s.beltSpeedMult, eff.v); break;
        case 'machineSpeed': s.machineSpeedMult *= eff.v; break;
        case 'income': s.incomeMult *= eff.v; break;
        case 'playerDamage': s.playerDamageMult *= eff.v; break;
        case 'playerArmor': s.playerArmorBonus += eff.v; break;
        case 'research': s.researchMult *= eff.v; break;
      }
    }
  };
  if (s.doctrine) apply(s.doctrine.effects);
  for (const id of s.tech.unlocked) { const t = getTech(id); if (t) apply(t.effects); }
}
