// The Conveyor Front — bootstrap & game controller (3D). Wires engine, world, factory & military
// sims, the 3D renderer, input, and HUD; owns build interaction and the fixed-timestep pipeline.
// The world is fully 3D (Three.js) with a free camera; left-click is reserved for the game while
// right-drag orbits, middle-drag/keys pan, and the wheel zooms (handled by MapControls).
import { WORLD, DIR, START } from './core/config.js';
import { GameState, resetIds } from './core/state.js';
import { EV } from './core/events.js';
import { GameLoop } from './engine/loop.js';
import { Input } from './engine/input.js';
import { Renderer3D } from './render3d/renderer3d.js';
import { VFX3D } from './render3d/vfx3d.js';
import { generateMap } from './world/mapgen.js';
import { getBuilding, buildableList } from './factory/buildings.js';
import { BeltNetwork } from './factory/belts.js';
import { ProductionSystem } from './factory/production.js';
import { PowerSystem } from './factory/power.js';
import { SpatialGrid } from './military/spatialGrid.js';
import { UnitSystem } from './military/combat.js';
import { DeployManager } from './military/deploy.js';
import { WaveManager } from './military/waves.js';
import { ResearchSystem } from './tech/research.js';
import { getFaction, FACTIONS } from './military/factions.js';
import { getDoctrine, doctrineList } from './tech/doctrines.js';
import { getStratagem, activateStratagem, tickStratagems } from './military/stratagems.js';
import { HUD } from './ui/hud.js';
import { AudioSystem } from './render/audio.js';
import { saveGame, loadGame, hasSave, clearSave } from './core/save.js';

