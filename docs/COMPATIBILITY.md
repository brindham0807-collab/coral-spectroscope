# Browser and device compatibility

This page separates what was **actually tested** from what is merely
**expected to work**. Nothing below is claimed on the strength of the code
alone unless it says so.

## Actually tested

| Environment                                                     | Result                                                                                                 |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Chromium (the Claude desktop app's browser pane), Windows 11    | Both levels played to victory and to defeat; all menus, overlays and controls exercised; console clean |
| Node 22 / Ubuntu (GitHub Actions)                               | 253 automated tests pass on every push                                                                 |
| Node 22 / Windows 11 (local)                                    | 253 automated tests pass; production build succeeds                                                    |
| Vite dev server (`npm run dev`)                                 | Verified                                                                                               |
| Production bundle (`npm run build` + the deployed static files) | Verified — the deployed asset bytes match the local build                                              |

### Viewports actually measured

Each size below was emulated and then checked programmatically for horizontal
overflow, for panels running off-screen, and for collisions between the three
HUD regions (left column, lock rail, bottom row).

| Viewport              | Result                                                                          |
| --------------------- | ------------------------------------------------------------------------------- |
| 1920 × 1080           | Clean                                                                           |
| 1600 × 900            | Clean                                                                           |
| 1366 × 768            | Clean                                                                           |
| 1280 × 720            | Clean                                                                           |
| 1024 × 768            | Clean                                                                           |
| 768 × 1024 (portrait) | Clean; the "window is a little tight" advisory appears                          |
| 390 × 844 (portrait)  | Clean after dismissing the advisory — the HUD stacks into one scrollable column |

## Not tested

These are honest gaps, not claims:

- **Firefox, Safari and Edge have not been run.** The code uses only baseline
  Canvas 2D and Web Audio and avoids Chrome-only APIs, so it is _expected_ to
  work — but no one has opened it in them.
- **No physical mobile or tablet device has been used.** The 768 × 1024 and
  390 × 844 results above come from viewport emulation in a desktop browser,
  which does not reproduce real touch input, real device performance, or
  mobile browser chrome.
- **Touch input is not implemented.** The game is built for mouse and
  keyboard. On a touch screen you can read the interface, but rotating with a
  wheel and dragging with a pointer have no touch equivalents. This is why
  narrow and portrait windows get an advisory rather than a touch layout.
- **Audio has never been heard.** The Web Audio graph builds without error and
  every cue is wired to a simulation event, but the test environment has no
  audio output, so playback was dispatched and never listened to. Mute and the
  volume sliders change the graph's gain values correctly; whether the result
  _sounds_ right is unverified.
- **No trustworthy frame-rate figure.** The browser pane throttles
  `requestAnimationFrame` when it is not on screen, so the in-game FPS readout
  is not meaningful here. The renderer is written against a fixed-step
  simulation with bounded particle counts and no per-frame allocation in the
  hot path, but "60 FPS" is not being claimed as a measured result.

## Requirements

- A desktop browser with ES Modules, Canvas 2D and Web Audio.
- A window of at least roughly 1280 × 720 for a comfortable game. Smaller
  windows work, with an advisory.
- No backend, no network access after load, no runtime dependencies.
