# Coral Spectroscope

An optical dispersion puzzle set inside living bioluminescent reef shelves.

You operate an ancient **atoll-current spectroscope network**: a chain of prisms,
lenses, mirrors, filters and splitters embedded in the coral. Incoming white
light carries all seven spectral bands at once. Your job is to separate those
bands and deliver the right combination to each elemental absorption lock —
without waking the sound-sensitive sentries that patrol the central walkway, and
while calcifying tide barriers periodically seal your optical routes.

Two complete levels, built with HTML5 Canvas 2D, ES modules and the Web Audio
API. No game engine, no art assets, no runtime dependencies.

**[Play it in your browser](https://reena32.github.io/coral-spectroscope/)** —
deployed from `main` on every push, no install required.

![Main menu](docs/screenshots/01-main-menu.jpg)

---

## Running the game

```bash
npm install
npm run dev          # http://localhost:5173
```

Build a production bundle and preview it:

```bash
npm run build        # emits dist/
npm run preview      # serves dist/ on http://localhost:4173
```

Run the automated regression suite:

```bash
npm test             # vitest run — 143 tests
npm run test:watch
```

The build is a fully static bundle (`dist/`) with relative asset paths, so it can
be opened from any static host or sub-path. There is no backend.

---

## How to play

### The spectrum

Light is modelled as seven discrete bands:

| Band | Violet | Blue | Cyan | Green | Yellow | Orange | Red |
|---|---|---|---|---|---|---|---|
| Code | VI | BL | CY | GR | YE | OR | RD |

White light is all seven at once.

### The instruments

| Component | What it does |
|---|---|
| **Prism** | Re-emits the full spectrum as a 34° fan along its facing. Green leaves straight ahead; violet trails counter-clockwise, red clockwise. Rotating the prism aims the whole rainbow. |
| **Lens** | Collimates. Anything entering the aperture leaves along the lens axis from the lens centre, spectrum intact. Place a lens on the bisector between two neighbouring bands and it catches exactly that pair. |
| **Mirror** | Reflects off its bright face at an equal and opposite angle. Light striking the dark back face is absorbed. Some mirrors can be dragged inside their mount. |
| **Filter** | Passes only the bands it is tuned to. Thirteen pass-band presets; cycle them with `Q` / `E`. |
| **Splitter** | Sends one beam straight on and reflects a second copy, each at half intensity. |

### Absorption locks

Each lock lists a required signature. A ring of seven wavelength cells around the
lock shows, **without relying on colour**:

- a bright ring — a band this lock requires
- a filled cell — a band it is currently absorbing
- a hollow amber pip — a required band still missing
- a crossed cell — a band this lock refuses

The HUD rail repeats all of that as text, plus the plain-language reason a lock
is not opening ("Needs Cyan. Currently absorbing Blue.", "Optical route sealed by
a calcifying barrier."). A lock charges only while its full signature is present,
then latches open for good.

### The living reef (Level 2)

**Sentries** patrol the central walkway and listen. Every adjustment you make
emits a disturbance whose radius scales with how loud it was:

| Action | Loudness | Carries roughly |
|---|---|---|
| Inspect / select | silent | — |
| Fine adjustment | low (0.22) | 95 units |
| Coarse adjustment (hold `Shift`) | medium (0.52) | 224 units |
| Intake surge (`F`) | high (0.78) | 335 units |

A sentry escalates through **Dormant → Patrolling → Suspicious → Alert →
Searching → Recovering**, showing its awareness arc the whole way, and only
captures you at full suspicion. Quiet work far from the walkway is always safe.

**Calcifying tide barriers** run a fixed, readable cycle — **Open → Warning →
Closing → Blocked → Receding** — with a countdown in the HUD. When a barrier
seals, light stops at it immediately and the locks behind it say so. Level 2 is
designed so that at least one otherwise-valid route is interrupted on the cycle,
and there is a second way through.

### Controls

Every action has a mouse alternative.

| Action | Input |
|---|---|
| Select / inspect | Click a component · `Tab` or `↑ ↓` to cycle · `1`–`9` by index |
| Rotate | Mouse wheel · `←` `→` (hold `Shift` for a coarse, louder turn) |
| Move | Drag a movable component inside its mount |
| Retune a filter | `Q` / `E` |
| Intake surge | `F` |
| Confirm / report | `Space` or `Enter` |
| Cancel selection | `Escape` |
| Pause | `P` or the HUD button |
| Restart level | `R` or the HUD button |
| Mute audio | `M` or the HUD button |
| Controls sheet | `H` or the HUD button |

### Accessibility

- Volume sliders for master, ambience and effects, plus a mute switch, in
  **Audio** on the main menu and on `M` in game.
- Reduced motion (follows `prefers-reduced-motion`, and can be toggled) calms
  particles, parallax and camera shake.
- No critical information is carried by colour alone: locks have distinct
  silhouettes, glyphs and text labels; sentry states have distinct glyph shapes;
  band codes are written out.
- Full keyboard navigation, and an `aria-live` region that announces level
  changes, lock events and state changes.

---

## The two levels

### Level 1 — The First Dispersion

![Level 1](docs/screenshots/03-level1-start.jpg)

A calm teaching shelf. One intake, one prism, one lens, one mirror, one filter,
two locks, no hazards. It teaches the four verbs of the instrument — disperse,
collimate, reflect, filter — and ends with the reef lighting up and coral growing
around the open locks.

*Solution:* prism to 0°, lens to 270°, mirror to 45°, filter retuned to
Blue + Cyan.

### Level 2 — The Silent Current

![Level 2](docs/screenshots/06-level2-start.jpg)

A deeper shelf: two intakes, two grating prisms, six collection nodes, five locks
(one a bonus), three tide gates and two patrolling sentries, with the walkway
running between the upper and lower optical shelves. Each grating resolves its
spectrum onto a bank of lenses, each catching a different pair of bands, so the
puzzle is about routing rather than aiming — and about *when* you do the routing.

---

## Project structure

```
coral-spectroscope/
├── index.html                 entry document (canvas + UI root + live region)
├── vite.config.js             build config (relative base, es2020)
├── vitest.config.js           test config (node environment)
├── src/
│   ├── main.js                boot
│   ├── core/
│   │   ├── Game.js            application shell: scenes, progression, wiring
│   │   ├── Loop.js            fixed-step accumulator + rAF rendering
│   │   ├── MathUtils.js       geometry and ray-intersection primitives
│   │   └── Random.js          seeded PRNG (art only, never gameplay)
│   ├── optics/
│   │   ├── Spectrum.js        the seven bands as a 7-bit mask
│   │   ├── Components.js      component definitions and their interactions
│   │   ├── Propagator.js      deterministic beam tracer
│   │   └── LockValidator.js   signature checking and player-facing reasons
│   ├── world/
│   │   ├── LevelState.js      single source of truth for a level in progress
│   │   ├── NoiseSystem.js     disturbance events and spatial falloff
│   │   ├── Sentry.js          sentry state machine
│   │   └── TideSystem.js      deterministic tide cycle
│   ├── levels/
│   │   ├── level1.js          The First Dispersion (data + authored solution)
│   │   ├── level2.js          The Silent Current (data + two solutions)
│   │   └── index.js
│   ├── render/                Palette, Background, CoralArt, BeamArt,
│   │                          ComponentArt, LockArt, SentryArt, TideArt,
│   │                          Particles, Renderer
│   ├── ui/                    Menu, Hud, Tutorial, Overlays, dom helpers
│   ├── input/InputManager.js  raw events → named intents
│   ├── audio/AudioEngine.js   procedural Web Audio soundscape
│   └── styles/main.css
├── tests/                     143 vitest regression tests
└── docs/
    ├── ARCHITECTURE.md
    ├── TEST_REPORT.md
    └── screenshots/
```

Further reading: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the
simulation is put together, and [docs/TEST_REPORT.md](docs/TEST_REPORT.md) for
what was actually tested and what was not.

---

## Licence

Source and all generated art and audio are original to this project.
