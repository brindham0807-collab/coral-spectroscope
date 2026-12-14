/**
 * LockValidator — elemental absorption lock state and signature checking.
 *
 * A lock holds a required spectral signature. When the beams reaching it
 * satisfy that signature it charges; once charged it latches open. The
 * validator also produces the plain-language reason a lock is *not*
 * activating, which is the difference between a fair puzzle and a
 * guessing game.
 */

import { clamp01 } from '../core/MathUtils.js';
import {
  MASK_NONE,
  maskOf,
  describeMask,
  missingFrom,
  extraOver,
  hasAll,
  hasAny,
  maskToBands,
} from './Spectrum.js';

/** Lock lifecycle states. */
export const LockState = Object.freeze({
  DORMANT: 'dormant',     // receiving nothing
  PARTIAL: 'partial',     // receiving light, signature incomplete
  REJECTED: 'rejected',   // receiving a wavelength it refuses
  CHARGING: 'charging',   // signature satisfied, filling
  ACTIVE: 'active',       // latched open
});

/** Visual identity per element — distinct shape AND distinct colour, so
 *  the locks never depend on colour alone to be told apart. */
export const ELEMENTS = Object.freeze({
  azure:   { label: 'Azure',   glyph: '◈', sides: 6, accent: '#45e6ff', motif: 'hexagonal' },
  verdant: { label: 'Verdant', glyph: '❖', sides: 3, accent: '#4ce36e', motif: 'triangular' },
  solar:   { label: 'Solar',   glyph: '✸', sides: 8, accent: '#ffe34d', motif: 'octagonal' },
  violet:  { label: 'Violet',  glyph: '✦', sides: 5, accent: '#9b6cff', motif: 'pentagonal' },
  ember:   { label: 'Ember',   glyph: '▲', sides: 4, accent: '#ff7a4d', motif: 'diamond' },
  tidal:   { label: 'Tidal',   glyph: '≈', sides: 7, accent: '#37d6bb', motif: 'heptagonal' },
});

export function createLock(spec, index) {
  const element = ELEMENTS[spec.element];
  if (!element) throw new Error(`LockValidator: unknown element "${spec.element}"`);
  return {
    id: spec.id ?? `lock-${index}`,
    element: spec.element,
    elementDef: element,
    name: spec.name ?? `${element.label} Lock`,
    x: spec.x,
    y: spec.y,
    radius: spec.radius ?? 28,
    requiredMask: maskOf(...spec.required),
    forbiddenMask: spec.forbidden ? maskOf(...spec.forbidden) : MASK_NONE,
    rejectExtra: spec.rejectExtra === true,
    holdTime: spec.holdTime ?? 1.4,
    minIntensity: spec.minIntensity ?? 0.16,
    optional: spec.optional === true,
    note: spec.note ?? '',
    /** Ordered supply chain, used by the hint system to name components. */
    feeds: spec.feeds ?? [],

    // runtime
    receivedMask: MASK_NONE,
    receivedIntensity: 0,
    progress: 0,
    active: false,
    state: LockState.DORMANT,
    reason: 'No light reaching the aperture.',
    blockedByBarrier: false,
    justActivated: false,
    activationFlash: 0,
    rejectFlash: 0,
    pulse: 0,
  };
}

export function resetLock(lock) {
  lock.receivedMask = MASK_NONE;
  lock.receivedIntensity = 0;
  lock.progress = 0;
  lock.active = false;
  lock.state = LockState.DORMANT;
  lock.reason = 'No light reaching the aperture.';
  lock.blockedByBarrier = false;
  lock.justActivated = false;
  lock.activationFlash = 0;
  lock.rejectFlash = 0;
  lock.pulse = 0;
}

/**
 * Does a received mask satisfy a lock's signature?
 * Pure, and exported for direct unit testing.
 */
export function signatureSatisfied(lock, receivedMask) {
  if (!hasAll(receivedMask, lock.requiredMask)) return false;
  if (hasAny(receivedMask, lock.forbiddenMask)) return false;
  if (lock.rejectExtra && extraOver(receivedMask, lock.requiredMask) !== MASK_NONE) return false;
  return true;
}

/**
 * Why is this lock not opening? Returns a short player-facing sentence.
 */
