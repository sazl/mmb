// HUD — the heads-up interface over the canvas. Topbar stats, build toolbar, selected-building
// panel (recipe & loadout pickers — how you retool the factory), research panel, wave banner,
// and minimap. Reads GameState; issues commands through the `game` controller.
import { BUILDINGS, getBuilding, BUILD_CATEGORIES } from '../factory/buildings.js';
import { recipesForMachine, getRecipe } from '../factory/recipes.js';
import { getItem } from '../factory/items.js';
import { getUnit, playerUnits } from '../military/units.js';
import { upgradesFor, ownsUpgrade, purchaseUpgrade } from '../military/upgrades.js';
import { techList } from '../tech/techtree.js';
import { STRATAGEMS, getStratagem } from '../military/stratagems.js';
import { THEME } from '../core/config.js';
import { EV } from '../core/events.js';
import { RewardCards } from './cards.js';
import { Codex } from './codex.js';

const CAT_LABELS = { mining: 'Mine', logistics: 'Belts', production: 'Make', power: 'Power', military: 'War' };

export class HUD {
  constructor(state, game) {
    this.state = state;
    this.game = game;
    this.topbar = document.getElementById('topbar');
    this.build = document.getElementById('build-toolbar');
    this.right = document.getElementById('right-panel');
    this.left = document.getElementById('left-panel');
    this.banner = document.getElementById('wave-banner');
    this.minimap = document.getElementById('minimap');
    this._acc = 0; this._miniAcc = 0;
    this.selectedBuilding = null;
    this.researchOpen = false;
    this._orbitalArmed = false;
    this._brownout = false;
    this.cards = new RewardCards(state, game, this);
    this.codex = new Codex(state, game);
    this._buildTopbar();
    this._buildToolbar();
    this._buildStratBar();
    this._initMinimap();
    this._initBrownoutFlash();
    this._wireHotkeys();
  }

  // ---------------- Stratagem bar (active abilities) ----------------
  _buildStratBar() {
    let bar = document.getElementById('stratagem-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'stratagem-bar'; bar.className = 'stratagem-bar';
      (document.getElementById('hud') || document.body).appendChild(bar);
    }
    bar.innerHTML = '';
    this.stratEls = {};
    for (const sg of STRATAGEMS) {
      const btn = document.createElement('button');
      btn.className = 'stratagem-btn';
      btn.innerHTML = `<div class="sg-fill"></div><div class="sg-ico">${sg.icon}</div><div class="sg-name">${sg.name}</div><div class="sg-cd" style="display:none"></div>`;
      btn.title = `${sg.name} — ${sg.desc} (cooldown ${sg.cd}s)`;
      btn.onclick = () => this.game.useStratagem(sg.id);
      bar.appendChild(btn);
      this.stratEls[sg.id] = btn;
    }
    this.stratBar = bar;
  }

  refreshStratagems() {
    if (!this.stratEls) return;
    const s = this.state;
    for (const sg of STRATAGEMS) {
      const btn = this.stratEls[sg.id];
      if (!btn) continue;
      const cd = s.stratCd[sg.id] || 0;
      const cdEl = btn.querySelector('.sg-cd');
      const fill = btn.querySelector('.sg-fill');
      const armed = this.game._armedStrat === sg.id;
      btn.classList.toggle('armed', armed);
      btn.classList.toggle('ready', cd <= 0 && !armed);
      if (cd > 0) {
        cdEl.style.display = 'flex'; cdEl.textContent = Math.ceil(cd);
        fill.style.height = Math.min(100, (cd / sg.cd) * 100) + '%';
      } else {
        cdEl.style.display = 'none'; fill.style.height = '0%';
      }
    }
  }

