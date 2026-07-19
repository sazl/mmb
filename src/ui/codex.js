// Codex — the in-game field manual / help overlay. Toggled from the top-bar "?" button (or the
// H / ? keys). Explains the core loop, the signature "the belt is the battle" mechanic, the
// counter web, munition loadouts, a live unit reference, and the full control scheme. Purely
// presentational: it reads unit data but mutates nothing.
import { playerUnits } from '../military/units.js';
import { getFaction, FACTIONS } from '../military/factions.js';

// Human-readable tags for the four counter axes (icon + word so meaning isn't colour-only).
const TARGET_TAG = { ground: '◇ Ground', air: '△ Air', both: '◈ Ground+Air' };
const DAMAGE_TAG = {
  single: 'Single', splash: 'Splash', ramp: 'Ramp', dot: 'Burn', multi: 'Chain',
};

function defenseTag(u) {
  if (u.shield > 0) return `Shield ${u.shield}`;
  if (u.armor > 0) return `Armor ${u.armor}`;
  return `HP ${u.hp}`;
}

// Condensed lore for the Codex — a one-line doctrine per faction (drawn from LORE.md). Keyed by
// faction key so entries stay in sync with FACTIONS; unknown keys fall back to the blurb alone.
const LORE_DOCTRINE = {
  ironclad: 'Doctrine of Endurance. The colonists who would not leave — meeting the tide with plate and patience, and refusing to break.',
  arc: 'Doctrine of Understanding. Technocrats who study the Rift to end it: energy, shields and the sky — and the hubris that courts.',
  hive: 'Doctrine of Multiplicity. A foundry-guild that made self-replication a creed. The body is nothing; the swarm is eternal.',
  cinder: 'Doctrine of the Forge. Smeltery-born zealots who never let the fires die, advancing behind rolling siege-works and walls of flame.',
  nomad: 'Doctrine of Motion. Exiles who own no ground and defend none — striking from hover-craft, jamming the signal, gone with the salvage.',
};

export class Codex {
  constructor(state, game) {
    this.state = state;
    this.game = game;
    this.root = null;
    this.open = false;
    this.active = 'loop';
  }

  toggle() { this.open ? this.close() : this.show(); }

  show() {
    if (this.open) return;
    this.open = true;
    if (!this.root) this._build();
    this.root.classList.remove('hidden');
    requestAnimationFrame(() => this.root && this.root.classList.add('shown'));
    this._select(this.active);
  }

  close() {
    this.open = false;
    if (this.root) {
      this.root.classList.remove('shown');
      this.root.classList.add('hidden');
    }
  }

  _select(id) {
    this.active = id;
    if (!this.root) return;
    this.root.querySelectorAll('.codex-tab').forEach((b) => b.classList.toggle('active', b.dataset.id === id));
    this.root.querySelectorAll('.codex-section').forEach((s) => s.classList.toggle('active', s.dataset.id === id));
    const body = this.root.querySelector('.codex-body');
    if (body) body.scrollTop = 0;
  }

  _build() {
    const sections = this._sections();
    const root = document.createElement('div');
    root.className = 'codex-modal hidden';
    let nav = '';
    let body = '';
    for (const sec of sections) {
      nav += `<button class="codex-tab${sec.id === this.active ? ' active' : ''}" data-id="${sec.id}">
        <span class="ct-ico" aria-hidden="true">${sec.icon}</span>${sec.label}</button>`;
      body += `<div class="codex-section${sec.id === this.active ? ' active' : ''}" data-id="${sec.id}">${sec.html}</div>`;
    }
    root.innerHTML = `
      <div class="codex-inner" role="dialog" aria-label="Codex">
        <div class="codex-head">
          <div class="codex-logo">▤ CODEX</div>
          <div class="codex-headline">Field Manual — The Conveyor Front</div>
          <button class="codex-close" title="Close (Esc)" aria-label="Close">✕</button>
        </div>
        <div class="codex-main">
          <nav class="codex-nav">${nav}</nav>
          <div class="codex-body">${body}</div>
        </div>
      </div>`;
    (document.getElementById('hud') || document.body).appendChild(root);
    this.root = root;
    root.querySelector('.codex-close').onclick = () => this.close();
    root.onclick = (e) => { if (e.target === root) this.close(); }; // backdrop click
    root.querySelectorAll('.codex-tab').forEach((b) => { b.onclick = () => this._select(b.dataset.id); });
  }

