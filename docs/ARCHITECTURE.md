# Coral Spectroscope — technical architecture

## Design rules

Four rules shaped everything else:

1. **The simulation never reads the renderer.** `LevelState` and everything
   under `src/optics` and `src/world` run headless; every test in `tests/`
   constructs real levels and steps them in Node with no DOM at all.
2. **The beam you see is the beam that was traced.** `Renderer` draws the
   segment list the propagator produced. Decorative particles never feed back
   into puzzle outcomes.
3. **Determinism.** Given the same inputs and the same fixed timestep, two runs
   produce byte-identical trajectories. The seeded PRNG is used for coral
   silhouettes and plankton, never for gameplay.
4. **One source of truth.** A level in progress is exactly one `LevelState`.
   Restart calls `reset()` on that object; nothing is rebuilt and nothing
   survives.

## Layers

```
          main.js
             │
          Game.js ──────────── Loop.js (fixed step 1/60 + rAF render)
         ╱    │    ╲
   Input   LevelState   Renderer ── Background / BeamArt / ComponentArt /
     │         │                     LockArt / SentryArt / TideArt / Particles
   intents  ┌──┴──────────────┐
            │ optics  world   │     UI (DOM) ── Menu / Hud / Tutorial / Overlays
            │ Spectrum Noise  │
            │ Components      │     AudioEngine (Web Audio, procedural)
            │ Propagator      │
            │ LockValidator   │
            │ Sentry  Tide    │
            └─────────────────┘
                   ▲
             levels/*.js  (pure data + authored solutions)
```

Dependencies point one way: `levels → world → optics → core`. The render and UI
layers read simulation state and never mutate it. `Game` is the only module that
translates player intent into state changes, and the only one that turns
simulation events into sound.

---

## The spectral model

`src/optics/Spectrum.js` represents the seven bands as **bits of a single
integer**:

```
violet blue cyan green yellow orange red
  1     2    4     8     16     32    64      MASK_WHITE = 127
```

Every optical question is then an exact integer operation with no floating-point
drift:

| Question | Expression |
|---|---|
| Does this beam carry cyan? | `mask & 4` |
| What does the filter pass? | `mask & passMask` |
| Is the signature satisfied? | `(received & required) === required` |
| What is still missing? | `required & ~received` |
| Is a refused band present? | `received & forbidden` |

This is also why the tests can assert things like "the upper grating resolves
onto exactly `0b0000011`, `0b0001100` and `0b0110000`" rather than comparing
colours or pixel positions.

---

## Light propagation

`src/optics/Propagator.js` exposes one function, `traceWorld(world)`, which
returns `{ segments, receipts, stats }`.

It is a breadth-first beam queue. Each beam is a ray with an origin, direction,
spectral mask and intensity. For each beam the tracer finds the **nearest** hit
across components, locks, barriers, occluders and the level bounds, emits one
segment up to that point, and queues whatever the hit produces.

Two interaction shapes:

- **`SURFACE`** (mirror, splitter) — ray/segment intersection against the plate.
  Direction-dependent: the reflective face is the one whose normal opposes the
  incoming ray (`d·n < 0`); light hitting the dark back face is absorbed. The
  outgoing beam leaves from the exact strike point.
- **`APERTURE`** (prism, lens, filter) — ray/circle intersection, and the
  outgoing beam leaves from the **component's optical centre**, not the entry
  point. This is what makes a lens behave like a converging element and what
  makes level geometry robust: every band entering an aperture leaves from one
  predictable point.

Per-kind behaviour lives in `COMPONENT_KINDS[kind].interact(comp, beam)`:

- **Prism** — one outgoing beam per band present, at
  `rotation + bandFan(index) * (PRISM_FAN / 2)` with `PRISM_FAN = 34°`. Green
  (index 3) has fan 0, so it leaves exactly along the facing; the fan is read
  against the grating normal the way a diffraction grating would be.
- **Lens** — one outgoing beam along the lens axis, mask preserved, tiny
  intensity gain.
- **Filter** — `mask & passMask`; direction unchanged; a zero result terminates
  the beam.
- **Mirror** — reflect about the plate normal.
- **Splitter** — one transmitted beam, one reflected beam, each at half
  intensity.

### Safety limits

An optical network can be made to loop. `TRACE_LIMITS` bounds it:
depth 14, 260 segments, 400 queued beams, minimum intensity 0.05. A visited set
keyed by `componentId | mask | quantisedAngle` stops two facing mirrors from
trapping a beam. The tests assert that facing mirrors and a prism sealed in a box
both terminate, and that a trace repeated on identical input is identical.

### Receipts

Every lock that light reaches collects a *receipt*: the accumulated mask,
intensity, contributing beam count, and whether a barrier interrupted the route.
`LockValidator` consumes receipts, not geometry, which keeps validation and
explanation in one place.

---

## Locks

`createLock` builds a lock from `ELEMENTS` (azure, verdant, solar, violet, ember,
tidal). Each element has a unique accent colour **and** a unique polygon side
count **and** a unique glyph, so locks are distinguishable without colour.

The lifecycle is `dormant → partial / rejected → charging → active`. A lock
charges at `dt / holdTime` while its signature holds, bleeds at 0.55/s when the
signature breaks (so a brief interruption costs progress but never resets the
puzzle), and latches permanently once it reaches 1.

