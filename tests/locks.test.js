/**
 * Elemental absorption locks — signature validation, charging, latching
 * and the explanations the player is shown.
 */

import { describe, it, expect } from 'vitest';
import {
  createLock,
  resetLock,
  updateLocks,
  signatureSatisfied,
  explainLock,
  allRequiredActive,
  requiredLocks,
  activeCount,
  lockBandReport,
  LockState,
  ELEMENTS,
} from '../src/optics/LockValidator.js';
import { maskOf, MASK_NONE, MASK_WHITE } from '../src/optics/Spectrum.js';

const DT = 1 / 60;

function makeLock(overrides = {}) {
  return createLock(
    {
      element: 'azure',
      x: 0,
      y: 0,
      required: ['blue', 'cyan'],
      holdTime: 0.5,
      ...overrides,
    },
    0,
  );
}

function receiptsFor(lock, mask, extra = {}) {
  return new Map([
    [
      lock.id,
      { mask, intensity: 1, beams: 1, blockedByBarrier: false, contributions: [], ...extra },
    ],
  ]);
}

/** Drive a lock for `seconds` against a constant received mask. */
function feed(lock, mask, seconds, extra = {}) {
  const steps = Math.round(seconds / DT);
  const opened = [];
  for (let i = 0; i < steps; i++) {
    opened.push(...updateLocks([lock], receiptsFor(lock, mask, extra), DT));
  }
  return opened;
}

describe('signature validation', () => {
  it('needs every required band', () => {
    const lock = makeLock();
    expect(signatureSatisfied(lock, maskOf('blue'))).toBe(false);
    expect(signatureSatisfied(lock, maskOf('cyan'))).toBe(false);
    expect(signatureSatisfied(lock, maskOf('blue', 'cyan'))).toBe(true);
  });

  it('tolerates extra bands by default', () => {
    const lock = makeLock();
    expect(signatureSatisfied(lock, maskOf('blue', 'cyan', 'red'))).toBe(true);
    expect(signatureSatisfied(lock, MASK_WHITE)).toBe(true);
  });

  it('rejects extras when the lock demands an exact signature', () => {
    const lock = makeLock({ rejectExtra: true });
    expect(signatureSatisfied(lock, maskOf('blue', 'cyan'))).toBe(true);
    expect(signatureSatisfied(lock, maskOf('blue', 'cyan', 'red'))).toBe(false);
  });

  it('refuses a forbidden band outright', () => {
    const lock = makeLock({ forbidden: ['red'] });
    expect(signatureSatisfied(lock, maskOf('blue', 'cyan'))).toBe(true);
    expect(signatureSatisfied(lock, maskOf('blue', 'cyan', 'red'))).toBe(false);
  });

  it('every element has a distinct glyph and silhouette, not just a colour', () => {
    const glyphs = Object.values(ELEMENTS).map((e) => e.glyph);
    const sides = Object.values(ELEMENTS).map((e) => e.sides);
    expect(new Set(glyphs).size).toBe(glyphs.length);
    expect(new Set(sides).size).toBe(sides.length);
  });

  it('rejects an unknown element at construction', () => {
    expect(() => createLock({ element: 'plaid', x: 0, y: 0, required: ['red'] }, 0)).toThrow();
  });
});

describe('charging and latching', () => {
  it('charges while satisfied and latches when full', () => {
    const lock = makeLock({ holdTime: 0.5 });
    const opened = feed(lock, maskOf('blue', 'cyan'), 0.6);
    expect(lock.active).toBe(true);
    expect(lock.progress).toBe(1);
    expect(lock.state).toBe(LockState.ACTIVE);
    expect(opened.length).toBe(1);
  });

  it('does not open before the hold time elapses', () => {
    const lock = makeLock({ holdTime: 2 });
    feed(lock, maskOf('blue', 'cyan'), 0.5);
    expect(lock.active).toBe(false);
    expect(lock.progress).toBeGreaterThan(0.2);
    expect(lock.progress).toBeLessThan(0.35);
    expect(lock.state).toBe(LockState.CHARGING);
  });

  it('bleeds charge away when the signature breaks, without resetting', () => {
    const lock = makeLock({ holdTime: 2 });
    feed(lock, maskOf('blue', 'cyan'), 1.0);
    const peak = lock.progress;
    expect(peak).toBeGreaterThan(0.4);
    feed(lock, maskOf('blue'), 0.3);
    expect(lock.progress).toBeLessThan(peak);
    expect(lock.progress).toBeGreaterThan(0);
    expect(lock.state).toBe(LockState.PARTIAL);
  });

  it('stays open once latched, even if the beam is cut', () => {
    const lock = makeLock({ holdTime: 0.3 });
    feed(lock, maskOf('blue', 'cyan'), 0.4);
    expect(lock.active).toBe(true);
    feed(lock, MASK_NONE, 2);
    expect(lock.active).toBe(true);
    expect(lock.progress).toBe(1);
  });

  it('reports activation exactly once', () => {
    const lock = makeLock({ holdTime: 0.2 });
    const first = feed(lock, maskOf('blue', 'cyan'), 0.3);
    const second = feed(lock, maskOf('blue', 'cyan'), 1);
    expect(first.length).toBe(1);
    expect(second.length).toBe(0);
  });

  it('a lock receiving the wrong band enters the rejected state', () => {
    const lock = makeLock({ forbidden: ['red'] });
    feed(lock, maskOf('blue', 'cyan', 'red'), 0.3);
    expect(lock.state).toBe(LockState.REJECTED);
    expect(lock.active).toBe(false);
  });
});

