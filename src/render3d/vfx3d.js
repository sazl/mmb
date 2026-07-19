// 3D combat VFX system. Owns its own THREE objects (instanced particle sprites/points, beam
// meshes, muzzle flashes, expanding shockwaves, screen-shake) added to the scene, and updates
// them each frame. Reads the sim's transient lists (state.units.projectiles / .flashes) and
// subscribes to state.bus events (UNIT_KILLED, WAVE_START, CORE_DAMAGED, UNIT_DEPLOYED, ...).
//
// Interface expected by renderer3d/main:
//   new VFX3D(scene, state, camera)
//   update(dt)                      // called each render frame (renderer.fx.update)
//   (optional) shake amount is applied by nudging the camera, or expose getShake()
//
// Performance: pool everything, no per-frame allocation, cap live particles, dispose on reset.
// This is a stub the Combat/VFX 3D pass fills; the renderer already draws basic instanced hit
// flashes so combat is legible without it.
import * as THREE from 'three';

export class VFX3D {
  constructor(scene, state, camera) {
    this.scene = scene;
    this.state = state;
    this.camera = camera;
  }
  update(dt) { /* filled by the VFX pass */ }
  dispose() {}
}
