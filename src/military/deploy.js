// Deploy manager — the belt-terminus mechanic. Unit Pods that ride the belts into a Deployment
// Gate hatch into live combat units at THAT GATE'S ROW and advance into the battle zone. Where
// you route pods (which gate) is where your army reinforces.
import { getBuilding } from '../factory/buildings.js';
import { getItem } from '../factory/items.js';
import { UNITS } from './units.js';
import { TEAM } from './combat.js';
import { getMod } from './upgrades.js';
import { EV } from '../core/events.js';

const DEPLOY_INTERVAL = 0.22; // seconds between pods hatching at one gate

export class DeployManager {
  constructor(state) {
    this.state = state;
  }

  update(dt) {
    const s = this.state;
    for (const b of s.buildings.values()) {
      const def = getBuilding(b.key);
      if (!def || !def.isGate) continue;
      if (!b.pods || b.pods.length === 0) continue;
      b._deployCd = (b._deployCd || 0) - dt;
      if (b._deployCd > 0) continue;
      b._deployCd = DEPLOY_INTERVAL;
      const podKey = b.pods.shift();
      const item = getItem(podKey);
      const unitKey = item && item.unit ? item.unit : podKey.replace(/^pod_/, '');
      const u = UNITS[unitKey];
      if (!u) continue;
      // spawn at the battle-zone edge of the gate, at the gate's row
      const sx = b.x + b.w + 0.5;
      const sy = b.y + b.h / 2;
      const n = u.packSize || 1;
      for (let k = 0; k < n; k++) {
        const jitterY = (k - (n - 1) / 2) * 0.7;
        const jitterX = (this.state.rng.next() - 0.5) * 0.6;
        const idx = s.units.spawn(unitKey, TEAM.PLAYER, sx + jitterX, sy + jitterY);
        if (idx >= 0) {
          // apply any unlocked per-unit upgrades and loadout tint
          this._applyUpgrades(idx, unitKey);
        }
      }
      s.bus.emit(EV.NOTIFY, { text: `${u.name} deployed`, kind: 'good', quiet: true });
    }
  }

  _applyUpgrades(idx, unitKey) {
    const s = this.state;
    const mod = getMod(s, unitKey);
    if (!mod) return;
    // hp / shield / loadout are per-instance (SoA); dmg/range/speed/splash are read live in combat.
    if (mod.hpMul && mod.hpMul !== 1) { s.units.hp[idx] *= mod.hpMul; }
    if (mod.shieldAdd) s.units.sh[idx] = Math.max(s.units.sh[idx], mod.shieldAdd);
    if (mod.loadout) s.units.loadout[idx] = mod.loadout;
  }
}
