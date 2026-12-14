/**
 * Palette — the single colour language for the whole game.
 *
 *   deep navy      background void
 *   midnight blue  environmental shadow
 *   cyan           incoming light
 *   turquoise      active optical paths
 *   violet         special spectral effects
 *   amber          elemental warning states
 *   coral red      danger / failure
 *   emerald        successful lock activation
 */

export const PALETTE = Object.freeze({
  navyDeep: '#03080f',
  navy: '#061423',
  midnight: '#0b2136',
  midnightLift: '#10304b',
  abyss: '#01040a',

  cyan: '#6ff2ff',
  cyanDim: '#2f8fa6',
  turquoise: '#37d6bb',
  turquoiseDim: '#1d7a6d',
  violet: '#a07bff',
  violetDim: '#5b43a0',
  amber: '#ffc24d',
  amberDim: '#a0742a',
  coral: '#ff6b63',
  coralDim: '#9c3a35',
  emerald: '#4ce39a',
  emeraldDim: '#1f7a53',

  ink: '#cfeef2',
  inkDim: '#7fa6b5',
  inkFaint: 'rgba(127,166,181,0.42)',

  nacre: '#dff6f8',
  brass: '#c9a86a',
  brassDark: '#6b5531',
  calcite: '#dfe9f2',
  calciteCore: '#9fb6c9',
});

/** rgba() from a hex string plus alpha. */
export function rgba(hex, a) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

/** Mix two hex colours; t = 0 gives a, t = 1 gives b. */
export function mix(a, b, t) {
  const pa = a.replace('#', '');
  const pb = b.replace('#', '');
  const ch = (s, i) => parseInt(s.slice(i, i + 2), 16);
  const r = Math.round(ch(pa, 0) + (ch(pb, 0) - ch(pa, 0)) * t);
  const g = Math.round(ch(pa, 2) + (ch(pb, 2) - ch(pa, 2)) * t);
  const bl = Math.round(ch(pa, 4) + (ch(pb, 4) - ch(pa, 4)) * t);
  return `rgb(${r},${g},${bl})`;
}

/** hsl helper for procedural coral, which varies by hue per cluster. */
export const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

/** Logical design resolution. All level geometry is authored in these units. */
export const STAGE = Object.freeze({ width: 1600, height: 900 });
