/**
 * Shared harness for the regression suite.
 *
 * Levels are driven head-less at a fixed step, exactly as the real loop
 * drives them, so a test result and a play session agree.
 */

import { LevelState } from '../src/world/LevelState.js';
import { DEG } from '../src/core/MathUtils.js';
import { FILTER_PRESETS } from '../src/optics/Components.js';

export const FIXED_DT = 1 / 60;

/** Build a level with no audio / FX hooks attached. */
export function makeLevel(data) {
  return new LevelState(data, {});
}

/** Apply an authored solution map to a level's components. */
export function applySolution(level, solution) {
  for (const [id, cfg] of Object.entries(solution)) {
    const c = level.componentById(id);
    if (!c) throw new Error(`applySolution: no component "${id}" in ${level.data.id}`);
    if (cfg.rotationDeg !== undefined) c.rotation = (cfg.rotationDeg * DEG) % (Math.PI * 2);
    if (cfg.presetIndex !== undefined) {
      c.presetIndex = cfg.presetIndex;
      c.passMask = FILTER_PRESETS[cfg.presetIndex].ids.reduce((m, id2) => {
        const idx = ['violet', 'blue', 'cyan', 'green', 'yellow', 'orange', 'red'].indexOf(id2);
        return m | (1 << idx);
      }, 0);
      c.presetLabel = FILTER_PRESETS[cfg.presetIndex].label;
    }
    if (cfg.x !== undefined) c.x = cfg.x;
    if (cfg.y !== undefined) c.y = cfg.y;
  }
}

/** Run the simulation for `seconds` of game time. */
export function run(level, seconds, onStep) {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps; i++) {
    level.step(FIXED_DT);
    if (onStep) onStep(level, i);
  }
  return level;
}

/** Run until a predicate passes or the time budget is spent. */
export function runUntil(level, seconds, predicate) {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps; i++) {
    if (predicate(level)) return { ok: true, elapsed: i * FIXED_DT };
    level.step(FIXED_DT);
  }
  return { ok: predicate(level), elapsed: seconds };
}

export const lockById = (level, id) => level.locks.find((l) => l.id === id);

/** A compact diagnostic string for failure messages. */
export function lockReport(level) {
  return level.locks
    .map(
      (l) =>
        `${l.id}[${l.active ? 'OPEN' : l.state}] prog=${l.progress.toFixed(2)} reason="${l.reason}"`,
    )
    .join('\n  ');
}

/** Minimal stand-alone world for direct propagator tests. */
export function bareWorld(partial = {}) {
  return {
    components: [],
    locks: [],
    barriers: [],
    occluders: [],
    sources: [],
    bounds: { x: 0, y: 0, w: 2000, h: 1200 },
    ...partial,
  };
}
