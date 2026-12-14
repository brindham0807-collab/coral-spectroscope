/**
 * Loop — fixed-step simulation with interpolation-free smooth rendering.
 *
 * Gameplay advances in exact 1/60 s slices so physics, tide timers and
 * sentry movement behave identically regardless of display refresh rate.
 * Rendering happens once per animation frame at whatever rate the browser
 * offers. A spiral-of-death guard caps how much simulation one frame may
 * catch up on, so a stall never cascades.
 */

export const FIXED_DT = 1 / 60;
const MAX_FRAME_TIME = 0.25; // never simulate more than this in one frame
const MAX_STEPS = 6;

export class Loop {
  /**
   * @param {(dt:number)=>void} update  fixed-step simulation
   * @param {(dt:number, alpha:number)=>void} render  per-frame drawing
   */
  constructor(update, render) {
    this.update = update;
    this.render = render;
    this.running = false;
    this.accumulator = 0;
    this.lastTime = 0;
    this.frameId = 0;
    this.fps = 60;
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this.stepsLastFrame = 0;
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.frameId = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    if (this.frameId) cancelAnimationFrame(this.frameId);
    this.frameId = 0;
  }

  /** Discard accumulated time — use after a pause or a level load. */
  resetTiming() {
    this.lastTime = performance.now();
    this.accumulator = 0;
  }

  _tick(now) {
    if (!this.running) return;
    this.frameId = requestAnimationFrame(this._tick);

    let frameTime = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (!Number.isFinite(frameTime) || frameTime < 0) frameTime = 0;
    if (frameTime > MAX_FRAME_TIME) frameTime = MAX_FRAME_TIME;

    this._fpsAccum += frameTime;
    this._fpsFrames++;
    if (this._fpsAccum >= 0.5) {
      this.fps = this._fpsFrames / this._fpsAccum;
      this._fpsAccum = 0;
      this._fpsFrames = 0;
    }

    this.accumulator += frameTime;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < MAX_STEPS) {
      this.update(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
    }
    // If we hit the cap, drop the backlog rather than falling further behind.
    if (steps >= MAX_STEPS) this.accumulator = 0;
    this.stepsLastFrame = steps;

    this.render(frameTime, this.accumulator / FIXED_DT);
  }
}