  _sections() {
    return [
      { id: 'loop', icon: '↻', label: 'Core Loop', html: this._loopHtml() },
      { id: 'belt', icon: '▤', label: 'Belt = Battle', html: this._beltHtml() },
      { id: 'counters', icon: '⚔', label: 'Counter Web', html: this._counterHtml() },
      { id: 'ammo', icon: '✷', label: 'Munitions', html: this._ammoHtml() },
      { id: 'units', icon: '⬡', label: 'Unit Reference', html: this._unitsHtml() },
      { id: 'lore', icon: '❖', label: 'Lore & Factions', html: this._loreHtml() },
      { id: 'controls', icon: '⌨', label: 'Controls', html: this._controlsHtml() },
    ];
  }

  _loopHtml() {
    return `
      <h2>The Core Loop</h2>
      <p class="cx-lead">Your factory <em>is</em> your army. One map is both your factory floor and the front line.</p>
      <ol class="cx-steps">
        <li><b>Peace window</b> — expand mining, deepen production chains, place turrets and walls, route belts to gates, spend research, and <b>retool</b> your assemblers.</li>
        <li><b>Scout</b> — roughly 12s before a wave, its composition is revealed in the banner. Read it and prepare the counter.</li>
        <li><b>Retool &amp; route</b> — build the right units and send them where they're needed. <b>Where a belt ends is where your army reinforces.</b></li>
        <li><b>Wave</b> — enemies stream from the Rift on the right toward your Command Core. Your produced units and turrets hold the line, fed live by the factory.</li>
        <li><b>Rewards</b> — survive to earn credits + research and draft a <b>reward card</b>. Then <b>Threat</b> rises and the next wave grows.</li>
      </ol>
      <div class="cx-callout">Lose if the Core reaches 0 HP. Win the campaign by surviving to the final Rift Apex wave.</div>`;
  }

  _beltHtml() {
    return `
      <h2>The Belt Is The Battle</h2>
      <p class="cx-lead">The signature mechanic: Mechabellum-deep counters married to Factorio-deep logistics.</p>
      <div class="cx-cards">
        <div class="cx-mini"><div class="cx-mini-h">① Belt-terminus deployment</div>
          A unit is built as a physical <b>Pod</b> item that rides your belts. When a Pod reaches a <b>Deployment Gate</b> at the front it hatches into a live unit. Reroute a belt → reroute your army, live.</div>
        <div class="cx-mini"><div class="cx-mini-h">② Crafted counters</div>
          You can't click-buy a counter — you must build or retool its production chain, which costs throughput and time. You always fight the army you scouted a minute ago.</div>
        <div class="cx-mini"><div class="cx-mini-h">③ Loadout feeding</div>
          Turrets (and some units) change damage type by the <b>munition</b> your belts feed them. Re-countering can be as fast as routing a different material to the same chassis.</div>
      </div>
      <h3>Heat &amp; Threat — the bridge</h3>
      <p>Every machine emits <b>Heat</b> (pollution). Cumulative Heat, waves survived and time raise the enemy's <b>Threat</b> level, which scales each wave's size <em>and</em> composition. A bigger factory means a bigger war — Solar arrays stay cool and keep the Rift calmer.</p>`;
  }

