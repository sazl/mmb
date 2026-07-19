// Procedural low-poly 3D building models. Builders are `(M, def) => parts` (parts per models.js).
// Author CENTERED at origin, spanning def.w × def.h tiles in X (width) and Z (depth), up in +Y.
// 'team' colors are the player accent. Representative set — the Industry 3D pass fills the rest;
// unlisted keys use a footprint-sized fallback block.
import { registerBuildingModel } from './models.js';

registerBuildingModel('core', (M, def) => {
  const w = def.w * 0.92, d = def.h * 0.92;
  return [
    { geo: M.box(w, 0.5, d).translate(0, 0.25, 0), color: M.C.hull },
    { geo: M.box(w * 0.62, 1.7, d * 0.62).translate(0, 1.1, 0), color: M.C.hullDark },
    { geo: M.box(w * 0.4, 0.3, d * 0.4).translate(0, 2.05, 0), color: M.C.metal },
    { geo: M.cyl(0.12, 0.4, 0.9, 8).translate(0, 2.6, 0), color: M.C.metal },
    { geo: M.sphere(0.36, 12).translate(0, 3.2, 0), color: 'team', glow: true },
    { geo: M.torus(0.7, 0.06, 18).rotateX(Math.PI / 2).translate(0, 3.2, 0), color: 'team', glow: true },
    { geo: M.torus(w * 0.5, 0.05, 20).rotateX(Math.PI / 2).translate(0, 0.55, 0), color: 'team', glow: true },
  ];
});

registerBuildingModel('miner', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    { geo: M.box(w, 0.35, d).translate(0, 0.18, 0), color: M.C.hullDark },
    { geo: M.box(w * 0.55, 0.7, d * 0.55).translate(0, 0.6, 0), color: 0x3a2f24 },
    { geo: M.cone(0.28, 0.7, 6).translate(0, 0.5, 0), color: M.C.metal },
    { geo: M.tube(0.06, 0.5, 6).translate(w * 0.32, 0.9, d * 0.32), color: M.C.tread },
    { geo: M.sphere(0.09, 7).translate(0, 1.0, 0), color: 'team', glow: true },
  ];
});

registerBuildingModel('smelter', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    { geo: M.box(w, 0.7, d).translate(0, 0.35, 0), color: 0x332a2a },
    { geo: M.cyl(0.18, 0.22, 0.5, 8).translate(w * 0.28, 0.9, -d * 0.2), color: M.C.hullDark },
    { geo: M.box(w * 0.5, 0.4, d * 0.5).translate(0, 0.5, 0), color: 0x1a1414 },
    { geo: M.sphere(0.2, 10).translate(0, 0.5, 0), color: 0xff7a3c, glow: true },
  ];
});

registerBuildingModel('chemplant', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    { geo: M.box(w, 0.4, d).translate(0, 0.2, 0), color: 0x22322c },
    { geo: M.cyl(0.24, 0.24, 0.9, 10).translate(-w * 0.22, 0.85, 0), color: M.C.metal },
    { geo: M.cyl(0.24, 0.24, 0.9, 10).translate(w * 0.22, 0.85, 0), color: M.C.metal },
    { geo: M.torus(0.24, 0.05, 12).rotateX(Math.PI / 2).translate(-w * 0.22, 1.3, 0), color: 'team', glow: true },
    { geo: M.torus(0.24, 0.05, 12).rotateX(Math.PI / 2).translate(w * 0.22, 1.3, 0), color: 'team', glow: true },
  ];
});

registerBuildingModel('assembler', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    { geo: M.box(w, 0.6, d).translate(0, 0.3, 0), color: M.C.hull },
    { geo: M.box(w * 0.7, 0.5, d * 0.7).translate(0, 0.7, 0), color: M.C.hullDark },
    { geo: M.torus(0.34, 0.08, 8).rotateX(Math.PI / 2).translate(0, 1.0, 0), color: M.C.metal },
    { geo: M.box(0.14, 0.14, 0.14).translate(0, 1.0, 0), color: 'team', glow: true },
  ];
});

registerBuildingModel('foundry', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    { geo: M.box(w, 0.55, d).translate(0, 0.28, 0), color: 0x2b2536 },
    { geo: M.box(w * 0.66, 0.7, d * 0.66).translate(0, 0.85, 0), color: M.C.hullDark },
    { geo: M.box(w * 0.44, 0.34, d * 0.3).translate(0, 1.0, d * 0.2), color: 'team' },
    { geo: M.box(w * 0.3, 0.1, d * 0.12).translate(0, 1.05, d * 0.36), color: M.C.glass },
    { geo: M.box(0.16, 0.4, 0.16).translate(0, 1.5, 0), color: 'team', glow: true },
  ];
});

