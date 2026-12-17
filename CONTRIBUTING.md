# Contributing to Coral Spectroscope

Thanks for taking an interest. This is a small, dependency-free project and
the bar for a change is simply that it leaves the game working and the
documentation true.

## Getting set up

```bash
npm install
npm run dev      # http://localhost:5173
```

Node 20.19 or newer (`.nvmrc` pins 22, which is what CI uses).

| Command                | What it does                                                            |
| ---------------------- | ----------------------------------------------------------------------- |
| `npm run dev`          | Dev server with hot reload                                              |
| `npm run build`        | Production bundle into `dist/`                                          |
| `npm run preview`      | Serve the built bundle                                                  |
| `npm test`             | The full regression suite                                               |
| `npm run test:watch`   | The suite, re-running on change                                         |
| `npm run guide`        | Rebuild the player guide PDF (needs Python + reportlab)                 |
| `npm run guide:verify` | Check the built PDF for clipped text, blank pages, bad contents entries |

## How the project is laid out

Simulation and rendering are kept apart, and that separation is the one
rule worth protecting:

- `src/optics/` — the spectral model and the ray tracer. Pure functions over
  integers; no canvas, no DOM.
- `src/world/` — level state, sentries, noise, tides, hints, undo.
- `src/render/` — everything that draws. Reads state, never writes it.
- `src/ui/` — the DOM layer: menus, HUD, overlays, tutorial.
- `src/levels/` — level data. Puzzles are authored here, not in code.
- `tests/` — the regression suite.

[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) explains the model in detail.

## Changing a puzzle

Levels are data. If you change geometry, orientations or lock signatures in
`src/levels/`, the authored `solution` in that file must still solve it —
`tests/levels.test.js` plays it through and will fail if it does not.

If you change a published walkthrough, `tests/walkthrough.test.js` replays it
against the simulation and `tests/guide.test.js` checks the README, the
in-game guide page and the PDF source still say the same thing. Update all of
them together, or the suite will tell you which one you missed.

## Tests

Fix the code, not the test. If a test is wrong, say so in the commit message
and explain why — several of the current tests exist because an early
assertion was wrong about the simulation and measuring the real behaviour was
the fix.

New behaviour needs a test. Bug fixes need the test that would have caught it.

## Style

- ES modules, two-space indent, LF endings (`.editorconfig` has the rest).
- No runtime dependencies. The game ships zero. A dev dependency needs a
  reason in the pull request.
- Comments explain _why_, not _what_. The code already says what.

## Reporting a bug

Open an issue with the browser, what you did, what happened, and what you
expected. For a puzzle bug, the level and the component orientations are
usually enough to reproduce it.
