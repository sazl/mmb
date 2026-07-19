// Headless Node simulation harness — runs the pure sim (no DOM/canvas) to stress-test
// stability and balance over many waves. Builds a functional base programmatically, then runs
// the full update pipeline for thousands of ticks, logging economy + combat + wave progression.
// Usage: node scripts/playtest.mjs [seed] [maxWaves]
import { generateMap } from '../src/world/mapgen.js';
import { GameState, resetIds } from '../src/core/state.js';
import { ORE } from '../src/core/config.js';
import { BeltNetwork } from '../src/factory/belts.js';
import { ProductionSystem } from '../src/factory/production.js';
import { PowerSystem } from '../src/factory/power.js';
import { SpatialGrid } from '../src/military/spatialGrid.js';
import { UnitSystem } from '../src/military/combat.js';
import { DeployManager } from '../src/military/deploy.js';
import { WaveManager } from '../src/military/waves.js';
import { ResearchSystem, recomputeEffects } from '../src/tech/research.js';
import { getBuilding } from '../src/factory/buildings.js';

const SEED = Number(process.argv[2] || 777);
const MAX_WAVES = Number(process.argv[3] || 12);
const DT = 1 / 20;

resetIds();
const { world } = generateMap(SEED);
const state = new GameState({ world, seed: SEED, faction: 'ironclad' });
state.grid = new SpatialGrid(world.w, world.h, 6);
state.beltNet = new BeltNetwork(state);
state.units = new UnitSystem(state, state.grid);
state.deploy = new DeployManager(state);
const production = new ProductionSystem(state);
const power = new PowerSystem(state);
const research = new ResearchSystem(state);
const waves = new WaveManager(state, MAX_WAVES);

// ---- build a functional base ----
function findOre(type, near) {
  let best = null, bd = Infinity;
  for (let y = 0; y < world.h; y++) for (let x = 0; x < world.frontierX; x++) {
    if (world.ore[world.idx(x, y)] !== type) continue;
    const d = (x - near.x) ** 2 + (y - near.y) ** 2;
    if (d < bd) { bd = d; best = { x, y }; }
  }
  return best;
}
function place(key, x, y, dir = 1, recipe = null) {
  const b = state.addBuilding(key, x, y, dir, { skipCheck: true });
  if (b && recipe) b.recipe = recipe;
  return b;
}
// Scan outward from (x0,y0) for a free footprint in the base region, then place there.
function placeNear(key, x0, y0, recipe = null, dir = 1) {
  const def = getBuilding(key); const w = def.w || 1, h = def.h || 1;
  for (let r = 0; r < 40; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = x0 + dx, y = y0 + dy;
      if (x < 11 || x + w >= world.frontierX - 1 || y < 2 || y + h >= world.h - 2) continue;
      if (world.canPlace(x, y, w, h, {})) return place(key, x, y, dir, recipe);
    }
  }
  return null;
}
function beltLine(x0, y0, x1, y1) {
  // simple L-shaped belt run (horizontal then vertical), each tile a belt
  let x = x0, y = y0;
  while (x !== x1) { const d = x1 > x ? 1 : 3; place('belt', x, y, d); x += x1 > x ? 1 : -1; }
  while (y !== y1) { const d = y1 > y ? 2 : 0; place('belt', x, y, d); y += y1 > y ? 1 : -1; }
}

place('core', state.core.x, state.core.y, 0);
state.addStock('ferron_plate', 80); state.addStock('cuprum_wire', 60);
state.addStock('gear', 30); state.addStock('coke', 80); state.addStock('steel_frame', 20);
state.addStock('circuit', 20); state.addStock('kinetic_round', 20);
// a competent player has researched the early-mid tree
for (const t of ['steel', 'logistics', 'income', 'munitions', 'overclock', 'ballistics']) state.tech.unlocked.add(t);
recomputeEffects(state);

