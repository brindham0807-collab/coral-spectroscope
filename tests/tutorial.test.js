/**
 * Tutorial beat regression tests.
 *
 * The contextual cards are gated on real player actions. A card that
 * waits for a beat nobody can fire would strand the player on a stale
 * hint, so these tests check both that the authored beat names are
 * actually emitted and that every card clears eventually.
 */

import { describe, it, expect } from 'vitest';
import { makeLevel, run } from './helpers.js';
import { level1, level2, LEVELS } from '../src/levels/index.js';

describe('tutorial beats', () => {
  it('every authored beat name is one the simulation actually emits', () => {
    const emitted = new Set();
    for (const data of LEVELS) {
      const level = makeLevel(data);
      // Exercise every action that can mark a beat.
      for (const c of level.components) {
        level.select(c.id);
        if (c.rotatable) level.rotateSelected(1);
        if (c.def.cyclable) level.retuneSelected(1);
        if (c.movable) level.commitMove(c.id, 10);
      }
      for (const name of level.firedBeats) emitted.add(name);
    }

    for (const data of LEVELS) {
      for (const beat of data.tutorial ?? []) {
        if (beat.until === 'beat') {
          expect(emitted, `level ${data.number} beat "${beat.beat}"`).toContain(beat.beat);
        }
      }
    }
  });

  it('level 1 opens on its first card and advances off it with time', () => {
    const level = makeLevel(level1);
    expect(level.currentTutorial.title).toBe('Atoll Node 01');
    run(level, 10);
    expect(level.tutorialIndex).toBeGreaterThan(0);
  });

  it('a beat-gated card clears as soon as the player performs the action', () => {
    const level = makeLevel(level1);
    // Walk to the collimation card (index 2), which waits on 'rotated-lens'.
    level.tutorialIndex = 2;
    level.tutorialTimer = 0;
    expect(level.currentTutorial.until).toBe('beat');

    run(level, 2);
    expect(level.tutorialIndex).toBe(2); // still waiting

    level.select('lens-1');
    level.rotateSelected(1);
    run(level, 0.2);
    expect(level.tutorialIndex).toBe(3);
  });

  it('a beat-gated card still times out, so no card can strand the player', () => {
    const level = makeLevel(level1);
    level.tutorialIndex = 2;
    level.tutorialTimer = 0;
    run(level, 45);
    expect(level.tutorialIndex).toBeGreaterThan(2);
  });

  it('runs out of cards rather than looping', () => {
    const level = makeLevel(level2);
    level.tutorialIndex = level.tutorialBeats.length;
    expect(level.currentTutorial).toBeNull();
    run(level, 5);
    expect(level.currentTutorial).toBeNull();
  });

  it('dismissing a card advances past it immediately', () => {
    const level = makeLevel(level1);
    const before = level.tutorialIndex;
    level.dismissTutorial();
    expect(level.tutorialIndex).toBe(before + 1);
  });

  it('restart returns the tutorial to its first card', () => {
    const level = makeLevel(level1);
    run(level, 12);
    level.tutorialIndex = 3;
    level.reset();
    expect(level.tutorialIndex).toBe(0);
    expect(level.firedBeats.size).toBe(0);
    expect(level.currentTutorial.title).toBe('Atoll Node 01');
  });
});
