---
title: Coral Spectroscope
subtitle: The Complete Player Guide
edition: Covers version 1.1 — both reef shelves, every instrument, both walkthroughs
---

# Welcome to Coral Spectroscope

You are operating an **atoll-current spectroscope**: an ancient scientific
instrument sunk into a living bioluminescent reef. White light pours in from
the intake at one side of the shelf. Your job is to take that light apart and
deliver exactly the right colours to the right places.

Every reef shelf has **elemental absorption locks**. Each lock drinks one
specific combination of wavelengths and nothing else. Feed a lock the
signature it wants, hold it steady for a moment, and it latches open. Open
every required lock and the shelf is restored.

![The main menu](../screenshots/01-main-menu.jpg)
_Caption: The surface. Continue, Reef Shelves, Instructions and settings all live here._

## What you are restoring

The reef has grown over the instrument. The locks are dark, the coral is
dim, and the spectroscope's optical corridors are choked. Restoring a shelf
relights it — and on the second shelf, it also means doing all of that
without waking the things that live there.

## The two shelves

> [!NOTE]
> **Shelf 01 — The First Dispersion** is a teaching shelf. Nothing hunts you,
> nothing blocks you. Two locks, four instruments, as much time as you like.
>
> **Shelf 02 — The Silent Current** is the real puzzle. Two intakes, nine
> instruments, five locks, three calcifying gates that seal your corridors on
> a timer, and two sentries that patrol the central walkway listening for the
> noise you make.

## What makes it hard

Three things, and they are different kinds of hard:

1. **Spatial.** A prism throws seven colours out in a fan. To collect any
   one pair you have to understand where each band actually goes.
2. **Temporal.** On Shelf 02 the gates open and close on a fixed cycle. A
   route that works now may be sealed in four seconds.
3. **Acoustic.** Big, fast adjustments make noise. Noise travels a measurable
   distance. The sentries are listening.

None of it is random. Every number in this guide is fixed, learnable, and the
same every time you play.

---

# Understanding the spectroscope

Light in this game is made of **seven bands**. That is the whole model — there
is nothing between them and nothing outside them.

| Band              | Violet | Blue   | Cyan   | Green  | Yellow | Orange | Red    |
| ----------------- | ------ | ------ | ------ | ------ | ------ | ------ | ------ |
| **Label in game** | VI     | BL     | CY     | GR     | YE     | OR     | RD     |
| **Wavelength**    | 410 nm | 460 nm | 495 nm | 530 nm | 575 nm | 605 nm | 660 nm |

[DIAGRAM:spectrum]

**White light is all seven at once.** When white light enters a prism it comes
out as seven separate beams, fanned across 34 degrees. Green leaves straight
along the prism's facing; violet trails off to one side, red to the other.

> [!TIP]
> No band is special. Violet is not "stronger" than red. A lock does not care
> about brightness or order — only about _which_ bands arrive together.

## Reading a beam

Thick pale beams are carrying many bands. A thin coloured beam is carrying
one. If you are not sure what a beam holds, click the instrument it came from
and read the inspector panel at the bottom left.

---

# Understanding every instrument

There are five kinds. Each has exactly one job.

## Prism — Dispersion Prism

**What it does.** Takes whatever light reaches it and re-emits the full
spectrum as a **34° fan** along its own facing. Green exits along the facing,
violet 17° counter-clockwise of it, red 17° clockwise.

**How to use it.** Select it and rotate. The entire rainbow swings with it.

**What to expect.** Seven coloured beams spreading out from the prism.

> [!WARNING]
> **Common mistake.** Players rotate the prism trying to aim one colour at a
> lock directly. Usually you want to aim it so a _lens_ catches the pair you
> need — the prism is a distributor, not a pointer.

![A prism selected, with its inspector open](../screenshots/06-level1-prism-inspector.jpg)
_Caption: Selecting an instrument fills the inspector: type, facing, what it is carrying, and what you can do to it._

