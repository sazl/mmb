// EXTENSION ROSTER — additive unit definitions merged into military/units.js.
// This file is the seam for parallel military content work: units added here are registered
// into the UNITS registry (and get an auto-generated Unit Pod item) without editing units.js.
// Each entry follows the UnitDef schema in DESIGN.md §8 and normalizeUnit() in units.js.
//
// COUNTER LOGIC IS EMERGENT (see combat.js), not scripted:
//   shield>0 absorbs ONE hit of any size (great vs snipers, folds to rapid fire)
//   armor is a FLAT per-hit subtraction (folds to rapid chip, bad vs big alpha / ramp)
//   splash (splashRadius>0) hits a radius (beats swarms, -30% vs giants)
//   ramp grows while locked on one target (the giant-killer; chaff resets it)
//   targets 'air' can ONLY hit flyers; 'both' is flexible AA; 'ground' can't touch air
//   'multi'/'dot' units are paired with a small splashRadius so their chain/fire spreads.

// --- local art helpers (mirrors the tint()/rr2() pattern in units.js) -------------------------
function tint(team) {
  return team === 'enemy'
    ? { main: '#ff6a5d', dark: '#7a1f1a', glow: '#ffd08a' }
    : { main: '#4fd0ff', dark: '#1e6f9e', glow: '#bfeeff' };
}
// rounded-rect path (call ctx.fill()/stroke() after). Never throws for any numeric input.
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
const ARC = '#8affc1';   // Arc Dynamics energy accent
const FIRE = '#ff7a3c';  // Hive / Cinder incendiary accent
const EMBER = '#ffb347';
const EMP = '#7fdfff';     // Nomad EMP / disruption arc
const SALVAGE = '#c79a5b'; // Nomad patched-metal accent

