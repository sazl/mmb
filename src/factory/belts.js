// Belt transport — the physical supply lines that are ALSO reinforcement routes.
// Continuous transport-line model: each belt tile holds items with a fractional position
// (0..1) along its facing direction, kept apart by SPACING, with backpressure. Items hand off
// to the downstream tile (another belt, a machine input, a deploy gate, a turret's ammo, a
// generator's fuel, or a lab's science) when they reach the tile's end and the target accepts.
//
// Direction: belts PUSH downstream. Machines/miners PUSH their outputs onto adjacent belts
// (see production.js). This file owns belt->belt and belt->consumer handoff only.
import { DIR } from '../core/config.js';
import { getBuilding } from './buildings.js';
import { getItem } from './items.js';
import { getRecipe } from './recipes.js';

export const SPACING = 0.34;          // min gap between item centers along a belt (tiles)
const MACHINE_INPUT_CAP = 8;          // max of any one input item a machine buffers
const GATE_CAP = 20, AMMO_CAP = 20, FUEL_CAP = 12, SCI_CAP = 24;

export class BeltNetwork {
  constructor(state) {
    this.state = state;
    this.belts = [];       // belt building instances, rebuilt when dirty
    this.dirty = true;
  }

  markDirty() { this.dirty = true; }

  rebuild() {
    this.belts.length = 0;
    for (const b of this.state.buildings.values()) {
      const def = getBuilding(b.key);
      if (def && def.isBelt) {
        if (!b.items) b.items = [];
        this.belts.push(b);
      }
    }
    this.dirty = false;
  }

  // Can a belt accept a new item at its back (pos ~0)?
  canAccept(belt) {
    if (!belt.items) belt.items = [];
    if (belt.items.length === 0) return true;
    return belt.items[0].pos >= SPACING; // items sorted ascending by pos; [0] is the back
  }

  // Push an item onto the back of a belt (used by miners / machine outputs).
  pushItem(belt, key) {
    if (!this.canAccept(belt)) return false;
    belt.items.unshift({ key, pos: 0 });
    return true;
  }

  update(dt) {
    if (this.dirty) this.rebuild();
    const w = this.state.world;

    // Phase A: advance items within each belt (front-first so spacing clamps see updates).
    for (const belt of this.belts) {
      const def = getBuilding(belt.key);
      const speed = (def.speed || 2.2) * (this.state.beltSpeedMult || 1);
      const reach = speed * dt;
      const items = belt.items;
      for (let i = items.length - 1; i >= 0; i--) {
        const ceiling = (i === items.length - 1) ? 1.0 : items[i + 1].pos - SPACING;
        const np = items[i].pos + reach;
        items[i].pos = np < ceiling ? np : ceiling;
      }
    }

    // Phase B: hand off the front item of each belt to its downstream tile.
    for (const belt of this.belts) {
      const items = belt.items;
      if (items.length === 0) continue;
      const front = items[items.length - 1];
      if (front.pos < 1.0) continue;
      const d = belt.dir;
      const tx = belt.x + DIR.DX[d], ty = belt.y + DIR.DY[d];
      if (!w.inBounds(tx, ty)) continue;
      const targetId = w.buildingAt(tx, ty);
      if (targetId < 0) continue;
      const target = this.state.buildings.get(targetId);
      if (!target) continue;
      if (this._deliver(target, front.key)) {
        items.pop();
      }
    }
  }

  // Try to deliver `key` into a target building. Returns true if accepted.
  _deliver(target, key) {
    const def = getBuilding(target.key);
    if (!def) return false;

    // belt -> belt
    if (def.isBelt) {
      if (this.canAccept(target)) {
        target.items.unshift({ key, pos: 0 });
        return true;
      }
      return false;
    }

    const item = getItem(key);

    // belt -> deployment gate (pods only)
    if (def.isGate) {
      if (!item || item.category !== 'pod') return false;
      target.pods = target.pods || [];
      if (target.pods.length >= GATE_CAP) return false;
      target.pods.push(key);
      return true;
    }

    // belt -> turret ammo (munitions set the loadout / damage type)
    if (def.isTurret) {
      if (!item || item.category !== 'munition') return false;
      target.ammoCount = target.ammoCount || 0;
      if (target.ammoCount >= AMMO_CAP) return false;
      target.ammoCount++;
      target.loadout = item.damageType || 'kinetic'; // last munition fed sets damage type
      return true;
    }

    // belt -> generator fuel
    if (def.isGenerator && def.fuel) {
      if (key !== def.fuel) return false;
      target.fuel = target.fuel || 0;
      if (target.fuel >= FUEL_CAP) return false;
      target.fuel++;
      return true;
    }

    // belt -> lab science
    if (def.isLab) {
      if (!item || item.category !== 'science') return false;
      target.science = target.science || Object.create(null);
      const have = target.science[key] || 0;
      if (have >= SCI_CAP) return false;
      target.science[key] = have + 1;
      return true;
    }

    // belt -> crafting machine input
    if (def.craft) {
      return this._depositMachine(target, def, key);
    }

    return false;
  }

  _depositMachine(target, def, key) {
    // Accept only items the machine's current recipe needs (backpressure otherwise).
    const rec = target.recipe ? getRecipe(target.recipe) : null;
    if (!rec || !rec.in[key]) return false;
    const cap = Math.max(MACHINE_INPUT_CAP, (rec.in[key] || 1) * 3);
    target.inbuf[key] = target.inbuf[key] || 0;
    if (target.inbuf[key] >= cap) return false;
    target.inbuf[key]++;
    this.state.active.add(target.id); // wake the machine
    return true;
  }
}

// Find belts adjacent to a machine footprint that carry items AWAY from it (output belts).
export function outputBeltsFor(state, b) {
  const w = state.world, out = [];
  for (let dy = -1; dy <= b.h; dy++) {
    for (let dx = -1; dx <= b.w; dx++) {
      const inside = dx >= 0 && dx < b.w && dy >= 0 && dy < b.h;
      if (inside) continue;
      const nx = b.x + dx, ny = b.y + dy;
      if (!w.inBounds(nx, ny)) continue;
      // only orthogonal neighbors
      const orthogonal = (dx >= 0 && dx < b.w) || (dy >= 0 && dy < b.h);
      if (!orthogonal) continue;
      const id = w.buildingAt(nx, ny);
      if (id < 0) continue;
      const belt = state.buildings.get(id);
      if (!belt) continue;
      const def = getBuilding(belt.key);
      if (!def || !def.isBelt) continue;
      // belt's upstream tile is inside the machine => machine feeds this belt
      const ux = belt.x - DIR.DX[belt.dir], uy = belt.y - DIR.DY[belt.dir];
      if (ux >= b.x && ux < b.x + b.w && uy >= b.y && uy < b.y + b.h) out.push(belt);
    }
  }
  return out;
}
