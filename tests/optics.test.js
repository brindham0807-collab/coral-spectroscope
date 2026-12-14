/**
 * Optical simulation — dispersion, reflection, collimation, filtering,
 * splitting, occlusion and the loop guards.
 */

import { describe, it, expect } from 'vitest';
import {
  BANDS,
  MASK_WHITE,
  MASK_NONE,
  maskOf,
  maskToIds,
  maskSize,
  hasBand,
  hasAll,
  missingFrom,
  describeMask,
  maskColor,
  bandFan,
} from '../src/optics/Spectrum.js';
import {
  createComponent,
  plateEnds,
  PRISM_FAN,
  FILTER_PRESETS,
  definitionFor,
} from '../src/optics/Components.js';
import { traceWorld, castRay, HitKind, TRACE_LIMITS } from '../src/optics/Propagator.js';
import { DEG, normAngle } from '../src/core/MathUtils.js';
import { bareWorld } from './helpers.js';

const comp = (spec, i = 0) => createComponent(spec, i);
const src = (x, y, angleDeg, mask = MASK_WHITE, intensity = 1) => ({
  id: `src-${x}-${y}`,
  x,
  y,
  angle: angleDeg * DEG,
  mask,
  intensity,
});
const lock = (id, x, y, radius = 26) => ({ id, x, y, radius, minIntensity: 0.16 });

describe('spectrum model', () => {
  it('has seven ordered bands from violet to red', () => {
    expect(BANDS.length).toBe(7);
    expect(BANDS[0].id).toBe('violet');
    expect(BANDS[6].id).toBe('red');
    for (let i = 1; i < BANDS.length; i++) {
      expect(BANDS[i].nm).toBeGreaterThan(BANDS[i - 1].nm);
      expect(BANDS[i].index).toBe(i);
    }
  });

  it('white light contains every band', () => {
    expect(maskSize(MASK_WHITE)).toBe(7);
    for (const b of BANDS) expect(hasBand(MASK_WHITE, b.id)).toBe(true);
  });

  it('builds, reads back and describes masks', () => {
    const m = maskOf('blue', 'cyan');
    expect(maskToIds(m)).toEqual(['blue', 'cyan']);
    expect(maskSize(m)).toBe(2);
    expect(describeMask(m)).toBe('Blue + Cyan');
    expect(describeMask(MASK_NONE)).toBe('none');
    expect(describeMask(MASK_WHITE)).toBe('full spectrum');
  });

  it('reports what a signature is missing', () => {
    const required = maskOf('blue', 'cyan');
    expect(hasAll(maskOf('blue'), required)).toBe(false);
    expect(hasAll(maskOf('blue', 'cyan', 'red'), required)).toBe(true);
    expect(missingFrom(maskOf('blue'), required)).toBe(maskOf('cyan'));
  });

  it('throws on an unknown band id rather than dropping it silently', () => {
    expect(() => maskOf('chartreuse')).toThrow();
  });

  it('mixes a full spectrum toward white', () => {
    const c = maskColor(MASK_WHITE);
    expect(c.r).toBeGreaterThan(200);
    expect(c.g).toBeGreaterThan(200);
    expect(c.b).toBeGreaterThan(200);
  });

  it('fans violet and red to opposite edges', () => {
    expect(bandFan(0)).toBeCloseTo(-1, 9);
    expect(bandFan(3)).toBeCloseTo(0, 9);
    expect(bandFan(6)).toBeCloseTo(1, 9);
  });
});

