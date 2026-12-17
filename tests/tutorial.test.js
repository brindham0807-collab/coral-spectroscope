/**
 * Tutorial regression suite.
 *
 * Covers the engine itself, the authored steps for both levels, and the
 * failure this project has actually shipped before: a card that waits on
 * an event the simulation never emits. `validateSteps` runs against real
 * level data here, so that class of bug cannot reach a build again.
 */

import { describe, it, expect } from 'vitest';
import { makeLevel, run, applySolution, FIXED_DT } from './helpers.js';
import { TutorialEngine, validateSteps, Advance } from '../src/world/TutorialEngine.js';
import { level1 } from '../src/levels/level1.js';
import { level2 } from '../src/levels/level2.js';
import { LEVELS } from '../src/levels/index.js';

const ctx = (over = {}) => ({
  selectedId: null,
  componentById: () => null,
  lockById: () => null,
  activeLocks: 0,
  ...over,
});

describe('authored steps are sound', () => {
  for (const data of LEVELS) {
    it(`${data.id}: every step validates against the real level`, () => {
      const problems = validateSteps(data.tutorialSteps ?? [], data);
      expect(problems, problems.join('\n')).toEqual([]);
    });

    it(`${data.id}: every step has a title, text and advance condition`, () => {
      for (const step of data.tutorialSteps ?? []) {
        expect(step.id, 'id').toBeTruthy();
        expect(step.title, `${step.id} title`).toBeTruthy();
        expect(step.text, `${step.id} text`).toBeTruthy();
        expect(Object.values(Advance)).toContain(step.advance.on);
      }
    });

    it(`${data.id}: an acknowledge step always offers a button label`, () => {
      for (const step of data.tutorialSteps ?? []) {
        if (step.advance.on === Advance.ACKNOWLEDGE) {
          expect(step.cta, `${step.id} needs a cta`).toBeTruthy();
        } else {
          expect(step.hint, `${step.id} needs a hint telling the player what to do`).toBeTruthy();
        }
      }
    });
  }

  it('catches a step that waits on a component the level does not have', () => {
    const bad = [
      { id: 'x', title: 'T', text: 'B', advance: { on: Advance.ROTATE, target: 'ghost-1' } },
    ];
    const problems = validateSteps(bad, level1);
    expect(problems.length).toBe(1);
    expect(problems[0]).toContain('ghost-1');
  });

  it('catches a step that waits on an unreachable interaction', () => {
    // filter-1 is not movable, so a move gate could never be satisfied.
    const bad = [
      { id: 'x', title: 'T', text: 'B', advance: { on: Advance.MOVE, target: 'filter-1' } },
    ];
    expect(validateSteps(bad, level1)[0]).toContain('not movable');
  });

  it('catches a lock-count gate larger than the level', () => {
    const bad = [
      { id: 'x', title: 'T', text: 'B', advance: { on: Advance.LOCK_COUNT, count: 99 } },
    ];
    expect(validateSteps(bad, level1)[0]).toContain('only has');
  });

  it('catches an unknown condition and a missing one', () => {
    expect(
      validateSteps([{ id: 'a', title: 'T', text: 'B', advance: { on: 'teleport' } }], level1)[0],
    ).toContain('unknown advance condition');
    expect(validateSteps([{ id: 'a', title: 'T', text: 'B' }], level1)[0]).toContain(
      'missing advance condition',
    );
  });

  it('catches duplicate step ids', () => {
    const dup = [
      { id: 'same', title: 'T', text: 'B', advance: { on: Advance.ACKNOWLEDGE } },
      { id: 'same', title: 'T', text: 'B', advance: { on: Advance.ACKNOWLEDGE } },
    ];
    expect(validateSteps(dup, level1).some((p) => p.includes('duplicate id'))).toBe(true);
  });
});

