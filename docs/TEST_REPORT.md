# Coral Spectroscope — gameplay test report

Date of this run: **14 December 2026**
Environment: Windows 11, Node v22.16.0, npm 11.6.2, Vite 8.4.3, Vitest 5.1.2.

This report states what was actually exercised. Where something was **not**
tested, it says so.

---

## 1. Automated regression suite

```
$ npm test

 ✓ tests/locks.test.js     (22 tests)
 ✓ tests/optics.test.js    (40 tests)
 ✓ tests/tutorial.test.js   (7 tests)
 ✓ tests/sentry.test.js    (27 tests)
 ✓ tests/levels.test.js    (24 tests)
 ✓ tests/tide.test.js      (23 tests)

 Test Files  6 passed (6)
      Tests  143 passed (143)
   Duration  ~0.7 s
```

Nothing is skipped, marked `.todo`, or conditionally excluded. The suite runs in
the Node environment against the real simulation modules — no mocks, no DOM.

### Optical simulation (`optics.test.js`, 40 tests)

| Area | Covered |
|---|---|
| Spectrum model | bitmask round-trips, band metadata, `describeMask`, unknown band throws |
| Prism dispersion | white light yields exactly 7 beams; green leaves along the facing; the fan equals `PRISM_FAN`; rotating the prism rotates the whole rainbow; a single-band input refracts to one beam |
| Mirror reflection | equal-and-opposite at 135° (+90°) and 225° (−90°); up→right at 45°; the dark back face absorbs; the spectrum is preserved; reflection starts at the exact strike point |
| Lens | output is along the lens axis regardless of entry direction; two different entry directions merge; emission is from the lens centre |
| Filter | only the pass-band continues; a zero result terminates the beam; direction is unchanged; all 13 presets produce valid masks |
| Splitter | one transmitted and one reflected beam; intensity halves; can feed two locks |
| Occlusion | a barrier blocks only while occluding; partial growth blocks only the covered span; coral absorbs; nearest hit wins; beams terminate at the bounds |
| Safety | intensity floor; two facing mirrors cannot trap a beam; a prism sealed in a box terminates; identical input gives an identical trace |

Five of these tests failed on their first run. In every case the test's
expectation was wrong and the simulation was right; the actual reflection
behaviour was measured with a throwaway script before any expectation was
changed. No simulation code was altered to make them pass.

### Locks (`locks.test.js`, 22 tests)

Signature satisfaction, tolerated extras, `rejectExtra`, forbidden bands,
distinct glyphs and silhouettes per element, unknown element throws; charging,
latching, bleed-on-interruption, latched locks staying open, activation reported
exactly once, the rejected state; and a player-facing explanation for **every**
state — missing bands, no light, sealed route, too faint, forbidden band, exact
match.

### Sentries (`sentry.test.js`, 27 tests)

Noise: silent actions emit nothing; louder events carry further; distance
attenuation; a low adjustment is inaudible beyond ~100 units; events expire; the
event cap holds; objects are recycled; tier naming.

State machine: escalation through each state; investigate → search → settle;
decay; detection only at full suspicion; **100 consecutive quiet adjustments
never trigger detection**; sound beyond the hearing radius is ignored however
loud; the spawn grace period; bounded history; reset; group awareness.

Level 2 integration: fine adjustments far from the walkway never alarm anyone;
repeated coarse adjustments plus a surge beside the walkway do reach
`DEFEAT / DETECTED`; restart clears a detection; Level 1 emits no noise at all.

Two genuine AI bugs were found here and fixed in the AI, not in the tests: an
alert/searching oscillation when a sentry stood on the noise source, and
residual suspicion re-triggering an investigation with no live sound.

### Tide barriers (`tide.test.js`, 23 tests)

All five states in order with correct labels; `phaseAt` boundaries and wrap;
cycle learnability (`phaseAt(t)` is exactly `phaseAt(t + period)`); the same
state sequence every cycle; phase offsets stagger the gates; a dormant barrier
never closes. Coverage is monotonic within a state; no blocking during the
warning; occlusion past the threshold; exactly one seal and one clear per cycle;
the block rectangle lands on the correct side for all four growth directions.
HUD countdowns. Level 2 integration: the optical simulation responds on the very
step a gate seals; a sealed route is explained to the player in words; every
gate reopens; every gate warns before sealing on every cycle; restart resets all
timers.