## Lens — Focusing Lens

**What it does.** Collects every band that enters its aperture and sends them
all out **along the lens axis**, spectrum intact. The incoming angle is
discarded entirely.

**Why that matters.** This is the single most important idea in the game. A
lens placed between two adjacent bands of a prism's fan will catch _exactly
those two_ and ignore the rest — the next band out passes well clear of the
aperture. That is how you select a pair.

**How to use it.** Select and rotate. Rotating does not change _what_ it
collects, only _where it sends it_.

> [!WARNING]
> **Common mistake.** Expecting a lens to bend light like a mirror. It does
> not. Output direction equals the lens facing, always.

## Mirror — Nacre Mirror

**What it does.** Reflects light off its bright face at an equal and opposite
angle. Every band survives.

**The catch.** Only the **bright face** reflects. Light that hits the dark
back face is absorbed and simply disappears.

**How to use it.** Select and rotate; some mirrors can also be dragged within
a marked area.

> [!WARNING]
> **Common mistake.** A beam vanishing at a mirror almost always means it is
> hitting the back. Rotate the mirror 180° and try again.

## Filter — Absorption Filter

**What it does.** Passes only the bands it is tuned to and absorbs everything
else. Direction is unchanged.

**How to use it.** Select it and press **Q** or **E** to step the tuning
through the preset list. Filters cannot be rotated — tuning is their only
control.

**The presets, in cycle order:**

| #   | Preset | #   | Preset               |
| --- | ------ | --- | -------------------- |
| 1   | Violet | 8   | Blue + Cyan          |
| 2   | Blue   | 9   | Violet + Blue        |
| 3   | Cyan   | 10  | Yellow + Orange      |
| 4   | Green  | 11  | Orange + Red         |
| 5   | Yellow | 12  | Cold half (VI·BL·CY) |
| 6   | Orange | 13  | Warm half (YE·OR·RD) |
| 7   | Red    |     |                      |

> [!TIP]
> A filter can only ever _subtract_. If the band you need is not arriving at
> the filter in the first place, no amount of retuning will conjure it.

## Splitter — Current Splitter

**What it does.** A half-silvered membrane. Light reaching its face continues
straight through **and** is reflected at the same time, feeding two routes at
once. Each copy carries about half the original intensity.

**The catch.** Like a mirror, only the front face works.

---

# Controls

Everything has both a mouse and a keyboard route.

## Selecting and inspecting

| Action               | Mouse            | Keyboard                   |
| -------------------- | ---------------- | -------------------------- |
| Select an instrument | Click it         | `Tab`, `↑` `↓`, or `1`–`9` |
| Inspect              | Hover or select  | —                          |
| Cancel the selection | Click open water | `Escape`                   |

Selecting and inspecting are **completely silent**. Look as much as you like.

## Adjusting

| Action                    | Mouse                          | Keyboard          |
| ------------------------- | ------------------------------ | ----------------- |
| Rotate, fine (5°)         | Mouse wheel                    | `←` `→`           |
| Rotate, coarse (15°)      | `Shift` + wheel                | `Shift` + `←` `→` |
| Move a movable instrument | Drag it                        | —                 |
| Retune a filter           | Tuning arrows in the inspector | `Q` / `E`         |
| Intake surge              | —                              | `F`               |

## Help and history

| Action                         | Mouse                | Keyboard                             |
| ------------------------------ | -------------------- | ------------------------------------ |
| Undo                           | `↶` button           | `Z`, or `Ctrl`/`Cmd` + `Z`           |
| Redo                           | `↷` button           | `X`, or `Ctrl`/`Cmd` + `Shift` + `Z` |
| Hint (press again to escalate) | **Hint** button      | `G`                                  |
| Advance the tutorial           | **Next** on the card | `N`                                  |

## Session