describe('engine progression', () => {
  const steps = [
    { id: 'one', title: 'One', text: '…', advance: { on: Advance.ACKNOWLEDGE } },
    { id: 'two', title: 'Two', text: '…', advance: { on: Advance.SELECT, target: 'prism-1' } },
    { id: 'three', title: 'Three', text: '…', advance: { on: Advance.TIMER, seconds: 2 } },
  ];

  it('starts on the first step and reports its position', () => {
    const e = new TutorialEngine(steps);
    e.reset();
    expect(e.current.id).toBe('one');
    expect(e.position).toBe(1);
    expect(e.total).toBe(3);
    expect(e.isComplete).toBe(false);
  });

  it('an acknowledge step does not advance on its own', () => {
    const e = new TutorialEngine(steps);
    e.reset();
    for (let i = 0; i < 600; i++) e.update(FIXED_DT, ctx());
    expect(e.current.id).toBe('one');
  });

  it('advances when the player acknowledges', () => {
    const e = new TutorialEngine(steps);
    e.reset();
    e.acknowledge();
    e.update(FIXED_DT, ctx());
    expect(e.current.id).toBe('two');
  });

  it('a select gate waits for the right component, and ignores the wrong one', () => {
    const e = new TutorialEngine(steps);
    e.reset();
    e.acknowledge();
    e.update(FIXED_DT, ctx());

    e.update(FIXED_DT, ctx({ selectedId: 'lens-1' }));
    expect(e.current.id).toBe('two');

    e.update(FIXED_DT, ctx({ selectedId: 'prism-1' }));
    expect(e.current.id).toBe('three');
  });

  it('a timer gate advances only after its seconds elapse, then completes', () => {
    const e = new TutorialEngine(steps);
    e.goTo(2);
    e.update(1.0, ctx());
    expect(e.isComplete).toBe(false);
    e.update(1.2, ctx());
    expect(e.isComplete).toBe(true);
    expect(e.finishReason).toBe('completed');
  });

  it('honours minTime before any gate can fire', () => {
    const e = new TutorialEngine([
      { id: 'slow', title: 'T', text: '…', advance: { on: Advance.ACKNOWLEDGE }, minTime: 1.5 },
      { id: 'after', title: 'T', text: '…', advance: { on: Advance.ACKNOWLEDGE } },
    ]);
    e.reset();
    e.acknowledge();
    e.update(0.5, ctx());
    expect(e.current.id).toBe('slow');
    e.update(1.2, ctx());
    expect(e.current.id).toBe('after');
  });

  it('a fallback releases a step that is never satisfied', () => {
    const e = new TutorialEngine([
      {
        id: 'stuck',
        title: 'T',
        text: '…',
        advance: { on: Advance.LIT, target: 'nope' },
        fallback: 5,
      },
      { id: 'free', title: 'T', text: '…', advance: { on: Advance.ACKNOWLEDGE } },
    ]);
    e.reset();
    e.update(4.0, ctx());
    expect(e.current.id).toBe('stuck');
    e.update(1.5, ctx());
    expect(e.current.id).toBe('free');
  });

  it('skip ends the whole sequence', () => {
    const e = new TutorialEngine(steps);
    e.reset();
    expect(e.skip()).toBe(true);
    expect(e.isComplete).toBe(true);
    expect(e.finishReason).toBe('skipped');
    expect(e.current).toBeNull();
    expect(e.skip()).toBe(false);
  });

  it('reset replays from the first step', () => {
    const e = new TutorialEngine(steps);
    e.reset();
    e.acknowledge();
    e.update(FIXED_DT, ctx());
    expect(e.current.id).toBe('two');
    e.reset();
    expect(e.current.id).toBe('one');
    expect(e.isComplete).toBe(false);
  });

  it('calls onStep for each step and onComplete once at the end', () => {
    const seen = [];
    let completed = 0;
    const e = new TutorialEngine(
      [
        { id: 'a', title: 'T', text: '…', advance: { on: Advance.ACKNOWLEDGE } },
        { id: 'b', title: 'T', text: '…', advance: { on: Advance.ACKNOWLEDGE } },
      ],
      { onStep: (s) => seen.push(s.id), onComplete: () => completed++ },
    );
    e.reset();
    e.acknowledge();
    e.update(FIXED_DT, ctx());
    e.acknowledge();
    e.update(FIXED_DT, ctx());
    expect(seen).toEqual(['a', 'b']);
    expect(completed).toBe(1);
  });

  it('an empty step list is complete from the start', () => {
    const e = new TutorialEngine([]);
    e.reset();
    expect(e.isComplete).toBe(true);
    expect(e.current).toBeNull();
  });

  it('events only count for the step that is current when they arrive', () => {
    const e = new TutorialEngine([
      { id: 'a', title: 'T', text: '…', advance: { on: Advance.ACKNOWLEDGE } },
      { id: 'b', title: 'T', text: '…', advance: { on: Advance.ROTATE, target: 'prism-1' } },
    ]);
    e.reset();
    e.note('component:rotate', { id: 'prism-1' }); // arrives during step a
    e.acknowledge();
    e.update(FIXED_DT, ctx());
    expect(e.current.id).toBe('b');
    e.update(FIXED_DT, ctx());
    expect(e.current.id, 'the earlier rotate must not satisfy step b').toBe('b');
    e.note('component:rotate', { id: 'prism-1' });
    e.update(FIXED_DT, ctx());
    expect(e.isComplete).toBe(true);
  });
});

