/**
 * Sentry — sound-sensitive reef guardians.
 *
 * Sentries patrol a fixed route along the central walkway and react only
 * to vibration, never to light. Their behaviour is a plain state machine
 * with configurable thresholds; nothing about detection is random, so a
 * player who watches the awareness meter can always avoid them.
 *
 *   dormant → patrolling → suspicious → alert → searching → recovering
 *                 ↑________________________________________|
 */

import {
  clamp,
  clamp01,
  dist,
  approachAngle,
  normAngle,
  lerp,
} from '../core/MathUtils.js';

export const SentryState = Object.freeze({
  DORMANT: 'dormant',
  PATROLLING: 'patrolling',
  SUSPICIOUS: 'suspicious',
  ALERT: 'alert',
  SEARCHING: 'searching',
  RECOVERING: 'recovering',
});

/** Player-facing label for each state. */
export const SENTRY_STATE_LABEL = Object.freeze({
  dormant: 'Dormant',
  patrolling: 'Patrolling',
  suspicious: 'Suspicious',
  alert: 'Alert',
  searching: 'Searching',
  recovering: 'Settling',
});

/** Tuning. Every value is configurable per level via the spec. */
export const SENTRY_DEFAULTS = Object.freeze({
  hearingRadius: 300,
  /** Suspicion gained per second at full perceived loudness. */
  gain: 0.95,
  /** Suspicion lost per second when nothing is heard. */
  decay: 0.3,
  /** Extra decay once the sentry has given up and is settling. */
  recoverDecay: 0.5,
  /** Perceived loudness below which a sentry ignores a sound entirely. */
  floor: 0.08,
  thresholdSuspicious: 0.26,
  thresholdAlert: 0.62,
  /** Suspicion at which detection completes and the run fails. */
  thresholdCapture: 1.0,
  patrolSpeed: 56,
  alertSpeed: 118,
  searchDuration: 3.4,
  /** Grace: while above zero no suspicion accrues (start-of-level mercy). */
  graceTime: 1.5,
  turnRate: 3.2,
});

export function createSentry(spec, index) {
  const cfg = { ...SENTRY_DEFAULTS, ...(spec.config ?? {}) };
  const route = spec.route.map((p) => ({ x: p.x, y: p.y }));
  if (route.length < 2) throw new Error('Sentry: a route needs at least two waypoints');
  return {
    id: spec.id ?? `sentry-${index}`,
    name: spec.name ?? `Reef Sentry ${index + 1}`,
    cfg,
    route,
    // runtime
    x: route[0].x,
    y: route[0].y,
    homeIndex: 0,
    legIndex: 0,
    legT: 0,
    direction: 1,
    facing: 0,
    state: SentryState.DORMANT,
    suspicion: 0,
    peakSuspicion: 0,
    searchTimer: 0,
    grace: cfg.graceTime,
    investigateX: route[0].x,
    investigateY: route[0].y,
    hasTarget: false,
    heardLoudness: 0,
    alertFlash: 0,
    bodyPhase: index * 1.7,
    captured: false,
    // bookkeeping for the test suite / HUD
    stateHistory: [],
  };
}

export function resetSentry(sentry) {
  const r = sentry.route[0];
  sentry.x = r.x;
  sentry.y = r.y;
  sentry.legIndex = 0;
  sentry.legT = 0;
  sentry.direction = 1;
  sentry.facing = Math.atan2(sentry.route[1].y - r.y, sentry.route[1].x - r.x);
  sentry.state = SentryState.DORMANT;
  sentry.suspicion = 0;
  sentry.peakSuspicion = 0;
  sentry.searchTimer = 0;
  sentry.grace = sentry.cfg.graceTime;
  sentry.investigateX = r.x;
  sentry.investigateY = r.y;
  sentry.hasTarget = false;
  sentry.heardLoudness = 0;
  sentry.alertFlash = 0;
  sentry.captured = false;
  sentry.stateHistory.length = 0;
}

function setState(sentry, next) {
  if (sentry.state === next) return;
  sentry.state = next;
  sentry.stateHistory.push(next);
  if (sentry.stateHistory.length > 24) sentry.stateHistory.shift();
  if (next === SentryState.ALERT) sentry.alertFlash = 1;
}

