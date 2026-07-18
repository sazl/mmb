// EXTENSION CATALOG — additive content merged into the core registries.
// This file is the seam for parallel content work: buildings, recipes, and items added here
// are picked up by factory/buildings.js, factory/recipes.js and factory/items.js WITHOUT
// editing those core files. Each entry follows the schemas documented in DESIGN.md §8.
//
// INDUSTRY CONTENT PASS: deeper production chains, machine/belt/power/turret tiers, and the
// intermediates + munitions that wire them together. Every building here uses ONLY behaviour
// flags the sim actually reads (craft/mineRate/isBelt/isGate/isLab/isGenerator/isAccumulator/
// isTurret/isWall); every recipe machine is smelter|assembler|chemplant|unit_assembler; every
// tech gate id exists in tech/techtree.js.
import { THEME } from '../core/config.js';

// ---- local procedural-art helpers (draw in a 0..s pixel box; must never throw) ----
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function plate(ctx, s, base = '#2a3444', edge = '#3c4a5e') {
  ctx.fillStyle = base;
  rr(ctx, s * 0.04, s * 0.04, s * 0.92, s * 0.92, s * 0.12);
  ctx.fill();
  ctx.lineWidth = Math.max(1, s * 0.03);
  ctx.strokeStyle = edge;
  ctx.stroke();
}
function bolts(ctx, s, col = '#1a2230') {
  ctx.fillStyle = col;
  const p = s * 0.14, r = s * 0.035;
  for (const [x, y] of [[p, p], [s - p, p], [p, s - p], [s - p, s - p]]) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
}
// belt body + N direction chevrons (matches base belt style, brighter arrow per tier)
function beltBody(ctx, s, body, arrow, n = 3) {
  ctx.fillStyle = body;
  rr(ctx, 0, s * 0.08, s, s * 0.84, s * 0.1); ctx.fill();
  ctx.strokeStyle = arrow;
  ctx.lineWidth = Math.max(1, s * 0.08);
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = s * (0.2 + i * (0.6 / Math.max(1, n - 1)));
    ctx.beginPath();
    ctx.moveTo(x - s * 0.1, s * 0.32);
    ctx.lineTo(x + s * 0.06, s * 0.5);
    ctx.lineTo(x - s * 0.1, s * 0.68);
    ctx.stroke();
  }
}
const AETHER = '#7d5cff', AETHER_LT = '#b9a6ff';

// =====================================================================================
// ITEMS — new intermediates/materials the deeper recipes need. (Items are data-only, like
// the base items: a colour + tier; no draw needed — the renderer falls back to colour.)
// NOTE: no new SCIENCE pack types — research.js only ever consumes the 4 base packs, so a new
// pack would pile up unused. New munition damageType must be one of kinetic|flak|incendiary
// (combat.js MUNI table); anything else silently behaves as kinetic.
// =====================================================================================
export const EXTRA_ITEMS = [
  // Materials
  { key: 'concrete',        name: 'Concrete',        category: 'material',  color: '#9aa0a8', tier: 2 },
  { key: 'composite_plate', name: 'Composite Plate', category: 'material',  color: '#6b7688', tier: 3 },
  { key: 'aether_crystal',  name: 'Aether Crystal',  category: 'material',  color: '#a98cff', tier: 3 },
  // Components
  { key: 'motor',           name: 'Motor',           category: 'component', color: '#b6bec9', tier: 2 },
  { key: 'battery',         name: 'Battery',         category: 'component', color: '#7fe3b0', tier: 2 },
  { key: 'superconductor',  name: 'Superconductor',  category: 'component', color: '#8ad0ff', tier: 4 },
  // Munition — premium armour-piercing kinetic (damageType 'kinetic' → ×1.4 vs tank/giant)
  { key: 'apfsds_round',    name: 'APFSDS Rounds',   category: 'munition',  color: '#dfe8f2', tier: 3, damageType: 'kinetic' },
];