  // ---------------- Topbar ----------------
  _buildTopbar() {
    this.topbar.innerHTML = `
      <div class="stat core" title="Command Core HP — you lose if it reaches zero"><span class="ico">🛡️</span><span><span class="val" id="s-core">0</span><br><span class="lbl">core</span></span></div>
      <div class="stat credits" title="Credits — spendable supplies for building & upgrades"><span class="ico">◈</span><span><span class="val" id="s-credits">0</span><br><span class="lbl">credits</span></span></div>
      <div class="stat research" title="Research points — produced by Labs, spent on tech"><span class="ico">⚛</span><span><span class="val" id="s-research">0</span><br><span class="lbl">research</span></span></div>
      <div class="stat power" title="Power produced / consumed — brownout throttles every machine when short"><span class="ico">⚡</span><span><span class="val" id="s-power">0</span><br><span class="lbl" id="s-powerlbl">power</span></span></div>
      <div class="stat heat" title="Heat — pollution from machines; raises enemy Threat over time"><span class="ico">🌡</span><span><span class="val" id="s-heat">0</span><br><span class="lbl">heat</span></span></div>
      <div class="stat threat" title="Threat — the enemy evolution factor; scales wave size & composition"><span class="ico">☣</span><span><span class="val" id="s-threat">0%</span><br><span class="lbl">threat</span></span></div>
      <div class="stat wave" title="Current wave / next-wave countdown"><span class="ico">⚔</span><span><span class="val" id="s-wave">0</span><br><span class="lbl" id="s-wavelbl">wave</span></span></div>
      <div class="speed-controls">
        <button class="icon-btn alert hidden" id="btn-orbital" title="Arm Orbital Strike, then click the battlefield">☄ <span id="orb-n">0</span></button>
        <button class="icon-btn" id="btn-codex" title="Codex / Field Manual (H)">?</button>
        <button class="icon-btn" id="btn-mute" title="Mute / unmute audio (M)">🔊</button>
        <button class="icon-btn" id="btn-research" title="Research tech tree">Research</button>
        <button class="icon-btn" id="btn-units" title="Unit specialist tech">Units</button>
        <button class="speed-btn" id="btn-pause" title="Pause / resume (Space)">❚❚</button>
        <button class="speed-btn active" data-spd="1" title="Normal speed (1)">1×</button>
        <button class="speed-btn" data-spd="2" title="Double speed (2)">2×</button>
        <button class="speed-btn" data-spd="3" title="Triple speed (3)">3×</button>
      </div>`;
    this.topbar.querySelector('#btn-research').onclick = () => this.toggleResearch();
    this.topbar.querySelector('#btn-units').onclick = () => this.toggleUnits();
    this.topbar.querySelector('#btn-codex').onclick = () => this.codex.toggle();
    this.topbar.querySelector('#btn-mute').onclick = () => this._toggleMute();
    this.topbar.querySelector('#btn-orbital').onclick = () => this.armOrbital();
    this.topbar.querySelector('#btn-pause').onclick = () => { this.game.loop.togglePause(); this.refreshTopbar(); };
    this.topbar.querySelectorAll('.speed-btn[data-spd]').forEach((b) => {
      b.onclick = () => {
        this.game.loop.setSpeed(+b.dataset.spd);
        this.game.loop.setPaused(false);
        this.refreshTopbar();
      };
    });
  }

  refreshTopbar() {
    const p = this.topbar.querySelector('#btn-pause');
    if (p) p.textContent = this.game.loop.paused ? '▶' : '❚❚';
    const spd = this.game.loop.speed;
    this.topbar.querySelectorAll('.speed-btn[data-spd]').forEach((x) => x.classList.toggle('active', +x.dataset.spd === spd && !this.game.loop.paused));
  }

  _toggleMute() {
    const a = this.state.audio;
    if (!a) return;
    const m = !a.muted;
    a.setMuted(m);
    const btn = this.topbar.querySelector('#btn-mute');
    if (btn) { btn.textContent = m ? '🔇' : '🔊'; btn.classList.toggle('muted', m); }
  }

