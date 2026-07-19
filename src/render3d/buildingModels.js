// Procedural low-poly 3D building models. Builders are `(M, def) => parts` (parts per models.js).
// Author CENTERED at origin, spanning def.w × def.h tiles in X (width) and Z (depth), up in +Y.
// 'team' colors are the player accent; 'glow' the lighter accent. `glow:true` bakes a part into the
// emissive layer. Every building key in factory/buildings.js + factory/catalog.js is covered here;
// models are footprint-sized (def.w × def.h) and must never throw.
import { registerBuildingModel } from './models.js';

// ---- local palette (complements M.C: hull/hullDark/metal/metalLt/dark/tread/glass/white/rust/gold)
const COL = {
  molten: 0xff7a3c, moltenHot: 0xffc24a, ember: 0xff4d1a,
  aether: 0x7d5cff, aetherLt: 0xb9a6ff, aetherCore: 0xf0eaff,
  copper: 0xc8794a, rockDark: 0x3a2f24, sand: 0xc8a15a,
  teal: 0x22322c, tealMetal: 0x2a3f38, chem: 0x8affc1,
  research: 0x8affc1, researchLt: 0xeafff4,
  power: 0xffd166, steelBody: 0x232c3a, arc: 0x78c8ff,
  concrete: 0x9aa0a8, armor: 0x3f4757, armorLt: 0x657189,
  furnaceBody: 0x332a2a, furnaceHot: 0x3a2b2b, coke: 0x1a1512,
  gatePurple: 0x2a2438, gateGlow: 0xff9838, panelBlue: 0x123a5e,
};

// ---- shared structural helpers (each returns an array of parts) ------------------------------
// A grounded foundation: a wide dark bevel plate + a main slab. Top surface sits at y = 0.12 + h.
function foundation(M, w, d, top = M.C.hull, h = 0.4) {
  return [
    { geo: M.box(w + 0.08, 0.12, d + 0.08).translate(0, 0.06, 0), color: M.C.hullDark },
    { geo: M.box(w, h, d).translate(0, 0.12 + h / 2, 0), color: top },
  ];
}
// A chimney/exhaust stack with a metal rim and a glowing mouth.
function stack(M, x, z, r, h, y0, body = M.C.hullDark, mouth = COL.ember) {
  return [
    { geo: M.tube(r, h, 8).translate(x, y0 + h / 2, z), color: body },
    { geo: M.torus(r * 1.06, r * 0.2, 8).rotateX(Math.PI / 2).translate(x, y0 + h, z), color: M.C.metal },
    { geo: M.tube(r * 0.7, 0.06, 8).translate(x, y0 + h + 0.02, z), color: mouth, glow: true },
  ];
}
// A vertical storage tank: cylinder body, domed cap, glowing band.
function tank(M, x, z, r, h, y0, body = M.C.metal, band = 'team') {
  return [
    { geo: M.tube(r, h, 10).translate(x, y0 + h / 2, z), color: body },
    { geo: M.hemi(r, 10).translate(x, y0 + h, z), color: M.C.metalLt },
    { geo: M.torus(r, 0.04, 12).rotateX(Math.PI / 2).translate(x, y0 + h * 0.55, z), color: band, glow: true },
  ];
}
// A turret's raised housing: base drum, shoulder plate, swivel dome. Barrels added per turret.
function turretHousing(M, w, d, body = M.C.hullDark, dome = M.C.metal) {
  return [
    { geo: M.cyl(w * 0.46, w * 0.52, 0.3, 12).translate(0, 0.15, 0), color: body },
    { geo: M.box(w * 0.82, 0.18, d * 0.82).translate(0, 0.34, 0), color: M.C.hull },
    { geo: M.sphere(Math.min(w, d) * 0.34, 12).translate(0, 0.5, 0), color: dome },
  ];
}
// An exposed low-poly gear/cog (octagonal disc + dark hub + glowing pin).
function cog(M, x, y, z, r, col = M.C.metalLt) {
  return [
    { geo: M.cyl(r, r, 0.16, 8).translate(x, y, z), color: col },
    { geo: M.tube(r * 0.4, 0.2, 8).translate(x, y, z), color: M.C.hullDark },
    { geo: M.sphere(0.08, 8).translate(x, y + 0.05, z), color: 'team', glow: true },
  ];
}

