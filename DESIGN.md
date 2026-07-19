# THE CONVEYOR FRONT — Game Design & Architecture

> A browser strategy game that fuses **Factorio** (factory automation, conveyor logistics,
> production chains, power, tech) with **Mechabellum** (tactical auto-battler, unit counters,
> positioning, upgrades). Built with plain ES modules + fully 3D WebGL (vendored Three.js), no build step.

---

## 1. The Pitch

**Your factory *is* your army.** One continuous map is both your factory floor and the
battlefield. You mine ore, refine it through production chains, and manufacture military units
as physical goods. Those units ride your conveyor belts to the front line, where they deploy
and fight an escalating enemy. Win by out-producing *and* out-thinking the enemy — you must
build the right counters and route them to the right place, in real time.

## 2. The Signature (Novel) Mechanic — "THE BELT IS THE BATTLE"

No shipped game couples Mechabellum-deep counters/positioning with Factorio-deep physical
logistics. That intersection is our identity, expressed through three pillars:

1. **Belt-terminus deployment.** A unit is manufactured as a physical **Unit Pod** item. It
   travels your belts like any other item. When a pod reaches a **Deployment Gate** at the
   front, it hatches into a live combat unit that advances into the battle zone. *Where a belt
   terminates determines where your army reinforces.* Reroute a belt → reroute your army, live.
   Your logistics topology **is** your tactical deployment.

2. **Crafted counters (retooling latency).** You can't click-buy a counter. To field one you
   must build or retool its production chain — which costs throughput and time. You are always
   fighting the army you scouted a minute ago. The core tension: keep fast **generalist** lines
   (cheap, weaker) or commit to slow **specialist** lines (stronger, brittle, telegraphed)?

3. **Loadout feeding (ammo-typed counters).** Certain units and turrets change their damage
   type based on the **munition** your belts currently feed them: **Kinetic** (anti-armor),
   **Flak** (anti-air), **Incendiary** (anti-swarm). Re-countering can be as fast as re-routing
   a different material to the same chassis — a fluid logistics overlay on a static army.

**The Factorio bridge — Heat & Threat.** Every machine emits **Heat** (pollution analogue).
Cumulative Heat raises the enemy **Threat** level (evolution factor), which scales each wave's
size *and* composition. Bigger factory → bigger war. Growth is a decision, not a freebie.

**Design north star:** the counter meta must be *unplayable without* the logistics, and the
logistics *pointless without* the tactical read. Never two adjacent shallow layers.

## 3. The Core Loop

```
  BUILD/PEACE window ──► SCOUT next wave (partial comp preview) ──► RETOOL & ROUTE
        ▲                                                                │
        │                                                                ▼
   rewards, research,                                            WAVE (continuous combat)
   threat rises  ◄──────────────  survive & push the line  ◄────────────┘
```

- **Peace window** between waves: expand mining, deepen production, place turrets, route belts
  to gates, research tech, retool assemblers to counter the scouted wave.
- **Wave:** enemies stream from the rift (right edge) toward your Core. Your produced units +
  turrets hold the frontier. Combat is continuous and fed live by your factory.
- **Lose** if Core HP → 0 (breaching enemies damage it). **Progress** by surviving escalating
  waves; **win** the campaign by defeating the final Rift Apex wave. Endless mode after.
- **Rewards:** surviving a wave grants Credits + a choice of **reward cards** (Mechabellum-style:
  income, unit unlock, free elite unit, cost reducer, munition tech, one-time orbital strike).

## 4. Economy

- **Credits (Supplies):** spendable currency for placing buildings, deploying, and upgrades.
  Earned by surviving waves, salvaging wrecks, and income cards.
- **Research points:** produced by Labs consuming science packs; spent on the tech tree.
- **Item stockpile:** the physical items your factory holds (raw + intermediate). Build costs
  can draw from stock; the deep game is throughput, not hoarding.

## 5. Resources & Production (Factorio layer)

**Raw ores:** `ferron` (structure/plates), `cuprum` (wiring/circuits), `carbon` (fuel/plastics/
power), `silicon` (chips/concrete), `aether` (rare exotic near the frontier → advanced weapons).
Ore patches are **finite and deplete** → forced expansion.