`explainLock()` produces the player-facing reason for every non-open state —
missing bands, no light at all, a sealed route, too faint, a refused band. The
HUD prints it verbatim. This is the mechanism behind the requirement that the
player always understands *why* a lock is not activating.

---

## Noise and sentries

`NoiseSystem` holds a bounded, pooled list of disturbance events. An event's
audible radius is `loudness * baseRadius` (430 units), with linear spatial
falloff and temporal decay over its 1.25 s life. `loudnessAt(x, y)` returns what
a listener at a point currently hears — strongest event wins.

`Sentry` is an explicit state machine:

| State | Behaviour |
|---|---|
| `dormant` | asleep; never closes on anything |
| `patrolling` | walks its waypoint route at 56 u/s |
| `suspicious` | slows, turns toward the sound |
| `alert` | moves to the sound at 118 u/s |
| `searching` | sweeps the area for 3.4 s |
| `recovering` | returns to the route, suspicion decaying |

Suspicion rises at `gain * perceived` and decays at `decay` (or `recoverDecay`
while recovering), with thresholds at 0.26 (suspicious), 0.62 (alert) and 1.0
(capture), a 1.5 s grace period after spawn, and a floor of 0.08. Detection only
ever happens at full suspicion, so there is always a visible escalation first.

Two bugs found during testing and fixed in the AI rather than in the test:

- a sentry standing on the noise source oscillated between `alert` and
  `searching` forever — `searching` now only breaks off for a sound more than
  60 units away;
- residual suspicion with no live sound made a sentry re-investigate a spot it
  had already given up on — `recovering` now requires a live perception to
  re-engage, and resumes `searching` rather than `alert` when already on the spot.

The falloff numbers are chosen so that a low (fine) adjustment is inaudible
beyond ~95 units. That is what makes "quiet actions never cause a false
detection" a property of the model rather than a hope, and it is asserted
directly in `tests/sentry.test.js`.

---

## Tide barriers

A barrier's state is a pure function of accumulated time. `phaseAt(t)` walks the
five durations (open 9 s, warning 2.6 s, closing 1.5 s, blocked 5 s, receding
2.2 s) plus the barrier's phase offset and returns the state and how far into it
we are; `coverageFor()` maps that to 0..1 coverage; `applyGeometry()` turns
coverage into the `blockX/blockY/blockW/blockH` rectangle that the tracer tests
against. Light is blocked once coverage passes `occlusionThreshold` (0.42).

Because the whole cycle is derived from one accumulator, it is learnable
(`phaseAt(t)` and `phaseAt(t + period)` are exactly equal), it survives restart
cleanly, and the HUD can show an honest countdown to the next transition.

---

## Frame flow

`Loop` runs a fixed-step accumulator: simulation advances in exact 1/60 s
slices, rendering happens once per `requestAnimationFrame`. A frame longer than
0.25 s is clamped, at most 6 catch-up steps run per frame, and if that cap is hit
the backlog is dropped rather than spiralling.

`LevelState.step(dt)` always runs in the same order, which is what makes the
"optical simulation responds the moment a gate seals" guarantee hold:

1. barriers (the environment decides what light can reach)
2. optical trace against the world as it now stands
3. locks consume the trace receipts
4. noise field, then the sentries that listen to it
5. victory check
6. tutorial beats
7. visual decay

---

## Rendering

The stage is a fixed 1600×900 logical space, letterboxed into whatever viewport
is available, with device pixel ratio capped at 2. `Renderer.toStage()` is the
inverse transform used by input, so picking and drawing can never disagree.

Static layers — the water gradient, the far parallax ridges, the coral shelf and
the walkway — are baked once per level into offscreen canvases in
`Background.build()`. Only beams, components, locks, sentries, barriers,
particles and the light rays are redrawn per frame.

Beams are drawn in six passes (broad halo, mid glow, chromatic fringes for
multi-band beams, hard core, travelling pulses, terminal flares) so that an
optical path reads differently from decoration at a glance.

Particles live in a fixed-capacity pool of 420 with slot recycling, so a long
session or repeated restarts allocate nothing new.

---

## Audio

`AudioEngine` builds its entire soundscape at runtime: master → limiter →
destination, with separate music and SFX buses. A single 2 s pink-noise buffer
is shared by every noise voice. Ambience is a filtered water bed with an
LFO-swept lowpass, a four-voice detuned drone, a high shimmer band and an
irregular bubble scheduler; cues are short self-disconnecting voices, throttled
per key so rapid input cannot stack them.

Nothing starts until `unlock()` is called from a trusted gesture — `Game`
registers one-shot `pointerdown` and `keydown` listeners for that and removes
them once audio is running. If the context is unavailable, every cue becomes a
no-op and the game continues.

The alarm bed is a single persistent node whose gain tracks live sentry
awareness, so the stealth state is audible as well as visible.

---

## Performance notes

- No per-frame allocation in the hot path: the tracer reuses its queue, the
  noise system pools events, the particle field recycles slots, and the HUD
  updates individual text nodes rather than rebuilding DOM.
- Every event listener is registered exactly once and removed by a matching
  `destroy()`, so repeated level loads and restarts cannot stack handlers.
- `Background.build()` is the only expensive operation per level load.
- The `tests/levels.test.js` restart-hygiene tests assert that segment counts
  are identical across five restarts, which is the cheap proxy for "the game
  does not get slower after repeated restarts".