// =====================================================================================
// BUILDINGS — belt/machine/power/turret tiers. Advanced ones gated behind tech.
// =====================================================================================
export const EXTRA_BUILDINGS = [
  // ---------------------------------------------------------------- Logistics: belt tiers
  {
    key: 'belt_fast', name: 'Fast Belt', category: 'logistics', w: 1, h: 1,
    cost: { credits: 6 }, power: -1, heat: 0, hp: 45, isBelt: true, speed: 3.4, tech: 'logistics',
    desc: 'A quicker conveyor (×1.5 base belt speed). Keeps busy supply lines and reinforcement routes flowing.',
    draw(ctx, s) { beltBody(ctx, s, '#3d4a5c', THEME.accent, 3); },
  },
  {
    key: 'belt_turbo', name: 'Turbo Belt', category: 'logistics', w: 1, h: 1,
    cost: { credits: 12, gear: 1 }, power: -2, heat: 0, hp: 50, isBelt: true, speed: 5.0, tech: 'logistics2',
    desc: 'Top-tier conveyor (×2.3 base belt speed). Rushes items — and whole armies — to any front.',
    draw(ctx, s) {
      beltBody(ctx, s, '#42405e', AETHER_LT, 4);
      ctx.fillStyle = 'rgba(185,166,255,0.35)';
      rr(ctx, 0, s * 0.08, s, s * 0.1, s * 0.05); ctx.fill();
    },
  },

  // ---------------------------------------------------------------- Mining: drill tiers
  {
    key: 'miner_mk2', name: 'Pneumatic Drill', category: 'mining', w: 3, h: 3,
    cost: { credits: 55, gear: 4, circuit: 2 }, power: -70, heat: 2.6, hp: 240, needsOre: true,
    mineRate: 2.6, tech: 'prospecting',
    desc: 'Reinforced twin-head drill — extracts ore more than twice as fast as the basic Mining Drill.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#3a2f24', '#6a5236');
      ctx.fillStyle = '#c8a15a';
      rr(ctx, s * 0.2, s * 0.14, s * 0.6, s * 0.4, s * 0.06); ctx.fill();
      ctx.fillStyle = '#20242a';
      for (const cx of [0.36, 0.64]) {
        ctx.beginPath();
        ctx.moveTo(s * (cx - 0.1), s * 0.56); ctx.lineTo(s * (cx + 0.1), s * 0.56);
        ctx.lineTo(s * cx, s * 0.86); ctx.closePath(); ctx.fill();
      }
      bolts(ctx, s);
    },
  },
  {
    key: 'excavator', name: 'Terra Excavator', category: 'mining', w: 4, h: 4,
    cost: { credits: 140, steel_frame: 8, motor: 3, concrete: 4 }, power: -180, heat: 4.5, hp: 420,
    needsOre: true, mineRate: 5.0, tech: 'heavy_machinery',
    desc: 'A bucket-wheel giant. Its huge footprint works many ore tiles at once, draining a whole patch fast.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#332a20', '#5a4632');
      // bucket wheel
      ctx.save(); ctx.translate(s * 0.5, s * 0.52); ctx.rotate(((b && b._t) || 0) * 0.9);
      ctx.fillStyle = '#5a4632';
      ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, 7); ctx.fill();
      ctx.fillStyle = '#20242a';
      for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); rr(ctx, -s * 0.045, -s * 0.32, s * 0.09, s * 0.1, s * 0.02); ctx.fill(); }
      ctx.fillStyle = '#c8a15a'; ctx.beginPath(); ctx.arc(0, 0, s * 0.12, 0, 7); ctx.fill();
      ctx.restore();
      bolts(ctx, s);
    },
  },

  // ---------------------------------------------------------------- Production: furnaces
  {
    key: 'furnace_steel', name: 'Steel Furnace', category: 'production', w: 2, h: 2,
    cost: { credits: 50, steel_frame: 2, gear: 4 }, power: -140, heat: 3.4, hp: 280,
    craft: 'smelter', speed: 2, tech: 'steel',
    desc: 'A hotter blast furnace — smelts twice as fast as the basic Smelter, at higher power and heat.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#3a2b2b', '#6a4444');
      ctx.fillStyle = '#161010';
      rr(ctx, s * 0.2, s * 0.2, s * 0.6, s * 0.6, s * 0.08); ctx.fill();
      const glow = 0.5 + 0.5 * Math.sin(((b && b._t) || 0) * 4);
      ctx.fillStyle = `rgba(255,${140 + 90 * glow | 0},50,${0.6 + 0.35 * glow})`;
      ctx.beginPath(); ctx.arc(s * 0.5, s * 0.52, s * 0.19, 0, 7); ctx.fill();
      // stack
      ctx.fillStyle = '#241818'; rr(ctx, s * 0.6, s * 0.08, s * 0.16, s * 0.24, s * 0.03); ctx.fill();
      bolts(ctx, s);
    },
  },
  {
    key: 'furnace_electric', name: 'Electric Furnace', category: 'production', w: 2, h: 2,
    cost: { credits: 110, steel_frame: 4, circuit: 6, motor: 1 }, power: -240, heat: 1.0, hp: 300,
    craft: 'smelter', speed: 3.2, tech: 'electrification',
    desc: 'Induction smelting — very fast and remarkably clean (little heat, so it barely raises Threat), but power-hungry.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#232c3a', '#3f5a72');
      ctx.fillStyle = '#101820';
      rr(ctx, s * 0.22, s * 0.22, s * 0.56, s * 0.56, s * 0.08); ctx.fill();
      // electric arc coils
      const g = 0.5 + 0.5 * Math.sin(((b && b._t) || 0) * 6);
      ctx.strokeStyle = `rgba(120,200,255,${0.5 + 0.4 * g})`;
      ctx.lineWidth = Math.max(1, s * 0.035);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(s * 0.32, s * (0.34 + i * 0.16));
        ctx.lineTo(s * 0.46, s * (0.42 + i * 0.16));
        ctx.lineTo(s * 0.58, s * (0.34 + i * 0.16));
        ctx.lineTo(s * 0.68, s * (0.42 + i * 0.16));
        ctx.stroke();
      }
      bolts(ctx, s);
    },
  },

  // ---------------------------------------------------------------- Production: assembler
  {
    key: 'assembler_mk2', name: 'Assembly Machine II', category: 'production', w: 3, h: 3,
    cost: { credits: 90, steel_frame: 4, gear: 8, circuit: 4 }, power: -170, heat: 2.8, hp: 320,
    craft: 'assembler', speed: 1.6, tech: 'mass_production',
    desc: 'A faster, twin-geared assembler (~1.9× the basic Assembler). The workhorse of a scaled-up factory.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#233246', '#3f5a78');
      ctx.fillStyle = '#4a6fa5';
      rr(ctx, s * 0.16, s * 0.16, s * 0.68, s * 0.68, s * 0.08); ctx.fill();
      const spin = ((b && b._t) || 0) * 1.8;
      for (const [cx, cy, rr2, dir] of [[0.38, 0.4, 0.16, 1], [0.64, 0.62, 0.13, -1]]) {
        ctx.save(); ctx.translate(s * cx, s * cy); ctx.rotate(spin * dir);
        ctx.fillStyle = '#c9d4e0';
        for (let i = 0; i < 6; i++) { ctx.rotate(Math.PI / 3); rr(ctx, -s * 0.03, -s * rr2, s * 0.06, s * 0.07, s * 0.01); ctx.fill(); }
        ctx.beginPath(); ctx.arc(0, 0, s * rr2 * 0.55, 0, 7); ctx.fill();
        ctx.fillStyle = '#233246'; ctx.beginPath(); ctx.arc(0, 0, s * rr2 * 0.25, 0, 7); ctx.fill();
        ctx.restore();
      }
    },
  },

  // ---------------------------------------------------------------- Military: unit foundry
  {
    key: 'foundry_mk2', name: 'Mech Foundry', category: 'military', w: 3, h: 3,
    cost: { credits: 140, steel_frame: 6, circuit: 8, motor: 2 }, power: -240, heat: 5.5, hp: 420,
    craft: 'unit_assembler', speed: 1.8, tech: 'mech_assembly',
    desc: 'An accelerated Unit Foundry — stamps out Unit Pods ~1.8× faster to keep the belt-to-front pipeline saturated.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#2b2536', '#5a4a86');
      ctx.fillStyle = theme.friendlyDark;
      rr(ctx, s * 0.14, s * 0.14, s * 0.72, s * 0.72, s * 0.1); ctx.fill();
      ctx.fillStyle = theme.friendly;
      rr(ctx, s * 0.3, s * 0.24, s * 0.4, s * 0.3, s * 0.05); ctx.fill();
      ctx.fillStyle = '#0d1017';
      rr(ctx, s * 0.36, s * 0.33, s * 0.28, s * 0.08, s * 0.02); ctx.fill();
      ctx.fillStyle = theme.friendly;
      rr(ctx, s * 0.34, s * 0.6, s * 0.14, s * 0.16, s * 0.03); ctx.fill();
      rr(ctx, s * 0.52, s * 0.6, s * 0.14, s * 0.16, s * 0.03); ctx.fill();
    },
  },

  // ---------------------------------------------------------------- Power
  {
    key: 'generator_big', name: 'Combustion Turbine', category: 'power', w: 3, h: 3,
    cost: { credits: 80, steel_frame: 4, gear: 6, motor: 1 }, power: 620, heat: 9, hp: 260,
    isGenerator: true, fuel: 'coke', fuelRate: 0.6, tech: 'combustion',
    desc: 'A coke-fired turbine hall — far more power than a Coke Generator, but it burns fuel fast and runs hot.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#2f2a22', '#4a4030');
      // twin stacks
      ctx.fillStyle = '#1a1512';
      rr(ctx, s * 0.2, s * 0.14, s * 0.14, s * 0.34, s * 0.03); ctx.fill();
      rr(ctx, s * 0.38, s * 0.14, s * 0.14, s * 0.34, s * 0.03); ctx.fill();
      // turbine
      ctx.save(); ctx.translate(s * 0.66, s * 0.62); ctx.rotate(((b && b._t) || 0) * 3);
      ctx.fillStyle = THEME.power;
      for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); rr(ctx, -s * 0.04, -s * 0.2, s * 0.08, s * 0.18, s * 0.02); ctx.fill(); }
      ctx.beginPath(); ctx.arc(0, 0, s * 0.06, 0, 7); ctx.fill();
      ctx.restore();
      bolts(ctx, s);
    },
  },
  {
    key: 'reactor_aether', name: 'Aether Reactor', category: 'power', w: 3, h: 3,
    cost: { credits: 260, superconductor: 4, aether_crystal: 6, composite_plate: 4 }, power: 1400, heat: 0,
    hp: 400, isGenerator: true, fuel: null, tech: 'aether_reactor',
    desc: 'The pinnacle of the grid: enormous, clean, fuel-free power that never raises Threat. Your endgame backbone.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#241c38', '#4a3a72');
      // hex core
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 - Math.PI / 2;
        const x = s * 0.5 + Math.cos(a) * s * 0.26, y = s * 0.5 + Math.sin(a) * s * 0.26;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = AETHER; ctx.fill();
      const g = 0.5 + 0.5 * Math.sin(((b && b._t) || 0) * 3);
      ctx.strokeStyle = `rgba(185,166,255,${0.4 + 0.5 * g})`;
      ctx.lineWidth = Math.max(1, s * 0.03);
      for (const rad of [0.34, 0.42]) { ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * rad, 0, 7); ctx.stroke(); }
      ctx.fillStyle = '#f0eaff';
      ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * (0.08 + 0.03 * g), 0, 7); ctx.fill();
    },
  },
  {
    key: 'accumulator_big', name: 'Capacitor Bank', category: 'power', w: 2, h: 2,
    cost: { credits: 60, battery: 4, steel_frame: 2 }, power: 0, heat: 0, hp: 180,
    isAccumulator: true, storeMJ: 160,
    desc: 'A dense energy store (160 MJ) — soaks up surplus and rides out long brownouts far better than a single Accumulator.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#24303f', '#3f5168');
      ctx.fillStyle = THEME.power;
      for (const gx of [0.16, 0.42, 0.68]) { rr(ctx, s * gx, s * 0.2, s * 0.16, s * 0.6, s * 0.04); ctx.fill(); }
      ctx.fillStyle = '#0d1017';
      for (const gx of [0.16, 0.42, 0.68]) { ctx.fillRect(s * (gx + 0.02), s * 0.3, s * 0.12, s * 0.07); ctx.fillRect(s * (gx + 0.02), s * 0.62, s * 0.12, s * 0.07); }
    },
  },

  // ---------------------------------------------------------------- Military: turrets
  {
    key: 'turret_railgun', name: 'Railgun Emplacement', category: 'military', w: 2, h: 2,
    cost: { credits: 90, steel_frame: 4, processor: 2 }, power: -70, heat: 1.2, hp: 380,
    isTurret: true, range: 17, dps: 72, atkInterval: 2.2, targets: 'ground', splashRadius: 0, tech: 'railguns',
    desc: 'Extreme range, slow cadence, devastating single hits — deletes tanks and giants. Feed Kinetic/APFSDS to punch armour.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#2a3340', '#43566b');
      ctx.fillStyle = '#4a5568';
      ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.22, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(s * 0.5, s * 0.5);
      ctx.rotate((b && b._aim != null) ? b._aim : -0.35);
      // long twin rails
      ctx.fillStyle = '#161d27'; rr(ctx, 0, -s * 0.09, s * 0.52, s * 0.06, s * 0.02); ctx.fill();
      rr(ctx, 0, s * 0.03, s * 0.52, s * 0.06, s * 0.02); ctx.fill();
      ctx.fillStyle = THEME.accent; rr(ctx, s * 0.44, -s * 0.04, s * 0.1, s * 0.08, s * 0.02); ctx.fill();
      ctx.restore();
      ctx.fillStyle = theme.friendly; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.07, 0, 7); ctx.fill();
    },
  },
  {
    key: 'turret_flak', name: 'Flak Cannon', category: 'military', w: 2, h: 2,
    cost: { credits: 50, steel_frame: 2, circuit: 4 }, power: -35, heat: 0.8, hp: 300,
    isTurret: true, range: 11, dps: 40, atkInterval: 0.8, targets: 'both', splashRadius: 1.4, tech: 'munitions',
    desc: 'Anti-air specialist with a small burst radius. Feed Flak Shells (×2 vs flyers) to shred air packs.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#2a3538', '#43606b');
      ctx.fillStyle = '#4a5f68';
      ctx.beginPath(); ctx.arc(s * 0.5, s * 0.56, s * 0.22, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(s * 0.5, s * 0.56);
      ctx.rotate((b && b._aim != null) ? b._aim : -1.1);
      ctx.fillStyle = '#18222a';
      for (const off of [-0.06, 0.06]) { rr(ctx, 0, off * s - s * 0.02, s * 0.34, s * 0.05, s * 0.02); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = THEME.accent; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.56, s * 0.06, 0, 7); ctx.fill();
    },
  },
  {
    key: 'turret_mortar', name: 'Siege Mortar', category: 'military', w: 2, h: 2,
    cost: { credits: 80, steel_frame: 3, composite_plate: 2 }, power: -50, heat: 1.4, hp: 300,
    isTurret: true, range: 19, dps: 58, atkInterval: 2.6, targets: 'ground', splashRadius: 3.2, tech: 'siege_ordnance',
    desc: 'Lobs slow, huge-splash shells at extreme range — flattens tightly packed swarms. Incendiary makes it brutal vs chaff.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#33302a', '#5a5240');
      // heavy base
      ctx.fillStyle = '#20242a';
      rr(ctx, s * 0.26, s * 0.5, s * 0.48, s * 0.3, s * 0.05); ctx.fill();
      // fat short tube angled up
      ctx.save(); ctx.translate(s * 0.5, s * 0.58); ctx.rotate(-0.9);
      ctx.fillStyle = '#161d24'; rr(ctx, -s * 0.09, -s * 0.4, s * 0.18, s * 0.42, s * 0.05); ctx.fill();
      ctx.fillStyle = '#2a3340'; ctx.beginPath(); ctx.arc(0, -s * 0.4, s * 0.09, 0, 7); ctx.fill();
      ctx.restore();
      bolts(ctx, s);
    },
  },
  {
    key: 'turret_gatling', name: 'Gatling Turret', category: 'military', w: 2, h: 2,
    cost: { credits: 55, gear: 6, circuit: 3 }, power: -45, heat: 1.2, hp: 260,
    isTurret: true, range: 7, dps: 62, atkInterval: 0.12, targets: 'both', splashRadius: 0, tech: 'munitions',
    desc: 'Short range, blistering fire rate, tiny per-shot hits — chews through swarms and chips armour to nothing.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#2a3040', '#43506b');
      ctx.fillStyle = '#4a5568';
      ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.2, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(s * 0.5, s * 0.5);
      ctx.rotate((b && b._aim != null) ? b._aim : -0.3);
      // barrel cluster
      ctx.fillStyle = '#161d27';
      for (const off of [-0.08, 0, 0.08]) { rr(ctx, s * 0.14, off * s - s * 0.02, s * 0.28, s * 0.045, s * 0.02); ctx.fill(); }
      ctx.fillStyle = '#5a6b80'; ctx.beginPath(); ctx.arc(s * 0.14, 0, s * 0.09, 0, 7); ctx.fill();
      ctx.restore();
      ctx.fillStyle = theme.friendly; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.055, 0, 7); ctx.fill();
    },
  },

  // ---------------------------------------------------------------- Military: wall + gate
  {
    key: 'wall_heavy', name: 'Reinforced Bulwark', category: 'military', w: 1, h: 1,
    cost: { credits: 14, composite_plate: 1 }, power: 0, heat: 0, hp: 2000, isWall: true, tech: 'plating',
    desc: 'A composite-armoured barricade — over three times the health of a Barricade. Anchors a killbox.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#3f4757', '#657189');
      ctx.fillStyle = '#2a3140';
      ctx.fillRect(s * 0.14, s * 0.14, s * 0.34, s * 0.34);
      ctx.fillRect(s * 0.52, s * 0.14, s * 0.34, s * 0.34);
      ctx.fillRect(s * 0.14, s * 0.52, s * 0.34, s * 0.34);
      ctx.fillRect(s * 0.52, s * 0.52, s * 0.34, s * 0.34);
      ctx.strokeStyle = '#8590a4'; ctx.lineWidth = Math.max(1, s * 0.03);
      ctx.strokeRect(s * 0.1, s * 0.1, s * 0.8, s * 0.8);
      bolts(ctx, s, '#20262f');
    },
  },
  {
    key: 'gate_big', name: 'Staging Gate', category: 'military', w: 3, h: 3,
    cost: { credits: 90, steel_frame: 4, circuit: 4 }, power: -80, heat: 1.5, hp: 650, isGate: true, tech: 'logistics2',
    desc: 'A wide, hardened Deployment Gate: more belt frontage to feed pods and far tougher — a durable forward staging point.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#2a2438', '#5a4a7a');
      ctx.strokeStyle = theme.frontier;
      ctx.lineWidth = Math.max(1.5, s * 0.055);
      ctx.beginPath();
      ctx.moveTo(s * 0.16, s * 0.84);
      ctx.lineTo(s * 0.16, s * 0.42);
      ctx.arc(s * 0.5, s * 0.42, s * 0.34, Math.PI, 0);
      ctx.lineTo(s * 0.84, s * 0.84);
      ctx.stroke();
      const g = 0.5 + 0.5 * Math.sin(((b && b._t) || 0) * 3);
      ctx.fillStyle = `rgba(255,152,56,${0.18 + 0.14 * g})`;
      ctx.fillRect(s * 0.2, s * 0.42, s * 0.6, s * 0.42);
      ctx.strokeStyle = theme.frontier; ctx.lineWidth = Math.max(1, s * 0.02);
      for (const fx of [0.36, 0.5, 0.64]) { ctx.beginPath(); ctx.moveTo(s * fx, s * 0.44); ctx.lineTo(s * fx, s * 0.82); ctx.stroke(); }
    },
  },

  // ---------------------------------------------------------------- Production: lab tier
  {
    key: 'lab_mk2', name: 'Quantum Lab', category: 'production', w: 2, h: 2,
    cost: { credits: 80, processor: 2, adv_circuit: 2 }, power: -80, heat: 0.6, hp: 240, isLab: true, tech: 'processors',
    desc: 'A compact, low-heat research lab: same throughput per lab as a Research Lab but half the footprint and a fraction of the heat, so you can pack in research without spiking Threat.',
    draw(ctx, s, b, theme) {
      theme = theme || THEME;
      plate(ctx, s, '#232f2c', '#3c5a52');
      ctx.fillStyle = THEME.research; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.22, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#0d1017'; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.1, 0, 7); ctx.fill();
      // orbiting electrons (quantum)
      ctx.strokeStyle = THEME.research; ctx.lineWidth = Math.max(1, s * 0.025);
      const t = ((b && b._t) || 0);
      for (let k = 0; k < 3; k++) {
        ctx.save(); ctx.translate(s * 0.5, s * 0.5); ctx.rotate(k * Math.PI / 3 + t * 0.4);
        ctx.beginPath(); ctx.ellipse(0, 0, s * 0.3, s * 0.11, 0, 0, 7); ctx.stroke();
        ctx.fillStyle = '#eafff4';
        ctx.beginPath(); ctx.arc(Math.cos(t * 2 + k) * s * 0.3, Math.sin(t * 2 + k) * s * 0.11, s * 0.03, 0, 7); ctx.fill();
        ctx.restore();
      }
    },
  },
];

