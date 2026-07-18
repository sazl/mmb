// Power system: a single shared grid. Generators (fuel-burning) and solar produce; machines
// consume. If supply < demand, `satisfaction` < 1 and ALL machines slow proportionally
// (Factorio's brownout — the scaling gate that makes you keep the lights on). Accumulators
// store surplus and cover short deficits.
import { getBuilding } from './buildings.js';

export class PowerSystem {
  constructor(state) {
    this.state = state;
  }

  update(dt) {
    const s = this.state;
    let consumed = 0, solar = 0, capacity = 0;
    const generators = [];

    for (const b of s.buildings.values()) {
      const def = getBuilding(b.key);
      if (!def) continue;
      if (def.isAccumulator) capacity += def.storeMJ || 0;
      if (def.power < 0 && b.enabled) consumed += -def.power;
      else if (def.power > 0) {
        if (def.isGenerator && def.fuel) generators.push({ b, def });
        else solar += def.power; // fuel-free producer (solar)
      }
    }
    s.power.capacityMJ = capacity;
    if (s.power.storedMJ == null) s.power.storedMJ = 0;
    s.power.storedMJ = Math.min(s.power.storedMJ, capacity);

    // Decide whether generators should run: only if solar can't cover load or the buffer isn't full.
    const needGen = solar < consumed || s.power.storedMJ < capacity - 0.001;
    let genPower = 0;
    for (const { b, def } of generators) {
      if (needGen && this._fuelOk(b, def, dt)) {
        genPower += def.power;
        b._working = true;
      } else {
        b._working = false;
      }
    }

    const produced = solar + genPower;
    s.power.produced = produced;
    s.power.consumed = consumed;

    const net = produced - consumed; // watts
    if (net >= 0) {
      s.power.storedMJ = Math.min(capacity, s.power.storedMJ + (net * dt) / 1e6);
      s.power.satisfaction = 1;
    } else {
      const deficit = -net; // watts
      const availMJ = s.power.storedMJ;
      const neededMJ = (deficit * dt) / 1e6;
      if (availMJ >= neededMJ) {
        s.power.storedMJ -= neededMJ;
        s.power.satisfaction = 1;
      } else {
        // drain what we have, then run at the ratio supply/demand
        const coveredW = produced + (availMJ * 1e6) / dt;
        s.power.storedMJ = 0;
        s.power.satisfaction = consumed > 0 ? Math.max(0, Math.min(1, coveredW / consumed)) : 1;
      }
    }
  }

  // Consume fuel for a running generator; returns true if it has fuel to burn.
  _fuelOk(b, def, dt) {
    if (b._fuelBuffer == null) b._fuelBuffer = 0;
    b._fuelBuffer -= (def.fuelRate || 0.25) * dt;
    if (b._fuelBuffer > 0) return true;
    // need another unit of fuel: belt-delivered first, then stock
    if (b.fuel && b.fuel > 0) { b.fuel--; b._fuelBuffer += 1; return true; }
    if (this.state.takeStock(def.fuel, 1)) { b._fuelBuffer += 1; return true; }
    b._fuelBuffer = 0;
    return false;
  }
}
