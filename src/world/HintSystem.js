/**
 * HintSystem — graduated help that reads the live puzzle, not a script.
 *
 * Three tiers, escalating only when the player asks again:
 *   1 Direction — which lock is unhappy, and what it lacks.
 *   2 Reasoning — why that band is not arriving, in optical terms.
 *   3 Guided    — the exact component and the adjustment it needs.
 *
 * Tier 3 is derived by diffing the live component against the level's
 * authored `solution`, the same table the regression suite drives to prove
 * each level completable. A hint therefore cannot contradict the
 * simulation: if the suite is green, the hint is reachable.
 */

import { describeMask, missingFrom, MASK_NONE } from '../optics/Spectrum.js';
import { normAngle, DEG } from '../core/MathUtils.js';
import { FILTER_PRESETS } from '../optics/Components.js';

export const MAX_HINT_TIER = 3;

/** Smallest signed angle between two headings, in degrees. */
function angleGapDeg(a, b) {
  let d = normAngle(a - b);
  if (d > Math.PI) d -= Math.PI * 2;
  return (d * 180) / Math.PI;
}

/** The lock the player most likely wants help with. */
export function focusLock(level) {
  const required = level.locks.filter((l) => !l.optional && !l.active);
  if (required.length > 0) {
    // The one closest to done is the most useful to talk about.
    return required
      .slice()
      .sort((a, b) => b.progress - a.progress || b.receivedMask - a.receivedMask)[0];
  }
  return level.locks.find((l) => !l.active) ?? null;
}

/** The first component on a lock's supply chain that is out of position. */
export function offendingComponent(level, lock) {
  const solution = level.data.solution ?? {};
  const chain = lock.feeds ?? [];
  for (const id of chain) {
    const comp = level.componentById(id);
    const want = solution[id];
    if (!comp || !want) continue;

    if (want.rotationDeg !== undefined && comp.rotatable) {
      const gap = angleGapDeg(comp.rotation, want.rotationDeg * DEG);
      if (Math.abs(gap) > 3.5) return { comp, kind: 'rotate', gap, target: want.rotationDeg };
    }
    if (want.presetIndex !== undefined && comp.def.cyclable) {
      if (comp.presetIndex !== want.presetIndex) {
        return { comp, kind: 'retune', target: want.presetIndex };
      }
    }
  }
  return null;
}

/**
 * Build a hint for the current state.
 * @param {object} level  LevelState
 * @param {number} tier   1..3
 * @returns {{tier:number,title:string,text:string,focus:?object}}
 */
export function hintFor(level, tier = 1) {
  const t = Math.max(1, Math.min(MAX_HINT_TIER, tier));
  const lock = focusLock(level);

  if (!lock) {
    return {
      tier: t,
      title: 'Nothing left to solve',
      text: 'Every lock on this shelf is open. The restoration is already under way.',
      focus: null,
    };
  }

  const missing = missingFrom(lock.receivedMask, lock.requiredMask);
  const focus = { kind: 'lock', id: lock.id };

  /* ---------------------------- tier 1 ---------------------------- */
  if (t === 1) {
    const what =
      missing !== MASK_NONE
        ? `is still missing ${describeMask(missing)}`
        : lock.receivedMask === MASK_NONE
          ? 'is receiving no light at all'
          : 'is rejecting part of what reaches it';
    return {
      tier: 1,
      title: `Look at the ${lock.name}`,
      text: `${lock.name} ${what}. It needs ${describeMask(lock.requiredMask)}${
        lock.optional ? ' — and it is only a bonus, so leave it if you prefer' : ''
      }.`,
      focus,
    };
  }

  /* ---------------------------- tier 2 ---------------------------- */
  if (t === 2) {
    let text;
    if (lock.blockedByBarrier) {
      text = `A calcifying barrier is sealing the corridor into ${lock.name}. Light cannot pass while it is shut — wait for it to recede, or send the band around by another route.`;
    } else if (lock.receivedMask === MASK_NONE) {
      const chain = (lock.feeds ?? []).map((id) => level.componentById(id)?.label).filter(Boolean);
      text = chain.length
        ? `Nothing is arriving. Follow the supply chain back: ${chain.join(' → ')}. The first of those not carrying light is where the route breaks.`
        : 'Nothing is arriving. Trace the beam back from the lock and find the last component still lit.';
    } else if (missing !== MASK_NONE) {
      text = `It is absorbing ${describeMask(lock.receivedMask)} but still needs ${describeMask(
        missing,
      )}. That band leaves the prism at its own angle in the fan — check the node that collects it, and any filter standing in front of the lock.`;
    } else {
      text = lock.reason;
    }
    return { tier: 2, title: `Why ${lock.name} is dark`, text, focus };
  }

  /* ---------------------------- tier 3 ---------------------------- */
  const off = offendingComponent(level, lock);
  if (!off) {
    return {
      tier: 3,
      title: 'Hold it steady',
      text: `Every component feeding ${lock.name} is already in position. It charges over ${lock.holdTime.toFixed(
        1,
      )}s — keep the route clear and let it fill.`,
      focus,
    };
  }

  if (off.kind === 'retune') {
    const preset = FILTER_PRESETS[off.target];
    return {
      tier: 3,
      title: `Retune the ${off.comp.label}`,
      text: `Select it and press Q or E until the pass-band reads “${preset.label}”. It is currently on “${off.comp.presetLabel}”, which absorbs what ${lock.name} needs.`,
      focus: { kind: 'component', id: off.comp.id },
    };
  }

  const dir = off.gap > 0 ? 'counter-clockwise' : 'clockwise';
  return {
    tier: 3,
    title: `Rotate the ${off.comp.label}`,
    text: `Turn it about ${Math.abs(off.gap).toFixed(0)}° ${dir}, to a facing near ${off.target}°. Select it first, then scroll the wheel or hold ← / →.`,
    focus: { kind: 'component', id: off.comp.id },
  };
}