**Production spine** (mirrors Factorio's circuit backbone):
`ore → plate/wafer → gear/wire → circuit → advanced circuit → processor`, plus a **munitions**
branch (kinetic/flak/incendiary) and a **unit-pod** branch (frames + circuits + munitions →
Unit Pods → army), plus **science packs** for research.

**Power:** one shared grid; if demand > supply, **brownout** throttles *all* machines
proportionally (Factorio's scaling gate). Tiers: Steam (water+carbon), Solar+Accumulator, Aether
Reactor.

## 6. Military (Mechabellum layer)

**Counters are emergent, not scripted.** Each unit is defined by four axes; the RPS falls out:

- `targets`: `ground` | `air` | `both`
- `damage`: `single` (big precise shots) | `splash` (AoE) | `ramp` (grows on one target) |
  `dot` (burn) | `multi` (chains/beams)
- `range`: `melee` | `short` | `med` | `long` | `vlong`
- `defense`: `hp` (raw health) | `armor` (flat reduction, folds to rapid fire) | `shield`
  (absorbs one hit regardless of size, folds to rapid/ignore)

Emergent triangle: **splash > swarm > single-target > splash/giants**, with orthogonal axes:
air needs anti-air; range = free damage unless fast divers close; shields eat single big hits
but fold to rapid low-per-hit fire; ramping damage kills giants; chaff eats aggro.

**Roles:** `chaff, line, artillery, tank, giant, air, support`. **Cost tiers:** 60/120/220/400/650.

**Upgrades (two systems):**
- Per-unit **specialist tech** (applies to all of a type): e.g., Crawler *Acid*, Fang *Anti-Air*,
  Marksman *EMP Shot*/*Range*, Melting-Point *Range*/*Lifesteal*. Researched/unlocked.
- **Army-wide research:** income, cost reducers, unit-cap, belt tiers, new units.

**Factions (5):** player picks one at start; each reshapes *style*, not just numbers.
- **Ironclad Union** (starter): cheap robust armor, straightforward production, kinetic-focused.
- **Arc Dynamics:** energy/air, shields, ramping beams, Aether-hungry, high-tech.
- **Hive Foundry:** mass swarms + War-Factory drip units, biomechanical, incendiary-focused.
- **Cinder Legion:** heat/incendiary specialists — tougher buildings, +incendiary damage, and a
  reduced Heat penalty so they can run their factory hotter.
- **Nomad Coalition:** salvage/mobility — faster units, stronger shield regen, and bonus salvage
  income, trading staying power for tempo.
Enemy: **The Rift** — corrupted machines, escalating via Threat. Full world/faction fiction lives
in **[LORE.md](LORE.md)** and the in-game Codex.

**Commander Doctrines (opening choice, tech/doctrines.js).** At the start you also pick one of five
doctrines that apply *army-wide* multipliers via `recomputeEffects` (idempotent — recomputed from a
clean base each time): **Logistician** (economy/logistics), **Warmonger** (damage), **Industrialist**
(production/power), **Vanguard** (durability), **Technocrat** (research). Doctrine + faction stack to
define your build's identity.

**Stratagems (active abilities, military/stratagems.js).** Cooldown-gated buttons on the HUD.
*Global* stratagems write timed buffs to `state.buffs.{player,enemy}`, read by `combat.js` each
tick; the one *targeted* stratagem fires at a clicked ground point:
- **Overdrive** (global, 55s): your units move & fire ×1.5 and hit +15% for 9s.
- **Aegis** (global, 60s): grant every unit a 70-pt shield and +3 armor for 11s.
- **Barrage** (targeted, 34s): heavy artillery on a clicked area (700 splash) — arm, then aim with a click.
- **EMP Pulse** (global, 48s): enemy units slowed to 35% speed & fire rate for 6s.
- **Rally** (global, 50s): units surge (×1.8 speed, +10% dmg) and heal 20% for 7s.

Cooldowns tick in the main loop; targeting resolves through the renderer's ground-plane raycast.

## 7. Technical Architecture

Plain ES modules, **fully 3D WebGL via a vendored Three.js r169**, **no build step** (an import
map in `index.html` resolves `three` / `three/addons/` to `vendor/`). Served statically (dev:
`node serve.js`; prod: GitHub Pages — use **relative** paths). Fixed-timestep deterministic sim
(20 Hz) decoupled from rAF rendering with interpolation. Seeded RNG. Data-oriented hot paths (SoA
typed arrays for units/projectiles/belt items), plain objects for the few heterogeneous things
(building types). Save = plain-data JSON + version + migrations.

**Rendering (src/render3d).** A single Three.js scene under a **free isometric camera**
(MapControls: right-drag orbit, middle-drag/WASD pan, wheel zoom; left-click is reserved for the
game via ground-plane raycasting). The sim's tile (x,y) maps to world (x, height, y) — ground is
the XZ plane, up is +Y. Every unit/building/prop is generated procedurally from a **low-poly
"parts" contract** (`models.js`): a builder returns a flat list of positioned primitives, each
merged (BufferGeometryUtils) into one geometry per type and drawn as an **InstancedMesh** batch
(units, belts, belt items, projectiles) so hundreds of entities cost a handful of draw calls.
Terrain is one flat-shaded per-tile mesh with value-noise relief; a `vfx3d.js` system layers
additive particles, tracers, shockwave rings, scorch decals and screen shake over the sim events.

### Module map (ownership)
```
src/
  core/     config.js  rng.js  events.js  state.js  save.js        [SPINE — orchestrator]
  engine/   loop.js  input.js  pool.js                             [SPINE]
  render3d/ renderer3d.js  models.js  unitModels.js                [3D render agents]
            buildingModels.js  terrain3d.js  env3d.js  vfx3d.js
  render/   audio.js                                               [audio — WebAudio SFX + music]
  world/    grid.js  mapgen.js                                     [SPINE]
  factory/  buildings.js  recipes.js  items.js                     [CONTENT agent B]
            belts.js  production.js  power.js                      [SPINE — factory sim]
  military/ units.js  factions.js  roster.js  stratagems.js        [CONTENT agent A]
            combat.js  spatialGrid.js  waves.js  deploy.js         [SPINE — combat sim]
  tech/     techtree.js  research.js  doctrines.js                 [CONTENT B + SPINE]
  ui/       hud.js  codex.js                                       [UI agent]
  main.js   wiring, scene, autosave                                [SPINE]
```
vendor/     three.module.js + addons (MapControls, BufferGeometryUtils)  [committed, no npm]

## 8. Data Schemas (the contracts build agents implement)

### ItemDef (factory/items.js)
```js
{ key:'ferron_plate', name:'Ferron Plate', category:'material'|'component'|'munition'|'pod'|'science',
  color:'#8a9bb0', tier:0, draw(ctx,s){...} }   // draw is a small procedural icon (16px)
```

### Recipe (factory/recipes.js)
```js
{ id:'smelt_ferron', machine:'smelter', time:2.0,           // seconds at 1x speed
  in:{ ferron_ore:1 }, out:{ ferron_plate:1 }, tech:null }   // tech = gating tech id or null
```

### BuildingDef (factory/buildings.js)
```js
{ key:'smelter', name:'Smelter', category:'production'|'mining'|'power'|'logistics'|'military'|'core',
  w:2, h:2, cost:{ credits:30 }, power:-90,          // negative = consumes, positive = produces (W)
  heat:2,                                             // pollution/tick contribution
  machine:true, recipes:['smelt_ferron','smelt_cuprum'], // for production buildings
  hp:200, tech:null, hotkey:'2',
  draw(ctx, s, b, theme){...} }                        // procedural art, size s px
```
Special building behaviors keyed by `key` (miner, belt, inserter, boiler, turbine, lab,
deploy_gate, turret, unit_assembler) are handled by the factory/combat sims.

### UnitDef (military/units.js, roster.js)
```js
{ key:'crawler', name:'Crawler', faction:'ironclad'|'arc'|'hive'|'cinder'|'nomad'|'rift', role:'chaff',
  cost:60, pod:'pod_crawler',            // the item that produces it (recipe output)
  hp:70, armor:0, shield:0, speed:2.4,   // speed in tiles/sec
  targets:'ground', damage:'single', range:'melee', rangeTiles:0.8,
  dps:22, atkInterval:0.6, splashRadius:0, packSize:4,   // packSize>1 => deploys as a group
  upgrades:['acid','loose_formation','mass_produce'] }
// Visuals: a 3D model builder registered in render3d/unitModels.js (see ModelBuilder below).
// A legacy 2D draw(ctx,s,team,t) may remain for small HUD/build-bar icons only.
```

### ModelBuilder (render3d/models.js contract — units + buildings)
```js
// (M) => Part[]                         for units      registerUnitModel('crawler', fn)
// (M, def) => Part[]                    for buildings   registerBuildingModel('smelter', fn)
// Part = { geo: THREE.BufferGeometry, color: hex|'team'|'team2'|'glow', glow?: boolean }
// M is a primitive toolkit (box/cyl/tube/sphere/hemi/cone/torus + palette M.C); never import THREE.
// Parts merge into ONE geometry per type; 'glow' parts bake into a separate emissive layer.
```

### TechDef (tech/techtree.js)
```js
{ id:'belts2', name:'Fast Belts', cost:{ auto:40 }, requires:['start'], tier:1,
  unlocks:{ buildings:['belt_fast'], recipes:[], units:[], upgrades:[], effects:[{type:'unit_cap',v:10}] },
  desc:'...' }        // cost keyed by science pack: auto, logi, mil, chem
```

### Faction (military/factions.js)
```js
{ key:'ironclad', name:'Ironclad Union', color:'#39c6ff', blurb:'...',
  startUnits:['crawler','fang'], startTech:['start'], bonus:{...}, startBuildings:[...] }
```

## 9. Central GameState (core/state.js) — the single source of truth

Systems read/mutate one `GameState`. Rebuildable caches (3D scene meshes, spatial grid, compiled
belt segments, active lists) are NOT serialized. See `core/state.js` for the authoritative shape
and helpers (`addBuilding`, `removeBuilding`, `addStock`, `spend`, `canAfford`).

## 10. Build Order

1. Engine shell (loop/camera/input/render) + map → **runs & pans at 60fps**. ✅
2. GameState + factory sim (belts, machines, power) + one deploy gate. 
3. Combat sim (SoA units, spatial grid, projectiles, counters) + waves.
4. Content breadth (units, recipes, tech, factions, sprites) — **parallel agents**.
5. UI/HUD/cards — **parallel agent**.
6. Art/juice/audio — **parallel agent**.
7. Integrate, verify (Playwright), balance, polish, tutorial.