export const EXTRA_UNITS = [
  // =================================================================================
  // IRONCLAD UNION — robust, armored, kinetic, straightforward. Fills shield-tank,
  // dedicated anti-air, ground splash line, support/repair, and a heavy siege giant.
  // =================================================================================
  {
    key: 'bulwark', name: 'Bulwark', faction: 'ironclad', role: 'tank', cost: 240,
    hp: 420, armor: 4, shield: 120, speed: 1.6, targets: 'ground', damage: 'single', range: 'short',
    dps: 40, atkInterval: 0.7, splashRadius: 0, packSize: 1, tech: 'steel',
    build: { time: 6.5, in: { steel_frame: 3, gear: 2, circuit: 1 } },
    upgrades: ['reinforced', 'energy_shield', 'magnetic'],
    desc: 'Shield-wall tank that holds the line. Its shield eats one big hit (shrugs off snipers and artillery alpha) while armor soaks chip. Folds to rapid low-per-hit fire that pops the shield then whittles it.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.28, s * 0.34, s * 0.4, s * 0.42, s * 0.06); ctx.fill();
      ctx.fillStyle = c.main; rr(ctx, s * 0.34, s * 0.4, s * 0.26, s * 0.3, s * 0.05); ctx.fill();
      ctx.globalAlpha = 0.5; ctx.fillStyle = c.glow; rr(ctx, s * 0.66, s * 0.24, s * 0.12, s * 0.52, s * 0.05); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = c.main; rr(ctx, s * 0.64, s * 0.28, s * 0.08, s * 0.44, s * 0.04); ctx.fill();
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.44, s * 0.5, s * 0.06, 0, 7); ctx.fill();
    },
  },
  {
    key: 'hedgehog', name: 'Hedgehog', faction: 'ironclad', role: 'line', cost: 150,
    hp: 160, armor: 1, shield: 0, speed: 1.5, targets: 'air', damage: 'splash', range: 'med',
    dps: 40, atkInterval: 0.8, splashRadius: 1.6, packSize: 1, tech: 'munitions',
    build: { time: 4.5, in: { steel_frame: 1, gear: 1, flak_shell: 2 } },
    upgrades: ['anti_air', 'he_ammo', 'range'],
    desc: 'Dedicated flak platform: shreds air with bursting splash but CANNOT touch ground — pure specialist dead weight against a land army. Feed it Flak Shells for double anti-air damage.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.26, s * 0.5, s * 0.48, s * 0.28, s * 0.05); ctx.fill();
      ctx.strokeStyle = c.main; ctx.lineWidth = s * 0.05;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(s * (0.5 + i * 0.14), s * 0.56); ctx.lineTo(s * (0.5 + i * 0.14) + s * 0.1, s * 0.24); ctx.stroke(); }
      ctx.fillStyle = EMBER; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(s * (0.5 + i * 0.14) + s * 0.1, s * 0.24, s * 0.03, 0, 7); ctx.fill(); }
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.63, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'demolisher', name: 'Demolisher', faction: 'ironclad', role: 'line', cost: 150,
    hp: 210, armor: 2, shield: 0, speed: 1.3, targets: 'ground', damage: 'splash', range: 'short',
    dps: 30, atkInterval: 1.0, splashRadius: 1.8, packSize: 1, tech: 'steel',
    build: { time: 5, in: { steel_frame: 2, kinetic_round: 2, gear: 1 } },
    upgrades: ['he_ammo', 'charged_shot', 'reinforced'],
    desc: 'Short-range ground bruiser lobbing heavy splash. Tankier and closer-in than the Arclight and ground-only — the wall that erases swarms pushing the front. Big single hits and long snipers punish it.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.24, s * 0.44, s * 0.5, s * 0.34, s * 0.06); ctx.fill();
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.44, s * 0.2, Math.PI, 0); ctx.fill();
      ctx.fillStyle = c.dark; ctx.fillRect(s * 0.44, s * 0.2, s * 0.12, s * 0.22);
      ctx.fillStyle = c.glow; ctx.fillRect(s * 0.43, s * 0.18, s * 0.14, s * 0.05);
    },
  },
  {
    key: 'mender', name: 'Mender', faction: 'ironclad', role: 'support', cost: 160,
    hp: 140, armor: 1, shield: 0, speed: 1.7, targets: 'ground', damage: 'single', range: 'med',
    dps: 12, atkInterval: 0.6, splashRadius: 0, packSize: 1, tech: 'steel',
    build: { time: 5, in: { steel_frame: 1, circuit: 2, gear: 1 } },
    upgrades: ['reinforced', 'range', 'elite'],
    // NOTE: repair aura is not yet simulated in combat.js — flagged for wiring (support.type='repair').
    support: { type: 'repair', radius: 4, hps: 14 },
    desc: 'Repair rig that keeps a line alive: a light defensive gun for self-protection, but its real value is mending nearby friendly armor. Cheap to snipe or dive if left unescorted.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.3, s * 0.42, s * 0.4, s * 0.34, s * 0.06); ctx.fill();
      ctx.fillStyle = c.main; rr(ctx, s * 0.36, s * 0.46, s * 0.28, s * 0.24, s * 0.05); ctx.fill();
      ctx.fillStyle = c.glow; ctx.fillRect(s * 0.47, s * 0.5, s * 0.06, s * 0.16); ctx.fillRect(s * 0.42, s * 0.55, s * 0.16, s * 0.06);
      ctx.strokeStyle = c.main; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.42); ctx.lineTo(s * 0.5, s * 0.28); ctx.stroke();
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.26, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'dreadnought', name: 'Dreadnought', faction: 'ironclad', role: 'giant', cost: 480,
    hp: 1150, armor: 10, shield: 0, speed: 0.7, targets: 'both', damage: 'splash', range: 'med',
    dps: 55, atkInterval: 1.1, splashRadius: 2.0, packSize: 1, tech: 'chemistry',
    build: { time: 10, in: { steel_frame: 8, adv_circuit: 2, kinetic_round: 4 } },
    upgrades: ['reinforced', 'he_ammo', 'range'],
    desc: 'Walking fortress. Heavy splash that hits ground AND air — a giant that clears swarms and screens the sky, unlike the Melting Point beam. Its thick armor folds to big single alpha and ramping beams.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.18, s * 0.28, s * 0.62, s * 0.5, s * 0.06); ctx.fill();
      ctx.fillStyle = c.main; rr(ctx, s * 0.26, s * 0.34, s * 0.34, s * 0.34, s * 0.05); ctx.fill();
      ctx.fillStyle = c.dark; ctx.fillRect(s * 0.6, s * 0.36, s * 0.24, s * 0.08); ctx.fillRect(s * 0.6, s * 0.56, s * 0.24, s * 0.08);
      ctx.fillStyle = c.dark; ctx.fillRect(s * 0.16, s * 0.74, s * 0.66, s * 0.08);
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.4, s * 0.5, s * 0.07, 0, 7); ctx.fill();
    },
  },

  // =================================================================================
  // ARC DYNAMICS — energy, shields, ramping beams, air/both targeting. Higher-tech.
  // Nearly everything carries a shield (one-hit protection) and reaches into the air.
  // =================================================================================
  {
    key: 'voltling', name: 'Voltling', faction: 'arc', role: 'chaff', cost: 80,
    hp: 45, armor: 0, shield: 40, speed: 2.6, targets: 'both', damage: 'multi', range: 'short',
    dps: 16, atkInterval: 0.5, splashRadius: 0.8, packSize: 4,
    build: { time: 2.6, in: { cuprum_wire: 2, silicon_wafer: 1 } },
    upgrades: ['energy_shield', 'loose_formation', 'mass_produce'],
    desc: 'Shielded energy swarm: every drone shrugs off one hit, making it brutal against single-target snipers and giants that waste an over-kill shot on each body. Rapid fire and splash strip the shields and delete the pack.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.save(); ctx.translate(s * 0.5, s * 0.5); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = c.main; rr(ctx, -s * 0.16, -s * 0.16, s * 0.32, s * 0.32, s * 0.04); ctx.fill(); ctx.restore();
      ctx.strokeStyle = ARC; ctx.lineWidth = s * 0.04; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.28, -0.6, 0.6); ctx.stroke();
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.06, 0, 7); ctx.fill();
    },
  },
  {
    key: 'tesla', name: 'Tesla', faction: 'arc', role: 'line', cost: 140,
    hp: 150, armor: 0, shield: 60, speed: 1.5, targets: 'both', damage: 'multi', range: 'med',
    dps: 30, atkInterval: 0.8, splashRadius: 1.6, packSize: 1, tech: 'steel',
    build: { time: 4.5, in: { steel_frame: 1, cuprum_wire: 3, circuit: 2 } },
    upgrades: ['charged_shot', 'energy_shield', 'range'],
    desc: 'Chain-lightning coil: arcs through everything in a radius, ground or air, with even damage across all targets (no anti-chaff bonus, but no giant penalty either). Punishes clumped enemies. Fears big alpha that ignores its single shield.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.4, s * 0.5, s * 0.2, s * 0.28, s * 0.04); ctx.fill();
      ctx.strokeStyle = c.main; ctx.lineWidth = s * 0.04;
      for (let i = 0; i < 3; i++) { const rad = s * (0.16 - i * 0.04); ctx.beginPath(); ctx.arc(s * 0.5, s * 0.4 - i * s * 0.02, rad, 0, 7); ctx.stroke(); }
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.34, s * 0.06, 0, 7); ctx.fill();
      ctx.strokeStyle = ARC; ctx.lineWidth = s * 0.025;
      ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.34); ctx.lineTo(s * 0.68, s * 0.26); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.34); ctx.lineTo(s * 0.32, s * 0.28); ctx.stroke();
    },
  },
  {
    key: 'spectre', name: 'Spectre', faction: 'arc', role: 'artillery', cost: 170,
    hp: 90, armor: 0, shield: 80, speed: 1.1, targets: 'both', damage: 'single', range: 'vlong',
    dps: 95, atkInterval: 2.3, splashRadius: 0, packSize: 1, tech: 'chemistry',
    build: { time: 5.5, in: { steel_frame: 2, circuit: 2, silicon_wafer: 2 } },
    upgrades: ['emp_shot', 'elite', 'range'],
    desc: 'Shielded rail-sniper. One devastating precise shot deletes giants and high-value targets, and its shield survives the first counter-snipe. Wastes its slow shot on chaff; dies fast if a diver reaches it.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.28, s * 0.46, s * 0.28, s * 0.26, s * 0.05); ctx.fill();
      ctx.fillStyle = c.main; ctx.fillRect(s * 0.4, s * 0.24, s * 0.5, s * 0.06);
      ctx.fillStyle = c.glow; ctx.fillRect(s * 0.82, s * 0.22, s * 0.06, s * 0.1);
      ctx.globalAlpha = 0.6; ctx.strokeStyle = ARC; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.arc(s * 0.42, s * 0.56, s * 0.22, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    },
  },
  {
    key: 'aegis', name: 'Aegis', faction: 'arc', role: 'tank', cost: 250,
    hp: 430, armor: 3, shield: 140, speed: 1.7, targets: 'both', damage: 'single', range: 'short',
    dps: 46, atkInterval: 0.7, splashRadius: 0, packSize: 1, tech: 'chemistry',
    build: { time: 6.5, in: { steel_frame: 3, circuit: 2, cuprum_wire: 2 } },
    upgrades: ['energy_shield', 'energy_absorb', 'reinforced'],
    desc: 'Shielded frontline anchor that also swats air while it tanks. Its shield absorbs the opening alpha; armor blunts the follow-up. Rapid fire that pops the shield and chips the armor is the clean answer.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, px = s * 0.5 + Math.cos(a) * s * 0.3, py = s * 0.5 + Math.sin(a) * s * 0.3; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.main; ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, px = s * 0.5 + Math.cos(a) * s * 0.2, py = s * 0.5 + Math.sin(a) * s * 0.2; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 0.6; ctx.strokeStyle = ARC; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.36, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.07, 0, 7); ctx.fill();
    },
  },
  {
    key: 'arcangel', name: 'Arcangel', faction: 'arc', role: 'giant', cost: 520,
    hp: 950, armor: 6, shield: 160, speed: 0.75, targets: 'both', damage: 'ramp', range: 'long',
    dps: 42, atkInterval: 0.2, splashRadius: 0, packSize: 1, rampMax: 6, rampRate: 0.55, tech: 'processors',
    build: { time: 10.5, in: { steel_frame: 6, adv_circuit: 3, processor: 1 } },
    upgrades: ['range', 'energy_absorb', 'diffusion'],
    desc: 'Beam giant whose fire ramps hotter the longer it holds one target — a universal giant-killer that ALSO reaches the air, unlike the Melting Point. Shielded against the first big hit. Cheap chaff distracts the beam and resets the ramp.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark;
      ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.4); ctx.lineTo(s * 0.16, s * 0.6); ctx.lineTo(s * 0.5, s * 0.56); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.4); ctx.lineTo(s * 0.84, s * 0.6); ctx.lineTo(s * 0.5, s * 0.56); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.main; rr(ctx, s * 0.42, s * 0.26, s * 0.16, s * 0.5, s * 0.05); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.26, s * 0.07, 0, 7); ctx.fill();
      ctx.globalAlpha = 0.5; ctx.strokeStyle = ARC; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.4, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    },
  },
  {
    key: 'zephyr', name: 'Zephyr', faction: 'arc', role: 'air', cost: 200,
    hp: 130, armor: 0, shield: 70, speed: 2.9, targets: 'both', damage: 'single', range: 'med',
    dps: 34, atkInterval: 0.4, splashRadius: 0, packSize: 2, flying: true, tech: 'chemistry',
    build: { time: 5, in: { steel_frame: 1, circuit: 2, cuprum_wire: 2 } },
    upgrades: ['energy_shield', 'aerial_spec', 'missile_intercept'],
    desc: 'Fast shielded flyer with rapid cannons — its high fire rate shreds enemy shields and other air, and the shield tanks the first flak burst. Only anti-air (targets air/both) can stop it; massed flak melts it.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.22); ctx.lineTo(s * 0.78, s * 0.66); ctx.lineTo(s * 0.5, s * 0.56); ctx.lineTo(s * 0.22, s * 0.66); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.dark; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.3); ctx.lineTo(s * 0.6, s * 0.56); ctx.lineTo(s * 0.4, s * 0.56); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 0.6; ctx.strokeStyle = ARC; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.46, s * 0.3, 0.2, Math.PI - 0.2); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.4, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'disruptor', name: 'Disruptor', faction: 'arc', role: 'support', cost: 180,
    hp: 120, armor: 0, shield: 60, speed: 1.8, targets: 'both', damage: 'multi', range: 'med',
    dps: 14, atkInterval: 1.0, splashRadius: 1.4, packSize: 1, tech: 'chemistry',
    // NOTE: EMP stun / shield-strip aura is not simulated yet — flagged for wiring (support.type='emp').
    support: { type: 'emp', radius: 3, stun: 1.2 },
    build: { time: 5, in: { steel_frame: 1, circuit: 2, silicon_wafer: 1 } },
    upgrades: ['emp', 'energy_shield', 'range'],
    desc: 'EMP support that emits a weak chain zap and, once wired, stuns and strips shields off a cluster — softening tanks and giants for the rest of your line. Fragile; keep it behind the anchor.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.34, s * 0.5, s * 0.32, s * 0.26, s * 0.05); ctx.fill();
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.16, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = ARC; ctx.lineWidth = s * 0.025;
      for (let i = 1; i <= 3; i++) { ctx.globalAlpha = 0.7 - i * 0.15; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.44, s * 0.1 * i, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.48, s * 0.05, 0, 7); ctx.fill();
    },
  },

  // =================================================================================
  // HIVE FOUNDRY — mass swarms + incendiary drip + fast divers. Cheap bodies, fire,
  // and a War-Factory giant. Leans on 'dot' (paired with splash so the fire spreads).
  // =================================================================================
  {
    key: 'swarmling', name: 'Swarmling', faction: 'hive', role: 'chaff', cost: 60,
    hp: 40, armor: 0, shield: 0, speed: 3.1, targets: 'ground', damage: 'single', range: 'melee',
    dps: 15, atkInterval: 0.45, splashRadius: 0, packSize: 7,
    build: { time: 2.0, in: { ferron_plate: 1, cuprum_wire: 1 } },
    upgrades: ['acid', 'loose_formation', 'mass_produce'],
    desc: 'The cheapest body in the game, deployed seven at a time. Drowns single-target guns and flanks the backline through sheer numbers. Any splash or incendiary evaporates the whole pack.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.strokeStyle = c.dark; ctx.lineWidth = s * 0.05;
      for (let i = -1; i <= 1; i += 2) { ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.5); ctx.lineTo(s * 0.5 + i * s * 0.3, s * 0.34); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.5); ctx.lineTo(s * 0.5 + i * s * 0.3, s * 0.66); ctx.stroke(); }
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.5, s * 0.18, s * 0.13, 0, 0, 7); ctx.fill();
      ctx.fillStyle = EMBER; ctx.beginPath(); ctx.arc(s * 0.56, s * 0.5, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'reaver', name: 'Reaver', faction: 'hive', role: 'line', cost: 130,
    hp: 130, armor: 1, shield: 0, speed: 3.4, targets: 'ground', damage: 'single', range: 'melee',
    dps: 40, atkInterval: 0.5, splashRadius: 0, packSize: 2,
    build: { time: 3.5, in: { steel_frame: 1, gear: 2 } }, tech: 'steel',
    upgrades: ['magnetic', 'lifesteal', 'acid'],
    desc: 'Blistering-fast melee diver that sprints past the front to gut artillery and support. Cheap chaff walls kite and bog it down, and clustered Reavers die to a single splash shell.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.moveTo(s * 0.8, s * 0.5); ctx.lineTo(s * 0.34, s * 0.36); ctx.lineTo(s * 0.42, s * 0.5); ctx.lineTo(s * 0.34, s * 0.64); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = c.dark; ctx.lineWidth = s * 0.05; ctx.beginPath(); ctx.moveTo(s * 0.8, s * 0.5); ctx.lineTo(s * 0.92, s * 0.38); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s * 0.8, s * 0.5); ctx.lineTo(s * 0.92, s * 0.62); ctx.stroke();
      ctx.fillStyle = EMBER; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'ember', name: 'Ember', faction: 'hive', role: 'line', cost: 140,
    hp: 160, armor: 0, shield: 0, speed: 1.6, targets: 'ground', damage: 'dot', range: 'med',
    dps: 26, atkInterval: 0.7, splashRadius: 1.3, packSize: 1, tech: 'munitions',
    build: { time: 4.5, in: { steel_frame: 1, incendiary_gel: 2 } },
    upgrades: ['ignition', 'he_ammo', 'range'],
    desc: 'Incendiary flamer that sprays burning gel across a small area — the spreading fire makes it a superb anti-swarm line. Outranged and picked apart by armored single-target units that ignore the burn.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.28, s * 0.44, s * 0.34, s * 0.32, s * 0.05); ctx.fill();
      ctx.fillStyle = c.main; rr(ctx, s * 0.34, s * 0.48, s * 0.22, s * 0.22, s * 0.04); ctx.fill();
      ctx.fillStyle = c.dark; ctx.fillRect(s * 0.6, s * 0.5, s * 0.16, s * 0.08);
      ctx.fillStyle = FIRE; ctx.beginPath(); ctx.moveTo(s * 0.76, s * 0.46); ctx.lineTo(s * 0.92, s * 0.54); ctx.lineTo(s * 0.76, s * 0.62); ctx.closePath(); ctx.fill();
      ctx.fillStyle = EMBER; ctx.beginPath(); ctx.arc(s * 0.8, s * 0.54, s * 0.04, 0, 7); ctx.fill();
    },
  },
  {
    key: 'cinder', name: 'Cinder', faction: 'hive', role: 'artillery', cost: 200,
    hp: 150, armor: 0, shield: 0, speed: 1.0, targets: 'ground', damage: 'dot', range: 'long',
    dps: 40, atkInterval: 1.6, splashRadius: 2.2, packSize: 1, tech: 'munitions',
    build: { time: 6, in: { steel_frame: 2, incendiary_gel: 3, gear: 1 } },
    upgrades: ['ignition', 'he_ammo', 'range'],
    desc: 'Incendiary bombard that rains fire over a wide radius — erases clustered chaff and light lines at range. Slow and fragile: fast divers reaching the backline shut it down.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.26, s * 0.48, s * 0.48, s * 0.28, s * 0.05); ctx.fill();
      ctx.save(); ctx.translate(s * 0.5, s * 0.46); ctx.rotate(-0.5); ctx.fillStyle = c.main; rr(ctx, -s * 0.06, -s * 0.26, s * 0.12, s * 0.3, s * 0.03); ctx.fill(); ctx.restore();
      ctx.fillStyle = FIRE; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(s * (0.34 + i * 0.12), s * 0.6, s * 0.04, 0, 7); ctx.fill(); }
    },
  },
  {
    key: 'roach', name: 'Roach', faction: 'hive', role: 'tank', cost: 210,
    hp: 560, armor: 5, shield: 0, speed: 1.9, targets: 'ground', damage: 'single', range: 'melee',
    dps: 55, atkInterval: 0.8, splashRadius: 0, packSize: 1, tech: 'steel',
    build: { time: 6, in: { steel_frame: 4, gear: 2 } },
    upgrades: ['reinforced', 'energy_absorb', 'magnetic'],
    desc: 'Biomechanical bruiser — cheaper and quicker off the line than a Steel Ball, trading a little armor for more raw hull. Cheap to mass, but swarms kite it and big single hits carve through.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.54, s * 0.32, s * 0.26, 0, 0, 7); ctx.fill();
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.54, s * 0.22, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = c.dark; ctx.lineWidth = s * 0.03;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(s * (0.5 + i * 0.12), s * 0.34); ctx.lineTo(s * (0.5 + i * 0.12), s * 0.52); ctx.stroke(); }
      ctx.fillStyle = EMBER; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'hivelord', name: 'Hive Lord', faction: 'hive', role: 'giant', cost: 560,
    hp: 1200, armor: 8, shield: 0, speed: 0.7, targets: 'both', damage: 'splash', range: 'med',
    dps: 48, atkInterval: 1.2, splashRadius: 1.8, packSize: 1, tech: 'chemistry',
    // NOTE: War-Factory spawning is not simulated yet — flagged for wiring (spawns swarmlings over time).
    spawns: { unit: 'swarmling', every: 5, count: 2 },
    build: { time: 11, in: { steel_frame: 7, adv_circuit: 2, incendiary_gel: 2 } },
    upgrades: ['ignition', 'reinforced', 'range'],
    desc: 'War-Factory giant that clears the field with splash (ground and air) and, once wired, births fresh Swarmlings mid-battle — a self-sustaining tide. Focus it down fast before the swarm compounds.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.22, s * 0.28, s * 0.56, s * 0.52, s * 0.1); ctx.fill();
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.42, s * 0.2, 0, 7); ctx.fill();
      ctx.fillStyle = FIRE; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(s * (0.5 + i * 0.2), s * 0.7, s * 0.06, 0, 7); ctx.fill(); }
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.42, s * 0.08, 0, 7); ctx.fill();
      ctx.strokeStyle = c.dark; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.moveTo(s * 0.3, s * 0.56); ctx.lineTo(s * 0.7, s * 0.56); ctx.stroke();
    },
  },
  {
    key: 'wasp', name: 'Wasp', faction: 'hive', role: 'air', cost: 150,
    hp: 90, armor: 0, shield: 0, speed: 3.0, targets: 'ground', damage: 'dot', range: 'short',
    dps: 26, atkInterval: 0.5, splashRadius: 0.9, packSize: 3, flying: true, tech: 'munitions',
    build: { time: 4.5, in: { steel_frame: 1, incendiary_gel: 1, cuprum_wire: 1 } },
    upgrades: ['ignition', 'aerial_spec', 'anti_air'],
    desc: 'Flying incendiary divers deployed in threes. They strafe ground targets with spreading fire and cannot be touched by ground-only units — the enemy needs anti-air to answer. Flak walls shred them.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.globalAlpha = 0.5; ctx.fillStyle = c.glow;
      ctx.beginPath(); ctx.ellipse(s * 0.42, s * 0.34, s * 0.16, s * 0.08, -0.5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(s * 0.58, s * 0.34, s * 0.16, s * 0.08, 0.5, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.54, s * 0.12, s * 0.2, 0, 0, 7); ctx.fill();
      ctx.fillStyle = FIRE; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.74); ctx.lineTo(s * 0.46, s * 0.66); ctx.lineTo(s * 0.54, s * 0.66); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = c.dark; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.moveTo(s * 0.4, s * 0.5); ctx.lineTo(s * 0.6, s * 0.5); ctx.stroke();
    },
  },
  {
    key: 'spore', name: 'Spore', faction: 'hive', role: 'support', cost: 150,
    hp: 130, armor: 0, shield: 0, speed: 1.5, targets: 'ground', damage: 'dot', range: 'med',
    dps: 12, atkInterval: 0.9, splashRadius: 1.6, packSize: 1, tech: 'munitions',
    // NOTE: accelerant aura (buff nearby hive damage) is not simulated yet — flagged for wiring.
    support: { type: 'accelerant', radius: 4, dmgMul: 1.2 },
    build: { time: 5, in: { steel_frame: 1, incendiary_gel: 2 } },
    upgrades: ['ignition', 'range', 'elite'],
    desc: 'Drifts a cloud of incendiary spores: a weak burn on its own, but once wired it accelerates every nearby Hive unit\'s fire. The engine of a swarm push. Squishy — screen it with bodies.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.36, s * 0.54, s * 0.28, s * 0.22, s * 0.05); ctx.fill();
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.46, s * 0.18, 0, 7); ctx.fill();
      ctx.fillStyle = EMBER; for (let i = 0; i < 4; i++) { const a = (t || 0) * 1.5 + i * 1.57; ctx.beginPath(); ctx.arc(s * 0.5 + Math.cos(a) * s * 0.28, s * 0.4 + Math.sin(a) * s * 0.16, s * 0.03, 0, 7); ctx.fill(); }
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.46, s * 0.06, 0, 7); ctx.fill();
    },
  },

  // =================================================================================
  // THE RIFT — new enemy variants. cost:0, enemy:true, no build. Each teaches a counter
  // the player must scout and answer. (Suggested waves + budgets are in the handoff report.)
  // =================================================================================
  {
    key: 'rift_shade', name: 'Rift Shade', faction: 'rift', role: 'tank', cost: 0,
    hp: 300, armor: 2, shield: 0, speed: 3.6, targets: 'ground', damage: 'single', range: 'melee',
    dps: 55, atkInterval: 0.6, splashRadius: 0, packSize: 2, enemy: true,
    desc: 'A corrupted assassin that sprints past the front to gut your artillery and support. Screen your backline with chaff, or focus it with kinetic single-target before it lands.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.moveTo(s * 0.84, s * 0.5); ctx.lineTo(s * 0.3, s * 0.32); ctx.lineTo(s * 0.44, s * 0.5); ctx.lineTo(s * 0.3, s * 0.68); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.dark; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.44); ctx.lineTo(s * 0.28, s * 0.24); ctx.lineTo(s * 0.4, s * 0.46); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.56, s * 0.5, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'rift_wisp', name: 'Rift Wisp', faction: 'rift', role: 'air', cost: 0,
    hp: 60, armor: 0, shield: 0, speed: 3.0, targets: 'both', damage: 'single', range: 'short',
    dps: 16, atkInterval: 0.5, splashRadius: 0, packSize: 4, enemy: true, flying: true,
    desc: 'A flitting air swarm. Ground-only guns cannot touch it — bring anti-air or splash that reaches the sky, ideally with Flak loaded.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.3); ctx.lineTo(s * 0.74, s * 0.56); ctx.lineTo(s * 0.5, s * 0.48); ctx.lineTo(s * 0.26, s * 0.56); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.42, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'rift_wretch', name: 'Rift Wretch', faction: 'rift', role: 'line', cost: 0,
    hp: 130, armor: 6, shield: 0, speed: 2.2, targets: 'ground', damage: 'single', range: 'short',
    dps: 18, atkInterval: 0.5, splashRadius: 0, packSize: 3, enemy: true,
    desc: 'Heavily plated raider pack. Its flat armor shrugs off rapid low-per-hit chip — answer it with big single hits, ramp beams, or splash rather than swarm fire.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; ctx.beginPath(); ctx.moveTo(s * 0.28, s * 0.72); ctx.lineTo(s * 0.36, s * 0.36); ctx.lineTo(s * 0.64, s * 0.36); ctx.lineTo(s * 0.72, s * 0.72); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.moveTo(s * 0.38, s * 0.5); ctx.lineTo(s * 0.5, s * 0.4); ctx.lineTo(s * 0.62, s * 0.5); ctx.lineTo(s * 0.5, s * 0.6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = c.glow; ctx.lineWidth = s * 0.025; ctx.beginPath(); ctx.moveTo(s * 0.4, s * 0.44); ctx.lineTo(s * 0.6, s * 0.44); ctx.stroke();
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.52, s * 0.04, 0, 7); ctx.fill();
    },
  },
  {
    key: 'rift_hydra', name: 'Rift Hydra', faction: 'rift', role: 'line', cost: 0,
    hp: 220, armor: 1, shield: 0, speed: 1.5, targets: 'both', damage: 'multi', range: 'med',
    dps: 32, atkInterval: 0.8, splashRadius: 1.5, packSize: 1, enemy: true,
    desc: 'Multi-headed chain caster that arcs through clustered units, ground or air. Spread your army out; do not clump into its lightning.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.34, s * 0.5, s * 0.32, s * 0.26, s * 0.05); ctx.fill();
      ctx.strokeStyle = c.main; ctx.lineWidth = s * 0.05;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.52); ctx.lineTo(s * (0.5 + i * 0.22), s * 0.26); ctx.stroke(); ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * (0.5 + i * 0.22), s * 0.24, s * 0.05, 0, 7); ctx.fill(); }
    },
  },
  {
    key: 'rift_warden', name: 'Rift Warden', faction: 'rift', role: 'tank', cost: 0,
    hp: 480, armor: 3, shield: 200, speed: 1.4, targets: 'ground', damage: 'single', range: 'short',
    dps: 50, atkInterval: 0.8, splashRadius: 0, packSize: 1, enemy: true,
    desc: 'A shielded warden that absorbs your first big shot entirely. Marksmen and snipers waste alpha on it — break it with rapid low-per-hit fire that pops the shield then chips the hull.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.3, s * 0.32, s * 0.4, s * 0.44, s * 0.06); ctx.fill();
      ctx.fillStyle = c.main; rr(ctx, s * 0.36, s * 0.38, s * 0.28, s * 0.32, s * 0.05); ctx.fill();
      ctx.globalAlpha = 0.6; ctx.strokeStyle = c.glow; ctx.lineWidth = s * 0.04; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.36, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.06, 0, 7); ctx.fill();
    },
  },
  {
    key: 'rift_seer', name: 'Rift Seer', faction: 'rift', role: 'artillery', cost: 0,
    hp: 110, armor: 0, shield: 0, speed: 1.0, targets: 'both', damage: 'single', range: 'vlong',
    dps: 100, atkInterval: 2.4, splashRadius: 0, packSize: 1, enemy: true,
    desc: 'A far-seeing sniper that one-shots your giants and high-value units from across the field. Bring a shield to eat the bolt, a chaff screen to bait it, or a fast diver to reach it.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.3, s * 0.42, s * 0.3, s * 0.32, s * 0.06); ctx.fill();
      ctx.fillStyle = c.main; ctx.fillRect(s * 0.44, s * 0.24, s * 0.46, s * 0.06);
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.44, s * 0.56, s * 0.12, 0, 7); ctx.fill();
      ctx.fillStyle = c.dark; ctx.beginPath(); ctx.arc(s * 0.47, s * 0.56, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'rift_bloom', name: 'Rift Bloom', faction: 'rift', role: 'artillery', cost: 0,
    hp: 260, armor: 0, shield: 0, speed: 0.9, targets: 'both', damage: 'splash', range: 'long',
    dps: 46, atkInterval: 1.5, splashRadius: 2.4, packSize: 1, enemy: true,
    desc: 'A bloated siege bombard hurling wide fire on ground and air alike. Punishes any clumped formation — spread out and send something fast to gut it.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.56, s * 0.3, s * 0.24, 0, 0, 7); ctx.fill();
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.18, Math.PI, 0); ctx.fill();
      ctx.fillStyle = c.glow; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(s * (0.5 + i * 0.16), s * 0.44, s * 0.05, 0, 7); ctx.fill(); }
      ctx.fillStyle = c.dark; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.6, s * 0.06, 0, 7); ctx.fill();
    },
  },
  {
    key: 'rift_titan', name: 'Rift Titan', faction: 'rift', role: 'giant', cost: 0,
    hp: 2000, armor: 12, shield: 0, speed: 0.7, targets: 'both', damage: 'ramp', range: 'long',
    dps: 55, atkInterval: 0.2, splashRadius: 0, packSize: 1, rampMax: 6, rampRate: 0.5, enemy: true,
    desc: 'A late-war colossus whose beam ramps hotter the longer it burns, melting your giants and tanks in seconds. Throw chaff to break its lock and reset the ramp, then focus it down.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.16, s * 0.24, s * 0.68, s * 0.56, s * 0.06); ctx.fill();
      ctx.fillStyle = c.main; rr(ctx, s * 0.26, s * 0.32, s * 0.4, s * 0.4, s * 0.05); ctx.fill();
      ctx.fillStyle = c.dark; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(s * (0.28 + i * 0.12), s * 0.24); ctx.lineTo(s * (0.34 + i * 0.12), s * 0.12); ctx.lineTo(s * (0.4 + i * 0.12), s * 0.24); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = c.glow; ctx.fillRect(s * 0.62, s * 0.46, s * 0.28, s * 0.1);
      ctx.beginPath(); ctx.arc(s * 0.44, s * 0.5, s * 0.08, 0, 7); ctx.fill();
    },
  },

  // =================================================================================
  // CINDER LEGION — heavy molten-industrial: thick armor, incendiary 'dot', and siege.
  // Leans on burn (paired with splash so the fire spreads) and the toughest plate around.
  // Faction key 'cinder' is defined in factions.js by the factions pass.
  // =================================================================================
  {
    key: 'slagling', name: 'Slagling', faction: 'cinder', role: 'chaff', cost: 65,
    hp: 70, armor: 1, shield: 0, speed: 2.6, targets: 'ground', damage: 'single', range: 'melee',
    dps: 18, atkInterval: 0.5, splashRadius: 0, packSize: 5,
    build: { time: 2.2, in: { ferron_plate: 2, coke: 1 } },
    upgrades: ['acid', 'loose_formation', 'mass_produce'],
    desc: 'A molten-cored crawler that runs too hot to die easy — a sliver of armor shrugs off the chip fire that melts lesser chaff, then it floods the line. Real splash still erases the whole pack.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.32, s * 0.4, s * 0.36, s * 0.3, s * 0.06); ctx.fill();
      ctx.fillStyle = FIRE; ctx.fillRect(s * 0.36, s * 0.52, s * 0.28, s * 0.05);
      ctx.strokeStyle = c.dark; ctx.lineWidth = s * 0.05;
      for (let i = -1; i <= 1; i += 2) { ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.55); ctx.lineTo(s * 0.5 + i * s * 0.3, s * 0.4); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.55); ctx.lineTo(s * 0.5 + i * s * 0.3, s * 0.72); ctx.stroke(); }
      ctx.fillStyle = EMBER; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.44, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'magmaback', name: 'Magmaback', faction: 'cinder', role: 'line', cost: 150,
    hp: 200, armor: 3, shield: 0, speed: 1.3, targets: 'ground', damage: 'dot', range: 'med',
    dps: 30, atkInterval: 0.8, splashRadius: 1.3, packSize: 1, tech: 'munitions',
    build: { time: 4.5, in: { steel_frame: 1, incendiary_gel: 2, ferron_plate: 1 } },
    upgrades: ['ignition', 'he_ammo', 'range'],
    desc: 'Armored flame-line that hoses burning slag over a small area — spreading fire plus honest plate let it anchor a push against swarms. Long snipers and big alpha that ignore the burn undo it.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.28, s * 0.42, s * 0.4, s * 0.34, s * 0.05); ctx.fill();
      ctx.fillStyle = FIRE; ctx.fillRect(s * 0.32, s * 0.5, s * 0.06, s * 0.2); ctx.fillRect(s * 0.6, s * 0.5, s * 0.06, s * 0.2);
      ctx.fillStyle = c.main; ctx.fillRect(s * 0.64, s * 0.5, s * 0.18, s * 0.08);
      ctx.fillStyle = EMBER; ctx.beginPath(); ctx.moveTo(s * 0.82, s * 0.46); ctx.lineTo(s * 0.94, s * 0.54); ctx.lineTo(s * 0.82, s * 0.62); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.44, s * 0.4, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'pyroclast', name: 'Pyroclast', faction: 'cinder', role: 'artillery', cost: 210,
    hp: 160, armor: 1, shield: 0, speed: 0.9, targets: 'ground', damage: 'dot', range: 'long',
    dps: 42, atkInterval: 1.7, splashRadius: 2.3, packSize: 1, tech: 'siege_ordnance',
    build: { time: 6, in: { steel_frame: 2, incendiary_gel: 3, coke: 1 } },
    upgrades: ['ignition', 'he_ammo', 'range'],
    desc: 'Siege mortar that lobs molten shells into a wide, lingering burn — erases clustered chaff and light lines from range. Slow and soft-bodied; a fast diver reaching the backline shuts it down.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.28, s * 0.5, s * 0.44, s * 0.26, s * 0.05); ctx.fill();
      ctx.save(); ctx.translate(s * 0.5, s * 0.5); ctx.rotate(-0.6); ctx.fillStyle = c.dark; rr(ctx, -s * 0.08, -s * 0.3, s * 0.16, s * 0.34, s * 0.03); ctx.fill();
      ctx.fillStyle = FIRE; ctx.beginPath(); ctx.arc(0, -s * 0.28, s * 0.08, 0, 7); ctx.fill(); ctx.restore();
      ctx.fillStyle = EMBER; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(s * (0.34 + i * 0.12), s * 0.64, s * 0.035, 0, 7); ctx.fill(); }
    },
  },
  {
    key: 'basalt', name: 'Basalt', faction: 'cinder', role: 'tank', cost: 240,
    hp: 600, armor: 8, shield: 0, speed: 1.4, targets: 'ground', damage: 'single', range: 'short',
    dps: 55, atkInterval: 0.9, splashRadius: 0, packSize: 1, tech: 'plating',
    build: { time: 6.5, in: { steel_frame: 4, ferron_plate: 3, gear: 2 } },
    upgrades: ['reinforced', 'energy_absorb', 'magnetic'],
    desc: 'A rolling slab of siege armor — the thickest plate in the Legion shrugs off rapid chip while its heavy gun cracks tanks. Big single alpha and ramp beams punch through; swarms simply kite it.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.22, s * 0.44, s * 0.56, s * 0.32, s * 0.05); ctx.fill();
      ctx.fillStyle = c.dark; rr(ctx, s * 0.34, s * 0.34, s * 0.32, s * 0.2, s * 0.04); ctx.fill();
      ctx.fillStyle = '#0c0e12'; ctx.fillRect(s * 0.62, s * 0.4, s * 0.28, s * 0.06);
      ctx.fillStyle = FIRE; ctx.fillRect(s * 0.26, s * 0.5, s * 0.48, s * 0.04); ctx.fillRect(s * 0.26, s * 0.66, s * 0.48, s * 0.04);
      ctx.fillStyle = EMBER; ctx.beginPath(); ctx.arc(s * 0.4, s * 0.44, s * 0.04, 0, 7); ctx.fill();
    },
  },
  {
    key: 'caldera', name: 'Caldera', faction: 'cinder', role: 'giant', cost: 520,
    hp: 1300, armor: 10, shield: 0, speed: 0.6, targets: 'both', damage: 'dot', range: 'med',
    dps: 52, atkInterval: 1.0, splashRadius: 2.0, packSize: 1, tech: 'processors',
    build: { time: 11, in: { steel_frame: 8, adv_circuit: 2, incendiary_gel: 3 } },
    upgrades: ['ignition', 'reinforced', 'range'],
    desc: 'A walking volcano that vents fire on ground and air alike, splashing burning ash across the field. Grand and near-unkillable up front; cheap chaff distracts it and big alpha melts its armor.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; ctx.beginPath(); ctx.moveTo(s * 0.2, s * 0.78); ctx.lineTo(s * 0.34, s * 0.34); ctx.lineTo(s * 0.66, s * 0.34); ctx.lineTo(s * 0.8, s * 0.78); ctx.closePath(); ctx.fill();
      ctx.fillStyle = FIRE; ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.34, s * 0.16, s * 0.05, 0, 0, 7); ctx.fill();
      ctx.fillStyle = EMBER; ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.34, s * 0.08, s * 0.03, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = FIRE; ctx.lineWidth = s * 0.04; ctx.beginPath(); ctx.moveTo(s * 0.42, s * 0.4); ctx.lineTo(s * 0.36, s * 0.72); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s * 0.58, s * 0.4); ctx.lineTo(s * 0.64, s * 0.72); ctx.stroke();
    },
  },
  {
    key: 'pyrewing', name: 'Pyrewing', faction: 'cinder', role: 'air', cost: 170,
    hp: 110, armor: 1, shield: 0, speed: 2.6, targets: 'ground', damage: 'dot', range: 'short',
    dps: 28, atkInterval: 0.6, splashRadius: 1.1, packSize: 2, flying: true, tech: 'munitions',
    build: { time: 4.5, in: { steel_frame: 1, incendiary_gel: 2, cuprum_wire: 1 } },
    upgrades: ['ignition', 'aerial_spec', 'anti_air'],
    desc: 'Low-flying firebomber that strafes the ground with spreading flame and cannot be touched by ground-only guns. The enemy needs anti-air to answer; massed flak burns it out of the sky.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.24); ctx.lineTo(s * 0.66, s * 0.6); ctx.lineTo(s * 0.5, s * 0.52); ctx.lineTo(s * 0.34, s * 0.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.dark; ctx.fillRect(s * 0.2, s * 0.44, s * 0.6, s * 0.08);
      ctx.fillStyle = FIRE; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.56, s * 0.06, 0, 7); ctx.fill();
      ctx.fillStyle = EMBER; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.34, s * 0.04, 0, 7); ctx.fill();
    },
  },
  {
    key: 'crucible', name: 'Crucible', faction: 'cinder', role: 'support', cost: 170,
    hp: 150, armor: 2, shield: 0, speed: 1.2, targets: 'ground', damage: 'dot', range: 'med',
    dps: 12, atkInterval: 0.9, splashRadius: 1.4, packSize: 1, tech: 'munitions',
    // NOTE: accelerant aura (buff nearby incendiary damage) is not simulated yet — flagged for wiring.
    support: { type: 'accelerant', radius: 4, dmgMul: 1.25 },
    build: { time: 5, in: { steel_frame: 1, incendiary_gel: 2, coke: 1 } },
    upgrades: ['ignition', 'range', 'elite'],
    desc: 'A mobile forge that superheats the air — a weak burn on its own, but once stoked it accelerates every nearby Cinder unit\'s incendiary damage. The engine of a siege push; squishy, so screen it with plate.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.32, s * 0.5, s * 0.36, s * 0.26, s * 0.05); ctx.fill();
      ctx.fillStyle = c.dark; rr(ctx, s * 0.38, s * 0.34, s * 0.24, s * 0.2, s * 0.04); ctx.fill();
      ctx.fillStyle = FIRE; ctx.beginPath(); ctx.ellipse(s * 0.5, s * 0.36, s * 0.09, s * 0.04, 0, 0, 7); ctx.fill();
      ctx.fillStyle = EMBER; for (let i = 0; i < 3; i++) { const a = (t || 0) * 2 + i * 2.1; ctx.beginPath(); ctx.arc(s * 0.5 + Math.cos(a) * s * 0.06, s * 0.28 - i * s * 0.04, s * 0.025, 0, 7); ctx.fill(); }
    },
  },

  // =================================================================================
  // NOMAD CARAVAN — scrappy salvaged hover-craft: fast, shielded, EMP/disruption and
  // hit-and-run. Shields on nearly everything; the Jammer strips the enemy's in turn.
  // Faction key 'nomad' is defined in factions.js by the factions pass.
  // =================================================================================
  {
    key: 'dustrunner', name: 'Dustrunner', faction: 'nomad', role: 'chaff', cost: 70,
    hp: 45, armor: 0, shield: 30, speed: 3.4, targets: 'ground', damage: 'single', range: 'short',
    dps: 16, atkInterval: 0.4, splashRadius: 0, packSize: 5,
    build: { time: 2.2, in: { ferron_plate: 1, cuprum_wire: 1, plastic: 1 } },
    upgrades: ['energy_shield', 'loose_formation', 'mass_produce'],
    desc: 'Salvaged hover-buggies that swarm in from the flanks, each riding a light shield that eats the first shot — brutal against single-target snipers. Rapid fire and splash strip the shields and scatter them.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.main; rr(ctx, s * 0.3, s * 0.42, s * 0.42, s * 0.24, s * 0.05); ctx.fill();
      ctx.fillStyle = SALVAGE; ctx.fillRect(s * 0.5, s * 0.4, s * 0.16, s * 0.12);
      ctx.fillStyle = c.dark; ctx.fillRect(s * 0.62, s * 0.48, s * 0.24, s * 0.05);
      ctx.globalAlpha = 0.5; ctx.fillStyle = EMP; rr(ctx, s * 0.3, s * 0.66, s * 0.42, s * 0.06, s * 0.03); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.42, s * 0.5, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'scrapjack', name: 'Scrapjack', faction: 'nomad', role: 'line', cost: 140,
    hp: 150, armor: 1, shield: 50, speed: 2.4, targets: 'both', damage: 'single', range: 'med',
    dps: 30, atkInterval: 0.3, splashRadius: 0, packSize: 2, tech: 'steel',
    build: { time: 4, in: { steel_frame: 1, gear: 2, plastic: 1 } },
    upgrades: ['energy_shield', 'range', 'reinforced'],
    desc: 'Fast shielded skirmisher bodged from spare parts — rapid autocannons rake ground and air, the shield tanks the opening hit, then it kites away. Heavy splash catches it if it ever lingers.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.main; rr(ctx, s * 0.28, s * 0.44, s * 0.44, s * 0.24, s * 0.05); ctx.fill();
      ctx.fillStyle = SALVAGE; ctx.fillRect(s * 0.3, s * 0.36, s * 0.18, s * 0.1);
      ctx.fillStyle = c.dark; ctx.fillRect(s * 0.6, s * 0.44, s * 0.26, s * 0.05); ctx.fillRect(s * 0.6, s * 0.54, s * 0.26, s * 0.05);
      ctx.globalAlpha = 0.4; ctx.strokeStyle = EMP; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.54, s * 0.26, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.4, s * 0.52, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'railkite', name: 'Railkite', faction: 'nomad', role: 'artillery', cost: 160,
    hp: 100, armor: 0, shield: 40, speed: 1.4, targets: 'ground', damage: 'single', range: 'vlong',
    dps: 88, atkInterval: 2.3, splashRadius: 0, packSize: 1, tech: 'chemistry',
    build: { time: 5.5, in: { steel_frame: 2, circuit: 2, cuprum_wire: 2 } },
    upgrades: ['emp_shot', 'elite', 'range'],
    desc: 'A jury-rigged railgun on a hover-sled: one hammering shot deletes a giant, and it repositions before counter-battery lands. Its shield buys one mistake; a diver reaching it ends the show.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.main; rr(ctx, s * 0.3, s * 0.46, s * 0.3, s * 0.24, s * 0.05); ctx.fill();
      ctx.fillStyle = c.dark; ctx.fillRect(s * 0.4, s * 0.36, s * 0.5, s * 0.05);
      ctx.strokeStyle = EMP; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.moveTo(s * 0.4, s * 0.34); ctx.lineTo(s * 0.88, s * 0.34); ctx.stroke();
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.88, s * 0.37, s * 0.04, 0, 7); ctx.fill();
      ctx.fillStyle = SALVAGE; ctx.fillRect(s * 0.26, s * 0.4, s * 0.1, s * 0.14);
    },
  },
  {
    key: 'junkwall', name: 'Junkwall', faction: 'nomad', role: 'tank', cost: 230,
    hp: 400, armor: 3, shield: 160, speed: 1.8, targets: 'ground', damage: 'single', range: 'short',
    dps: 42, atkInterval: 0.7, splashRadius: 0, packSize: 1, tech: 'chemistry',
    build: { time: 6, in: { steel_frame: 3, plastic: 2, circuit: 1 } },
    upgrades: ['reinforced', 'energy_shield', 'magnetic'],
    desc: 'A rolling barricade of patched plating behind a fat shield generator — it soaks the alpha and holds the gap while faster raiders flank. Rapid fire pops the shield then whittles the junk beneath.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.24, s * 0.42, s * 0.5, s * 0.34, s * 0.05); ctx.fill();
      ctx.fillStyle = SALVAGE; ctx.fillRect(s * 0.28, s * 0.34, s * 0.2, s * 0.14); ctx.fillStyle = c.main; ctx.fillRect(s * 0.52, s * 0.36, s * 0.18, s * 0.12);
      ctx.globalAlpha = 0.5; ctx.fillStyle = EMP; rr(ctx, s * 0.66, s * 0.28, s * 0.12, s * 0.5, s * 0.04); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = c.main; rr(ctx, s * 0.64, s * 0.32, s * 0.07, s * 0.42, s * 0.03); ctx.fill();
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.4, s * 0.5, s * 0.06, 0, 7); ctx.fill();
    },
  },
  {
    key: 'overlander', name: 'Overlander', faction: 'nomad', role: 'giant', cost: 500,
    hp: 1050, armor: 6, shield: 180, speed: 0.7, targets: 'both', damage: 'multi', range: 'med',
    dps: 48, atkInterval: 0.6, splashRadius: 1.6, packSize: 1, tech: 'processors',
    build: { time: 10.5, in: { steel_frame: 7, adv_circuit: 2, processor: 1 } },
    upgrades: ['range', 'energy_absorb', 'diffusion'],
    desc: 'A salvaged land-fortress bristling with scatterguns that rake ground and air, wrapped in a heavy shield. Grinds forward as the caravan\'s anchor; sustained alpha through the shield brings it down.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.18, s * 0.44, s * 0.64, s * 0.34, s * 0.05); ctx.fill();
      ctx.fillStyle = SALVAGE; ctx.fillRect(s * 0.24, s * 0.3, s * 0.26, s * 0.16); ctx.fillStyle = c.main; ctx.fillRect(s * 0.54, s * 0.32, s * 0.18, s * 0.14);
      ctx.strokeStyle = EMP; ctx.lineWidth = s * 0.03; for (let i = 1; i <= 2; i++) { ctx.globalAlpha = 0.7 - i * 0.2; ctx.beginPath(); ctx.arc(s * 0.4, s * 0.3, s * 0.08 * i, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); } ctx.globalAlpha = 1;
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.4, s * 0.3, s * 0.04, 0, 7); ctx.fill();
    },
  },
  {
    key: 'mirage', name: 'Mirage', faction: 'nomad', role: 'air', cost: 190,
    hp: 120, armor: 0, shield: 70, speed: 3.1, targets: 'both', damage: 'single', range: 'med',
    dps: 32, atkInterval: 0.4, splashRadius: 0, packSize: 2, flying: true, tech: 'chemistry',
    build: { time: 5, in: { steel_frame: 1, circuit: 2, plastic: 1 } },
    upgrades: ['energy_shield', 'aerial_spec', 'missile_intercept'],
    desc: 'A shimmering shielded hover-flyer that hits and runs before the guns swing round — fast enough to pick off backline support. Only anti-air answers it; a flak wall shreds the shield and the frame.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.24); ctx.lineTo(s * 0.62, s * 0.62); ctx.lineTo(s * 0.5, s * 0.54); ctx.lineTo(s * 0.38, s * 0.62); ctx.closePath(); ctx.fill();
      ctx.fillStyle = SALVAGE; ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.4); ctx.lineTo(s * 0.82, s * 0.5); ctx.lineTo(s * 0.5, s * 0.5); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 0.5; ctx.strokeStyle = EMP; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.46, s * 0.28, 0.2, Math.PI - 0.2); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.4, s * 0.05, 0, 7); ctx.fill();
    },
  },
  {
    key: 'jammer', name: 'Jammer', faction: 'nomad', role: 'support', cost: 180,
    hp: 120, armor: 0, shield: 60, speed: 1.9, targets: 'both', damage: 'single', range: 'med',
    dps: 12, atkInterval: 1.0, splashRadius: 0, packSize: 1, tech: 'chemistry',
    // NOTE: EMP stun / shield-strip aura is not simulated yet — flagged for wiring (support.type='emp').
    support: { type: 'emp', radius: 3.5, stun: 1.3 },
    build: { time: 5, in: { steel_frame: 1, circuit: 2, cuprum_wire: 1 } },
    upgrades: ['emp', 'energy_shield', 'range'],
    desc: 'Disruption rig topped with an EMP dish: a weak zap on its own, but once wired it stuns clusters and strips their shields — cracking tanks and giants open for the caravan. Fragile; keep it behind the wall.',
    draw: (ctx, s, team, t = 0) => {
      const c = tint(team);
      ctx.fillStyle = c.dark; rr(ctx, s * 0.34, s * 0.52, s * 0.32, s * 0.24, s * 0.05); ctx.fill();
      ctx.fillStyle = c.main; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.5, s * 0.16, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = EMP; ctx.lineWidth = s * 0.025; for (let i = 1; i <= 3; i++) { ctx.globalAlpha = 0.75 - i * 0.18; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.46, s * 0.1 * i, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); } ctx.globalAlpha = 1;
      ctx.fillStyle = SALVAGE; ctx.fillRect(s * 0.6, s * 0.44, s * 0.12, s * 0.1);
      ctx.fillStyle = c.glow; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.48, s * 0.05, 0, 7); ctx.fill();
    },
  },
];
