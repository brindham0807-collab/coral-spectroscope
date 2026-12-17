/**
 * LEVEL 2 — THE SILENT CURRENT
 *
 * A deep shelf split by a central walkway. Two intakes feed two gratings;
 * each grating resolves its spectrum onto a bank of collection lenses.
 *
 * THE NETWORK
 * With a prism at 0° the seven bands leave at 0, ±5.67, ±11.33 and ±17
 * degrees. A lens placed 300 units out on the line *between* two adjacent
 * bands catches exactly that pair (each ~15 units off its axis) while the
 * next band out passes 44 units clear. The upper grating therefore
 * resolves cleanly onto three nodes:
 *
 *   -14.17° → violet + blue      (Node A)
 *    -2.83° → cyan  + green      (Node B)
 *    +8.50° → yellow + orange    (Node C)
 *
 * and the lower grating onto two:
 *
 *    -8.50° → blue + cyan        (Node D)
 *   +14.17° → orange + red       (Node E, set out at 380 units)
 *
 * WHAT MAKES THIS LEVEL DIFFERENT FROM LEVEL 1
 *  1. Three calcifying barriers run on staggered cycles, each sealing one
 *     corridor. The Violet route has a *second* path — straight through
 *     the gate, or the long way round via the nacre mirror — so a sealing
 *     barrier forces a real choice rather than a wait.
 *  2. Two sound-sensitive sentries patrol the walkway. Node C and Node D
 *     sit within earshot of it, so the order and coarseness of
 *     adjustments is itself a decision.
 *  3. Five locks, four of them required, drawing on different parts of the
 *     spectrum at once — the bands cannot simply be aimed one at a time.
 */

