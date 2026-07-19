// Procedural low-poly 3D unit models. Each builder returns a flat list of parts
// { geo, color, glow? }; see models.js for the contract. Models face +Z (forward), sit on the
// ground (base at y=0), and are ~1 unit; the renderer scales by role. 'team' colors are tinted
// per team. This is a REPRESENTATIVE set — the Armory 3D pass fills the rest; unlisted keys use a
// role-based fallback.
import { registerUnitModel } from './models.js';

const leg = (M, x, z, len = 0.32) => ({ geo: M.tube(0.035, len, 5).rotateZ(x < 0 ? 0.6 : -0.6).translate(x, len * 0.5, z), color: M.C.tread });
// organic angled limb (hive / rift walkers) in an arbitrary color
const limb = (M, x, z, len, col) => ({ geo: M.tube(0.03, len, 5).rotateZ(x < 0 ? 0.7 : -0.7).rotateX(-0.18).translate(x, len * 0.45, z), color: col });
// salvage support strut (nomad hover-craft)
const strut = (M, x, z, h = 0.22) => ({ geo: M.tube(0.022, h, 4).rotateX(0.35).translate(x, h * 0.5, z), color: M.C.dark });

// faction body tints kept local (M.C carries the shared industrial palette).
const RIFT_HULL = 0x2a1420;    // corrupted near-black (matches the existing rift bodies)
const CINDER_HULL = 0x241c18;  // basalt / cooled magma
const CINDER_PLATE = 0x3a2a20; // warmer slag plate
const LAVA = 0xff7a3c;         // fixed molten glow (independent of team tint)
const NOMAD_HULL = 0x37302a;   // scrappy warm gunmetal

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

