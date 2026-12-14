# Test report

Last run: 2026-12-15, Node 22 on Windows 11, and Node 22 on Ubuntu via GitHub
Actions.

```
npm test
```

## Result

**208 tests across 8 files. All pass. None skipped.**

| File | Tests | Covers |
|---|---:|---|
| `tests/optics.test.js` | 40 | Spectrum model, prism dispersion, mirror reflection, lens collimation, filter blocking, splitter, beam geometry, multi-node routing |
| `tests/tutorial.test.js` | 36 | The tutorial engine, every authored step of both levels, skip, replay, persistence, stuck-card prevention |
| `tests/sentry.test.js` | 27 | Patrol, hearing, the six-state machine, investigation, recovery, capture, restart |
| `tests/levels.test.js` | 24 | Both levels completable, alternative routes, progression, restart integrity |
| `tests/tide.test.js` | 23 | All five barrier phases, warning timing, beam interruption, determinism, restart |
| `tests/locks.test.js` | 22 | Required signatures, missing bands, charge and latch, rejection, explanations |
| `tests/hints.test.js` | 18 | The three hint tiers, contextual accuracy, agreement with the authored solution |
| `tests/history.test.js` | 18 | Undo and redo, snapshot integrity, depth limit, what undo deliberately does *not* rewind |

## The strongest tests

A few of these are worth naming, because they check properties rather than
individual behaviours.

**Hints cannot lie.** `hints.test.js` drives each level to victory by
mechanically following tier-3 hints and nothing else. If a hint ever pointed
somewhere the simulation disagreed with, the level would not open and the test
would fail. This is what keeps the hint system honest as the levels change.

**No tutorial step can wait forever.** `validateSteps()` is run against the
real level data for every level, and checks that each step's gate is reachable:
the target component exists, a rotation gate targets something rotatable, a
move gate targets something movable, a retune gate targets a filter, a
lock-count gate asks for no more locks than the level has. A separate test
drives every authored step of every level to completion the only way a player
could, and asserts the sequence always terminates. This class of bug has
shipped in this project before — a card waited on an event the simulation
never emitted — and it is now impossible to reintroduce without a red test.

**Both levels are completable, more than one way.** `levels.test.js` applies
each authored solution and runs the simulation forward until every required
lock opens, and Level 2 has a second, independent route that is tested the same
way.

**The tide is deterministic.** Barrier phase is resolved from accumulated time
and a phase offset, so `phaseAt(t)` and `phaseAt(t + period)` are compared
across 200 samples rather than relying on frame-by-frame accumulation.

**Undo has a boundary.** `history.test.js` asserts that undo restores rotation,
position and filter tuning exactly — and that it does **not** rewind the tide
cycle or sentry awareness. Quietly rewinding the hazards would turn undo into
a cheat, so that boundary is pinned down by test.

## Bugs found by the tests, and fixed in the code

These were fixed in the implementation, not by weakening the assertion.

1. **A hollow tutorial step.** Level 1 began with the prism already selected,
   so the "click the prism" step was satisfied before the player could act on
   it. Fixed by starting Level 1 with nothing selected.
2. **Sentry alert/search oscillation.** A sentry standing on the noise source
   flipped between alert and searching. `SEARCHING` now only breaks off for
   sound more than 60 units away.
3. **Residual suspicion re-triggered investigation.** `RECOVERING` now
   requires `perceived > 0`.
4. **A tutorial card that could hang forever** (the earlier beat system, since
   replaced wholesale by the validated engine above).

## Bugs found in the browser, and fixed

Found by playing the game, not by the suite.

1. **The render loop threw every frame.** A new import was silently not applied
   by a patch, so `resolveFocus` was undefined; the exception aborted each
   frame after the beams were drawn, which also stopped the tutorial card from
   appearing. Fixed, and the whole import graph is now verified to resolve.
2. **The hint panel covered the inspector.** Both were anchored bottom-left.
   They now share one flex column.
3. **The status strip covered the inspector,** and **toasts covered the status
   strip.** The bottom row is now penned between the two side columns, with
   toasts stacked above the readouts in the same column.
4. **A stray horizontal scrollbar** under the lock roster, because setting only
   `overflow-y: auto` makes a browser compute `overflow-x` as `auto` too.
5. **Overlapping panels at 390 px** once the small-window advisory was
   dismissed. The HUD now flows as one scrollable column below 900 px.

## Manual browser verification

Performed in the Chromium-based browser pane on Windows 11, against both the
dev server and the built bundle.

- Main menu, level select, instructions, audio & accessibility — all buttons
  work, no dead controls.
- Level 1 played from a cleared save: tutorial steps 1–4 walked by hand, each
  gate requiring the real interaction; prism selection, inspector contents,
  wheel rotation, hint escalation 1→2→3; tier-3 hint followed by hand opened
  the lock at exactly the facing it named; level completed; victory screen with
  perfect badge, new-best time and hint count.
- Level 2 played: five locks, main-vs-bonus counts consistent between HUD,
  stage and completion screen; tide barriers sealed a route and the Ember Lock
  reported `SEALED — optical route sealed by a calcifying barrier`; the barrier
  receded and the level completed 4/4 main + 1/1 bonus.
- Sentries: patrol observed, escalation to Suspicious with the investigate
  marker, then Alert and capture; defeat screen explains the cause and gives
  advice.
- Restart: resets locks, timer, adjustments, sentries and tide. Restarting with
  a lock open asks first; "Keep playing" restores input and keeps progress.
- Seven viewports measured for overflow and collisions (see
  [COMPATIBILITY.md](COMPATIBILITY.md)).
- Console clean during normal play.

## What is not covered

- **Audio is dispatched but has never been heard** — no audio output in the
  test environment.
- **No automated DOM/UI test layer.** The UI was checked by hand in a browser;
  the automated suite covers the simulation, the tutorial engine, the hint
  system and history, all of which are headless by design.
- **Only one browser engine has been run.** See
  [COMPATIBILITY.md](COMPATIBILITY.md).
- **No frame-rate measurement** that can be trusted in this environment.
