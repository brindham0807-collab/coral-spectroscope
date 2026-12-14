/**
 * CoralArt — procedural bioluminescent coral.
 *
 * Coral is grown once per level from a seeded stream and baked into an
 * offscreen canvas, so the detail costs nothing per frame. Each cluster is
 * a recursive branch system with calcite nodules, polyp lights and a
 * bloom pass; sea fans are drawn as a lattice of ribs.
 */

import { Random, valueNoise1D } from '../core/Random.js';
import { hsl, rgba, PALETTE } from './Palette.js';
import { TAU } from '../core/MathUtils.js';

/**
 * Recursive branch. Each call draws one limb and spawns children.
 */
function branch(ctx, rng, x, y, angle, length, width, depth, hue, glowPoints) {
  if (depth <= 0 || length < 4 || width < 0.5) return;

  // A limb curves slightly as it grows, which reads as organic growth.
  const curve = rng.range(-0.34, 0.34);
  const segs = 5;
  let px = x;
  let py = y;
  let a = angle;

  ctx.beginPath();
  ctx.moveTo(px, py);
  const pts = [{ x: px, y: py }];
  for (let i = 0; i < segs; i++) {
    a += curve / segs;
    px += Math.cos(a) * (length / segs);
    py += Math.sin(a) * (length / segs);
    ctx.lineTo(px, py);
    pts.push({ x: px, y: py });
  }
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.strokeStyle = hsl(hue + rng.range(-8, 8), 46, 14 + depth * 2.6, 0.95);
  ctx.stroke();

  // Inner luminous core along the limb.
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.lineWidth = Math.max(0.5, width * 0.3);
  ctx.strokeStyle = hsl(hue + 8, 82, 52, 0.3 + depth * 0.045);
  ctx.stroke();

  // Calcite nodules clustered at the joints.
  if (rng.chance(0.55)) {
    const p = rng.pick(pts);
    ctx.beginPath();
    ctx.arc(p.x, p.y, width * rng.range(0.5, 0.95), 0, TAU);
    ctx.fillStyle = hsl(hue - 10, 30, 22, 0.8);
    ctx.fill();
  }

  // Polyp lights — collected and drawn in a later additive pass.
  if (depth <= 3 && rng.chance(0.75)) {
    glowPoints.push({
      x: px,
      y: py,
      r: rng.range(1.3, 3.4),
      hue: hue + rng.range(-14, 22),
      a: rng.range(0.35, 1),
    });
  }

  const children = depth > 4 ? 2 : rng.chance(0.74) ? 2 : 1;
  for (let i = 0; i < children; i++) {
    const spread = rng.range(0.26, 0.72) * (i === 0 ? -1 : 1);
    branch(
      ctx,
      rng,
      px,
      py,
      a + spread,
      length * rng.range(0.62, 0.84),
      width * 0.68,
      depth - 1,
      hue,
      glowPoints,
    );
  }
}

/**
 * Draw one coral cluster. `up` is the direction it grows (-1 from the
 * floor, +1 hanging from the ceiling).
 */
export function drawCoralCluster(ctx, spec) {
  const rng = new Random(spec.seed ?? 1);
  const scale = spec.scale ?? 1;
  const hue = spec.hue ?? 186;
  const up = spec.flip ? 1 : -1;
  const glowPoints = [];

  ctx.save();
  ctx.translate(spec.x, spec.y);
  ctx.scale(scale, scale);

  // Base mound: a soft silhouette the branches rise from.
  const baseW = rng.range(56, 92);
  const baseH = rng.range(16, 30);
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, baseW);
  g.addColorStop(0, hsl(hue, 38, 16, 0.95));
  g.addColorStop(1, hsl(hue, 44, 7, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, baseW, baseH, 0, 0, TAU);
  ctx.fill();

  const trunks = rng.int(3, 5);
  for (let i = 0; i < trunks; i++) {
    const ox = rng.range(-baseW * 0.55, baseW * 0.55);
    const lean = rng.range(-0.42, 0.42);
    branch(
      ctx,
      rng,
      ox,
      0,
      up > 0 ? Math.PI / 2 + lean : -Math.PI / 2 + lean,
      rng.range(42, 76),
      rng.range(5.5, 9),
      6,
      hue,
      glowPoints,
    );
  }

  // Additive polyp bloom.
  ctx.globalCompositeOperation = 'lighter';
  for (const p of glowPoints) {
    const pg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 5);
    pg.addColorStop(0, hsl(p.hue, 95, 72, 0.9 * p.a));
    pg.addColorStop(0.35, hsl(p.hue, 92, 56, 0.35 * p.a));
    pg.addColorStop(1, hsl(p.hue, 90, 50, 0));
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * 5, 0, TAU);
    ctx.fill();

    ctx.fillStyle = hsl(p.hue, 100, 88, 0.95 * p.a);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * 0.5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  return glowPoints.length;
}

