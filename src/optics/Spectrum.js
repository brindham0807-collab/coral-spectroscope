/**
 * Spectrum — the single source of truth for wavelength channels.
 *
 * The game models light as seven discrete spectral bands. A beam's
 * composition is a 7-bit mask, which makes every comparison the
 * simulation needs (does this beam carry cyan? does this lock have its
 * signature?) an exact integer operation — no floating-point drift, no
 * ordering ambiguity, fully reproducible in tests.
 */

/** Ordered band table. Index === bit position in a spectral mask. */
export const BANDS = Object.freeze([
  {
    id: 'violet',
    index: 0,
    nm: 410,
    label: 'Violet',
    short: 'VI',
    css: '#9b6cff',
    glow: '#c7a4ff',
  },
  { id: 'blue', index: 1, nm: 460, label: 'Blue', short: 'BL', css: '#4d7cff', glow: '#9bb6ff' },
  { id: 'cyan', index: 2, nm: 495, label: 'Cyan', short: 'CY', css: '#45e6ff', glow: '#b4f6ff' },
  { id: 'green', index: 3, nm: 530, label: 'Green', short: 'GR', css: '#4ce36e', glow: '#b2f8c2' },
  {
    id: 'yellow',
    index: 4,
    nm: 575,
    label: 'Yellow',
    short: 'YE',
    css: '#ffe34d',
    glow: '#fff4b0',
  },
  {
    id: 'orange',
    index: 5,
    nm: 605,
    label: 'Orange',
    short: 'OR',
    css: '#ff9c3d',
    glow: '#ffd0a0',
  },
  { id: 'red', index: 6, nm: 660, label: 'Red', short: 'RD', css: '#ff5a52', glow: '#ffb3ae' },
]);

export const BAND_COUNT = BANDS.length;

/** Mask with every band present — "white" light. */
export const MASK_WHITE = (1 << BAND_COUNT) - 1; // 0b1111111 === 127
export const MASK_NONE = 0;

const BY_ID = new Map(BANDS.map((b) => [b.id, b]));

/** Look up a band record by its id. Throws on an unknown id — a typo in
 *  level data should fail loudly rather than silently drop a wavelength. */
export function band(id) {
  const b = BY_ID.get(id);
  if (!b) throw new Error(`Spectrum: unknown band id "${id}"`);
  return b;
}

/** Build a mask from band ids: maskOf('blue', 'cyan'). */
export function maskOf(...ids) {
  let m = 0;
  for (const id of ids.flat()) m |= 1 << band(id).index;
  return m;
}

/** The band ids present in a mask, in spectral order. */
export function maskToIds(mask) {
  const out = [];
  for (const b of BANDS) if (mask & (1 << b.index)) out.push(b.id);
  return out;
}

/** The band records present in a mask, in spectral order. */
export function maskToBands(mask) {
  const out = [];
  for (const b of BANDS) if (mask & (1 << b.index)) out.push(b);
  return out;
}

/** Number of bands set. */
export function maskSize(mask) {
  let n = 0;
  let m = mask;
  while (m) {
    m &= m - 1;
    n++;
  }
  return n;
}

export const hasBand = (mask, id) => (mask & (1 << band(id).index)) !== 0;
export const hasAll = (mask, required) => (mask & required) === required;
export const hasAny = (mask, probe) => (mask & probe) !== 0;
export const missingFrom = (mask, required) => required & ~mask;
export const extraOver = (mask, required) => mask & ~required;

/** Human-readable band list: "Blue + Cyan". */
export function describeMask(mask) {
  const names = maskToBands(mask).map((b) => b.label);
  if (names.length === 0) return 'none';
  if (names.length === BAND_COUNT) return 'full spectrum';
  return names.join(' + ');
}

/** Compact label: "BL·CY". */
export function shortMask(mask) {
  const s = maskToBands(mask).map((b) => b.short);
  return s.length ? s.join('·') : '—';
}

/**
 * Average display colour of a mask, for rendering a composite beam.
 * Mixes in linear-ish space so a full-spectrum beam reads as pale white
 * rather than muddy brown.
 */
export function maskColor(mask) {
  const bs = maskToBands(mask);
  if (bs.length === 0) return { r: 0, g: 0, b: 0 };
  if (bs.length === BAND_COUNT) return { r: 236, g: 252, b: 255 };
  let r = 0;
  let g = 0;
  let b = 0;
  for (const bd of bs) {
    const c = hexToRgb(bd.css);
    r += c.r * c.r;
    g += c.g * c.g;
    b += c.b * c.b;
  }
  const n = bs.length;
  // Boost toward white as more bands combine — additive light, not paint.
  const boost = 1 + (n - 1) * 0.1;
  return {
    r: Math.min(255, Math.round(Math.sqrt(r / n) * boost)),
    g: Math.min(255, Math.round(Math.sqrt(g / n) * boost)),
    b: Math.min(255, Math.round(Math.sqrt(b / n) * boost)),
  };
}

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

export function rgbaString({ r, g, b }, a = 1) {
  return `rgba(${r},${g},${b},${a})`;
}

export function maskCss(mask, alpha = 1) {
  return rgbaString(maskColor(mask), alpha);
}

/**
 * Normalised spectral position of a band, 0 at violet and 1 at red.
 * The prism uses this to fan wavelengths; the renderer uses it to place
 * spectral gradient stops.
 */
export function bandSpread(index) {
  return BAND_COUNT === 1 ? 0.5 : index / (BAND_COUNT - 1);
}

/** Signed fan offset in [-1, 1]: violet deflects one way, red the other. */
export function bandFan(index) {
  return bandSpread(index) * 2 - 1;
}