| Action            | Mouse          | Keyboard |
| ----------------- | -------------- | -------- |
| Pause             | Pause button   | `P`      |
| Restart the shelf | Restart button | `R`      |
| Mute              | Audio button   | `M`      |
| Controls sheet    | —              | `H`      |

![The controls sheet, in game](../screenshots/16-controls.jpg)
_Caption: The same table is available in game at any time — press H, or open it from the pause screen._

---

# Understanding absorption locks

Every lock in the roster on the right shows you four things.

| Row                         | Meaning                                                                |
| --------------------------- | ---------------------------------------------------------------------- |
| **NEED**                    | The signature this lock absorbs. Highlighted chips are required bands. |
| **GOT**                     | What is arriving right now.                                            |
| **State**                   | DORMANT, PARTIAL, REJECTED, CHARGING or OPEN.                          |
| **The sentence underneath** | Exactly why it is not open yet.                                        |

## The five states

- **DORMANT** — nothing at all is arriving.
- **PARTIAL** — light is arriving, but the signature is incomplete.
- **REJECTED** — a band is arriving that this element refuses.
- **CHARGING** — the signature is correct and the lock is filling. Hold still.
- **OPEN** — latched. It will not close again, whatever happens next.

> [!TIP]
> A lock that reaches OPEN **stays** open. If a gate seals a route after the
> lock has latched, you have already banked it.

## Why a lock is not opening

The sentence under the lock tells you which of these it is:

| What it says                                   | What it means                           | What to do                         |
| ---------------------------------------------- | --------------------------------------- | ---------------------------------- |
| _No light reaching the aperture_               | Nothing is arriving at all              | Trace the route back from the lock |
| _Optical route sealed by a calcifying barrier_ | A gate is in the way                    | Wait for it, or route around       |
| _Needs X. Currently absorbing Y_               | Partial signature                       | Find where X is being lost         |
| _Light arrives but is too faint_               | Too much splitting, or too long a route | Shorten or stop splitting          |
| _Rejecting X_                                  | A forbidden band is arriving            | Filter X out before the lock       |

![Two locks open on Shelf 01](../screenshots/08-level1-locks-open.jpg)
_Caption: Both locks open. Note the state words and progress — the roster never relies on colour alone._

---

# Walkthrough: Shelf 01 — The First Dispersion

**Objective:** open both locks. No hazards, no time limit.

## The layout

The intake sits far left and fires straight right into the **Primary
Dispersion Prism**. From there, two routes:

- **Green** travels straight on to the **Verdant Lock**.
- **Blue and cyan** are caught by the **Collimating Lens**, folded up to the
  **Nacre Mirror**, across through the **Calcite Absorption Filter**, and into
  the **Azure Lock**.

| Lock         | Needs       |
| ------------ | ----------- |
| Verdant Lock | Green       |
| Azure Lock   | Blue + Cyan |

## The walkthrough

> [!NOTE]
> Every instruction below is a **fine** adjustment — single taps of `←` or
> `→`, or single clicks of the wheel. Nothing here needs `Shift`.

**1. Aim the prism.** Click the **Primary Dispersion Prism**. It starts at
**35°**. Press `←` **seven times** to bring it to **0°**.

Green now runs dead level into the Verdant Lock, and it will open on its own
after about a second. That is your first lock.

**2. Aim the lens.** Click the **Collimating Lens**. It starts at **320°**.
Press `←` **ten times** to bring it to **270°**.

The lens is already collecting blue and cyan — it sits exactly between those
two bands of the fan. At 270° it now fires them straight up at the mirror.

**3. Aim the mirror.** Click the **Nacre Mirror**. It starts at **70°**.
Press `←` **five times** to bring it to **45°**.

The beam now folds through a right angle and runs level towards the filter.

**4. Retune the filter.** Click the **Calcite Absorption Filter**. It starts
on **Green**, which blocks everything the Azure Lock needs. Press `E` **four
times** to reach **Blue + Cyan**.

The Azure Lock begins charging and latches about 1.2 seconds later.