// =============================================================================================
// CORE
// =============================================================================================
registerBuildingModel('core', (M, def) => {
  const w = def.w * 0.92, d = def.h * 0.92;
  const parts = [
    ...foundation(M, w, d, 0x1c2740, 0.5),
    { geo: M.box(w * 0.66, 1.6, d * 0.66).translate(0, 1.4, 0), color: M.C.hullDark },
    { geo: M.box(w * 0.5, 0.4, d * 0.5).translate(0, 2.3, 0), color: 0x2a3550 },
    { geo: M.cyl(0.1, 0.32, 0.9, 8).translate(0, 2.9, 0), color: M.C.metal },
    { geo: M.sphere(0.38, 12).translate(0, 3.5, 0), color: 'team', glow: true },
    { geo: M.torus(0.72, 0.06, 18).rotateX(Math.PI / 2).translate(0, 3.5, 0), color: 'glow', glow: true },
    { geo: M.torus(w * 0.5, 0.06, 24).rotateX(Math.PI / 2).translate(0, 0.78, 0), color: 'team', glow: true },
  ];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    parts.push({ geo: M.box(0.24, 1.5, 0.24).translate(sx * w * 0.4, 0.95, sz * d * 0.4), color: M.C.metal });
    parts.push({ geo: M.sphere(0.1, 8).translate(sx * w * 0.4, 1.75, sz * d * 0.4), color: 'glow', glow: true });
  }
  return parts;
});

// =============================================================================================
// MINING
// =============================================================================================
registerBuildingModel('miner', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  const parts = [
    ...foundation(M, w, d, COL.rockDark, 0.34),
    { geo: M.box(w * 0.5, 0.6, d * 0.5).translate(0, 0.76, 0), color: 0x4a3b2a },
    { geo: M.cyl(0.1, 0.14, 0.7, 8).translate(0, 1.15, 0), color: M.C.metal },
    { geo: M.cone(0.3, 0.85, 8).rotateX(Math.PI).translate(0, 0.42, 0), color: M.C.metalLt },
    { geo: M.sphere(0.1, 8).translate(0, 1.55, 0), color: 'team', glow: true },
  ];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    parts.push({ geo: M.box(0.1, 1.0, 0.1).rotateZ(sx * 0.14).rotateX(-sz * 0.14).translate(sx * w * 0.32, 0.9, sz * d * 0.32), color: M.C.tread });
  }
  return parts;
});

registerBuildingModel('miner_mk2', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  const parts = [
    ...foundation(M, w, d, COL.rockDark, 0.34),
    { geo: M.box(w * 0.72, 0.5, d * 0.52).translate(0, 0.7, 0), color: 0x5a4632 },
    { geo: M.box(w * 0.6, 0.16, d * 0.2).translate(0, 1.08, 0), color: M.C.hullDark },
    { geo: M.sphere(0.1, 8).translate(0, 1.25, 0), color: 'team', glow: true },
  ];
  for (const sx of [-1, 1]) {
    parts.push({ geo: M.cyl(0.1, 0.14, 0.6, 8).translate(sx * w * 0.24, 1.02, 0), color: M.C.metal });
    parts.push({ geo: M.cone(0.26, 0.78, 8).rotateX(Math.PI).translate(sx * w * 0.24, 0.46, 0), color: M.C.metalLt });
    parts.push({ geo: M.box(0.08, 0.9, 0.08).rotateZ(sx * 0.1).translate(sx * w * 0.36, 0.85, d * 0.3), color: M.C.tread });
  }
  return parts;
});

registerBuildingModel('excavator', (M, def) => {
  const w = def.w * 0.92, d = def.h * 0.92;
  const parts = [
    ...foundation(M, w, d, 0x332a20, 0.42),
    { geo: M.box(w * 0.5, 0.9, d * 0.7).translate(-w * 0.16, 0.9, 0), color: M.C.hullDark },
    { geo: M.box(w * 0.32, 0.4, d * 0.42).translate(-w * 0.16, 1.5, 0), color: 0x5a4632 },
    { geo: M.box(w * 0.5, 0.16, 0.3).rotateZ(0.13).translate(w * 0.2, 0.95, 0), color: M.C.metal },
    { geo: M.cyl(0.7, 0.7, 0.24, 12).rotateZ(Math.PI / 2).translate(w * 0.42, 0.75, 0), color: 0x5a4632 },
    { geo: M.torus(0.7, 0.1, 12).rotateZ(Math.PI / 2).translate(w * 0.42, 0.75, 0), color: M.C.tread },
    { geo: M.box(0.24, 0.32, 0.24).translate(-w * 0.16, 1.82, 0), color: 'team', glow: true },
    { geo: M.box(w * 0.28, 0.1, 0.1).translate(-w * 0.16, 1.5, d * 0.24), color: 'glow', glow: true },
  ];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    parts.push({ geo: M.box(0.16, 0.16, 0.22).translate(w * 0.42, 0.75 + Math.cos(a) * 0.72, Math.sin(a) * 0.72), color: M.C.metalLt });
  }
  return parts;
});

