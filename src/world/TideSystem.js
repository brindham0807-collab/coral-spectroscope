/**
 * TideSystem — calcifying tide barriers.
 *
 * Each barrier runs a deterministic cycle driven purely by accumulated
 * level time plus a fixed phase offset, so the player can learn it and
 * a restart reproduces it exactly:
 *
 *   open → warning → closing → blocked → receding → open …
 *
 * A barrier occludes light once its calcite has grown past the
 * occlusion threshold, which happens partway through `closing`. The
 * warning phase exists so the obstruction is never a surprise.
 */

import { clamp01, smoothstep } from '../core/MathUtils.js';

export const TideState = Object.freeze({
  OPEN: 'open',
  WARNING: 'warning',
  CLOSING: 'closing',
  BLOCKED: 'blocked',
  RECEDING: 'receding',
});

export const TIDE_STATE_LABEL = Object.freeze({
  open: 'Open',
  warning: 'Warning',
  closing: 'Closing',
  blocked: 'Blocked',
  receding: 'Receding',
});

export const TIDE_DEFAULTS = Object.freeze({
  open: 9.0,
  warning: 2.6,
  closing: 1.5,
  blocked: 5.0,
  receding: 2.2,
  /** Coverage fraction at which calcite stops light. */
  occlusionThreshold: 0.42,
});

const PHASE_ORDER = [
  TideState.OPEN,
  TideState.WARNING,
  TideState.CLOSING,
  TideState.BLOCKED,
  TideState.RECEDING,
];

export function createBarrier(spec, index) {
  const timings = { ...TIDE_DEFAULTS, ...(spec.timings ?? {}) };
  const period =
    timings.open + timings.warning + timings.closing + timings.blocked + timings.receding;
  return {
    id: spec.id ?? `barrier-${index}`,
    name: spec.name ?? `Calcifying Barrier ${index + 1}`,
    x: spec.x,
    y: spec.y,
    w: spec.w,
    h: spec.h,
    /** Direction the calcite grows from: 'top' | 'bottom' | 'left' | 'right'. */
    grow: spec.grow ?? 'bottom',
    timings,
    period,
    phaseOffset: spec.phaseOffset ?? 0,
    shieldsLocks: spec.shieldsLocks ?? [],
    shieldsComponents: spec.shieldsComponents ?? [],
    note: spec.note ?? '',
    /** Barriers can be authored permanently open for tutorial levels. */
    dormant: spec.dormant === true,

    // runtime
    time: 0,
    state: TideState.OPEN,
    stateT: 0,
    stateDuration: timings.open,
    coverage: 0,
    coverHeight: 0,
    occludes: false,
    absorbedBeams: 0,
    justBlocked: false,
    justOpened: false,
    warnPulse: 0,
    crystalPhase: index * 2.3,
  };
}

export function resetBarrier(barrier) {
  barrier.time = 0;
  barrier.state = TideState.OPEN;
  barrier.stateT = 0;
  barrier.stateDuration = barrier.timings.open;
  barrier.coverage = 0;
  barrier.coverHeight = 0;
  barrier.occludes = false;
  barrier.absorbedBeams = 0;
  barrier.justBlocked = false;
  barrier.justOpened = false;
  barrier.warnPulse = 0;
  applyGeometry(barrier);
}

/**
 * Resolve which phase a barrier is in from its cycle time alone.
 * Exported so tests can assert the cycle without stepping a whole level.
 */
export function phaseAt(barrier, time) {
  const t =
    barrier.period <= 0
      ? 0
      : (((time + barrier.phaseOffset) % barrier.period) + barrier.period) % barrier.period;
  let acc = 0;
  for (const state of PHASE_ORDER) {
    const dur = barrier.timings[state];
    if (t < acc + dur) {
      return { state, stateT: t - acc, stateDuration: dur, cycleT: t };
    }
    acc += dur;
  }
  const last = PHASE_ORDER[PHASE_ORDER.length - 1];
  return {
    state: last,
    stateT: barrier.timings[last],
    stateDuration: barrier.timings[last],
    cycleT: t,
  };
}

/** Coverage (0..1) for a phase — how far the calcite has grown. */
export function coverageFor(state, stateT, stateDuration) {
  switch (state) {
    case TideState.OPEN:
      return 0;
    case TideState.WARNING:
      // Seed crystals creep in but do not yet block the path.
      return 0.14 * smoothstep(stateT / Math.max(0.0001, stateDuration));
    case TideState.CLOSING:
      return 0.14 + 0.86 * smoothstep(stateT / Math.max(0.0001, stateDuration));
    case TideState.BLOCKED:
      return 1;
    case TideState.RECEDING:
      return 1 - smoothstep(stateT / Math.max(0.0001, stateDuration));
    default:
      return 0;
  }
}

