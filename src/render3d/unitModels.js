// Procedural low-poly 3D unit models. Each builder returns a flat list of parts
// { geo, color, glow? }; see models.js for the contract. Models face +Z (forward), sit on the
// ground (base at y=0), and are ~1 unit; the renderer scales by role. 'team' colors are tinted
// per team. This is a REPRESENTATIVE set — the Armory 3D pass fills the rest; unlisted keys use a
// role-based fallback.
import { registerUnitModel } from './models.js';

const leg = (M, x, z, len = 0.32) => ({ geo: M.tube(0.035, len, 5).rotateZ(x < 0 ? 0.6 : -0.6).translate(x, len * 0.5, z), color: M.C.tread });

// ---- Ironclad-style (player rosters reuse these shapes; team color recolors accents) ----
registerUnitModel('crawler', (M) => [
  { geo: M.box(0.5, 0.22, 0.62).translate(0, 0.22, 0), color: M.C.hull },
  { geo: M.box(0.32, 0.16, 0.22).translate(0, 0.26, 0.34), color: M.C.hullDark },
  { geo: M.sphere(0.09, 7).translate(0, 0.3, 0.44), color: 'team', glow: true },
  leg(M, -0.28, 0.18), leg(M, 0.28, 0.18), leg(M, -0.28, -0.18), leg(M, 0.28, -0.18),
]);

registerUnitModel('fang', (M) => [
  { geo: M.box(0.42, 0.5, 0.34).translate(0, 0.32, 0), color: M.C.hull },
  { geo: M.box(0.16, 0.16, 0.16).translate(0, 0.5, 0.06), color: M.C.metal },
  { geo: M.tube(0.05, 0.44, 6).rotateX(Math.PI / 2).translate(0.16, 0.36, 0.28), color: M.C.hullDark },
  { geo: M.box(0.34, 0.1, 0.34).translate(0, 0.05, 0), color: M.C.tread },
  { geo: M.sphere(0.06, 6).translate(-0.08, 0.52, 0.1), color: 'team', glow: true },
]);

registerUnitModel('arclight', (M) => [
  { geo: M.box(0.6, 0.26, 0.64).translate(0, 0.24, 0), color: M.C.hull },
  { geo: M.hemi(0.3, 10).translate(0, 0.36, 0), color: M.C.metal },
  { geo: M.cyl(0.05, 0.07, 0.5, 6).rotateX(Math.PI / 2).translate(0, 0.42, 0.34), color: M.C.hullDark },
  { geo: M.torus(0.16, 0.03, 10).rotateX(Math.PI / 2).translate(0, 0.5, 0), color: 'team', glow: true },
  { geo: M.box(0.66, 0.12, 0.24).translate(0, 0.08, 0.28), color: M.C.tread },
  { geo: M.box(0.66, 0.12, 0.24).translate(0, 0.08, -0.28), color: M.C.tread },
]);

registerUnitModel('mustang', (M) => [
  { geo: M.box(0.7, 0.24, 0.44).translate(0, 0.26, 0), color: M.C.hull },
  { geo: M.wedge(0.3, 0.22, 0.42).rotateY(-Math.PI / 2).translate(0.35, 0.26, 0.21), color: M.C.hullDark },
  { geo: M.tube(0.05, 0.5, 6).rotateX(Math.PI / 2).translate(0.14, 0.3, 0.34), color: M.C.metal },
  { geo: M.tube(0.05, 0.5, 6).rotateX(Math.PI / 2).translate(-0.14, 0.3, 0.34), color: M.C.metal },
  { geo: M.box(0.5, 0.06, 0.5).translate(0, 0.06, 0), color: 'team', glow: true },
]);

registerUnitModel('marksman', (M) => [
  { geo: M.cyl(0.22, 0.28, 0.5, 7).translate(0, 0.3, 0), color: M.C.hull },
  { geo: M.tube(0.045, 0.9, 6).rotateX(Math.PI / 2).translate(0, 0.42, 0.42), color: M.C.hullDark },
  { geo: M.sphere(0.07, 7).translate(0, 0.5, 0.16), color: 'team', glow: true },
  { geo: M.box(0.4, 0.1, 0.4).translate(0, 0.05, 0), color: M.C.tread },
]);