const core = state.core;
// ECONOMY: full component chain for a mixed army (chaff + splash + AA)
const fe = findOre(ORE.FERRON, core) || { x: 20, y: core.y };
const ca = findOre(ORE.CARBON, core) || { x: 22, y: core.y - 4 };
const cu = findOre(ORE.CUPRUM, core) || { x: 22, y: core.y + 4 };
place('miner', fe.x, fe.y); place('miner', fe.x, fe.y + 3); place('miner', fe.x + 3, fe.y); place('miner', fe.x + 3, fe.y + 3);
place('miner', ca.x, ca.y); place('miner', cu.x, cu.y); place('miner', cu.x, cu.y + 3);
for (let i = 0; i < 8; i++) placeNear('smelter', 14, core.y - 12, 'smelt_ferron');
placeNear('smelter', 14, core.y + 12, 'smelt_steel'); placeNear('smelter', 14, core.y + 12, 'smelt_steel');
placeNear('smelter', 20, core.y - 14, 'make_coke'); placeNear('smelter', 20, core.y - 14, 'make_coke');
placeNear('smelter', 20, core.y + 14, 'smelt_cuprum'); placeNear('smelter', 20, core.y + 14, 'smelt_cuprum');
placeNear('assembler', 26, core.y - 6, 'make_wire'); placeNear('assembler', 26, core.y - 6, 'make_wire');
placeNear('assembler', 26, core.y, 'make_gear'); placeNear('assembler', 26, core.y, 'make_gear');
placeNear('assembler', 26, core.y + 6, 'make_circuit'); placeNear('assembler', 26, core.y + 6, 'make_circuit');
placeNear('assembler', 32, core.y - 6, 'make_kinetic'); placeNear('assembler', 32, core.y - 6, 'make_kinetic');
placeNear('assembler', 32, core.y + 6, 'make_sci_auto'); placeNear('assembler', 32, core.y + 6, 'make_sci_mil');
placeNear('lab', 36, core.y); placeNear('lab', 36, core.y + 4);
for (let i = 0; i < 10; i++) placeNear('generator', 40, core.y - 10 + i);
// FORWARD BASE: 3 foundries (crawler screen, arclight splash+air, mustang AA) near frontier
const fx = world.frontierX - 9;
const rows = [[core.y - 8, 'pod_crawler'], [core.y, 'pod_arclight'], [core.y + 8, 'pod_mustang']];
for (const [ry, recipe] of rows) {
  place('foundry', fx, ry - 1, 1, recipe);
  place('deploy_gate', world.frontierX - 3, ry - 1, 1);
  beltLine(fx + 3, ry, world.frontierX - 3, ry);
}
// frontier turrets
for (let i = 0; i < 4; i++) place('turret', world.frontierX - 2, core.y - 14 + i * 8);

state.beltNet.markDirty();

// DEPTH: verify doctrines change multipliers and stratagem buffs apply + are read by combat.
if (process.env.DEPTH) {
  const { getDoctrine } = await import('../src/tech/doctrines.js');
  const { activateStratagem } = await import('../src/military/stratagems.js');
  state.doctrine = getDoctrine('warmonger');
  recomputeEffects(state);
  console.log(`doctrine warmonger -> playerDamageMult=${state.playerDamageMult} researchMult=${state.researchMult}`);
  // spawn a couple player units, fire overdrive, confirm the buff is live and read
  state.units.spawn('crawler', 0, world.frontierX + 2, state.core.y);
  activateStratagem(state, 'overdrive');
  const pb = state.buffs.player;
  console.log(`overdrive -> player buff until=${pb.until.toFixed(1)} speed×${pb.speedMult} fire×${pb.fireMult} dmg×${pb.dmgMult}`);
  activateStratagem(state, 'emp');
  console.log(`emp -> enemy buff speed×${state.buffs.enemy.speedMult} until=${state.buffs.enemy.until.toFixed(1)}`);
  console.log(`cooldowns: overdrive=${state.stratCd.overdrive} emp=${state.stratCd.emp}`);
  const ok = state.playerDamageMult > 1.2 && pb.until > 0 && state.buffs.enemy.speedMult < 1;
  console.log(ok ? '✅ DEPTH OK' : '❌ DEPTH FAILED');
  process.exit(ok ? 0 : 1);
}