describe('prism dispersion', () => {
  it('splits white light into seven separate beams', () => {
    const prism = comp({ id: 'p', kind: 'prism', x: 300, y: 300, rotationDeg: 0 });
    const world = bareWorld({ components: [prism], sources: [src(100, 300, 0)] });
    const { segments } = traceWorld(world);

    const outgoing = segments.filter((s) => s.x1 >= 299 && s.x1 <= 301);
    expect(outgoing.length).toBe(7);
    const masks = outgoing.map((s) => s.mask).sort((a, b) => a - b);
    expect(masks).toEqual([1, 2, 4, 8, 16, 32, 64]);
  });

  it('emits green along the prism facing and fans the rest symmetrically', () => {
    for (const rotDeg of [0, 35, 90, 215, 310]) {
      const prism = comp({ id: 'p', kind: 'prism', x: 400, y: 400, rotationDeg: rotDeg });
      const world = bareWorld({
        components: [prism],
        sources: [src(400 - 200 * Math.cos(rotDeg * DEG), 400 - 200 * Math.sin(rotDeg * DEG), rotDeg)],
      });
      const { segments } = traceWorld(world);
      const out = segments.filter((s) => Math.hypot(s.x1 - 400, s.y1 - 400) < 1);
      const green = out.find((s) => s.mask === 1 << 3);
      const angle = Math.atan2(green.y2 - green.y1, green.x2 - green.x1);
      expect(normAngle(angle)).toBeCloseTo(normAngle(rotDeg * DEG), 4);

      const violet = out.find((s) => s.mask === 1);
      const red = out.find((s) => s.mask === 1 << 6);
      const va = Math.atan2(violet.y2 - violet.y1, violet.x2 - violet.x1);
      const ra = Math.atan2(red.y2 - red.y1, red.x2 - red.x1);
      // The full fan spans PRISM_FAN.
      let spread = normAngle(ra - va);
      if (spread > Math.PI) spread -= Math.PI * 2;
      expect(Math.abs(spread)).toBeCloseTo(PRISM_FAN, 4);
    }
  });

  it('rotating the prism aims the whole rainbow', () => {
    const angleOf = (rotDeg) => {
      const prism = comp({ id: 'p', kind: 'prism', x: 400, y: 400, rotationDeg: rotDeg });
      const world = bareWorld({ components: [prism], sources: [src(100, 400, 0)] });
      const { segments } = traceWorld(world);
      const g = segments.find((s) => s.mask === 1 << 3 && Math.hypot(s.x1 - 400, s.y1 - 400) < 1);
      return normAngle(Math.atan2(g.y2 - g.y1, g.x2 - g.x1));
    };
    expect(angleOf(0)).toBeCloseTo(0, 4);
    expect(angleOf(45)).toBeCloseTo(45 * DEG, 4);
    expect(angleOf(270)).toBeCloseTo(270 * DEG, 4);
  });

  it('a single band entering a prism still refracts onto its own fan line', () => {
    const prism = comp({ id: 'p', kind: 'prism', x: 300, y: 300, rotationDeg: 0 });
    const world = bareWorld({
      components: [prism],
      sources: [src(100, 300, 0, maskOf('red'))],
    });
    const { segments } = traceWorld(world);
    const out = segments.filter((s) => Math.hypot(s.x1 - 300, s.y1 - 300) < 1);
    expect(out.length).toBe(1);
    expect(out[0].mask).toBe(maskOf('red'));
    const a = Math.atan2(out[0].y2 - out[0].y1, out[0].x2 - out[0].x1);
    expect(a).toBeCloseTo(PRISM_FAN / 2, 4);
  });
});

