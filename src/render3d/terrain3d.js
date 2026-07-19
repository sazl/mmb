// 3D terrain: one flat-shaded per-tile mesh (each tile keeps its own 4 verts so tile colors stay
// crisp) with per-terrain height + deterministic value-noise relief, plus instanced ore "crystal"
// clusters that hide as patches deplete. World tile (x,y) maps to 3D (x, height, y): ground is the
// XZ plane, up is +Y. Exports (buildTerrain→Mesh, buildFrontier→Mesh, buildOre→{group,deplete})
// and their shapes are consumed by renderer3d.js and MUST stay stable.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TERRAIN, ORE, ORE_INFO, THEME } from '../core/config.js';

// ---- deterministic hashing / value noise (no Math.random, so runs are reproducible) -----------
function hash2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function jit(x, y) { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), e = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v;
}
function fbm(x, y) {
  return vnoise(x, y) * 0.6 + vnoise(x * 2.3 + 4.1, y * 2.3 + 1.7) * 0.3 + vnoise(x * 4.7 + 9.2, y * 4.7 + 6.3) * 0.1;
}

// Per-tile flat-top height. Buildable/walkable ground (PLAINS/ASH) is kept near y≈0 so buildings
// and units — drawn at a fixed height — sit flush; ROCK rises as an obstacle, WATER sinks to a basin.
export function tileHeight(t, x, y) {
  const n = fbm(x * 0.35, y * 0.35);
  switch (t) {
    case TERRAIN.ROCK: return 0.45 + n * 0.9 + jit(x, y) * 0.35;
    case TERRAIN.WATER: return -0.42 + n * 0.06;
    case TERRAIN.ASH: return 0.02 + (n - 0.5) * 0.12;
    case TERRAIN.RIFT: return 0.08 + n * 0.22;
    default: return (n - 0.5) * 0.1; // PLAINS — gentle roll
  }
}

const TCOL = {
  [TERRAIN.PLAINS]: 0x1c2a3a,
  [TERRAIN.ROCK]: 0x3a4150,
  [TERRAIN.WATER]: 0x0f3350,
  [TERRAIN.ASH]: 0x2a1e1c,
  [TERRAIN.RIFT]: 0x24102e,
};
const NB = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const RIFT_BAND = 8; // far-right columns where the spawn substrate glows hottest

function terrAt(world, x, y) {
  if (x < 0 || y < 0 || x >= world.w || y >= world.h) return -1;
  return world.terrain[world.idx(x, y)];
}

// Resolve one tile's flat color into `out` (a THREE.Color). Neighbor-aware for water shorelines.
function tileColor(world, x, y, t, out) {
  const n = fbm(x * 0.5, y * 0.5), n2 = jit(x, y);
  const A = _tmpA, B = _tmpB;
  out.set(TCOL[t] != null ? TCOL[t] : 0x1c2a3a);
  out.multiplyScalar(0.82 + ((x + y) & 1) * 0.06 + n * 0.16);

  if (t === TERRAIN.PLAINS) {
    out.lerp(A.set(0x243a3a), n * 0.25);
    out.lerp(B.set(0x2a2f3e), n2 * 0.15);
  } else if (t === TERRAIN.ROCK) {
    out.lerp(A.set(0x4b515c), n * 0.4);     // lit faces
    out.lerp(B.set(0x4a3a2e), n2 * 0.22);   // warm mineral streaks
  } else if (t === TERRAIN.WATER) {
    out.set(0x0e3450).multiplyScalar(0.9 + n * 0.25);
    out.lerp(A.set(0x1f6a8a), n * 0.35);    // teal sheen
    let shore = false;
    for (const [dx, dy] of NB) { const tt = terrAt(world, x + dx, y + dy); if (tt !== -1 && tt !== TERRAIN.WATER) { shore = true; break; } }
    if (shore) out.lerp(B.set(0x86cfe0), 0.3); // pale shallow/foam rim
  } else if (t === TERRAIN.ASH) {
    out.set(0x2a1e1c).multiplyScalar(0.85 + n * 0.3);
    out.lerp(A.set(0x3a2420), n * 0.4);
    if (n2 > 0.93) out.lerp(B.set(0xff6a2a), 0.5); // scattered embers
  } else if (t === TERRAIN.RIFT) {
    out.set(0x24102e);
    out.lerp(A.set(0xb0209a), n * n * 0.6);  // magenta veins
    out.lerp(B.set(0x6a1cff), n2 * 0.25);
  }

  // battle-zone scorch (readability: buildable base vs battlefront)
  if (x >= world.frontierX && t !== TERRAIN.RIFT && t !== TERRAIN.WATER) {
    const k = Math.min(1, (x - world.frontierX) / Math.max(1, world.w - world.frontierX));
    out.lerp(A.set(0x3a1614), 0.12 + k * 0.18);
  }
  // ominous rift spawn band along the far-right edge — brighten toward a hot magenta glow
  const bandStart = world.w - RIFT_BAND;
  if (x >= bandStart) {
    const k = (x - bandStart) / RIFT_BAND;
    out.lerp(A.set(0xff2ec8), 0.14 + k * 0.5);
    out.multiplyScalar(1 + k * 0.6);
  }
  return out;
}
const _tmpA = new THREE.Color(), _tmpB = new THREE.Color();