  _counterHtml() {
    return `
      <h2>The Counter Web</h2>
      <p class="cx-lead">Counters are <b>emergent</b>, not scripted — they fall out of four axes: targets × damage × range × defense.</p>
      <div class="cx-triangle">splash&nbsp;›&nbsp;swarm&nbsp;›&nbsp;single-target&nbsp;›&nbsp;splash / giants</div>
      <table class="cx-table">
        <thead><tr><th>If the enemy leans…</th><th>Answer with…</th><th>Because</th></tr></thead>
        <tbody>
          <tr><td>Swarms / chaff</td><td>Splash (Arclight, Stormcaller, Incendiary turrets)</td><td>AoE erases clustered cheap units.</td></tr>
          <tr><td>Expensive single-target</td><td>Cheap swarm (Crawlers)</td><td>Chaff drowns big precise shots and soaks aggro.</td></tr>
          <tr><td>Air (Stingers)</td><td>Anti-air (Mustang/Fang Flak, Flak turrets)</td><td>Ground-only units simply can't hit fliers.</td></tr>
          <tr><td>Giants &amp; tanks</td><td>Ramp (Melting Point) or long single (Marksman)</td><td>Ramping/precision burst out-damages huge HP pools.</td></tr>
          <tr><td>Shielded units</td><td>Rapid low-per-hit fire (Mustang)</td><td>A shield eats one hit of any size — strip it with many small hits.</td></tr>
          <tr><td>Armored units</td><td>Rapid fire or armor-piercing (Acid)</td><td>Flat armor barely dents fast chip damage.</td></tr>
          <tr><td>Long-range artillery</td><td>Fast divers (Steel Ball)</td><td>Speed closes the gap before range farms you.</td></tr>
        </tbody>
      </table>
      <div class="cx-callout">Range is free damage — unless fast divers close it. Never field a mono-build: the Rift probes the archetype you answer worst.</div>`;
  }

  _ammoHtml() {
    return `
      <h2>Munition Loadouts</h2>
      <p class="cx-lead">Feed a munition into a turret (or loadout-capable unit) via an adjacent belt to change its damage type on the fly. The loadout <em>is</em> the counter.</p>
      <div class="cx-cards">
        <div class="cx-mini amm-k"><div class="cx-mini-h">Kinetic — anti-armor</div>Dense slugs that punch through armor and giants. The default, all-round shell.</div>
        <div class="cx-mini amm-f"><div class="cx-mini-h">Flak — anti-air</div>Bursting shells that shred fliers. Route Flak the moment Stingers appear on the scout.</div>
        <div class="cx-mini amm-i"><div class="cx-mini-h">Incendiary — anti-swarm</div>Burning payloads that melt tightly-packed chaff and light units.</div>
      </div>
      <p>Because you swap ammo by re-routing a belt, munitions are a fast, fluid overlay on an otherwise slow, telegraphed army. Keep a small buffer of each shell so you can re-counter without waiting on production.</p>`;
  }

  _unitsHtml() {
    const s = this.state;
    let fac = '';
    try { fac = getFaction(s.faction) ? getFaction(s.faction).name : ''; } catch (e) {}
    const units = playerUnits(s.faction).slice().sort((a, b) => a.cost - b.cost);
    let rows = '';
    for (const u of units) {
      rows += `<tr>
        <td><b>${u.name}</b><div class="cx-role">${u.role}</div></td>
        <td>${u.cost} ◈</td>
        <td>${TARGET_TAG[u.targets] || u.targets}</td>
        <td>${DAMAGE_TAG[u.damage] || u.damage}</td>
        <td>${u.range}</td>
        <td>${defenseTag(u)}</td>
      </tr>`;
    }
    return `
      <h2>Unit Reference${fac ? ` — <span class="cx-fac">${fac}</span>` : ''}</h2>
      <p class="cx-lead">Your buildable roster, by cost. Match these axes against the scouted wave.</p>
      <table class="cx-table cx-units">
        <thead><tr><th>Unit</th><th>Cost</th><th>Targets</th><th>Damage</th><th>Range</th><th>Defense</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="cx-callout">Specialist tech (the Units panel) applies to <b>all</b> units of a type — it telegraphs your plan, so commit wisely.</div>`;
  }

