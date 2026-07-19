// Decorative 3D environment props — rock formations, rift spires, scattered debris, ambient
// detail that give the world verticality and atmosphere beyond the flat terrain tiles.
// Returns a THREE.Group added to the world once per game. MUST be deterministic (derive any
// variation from tile coordinates, never Math.random, so runs are reproducible). Kept cheap:
// merge/instance where possible; this is static scenery. Filled by the Environment 3D pass.
import * as THREE from 'three';

export function decorateWorld(world) {
  return new THREE.Group();
}
