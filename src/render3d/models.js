// 3D model contract + procedural low-poly toolkit. Model builders describe a unit/building as a
// flat list of "parts" (a positioned primitive + a color). A part's color may be a hex number or
// the sentinel 'team' / 'team2' (substituted with the team's colors at build time). Parts flagged
// `glow:true` are baked into a separate emissive geometry so they read as glowing accents.
//
// Builders receive a helper context `M` so authors never import THREE directly:
//   registerUnitModel('crawler', (M) => [
//     { geo: M.box(0.6,0.3,0.8).translate(0,0.3,0), color: 0x2a3340 },
//     { geo: M.sphere(0.1).translate(0,0.35,0.3), color: 'team', glow: true },
//   ]);
// Every primitive helper returns a THREE.BufferGeometry; chain THREE's own
// .translate()/.rotateX()/.rotateY()/.rotateZ()/.scale() to position it. Keep part counts modest
// (these merge into ONE geometry per type, drawn as an InstancedMesh — see renderer3d.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---- primitive helpers (low-poly friendly segment counts) ----
export const M = {
  THREE,
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d),
  cyl: (rt, rb, h, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg),
  tube: (r, h, seg = 8) => new THREE.CylinderGeometry(r, r, h, seg),
  sphere: (r, seg = 8) => new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)),
  hemi: (r, seg = 10) => new THREE.SphereGeometry(r, seg, seg, 0, Math.PI * 2, 0, Math.PI / 2),
  cone: (r, h, seg = 8) => new THREE.ConeGeometry(r, h, seg),
  torus: (r, tube, seg = 10) => new THREE.TorusGeometry(r, tube, 6, seg),
  wedge: (w, h, d) => {  // a right-triangular prism (ramp/blade)
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.lineTo(w, 0); s.lineTo(0, h); s.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    g.translate(-w / 2, -h / 2, -d / 2);
    return g;
  },
  // palette (industrial sci-fi)
  C: {
    hull: 0x2a3340, hullDark: 0x1a222e, metal: 0x5a6b80, metalLt: 0x8996a8,
    dark: 0x141a24, tread: 0x0f141c, glass: 0x0d1017, white: 0xf0f6ff,
    rust: 0x6a4632, gold: 0xffd166,
  },
};

const _teamColors = {
  player: { team: 0x39c6ff, team2: 0x1a6a99, glow: 0x8fe6ff },
  enemy: { team: 0xff5a4d, team2: 0x8f2a24, glow: 0xffb0a8 },
  neutral: { team: 0xc9d4e0, team2: 0x6a7686, glow: 0xeaf2ff },
};

function resolveColor(c, tc) {
  if (c === 'team') return tc.team;
  if (c === 'team2') return tc.team2;
  if (c === 'glow') return tc.glow;
  return c;
}

// Paint every vertex of a geometry a single color (into a 'color' attribute).
function paint(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
  // drop attributes that would block a merge (uv2/normal are fine; keep it simple)
  return geo;
}

// Build merged { base, glow } geometries for a model builder + team. Either may be null.
export function buildModel(fn, team = 'player') {
  const tc = _teamColors[team] || _teamColors.neutral;
  let parts;
  try { parts = fn(M) || []; } catch (e) { console.error('[models] builder threw', e); parts = []; }
  const baseGeos = [], glowGeos = [];
  for (const p of parts) {
    if (!p || !p.geo) continue;
    // Normalize to non-indexed so indexed prims (box/cyl/…) and non-indexed ones (wedge/extrude)
    // can be merged together — mixing the two makes mergeGeometries() return null (silent fallback).
    let geo = p.geo;
    if (geo.index) geo = geo.toNonIndexed();
    // keep only the attributes the merge needs, in a consistent set
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
    const col = resolveColor(p.color != null ? p.color : M.C.hull, tc);
    paint(geo, col);
    (p.glow ? glowGeos : baseGeos).push(geo);
  }
  const base = baseGeos.length ? (mergeGeometries(baseGeos, false) || baseGeos[0]) : null;
  const glow = glowGeos.length ? (mergeGeometries(glowGeos, false) || glowGeos[0]) : null;
  // free the source geometries' redundant bounding data; merged keeps its own
  return { base, glow };
}

// ---- registries (agent content registers into these) ----
export const UNIT_MODELS = new Map();
export const BUILDING_MODELS = new Map();

export function registerUnitModel(key, fn) { UNIT_MODELS.set(key, fn); }
export function registerBuildingModel(key, fn) { BUILDING_MODELS.set(key, fn); }
export function getUnitModel(key) { return UNIT_MODELS.get(key); }
export function getBuildingModel(key) { return BUILDING_MODELS.get(key); }

// ---- fallbacks so the renderer always has something to draw ----
export function fallbackUnitModel(role) {
  return (m) => {
    const h = role === 'giant' ? 1.4 : role === 'tank' ? 0.9 : role === 'chaff' ? 0.4 : 0.7;
    const w = role === 'giant' ? 1.2 : 0.6;
    return [
      { geo: m.box(w, h, w).translate(0, h / 2, 0), color: m.C.hull },
      { geo: m.box(w * 0.6, 0.12, w * 0.6).translate(0, h + 0.05, 0), color: 'team', glow: true },
    ];
  };
}
export function fallbackBuildingModel(def) {
  return (m) => {
    const w = (def.w || 1) * 0.9, h = 0.6, d = (def.h || 1) * 0.9;
    return [
      { geo: m.box(w, h, d).translate(0, h / 2, 0), color: m.C.hull },
      { geo: m.box(w * 0.5, 0.1, d * 0.5).translate(0, h + 0.05, 0), color: 'team', glow: true },
    ];
  };
}
