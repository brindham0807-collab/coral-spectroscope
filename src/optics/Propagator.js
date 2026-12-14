/**
 * Propagator — the deterministic light tracer.
 *
 * Given the current world state it walks every beam from every source,
 * resolving the nearest interaction at each step: optical components,
 * elemental locks, calcified barriers, reef occluders, or the level
 * boundary. It returns the geometry the renderer draws and the receipts
 * the lock validator reads.
 *
 * The result is a pure function of the world state, so the same
 * configuration always produces the same beams — which is exactly what
 * the regression tests rely on.
 */

import {
  rayCircle,
  raySegment,
  rayRect,
  normAngle,
  quantise,
  EPS,
} from '../core/MathUtils.js';
import { MASK_NONE } from './Spectrum.js';
import { SURFACE, APERTURE, plateEnds } from './Components.js';

/** Hard limits — a malformed level can never hang the simulation. */
export const TRACE_LIMITS = Object.freeze({
  maxDepth: 14,
  maxSegments: 260,
  minIntensity: 0.05,
  maxQueue: 400,
  /** Angle bucket (radians) used to detect a repeated beam state. */
  loopAngleStep: 0.5 * (Math.PI / 180),
});

const HIT_NONE = 0;
const HIT_COMPONENT = 1;
const HIT_LOCK = 2;
const HIT_BARRIER = 3;
const HIT_OCCLUDER = 4;
const HIT_BOUNDS = 5;

/**
 * @param {object} world  { components, locks, barriers, occluders, sources, bounds }
 * @returns {{segments: Array, receipts: Map, stats: object}}
 */
export function traceWorld(world) {
  const segments = [];
  /** lockId -> { mask, intensity, beams, blockedByBarrier } */
  const receipts = new Map();
  const visited = new Set();
  const stats = {
    segmentCount: 0,
    terminatedOnLimit: false,
    barrierAbsorptions: 0,
    occluderAbsorptions: 0,
    lockHits: 0,
  };

  // Reset per-frame component flags before the trace writes new ones.
  for (const c of world.components) {
    c.isLit = false;
    c.litMask = MASK_NONE;
    c.hitCount = 0;
    c.isBlocked = false;
  }
  for (const l of world.locks) {
    receipts.set(l.id, {
      mask: MASK_NONE,
      intensity: 0,
      beams: 0,
      blockedByBarrier: false,
      contributions: [],
    });
  }

  /** @type {Array<object>} breadth-first beam queue */
  const queue = [];

  for (const src of world.sources) {
    if (src.enabled === false) continue;
    queue.push({
      x: src.x,
      y: src.y,
      angle: normAngle(src.angle),
      mask: src.mask,
      intensity: src.intensity ?? 1,
      depth: 0,
      fromId: src.id,
      originKind: 'source',
    });
  }

  let guard = 0;
  while (queue.length > 0) {
    if (++guard > TRACE_LIMITS.maxQueue || segments.length >= TRACE_LIMITS.maxSegments) {
      stats.terminatedOnLimit = true;
      break;
    }
    const beam = queue.shift();
    if (beam.mask === MASK_NONE) continue;
    if (beam.intensity < TRACE_LIMITS.minIntensity) continue;
    if (beam.depth > TRACE_LIMITS.maxDepth) continue;

    const dx = Math.cos(beam.angle);
    const dy = Math.sin(beam.angle);

    const hit = castRay(world, beam.x, beam.y, dx, dy, beam.fromId);

    const ex = beam.x + dx * hit.t;
    const ey = beam.y + dy * hit.t;

    segments.push({
      x1: beam.x,
      y1: beam.y,
      x2: ex,
      y2: ey,
      mask: beam.mask,
      intensity: beam.intensity,
      depth: beam.depth,
      endsIn: hit.kind,
      targetId: hit.target ? hit.target.id : null,
    });

    switch (hit.kind) {
      case HIT_COMPONENT: {
        const comp = hit.target;
        comp.isLit = true;
        comp.litMask |= beam.mask;
        comp.hitCount++;

        // Loop guard: the same component, receiving the same spectral
        // content from the same direction, can only be resolved once.
        const key = `${comp.id}|${beam.mask}|${quantise(beam.angle, TRACE_LIMITS.loopAngleStep)}`;
        if (visited.has(key)) break;
        visited.add(key);

        const outs = comp.def.interact(comp, {
          angle: beam.angle,
          mask: beam.mask,
          intensity: beam.intensity,
          x: ex,
          y: ey,
        });

        // An aperture device (prism, lens, filter) gathers light to its
        // optical centre and re-emits from there, so every band that
        // enters leaves from one point. A surface device (mirror,
        // splitter) reflects from the exact point of strike.
        const emitX = comp.def.shape === APERTURE ? comp.x : ex;
        const emitY = comp.def.shape === APERTURE ? comp.y : ey;

        for (const o of outs) {
          if (o.mask === MASK_NONE) continue;
          if (o.intensity < TRACE_LIMITS.minIntensity) continue;
          // Step off the surface so the new beam does not re-hit its origin.
          const ox = Math.cos(o.angle) * 0.01;
          const oy = Math.sin(o.angle) * 0.01;
          queue.push({
            x: emitX + ox,
            y: emitY + oy,
            angle: normAngle(o.angle),
            mask: o.mask,
            intensity: o.intensity,
            depth: beam.depth + 1,
            fromId: comp.id,
            originKind: comp.kind,
          });
        }
        break;
      }

      case HIT_LOCK: {
        const lock = hit.target;
        const r = receipts.get(lock.id);
        if (r) {
          const minI = lock.minIntensity ?? 0.16;
          if (beam.intensity >= minI) {
            r.mask |= beam.mask;
            r.intensity = Math.max(r.intensity, beam.intensity);
            r.beams++;
            r.contributions.push({ mask: beam.mask, intensity: beam.intensity });
            stats.lockHits++;
          } else {
            // Light arrives but too faint to register — reported to the player.
            r.contributions.push({ mask: beam.mask, intensity: beam.intensity, tooFaint: true });
          }
        }
        break;
      }

      case HIT_BARRIER: {
        stats.barrierAbsorptions++;
        const bar = hit.target;
        bar.absorbedBeams = (bar.absorbedBeams || 0) + 1;
        // Flag any lock this barrier shields so the HUD can explain it.
        if (bar.shieldsLocks) {
          for (const lockId of bar.shieldsLocks) {
            const r = receipts.get(lockId);
            if (r) r.blockedByBarrier = true;
          }
        }
        break;
      }

      case HIT_OCCLUDER:
        stats.occluderAbsorptions++;
        break;

      default:
        break;
    }
  }

  stats.segmentCount = segments.length;
  return { segments, receipts, stats };
}