![Victory on Shelf 01](../screenshots/09-level1-victory.jpg)
_Caption: Shelf restored. The completion screen reports your time, adjustments and hints used._

## Quick solution

| Instrument                | From  | Keys     | To              |
| ------------------------- | ----- | -------- | --------------- |
| Primary Dispersion Prism  | 35°   | `←` × 7  | **0°**          |
| Collimating Lens          | 320°  | `←` × 10 | **270°**        |
| Nacre Mirror              | 70°   | `←` × 5  | **45°**         |
| Calcite Absorption Filter | Green | `E` × 4  | **Blue + Cyan** |

**26 adjustments in total.** Verified end to end against the game's own
simulation.

## Common mistakes on this shelf

- **Turning the prism the wrong way.** From 35°, going _forwards_ takes 65
  presses to come round to 0°. Go backwards.
- **Rotating the lens expecting it to pick different colours.** It will not.
  The lens's position decides what it collects; its rotation only decides
  where that goes.
- **Forgetting the filter.** Everything can be aimed perfectly and the Azure
  Lock will still sit at PARTIAL because the filter is still on Green.

---

# Walkthrough: Shelf 02 — The Silent Current

**Main objective:** four locks. **Bonus:** a fifth. **Perfect reading:** all
five.

| Lock        | Needs           | Fed by          | Required? |
| ----------- | --------------- | --------------- | --------- |
| Violet Lock | Violet + Blue   | Node A          | Main      |
| Solar Lock  | Yellow + Orange | Node C          | Main      |
| Azure Lock  | Blue + Cyan     | Node D          | Main      |
| Ember Lock  | Orange + Red    | Node E → filter | Main      |
| Tidal Lock  | Cyan + Green    | Node B          | **Bonus** |

## The layout

Two intakes, two grating prisms, five collection nodes.

The **upper grating** resolves onto three nodes: **A** catches violet + blue,
**B** catches cyan + green, **C** catches yellow + orange. The **lower
grating** resolves onto two: **D** catches blue + cyan, **E** catches orange +
red.

> [!TIP]
> You do not have to work out which node catches what. Each node's name says
> so, and the inspector confirms it when you select one.

![Shelf 02 at the start](../screenshots/10-level2-overview.jpg)
_Caption: The walkway runs through the middle. Instruments above and below it; sentries along it._

## The walkthrough

Both gratings must be squared up first, because every node's aim depends on
where the fan is pointing.

> [!WARNING]
> Use **fine** adjustments throughout — no `Shift`. Fine turns are the one
> action in this level that no sentry can hear from anywhere. The route below
> was played start to finish at human speed with the sentries never rising
> above zero awareness.

### Upper bank

**1.** Select the **Upper Grating Prism** (starts **25°**). Press `←` **five
times** → **0°**.

**2.** Select **Node A — Short-band Collector** (starts **40°**). Press `←`
**ten times** → **350°**. This aims violet + blue at the Violet Lock.

**3.** Select **Node B — Mid-band Collector** (starts **325°**). Press `→`
**nine times** → **10°**. This is the bonus lock's feed.

**4.** Select **Node C — Warm-band Collector** (starts **30°**). Press `←`
**seven times** → **355°**. Yellow + orange now reach the Solar Lock.

### Lower bank

**5.** Select the **Lower Grating Prism** (starts **340°**). Press `→` **four
times** → **0°**.

**6.** Select **Node D — Cold-pair Collector** (starts **35°**). Press `←`
**eight times** → **355°**. Blue + cyan head for the Azure Lock.

**7.** Select **Node E — Long-band Collector** (starts **60°**). Press `←`
**ten times** → **10°**. Orange + red head for the approach filter.

**8.** Select the **Ember Approach Filter**. It starts on **Cold half**, which
blocks the long bands completely. Press `Q` **once** → **Orange + Red**.

That is the whole puzzle: **54 adjustments**, no loud actions, all five locks.