  _updateTopbar(loop) {
    const s = this.state;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    // Core — flip to a warning state (colour + ⚠) when critically low (not colour-only).
    const coreEl = document.getElementById('s-core');
    if (coreEl) {
      const hp = Math.max(0, Math.ceil(s.core.hp));
      const low = s.core.hp < s.core.maxHp * 0.25;
      coreEl.textContent = low ? `⚠ ${hp}` : hp;
      coreEl.parentElement.parentElement.classList.toggle('warn', low);
    }
    set('s-credits', Math.floor(s.credits));
    set('s-research', Math.floor(s.research));
    // Power + brownout warning.
    const pw = document.getElementById('s-power');
    const brown = s.power.satisfaction < 0.99;
    if (pw) {
      pw.textContent = `${Math.round(s.power.produced)}/${Math.round(s.power.consumed)}`;
      pw.style.color = brown ? THEME.enemy : THEME.power;
    }
    const plbl = document.getElementById('s-powerlbl');
    if (plbl) plbl.textContent = brown ? `⚠ ${Math.round(s.power.satisfaction * 100)}%` : 'power';
    const pstat = pw && pw.closest('.stat');
    if (pstat) pstat.classList.toggle('brownout', brown);
    if (brown !== this._brownout) { this._brownout = brown; this._setBrownoutFlash(brown); }
    // Heat & Threat.
    set('s-heat', Math.round(s.heat));
    const th = document.getElementById('s-threat');
    if (th) {
      th.textContent = `${Math.round(s.threat * 100)}%`;
      th.style.color = s.threat > 0.66 ? THEME.enemy : s.threat > 0.33 ? THEME.frontier : THEME.accent;
    }
    // Wave / countdown.
    const wv = s.wave;
    const wlbl = document.getElementById('s-wavelbl');
    const wval = document.getElementById('s-wave');
    if (wval) {
      if (wv.state === 'active') { wval.textContent = `${wv.number} · ${wv.alive}`; if (wlbl) wlbl.textContent = 'in battle'; }
      else if (wv.state === 'peace') { wval.textContent = `${Math.ceil(Math.max(0, wv.timer))}s`; if (wlbl) wlbl.textContent = `next: wave ${wv.number + 1}`; }
      else { wval.textContent = wv.number; if (wlbl) wlbl.textContent = 'wave'; }
    }
    // Orbital-strike charges.
    const ob = document.getElementById('btn-orbital');
    if (ob) {
      const n = s.orbitalStrikes || 0;
      ob.classList.toggle('hidden', n <= 0);
      ob.classList.toggle('armed', this._orbitalArmed);
      const on = document.getElementById('orb-n');
      if (on) on.textContent = n;
    }
  }

  // ---------------- Build toolbar ----------------
  _buildToolbar() {
    this.build.innerHTML = '';
    for (const cat of BUILD_CATEGORIES) {
      const defs = Object.values(BUILDINGS).filter((d) => d.category === cat && !d.hideFromMenu);
      if (defs.length === 0) continue;
      const group = document.createElement('div');
      group.className = 'build-cat';
      const row = document.createElement('div');
      row.className = 'build-cat-row';
      for (const def of defs) {
        row.appendChild(this._buildButton(def));
      }
      const label = document.createElement('div');
      label.className = 'build-cat-label';
      label.textContent = CAT_LABELS[cat] || cat;
      group.appendChild(row);
      group.appendChild(label);
      this.build.appendChild(group);
    }
  }