One test was rewritten during development: comparing two full periods stepped at
`dt = 1/60` drifted because 1/60 is not exact in binary, so the test now compares
`phaseAt` directly across 200 samples plus a separate state-sequence test.

### Levels (`levels.test.js`, 24 tests)

Data integrity for both levels (ids, bounds, sources, locks, components,
objective, authored solution present; a first frame builds and traces; unique
ids; **no two aperture components overlap**; no lock sits on a component).

Level 1: starts unsolved; is completable with the authored solution; green
reaches Verdant and blue+cyan reach Azure; no sentries or barriers; the mistuned
filter is specifically what holds Azure shut; a misaligned prism starves both
locks.

Level 2: starts unsolved; completable within 70 s; the optional Tidal lock opens;
**the bypass mirror route also satisfies the Violet lock** (so the level has two
real solutions); the upper grating resolves onto three distinct nodes carrying
exactly `0b0000011`, `0b0001100` and `0b0110000`; the lower grating onto
`0b0000110` and `0b1100000`; it has sentries, barriers, two sources and five
locks; it is mechanically distinct from Level 1; no required lock is ever
permanently sealed.

Restart hygiene: every field resets; the level is still completable after four
restarts; segment counts are identical across five restarts.

Determinism: two identical runs produce identical trajectories.

### Tutorial (`tutorial.test.js`, 7 tests)

Every beat name a level waits on is one the simulation actually emits; the first
card shows and advances; a beat-gated card clears when the player performs the
action; a beat-gated card also times out so no card can strand the player;
cards run out rather than looping; dismissal advances; restart returns to the
first card.

This file was added after a real bug: Level 1's third card waited on a beat
named `rotated-lens`, but the simulation only emitted `rotated`. The card would
have hung forever. `LevelState` now emits both `rotated` and `rotated-<kind>`
(and the same for moves and retunes), and every beat-gated card has a 40 s
fallback.

---

## 2. Production build

```
$ npm run build
vite v8.4.3 building client environment for production...
✓ 41 modules transformed.
dist/index.html                   1.17 kB │ gzip:  0.66 kB
dist/assets/index-*.css          13.66 kB │ gzip:  3.73 kB
dist/assets/index-*.js          133.75 kB │ gzip: 42.13 kB
✓ built in ~80 ms
```

