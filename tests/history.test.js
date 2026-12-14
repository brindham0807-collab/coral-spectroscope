/**
 * Undo / redo regression suite.
 *
 * Undo rewinds player adjustments and nothing else: lock charge, sentry
 * suspicion and the tide cycle are time-based and deliberately keep
 * running. These tests pin that boundary down, because quietly rewinding
 * the hazards would turn undo into a cheat.
 */

import { describe, it, expect } from 'vitest';
import { makeLevel, run } from './helpers.js';
import { History, snapshot, sameSnapshot } from '../src/world/History.js';
import { level1 } from '../src/levels/level1.js';
import { level2 } from '../src/levels/level2.js';

describe('History container', () => {
  const state = (n) => [{ id: 'a', x: n, y: 0, rotation: 0, presetIndex: 0 }];

  it('starts empty', () => {
    const h = new History();
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
    expect(h.undo(state(0))).toBeNull();
    expect(h.redo(state(0))).toBeNull();
  });

  it('records, undoes and redoes in order', () => {
    const h = new History();
    h.record(state(1));
    h.record(state(2));
    expect(h.depth).toBe(2);
    expect(h.undo(state(3))[0].x).toBe(2);
    expect(h.undo(state(2))[0].x).toBe(1);
    expect(h.canUndo).toBe(false);
    expect(h.redo(state(1))[0].x).toBe(2);
  });

  it('refuses to record a state identical to the top of the stack', () => {
    const h = new History();
    expect(h.record(state(1))).toBe(true);
    expect(h.record(state(1))).toBe(false);
    expect(h.depth).toBe(1);
  });

  it('a new change drops the redo branch', () => {
    const h = new History();
    h.record(state(1));
    h.undo(state(2));
    expect(h.canRedo).toBe(true);
    h.record(state(5));
    expect(h.canRedo).toBe(false);
  });

  it('honours its depth limit without losing the newest entries', () => {
    const h = new History(3);
    for (let i = 0; i < 10; i++) h.record(state(i));
    expect(h.depth).toBe(3);
    expect(h.undo(state(99))[0].x).toBe(9);
  });

  it('clear empties both stacks', () => {
    const h = new History();
    h.record(state(1));
    h.undo(state(2));
    h.clear();
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
  });

  it('sameSnapshot compares every adjustable field', () => {
    const a = [{ id: 'a', x: 1, y: 2, rotation: 0.5, presetIndex: 3 }];
    expect(sameSnapshot(a, structuredClone(a))).toBe(true);
    expect(sameSnapshot(a, [{ ...a[0], x: 1.5 }])).toBe(false);
    expect(sameSnapshot(a, [{ ...a[0], rotation: 0.6 }])).toBe(false);
    expect(sameSnapshot(a, [{ ...a[0], presetIndex: 4 }])).toBe(false);
    expect(sameSnapshot(a, null)).toBe(false);
    expect(sameSnapshot(a, [])).toBe(false);
  });
});

describe('undo inside a level', () => {
  it('a rotation can be undone and redone exactly', () => {
    const level = makeLevel(level1);
    level.suppressTutorial();
    const before = level.componentById('prism-1').rotation;

    level.select('prism-1');
    level.rotateSelected(3);
    const after = level.componentById('prism-1').rotation;
    expect(after).not.toBe(before);

    expect(level.undo()).toBe(true);
    expect(level.componentById('prism-1').rotation).toBeCloseTo(before, 10);

    expect(level.redo()).toBe(true);
    expect(level.componentById('prism-1').rotation).toBeCloseTo(after, 10);
  });

  it('a retune can be undone, restoring the pass-band mask too', () => {
    const level = makeLevel(level1);
    level.suppressTutorial();
    const f = level.componentById('filter-1');
    const beforeIndex = f.presetIndex;
    const beforeMask = f.passMask;

    level.select('filter-1');
    level.retuneSelected(1);
    expect(f.presetIndex).not.toBe(beforeIndex);

    level.undo();
    expect(f.presetIndex).toBe(beforeIndex);
    expect(f.passMask).toBe(beforeMask);
  });

  it('a whole drag is a single undo step', () => {
    const level = makeLevel(level1);
    level.suppressTutorial();
    const m = level.componentById('mirror-1');
    const x0 = m.x;

    level.beginAdjustment();
    for (let i = 0; i < 20; i++) level.moveComponent('mirror-1', x0 + i, m.y);
    level.commitMove('mirror-1', 20);
    expect(m.x).not.toBe(x0);

    level.undo();
    expect(m.x).toBeCloseTo(x0, 6);
    expect(level.canUndo).toBe(false);
  });

  it('undo re-traces, so the beam and the locks follow immediately', () => {
    const level = makeLevel(level1);
    level.suppressTutorial();
    level.select('prism-1');
    const segsBefore = level.segments.length;
    level.rotateSelected(8, true);
    level.undo();
    run(level, 0.1);
    expect(level.segments.length).toBeGreaterThan(0);
    expect(Math.abs(level.segments.length - segsBefore)).toBeLessThan(segsBefore);
  });

  it('nothing to undo on a fresh level, and redo is empty after one undo chain', () => {
    const level = makeLevel(level1);
    expect(level.canUndo).toBe(false);
    expect(level.canRedo).toBe(false);
    expect(level.undo()).toBe(false);
    expect(level.redo()).toBe(false);
  });

  it('reset clears the history', () => {
    const level = makeLevel(level1);
    level.select('prism-1');
    level.rotateSelected(1);
    expect(level.canUndo).toBe(true);
    level.reset();
    expect(level.canUndo).toBe(false);
    expect(level.canRedo).toBe(false);
  });

  it('undo is unavailable once the level is over', () => {
    const level = makeLevel(level1);
    level.suppressTutorial();
    level.select('prism-1');
    level.rotateSelected(1);
    level.phase = 'victory';
    expect(level.canUndo).toBe(false);
    expect(level.undo()).toBe(false);
  });

  it('undo makes a small sound — it is a real movement, not a free rewind', () => {
    const level = makeLevel(level2);
    level.suppressTutorial();
    level.select('prism-u');
    level.rotateSelected(1);
    const before = level.noise.events.length;
    level.undo();
    expect(level.noise.events.length).toBeGreaterThanOrEqual(before);
    expect(level.noise.lastLoudness).toBeGreaterThan(0);
  });

  it('undo does not rewind the tide cycle', () => {
    const level = makeLevel(level2);
    level.suppressTutorial();
    level.select('prism-u');
    level.rotateSelected(1);
    run(level, 5);
    const phases = level.barriers.map((b) => b.phase ?? b.elapsed);
    level.undo();
    const after = level.barriers.map((b) => b.phase ?? b.elapsed);
    expect(after).toEqual(phases);
  });

  it('undo does not rewind sentry awareness', () => {
    const level = makeLevel(level2);
    level.suppressTutorial();
    level.select('prism-u');
    level.rotateSelected(4, true);
    run(level, 2);
    const before = level.sentries.map((s) => s.suspicion);
    level.undo();
    expect(level.sentries.map((s) => s.suspicion)).toEqual(before);
  });

  it('the stack survives a long session without unbounded growth', () => {
    const level = makeLevel(level1);
    level.suppressTutorial();
    level.select('prism-1');
    for (let i = 0; i < 400; i++) level.rotateSelected(1);
    expect(level.history.depth).toBeLessThanOrEqual(60);
    expect(level.canUndo).toBe(true);
  });
});