// ================= IRONCLAD (extras) — blocky armored plate, honest cannons, cyan accents =========
registerUnitModel('bulwark', (M) => [
  { geo: M.box(0.7, 0.36, 0.6).translate(0, 0.26, 0), color: M.C.hull },
  { geo: M.box(0.5, 0.2, 0.42).translate(0, 0.52, -0.02), color: M.C.hullDark },
  { geo: M.box(0.66, 0.5, 0.1).translate(0, 0.42, 0.4), color: M.C.metalLt },           // shield plate
  { geo: M.box(0.58, 0.42, 0.05).translate(0, 0.42, 0.46), color: 'team', glow: true },
  { geo: M.tube(0.055, 0.4, 6).rotateX(Math.PI / 2).translate(0.18, 0.5, 0.28), color: M.C.hullDark },
  { geo: M.box(0.78, 0.14, 0.64).translate(0, 0.08, 0), color: M.C.tread },
  { geo: M.sphere(0.07, 7).translate(-0.14, 0.54, 0.14), color: 'team', glow: true },
]);
registerUnitModel('hedgehog', (M) => [
  { geo: M.box(0.5, 0.24, 0.5).translate(0, 0.22, 0), color: M.C.hull },
  { geo: M.cyl(0.18, 0.24, 0.18, 8).translate(0, 0.42, 0), color: M.C.hullDark },
  ...[-2, -1, 0, 1, 2].map((i) => ({ geo: M.tube(0.04, 0.44, 5).rotateX(-0.7).rotateZ(i * 0.22).translate(i * 0.06, 0.58, 0.02), color: M.C.metal })),
  ...[-1, 1].map((i) => ({ geo: M.sphere(0.05, 6).translate(i * 0.18, 0.86, 0.24), color: 'team', glow: true })),
  { geo: M.box(0.56, 0.12, 0.56).translate(0, 0.06, 0), color: M.C.tread },
]);
registerUnitModel('demolisher', (M) => [
  { geo: M.box(0.62, 0.32, 0.56).translate(0, 0.24, 0), color: M.C.hull },
  { geo: M.wedge(0.28, 0.3, 0.56).rotateY(Math.PI / 2).translate(0, 0.24, 0.3), color: M.C.hullDark },
  { geo: M.cyl(0.15, 0.2, 0.32, 8).rotateX(Math.PI / 2 - 0.25).translate(0, 0.5, 0.24), color: M.C.metal },
  { geo: M.sphere(0.11, 8).translate(0, 0.56, 0.44), color: 'team', glow: true },
  ...[-0.34, 0.34].map((x) => ({ geo: M.box(0.16, 0.16, 0.6).translate(x, 0.1, 0), color: M.C.tread })),
  { geo: M.sphere(0.06, 6).translate(-0.16, 0.42, 0.1), color: 'team', glow: true },
]);
registerUnitModel('mender', (M) => [
  { geo: M.box(0.5, 0.28, 0.5).translate(0, 0.24, 0), color: M.C.hull },
  { geo: M.box(0.34, 0.22, 0.3).translate(0, 0.48, -0.02), color: M.C.hullDark },
  { geo: M.tube(0.03, 0.3, 5).translate(0, 0.7, 0), color: M.C.metal },
  { geo: M.torus(0.13, 0.03, 12).rotateX(Math.PI / 2).translate(0, 0.86, 0), color: 'team', glow: true },
  { geo: M.box(0.05, 0.2, 0.05).translate(0, 0.5, 0.28), color: 'team', glow: true },   // healing cross
  { geo: M.box(0.18, 0.05, 0.05).translate(0, 0.5, 0.28), color: 'team', glow: true },
  { geo: M.tube(0.04, 0.28, 6).rotateX(Math.PI / 2).translate(0.2, 0.34, 0.24), color: M.C.hullDark },
  { geo: M.box(0.54, 0.12, 0.54).translate(0, 0.06, 0), color: M.C.tread },
]);
registerUnitModel('dreadnought', (M) => [
  { geo: M.box(0.9, 0.66, 0.86).translate(0, 0.48, 0), color: M.C.hull },
  { geo: M.box(0.6, 0.3, 0.5).translate(0, 0.92, 0.02), color: M.C.hullDark },
  ...[-0.18, 0.18].map((x) => ({ geo: M.tube(0.07, 0.5, 7).rotateX(Math.PI / 2).translate(x, 0.86, 0.42), color: M.C.metal })),
  { geo: M.cyl(0.14, 0.18, 0.16, 8).translate(0, 1.12, 0), color: M.C.hullDark },        // AA turret
  ...[-0.06, 0.06].map((x) => ({ geo: M.tube(0.03, 0.24, 5).rotateX(-0.5).translate(x, 1.24, 0.04), color: M.C.metal })),
  ...[-0.5, 0.5].map((x) => ({ geo: M.box(0.14, 0.4, 0.7).translate(x, 0.34, 0), color: M.C.hullDark })), // side skirts
  { geo: M.box(1.0, 0.2, 0.98).translate(0, 0.1, 0), color: M.C.tread },
  { geo: M.sphere(0.1, 8).translate(0, 0.92, 0.28), color: 'team', glow: true },
]);

