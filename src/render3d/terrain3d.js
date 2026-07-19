// 3D terrain: one flat-shaded per-tile mesh (each tile has its own 4 verts so colors stay crisp)
// with slight per-terrain height, plus instanced ore "crystals" that can be hidden as patches
// deplete. World tile (x,y) maps to 3D (x, height, y): ground is the XZ plane, up is +Y.
import * as THREE from 'three';
import { TERRAIN, ORE, ORE_INFO, THEME } from '../core/config.js';

const TERRAIN_COL = {
  [TERRAIN.PLAINS]: 0x1b2634,
  [TERRAIN.ROCK]: 0x353b45,
  [TERRAIN.WATER]: 0x0e2a3e,
  [TERRAIN.ASH]: 0x241a1a,
  [TERRAIN.RIFT]: 0x2a1030,
};
const TERRAIN_H = {
  [TERRAIN.PLAINS]: 0, [TERRAIN.ROCK]: 0.55, [TERRAIN.WATER]: -0.35, [TERRAIN.ASH]: 0.02, [TERRAIN.RIFT]: 0.1,
};

// Deterministic per-tile jitter (no Math.random so it's stable).
function jit(x, y) { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); }

export function buildTerrain(world) {
  const W = world.w, H = world.h;
  const positions = [], colors = [], indices = [];
  const cBase = new THREE.Color(), cBattle = new THREE.Color();
  let vi = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = world.idx(x, y);
      const t = world.terrain[i];
      let h = TERRAIN_H[t] || 0;
      if (t === TERRAIN.ROCK) h += jit(x, y) * 0.5;
      const col = new THREE.Color(TERRAIN_COL[t] != null ? TERRAIN_COL[t] : 0x1b2634);
      // gentle checker + battle-zone warm tint for readability
      const shade = 0.86 + ((x + y) & 1) * 0.10 + jit(x, y) * 0.05;
      col.multiplyScalar(shade);
      if (x >= world.frontierX) col.lerp(new THREE.Color(0x3a1616), 0.22);
      // four corners of the tile
      const x0 = x, x1 = x + 1, z0 = y, z1 = y + 1;
      positions.push(x0, h, z0, x1, h, z0, x1, h, z1, x0, h, z1);
      for (let k = 0; k < 4; k++) colors.push(col.r, col.g, col.b);
      indices.push(vi, vi + 2, vi + 1, vi, vi + 3, vi + 2);
      vi += 4;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.05, flatShading: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

// A glowing frontier wall strip so the base/battle boundary reads at any angle.
export function buildFrontier(world) {
  const H = world.h, fx = world.frontierX;
  const geo = new THREE.BoxGeometry(0.12, 1.2, H);
  const mat = new THREE.MeshBasicMaterial({ color: THEME.frontier, transparent: true, opacity: 0.32 });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(fx, 0.6, H / 2);
  return m;
}

// Instanced ore crystals per ore type. Returns { group, deplete(x,y) } — deplete hides the
// crystal(s) on a tile once its patch is mined out.
export function buildOre(world) {
  const group = new THREE.Group();
  const byType = new Map();     // oreType -> { mesh, count, index:Map(tileIdx->instanceId) }
  const dummy = new THREE.Object3D();
  // count ore tiles per type
  const tiles = new Map();
  for (let y = 0; y < world.h; y++) for (let x = 0; x < world.frontierX; x++) {
    const i = world.idx(x, y); const o = world.ore[i];
    if (o === ORE.NONE) continue;
    if (!tiles.has(o)) tiles.set(o, []);
    tiles.get(o).push({ x, y, i });
  }
  const crystal = new THREE.ConeGeometry(0.28, 0.7, 5);
  for (const [o, list] of tiles) {
    const info = ORE_INFO[o];
    const mat = new THREE.MeshStandardMaterial({ color: info.color, emissive: info.glow, emissiveIntensity: 0.5, roughness: 0.4, metalness: 0.4, flatShading: true });
    const mesh = new THREE.InstancedMesh(crystal, mat, list.length);
    const index = new Map();
    let n = 0;
    for (const t of list) {
      const jx = jit(t.x, t.y), jz = jit(t.y, t.x);
      dummy.position.set(t.x + 0.3 + jx * 0.4, 0.25 + jx * 0.2, t.y + 0.3 + jz * 0.4);
      dummy.rotation.set((jx - 0.5) * 0.5, jx * 6.28, (jz - 0.5) * 0.5);
      dummy.scale.setScalar(0.7 + jz * 0.7);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      index.set(t.i, n);
      n++;
    }
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
    byType.set(o, { mesh, index });
  }
  const hidden = new THREE.Object3D(); hidden.scale.setScalar(0); hidden.updateMatrix();
  function deplete(x, y) {
    const i = world.idx(x, y);
    for (const { mesh, index } of byType.values()) {
      const id = index.get(i);
      if (id != null) { mesh.setMatrixAt(id, hidden.matrix); mesh.instanceMatrix.needsUpdate = true; }
    }
  }
  return { group, deplete };
}
