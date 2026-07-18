# THE CONVEYOR FRONT — Game Design & Architecture

> A browser strategy game that fuses **Factorio** (factory automation, conveyor logistics,
> production chains, power, tech) with **Mechabellum** (tactical auto-battler, unit counters,
> positioning, upgrades). Built with plain ES modules + HTML5 Canvas, no build step.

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

**Factions:** player picks one at start; each reshapes *style*, not just numbers.
- **Ironclad Union** (starter): cheap robust armor, straightforward production, kinetic-focused.
- **Arc Dynamics:** energy/air, shields, ramping beams, Aether-hungry, high-tech.
- **Hive Foundry:** mass swarms + War-Factory drip units, biomechanical, incendiary-focused.
Enemy: **The Rift** — corrupted machines, escalating via Threat.

## 7. Technical Architecture

Plain ES modules, HTML5 Canvas, **no build step**. Served statically (dev: `node serve.js`;
prod: GitHub Pages — use **relative** paths). Fixed-timestep deterministic sim (20 Hz) decoupled
from rAF rendering with interpolation. Seeded RNG. Data-oriented hot paths (SoA typed arrays for
units/projectiles/belt items), plain objects for the few heterogeneous things (building types).
Procedural art **baked to a bitmap sprite cache**. Save = plain-data JSON + version + migrations.

### Module map (ownership)
```
src/
  core/     config.js  rng.js  events.js  state.js  save.js        [SPINE — orchestrator]
  engine/   loop.js  camera.js  input.js  pool.js                  [SPINE]
  render/   spriteCache.js  renderer.js  effects.js  audio.js      [SPINE + art agent]
  world/    grid.js  mapgen.js                                     [SPINE]
  factory/  buildings.js  recipes.js  items.js                     [CONTENT agent B]
            belts.js  production.js  power.js                      [SPINE — factory sim]
  military/ units.js  factions.js                                  [CONTENT agent A]
            combat.js  spatialGrid.js  waves.js  deploy.js         [SPINE — combat sim]
  tech/     techtree.js  research.js                               [CONTENT B + SPINE]
  ui/       hud.js  buildbar.js  panels.js  tooltip.js  cards.js   [UI agent]
  main.js   wiring, scene, autosave                                [SPINE]
```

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

### UnitDef (military/units.js)
```js
{ key:'crawler', name:'Crawler', faction:'ironclad'|'arc'|'hive'|'rift', role:'chaff',
  cost:60, pod:'pod_crawler',            // the item that produces it (recipe output)
  hp:70, armor:0, shield:0, speed:2.4,   // speed in tiles/sec
  targets:'ground', damage:'single', range:'melee', rangeTiles:0.8,
  dps:22, atkInterval:0.6, splashRadius:0, packSize:4,   // packSize>1 => deploys as a group
  upgrades:['acid','loose_formation','mass_produce'],
  draw(ctx, s, team, t){...} }           // t = anim time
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

Systems read/mutate one `GameState`. Rebuildable caches (sprite cache, spatial grid, compiled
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