/** Walk the patrol route, ping-ponging between the end waypoints. */
function advancePatrol(sentry, dt, speed) {
  const route = sentry.route;
  let remaining = speed * dt;
  let guard = 0;
  while (remaining > 0 && guard++ < 8) {
    const a = route[sentry.legIndex];
    const b = route[sentry.legIndex + sentry.direction];
    if (!b) {
      // Reached an end of the route: turn around.
      sentry.direction *= -1;
      sentry.legIndex = clamp(sentry.legIndex, 0, route.length - 1);
      continue;
    }
    const legLen = dist(a.x, a.y, b.x, b.y);
    if (legLen < 0.0001) {
      sentry.legIndex += sentry.direction;
      continue;
    }
    const step = remaining / legLen;
    if (sentry.legT + step >= 1) {
      remaining -= (1 - sentry.legT) * legLen;
      sentry.legIndex += sentry.direction;
      sentry.legT = 0;
      if (sentry.legIndex <= 0 || sentry.legIndex >= route.length - 1) {
        sentry.legIndex = clamp(sentry.legIndex, 0, route.length - 1);
        sentry.direction *= -1;
      }
    } else {
      sentry.legT += step;
      remaining = 0;
    }
  }
  const a = sentry.route[sentry.legIndex];
  const b = sentry.route[clamp(sentry.legIndex + sentry.direction, 0, sentry.route.length - 1)];
  sentry.x = lerp(a.x, b.x, sentry.legT);
  sentry.y = lerp(a.y, b.y, sentry.legT);
  const want = Math.atan2(b.y - a.y, b.x - a.x);
  sentry.facing = approachAngle(sentry.facing, want, sentry.cfg.turnRate * dt);
}

/** Head straight for the investigation point. */
function advanceToward(sentry, dt, tx, ty, speed) {
  const d = dist(sentry.x, sentry.y, tx, ty);
  if (d < 2) return true;
  const step = Math.min(d, speed * dt);
  const ux = (tx - sentry.x) / d;
  const uy = (ty - sentry.y) / d;
  sentry.x += ux * step;
  sentry.y += uy * step;
  sentry.facing = approachAngle(sentry.facing, Math.atan2(uy, ux), sentry.cfg.turnRate * dt);
  return d - step < 2;
}

/** Snap back onto the nearest point of the patrol route. */
function returnToRoute(sentry, dt) {
  let bestIdx = 0;
  let bestD = Infinity;
  for (let i = 0; i < sentry.route.length; i++) {
    const d = dist(sentry.x, sentry.y, sentry.route[i].x, sentry.route[i].y);
    if (d < bestD) {
      bestD = d;
      bestIdx = i;
    }
  }
  const target = sentry.route[bestIdx];
  const arrived = advanceToward(sentry, dt, target.x, target.y, sentry.cfg.patrolSpeed * 1.25);
  if (arrived) {
    sentry.legIndex = Math.min(bestIdx, sentry.route.length - 2);
    sentry.legT = 0;
    sentry.direction = 1;
    return true;
  }
  return false;
}

/**
 * Advance one sentry.
 * @param {object} sentry
 * @param {NoiseSystem} noise
 * @param {number} dt
 * @returns {boolean} true if this step completes a detection (run failed)
 */
