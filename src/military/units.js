// Unit registry (the Mechabellum layer). Each unit is defined by the FOUR COUNTER AXES so the
// rock-paper-scissors emerges rather than being scripted (see DESIGN.md §6):
//   targets (ground/air/both) × damage (single/splash/ramp/dot/multi) × range × defense (hp/armor/shield)
// Each player-buildable unit auto-registers a Unit Pod item and a unit_assembler recipe.
// Additive EXTRA_UNITS (roster.js) merge in for parallel roster expansion.
import { EXTRA_UNITS } from './roster.js';
import { registerItem } from '../factory/items.js';
import { registerRecipe } from '../factory/recipes.js';
import { THEME } from '../core/config.js';

const RANGE_TILES = { melee: 0.9, short: 3, med: 5.5, long: 8.5, vlong: 12 };

function tint(team) {
  return team === 'enemy'
    ? { main: '#ff6a5d', dark: '#8f2a24', glow: '#ffb0a8' }
    : { main: '#4fd0ff', dark: '#1e6f9e', glow: '#bfeeff' };
}

const BASE_UNITS = [
  // ---------- Chaff (cheap swarm) ----------
  {
    key: 'crawler', name: 'Crawler', faction: 'ironclad', role: 'chaff', cost: 60,
    hp: 60, armor: 0, shield: 0, speed: 3.0, targets: 'ground', damage: 'single', range: 'melee',
    dps: 20, atkInterval: 0.5, splashRadius: 0, packSize: 5,
    build: { time: 2.2, in: { ferron_plate: 2, gear: 1 } },
    upgrades: ['acid', 'loose_formation', 'mass_produce'],
    desc: 'Cheap melee swarm. Drowns expensive single-target units and flanks the backline. Melts to splash.',
    draw: (ctx, s, team) => {
      const c = tint(team);
      ctx.fillStyle = c.dark;
      for (let i = -1; i <= 1; i += 2) {
        ctx.lineWidth = s * 0.06; ctx.strokeStyle = c.dark;
        ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.5); ctx.lineTo(s * 0.5 + i * s * 0.4, s * 0.28); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.5); ctx.lineTo(s * 0.5 + i * s * 0.4, s * 0.72); ctx.stroke();
      }
      ctx.fillStyle = c.main;
      ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.5, s * 0.22, s * 0.16, 0, 0, 7); ctx.fill();
      ctx.fillStyle = c.glow;
      ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.06, 0, 7); ctx.fill();
    },
  },
  {
    key: 'fang', name: 'Fang', faction: 'ironclad', role: 'chaff', cost: 70,
    hp: 55, armor: 0, shield: 0, speed: 1.9, targets: 'ground', damage: 'single', range: 'short',
    dps: 16, atkInterval: 0.35, splashRadius: 0, packSize: 4,
    build: { time: 2.4, in: { ferron_plate: 1, cuprum_wire: 3 } },
    upgrades: ['energy_shield', 'anti_air', 'ignition'],
    desc: 'Ranged infantry chaff. With an Energy Shield tech, absurdly tanky vs single hits. Anti-Air tech makes it a cheap flak wall.',
    draw: (ctx, s, team) => {
      const c = tint(team);
      ctx.fillStyle = c.main;
      rr2(ctx, s * 0.34, s * 0.36, s * 0.32, s * 0.4, s * 0.06); ctx.fill();
      ctx.fillStyle = c.dark;
      ctx.fillRect(s * 0.6, s * 0.44, s * 0.28, s * 0.08);
      ctx.fillStyle = c.glow;
      ctx.beginPath(); ctx.arc(s * 0.46, s * 0.3, s * 0.1, 0, 7); ctx.fill();
    },
  },
  // ---------- Line / flex ----------
  {
    key: 'arclight', name: 'Arclight', faction: 'ironclad', role: 'line', cost: 120,
    hp: 190, armor: 2, shield: 0, speed: 1.4, targets: 'both', damage: 'splash', range: 'med',
    dps: 34, atkInterval: 0.9, splashRadius: 1.4, packSize: 1,
    build: { time: 4, in: { steel_frame: 1, circuit: 2, kinetic_round: 1 } },
    upgrades: ['charged_shot', 'range', 'reinforced'],
    desc: 'Light splash. Shreds chaff and light air. The clean answer to swarms — but weak against giants.',
    draw: (ctx, s, team) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr2(ctx, s * 0.26, s * 0.5, s * 0.48, s * 0.28, s * 0.06); ctx.fill();
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.46, s * 0.22, Math.PI, 0); ctx.fill();
      ctx.fillStyle = c.glow;
      for (let i = -1; i <= 1; i++) { ctx.fillRect(s * 0.5 + i * s * 0.14 - s * 0.02, s * 0.26, s * 0.04, s * 0.16); }
    },
  },
  {
    key: 'mustang', name: 'Mustang', faction: 'ironclad', role: 'line', cost: 120,
    hp: 150, armor: 1, shield: 0, speed: 2.6, targets: 'both', damage: 'single', range: 'long',
    dps: 30, atkInterval: 0.18, splashRadius: 0, packSize: 2,
    build: { time: 4.5, in: { steel_frame: 1, gear: 2, kinetic_round: 2 } },
    upgrades: ['range', 'he_ammo', 'aerial_spec', 'missile_intercept'],
    desc: 'Fast hover tank with rapid cannons — the flex workhorse. Rapid fire shreds shields; strong vs air. Fears heavy splash.',
    draw: (ctx, s, team) => {
      const c = tint(team);
      ctx.fillStyle = c.main; rr2(ctx, s * 0.24, s * 0.38, s * 0.52, s * 0.3, s * 0.08); ctx.fill();
      ctx.fillStyle = c.dark;
      ctx.fillRect(s * 0.66, s * 0.42, s * 0.28, s * 0.06);
      ctx.fillRect(s * 0.66, s * 0.54, s * 0.28, s * 0.06);
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.4, s * 0.53, s * 0.09, 0, 7); ctx.fill();
    },
  },
  // ---------- Artillery ----------
  {
    key: 'marksman', name: 'Marksman', faction: 'ironclad', role: 'artillery', cost: 130,
    hp: 90, armor: 0, shield: 0, speed: 1.1, targets: 'ground', damage: 'single', range: 'vlong',
    dps: 90, atkInterval: 2.4, splashRadius: 0, packSize: 1,
    build: { time: 5, in: { steel_frame: 2, circuit: 3 } },
    upgrades: ['emp_shot', 'elite', 'range'],
    desc: 'Slow, very-long-range sniper. Deletes giants and high-value targets — but wastes its shot on cheap swarms.',
    draw: (ctx, s, team) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr2(ctx, s * 0.3, s * 0.42, s * 0.3, s * 0.34, s * 0.05); ctx.fill();
      ctx.fillStyle = c.main; ctx.fillRect(s * 0.44, s * 0.2, s * 0.44, s * 0.07);
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.44, s * 0.5, s * 0.1, 0, 7); ctx.fill();
    },
  },
  {
    key: 'stormcaller', name: 'Stormcaller', faction: 'ironclad', role: 'artillery', cost: 220,
    hp: 170, armor: 0, shield: 0, speed: 1.0, targets: 'ground', damage: 'splash', range: 'long',
    dps: 48, atkInterval: 1.8, splashRadius: 2.2, packSize: 1,
    build: { time: 6, in: { steel_frame: 2, circuit: 2, kinetic_round: 3 } },
    upgrades: ['he_ammo', 'emp', 'range'],
    desc: 'Rocket artillery with big AoE. Erases clustered chaff and stationary giants. Vulnerable to fast flankers reaching the backline.',
    draw: (ctx, s, team) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr2(ctx, s * 0.24, s * 0.46, s * 0.52, s * 0.3, s * 0.06); ctx.fill();
      ctx.fillStyle = c.main;
      for (let i = 0; i < 3; i++) ctx.fillRect(s * (0.3 + i * 0.15), s * 0.28, s * 0.09, s * 0.24);
      ctx.fillStyle = c.glow; ctx.fillRect(s * 0.3, s * 0.28, s * 0.39, s * 0.05);
    },
  },
  // ---------- Tank / diver ----------
  {
    key: 'steelball', name: 'Steel Ball', faction: 'ironclad', role: 'tank', cost: 220,
    hp: 520, armor: 6, shield: 0, speed: 2.3, targets: 'ground', damage: 'single', range: 'melee',
    dps: 60, atkInterval: 0.8, splashRadius: 0, packSize: 1,
    build: { time: 6.5, in: { steel_frame: 4, gear: 3 } },
    upgrades: ['energy_absorb', 'magnetic', 'range'],
    desc: 'Fast tanky bruiser that dives past the front to crush artillery and giants. Bogged down and kited by swarms; countered by Scorpion-types.',
    draw: (ctx, s, team) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.34, 0, 7); ctx.fill();
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.24, 0, 7); ctx.fill();
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.1, 0, 7); ctx.fill();
    },
  },
  // ---------- Giant ----------
  {
    key: 'meltingpoint', name: 'Melting Point', faction: 'ironclad', role: 'giant', cost: 400,
    hp: 900, armor: 8, shield: 0, speed: 0.8, targets: 'ground', damage: 'ramp', range: 'long',
    dps: 40, atkInterval: 0.2, splashRadius: 0, packSize: 1, rampMax: 6, rampRate: 0.6,
    build: { time: 10, in: { steel_frame: 8, adv_circuit: 3, processor: 1 } },
    upgrades: ['range', 'energy_absorb', 'emp', 'diffusion'],
    desc: 'Energy beam that ramps hotter the longer it burns one target — the universal giant-killer. Distracted and swarmed by cheap chaff.',
    draw: (ctx, s, team) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr2(ctx, s * 0.22, s * 0.3, s * 0.5, s * 0.5, s * 0.08); ctx.fill();
      ctx.fillStyle = c.main; rr2(ctx, s * 0.3, s * 0.24, s * 0.3, s * 0.24, s * 0.05); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(s * 0.66, s * 0.42, s * 0.28, s * 0.09);
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.44, s * 0.36, s * 0.07, 0, 7); ctx.fill();
    },
  },

  // ================= ENEMY: THE RIFT =================
  {
    key: 'rift_crawler', name: 'Rift Crawler', faction: 'rift', role: 'chaff', cost: 0,
    hp: 55, armor: 0, shield: 0, speed: 3.1, targets: 'ground', damage: 'single', range: 'melee',
    dps: 18, atkInterval: 0.5, splashRadius: 0, packSize: 6, enemy: true,
    draw: (ctx, s) => drawRift(ctx, s, 'crawler'),
  },
  {
    key: 'rift_stinger', name: 'Rift Stinger', faction: 'rift', role: 'air', cost: 0,
    hp: 80, armor: 0, shield: 0, speed: 2.8, targets: 'both', damage: 'single', range: 'short',
    dps: 22, atkInterval: 0.5, splashRadius: 0, packSize: 3, enemy: true, flying: true,
    draw: (ctx, s) => drawRift(ctx, s, 'stinger'),
  },
  {
    key: 'rift_lancer', name: 'Rift Lancer', faction: 'rift', role: 'line', cost: 0,
    hp: 150, armor: 2, shield: 0, speed: 1.6, targets: 'ground', damage: 'single', range: 'med',
    dps: 30, atkInterval: 0.7, splashRadius: 0, packSize: 2, enemy: true,
    draw: (ctx, s) => drawRift(ctx, s, 'lancer'),
  },
  {
    key: 'rift_brute', name: 'Rift Brute', faction: 'rift', role: 'tank', cost: 0,
    hp: 620, armor: 6, shield: 0, speed: 1.5, targets: 'ground', damage: 'single', range: 'melee',
    dps: 70, atkInterval: 0.9, splashRadius: 0, packSize: 1, enemy: true,
    draw: (ctx, s) => drawRift(ctx, s, 'brute'),
  },
  {
    key: 'rift_spewer', name: 'Rift Spewer', faction: 'rift', role: 'artillery', cost: 0,
    hp: 200, armor: 0, shield: 0, speed: 1.0, targets: 'ground', damage: 'splash', range: 'long',
    dps: 44, atkInterval: 1.7, splashRadius: 2.0, packSize: 1, enemy: true,
    draw: (ctx, s) => drawRift(ctx, s, 'spewer'),
  },
  {
    key: 'rift_colossus', name: 'Rift Colossus', faction: 'rift', role: 'giant', cost: 0,
    hp: 1400, armor: 10, shield: 0, speed: 0.75, targets: 'both', damage: 'splash', range: 'med',
    dps: 60, atkInterval: 1.2, splashRadius: 1.8, packSize: 1, enemy: true,
    draw: (ctx, s) => drawRift(ctx, s, 'colossus'),
  },
];

