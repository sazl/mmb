// Sprite cache: procedural (no-asset) art is drawn ONCE into an offscreen canvas and cached,
// then blitted with drawImage every frame. A blit is far cheaper than re-running path ops per
// entity per frame. Cache keys are per (type × team × tier × size-bucket).

const cache = new Map();

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') {
    try { return new OffscreenCanvas(w, h); } catch (e) { /* fall through */ }
  }
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Get (or bake) a sprite. `draw(ctx, size, meta)` runs once. `size` is the pixel size.
// `meta` is passed to draw for variant details (team color, tier, etc.).
export function getSprite(key, size, draw, meta) {
  const px = Math.max(2, Math.round(size));
  const fullKey = `${key}@${px}`;
  let s = cache.get(fullKey);
  if (s) return s;
  const pad = Math.ceil(px * 0.35); // room for glow/overhang
  const dim = px + pad * 2;
  const canvas = makeCanvas(dim, dim);
  const ctx = canvas.getContext('2d');
  ctx.translate(pad, pad);
  ctx.imageSmoothingEnabled = true;
  draw(ctx, px, meta);
  s = { canvas, dim, pad, px };
  cache.set(fullKey, s);
  return s;
}

// Draw a cached sprite centered at world/screen (cx, cy) in the current transform.
// `scale` converts sprite pixels to the current unit (e.g., tile fraction).
export function blitSprite(ctx, sprite, cx, cy, scale = 1, rot = 0) {
  const d = sprite.dim * scale;
  if (rot) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.drawImage(sprite.canvas, -d / 2, -d / 2, d, d);
    ctx.restore();
  } else {
    ctx.drawImage(sprite.canvas, cx - d / 2, cy - d / 2, d, d);
  }
}

export function clearSpriteCache() {
  cache.clear();
}

export function spriteCacheSize() {
  return cache.size;
}