  _buildButton(def) {
    const btn = document.createElement('div');
    btn.className = 'build-btn';
    btn.dataset.key = def.key;
    const locked = def.tech && !this.state.tech.unlocked.has(def.tech);
    if (locked) btn.classList.add('locked');
    const cv = document.createElement('canvas');
    cv.width = 34; cv.height = 34;
    cv.className = 'b-ico';
    const g = cv.getContext('2d');
    g.save(); g.scale(34 / 32, 34 / 32);
    try { def.draw(g, 32, { dir: 1, _t: 0 }, THEME); } catch (e) {}
    g.restore();
    btn.appendChild(cv);
    const name = document.createElement('div');
    name.className = 'b-name'; name.textContent = def.name.replace(/ .*/, '');
    btn.appendChild(name);
    if (def.cost && def.cost.credits != null) {
      const cost = document.createElement('div');
      cost.className = 'b-cost'; cost.textContent = def.cost.credits;
      btn.appendChild(cost);
    }
    if (def.hotkey) {
      const k = document.createElement('div');
      k.className = 'b-key'; k.textContent = def.hotkey.toUpperCase();
      btn.appendChild(k);
    }
    btn.onmouseenter = (e) => this._showBuildTip(def, btn, locked);
    btn.onmouseleave = () => this._hideTip();
    btn.onclick = () => { if (!locked) this.game.selectBuild(def.key); };
    return btn;
  }

  refreshBuildBar() { this._buildToolbar(); if (this.game.tool) this.setSelectedBuild(this.game.tool.key); }

  setSelectedBuild(key) {
    this.build.querySelectorAll('.build-btn').forEach((b) => b.classList.toggle('selected', b.dataset.key === key));
  }

  _showBuildTip(def, el, locked) {
    const rect = el.getBoundingClientRect();
    const costParts = [];
    for (const k in (def.cost || {})) costParts.push(`${def.cost[k]} ${k === 'credits' ? '◈' : (getItem(k)?.name || k)}`);
    let extra = '';
    if (def.power) extra += `<div class="tt-row">Power<span class="tt-v" style="color:${def.power > 0 ? 'var(--accent2)' : 'var(--power)'}">${def.power > 0 ? '+' : ''}${def.power}W</span></div>`;
    if (def.heat) extra += `<div class="tt-row">Heat<span class="tt-v" style="color:var(--frontier)">+${def.heat}</span></div>`;
    if (def.mineRate) extra += `<div class="tt-row">Mining<span class="tt-v">${def.mineRate}/s</span></div>`;
    if (def.range) extra += `<div class="tt-row">Range<span class="tt-v">${def.range}</span></div>`;
    if (def.dps) extra += `<div class="tt-row">DPS<span class="tt-v">${def.dps}</span></div>`;
    if (def.hp) extra += `<div class="tt-row">HP<span class="tt-v">${def.hp}</span></div>`;
    const key = def.hotkey ? `<span class="kbd">${def.hotkey.toUpperCase()}</span>` : '';
    const hint = def.isTurret ? '<div class="tt-hint">Feed Flak vs air · Incendiary vs swarms · Kinetic vs armor.</div>'
      : def.isGate ? '<div class="tt-hint">Route unit Pods here — they hatch and advance from this spot.</div>'
      : def.craft === 'unit_assembler' ? '<div class="tt-hint">Builds Pods — send them down a belt to a Deployment Gate.</div>'
      : '';
    this._tip(`<div class="tt-title">${def.name}${key}${locked ? ' 🔒' : ''}</div>
      ${costParts.length ? `<div class="tt-row">Cost<span class="tt-v">${costParts.join(', ')}</span></div>` : ''}
      ${extra}
      <div class="tt-desc">${def.desc || ''}</div>
      ${hint}
      ${locked ? `<div class="tt-desc" style="color:var(--accent)">🔒 Requires research: ${def.tech}</div>` : ''}`,
      rect.left, rect.top - 8, true);
  }

  // ---------------- Selected building panel ----------------
  onSelectBuilding(b) {
    this.selectedBuilding = b ? b.id : null;
    if (!b) { this.right.classList.remove('visible'); return; }
    this._renderSelected(b);
    this.right.classList.add('visible');
  }