describe('the tutorial inside a live level', () => {
  it('level 1 opens on its first step', () => {
    const level = makeLevel(level1);
    expect(level.tutorialStep.id).toBe('objective');
    expect(level.tutorialPosition).toBe(1);
    expect(level.tutorialTotal).toBe(7);
    expect(level.tutorialActive).toBe(true);
  });

  it('the first step holds until acknowledged, however long the level runs', () => {
    const level = makeLevel(level1);
    run(level, 45);
    expect(level.tutorialStep.id).toBe('objective');
  });

  it('acknowledging walks to the select step, which selecting satisfies', () => {
    const level = makeLevel(level1);
    level.acknowledgeTutorial();
    run(level, 0.1);
    expect(level.tutorialStep.id).toBe('select-prism');

    level.select('prism-1');
    run(level, 0.1);
    expect(level.tutorialStep.id).toBe('dispersion');
  });

  it('a real rotation satisfies the rotation step', () => {
    const level = makeLevel(level1);
    level.acknowledgeTutorial();
    run(level, 0.1);
    level.select('prism-1');
    run(level, 0.1);
    expect(level.tutorialStep.id).toBe('dispersion');

    level.rotateSelected(1);
    run(level, 0.1);
    expect(level.tutorialStep.id).toBe('routing');
  });

  it('a retune satisfies the filter step', () => {
    const level = makeLevel(level1);
    level.tutorial.goTo(4);
    expect(level.tutorialStep.id).toBe('filters');
    level.select('filter-1');
    level.retuneSelected(1);
    run(level, 0.1);
    expect(level.tutorialStep.id).toBe('locks');
  });

  it('the final step clears when the first lock opens', () => {
    const level = makeLevel(level1);
    level.tutorial.goTo(6);
    expect(level.tutorialStep.id).toBe('first-lock');
    applySolution(level, level1.solution);
    run(level, 4);
    expect(level.tutorialStep).toBeNull();
    expect(level.tutorialActive).toBe(false);
  });

  it('skipping clears the card for the rest of the level', () => {
    const level = makeLevel(level1);
    level.skipTutorial();
    expect(level.tutorialStep).toBeNull();
    run(level, 20);
    expect(level.tutorialStep).toBeNull();
  });

  it('replay brings the sequence back from step one', () => {
    const level = makeLevel(level1);
    level.skipTutorial();
    expect(level.tutorialStep).toBeNull();
    level.replayTutorial();
    expect(level.tutorialStep.id).toBe('objective');
    expect(level.tutorialPosition).toBe(1);
  });

  it('suppressTutorial starts a returning player with no card at all', () => {
    const level = makeLevel(level1);
    level.suppressTutorial();
    expect(level.tutorialStep).toBeNull();
    expect(level.tutorialActive).toBe(false);
    run(level, 10);
    expect(level.tutorialStep).toBeNull();
  });

  it('restart returns the tutorial to its first step', () => {
    const level = makeLevel(level1);
    level.acknowledgeTutorial();
    run(level, 0.2);
    level.select('prism-1');
    run(level, 0.2);
    expect(level.tutorialStep.id).not.toBe('objective');

    level.reset();
    expect(level.tutorialStep.id).toBe('objective');
    expect(level.tutorialPosition).toBe(1);
  });

  it('level 2 teaches the sentries and the tide before anything else', () => {
    const level = makeLevel(level2);
    const ids = level2.tutorialSteps.map((s) => s.id);
    expect(ids).toContain('sentries');
    expect(ids).toContain('tides');
    expect(ids.indexOf('sentries')).toBeLessThan(ids.indexOf('tides'));
    expect(level.tutorialStep.id).toBe('overview');
  });

  it('level 2 states the bonus objective explicitly', () => {
    const step = level2.tutorialSteps.find((s) => s.id === 'objectives');
    expect(step.text.toLowerCase()).toContain('bonus');
    expect(step.text).toContain('Four locks are required');
  });

  it('no step can outlive the tutorial it belongs to', () => {
    // Drive every level to completion of its sequence by satisfying each
    // gate the only way the player can, and confirm it always terminates.
    for (const data of LEVELS) {
      const level = makeLevel(data);
      let guard = 0;
      while (level.tutorialActive && guard++ < 50) {
        const step = level.tutorialStep;
        const adv = step.advance;
        if (adv.on === Advance.ACKNOWLEDGE) level.acknowledgeTutorial();
        else if (adv.on === Advance.SELECT) level.select(adv.target);
        else if (adv.on === Advance.ROTATE) {
          level.select(adv.target);
          level.rotateSelected(1);
        } else if (adv.on === Advance.RETUNE) {
          level.select(adv.target);
          level.retuneSelected(1);
        } else if (adv.on === Advance.LOCK_COUNT) {
          applySolution(level, data.solution);
          run(level, 5);
        } else {
          level.tutorial.skip();
        }
        run(level, 0.2);
      }
      expect(level.tutorialActive, `${data.id} tutorial never finished`).toBe(false);
      expect(guard, `${data.id} needed too many actions`).toBeLessThan(50);
    }
  });
});