// =====================================================================================
// RECIPES — deeper chains + tiers. machine ∈ { smelter, assembler, chemplant, unit_assembler }.
// Ratios kept Factorio-like: bulk/tier recipes cost deeper inputs for better throughput.
// =====================================================================================
export const EXTRA_RECIPES = [
  // ---- Smelting / refining ----
  { id: 'refine_aether', machine: 'smelter', time: 3.5, in: { aether_ore: 2 }, out: { aether_crystal: 1 }, tech: 'aether_refining' },
  { id: 'refine_coke',   machine: 'smelter', time: 1.8, in: { carbon_ore: 2 }, out: { coke: 3 }, tech: 'chemistry' },

  // ---- Structural materials ----
  { id: 'cast_concrete',  machine: 'assembler', time: 1.6, in: { silicon_wafer: 1, ferron_plate: 1 }, out: { concrete: 2 } },
  { id: 'make_composite', machine: 'assembler', time: 3.5, in: { steel_frame: 2, plastic: 2, concrete: 1 }, out: { composite_plate: 1 }, tech: 'plating' },

  // ---- Components ----
  { id: 'make_motor',        machine: 'assembler', time: 1.2, in: { steel_frame: 1, gear: 1, cuprum_wire: 2 }, out: { motor: 1 }, tech: 'steel' },
  { id: 'make_battery',      machine: 'chemplant', time: 1.5, in: { cuprum_plate: 1, plastic: 1 }, out: { battery: 1 }, tech: 'chemistry' },
  { id: 'make_gear_steel',   machine: 'assembler', time: 0.8, in: { steel_frame: 1 }, out: { gear: 3 }, tech: 'steel' },
  { id: 'make_adv_circuit_bulk', machine: 'assembler', time: 4.0, in: { circuit: 3, plastic: 3, silicon_wafer: 1 }, out: { adv_circuit: 2 }, tech: 'processors' },
  { id: 'make_superconductor', machine: 'assembler', time: 6.0, in: { adv_circuit: 2, battery: 1, aether_crystal: 1 }, out: { superconductor: 1 }, tech: 'aether_refining' },

  // ---- Chemistry (bulk) ----
  { id: 'make_plastic_bulk',    machine: 'chemplant', time: 1.8, in: { coke: 2 }, out: { plastic: 5 }, tech: 'chemistry' },
  { id: 'make_incendiary_adv',  machine: 'chemplant', time: 2.0, in: { plastic: 3, coke: 2, silicon_wafer: 1 }, out: { incendiary_gel: 5 }, tech: 'chemistry' },

  // ---- Munitions (bulk / premium) ----
  { id: 'make_kinetic_bulk', machine: 'assembler', time: 1.6, in: { steel_frame: 1, gear: 2 }, out: { kinetic_round: 5 }, tech: 'steel' },
  { id: 'make_flak_bulk',    machine: 'assembler', time: 2.4, in: { steel_frame: 2, adv_circuit: 1 }, out: { flak_shell: 6 }, tech: 'chemistry' },
  { id: 'make_apfsds',       machine: 'assembler', time: 2.0, in: { steel_frame: 1, kinetic_round: 2, adv_circuit: 1 }, out: { apfsds_round: 2 }, tech: 'ballistics' },

  // ---- Science (alternate high-tier routes into the EXISTING packs the labs consume) ----
  { id: 'make_sci_mil2',  machine: 'assembler', time: 5.0, in: { composite_plate: 1, apfsds_round: 1 }, out: { science_mil: 2 }, tech: 'ballistics' },
  { id: 'make_sci_chem2', machine: 'assembler', time: 7.0, in: { superconductor: 1, battery: 1 }, out: { science_chem: 3 }, tech: 'aether_refining' },
];