export const level2 = {
  id: 'level-2',
  number: 2,
  name: 'The Silent Current',
  subtitle: 'Deep Reef Shelf — Atoll Node 07',
  seed: 777013,
  objective: 'Restore four elemental locks without waking the walkway',
  blurb:
    'A deeper shelf where the reef has grown over the instrument. Calcifying barriers seal the optical corridors on a tide cycle, and the guardians of the central walkway answer to sound.',
  stealth: true,
  noiseScale: 1,
  noise: { baseRadius: 430, life: 1.25 },
  bounds: { x: 40, y: 60, w: 1520, h: 820 },
  initialSelection: 'prism-u',

  decor: {
    mood: 'deep',
    waterTint: '#040e1c',
    shaftCount: 3,
    planktonCount: 185,
    walkway: { x: 150, y: 398, w: 1300, h: 114 },
    coral: [
      { x: 120, y: 880, scale: 1.3, hue: 196, seed: 41 },
      { x: 420, y: 880, scale: 1.0, hue: 178, seed: 42 },
      { x: 960, y: 880, scale: 1.4, hue: 204, seed: 43 },
      { x: 1360, y: 880, scale: 1.15, hue: 188, seed: 44 },
      { x: 180, y: 60, scale: 1.2, hue: 206, seed: 45, flip: true },
      { x: 620, y: 60, scale: 0.95, hue: 190, seed: 46, flip: true },
      { x: 1080, y: 60, scale: 1.3, hue: 200, seed: 47, flip: true },
      { x: 1440, y: 60, scale: 1.0, hue: 183, seed: 48, flip: true },
    ],
    fans: [
      { x: 300, y: 300, scale: 0.75, hue: 205, seed: 51 },
      { x: 1320, y: 640, scale: 0.9, hue: 192, seed: 52 },
      { x: 560, y: 790, scale: 0.85, hue: 176, seed: 53 },
    ],
  },

  sources: [
    { id: 'intake-u', x: 120, y: 300, angleDeg: 0, intensity: 1, label: 'Upper Intake' },
    { id: 'intake-d', x: 120, y: 640, angleDeg: 0, intensity: 1, label: 'Lower Intake' },
  ],

  components: [
    /* ---------------- upper grating and its three nodes --------------- */
    { id: 'prism-u', kind: 'prism', x: 420, y: 300, rotationDeg: 25, label: 'Upper Grating Prism' },
    {
      id: 'lens-a',
      kind: 'lens',
      x: 711,
      y: 227,
      rotationDeg: 40,
      label: 'Node A — Short-band Collector',
    },
    {
      id: 'lens-b',
      kind: 'lens',
      x: 720,
      y: 285,
      rotationDeg: 325,
      label: 'Node B — Mid-band Collector',
    },
    {
      id: 'lens-c',
      kind: 'lens',
      x: 717,
      y: 344,
      rotationDeg: 30,
      label: 'Node C — Warm-band Collector',
    },

    /* ---------------- the detour mirror ------------------------------- */
    {
      id: 'mirror-a',
      kind: 'mirror',
      x: 1260,
      y: 227,
      rotationDeg: 180,
      label: 'Bypass Nacre Mirror',
      movable: true,
      bounds: { x: 1210, y: 196, w: 100, h: 72 },
    },

    /* ---------------- lower grating and its two nodes ----------------- */
    {
      id: 'prism-d',
      kind: 'prism',
      x: 420,
      y: 640,
      rotationDeg: 340,
      label: 'Lower Grating Prism',
    },
    {
      id: 'lens-d',
      kind: 'lens',
      x: 717,
      y: 596,
      rotationDeg: 35,
      label: 'Node D — Cold-pair Collector',
    },
    {
      id: 'lens-e',
      kind: 'lens',
      x: 789,
      y: 733,
      rotationDeg: 60,
      label: 'Node E — Long-band Collector',
    },
    {
      id: 'filter-e',
      kind: 'filter',
      x: 1000,
      y: 770,
      presetIndex: 11, // Cold half — blocks the long bands entirely
      label: 'Ember Approach Filter',
      movable: false,
    },
  ],

  locks: [
    {
      id: 'lock-violet',
      feeds: ['prism-u', 'lens-a', 'mirror-a'],
      element: 'violet',
      name: 'Violet Lock',
      x: 1260,
      y: 140,
      radius: 26,
      required: ['violet', 'blue'],
      holdTime: 2.4,
      note: 'Fed by Node A. Two routes reach it — one passes the upper gate.',
    },
    {
      id: 'lock-solar',
      feeds: ['prism-u', 'lens-c'],
      element: 'solar',
      name: 'Solar Lock',
      x: 1180,
      y: 300,
      radius: 26,
      required: ['yellow', 'orange'],
      holdTime: 1.6,
      note: 'Fed by Node C, within earshot of the walkway.',
    },
    {
      id: 'lock-azure',
      feeds: ['prism-d', 'lens-d'],
      element: 'azure',
      name: 'Azure Lock',
      x: 1180,
      y: 560,
      radius: 26,
      required: ['blue', 'cyan'],
      holdTime: 1.6,
      note: 'Fed by Node D through the lower gate.',
    },
    {
      id: 'lock-ember',
      feeds: ['prism-d', 'lens-e', 'filter-e'],
      element: 'ember',
      name: 'Ember Lock',
      x: 1200,
      y: 800,
      radius: 26,
      required: ['orange', 'red'],
      holdTime: 1.8,
      note: 'Fed by Node E. The approach filter must pass both long bands.',
    },
    {
      id: 'lock-tidal',
      feeds: ['prism-u', 'lens-b'],
      element: 'tidal',
      name: 'Tidal Lock',
      x: 1180,
      y: 360,
      radius: 26,
      required: ['cyan', 'green'],
      holdTime: 1.4,
      optional: true,
      note: 'Optional. Node B resolves this pair — restore it for a full reading.',
    },
  ],

  barriers: [
    {
      id: 'tide-upper',
      name: 'Upper Gate',
      x: 950,
      y: 100,
      w: 40,
      h: 100,
      grow: 'bottom',
      phaseOffset: 3.0,
      timings: { open: 7.0, warning: 2.5, closing: 1.6, blocked: 6.0, receding: 2.2 },
      shieldsLocks: ['lock-violet'],
      note: 'Seals the direct Node A corridor. The bypass mirror route runs beneath it.',
    },
    {
      id: 'tide-lower',
      name: 'Lower Gate',
      x: 950,
      y: 520,
      w: 40,
      h: 80,
      grow: 'top',
      phaseOffset: 11.0,
      timings: { open: 8.5, warning: 2.4, closing: 1.5, blocked: 4.5, receding: 2.0 },
      shieldsLocks: ['lock-azure'],
      note: 'Seals the Node D approach. Time the charge or wait it out.',
    },
    {
      id: 'tide-ember',
      name: 'Ember Channel',
      x: 1080,
      y: 740,
      w: 40,
      h: 90,
      grow: 'bottom',
      phaseOffset: 17.5,
      timings: { open: 9.5, warning: 2.2, closing: 1.4, blocked: 4.0, receding: 2.0 },
      shieldsLocks: ['lock-ember'],
      note: 'Seals the long-band channel past the approach filter.',
    },
  ],

  sentries: [
    {
      id: 'sentry-1',
      name: 'Walkway Sentry',
      route: [
        { x: 300, y: 452 },
        { x: 760, y: 440 },
        { x: 1180, y: 462 },
      ],
      config: { patrolSpeed: 58, hearingRadius: 300, graceTime: 2.0 },
    },
    {
      id: 'sentry-2',
      name: 'Deep Sentry',
      route: [
        { x: 1340, y: 462 },
        { x: 900, y: 452 },
        { x: 520, y: 442 },
      ],
      config: { patrolSpeed: 46, hearingRadius: 330, graceTime: 3.0, gain: 0.85 },
    },
  ],

  /**
   * Coral ledges flanking the walkway. They absorb every stray band, which
   * keeps the two shelves optically independent.
   */
  occluders: [
    { x: 150, y: 388, w: 1300, h: 10, kind: 'ledge' },
    { x: 150, y: 502, w: 1300, h: 10, kind: 'ledge' },
    { x: 40, y: 60, w: 1520, h: 28, kind: 'shelf' },
    { x: 40, y: 852, w: 1520, h: 28, kind: 'shelf' },
    { x: 1300, y: 600, w: 60, h: 200, kind: 'pillar' },
    { x: 40, y: 600, w: 46, h: 200, kind: 'pillar' },
  ],

  /**
   * Level 2 teaches its two hazards before either can punish the player:
   * the walkway and the noise it answers to, then the tide cycle.
   */
  tutorialSteps: [
    {
      id: 'overview',
      title: 'Atoll Node 07',
      text: 'Two intakes, two gratings. Each grating resolves its spectrum onto a bank of collection nodes, and every node catches a different pair of bands.',
      focus: { kind: 'component', id: 'prism-u' },
      advance: { on: 'acknowledge' },
      cta: 'Next',
    },
    {
      id: 'objectives',
      title: 'Four locks, plus one',
      text: 'Four locks are required to restore this shelf. The Tidal Lock is a bonus \u2014 leaving it dark costs you nothing, but all five is a perfect reading.',
      focus: { kind: 'lock', id: 'lock-tidal' },
      advance: { on: 'acknowledge' },
      cta: 'Next',
    },
    {
      id: 'sentries',
      title: 'The walkway listens',
      text: 'Two sentries patrol the centre. They answer to sound, never to light. Inspecting is silent; adjusting is not. A fine adjustment carries about 95 units, a fast one about 225, an intake surge about 335.',
      focus: { kind: 'walkway' },
      advance: { on: 'acknowledge' },
      cta: 'Next',
    },
    {
      id: 'noise-demo',
      title: 'Make one adjustment',
      text: 'Rotate the Upper Grating Prism and watch the Disturbance meter rise. This one sits far from the walkway, so it is safe. Awareness falls again whenever the water goes still.',
      focus: { kind: 'component', id: 'prism-u' },
      advance: { on: 'rotate', target: 'prism-u' },
      hint: 'Scroll the mouse wheel, or hold \u2190 / \u2192.',
    },
    {
      id: 'tides',
      title: 'Calcifying barriers',
      text: 'Three gates seal on a fixed tide cycle. Each warns in amber first, and the Tide Cycle card counts the seconds down. A sealed corridor stops light outright \u2014 route around it, or wait it out.',
      focus: { kind: 'barrier', id: 'tide-upper' },
      advance: { on: 'acknowledge' },
      cta: 'Begin',
    },
  ],

  /** Authored solution — proven completable by the regression suite. */
  solution: {
    'prism-u': { rotationDeg: 0 },
    'lens-a': { rotationDeg: 350 }, // -10° → direct to the Violet Lock
    'lens-b': { rotationDeg: 10 }, //  +10° → Tidal Lock (optional)
    'lens-c': { rotationDeg: 355 }, //  -5° → Solar Lock
    'prism-d': { rotationDeg: 0 },
    'lens-d': { rotationDeg: 355 }, //  -5° → Azure Lock
    'lens-e': { rotationDeg: 10 }, //  +10° → approach filter → Ember Lock
    'mirror-a': { rotationDeg: 225 }, // bypass route, used when the gate seals
    'filter-e': { presetIndex: 10 }, // Orange + Red
  },

  /** The alternative Violet route, also verified by the suite. */
  altSolution: {
    'lens-a': { rotationDeg: 0 }, // straight along y=227, under the gate
    'mirror-a': { rotationDeg: 225 },
  },
};

export default level2;