// =============================================================================================
// SMELTERS / FURNACES (hotter tiers glow more)
// =============================================================================================
registerBuildingModel('smelter', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    ...foundation(M, w, d, COL.furnaceBody, 0.7),
    { geo: M.box(w * 0.6, 0.5, d * 0.6).translate(0, 0.68, 0), color: 0x1a1414 },
    { geo: M.sphere(0.24, 10).translate(0, 0.72, 0), color: COL.molten, glow: true },
    { geo: M.box(w * 0.66, 0.06, d * 0.66).translate(0, 0.96, 0), color: COL.moltenHot, glow: true },
    { geo: M.tube(0.05, 0.5, 6).rotateZ(Math.PI / 2).translate(-w * 0.32, 0.6, d * 0.1), color: M.C.metal },
    ...stack(M, w * 0.3, -d * 0.24, 0.16, 0.75, 0.82),
  ];
});

registerBuildingModel('furnace_steel', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    ...foundation(M, w, d, COL.furnaceHot, 0.7),
    { geo: M.box(w * 0.62, 0.6, d * 0.62).translate(0, 0.72, 0), color: 0x161010 },
    { geo: M.sphere(0.3, 10).translate(0, 0.74, 0), color: COL.molten, glow: true },
    { geo: M.box(w * 0.7, 0.09, d * 0.7).translate(0, 1.06, 0), color: COL.moltenHot, glow: true },
    { geo: M.box(0.12, 0.5, 0.12).translate(-w * 0.34, 0.98, -d * 0.2), color: M.C.metal },
    ...stack(M, w * 0.3, d * 0.28, 0.18, 0.9, 0.82, COL.coke, COL.ember),
  ];
});

registerBuildingModel('furnace_electric', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  const parts = [
    ...foundation(M, w, d, COL.steelBody, 0.7),
    { geo: M.box(w * 0.64, 0.62, d * 0.64).translate(0, 0.72, 0), color: 0x101820 },
    { geo: M.box(w * 0.5, 0.5, d * 0.5).translate(0, 0.74, 0), color: COL.arc, glow: true },
  ];
  for (let i = 0; i < 2; i++) {
    parts.push({ geo: M.torus(0.2 + i * 0.12, 0.03, 12).rotateX(Math.PI / 2).translate(0, 1.06 + i * 0.05, 0), color: COL.arc, glow: true });
  }
  for (const sx of [-1, 1]) parts.push({ geo: M.tube(0.05, 0.55, 6).translate(sx * w * 0.34, 0.9, 0), color: M.C.metalLt });
  return parts;
});

// =============================================================================================
// CHEM PLANT (tanks + pipes)
// =============================================================================================
registerBuildingModel('chemplant', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    ...foundation(M, w, d, COL.teal, 0.3),
    ...tank(M, -w * 0.26, -d * 0.05, 0.26, 0.95, 0.3, M.C.metal, COL.chem),
    ...tank(M, w * 0.26, -d * 0.05, 0.26, 0.95, 0.3, M.C.metal, COL.chem),
    { geo: M.tube(0.06, w * 0.52, 8).rotateZ(Math.PI / 2).translate(0, 0.62, -d * 0.05), color: M.C.tread },
    { geo: M.box(w * 0.24, 0.34, d * 0.3).translate(0, 0.47, d * 0.3), color: COL.tealMetal },
    { geo: M.box(0.1, 0.12, 0.1).translate(0, 0.66, d * 0.3), color: COL.chem, glow: true },
  ];
});

