// The Conveyor Front — bootstrap & game controller. Wires engine, world, factory & military
// sims, renderer, input, and HUD; owns build interaction and the fixed-timestep update pipeline.
import { TILE, CAMERA, WORLD, DIR, START } from './core/config.js';
import { GameState, resetIds } from './core/state.js';
import { EV } from './core/events.js';
import { GameLoop } from './engine/loop.js';
import { Camera } from './engine/camera.js';
import { Input } from './engine/input.js';
import { Renderer } from './render/renderer.js';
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
import { getFaction } from './military/factions.js';
import { HUD } from './ui/hud.js';
import { EffectsSystem } from './render/effects.js';
import { AudioSystem } from './render/audio.js';
import { saveGame, loadGame, hasSave, clearSave } from './core/save.js';

class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.camera = new Camera(this.canvas);
    this.input = new Input(this.canvas);
    this.renderer = new Renderer(this.canvas, this.camera);
    this.loop = new GameLoop({ update: (dt, t) => this.update(dt, t), render: (a, d) => this.render(a, d) });
    this.state = null;
    this.tool = { key: null, dir: DIR.E };
    this.hud = null;
    this.autosaveTimer = 0;
    this.started = false;
    this._resize();
    window.addEventListener('resize', () => this._resize());
    this._wireInput();
    this.loop.start(); // loop runs; renders menu background until a game starts
    this._showMenu();
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.canvas.style.width = window.innerWidth + 'px';
    this.canvas.style.height = window.innerHeight + 'px';
  }

  // ---------------- Menu ----------------
  _showMenu() {
    const overlay = document.getElementById('overlay');
    const body = document.getElementById('overlay-body');
    overlay.classList.remove('hidden');
    const factions = ['ironclad', 'arc', 'hive'].map(getFaction);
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
      <div id="menu-actions" style="margin-top:8px;"></div>
    `;
    const list = body.querySelector('#faction-list');
    let chosen = 'ironclad';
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
    startBtn.onclick = () => this.newGame(chosen);
    actions.appendChild(startBtn);
    if (hasSave()) {
      const cont = document.createElement('button');
      cont.className = 'menu-btn secondary';
      cont.textContent = 'Continue';
      cont.onclick = () => this.continueGame();
      actions.appendChild(cont);
    }
  }

  _hideMenu() {
    document.getElementById('overlay').classList.add('hidden');
  }

  // ---------------- New / continue game ----------------
  newGame(faction, savedState = null) {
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
    }
    this.state = state;
    this._attachSystems(state);
    if (!savedState) this._placeStartKit(state);
    this.renderer.setState(state);
    this.renderer.invalidateAll();
    // camera to base (shows core + nearby ore to start building)
    this.camera.x = state.core.x + 22;
    this.camera.y = state.core.y + 2;
    this.camera.zoom = CAMERA.DEFAULT_ZOOM;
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
    state.fx = new EffectsSystem(state);
    this.audio = new AudioSystem(state); state.audio = this.audio;
    this.production = new ProductionSystem(state);
    this.power = new PowerSystem(state);
    this.research = new ResearchSystem(state);
    this.waves = new WaveManager(state, 20);
    state._systems = { production: this.production, power: this.power, research: this.research, waves: this.waves };
    this.audio.enable(); // called within the DEPLOY click gesture
  }

  _placeStartKit(state) {
    // Core
    state.addBuilding('core', state.core.x, state.core.y, 0, { skipCheck: true });
    // starting materials so the first units can be forged immediately
    state.addStock('ferron_plate', 30);
    state.addStock('cuprum_wire', 30);
    state.addStock('gear', 12);
    state.addStock('coke', 20);
  }

  _tutorial() {
    const msgs = [
      { t: 'Welcome, Commander. Your Command Core is on the left — protect it.', k: 'good', d: 0 },
      { t: 'Build a Mining Drill [1] on an ore patch, then belts [B] to carry ore.', k: 'info', d: 4 },
      { t: 'Forge units in a Foundry [5], then route their Pods on belts to a Deployment Gate [6].', k: 'info', d: 9 },
      { t: 'A wave is coming. Where your belts reach the front is where your army appears.', k: 'warn', d: 14 },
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
    this.renderer.selected = null;
    if (this.hud) this.hud.setSelectedBuild(this.tool.key);
  }

  _worldTile(sx, sy) {
    const w = this.camera.screenToWorld(sx, sy);
    return { x: Math.floor(w.x), y: Math.floor(w.y) };
  }

  _updateGhost() {
    if (!this.tool.key || !this.hover) { this.renderer.ghost = null; return; }
    const def = getBuilding(this.tool.key);
    const x = this.hover.x, y = this.hover.y;
    const battleOk = def.category === 'military' || def.category === 'core';
    const valid = this.state.canAfford(def.cost) &&
      this.state.world.canPlace(x, y, def.w || 1, def.h || 1, { allowBattleZone: battleOk, needsOre: def.needsOre });
    this.renderer.ghost = { key: this.tool.key, x, y, dir: this.tool.dir, valid };
  }

  placeBuilding(key, x, y, dir) {
    const s = this.state, def = getBuilding(key);
    if (!def) return false;
    if (!s.canAfford(def.cost)) { this.notify('Not enough resources', 'warn'); return false; }
    const b = s.addBuilding(key, x, y, dir);
    if (!b) return false;
    s.spend(def.cost);
    // faction building HP bonus
    const fac = getFaction(s.faction);
    if (fac.bonus && fac.bonus.buildingHp) { b.maxHp = Math.round(b.maxHp * fac.bonus.buildingHp); b.hp = b.maxHp; }
    return true;
  }

  removeAt(x, y) {
    const b = this.state.buildingAt(x, y);
    if (!b) return;
    const def = getBuilding(b.key);
    if (def && def.unremovable) { this.notify('The Core cannot be removed', 'warn'); return; }
    // partial refund
    if (def && def.cost && def.cost.credits) this.state.credits += Math.floor(def.cost.credits * 0.5);
    this.state.removeBuilding(b.id);
  }

  _wireInput() {
    const inp = this.input, cam = this.camera;
    inp.onMove = (x, y) => {
      this.hover = this._worldTile(x, y);
      this.renderer.hover = this.hover;
      this._updateGhost();
    };
    inp.onWheel = (dy, x, y) => {
      cam.zoomAt(x, y, dy < 0 ? CAMERA.ZOOM_STEP : 1 / CAMERA.ZOOM_STEP);
    };
    inp.onClick = (x, y, btn) => {
      if (!this.started) return;
      const t = this._worldTile(x, y);
      if (btn === 0) {
        if (this.tool.key) {
          this.placeBuilding(this.tool.key, t.x, t.y, this.tool.dir);
          this._updateGhost();
        } else {
          const b = this.state.buildingAt(t.x, t.y);
          this.renderer.selected = b ? b.id : null;
          if (this.hud) this.hud.onSelectBuilding(b);
        }
      }
    };
    inp.onContext = (x, y) => {
      // right-click cancels tool or removes a building
      if (this.tool.key) { this.selectBuild(null); return; }
      const t = this._worldTile(x, y);
      if (this.state.buildingAt(t.x, t.y)) this.removeAt(t.x, t.y);
    };
    inp.onDragStart = (x, y, btn) => {
      this._dragPaint = (btn === 0 && this.tool.key === 'belt');
      this._dragPrev = this._worldTile(x, y);
      if (this._dragPaint) this.placeBuilding('belt', this._dragPrev.x, this._dragPrev.y, this.tool.dir);
    };
    inp.onDrag = (dx, dy, x, y, btn) => {
      if (this._dragPaint) {
        const t = this._worldTile(x, y);
        if (t.x !== this._dragPrev.x || t.y !== this._dragPrev.y) {
          // direction follows drag
          let d = this.tool.dir;
          if (t.x > this._dragPrev.x) d = DIR.E; else if (t.x < this._dragPrev.x) d = DIR.W;
          else if (t.y > this._dragPrev.y) d = DIR.S; else if (t.y < this._dragPrev.y) d = DIR.N;
          this.tool.dir = d;
          this.placeBuilding('belt', t.x, t.y, d);
          this._dragPrev = t;
          this._updateGhost();
        }
      } else {
        // pan with any drag that isn't belt-painting
        cam.panByScreen(dx, dy);
      }
    };
    inp.onDragEnd = () => { this._dragPaint = false; };
    inp.onKey = (key, down) => {
      if (!down) return;
      if (!this.started) return;
      if (key === 'r') { this.tool.dir = DIR.CW[this.tool.dir]; this._updateGhost(); }
      else if (key === 'escape') { this.selectBuild(null); this.renderer.selected = null; }
      else if (key === ' ') { this.loop.togglePause(); this.hud && this.hud.refreshTopbar(); }
      else if (key === '1') this.loop.setSpeed(1);
      else if (key === '2' && this.input.isDown('shift')) this.loop.setSpeed(2);
      else if (key === 'g') this.renderer.showRanges = !this.renderer.showRanges;
      else {
        // building hotkeys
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
    // keyboard edge-pan
    const inp = this.input, panv = CAMERA.PAN_SPEED * dt / this.camera.scale;
    if (inp.isDown('arrowleft') || inp.isDown('a')) this.camera.panByWorld(-panv, 0);
    if (inp.isDown('arrowright') || inp.isDown('d')) this.camera.panByWorld(panv, 0);
    if (inp.isDown('arrowup') || inp.isDown('w')) this.camera.panByWorld(0, -panv);
    if (inp.isDown('arrowdown')) this.camera.panByWorld(0, panv);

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

// Boot
window.addEventListener('DOMContentLoaded', () => { window.GAME = new Game(); });
