/**
 * Components — definitions for every optical device in the spectroscope.
 *
 * Each kind declares:
 *   - its interaction shape (`surface` = a flat plate the ray must strike
 *     on its front face, `aperture` = a circular intake that re-emits),
 *   - how it transforms an incoming beam into outgoing beams,
 *   - how much noise an adjustment makes,
 *   - its player-facing description.
 *
 * `interact()` is pure: it reads a component's current state and an
 * incoming beam and returns the outgoing beams. It never mutates world
 * state, which is what makes the propagator safe to run inside tests.
 */

import { TAU, DEG, reflect, normAngle } from '../core/MathUtils.js';
import { MASK_NONE, maskSize, bandFan, BANDS, maskToBands } from './Spectrum.js';

/** Interaction shape identifiers. */
export const SURFACE = 'surface';
export const APERTURE = 'aperture';

/** Noise classes — the sentry system reads these. Values are loudness. */
export const NOISE = Object.freeze({
  silent: 0.0,
  low: 0.22,
  medium: 0.52,
  high: 0.78,
  critical: 1.0,
});

/** How far a prism fans the spectrum, violet edge to red edge. */
export const PRISM_FAN = 34 * DEG;

/** Default plate half-length for surface components, in world units. */
const PLATE_HALF = 30;

/**
 * Outgoing beam descriptor produced by `interact`.
 * `dir` is an angle in radians; `mask` the spectral content.
 */
const out = (angle, mask, intensity, tag) => ({ angle, mask, intensity, tag });

export const COMPONENT_KINDS = {
  /* --------------------------------------------------------------- */
  prism: {
    kind: 'prism',
    label: 'Dispersion Prism',
    shape: APERTURE,
    radius: 26,
    rotatable: true,
    movable: false,
    rotationStep: 5 * DEG,
    adjustNoise: NOISE.low,
    coarseNoise: NOISE.medium,
    description:
      'Splits incoming light into its seven spectral bands and re-emits them as a fan along the prism facing. Violet sits on the counter-clockwise edge of the fan, red on the clockwise edge.',
    hint: 'Rotate to aim the whole rainbow. The fan is 34° wide.',
    /**
     * A prism accepts light from any direction and re-emits the spectrum
     * along its own facing — the behaviour of a spectrograph grating read
     * against its grating normal. Rotating it aims the rainbow, which is
     * what makes it a spatial-reasoning tool rather than a mirror.
     */
    interact(comp, beam) {
      const bands = maskToBands(beam.mask);
      if (bands.length === 0) return [];
      // A single band still refracts: it leaves on its own fan line.
      const perBand = beam.intensity / Math.max(1, Math.sqrt(bands.length));
      return bands.map((b) =>
        out(
          normAngle(comp.rotation + bandFan(b.index) * (PRISM_FAN / 2)),
          1 << b.index,
          perBand,
          `prism:${b.id}`,
        ),
      );
    },
  },

  /* --------------------------------------------------------------- */
  mirror: {
    kind: 'mirror',
    label: 'Nacre Mirror',
    shape: SURFACE,
    halfLength: PLATE_HALF,
    radius: 16, // pick radius for mouse selection
    rotatable: true,
    movable: true,
    rotationStep: 5 * DEG,
    adjustNoise: NOISE.low,
    coarseNoise: NOISE.medium,
    description:
      'A polished nacre plate. Light striking the reflective face bounces off at an equal and opposite angle, keeping every wavelength intact. The dark back face absorbs.',
    hint: 'The bright edge is the reflective face. Light hitting the dark side is absorbed.',
    interact(comp, beam) {
      const nx = Math.cos(comp.rotation);
      const ny = Math.sin(comp.rotation);
      const dx = Math.cos(beam.angle);
      const dy = Math.sin(beam.angle);
      // Only the front face (the one the normal points out of) reflects.
      if (dx * nx + dy * ny >= 0) return [];
      const r = reflect(dx, dy, nx, ny);
      return [out(Math.atan2(r.y, r.x), beam.mask, beam.intensity * 0.97, 'mirror')];
    },
  },

  /* --------------------------------------------------------------- */
  lens: {
    kind: 'lens',
    label: 'Focusing Lens',
    shape: APERTURE,
    radius: 24,
    rotatable: true,
    movable: false,
    rotationStep: 5 * DEG,
    adjustNoise: NOISE.low,
    coarseNoise: NOISE.medium,
    description:
      'Gathers every band that enters its aperture and collimates them into one tight beam along the lens axis. Use it to recombine a dispersed fan, or to re-aim a scattered spread.',
    hint: 'Collimates: whatever enters leaves along the lens axis, spectrum preserved.',
    interact(comp, beam) {
      if (beam.mask === MASK_NONE) return [];
      // Converging many bands into one axis concentrates them; a focused
      // beam carries a small intensity bonus, capped at 1.
      const gain = 1 + Math.min(0.2, (maskSize(beam.mask) - 1) * 0.04);
      return [out(normAngle(comp.rotation), beam.mask, Math.min(1, beam.intensity * gain), 'lens')];
    },
  },

  /* --------------------------------------------------------------- */
  filter: {
    kind: 'filter',
    label: 'Absorption Filter',
    shape: APERTURE,
    radius: 22,
    rotatable: false,
    movable: true,
    cyclable: true, // the pass-band can be cycled by the player
    adjustNoise: NOISE.low,
    coarseNoise: NOISE.medium,
    description:
      'A calcite wafer tuned to a pass-band. Only the wavelengths it is tuned for continue; the rest are absorbed into the wafer. Direction is unchanged.',
    hint: 'Press Q / E or click the tuning arrows to retune the pass-band.',
    interact(comp, beam) {
      const passed = beam.mask & comp.passMask;
      if (passed === MASK_NONE) return [];
      return [out(beam.angle, passed, beam.intensity, 'filter')];
    },
  },

  /* --------------------------------------------------------------- */
  splitter: {
    kind: 'splitter',
    label: 'Current Splitter',
    shape: SURFACE,
    halfLength: 26,
    radius: 16,
    rotatable: true,
    movable: false,
    rotationStep: 5 * DEG,
    adjustNoise: NOISE.medium,
    coarseNoise: NOISE.high,
    description:
      'A half-silvered membrane. Light that reaches its face passes straight through and is simultaneously reflected, letting one beam feed two locks at reduced intensity.',
    hint: 'Splits a beam in two: one continues straight, one reflects.',
    interact(comp, beam) {
      const nx = Math.cos(comp.rotation);
      const ny = Math.sin(comp.rotation);
      const dx = Math.cos(beam.angle);
      const dy = Math.sin(beam.angle);
      if (dx * nx + dy * ny >= 0) return [];
      const r = reflect(dx, dy, nx, ny);
      const half = beam.intensity * 0.52;
      return [
        out(beam.angle, beam.mask, half, 'splitter:through'),
        out(Math.atan2(r.y, r.x), beam.mask, half, 'splitter:reflect'),
      ];
    },
  },
};

