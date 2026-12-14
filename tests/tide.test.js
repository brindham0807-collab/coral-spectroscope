/**
 * Calcifying tide barriers — the cycle, the warning, and the effect on
 * light propagation.
 */

import { describe, it, expect } from 'vitest';
import {
  createBarrier,
  resetBarrier,
  updateBarrier,
  phaseAt,
  coverageFor,
  timeToNextPhase,
  timeUntilClear,
  focusBarrier,
  TideState,
  TIDE_STATE_LABEL,
  TIDE_DEFAULTS,
} from '../src/world/TideSystem.js';
import { level2 } from '../src/levels/index.js';
import { makeLevel, run, FIXED_DT, lockById } from './helpers.js';

const DT = FIXED_DT;

function makeBarrier(overrides = {}) {
  return createBarrier({ id: 'b', x: 100, y: 100, w: 40, h: 100, grow: 'bottom', ...overrides }, 0);
}

/** Collect every state a barrier passes through over `seconds`. */
function statesOver(barrier, seconds) {
  const seen = [];
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    updateBarrier(barrier, DT);
    if (seen[seen.length - 1] !== barrier.state) seen.push(barrier.state);
  }
  return seen;
}

describe('the tide cycle', () => {
  it('visits all five states in order', () => {
    const b = makeBarrier();
    const seen = statesOver(b, b.period * 1.2);
    expect(seen).toContain(TideState.OPEN);
    expect(seen).toContain(TideState.WARNING);
    expect(seen).toContain(TideState.CLOSING);
    expect(seen).toContain(TideState.BLOCKED);
    expect(seen).toContain(TideState.RECEDING);
    // Order within one cycle.
    const order = [
      TideState.OPEN,
      TideState.WARNING,
      TideState.CLOSING,
      TideState.BLOCKED,
      TideState.RECEDING,
    ];
    const idx = order.map((s) => seen.indexOf(s));
    for (let i = 1; i < idx.length; i++) expect(idx[i]).toBeGreaterThan(idx[i - 1]);
  });

  it('every state has a player-facing label', () => {
    for (const s of Object.values(TideState)) {
      expect(TIDE_STATE_LABEL[s], s).toBeTruthy();
    }
  });

  it('resolves its phase from cycle time alone', () => {
    const b = makeBarrier();
    const t = b.timings;
    expect(phaseAt(b, 0).state).toBe(TideState.OPEN);
    expect(phaseAt(b, t.open + 0.1).state).toBe(TideState.WARNING);
    expect(phaseAt(b, t.open + t.warning + 0.1).state).toBe(TideState.CLOSING);
    expect(phaseAt(b, t.open + t.warning + t.closing + 0.1).state).toBe(TideState.BLOCKED);
    expect(phaseAt(b, t.open + t.warning + t.closing + t.blocked + 0.1).state).toBe(
      TideState.RECEDING,
    );
    // Wraps.
    expect(phaseAt(b, b.period + 0.1).state).toBe(TideState.OPEN);
  });

  it('is identical on a second pass — the cycle is learnable', () => {
    const b = makeBarrier();
    // Sample the phase function directly: one period later must be the
    // same state at the same coverage, exactly.
    for (let i = 0; i <= 200; i++) {
      const t = (b.period * i) / 200;
      const now = phaseAt(b, t);
      const next = phaseAt(b, t + b.period);
      expect(next.state, `t=${t.toFixed(3)}`).toBe(now.state);
      expect(coverageFor(next.state, next.stateT, next.stateDuration)).toBeCloseTo(
        coverageFor(now.state, now.stateT, now.stateDuration),
        9,
      );
    }
  });

  it('steps through the same sequence of states on each cycle', () => {
    const b = makeBarrier();
    const collect = () => {
      const seen = [];
      for (let i = 0; i < Math.round(b.period / DT); i++) {
        updateBarrier(b, DT);
        if (seen[seen.length - 1] !== b.state) seen.push(b.state);
      }
      return seen.join('>');
    };
    collect(); // first cycle starts at OPEN and wraps
    expect(collect()).toContain('warning>closing>blocked>receding');
  });

  it('applies a phase offset so barriers stagger', () => {
    const a = makeBarrier({ phaseOffset: 0 });
    const c = makeBarrier({ phaseOffset: a.period / 2 });
    updateBarrier(a, DT);
    updateBarrier(c, DT);
    expect(a.state).not.toBe(c.state);
  });

  it('a dormant barrier never closes', () => {
    const b = makeBarrier({ dormant: true });
    statesOver(b, b.period * 2);
    expect(b.state).toBe(TideState.OPEN);
    expect(b.occludes).toBe(false);
    expect(b.coverage).toBe(0);
  });
});

