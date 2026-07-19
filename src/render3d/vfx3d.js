// 3D combat VFX system. Owns its own THREE objects (an additive Points particle pool, a per-frame
// tracer cloud, instanced shockwave rings / debris chunks / energy columns, a small dynamic light
// pool, ground-scorch decals and a decaying camera-trauma screen-shake) added to the scene, and
// updates them each frame. Reads the sim's transient lists (state.units.projectiles / .flashes) and
// subscribes to state.bus events (UNIT_KILLED, WAVE_START, CORE_DAMAGED, UNIT_DEPLOYED, BUILD_PLACED).
//
// Interface expected by renderer3d/main:
//   new VFX3D(scene, state, camera)      // main sets renderer.fx = new VFX3D(scene, state, camera)
//   update(dt)                            // called each render frame AFTER sync, BEFORE render
//   dispose()
//
// Design / performance:
//  - Everything is pooled and pre-allocated. No per-frame object allocation in the hot path: all
//    particle/ring/debris/beam state lives in flat typed arrays, swap-removed on death, and written
//    into shared GPU buffers. Scratch Object3D/Vector3/Color are reused.
//  - One shared additive Points ShaderMaterial (soft round sprites, no textures) drives both the
//    particle pool and the tracer cloud; one shared additive MeshBasicMaterial drives the instanced
//    rings, debris and energy columns (per-instance colour = tint * fade).
//  - Newly-launched projectiles are deduped with a per-frame generation stamp (`p._vfxg`) plus a
//    `p.t` reset check, because the sim pools/reuses projectile objects — so a muzzle glint fires
//    exactly once per launch even when the same object is recycled across a frame boundary.
//  - Screen shake is applied by nudging camera.position by a decaying trauma offset. Because
//    MapControls drives the camera every frame BEFORE this runs, the previous frame's offset is
//    subtracted first (so it never feeds back into the controls' damping and drifts), then a fresh
//    offset is added and remembered for next frame.
//  - Never throws: the constructor, update() and every event handler are wrapped so a VFX bug can
//    never crash the render loop or spam the console (warn-once, and console.warn isn't an error).
import * as THREE from 'three';

const PART_CAP = 2000;   // additive spark/ember/dust particles
const TRACER_CAP = 2048; // one glowing bolt per active projectile
const RING_CAP = 96;     // expanding shockwave / ripple rings
const DEBRIS_CAP = 192;  // tumbling chunks from big kills
const BEAM_CAP = 24;     // rising energy columns (deploy / build)
const SCORCH_CAP = 20;   // ground scorch decals (giant kills)
const LIGHT_CAP = 3;     // transient point-light flashes

// Stable palette (kept local so this module stays self-contained / owns only itself).
const COL = {
  friendly: '#39c6ff', enemy: '#ff5a4d', accent: '#ffd166',
  accent2: '#8affc1', frontier: '#ff9838', shield: '#bfeeff',
};

const _now = (typeof performance !== 'undefined' && performance.now)
  ? () => performance.now() : () => Date.now();
const rr = () => Math.random() * 2 - 1;
const TAU = Math.PI * 2;

const POINTS_VERT = `
  attribute float size;
  attribute vec3 acolor;
  varying vec3 vColor;
  void main() {
    vColor = acolor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * (600.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;
const POINTS_FRAG = `
  varying vec3 vColor;
  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = dot(uv, uv);
    if (d > 0.25) discard;
    float f = 1.0 - d * 4.0;
    f = f * f;
    gl_FragColor = vec4(vColor * f, 1.0);
  }
