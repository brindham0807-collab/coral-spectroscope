/**
 * Sentries and noise propagation.
 *
 * The contract these tests defend: detection is fair. Quiet work is safe,
 * loud work near the walkway is not, and nothing about it is random.
 */

import { describe, it, expect } from 'vitest';
import {
  createSentry,
  resetSentry,
  updateSentry,
  groupAwareness,
  SentryState,
  SENTRY_DEFAULTS,
  SENTRY_STATE_LABEL,
} from '../src/world/Sentry.js';
import { NoiseSystem, NoiseLevel, noiseTierName } from '../src/world/NoiseSystem.js';
import { level1, level2 } from '../src/levels/index.js';
import { makeLevel, run, FIXED_DT } from './helpers.js';
import { Phase, DefeatReason } from '../src/world/LevelState.js';

const DT = FIXED_DT;

function makeSentry(overrides = {}) {
  return createSentry(
    {
      id: 's',
      route: [
        { x: 100, y: 400 },
        { x: 900, y: 400 },
      ],
      config: { graceTime: 0, ...(overrides.config ?? {}) },
      ...overrides,
    },
    0,
  );
}

/** Advance a sentry against a noise field for `seconds`. */
function drive(sentry, noise, seconds) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    noise.update(DT);
    if (updateSentry(sentry, noise, DT)) return true;
  }
  return false;
}

describe('noise system', () => {
  it('a silent action registers no event', () => {
    const n = new NoiseSystem();
    expect(n.emit(0, 0, NoiseLevel.SILENT)).toBeNull();
    expect(n.events.length).toBe(0);
  });

  it('louder actions carry further', () => {
    const n = new NoiseSystem();
    const low = n.emit(0, 0, NoiseLevel.LOW);
    const high = n.emit(0, 0, NoiseLevel.HIGH);
    expect(high.radius).toBeGreaterThan(low.radius * 3);
  });

  it('attenuates with distance and goes silent past its radius', () => {
    const n = new NoiseSystem();
    n.emit(0, 0, NoiseLevel.MEDIUM);
    const near = n.loudnessAt(10, 0).loudness;
    const mid = n.loudnessAt(120, 0).loudness;
    const far = n.loudnessAt(5000, 0).loudness;
    expect(near).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(0);
    expect(far).toBe(0);
  });

  it('a low adjustment is inaudible beyond about a hundred units', () => {
    const n = new NoiseSystem();
    n.emit(0, 0, NoiseLevel.LOW);
    expect(n.loudnessAt(60, 0).loudness).toBeGreaterThan(0);
    expect(n.loudnessAt(120, 0).loudness).toBe(0);
  });

  it('events expire', () => {
    const n = new NoiseSystem();
    n.emit(0, 0, NoiseLevel.HIGH);
    expect(n.events.length).toBe(1);
    for (let i = 0; i < 120; i++) n.update(DT);
    expect(n.events.length).toBe(0);
    expect(n.loudnessAt(0, 0).loudness).toBe(0);
  });

  it('bounds the number of simultaneous events', () => {
    const n = new NoiseSystem({ maxEvents: 8 });
    for (let i = 0; i < 40; i++) n.emit(i, 0, NoiseLevel.MEDIUM);
    expect(n.events.length).toBeLessThanOrEqual(8);
  });

  it('recycles event objects instead of allocating without bound', () => {
    const n = new NoiseSystem({ maxEvents: 4 });
    for (let i = 0; i < 200; i++) {
      n.emit(i, 0, NoiseLevel.MEDIUM);
      n.update(DT);
    }
    expect(n.events.length).toBeLessThanOrEqual(4);
    n.reset();
    expect(n.events.length).toBe(0);
  });

  it('names each loudness tier', () => {
    expect(noiseTierName(NoiseLevel.SILENT)).toBe('Silent');
    expect(noiseTierName(NoiseLevel.LOW)).toBe('Low');
    expect(noiseTierName(NoiseLevel.MEDIUM)).toBe('Medium');
    expect(noiseTierName(NoiseLevel.HIGH)).toBe('High');
    expect(noiseTierName(NoiseLevel.CRITICAL)).toBe('Very high');
  });
});