describe('mirror reflection', () => {
  it('reflects at an equal and opposite angle', () => {
    // A mirror whose normal faces up-left (135°) turns a rightward beam down;
    // one whose normal faces down-left (225°) turns the same beam up.
    const cases = [
      { rotationDeg: 135, expectDeg: 90 },
      { rotationDeg: 225, expectDeg: -90 },
    ];
    for (const c of cases) {
      const mirror = comp({ id: 'm', kind: 'mirror', x: 400, y: 300, rotationDeg: c.rotationDeg });
      const world = bareWorld({ components: [mirror], sources: [src(100, 300, 0)] });
      const { segments } = traceWorld(world);
      const out = segments.filter((s) => s.depth === 1);
      expect(out.length, `rot ${c.rotationDeg}`).toBe(1);
      const a = Math.atan2(out[0].y2 - out[0].y1, out[0].x2 - out[0].x1);
      expect(normAngle(a), `rot ${c.rotationDeg}`).toBeCloseTo(normAngle(c.expectDeg * DEG), 3);
    }
  });

  it('turns an upward beam rightward at 45°', () => {
    const mirror = comp({ id: 'm', kind: 'mirror', x: 400, y: 200, rotationDeg: 45 });
    const world = bareWorld({ components: [mirror], sources: [src(400, 500, -90)] });
    const { segments } = traceWorld(world);
    const out = segments.filter((s) => s.depth === 1);
    expect(out.length).toBe(1);
    const a = Math.atan2(out[0].y2 - out[0].y1, out[0].x2 - out[0].x1);
    expect(normAngle(a)).toBeCloseTo(0, 3);
  });

  it('absorbs light striking the dark back face', () => {
    // Normal points right (0°); a beam also travelling right hits the back.
    const mirror = comp({ id: 'm', kind: 'mirror', x: 400, y: 300, rotationDeg: 0 });
    const world = bareWorld({ components: [mirror], sources: [src(100, 300, 0)] });
    const { segments } = traceWorld(world);
    expect(segments.filter((s) => s.depth === 1).length).toBe(0);
    expect(segments.length).toBe(1);
    expect(segments[0].endsIn).toBe(HitKind.COMPONENT);
  });

  it('preserves the whole spectrum', () => {
    const mirror = comp({ id: 'm', kind: 'mirror', x: 400, y: 300, rotationDeg: 135 });
    const world = bareWorld({ components: [mirror], sources: [src(100, 300, 0)] });
    const { segments } = traceWorld(world);
    const out = segments.find((s) => s.depth === 1);
    expect(out.mask).toBe(MASK_WHITE);
  });

  it('reflects off the exact point of strike, not the plate centre', () => {
    const mirror = comp({ id: 'm', kind: 'mirror', x: 400, y: 300, rotationDeg: 225 });
    const world = bareWorld({ components: [mirror], sources: [src(100, 310, 0)] });
    const { segments } = traceWorld(world);
    const out = segments.find((s) => s.depth === 1);
    expect(out).toBeTruthy();
    // Within the 0.01-unit step-off the tracer applies to leave a surface.
    expect(out.y1).toBeCloseTo(310, 1);
    expect(out.x1).not.toBeCloseTo(400, 1);
  });
});

describe('lens collimation', () => {
  it('sends everything that enters out along the lens axis', () => {
    for (const rotDeg of [0, 90, 180, 250]) {
      const lens = comp({ id: 'l', kind: 'lens', x: 400, y: 300, rotationDeg: rotDeg });
      const world = bareWorld({ components: [lens], sources: [src(100, 300, 0)] });
      const { segments } = traceWorld(world);
      const out = segments.find((s) => s.depth === 1);
      const a = Math.atan2(out.y2 - out.y1, out.x2 - out.x1);
      expect(normAngle(a)).toBeCloseTo(normAngle(rotDeg * DEG), 4);
    }
  });

  it('merges separate bands arriving from different directions into one axis', () => {
    const lens = comp({ id: 'l', kind: 'lens', x: 400, y: 300, rotationDeg: 0 });
    const target = lock('target', 900, 300, 30);
    const world = bareWorld({
      components: [lens],
      locks: [target],
      sources: [
        src(100, 300, 0, maskOf('blue')),
        src(400, 50, 90, maskOf('cyan')),
      ],
    });
    const { receipts } = traceWorld(world);
    expect(receipts.get('target').mask).toBe(maskOf('blue', 'cyan'));
  });

  it('emits from the optical centre so every band leaves the same point', () => {
    const lens = comp({ id: 'l', kind: 'lens', x: 400, y: 300, rotationDeg: 270 });
    const world = bareWorld({
      components: [lens],
      sources: [src(100, 294, 0, maskOf('blue')), src(100, 306, 0, maskOf('cyan'))],
    });
    const { segments } = traceWorld(world);
    const outs = segments.filter((s) => s.depth === 1);
    expect(outs.length).toBe(2);
    for (const o of outs) {
      expect(o.x1).toBeCloseTo(400, 1);
      expect(o.y1).toBeCloseTo(300, 1);
    }
  });
});