export function buildTerrain(world) {
  const W = world.w, H = world.h;
  const positions = [], colors = [], indices = [];
  const col = new THREE.Color();
  let vi = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = world.terrain[world.idx(x, y)];
      // sample the four corner heights from the field so neighbouring tiles meet seamlessly
      const h00 = tileHeight(t, x, y), h10 = tileHeight(t, x + 1, y);
      const h11 = tileHeight(t, x + 1, y + 1), h01 = tileHeight(t, x, y + 1);
      tileColor(world, x, y, t, col);
      const x0 = x, x1 = x + 1, z0 = y, z1 = y + 1;
      positions.push(x0, h00, z0, x1, h10, z0, x1, h11, z1, x0, h01, z1);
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

// A glowing frontier rail + evenly spaced posts (merged into ONE Mesh) so the base/battle boundary
// reads at any angle.
export function buildFrontier(world) {
  const H = world.h, fx = world.frontierX;
  const geos = [];
  const rail = new THREE.BoxGeometry(0.12, 1.0, H); rail.translate(fx, 0.5, H / 2); geos.push(rail);
  for (let z = 0; z <= H; z += 6) {
    const post = new THREE.BoxGeometry(0.3, 1.8, 0.3); post.translate(fx, 0.9, z); geos.push(post);
  }
  const geo = mergeGeometries(geos, false) || rail;
  const mat = new THREE.MeshBasicMaterial({
    color: THEME.frontier, transparent: true, opacity: 0.34,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(0, 0, 0);
  return m;
}

// One low-poly "crystal cluster" reused (instanced) per ore type.
function crystalCluster() {
  const geos = [];
  const main = new THREE.ConeGeometry(0.26, 0.82, 5); main.translate(0, 0.41, 0); geos.push(main);
  const s1 = new THREE.ConeGeometry(0.14, 0.46, 5); s1.rotateZ(0.4); s1.translate(0.22, 0.2, 0.05); geos.push(s1);
  const s2 = new THREE.ConeGeometry(0.12, 0.4, 5); s2.rotateZ(-0.5); s2.translate(-0.2, 0.18, -0.08); geos.push(s2);
  return mergeGeometries(geos, false) || main;
}

// Instanced ore crystals per ore type. Returns { group, deplete(x,y) } — deplete hides the
// crystal(s) on a tile once its patch is mined out.
export function buildOre(world) {
  const group = new THREE.Group();
  const byType = new Map();     // oreType -> { mesh, index:Map(tileIdx->instanceId) }
  const dummy = new THREE.Object3D();
  const tiles = new Map();
  for (let y = 0; y < world.h; y++) for (let x = 0; x < world.frontierX; x++) {
    const i = world.idx(x, y); const o = world.ore[i];
    if (o === ORE.NONE) continue;
    if (!tiles.has(o)) tiles.set(o, []);
    tiles.get(o).push({ x, y, i });
  }
  const cluster = crystalCluster();
  for (const [o, list] of tiles) {
    const info = ORE_INFO[o];
    const mat = new THREE.MeshStandardMaterial({
      color: info.color, emissive: info.glow,
      emissiveIntensity: o === ORE.AETHER ? 0.85 : 0.55,
      roughness: 0.35, metalness: 0.5, flatShading: true,
    });
    const mesh = new THREE.InstancedMesh(cluster, mat, list.length);
    const index = new Map();
    let n = 0;
    for (const t of list) {
      const jx = jit(t.x, t.y), jz = jit(t.y, t.x);
      const gh = tileHeight(world.terrain[t.i], t.x, t.y);
      dummy.position.set(t.x + 0.32 + jx * 0.36, gh, t.y + 0.32 + jz * 0.36);
      dummy.rotation.set((jx - 0.5) * 0.35, jx * 6.28, (jz - 0.5) * 0.35);
      dummy.scale.setScalar(0.55 + jz * 0.6);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      index.set(t.i, n);
      n++;
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false;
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
