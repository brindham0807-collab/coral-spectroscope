/**
 * NoiseSystem — vibration events travelling through the reef.
 *
 * Every player action that disturbs the water registers here with a
 * position and a loudness. Events expand outward as a ring and fade;
 * sentries sample them while they live. The player sees the same rings
 * the sentries hear, so the stealth layer is never guesswork.
 */

import { clamp01 } from '../core/MathUtils.js';
import { NOISE } from '../optics/Components.js';

/** Loudness tiers, named so level data and the HUD agree. */
export const NoiseLevel = Object.freeze({
  SILENT: NOISE.silent,
  LOW: NOISE.low,
  MEDIUM: NOISE.medium,
  HIGH: NOISE.high,
  CRITICAL: NOISE.critical,
});

/** Player-facing names for each tier. */
export function noiseTierName(loudness) {
  if (loudness <= 0.001) return 'Silent';
  if (loudness <= NOISE.low + 0.001) return 'Low';
  if (loudness <= NOISE.medium + 0.001) return 'Medium';
  if (loudness <= NOISE.high + 0.001) return 'High';
  return 'Very high';
}

export class NoiseSystem {
  constructor(config = {}) {
    this.cfg = {
      /** World units a unit-loudness event carries. */
      baseRadius: config.baseRadius ?? 430,
      /** Seconds an event stays audible. */
      life: config.life ?? 1.25,
      /** Expansion speed multiplier for the visual ring. */
      ringSpeed: config.ringSpeed ?? 1,
      /** Cap on simultaneous events (bounded allocation). */
      maxEvents: config.maxEvents ?? 48,
    };
    /** @type {Array<object>} live events */
    this.events = [];
    /** Rolling loudness, used for the HUD disturbance meter. */
    this.pressure = 0;
    this.lastLoudness = 0;
    this.lastLabel = 'Silent';
    this.totalEmitted = 0;
    this.loudEmitted = 0;
    this._pool = [];
  }

  reset() {
    // Recycle rather than reallocate, so repeated restarts do not churn.
    for (const e of this.events) this._pool.push(e);
    this.events.length = 0;
    this.pressure = 0;
    this.lastLoudness = 0;
    this.lastLabel = 'Silent';
    this.totalEmitted = 0;
    this.loudEmitted = 0;
  }

  /**
   * Register a disturbance.
   * @returns {object|null} the event, or null when silent.
   */
  emit(x, y, loudness, source = 'action') {
    if (loudness <= 0) {
      this.lastLoudness = 0;
      this.lastLabel = 'Silent';
      return null;
    }
    if (this.events.length >= this.cfg.maxEvents) {
      // Drop the oldest rather than growing without bound.
      this._pool.push(this.events.shift());
    }
    const ev = this._pool.pop() ?? {};
    ev.x = x;
    ev.y = y;
    ev.loudness = loudness;
    ev.radius = loudness * this.cfg.baseRadius;
    ev.age = 0;
    ev.life = this.cfg.life;
    ev.source = source;
    ev.alive = true;
    this.events.push(ev);

    this.pressure = clamp01(this.pressure + loudness * 0.7);
    this.lastLoudness = loudness;
    this.lastLabel = noiseTierName(loudness);
    this.totalEmitted++;
    if (loudness >= NOISE.medium) this.loudEmitted++;
    return ev;
  }

  update(dt) {
    for (let i = this.events.length - 1; i >= 0; i--) {
      const e = this.events[i];
      e.age += dt;
      if (e.age >= e.life) {
        e.alive = false;
        this._pool.push(e);
        this.events.splice(i, 1);
      }
    }
    this.pressure = Math.max(0, this.pressure - dt * 0.42);
  }

  /**
   * How loudly is a listener at (x, y) hearing the reef right now?
   * Returns 0..1 — loudness attenuated by distance, strongest event wins.
   */
  loudnessAt(x, y) {
    let best = 0;
    let bestEvent = null;
    for (const e of this.events) {
      const dx = x - e.x;
      const dy = y - e.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > e.radius) continue;
      // Linear falloff with a fresh-event emphasis: a sound is loudest as
      // it passes, so an event that has already faded carries less weight.
      const spatial = 1 - d / e.radius;
      const temporal = 1 - clamp01(e.age / e.life) * 0.55;
      const v = e.loudness * spatial * temporal;
      if (v > best) {
        best = v;
        bestEvent = e;
      }
    }
    return { loudness: best, event: bestEvent };
  }

  /** Visual radius of an event's expanding ring. */
  ringRadius(e) {
    return e.radius * clamp01((e.age / e.life) * this.cfg.ringSpeed);
  }
}