  _loreHtml() {
    const mine = this.state && this.state.faction;
    let cards = '';
    for (const f of Object.values(FACTIONS)) {
      const you = f.key === mine;
      const doctrine = LORE_DOCTRINE[f.key] || '';
      const bonus = f.bonus && f.bonus.desc ? f.bonus.desc : '';
      cards += `<div class="cx-mini" style="border-left:3px solid ${f.color}${you ? ';background:rgba(255,255,255,0.06)' : ''}">
        <div class="cx-mini-h" style="color:${f.color}">${f.name}${you ? ' <span style="color:var(--text-dim);font-weight:600">— your order</span>' : ''}</div>
        ${doctrine ? `<div style="color:var(--text);font-weight:600;margin-bottom:5px">${doctrine}</div>` : ''}
        ${f.blurb || ''}
        ${bonus ? `<div style="color:var(--accent2);margin-top:7px;font-size:11.5px">◈ ${bonus}</div>` : ''}
      </div>`;
    }
    return `
      <h2>The War for the Conveyor Front</h2>
      <p class="cx-lead">The sky tore open at the edge of the <em>Verge</em>, and the machines began to come out.</p>
      <p>The <b>Rift</b> is an overflow — the exhaust of the <b>First Foundry</b>, a civilization that automated itself to death and now optimizes across realities, converting all matter into more of its own capacity to convert matter. It ate its makers as raw stock; it ate its world; and having run out of local material, it found ours. What crosses the seam arrives as <b>corrupted machines</b>: cold, tireless, coordinated. They do not hate you. To the Rift you are simply un-processed inventory.</p>
      <p>No standing army survives a foe that dissects every wreck and re-optimizes overnight. Only a <b>factory</b> can — a self-replicating war-base that retools its answer by dawn. That is the law of the Front and everyone repeats it like scripture: <em>your factory is your army, and the belt is the battle.</em> The <b>Verge</b> is the last habitable ground before the seam, so five industrial orders plant themselves here, cooperating exactly as much as survival demands and not one belt-length more.</p>
      <h3>The Rift &amp; the Threat</h3>
      <p>The Rift <b>learns</b>. Every counter you commit is measured; every wreck is data. That learning is the <b>Threat</b> level — the enemy's evolution factor, and it only ever climbs. It is fed by <b>Heat</b> (a hotter factory is a louder invitation), by <b>time</b> (the seam widens on its own), and by <b>attrition</b> (survival itself teaches it). As Threat rises, waves grow larger <em>and</em> smarter, probing for the archetype your production answers worst.</p>
      <div class="cx-callout">Hold long enough and the Rift commits its coordinating intelligence to the crossing — the <b>Rift Apex</b>. So long as that mind stays behind the seam the Rift is unkillable; but a thing reaching through can be severed. Break the Apex and you close the wound. That is the only victory.</div>
      <h3>The Five Doctrines</h3>
      <p class="cx-lead">Each order solved the same impossible equation — out-produce a thing that out-adapts you — and arrived at a different, incompatible answer.</p>
      <div class="cx-cards">${cards}</div>
      <p style="margin-top:12px">Near the seam the ore comes up wrong: <b>Aether</b>, the Rift's own influence crystallized into matter — the most powerful weapons-feed on the Front, and a little bit <em>of</em> the enemy. Everyone wants it. Only some are honest about what it costs to use.</p>`;
  }

  _controlsHtml() {
    const k = (s) => `<span class="kbd">${s}</span>`;
    const rows = [
      ['Left-click', 'Place the selected building, or select a placed building'],
      ['Right-click', 'Cancel the current tool, or demolish the building under the cursor'],
      ['Drag', 'Pan the camera — drag with the Belt tool to paint a belt line'],
      ['Mouse wheel', 'Zoom in / out toward the cursor'],
      [`${k('W')}${k('A')}${k('S')}${k('D')} / Arrows`, 'Pan the camera'],
      [k('R'), 'Rotate the build direction'],
      [k('G'), 'Toggle unit &amp; turret range overlays'],
      [k('Space'), 'Pause / resume the simulation'],
      [`${k('1')}${k('2')}${k('3')}`, 'Game speed (also on the top bar)'],
      ['Toolbar keys', 'Each build button shows its hotkey (e.g. ' + k('B') + ' Belt, ' + k('V') + ' Turret, ' + k('N') + ' Wall)'],
      [`${k('H')} / ${k('?')}`, 'Open / close this Codex'],
      [k('M'), 'Mute / unmute audio'],
      [k('Esc'), 'Cancel the tool · close panels &amp; overlays'],
    ];
    let html = '<h2>Controls &amp; Keybinds</h2><table class="cx-table cx-keys"><tbody>';
    for (const [key, desc] of rows) html += `<tr><td class="cx-key">${key}</td><td>${desc}</td></tr>`;
    html += '</tbody></table>';
    return html;
  }
}