/** A sea fan: a lattice of ribs on a curved frame. */
export function drawSeaFan(ctx, spec) {
  const rng = new Random(spec.seed ?? 7);
  const scale = spec.scale ?? 1;
  const hue = spec.hue ?? 190;
  const h = rng.range(90, 140);
  const w = rng.range(70, 110);

  ctx.save();
  ctx.translate(spec.x, spec.y);
  ctx.scale(scale, scale);
  ctx.rotate(rng.range(-0.22, 0.22));

  // Outer frame.
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-w * 0.9, -h * 0.35, -w * 0.72, -h * 0.9, 0, -h);
  ctx.bezierCurveTo(w * 0.72, -h * 0.9, w * 0.9, -h * 0.35, 0, 0);
  ctx.closePath();
  ctx.fillStyle = hsl(hue, 42, 11, 0.5);
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = hsl(hue, 56, 24, 0.85);
  ctx.stroke();

  // Radiating ribs.
  const ribs = rng.int(11, 17);
  for (let i = 0; i < ribs; i++) {
    const t = (i + 0.5) / ribs;
    const a = -Math.PI / 2 + (t - 0.5) * 2.0;
    const len = h * (0.58 + 0.42 * Math.sin(t * Math.PI));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(
      Math.cos(a) * len * 0.5 + rng.range(-7, 7),
      Math.sin(a) * len * 0.5,
      Math.cos(a) * len,
      Math.sin(a) * len,
    );
    ctx.lineWidth = rng.range(0.7, 1.7);
    ctx.strokeStyle = hsl(hue + rng.range(-10, 14), 68, 36, 0.5);
    ctx.stroke();
  }

  // Cross-weave.
  ctx.globalCompositeOperation = 'lighter';
  for (let r = 0.3; r < 1; r += 0.17) {
    ctx.beginPath();
    for (let i = 0; i <= ribs; i++) {
      const t = i / ribs;
      const a = -Math.PI / 2 + (t - 0.5) * 2.0;
      const len = h * r * (0.58 + 0.42 * Math.sin(t * Math.PI));
      const px = Math.cos(a) * len;
      const py = Math.sin(a) * len;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = hsl(hue, 80, 48, 0.17);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * A coral-encrusted structural block — used to dress the static occluders
 * so a light-absorbing rectangle reads as part of the reef.
 */
export function drawReefBlock(ctx, rect, seed, hue = 196) {
  const rng = new Random(seed);
  const { x, y, w, h } = rect;

  // Stone body with a vertical gradient.
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, hsl(hue, 30, 15));
  g.addColorStop(0.55, hsl(hue, 26, 9));
  g.addColorStop(1, hsl(hue, 32, 6));
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, Math.min(9, h * 0.35));
  ctx.fill();

  // Edge highlight catching the light from above.
  ctx.strokeStyle = hsl(hue, 52, 30, 0.5);
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Encrusting texture: small lumps along the top edge.
  const lumps = Math.max(3, Math.floor(w / 26));
  for (let i = 0; i < lumps; i++) {
    const lx = x + ((i + 0.5) / lumps) * w + rng.range(-6, 6);
    const lr = rng.range(3, Math.min(11, h * 0.6));
    ctx.beginPath();
    ctx.arc(lx, y + rng.range(0, Math.min(5, h * 0.3)), lr, Math.PI, TAU);
    ctx.fillStyle = hsl(hue + rng.range(-12, 12), 34, 13, 0.9);
    ctx.fill();
  }

  // Sparse polyps so the block glows faintly.
  ctx.globalCompositeOperation = 'lighter';
  const polyps = Math.max(2, Math.floor((w * h) / 2600));
  for (let i = 0; i < polyps; i++) {
    const px = rng.range(x + 3, x + w - 3);
    const py = rng.range(y + 2, y + h - 2);
    const pr = rng.range(1, 2.4);
    const pg = ctx.createRadialGradient(px, py, 0, px, py, pr * 6);
    pg.addColorStop(0, hsl(hue + 10, 90, 64, 0.55));
    pg.addColorStop(1, hsl(hue + 10, 90, 54, 0));
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(px, py, pr * 6, 0, TAU);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Ancient instrument plinth embedded in the reef, drawn under a node. */
export function drawPlinth(ctx, x, y, r, seed = 3) {
  const rng = new Random(seed);
  ctx.save();
  ctx.translate(x, y);

  ctx.beginPath();
  ctx.ellipse(0, r * 0.62, r * 1.5, r * 0.46, 0, 0, TAU);
  ctx.fillStyle = rgba(PALETTE.abyss, 0.55);
  ctx.fill();

  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, rgba(PALETTE.midnightLift, 0.9));
  g.addColorStop(1, rgba(PALETTE.navyDeep, 0.95));
  ctx.beginPath();
  ctx.ellipse(0, r * 0.5, r * 1.3, r * 0.4, 0, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.turquoiseDim, 0.5);
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Engraved ring marks — this is a scientific instrument, not a rock.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const inner = r * 1.02;
    const outer = r * (1.16 + (i % 3 === 0 ? 0.1 : 0));
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner * 0.32 + r * 0.5);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer * 0.32 + r * 0.5);
    ctx.strokeStyle = rgba(PALETTE.brass, 0.3 + rng.range(0, 0.2));
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Gentle horizontal sway for decorative growth, driven by level time. */
export const swayAt = (seed, t) => (valueNoise1D(t * 0.35 + seed, seed | 0) - 0.5) * 2;