describe('coverage and occlusion', () => {
  it('grows monotonically through warning and closing', () => {
    expect(coverageFor(TideState.OPEN, 0, 1)).toBe(0);
    expect(coverageFor(TideState.WARNING, 0.5, 1)).toBeGreaterThan(0);
    expect(coverageFor(TideState.WARNING, 1, 1)).toBeLessThan(0.2);
    expect(coverageFor(TideState.CLOSING, 1, 1)).toBeCloseTo(1, 5);
    expect(coverageFor(TideState.BLOCKED, 0.5, 1)).toBe(1);
    expect(coverageFor(TideState.RECEDING, 1, 1)).toBeCloseTo(0, 5);
  });

  it('does not block light during the warning phase', () => {
    const b = makeBarrier();
    const t = b.timings;
    for (let i = 0; i < Math.round((t.open + t.warning * 0.9) / DT); i++) updateBarrier(b, DT);
    expect(b.state).toBe(TideState.WARNING);
    expect(b.occludes).toBe(false);
    expect(b.warnPulse).toBeGreaterThanOrEqual(0);
  });

  it('occludes once the calcite passes the threshold', () => {
    const b = makeBarrier();
    let sawOcclusion = false;
    for (let i = 0; i < Math.round(b.period / DT); i++) {
      updateBarrier(b, DT);
      if (b.occludes) {
        sawOcclusion = true;
        expect(b.coverage).toBeGreaterThanOrEqual(TIDE_DEFAULTS.occlusionThreshold);
      }
    }
    expect(sawOcclusion).toBe(true);
  });

  it('reports the single step on which it seals and the one on which it clears', () => {
    const b = makeBarrier();
    let blocked = 0;
    let opened = 0;
    for (let i = 0; i < Math.round(b.period / DT); i++) {
      const t = updateBarrier(b, DT);
      if (t.blocked) blocked++;
      if (t.opened) opened++;
    }
    expect(blocked).toBe(1);
    expect(opened).toBe(1);
  });

  it('places its blocking rectangle on the side it grows from', () => {
    for (const grow of ['top', 'bottom', 'left', 'right']) {
      const b = makeBarrier({ grow });
      // Drive to fully blocked.
      const t = b.timings;
      for (let i = 0; i < Math.round((t.open + t.warning + t.closing + 0.5) / DT); i++) {
        updateBarrier(b, DT);
      }
      expect(b.state).toBe(TideState.BLOCKED);
      expect(b.blockW * b.blockH, grow).toBeCloseTo(b.w * b.h, 3);
      expect(b.blockX, grow).toBeGreaterThanOrEqual(b.x - 0.001);
      expect(b.blockY, grow).toBeGreaterThanOrEqual(b.y - 0.001);
    }
  });

  it('a half-grown barrier covers only half its span', () => {
    const b = makeBarrier({ grow: 'bottom' });
    const t = b.timings;
    // Mid-closing.
    for (let i = 0; i < Math.round((t.open + t.warning + t.closing * 0.5) / DT); i++) {
      updateBarrier(b, DT);
    }
    expect(b.state).toBe(TideState.CLOSING);
    expect(b.blockH).toBeLessThan(b.h);
    expect(b.blockY + b.blockH).toBeCloseTo(b.y + b.h, 3);
  });

  it('reset clears the cycle', () => {
    const b = makeBarrier();
    statesOver(b, 14);
    resetBarrier(b);
    expect(b.time).toBe(0);
    expect(b.state).toBe(TideState.OPEN);
    expect(b.coverage).toBe(0);
    expect(b.occludes).toBe(false);
    expect(b.absorbedBeams).toBe(0);
  });
});

