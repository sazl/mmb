// Building registry + procedural art. Sim behavior is keyed on `key`; the factory/combat sims
// read fields like `craft`, `power`, `heat`, `mineRate`, `range`, etc. Machines auto-connect to
// adjacent belts (Mindustry-style: a belt pointing into a machine feeds it; outputs push onto a
// free adjacent belt). Additive EXTRA_BUILDINGS (catalog.js) merge in without editing this file.
import { EXTRA_BUILDINGS } from './catalog.js';
import { THEME } from '../core/config.js';

// ---- small procedural-art helpers (draw in a 0..s pixel box) ----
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

// team: pass THEME.friendly for player buildings.
const BASE_BUILDINGS = [
  {
    key: 'core', name: 'Command Core', category: 'core', w: 4, h: 4,
    cost: { credits: 0 }, power: 300, heat: 0, hp: 1000, unremovable: true,
    desc: 'The heart of your base. Provides 300W of baseline power. If it falls, you lose.',
    draw(ctx, s, b, theme) {
      plate(ctx, s, '#1c2740', '#3d5a86');
      ctx.fillStyle = theme.friendlyDark;
      rr(ctx, s * 0.18, s * 0.18, s * 0.64, s * 0.64, s * 0.08); ctx.fill();
      ctx.fillStyle = theme.friendly;
      ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.2, 0, 7); ctx.fill();
      ctx.fillStyle = '#eaf6ff';
      ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.09, 0, 7); ctx.fill();
    },
  },
  {
    key: 'miner', name: 'Mining Drill', category: 'mining', w: 3, h: 3,
    cost: { credits: 25 }, power: -30, heat: 1.4, hp: 180, needsOre: true,
    mineRate: 1.6, hotkey: '1',
    desc: 'Extracts ore from the patch beneath it and pushes it onto an adjacent belt. Ore patches deplete — expand outward.',
    draw(ctx, s, b, theme) {
      plate(ctx, s, '#3a2f24', '#5a4632');
      ctx.fillStyle = '#c8a15a';
      rr(ctx, s * 0.3, s * 0.14, s * 0.4, s * 0.5, s * 0.06); ctx.fill();
      // drill head
      ctx.fillStyle = '#20242a';
      ctx.beginPath();
      ctx.moveTo(s * 0.38, s * 0.6); ctx.lineTo(s * 0.62, s * 0.6); ctx.lineTo(s * 0.5, s * 0.86); ctx.closePath();
      ctx.fill();
      bolts(ctx, s);
    },
  },
  {
    key: 'belt', name: 'Conveyor Belt', category: 'logistics', w: 1, h: 1,
    cost: { credits: 2 }, power: -1, heat: 0, hp: 40, isBelt: true, speed: 2.2, hotkey: 'b',
    desc: 'Moves items — and unit pods — one tile per step in its facing direction. Belts are your supply lines AND your reinforcement routes.',
    draw(ctx, s, b, theme) {
      ctx.fillStyle = THEME.belt;
      rr(ctx, 0, s * 0.08, s, s * 0.84, s * 0.1); ctx.fill();
      // direction chevrons
      ctx.strokeStyle = THEME.beltArrow;
      ctx.lineWidth = Math.max(1, s * 0.08);
      ctx.lineCap = 'round';
      for (let i = 0; i < 2; i++) {
        const x = s * (0.28 + i * 0.34);
        ctx.beginPath();
        ctx.moveTo(x - s * 0.12, s * 0.32);
        ctx.lineTo(x + s * 0.05, s * 0.5);
        ctx.lineTo(x - s * 0.12, s * 0.68);
        ctx.stroke();
      }
    },
  },
  {
    key: 'smelter', name: 'Smelter', category: 'production', w: 2, h: 2,
    cost: { credits: 20 }, power: -60, heat: 2.2, hp: 200, craft: 'smelter', speed: 1.4, hotkey: '2',
    desc: 'Smelts raw ore into plates, wafers, and coke. Feed ore in via belt; plates come out the other side.',
    draw(ctx, s, b, theme) {
      plate(ctx, s, '#332a2a', '#553c3c');
      ctx.fillStyle = '#1a1414';
      rr(ctx, s * 0.24, s * 0.24, s * 0.52, s * 0.52, s * 0.08); ctx.fill();
      const glow = 0.5 + 0.5 * Math.sin((b && b._t || 0) * 4);
      ctx.fillStyle = `rgba(255,${120 + 80 * glow | 0},40,${0.55 + 0.35 * glow})`;
      ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.16, 0, 7); ctx.fill();
      bolts(ctx, s);
    },
  },
  {
    key: 'assembler', name: 'Assembler', category: 'production', w: 3, h: 3,
    cost: { credits: 40 }, power: -90, heat: 2, hp: 260, craft: 'assembler', speed: 0.85, hotkey: '3',
    desc: 'Crafts components, munitions, and science packs from a chosen recipe. The workhorse of your factory.',
    draw(ctx, s, b, theme) {
      plate(ctx, s, '#26303f', '#3f5168');
      ctx.fillStyle = '#4a6fa5';
      rr(ctx, s * 0.2, s * 0.2, s * 0.6, s * 0.6, s * 0.08); ctx.fill();
      // rotating gear
      ctx.save();
      ctx.translate(s / 2, s / 2);
      ctx.rotate((b && b._t || 0) * 1.5);
      ctx.fillStyle = '#c9d4e0';
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        rr(ctx, -s * 0.05, -s * 0.24, s * 0.1, s * 0.12, s * 0.02); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(0, 0, s * 0.13, 0, 7); ctx.fill();
      ctx.fillStyle = '#26303f';
      ctx.beginPath(); ctx.arc(0, 0, s * 0.06, 0, 7); ctx.fill();
      ctx.restore();
    },
  },
  {
    key: 'chemplant', name: 'Chem Plant', category: 'production', w: 3, h: 2,
    cost: { credits: 55, gear: 5 }, power: -110, heat: 3, hp: 240, craft: 'chemplant', speed: 1, tech: 'chemistry', hotkey: '4',
    desc: 'Processes plastics, advanced circuits, and incendiary gel. Unlocked by Chemistry.',
    draw(ctx, s, b, theme) {
      plate(ctx, s, '#22322c', '#38564a');
      ctx.fillStyle = '#2a3f38';
      for (let i = 0; i < 2; i++) {
        ctx.beginPath(); ctx.arc(s * (0.32 + i * 0.36), s * 0.5, s * 0.15, 0, 7); ctx.fill();
      }
      ctx.fillStyle = THEME.accent2;
      for (let i = 0; i < 2; i++) {
        ctx.beginPath(); ctx.arc(s * (0.32 + i * 0.36), s * 0.5, s * 0.06, 0, 7); ctx.fill();
      }
    },
  },
  {
    key: 'foundry', name: 'Unit Foundry', category: 'military', w: 3, h: 3,
    cost: { credits: 60, gear: 8 }, power: -120, heat: 3.5, hp: 300, craft: 'unit_assembler', speed: 1, hotkey: '5',
    desc: 'Manufactures Unit Pods — your army as physical goods. Route pods along belts to a Deployment Gate at the front.',
    draw(ctx, s, b, theme) {
      plate(ctx, s, '#2b2536', '#4a3d63');
      ctx.fillStyle = theme.friendlyDark;
      rr(ctx, s * 0.18, s * 0.18, s * 0.64, s * 0.64, s * 0.1); ctx.fill();
      ctx.fillStyle = theme.friendly;
      // a stylised mech head
      rr(ctx, s * 0.34, s * 0.3, s * 0.32, s * 0.26, s * 0.05); ctx.fill();
      ctx.fillStyle = '#0d1017';
      rr(ctx, s * 0.4, s * 0.37, s * 0.2, s * 0.06, s * 0.02); ctx.fill();
      ctx.fillStyle = theme.friendly;
      rr(ctx, s * 0.4, s * 0.6, s * 0.2, s * 0.14, s * 0.03); ctx.fill();
    },
  },
  {
    key: 'deploy_gate', name: 'Deployment Gate', category: 'military', w: 2, h: 2,
    cost: { credits: 45 }, power: -40, heat: 1, hp: 350, isGate: true, hotkey: '6',
    desc: 'Where belts meet the battlefield. Unit Pods arriving here hatch into live units that advance and fight. Its position sets where your army reinforces.',
    draw(ctx, s, b, theme) {
      plate(ctx, s, '#2a2438', '#5a4a7a');
      ctx.strokeStyle = theme.frontier;
      ctx.lineWidth = Math.max(1.5, s * 0.06);
      // gate arch
      ctx.beginPath();
      ctx.moveTo(s * 0.2, s * 0.82);
      ctx.lineTo(s * 0.2, s * 0.4);
      ctx.arc(s * 0.5, s * 0.4, s * 0.3, Math.PI, 0);
      ctx.lineTo(s * 0.8, s * 0.82);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,152,56,0.25)';
      ctx.fillRect(s * 0.24, s * 0.4, s * 0.52, s * 0.42);
    },
  },
  {
    key: 'lab', name: 'Research Lab', category: 'production', w: 3, h: 3,
    cost: { credits: 45, circuit: 5 }, power: -100, heat: 1.5, hp: 220, isLab: true, hotkey: '7',
    desc: 'Consumes science packs to generate research points. Build several to research faster.',
    draw(ctx, s, b, theme) {
      plate(ctx, s, '#25322f', '#3c5a52');
      ctx.fillStyle = THEME.research;
      ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(s * 0.5, s * 0.44, s * 0.2, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#0d1017';
      ctx.beginPath(); ctx.arc(s * 0.5, s * 0.44, s * 0.11, 0, 7); ctx.fill();
      ctx.strokeStyle = THEME.research; ctx.lineWidth = s * 0.03;
      ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.44, s * 0.3, s * 0.12, 0.6, 0, 7); ctx.stroke();
    },
  },
  {
    key: 'generator', name: 'Coke Generator', category: 'power', w: 2, h: 2,
    cost: { credits: 20 }, power: 220, heat: 4, hp: 160, isGenerator: true, fuel: 'coke', fuelRate: 0.25, hotkey: '8',
    desc: 'Burns coke to produce power. Power is a shared grid — if demand exceeds supply, every machine slows.',
    draw(ctx, s, b, theme) {
      plate(ctx, s, '#2f2a22', '#4a4030');
      ctx.fillStyle = '#1a1512';
      rr(ctx, s * 0.3, s * 0.16, s * 0.16, s * 0.3, s * 0.03); ctx.fill();
      ctx.fillStyle = THEME.power;
      ctx.beginPath();
      ctx.moveTo(s * 0.6, s * 0.2); ctx.lineTo(s * 0.48, s * 0.52);
      ctx.lineTo(s * 0.58, s * 0.52); ctx.lineTo(s * 0.46, s * 0.82);
      ctx.lineTo(s * 0.7, s * 0.44); ctx.lineTo(s * 0.58, s * 0.44); ctx.closePath();
      ctx.fill();
    },
  },
  {
    key: 'solar', name: 'Solar Array', category: 'power', w: 2, h: 2,
    cost: { credits: 30, circuit: 2 }, power: 80, heat: 0, hp: 120, isGenerator: true, fuel: null, hotkey: '9',
    desc: 'Clean, fuel-free power — but less than a generator, and it never emits heat (keeps the enemy calmer).',
    draw(ctx, s, b, theme) {
      plate(ctx, s, '#1e2a3a', '#2f4a6a');
      ctx.fillStyle = '#12406a';
      for (let gy = 0; gy < 2; gy++) for (let gx = 0; gx < 2; gx++) {
        rr(ctx, s * (0.16 + gx * 0.37), s * (0.16 + gy * 0.37), s * 0.3, s * 0.3, s * 0.02); ctx.fill();
      }
      ctx.strokeStyle = '#4a90d9'; ctx.lineWidth = s * 0.02;
      for (let gy = 0; gy < 2; gy++) for (let gx = 0; gx < 2; gx++) {
        ctx.strokeRect(s * (0.16 + gx * 0.37), s * (0.16 + gy * 0.37), s * 0.3, s * 0.3);
      }
    },
  },
  {
    key: 'accumulator', name: 'Accumulator', category: 'power', w: 1, h: 1,
    cost: { credits: 15, circuit: 1 }, power: 0, heat: 0, hp: 90, isAccumulator: true, storeMJ: 20,
    desc: 'Stores power to smooth spikes and survive brownouts. Buffers your grid.',
    draw(ctx, s, b, theme) {
      plate(ctx, s, '#26303f', '#3f5168');
      ctx.fillStyle = THEME.power;
      rr(ctx, s * 0.32, s * 0.2, s * 0.36, s * 0.6, s * 0.05); ctx.fill();
      ctx.fillStyle = '#0d1017';
      ctx.fillRect(s * 0.4, s * 0.32, s * 0.2, s * 0.12);
      ctx.fillRect(s * 0.4, s * 0.52, s * 0.2, s * 0.12);
    },
  },
  {
    key: 'turret', name: 'Autocannon Turret', category: 'military', w: 2, h: 2,
    cost: { credits: 30, gear: 3 }, power: -20, heat: 0.5, hp: 320, isTurret: true,
    range: 9, dps: 26, atkInterval: 0.5, targets: 'both', splashRadius: 0, hotkey: 'v',
    desc: 'Fixed defense. Feed it a munition (Kinetic/Flak/Incendiary) via an adjacent belt to change its damage type — the loadout is the counter.',
    draw(ctx, s, b, theme) {
      plate(ctx, s, '#2a3340', '#43566b');
      ctx.fillStyle = '#5a6b80';
      ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.24, 0, 7); ctx.fill();
      ctx.save();
      ctx.translate(s / 2, s / 2);
      ctx.rotate((b && b._aim != null) ? b._aim : -0.3);
      ctx.fillStyle = '#1a222e';
      rr(ctx, 0, -s * 0.06, s * 0.4, s * 0.12, s * 0.03); ctx.fill();
      ctx.restore();
      ctx.fillStyle = theme.friendly;
      ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.08, 0, 7); ctx.fill();
    },
  },
  {
    key: 'wall', name: 'Barricade', category: 'military', w: 1, h: 1,
    cost: { credits: 5 }, power: 0, heat: 0, hp: 600, isWall: true, hotkey: 'n',
    desc: 'Cheap, tough. Blocks and funnels the enemy advance. Build lines to channel them into your turrets.',
    draw(ctx, s, b, theme) {
      plate(ctx, s, '#3a4150', '#586277');
      ctx.fillStyle = '#2a303c';
      ctx.fillRect(s * 0.16, s * 0.16, s * 0.3, s * 0.3);
      ctx.fillRect(s * 0.54, s * 0.16, s * 0.3, s * 0.3);
      ctx.fillRect(s * 0.16, s * 0.54, s * 0.3, s * 0.3);
      ctx.fillRect(s * 0.54, s * 0.54, s * 0.3, s * 0.3);
    },
  },
];

export const BUILDINGS = Object.create(null);

function normalizeBuilding(d) {
  return {
    w: 1, h: 1, power: 0, heat: 0, hp: 100, cost: {}, category: 'production',
    draw() {}, ...d,
  };
}

export function registerBuilding(def) {
  BUILDINGS[def.key] = normalizeBuilding(def);
  return BUILDINGS[def.key];
}

for (const d of BASE_BUILDINGS) registerBuilding(d);
for (const d of (EXTRA_BUILDINGS || [])) registerBuilding(d);

export function getBuilding(key) {
  return BUILDINGS[key];
}

// Buildings available in the build menu, grouped by category, respecting tech.
export const BUILD_CATEGORIES = ['mining', 'logistics', 'production', 'power', 'military'];

export function buildableList(unlockedTech) {
  const out = [];
  for (const key in BUILDINGS) {
    const d = BUILDINGS[key];
    if (d.category === 'core') continue;
    if (d.hideFromMenu) continue;
    if (d.tech && unlockedTech && !unlockedTech.has(d.tech)) continue;
    out.push(d);
  }
  return out;
}