class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new Renderer3D(this.canvas);
    this.input = new Input(this.canvas);
    this.loop = new GameLoop({ update: (dt, t) => this.update(dt, t), render: (a, d) => this.render(a, d) });
    this.state = null;
    this.tool = { key: null, dir: DIR.E };
    this.hud = null;
    this.autosaveTimer = 0;
    this.started = false;
    this.hover = null;
    window.addEventListener('resize', () => this.renderer.resize());
    this._wireInput();
    this.loop.start();
    this._showMenu();
  }

  // ---------------- Menu ----------------
  _showMenu() {
    const overlay = document.getElementById('overlay');
    const body = document.getElementById('overlay-body');
    overlay.classList.remove('hidden');
    const factions = Object.values(FACTIONS);
    body.innerHTML = `
      <div class="menu-cols">
        <div class="menu-col">
          <h3>The Loop</h3>
          <ul>
            <li><b>Mine</b> ore with drills on patches</li>
            <li><b>Smelt & assemble</b> plates → parts → munitions</li>
            <li><b>Forge units</b> as Pods in a Foundry</li>
            <li><b>Route Pods</b> on belts to a <b>Deployment Gate</b></li>
            <li>Pods hatch into an army that holds the front</li>
          </ul>
        </div>
        <div class="menu-col">
          <h3>The Belt Is The Battle</h3>
          <ul>
            <li>Where a belt ends is <b>where your army reinforces</b></li>
            <li><b>Counter</b> waves by retooling what you build</li>
            <li>Feed turrets <b>munitions</b> to change their damage</li>
            <li>Your factory's <b>Heat</b> escalates the enemy</li>
          </ul>
        </div>
        <div class="menu-col" id="faction-col">
          <h3>Choose Your Faction</h3>
          <div id="faction-list"></div>
        </div>
      </div>
      <div class="doctrine-picker">
        <h3 style="color:var(--accent);font-size:13px;text-transform:uppercase;letter-spacing:1px;margin:14px 0 8px">Choose Your Doctrine</h3>
        <div id="doctrine-list" class="doctrine-list"></div>
      </div>
      <div class="cam-hint">Right-drag orbit · Middle-drag / WASD pan · Wheel zoom · Left-click build/select</div>
      <div id="menu-actions" style="margin-top:8px;"></div>
    `;
    const list = body.querySelector('#faction-list');
    let chosen = 'ironclad';
    let chosenDoc = 'logistician';
    const docList = body.querySelector('#doctrine-list');
    const renderDoctrines = () => {
      docList.innerHTML = '';
      for (const d of doctrineList()) {
        const el = document.createElement('div');
        el.className = 'doctrine-chip' + (chosenDoc === d.id ? ' sel' : '');
        el.innerHTML = `<div class="dc-name">${d.icon || '◆'} ${d.name}</div><div class="dc-desc">${d.desc}</div>`;
        el.onclick = () => { chosenDoc = d.id; renderDoctrines(); };
        docList.appendChild(el);
      }
    };
    setTimeout(renderDoctrines, 0);
    const renderFactions = () => {
      list.innerHTML = '';
      for (const f of factions) {
        const el = document.createElement('div');
        el.style.cssText = `cursor:pointer;padding:8px;border-radius:6px;margin-bottom:6px;border:1px solid ${chosen === f.key ? f.color : 'var(--panel-border)'};background:${chosen === f.key ? 'rgba(57,198,255,0.08)' : 'transparent'};`;
        el.innerHTML = `<div style="font-weight:700;color:${f.color}">${f.name}</div><div style="font-size:11.5px;color:var(--text-dim)">${f.blurb}</div><div style="font-size:11px;color:var(--accent2);margin-top:3px">${f.bonus.desc}</div>`;
        el.onclick = () => { chosen = f.key; renderFactions(); };
        list.appendChild(el);
      }
    };
    renderFactions();
    const actions = body.querySelector('#menu-actions');
    const startBtn = document.createElement('button');
    startBtn.className = 'menu-btn';
    startBtn.textContent = 'DEPLOY';
    startBtn.onclick = () => this.newGame(chosen, null, chosenDoc);
    actions.appendChild(startBtn);
    if (hasSave()) {
      const cont = document.createElement('button');
      cont.className = 'menu-btn secondary';
      cont.textContent = 'Continue';
      cont.onclick = () => this.continueGame();
      actions.appendChild(cont);
    }
  }

  _hideMenu() { document.getElementById('overlay').classList.add('hidden'); }

  // ---------------- New / continue game ----------------
  newGame(faction, savedState = null, doctrineId = null) {
    resetIds();
    let state;
    if (savedState) {
      state = savedState;
    } else {
      const seed = (Math.floor(Date.now() % 1e9) ^ 0x1234) >>> 0;
      const { world } = generateMap(seed);
      state = new GameState({ world, seed, faction });
      const fac = getFaction(faction);
      state.credits = fac.startCredits || START.CREDITS;
      if (doctrineId) state.doctrine = getDoctrine(doctrineId) || null;
    }
    this.state = state;
    this._attachSystems(state);
    if (!savedState) this._placeStartKit(state);
    this.renderer.setState(state);
    try { this.renderer.fx = new VFX3D(this.renderer.scene, state, this.renderer.camera); } catch (e) { console.error('[vfx3d]', e); }
    this.hud = new HUD(state, this);
    this._bindEvents(state);
    this._hideMenu();
    this.started = true;
    document.getElementById('minimap').classList.add('visible');
    if (!savedState) this._tutorial();
  }

  continueGame() {
    const data = loadGame();
    if (!data) { this.newGame('ironclad'); return; }
    this.newGame(data.faction, data.state);
  }

  _attachSystems(state) {
    state.grid = new SpatialGrid(state.world.w, state.world.h, 6);
    state.beltNet = new BeltNetwork(state);
    state.units = new UnitSystem(state, state.grid);
    state.deploy = new DeployManager(state);
    // Visual juice is handled entirely by the 3D VFX system (renderer.fx = VFX3D), which
    // subscribes to the same bus events; the old 2D EffectsSystem is intentionally not attached.
    this.audio = new AudioSystem(state); state.audio = this.audio;
    this.production = new ProductionSystem(state);
    this.power = new PowerSystem(state);
    this.research = new ResearchSystem(state);
    this.waves = new WaveManager(state, 20);
    state._systems = { production: this.production, power: this.power, research: this.research, waves: this.waves };
    this.audio.enable(); // within the DEPLOY click gesture
  }

  _placeStartKit(state) {
    state.addBuilding('core', state.core.x, state.core.y, 0, { skipCheck: true });
    state.addStock('ferron_plate', 30);
    state.addStock('cuprum_wire', 30);
    state.addStock('gear', 12);
    state.addStock('coke', 20);
  }

  _tutorial() {
    const msgs = [
      { t: 'Welcome, Commander. Your Command Core is the tall structure on the left — protect it.', k: 'good', d: 0 },
      { t: 'Build a Mining Drill [1] on an ore patch, then belts [B] to carry ore. Right-drag to orbit the camera.', k: 'info', d: 5 },
      { t: 'Forge units in a Foundry [5], then route their Pods on belts to a Deployment Gate [6].', k: 'info', d: 10 },
      { t: 'A wave approaches from the Rift. Where your belts reach the front is where your army appears.', k: 'warn', d: 15 },
    ];
    for (const m of msgs) setTimeout(() => this.notify(m.t, m.k), m.d * 1000);
  }

  _bindEvents(state) {
    state.bus.on(EV.NOTIFY, (n) => { if (!n.quiet) this.notify(n.text, n.kind); });
    state.bus.on(EV.WAVE_INCOMING, (e) => this.hud && this.hud.onWaveIncoming(e));
    state.bus.on(EV.WAVE_START, (e) => { this.notify(`WAVE ${e.number} INCOMING — ${e.total} hostiles`, 'danger'); this.hud && this.hud.onWaveStart(e); });
    state.bus.on(EV.WAVE_CLEARED, (e) => { this.notify(`Wave ${e.number} cleared! +${Math.round(e.reward)} credits`, 'good'); this.hud && this.hud.onWaveCleared(e); });
    state.bus.on(EV.GAME_OVER, () => this._endScreen(false));
    state.bus.on(EV.VICTORY, () => this._endScreen(true));
    state.bus.on(EV.TECH_UNLOCKED, () => this.hud && this.hud.refreshBuildBar());
    // ore-depletion visuals: when a tile empties, the renderer hides its crystal
    state.bus.on('ore:depleted', (t) => { (this.renderer._depleteQueue || (this.renderer._depleteQueue = [])).push(t); });
  }

  notify(text, kind = 'info') {
    const box = document.getElementById('notifications');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'notif ' + (kind === 'good' ? 'good' : kind === 'warn' ? 'warn' : kind === 'danger' ? 'danger' : '');
    el.textContent = text;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  // ---------------- Build interaction ----------------
  selectBuild(key) {
    this.tool.key = (this.tool.key === key) ? null : key;
    this.renderer.setSelected(null);
    if (!this.tool.key) this.renderer.setGhost(null);
    if (this.hud) this.hud.setSelectedBuild(this.tool.key);
  }

  _tileAt(sx, sy) {
    const t = this.renderer.screenToTile(sx, sy);
    if (!t) return null;
    return { x: t.x, y: t.y };
  }

  // Activate a stratagem: global fires now; targeted arms the next battlefield click.
  useStratagem(id) {
    const sg = getStratagem(id);
    if (!sg || (this.state.stratCd[id] || 0) > 0) return;
    if (sg.type === 'targeted') {
      this._armedStrat = id;
      this.notify(`${sg.name} — click a target area`, 'warn');
    } else if (activateStratagem(this.state, id)) {
      this.notify(`${sg.name} engaged`, 'good');
    }
    if (this.hud && this.hud.refreshStratagems) this.hud.refreshStratagems();
  }

  _updateGhost() {
    if (!this.tool.key || !this.hover) { this.renderer.setGhost(null); return; }
    const def = getBuilding(this.tool.key);
    const x = this.hover.x, y = this.hover.y;
    const battleOk = def.category === 'military' || def.category === 'core';
    const valid = this.state.canAfford(def.cost) &&
      this.state.world.canPlace(x, y, def.w || 1, def.h || 1, { allowBattleZone: battleOk, needsOre: def.needsOre });
    this.renderer.setGhost(this.tool.key, x, y, this.tool.dir, valid);
  }

  placeBuilding(key, x, y, dir) {
    const s = this.state, def = getBuilding(key);
    if (!def) return false;
    if (!s.canAfford(def.cost)) { this.notify('Not enough resources', 'warn'); return false; }
    const b = s.addBuilding(key, x, y, dir);
    if (!b) return false;
    s.spend(def.cost);
    const fac = getFaction(s.faction);
    if (fac.bonus && fac.bonus.buildingHp) { b.maxHp = Math.round(b.maxHp * fac.bonus.buildingHp); b.hp = b.maxHp; }
    return true;
  }

  removeAt(x, y) {
    const b = this.state.buildingAt(x, y);
    if (!b) return;
    const def = getBuilding(b.key);
    if (def && def.unremovable) { this.notify('The Core cannot be removed', 'warn'); return; }
    if (def && def.cost && def.cost.credits) {
      // Nomad Coalition reclaims more from wrecks (salvageMult); default 50% refund.
      const salvage = 0.5 * ((this.state.factionBonus && this.state.factionBonus.salvageMult) || 1);
      this.state.credits += Math.floor(def.cost.credits * salvage);
    }
    this.state.removeBuilding(b.id);
  }

  _wireInput() {
    const inp = this.input;
    inp.onMove = (x, y) => {
      const t = this._tileAt(x, y);
      this.hover = t;
      this.renderer.hover = t;
      this._updateGhost();
    };
    inp.onClick = (x, y, btn) => {
      if (!this.started || btn !== 0) return;
      // consume a click as a targeted-stratagem strike
      if (this._armedStrat) {
        const tt = this.renderer.screenToTile(x, y);
        if (tt) activateStratagem(this.state, this._armedStrat, tt.fx, tt.fz);
        this._armedStrat = null;
        if (this.hud) this.hud.refreshStratagems && this.hud.refreshStratagems();
        return;
      }
      const t = this._tileAt(x, y);
      if (!t) return;
      if (this.tool.key) {
        this.placeBuilding(this.tool.key, t.x, t.y, this.tool.dir);
        this._updateGhost();
      } else {
        const b = this.state.buildingAt(t.x, t.y);
        this.renderer.setSelected(b ? b.id : null);
        if (this.hud) this.hud.onSelectBuilding(b);
      }
    };
    inp.onContext = (x, y) => {
      // right-click (not a right-drag orbit) cancels the tool or demolishes
      if (this.input.dragMoved) return;
      if (this.tool.key) { this.selectBuild(null); return; }
      const t = this._tileAt(x, y);
      if (t && this.state.buildingAt(t.x, t.y)) this.removeAt(t.x, t.y);
    };
    inp.onDragStart = (x, y, btn) => {
      this._dragPaint = (btn === 0 && this.tool.key === 'belt');
      if (this._dragPaint) {
        this._dragPrev = this._tileAt(x, y);
        if (this._dragPrev) this.placeBuilding('belt', this._dragPrev.x, this._dragPrev.y, this.tool.dir);
      }
    };
    inp.onDrag = (dx, dy, x, y, btn) => {
      if (!this._dragPaint) return; // right/middle drags belong to the camera controls
      const t = this._tileAt(x, y);
      if (!t || !this._dragPrev) return;
      if (t.x !== this._dragPrev.x || t.y !== this._dragPrev.y) {
        let d = this.tool.dir;
        if (t.x > this._dragPrev.x) d = DIR.E; else if (t.x < this._dragPrev.x) d = DIR.W;
        else if (t.y > this._dragPrev.y) d = DIR.S; else if (t.y < this._dragPrev.y) d = DIR.N;
        this.tool.dir = d;
        this.placeBuilding('belt', t.x, t.y, d);
        this._dragPrev = t;
        this._updateGhost();
      }
    };
    inp.onDragEnd = () => { this._dragPaint = false; };
    inp.onKey = (key, down) => {
      if (!down || !this.started) return;
      if (key === 'r') { this.tool.dir = DIR.CW[this.tool.dir]; this._updateGhost(); }
      else if (key === 'escape') { this.selectBuild(null); this.renderer.setSelected(null); this._armedStrat = null; }
      else if (key === ' ') { this.loop.togglePause(); this.hud && this.hud.refreshTopbar(); }
      else if (key === 'g') this.renderer.showRanges = !this.renderer.showRanges;
      else {
        for (const def of buildableList(this.state.tech.unlocked)) {
          if (def.hotkey === key) { this.selectBuild(def.key); break; }
        }
      }
    };
  }

  // ---------------- Update / render ----------------
  update(dt, tick) {
    const s = this.state;
    if (!s || s.status !== 'playing') return;
    s.time += dt;

    // keyboard camera pan (screen-relative, applied by the renderer)
    const inp = this.input;
    let px = 0, pz = 0;
    if (inp.isDown('a') || inp.isDown('arrowleft')) px -= 1;
    if (inp.isDown('d') || inp.isDown('arrowright')) px += 1;
    if (inp.isDown('w') || inp.isDown('arrowup')) pz += 1;
    if (inp.isDown('s') || inp.isDown('arrowdown')) pz -= 1;
    this.renderer.setPan(px, pz);

    tickStratagems(s, dt);
    this.power.update(dt);
    this.production.update(dt);
    s.beltNet.update(dt);
    this.research.update(dt);
    s.deploy.update(dt);
    this.waves.update(dt);
    s.units.update(dt, tick);

    this.autosaveTimer += dt;
    if (this.autosaveTimer > 20) { this.autosaveTimer = 0; try { saveGame(s); } catch (e) {} }
  }

  render(alpha, frameDt) {
    this.renderer.render(alpha, frameDt);
    if (this.hud) this.hud.update(frameDt, this.loop);
  }

  _endScreen(win) {
    const overlay = document.getElementById('overlay');
    const body = document.getElementById('overlay-body');
    overlay.classList.remove('hidden');
    const s = this.state;
    body.innerHTML = `
      <h2 style="color:${win ? 'var(--accent2)' : 'var(--enemy)'};font-size:32px;margin-bottom:6px">${win ? 'VICTORY' : 'THE CORE HAS FALLEN'}</h2>
      <p style="color:var(--text-dim);margin-bottom:14px">${win ? 'You held the Conveyor Front and shattered the Rift.' : 'The line collapsed. The factory falls silent.'}</p>
      <div style="display:flex;gap:20px;justify-content:center;color:var(--text-dim);font-size:13px;margin-bottom:16px">
        <div>Waves survived<br><b style="color:var(--text);font-size:22px">${s.stats.wavesSurvived}</b></div>
        <div>Enemies killed<br><b style="color:var(--text);font-size:22px">${s.stats.enemiesKilled}</b></div>
        <div>Units forged<br><b style="color:var(--text);font-size:22px">${s.stats.unitsProduced}</b></div>
      </div>
      <button class="menu-btn" id="again">Play Again</button>`;
    clearSave();
    body.querySelector('#again').onclick = () => { overlay.classList.add('hidden'); location.reload(); };
  }
}

window.addEventListener('DOMContentLoaded', () => { window.GAME = new Game(); });
