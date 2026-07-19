// Renderer3D — full 3D scene driven by the existing 2D-tile GameState. Ground is the XZ plane
// (tile (x,y) -> world (x,·,y)), up is +Y. Numerous units render as InstancedMesh layers (one per
// unit-type × team, base + emissive glow), synced from the SoA sim each frame with interpolation.
// Buildings are individual groups. A free camera (orbit/zoom via MapControls + edge/WASD pan)
// keeps left-click reserved for placement/selection via ground-plane raycasting.
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { WORLD, THEME, DIR } from '../core/config.js';
import { TEAM } from '../military/combat.js';
import { getUnit, UNITS } from '../military/units.js';
import { getBuilding } from '../factory/buildings.js';
import {
  buildModel, getUnitModel, getBuildingModel, fallbackUnitModel, fallbackBuildingModel,
} from './models.js';
import { buildTerrain, buildFrontier, buildOre } from './terrain3d.js';
import { decorateWorld } from './env3d.js';
import './unitModels.js';     // side-effect: registers unit models
import './buildingModels.js'; // side-effect: registers building models

const ROLE_SCALE = { chaff: 0.55, line: 0.8, artillery: 0.85, tank: 1.05, giant: 1.9, air: 0.85, support: 0.85 };
const FLY_H = 2.2;
const _dummy = new THREE.Object3D();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();

class InstLayer {
  constructor(scene, base, glow, cap) {
    this.scene = scene; this.cap = cap; this.count = 0;
    this.baseMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35, flatShading: true });
    this.glowMat = glow ? new THREE.MeshBasicMaterial({ vertexColors: true }) : null;
    this.baseGeo = base; this.glowGeo = glow;
    this.base = new THREE.InstancedMesh(base, this.baseMat, cap);
    this.base.frustumCulled = false; this.base.castShadow = false;
    scene.add(this.base);
    if (glow) { this.glow = new THREE.InstancedMesh(glow, this.glowMat, cap); this.glow.frustumCulled = false; scene.add(this.glow); }
  }
  grow(n) {
    if (n <= this.cap) return;
    const cap = Math.max(n, this.cap * 2);
    const written = (this._n || 0) * 16; // matrices already set this frame (16 floats each)
    const oldBase = this.base, oldGlow = this.glow;
    this.base = new THREE.InstancedMesh(this.baseGeo, this.baseMat, cap); this.base.frustumCulled = false;
    if (written) this.base.instanceMatrix.array.set(oldBase.instanceMatrix.array.subarray(0, written));
    this.scene.remove(oldBase); oldBase.dispose(); this.scene.add(this.base);
    if (this.glow) {
      this.glow = new THREE.InstancedMesh(this.glowGeo, this.glowMat, cap); this.glow.frustumCulled = false;
      if (written) this.glow.instanceMatrix.array.set(oldGlow.instanceMatrix.array.subarray(0, written));
      this.scene.remove(oldGlow); oldGlow.dispose(); this.scene.add(this.glow);
    }
    this.cap = cap;
  }
  begin() { this._n = 0; }
  add(mat) { const i = this._n++; this.base.setMatrixAt(i, mat); if (this.glow) this.glow.setMatrixAt(i, mat); }
  end() {
    this.count = this._n;
    this.base.count = this._n; this.base.instanceMatrix.needsUpdate = true;
    if (this.glow) { this.glow.count = this._n; this.glow.instanceMatrix.needsUpdate = true; }
  }
  dispose() { this.scene.remove(this.base); this.base.dispose(); if (this.glow) { this.scene.remove(this.glow); this.glow.dispose(); } }
}