describe('absorption filter', () => {
  it('passes only the bands it is tuned to', () => {
    const filter = comp({ id: 'f', kind: 'filter', x: 400, y: 300, presetIndex: 7 });
    filter.passMask = maskOf('blue', 'cyan');
    const target = lock('target', 900, 300, 30);
    const world = bareWorld({
      components: [filter],
      locks: [target],
      sources: [src(100, 300, 0)],
    });
    const { receipts } = traceWorld(world);
    expect(receipts.get('target').mask).toBe(maskOf('blue', 'cyan'));
  });

  it('absorbs a beam entirely when nothing it carries is in the pass-band', () => {
    const filter = comp({ id: 'f', kind: 'filter', x: 400, y: 300, presetIndex: 0 });
    filter.passMask = maskOf('violet');
    const target = lock('target', 900, 300, 30);
    const world = bareWorld({
      components: [filter],
      locks: [target],
      sources: [src(100, 300, 0, maskOf('red', 'orange'))],
    });
    const { receipts, segments } = traceWorld(world);
    expect(receipts.get('target').mask).toBe(MASK_NONE);
    expect(segments.filter((s) => s.depth === 1).length).toBe(0);
  });

  it('never changes beam direction', () => {
    const filter = comp({ id: 'f', kind: 'filter', x: 400, y: 300, presetIndex: 12 });
    filter.passMask = maskOf('yellow', 'orange', 'red');
    // Aimed so the slanted beam passes through the filter aperture.
    const world = bareWorld({ components: [filter], sources: [src(100, 190, 20)] });
    const { segments } = traceWorld(world);
    const inSeg = segments.find((s) => s.depth === 0);
    const outSeg = segments.find((s) => s.depth === 1);
    const a1 = Math.atan2(inSeg.y2 - inSeg.y1, inSeg.x2 - inSeg.x1);
    const a2 = Math.atan2(outSeg.y2 - outSeg.y1, outSeg.x2 - outSeg.x1);
    expect(a1).toBeCloseTo(a2, 6);
  });

  it('every tuning preset names real bands', () => {
    for (const p of FILTER_PRESETS) {
      expect(() => maskOf(...p.ids)).not.toThrow();
      expect(p.label).toBeTruthy();
    }
  });
});

describe('beam splitter', () => {
  it('divides one beam into a through path and a reflected path', () => {
    const splitter = comp({ id: 's', kind: 'splitter', x: 400, y: 300, rotationDeg: 135 });
    const world = bareWorld({ components: [splitter], sources: [src(100, 300, 0)] });
    const { segments } = traceWorld(world);
    const outs = segments.filter((s) => s.depth === 1);
    expect(outs.length).toBe(2);
    const angles = outs
      .map((s) => normAngle(Math.atan2(s.y2 - s.y1, s.x2 - s.x1)))
      .sort((a, b) => a - b);
    expect(angles[0]).toBeCloseTo(0, 3); // straight through
    expect(angles[1]).toBeCloseTo(normAngle(90 * DEG), 3); // reflected downward
  });

  it('halves intensity on each path', () => {
    const splitter = comp({ id: 's', kind: 'splitter', x: 400, y: 300, rotationDeg: 135 });
    const world = bareWorld({ components: [splitter], sources: [src(100, 300, 0)] });
    const { segments } = traceWorld(world);
    for (const s of segments.filter((x) => x.depth === 1)) {
      expect(s.intensity).toBeLessThan(0.6);
      expect(s.intensity).toBeGreaterThan(0.4);
    }
  });

  it('can feed two locks from one source', () => {
    const splitter = comp({ id: 's', kind: 'splitter', x: 400, y: 300, rotationDeg: 135 });
    const world = bareWorld({
      components: [splitter],
      locks: [lock('a', 900, 300, 30), lock('b', 400, 700, 30)],
      sources: [src(100, 300, 0)],
    });
    const { receipts } = traceWorld(world);
    expect(receipts.get('a').mask).toBe(MASK_WHITE);
    expect(receipts.get('b').mask).toBe(MASK_WHITE);
  });
});

