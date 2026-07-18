// Renderer. Draws the world in tile coordinates under the camera transform:
//  terrain (chunk-cached) -> ore -> battle-zone tint/frontier -> belts+items -> buildings
//  -> build ghost -> units (interpolated) -> projectiles -> effects -> hints/overlays.
// Buildings are drawn directly (few, so animation is free); numerous units/items are baked
// to the sprite cache and blitted.
import { TILE, THEME, TERRAIN, ORE, ORE_INFO, WORLD, DIR } from '../core/config.js';
import { getBuilding } from '../factory/buildings.js';
import { getItem, itemColor } from '../factory/items.js';
import { getSprite } from './spriteCache.js';
import { TEAM } from '../military/combat.js';

const CHUNK = 16;
const UNIT_BAKE = 40;

function unitVisualTiles(def) {
  switch (def.role) {
    case 'chaff': return 0.85;
    case 'giant': return 2.4;
    case 'tank': return 1.5;
    case 'artillery': return 1.3;
    case 'air': return 1.15;
    case 'support': return 1.2;
    default: return 1.15;
  }
}

export class Renderer {
  constructor(canvas, camera) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = camera;
    this.state = null;
    this.chunks = null;
    this.chunkCols = 0;
    this.chunkRows = 0;
    this.ghost = null;         // { key, x, y, valid, w, h } placement preview
    this.hover = null;         // world tile under cursor
    this.selected = null;      // selected building id
    this.showRanges = false;
    this._t = 0;
  }

  setState(state) {
    this.state = state;
    this._initChunks();
  }

  _initChunks() {
    const W = this.state.world;
    this.chunkCols = Math.ceil(W.w / CHUNK);
    this.chunkRows = Math.ceil(W.h / CHUNK);
    this.chunks = [];
    for (let i = 0; i < this.chunkCols * this.chunkRows; i++) this.chunks.push({ canvas: null, dirty: true });
  }

  invalidateAll() { if (this.chunks) for (const c of this.chunks) c.dirty = true; }

  _chunkCanvas(cx, cy) {
    const idx = cy * this.chunkCols + cx;
    const ch = this.chunks[idx];
    if (!ch.canvas) {
      const c = document.createElement('canvas');
      c.width = CHUNK * TILE; c.height = CHUNK * TILE;
      ch.canvas = c; ch.ctx = c.getContext('2d'); ch.dirty = true;
    }
    if (ch.dirty) { this._paintChunk(ch.ctx, cx, cy); ch.dirty = false; }
    return ch.canvas;
  }

  _paintChunk(g, cx, cy) {
    const W = this.state.world;
    g.clearRect(0, 0, CHUNK * TILE, CHUNK * TILE);
    for (let ty = 0; ty < CHUNK; ty++) {
      for (let tx = 0; tx < CHUNK; tx++) {
        const wx = cx * CHUNK + tx, wy = cy * CHUNK + ty;
        if (wx >= W.w || wy >= W.h) continue;
        const t = W.terrain[W.idx(wx, wy)];
        g.fillStyle = THEME.terrain[t] || '#1a2130';
        g.fillRect(tx * TILE, ty * TILE, TILE, TILE);
        // subtle tile texture
        if (t === TERRAIN.PLAINS || t === TERRAIN.ASH) {
          g.fillStyle = 'rgba(255,255,255,0.015)';
          g.fillRect(tx * TILE, ty * TILE, TILE, 1);
        }
        if (t === TERRAIN.ROCK) {
          g.fillStyle = 'rgba(0,0,0,0.25)';
          g.beginPath(); g.arc(tx * TILE + TILE / 2, ty * TILE + TILE / 2, TILE * 0.3, 0, 7); g.fill();
        }
        if (t === TERRAIN.WATER) {
          g.fillStyle = 'rgba(80,180,255,0.10)';
          g.fillRect(tx * TILE + 2, ty * TILE + 2, TILE - 4, TILE - 4);
        }
      }
    }
  }

  render(alpha, dt) {
    this._t += dt || 0;
    const ctx = this.ctx, cam = this.camera, s = this.state;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = THEME.bg;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!s) return;

    cam.applyTransform(ctx);
    if (s.fx && (s.fx.shakeWX || s.fx.shakeWY)) ctx.translate(s.fx.shakeWX, s.fx.shakeWY);
    const vb = cam.visibleBounds();

    this._drawTerrain(ctx, vb);
    this._drawOre(ctx, vb);
    this._drawZones(ctx, vb);
    this._drawBelts(ctx, vb);
    this._drawBuildings(ctx, vb);
    this._drawGhost(ctx);
    this._drawUnits(ctx, vb, alpha);
    this._drawProjectiles(ctx);
    this._drawEffects(ctx);
    if (s.fx) s.fx.render(ctx, this._t); // effects system (optional)
    this._drawHints(ctx);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  _drawTerrain(ctx, vb) {
    const cx0 = Math.max(0, Math.floor(vb.x0 / CHUNK));
    const cy0 = Math.max(0, Math.floor(vb.y0 / CHUNK));
    const cx1 = Math.min(this.chunkCols - 1, Math.floor(vb.x1 / CHUNK));
    const cy1 = Math.min(this.chunkRows - 1, Math.floor(vb.y1 / CHUNK));
    ctx.imageSmoothingEnabled = false;
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const canvas = this._chunkCanvas(cx, cy);
        ctx.drawImage(canvas, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK);
      }
    }
    ctx.imageSmoothingEnabled = true;
  }

  _drawOre(ctx, vb) {
    const W = this.state.world;
    const x0 = Math.max(0, vb.x0), x1 = Math.min(W.w - 1, vb.x1);
    const y0 = Math.max(0, vb.y0), y1 = Math.min(W.h - 1, vb.y1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = W.idx(x, y);
        const o = W.ore[i];
        if (o === ORE.NONE) continue;
        const info = ORE_INFO[o];
        const amt = W.oreAmount[i];
        const rich = Math.min(1, amt / 3000);
        ctx.fillStyle = info.color;
        ctx.globalAlpha = 0.55 + rich * 0.35;
        ctx.fillRect(x + 0.08, y + 0.08, 0.84, 0.84);
        // glimmer nodes
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = info.glow;
        const gx = x + 0.3 + 0.4 * ((x * 7 + y * 13) % 5) / 5;
        const gy = y + 0.3 + 0.4 * ((x * 5 + y * 11) % 5) / 5;
        ctx.fillRect(gx, gy, 0.12, 0.12);
        ctx.globalAlpha = 1;
      }
    }
  }

  _drawZones(ctx, vb) {
    const W = this.state.world;
    // battle-zone tint
    ctx.fillStyle = 'rgba(255,80,60,0.05)';
    ctx.fillRect(W.frontierX, Math.max(0, vb.y0), W.w - W.frontierX, Math.min(W.h, vb.y1) - Math.max(0, vb.y0));
    // frontier line (glowing dashed)
    ctx.strokeStyle = THEME.frontier;
    ctx.globalAlpha = 0.5 + 0.2 * Math.sin(this._t * 2);
    ctx.lineWidth = 0.14;
    ctx.setLineDash([0.6, 0.5]);
    ctx.beginPath();
    ctx.moveTo(W.frontierX, Math.max(0, vb.y0));
    ctx.lineTo(W.frontierX, Math.min(W.h, vb.y1));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  _drawBelts(ctx, vb) {
    const s = this.state;
    for (const b of s.buildings.values()) {
      const def = getBuilding(b.key);
      if (!def || !def.isBelt) continue;
      if (b.x < vb.x0 - 1 || b.x > vb.x1 || b.y < vb.y0 - 1 || b.y > vb.y1) continue;
      // belt base
      const spr = getSprite('belt', 24, (g, sz) => def.draw(g, sz, { dir: b.dir }, THEME));
      ctx.save();
      ctx.translate(b.x + 0.5, b.y + 0.5);
      ctx.rotate(b.dir * Math.PI / 2);
      ctx.drawImage(spr.canvas, -spr.dim / 48, -spr.dim / 48, spr.dim / 24, spr.dim / 24);
      ctx.restore();
      // items on belt
      if (b.items) {
        for (const it of b.items) {
          const wx = b.x + 0.5 + DIR.DX[b.dir] * (it.pos - 0.5);
          const wy = b.y + 0.5 + DIR.DY[b.dir] * (it.pos - 0.5);
          this._drawItem(ctx, it.key, wx, wy);
        }
      }
    }
  }

  _drawItem(ctx, key, wx, wy) {
    const item = getItem(key);
    const spr = getSprite('item_' + key, 12, (g, sz) => {
      g.fillStyle = item ? item.color : '#c9d4e0';
      const r = sz * 0.18;
      g.beginPath();
      g.arc(sz / 2, sz / 2, sz * 0.3, 0, 7); g.fill();
      if (item && item.category === 'pod') {
        g.fillStyle = '#0d1017';
        g.fillRect(sz * 0.36, sz * 0.42, sz * 0.28, sz * 0.16);
      } else {
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.beginPath(); g.arc(sz * 0.42, sz * 0.42, sz * 0.09, 0, 7); g.fill();
      }
    });
    const sz = item && item.category === 'pod' ? 0.5 : 0.34;
    ctx.drawImage(spr.canvas, wx - sz / 2, wy - sz / 2, sz, sz);
  }

  _drawBuildings(ctx, vb) {
    const s = this.state;
    for (const b of s.buildings.values()) {
      const def = getBuilding(b.key);
      if (!def || def.isBelt) continue;
      if (b.x > vb.x1 || b.x + b.w < vb.x0 || b.y > vb.y1 || b.y + b.h < vb.y0) continue;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(b.w / 32, b.h / 32);
      def.draw(ctx, 32, b, THEME);
      ctx.restore();

      // working indicator
      if (b._working) {
        ctx.fillStyle = 'rgba(138,255,193,0.9)';
        ctx.beginPath();
        ctx.arc(b.x + b.w - 0.22, b.y + 0.22, 0.1, 0, 7); ctx.fill();
      }
      // hp bar if damaged
      if (b.hp < (b.maxHp || 100) - 0.5) {
        const frac = Math.max(0, b.hp / (b.maxHp || 100));
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(b.x, b.y - 0.28, b.w, 0.16);
        ctx.fillStyle = frac > 0.5 ? THEME.accent2 : THEME.enemy;
        ctx.fillRect(b.x, b.y - 0.28, b.w * frac, 0.16);
      }
      // selection
      if (this.selected === b.id) {
        ctx.strokeStyle = THEME.accent;
        ctx.lineWidth = 0.08;
        ctx.strokeRect(b.x - 0.05, b.y - 0.05, b.w + 0.1, b.h + 0.1);
      }
      // turret range when selected/showRanges
      if (def.isTurret && (this.selected === b.id || this.showRanges)) {
        ctx.strokeStyle = 'rgba(57,198,255,0.25)';
        ctx.lineWidth = 0.06;
        ctx.beginPath();
        ctx.arc(b.x + b.w / 2, b.y + b.h / 2, def.range, 0, 7); ctx.stroke();
      }
    }
  }

  _drawGhost(ctx) {
    const g = this.ghost;
    if (!g) return;
    const def = getBuilding(g.key);
    if (!def) return;
    ctx.globalAlpha = 0.55;
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.scale((def.w || 1) / 32, (def.h || 1) / 32);
    def.draw(ctx, 32, { dir: g.dir || 0, _t: 0 }, THEME);
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = g.valid ? THEME.accent2 : THEME.enemy;
    ctx.lineWidth = 0.08;
    ctx.strokeRect(g.x, g.y, def.w || 1, def.h || 1);
    if (def.isBelt) {
      // direction arrow
      ctx.fillStyle = g.valid ? THEME.accent2 : THEME.enemy;
      const cx = g.x + 0.5, cy = g.y + 0.5, d = g.dir || 0;
      ctx.beginPath();
      ctx.moveTo(cx + DIR.DX[d] * 0.35, cy + DIR.DY[d] * 0.35);
      ctx.lineTo(cx + DIR.DX[DIR.CW[d]] * 0.2, cy + DIR.DY[DIR.CW[d]] * 0.2);
      ctx.lineTo(cx + DIR.DX[DIR.CCW[d]] * 0.2, cy + DIR.DY[DIR.CCW[d]] * 0.2);
      ctx.fill();
    }
  }

  _drawUnits(ctx, vb, alpha) {
    const U = this.state.units;
    if (!U) return;
    for (let i = 0; i < U.alive.length; i++) {
      if (!U.alive[i]) continue;
      const x = U.px[i] + (U.x[i] - U.px[i]) * alpha;
      const y = U.py[i] + (U.y[i] - U.py[i]) * alpha;
      if (x < vb.x0 - 2 || x > vb.x1 + 2 || y < vb.y0 - 2 || y > vb.y1 + 2) continue;
      const def = U.types[U.type[i]];
      const team = U.team[i] === TEAM.ENEMY ? 'enemy' : 'player';
      const vt = unitVisualTiles(def);
      const spr = getSprite(`unit_${def.key}_${team}`, UNIT_BAKE, (g, sz) => def.draw(g, sz, team, 0));
      const drawSz = vt * (spr.dim / UNIT_BAKE);
      // shadow
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(x, y + vt * 0.35, vt * 0.4, vt * 0.18, 0, 0, 7); ctx.fill();
      ctx.drawImage(spr.canvas, x - drawSz / 2, y - drawSz / 2, drawSz, drawSz);
      // shield ring
      if (U.sh[i] > 0) {
        ctx.strokeStyle = 'rgba(140,220,255,0.7)';
        ctx.lineWidth = 0.06;
        ctx.beginPath(); ctx.arc(x, y, vt * 0.55, 0, 7); ctx.stroke();
      }
      // hp bar (only if damaged)
      if (U.hp[i] < def.hp - 0.5) {
        const frac = Math.max(0, U.hp[i] / def.hp);
        const bw = vt * 0.9;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x - bw / 2, y - vt * 0.5 - 0.18, bw, 0.11);
        ctx.fillStyle = team === 'enemy' ? THEME.enemy : THEME.friendly;
        ctx.fillRect(x - bw / 2, y - vt * 0.5 - 0.18, bw * frac, 0.11);
      }
    }
  }

  _drawProjectiles(ctx) {
    const U = this.state.units;
    if (!U) return;
    for (const p of U.projectiles) {
      if (!p.active) continue;
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = 0.9;
      if (p.dtype === 'ramp') {
        // energy beam look
        ctx.lineWidth = 0.16;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.tx, p.ty); ctx.stroke();
      } else {
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy) || 1;
        ctx.lineWidth = p.splash > 0 ? 0.14 : 0.09;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + (dx / d) * 0.5, p.y + (dy / d) * 0.5);
        ctx.stroke();
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.splash > 0 ? 0.14 : 0.08, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  _drawEffects(ctx) {
    const U = this.state.units;
    if (!U) return;
    for (const f of U.flashes) {
      const k = f.t / f.life;
      ctx.globalAlpha = (1 - k) * 0.8;
      if (f.ring) {
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 0.12;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.4 + k * 0.9), 0, 7); ctx.stroke();
      } else {
        ctx.fillStyle = f.color;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 - k * 0.4), 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  _drawHints(ctx) {
    const s = this.state;
    // hover tile outline
    if (this.hover && !this.ghost) {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 0.04;
      ctx.strokeRect(this.hover.x, this.hover.y, 1, 1);
    }
  }
}