`;

export class VFX3D {
  constructor(scene, state, camera) {
    this.scene = scene;
    this.state = state;
    this.camera = camera;
    this._disabled = false;
    this._errLogged = false;
    this._offs = [];
    this._t = 0;
    this._gen = 0;
    this._deployT = 0;

    // screen shake
    this._trauma = 0;
    this._shakeMax = 0.45;   // world units at full trauma
    this._shakeClamp = 0.5;  // hard cap so it's punchy, not nauseating
    this._shakeVec = new THREE.Vector3();

    // scratch (reused every frame — no per-frame allocation)
    this._dummy = new THREE.Object3D();
    this._dummy.matrixAutoUpdate = false;
    this._col = new THREE.Color();

    // projectile bookkeeping for muzzle dedup + impact detection
    this._curActive = [];
    this._prevActive = [];

    try {
      const C = new THREE.Color();
      const f = (hex) => { C.set(hex); return [C.r, C.g, C.b]; };
      this.cP = f(COL.friendly); this.cE = f(COL.enemy); this.cA = f(COL.accent);
      this.cA2 = f(COL.accent2); this.cF = f(COL.frontier);

      this._initParticles();
      this._initTracers();
      this._initInstanced();
      this._initLights();
      this._initScorch();
      this._wire();
    } catch (e) {
      this._disabled = true;
      this._warn(e);
    }
  }

  _warn(e) {
    if (this._errLogged) return;
    this._errLogged = true;
    try { console.warn('[vfx3d] disabled after error:', e && e.message ? e.message : e); } catch (_) {}
  }

  // ---------------- init ----------------
  _initParticles() {
    const cap = PART_CAP;
    this.pX = new Float32Array(cap); this.pY = new Float32Array(cap); this.pZ = new Float32Array(cap);
    this.pVX = new Float32Array(cap); this.pVY = new Float32Array(cap); this.pVZ = new Float32Array(cap);
    this.pLife = new Float32Array(cap); this.pMax = new Float32Array(cap);
    this.pS0 = new Float32Array(cap); this.pS1 = new Float32Array(cap);
    this.pR0 = new Float32Array(cap); this.pG0 = new Float32Array(cap); this.pB0 = new Float32Array(cap);
    this.pR1 = new Float32Array(cap); this.pG1 = new Float32Array(cap); this.pB1 = new Float32Array(cap);
    this.pGrav = new Float32Array(cap); this.pDrag = new Float32Array(cap);
    this.pCount = 0;

    this.pPos = new Float32Array(cap * 3);
    this.pCol = new Float32Array(cap * 3);
    this.pSize = new Float32Array(cap);

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.pPos, 3).setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.pCol, 3).setUsage(THREE.DynamicDrawUsage);
    const sizeAttr = new THREE.BufferAttribute(this.pSize, 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('acolor', colAttr);
    geo.setAttribute('size', sizeAttr);
    geo.setDrawRange(0, 0);
    this.pGeo = geo; this.pPosAttr = posAttr; this.pColAttr = colAttr; this.pSizeAttr = sizeAttr;

    this.pointsMat = new THREE.ShaderMaterial({
      vertexShader: POINTS_VERT, fragmentShader: POINTS_FRAG,
      blending: THREE.AdditiveBlending, transparent: true, depthTest: true, depthWrite: false,
    });
    this.pPoints = new THREE.Points(geo, this.pointsMat);
    this.pPoints.frustumCulled = false;
    this.scene.add(this.pPoints);
  }

  _initTracers() {
    const cap = TRACER_CAP;
    this.trPos = new Float32Array(cap * 3);
    this.trCol = new Float32Array(cap * 3);
    this.trSize = new Float32Array(cap);
    this.trCount = 0;
    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.trPos, 3).setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.trCol, 3).setUsage(THREE.DynamicDrawUsage);
    const sizeAttr = new THREE.BufferAttribute(this.trSize, 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('acolor', colAttr);
    geo.setAttribute('size', sizeAttr);
    geo.setDrawRange(0, 0);
    this.trGeo = geo; this.trPosAttr = posAttr; this.trColAttr = colAttr; this.trSizeAttr = sizeAttr;
    this.trPoints = new THREE.Points(geo, this.pointsMat); // shared additive material
    this.trPoints.frustumCulled = false;
    this.scene.add(this.trPoints);
  }

  _initInstanced() {
    this.addMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, depthTest: true,
    });

    // rings (flat on the ground)
    this.ringGeo = new THREE.RingGeometry(0.72, 1.0, 40);
    this.ringMesh = this._makeInstanced(this.ringGeo, RING_CAP);
    this.rX = new Float32Array(RING_CAP); this.rY = new Float32Array(RING_CAP); this.rZ = new Float32Array(RING_CAP);
    this.rAge = new Float32Array(RING_CAP); this.rLife = new Float32Array(RING_CAP);
    this.rR0 = new Float32Array(RING_CAP); this.rR1 = new Float32Array(RING_CAP);
    this.rR = new Float32Array(RING_CAP); this.rG = new Float32Array(RING_CAP); this.rB = new Float32Array(RING_CAP);
    this.rCount = 0;

    // debris chunks
    this.debGeo = new THREE.BoxGeometry(1, 1, 1);
    this.debMesh = this._makeInstanced(this.debGeo, DEBRIS_CAP);
    this.dX = new Float32Array(DEBRIS_CAP); this.dY = new Float32Array(DEBRIS_CAP); this.dZ = new Float32Array(DEBRIS_CAP);
    this.dVX = new Float32Array(DEBRIS_CAP); this.dVY = new Float32Array(DEBRIS_CAP); this.dVZ = new Float32Array(DEBRIS_CAP);
    this.dRX = new Float32Array(DEBRIS_CAP); this.dRY = new Float32Array(DEBRIS_CAP); this.dRZ = new Float32Array(DEBRIS_CAP);
    this.dAX = new Float32Array(DEBRIS_CAP); this.dAY = new Float32Array(DEBRIS_CAP); this.dAZ = new Float32Array(DEBRIS_CAP);
    this.dLife = new Float32Array(DEBRIS_CAP); this.dMax = new Float32Array(DEBRIS_CAP); this.dSize = new Float32Array(DEBRIS_CAP);
    this.dR = new Float32Array(DEBRIS_CAP); this.dG = new Float32Array(DEBRIS_CAP); this.dB = new Float32Array(DEBRIS_CAP);
    this.dCount = 0;

    // rising energy columns
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
    this.beamMesh = this._makeInstanced(this.beamGeo, BEAM_CAP);
    this.bX = new Float32Array(BEAM_CAP); this.bZ = new Float32Array(BEAM_CAP);
    this.bAge = new Float32Array(BEAM_CAP); this.bLife = new Float32Array(BEAM_CAP);
    this.bH = new Float32Array(BEAM_CAP); this.bRad = new Float32Array(BEAM_CAP);
    this.bR = new Float32Array(BEAM_CAP); this.bG = new Float32Array(BEAM_CAP); this.bB = new Float32Array(BEAM_CAP);
    this.bCount = 0;
  }

  _makeInstanced(geo, cap) {
    const m = new THREE.InstancedMesh(geo, this.addMat, cap);
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, this._col.setRGB(1, 1, 1)); // prime instanceColor buffer
    if (m.instanceColor) m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    this.scene.add(m);
    return m;
  }

  _initLights() {
    this.lights = [];
    for (let i = 0; i < LIGHT_CAP; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 16, 2);
      l.position.set(0, -100, 0);
      this.scene.add(l);
      this.lights.push({ light: l, life: 0, max: 1, base: 0 });
    }
  }

  _initScorch() {
    this.scorchGeo = new THREE.CircleGeometry(1, 24);
    this.scorch = [];
    for (let i = 0; i < SCORCH_CAP; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x0d0704, transparent: true, opacity: 0, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(this.scorchGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.04;
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.scorch.push({ mesh, mat, life: 0, max: 1, target: 0.55 });
    }
  }

  _wire() {
    const bus = this.state.bus;
    if (!bus) return;
    this._on = (ev, fn) => {
      this._offs.push(bus.on(ev, (p) => {
        if (this._disabled) return;
        try { fn(p); } catch (e) { this._warn(e); }
      }));
    };
    this._on('unit:killed', (e) => this._explode(e));
    this._on('unit:deployed', (e) => this._deploy(e));
    this._on('build:placed', (b) => this._build(b));
    this._on('core:damaged', () => this._coreDamaged());
    this._on('wave:start', (e) => this._waveStart(e));
  }

  // ---------------- per-frame update ----------------
  update(dt) {
    if (this._disabled) return;
    try {
      dt = Math.min(Math.max(dt || 0.016, 0), 0.05);
      this._t += dt;
      this._gen++;

      this._removeShake();       // undo last frame's offset before re-reading the controls base
      this._readProjectiles();   // muzzle dedup + tracers + impact sparks
      this._updateParticles(dt);
      this._updateRings(dt);
      this._updateDebris(dt);
      this._updateBeams(dt);
      this._updateLights(dt);
      this._updateScorch(dt);
      this._readFlashes();       // splash shockwaves + shield ripples
      this._applyShake(dt);      // add fresh trauma offset, remember it
    } catch (e) {
      this._warn(e);
    }
  }

  // ---------------- projectiles: muzzle flash, tracers, impact sparks ----------------
  _readProjectiles() {
    const U = this.state.units;
    const cur = this._curActive; cur.length = 0;
    const g = this._gen;
    let tc = 0;
    const list = U && U.projectiles;
    if (list) {
      for (let k = 0; k < list.length; k++) {
        const p = list[k];
        if (!p.active) continue;
        // NEW-launch detection: not seen last frame, OR the sim reset p.t (object recycled).
        const seenLast = (p._vfxg === g - 1);
        const timeReset = (p._vfxt !== undefined && p.t + 1e-6 < p._vfxt);
        if (!seenLast || timeReset) this._muzzle(p);
        p._vfxg = g; p._vfxt = p.t; p._vfxLX = p.x; p._vfxLY = p.y; p._vfxSp = p.splash;
        cur.push(p);

        // tracer: a bright bolt over the renderer's own box; beam-bloom for ramp/multi
        if (tc < TRACER_CAP) {
          const c = p.team === 1 ? this.cE : this.cP;
          const beam = (p.dtype === 'ramp' || p.dtype === 'multi');
          const j = tc * 3;
          this.trPos[j] = p.x + 0.5; this.trPos[j + 1] = 0.7; this.trPos[j + 2] = p.y + 0.5;
          // push toward white so bolts read hot
          this.trCol[j] = Math.min(1, c[0] * 0.55 + 0.55);
          this.trCol[j + 1] = Math.min(1, c[1] * 0.55 + 0.55);
          this.trCol[j + 2] = Math.min(1, c[2] * 0.55 + 0.55);
          this.trSize[tc] = beam ? 1.05 : 0.55;
          tc++;
        }
      }
    }
    // impact sparks: any projectile that was active last frame and is gone now has landed
    const prev = this._prevActive;
    for (let k = 0; k < prev.length; k++) {
      const p = prev[k];
      if (p._vfxg === g) continue; // still active (or recycled) this frame
      this._impactSpark(p);
    }
    // swap active-lists (reuse arrays; no allocation)
    this._prevActive = cur; this._curActive = prev;

    this.trCount = tc;
    this.trGeo.setDrawRange(0, tc);
    this.trPosAttr.needsUpdate = true; this.trColAttr.needsUpdate = true; this.trSizeAttr.needsUpdate = true;
  }

  _muzzle(p) {
    const wx = p.x + 0.5, wz = p.y + 0.5;
    const c = p.team === 1 ? this.cE : this.cP;
    let dx = p.tx - p.x, dz = p.ty - p.y;
    const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    // hot core glint
    this._emit(wx, 0.72, wz, dx * 2, 0.4, dz * 2, 0.11, 1.1, 0.15, 1, 1, 0.9, c[0], c[1], c[2], 0, 7);
    // a few forward sparks
    for (let s = 0; s < 3; s++) {
      this._emit(wx, 0.72, wz,
        dx * 4 + rr() * 2, 0.5 + Math.random() * 1.4, dz * 4 + rr() * 2,
        0.16 + Math.random() * 0.1, 0.2, 0.02, 1, 0.95, 0.7, c[0], c[1], c[2], 3, 2.2);
    }
  }

  _impactSpark(p) {
    const wx = p._vfxLX + 0.5, wz = p._vfxLY + 0.5;
    const c = p.team === 1 ? this.cE : this.cP;
    const splash = p._vfxSp || 0;
    const n = splash > 0 ? 8 : 3;
    for (let s = 0; s < n; s++) {
      const a = Math.random() * TAU;
      const sp = (splash > 0 ? 2.6 : 1.6) * (0.6 + Math.random());
      this._emit(wx, 0.7, wz,
        Math.cos(a) * sp, 0.6 + Math.random() * 1.6, Math.sin(a) * sp,
        0.15 + Math.random() * 0.14, splash > 0 ? 0.34 : 0.16, 0.02,
        1, 0.92, 0.7, c[0], c[1], c[2], 3, 2.4);
    }
    if (splash > 0) this._light(wx, 0.8, wz, Math.min(3.5, 1 + splash * 0.5), 0.14, 1, 0.75, 0.45);
  }

  // ---------------- flashes: splash shockwaves + shield ripples ----------------
  _readFlashes() {
    const U = this.state.units;
    const list = U && U.flashes;
    if (!list) return;
    for (let k = 0; k < list.length; k++) {
      const f = list[k];
      if (f._vfx) continue;
      f._vfx = 1; // dedupe: flashes live several frames but we react once
      const wx = f.x + 0.5, wz = f.y + 0.5;
      if (f.color === COL.shield) {
        // shield pop -> cyan ripple
        this._ring(wx, wz, 0.4, 0.5, 1.5, 0.32, 0.72, 0.94, 1.0);
        for (let s = 0; s < 4; s++) {
          const a = Math.random() * TAU, sp = 1.6 + Math.random() * 1.6;
          this._emit(wx, 0.6, wz, Math.cos(a) * sp, 0.6 + Math.random() * 1.2, Math.sin(a) * sp,
            0.2, 0.34, 0.03, 0.82, 0.97, 1.0, 0.4, 0.7, 0.92, 1.4, 3);
        }
      } else if (f.ring) {
        // splash detonation shockwave (sized by the sim's splash radius)
        const r = Math.max(0.6, f.r || 1.5);
        const tint = f.color === COL.enemy ? this.cE : (f.color === COL.accent ? this.cA : this.cP);
        this._ring(wx, wz, 0.12, r * 0.4, r * 1.18, 0.4, 1, 0.85, 0.5);
        this._ring(wx, wz, 0.14, r * 0.2, r * 0.92, 0.5, tint[0], tint[1], tint[2]);
        this._light(wx, 0.85, wz, Math.min(3.5, r * 0.7), 0.16, 1, 0.8, 0.5);
      }
      // non-ring kill flashes are handled richly by the UNIT_KILLED explosion
    }
  }

  // ---------------- explosions on kill ----------------
  _explode(e) {
    if (!e) return;
    const wx = (e.x || 0) + 0.5, wz = (e.y || 0) + 0.5;
    const role = e.role;
    const tc = e.team === 1 ? this.cE : this.cP; // dead unit's team tints the burst
    let scale;
    if (role === 'giant') scale = 1.0;
    else if (role === 'tank' || role === 'artillery') scale = 0.55;
    else if (role === 'chaff') scale = 0.28;
    else scale = 0.42;

    const n = Math.round(6 + scale * 40);
    const baseY = 0.55 + 0.35 * scale;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, el = Math.random() * Math.PI;
      const sp = (1.4 + Math.random() * 4) * (0.6 + scale);
      const se = Math.sin(el);
      const vx = Math.cos(a) * se * sp;
      const vz = Math.sin(a) * se * sp;
      const vy = Math.abs(Math.cos(el)) * sp * 0.8 + 1.0 * scale;
      const size = (0.4 + Math.random() * 0.7) * (0.7 + scale);
      const life = 0.35 + Math.random() * (0.4 + 0.4 * scale);
      if (i % 4 === 0) {
        // team-tinted embers
        this._emit(wx, baseY, wz, vx, vy, vz, life, size, 0.02,
          tc[0], tc[1], tc[2], tc[0] * 0.3, tc[1] * 0.3, tc[2] * 0.3, 3.4, 1.6);
      } else {
        // fireball: white -> orange -> dark red
        this._emit(wx, baseY, wz, vx, vy, vz, life, size, 0.03,
          1.0, 0.9, 0.55, 1.0, 0.25, 0.05, 3.4, 1.6);
      }
    }

    // debris chunks
    const dn = role === 'giant' ? 14 : (scale > 0.5 ? 6 : (role === 'chaff' ? 0 : 3));
    for (let i = 0; i < dn; i++) {
      const a = Math.random() * TAU, sp = (3 + Math.random() * 7) * (0.5 + scale);
      this._debris(wx, 0.5, wz, Math.cos(a) * sp, 3 + Math.random() * 6 * (0.4 + scale), Math.sin(a) * sp,
        0.7 + Math.random() * 0.7, (0.12 + Math.random() * 0.14) * (0.7 + scale),
        tc[0] * 0.85 + 0.15, tc[1] * 0.6 + 0.12, tc[2] * 0.4 + 0.05);
    }

    // shockwave rings
    this._ring(wx, wz, 0.12, 0.4 * scale + 0.3, 2.6 * scale + 0.8, 0.4 + 0.2 * scale, 1, 0.8, 0.45);
    if (role === 'giant' || scale > 0.5) {
      this._ring(wx, wz, 0.14, 0.2, 1.8 * scale + 0.6, 0.6, tc[0], tc[1], tc[2]);
    }

    // light flash
    this._light(wx, 0.9, wz, 2 + scale * 6, 0.18 + 0.12 * scale, 1, 0.7, 0.4);

    // giants leave a scorch + big shake; mid units a small shake
    if (role === 'giant') { this._scorch(wx, wz, 2.2, 7); this._addTrauma(0.55); }
    else if (scale > 0.5) { this._addTrauma(0.16); }
  }

  // ---------------- deploy shimmer / build placement ----------------
  _deploy(e) {
    const U = this.state.units;
    if (!U || !e || e.i == null || !U.alive[e.i]) return;
    const wx = U.x[e.i] + 0.5, wz = U.y[e.i] + 0.5;
    const c = e.team === 1 ? this.cE : this.cP;
    const now = _now();
    const heavy = (now - this._deployT) >= 45; // packs deploy together
    // always a quick glint
    this._emit(wx, 0.5, wz, 0, 1.4, 0, 0.16, 0.7, 0.05, 1, 1, 1, c[0], c[1], c[2], -0.4, 2.5);
    if (!heavy) return;
    this._deployT = now;
    this._beam(wx, wz, 0.5, 1.6, 0.28, c[0], c[1], c[2]);
    this._ring(wx, wz, 0.1, 0.2, 1.1, 0.4, c[0], c[1], c[2]);
    for (let s = 0; s < 6; s++) {
      this._emit(wx, 0.1, wz, rr() * 1.2, 1.4 + Math.random() * 2.4, rr() * 1.2,
        0.4 + Math.random() * 0.3, 0.18, 0.02, c[0], c[1], c[2],
        c[0] * 0.5 + 0.3, c[1] * 0.5 + 0.3, c[2] * 0.5 + 0.3, -0.5, 1.2);
    }
  }

  _build(b) {
    if (!b) return;
    const w = b.w || 1, h = b.h || 1;
    const wx = b.x + w / 2, wz = b.y + h / 2, sc = Math.max(w, h);
    const c = this.cA2;
    this._beam(wx, wz, 0.6, 1.2 + sc * 0.3, 0.3 * sc, c[0], c[1], c[2]);
    this._ring(wx, wz, 0.1, sc * 0.3, sc * 1.1, 0.5, c[0], c[1], c[2]);
    for (let s = 0; s < 8; s++) {
      const a = Math.random() * TAU, sp = 0.6 + Math.random() * 1.4;
      this._emit(wx + rr() * w * 0.4, 0.15, wz + rr() * h * 0.4,
        Math.cos(a) * sp, 0.4 + Math.random() * 0.8, Math.sin(a) * sp,
        0.6 + Math.random() * 0.4, 0.3, 0.05, 0.62, 0.62, 0.68, 0.32, 0.32, 0.38, 0.6, 1.5);
    }
  }

  // ---------------- core damage / wave start ----------------
  _coreDamaged() {
    const c = this.state.core || { x: 0, y: 0 };
    const wx = (c.x || 0) + 2.5, wz = (c.y || 0) + 2.5;
    this._addTrauma(0.6);
    this._ring(wx, wz, 0.2, 0.6, 3.0, 0.5, 1, 0.35, 0.3);
    for (let s = 0; s < 10; s++) {
      const a = Math.random() * TAU, sp = 2 + Math.random() * 4;
      this._emit(wx, 0.8, wz, Math.cos(a) * sp, 1 + Math.random() * 3, Math.sin(a) * sp,
        0.4, 0.28, 0.02, 1, 0.4, 0.3, 0.6, 0.1, 0.1, 3, 1.5);
    }
    this._light(wx, 1.2, wz, 5, 0.2, 1, 0.4, 0.3);
  }

  _waveStart() {
    this._addTrauma(0.5);
    const W = this.state.world;
    if (W) {
      const fx = W.frontierX + (W.w - W.frontierX) / 2 + 0.5;
      const fy = W.h / 2 + 0.5;
      this._ring(fx, fy, 0.3, 2, 22, 0.8, 1, 0.3, 0.25);
    }
  }

  // ---------------- particle pool ----------------
  _emit(x, y, z, vx, vy, vz, life, s0, s1, r0, g0, b0, r1, g1, b1, grav, drag) {
    if (this.pCount >= PART_CAP) return;
    const i = this.pCount++;
    this.pX[i] = x; this.pY[i] = y; this.pZ[i] = z;
    this.pVX[i] = vx; this.pVY[i] = vy; this.pVZ[i] = vz;
    this.pLife[i] = life; this.pMax[i] = life;
    this.pS0[i] = s0; this.pS1[i] = s1;
    this.pR0[i] = r0; this.pG0[i] = g0; this.pB0[i] = b0;
    this.pR1[i] = r1; this.pG1[i] = g1; this.pB1[i] = b1;
    this.pGrav[i] = grav; this.pDrag[i] = drag;
  }

  _pSwap(i) {
    const last = this.pCount - 1;
    if (i !== last) {
      this.pX[i] = this.pX[last]; this.pY[i] = this.pY[last]; this.pZ[i] = this.pZ[last];
      this.pVX[i] = this.pVX[last]; this.pVY[i] = this.pVY[last]; this.pVZ[i] = this.pVZ[last];
      this.pLife[i] = this.pLife[last]; this.pMax[i] = this.pMax[last];
      this.pS0[i] = this.pS0[last]; this.pS1[i] = this.pS1[last];
      this.pR0[i] = this.pR0[last]; this.pG0[i] = this.pG0[last]; this.pB0[i] = this.pB0[last];
      this.pR1[i] = this.pR1[last]; this.pG1[i] = this.pG1[last]; this.pB1[i] = this.pB1[last];
      this.pGrav[i] = this.pGrav[last]; this.pDrag[i] = this.pDrag[last];
    }
    this.pCount = last;
  }

  _updateParticles(dt) {
    let i = 0;
    while (i < this.pCount) {
      let l = this.pLife[i] - dt;
      if (l <= 0) { this._pSwap(i); continue; }
      this.pLife[i] = l;
      let vx = this.pVX[i], vy = this.pVY[i], vz = this.pVZ[i];
      vy -= this.pGrav[i] * dt;
      const dr = 1 - this.pDrag[i] * dt; const df = dr < 0 ? 0 : dr;
      vx *= df; vy *= df; vz *= df;
      let x = this.pX[i] + vx * dt, y = this.pY[i] + vy * dt, z = this.pZ[i] + vz * dt;
      if (y < 0.03 && vy < 0) { y = 0.03; vy = -vy * 0.3; vx *= 0.6; vz *= 0.6; }
      this.pX[i] = x; this.pY[i] = y; this.pZ[i] = z;
      this.pVX[i] = vx; this.pVY[i] = vy; this.pVZ[i] = vz;

      const t = l / this.pMax[i], age = 1 - t;
      const sz = this.pS0[i] + (this.pS1[i] - this.pS0[i]) * age;
      const fade = t > 0.6 ? 1 : t / 0.6;
      const j = i * 3;
      this.pPos[j] = x; this.pPos[j + 1] = y; this.pPos[j + 2] = z;
      this.pCol[j] = (this.pR0[i] + (this.pR1[i] - this.pR0[i]) * age) * fade;
      this.pCol[j + 1] = (this.pG0[i] + (this.pG1[i] - this.pG0[i]) * age) * fade;
      this.pCol[j + 2] = (this.pB0[i] + (this.pB1[i] - this.pB0[i]) * age) * fade;
      this.pSize[i] = sz;
      i++;
    }
    this.pGeo.setDrawRange(0, this.pCount);
    this.pPosAttr.needsUpdate = true; this.pColAttr.needsUpdate = true; this.pSizeAttr.needsUpdate = true;
  }

  // ---------------- rings ----------------
  _ring(wx, wz, y, r0, r1, life, r, g, b) {
    if (this.rCount >= RING_CAP) return;
    const i = this.rCount++;
    this.rX[i] = wx; this.rY[i] = y; this.rZ[i] = wz;
    this.rAge[i] = 0; this.rLife[i] = life;
    this.rR0[i] = r0; this.rR1[i] = r1;
    this.rR[i] = r; this.rG[i] = g; this.rB[i] = b;
  }

  _rSwap(i) {
    const last = this.rCount - 1;
    if (i !== last) {
      this.rX[i] = this.rX[last]; this.rY[i] = this.rY[last]; this.rZ[i] = this.rZ[last];
      this.rAge[i] = this.rAge[last]; this.rLife[i] = this.rLife[last];
      this.rR0[i] = this.rR0[last]; this.rR1[i] = this.rR1[last];
      this.rR[i] = this.rR[last]; this.rG[i] = this.rG[last]; this.rB[i] = this.rB[last];
    }
    this.rCount = last;
  }

  _updateRings(dt) {
    const mesh = this.ringMesh, d = this._dummy;
    let i = 0;
    while (i < this.rCount) {
      let a = this.rAge[i] + dt;
      if (a >= this.rLife[i]) { this._rSwap(i); continue; }
      this.rAge[i] = a;
      const t = a / this.rLife[i];
      const rad = this.rR0[i] + (this.rR1[i] - this.rR0[i]) * t;
      const fade = 1 - t;
      d.position.set(this.rX[i], this.rY[i], this.rZ[i]);
      d.quaternion.set(-0.7071067811865475, 0, 0, 0.7071067811865476); // -90deg about X
      d.scale.set(rad, rad, rad);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
      mesh.setColorAt(i, this._col.setRGB(this.rR[i] * fade, this.rG[i] * fade, this.rB[i] * fade));
      i++;
    }
    mesh.count = this.rCount;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // ---------------- debris ----------------
  _debris(x, y, z, vx, vy, vz, life, size, r, g, b) {
    if (this.dCount >= DEBRIS_CAP) return;
    const i = this.dCount++;
    this.dX[i] = x; this.dY[i] = y; this.dZ[i] = z;
    this.dVX[i] = vx; this.dVY[i] = vy; this.dVZ[i] = vz;
    this.dRX[i] = Math.random() * TAU; this.dRY[i] = Math.random() * TAU; this.dRZ[i] = Math.random() * TAU;
    this.dAX[i] = rr() * 9; this.dAY[i] = rr() * 9; this.dAZ[i] = rr() * 9;
    this.dLife[i] = life; this.dMax[i] = life; this.dSize[i] = size;
    this.dR[i] = r; this.dG[i] = g; this.dB[i] = b;
  }

  _dSwap(i) {
    const last = this.dCount - 1;
    if (i !== last) {
      this.dX[i] = this.dX[last]; this.dY[i] = this.dY[last]; this.dZ[i] = this.dZ[last];
      this.dVX[i] = this.dVX[last]; this.dVY[i] = this.dVY[last]; this.dVZ[i] = this.dVZ[last];
      this.dRX[i] = this.dRX[last]; this.dRY[i] = this.dRY[last]; this.dRZ[i] = this.dRZ[last];
      this.dAX[i] = this.dAX[last]; this.dAY[i] = this.dAY[last]; this.dAZ[i] = this.dAZ[last];
      this.dLife[i] = this.dLife[last]; this.dMax[i] = this.dMax[last]; this.dSize[i] = this.dSize[last];
      this.dR[i] = this.dR[last]; this.dG[i] = this.dG[last]; this.dB[i] = this.dB[last];
    }
    this.dCount = last;
  }

  _updateDebris(dt) {
    const mesh = this.debMesh, d = this._dummy;
    let i = 0;
    while (i < this.dCount) {
      let l = this.dLife[i] - dt;
      if (l <= 0) { this._dSwap(i); continue; }
      this.dLife[i] = l;
      let vy = this.dVY[i] - 14 * dt;
      let vx = this.dVX[i], vz = this.dVZ[i];
      const df = 1 - 1.1 * dt;
      vx *= df; vy *= df; vz *= df;
      let x = this.dX[i] + vx * dt, y = this.dY[i] + vy * dt, z = this.dZ[i] + vz * dt;
      if (y < 0.06 && vy < 0) { y = 0.06; vy = -vy * 0.35; vx *= 0.55; vz *= 0.55; }
      this.dX[i] = x; this.dY[i] = y; this.dZ[i] = z;
      this.dVX[i] = vx; this.dVY[i] = vy; this.dVZ[i] = vz;
      this.dRX[i] += this.dAX[i] * dt; this.dRY[i] += this.dAY[i] * dt; this.dRZ[i] += this.dAZ[i] * dt;

      const t = l / this.dMax[i];
      const s = this.dSize[i];
      d.position.set(x, y, z);
      d.rotation.set(this.dRX[i], this.dRY[i], this.dRZ[i]);
      d.quaternion.setFromEuler(d.rotation);
      d.scale.set(s, s, s);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
      mesh.setColorAt(i, this._col.setRGB(this.dR[i] * t, this.dG[i] * t, this.dB[i] * t));
      i++;
    }
    mesh.count = this.dCount;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // ---------------- rising energy columns ----------------
  _beam(wx, wz, life, h, rad, r, g, b) {
    if (this.bCount >= BEAM_CAP) return;
    const i = this.bCount++;
    this.bX[i] = wx; this.bZ[i] = wz;
    this.bAge[i] = 0; this.bLife[i] = life;
    this.bH[i] = h; this.bRad[i] = rad;
    this.bR[i] = r; this.bG[i] = g; this.bB[i] = b;
  }

  _bSwap(i) {
    const last = this.bCount - 1;
    if (i !== last) {
      this.bX[i] = this.bX[last]; this.bZ[i] = this.bZ[last];
      this.bAge[i] = this.bAge[last]; this.bLife[i] = this.bLife[last];
      this.bH[i] = this.bH[last]; this.bRad[i] = this.bRad[last];
      this.bR[i] = this.bR[last]; this.bG[i] = this.bG[last]; this.bB[i] = this.bB[last];
    }
    this.bCount = last;
  }

  _updateBeams(dt) {
    const mesh = this.beamMesh, d = this._dummy;
    let i = 0;
    while (i < this.bCount) {
      let a = this.bAge[i] + dt;
      if (a >= this.bLife[i]) { this._bSwap(i); continue; }
      this.bAge[i] = a;
      const t = a / this.bLife[i];
      const grow = Math.min(1, t * 4);
      const h = this.bH[i] * grow;
      const rad = this.bRad[i] * (1 - 0.4 * t) * (0.4 + 0.6 * grow);
      const fade = 1 - t;
      d.position.set(this.bX[i], h * 0.5, this.bZ[i]);
      d.quaternion.set(0, 0, 0, 1);
      d.scale.set(rad, h, rad);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
      mesh.setColorAt(i, this._col.setRGB(this.bR[i] * fade, this.bG[i] * fade, this.bB[i] * fade));
      i++;
    }
    mesh.count = this.bCount;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // ---------------- dynamic lights ----------------
  _light(x, y, z, intensity, life, r, g, b) {
    let L = null;
    for (let i = 0; i < this.lights.length; i++) { if (this.lights[i].life <= 0) { L = this.lights[i]; break; } }
    if (!L) {
      let min = Infinity;
      for (let i = 0; i < this.lights.length; i++) { if (this.lights[i].life < min) { min = this.lights[i].life; L = this.lights[i]; } }
    }
    if (!L) return;
    L.light.position.set(x, y, z);
    L.light.color.setRGB(r, g, b);
    L.base = intensity; L.life = life; L.max = life; L.light.intensity = intensity;
  }

  _updateLights(dt) {
    for (let i = 0; i < this.lights.length; i++) {
      const o = this.lights[i];
      if (o.life > 0) {
        o.life -= dt;
        if (o.life <= 0) { o.life = 0; o.light.intensity = 0; o.light.position.y = -100; }
        else o.light.intensity = o.base * (o.life / o.max);
      }
    }
  }

  // ---------------- ground scorch decals ----------------
  _scorch(wx, wz, radius, life) {
    let S = null;
    for (let i = 0; i < this.scorch.length; i++) { if (this.scorch[i].life <= 0) { S = this.scorch[i]; break; } }
    if (!S) {
      let min = Infinity;
      for (let i = 0; i < this.scorch.length; i++) { if (this.scorch[i].life < min) { min = this.scorch[i].life; S = this.scorch[i]; } }
    }
    if (!S) return;
    S.mesh.position.set(wx, 0.04, wz);
    S.mesh.scale.set(radius, radius, radius);
    S.mesh.visible = true;
    S.life = life; S.max = life; S.mat.opacity = 0;
  }

  _updateScorch(dt) {
    for (let i = 0; i < this.scorch.length; i++) {
      const S = this.scorch[i];
      if (S.life <= 0) continue;
      S.life -= dt;
      if (S.life <= 0) { S.life = 0; S.mat.opacity = 0; S.mesh.visible = false; continue; }
      const age = S.max - S.life;
      let op;
      if (age < 0.3) op = S.target * (age / 0.3);
      else if (S.life < 1.5) op = S.target * (S.life / 1.5);
      else op = S.target;
      S.mat.opacity = op;
    }
  }

  // ---------------- screen shake (trauma) ----------------
  _addTrauma(amt) { this._trauma = Math.min(1, this._trauma + amt); }

  _removeShake() {
    const cam = this.camera;
    if (!cam) return;
    // MapControls already moved the camera this frame; undo our last offset so it never
    // contaminates the controls' damping (which would drift the view over time).
    cam.position.sub(this._shakeVec);
  }

  _applyShake(dt) {
    const cam = this.camera;
    if (!cam) { this._shakeVec.set(0, 0, 0); return; }
    this._trauma = Math.max(0, this._trauma - dt * 1.4);
    const tr = this._trauma;
    const mag = tr * tr * this._shakeMax; // square -> punchy
    if (mag < 1e-4) { this._shakeVec.set(0, 0, 0); return; }
    const t = this._t * 38;
    let ox = (Math.sin(t * 1.10) + rr() * 0.6) * mag * 0.55;
    let oy = (Math.sin(t * 0.90)) * mag * 0.32;
    let oz = (Math.cos(t * 1.37) + rr() * 0.6) * mag * 0.55;
    // hard clamp so it stays punchy, not nauseating
    const len = Math.hypot(ox, oy, oz);
    if (len > this._shakeClamp) { const k = this._shakeClamp / len; ox *= k; oy *= k; oz *= k; }
    this._shakeVec.set(ox, oy, oz);
    cam.position.add(this._shakeVec);
  }

  // ---------------- teardown ----------------
  dispose() {
    this._disabled = true;
    try { for (let i = 0; i < this._offs.length; i++) { try { this._offs[i](); } catch (_) {} } this._offs.length = 0; } catch (_) {}
    // restore the camera (remove any residual shake offset)
    try { if (this.camera) this.camera.position.sub(this._shakeVec); this._shakeVec.set(0, 0, 0); } catch (_) {}

    const rm = (o) => { try { if (o) this.scene.remove(o); } catch (_) {} };
    const disp = (o) => { try { if (o && o.dispose) o.dispose(); } catch (_) {} };

    rm(this.pPoints); rm(this.trPoints);
    rm(this.ringMesh); rm(this.debMesh); rm(this.beamMesh);
    if (this.lights) for (let i = 0; i < this.lights.length; i++) rm(this.lights[i].light);
    if (this.scorch) for (let i = 0; i < this.scorch.length; i++) { rm(this.scorch[i].mesh); disp(this.scorch[i].mat); }

    disp(this.pGeo); disp(this.trGeo);
    disp(this.ringGeo); disp(this.debGeo); disp(this.beamGeo); disp(this.scorchGeo);
    disp(this.pointsMat); disp(this.addMat);
  }
}
