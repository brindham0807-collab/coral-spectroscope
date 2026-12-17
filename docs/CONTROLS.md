# Controls

Every action has a mouse alternative. Nothing in the game requires a chord or
a memorised combination, and the full table is available in-game at any time
with **H** or the **?** button.

## Selecting and inspecting

| Action             | Mouse                     | Keyboard                                                        |
| ------------------ | ------------------------- | --------------------------------------------------------------- |
| Select a component | Click it                  | `Tab` / `Shift+Tab` to cycle, `↑` `↓` to step, `1`–`9` by index |
| Inspect            | Selecting shows the panel | `Space` or `Enter`                                              |
| Cancel selection   | Click empty water         | `Escape`                                                        |

Selecting is always free: it makes no sound and changes nothing. You can study
the whole network before touching it, which matters on Level 2 where the
sentries listen.

## Adjusting components

| Action                   | Mouse                      | Keyboard          |
| ------------------------ | -------------------------- | ----------------- |
| Rotate (fine, quiet)     | Mouse wheel over the stage | `←` `→`           |
| Rotate (coarse, louder)  | —                          | `Shift` + `←` `→` |
| Move a movable component | Drag it inside its mount   | —                 |
| Retune a filter          | —                          | `Q` / `E`         |
| Intake surge             | —                          | `F`               |

A fine turn is nearly silent. A coarse turn is heard across a wider radius,
and the intake surge re-seats every beam at once and is heard across the whole
shelf — useful, but never free.

Only components marked movable can be dragged, and only inside their mount.
The background, the coral and the decorative particles cannot be grabbed by
accident.

## Help and history

| Action              | Mouse                           | Keyboard                                        |
| ------------------- | ------------------------------- | ----------------------------------------------- |
| Undo                | The `↶` button                  | `Z`, or `Ctrl`/`Cmd`+`Z`                        |
| Redo                | The `↷` button                  | `X`, or `Ctrl`/`Cmd`+`Shift`+`Z`, or `Ctrl`+`Y` |
| Ask for a hint      | The **Hint** button             | `G`                                             |
| Tutorial: next step | The **Next** button on the card | `N`                                             |
| Skip the tutorial   | The **Skip tutorial** button    | —                                               |

Press Hint again to escalate: tier 1 names the lock, tier 2 explains the
optics, tier 3 gives the exact adjustment. Undo rewinds your adjustments only;
the tide cycle and sentry awareness keep running, because they are driven by
time rather than by you.

## Session

| Action            | Mouse          | Keyboard |
| ----------------- | -------------- | -------- |
| Pause             | The `⏸` button | `P`      |
| Restart the level | The `↻` button | `R`      |
| Mute audio        | The `♪` button | `M`      |
| Controls sheet    | The `?` button | `H`      |

Restarting while locks are open asks first. Restarting an untouched level
happens immediately.

## Accessibility

- Every control above is reachable by keyboard, and every one has a mouse
  equivalent. Focus rings are visible on all interactive elements.
- Wavelength bands are labelled with two-letter codes (`VI BL CY GR YE OR RD`)
  and lock states are written in words (`DORMANT`, `CHARGING`, `OPEN`,
  `SEALED`) — never signalled by colour alone.
- Reduced motion is honoured from your system preference and can be toggled in
  Audio & Accessibility. It calms particles, parallax and camera shake, and
  freezes the tutorial's travelling highlight, while keeping every cue that
  carries information.
- Master, ambience and effects volumes are independent, and mute is immediate.
- Tutorial and status text is announced to screen readers through a polite
  live region.

## The full manual

The complete illustrated guide — every instrument, both walkthroughs, the
sentry and tide references — is
[`docs/player-guide/Coral-Spectroscope-Complete-Player-Guide.pdf`](player-guide/Coral-Spectroscope-Complete-Player-Guide.pdf),
and the same material is in the game under **How to Play** on the main menu.
