# THE CONVEYOR FRONT

**Your factory *is* your army.** A browser strategy game that fuses **Factorio**-style factory
automation with **Mechabellum**-style tactical auto-battler combat — one continuous world that is
both your factory floor and the battlefield.

Mine ore, refine it through production chains, and manufacture military units as physical goods.
Those units ride your **conveyor belts** to the front line, where they deploy and fight an
escalating enemy. Win by out-producing *and* out-thinking the Rift.

> **The signature mechanic — "The Belt Is The Battle":**
> Units are manufactured as physical **Unit Pods** that travel your belts to **Deployment Gates**.
> *Where a belt terminates is where your army reinforces.* Reroute a belt → reroute your army.
> Counter the enemy by **retooling** what your factory builds (throughput + latency have a cost),
> and feed turrets **munitions** to change their damage type on the fly. Your factory's **Heat**
> escalates the enemy Threat — grow too fast and you summon a bigger war.

## Play

No build step — it's plain ES modules + HTML5 Canvas.

```bash
npm start          # serves at http://localhost:8080
# or: python3 -m http.server 8080
```

Then open `http://localhost:8080`. It also deploys as static files to GitHub Pages.

## How to play

1. **Mine** — place a Mining Drill `[1]` on an ore patch.
2. **Refine** — feed ore to a Smelter `[2]` → plates; an Assembler `[3]` makes parts, munitions,
   and science packs. Pick each machine's recipe by selecting it.
3. **Power** — build a Coke Generator `[8]` or Solar `[9]`. Power is a shared grid: if demand
   exceeds supply, *everything* slows (brownout). The Core provides 300W to start.
4. **Forge** — a Unit Foundry `[5]` turns parts into **Unit Pods**. Choose which unit to build.
5. **Route** — lay Conveyor Belts `[B]` (click-drag to draw) from the Foundry's output to a
   **Deployment Gate** `[6]` near the front. Pods that reach the gate hatch into live units.
6. **Defend & counter** — read the scouted wave, then build the right counters. Feed turrets `[V]`
   munitions via belt to set their damage type. Research `[Research]` unlocks tech; upgrade unit
   types under `[Units]`.

### The counter web (emergent, not scripted)
- **Splash** beats **swarms**; **swarms** beat **single-target**; **single-target** beats **splash/giants**.
- **Air** needs **anti-air** (Flak). **Range** is free damage unless fast divers close in.
- **Shields** absorb one big hit (fold to rapid fire); **armor** is flat reduction (folds to rapid fire).
- **Ramping** damage (Melting Point) melts giants — but chaff distracts it.

### Controls
| Input | Action |
|---|---|
| Left-click | Place selected building / select a building |
| Left-drag (Belt tool) | Draw a line of belts |
| Right-drag / middle-drag | Pan the camera |
| Mouse wheel | Zoom |
| `R` | Rotate build direction |
| `1`–`9`, `B`, `V`, `N` | Build hotkeys |
| Right-click | Cancel tool / demolish |
| `Esc` | Deselect |
| `G` | Toggle turret ranges |
| Space | Pause |

## Architecture

Plain ES modules, fixed-timestep deterministic sim (20 Hz) decoupled from `requestAnimationFrame`
rendering with interpolation. Seeded RNG. Data-oriented hot paths (Structure-of-Arrays for units
and belt items), procedural art baked to a sprite cache. See **[DESIGN.md](DESIGN.md)** for the
full design and module contracts.

```
src/core      state, config, rng, events, save
src/engine    loop, camera, input, pool
src/render    spriteCache, renderer, effects, audio
src/world     grid, mapgen
src/factory   buildings, recipes, items, belts, production, power  (+ catalog: extension seam)
src/military  units, factions, upgrades, combat, spatialGrid, waves, deploy  (+ roster: extension seam)
src/tech      techtree, research
src/ui        hud
```

## What's in it

- **3 playable factions** (Ironclad Union, Arc Dynamics, Hive Foundry), each with a distinct
  roster and a passive that reshapes your style — plus the enemy **Rift**.
- **28 units** modelled on four emergent counter axes (target type × damage profile × range ×
  defense), **14 Rift enemy types** that each teach a counter lesson, and **per-unit specialist
  tech** you research and commit to.
- **32 buildings** across mining / logistics / production / power / military, including belt,
  drill, furnace, foundry, generator and turret **tiers** (railgun, flak, mortar, gatling…).
- A **27-node tech tree**, a deep **production chain** (ore → plates → circuits → munitions →
  Unit Pods → science), a shared **power grid** with brownouts, and **Heat → Threat** escalation.
- **Mechabellum-style reward cards** drafted between waves, an in-game **Codex/field manual**,
  procedural **particle effects**, synthesized **WebAudio** SFX + adaptive music, autosave, and
  a colorblind-friendly HUD.

## Verify & tooling

```bash
npm run verify              # headless Chromium smoke test: boots the game, exercises
                            # production/deploy/waves/combat, checks for errors, saves screenshots
node scripts/playtest.mjs   # pure-Node headless simulation (no browser): builds a base and runs
                            #   [seed] [waves]    many waves; a fast stability + balance harness (CI uses this)
node scripts/perf.mjs       # fps-scaling probe across unit counts
node scripts/shot-battle.mjs# stages a live battle and screenshots it
```

## Credits

Design & implementation built autonomously. Inspired by Factorio (Wube), Mechabellum (Game River),
and Mindustry (Anuke). MIT licensed.