![All five locks restored](../screenshots/13-campaign-victory.jpg)
_Caption: A perfect reading — four main objectives and the bonus, with peak awareness at zero._

## Quick solution

| Instrument            | From      | Keys     | To               |
| --------------------- | --------- | -------- | ---------------- |
| Upper Grating Prism   | 25°       | `←` × 5  | **0°**           |
| Node A — Short-band   | 40°       | `←` × 10 | **350°**         |
| Node B — Mid-band     | 325°      | `→` × 9  | **10°**          |
| Node C — Warm-band    | 30°       | `←` × 7  | **355°**         |
| Lower Grating Prism   | 340°      | `→` × 4  | **0°**           |
| Node D — Cold-pair    | 35°       | `←` × 8  | **355°**         |
| Node E — Long-band    | 60°       | `←` × 10 | **10°**          |
| Ember Approach Filter | Cold half | `Q` × 1  | **Orange + Red** |

## If the Upper Gate seals on you

The Violet Lock's corridor runs through the **Upper Gate**, which first seals
about **7 seconds** into the level and is dark for roughly **8 seconds** in
every 19.3-second cycle. If you work through the list above briskly you will
beat it. If you do not, you have two options, and both genuinely work:

**Wait it out.** Leave Node A aimed at 350° and carry on with the lower bank.
When the gate recedes, the lock charges and opens by itself.

**Take the bypass.** Aim **Node A** to **0°** instead (`←` × 8 from its
starting 40°) so the beam runs level _underneath_ the gate, then rotate the
**Bypass Nacre Mirror** from 180° to **225°** (`→` × 9) to fold it up into the
lock. This route never passes through the gate at all.

> [!TIP]
> The bypass finishes slightly faster than waiting, but it costs two more
> instruments' worth of adjustments. If you are not in a hurry, waiting is
> simpler.

![A route sealed mid-charge](../screenshots/11-level2-tide-sealed.jpg)
_Caption: A sealed corridor says so explicitly. The beam ends in a cross, and the lock names the barrier._

## The bonus lock

The Tidal Lock needs **Cyan + Green**, and Node B is the only thing that
resolves that pair. It is step 3 above — it costs nine presses and no risk at
all. There is no reason to skip it.

---

# Sentry survival guide

Two sentries patrol the central walkway on Shelf 02. **They react to sound
only.** They cannot see you, they cannot see light, and they do not care how
many locks you have opened.

## What makes noise

Noise is measured as a distance it carries through the water:

| Action                            | Carries                  | Safe on this shelf?    |
| --------------------------------- | ------------------------ | ---------------------- |
| Selecting, hovering, inspecting   | **Nothing at all**       | Always                 |
| Opening menus, reading the roster | **Nothing at all**       | Always                 |
| A fine turn (`←` `→`, wheel)      | **95 units**             | **Always — see below** |
| A coarse turn (`Shift`)           | **224 units**            | Risky near the walkway |
| Dragging a movable instrument     | 95 units (224 if coarse) | Usually fine           |
| Undo or redo                      | 95 units                 | Always                 |
| An intake surge (`F`)             | **335 units**            | Risky                  |

> [!NOTE]
> **The single most useful fact in this guide.** Every instrument on Shelf 02
> sits further than 95 units from the patrol routes — the closest, Node C, is
> 97 units away. A **fine adjustment therefore cannot be heard anywhere on
> this shelf**. If you never hold `Shift` and never press `F`, you cannot be
> caught. This is verified by an automated test, not an estimate.

## How a sentry escalates

| State          | What it looks like                  | What is happening           |
| -------------- | ----------------------------------- | --------------------------- |
| **Dormant**    | Drifting slowly                     | Start of the level only     |
| **Patrolling** | Steady route                        | Normal                      |
| **Suspicious** | Slows, turns toward you             | Awareness past 26%          |
| **Alert**      | Leaves the route, comes fast        | Awareness past 62%          |
| **Searching**  | Sweeping back and forth on the spot | Arrived; looking for ~3.4 s |
| **Settling**   | Returning to the route              | Giving up                   |

