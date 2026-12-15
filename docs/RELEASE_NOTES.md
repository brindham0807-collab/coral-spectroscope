# Release notes

## v1.2.0 — The Manual (2026-12-15)

A documentation release. No gameplay, optics, level geometry or balance
changed; the simulation is untouched.

### The Complete Player Guide

A 26-page illustrated PDF manual —
[`docs/player-guide/Coral-Spectroscope-Complete-Player-Guide.pdf`](player-guide/Coral-Spectroscope-Complete-Player-Guide.pdf) —
built from [`PLAYER-GUIDE.md`](player-guide/PLAYER-GUIDE.md) by
`scripts/build-player-guide.py`. Twelve sections: the objective, the seven
bands, every instrument, controls, reading a lock, both full walkthroughs,
sentry survival, tide strategy, tips, troubleshooting and completion. Dark
reef styling, a drawn cover, a two-pass table of contents, running page
numbers, callout boxes, quick-reference tables, a spectral diagram and a tide
timeline drawn from the real phase durations, and nine screenshots of the
current build.

**Both walkthroughs were executed, not reasoned about.** They are held in
`tests/walkthrough.test.js` as literal action lists and replayed through the
simulation on every test run.

### How to Play, in the game

A new main-menu screen presents the same material as collapsible sections,
with **Read online** and **Download PDF** buttons. The PDF is committed once
and published by a small Vite plugin that serves it in development and emits
it into the bundle at build time, so the site and the repository cannot drift
apart.

The small-window advisory no longer covers the menus. It is about playing the
puzzle, which needs width; the guide is ordinary reading and now works down to
a 375 px viewport.

### Corrections

The README described the bonus Tidal Lock as needing Cyan + Green + Yellow.
The level data asks for **Cyan + Green**. The documentation was wrong, not the
game. A coarse-turn noise radius printed as ~225 units is **224**.

### Tests

208 → **253**, in ten files. `tests/walkthrough.test.js` (15) proves both
published solutions finish the levels and measures the figures the guide
quotes; `tests/guide.test.js` (30) checks the published text still matches
what that test executes. `npm run guide:verify` inspects the built PDF.

---

## v1.1.0 — The Understandable Reef (2026-12-15)

A refurbishment release. The optical simulation, the level geometry and both
puzzles are unchanged — the deterministic 7-band model that the whole game
rests on was deliberately left alone. What changed is everything around it:
how the game teaches itself, how it explains its own state, and how it
behaves at sizes other than "wide desktop".

### Added

**An interactive tutorial.** Seven steps on Level 1, five on Level 2. Steps
gate on real interactions — selecting the prism, rotating it, retuning a
filter — and will not advance until the player actually does the thing. The
engine is headless and tested, and `validateSteps()` refuses a step whose gate
the level could never fire. Skip, replay from the pause screen, and a
remembered "already seen" per level.

**A three-tier hint system.** Press Hint (or `G`) to escalate: tier 1 names
the lock and its missing bands, tier 2 explains the optics without giving the
number, tier 3 states the exact adjustment and rings the component. Tier 3 is
derived from the same authored solution the level tests prove completable, and
a test drives both levels to victory by following tier-3 hints alone.

**Undo and redo.** `Z` / `X`, or the `↶` `↷` buttons, or the platform
shortcuts. A whole drag is one step. Undo rewinds your adjustments and
deliberately not the tide cycle or sentry awareness.

**Contextual highlighting on the canvas.** A pulsing ring with corner ticks
and a travelling chevron marks whatever the tutorial or an open hint is
talking about — cyan for the tutorial, amber for a hint.

**Richer lock and component panels.** Each lock now shows its required bands,
what it has received, what is missing, its state in words, and a sentence
saying why it is not open. Selecting a component gives its type, facing,
spectrum, behaviour and what you can do to it.

**Main and bonus objectives, stated everywhere.** The objective line, the
restoration readout and the completion screen all now read the same:
`main 3/4 · bonus 1/1`. A perfect run gets its own badge.

**Completion statistics and best times.** Time, main objectives, bonus
objective, adjustments, hints used, loud actions and peak awareness, with a
persisted per-level best and a "new best" marker.

**A restart confirmation** — but only when restarting would actually lose open
locks. An untouched level still restarts instantly.

**A small-window advisory** for narrow or portrait windows, dismissible, with
a usable single-column layout behind it.

**Direction chevrons and blocked-route markers on beams.** Direction is now
readable without animation, and a beam stopped by a barrier gets an explicit
cross rather than only a scatter.

### Changed

- Level 1 now starts with nothing selected. It previously began with the prism
  pre-selected, which silently satisfied the tutorial's "click the prism" step
  before the player could.
- The HUD's bottom row is penned between the side columns, and toasts stack
  above the status readouts instead of over them.
- The hint panel and the component inspector share one bottom-left column.
- The controls sheet documents undo, redo, hints and the tutorial.
- A full responsive ladder replaces two ad-hoc breakpoints.
- `package.json` has declared MIT since the first release; this release adds
  the `LICENSE` file that was missing to back that claim.

### Fixed

- A render-loop exception that aborted every frame after the beams were drawn,
  which also prevented the tutorial card from appearing.
- A sentry oscillating between alert and searching when standing on the noise
  source.
- Residual suspicion re-triggering an investigation after recovery.
- A stray horizontal scrollbar under the lock roster.
- Panels overlapping at 390 px once the advisory was dismissed.

### Tests

143 → **208**, across 6 → 8 files. The 7 old tutorial tests were replaced by
36 against the new engine; every other pre-existing test was kept and still
passes.

---

## v1.0.0 — First release

The complete two-level game: deterministic 7-band optical simulation; prism,
lens, mirror, filter and splitter; six elemental lock types; sound-sensitive
sentries with a six-state AI; calcifying tide barriers on a deterministic
cycle; procedural Web Audio soundscape; menus, HUD and overlays; keyboard and
mouse control; 143 automated tests.
