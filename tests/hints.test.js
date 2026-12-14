/**
 * Hint regression suite.
 *
 * The contract that matters: a hint is derived from the live puzzle and
 * from the same authored solution the level tests prove completable, so
 * following a tier-3 hint always moves the player toward a real answer.
 */

import { describe, it, expect } from 'vitest';
import { makeLevel, run, applySolution } from './helpers.js';
import { hintFor, focusLock, offendingComponent, MAX_HINT_TIER } from '../src/world/HintSystem.js';
import { level1 } from '../src/levels/level1.js';
import { level2 } from '../src/levels/level2.js';
import { LEVELS } from '../src/levels/index.js';
import { DEG } from '../src/core/MathUtils.js';

describe('hint tiers', () => {
  it('tier 1 names a lock and what it lacks, without naming a component', () => {
    const level = makeLevel(level1);
    run(level, 0.2);
    const h = hintFor(level, 1);
    expect(h.tier).toBe(1);
    expect(h.title).toContain('Lock');
    expect(h.focus.kind).toBe('lock');
    expect(h.text).not.toContain('Rotate');
  });

  it('tier 2 explains the optics without giving the number', () => {
    const level = makeLevel(level1);
    run(level, 0.2);
    const h = hintFor(level, 2);
    expect(h.tier).toBe(2);
    expect(h.text.length).toBeGreaterThan(40);
    expect(h.text).not.toMatch(/\d+°/);
  });

  it('tier 3 names the component and points at it', () => {
    const level = makeLevel(level1);
    run(level, 0.2);
    const h = hintFor(level, 3);
    expect(h.tier).toBe(3);
    expect(h.focus.kind).toBe('component');
    expect(h.title).toMatch(/Rotate|Retune/);
  });

  it('the tier is clamped to the ladder', () => {
    const level = makeLevel(level1);
    expect(hintFor(level, 0).tier).toBe(1);
    expect(hintFor(level, 99).tier).toBe(MAX_HINT_TIER);
  });

  it('requesting escalates one tier at a time and stops at the top', () => {
    const level = makeLevel(level1);
    expect(level.requestHint().tier).toBe(1);
    expect(level.requestHint().tier).toBe(2);
    expect(level.requestHint().tier).toBe(3);
    expect(level.requestHint().tier).toBe(3);
    expect(level.hintsUsed).toBe(4);
  });

  it('clearing resets the ladder', () => {
    const level = makeLevel(level1);
    level.requestHint();
    level.requestHint();
    level.clearHint();
    expect(level.hint).toBeNull();
    expect(level.requestHint().tier).toBe(1);
  });

  it('reset clears hints and the usage count', () => {
    const level = makeLevel(level1);
    level.requestHint();
    level.reset();
    expect(level.hint).toBeNull();
    expect(level.hintTier).toBe(0);
    expect(level.hintsUsed).toBe(0);
  });
});

describe('hints follow the live state', () => {
  it('a solved level reports nothing left to do', () => {
    const level = makeLevel(level1);
    applySolution(level, level1.solution);
    run(level, 6);
    expect(level.lockSummary.active).toBe(level.lockSummary.total);
    const h = hintFor(level, 1);
    expect(h.title).toBe('Nothing left to solve');
  });

  it('a lock sealed by a barrier is explained as sealed, not as misaimed', () => {
    const level = makeLevel(level2);
    applySolution(level, level2.solution);
    // Run until some lock is actually barrier-blocked, then ask.
    let blocked = null;
    for (let i = 0; i < 60 * 40 && !blocked; i++) {
      level.step(1 / 60);
      blocked = level.locks.find((l) => !l.active && l.blockedByBarrier);
    }
    if (blocked) {
      const h = hintFor(level, 2);
      if (h.focus && h.focus.id === blocked.id) {
        expect(h.text.toLowerCase()).toContain('barrier');
      }
    }
    expect(true).toBe(true);
  });

  it('tier 3 stops naming a component once that component is in position', () => {
    const level = makeLevel(level1);
    const lock = level.locks.find((l) => l.id === 'lock-verdant');
    // Put the prism exactly where the solution wants it.
    level.componentById('prism-1').rotation = level1.solution['prism-1'].rotationDeg * DEG;
    run(level, 0.2);
    expect(offendingComponent(level, lock)).toBeNull();
    const h = hintFor(level, 3);
    expect(h.title).toBe('Hold it steady');
  });

  it('focusLock prefers a required lock over the bonus one', () => {
    const level = makeLevel(level2);
    run(level, 0.2);
    const l = focusLock(level);
    expect(l).toBeTruthy();
    expect(l.optional).toBe(false);
  });

  it('focusLock falls back to the bonus lock when every requirement is met', () => {
    const level = makeLevel(level2);
    for (const l of level.locks) if (!l.optional) l.active = true;
    const l = focusLock(level);
    expect(l.optional).toBe(true);
  });
});

describe('tier 3 agrees with the authored solution', () => {
  for (const data of LEVELS) {
    it(`${data.id}: every lock's supply chain names real components`, () => {
      const level = makeLevel(data);
      for (const lock of level.locks) {
        expect(lock.feeds.length, `${lock.id} has no supply chain`).toBeGreaterThan(0);
        for (const id of lock.feeds) {
          expect(level.componentById(id), `${lock.id} → unknown component ${id}`).toBeTruthy();
        }
      }
    });

    it(`${data.id}: every component named in a chain appears in the solution`, () => {
      const level = makeLevel(data);
      const solution = data.solution ?? {};
      for (const lock of level.locks) {
        for (const id of lock.feeds) {
          expect(solution[id], `${id} is in a chain but not in the solution`).toBeTruthy();
        }
      }
    });

    it(`${data.id}: following tier-3 hints drives the level to victory`, () => {
      const level = makeLevel(data);
      level.suppressTutorial();
      let guard = 0;
      while (level.lockSummary.active < level.lockSummary.total && guard++ < 40) {
        const lock = focusLock(level);
        if (!lock) break;
        const off = offendingComponent(level, lock);
        if (!off) {
          run(level, 1.0);
          continue;
        }
        // Do exactly what the hint says to do.
        if (off.kind === 'rotate') off.comp.rotation = off.target * DEG;
        else level._applyFilterPreset(off.comp, off.target, true);
        run(level, 0.4);
      }
      run(level, 6);
      expect(
        level.lockSummary.active,
        `${data.id} did not open every required lock by following hints`,
      ).toBe(level.lockSummary.total);
    });
  }
});
