// The world grid — a single continuous space that is BOTH your factory and the battlefield.
// Data-oriented: parallel typed arrays keyed by tile index for cache-friendly iteration.
// Building instances live in GameState.buildings (a Map); grid.building holds the owning
// building id per tile for O(1) spatial lookup (multi-tile buildings mark every covered tile).
import { WORLD, TERRAIN, ORE } from '../core/config.js';

export class World {
  constructor(w = WORLD.W, h = WORLD.H) {
    this.w = w;
    this.h = h;
    this.frontierX = WORLD.FRONTIER_X;
    const n = w * h;
    this.terrain = new Uint8Array(n).fill(TERRAIN.PLAINS);
    this.ore = new Uint8Array(n).fill(ORE.NONE);
    this.oreAmount = new Float32Array(n); // remaining units in the patch (0 = none)
    this.building = new Int32Array(n).fill(-1); // building id or -1
  }

  idx(x, y) {
    return y * this.w + x;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  // Is this tile in the buildable (base) region? (left of the frontier)
  isBaseRegion(x) {
    return x < this.frontierX;
  }

  // Is this tile in the battle zone? (right of the frontier)
  isBattleZone(x) {
    return x >= this.frontierX;
  }

  terrainAt(x, y) {
    return this.inBounds(x, y) ? this.terrain[this.idx(x, y)] : TERRAIN.ROCK;
  }

  oreAt(x, y) {
    return this.inBounds(x, y) ? this.ore[this.idx(x, y)] : ORE.NONE;
  }

  buildingAt(x, y) {
    return this.inBounds(x, y) ? this.building[this.idx(x, y)] : -1;
  }

  // Can a normal factory building be placed on this single tile?
  isTileBuildable(x, y) {
    if (!this.inBounds(x, y)) return false;
    const i = this.idx(x, y);
    if (this.building[i] !== -1) return false;
    const t = this.terrain[i];
    return t === TERRAIN.PLAINS || t === TERRAIN.ASH;
  }

  // Check a rectangular footprint is placeable. opts.allowBattleZone lets forward
  // structures (turrets, deployment gates) sit right of the frontier.
  canPlace(x, y, w, h, opts = {}) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const tx = x + dx, ty = y + dy;
        if (!this.isTileBuildable(tx, ty)) return false;
        if (!opts.allowBattleZone && this.isBattleZone(tx)) return false;
        if (opts.baseOnly && !this.isBaseRegion(tx)) return false;
        if (opts.needsOre && this.ore[this.idx(tx, ty)] === ORE.NONE) return false;
      }
    }
    return true;
  }

  // Ore under a footprint (first non-empty found) for miner placement.
  oreUnder(x, y, w, h) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const o = this.oreAt(x + dx, y + dy);
        if (o !== ORE.NONE) return o;
      }
    }
    return ORE.NONE;
  }

  setBuildingTiles(x, y, w, h, id) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        if (this.inBounds(x + dx, y + dy)) this.building[this.idx(x + dx, y + dy)] = id;
      }
    }
  }

  clearBuildingTiles(x, y, w, h) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        if (this.inBounds(x + dx, y + dy)) this.building[this.idx(x + dx, y + dy)] = -1;
      }
    }
  }

  serialize() {
    return {
      w: this.w,
      h: this.h,
      frontierX: this.frontierX,
      terrain: Array.from(this.terrain),
      ore: Array.from(this.ore),
      oreAmount: Array.from(this.oreAmount),
      // building array is rebuilt from building instances on load
    };
  }

  static deserialize(data) {
    const world = new World(data.w, data.h);
    world.frontierX = data.frontierX;
    world.terrain = Uint8Array.from(data.terrain);
    world.ore = Uint8Array.from(data.ore);
    world.oreAmount = Float32Array.from(data.oreAmount);
    return world;
  }
}
