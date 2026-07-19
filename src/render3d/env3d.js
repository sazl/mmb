// Decorative 3D environment props — clustered rock formations, jagged glowing rift spires, scorched
// battlefield wreckage, and distant silhouette megastructures that give the world verticality and
// atmosphere beyond the flat terrain tiles. Returns a THREE.Group added to the world once per game.
// DETERMINISTIC: all variation derives from tile coordinates via hashes (never Math.random) so runs
// are reproducible. Cheap + static: props are MERGED into a handful of meshes (a few draw calls).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TERRAIN } from '../core/config.js';
import { tileHeight } from './terrain3d.js';

// Decorrelated deterministic hashes in [0,1). `s` seeds an independent stream per feature.
function h(x, y, s = 0) {
  const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

const RIFT_BAND = 10;   // far-right columns hosting rift spires
const CAP_ROCK = 1600, CAP_SPIRE = 600, CAP_DEBRIS = 800;

function addMerged(group, geos, mat) {
  if (!geos.length) return;
  // Normalize to non-indexed so arrays that mix indexed (Box/Torus/Cone) and non-indexed
  // (Icosahedron) primitives always merge into one compatible buffer.
  const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(flat, false);
  if (merged) group.add(new THREE.Mesh(merged, mat));
}

export function decorateWorld(world) {
  const group = new THREE.Group();
  try {
    const W = world.w, H = world.h, fx = world.frontierX;
    const rockGeos = [];       // dark boulders (rock formations + rift crystal bases)
    const spireGlowGeos = [];  // emissive rift crystals
    const debrisGeos = [];     // scorched wreckage
    const emberGeos = [];      // glowing embers on the ash
    const silhouetteGeos = []; // distant megastructures
    let nRock = 0, nSpire = 0, nDebris = 0;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const t = world.terrain[world.idx(x, y)];
        const inBand = x >= W - RIFT_BAND;

        // --- clustered rock formations on ROCK tiles -------------------------------------
        if (t === TERRAIN.ROCK && nRock < CAP_ROCK && h(x, y, 1) < 0.55) {
          const gh = tileHeight(TERRAIN.ROCK, x, y);
          const nb = 2 + Math.floor(h(x, y, 2) * 3);
          for (let b = 0; b < nb && nRock < CAP_ROCK; b++) {
            const bx = x + 0.5 + (h(x, y, 3 + b) - 0.5) * 0.8;
            const bz = y + 0.5 + (h(x, y, 8 + b) - 0.5) * 0.8;
            const r = 0.28 + h(x, y, 13 + b) * 0.55;
            const g = new THREE.IcosahedronGeometry(r, 0);
            g.scale(1, 0.65 + h(x, y, 18 + b) * 0.7, 1);
            g.rotateY(h(x, y, 23 + b) * 6.283);
            g.translate(bx, gh + r * 0.35, bz);
            rockGeos.push(g); nRock++;
          }
        }

        // --- jagged glowing rift spires in the far-right band ----------------------------
        if ((t === TERRAIN.RIFT || inBand) && nSpire < CAP_SPIRE && h(x, y, 31) > 0.8) {
          const gh = tileHeight(t, x, y);
          const hgt = 1.3 + h(x, y, 32) * 2.6;
          const r = 0.2 + h(x, y, 33) * 0.24;
          const tilt = (h(x, y, 34) - 0.5) * 0.5;
          const px = x + 0.5 + (h(x, y, 35) - 0.5) * 0.5;
          const pz = y + 0.5 + (h(x, y, 36) - 0.5) * 0.5;
          const crystal = new THREE.ConeGeometry(r, hgt, 5);
          crystal.rotateZ(tilt); crystal.translate(px, gh + hgt / 2, pz);
          spireGlowGeos.push(crystal);
          if (h(x, y, 37) > 0.45) {
            const shard = new THREE.ConeGeometry(r * 0.5, hgt * 0.55, 5);
            shard.rotateZ(tilt + 0.5); shard.translate(px + 0.3, gh + hgt * 0.28, pz + 0.12);
            spireGlowGeos.push(shard);
          }
          const base = new THREE.IcosahedronGeometry(r * 1.7, 0);
          base.scale(1, 0.55, 1); base.translate(px, gh, pz);
          rockGeos.push(base);
          nSpire++;
        }

        // --- scattered wreckage / debris on the ash battlefield --------------------------
        if (t === TERRAIN.ASH && x >= fx && nDebris < CAP_DEBRIS && h(x, y, 41) > 0.93) {
          const gh = tileHeight(TERRAIN.ASH, x, y);
          const px = x + 0.5 + (h(x, y, 42) - 0.5) * 0.6;
          const pz = y + 0.5 + (h(x, y, 43) - 0.5) * 0.6;
          if (h(x, y, 44) < 0.55) {
            const hull = new THREE.BoxGeometry(0.55 + h(x, y, 45) * 0.5, 0.3, 0.5);
            hull.rotateY(h(x, y, 46) * 6.283); hull.rotateZ((h(x, y, 47) - 0.5) * 0.6);
            hull.translate(px, gh + 0.14, pz); debrisGeos.push(hull);
            const plate = new THREE.BoxGeometry(0.5, 0.06, 0.42);
            plate.rotateZ((h(x, y, 48) - 0.5) * 1.3); plate.rotateY(h(x, y, 49) * 6.283);
            plate.translate(px + 0.28, gh + 0.22, pz - 0.2); debrisGeos.push(plate);
          } else {
            const ring = new THREE.TorusGeometry(0.4, 0.08, 4, 8);
            ring.rotateX(Math.PI / 2); ring.translate(px, gh + 0.05, pz); debrisGeos.push(ring);
            const rub = new THREE.IcosahedronGeometry(0.17, 0);
            rub.translate(px + 0.14, gh + 0.1, pz); debrisGeos.push(rub);
          }
          if (h(x, y, 50) > 0.6) {
            const em = new THREE.BoxGeometry(0.12, 0.05, 0.12);
            em.translate(px, gh + 0.04, pz + 0.12); emberGeos.push(em);
          }
          nDebris++;
        }
      }
    }

    // --- distant silhouette megastructures ringing the map (fog gives them depth) --------
    for (let k = 0; k < 16; k++) {
      let px, pz;
      const a = h(k, 0, 61), b = h(k, 0, 62);
      if (k % 3 === 0) { px = W + 1 + a * 7; pz = b * H; }       // beyond the rift, right
      else if (k % 3 === 1) { px = a * W; pz = -4 - b * 7; }      // top margin
      else { px = a * W; pz = H + 4 + b * 7; }                    // bottom margin
      const wth = 1.6 + h(k, 0, 63) * 3.2, hgt = 4 + h(k, 0, 64) * 11, dep = 1.6 + h(k, 0, 65) * 3.2;
      const tower = new THREE.BoxGeometry(wth, hgt, dep);
      tower.rotateY(h(k, 0, 66) * 6.283); tower.translate(px, hgt / 2 - 1, pz);
      silhouetteGeos.push(tower);
      const cap = new THREE.BoxGeometry(wth * 0.6, hgt * 0.55, dep * 0.6);
      cap.translate(px + (h(k, 0, 67) - 0.5) * wth, hgt * 0.35, pz + (h(k, 0, 68) - 0.5) * dep);
      silhouetteGeos.push(cap);
    }

    addMerged(group, rockGeos, new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.96, metalness: 0.05, flatShading: true }));
    addMerged(group, spireGlowGeos, new THREE.MeshBasicMaterial({ color: 0xff3ad0 }));
    addMerged(group, debrisGeos, new THREE.MeshStandardMaterial({ color: 0x24201f, roughness: 0.9, metalness: 0.35, flatShading: true }));
    addMerged(group, emberGeos, new THREE.MeshBasicMaterial({ color: 0xff6a2a }));
    addMerged(group, silhouetteGeos, new THREE.MeshStandardMaterial({ color: 0x0e131c, roughness: 1, metalness: 0.0, flatShading: true }));
  } catch (e) {
    console.error('[env3d] decorateWorld', e);
  }
  return group;
}