registerBuildingModel('deploy_gate', (M, def) => {
  const w = def.w * 0.95, d = def.h * 0.95;
  return [
    { geo: M.box(w, 0.3, d).translate(0, 0.15, 0), color: M.C.hullDark },
    { geo: M.box(0.2, 1.3, d * 0.9).translate(-w * 0.42, 0.75, 0), color: M.C.metal },
    { geo: M.box(0.2, 1.3, d * 0.9).translate(w * 0.42, 0.75, 0), color: M.C.metal },
    { geo: M.box(w, 0.2, d * 0.9).translate(0, 1.45, 0), color: M.C.metal },
    { geo: M.box(w * 0.7, 1.2, 0.06).translate(0, 0.75, 0), color: 0xff9838, glow: true },
  ];
});

registerBuildingModel('lab', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    { geo: M.box(w, 0.4, d).translate(0, 0.2, 0), color: 0x25322f },
    { geo: M.hemi(Math.min(w, d) * 0.5, 12).translate(0, 0.4, 0), color: M.C.glass },
    { geo: M.sphere(0.26, 10).translate(0, 0.55, 0), color: 0x8affc1, glow: true },
    { geo: M.torus(0.4, 0.03, 16).rotateX(Math.PI / 2.4).translate(0, 0.6, 0), color: 0x8affc1, glow: true },
  ];
});

registerBuildingModel('generator', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    { geo: M.box(w, 0.5, d).translate(0, 0.25, 0), color: 0x2f2a22 },
    { geo: M.cyl(0.16, 0.2, 0.8, 8).translate(-w * 0.2, 0.7, -d * 0.15), color: 0x1a1512 },
    { geo: M.box(w * 0.5, 0.3, d * 0.5).translate(w * 0.1, 0.6, d * 0.1), color: M.C.hullDark },
    { geo: M.box(0.16, 0.16, 0.16).translate(w * 0.1, 0.85, d * 0.1), color: 0xffd166, glow: true },
  ];
});

registerBuildingModel('solar', (M, def) => {
  const w = def.w * 0.95, d = def.h * 0.95;
  return [
    { geo: M.box(w, 0.16, d).translate(0, 0.08, 0), color: M.C.hullDark },
    { geo: M.box(w * 0.9, 0.04, d * 0.9).rotateX(-0.35).translate(0, 0.3, 0), color: 0x12406a },
    { geo: M.box(w * 0.9, 0.05, 0.03).rotateX(-0.35).translate(0, 0.32, 0), color: 'team', glow: true },
  ];
});

registerBuildingModel('accumulator', (M, def) => [
  { geo: M.box(def.w * 0.8, 0.7, def.h * 0.8).translate(0, 0.35, 0), color: M.C.hull },
  { geo: M.box(def.w * 0.5, 0.5, def.h * 0.5).translate(0, 0.45, 0), color: 'team', glow: true },
]);

registerBuildingModel('turret', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    { geo: M.cyl(w * 0.42, w * 0.5, 0.3, 10).translate(0, 0.15, 0), color: M.C.hullDark },
    { geo: M.sphere(0.34, 10).translate(0, 0.42, 0), color: M.C.metal },
    { geo: M.tube(0.07, 0.6, 6).rotateX(Math.PI / 2).translate(0, 0.46, 0.4), color: M.C.hull },
    { geo: M.sphere(0.09, 7).translate(0, 0.46, 0.7), color: 'team', glow: true },
  ];
});

registerBuildingModel('wall', (M, def) => [
  { geo: M.box(def.w * 0.98, 0.7, def.h * 0.98).translate(0, 0.35, 0), color: 0x3a4150 },
  { geo: M.box(def.w * 0.6, 0.2, def.h * 0.6).translate(0, 0.75, 0), color: M.C.hullDark },
]);

// belt: consumed by renderer3d._initBelts (instanced). Kept small; arrows glow.
registerBuildingModel('belt', (M) => [
  { geo: M.box(0.92, 0.12, 0.92).translate(0, 0.06, 0), color: 0x3a4453 },
  { geo: M.box(0.42, 0.04, 0.14).translate(0, 0.14, 0.14), color: 'glow', glow: true },
  { geo: M.box(0.42, 0.04, 0.14).translate(0, 0.14, -0.1), color: 'glow', glow: true },
]);