export function explainLock(lock, receivedMask, receipt) {
  if (lock.active) return 'Signature matched — lock is open.';

  const missing = missingFrom(receivedMask, lock.requiredMask);
  const forbidden = receivedMask & lock.forbiddenMask;
  const extra = lock.rejectExtra ? extraOver(receivedMask, lock.requiredMask) : MASK_NONE;

  if (forbidden !== MASK_NONE) {
    return `Rejecting ${describeMask(forbidden)} — this element will not absorb it.`;
  }
  if (extra !== MASK_NONE) {
    return `Signature must be exact. Remove ${describeMask(extra)}.`;
  }
  if (receivedMask === MASK_NONE) {
    if (lock.blockedByBarrier) return 'Optical route sealed by a calcifying barrier.';
    if (receipt && receipt.contributions.some((c) => c.tooFaint)) {
      return 'Light arrives but is too faint. Reduce splitting or shorten the route.';
    }
    return 'No light reaching the aperture.';
  }
  if (missing !== MASK_NONE) {
    return `Needs ${describeMask(missing)}. Currently absorbing ${describeMask(receivedMask)}.`;
  }
  return 'Holding signature…';
}

/**
 * Advance every lock by `dt` seconds against this step's trace receipts.
 * Returns the list of locks that latched open on this step, so the
 * caller can fire audio and effects.
 */
export function updateLocks(locks, receipts, dt) {
  const opened = [];

  for (const lock of locks) {
    lock.justActivated = false;
    const receipt = receipts.get(lock.id);
    const received = receipt ? receipt.mask : MASK_NONE;
    lock.receivedMask = received;
    lock.receivedIntensity = receipt ? receipt.intensity : 0;
    lock.blockedByBarrier = receipt ? receipt.blockedByBarrier : false;

    if (lock.active) {
      lock.state = LockState.ACTIVE;
      lock.progress = 1;
      lock.reason = 'Signature matched — lock is open.';
      lock.activationFlash = Math.max(0, lock.activationFlash - dt * 1.4);
      continue;
    }

    const ok = signatureSatisfied(lock, received);

    if (ok) {
      lock.state = LockState.CHARGING;
      lock.progress = clamp01(lock.progress + dt / Math.max(0.05, lock.holdTime));
      lock.reason = `Absorbing ${describeMask(received)} — stabilising.`;
      if (lock.progress >= 1) {
        lock.active = true;
        lock.justActivated = true;
        lock.state = LockState.ACTIVE;
        lock.activationFlash = 1;
        lock.reason = 'Signature matched — lock is open.';
        opened.push(lock);
      }
    } else {
      // Charge bleeds away when the signature breaks — a barrier closing
      // mid-charge costs progress but never resets the puzzle.
      lock.progress = clamp01(lock.progress - dt * 0.55);
      const forbidden = received & lock.forbiddenMask;
      const extra = lock.rejectExtra ? extraOver(received, lock.requiredMask) : MASK_NONE;
      if (forbidden !== MASK_NONE || extra !== MASK_NONE) {
        lock.state = LockState.REJECTED;
        lock.rejectFlash = Math.min(1, lock.rejectFlash + dt * 3);
      } else if (received !== MASK_NONE) {
        lock.state = LockState.PARTIAL;
      } else {
        lock.state = LockState.DORMANT;
      }
      lock.reason = explainLock(lock, received, receipt);
    }

    lock.rejectFlash = Math.max(0, lock.rejectFlash - dt * 1.2);
  }

  return opened;
}

/** Required locks only — optional ones are bonus objectives. */
export const requiredLocks = (locks) => locks.filter((l) => !l.optional);

export const allRequiredActive = (locks) =>
  requiredLocks(locks).every((l) => l.active);

export const activeCount = (locks) => locks.filter((l) => l.active).length;

/** Band-by-band status for the HUD roster. */
export function lockBandReport(lock) {
  const required = new Set(maskToBands(lock.requiredMask).map((b) => b.id));
  const received = new Set(maskToBands(lock.receivedMask).map((b) => b.id));
  const forbidden = new Set(maskToBands(lock.forbiddenMask).map((b) => b.id));
  return { required, received, forbidden };
}
