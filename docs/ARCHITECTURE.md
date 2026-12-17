# Architecture

Coral Spectroscope is a plain ES-module project: no engine, no framework, no
runtime dependencies. Vite bundles it; Vitest tests it. Everything that
happens on screen is derived from a simulation that can run entirely without a
canvas, which is why the test suite can drive whole levels headlessly.

## The two rules

Two constraints shape the whole codebase.

**1. The simulation never reads the renderer.** `LevelState` and everything
under `src/optics/` and `src/world/` can run in Node with no DOM. The renderer
is a pure function of state: it draws what the simulation already resolved and
writes nothing back. This is what makes "the visible beam is the simulated
beam" true by construction rather than by discipline.

**2. Optics are integer arithmetic.** A beam's colour content is a 7-bit
bitmask, not a float. There is no accumulated error to drift, so a test can
assert an exact band set and a puzzle's solution is reproducible to the bit.

## Layout

```
src/
  main.js              entry point; mounts the shell, wires the size advisory
  core/
    Game.js            application shell: screens, input intents, persistence
    Loop.js            rAF render loop + fixed-step simulation accumulator
    MathUtils.js       angles, clamps, geometry helpers
    Random.js          seeded mulberry32 — art only, never gameplay
  optics/
    Spectrum.js        the 7-band model: masks, mixing, naming, wavelengths
    Components.js      component definitions, filter presets, interaction shapes
    Propagator.js      the ray tracer — traceWorld()
    LockValidator.js   lock construction, signature matching, charge and latch
  world/
    LevelState.js      the single source of truth for a level in progress
    TutorialEngine.js  headless tutorial state machine + validateSteps()
    HintSystem.js      three-tier contextual hints derived from live state
    History.js         undo/redo over component snapshots
    Sentry.js          the six-state sentry AI
    NoiseSystem.js     noise events, radius, spatial and temporal falloff
    TideSystem.js      deterministic barrier cycle
  render/
    Renderer.js        layer order and the letterbox transform
    Background.js      parallax reef, water, light shafts
    BeamArt.js         beams, chevrons, flares, blocked markers
    ComponentArt.js    prisms, lenses, mirrors, filters, splitters
    LockArt.js         elemental locks and their labels
    SentryArt.js       sentries, patrol routes, noise rings
    TideArt.js         calcifying barriers and occluder edges
    CoralArt.js        procedural coral
    FocusArt.js        the tutorial/hint highlight ring and pointer
    Particles.js       bounded particle field
    Palette.js         colour tokens and the stage constants
  ui/
    Hud.js             objective, lock roster, inspector, assist buttons, toasts
    Menu.js            main menu, level select, instructions, audio settings
    Overlays.js        pause, victory, defeat, controls, restart confirmation
    Tutorial.js        the tutorial card (a view over TutorialEngine)
    dom.js             tiny element helpers
  input/
    InputManager.js    raw events → named intents
  levels/
    level1.js          The First Dispersion
    level2.js          The Silent Current
  styles/main.css      design tokens and the responsive ladder
```

## The optical model

Seven bands, one bit each:

| Band | Violet | Blue | Cyan | Green | Yellow | Orange | Red |
| ---- | ------ | ---- | ---- | ----- | ------ | ------ | --- |
| Bit  | 1      | 2    | 4    | 8     | 16     | 32     | 64  |

White light is `MASK_WHITE = 127`. A filter is a bitwise AND. A lock's
signature is satisfied when `(received & required) === required`. "Missing
bands" is `required & ~received`. Every optical question reduces to an integer
operation.

### The tracer

`traceWorld()` is a breadth-first walk over a beam queue. Each beam is
advanced to its nearest hit; what happens there depends on the component's
interaction shape:

- **Surface** (mirror, splitter) — reflects from the exact strike point, and
  only on the bright face. Light striking the back face is absorbed.
- **Aperture** (prism, lens, filter) — is re-emitted from the component's
  optical centre, which is what makes a chain of nodes predictable.

Bounded by design: depth 14, 260 segments, 400 queued beams, minimum intensity
0.05. A pathological level cannot hang the frame.

Component behaviours:

- **Prism** fans the spectrum across 34°, green along the facing, violet
  counter-clockwise, red clockwise.
- **Lens** collimates: whatever enters leaves along the lens axis, spectrum
  intact. This is what makes a "grating bank" work — a lens placed on the
  bisector between two adjacent bands catches exactly that pair.
- **Mirror** reflects about its normal, front face only.
- **Filter** passes its tuned preset and absorbs the rest.
- **Splitter** passes one copy straight through and reflects a second.

## Simulation timing

`Loop.js` renders on `requestAnimationFrame` and steps the simulation on a
fixed `1/60` accumulator. Gameplay timing therefore does not vary with frame
rate, and a test stepping `1/60` by hand sees exactly what a player sees.

## State ownership

