/**
 * BeamArt — drawing the light itself.
 *
 * Every stroke here is derived from the segments the propagator produced,
 * so what the player sees is exactly what the simulation computed. Beams
 * are drawn with a hard bright core so they stay legible against the
 * decorative bloom of the reef, and energy pulses travel along them to
 * show direction of flow.
 */

import { TAU } from '../core/MathUtils.js';
import { maskColor, maskToBands, maskSize, MASK_WHITE, rgbaString } from '../optics/Spectrum.js';
import { PALETTE, rgba } from './Palette.js';
import { HitKind } from '../optics/Propagator.js';

/** Visual weight for a beam by how many bands it carries. */
function coreWidth(mask, intensity) {
  const n = maskSize(mask);
  return (1.5 + Math.min(2.4, n * 0.42)) * (0.55 + intensity * 0.45);
}

/**
 * Draw the whole beam field.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Array} segments
 * @param {number} time seconds
 * @param {object} opts { reduceMotion }
 */
export function drawBeams(ctx, segments, time, opts = {}) {
  if (segments.length === 0) return;
  const reduce = opts.reduceMotion === true;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  // ---- pass 1: broad atmospheric halo -------------------------------
  for (const s of segments) {
    const c = maskColor(s.mask);
    const w = coreWidth(s.mask, s.intensity);
    ctx.strokeStyle = rgbaString(c, 0.055 * s.intensity);
    ctx.lineWidth = w * 9;
    line(ctx, s);
  }

  // ---- pass 2: mid glow ---------------------------------------------
  for (const s of segments) {
    const c = maskColor(s.mask);
    const w = coreWidth(s.mask, s.intensity);
    ctx.strokeStyle = rgbaString(c, 0.17 * s.intensity);
    ctx.lineWidth = w * 3.4;
    line(ctx, s);
  }

  // ---- pass 3: chromatic edges for composite beams --------------------
  // A beam carrying several bands shows faint fringes of its extremes,
  // which is the visual cue that it still has to be separated.
  for (const s of segments) {
    if (maskSize(s.mask) < 2) continue;
    const bands = maskToBands(s.mask);
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const spread = coreWidth(s.mask, s.intensity) * 1.15;
    bands.forEach((b, i) => {
      const off = ((i / Math.max(1, bands.length - 1)) - 0.5) * 2 * spread;
      ctx.strokeStyle = rgba(b.css, 0.3 * s.intensity);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(s.x1 + nx * off, s.y1 + ny * off);
      ctx.lineTo(s.x2 + nx * off, s.y2 + ny * off);
      ctx.stroke();
    });
  }

  // ---- pass 4: the hard core ------------------------------------------
  for (const s of segments) {
    const c = maskColor(s.mask);
    const w = coreWidth(s.mask, s.intensity);
    ctx.strokeStyle = rgbaString(c, Math.min(1, 0.55 + s.intensity * 0.45));
    ctx.lineWidth = w;
    line(ctx, s);
    // Whitened centre line for full-spectrum light.
    if (s.mask === MASK_WHITE) {
      ctx.strokeStyle = rgba(PALETTE.nacre, 0.75 * s.intensity);
      ctx.lineWidth = Math.max(0.8, w * 0.42);
      line(ctx, s);
    }
  }

  // ---- pass 5: travelling energy pulses --------------------------------
  if (!reduce) {
    ctx.lineCap = 'butt';
    for (const s of segments) {
      const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
      if (len < 24) continue;
      const c = maskColor(s.mask);
      const period = 150;
      const phase = ((time * 210 + s.depth * 61) % period) / period;
      const w = coreWidth(s.mask, s.intensity);
      ctx.strokeStyle = rgbaString(c, 0.5 * s.intensity);
      ctx.lineWidth = w * 1.7;
      ctx.setLineDash([13, period - 13]);
      ctx.lineDashOffset = -phase * period;
      line(ctx, s);
      ctx.setLineDash([]);
    }
    ctx.lineCap = 'round';
  }

  // ---- pass 5b: direction chevrons ---------------------------------------
  // The travelling pulses above show flow, but they stop under reduced
  // motion and they read poorly on short runs. A static chevron at the
  // midpoint states the direction without relying on animation or colour.
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of segments) {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len = Math.hypot(dx, dy);
    if (len < 70) continue;
    const ux = dx / len;
    const uy = dy / len;
    const mx = s.x1 + ux * len * 0.5;
    const my = s.y1 + uy * len * 0.5;
    const size = 5 + Math.min(3, maskSize(s.mask) * 0.4);
    const c = maskColor(s.mask);

    ctx.strokeStyle = rgbaString(c, Math.min(1, 0.5 + s.intensity * 0.5));
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx - ux * size + uy * size * 0.85, my - uy * size - ux * size * 0.85);
    ctx.lineTo(mx + ux * size * 0.7, my + uy * size * 0.7);
    ctx.lineTo(mx - ux * size - uy * size * 0.85, my - uy * size + ux * size * 0.85);
    ctx.stroke();
  }

  // ---- pass 6: terminal flares ------------------------------------------
  for (const s of segments) {
    if (s.endsIn === HitKind.BOUNDS) continue;
    const c = maskColor(s.mask);
    const r = 4 + s.intensity * 9;
    const g = ctx.createRadialGradient(s.x2, s.y2, 0, s.x2, s.y2, r * 2.6);
    g.addColorStop(0, rgbaString(c, 0.62 * s.intensity));
    g.addColorStop(0.4, rgbaString(c, 0.2 * s.intensity));
    g.addColorStop(1, rgbaString(c, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x2, s.y2, r * 2.6, 0, TAU);
    ctx.fill();

    // An absorbed beam scatters instead of flaring cleanly.
    if (s.endsIn === HitKind.BARRIER || s.endsIn === HitKind.OCCLUDER) {
      ctx.strokeStyle = rgbaString(c, 0.3 * s.intensity);
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + time * 1.4 + s.depth;
        ctx.beginPath();
        ctx.moveTo(s.x2, s.y2);
        ctx.lineTo(s.x2 + Math.cos(a) * r * 1.3, s.y2 + Math.sin(a) * r * 1.3);
        ctx.stroke();
      }
    }

    // A beam stopped by a calcifying barrier gets an explicit cross, so
    // "this route is sealed" is not left to be inferred from a scatter.
    if (s.endsIn === HitKind.BARRIER) {
      const k = 7;
      ctx.strokeStyle = rgba(PALETTE.coral, 0.95);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(s.x2 - k, s.y2 - k);
      ctx.lineTo(s.x2 + k, s.y2 + k);
      ctx.moveTo(s.x2 + k, s.y2 - k);
      ctx.lineTo(s.x2 - k, s.y2 + k);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function line(ctx, s) {
  ctx.beginPath();
  ctx.moveTo(s.x1, s.y1);
  ctx.lineTo(s.x2, s.y2);
  ctx.stroke();
}

/**
 * The intake: a glowing aperture in the reef wall that the beam leaves.
 */
export function drawSource(ctx, src, time, reduceMotion = false) {
  const t = reduceMotion ? 0 : time;
  const pulse = 0.78 + 0.22 * Math.sin(t * 2.1 + src.phase);
  ctx.save();
  ctx.translate(src.x, src.y);

  // Housing: a brass collar set into the stone.
  ctx.rotate(src.angle);
  ctx.beginPath();
  ctx.moveTo(-26, -24);
  ctx.lineTo(4, -17);
  ctx.lineTo(4, 17);
  ctx.lineTo(-26, 24);
  ctx.closePath();
  const hg = ctx.createLinearGradient(-26, 0, 6, 0);
  hg.addColorStop(0, rgba(PALETTE.brassDark, 0.95));
  hg.addColorStop(1, rgba(PALETTE.brass, 0.8));
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.brass, 0.85);
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Iris rings.
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(-4 - i * 6, 0, 2.5, 15 - i * 3.2, 0, 0, TAU);
    ctx.strokeStyle = rgba(PALETTE.brass, 0.4 - i * 0.1);
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Emitting mouth.
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(2, 0, 0, 2, 0, 42);
  g.addColorStop(0, rgba(PALETTE.nacre, 0.95 * pulse));
  g.addColorStop(0.22, rgba(PALETTE.cyan, 0.6 * pulse));
  g.addColorStop(1, rgba(PALETTE.cyan, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(2, 0, 42, 0, TAU);
  ctx.fill();

  ctx.fillStyle = rgba(PALETTE.nacre, pulse);
  ctx.beginPath();
  ctx.ellipse(3, 0, 3.2, 13, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}
