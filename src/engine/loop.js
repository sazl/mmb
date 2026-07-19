// Fixed-timestep game loop with decoupled rendering (accumulator pattern).
// Simulation advances in deterministic fixed steps; rendering runs every animation frame
// with an interpolation alpha so motion stays smooth even at high sim speeds.
import { SIM } from '../core/config.js';

export class GameLoop {
  constructor({ update, render }) {
    this.update = update; // (dtSeconds, tickIndex) => void  (one fixed step)
    this.render = render; // (alpha, frameDt) => void
    this.running = false;
    this.paused = false;
    this.speed = 1; // integer multiplier: run N sim steps per accumulated step
    this.accumulator = 0;
    this.lastTime = 0;
    this.tick = 0;
    this._frame = this._frame.bind(this);
    // Perf telemetry.
    this.fps = 0;
    this.tps = 0;
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this._ticksThisSecond = 0;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame(this._frame);
  }

  stop() {
    this.running = false;
  }

  setPaused(p) {
    this.paused = p;
  }

  togglePause() {
    this.paused = !this.paused;
  }

  setSpeed(mult) {
    this.speed = Math.max(1, Math.floor(mult));
  }

  _frame(now) {
    if (!this.running) return;
    let frameDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (frameDt > SIM.MAX_FRAME) frameDt = SIM.MAX_FRAME; // avoid spiral of death

    // FPS/TPS telemetry.
    this._fpsAccum += frameDt;
    this._fpsFrames++;
    if (this._fpsAccum >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAccum);
      this.tps = Math.round(this._ticksThisSecond / this._fpsAccum);
      this._fpsAccum = 0;
      this._fpsFrames = 0;
      this._ticksThisSecond = 0;
    }

    const dt = SIM.DT;
    if (!this.paused) {
      this.accumulator += frameDt;
      // Cap steps per frame to keep responsive even if lagging.
      let steps = 0;
      const maxSteps = 8 * this.speed;
      while (this.accumulator >= dt && steps < maxSteps) {
        for (let s = 0; s < this.speed; s++) {
          this.update(dt, this.tick);
          this.tick++;
          this._ticksThisSecond++;
        }
        this.accumulator -= dt;
        steps++;
      }
      if (steps >= maxSteps) this.accumulator = 0; // drop backlog
    }

    const alpha = this.paused ? 1 : this.accumulator / dt;
    this.render(alpha, frameDt);
    requestAnimationFrame(this._frame);
  }
}