// rounded-rect helper local to unit art
function rr2(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Shared corrupted-machine art for Rift enemies.
function drawRift(ctx, s, shape) {
  const main = '#ff6a5d', dark = '#7a1f1a', glow = '#ffd08a';
  ctx.fillStyle = dark;
  if (shape === 'crawler') {
    for (let i = -1; i <= 1; i += 2) {
      ctx.lineWidth = s * 0.07; ctx.strokeStyle = dark;
      ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.5); ctx.lineTo(s * 0.5 + i * s * 0.42, s * 0.24); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.5); ctx.lineTo(s * 0.5 + i * s * 0.42, s * 0.76); ctx.stroke();
    }
    ctx.fillStyle = main; ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.5, s * 0.2, s * 0.15, 0, 0, 7); ctx.fill();
  } else if (shape === 'stinger') {
    ctx.fillStyle = main;
    ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.28); ctx.lineTo(s * 0.8, s * 0.6); ctx.lineTo(s * 0.5, s * 0.52); ctx.lineTo(s * 0.2, s * 0.6); ctx.closePath(); ctx.fill();
  } else if (shape === 'brute' || shape === 'colossus') {
    const sz = shape === 'colossus' ? 0.42 : 0.32;
    ctx.fillStyle = dark; rr2(ctx, s * (0.5 - sz), s * (0.5 - sz), s * sz * 2, s * sz * 2, s * 0.1); ctx.fill();
    ctx.fillStyle = main; rr2(ctx, s * (0.5 - sz * 0.6), s * (0.5 - sz * 0.6), s * sz * 1.2, s * sz * 1.2, s * 0.06); ctx.fill();
  } else if (shape === 'spewer') {
    ctx.fillStyle = dark; rr2(ctx, s * 0.26, s * 0.4, s * 0.48, s * 0.36, s * 0.08); ctx.fill();
    ctx.fillStyle = main; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.42, s * 0.16, Math.PI, 0); ctx.fill();
  } else { // lancer
    ctx.fillStyle = dark; rr2(ctx, s * 0.3, s * 0.36, s * 0.34, s * 0.4, s * 0.06); ctx.fill();
    ctx.fillStyle = main; ctx.fillRect(s * 0.6, s * 0.44, s * 0.3, s * 0.07);
  }
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(s * 0.5, s * 0.48, s * 0.06, 0, 7); ctx.fill();
}