describe('player-facing explanations', () => {
  it('names the missing wavelengths', () => {
    const lock = makeLock();
    const reason = explainLock(lock, maskOf('blue'), null);
    expect(reason).toContain('Cyan');
    expect(reason).toContain('Blue');
  });

  it('says when nothing is arriving', () => {
    const lock = makeLock();
    expect(explainLock(lock, MASK_NONE, null)).toMatch(/No light/i);
  });

  it('says when a barrier is responsible', () => {
    const lock = makeLock();
    lock.blockedByBarrier = true;
    expect(explainLock(lock, MASK_NONE, null)).toMatch(/barrier/i);
  });

  it('says when the light is simply too faint', () => {
    const lock = makeLock();
    const receipt = { contributions: [{ mask: maskOf('blue'), intensity: 0.05, tooFaint: true }] };
    expect(explainLock(lock, MASK_NONE, receipt)).toMatch(/faint/i);
  });

  it('names the offending band when one is refused', () => {
    const lock = makeLock({ forbidden: ['red'] });
    expect(explainLock(lock, maskOf('blue', 'cyan', 'red'), null)).toContain('Red');
  });

  it('asks for an exact signature when extras are refused', () => {
    const lock = makeLock({ rejectExtra: true });
    const reason = explainLock(lock, maskOf('blue', 'cyan', 'red'), null);
    expect(reason).toMatch(/exact/i);
    expect(reason).toContain('Red');
  });

  it('every state carries a non-empty reason the player can read', () => {
    const lock = makeLock({ holdTime: 1, forbidden: ['red'] });
    for (const mask of [
      MASK_NONE,
      maskOf('blue'),
      maskOf('blue', 'cyan', 'red'),
      maskOf('blue', 'cyan'),
    ]) {
      updateLocks([lock], receiptsFor(lock, mask), DT);
      expect(lock.reason.length, `state ${lock.state}`).toBeGreaterThan(5);
    }
  });
});

describe('roster helpers', () => {
  it('separates required from optional locks', () => {
    const locks = [makeLock({ id: 'a' }), makeLock({ id: 'b', optional: true })];
    expect(requiredLocks(locks).length).toBe(1);
    expect(allRequiredActive(locks)).toBe(false);
    feed(locks[0], maskOf('blue', 'cyan'), 0.6);
    expect(allRequiredActive(locks)).toBe(true);
    expect(activeCount(locks)).toBe(1);
  });

  it('reports bands per category for the HUD', () => {
    const lock = makeLock({ forbidden: ['red'] });
    lock.receivedMask = maskOf('blue');
    const r = lockBandReport(lock);
    expect([...r.required].sort()).toEqual(['blue', 'cyan']);
    expect([...r.received]).toEqual(['blue']);
    expect([...r.forbidden]).toEqual(['red']);
  });

  it('reset clears every runtime field', () => {
    const lock = makeLock({ holdTime: 0.2 });
    feed(lock, maskOf('blue', 'cyan'), 0.4);
    expect(lock.active).toBe(true);
    resetLock(lock);
    expect(lock.active).toBe(false);
    expect(lock.progress).toBe(0);
    expect(lock.receivedMask).toBe(MASK_NONE);
    expect(lock.state).toBe(LockState.DORMANT);
    expect(lock.activationFlash).toBe(0);
  });
});