// =============================================================================================
// ASSEMBLERS (housing + moving-look gear detail)
// =============================================================================================
registerBuildingModel('assembler', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    ...foundation(M, w, d, M.C.hull, 0.5),
    { geo: M.box(w * 0.74, 0.5, d * 0.74).translate(0, 0.76, 0), color: M.C.hullDark },
    { geo: M.box(w * 0.8, 0.1, d * 0.8).translate(0, 1.03, 0), color: 0x2a3550 },
    ...cog(M, -w * 0.12, 1.13, 0, 0.26),
    ...cog(M, w * 0.2, 1.11, d * 0.16, 0.16),
    { geo: M.box(0.1, 0.12, d * 0.9).translate(-w * 0.42, 0.62, 0), color: 'team', glow: true },
    { geo: M.box(0.1, 0.12, d * 0.9).translate(w * 0.42, 0.62, 0), color: 'team', glow: true },
  ];
});

registerBuildingModel('assembler_mk2', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    ...foundation(M, w, d, 0x233246, 0.5),
    { geo: M.box(w * 0.76, 0.55, d * 0.76).translate(0, 0.79, 0), color: M.C.hullDark },
    { geo: M.box(w * 0.82, 0.1, d * 0.82).translate(0, 1.09, 0), color: 0x2a3a52 },
    ...cog(M, -w * 0.16, 1.19, -d * 0.05, 0.24),
    ...cog(M, w * 0.18, 1.17, d * 0.14, 0.2),
    { geo: M.box(0.1, 0.12, d * 0.9).translate(-w * 0.44, 0.64, 0), color: 'team', glow: true },
    { geo: M.box(0.1, 0.12, d * 0.9).translate(w * 0.44, 0.64, 0), color: 'team', glow: true },
    { geo: M.box(w * 0.9, 0.1, 0.1).translate(0, 0.64, -d * 0.44), color: 'glow', glow: true },
  ];
});

// =============================================================================================
// FOUNDRIES (mech-forge; glowing output; hotter tier glows more)
// =============================================================================================
registerBuildingModel('foundry', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    ...foundation(M, w, d, 0x2b2536, 0.5),
    { geo: M.box(w * 0.7, 0.8, d * 0.7).translate(0, 0.9, 0), color: M.C.hullDark },
    { geo: M.box(w * 0.44, 0.34, 0.2).translate(0, 1.02, d * 0.34), color: 'team' },
    { geo: M.box(w * 0.3, 0.1, 0.06).translate(0, 1.04, d * 0.44), color: 'glow', glow: true },
    { geo: M.box(w * 0.5, 0.3, 0.14).translate(0, 0.48, d * 0.42), color: COL.molten, glow: true },
    { geo: M.box(0.16, 0.5, 0.16).translate(-w * 0.34, 1.1, -d * 0.05), color: M.C.metal },
    { geo: M.box(0.16, 0.5, 0.16).translate(w * 0.34, 1.1, -d * 0.05), color: M.C.metal },
    { geo: M.box(0.2, 0.3, 0.2).translate(0, 1.5, 0), color: 'team', glow: true },
  ];
});

registerBuildingModel('foundry_mk2', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    ...foundation(M, w, d, 0x2b2536, 0.5),
    { geo: M.box(w * 0.74, 0.9, d * 0.74).translate(0, 0.95, 0), color: M.C.hullDark },
    { geo: M.box(w * 0.5, 0.4, 0.22).translate(0, 1.16, d * 0.32), color: 'team' },
    { geo: M.box(w * 0.36, 0.12, 0.06).translate(0, 1.19, d * 0.44), color: 'glow', glow: true },
    { geo: M.box(w * 0.24, 0.34, 0.14).translate(-w * 0.18, 0.5, d * 0.42), color: COL.molten, glow: true },
    { geo: M.box(w * 0.24, 0.34, 0.14).translate(w * 0.18, 0.5, d * 0.42), color: COL.molten, glow: true },
    { geo: M.box(0.18, 0.6, 0.18).translate(-w * 0.36, 1.2, -d * 0.1), color: M.C.metal },
    { geo: M.box(0.18, 0.6, 0.18).translate(w * 0.36, 1.2, -d * 0.1), color: M.C.metal },
    { geo: M.box(0.26, 0.36, 0.26).translate(0, 1.66, 0), color: 'team', glow: true },
  ];
});

