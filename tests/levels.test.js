/**
 * Level completability and progression.
 *
 * These are the acceptance tests that matter most: they prove each level
 * can actually be finished, that the authored solution is the one the
 * simulation agrees with, and that a restart leaves nothing behind.
 */

import { describe, it, expect } from 'vitest';
import { LEVELS, level1, level2 } from '../src/levels/index.js';
import { Phase, LevelState } from '../src/world/LevelState.js';
import { allRequiredActive } from '../src/optics/LockValidator.js';
import { makeLevel, applySolution, run, runUntil, lockReport, lockById } from './helpers.js';

describe('level data integrity', () => {
  it('every level declares the pieces the game needs', () => {
    for (const data of LEVELS) {
      expect(data.id, 'level id').toBeTruthy();
      expect(data.bounds).toBeTruthy();
      expect(data.sources.length, `${data.id} sources`).toBeGreaterThan(0);
      expect(data.locks.length, `${data.id} locks`).toBeGreaterThan(0);
      expect(data.components.length, `${data.id} components`).toBeGreaterThan(0);
      expect(data.objective, `${data.id} objective`).toBeTruthy();
      expect(data.solution, `${data.id} solution`).toBeTruthy();
    }
  });

  it('builds every level without error and traces a first frame', () => {
    for (const data of LEVELS) {
      const level = makeLevel(data);
      expect(level.segments.length, `${data.id} initial segments`).toBeGreaterThan(0);
      expect(level.phase).toBe(Phase.PLAYING);
    }
  });

  it('component and lock ids are unique within a level', () => {
    for (const data of LEVELS) {
      const level = makeLevel(data);
      const compIds = level.components.map((c) => c.id);
      const lockIds = level.locks.map((l) => l.id);
      expect(new Set(compIds).size, `${data.id} component ids`).toBe(compIds.length);
      expect(new Set(lockIds).size, `${data.id} lock ids`).toBe(lockIds.length);
    }
  });

  it('no two aperture components overlap (each would steal the other\'s light)', () => {
    for (const data of LEVELS) {
      const level = makeLevel(data);
      const apertures = level.components.filter((c) => c.def.shape === 'aperture');
      for (let i = 0; i < apertures.length; i++) {
        for (let j = i + 1; j < apertures.length; j++) {
          const a = apertures[i];
          const b = apertures[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          expect(
            d,
            `${data.id}: ${a.id} and ${b.id} apertures overlap (d=${d.toFixed(1)})`,
          ).toBeGreaterThan(a.def.radius + b.def.radius);
        }
      }
    }
  });

  it('locks do not sit on top of components', () => {
    for (const data of LEVELS) {
      const level = makeLevel(data);
      for (const l of level.locks) {
        for (const c of level.components) {
          const d = Math.hypot(l.x - c.x, l.y - c.y);
          expect(d, `${data.id}: ${l.id} overlaps ${c.id}`).toBeGreaterThan(l.radius + 10);
        }
      }
    }
  });
});

describe('Level 1 — The First Dispersion', () => {
  it('starts unsolved', () => {
    const level = makeLevel(level1);
    run(level, 1);
    expect(allRequiredActive(level.locks)).toBe(false);
  });

  it('is completable with the authored solution', () => {
    const level = makeLevel(level1);
    applySolution(level, level1.solution);
    const res = runUntil(level, 12, (l) => l.phase === Phase.VICTORY);
    expect(res.ok, `Level 1 did not complete.\n  ${lockReport(level)}`).toBe(true);
    expect(level.phase).toBe(Phase.VICTORY);
    for (const l of level.locks) expect(l.active, `${l.id} should be open`).toBe(true);
  });

  it('delivers green to the Verdant lock and blue+cyan to the Azure lock', () => {
    const level = makeLevel(level1);
    applySolution(level, level1.solution);
    run(level, 0.5);
    const verdant = lockById(level, 'lock-verdant');
    const azure = lockById(level, 'lock-azure');
    // Verdant receives green; Azure receives exactly blue and cyan.
    expect(verdant.receivedMask & (1 << 3)).toBeTruthy(); // green
    expect(azure.receivedMask & (1 << 1)).toBeTruthy(); // blue
    expect(azure.receivedMask & (1 << 2)).toBeTruthy(); // cyan
  });

  it('has no sentries and no active barriers', () => {
    const level = makeLevel(level1);
    expect(level.sentries.length).toBe(0);
    expect(level.barriers.filter((b) => !b.dormant).length).toBe(0);
    expect(level1.stealth).toBe(false);
  });

  it('the mistuned filter is what holds the Azure lock shut', () => {
    const level = makeLevel(level1);
    // Solve everything except the filter.
    applySolution(level, {
      'prism-1': { rotationDeg: 0 },
      'lens-1': { rotationDeg: 270 },
      'mirror-1': { rotationDeg: 45 },
    });
    run(level, 3);
    const azure = lockById(level, 'lock-azure');
    const verdant = lockById(level, 'lock-verdant');
    expect(verdant.active, 'green route should already be solved').toBe(true);
    expect(azure.active, 'Azure must still be blocked by the Green-tuned filter').toBe(false);
    // Retuning to Blue + Cyan finishes it.
    level.select('filter-1');
    const target = 7;
    let guard = 0;
    while (level.selected.presetIndex !== target && guard++ < 30) level.retuneSelected(1);
    const res = runUntil(level, 6, (l) => l.phase === Phase.VICTORY);
    expect(res.ok, `retune did not finish the level.\n  ${lockReport(level)}`).toBe(true);
  });

  it('a misaligned prism starves both locks', () => {
    const level = makeLevel(level1);
    applySolution(level, { 'prism-1': { rotationDeg: 90 } });
    run(level, 3);
    expect(lockById(level, 'lock-verdant').active).toBe(false);
    expect(lockById(level, 'lock-azure').active).toBe(false);
  });
});

describe('Level 2 — The Silent Current', () => {
  it('starts unsolved', () => {
    const level = makeLevel(level2);
    run(level, 1);
    expect(allRequiredActive(level.locks)).toBe(false);
  });

  it('is completable with the authored solution', () => {
    const level = makeLevel(level2);
    applySolution(level, level2.solution);
    // Long enough for every staggered gate to open at least once.
    const res = runUntil(level, 70, (l) => l.phase === Phase.VICTORY);
    expect(res.ok, `Level 2 did not complete.\n  ${lockReport(level)}`).toBe(true);
    for (const l of level.locks.filter((x) => !x.optional)) {
      expect(l.active, `${l.id} should be open`).toBe(true);
    }
  });

  it('opens the optional Tidal lock too', () => {
    const level = makeLevel(level2);
    applySolution(level, level2.solution);
    runUntil(level, 70, (l) => lockById(l, 'lock-tidal').active);
    expect(lockById(level, 'lock-tidal').active).toBe(true);
  });

  it('the bypass mirror route also satisfies the Violet lock', () => {
    const level = makeLevel(level2);
    applySolution(level, level2.solution);
    applySolution(level, level2.altSolution);
    const res = runUntil(level, 70, (l) => lockById(l, 'lock-violet').active);
    expect(
      res.ok,
      `bypass route failed.\n  ${lockReport(level)}`,
    ).toBe(true);
  });

  it('the upper grating resolves its spectrum onto three distinct nodes', () => {
    const level = makeLevel(level2);
    applySolution(level, level2.solution);
    run(level, 0.2);
    const a = level.componentById('lens-a');
    const b = level.componentById('lens-b');
    const c = level.componentById('lens-c');
    // violet|blue, cyan|green, yellow|orange
    expect(a.litMask, 'Node A should collect violet+blue').toBe(0b0000011);
    expect(b.litMask, 'Node B should collect cyan+green').toBe(0b0001100);
    expect(c.litMask, 'Node C should collect yellow+orange').toBe(0b0110000);
  });

  it('the lower grating resolves onto two distinct nodes', () => {
    const level = makeLevel(level2);
    applySolution(level, level2.solution);
    run(level, 0.2);
    expect(level.componentById('lens-d').litMask, 'Node D: blue+cyan').toBe(0b0000110);
    expect(level.componentById('lens-e').litMask, 'Node E: orange+red').toBe(0b1100000);
  });

  it('has sentries, live barriers, multiple sources and five locks', () => {
    const level = makeLevel(level2);
    expect(level.sentries.length).toBeGreaterThanOrEqual(2);
    expect(level.barriers.filter((b) => !b.dormant).length).toBeGreaterThanOrEqual(3);
    expect(level.sources.length).toBeGreaterThanOrEqual(2);
    expect(level.locks.length).toBe(5);
    expect(level2.stealth).toBe(true);
  });

  it('is mechanically distinct from Level 1', () => {
    expect(level1.sentries.length).toBe(0);
    expect(level2.sentries.length).toBeGreaterThan(0);
    expect(level1.barriers.length).toBe(0);
    expect(level2.barriers.length).toBeGreaterThan(0);
    expect(level2.sources.length).toBeGreaterThan(level1.sources.length);
    expect(level2.locks.length).toBeGreaterThan(level1.locks.length);
  });

  it('no required lock is permanently sealed — every shielded route reopens', () => {
    const level = makeLevel(level2);
    applySolution(level, level2.solution);
    const shielded = new Set(level2.barriers.flatMap((b) => b.shieldsLocks));
    const cleared = new Set();
    run(level, 70, (l) => {
      for (const id of shielded) {
        const lock = lockById(l, id);
        if (lock && lock.receivedMask !== 0) cleared.add(id);
      }
    });
    for (const id of shielded) {
      expect(cleared.has(id), `${id} never received light in 70s`).toBe(true);
    }
  });
});

describe('restart hygiene', () => {
  it('reset returns a solved level to its authored opening state', () => {
    const level = makeLevel(level2);
    applySolution(level, level2.solution);
    run(level, 30);
    // Disturb things further.
    level.surgePulse();
    level.select('lens-a');
    level.rotateSelected(3, true);
    run(level, 2);

    level.reset();

    expect(level.phase).toBe(Phase.PLAYING);
    expect(level.elapsed).toBe(0);
    expect(level.adjustments).toBe(0);
    expect(level.loudActions).toBe(0);
    expect(level.noise.events.length).toBe(0);
    expect(level.noise.pressure).toBe(0);
    expect(level.detectedBy).toBeNull();
    expect(level.restoration).toBe(0);

    for (const l of level.locks) {
      expect(l.active, `${l.id} should be shut after reset`).toBe(false);
      expect(l.progress).toBe(0);
      expect(l.receivedIntensity).toBe(0);
    }
    for (const c of level.components) {
      expect(c.rotation).toBeCloseTo(c.homeRotation, 9);
      expect(c.x).toBe(c.homeX);
      expect(c.y).toBe(c.homeY);
      expect(c.presetIndex).toBe(c.homePresetIndex);
    }
    for (const b of level.barriers) {
      expect(b.time).toBe(0);
      expect(b.coverage).toBe(0);
      expect(b.occludes).toBe(false);
    }
    for (const s of level.sentries) {
      expect(s.suspicion).toBe(0);
      expect(s.peakSuspicion).toBe(0);
      expect(s.captured).toBe(false);
      expect(s.x).toBe(s.route[0].x);
      expect(s.y).toBe(s.route[0].y);
      expect(s.stateHistory.length).toBe(0);
    }
  });

  it('a level stays completable after repeated restarts', () => {
    const level = makeLevel(level1);
    for (let i = 0; i < 4; i++) {
      level.reset();
      applySolution(level, level1.solution);
      const res = runUntil(level, 12, (l) => l.phase === Phase.VICTORY);
      expect(res.ok, `run ${i + 1} failed`).toBe(true);
    }
  });

  it('does not accumulate state across restarts', () => {
    const level = makeLevel(level2);
    const sizes = [];
    for (let i = 0; i < 5; i++) {
      level.reset();
      applySolution(level, level2.solution);
      run(level, 6);
      sizes.push(level.segments.length);
    }
    // Deterministic: the same configuration yields the same beam count.
    expect(new Set(sizes).size, `segment counts drifted: ${sizes.join(',')}`).toBe(1);
  });
});

describe('determinism', () => {
  it('two identical runs produce identical trajectories', () => {
    const sample = (data) => {
      const level = new LevelState(data, {});
      applySolution(level, data.solution);
      const marks = [];
      run(level, 20, (l, i) => {
        if (i % 120 === 0) {
          marks.push(
            l.segments.length,
            l.locks.map((x) => x.progress.toFixed(4)).join(','),
            l.barriers.map((b) => b.coverage.toFixed(4)).join(','),
            l.sentries.map((s) => `${s.x.toFixed(3)}:${s.y.toFixed(3)}:${s.state}`).join(','),
          );
        }
      });
      return marks.join('|');
    };
    expect(sample(level2)).toBe(sample(level2));
  });
});