`LevelState` is the single source of truth for a level in progress: components,
locks, beams, sentries, barriers, noise, phase, tutorial, hints and history. It
emits a flat event stream (`_emit`) that the audio layer, the renderer's effect
system and the tutorial engine all consume. The tutorial listening to the same
stream the audio does is deliberate: a step cannot wait for an event that the
simulation never sends, because there is only one stream and `validateSteps()`
checks every gate against the real level data.

`reset()` rebuilds everything a restart must clear — components, locks, beams,
sentry states and positions, tide phase, noise, timers, tutorial position,
hint tier and the undo stack — so no stale state can survive.

## Tutorial engine

A step declares how it advances: `acknowledge`, `timer`, `select`, `rotate`,
`retune`, `move`, `lit`, `lockActive` or `lockCount`. Interaction gates are
satisfied only by events that arrive _while that step is current_, so an
earlier action cannot satisfy a later step. Any step may declare a `fallback`
in seconds as a safety valve. `validateSteps()` runs against real level data in
the test suite and rejects a gate that could never fire.

## Hints

`HintSystem` derives all three tiers from the live puzzle. Tier 1 names the
focus lock and its missing bands. Tier 2 explains the optics — whether a
barrier has sealed the route, or nothing is arriving, and names the supply
chain. Tier 3 diffs the current component configuration against the level's
authored `solution` — the same solution the level tests prove completable — and
states the exact adjustment. Because tier 3 and the completability test read
the same data, a hint cannot contradict the simulation.

Each lock declares `feeds`, the ordered chain of components that supply it;
that is how a hint names a component rather than pointing vaguely at a lock.

## Undo

`History` stores whole-network snapshots (id, position, rotation, filter
preset) rather than inverse operations — simpler, and immune to drift. A drag
is one entry, not one per pointer move. Undo deliberately does not rewind lock
charge, sentry suspicion or tide phase: those are driven by time, and rewinding
them would make undo a way to escape the hazards for free. Undo also makes a
small noise, because moving the network is moving the network.

## Rendering

Back to front: background → patrol routes → barriers → sources → beams →
components → locks → sentries → noise rings → focus highlight → particles →
phase tints. The canvas letterboxes a 1600 × 900 logical stage at any window
size, with device pixel ratio capped at 2.

Beams are drawn in passes: atmospheric halo, mid glow, chromatic fringe for
composite beams, hard core, travelling pulses, direction chevrons, terminal
flares. The chevrons are static so direction survives reduced motion; a beam
stopped by a barrier gets an explicit coral cross, so "this route is sealed" is
never left to inference.

## Audio

`AudioEngine` builds the whole soundscape procedurally with Web Audio — no
audio files. It starts only after a trusted user gesture, as browsers require.
Cues are driven by the same simulation event stream everything else reads, so
a sound and the thing it describes cannot disagree. Master, ambience and
effects are separate gain stages.

## Persistence

Two `localStorage` keys, both tolerant of absent or corrupt data:

- `coral-spectroscope/progress/v1` — unlocked level, completions, best times
- `coral-spectroscope/settings/v1` — volumes, mute, reduced motion, which
  tutorials have been seen

## The player guide

The guide is one PDF, committed once at
`docs/player-guide/Coral-Spectroscope-Complete-Player-Guide.pdf`, built from
`docs/player-guide/PLAYER-GUIDE.md` by `scripts/build-player-guide.py`
(reportlab; `npm run guide`). The markdown is the editable source and uses a
small restricted subset — headings, lists, tables, images with captions,
`> [!NOTE|TIP|WARNING]` callouts, and two diagram placeholders the builder
draws as vector flowables.

It is published to the site by a Vite plugin in `vite.config.js` rather than
by a second copy under `public/`:

- `configureServer` serves the file during development;
- `generateBundle` emits it into the bundle at `player-guide/<file>.pdf`.

So there is exactly one copy in git, and the deployed site cannot drift from
the repository. `src/ui/guideLink.js` resolves that path against
`document.baseURI`, which keeps the link correct under Vite's `base: './'`
whether the game is served from a domain root, a project subpath such as
GitHub Pages, or the dev server.

`Menu._guide()` renders the in-game **How to Play** page from the same
material, as collapsible `<details>` sections with Read-online and
Download-PDF anchors styled as buttons.

Mounting any menu sets `body.is-menu`, which stands the small-window advisory
down: that advisory is about playing the puzzle, which needs width for the
stage, lock roster and inspector at once, while the menus are ordinary
reading. `Menu.destroy()` clears the flag, and because `mount()` calls
`destroy()` first and re-adds it, the flag only truly clears when the menu is
left for the stage.

## Responsive strategy

The canvas letterboxes itself, so the breakpoints are only about the DOM panels
over it. Three CSS custom properties define the left column, the right rail and
the gap between them; the bottom row is penned between the two side columns, so
the three regions cannot overlap at any size. Below 900 px the panels stop
flanking the stage and flow as one scrollable column. Below 820 px, or in
portrait on a small screen, a dismissible advisory recommends a wider window —
the game is mouse-and-keyboard and a narrow portrait window cannot show the
beam, the roster and the instruments at once.