  _renderSelected(b) {
    const def = getBuilding(b.key);
    let html = `<div class="panel-title">${def.name}<span class="panel-close" id="p-close">✕</span></div>`;
    html += `<div style="font-size:12px;color:var(--text-dim);margin-bottom:8px">${def.desc || ''}</div>`;

    if (def.craft) {
      const recipes = recipesForMachine(def.craft, this.state.tech.unlocked);
      html += `<div style="font-size:11px;color:var(--text-dim);text-transform:uppercase;margin-bottom:6px">Recipe</div><div id="recipe-list">`;
      for (const r of recipes) {
        const outKey = Object.keys(r.out)[0];
        const label = def.craft === 'unit_assembler' ? (getUnit(r.unit)?.name || outKey) : (getItem(outKey)?.name || outKey);
        const sel = b.recipe === r.id;
        const ins = Object.entries(r.in).map(([k, v]) => `${v} ${getItem(k)?.name || k}`).join(', ');
        html += `<div class="recipe-opt" data-r="${r.id}" style="cursor:pointer;padding:6px 8px;border-radius:5px;margin-bottom:4px;border:1px solid ${sel ? 'var(--accent)' : 'var(--panel-border)'};background:${sel ? 'rgba(255,209,102,0.1)' : 'transparent'}">
          <div style="font-weight:600;font-size:12.5px">${label}</div>
          <div style="font-size:10.5px;color:var(--text-dim)">${ins} → <span style="color:var(--accent2)">${r.time}s</span></div></div>`;
      }
      html += `</div>`;
    }
    if (def.isTurret) {
      html += `<div class="tt-row" style="margin:4px 0">Loadout<span class="tt-v" style="color:var(--accent)">${b.loadout || 'kinetic (basic)'}</span></div>
      <div class="tt-row">Ammo fed<span class="tt-v">${b.ammoCount || 0}</span></div>
      <div style="font-size:11px;color:var(--text-dim);margin-top:4px">Feed Flak vs air, Incendiary vs swarms, Kinetic vs armor.</div>`;
    }
    if (def.isGate) {
      html += `<div class="tt-row" style="margin:4px 0">Pods queued<span class="tt-v">${(b.pods || []).length}</span></div>
      <div style="font-size:11px;color:var(--text-dim)">Units hatch here at this gate's row and advance.</div>`;
    }
    if (def.isGenerator && def.fuel) {
      html += `<div class="tt-row" style="margin:4px 0">Fuel<span class="tt-v">${Math.floor(b.fuel || 0)}</span></div>`;
    }
    if (def.mineRate) {
      html += `<div class="tt-row" style="margin:4px 0">Ore<span class="tt-v">${b.oreItem ? getItem(b.oreItem)?.name : '—'}</span></div>`;
    }
    html += `<button class="menu-btn secondary" id="p-delete" style="margin-top:10px;padding:6px 14px;font-size:13px">Demolish</button>`;
    this.right.innerHTML = html;
    this.right.querySelector('#p-close').onclick = () => { this.onSelectBuilding(null); this.game.renderer.selected = null; };
    const del = this.right.querySelector('#p-delete');
    if (del) del.onclick = () => { this.game.removeAt(b.x, b.y); this.onSelectBuilding(null); this.game.renderer.selected = null; };
    this.right.querySelectorAll('.recipe-opt').forEach((el) => {
      el.onclick = () => { b.recipe = el.dataset.r; b.progress = 0; b.inbuf = Object.create(null); this._renderSelected(b); };
    });
  }

  // ---------------- Research panel ----------------
  toggleResearch() {
    this.researchOpen = !this.researchOpen;
    this.unitsOpen = false;
    if (this.researchOpen) { this._renderResearch(); this.left.classList.add('visible'); }
    else this.left.classList.remove('visible');
  }

