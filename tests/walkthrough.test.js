/**
 * Walkthrough verification.
 *
 * The player guide publishes an exact keystroke sequence for each level.
 * These tests drive the real simulation with *those* keystrokes — selects,
 * rotation steps, filter presses — starting from a clean level, and assert
 * the level actually reaches victory. Nothing here applies the authored
 * `solution` object: if the guide's numbers drift from the game, this
 * fails.
 *
 * Every figure quoted in the guide's reference tables is also asserted
 * here, so the prose cannot go stale without a red test.
 */

import { describe, it, expect } from 'vitest';
import { level1, level2 } from '../src/levels/index.js';
import { LevelState, Phase } from '../src/world/LevelState.js';
import { createBarrier, coverageFor, phaseAt } from '../src/world/TideSystem.js';
import { NOISE, rotationDegrees } from '../src/optics/Components.js';
import { FIXED_DT } from './helpers.js';

/** The published Level 1 walkthrough, as literal player actions. */
export const WALKTHROUGH_1 = [
  { select: 'prism-1', rotate: -7 }, // 35° → 0°
  { select: 'lens-1', rotate: -10 }, // 320° → 270°
  { select: 'mirror-1', rotate: -5 }, // 70° → 45°
  { select: 'filter-1', retune: 4 }, // Green → Blue + Cyan
];

/** The published Level 2 walkthrough. */
export const WALKTHROUGH_2 = [
  { select: 'prism-u', rotate: -5 }, // 25° → 0°
  { select: 'lens-a', rotate: -10 }, // 40° → 350°
  { select: 'lens-b', rotate: 9 }, // 325° → 10°
  { select: 'lens-c', rotate: -7 }, // 30° → 355°
  { select: 'prism-d', rotate: 4 }, // 340° → 0°
  { select: 'lens-d', rotate: -8 }, // 35° → 355°
  { select: 'lens-e', rotate: -10 }, // 60° → 10°
  { select: 'filter-e', retune: -1 }, // Cold half → Orange + Red
];

function wait(level, seconds) {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps; i++) {
    if (level.phase !== Phase.PLAYING) return;
    level.step(FIXED_DT);
  }
}

/** Perform one walkthrough entry exactly as a player's hands would. */
function perform(level, entry, gap = 0) {
  if (entry.select) level.select(entry.select);
  if (entry.rotate) {
    for (let i = 0; i < Math.abs(entry.rotate); i++) {
      level.rotateSelected(Math.sign(entry.rotate), !!entry.coarse);
      if (gap) wait(level, gap);
    }
  }
  if (entry.retune) {
    for (let i = 0; i < Math.abs(entry.retune); i++) {
      level.retuneSelected(Math.sign(entry.retune));
      if (gap) wait(level, gap);
    }
  }
}

function playThrough(data, script, { gap = 0, settle = 45 } = {}) {
  const level = new LevelState(data, {});
  level.suppressTutorial();
  for (const entry of script) {
    perform(level, entry, gap);
    if (level.phase !== Phase.PLAYING) break;
  }
  wait(level, settle);
  return level;
}

describe('published Level 1 walkthrough', () => {
  it('reaches victory from a clean start using only the listed keystrokes', () => {
    const level = playThrough(level1, WALKTHROUGH_1);
    expect(level.phase, `locks:\n${level.locks.map((l) => `${l.id}=${l.reason}`).join('\n')}`).toBe(
      Phase.VICTORY,
    );
    expect(level.locks.every((l) => l.active)).toBe(true);
  });

  it('leaves every instrument on the orientation the guide prints', () => {
    const level = playThrough(level1, WALKTHROUGH_1);
    expect(rotationDegrees(level.componentById('prism-1'))).toBe(0);
    expect(rotationDegrees(level.componentById('lens-1'))).toBe(270);
    expect(rotationDegrees(level.componentById('mirror-1'))).toBe(45);
    expect(level.componentById('filter-1').presetIndex).toBe(7); // Blue + Cyan
  });

  it('costs the 26 adjustments the guide quotes, and makes no loud sound', () => {
    const level = playThrough(level1, WALKTHROUGH_1);
    expect(level.adjustments).toBe(26);
    expect(level.loudActions).toBe(0);
  });
});

