/**
 * LEVEL 1 — THE FIRST DISPERSION
 *
 * A single-screen teaching puzzle on a calm bioluminescent shelf. No tide
 * barriers, no sentries: the player learns the four verbs of the
 * spectroscope — disperse, collimate, reflect, filter.
 *
 * GEOMETRY NOTE
 * The prism re-emits each band along `rotation + fan(band)`, where the fan
 * spans ±17°. With the prism at 0° the bands leave at:
 *     violet -17°, blue -11.33°, cyan -5.67°, green 0°,
 *     yellow +5.67°, orange +11.33°, red +17°
 * The collimating lens sits 300 units away on the -14.07° line... no:
 * it sits on the -8.43° line, the midpoint between blue and cyan, so that
 * only those two bands fall inside its 24-unit aperture (each ~15 units
 * off axis) while violet and green pass 44 units clear of it.
 *
 *   source ─▶ prism ─┬─ green ──────────────▶ Verdant lock
 *                    └─ blue+cyan ─▶ lens ─▶ mirror ─▶ filter ─▶ Azure lock
 */

export const level1 = {
  id: 'level-1',
  number: 1,
  name: 'The First Dispersion',
  subtitle: 'Shallow Reef Shelf — Atoll Node 01',
  seed: 20240117,
  objective: 'Disperse the intake and satisfy both absorption locks',
  blurb:
    'A quiet shelf where the old spectroscope still draws current. Learn how the instrument separates light, and feed each elemental lock the signature it absorbs.',
  stealth: false,
  bounds: { x: 40, y: 70, w: 1520, h: 810 },
  // Nothing starts selected: the tutorial's second step asks the player
  // to click the prism, and a pre-selected prism would satisfy that gate
  // before they ever touched it.
  initialSelection: null,

  /** Ambient art direction for this shelf. */
  decor: {
    mood: 'shallow',
    waterTint: '#071b2e',
    shaftCount: 5,
    planktonCount: 150,
    coral: [
      { x: 150, y: 880, scale: 1.25, hue: 186, seed: 11 },
      { x: 330, y: 880, scale: 0.9, hue: 168, seed: 12 },
      { x: 560, y: 880, scale: 1.45, hue: 196, seed: 13 },
      { x: 880, y: 880, scale: 1.05, hue: 174, seed: 14 },
      { x: 1180, y: 880, scale: 1.35, hue: 190, seed: 15 },
      { x: 1420, y: 880, scale: 0.95, hue: 205, seed: 16 },
      { x: 240, y: 70, scale: 1.1, hue: 200, seed: 21, flip: true },
      { x: 700, y: 70, scale: 0.85, hue: 182, seed: 22, flip: true },
      { x: 1320, y: 70, scale: 1.2, hue: 193, seed: 23, flip: true },
    ],
    fans: [
      { x: 1000, y: 720, scale: 1.0, hue: 172, seed: 31 },
      { x: 300, y: 700, scale: 0.8, hue: 198, seed: 32 },
    ],
  },

  sources: [
    {
      id: 'intake-1',
      x: 150,
      y: 440,
      angleDeg: 0,
      intensity: 1,
      label: 'Atoll Current Intake',
    },
  ],

  components: [
    {
      id: 'prism-1',
      kind: 'prism',
      x: 430,
      y: 440,
      rotationDeg: 35,
      label: 'Primary Dispersion Prism',
    },
    {
      id: 'lens-1',
      kind: 'lens',
      x: 727,
      y: 396,
      rotationDeg: 320,
      label: 'Collimating Lens',
    },
    {
      id: 'mirror-1',
      kind: 'mirror',
      x: 727,
      y: 200,
      rotationDeg: 70,
      label: 'Nacre Mirror',
      movable: true,
      bounds: { x: 672, y: 165, w: 110, h: 80 },
    },
    {
      id: 'filter-1',
      kind: 'filter',
      x: 900,
      y: 200,
      presetIndex: 3, // starts tuned to Green — wrong for the Azure lock
      label: 'Calcite Absorption Filter',
      movable: false,
    },
  ],

  locks: [
    {
      id: 'lock-verdant',
      feeds: ['prism-1'],
      element: 'verdant',
      name: 'Verdant Lock',
      x: 1150,
      y: 440,
      radius: 30,
      required: ['green'],
      holdTime: 1.0,
      note: 'Absorbs the mid-spectrum band that leaves the prism along its facing.',
    },
    {
      id: 'lock-azure',
      feeds: ['prism-1', 'lens-1', 'mirror-1', 'filter-1'],
      element: 'azure',
      name: 'Azure Lock',
      x: 1100,
      y: 200,
      radius: 30,
      required: ['blue', 'cyan'],
      holdTime: 1.2,
      note: 'Needs two neighbouring short wavelengths delivered together.',
    },
  ],

  barriers: [],
  sentries: [],

  /** Static coral that absorbs stray light. */
  occluders: [
    { x: 40, y: 826, w: 1520, h: 54, kind: 'shelf' },
    { x: 40, y: 70, w: 1520, h: 36, kind: 'shelf' },
  ],

  /**
   * The interactive onboarding sequence. Each step waits on a real player
   * action; `validateSteps` proves every gate is reachable in this level.
   */
  tutorialSteps: [
    {
      id: 'objective',
      title: 'The instrument',
      text: 'The intake on the left pours white light into the network \u2014 all seven wavelength bands at once. Separate them, and deliver the right combination to each elemental lock.',
      focus: { kind: 'source', id: 'intake-1' },
      advance: { on: 'acknowledge' },
      cta: 'Show me the prism',
    },
    {
      id: 'select-prism',
      title: 'Select the prism',
      text: 'Click the Primary Dispersion Prism, ringed on the stage. Selecting is free: it makes no sound and changes nothing.',
      focus: { kind: 'component', id: 'prism-1' },
      advance: { on: 'select', target: 'prism-1' },
      hint: 'Click the glowing ring, or press Tab to cycle through the network.',
    },
    {
      id: 'dispersion',
      title: 'Dispersion',
      text: 'The prism re-emits the spectrum as a 34\u00b0 fan along its facing. Green leaves straight ahead, violet trails counter-clockwise, red clockwise. Rotate it and watch the fan sweep.',
      focus: { kind: 'component', id: 'prism-1' },
      advance: { on: 'rotate', target: 'prism-1' },
      hint: 'Scroll the mouse wheel over the stage, or hold \u2190 / \u2192.',
    },
    {
      id: 'routing',
      title: 'Collecting a pair',
      text: 'A lens gathers whatever enters its aperture and re-emits it along its own axis. Blue and cyan fall into this one. Select it and rotate it \u2014 the output follows the lens, not the incoming angle.',
      focus: { kind: 'component', id: 'lens-1' },
      advance: { on: 'rotate', target: 'lens-1' },
      hint: 'Click the Collimating Lens first, then scroll.',
    },
    {
      id: 'filters',
      title: 'Filters subtract',
      text: 'A filter passes only the bands it is tuned to and absorbs the rest. This one starts on Green, which blocks everything the Azure Lock needs. Select it and retune.',
      focus: { kind: 'component', id: 'filter-1' },
      advance: { on: 'retune', target: 'filter-1' },
      hint: 'Q and E step the pass-band backwards and forwards.',
    },
    {
      id: 'locks',
      title: 'Reading a lock',
      text: 'The panel on the right lists every lock. NEED is the signature it absorbs, GOT is what is arriving now, and the line underneath says exactly what is missing.',
      focus: { kind: 'lock', id: 'lock-azure' },
      advance: { on: 'acknowledge' },
      cta: 'Got it',
    },
    {
      id: 'first-lock',
      title: 'Open your first lock',
      text: 'The Verdant Lock absorbs green alone \u2014 the band that leaves the prism straight along its facing. Aim it, and hold steady while the lock charges.',
      focus: { kind: 'lock', id: 'lock-verdant' },
      advance: { on: 'lockCount', count: 1 },
      hint: 'Set the prism facing to about 0\u00b0 so green runs level into the lock.',
    },
  ],

  /**
   * The authored solution. Used by the regression suite to prove the level
   * is completable; it is never shown to the player.
   */
  solution: {
    'prism-1': { rotationDeg: 0 },
    'lens-1': { rotationDeg: 270 },
    'mirror-1': { rotationDeg: 45 },
    'filter-1': { presetIndex: 7 }, // Blue + Cyan
  },
};

export default level1;