export const UNITS = Object.create(null);

function normalizeUnit(d) {
  const u = {
    faction: 'ironclad', role: 'line', cost: 100, hp: 100, armor: 0, shield: 0, speed: 1.5,
    targets: 'ground', damage: 'single', range: 'med', splashRadius: 0, packSize: 1,
    dps: 20, atkInterval: 0.6, upgrades: [], flying: false, enemy: false, desc: '',
    draw() {}, ...d,
  };
  u.rangeTiles = d.rangeTiles != null ? d.rangeTiles : (RANGE_TILES[u.range] || 5);
  u.damagePerHit = u.dps * u.atkInterval;
  u.pod = 'pod_' + u.key;
  return u;
}

export function registerUnit(def) {
  const u = normalizeUnit(def);
  UNITS[u.key] = u;
  // Player-buildable units get a Pod item + a unit_assembler recipe.
  if (!u.enemy && u.build) {
    registerItem({
      key: u.pod, name: u.name + ' Pod', category: 'pod', color: tint('player').main, tier: 3,
      unit: u.key,
    });
    registerRecipe({
      id: 'pod_' + u.key, machine: 'unit_assembler', time: u.build.time,
      in: u.build.in, out: { [u.pod]: 1 }, tech: u.tech || null, unit: u.key,
    });
  }
  return u;
}

for (const d of BASE_UNITS) registerUnit(d);
for (const d of (EXTRA_UNITS || [])) registerUnit(d);

export function getUnit(key) {
  return UNITS[key];
}

export function playerUnits(faction) {
  const out = [];
  for (const k in UNITS) {
    const u = UNITS[k];
    if (u.enemy) continue;
    if (faction && u.faction !== faction && u.faction !== 'common') continue;
    out.push(u);
  }
  return out;
}

export function enemyUnits() {
  const out = [];
  for (const k in UNITS) if (UNITS[k].enemy) out.push(UNITS[k]);
  return out;
}
