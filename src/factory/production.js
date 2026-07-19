// Production system: miners, crafting machines (smelter/assembler/chemplant), unit foundries,
// labs, and generators-as-fuel-consumers. Basic goods flow through a shared stock for smooth
// base-building; UNIT PODS are extruded onto belts and MUST physically reach a Deployment Gate
// (the belt is the army's supply line). Crafting speed is throttled by power satisfaction
// (brownout), and running machines emit Heat that raises enemy Threat.
import { ORE } from '../core/config.js';
import { getBuilding } from './buildings.js';
import { getRecipe } from './recipes.js';
import { outputBeltsFor } from './belts.js';

const ORE_ITEM = {
  [ORE.FERRON]: 'ferron_ore', [ORE.CUPRUM]: 'cuprum_ore', [ORE.CARBON]: 'carbon_ore',
  [ORE.SILICON]: 'silicon_ore', [ORE.AETHER]: 'aether_ore',
};

export class ProductionSystem {
  constructor(state) {
    this.state = state;
  }

  update(dt) {
    const s = this.state;
    const sat = s.power.satisfaction; // 0..1 brownout factor
    let heat = 0;

    for (const b of s.buildings.values()) {
      const def = getBuilding(b.key);
      if (!def) continue;
      b._t = (b._t || 0) + dt; // animation clock

      if (def.mineRate) {
        heat += this._miner(b, def, dt, sat);
      } else if (def.craft) {
        heat += this._machine(b, def, dt, sat);
      } else if (def.isLab) {
        // labs handled by research system, but they still emit heat while working
        if (b._working) heat += def.heat || 0;
      } else if (def.heat && def.isGenerator) {
        // generators emit heat only while actually producing (handled in power.js); skip here
      }
    }

    // Cinder Legion vents less pollution: heatMult (<1) softens the Heat→Threat curve.
    heat *= (s.factionBonus && s.factionBonus.heatMult) || 1;
    s.heat = heat;
    s.heatAccum += heat * dt;
  }

  _miner(b, def, dt, sat) {
    const s = this.state;
    if (!b.oreType) {
      const o = s.world.oreUnder(b.x, b.y, b.w, b.h);
      b.oreType = o;
      b.oreItem = ORE_ITEM[o] || null;
    }
    if (!b.oreItem) return 0;
    // Check remaining ore in the patch under the miner.
    b.progress += dt * def.mineRate * sat * (this.state.machineSpeedMult || 1);
    if (b.progress >= 1) {
      const got = Math.floor(b.progress);
      b.progress -= got;
      const mined = this._depleteOre(b, got);
      if (mined > 0) s.addStock(b.oreItem, mined);
    }
    return sat > 0.02 ? (def.heat || 0) : 0;
  }

  // Remove up to `n` ore from tiles under the miner. Returns amount actually mined.
  _depleteOre(b, n) {
    const w = this.state.world;
    let mined = 0;
    for (let dy = 0; dy < b.h && mined < n; dy++) {
      for (let dx = 0; dx < b.w && mined < n; dx++) {
        const i = w.idx(b.x + dx, b.y + dy);
        if (w.ore[i] === b.oreType && w.oreAmount[i] > 0) {
          const take = Math.min(n - mined, w.oreAmount[i]);
          w.oreAmount[i] -= take;
          mined += take;
          if (w.oreAmount[i] <= 0) { w.ore[i] = ORE.NONE; this.state.bus.emit('ore:depleted', { x: b.x + dx, y: b.y + dy }); }
        }
      }
    }
    if (mined === 0) b.depleted = true;
    return mined;
  }

  _machine(b, def, dt, sat) {
    const s = this.state;
    const rec = b.recipe ? getRecipe(b.recipe) : null;
    if (!rec) { b._working = false; return 0; }

    const isFoundry = def.craft === 'unit_assembler';

    // If not mid-craft, try to start: need inputs, and (for foundry) an output belt with room.
    if (b.progress <= 0) {
      if (!this._hasInputs(b, rec)) { b._working = false; return 0; }
      if (isFoundry && !this._foundryHasOutlet(b)) { b._working = false; return 0; }
      this._consumeInputs(b, rec);
      b.progress = 0.0001;
    }

    b._working = true;
    const podBonus = isFoundry ? (this.state.factionBonus.podSpeed || 1) : 1;
    b.progress += dt * (def.speed || 1) * sat * (this.state.machineSpeedMult || 1) * podBonus;

    if (b.progress >= rec.time) {
      b.progress = 0;
      this._produce(b, def, rec, isFoundry);
    }
    return sat > 0.02 ? (def.heat || 0) : 0;
  }

  _hasInputs(b, rec) {
    const s = this.state;
    for (const k in rec.in) {
      const need = rec.in[k];
      const have = (b.inbuf[k] || 0) + s.stockOf(k);
      if (have < need) return false;
    }
    return true;
  }

  _consumeInputs(b, rec) {
    const s = this.state;
    for (const k in rec.in) {
      let need = rec.in[k];
      const fromBuf = Math.min(need, b.inbuf[k] || 0);
      if (fromBuf > 0) { b.inbuf[k] -= fromBuf; need -= fromBuf; }
      if (need > 0) s.takeStock(k, need);
    }
  }

  _foundryHasOutlet(b) {
    const belts = outputBeltsFor(this.state, b);
    for (const belt of belts) {
      if (this.state.beltNet.canAccept(belt)) return true;
    }
    return false;
  }

  _produce(b, def, rec, isFoundry) {
    const s = this.state;
    s.stats.itemsCrafted++;
    if (isFoundry) {
      // Push each pod output onto an available output belt.
      for (const k in rec.out) {
        let n = rec.out[k];
        while (n-- > 0) {
          const belts = outputBeltsFor(s, b);
          let placed = false;
          for (const belt of belts) {
            if (s.beltNet.pushItem(belt, k)) { placed = true; break; }
          }
          if (placed) s.stats.unitsProduced++;
          // if not placed, pod is lost to backpressure guard (shouldn't happen — we checked outlet)
        }
      }
    } else {
      for (const k in rec.out) s.addStock(k, rec.out[k]);
    }
  }
}
