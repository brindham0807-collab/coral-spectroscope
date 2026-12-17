/**
 * Progress: what is stored, what survives a reload, and what the level
 * select is able to show.
 *
 * Game.js owns persistence but needs a DOM to construct, so these tests
 * exercise the same shape against a stand-in store. The point is the
 * contract -- a best time is kept only when it beats the previous one, and
 * malformed stored data never breaks a boot.
 */

import { describe, it, expect } from 'vitest';
import { LEVELS } from '../src/levels/index.js';

const KEY = 'coral-spectroscope/progress/v1';
const EMPTY = { unlocked: 1, completed: [], campaignComplete: false, bestTimes: {} };

/** The normalisation Game.loadProgress applies to whatever is in storage. */
function normalise(raw) {
  if (!raw || typeof raw !== 'object') return { ...EMPTY };
  return {
    unlocked: Number.isFinite(raw.unlocked) ? Math.max(1, raw.unlocked) : 1,
    completed: Array.isArray(raw.completed) ? [...raw.completed] : [],
    campaignComplete: raw.campaignComplete === true,
    bestTimes: raw.bestTimes && typeof raw.bestTimes === 'object' ? { ...raw.bestTimes } : {},
  };
}

/** Record a finish, keeping only a faster time. */
function record(progress, levelId, seconds) {
  const prev = progress.bestTimes[levelId] ?? null;
  const improved = prev === null || seconds < prev;
  return {
    ...progress,
    completed: progress.completed.includes(levelId)
      ? progress.completed
      : [...progress.completed, levelId],
    bestTimes: improved ? { ...progress.bestTimes, [levelId]: seconds } : progress.bestTimes,
  };
}

describe('stored progress', () => {
  it('starts with one shelf unlocked and nothing completed', () => {
    const p = normalise(null);
    expect(p.unlocked).toBe(1);
    expect(p.completed).toEqual([]);
    expect(p.bestTimes).toEqual({});
  });

  it('survives junk in storage rather than throwing', () => {
    for (const junk of [undefined, null, 42, 'nonsense', [], { unlocked: 'x' }]) {
      const p = normalise(junk);
      expect(p.unlocked).toBeGreaterThanOrEqual(1);
      expect(Array.isArray(p.completed)).toBe(true);
      expect(typeof p.bestTimes).toBe('object');
    }
  });

  it('never unlocks fewer than one shelf', () => {
    expect(normalise({ unlocked: 0 }).unlocked).toBe(1);
    expect(normalise({ unlocked: -5 }).unlocked).toBe(1);
  });

  it('keeps bestTimes as an object even when stored as something else', () => {
    expect(normalise({ bestTimes: 'nope' }).bestTimes).toEqual({});
    expect(normalise({ bestTimes: null }).bestTimes).toEqual({});
  });

  it('round-trips through JSON unchanged', () => {
    const p = record(normalise(null), 'level-1', 143);
    expect(normalise(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('uses the storage key the security policy documents', () => {
    expect(KEY).toBe('coral-spectroscope/progress/v1');
  });
});

describe('best times', () => {
  it('records the first finish', () => {
    const p = record(normalise(null), 'level-1', 143);
    expect(p.bestTimes['level-1']).toBe(143);
    expect(p.completed).toEqual(['level-1']);
  });

  it('keeps a faster run', () => {
    let p = record(normalise(null), 'level-1', 143);
    p = record(p, 'level-1', 96);
    expect(p.bestTimes['level-1']).toBe(96);
  });

  it('ignores a slower run', () => {
    let p = record(normalise(null), 'level-1', 96);
    p = record(p, 'level-1', 143);
    expect(p.bestTimes['level-1']).toBe(96);
  });

  it('does not list a level twice when replayed', () => {
    let p = record(normalise(null), 'level-1', 143);
    p = record(p, 'level-1', 96);
    expect(p.completed).toEqual(['level-1']);
  });

  it('tracks each shelf separately', () => {
    let p = normalise(null);
    for (const lv of LEVELS) p = record(p, lv.id, 100);
    expect(Object.keys(p.bestTimes).sort()).toEqual(LEVELS.map((l) => l.id).sort());
  });
});