describe('patrol movement', () => {
  it('walks its route and turns around at the ends', () => {
    const s = makeSentry();
    const n = new NoiseSystem();
    const start = s.x;
    drive(s, n, 2);
    expect(s.x).toBeGreaterThan(start);
    expect(s.state).toBe(SentryState.PATROLLING);
    // Long enough to reach the far waypoint and come back.
    drive(s, n, 40);
    expect(s.x).toBeGreaterThanOrEqual(100);
    expect(s.x).toBeLessThanOrEqual(900);
  });

  it('stays on its route forever without drifting out of bounds', () => {
    const s = makeSentry();
    const n = new NoiseSystem();
    for (let i = 0; i < 60; i++) {
      drive(s, n, 1);
      expect(s.x).toBeGreaterThanOrEqual(99);
      expect(s.x).toBeLessThanOrEqual(901);
      expect(Number.isFinite(s.x)).toBe(true);
    }
  });

  it('handles a three-leg route', () => {
    const s = createSentry(
      {
        id: 's3',
        route: [
          { x: 100, y: 400 },
          { x: 500, y: 380 },
          { x: 900, y: 420 },
        ],
        config: { graceTime: 0 },
      },
      0,
    );
    const n = new NoiseSystem();
    drive(s, n, 30);
    expect(s.x).toBeGreaterThanOrEqual(99);
    expect(s.x).toBeLessThanOrEqual(901);
  });

  it('rejects a route with fewer than two waypoints', () => {
    expect(() => createSentry({ id: 'bad', route: [{ x: 0, y: 0 }] }, 0)).toThrow();
  });
});

describe('state machine', () => {
  it('passes through suspicious on its way to alert', () => {
    const s = makeSentry();
    const n = new NoiseSystem();
    n.emit(s.x, s.y, NoiseLevel.HIGH);
    drive(s, n, 0.4);
    expect(s.suspicion).toBeGreaterThan(0);
    expect([SentryState.SUSPICIOUS, SentryState.ALERT]).toContain(s.state);
  });

  it('investigates the source, then searches, then settles', () => {
    const s = makeSentry({ config: { graceTime: 0, alertSpeed: 400, searchDuration: 1 } });
    const n = new NoiseSystem();
    // Repeated loud events just ahead of it, inside its hearing radius.
    const spotX = s.x + 120;
    const spotY = s.y + 10;
    let guard = 0;
    while (!s.stateHistory.includes(SentryState.SEARCHING) && guard++ < 10) {
      n.emit(spotX, spotY, NoiseLevel.HIGH);
      expect(drive(s, n, 0.3), 'should not be caught while merely raising alarm').toBe(false);
    }

    // It escalated through suspicion to alert, walked to the disturbance,
    // and began sweeping — without a detection.
    expect(s.captured).toBe(false);
    expect(s.stateHistory).toContain(SentryState.SUSPICIOUS);
    expect(s.stateHistory).toContain(SentryState.ALERT);
    expect(s.stateHistory).toContain(SentryState.SEARCHING);
    expect(s.hasTarget).toBe(true);
    expect(s.investigateX).toBeCloseTo(spotX, 3);
    expect(Math.hypot(s.x - spotX, s.y - spotY)).toBeLessThan(40);

    // The player stops touching anything: the water goes still.
    n.reset();
    drive(s, n, 16);
    expect(s.state).toBe(SentryState.PATROLLING);
    expect(s.stateHistory).toContain(SentryState.RECOVERING);
    expect(s.suspicion).toBeLessThan(SENTRY_DEFAULTS.thresholdSuspicious);
  });

  it('suspicion decays when the reef goes quiet', () => {
    const s = makeSentry();
    const n = new NoiseSystem();
    n.emit(s.x, s.y, NoiseLevel.MEDIUM);
    drive(s, n, 0.5);
    const peak = s.suspicion;
    expect(peak).toBeGreaterThan(0.1);
    drive(s, n, 3);
    expect(s.suspicion).toBeLessThan(peak);
  });

  it('completes a detection only at full suspicion', () => {
    const s = makeSentry();
    const n = new NoiseSystem();
    let caught = false;
    for (let i = 0; i < 20 && !caught; i++) {
      n.emit(s.x, s.y, NoiseLevel.CRITICAL);
      caught = drive(s, n, 0.25);
    }
    expect(caught).toBe(true);
    expect(s.captured).toBe(true);
    expect(s.suspicion).toBeGreaterThanOrEqual(SENTRY_DEFAULTS.thresholdCapture);
  });

  it('never reports a detection from quiet work', () => {
    const s = makeSentry();
    const n = new NoiseSystem();
    // A hundred fine adjustments at a respectful distance.
    for (let i = 0; i < 100; i++) {
      n.emit(s.x + 260, s.y, NoiseLevel.LOW);
      const caught = drive(s, n, 0.2);
      expect(caught, `detected on quiet adjustment ${i}`).toBe(false);
    }
    expect(s.suspicion).toBe(0);
  });

  it('ignores sound from beyond its hearing radius however loud', () => {
    const s = makeSentry({ config: { graceTime: 0, hearingRadius: 150 } });
    const n = new NoiseSystem();
    for (let i = 0; i < 30; i++) {
      n.emit(s.x + 400, s.y, NoiseLevel.CRITICAL);
      expect(drive(s, n, 0.2)).toBe(false);
    }
    expect(s.suspicion).toBe(0);
  });

  it('honours the opening grace period', () => {
    const s = makeSentry({ config: { graceTime: 3 } });
    const n = new NoiseSystem();
    n.emit(s.x, s.y, NoiseLevel.CRITICAL);
    drive(s, n, 0.5);
    expect(s.suspicion).toBe(0);
  });

  it('records the states it has been through', () => {
    const s = makeSentry();
    const n = new NoiseSystem();
    n.emit(s.x, s.y, NoiseLevel.HIGH);
    drive(s, n, 1);
    expect(s.stateHistory.length).toBeGreaterThan(0);
    for (const st of s.stateHistory) expect(SENTRY_STATE_LABEL[st]).toBeTruthy();
  });

  it('keeps its state history bounded', () => {
    const s = makeSentry({ config: { graceTime: 0, searchDuration: 0.2 } });
    const n = new NoiseSystem();
    for (let i = 0; i < 200; i++) {
      n.emit(s.x, s.y, NoiseLevel.MEDIUM);
      drive(s, n, 0.4);
      if (s.captured) resetSentry(s);
    }
    expect(s.stateHistory.length).toBeLessThanOrEqual(24);
  });

  it('reset returns it to its first waypoint, fully calm', () => {
    const s = makeSentry();
    const n = new NoiseSystem();
    n.emit(s.x, s.y, NoiseLevel.CRITICAL);
    drive(s, n, 2);
    resetSentry(s);
    expect(s.x).toBe(100);
    expect(s.y).toBe(400);
    expect(s.suspicion).toBe(0);
    expect(s.peakSuspicion).toBe(0);
    expect(s.state).toBe(SentryState.DORMANT);
    expect(s.captured).toBe(false);
  });

  it('reports the loudest awareness in a group', () => {
    const a = makeSentry({ id: 'a' });
    const b = makeSentry({ id: 'b' });
    a.suspicion = 0.3;
    b.suspicion = 0.7;
    const g = groupAwareness([a, b]);
    expect(g.level).toBeCloseTo(0.7, 6);
    expect(g.sentry.id).toBe('b');
  });
});