// =============================================================================================
// DEPLOY GATES (tall glowing portals — dramatic; units spawn here)
// =============================================================================================
registerBuildingModel('deploy_gate', (M, def) => {
  const w = def.w * 0.95, d = def.h * 0.95, H = 1.7, y0 = 0.3;
  return [
    ...foundation(M, w, d, M.C.hullDark, y0),
    { geo: M.box(0.26, H, d * 0.9).translate(-w * 0.4, y0 + 0.12 + H / 2, 0), color: M.C.metal },
    { geo: M.box(0.26, H, d * 0.9).translate(w * 0.4, y0 + 0.12 + H / 2, 0), color: M.C.metal },
    { geo: M.box(w, 0.28, d * 0.9).translate(0, y0 + 0.12 + H + 0.14, 0), color: M.C.hull },
    { geo: M.box(w * 0.66, H * 0.9, 0.08).translate(0, y0 + 0.12 + H * 0.5, 0), color: COL.gateGlow, glow: true },
    { geo: M.torus(0.3, 0.04, 12).translate(0, y0 + 0.12 + H * 0.4, 0.05), color: 'glow', glow: true },
    { geo: M.torus(0.44, 0.04, 12).translate(0, y0 + 0.12 + H * 0.64, 0.05), color: 'glow', glow: true },
    { geo: M.sphere(0.1, 8).translate(-w * 0.4, y0 + 0.12 + H + 0.36, 0), color: COL.gateGlow, glow: true },
    { geo: M.sphere(0.1, 8).translate(w * 0.4, y0 + 0.12 + H + 0.36, 0), color: COL.gateGlow, glow: true },
  ];
});

registerBuildingModel('gate_big', (M, def) => {
  const w = def.w * 0.95, d = def.h * 0.95, H = 2.1, y0 = 0.35;
  const base = y0 + 0.12;
  const parts = [
    ...foundation(M, w, d, COL.gatePurple, y0),
    { geo: M.box(0.34, H, d * 0.9).translate(-w * 0.42, base + H / 2, 0), color: M.C.metal },
    { geo: M.box(0.34, H, d * 0.9).translate(w * 0.42, base + H / 2, 0), color: M.C.metal },
    { geo: M.box(w, 0.34, d * 0.9).translate(0, base + H + 0.17, 0), color: M.C.hull },
    { geo: M.box(w * 0.7, H * 0.92, 0.1).translate(0, base + H * 0.5, 0), color: COL.gateGlow, glow: true },
    { geo: M.sphere(0.12, 8).translate(-w * 0.42, base + H + 0.4, 0), color: COL.gateGlow, glow: true },
    { geo: M.sphere(0.12, 8).translate(w * 0.42, base + H + 0.4, 0), color: COL.gateGlow, glow: true },
  ];
  for (const fx of [-0.22, 0, 0.22]) {
    parts.push({ geo: M.box(0.05, H * 0.85, 0.12).translate(fx * w, base + H * 0.5, 0.06), color: 'glow', glow: true });
  }
  return parts;
});

// =============================================================================================
// LABS (glowing domes)
// =============================================================================================
registerBuildingModel('lab', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9, r = Math.min(w, d) * 0.42;
  return [
    ...foundation(M, w, d, 0x25322f, 0.34),
    { geo: M.cyl(r * 1.1, r * 1.2, 0.3, 12).translate(0, 0.5, 0), color: M.C.hullDark },
    { geo: M.hemi(r, 14).translate(0, 0.62, 0), color: M.C.glass },
    { geo: M.sphere(r * 0.5, 12).translate(0, 0.72, 0), color: COL.research, glow: true },
    { geo: M.torus(r * 0.85, 0.03, 20).rotateX(Math.PI / 2.3).translate(0, 0.78, 0), color: COL.research, glow: true },
    { geo: M.torus(r * 0.85, 0.03, 20).rotateX(Math.PI / 1.7).translate(0, 0.78, 0), color: COL.research, glow: true },
  ];
});

registerBuildingModel('lab_mk2', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9, r = Math.min(w, d) * 0.4;
  const parts = [
    ...foundation(M, w, d, 0x232f2c, 0.34),
    { geo: M.cyl(r * 1.1, r * 1.2, 0.28, 12).translate(0, 0.48, 0), color: M.C.hullDark },
    { geo: M.sphere(r * 0.55, 12).translate(0, 0.75, 0), color: COL.research, glow: true },
    { geo: M.sphere(0.06, 8).translate(r * 0.95, 0.75, 0), color: COL.researchLt, glow: true },
    { geo: M.sphere(0.06, 8).translate(-r * 0.6, 0.9, r * 0.5), color: COL.researchLt, glow: true },
  ];
  for (const [rx, rz] of [[Math.PI / 2, 0], [Math.PI / 2.4, 0.6], [Math.PI / 2.4, -0.6]]) {
    parts.push({ geo: M.torus(r * 0.95, 0.025, 18).rotateZ(rz).rotateX(rx).translate(0, 0.75, 0), color: COL.research, glow: true });
  }
  return parts;
});