registerUnitModel('stormcaller', (M) => [
  { geo: M.box(0.6, 0.3, 0.6).translate(0, 0.28, 0), color: M.C.hull },
  ...[-0.16, 0, 0.16].map((x) => ({ geo: M.tube(0.06, 0.42, 6).rotateX(-0.5).translate(x, 0.5, -0.05), color: M.C.hullDark })),
  ...[-0.16, 0, 0.16].map((x) => ({ geo: M.sphere(0.05, 6).translate(x, 0.72, 0.13), color: 'team', glow: true })),
  { geo: M.box(0.66, 0.14, 0.66).translate(0, 0.07, 0), color: M.C.tread },
]);

registerUnitModel('steelball', (M) => [
  { geo: M.sphere(0.42, 10).translate(0, 0.42, 0), color: M.C.metal },
  { geo: M.torus(0.44, 0.08, 12).rotateX(Math.PI / 2).translate(0, 0.42, 0), color: M.C.hullDark },
  { geo: M.sphere(0.16, 8).translate(0, 0.42, 0.36), color: 'team', glow: true },
]);

registerUnitModel('meltingpoint', (M) => [
  { geo: M.box(0.9, 0.7, 0.9).translate(0, 0.5, 0), color: M.C.hull },
  { geo: M.box(0.6, 0.4, 0.5).translate(0, 0.95, 0.1), color: M.C.hullDark },
  { geo: M.cyl(0.14, 0.18, 0.7, 8).rotateX(Math.PI / 2).translate(0, 0.9, 0.6), color: M.C.metal },
  { geo: M.sphere(0.13, 8).translate(0, 0.9, 0.92), color: 'team', glow: true },
  { geo: M.box(1.0, 0.2, 1.0).translate(0, 0.1, 0), color: M.C.tread },
  { geo: M.torus(0.3, 0.04, 12).rotateX(Math.PI / 2).translate(0, 1.16, 0), color: 'team', glow: true },
]);

// ---- Rift enemies (organic-industrial; team color = enemy red) ----
registerUnitModel('rift_crawler', (M) => [
  { geo: M.box(0.5, 0.2, 0.6).translate(0, 0.2, 0), color: 0x2a1420 },
  { geo: M.cone(0.16, 0.4, 6).rotateX(-Math.PI / 2).translate(0, 0.26, 0.4), color: 'team2' },
  { geo: M.sphere(0.1, 7).translate(0, 0.3, 0.3), color: 'team', glow: true },
  leg(M, -0.28, 0.14, 0.34), leg(M, 0.28, 0.14, 0.34), leg(M, -0.28, -0.16, 0.34), leg(M, 0.28, -0.16, 0.34),
]);
registerUnitModel('rift_stinger', (M) => [
  { geo: M.cone(0.22, 0.6, 6).rotateX(-Math.PI / 2).translate(0, 0.1, 0.1), color: 0x2a1420 },
  { geo: M.box(0.7, 0.05, 0.28).translate(0, 0.12, -0.05), color: 'team2' },
  { geo: M.sphere(0.09, 7).translate(0, 0.14, 0.34), color: 'team', glow: true },
]);
registerUnitModel('rift_brute', (M) => [
  { geo: M.box(0.8, 0.62, 0.8).translate(0, 0.42, 0), color: 0x2a1420 },
  { geo: M.box(0.5, 0.3, 0.4).translate(0, 0.8, 0.06), color: 'team2' },
  ...[-0.2, 0.2].map((x) => ({ geo: M.cone(0.08, 0.3, 5).translate(x, 0.98, 0), color: 'team2' })),
  { geo: M.sphere(0.12, 8).translate(0, 0.8, 0.28), color: 'team', glow: true },
]);
registerUnitModel('rift_colossus', (M) => [
  { geo: M.box(1.0, 0.9, 1.0).translate(0, 0.6, 0), color: 0x2a1420 },
  { geo: M.hemi(0.5, 10).translate(0, 1.05, 0), color: 'team2' },
  { geo: M.sphere(0.2, 9).translate(0, 1.05, 0), color: 'team', glow: true },
  ...[-0.35, 0.35].map((x) => ({ geo: M.cone(0.12, 0.5, 6).translate(x, 1.2, 0), color: 'team2' })),
  { geo: M.box(1.1, 0.24, 1.1).translate(0, 0.12, 0), color: M.C.tread },
]);