describe('occlusion and collision', () => {
  it('a barrier stops light only while it occludes', () => {
    const base = () => ({
      locks: [lock('target', 900, 300, 30)],
      sources: [src(100, 300, 0)],
    });

    const open = traceWorld(
      bareWorld({
        ...base(),
        barriers: [{ id: 'b', x: 500, y: 250, w: 40, h: 100, coverHeight: 100, occludes: false }],
      }),
    );
    expect(open.receipts.get('target').mask).toBe(MASK_WHITE);

    const shut = traceWorld(
      bareWorld({
        ...base(),
        barriers: [
          {
            id: 'b',
            x: 500,
            y: 250,
            w: 40,
            h: 100,
            coverHeight: 100,
            occludes: true,
            shieldsLocks: ['target'],
          },
        ],
      }),
    );
    expect(shut.receipts.get('target').mask).toBe(MASK_NONE);
    expect(shut.receipts.get('target').blockedByBarrier).toBe(true);
    expect(shut.stats.barrierAbsorptions).toBe(1);
  });

  it('a partly grown barrier only blocks the span it has actually covered', () => {
    const world = bareWorld({
      locks: [lock('target', 900, 300, 30)],
      sources: [src(100, 300, 0)],
      // Covered span is y 200..260; the beam runs along y=300 and passes.
      barriers: [{ id: 'b', x: 500, y: 200, w: 40, h: 160, coverHeight: 60, occludes: true }],
    });
    expect(traceWorld(world).receipts.get('target').mask).toBe(MASK_WHITE);
  });

  it('static coral absorbs a beam', () => {
    const world = bareWorld({
      locks: [lock('target', 900, 300, 30)],
      occluders: [{ id: 'o', x: 500, y: 200, w: 40, h: 200 }],
      sources: [src(100, 300, 0)],
    });
    const r = traceWorld(world);
    expect(r.receipts.get('target').mask).toBe(MASK_NONE);
    expect(r.stats.occluderAbsorptions).toBe(1);
  });

  it('resolves the nearest interaction first', () => {
    const near = comp({ id: 'near', kind: 'filter', x: 300, y: 300 }, 0);
    near.passMask = maskOf('red');
    const far = comp({ id: 'far', kind: 'filter', x: 600, y: 300 }, 1);
    far.passMask = MASK_WHITE;
    const world = bareWorld({
      components: [near, far],
      locks: [lock('target', 900, 300, 30)],
      sources: [src(100, 300, 0)],
    });
    const { receipts } = traceWorld(world);
    // The near filter trims first, so only red survives to the far one.
    expect(receipts.get('target').mask).toBe(maskOf('red'));
  });

  it('a beam reaching nothing terminates at the level boundary', () => {
    const world = bareWorld({ sources: [src(100, 300, 0)] });
    const { segments } = traceWorld(world);
    expect(segments.length).toBe(1);
    expect(segments[0].endsIn).toBe(HitKind.BOUNDS);
    expect(segments[0].x2).toBeCloseTo(2000, 3);
  });

  it('castRay reports what a ray would meet', () => {
    const m = comp({ id: 'm', kind: 'mirror', x: 400, y: 300, rotationDeg: 135 });
    const world = bareWorld({ components: [m] });
    const hit = castRay(world, 100, 300, 1, 0, null);
    expect(hit.kind).toBe(HitKind.COMPONENT);
    expect(hit.target.id).toBe('m');
    expect(hit.t).toBeCloseTo(300, 3);
  });
});