describe('countdowns for the HUD', () => {
  it('counts down to the next phase', () => {
    const b = makeBarrier();
    updateBarrier(b, DT);
    const first = timeToNextPhase(b);
    for (let i = 0; i < 60; i++) updateBarrier(b, DT);
    expect(timeToNextPhase(b)).toBeLessThan(first);
  });

  it('reports zero time-to-clear while open', () => {
    const b = makeBarrier();
    updateBarrier(b, DT);
    expect(b.occludes).toBe(false);
    expect(timeUntilClear(b)).toBe(0);
  });

  it('reports a positive time-to-clear while sealed', () => {
    const b = makeBarrier();
    const t = b.timings;
    for (let i = 0; i < Math.round((t.open + t.warning + t.closing + 0.5) / DT); i++) {
      updateBarrier(b, DT);
    }
    expect(b.occludes).toBe(true);
    expect(timeUntilClear(b)).toBeGreaterThan(0);
  });

  it('focuses on whichever barrier matters most right now', () => {
    const a = makeBarrier({ id: 'a', phaseOffset: 0 });
    const c = makeBarrier({ id: 'c', phaseOffset: 5 });
    updateBarrier(a, DT);
    updateBarrier(c, DT);
    expect(focusBarrier([a, c])).toBeTruthy();
    expect(focusBarrier([])).toBeNull();
    expect(focusBarrier([makeBarrier({ dormant: true })])).toBeNull();
  });
});

describe('barriers inside Level 2', () => {
  it('the optical simulation responds the moment a gate seals', () => {
    const level = makeLevel(level2);
    // Solve the Violet route via the direct corridor through the upper gate.
    const lens = level.componentById('lens-a');
    const prism = level.componentById('prism-u');
    prism.rotation = 0;
    lens.rotation = (350 * Math.PI) / 180;

    const gate = level.barriers.find((b) => b.id === 'tide-upper');
    let sawLight = false;
    let sawDark = false;
    run(level, gate.period * 1.5, (l) => {
      const got = lockById(l, 'lock-violet').receivedMask !== 0;
      if (got) sawLight = true;
      if (!got && gate.occludes) sawDark = true;
      // While the gate occludes the corridor the lock must not be fed.
      if (gate.occludes && gate.coverage > 0.9) {
        expect(lockById(l, 'lock-violet').receivedMask).toBe(0);
      }
    });
    expect(sawLight, 'light should reach the lock while the gate is open').toBe(true);
    expect(sawDark, 'the gate should cut the route at some point').toBe(true);
  });

  it('explains a sealed route to the player', () => {
    const level = makeLevel(level2);
    level.componentById('prism-u').rotation = 0;
    level.componentById('lens-a').rotation = (350 * Math.PI) / 180;
    // Hold the lock open-ended so it never latches and we can read the
    // reason text it reports while the corridor is sealed.
    lockById(level, 'lock-violet').holdTime = 1e6;
    const gate = level.barriers.find((b) => b.id === 'tide-upper');
    let explained = false;
    run(level, gate.period * 1.5, (l) => {
      const lock = lockById(l, 'lock-violet');
      if (!lock.active && gate.occludes && /barrier/i.test(lock.reason)) explained = true;
    });
    expect(explained).toBe(true);
  });

  it('every gate reopens — no corridor is sealed for good', () => {
    const level = makeLevel(level2);
    const longest = Math.max(...level.barriers.map((b) => b.period));
    const reopened = new Set();
    run(level, longest * 2.2, (l) => {
      for (const b of l.barriers) if (!b.occludes && b.time > 1) reopened.add(b.id);
    });
    expect(reopened.size).toBe(level.barriers.length);
  });

  it('warns before it seals, every cycle', () => {
    const level = makeLevel(level2);
    const gate = level.barriers.find((b) => b.id === 'tide-upper');
    let warnedBeforeBlock = false;
    let warnSeen = false;
    run(level, gate.period * 2, () => {
      if (gate.state === TideState.WARNING) warnSeen = true;
      if (gate.justBlocked && warnSeen) warnedBeforeBlock = true;
    });
    expect(warnedBeforeBlock).toBe(true);
  });

  it('restart resets every tide timer', () => {
    const level = makeLevel(level2);
    run(level, 25);
    expect(level.barriers.some((b) => b.time > 20)).toBe(true);
    level.reset();
    for (const b of level.barriers) {
      expect(b.time).toBe(0);
      expect(b.coverage).toBe(0);
      expect(b.occludes).toBe(false);
      expect(b.state).toBe(TideState.OPEN);
    }
  });
});