// =============================================================================================
// POWER (generators + stacks, angled solar, big reactor, accumulators)
// =============================================================================================
registerBuildingModel('generator', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    ...foundation(M, w, d, 0x2f2a22, 0.4),
    { geo: M.box(w * 0.66, 0.5, d * 0.66).translate(0, 0.6, 0), color: M.C.hullDark },
    { geo: M.box(w * 0.5, 0.14, 0.14).translate(w * 0.05, 0.9, -d * 0.12), color: M.C.metal },
    { geo: M.box(w * 0.5, 0.14, 0.14).translate(w * 0.05, 0.9, d * 0.12), color: M.C.metal },
    { geo: M.box(w * 0.3, 0.2, 0.06).translate(w * 0.1, 0.66, d * 0.34), color: COL.power, glow: true },
    ...stack(M, -w * 0.24, -d * 0.18, 0.15, 0.7, 0.5, COL.coke, COL.ember),
  ];
});

registerBuildingModel('generator_big', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    ...foundation(M, w, d, 0x2f2a22, 0.5),
    { geo: M.box(w * 0.7, 0.7, d * 0.7).translate(0, 0.75, 0), color: M.C.hullDark },
    { geo: M.cyl(0.4, 0.4, 0.22, 8).rotateZ(Math.PI / 2).translate(w * 0.3, 0.85, d * 0.15), color: M.C.metal },
    { geo: M.torus(0.4, 0.06, 8).rotateZ(Math.PI / 2).translate(w * 0.3, 0.85, d * 0.15), color: COL.power, glow: true },
    { geo: M.box(w * 0.4, 0.2, 0.06).translate(0, 0.7, d * 0.42), color: COL.power, glow: true },
    ...stack(M, -w * 0.28, -d * 0.2, 0.16, 0.95, 0.6, COL.coke, COL.ember),
    ...stack(M, -w * 0.05, -d * 0.2, 0.16, 0.95, 0.6, COL.coke, COL.ember),
  ];
});

registerBuildingModel('solar', (M, def) => {
  const w = def.w * 0.95, d = def.h * 0.95;
  const parts = [{ geo: M.box(w, 0.14, d).translate(0, 0.07, 0), color: M.C.hullDark }];
  for (let i = 0; i < 3; i++) {
    const z = (i - 1) * d * 0.3;
    parts.push({ geo: M.box(w * 0.9, 0.04, d * 0.24).rotateX(-0.4).translate(0, 0.34, z), color: COL.panelBlue });
    parts.push({ geo: M.box(w * 0.9, 0.05, 0.03).rotateX(-0.4).translate(0, 0.44, z - 0.08), color: 'team', glow: true });
    parts.push({ geo: M.box(0.05, 0.3, 0.05).translate(0, 0.2, z + 0.06), color: M.C.metal });
  }
  return parts;
});

registerBuildingModel('reactor_aether', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  const parts = [
    ...foundation(M, w, d, 0x241c38, 0.5),
    { geo: M.cyl(w * 0.36, w * 0.42, 1.1, 6).translate(0, 1.05, 0), color: M.C.hullDark },
    { geo: M.cyl(w * 0.2, w * 0.2, 1.25, 6).translate(0, 1.05, 0), color: COL.aether, glow: true },
    { geo: M.sphere(0.24, 12).translate(0, 1.72, 0), color: COL.aetherCore, glow: true },
  ];
  for (let i = 0; i < 3; i++) {
    parts.push({ geo: M.torus(w * 0.42, 0.05, 6).rotateX(Math.PI / 2).translate(0, 0.72 + i * 0.4, 0), color: COL.aetherLt, glow: true });
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    parts.push({ geo: M.box(0.16, 0.95, 0.16).translate(sx * w * 0.42, 0.78, sz * d * 0.42), color: M.C.metal });
  }
  return parts;
});