/** Translate coverage into the occluding rectangle the tracer tests. */
function applyGeometry(barrier) {
  const cov = barrier.coverage;
  const full = barrier.grow === 'left' || barrier.grow === 'right' ? barrier.w : barrier.h;
  const grown = full * cov;
  barrier.coverHeight = grown;
  // The tracer always reads (x, y, w, coverHeight) as an axis-aligned box,
  // so shift the origin for barriers that grow from the far edge.
  switch (barrier.grow) {
    case 'bottom':
      barrier.blockX = barrier.x;
      barrier.blockY = barrier.y + barrier.h - grown;
      barrier.blockW = barrier.w;
      barrier.blockH = grown;
      break;
    case 'top':
      barrier.blockX = barrier.x;
      barrier.blockY = barrier.y;
      barrier.blockW = barrier.w;
      barrier.blockH = grown;
      break;
    case 'left':
      barrier.blockX = barrier.x;
      barrier.blockY = barrier.y;
      barrier.blockW = grown;
      barrier.blockH = barrier.h;
      break;
    case 'right':
    default:
      barrier.blockX = barrier.x + barrier.w - grown;
      barrier.blockY = barrier.y;
      barrier.blockW = grown;
      barrier.blockH = barrier.h;
      break;
  }
}

/**
 * Advance a barrier.
 * @returns {{blocked:boolean, opened:boolean, warned:boolean}} transitions
 */
export function updateBarrier(barrier, dt) {
  barrier.justBlocked = false;
  barrier.justOpened = false;
  let warned = false;

  if (barrier.dormant) {
    barrier.state = TideState.OPEN;
    barrier.coverage = 0;
    barrier.occludes = false;
    applyGeometry(barrier);
    return { blocked: false, opened: false, warned: false };
  }

  const prevState = barrier.state;
  const prevOccludes = barrier.occludes;

  barrier.time += dt;
  const p = phaseAt(barrier, barrier.time);
  barrier.state = p.state;
  barrier.stateT = p.stateT;
  barrier.stateDuration = p.stateDuration;
  barrier.coverage = clamp01(coverageFor(p.state, p.stateT, p.stateDuration));
  barrier.occludes = barrier.coverage >= barrier.timings.occlusionThreshold;
  applyGeometry(barrier);

  if (barrier.state === TideState.WARNING) {
    barrier.warnPulse = 0.5 + 0.5 * Math.sin(barrier.time * 7);
    if (prevState !== TideState.WARNING) warned = true;
  } else {
    barrier.warnPulse = 0;
  }

  if (barrier.occludes && !prevOccludes) barrier.justBlocked = true;
  if (!barrier.occludes && prevOccludes) barrier.justOpened = true;

  barrier.crystalPhase += dt * 0.7;

  return { blocked: barrier.justBlocked, opened: barrier.justOpened, warned };
}

/** Seconds until the next change of phase — drives the HUD countdown. */
export function timeToNextPhase(barrier) {
  if (barrier.dormant) return Infinity;
  return Math.max(0, barrier.stateDuration - barrier.stateT);
}

/** Seconds until this barrier next stops occluding light. */
export function timeUntilClear(barrier) {
  if (barrier.dormant || !barrier.occludes) return 0;
  const t = barrier.timings;
  if (barrier.state === TideState.CLOSING) {
    return barrier.stateDuration - barrier.stateT + t.blocked + t.receding * 0.6;
  }
  if (barrier.state === TideState.BLOCKED) {
    return barrier.stateDuration - barrier.stateT + t.receding * 0.6;
  }
  if (barrier.state === TideState.RECEDING) {
    return Math.max(0, barrier.stateDuration * 0.6 - barrier.stateT);
  }
  return 0;
}

/**
 * The barrier the HUD should report: whichever is closest to changing
 * the player's situation.
 */
export function focusBarrier(barriers) {
  const live = barriers.filter((b) => !b.dormant);
  if (live.length === 0) return null;
  const blocking = live.filter((b) => b.occludes);
  if (blocking.length > 0) {
    return blocking.reduce((a, b) => (timeUntilClear(a) <= timeUntilClear(b) ? a : b));
  }
  return live.reduce((a, b) => (timeToNextPhase(a) <= timeToNextPhase(b) ? a : b));
}