Awareness **falls on its own** whenever nothing is making noise. A single
careless turn is never fatal — you simply stop and let it bleed off.

> [!WARNING]
> **What actually gets you caught:** repeated coarse adjustments on an
> instrument near the walkway _while a sentry is close to it_. Sustained
> coarse turning at Node C takes roughly **ten seconds** to go from calm to
> captured. It is not subtle, and the awareness meter shows the whole thing.

## How to stay safe

1. **Never hold `Shift` on Shelf 02.** There is no adjustment in this level
   that needs it.
2. **Check the Disturbance meter** after anything loud. If it is rising, stop.
3. **Watch where the sentries are.** They pass closest to Node C roughly
   every 14–16 seconds.
4. **If one goes Suspicious, just stop.** Do nothing for a few seconds. It
   will settle and go back to its route.
5. **The `F` surge is almost never worth it.** It carries furthest of
   anything you can do.

---

# Tide barrier strategy

Three calcifying gates seal optical corridors on Shelf 02. Each runs a fixed,
repeating cycle. Nothing about them is random.

## The five phases

| Phase        | What you see            | Does it block light?      |
| ------------ | ----------------------- | ------------------------- |
| **Open**     | Clear channel           | No                        |
| **Warning**  | Amber, crystals seeding | No                        |
| **Closing**  | Calcite growing across  | **Partway through — yes** |
| **Blocked**  | Fully sealed            | Yes                       |
| **Receding** | Calcite withdrawing     | Clears partway through    |

[DIAGRAM:tide]

## The actual numbers

| Gate              | Guards            | Cycle  | Dark for | First seals at |
| ----------------- | ----------------- | ------ | -------- | -------------- |
| **Upper Gate**    | Violet Lock route | 19.3 s | 8.2 s    | 7.1 s          |
| **Lower Gate**    | Azure Lock route  | 18.9 s | 6.5 s    | 0.5 s          |
| **Ember Channel** | Ember Lock route  | 19.1 s | 6.0 s    | immediately    |

Every gate gives you **at least 2.7 seconds of amber warning before light
actually stops** — the warning phase plus the first part of closing, because
calcite has to grow across about 42% of the channel before it occludes
anything.

## How to use them

- **Read the Tide Cycle card.** It names the gate that matters most right now
  and counts down to its next change.
- **A lock that has already latched is safe.** Gates cannot close a lock that
  is already open — so bank the ones you can reach.
- **Do not fight a gate.** If a corridor is dark, the beam is stopped; no
  amount of re-aiming helps. Spend the time on another lock.
- **The Ember Channel is sealed when you arrive.** That is expected. Aim Node
  E and the filter anyway, and it will open on its own within a few seconds.

---

# Tips, tricks and advanced strategies

## For your first playthrough

- **Let the tutorial run.** It is seven steps on Shelf 01 and five on Shelf
  02, and it gates on real actions, so you cannot blunder past it.
- **Select things freely.** Inspecting costs nothing and makes no sound.
- **Fix the gratings first.** On Shelf 02 nothing downstream can be aimed
  sensibly until both prisms are squared up to 0°.
- **Use undo instead of hunting backwards.** `Z` restores the previous
  position exactly. Far better than trying to count presses back.
- **Read the sentence, not the colours.** Each lock tells you in words what
  it is missing.

## Advanced

- **Diagnose from the lock backwards.** Start at the dark lock, read its
  sentence, then look at the last instrument that feeds it and work upstream.
  The inspector tells you what each one is carrying.
- **Think in pairs.** Nearly every lock wants two adjacent bands, and nearly
  every node is placed to catch exactly one adjacent pair. If you need an
  unusual combination, you need a filter, not a different node.