registerBuildingModel('accumulator', (M, def) => {
  const w = def.w * 0.8, d = def.h * 0.8;
  return [
    { geo: M.box(w, 0.16, d).translate(0, 0.08, 0), color: M.C.hullDark },
    { geo: M.box(w * 0.7, 0.7, d * 0.7).translate(0, 0.5, 0), color: M.C.hull },
    { geo: M.box(w * 0.4, 0.5, d * 0.4).translate(0, 0.55, 0), color: COL.power, glow: true },
    { geo: M.box(w * 0.5, 0.08, d * 0.5).translate(0, 0.9, 0), color: M.C.metal },
  ];
});

registerBuildingModel('accumulator_big', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  const parts = [...foundation(M, w, d, 0x24303f, 0.3)];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * w * 0.3;
    parts.push({ geo: M.tube(w * 0.13, 0.8, 8).translate(x, 0.72, 0), color: M.C.hull });
    parts.push({ geo: M.hemi(w * 0.12, 8).translate(x, 1.12, 0), color: M.C.metal });
    parts.push({ geo: M.torus(w * 0.13, 0.04, 10).rotateX(Math.PI / 2).translate(x, 0.6, 0), color: COL.power, glow: true });
    parts.push({ geo: M.torus(w * 0.13, 0.04, 10).rotateX(Math.PI / 2).translate(x, 0.92, 0), color: COL.power, glow: true });
  }
  return parts;
});

// =============================================================================================
// TURRETS (raised housing + distinct barrel pointing +Z)
// =============================================================================================
registerBuildingModel('turret', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    ...turretHousing(M, w, d),
    { geo: M.tube(0.12, 0.16, 8).rotateX(Math.PI / 2).translate(0, 0.55, d * 0.2), color: M.C.metal },
    { geo: M.tube(0.09, 0.7, 8).rotateX(Math.PI / 2).translate(0, 0.55, d * 0.35 + 0.2), color: M.C.hull },
    { geo: M.sphere(0.08, 8).translate(0, 0.55, d * 0.35 + 0.6), color: 'team', glow: true },
    { geo: M.box(0.12, 0.12, 0.12).translate(0, 0.7, -d * 0.12), color: 'team', glow: true },
  ];
});

registerBuildingModel('turret_railgun', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    ...turretHousing(M, w, d, M.C.hullDark, M.C.metal),
    { geo: M.box(0.07, 0.07, 1.1).translate(-0.1, 0.58, d * 0.4 + 0.3), color: 0x161d27 },
    { geo: M.box(0.07, 0.07, 1.1).translate(0.1, 0.58, d * 0.4 + 0.3), color: 0x161d27 },
    { geo: M.box(0.04, 0.04, 1.0).translate(0, 0.58, d * 0.4 + 0.3), color: 'glow', glow: true },
    { geo: M.box(0.28, 0.12, 0.14).translate(0, 0.58, d * 0.4 + 0.85), color: 'team', glow: true },
    { geo: M.box(0.32, 0.26, 0.32).translate(0, 0.6, -d * 0.22), color: M.C.metal },
  ];
});

registerBuildingModel('turret_flak', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  const parts = [...turretHousing(M, w, d, 0x2a3538, 0x4a5f68)];
  for (const ox of [-0.12, 0.12]) for (const oy of [-0.07, 0.07]) {
    parts.push({ geo: M.tube(0.05, 0.62, 6).rotateX(Math.PI / 2 - 0.5).translate(ox, 0.62 + oy + 0.08, d * 0.3), color: 0x18222a });
  }
  parts.push({ geo: M.box(0.18, 0.18, 0.18).translate(0, 0.6, -d * 0.12), color: 'team', glow: true });
  return parts;
});

registerBuildingModel('turret_mortar', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  return [
    ...foundation(M, w, d, 0x33302a, 0.3),
    { geo: M.cyl(w * 0.4, w * 0.46, 0.4, 10).translate(0, 0.5, 0), color: M.C.hullDark },
    { geo: M.box(w * 0.7, 0.24, d * 0.5).translate(0, 0.58, -d * 0.1), color: 0x20242a },
    { geo: M.tube(0.2, 0.7, 10).rotateX(0.7).translate(0, 0.85, d * 0.16), color: 0x161d24 },
    { geo: M.tube(0.14, 0.2, 10).rotateX(0.7).translate(0, 1.08, d * 0.34), color: 0x2a3340 },
    { geo: M.sphere(0.12, 8).translate(0, 1.14, d * 0.4), color: COL.ember, glow: true },
    { geo: M.box(0.16, 0.16, 0.16).translate(0, 0.68, -d * 0.3), color: 'team', glow: true },
  ];
});