// ================= ARC — sleek, curved, glowing energy rings/coils, floating elements ============
registerUnitModel('voltling', (M) => [
  { geo: M.cone(0.09, 0.18, 6).rotateX(Math.PI).translate(0, 0.14, 0), color: M.C.hullDark }, // thruster
  { geo: M.sphere(0.16, 8).scale(1, 0.85, 1).translate(0, 0.34, 0), color: M.C.metalLt },      // core
  { geo: M.torus(0.2, 0.03, 12).rotateX(Math.PI / 2).translate(0, 0.34, 0), color: 'team', glow: true },
  { geo: M.sphere(0.06, 7).translate(0, 0.36, 0.16), color: 'team', glow: true },
  ...[-1, 1].map((i) => ({ geo: M.box(0.02, 0.1, 0.14).translate(i * 0.18, 0.34, -0.02), color: M.C.metal })),
]);
registerUnitModel('tesla', (M) => [
  { geo: M.cyl(0.22, 0.28, 0.18, 8).translate(0, 0.12, 0), color: M.C.hull },
  { geo: M.tube(0.07, 0.42, 8).translate(0, 0.38, 0), color: M.C.metal },
  ...[0, 1, 2].map((i) => ({ geo: M.torus(0.15 - i * 0.03, 0.028, 12).rotateX(Math.PI / 2).translate(0, 0.32 + i * 0.12, 0), color: 'team', glow: true })),
  { geo: M.sphere(0.11, 9).translate(0, 0.66, 0), color: 'team', glow: true },            // discharge ball
  ...[-1, 1].map((i) => ({ geo: M.box(0.24, 0.03, 0.03).translate(i * 0.12, 0.2, 0), color: M.C.metalLt })),
]);
registerUnitModel('spectre', (M) => [
  { geo: M.hemi(0.24, 10).translate(0, 0.2, 0), color: M.C.metalLt },
  { geo: M.box(0.24, 0.14, 0.3).translate(0, 0.24, -0.02), color: M.C.hull },
  { geo: M.box(0.07, 0.07, 0.9).translate(0, 0.34, 0.3), color: M.C.hullDark },           // rail
  ...[-1, 1].map((i) => ({ geo: M.box(0.015, 0.02, 0.86).translate(i * 0.05, 0.34, 0.3), color: 'team', glow: true })),
  { geo: M.torus(0.3, 0.022, 12).rotateX(Math.PI / 2).translate(0, 0.3, 0), color: 'team', glow: true }, // shield ring
  { geo: M.sphere(0.05, 6).translate(0, 0.34, 0.76), color: 'team', glow: true },
  { geo: M.box(0.4, 0.1, 0.4).translate(0, 0.05, 0), color: M.C.tread },
]);
registerUnitModel('aegis', (M) => [
  { geo: M.cyl(0.32, 0.34, 0.4, 6).translate(0, 0.26, 0), color: M.C.hull },              // hex prism
  { geo: M.cyl(0.22, 0.26, 0.16, 6).translate(0, 0.52, 0), color: M.C.hullDark },
  { geo: M.torus(0.42, 0.04, 12).rotateX(Math.PI / 2).translate(0, 0.32, 0), color: 'team', glow: true },
  ...[-1, 1].map((i) => ({ geo: M.tube(0.045, 0.32, 6).rotateX(Math.PI / 2).translate(i * 0.13, 0.44, 0.28), color: M.C.metal })),
  { geo: M.sphere(0.1, 9).translate(0, 0.54, 0.06), color: 'team', glow: true },
  { geo: M.cyl(0.4, 0.4, 0.1, 6).translate(0, 0.06, 0), color: M.C.tread },
]);
registerUnitModel('arcangel', (M) => [
  { geo: M.box(0.46, 0.86, 0.46).translate(0, 0.58, 0), color: M.C.hull },
  { geo: M.hemi(0.26, 10).translate(0, 1.0, 0), color: M.C.metalLt },
  { geo: M.sphere(0.19, 10).translate(0, 0.82, 0.14), color: 'team', glow: true },        // beam core
  { geo: M.tube(0.07, 0.4, 8).rotateX(Math.PI / 2).translate(0, 0.82, 0.44), color: M.C.metal },
  ...[-1, 1].map((i) => ({ geo: M.box(0.4, 0.5, 0.06).rotateZ(i * -0.5).translate(i * 0.34, 0.72, -0.02), color: M.C.metalLt })), // wings
  { geo: M.torus(0.28, 0.035, 12).rotateX(Math.PI / 2).translate(0, 1.22, 0), color: 'team', glow: true }, // halo
  { geo: M.box(0.62, 0.16, 0.62).translate(0, 0.08, 0), color: M.C.tread },
]);
registerUnitModel('zephyr', (M) => [
  { geo: M.box(0.18, 0.16, 0.56).translate(0, 0.32, 0), color: M.C.metalLt },
  { geo: M.cone(0.09, 0.24, 6).rotateX(Math.PI / 2).translate(0, 0.32, 0.4), color: M.C.hullDark },
  ...[-1, 1].map((i) => ({ geo: M.box(0.34, 0.03, 0.26).rotateY(i * 0.35).translate(i * 0.24, 0.32, -0.04), color: M.C.metal })), // swept wings
  { geo: M.sphere(0.08, 7).translate(0, 0.37, 0.16), color: M.C.glass },
  ...[-1, 1].map((i) => ({ geo: M.sphere(0.05, 6).translate(i * 0.08, 0.32, -0.28), color: 'team', glow: true })),
  { geo: M.torus(0.26, 0.02, 12).rotateX(Math.PI / 2).translate(0, 0.32, 0), color: 'team', glow: true },
]);
registerUnitModel('disruptor', (M) => [
  { geo: M.cyl(0.22, 0.26, 0.3, 8).translate(0, 0.22, 0), color: M.C.hull },
  { geo: M.cyl(0.26, 0.05, 0.1, 10).rotateX(-0.5).translate(0, 0.44, 0.14), color: M.C.metalLt }, // dish
  { geo: M.sphere(0.08, 8).translate(0, 0.46, 0.24), color: 'team', glow: true },
  ...[1, 2].map((i) => ({ geo: M.torus(0.1 * i, 0.02, 12).rotateX(Math.PI / 2).translate(0, 0.4, 0.3 + i * 0.02), color: 'team', glow: true })),
  { geo: M.tube(0.02, 0.24, 5).translate(0.16, 0.5, -0.08), color: M.C.metal },
  { geo: M.sphere(0.04, 6).translate(0.16, 0.64, -0.08), color: 'team', glow: true },
  { geo: M.box(0.4, 0.1, 0.4).translate(0, 0.05, 0), color: M.C.tread },
]);

