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
  initialSelection: 'prism-1',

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

  tutorial: [
    {
      title: 'Atoll Node 01',
      text: 'The intake carries white light — every wavelength at once. Click a component to inspect it, then use the mouse wheel or ← → to rotate.',
      until: 'time',
      duration: 9,
    },
    {
      title: 'Dispersion',
      text: 'The prism re-emits the spectrum as a fan along its facing. Green leaves straight along the facing; violet trails counter-clockwise, red clockwise. Aim the green band at the Verdant Lock.',
      until: 'lock',
      count: 1,
      minTime: 1.5,
    },
    {
      title: 'Collimation',
      text: 'Blue and cyan fall into the lens aperture. A lens gathers whatever enters and sends it all out along its own axis — rotate it toward the mirror above.',
      until: 'beat',
      beat: 'rotated-lens',
      minTime: 1,
    },
    {
      title: 'Reflection and absorption',
      text: 'The mirror bounces light off its bright face at an equal angle. Beyond it, the filter only passes the band it is tuned to — press Q or E to retune it.',
      until: 'lock',
      count: 2,
      minTime: 1,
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