registerBuildingModel('turret_gatling', (M, def) => {
  const w = def.w * 0.9, d = def.h * 0.9;
  const parts = [...turretHousing(M, w, d, 0x2a3040, M.C.metal)];
  parts.push({ geo: M.tube(0.14, 0.3, 8).rotateX(Math.PI / 2).translate(0, 0.55, d * 0.3), color: 0x5a6b80 });
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    parts.push({ geo: M.tube(0.045, 0.6, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * 0.09, 0.55 + Math.sin(a) * 0.09, d * 0.4 + 0.2), color: 0x161d27 });
  }
  parts.push({ geo: M.sphere(0.07, 8).translate(0, 0.55, d * 0.4 + 0.55), color: 'team', glow: true });
  return parts;
});

// =============================================================================================
// WALLS (low armored blocks)
// =============================================================================================
registerBuildingModel('wall', (M, def) => {
  const w = def.w * 0.98, d = def.h * 0.98;
  return [
    { geo: M.box(w, 0.7, d).translate(0, 0.35, 0), color: 0x3a4150 },
    { geo: M.box(w * 0.7, 0.2, d * 0.7).translate(0, 0.78, 0), color: M.C.hullDark },
    { geo: M.box(w, 0.12, d * 0.16).translate(0, 0.64, 0), color: M.C.metal },
    { geo: M.box(w * 0.16, 0.12, d).translate(0, 0.64, 0), color: M.C.metal },
  ];
});

registerBuildingModel('wall_heavy', (M, def) => {
  const w = def.w * 0.98, d = def.h * 0.98;
  return [
    { geo: M.box(w, 0.85, d).translate(0, 0.42, 0), color: COL.armor },
    { geo: M.box(w * 0.8, 0.24, d * 0.8).translate(0, 0.9, 0), color: M.C.hullDark },
    { geo: M.box(w, 0.14, d * 0.18).translate(0, 0.78, 0), color: COL.armorLt },
    { geo: M.box(w * 0.18, 0.14, d).translate(0, 0.78, 0), color: COL.armorLt },
    { geo: M.box(w * 0.5, 0.06, d * 0.5).translate(0, 1.06, 0), color: 'team', glow: true },
  ];
});

// =============================================================================================
// BELTS (belt is instanced by renderer3d._initBelts — keep small/cheap; tiers register for
// completeness though all belts render via the shared instanced 'belt' geometry)
// =============================================================================================
registerBuildingModel('belt', (M) => [
  { geo: M.box(0.92, 0.12, 0.92).translate(0, 0.06, 0), color: 0x3a4453 },
  { geo: M.box(0.42, 0.04, 0.14).translate(0, 0.14, 0.14), color: 'glow', glow: true },
  { geo: M.box(0.42, 0.04, 0.14).translate(0, 0.14, -0.1), color: 'glow', glow: true },
]);

registerBuildingModel('belt_fast', (M) => [
  { geo: M.box(0.92, 0.13, 0.92).translate(0, 0.065, 0), color: 0x3d4a5c },
  { geo: M.box(0.5, 0.04, 0.12).translate(0, 0.15, 0.16), color: 0xffd166, glow: true },
  { geo: M.box(0.5, 0.04, 0.12).translate(0, 0.15, 0), color: 0xffd166, glow: true },
  { geo: M.box(0.5, 0.04, 0.12).translate(0, 0.15, -0.16), color: 0xffd166, glow: true },
]);

registerBuildingModel('belt_turbo', (M) => [
  { geo: M.box(0.92, 0.14, 0.92).translate(0, 0.07, 0), color: 0x42405e },
  { geo: M.box(0.5, 0.05, 0.12).translate(0, 0.16, 0.18), color: 0xb9a6ff, glow: true },
  { geo: M.box(0.5, 0.05, 0.12).translate(0, 0.16, 0), color: 0xb9a6ff, glow: true },
  { geo: M.box(0.5, 0.05, 0.12).translate(0, 0.16, -0.18), color: 0xb9a6ff, glow: true },
]);