- **Undo does not rewind the hazards.** It restores your instruments, but the
  tide cycle and sentry awareness keep running. Undo cannot get you out of a
  sealed corridor or a suspicious sentry.
- **Hints escalate only as far as you ask.** The first press names the lock
  and what it is missing. The second explains the optics. The third gives the
  exact adjustment and rings the instrument. Press once and think before
  pressing again.
- **Bank the easy locks first.** Open locks stay open. On Shelf 02 the Solar
  and Tidal locks are quick and gate-free; getting them banked early means a
  gate can never cost you them.
- **Watch intensity on long routes.** Splitters halve a beam. A lock will say
  _light arrives but is too faint_ if a route is split too many times.

---

# Troubleshooting

| Problem                                     | Why                                                  | Fix                                                                                         |
| ------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **No light reaches the lock**               | The route is broken upstream                         | Follow the beam back from the lock; the first place it stops is the problem                 |
| **The wrong colours arrive**                | The feeding node is catching a different pair        | Check the grating prism is at 0° first, then the node's aim                                 |
| **A beam vanishes at a mirror**             | It is hitting the dark back face                     | Rotate the mirror 180°                                                                      |
| **A filter is blocking what I need**        | Wrong preset                                         | Select it and press `Q`/`E`; the inspector names the current preset                         |
| **The lock says it is sealed by a barrier** | A gate is across the corridor                        | Wait for the cycle, or use an alternative route                                             |
| **Light arrives but is "too faint"**        | Too much splitting or too long a route               | Reduce splitting                                                                            |
| **A sentry has gone Suspicious**            | Something loud happened near it                      | Stop acting entirely for a few seconds; awareness decays by itself                          |
| **I cannot move an instrument**             | Most instruments are fixed by the reef               | Only instruments showing a movement area can be dragged; everything else rotates or retunes |
| **The instrument will not rotate**          | A filter is selected                                 | Filters tune with `Q`/`E` and never rotate                                                  |
| **Keys do nothing**                         | The stage does not have focus, or the game is paused | Click once on the stage; check for the pause overlay                                        |
| **No sound**                                | Browsers block audio until you interact              | Click or press a key once; check `M` has not muted it                                       |
| **Completely stuck**                        | —                                                    | Press `G` for a hint. Three presses gives you the exact answer                              |

---

# Completion and replay

## Victory

When every required lock is open the shelf restores: the coral relights and
the completion screen appears with your statistics.

| Statistic           | Meaning                         |
| ------------------- | ------------------------------- |
| **Time**            | How long the shelf took         |
| **Main objectives** | Required locks opened           |
| **Bonus objective** | Shelf 02 only — the Tidal Lock  |
| **Adjustments**     | Every rotation, move and retune |
| **Hints used**      | How many hint tiers you opened  |
| **Loud actions**    | Coarse adjustments and surges   |
| **Peak awareness**  | The highest any sentry reached  |

A **perfect reading** is every lock on the shelf, bonus included. Your best
time per shelf is remembered between sessions.

## Defeat

Only Shelf 02 can be lost, and only one way: a sentry's awareness reaching
100%. The defeat screen tells you which sentry, and what to do differently.

![The defeat screen](../screenshots/14-defeat.jpg)
_Caption: Defeat explains the cause rather than just announcing failure._

## Restarting and replaying

- **`R` or the Restart button** resets the shelf completely — instruments,
  locks, gates, sentries, timers and the undo history. If you have locks open
  it asks first.
- **Pause (`P`)** offers Resume, Restart, **Replay Tutorial**, Controls and
  Return to Menu.
- **Reef Shelves** on the main menu lets you replay any shelf you have
  reached.

## Improving a run

Once you can finish a shelf, the interesting targets are **fewer
adjustments**, **zero hints**, **zero loud actions** and a **faster time**.
The walkthroughs in this guide are 26 and 54 adjustments respectively, with
no hints and nothing loud — a solid baseline to beat.
