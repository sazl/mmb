// Camera: pan/zoom and world<->screen coordinate transforms.
// World units are tiles; 1 tile = TILE * zoom pixels on screen.
import { TILE, CAMERA, WORLD } from '../core/config.js';

export class Camera {
  constructor(canvas) {
    this.canvas = canvas;
    this.x = WORLD.FRONTIER_X * 0.5; // world tile coords at screen center
    this.y = WORLD.H * 0.5;
    this.zoom = CAMERA.DEFAULT_ZOOM;
    this.targetZoom = this.zoom;
  }

  get scale() {
    return TILE * this.zoom;
  }

  // Screen (px) -> world (tile, fractional).
  screenToWorld(sx, sy) {
    const s = this.scale;
    return {
      x: (sx - this.canvas.width / 2) / s + this.x,
      y: (sy - this.canvas.height / 2) / s + this.y,
    };
  }

  // World (tile) -> screen (px).
  worldToScreen(wx, wy) {
    const s = this.scale;
    return {
      x: (wx - this.x) * s + this.canvas.width / 2,
      y: (wy - this.y) * s + this.canvas.height / 2,
    };
  }

  // Pan by a screen-space pixel delta (used while dragging).
  panByScreen(dx, dy) {
    this.x -= dx / this.scale;
    this.y -= dy / this.scale;
    this.clamp();
  }

  // Pan by world-tile delta (keyboard).
  panByWorld(dx, dy) {
    this.x += dx;
    this.y += dy;
    this.clamp();
  }

  // Zoom toward a screen pixel anchor so the point under the cursor stays put.
  zoomAt(sx, sy, factor) {
    const before = this.screenToWorld(sx, sy);
    this.zoom = Math.max(CAMERA.MIN_ZOOM, Math.min(CAMERA.MAX_ZOOM, this.zoom * factor));
    this.targetZoom = this.zoom;
    const after = this.screenToWorld(sx, sy);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }

  clamp() {
    const halfW = this.canvas.width / (2 * this.scale);
    const halfH = this.canvas.height / (2 * this.scale);
    const pad = 6;
    this.x = Math.max(-pad + halfW * 0.0, Math.min(WORLD.W + pad, this.x));
    this.y = Math.max(-pad, Math.min(WORLD.H + pad, this.y));
  }

  // Visible tile bounds for culling.
  visibleBounds() {
    const tl = this.screenToWorld(0, 0);
    const br = this.screenToWorld(this.canvas.width, this.canvas.height);
    return {
      x0: Math.floor(tl.x) - 1,
      y0: Math.floor(tl.y) - 1,
      x1: Math.ceil(br.x) + 1,
      y1: Math.ceil(br.y) + 1,
    };
  }

  // Apply the world transform to a canvas context. After this, draw in tile coordinates.
  applyTransform(ctx) {
    const s = this.scale;
    ctx.setTransform(
      s, 0, 0, s,
      this.canvas.width / 2 - this.x * s,
      this.canvas.height / 2 - this.y * s
    );
  }

  serialize() {
    return { x: this.x, y: this.y, zoom: this.zoom };
  }

  restore(data) {
    if (!data) return;
    this.x = data.x;
    this.y = data.y;
    this.zoom = data.zoom;
    this.targetZoom = data.zoom;
  }
}