/**
 * Find the nearest interaction along a ray.
 * `excludeId` skips the body the beam just left, so a reflected beam
 * does not immediately re-strike its own surface.
 */
export function castRay(world, ox, oy, dx, dy, excludeId) {
  let bestT = Infinity;
  let bestKind = HIT_NONE;
  let bestTarget = null;

  // --- optical components -------------------------------------------------
  for (const c of world.components) {
    if (c.id === excludeId) continue;
    let t = -1;
    if (c.def.shape === SURFACE) {
      const ends = plateEnds(c);
      const r = raySegment(ox, oy, dx, dy, ends.ax, ends.ay, ends.bx, ends.by);
      t = r ? r.t : -1;
    } else if (c.def.shape === APERTURE) {
      t = rayCircle(ox, oy, dx, dy, c.x, c.y, c.def.radius);
    }
    if (t > EPS && t < bestT) {
      bestT = t;
      bestKind = HIT_COMPONENT;
      bestTarget = c;
    }
  }

  // --- elemental locks ----------------------------------------------------
  for (const l of world.locks) {
    if (l.id === excludeId) continue;
    const t = rayCircle(ox, oy, dx, dy, l.x, l.y, l.radius ?? 26);
    if (t > EPS && t < bestT) {
      bestT = t;
      bestKind = HIT_LOCK;
      bestTarget = l;
    }
  }

  // --- calcifying tide barriers (only while they occlude) -----------------
  for (const b of world.barriers) {
    if (!b.occludes) continue;
    const t = rayRect(ox, oy, dx, dy, b.x, b.y, b.w, b.coverHeight ?? b.h);
    if (t > EPS && t < bestT) {
      bestT = t;
      bestKind = HIT_BARRIER;
      bestTarget = b;
    }
  }

  // --- static reef occluders ----------------------------------------------
  for (const o of world.occluders) {
    const t = rayRect(ox, oy, dx, dy, o.x, o.y, o.w, o.h);
    if (t > EPS && t < bestT) {
      bestT = t;
      bestKind = HIT_OCCLUDER;
      bestTarget = o;
    }
  }

  // --- level boundary ------------------------------------------------------
  if (bestKind === HIT_NONE) {
    const bounds = world.bounds;
    let tb = Infinity;
    if (dx > EPS) tb = Math.min(tb, (bounds.x + bounds.w - ox) / dx);
    else if (dx < -EPS) tb = Math.min(tb, (bounds.x - ox) / dx);
    if (dy > EPS) tb = Math.min(tb, (bounds.y + bounds.h - oy) / dy);
    else if (dy < -EPS) tb = Math.min(tb, (bounds.y - oy) / dy);
    if (!Number.isFinite(tb) || tb < 0) tb = 4000;
    return { t: tb, kind: HIT_BOUNDS, target: null };
  }

  return { t: bestT, kind: bestKind, target: bestTarget };
}

export const HitKind = Object.freeze({
  NONE: HIT_NONE,
  COMPONENT: HIT_COMPONENT,
  LOCK: HIT_LOCK,
  BARRIER: HIT_BARRIER,
  OCCLUDER: HIT_OCCLUDER,
  BOUNDS: HIT_BOUNDS,
});