/** The order the tuning control cycles filter pass-bands through. */
export const FILTER_PRESETS = Object.freeze([
  { label: 'Violet', ids: ['violet'] },
  { label: 'Blue', ids: ['blue'] },
  { label: 'Cyan', ids: ['cyan'] },
  { label: 'Green', ids: ['green'] },
  { label: 'Yellow', ids: ['yellow'] },
  { label: 'Orange', ids: ['orange'] },
  { label: 'Red', ids: ['red'] },
  { label: 'Blue + Cyan', ids: ['blue', 'cyan'] },
  { label: 'Violet + Blue', ids: ['violet', 'blue'] },
  { label: 'Yellow + Orange', ids: ['yellow', 'orange'] },
  { label: 'Orange + Red', ids: ['orange', 'red'] },
  { label: 'Cold half', ids: ['violet', 'blue', 'cyan'] },
  { label: 'Warm half', ids: ['yellow', 'orange', 'red'] },
]);

export function definitionFor(kind) {
  const def = COMPONENT_KINDS[kind];
  if (!def) throw new Error(`Components: unknown kind "${kind}"`);
  return def;
}

/**
 * Create a live component instance from level data. The instance holds
 * only mutable gameplay state; behaviour stays on the definition.
 */
export function createComponent(spec, index) {
  const def = definitionFor(spec.kind);
  const comp = {
    id: spec.id ?? `${spec.kind}-${index}`,
    kind: spec.kind,
    def,
    x: spec.x,
    y: spec.y,
    homeX: spec.x,
    homeY: spec.y,
    rotation: normAngle((spec.rotationDeg ?? 0) * DEG),
    homeRotation: normAngle((spec.rotationDeg ?? 0) * DEG),
    locked: spec.locked === true, // fixed by the reef: cannot be adjusted
    label: spec.label ?? def.label,
    // Filter state
    presetIndex: spec.presetIndex ?? 0,
    passMask: 0,
    homePresetIndex: spec.presetIndex ?? 0,
    // Movement bounds (null = not movable in this level)
    bounds: spec.bounds ?? null,
    movable: spec.movable ?? (def.movable && spec.locked !== true),
    rotatable: spec.rotatable ?? (def.rotatable && spec.locked !== true),
    // Runtime flags, recomputed every simulation step
    isLit: false,
    isBlocked: false,
    litMask: 0,
    hitCount: 0,
    glow: 0,
    pulse: 0,
    spin: 0, // visual spin-up when adjusted
  };
  return comp;
}

/** Reset a component to the state the level author specified. */
export function resetComponent(comp) {
  comp.x = comp.homeX;
  comp.y = comp.homeY;
  comp.rotation = comp.homeRotation;
  comp.presetIndex = comp.homePresetIndex;
  comp.isLit = false;
  comp.isBlocked = false;
  comp.litMask = 0;
  comp.hitCount = 0;
  comp.glow = 0;
  comp.pulse = 0;
  comp.spin = 0;
}

/** The two endpoints of a surface component's plate. */
export function plateEnds(comp) {
  const half = comp.def.halfLength ?? PLATE_HALF;
  // The plate lies perpendicular to the component's normal.
  const tx = -Math.sin(comp.rotation);
  const ty = Math.cos(comp.rotation);
  return {
    ax: comp.x - tx * half,
    ay: comp.y - ty * half,
    bx: comp.x + tx * half,
    by: comp.y + ty * half,
  };
}

/** Rotation in whole degrees, for the HUD. */
export const rotationDegrees = (comp) =>
  Math.round((normAngle(comp.rotation) / TAU) * 360) % 360;

export { BANDS };
