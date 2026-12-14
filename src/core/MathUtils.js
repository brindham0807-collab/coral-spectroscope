/**
 * MathUtils — deterministic geometry helpers shared by the optical
 * simulation and the renderer. Everything here is pure: no allocation
 * of hidden state, no reliance on wall-clock time.
 */

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const EPS = 1e-7;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const clamp01 = (v) => clamp(v, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
export const smoothstep = (t) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

/** Shortest signed angular difference from `a` to `b`, in (-PI, PI]. */
export function angleDelta(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}

/** Normalise an angle into [0, TAU). */
export function normAngle(a) {
  let x = a % TAU;
  if (x < 0) x += TAU;
  return x;
}

/** Move `a` toward `b` by at most `maxStep` radians. */
export function approachAngle(a, b, maxStep) {
  const d = angleDelta(a, b);
  if (Math.abs(d) <= maxStep) return normAngle(b);
  return normAngle(a + Math.sign(d) * maxStep);
}

export const dist2 = (ax, ay, bx, by) => {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
};

export const dist = (ax, ay, bx, by) => Math.sqrt(dist2(ax, ay, bx, by));

/**
 * Reflect a unit direction about a plane with unit normal (nx, ny).
 * Returns a fresh {x, y}.
 */
export function reflect(dx, dy, nx, ny) {
  const d = 2 * (dx * nx + dy * ny);
  return { x: dx - d * nx, y: dy - d * ny };
}

/**
 * Ray / circle intersection. Ray is origin (ox,oy) + t * (dx,dy) with
 * (dx,dy) normalised. Returns the smallest t > minT, or -1.
 */
export function rayCircle(ox, oy, dx, dy, cx, cy, r, minT = EPS) {
  const mx = ox - cx;
  const my = oy - cy;
  const b = mx * dx + my * dy;
  const c = mx * mx + my * my - r * r;
  if (c > 0 && b > 0) return -1;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const sq = Math.sqrt(disc);
  let t = -b - sq;
  if (t < minT) t = -b + sq;
  return t >= minT ? t : -1;
}

/**
 * Ray / line-segment intersection.
 * Segment runs from (ax,ay) to (bx,by). Returns {t, u} where t is the
 * ray parameter and u the normalised position along the segment, or null.
 */
export function raySegment(ox, oy, dx, dy, ax, ay, bx, by, minT = EPS) {
  const ex = bx - ax;
  const ey = by - ay;
  const denom = dx * ey - dy * ex;
  if (Math.abs(denom) < EPS) return null; // parallel
  const px = ax - ox;
  const py = ay - oy;
  const t = (px * ey - py * ex) / denom;
  const u = (px * dy - py * dx) / denom;
  if (t < minT || u < 0 || u > 1) return null;
  return { t, u };
}

/**
 * Ray / axis-aligned rectangle (slab method).
 * Returns the smallest t > minT at which the ray is inside, or -1.
 */
export function rayRect(ox, oy, dx, dy, x, y, w, h, minT = EPS) {
  let tmin = -Infinity;
  let tmax = Infinity;

  if (Math.abs(dx) < EPS) {
    if (ox < x || ox > x + w) return -1;
  } else {
    const t1 = (x - ox) / dx;
    const t2 = (x + w - ox) / dx;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
  }

  if (Math.abs(dy) < EPS) {
    if (oy < y || oy > y + h) return -1;
  } else {
    const t1 = (y - oy) / dy;
    const t2 = (y + h - oy) / dy;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
  }

  if (tmax < tmin || tmax < minT) return -1;
  return tmin >= minT ? tmin : tmax;
}

/** Shortest distance from point P to segment AB. */
export function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const ex = bx - ax;
  const ey = by - ay;
  const len2 = ex * ex + ey * ey;
  if (len2 < EPS) return dist(px, py, ax, ay);
  let t = ((px - ax) * ex + (py - ay) * ey) / len2;
  t = clamp01(t);
  return dist(px, py, ax + ex * t, ay + ey * t);
}

/** Does the segment AB come within `r` of circle centre C? */
export function segmentHitsCircle(ax, ay, bx, by, cx, cy, r) {
  return pointSegmentDistance(cx, cy, ax, ay, bx, by) <= r;
}

export const pointInRect = (px, py, x, y, w, h) =>
  px >= x && px <= x + w && py >= y && py <= y + h;

/** Round to a fixed number of decimals — used to quantise trace keys. */
export const quantise = (v, step) => Math.round(v / step) * step;