Build location: **`G:\Reena_Game\coral-spectroscope\dist\`**
(`dist/index.html` plus `dist/assets/`). Asset paths are relative (`base: './'`),
so the bundle can be served from any path. `npm audit` reports **0
vulnerabilities**.

---

## 3. Browser verification — what was actually done

**Tested in:** the Chromium-based browser pane built into the Claude desktop
app, against both the Vite dev server (`localhost:5173`) and the built bundle
served by `vite preview` (`localhost:4173`).

**Not tested:** Firefox, Safari, Edge, any mobile browser, and any physical
device other than this Windows 11 machine. No claim is made about them. The code
avoids Chrome-only APIs (`ctx.roundRect` and `ctx.letterSpacing` were both
removed in favour of portable equivalents) but that is a precaution, not a
verified result.

### Checks performed in the browser

| # | Check | Result |
|---|---|---|
| 1 | Page loads; main menu renders with the animated reef backdrop | pass |
| 2 | Console errors on load, during play, and on every screen | none at any point |
| 3 | Mouse: click selects a component; the inspector updates | pass |
| 4 | Mouse: wheel rotates the selected component; the beams move with it | pass (prism 35° → 30°) |
| 5 | Level 1 reaches victory; both locks latch; toasts and the restoration animation play | pass |
| 6 | Victory panel shows time, adjustments, loud actions and locks; Continue advances to Level 2 | pass |
| 7 | Level 2 loads with 5 locks, 3 gates, 2 sentries, and the full status strip | pass |
| 8 | Level 2 reaches victory with all 5 locks including the bonus Tidal lock | pass |
| 9 | Campaign victory panel ("The Reef Remembers") appears after Level 2 | pass |
| 10 | Progress persists: both shelves show "✓ Restored" after a page reload | pass |
| 11 | Sentry alert state renders (red sentry, alarm wash, HUD "Alert"), then capture | pass |
| 12 | Defeat panel explains the capture and offers Restart / Return to Menu | pass |
| 13 | Restart from the defeat panel returns a completely clean level (0/4 locks, 0:00, Calm, Still water, all locks dormant, tutorial back to card 1) | pass |
| 14 | `P` pauses; the pause panel shows live stats; Resume works | pass |
| 15 | Controls sheet opens from the pause panel and lists every binding | pass |
| 16 | Level select lists both shelves with their completion state | pass |
| 17 | Instructions screen renders, including the spectrum chips | pass |
| 18 | Audio settings: mute switch toggles, is announced to the live region, and persists to `localStorage` | pass |
| 19 | Production bundle (`vite preview`) behaves identically to the dev server | pass |
| 20 | Layout at 1440×900 and at 800×540 — no panel overlaps a beam path or another panel | pass after two fixes |

### Issues found in the browser and fixed

1. **The tutorial card overlapped the lock rail.** `.tutorial-box` was centred
   with `transform: translateX(-50%)`, which the `rise-in` keyframe cancelled
   because that animation also animates `transform`. Replaced with auto-margin
   centring and a width clamped so the card can never grow into the rail.
2. **Menu cards rendered as an opaque light sheet.** A translucent,
   backdrop-filtered `.cs-panel` that is *itself* a scroll container is
   composited as an opaque surface by Chromium. Scrolling now happens on an
   inner element (`.menu-scroll`, `.rail-scroll`) and the panel stays a plain
   translucent box. Confirmed by isolating the cause in the live page before
   changing any source.
3. **Barrier toast read "Ember Channel has sealed its channel."** Reworded.
4. **`color-scheme: dark`** added so scrollbars and native range controls are
   drawn dark rather than light against the UI.

### Not verified

- **Frame rate.** The browser pane runs as a background page while it is not on
  screen, so `requestAnimationFrame` is throttled (the readout showed ~4 fps for
  that reason, not because of the game). No trustworthy FPS measurement was
  taken, and none is claimed. What *is* verified by construction and by test:
  the fixed-step loop decouples simulation from frame rate, particles are capped
  at 420 with slot recycling, static layers are baked once per level, and
  segment counts are identical across five restarts.
- **Audio output.** The Web Audio graph is built and every cue is wired to a
  simulation event, and the unlock-on-gesture path runs, but no one listened to
  the result in this environment. Sound was not heard, only dispatched.
- **Other browsers and devices**, as stated above.

---

## 4. Screenshots

All in `docs/screenshots/`, captured from the running game in the browser pane
(JPEG, 800 px wide; the 1440×900 viewport captures are downscaled by the pane).

| File | What it shows |
|---|---|
| `01-main-menu.jpg` | Title screen with the animated reef backdrop |
| `02-level-select.jpg` | Level select, both shelves restored |
| `03-level1-start.jpg` | Level 1 unsolved — the prism fan reaching nothing |
| `04-level1-solved.jpg` | Level 1 solved — both locks open, coral grown |
| `05-level1-victory.jpg` | Level 1 victory panel |
| `06-level2-start.jpg` | Level 2 unsolved — gates, sentries, five locks |
| `07-level2-solved.jpg` | Level 2 solved — all five locks including the bonus |
| `08-level2-sentry-alert.jpg` | A sentry at full alert, alarm wash on the stage |
| `09-defeat-screen.jpg` | Defeat panel with its explanation |
| `10-campaign-victory.jpg` | Campaign victory panel |
| `11-controls.jpg` | Controls sheet |
| `12-instructions.jpg` | Instructions screen |
| `13-audio-settings.jpg` | Audio and accessibility settings |

**No gameplay video was recorded.** The environment offers still captures only;
rather than claim a recording, there is none.
