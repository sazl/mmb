// Procedural map generation. Produces a deterministic world from a seed:
//  - a clear starting area on the left for the initial base,
//  - scattered finite ore patches (forcing Factorio-style expansion via depletion),
//  - rock/water terrain features,
//  - an ash battlefield right of the frontier and a rift spawn band at the far edge.
import { World } from './grid.js';
import { TERRAIN, ORE, WORLD } from '../core/config.js';
import { RNG } from '../core/rng.js';

// Paint an elliptical blob of a value into a typed array via a setter callback.
function blob(world, cx, cy, rx, ry, rng, setter, density = 1) {
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(world.w - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(world.h - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const d = nx * nx + ny * ny;
      if (d <= 1 && rng.next() < density * (1 - d * 0.55)) {
        setter(x, y, d);
      }
    }
  }
}

export function generateMap(seed = 12345) {
  const rng = new RNG(seed);
  const world = new World(WORLD.W, WORLD.H);
  const { w, h, frontierX } = world;

  // 1. Base terrain: plains in the base region, ash in the battle zone.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = world.idx(x, y);
      if (x >= frontierX) world.terrain[i] = TERRAIN.ASH;
      else world.terrain[i] = TERRAIN.PLAINS;
    }
  }

  // 2. Rift spawn band at the far right edge (enemies emerge here).
  for (let y = 0; y < h; y++) {
    for (let x = w - WORLD.SPAWN_MARGIN - 1; x < w; x++) {
      world.terrain[world.idx(x, y)] = TERRAIN.RIFT;
    }
  }

  // Reserve a clean starting area (no rock/water) around the left-center.
  const startX = 12, startY = Math.floor(h / 2);
  const startClear = (x, y) => Math.hypot(x - startX, y - startY) < 14;

  // 3. Rock clusters scattered through the base region (obstacles / routing puzzle).
  const rockCount = 26;
  for (let k = 0; k < rockCount; k++) {
    const cx = rng.int(6, frontierX - 4);
    const cy = rng.int(3, h - 4);
    if (startClear(cx, cy)) continue;
    blob(world, cx, cy, rng.float(1.5, 4), rng.float(1.5, 3.5), rng, (x, y) => {
      if (!startClear(x, y) && world.terrain[world.idx(x, y)] === TERRAIN.PLAINS)
        world.terrain[world.idx(x, y)] = TERRAIN.ROCK;
    }, 0.85);
  }

  // 4. Water pools (needed for boilers/coolant) — a few in the base region.
  const waterCount = 5;
  for (let k = 0; k < waterCount; k++) {
    const cx = rng.int(10, frontierX - 8);
    const cy = rng.int(4, h - 5);
    if (startClear(cx, cy)) continue;
    blob(world, cx, cy, rng.float(2, 4), rng.float(1.5, 3), rng, (x, y) => {
      if (world.terrain[world.idx(x, y)] === TERRAIN.PLAINS)
        world.terrain[world.idx(x, y)] = TERRAIN.WATER;
    }, 0.9);
  }
  // Guarantee at least one water pool near start for the first boiler.
  blob(world, startX + 6, startY - 8, 3, 2, rng, (x, y) => {
    if (world.terrain[world.idx(x, y)] === TERRAIN.PLAINS)
      world.terrain[world.idx(x, y)] = TERRAIN.WATER;
  }, 1);

  // 5. Ore patches. Amount per tile scales with distance-from-start so nearby patches
  //    are small (forcing early expansion) and distant ones are richer.
  const placeOre = (oreType, count, xMin, xMax, baseAmt) => {
    for (let k = 0; k < count; k++) {
      const cx = rng.int(xMin, xMax);
      const cy = rng.int(4, h - 5);
      const rx = rng.float(2.5, 5);
      const ry = rng.float(2, 4);
      const distFactor = 0.5 + Math.min(1.5, Math.hypot(cx - startX, cy - startY) / 60);
      blob(world, cx, cy, rx, ry, rng, (x, y, d) => {
        const i = world.idx(x, y);
        const t = world.terrain[i];
        if (t !== TERRAIN.PLAINS && t !== TERRAIN.ASH) return;
        if (world.ore[i] !== ORE.NONE) return;
        world.ore[i] = oreType;
        world.oreAmount[i] = Math.floor(baseAmt * distFactor * (1 - d * 0.4));
      }, 0.95);
    }
  };

  // Starter patches close to the base for each core ore.
  const s = startX;
  placeOre(ORE.FERRON, 1, s + 2, s + 6, 3200);
  placeOre(ORE.CUPRUM, 1, s + 2, s + 8, 3000);
  placeOre(ORE.CARBON, 1, s + 4, s + 10, 3400);
  // Wider field.
  placeOre(ORE.FERRON, 7, 20, frontierX - 6, 6000);
  placeOre(ORE.CUPRUM, 6, 20, frontierX - 6, 5500);
  placeOre(ORE.CARBON, 5, 22, frontierX - 6, 6500);
  placeOre(ORE.SILICON, 5, 30, frontierX - 6, 5000);
  // Aether: rare, only near/at the dangerous frontier — risk/reward late resource.
  placeOre(ORE.AETHER, 3, frontierX - 14, frontierX - 2, 4000);

  return { world, rng, seed };
}
