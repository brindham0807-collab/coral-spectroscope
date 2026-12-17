/**
 * FocusArt — the contextual highlight the tutorial and hints point with.
 *
 * One pulsing ring plus an animated chevron, drawn in world space so it
 * tracks whatever it is pointing at. Reduced motion freezes the pulse and
 * the chevron's travel but keeps the ring, because the ring is the
 * information — the animation is only emphasis.
 */

import { PALETTE, rgba } from './Palette.js';

/**
 * Resolve a focus descriptor against a live level.
 * @returns {{x:number,y:number,r:number,label:string}|null}
 */
export function resolveFocus(level, focus) {
  if (!focus) return null;
  switch (focus.kind) {
    case 'component': {
      const c = level.componentById(focus.id);
      if (!c) return null;
      const r = c.def.shape === 'surface' ? (c.def.halfLength ?? 30) + 14 : c.def.radius + 18;
      return { x: c.x, y: c.y, r, label: c.label };
    }
    case 'lock': {
      const l = level.locks.find((k) => k.id === focus.id);
      return l ? { x: l.x, y: l.y, r: l.radius + 18, label: l.name } : null;
    }
    case 'source': {
      const s = level.sources.find((k) => k.id === focus.id);
      return s ? { x: s.x, y: s.y, r: 46, label: s.label } : null;
    }
    case 'barrier': {
      const b = level.barriers.find((k) => k.id === focus.id);
      if (!b) return null;
      return {
        x: b.x + b.w / 2,
        y: b.y + b.h / 2,
        r: Math.max(b.w, b.h) * 0.8 + 16,
        label: b.name,
      };
    }
    case 'walkway': {
      const w = level.decor?.walkway;
      if (!w) return null;
      return { x: w.x + w.w / 2, y: w.y + w.h / 2, r: w.h * 0.9, label: 'Central walkway' };
    }
    default:
      return null;
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x,y,r,label}} target
 * @param {number} time seconds
 * @param {object} opts { reduceMotion, tone }
 */
export function drawFocus(ctx, target, time, opts = {}) {
  const { reduceMotion = false, tone = 'cyan' } = opts;
  const accent = tone === 'amber' ? PALETTE.amber : PALETTE.cyan;

  const pulse = reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 3.1);
  const r = target.r + (reduceMotion ? 6 : pulse * 9);

  ctx.save();
  ctx.translate(target.x, target.y);

  // Soft halo so the ring reads against bright coral as well as deep water.
  const g = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r * 1.5);
  g.addColorStop(0, rgba(accent, 0));
  g.addColorStop(0.7, rgba(accent, 0.13 + pulse * 0.07));
  g.addColorStop(1, rgba(accent, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2);
  ctx.fill();

  // The ring itself: a dashed circle that slowly turns.
  ctx.strokeStyle = rgba(accent, 0.85);
  ctx.lineWidth = 2.4;
  ctx.setLineDash([11, 9]);
  ctx.lineDashOffset = reduceMotion ? 0 : -time * 26;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Four corner ticks — a second, colour-independent cue that this is
  // the thing being pointed at.
  ctx.strokeStyle = rgba(accent, 0.95);
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i + Math.PI / 4;
    const x0 = Math.cos(a) * (r + 5);
    const y0 = Math.sin(a) * (r + 5);
    const x1 = Math.cos(a) * (r + 15);
    const y1 = Math.sin(a) * (r + 15);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  // A chevron above the target, travelling down toward it.
  const bob = reduceMotion ? 0 : Math.sin(time * 2.6) * 7;
  const cy = -r - 30 + bob;
  ctx.strokeStyle = rgba(accent, 0.95);
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, cy - 8);
  ctx.lineTo(0, cy + 4);
  ctx.lineTo(11, cy - 8);
  ctx.stroke();

  ctx.restore();
}