  _renderResearch() {
    const s = this.state;
    let html = `<div class="panel-title">Research <span style="color:var(--research)">${Math.floor(s.research)} pts</span><span class="panel-close" id="r-close">✕</span></div>`;
    for (const t of techList()) {
      const unlocked = s.tech.unlocked.has(t.id);
      const can = this.game.research.canResearch(t.id) && s.research >= (t.cost.research || 0);
      const reqMet = t.requires.every((r) => s.tech.unlocked.has(r));
      const color = unlocked ? 'var(--accent2)' : can ? 'var(--research)' : 'var(--panel-border)';
      html += `<div class="tech-opt" data-t="${t.id}" style="padding:7px 9px;border-radius:6px;margin-bottom:5px;border:1px solid ${color};opacity:${unlocked || reqMet ? 1 : 0.5};cursor:${can ? 'pointer' : 'default'}">
        <div style="display:flex;justify-content:space-between"><span style="font-weight:700;font-size:12.5px">${t.name}</span>
        <span style="font-size:11px;color:${unlocked ? 'var(--accent2)' : 'var(--research)'}">${unlocked ? '✓ done' : (t.cost.research || 0) + ' pts'}</span></div>
        <div style="font-size:10.5px;color:var(--text-dim)">${t.desc}</div></div>`;
    }
    this.left.innerHTML = html;
    this.left.querySelector('#r-close').onclick = () => this.toggleResearch();
    this.left.querySelectorAll('.tech-opt').forEach((el) => {
      el.onclick = () => { if (this.game.research.purchase(el.dataset.t)) { this._renderResearch(); this.refreshBuildBar(); } };
    });
  }

  // ---------------- Unit upgrade panel ----------------
  toggleUnits() {
    this.unitsOpen = !this.unitsOpen;
    this.researchOpen = false;
    if (this.unitsOpen) { this._renderUnits(); this.left.classList.add('visible'); }
    else this.left.classList.remove('visible');
  }

  _renderUnits() {
    const s = this.state;
    let html = `<div class="panel-title">Unit Tech <span style="color:var(--research)">${Math.floor(s.research)} pts</span><span class="panel-close" id="u-close">✕</span></div>
      <div style="font-size:11px;color:var(--text-dim);margin-bottom:8px">Specialist upgrades apply to ALL units of a type. Telegraphs your plan — commit wisely.</div>`;
    for (const u of playerUnits(s.faction)) {
      const ups = upgradesFor(u.key);
      if (!ups.length) continue;
      html += `<div style="margin-bottom:8px"><div style="font-weight:700;font-size:12.5px;color:var(--friendly)">${u.name}</div>`;
      for (const up of ups) {
        const owned = ownsUpgrade(s, u.key, up.id);
        const can = !owned && s.canAfford(up.cost);
        html += `<div class="up-opt" data-u="${u.key}" data-i="${up.id}" style="padding:5px 7px;border-radius:5px;margin:3px 0;border:1px solid ${owned ? 'var(--accent2)' : can ? 'var(--research)' : 'var(--panel-border)'};opacity:${owned || can ? 1 : 0.55};cursor:${can ? 'pointer' : 'default'}">
          <div style="display:flex;justify-content:space-between"><span style="font-size:12px;font-weight:600">${up.name}</span><span style="font-size:10.5px;color:${owned ? 'var(--accent2)' : 'var(--research)'}">${owned ? '✓' : (up.cost.research || 0) + ' pts'}</span></div>
          <div style="font-size:10px;color:var(--text-dim)">${up.desc}</div></div>`;
      }
      html += `</div>`;
    }
    this.left.innerHTML = html;
    this.left.querySelector('#u-close').onclick = () => this.toggleUnits();
    this.left.querySelectorAll('.up-opt').forEach((el) => {
      el.onclick = () => { if (purchaseUpgrade(s, el.dataset.u, el.dataset.i)) this._renderUnits(); };
    });
  }