describe('published Level 2 walkthrough', () => {
  it('opens all four main locks and the bonus lock', () => {
    const level = playThrough(level2, WALKTHROUGH_2);
    expect(level.phase, `locks:\n${level.locks.map((l) => `${l.id}=${l.reason}`).join('\n')}`).toBe(
      Phase.VICTORY,
    );
    const s = level.lockSummary;
    expect(s.active).toBe(s.total); // 4/4 main
    expect(s.bonusActive).toBe(s.bonusTotal); // 1/1 bonus
    expect(s.perfect).toBe(true);
  });

  it('leaves every instrument on the orientation the guide prints', () => {
    const level = playThrough(level2, WALKTHROUGH_2);
    expect(rotationDegrees(level.componentById('prism-u'))).toBe(0);
    expect(rotationDegrees(level.componentById('lens-a'))).toBe(350);
    expect(rotationDegrees(level.componentById('lens-b'))).toBe(10);
    expect(rotationDegrees(level.componentById('lens-c'))).toBe(355);
    expect(rotationDegrees(level.componentById('prism-d'))).toBe(0);
    expect(rotationDegrees(level.componentById('lens-d'))).toBe(355);
    expect(rotationDegrees(level.componentById('lens-e'))).toBe(10);
    expect(level.componentById('filter-e').presetIndex).toBe(10); // Orange + Red
  });

  it('never wakes a sentry, even played at human speed', () => {
    const level = playThrough(level2, WALKTHROUGH_2, { gap: 0.35 });
    expect(level.phase).toBe(Phase.VICTORY);
    expect(level.loudActions).toBe(0);
    for (const s of level.sentries) expect(s.peakSuspicion).toBe(0);
  });

  it('still finishes when the player dawdles and the upper gate seals', () => {
    // The guide tells a stuck player they can simply wait the gate out.
    const level = new LevelState(level2, {});
    level.suppressTutorial();
    for (const entry of WALKTHROUGH_2.filter((e) => e.select !== 'lens-a')) perform(level, entry);
    wait(level, 14); // long enough for the Upper Gate to seal
    perform(level, { select: 'lens-a', rotate: -10 });
    wait(level, 45);
    expect(level.phase).toBe(Phase.VICTORY);
  });

  it('also finishes via the bypass mirror while the gate is shut', () => {
    // The guide's alternative: aim Node A level and fold it round the mirror.
    const level = new LevelState(level2, {});
    level.suppressTutorial();
    for (const entry of WALKTHROUGH_2.filter((e) => e.select !== 'lens-a')) perform(level, entry);
    wait(level, 14);
    perform(level, { select: 'lens-a', rotate: -8 }); // 40° → 0°
    perform(level, { select: 'mirror-a', rotate: 9 }); // 180° → 225°
    wait(level, 45);
    expect(level.phase).toBe(Phase.VICTORY);
  });
});

describe('figures the guide quotes', () => {
  it('noise carries the distances the guide and tutorial both state', () => {
    const base = level2.noise.baseRadius;
    expect(base).toBe(430);
    expect(Math.round(NOISE.low * base)).toBe(95);
    expect(Math.round(NOISE.medium * base)).toBe(224);
    expect(Math.round(NOISE.high * base)).toBe(335);
  });

  it('a fine adjustment cannot reach the walkway anywhere in Level 2', () => {
    // The guide tells players fine turns are always safe here. That is only
    // true while every instrument sits further from the patrol routes than
    // a low-noise event carries.
    const segments = [];
    for (const s of level2.sentries) {
      for (let i = 0; i < s.route.length - 1; i++) segments.push([s.route[i], s.route[i + 1]]);
    }
    const distToRoutes = (x, y) => {
      let best = Infinity;
      for (const [a, b] of segments) {
        const vx = b.x - a.x;
        const vy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / (vx * vx + vy * vy)));
        best = Math.min(best, Math.hypot(x - (a.x + vx * t), y - (a.y + vy * t)));
      }
      return best;
    };
    const reach = NOISE.low * level2.noise.baseRadius;
    for (const c of level2.components) {
      expect(distToRoutes(c.x, c.y), `${c.id} is within fine-adjustment earshot`).toBeGreaterThan(
        reach,
      );
    }
  });

  it('each gate warns for longer than the guide promises before light stops', () => {
    // The guide says every gate gives at least 2.7 s of warning.
    for (const spec of level2.barriers) {
      const b = createBarrier(spec, 0);
      let cross = b.timings.closing;
      for (let s = 0; s <= b.timings.closing; s += 0.005) {
        if (coverageFor('closing', s, b.timings.closing) >= b.timings.occlusionThreshold) {
          cross = s;
          break;
        }
      }
      expect(b.timings.warning + cross).toBeGreaterThan(2.7);
    }
  });

  it('the tide periods are the ones the guide tabulates', () => {
    const periods = Object.fromEntries(
      level2.barriers.map((s) => [s.id, Number(createBarrier(s, 0).period.toFixed(1))]),
    );
    expect(periods).toEqual({ 'tide-upper': 19.3, 'tide-lower': 18.9, 'tide-ember': 19.1 });
  });

  it('a coarse turn is three fine steps, as the controls table says', () => {
    const level = new LevelState(level2, {});
    level.suppressTutorial();
    level.select('prism-u');
    const before = rotationDegrees(level.componentById('prism-u'));
    level.rotateSelected(1, true);
    const after = rotationDegrees(level.componentById('prism-u'));
    expect((after - before + 360) % 360).toBe(15);
  });

  it('sustained coarse adjustment beside the walkway does get you caught', () => {
    // The survival guide claims this is what capture looks like. Prove it.
    const level = new LevelState(level2, {});
    level.suppressTutorial();
    level.select('lens-c');
    for (let i = 0; i < 60 * 30 && level.phase === Phase.PLAYING; i++) {
      if (i % 6 === 0) level.rotateSelected(1, true);
      level.step(FIXED_DT);
    }
    expect(level.phase).toBe(Phase.DEFEAT);
    expect(level.defeatReason).toBe('detected');
  });

  it('the tide cycle is reproducible, so the quoted timings are learnable', () => {
    for (const spec of level2.barriers) {
      const b = createBarrier(spec, 0);
      for (let i = 0; i < 120; i++) {
        const t = i * 0.37;
        expect(phaseAt(b, t).state).toBe(phaseAt(b, t + b.period).state);
      }
    }
  });
});