// COMPOSE: just print the wave director's output for waves 1..MAX at escalating threat, then
// exit — a fast check that late-game compositions (Colossus/Titan, big budgets) are sane.
if (process.env.COMPOSE) {
  for (let n = 1; n <= MAX_WAVES; n++) {
    state.threat = Math.min(1, n * 0.05);
    const comp = waves._composeWave(n);
    const parts = Object.entries(comp).map(([k, c]) => `${c}×${k.replace('rift_', '')}`);
    let units = 0; for (const k in comp) units += comp[k] * ((state.units.types[state.units.typeIdx[k]] || {}).packSize || 1);
    console.log(`Wave ${String(n).padStart(2)} (threat ${state.threat.toFixed(2)}): ~${units} units — ${parts.join(', ')}`);
  }
  process.exit(0);
}

// GODMODE: force survival to stress-test late-game wave composition + big unit counts.
const GOD = !!process.env.GODMODE;
if (GOD) { state.core.hp = state.core.maxHp = 1e9; }

// ---- run the sim ----
let tick = 0, lastWave = -1, errors = 0, maxSimSeconds = 60 * (GOD ? 30 : 12);
const t0 = Date.now();
const log = [];
try {
  while (state.status === 'playing' && state.time < maxSimSeconds) {
    power.update(DT);
    production.update(DT);
    state.beltNet.update(DT);
    research.update(DT);
    // auto-research available techs when affordable (simulate a player)
    for (const t of research.available()) { if (state.research >= (t.cost.research || 0)) research.purchase(t.id); }
    state.deploy.update(DT);
    waves.update(DT);
    state.units.update(DT, tick);
    state.time += DT; tick++;

    if (GOD) { // keep the base fed so it survives to exercise every wave
      state.core.hp = state.core.maxHp;
      if (tick % 20 === 0) { for (const k of ['ferron_plate', 'cuprum_wire', 'gear', 'coke', 'steel_frame', 'circuit', 'kinetic_round']) state.addStock(k, 40); state.credits += 200; }
    }

    if (state.wave.number !== lastWave && state.wave.state === 'active') {
      lastWave = state.wave.number;
      log.push(`t=${Math.round(state.time)}s Wave ${state.wave.number} START threat=${state.threat.toFixed(2)}: ` +
        `credits=${Math.round(state.credits)} research=${Math.round(state.research)} ` +
        `plates=${state.stockOf('ferron_plate')} pwr=${(state.power.satisfaction).toFixed(2)} ` +
        `players=${state.units.aliveCount(0)} enemies=${state.units.aliveCount(1)} core=${Math.round(state.core.hp)}`);
    }
    if (state.wave.number >= MAX_WAVES && state.wave.state === 'peace') break;
  }
} catch (e) {
  errors++;
  log.push('EXCEPTION at tick ' + tick + ': ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 6).join('\n'));
}

const secs = ((Date.now() - t0) / 1000).toFixed(1);
console.log(log.join('\n'));
console.log('\n--- RESULT ---');
console.log(`status=${state.status} wavesSurvived=${state.stats.wavesSurvived} enemiesKilled=${state.stats.enemiesKilled} ` +
  `unitsProduced=${state.stats.unitsProduced} unitsLost=${state.stats.unitsLost} itemsCrafted=${state.stats.itemsCrafted}`);
console.log(`simSeconds=${Math.round(state.time)} realSeconds=${secs} ticks=${tick} errors=${errors} finalCredits=${Math.round(state.credits)} threat=${state.threat.toFixed(2)}`);
process.exit(errors ? 1 : 0);