// ================= HIVE — organic / insectoid, spiky carapace, asymmetric ========================
registerUnitModel('swarmling', (M) => [
  { geo: M.sphere(0.15, 7).scale(1, 0.7, 1.35).translate(0, 0.17, 0), color: M.C.hullDark },
  { geo: M.sphere(0.1, 7).translate(0, 0.18, 0.2), color: M.C.hull },
  { geo: M.sphere(0.05, 6).translate(0, 0.2, 0.28), color: 'team', glow: true },
  ...[-1, 1].map((i) => ({ geo: M.cone(0.03, 0.12, 5).rotateX(-Math.PI / 2).translate(i * 0.05, 0.16, 0.3), color: M.C.metal })),
  limb(M, -0.16, 0.06, 0.24, M.C.tread), limb(M, 0.16, 0.06, 0.24, M.C.tread),
  limb(M, -0.16, -0.08, 0.24, M.C.tread), limb(M, 0.16, -0.08, 0.24, M.C.tread),
]);
registerUnitModel('reaver', (M) => [
  { geo: M.box(0.3, 0.24, 0.5).translate(0, 0.24, 0), color: M.C.hullDark },
  { geo: M.cone(0.13, 0.26, 6).rotateX(-Math.PI / 2).translate(0, 0.26, 0.36), color: M.C.hull },
  ...[-1, 1].map((i) => ({ geo: M.wedge(0.3, 0.1, 0.06).rotateZ(i < 0 ? 0.3 : Math.PI - 0.3).translate(i * 0.16, 0.3, 0.34), color: M.C.metalLt })), // scythes
  { geo: M.sphere(0.06, 7).translate(0, 0.32, 0.3), color: 'team', glow: true },
  limb(M, -0.18, 0.1, 0.26, M.C.hullDark), limb(M, 0.18, 0.1, 0.26, M.C.hullDark),
  limb(M, -0.18, -0.06, 0.26, M.C.hullDark), limb(M, 0.18, -0.06, 0.26, M.C.hullDark),
]);
registerUnitModel('ember', (M) => [
  { geo: M.box(0.42, 0.3, 0.42).translate(0, 0.26, 0), color: M.C.hullDark },
  { geo: M.cyl(0.1, 0.1, 0.28, 8).rotateZ(Math.PI / 2).translate(-0.22, 0.42, -0.06), color: M.C.rust }, // fuel tank
  { geo: M.tube(0.05, 0.3, 6).rotateX(Math.PI / 2).translate(0.08, 0.34, 0.3), color: M.C.metal },
  { geo: M.cone(0.1, 0.24, 6).rotateX(-Math.PI / 2).translate(0.08, 0.34, 0.52), color: LAVA, glow: true }, // flame
  { geo: M.sphere(0.05, 6).translate(-0.06, 0.42, 0.12), color: 'team', glow: true },
  { geo: M.box(0.44, 0.12, 0.44).translate(0, 0.06, 0), color: M.C.tread },
]);
registerUnitModel('cinder', (M) => [
  { geo: M.box(0.5, 0.28, 0.5).translate(0, 0.22, 0), color: M.C.hullDark },
  { geo: M.cyl(0.09, 0.14, 0.42, 8).rotateX(-0.6).translate(0, 0.5, -0.06), color: M.C.metal }, // angled mortar
  { geo: M.cone(0.12, 0.18, 6).rotateX(-0.6).translate(0, 0.68, 0.08), color: LAVA, glow: true },
  ...[-1, 1].map((i) => ({ geo: M.sphere(0.09, 7).translate(i * 0.22, 0.28, 0.08), color: M.C.rust })),
  { geo: M.sphere(0.05, 6).translate(0, 0.3, 0.26), color: 'team', glow: true },
  { geo: M.box(0.56, 0.14, 0.56).translate(0, 0.07, 0), color: M.C.tread },
]);
registerUnitModel('roach', (M) => [
  { geo: M.box(0.6, 0.2, 0.68).translate(0, 0.16, 0), color: M.C.hull },
  { geo: M.hemi(0.36, 10).scale(1.1, 0.9, 1.2).translate(0, 0.26, -0.02), color: M.C.hullDark }, // carapace
  ...[-0.16, 0, 0.16].map((x) => ({ geo: M.cone(0.06, 0.2, 5).translate(x, 0.5, -0.1), color: M.C.rust })),
  { geo: M.cone(0.12, 0.2, 6).rotateX(-Math.PI / 2).translate(0, 0.24, 0.4), color: M.C.metal },
  { geo: M.sphere(0.07, 7).translate(0, 0.28, 0.42), color: 'team', glow: true },
  limb(M, -0.3, 0.12, 0.24, M.C.hullDark), limb(M, 0.3, 0.12, 0.24, M.C.hullDark),
  limb(M, -0.3, -0.12, 0.24, M.C.hullDark), limb(M, 0.3, -0.12, 0.24, M.C.hullDark),
]);
registerUnitModel('hivelord', (M) => [
  { geo: M.cyl(0.6, 0.72, 0.3, 10).translate(0, 0.15, 0), color: M.C.hull },
  { geo: M.hemi(0.55, 12).scale(1.1, 1.3, 1.1).translate(0, 0.3, 0), color: M.C.hullDark },
  { geo: M.sphere(0.2, 10).translate(0, 0.5, 0.44), color: 'team', glow: true },          // birth maw
  ...[-0.28, 0, 0.28].map((x, i) => ({ geo: M.cone(0.1, 0.5, 6).translate(x, 0.9 + (i === 1 ? 0.14 : 0), -0.06), color: M.C.rust })),
  ...[-0.28, 0.28].map((x) => ({ geo: M.sphere(0.05, 6).translate(x, 1.16, -0.06), color: LAVA, glow: true })),
  { geo: M.cyl(0.66, 0.66, 0.14, 10).translate(0, 0.07, 0), color: M.C.tread },
]);
registerUnitModel('wasp', (M) => [
  { geo: M.sphere(0.13, 8).scale(0.9, 0.8, 1.7).translate(0, 0.3, 0), color: M.C.hullDark },
  { geo: M.sphere(0.09, 7).translate(0, 0.3, 0.22), color: M.C.hull },
  { geo: M.sphere(0.05, 6).translate(0, 0.32, 0.3), color: 'team', glow: true },
  ...[-1, 1].map((i) => ({ geo: M.box(0.28, 0.02, 0.12).rotateZ(i * 0.2).translate(i * 0.18, 0.4, 0.02), color: M.C.metalLt })), // wings
  { geo: M.cone(0.05, 0.24, 6).rotateX(Math.PI / 2).translate(0, 0.28, -0.3), color: M.C.metal }, // stinger
  { geo: M.sphere(0.04, 6).translate(0, 0.28, -0.44), color: LAVA, glow: true },
]);
registerUnitModel('spore', (M) => [
  { geo: M.sphere(0.22, 10).scale(1, 1.25, 1).translate(0, 0.32, 0), color: M.C.hullDark },
  { geo: M.hemi(0.12, 8).translate(0, 0.56, 0), color: M.C.rust },
  { geo: M.sphere(0.11, 9).translate(0, 0.34, 0.14), color: 'team', glow: true },
  ...[0, 1, 2].map((i) => { const a = i * 2.1; return { geo: M.sphere(0.04, 6).translate(Math.cos(a) * 0.28, 0.42, Math.sin(a) * 0.16), color: LAVA, glow: true }; }),
  limb(M, -0.16, 0.02, 0.28, M.C.hullDark), limb(M, 0.16, 0.02, 0.28, M.C.hullDark),
  limb(M, 0, -0.16, 0.28, M.C.hullDark),
]);