  // ---------------- Wave banner ----------------
  onWaveIncoming(e) {
    const comp = Object.entries(e.comp || {}).map(([k, n]) => `${n}× ${getUnit(k)?.name || k}`).join(', ');
    this.banner.innerHTML = `<div class="wb-title">⚠ WAVE ${e.number} INBOUND</div><div class="wb-sub">${comp || 'unknown forces'}</div>`;
    this.banner.classList.remove('hidden');
    clearTimeout(this._bannerT);
    this._bannerT = setTimeout(() => this.banner.classList.add('hidden'), 9000);
  }
  onWaveStart(e) { this.banner.classList.add('hidden'); }
  onWaveCleared(e) { this.cards.show(e && e.number != null ? e.number : this.state.wave.number); }

  // ---------------- Orbital strike (consumes a reward charge) ----------------
  // Arms a targeting mode: a full-screen overlay captures ONE battlefield click (so the game's
  // own canvas listeners never see it — no main.js changes needed), then calls areaDamage.
  armOrbital() {
    if (this._orbitalArmed) { this._disarmOrbital(); return; }
    if ((this.state.orbitalStrikes || 0) <= 0) return;
    this._orbitalArmed = true;
    if (this.game.tool && this.game.tool.key) this.game.selectBuild(null); // don't place while targeting
    const ov = document.createElement('div');
    ov.className = 'targeting-overlay';
    ov.innerHTML = `<div class="targeting-hint">☄ ORBITAL STRIKE — click a target<span>right-click / Esc to cancel</span></div>`;
    (document.getElementById('hud') || document.body).appendChild(ov);
    this._orbitalOverlay = ov;
    ov.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      const canvas = this.game.canvas;
      const r = canvas.getBoundingClientRect();
      const sx = (e.clientX - r.left) * (canvas.width / r.width);
      const sy = (e.clientY - r.top) * (canvas.height / r.height);
      const w = this.game.renderer.screenToTile(sx, sy);
      if (!w) { this._disarmOrbital(); return; }
      const hits = this.state.units ? this.state.units.areaDamage(w.fx, w.fz, 6, 600, 1) : 0;
      this.state.orbitalStrikes = Math.max(0, (this.state.orbitalStrikes || 0) - 1);
      if (this.state.audio && this.state.audio._noise) this.state.audio._noise(0.55, 0.4, 260);
      this.state.bus.emit(EV.NOTIFY, { text: `Orbital strike — ${hits} hostile${hits === 1 ? '' : 's'} hit`, kind: 'good' });
      this._disarmOrbital();
    });
    ov.addEventListener('contextmenu', (e) => { e.preventDefault(); this._disarmOrbital(); });
    if (document.getElementById('btn-orbital')) document.getElementById('btn-orbital').classList.add('armed');
  }

  _disarmOrbital() {
    this._orbitalArmed = false;
    if (this._orbitalOverlay) { this._orbitalOverlay.remove(); this._orbitalOverlay = null; }
    const ob = document.getElementById('btn-orbital');
    if (ob) { ob.classList.remove('armed'); ob.classList.toggle('hidden', (this.state.orbitalStrikes || 0) <= 0); }
  }

  // ---------------- Extra hotkeys (keys main.js doesn't claim — no main.js edit needed) ----------------
  _wireHotkeys() {
    this._keyHandler = (e) => {
      if (e.repeat) return;
      const tag = e.target && e.target.tagName;
      if (tag && /^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
      const k = e.key.toLowerCase();
      if (k === 'h' || k === '?') { this.codex.toggle(); }
      else if (k === 'm') { this._toggleMute(); }
      else if (k === 'escape') {
        if (this._orbitalArmed) this._disarmOrbital();
        else if (this.codex.open) this.codex.close();
      }
    };
    window.addEventListener('keydown', this._keyHandler);
  }

  // ---------------- Brownout screen flash ----------------
  _initBrownoutFlash() {
    const el = document.createElement('div');
    el.className = 'brownout-flash';
    const hud = document.getElementById('hud') || document.body;
    hud.insertBefore(el, hud.firstChild); // sit behind the HUD panels
    this._brownoutEl = el;
  }
  _setBrownoutFlash(on) { if (this._brownoutEl) this._brownoutEl.classList.toggle('on', on); }

  // ---------------- Minimap ----------------
  _initMinimap() {
    const W = this.state.world;
    const scale = 1.5;
    this.miniCanvas = document.createElement('canvas');
    this.miniCanvas.width = Math.round(W.w * scale);
    this.miniCanvas.height = Math.round(W.h * scale);
    this.miniScale = scale;
    this.minimap.appendChild(this.miniCanvas);
    this.miniCtx = this.miniCanvas.getContext('2d');
    this.miniCanvas.style.cursor = 'pointer';
    this.miniCanvas.onclick = (ev) => {
      const r = this.miniCanvas.getBoundingClientRect();
      const wx = (ev.clientX - r.left) / r.width * W.w;
      const wy = (ev.clientY - r.top) / r.height * W.h;
      this.game.renderer.focusTile(wx, wy);
    };
  }

  _drawMinimap() {
    const W = this.state.world, g = this.miniCtx, sc = this.miniScale;
    g.fillStyle = '#0a0d13'; g.fillRect(0, 0, this.miniCanvas.width, this.miniCanvas.height);
    // frontier
    g.fillStyle = 'rgba(255,152,56,0.5)';
    g.fillRect(W.frontierX * sc, 0, sc, this.miniCanvas.height);
    // buildings
    for (const b of this.state.buildings.values()) {
      const def = getBuilding(b.key);
      g.fillStyle = def && def.category === 'core' ? THEME.friendly
        : def && def.category === 'military' ? THEME.accent : '#5a6b80';
      g.fillRect(b.x * sc, b.y * sc, Math.max(1, b.w * sc), Math.max(1, b.h * sc));
    }
    // units
    const U = this.state.units;
    if (U) for (let i = 0; i < U.alive.length; i++) {
      if (!U.alive[i]) continue;
      g.fillStyle = U.team[i] === 1 ? THEME.enemy : THEME.friendly;
      g.fillRect(U.x[i] * sc, U.y[i] * sc, 1.5, 1.5);
    }
    // camera view box
    const vb = this.game.renderer.visibleBounds();
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1;
    g.strokeRect(vb.x0 * sc, vb.y0 * sc, (vb.x1 - vb.x0) * sc, (vb.y1 - vb.y0) * sc);
  }

  // ---------------- Tooltip ----------------
  _tip(html, x, y, above) {
    const tip = document.getElementById('tooltip');
    tip.innerHTML = html;
    tip.classList.remove('hidden');
    const r = tip.getBoundingClientRect();
    tip.style.left = Math.max(6, Math.min(window.innerWidth - r.width - 6, x)) + 'px';
    tip.style.top = (above ? y - r.height : y) + 'px';
  }
  _hideTip() { document.getElementById('tooltip').classList.add('hidden'); }

  // ---------------- Frame update ----------------
  update(dt, loop) {
    this._acc += dt;
    if (this._acc >= 0.12) { this._acc = 0; this._updateTopbar(loop); this.refreshStratagems(); if (this.selectedBuilding != null) { const b = this.state.buildings.get(this.selectedBuilding); if (b) this._refreshSelectedLive(b); } if (this.researchOpen || this.unitsOpen) this._updateResearchPts(); }
    this._miniAcc += dt;
    if (this._miniAcc >= 0.2) { this._miniAcc = 0; this._drawMinimap(); }
  }

  _updateResearchPts() {
    const el = this.left.querySelector('.panel-title span');
    if (el) el.textContent = `${Math.floor(this.state.research)} pts`;
  }

  _refreshSelectedLive(b) {
    // lightweight live values (pods, ammo, fuel) without rebuilding the whole panel
    const def = getBuilding(b.key);
    // (full re-render is cheap enough here and keeps it simple)
  }
}