export function updateSentry(sentry, noise, dt) {
  const cfg = sentry.cfg;
  sentry.alertFlash = Math.max(0, sentry.alertFlash - dt * 1.6);
  sentry.bodyPhase += dt * (sentry.state === SentryState.ALERT ? 3.4 : 1.35);

  if (sentry.grace > 0) sentry.grace = Math.max(0, sentry.grace - dt);

  // --- hearing ------------------------------------------------------------
  const heard = noise.loudnessAt(sentry.x, sentry.y);
  // A sentry's own hearing radius narrows what the reef carries to it.
  let perceived = heard.loudness;
  if (heard.event) {
    const d = dist(sentry.x, sentry.y, heard.event.x, heard.event.y);
    if (d > cfg.hearingRadius) perceived = 0;
  }
  if (perceived < cfg.floor) perceived = 0;
  sentry.heardLoudness = perceived;

  if (perceived > 0 && sentry.grace <= 0) {
    sentry.suspicion = clamp01(sentry.suspicion + perceived * cfg.gain * dt);
    if (heard.event) {
      sentry.investigateX = heard.event.x;
      sentry.investigateY = heard.event.y;
      sentry.hasTarget = true;
    }
  } else {
    const decay = sentry.state === SentryState.RECOVERING ? cfg.recoverDecay : cfg.decay;
    sentry.suspicion = clamp01(sentry.suspicion - decay * dt);
  }
  sentry.peakSuspicion = Math.max(sentry.peakSuspicion, sentry.suspicion);

  // --- detection ----------------------------------------------------------
  if (sentry.suspicion >= cfg.thresholdCapture) {
    sentry.captured = true;
    setState(sentry, SentryState.ALERT);
    return true;
  }

  // --- state machine ------------------------------------------------------
  switch (sentry.state) {
    case SentryState.DORMANT:
      // Wakes as soon as the level is under way, or immediately on a sound.
      if (sentry.grace <= 0 || perceived > 0) setState(sentry, SentryState.PATROLLING);
      advancePatrol(sentry, dt, cfg.patrolSpeed * 0.35);
      break;

    case SentryState.PATROLLING:
      advancePatrol(sentry, dt, cfg.patrolSpeed);
      if (sentry.suspicion >= cfg.thresholdSuspicious) setState(sentry, SentryState.SUSPICIOUS);
      break;

    case SentryState.SUSPICIOUS: {
      // Slows and turns toward the disturbance without leaving the route.
      advancePatrol(sentry, dt, cfg.patrolSpeed * 0.42);
      if (sentry.hasTarget) {
        const want = Math.atan2(sentry.investigateY - sentry.y, sentry.investigateX - sentry.x);
        sentry.facing = approachAngle(sentry.facing, want, cfg.turnRate * dt);
      }
      if (sentry.suspicion >= cfg.thresholdAlert) setState(sentry, SentryState.ALERT);
      else if (sentry.suspicion < cfg.thresholdSuspicious * 0.75) {
        setState(sentry, SentryState.RECOVERING);
      }
      break;
    }

    case SentryState.ALERT: {
      const arrived = advanceToward(
        sentry,
        dt,
        sentry.investigateX,
        sentry.investigateY,
        cfg.alertSpeed,
      );
      if (arrived) {
        sentry.searchTimer = cfg.searchDuration;
        setState(sentry, SentryState.SEARCHING);
      }
      break;
    }

    case SentryState.SEARCHING: {
      sentry.searchTimer -= dt;
      // Sweeps its facing back and forth over the spot.
      sentry.facing = normAngle(sentry.facing + Math.sin(sentry.bodyPhase * 1.8) * dt * 2.4);
      if (sentry.searchTimer <= 0) {
        setState(sentry, SentryState.RECOVERING);
      } else if (sentry.suspicion >= cfg.thresholdAlert && perceived > 0) {
        // Only break off the search for a sound somewhere *else*. A fresh
        // event at the spot it is already standing on does not restart the
        // approach, which would otherwise flicker alert/searching forever.
        const away = dist(sentry.x, sentry.y, sentry.investigateX, sentry.investigateY);
        if (away > 60) setState(sentry, SentryState.ALERT);
      }
      break;
    }

    case SentryState.RECOVERING: {
      const home = returnToRoute(sentry, dt);
      // Re-alerting needs a *live* sound, not merely suspicion that has
      // yet to bleed off; otherwise a settling sentry would turn round and
      // re-investigate a spot it has already given up on.
      if (perceived > 0 && sentry.suspicion >= cfg.thresholdAlert) {
        const away = dist(sentry.x, sentry.y, sentry.investigateX, sentry.investigateY);
        if (away > 60) setState(sentry, SentryState.ALERT);
        else {
          sentry.searchTimer = cfg.searchDuration;
          setState(sentry, SentryState.SEARCHING);
        }
      } else if (home && sentry.suspicion < cfg.thresholdSuspicious * 0.5) {
        sentry.hasTarget = false;
        setState(sentry, SentryState.PATROLLING);
      }
      break;
    }

    default:
      setState(sentry, SentryState.PATROLLING);
      break;
  }

  return false;
}

/** The loudest awareness across a group, for the HUD summary. */
export function groupAwareness(sentries) {
  let worst = 0;
  let worstSentry = null;
  for (const s of sentries) {
    if (s.suspicion > worst) {
      worst = s.suspicion;
      worstSentry = s;
    }
  }
  return { level: worst, sentry: worstSentry };
}