describe('intensity', () => {
  it('a lock ignores light below its intensity floor', () => {
    const world = bareWorld({
      locks: [{ ...lock('target', 900, 300, 30), minIntensity: 0.9 }],
      sources: [src(100, 300, 0, MASK_WHITE, 0.5)],
    });
    const { receipts } = traceWorld(world);
    expect(receipts.get('target').mask).toBe(MASK_NONE);
    expect(receipts.get('target').contributions[0].tooFaint).toBe(true);
  });

  it('accepts light at or above the floor', () => {
    const world = bareWorld({
      locks: [{ ...lock('target', 900, 300, 30), minIntensity: 0.4 }],
      sources: [src(100, 300, 0, MASK_WHITE, 0.5)],
    });
    expect(traceWorld(world).receipts.get('target').mask).toBe(MASK_WHITE);
  });
});

describe('trace safety', () => {
  it('two facing mirrors cannot trap the tracer', () => {
    const a = comp({ id: 'a', kind: 'mirror', x: 200, y: 300, rotationDeg: 0 }, 0);
    const b = comp({ id: 'b', kind: 'mirror', x: 800, y: 300, rotationDeg: 180 }, 1);
    const world = bareWorld({ components: [a, b], sources: [src(500, 300, 0)] });
    const t0 = Date.now();
    const { segments } = traceWorld(world);
    expect(Date.now() - t0).toBeLessThan(500);
    expect(segments.length).toBeLessThanOrEqual(TRACE_LIMITS.maxSegments);
  });

  it('a prism feeding itself through mirrors stays bounded', () => {
    const components = [
      comp({ id: 'p', kind: 'prism', x: 500, y: 300, rotationDeg: 0 }, 0),
      comp({ id: 'm1', kind: 'mirror', x: 900, y: 300, rotationDeg: 180 }, 1),
      comp({ id: 'm2', kind: 'mirror', x: 100, y: 300, rotationDeg: 0 }, 2),
      comp({ id: 'm3', kind: 'mirror', x: 500, y: 100, rotationDeg: 90 }, 3),
      comp({ id: 'm4', kind: 'mirror', x: 500, y: 600, rotationDeg: 270 }, 4),
    ];
    const world = bareWorld({ components, sources: [src(300, 300, 0)] });
    const { segments } = traceWorld(world);
    expect(segments.length).toBeLessThanOrEqual(TRACE_LIMITS.maxSegments);
    expect(segments.length).toBeGreaterThan(5);
  });

  it('the same world traced twice gives identical geometry', () => {
    const build = () =>
      bareWorld({
        components: [
          comp({ id: 'p', kind: 'prism', x: 400, y: 300, rotationDeg: 17 }, 0),
          comp({ id: 'm', kind: 'mirror', x: 800, y: 380, rotationDeg: 200 }, 1),
        ],
        locks: [lock('t', 820, 120, 30)],
        sources: [src(100, 300, 0)],
      });
    const a = traceWorld(build()).segments.map((s) => `${s.x1},${s.y1},${s.x2},${s.y2},${s.mask}`);
    const b = traceWorld(build()).segments.map((s) => `${s.x1},${s.y1},${s.x2},${s.y2},${s.mask}`);
    expect(a).toEqual(b);
  });
});

describe('component geometry', () => {
  it('a plate lies perpendicular to its normal', () => {
    const m = comp({ id: 'm', kind: 'mirror', x: 400, y: 300, rotationDeg: 0 });
    const ends = plateEnds(m);
    expect(ends.ax).toBeCloseTo(400, 6);
    expect(ends.bx).toBeCloseTo(400, 6);
    expect(Math.abs(ends.by - ends.ay)).toBeCloseTo(m.def.halfLength * 2, 6);
  });

  it('every declared kind has a shape, a description and an interact()', () => {
    for (const kind of ['prism', 'mirror', 'lens', 'filter', 'splitter']) {
      const def = definitionFor(kind);
      expect(def.shape, kind).toMatch(/surface|aperture/);
      expect(def.description.length, kind).toBeGreaterThan(20);
      expect(typeof def.interact, kind).toBe('function');
    }
  });

  it('rejects an unknown component kind', () => {
    expect(() => definitionFor('kaleidoscope')).toThrow();
  });
});