describe('sentries inside Level 2', () => {
  it('fine adjustments away from the walkway never raise an alarm', () => {
    const level = makeLevel(level2);
    // The Ember filter sits far below the walkway.
    level.select('filter-e');
    for (let i = 0; i < 40; i++) {
      level.retuneSelected(1);
      run(level, 0.35);
      expect(level.phase, `failed on adjustment ${i}`).toBe(Phase.PLAYING);
    }
    expect(level.awareness.level).toBeLessThan(SENTRY_DEFAULTS.thresholdAlert);
  });

  it('repeated coarse adjustments beside the walkway can get the player caught', () => {
    const level = makeLevel(level2);
    // Node C sits just above the walkway; hammer it with fast adjustments.
    level.select('lens-c');
    run(level, 4); // let the grace period lapse and a sentry draw near
    let steps = 0;
    while (level.phase === Phase.PLAYING && steps++ < 400) {
      level.rotateSelected(1, true);
      level.surgePulse();
      run(level, 0.2);
    }
    expect(level.phase).toBe(Phase.DEFEAT);
    expect(level.defeatReason).toBe(DefeatReason.DETECTED);
    expect(level.detectedBy).toBeTruthy();
  });

  it('a restart clears a detection completely', () => {
    const level = makeLevel(level2);
    level.select('lens-c');
    run(level, 4);
    let steps = 0;
    while (level.phase === Phase.PLAYING && steps++ < 400) {
      level.surgePulse();
      run(level, 0.2);
    }
    expect(level.phase).toBe(Phase.DEFEAT);
    level.reset();
    expect(level.phase).toBe(Phase.PLAYING);
    expect(level.detectedBy).toBeNull();
    for (const s of level.sentries) {
      expect(s.captured).toBe(false);
      expect(s.suspicion).toBe(0);
    }
    run(level, 5);
    expect(level.phase).toBe(Phase.PLAYING);
  });

  it('Level 1 has nothing listening, so adjustments stay free', () => {
    const level = makeLevel(level1);
    expect(level.sentries.length).toBe(0);
    level.select('prism-1');
    for (let i = 0; i < 30; i++) level.rotateSelected(1, true);
    run(level, 3);
    expect(level.noise.events.length).toBe(0);
    expect(level.phase).toBe(Phase.PLAYING);
  });
});
