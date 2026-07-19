// Reward cards — the Mechabellum-style between-wave draft. When a wave is cleared the HUD calls
// `rewardCards.show(waveNumber)`: the sim pauses, three cards are drawn from a weighted,
// data-driven pool (values + odds escalate with the wave number), and picking one applies its
// effect and resumes the sim. Every effect is self-contained and uses only existing GameState
// hooks (earn / research / incomeMult / playerDamageMult / unitUpgrades / core / orbitalStrikes),
// so this file needs no changes to the sim. Add a card by pushing to CARD_POOL.
import { playerUnits } from '../military/units.js';
import { upgradesFor, ownsUpgrade, recomputeMods } from '../military/upgrades.js';
import { EV } from '../core/events.js';

const round5 = (n) => Math.round(n / 5) * 5;

// Unowned specialist upgrades across the player's roster — feeds the "free unit tech" card.
function availableUnitTechs(state) {
  const out = [];
  for (const u of playerUnits(state.faction)) {
    for (const up of upgradesFor(u.key)) {
      if (!ownsUpgrade(state, u.key, up.id)) out.push({ unitKey: u.key, unitName: u.name, up });
    }
  }
  return out;
}

// A card definition. `build(state, game, hud, wave)` returns the concrete, wave-scaled card
// ({ tag, desc, apply }) or null if it can't be offered this draw. `weight(wave)` shapes the
// odds (rarer, stronger cards climb with the wave). `minWave` / `available` gate a card out.
export const CARD_POOL = [
  {
    key: 'credits', title: 'Supply Convoy', icon: '◈', tone: 'gold', rarity: 'Common',
    weight: () => 10,
    build: (s, g, h, w) => {
      const amt = round5(70 + w * 22);
      return {
        tag: `+${amt} ◈`,
        desc: `Immediate injection of <b>${amt}</b> credits into your supply reserve.`,
        apply: () => s.earn(amt),
      };
    },
  },
  {
    key: 'warchest', title: 'War Chest', icon: '💰', tone: 'gold', rarity: 'Rare',
    minWave: 3, weight: (w) => 3 + w * 0.5,
    build: (s, g, h, w) => {
      const amt = round5(190 + w * 40);
      return {
        tag: `+${amt} ◈`,
        desc: `A heavy cash drop — <b>${amt}</b> credits to bankroll a fast retool of the line.`,
        apply: () => s.earn(amt),
      };
    },
  },
  {
    key: 'research', title: 'Research Grant', icon: '⚛', tone: 'mint', rarity: 'Common',
    weight: () => 9,
    build: (s, g, h, w) => {
      const pts = Math.round(25 + w * 6);
      return {
        tag: `+${pts} research`,
        desc: `Gain <b>${pts}</b> research points toward the tech tree and unit specialists.`,
        apply: () => { s.research += pts; },
      };
    },
  },
  {
    key: 'income', title: 'War Economy', icon: '📈', tone: 'orange', rarity: 'Rare',
    weight: () => 5,
    build: (s) => {
      const next = (s.incomeMult || 1) * 1.25;
      return {
        tag: '+25% income',
        desc: `Permanently multiply <b>all</b> credit income by <b>×1.25</b> (now ×${next.toFixed(2)}). Compounds every wave.`,
        apply: () => { s.incomeMult = (s.incomeMult || 1) * 1.25; },
      };
    },
  },
  {
    key: 'damage', title: 'Live-Fire Doctrine', icon: '✦', tone: 'red', rarity: 'Rare',
    weight: () => 5,
    build: (s) => {
      const next = (s.playerDamageMult || 1) * 1.15;
      return {
        tag: '+15% damage',
        desc: `Permanently boost the damage of <b>all</b> your units and turrets by <b>×1.15</b> (now ×${next.toFixed(2)}).`,
        apply: () => { s.playerDamageMult = (s.playerDamageMult || 1) * 1.15; },
      };
    },
  },
  {
    key: 'unittech', title: 'Field Upgrade', icon: '🔧', tone: 'cyan', rarity: 'Rare',
    weight: () => 7,
    available: (s) => availableUnitTechs(s).length > 0,
    build: (s) => {
      const opts = availableUnitTechs(s);
      if (!opts.length) return null;
      const { unitKey, unitName, up } = s.rng.pick(opts);
      return {
        tag: 'FREE unit tech',
        desc: `<b>${unitName}: ${up.name}</b> — ${up.desc}<span class="rc-note">Applies to every ${unitName}, no research cost.</span>`,
        apply: () => {
          if (!s.unitUpgrades[unitKey]) s.unitUpgrades[unitKey] = new Set();
          s.unitUpgrades[unitKey].add(up.id);
          recomputeMods(s);
          s.bus.emit(EV.NOTIFY, { text: `${unitName} field-upgraded: ${up.name}`, kind: 'good' });
        },
      };
    },
  },
  {
    key: 'orbital', title: 'Orbital Strike', icon: '☄', tone: 'red', rarity: 'Elite',
    weight: (w) => 3 + w * 0.7,
    build: () => ({
      tag: '+1 charge',
      desc: `Bank a one-time <b>Orbital Strike</b>. Arm it from the top bar, then click the battlefield to deal <b>600</b> splash damage over a wide radius.`,
      apply: (s) => { s.orbitalStrikes = (s.orbitalStrikes || 0) + 1; },
    }),
  },
  {
    key: 'repair', title: 'Core Repair', icon: '🛡', tone: 'cyan', rarity: 'Common',
    weight: () => 6,
    available: (s) => s.core.hp < s.core.maxHp - 1,
    build: (s, g, h, w) => {
      const heal = Math.round(150 + w * 30);
      return {
        tag: `+${heal} core HP`,
        desc: `Weld the Command Core back together for <b>${heal}</b> HP (up to its maximum).`,
        apply: () => { s.core.hp = Math.min(s.core.maxHp, s.core.hp + heal); },
      };
    },
  },
  {
    key: 'fortify', title: 'Reinforce Core', icon: '🏰', tone: 'mint', rarity: 'Elite',
    minWave: 4, weight: (w) => 2 + w * 0.3,
    build: (s) => ({
      tag: '+250 max core',
      desc: `Bolt on permanent armor plating: <b>+250</b> maximum Core HP, fully repaired on install.`,
      apply: () => { s.core.maxHp += 250; s.core.hp = s.core.maxHp; },
    }),
  },
];

