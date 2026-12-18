/**
 * Exactly one requestAnimationFrame loop for the whole application.
 * The loop keeps rendering ambience in every game state; game simulation is
 * gated inside Game.update().
 */
export class GameLoop {
  constructor(onFrame) {
    this.onFrame = onFrame;
    this._raf = null;
    this._last = 0;
    this._running = false;
    this.fps = 60;
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this._raf !== null) return;
    this._running = true;
    this._last = performance.now();
    this._raf = requestAnimationFrame(this._tick);
  }

  stop() {
    this._running = false;
    if (this._raf !== null) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
  }

  _tick(now) {
    if (!this._running) return;
    this._raf = requestAnimationFrame(this._tick);
    let dt = (now - this._last) / 1000;
    this._last = now;
    if (dt > 0.1) dt = 0.1; // tab switch / long hitch guard
    if (dt <= 0) dt = 1 / 60;
    // Smoothed FPS for adaptive quality
    this._fpsAccum += 1 / dt;
    this._fpsFrames++;
    if (this._fpsFrames >= 30) {
      const avg = this._fpsAccum / this._fpsFrames;
      this.fps = this.fps * 0.5 + avg * 0.5;
      this._fpsAccum = 0;
      this._fpsFrames = 0;
    }
    this.onFrame(dt, now);
  }
}