export class Renderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x090c12);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x0a0e15, 60, 190);

    this.camera = new THREE.PerspectiveCamera(46, 1, 0.5, 700);
    this.controls = new MapControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 140;
    this.controls.maxPolarAngle = Math.PI * 0.46; // don't go below the ground
    this.controls.minPolarAngle = 0.15;
    this.controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    this.controls.screenSpacePanning = false;

    this._lights();

    this.state = null;
    this.unitLayers = new Map();    // `${key}|${team}` -> InstLayer
    this.buildingGroups = new Map();// id -> THREE.Group
    this.ghost = null;
    this.ghostMesh = null;
    this._selId = null;
    this.selectMesh = null;
    this.showRanges = false;
    this.hover = null;
    this._t = 0;
    this.fx = null; // 3D VFX system (attached by main if present)
    this.pan = { x: 0, z: 0 }; // keyboard/edge pan velocity input

    this._initProjectiles();
    this._initFlashes();
    this._initBelts();
    this.resize();
  }

  _lights() {
    this.scene.add(new THREE.HemisphereLight(0x8090b0, 0x0a0d12, 0.85));
    this.scene.add(new THREE.AmbientLight(0x223044, 0.5));
    const key = new THREE.DirectionalLight(0xfff2e0, 2.1);
    key.position.set(-40, 90, 40);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x4488ff, 0.5);
    rim.position.set(60, 30, -30);
    this.scene.add(rim);
    this.keyLight = key;
  }

  setState(state) {
    this.state = state;
    // clear previous world objects — dispose GPU resources so a re-init (new game without a
    // full page reload) doesn't leak terrain/building geometry + materials.
    for (const l of this.unitLayers.values()) l.dispose();
    this.unitLayers.clear();
    for (const g of this.buildingGroups.values()) { this.scene.remove(g); this._disposeGroup(g); }
    this.buildingGroups.clear();
    if (this._worldGroup) { this.scene.remove(this._worldGroup); this._disposeGroup(this._worldGroup); }
    this._worldGroup = new THREE.Group();
    this.terrain = buildTerrain(state.world);
    this._worldGroup.add(this.terrain);
    this._worldGroup.add(buildFrontier(state.world));
    this.ore = buildOre(state.world);
    this._worldGroup.add(this.ore.group);
    try { const props = decorateWorld(state.world); if (props) this._worldGroup.add(props); } catch (e) { console.error('[env3d]', e); }
    this.scene.add(this._worldGroup);
    // camera framed on the base
    const cx = state.core.x + 10, cz = state.core.y;
    this.controls.target.set(cx, 0, cz);
    this.camera.position.set(cx - 26, 34, cz + 30);
    this.controls.update();
  }

  // ---- world <-> screen ----
  // sx,sy are in device pixels (0..canvas.width) — same space the Input manager provides.
  screenToTile(sx, sy) {
    _ndc.x = ((sx / (this.canvas.width || 1)) * 2) - 1;
    _ndc.y = -((sy / (this.canvas.height || 1)) * 2) + 1;
    _ray.setFromCamera(_ndc, this.camera);
    const hit = _ray.ray.intersectPlane(_plane, _v);
    if (!hit) return null;
    return { x: Math.floor(_v.x), y: Math.floor(_v.z), fx: _v.x, fz: _v.z };
  }

  // ---- units ----
  _layerFor(key, team) {
    const id = key + '|' + team;
    let layer = this.unitLayers.get(id);
    if (!layer) {
      const teamName = team === TEAM.ENEMY ? 'enemy' : 'player';
      const def = UNITS[key] || {};
      const fn = getUnitModel(key) || fallbackUnitModel(def.role || 'line');
      const { base, glow } = buildModel(fn, teamName);
      const safeBase = base || buildModel(fallbackUnitModel(def.role || 'line'), teamName).base;
      layer = new InstLayer(this.scene, safeBase, glow, 96);
      this.unitLayers.set(id, layer);
    }
    return layer;
  }

  _syncUnits(alpha) {
    const U = this.state.units;
    if (!U) return;
    // group alive units per layer, counting first for capacity
    for (const l of this.unitLayers.values()) l.begin();
    for (let i = 0; i < U.alive.length; i++) {
      if (!U.alive[i]) continue;
      const def = U.types[U.type[i]];
      const layer = this._layerFor(def.key, U.team[i]);
      if (layer._n >= layer.cap) layer.grow(layer._n + 32);
      const x = U.px[i] + (U.x[i] - U.px[i]) * alpha;
      const z = U.py[i] + (U.y[i] - U.py[i]) * alpha;
      const vx = U.x[i] - U.px[i], vz = U.y[i] - U.py[i];
      const moving = (vx * vx + vz * vz) > 1e-5;
      const yaw = moving ? Math.atan2(vx, vz) : (U.team[i] === TEAM.ENEMY ? Math.PI : 0);
      const s = ROLE_SCALE[def.role] || 0.8;
      _dummy.position.set(x + 0.5, def.flying ? FLY_H : 0.02, z + 0.5);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      layer.add(_dummy.matrix);
    }
    for (const l of this.unitLayers.values()) l.end();
  }

  // ---- buildings ----
  _buildGroup(b) {
    const def = getBuilding(b.key) || { w: b.w, h: b.h };
    const raw = getBuildingModel(b.key) || fallbackBuildingModel(def);
    const fn = (m) => raw(m, def);
    const { base, glow } = buildModel(fn, 'player');
    const group = new THREE.Group();
    if (base) group.add(new THREE.Mesh(base, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.35, flatShading: true })));
    if (glow) { const gm = new THREE.Mesh(glow, new THREE.MeshBasicMaterial({ vertexColors: true })); group.add(gm); group.userData.glow = gm; }
    group.position.set(b.x + b.w / 2, 0.02, b.y + b.h / 2);
    group.userData.key = b.key;
    return group;
  }

  _syncBuildings() {
    const bs = this.state.buildings;
    // add new (belts are drawn instanced in _syncBelts, not as per-building groups)
    for (const [id, b] of bs) {
      const bdef = getBuilding(b.key);
      if (bdef && bdef.isBelt) continue;
      if (!this.buildingGroups.has(id)) {
        const g = this._buildGroup(b);
        this.buildingGroups.set(id, g);
        this.scene.add(g);
      }
    }
    // remove gone
    for (const [id, g] of this.buildingGroups) {
      if (!bs.has(id)) { this.scene.remove(g); this._disposeGroup(g); this.buildingGroups.delete(id); }
    }
  }

  _disposeGroup(g) {
    g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  }

  // ---- belts (instanced: potentially thousands of tiles + items) ----
  _initBelts() {
    const beltDef = getBuilding('belt') || { w: 1, h: 1 };
    const raw = getBuildingModel('belt') || ((m) => [
      { geo: m.box(0.92, 0.12, 0.92).translate(0, 0.06, 0), color: 0x3a4453 },
      { geo: m.box(0.5, 0.05, 0.16).translate(0, 0.14, 0.12), color: 'glow', glow: true },
      { geo: m.box(0.5, 0.05, 0.16).translate(0, 0.14, -0.12), color: 'glow', glow: true },
    ]);
    const { base, glow } = buildModel((m) => raw(m, beltDef), 'neutral');
    this.beltCap = 2048;
    this.beltBase = new THREE.InstancedMesh(base, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.2 }), this.beltCap);
    this.beltBase.frustumCulled = false; this.beltBase.count = 0; this.scene.add(this.beltBase);
    this.beltGlow = glow ? new THREE.InstancedMesh(glow, new THREE.MeshBasicMaterial({ vertexColors: true }), this.beltCap) : null;
    if (this.beltGlow) { this.beltGlow.frustumCulled = false; this.beltGlow.count = 0; this.scene.add(this.beltGlow); }
    // belt items
    const itemGeo = new THREE.BoxGeometry(0.26, 0.26, 0.26);
    this.itemMesh = new THREE.InstancedMesh(itemGeo, new THREE.MeshStandardMaterial({ color: 0xcbd6e6, emissive: 0x223044, emissiveIntensity: 0.4, roughness: 0.5, metalness: 0.3 }), 4096);
    this.itemMesh.frustumCulled = false; this.itemMesh.count = 0; this.scene.add(this.itemMesh);
    this._itemColor = new THREE.Color();
  }

  _syncBelts() {
    const s = this.state;
    let nb = 0, ni = 0;
    for (const b of s.buildings.values()) {
      const def = getBuilding(b.key);
      if (!def || !def.isBelt) continue;
      if (nb >= this.beltCap) break;
      const yaw = Math.atan2(DIR.DX[b.dir], DIR.DY[b.dir]);
      _dummy.position.set(b.x + 0.5, 0.02, b.y + 0.5);
      _dummy.rotation.set(0, yaw, 0); _dummy.scale.setScalar(1); _dummy.updateMatrix();
      this.beltBase.setMatrixAt(nb, _dummy.matrix);
      if (this.beltGlow) this.beltGlow.setMatrixAt(nb, _dummy.matrix);
      nb++;
      if (b.items) for (const it of b.items) {
        if (ni >= 4096) break;
        const wx = b.x + 0.5 + DIR.DX[b.dir] * (it.pos - 0.5);
        const wz = b.y + 0.5 + DIR.DY[b.dir] * (it.pos - 0.5);
        const pod = it.key && it.key.indexOf('pod_') === 0;
        _dummy.position.set(wx, 0.28, wz);
        _dummy.rotation.set(0, yaw, 0);
        _dummy.scale.setScalar(pod ? 1.5 : 1);
        _dummy.updateMatrix();
        this.itemMesh.setMatrixAt(ni, _dummy.matrix);
        this.itemMesh.setColorAt(ni, this._itemColor.set(pod ? 0x8fe6ff : 0xcbd6e6));
        ni++;
      }
    }
    this.beltBase.count = nb; this.beltBase.instanceMatrix.needsUpdate = true;
    if (this.beltGlow) { this.beltGlow.count = nb; this.beltGlow.instanceMatrix.needsUpdate = true; }
    this.itemMesh.count = ni; this.itemMesh.instanceMatrix.needsUpdate = true;
    if (this.itemMesh.instanceColor) this.itemMesh.instanceColor.needsUpdate = true;
  }

  // ---- projectiles ----
  _initProjectiles() {
    const geo = new THREE.BoxGeometry(0.12, 0.12, 0.9);
    this.projP = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: THEME.friendly }), 1024);
    this.projE = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: THEME.enemy }), 1024);
    this.projP.frustumCulled = false; this.projE.frustumCulled = false;
    this.projP.count = 0; this.projE.count = 0;
    this.scene.add(this.projP); this.scene.add(this.projE);
  }

  _syncProjectiles() {
    const U = this.state.units;
    if (!U) return;
    let np = 0, ne = 0;
    const audio = this.state.audio;
    for (const p of U.projectiles) {
      if (!p.active) continue;
      // bridge fire SFX for newly-launched projectiles (2D effects no longer renders in 3D)
      if (audio && !p._sfx) { p._sfx = 1; audio.gun(p.dtype === 'ramp' ? 'zap' : (p.splash > 0 || p.role === 'giant' || p.role === 'turret') ? 'cannon' : 'light', p.team); }
      const dx = p.tx - p.x, dz = p.ty - p.y;
      const yaw = Math.atan2(dx, dz);
      _dummy.position.set(p.x + 0.5, 0.7, p.y + 0.5);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(1, 1, p.dtype === 'ramp' ? 2.2 : 1);
      _dummy.updateMatrix();
      if (p.team === TEAM.ENEMY) { if (ne < 1024) this.projE.setMatrixAt(ne++, _dummy.matrix); }
      else { if (np < 1024) this.projP.setMatrixAt(np++, _dummy.matrix); }
    }
    this.projP.count = np; this.projP.instanceMatrix.needsUpdate = true;
    this.projE.count = ne; this.projE.instanceMatrix.needsUpdate = true;
  }

  // ---- minimal hit flashes (VFX agent enhances via this.fx) ----
  _initFlashes() {
    const geo = new THREE.SphereGeometry(0.5, 8, 8);
    this.flashMesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffd27f, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), 256);
    this.flashMesh.frustumCulled = false; this.flashMesh.count = 0;
    this.scene.add(this.flashMesh);
  }
  _syncFlashes() {
    const U = this.state.units;
    if (!U) return;
    let n = 0;
    for (const f of U.flashes) {
      if (n >= 256) break;
      const k = f.t / f.life;
      const r = f.ring ? f.r * (0.4 + k) : f.r * (1 - k * 0.5);
      _dummy.position.set(f.x + 0.5, 0.6, f.y + 0.5);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(Math.max(0.01, r));
      _dummy.updateMatrix();
      this.flashMesh.setMatrixAt(n++, _dummy.matrix);
    }
    this.flashMesh.count = n; this.flashMesh.instanceMatrix.needsUpdate = true;
  }

  // ---- ghost / selection ----
  setGhost(key, x, y, dir, valid) {
    if (!key) { if (this.ghostMesh) this.ghostMesh.visible = false; this.ghost = null; return; }
    const def = getBuilding(key);
    if (!def) return;
    if (!this.ghostMesh || this.ghostMesh.userData.key !== key) {
      if (this.ghostMesh) { this.scene.remove(this.ghostMesh); this._disposeGroup(this.ghostMesh); }
      this.ghostMesh = this._buildGroup({ key, x, y, w: def.w || 1, h: def.h || 1 });
      this.ghostMesh.userData.key = key;
      this.ghostMesh.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; } });
      this.scene.add(this.ghostMesh);
    }
    this.ghostMesh.visible = true;
    this.ghostMesh.position.set(x + (def.w || 1) / 2, 0.05, y + (def.h || 1) / 2);
    this.ghostMesh.traverse((o) => { if (o.material && o.material.emissive !== undefined) o.material.color.set(valid ? 0x8affc1 : 0xff5a4d); });
    this.ghost = { key, x, y, valid };
  }

  // HUD compatibility: `renderer.selected = id` behaves like setSelected().
  get selected() { return this._selId; }
  set selected(id) { this.setSelected(id); }

  setSelected(id) {
    this._selId = id;
    if (!this.selectMesh) {
      this.selectMesh = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.85, 24), new THREE.MeshBasicMaterial({ color: THEME.accent, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
      this.selectMesh.rotation.x = -Math.PI / 2;
      this.scene.add(this.selectMesh);
    }
    const b = id != null ? this.state.buildings.get(id) : null;
    if (b) { this.selectMesh.visible = true; this.selectMesh.position.set(b.x + b.w / 2, 0.1, b.y + b.h / 2); this.selectMesh.scale.setScalar(Math.max(b.w, b.h)); }
    else this.selectMesh.visible = false;
  }

  // ---- camera pan (screen-relative, ground plane) ----
  _applyPan(dt) {
    const p = this.pan;
    if (!p.x && !p.z) return;
    // ground-projected forward + right of the camera, so panning is screen-relative
    this.camera.getWorldDirection(_v); _v.y = 0; _v.normalize();
    _v2.set(-_v.z, 0, _v.x); // right = forward rotated +90° about Y
    const dist = this.camera.position.distanceTo(this.controls.target);
    const spd = dist * 0.9 * dt;
    const mvx = (_v.x * p.z + _v2.x * p.x) * spd;
    const mvz = (_v.z * p.z + _v2.z * p.x) * spd;
    this.controls.target.x += mvx; this.controls.target.z += mvz;
    this.camera.position.x += mvx; this.camera.position.z += mvz;
    const pad = 30;
    this.controls.target.x = Math.max(-pad, Math.min(WORLD.W + pad, this.controls.target.x));
    this.controls.target.z = Math.max(-pad, Math.min(WORLD.H + pad, this.controls.target.z));
  }

  setPan(x, z) { this.pan.x = x; this.pan.z = z; }

  // Recenter the camera on a world tile (used by the minimap), preserving the view offset.
  focusTile(x, y) {
    const dx = this.camera.position.x - this.controls.target.x;
    const dz = this.camera.position.z - this.controls.target.z;
    this.controls.target.set(x, 0, y);
    this.camera.position.set(x + dx, this.camera.position.y, y + dz);
    this.controls.update();
  }

  // Approximate visible tile bounds (raycast screen corners to the ground) for the minimap box.
  visibleBounds() {
    const corners = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [nx, ny] of corners) {
      _ndc.set(nx, ny); _ray.setFromCamera(_ndc, this.camera);
      if (_ray.ray.intersectPlane(_plane, _v)) {
        x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x);
        y0 = Math.min(y0, _v.z); y1 = Math.max(y1, _v.z);
      }
    }
    if (!isFinite(x0)) { const t = this.controls.target; return { x0: t.x - 20, y0: t.z - 20, x1: t.x + 20, y1: t.z + 20 }; }
    return { x0, y0, x1, y1 };
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---- frame ----
  render(alpha, dt) {
    this._t += dt || 0;
    if (!this.state) { this.renderer.render(this.scene, this.camera); return; }
    this._applyPan(dt || 0.016);
    this.controls.update();
    this._syncUnits(alpha);
    this._syncBuildings();
    this._syncBelts();
    this._syncProjectiles();
    this._syncFlashes();
    if (this.fx) this.fx.update(dt || 0.016);
    // ore depletion visuals
    if (this._depleteQueue && this._depleteQueue.length) {
      for (const t of this._depleteQueue) this.ore.deplete(t.x, t.y);
      this._depleteQueue.length = 0;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
