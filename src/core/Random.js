/**
 * Random — a small, fast, seeded PRNG (mulberry32).
 *
 * Every decorative and procedural system in the game draws from a seeded
 * stream so that a level looks identical on every run and across restarts.
 * Gameplay logic never consults randomness; it is strictly for art.
 */
export class Random {
  constructor(seed = 1) {
    this.seed = seed >>> 0;
    this._s = this.seed;
  }

  /** Restore the stream to its original seed. */
  reset() {
    this._s = this.seed;
    return this;
  }

  /** Uniform float in [0, 1). */
  next() {
    this._s = (this._s + 0x6d2b79f5) >>> 0;
    let t = this._s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform float in [min, max). */
  range(min, max) {
    return min + (max - min) * this.next();
  }

  /** Uniform integer in [min, max]. */
  int(min, max) {
    return Math.floor(this.range(min, max + 1));
  }

  /** Random element of an array. */
  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }

  /** True with probability p. */
  chance(p) {
    return this.next() < p;
  }

  /** Approximately normal, mean 0, sd ~1 (sum of three uniforms). */
  gauss() {
    return (this.next() + this.next() + this.next() - 1.5) * 1.1547;
  }

  /** A derived, independent stream — handy for per-object noise. */
  fork(salt = 0) {
    return new Random((this._s ^ (salt * 0x9e3779b1)) >>> 0);
  }
}

/**
 * Deterministic value noise in 1D, used for drifting coral sway and
 * plankton motion without accumulating state.
 */
export function valueNoise1D(x, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  const h = (n) => {
    let t = (n ^ seed) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const a = h(i);
  const b = h(i + 1);
  const u = f * f * (3 - 2 * f);
  return a + (b - a) * u;
}
