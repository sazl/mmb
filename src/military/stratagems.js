// Stratagems — player-activated battlefield abilities on cooldown. They add real-time tactical
// CHOICE and intensity: time an Overdrive to break a push, EMP an incoming giant wave, Barrage a
// cluster. Global stratagems set timed buffs on state.buffs.{player,enemy}; targeted ones fire at a
// clicked ground point. Combat reads the buffs each tick (see combat.js). Cooldowns tick in main.
import { TEAM } from './combat.js';
import { EV } from '../core/events.js';

export const STRATAGEMS = [
  {
    id: 'overdrive', name: 'Overdrive', icon: '⚡', cd: 55, type: 'global',
    desc: 'All your units move & fire ×1.5 and hit +15% for 9s.',
    apply(s) { s.buffs.player = { speedMult: 1.5, fireMult: 1.5, dmgMult: 1.15, armorAdd: 0, until: s.time + 9 }; },
  },
  {
    id: 'aegis', name: 'Aegis', icon: '🛡', cd: 60, type: 'global',
    desc: 'Grant every unit a 70-pt shield and +3 armor for 11s.',
    apply(s) {
      s.buffs.player = { speedMult: 1, fireMult: 1, dmgMult: 1, armorAdd: 3, until: s.time + 11 };
      const U = s.units; if (U) for (let i = 0; i < U.alive.length; i++) if (U.alive[i] && U.team[i] === TEAM.PLAYER) U.sh[i] = Math.max(U.sh[i], 70);
    },
  },
  {
    id: 'barrage', name: 'Barrage', icon: '☄', cd: 34, type: 'targeted',
    desc: 'Call a heavy artillery barrage on a target area (700 splash).',
    apply(s, x, y) { if (s.units) s.units.areaDamage(x, y, 7, 700, TEAM.ENEMY); },
  },
  {
    id: 'emp', name: 'EMP Pulse', icon: '☍', cd: 48, type: 'global',
    desc: 'Enemy units are slowed to 35% speed and fire rate for 6s.',
    apply(s) { s.buffs.enemy = { speedMult: 0.35, fireMult: 0.4, until: s.time + 6 }; },
  },
  {
    id: 'rally', name: 'Rally', icon: '⇈', cd: 50, type: 'global',
    desc: 'Units surge (×1.8 speed, +10% dmg) and heal 20% for 7s.',
    apply(s) {
      s.buffs.player = { speedMult: 1.8, fireMult: 1, dmgMult: 1.1, armorAdd: 0, until: s.time + 7 };
      const U = s.units; if (U) for (let i = 0; i < U.alive.length; i++) if (U.alive[i] && U.team[i] === TEAM.PLAYER) { const d = U.types[U.type[i]]; U.hp[i] = Math.min(d.hp * 1.25, U.hp[i] + d.hp * 0.2); }
    },
  },
];

export function getStratagem(id) { return STRATAGEMS.find((s) => s.id === id); }

export function activateStratagem(state, id, x, y) {
  const sg = getStratagem(id);
  if (!sg) return false;
  if ((state.stratCd[id] || 0) > 0) return false;
  if (sg.cost && !state.spend({ credits: sg.cost })) return false;
  sg.apply(state, x, y);
  state.stratCd[id] = sg.cd;
  state.bus.emit(EV.NOTIFY, { text: `Stratagem: ${sg.name}`, kind: 'good', quiet: true });
  state.bus.emit('stratagem', { id, x, y });
  return true;
}

export function tickStratagems(state, dt) {
  const cd = state.stratCd;
  for (const k in cd) if (cd[k] > 0) cd[k] = Math.max(0, cd[k] - dt);
}