export class RewardCards {
  constructor(state, game, hud) {
    this.state = state;
    this.game = game;
    this.hud = hud;
    this.root = null;
    this.open = false;
    this._resumePaused = false;
  }

  // Present the draft for a cleared wave. No-op if a draft is already up or nothing can be drawn.
  show(wave) {
    if (this.open) return;
    const cards = this._draw(3, wave);
    if (!cards.length) return;
    this.open = true;
    this._resumePaused = !!this.game.loop.paused;
    this.game.loop.setPaused(true);
    if (this.hud) this.hud.refreshTopbar();
    this._render(cards, wave);
  }

  // Weighted sample without replacement from the wave-eligible pool.
  _draw(n, wave) {
    const s = this.state;
    const bag = CARD_POOL
      .filter((d) => (d.minWave == null || wave >= d.minWave) && (!d.available || d.available(s, wave)))
      .map((d) => ({ d, w: Math.max(0.01, d.weight ? d.weight(wave) : 1) }));
    const chosen = [];
    while (chosen.length < n && bag.length) {
      let total = 0;
      for (const e of bag) total += e.w;
      let r = s.rng.next() * total, idx = 0;
      for (let i = 0; i < bag.length; i++) { r -= bag[i].w; if (r <= 0) { idx = i; break; } }
      const def = bag.splice(idx, 1)[0].d;
      const built = def.build(s, this.game, this.hud, wave);
      if (built) chosen.push({ def, ...built });
    }
    return chosen;
  }

  _render(cards, wave) {
    const root = document.createElement('div');
    root.className = 'reward-modal';
    let html = `<div class="reward-inner" role="dialog" aria-label="Choose a reward">
      <div class="reward-head">
        <div class="reward-kicker">✔ WAVE ${wave} CLEARED</div>
        <div class="reward-title">Choose Your Reward</div>
        <div class="reward-sub">Pick one card to reinforce the Conveyor Front. The sim is paused.</div>
      </div>
      <div class="reward-cards">`;
    cards.forEach((c, i) => {
      html += `<button class="reward-card rc-${c.def.tone}" data-i="${i}">
        <div class="rc-rarity">${c.def.rarity}</div>
        <div class="rc-icon" aria-hidden="true">${c.def.icon}</div>
        <div class="rc-title">${c.def.title}</div>
        <div class="rc-tag">${c.tag}</div>
        <div class="rc-desc">${c.desc}</div>
        <div class="rc-cta">SELECT</div>
      </button>`;
    });
    html += `</div>
      <div class="reward-foot">Mechabellum-style draft · rewards escalate with the wave</div>
    </div>`;
    root.innerHTML = html;
    (document.getElementById('hud') || document.body).appendChild(root);
    this.root = root;
    root.querySelectorAll('.reward-card').forEach((el) => {
      el.onclick = () => this._pick(cards[+el.dataset.i]);
    });
    requestAnimationFrame(() => root.classList.add('shown'));
  }

  _pick(card) {
    try {
      // Support both apply() (closes over state) and apply(state) forms.
      card.apply(this.state);
    } catch (e) {
      console.error('[cards] apply failed', e);
    }
    this.close();
  }

  close() {
    if (this.root) { this.root.remove(); this.root = null; }
    this.open = false;
    this.game.loop.setPaused(this._resumePaused);
    if (this.hud) {
      this.hud.refreshTopbar();
      if (this.hud._updateTopbar) this.hud._updateTopbar(this.game.loop);
    }
  }
}
