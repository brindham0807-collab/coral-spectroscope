<div align="center">

# Coral Spectroscope

**Separate light into its seven bands and feed each elemental lock the exact
signature it absorbs — while sound-sensitive guardians patrol the walkway and
calcifying barriers seal your routes behind you.**

[![Play](https://img.shields.io/badge/▶_Play-reena32.github.io-4fe3d0?style=for-the-badge)](https://reena32.github.io/coral-spectroscope/)

[![Tests](https://img.shields.io/badge/tests-208_passing-4ce36e)](docs/TEST_REPORT.md)
[![Build](https://github.com/reena32/coral-spectroscope/actions/workflows/deploy.yml/badge.svg)](https://github.com/reena32/coral-spectroscope/actions/workflows/deploy.yml)
[![Dependencies](https://img.shields.io/badge/runtime_deps-0-4fe3d0)](package.json)
[![Licence](https://img.shields.io/badge/licence-MIT-9b8cff)](LICENSE)

![Coral Spectroscope](docs/screenshots/10-level2-overview.jpg)

</div>

---

## What this is

A 2D optical physics puzzle, built on HTML5 Canvas with no game engine and no
runtime dependencies. You operate an ancient atoll-current spectroscope sunk
into a living bioluminescent reef: white light pours in from the intake, and
your job is to take it apart and deliver the right wavelengths to the right
places.

The optics are real in the sense that matters for a puzzle: a deterministic
ray tracer over a seven-band spectral model, where every question — does this
beam reach that lock, which bands survive this filter, what is this prism
aiming at — is exact integer arithmetic. **The beam you see is the beam the
simulation computed.** There are no decorative light paths.

The reef is not passive. On the second shelf, guardians on the central walkway
listen for the noise your adjustments make, and calcifying tide barriers grow
across your optical corridors on a fixed cycle. A route that worked a moment
ago can be sealed, and you will have to find another one or wait.

## The mechanic

### Seven bands

White light is all seven at once:

| | Violet | Blue | Cyan | Green | Yellow | Orange | Red |
|---|---|---|---|---|---|---|---|
| **nm** | 410 | 460 | 495 | 530 | 575 | 605 | 660 |

Internally each band is one bit, so a beam's colour content is an integer and
a lock's requirement is a bitmask test. Nothing drifts, and the same inputs
always give the same result.

### The instruments

| Instrument | What it does |
|---|---|
| **Prism** | Re-emits the full spectrum as a 34° fan along its facing. Green leaves straight ahead, violet trails counter-clockwise, red clockwise. Rotating it aims the whole rainbow. |
| **Lens** | Collimates. Everything entering the aperture leaves along the lens axis, spectrum intact — so a lens placed between two adjacent bands of a fan catches exactly that pair. |
| **Mirror** | Reflects off its bright face at an equal angle. Light striking the dark back face is absorbed. |
| **Filter** | Passes only the bands it is tuned to. Retune with `Q` / `E`. |
| **Splitter** | Sends one beam straight on and reflects a second copy. |

### Elemental locks

Each lock absorbs one signature and nothing else.

| Lock | Requires |
|---|---|
| Azure | Blue + Cyan |
| Verdant | Green |
| Solar | Yellow + Orange |
| Violet | Violet + Blue |
| Ember | Orange + Red |
| Tidal | Cyan + Green + Yellow |

A lock tells you exactly where it stands: the bands it needs, the bands it is
receiving, what is missing, and a sentence explaining why it is still dark —
`No light reaching the aperture`, `Optical route sealed by a calcifying
barrier`, `Signature matched — lock is open`. A lock charges only while its
full signature is present, then latches open.

![Locks open on the first shelf](docs/screenshots/08-level1-locks-open.jpg)

### Noise and the guardians

Every adjustment makes a sound, and how far it carries tells you how risky it
was:

| Action | Carries |
|---|---|
| Selecting or inspecting | Nothing at all |
| A fine turn | ~95 units |
| A coarse turn (with `Shift`) | ~225 units |
| An intake surge (`F`) | ~335 units |

Sentries escalate through **dormant → patrolling → suspicious → alert →
searching → recovering**. They investigate where the sound came from rather
than teleporting to you, and awareness decays if you let it. Being caught is
always the result of a chain you could see coming.

![Sentries on the walkway](docs/screenshots/12-level2-sentries-noise.jpg)

### Tide barriers

Barriers cycle **open → warning → closing → blocked → receding** on a
deterministic timer, with the countdown shown on the barrier itself and in the
status bar. A blocked corridor stops light dead — the beam gets a coral cross
where it dies, and any lock downstream says so.

![A route sealed by a barrier](docs/screenshots/11-level2-tide-sealed.jpg)

## The levels

### Shelf 01 — The First Dispersion

A quiet shelf with no hazards, built to teach. One intake, one prism, a
collimating lens, a mirror and a filter; two locks. An interactive seven-step
tutorial walks you through dispersion, routing, filtering and absorption
signatures — and each step waits for you to actually do the thing before it
moves on.

**Objective:** open both locks.

![The tutorial on the first shelf](docs/screenshots/05-level1-tutorial-step1.jpg)

### Shelf 02 — The Silent Current

A deeper shelf, and a different game. Two intakes feed two grating prisms,
each resolving its spectrum onto a bank of collection nodes. Guardians patrol
the walkway between them. Three tide barriers cycle across the corridors.

**Main objective:** four locks — Violet, Solar, Azure, Ember.
**Bonus objective:** the Tidal Lock, which wants Cyan + Green + Yellow at once.
**Perfect reading:** all five.

The Ember route runs through a barrier that seals on a cycle, so a
configuration that satisfies every lock will still go dark periodically —
you either time it or route around it. That is the level's central idea, and
it is why it is not simply a bigger version of the first.

![Campaign victory](docs/screenshots/13-campaign-victory.jpg)

## Getting help

Three tiers, escalating only as far as you ask:

1. **Direction** — "Verdant Lock is still missing Green."
2. **Reasoning** — why it is missing, and which part of the chain to look at.
3. **The answer** — the exact component, the exact adjustment, with the
   component ringed on screen.

Hints are computed from the live puzzle and from the same authored solution
the test suite uses to prove each level completable, so a hint cannot tell you
something the simulation disagrees with.

![A tier-three hint](docs/screenshots/07-level1-hint-tier3.jpg)

## Controls

| Action | Mouse | Keyboard |
|---|---|---|
| Select / inspect | Click a component | `Tab`, `↑` `↓`, `1`–`9` |
| Rotate | Mouse wheel | `←` `→` (hold `Shift` for a coarse, louder turn) |
| Move | Drag a movable component | — |
| Retune a filter | — | `Q` / `E` |
| Intake surge | — | `F` |
| Undo / redo | `↶` `↷` buttons | `Z` / `X`, or `Ctrl`/`Cmd`+`Z` |
| Hint | **Hint** button | `G` |
| Tutorial: next | **Next** on the card | `N` |
| Cancel selection | Click empty water | `Escape` |
| Pause · Restart · Mute · Controls | The HUD buttons | `P` · `R` · `M` · `H` |

Full table, including accessibility notes: **[docs/CONTROLS.md](docs/CONTROLS.md)**

## Running it

Requires Node 18 or newer.

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually `http://localhost:5173`).

### Production build

```bash
npm run build     # → dist/
npm run preview   # serve the built bundle locally
```

The build is a static bundle — 154 kB of JavaScript, 18 kB of CSS and a 2 kB
HTML shell, **about 54 kB gzipped in total** — with no backend and nothing
fetched at runtime.

### Tests

```bash
npm test
```

**208 tests across 8 files, all passing.** They run headlessly against the
simulation — no browser needed — and the same suite runs on Ubuntu with Node
22 on every push. Full breakdown, including the bugs the tests caught:
**[docs/TEST_REPORT.md](docs/TEST_REPORT.md)**

## Architecture

```
src/
  core/      shell, fixed-step loop, math, seeded RNG
  optics/    spectrum model, components, ray tracer, lock validation
  world/     level state, tutorial engine, hints, history, sentries, noise, tides
  render/    canvas layers — background, beams, instruments, locks, creatures
  ui/        HUD, menus, overlays, tutorial card
  input/     events → named intents
  levels/    level data (geometry, solutions, tutorial steps)
```

Two rules hold the design together: **the simulation never reads the
renderer** (so it runs headlessly, and the drawn beam is necessarily the
simulated one), and **optics are integer arithmetic** (so nothing drifts and
tests can assert exact band sets). Rendering is on `requestAnimationFrame`;
simulation is on a fixed `1/60` accumulator, so gameplay timing does not vary
with frame rate.

Details: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**

## Built with

- **HTML5 Canvas 2D** — all art drawn procedurally in code; no image assets
- **Web Audio API** — the entire soundscape synthesised at runtime; no audio files
- **JavaScript ES Modules** — no framework
- **[Vite](https://vite.dev)** 8 — dev server and bundler
- **[Vitest](https://vitest.dev)** 5 — test runner

Zero runtime dependencies. `npm audit`: 0 vulnerabilities.

## Accessibility

- Every action has both a mouse and a keyboard path; focus rings throughout.
- **No critical information is carried by colour alone** — bands are labelled
  (`VI BL CY GR YE OR RD`), lock states are written in words, and the beam
  direction chevrons are shapes, not hues.
- Reduced motion follows your system preference and can be toggled in-game.
- Independent master / ambience / effects volumes, and immediate mute.
- Status and tutorial text is announced through a polite live region.

## Browser support

Honestly scoped: **Chromium on Windows 11 is the only browser this has
actually been run in**, along with the automated suite on Ubuntu. Firefox,
Safari and Edge are expected to work — the code uses only baseline Canvas 2D
and Web Audio — but have not been tested. Seven viewports from 1920 × 1080
down to 390 × 844 were measured for overflow and layout collisions.

The game is built for mouse and keyboard; touch input is not implemented, and
narrow or portrait windows get a dismissible advisory rather than a pretend
mobile layout.

Including what was *not* verified: **[docs/COMPATIBILITY.md](docs/COMPATIBILITY.md)**

## Deployment

Pushing to `main` runs the test suite, builds, and — only if the tests pass —
publishes `dist/` to GitHub Pages via `.github/workflows/deploy.yml`. A failing
test blocks the release rather than reaching the live site.

Live at **[reena32.github.io/coral-spectroscope](https://reena32.github.io/coral-spectroscope/)**.

## Screenshots

All images in [`docs/screenshots/`](docs/screenshots/) are captures of the
current build.

| | |
|---|---|
| ![Main menu](docs/screenshots/01-main-menu.jpg) **Main menu** | ![Level select](docs/screenshots/02-level-select.jpg) **Reef shelves** |
| ![Inspector](docs/screenshots/06-level1-prism-inspector.jpg) **Component inspection** | ![Victory](docs/screenshots/09-level1-victory.jpg) **Shelf restored** |
| ![Defeat](docs/screenshots/14-defeat.jpg) **Caught** | ![Controls](docs/screenshots/16-controls.jpg) **Controls** |

## Changelog

**[docs/RELEASE_NOTES.md](docs/RELEASE_NOTES.md)** — the current release is
v1.1.0, a refurbishment that added the interactive tutorial, the hint system,
undo, and a full responsive layout, while leaving the optical simulation and
both puzzles untouched.

## Status and known limitations

Complete and playable end to end. Both levels can be finished, both have
working victory and failure states, every visible button does something, and
there are no placeholder screens or TODO markers in the build.

Known limits, stated plainly:

- Only one browser engine has been run (see above).
- **The audio has never been heard.** The graph builds and every cue is wired
  to a simulation event, but the development environment has no audio output,
  so playback was dispatched and never listened to.
- No trustworthy frame-rate measurement — the test environment throttles
  animation frames, so no FPS figure is claimed.
- Touch is not supported.
- There is no automated UI test layer; the interface was verified by hand in a
  browser, while the simulation, tutorial, hints and history are covered by
  the automated suite.

## Credits and licence

Designed and built as an original work. All art is drawn procedurally on
canvas and all audio is synthesised at runtime — there are no third-party
assets of any kind, so there are no asset licences to honour.

Created by **Reena K**. Released under the [MIT Licence](LICENSE).
