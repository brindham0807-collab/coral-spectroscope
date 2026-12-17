/**
 * SentryArt — the reef guardians and the sound they hear.
 *
 * A sentry is drawn as a drifting cnidarian: a translucent bell with
 * trailing fronds and a ring of sensory cilia. Its state is readable in
 * three independent ways — the colour of its field, the shape of the
 * indicator above it, and the awareness arc around it — so no critical
 * information rests on hue alone.
 */

import { TAU, clamp01, lerp } from '../core/MathUtils.js';
import { PALETTE, rgba } from './Palette.js';
import { SentryState, SENTRY_STATE_LABEL } from '../world/Sentry.js';

const STATE_STYLE = {
  dormant: { color: PALETTE.turquoiseDim, glyph: 'dot', pulse: 0.3 },
  patrolling: { color: PALETTE.turquoise, glyph: 'dot', pulse: 0.5 },
  suspicious: { color: PALETTE.amber, glyph: 'query', pulse: 1.4 },
  alert: { color: PALETTE.coral, glyph: 'bang', pulse: 3.2 },
  searching: { color: PALETTE.amber, glyph: 'scan', pulse: 2.1 },
  recovering: { color: PALETTE.cyanDim, glyph: 'dot', pulse: 0.8 },
};

/** The patrol route, drawn faintly so the player can read the pattern. */
export function drawPatrolRoute(ctx, sentry) {
  ctx.save();
  ctx.beginPath();
  sentry.route.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.setLineDash([7, 11]);
  ctx.strokeStyle = rgba(PALETTE.turquoiseDim, 0.4);
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.setLineDash([]);

  for (const p of sentry.route) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.4, 0, TAU);
    ctx.fillStyle = rgba(PALETTE.navyDeep, 0.9);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.turquoiseDim, 0.7);
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawSentry(ctx, sentry, state) {
  const t = state.reduceMotion ? 0 : state.time;
  const style = STATE_STYLE[sentry.state] ?? STATE_STYLE.patrolling;
  const alertness = clamp01(sentry.suspicion);
  const bell = 26;
  const bob = Math.sin(sentry.bodyPhase) * 3.5;

  ctx.save();
  ctx.translate(sentry.x, sentry.y + bob);

  /* ---- hearing field ------------------------------------------------- */
  // Shown only once it is paying attention, so a calm reef stays clean.
  if (alertness > 0.04 || sentry.state === SentryState.SEARCHING) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const hr = sentry.cfg.hearingRadius;
    const g = ctx.createRadialGradient(0, 0, hr * 0.2, 0, 0, hr);
    const a = 0.03 + alertness * 0.06;
    g.addColorStop(0, rgba(style.color, a));
    g.addColorStop(1, rgba(style.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, hr, 0, TAU);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, hr, 0, TAU);
    ctx.strokeStyle = rgba(style.color, 0.1 + alertness * 0.18);
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 14]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  /* ---- trailing fronds ------------------------------------------------ */
  ctx.save();
  ctx.rotate(sentry.facing + Math.PI / 2);
  const frondCount = 7;
  for (let i = 0; i < frondCount; i++) {
    const off = (i / (frondCount - 1) - 0.5) * bell * 1.4;
    const wave = Math.sin(t * 2.4 + i * 0.8 + sentry.bodyPhase) * 7;
    const len = bell * (1.5 + (i % 2) * 0.6) * (1 + alertness * 0.3);
    ctx.beginPath();
    ctx.moveTo(off * 0.6, bell * 0.45);
    ctx.quadraticCurveTo(
      off + wave,
      bell * 0.45 + len * 0.55,
      off * 0.8 + wave * 1.6,
      bell * 0.45 + len,
    );
    ctx.strokeStyle = rgba(style.color, 0.26 + alertness * 0.22);
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();

  /* ---- bell ------------------------------------------------------------ */
  ctx.save();
  ctx.rotate(sentry.facing + Math.PI / 2);
  const squash = 1 + Math.sin(sentry.bodyPhase * 1.6) * 0.07;

  ctx.beginPath();
  ctx.ellipse(0, 0, bell * 0.95, bell * 0.8 * squash, 0, Math.PI, TAU);
  ctx.lineTo(bell * 0.95, bell * 0.35);
  ctx.quadraticCurveTo(0, bell * 0.6, -bell * 0.95, bell * 0.35);
  ctx.closePath();

  const bg = ctx.createRadialGradient(0, -bell * 0.25, 2, 0, 0, bell * 1.1);
  bg.addColorStop(0, rgba(PALETTE.nacre, 0.3));
  bg.addColorStop(0.45, rgba(style.color, 0.3 + alertness * 0.25));
  bg.addColorStop(1, rgba(PALETTE.navyDeep, 0.72));
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = rgba(style.color, 0.75 + alertness * 0.25);
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Internal radial canals.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const a = Math.PI + (i / 4) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(0, bell * 0.1);
    ctx.lineTo(Math.cos(a) * bell * 0.8, Math.sin(a) * bell * 0.68);
    ctx.strokeStyle = rgba(style.color, 0.3);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();

  // Sensory cilia around the rim — these are its "ears".
  const cilia = 16;
  for (let i = 0; i < cilia; i++) {
    const a = Math.PI + (i / (cilia - 1)) * Math.PI;
    const flick = Math.sin(t * 7 * style.pulse + i) * 0.5 + 0.5;
    const len = 3 + flick * (2 + alertness * 5);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * bell * 0.95, Math.sin(a) * bell * 0.8);
    ctx.lineTo(Math.cos(a) * (bell * 0.95 + len), Math.sin(a) * (bell * 0.8 + len));
    ctx.strokeStyle = rgba(style.color, 0.4 + alertness * 0.4);
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // Core light.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const corePulse = 0.5 + 0.5 * Math.sin(t * 2.4 * style.pulse + sentry.bodyPhase);
  const cg = ctx.createRadialGradient(0, -bell * 0.15, 0, 0, -bell * 0.15, bell * 0.9);
  cg.addColorStop(0, rgba(style.color, 0.55 + corePulse * 0.35));
  cg.addColorStop(1, rgba(style.color, 0));
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(0, -bell * 0.15, bell * 0.9, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.restore(); // facing

  /* ---- awareness arc ----------------------------------------------------- */
  if (alertness > 0.02) {
    const ar = bell + 13;
    ctx.beginPath();
    ctx.arc(0, 0, ar, -Math.PI / 2, -Math.PI / 2 + alertness * TAU);
    ctx.strokeStyle = rgba(style.color, 0.95);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();
    // Threshold ticks so the player can see how close to alert it is.
    for (const th of [sentry.cfg.thresholdSuspicious, sentry.cfg.thresholdAlert]) {
      const a = -Math.PI / 2 + th * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (ar - 5), Math.sin(a) * (ar - 5));
      ctx.lineTo(Math.cos(a) * (ar + 5), Math.sin(a) * (ar + 5));
      ctx.strokeStyle = rgba(PALETTE.ink, 0.5);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  /* ---- state indicator ---------------------------------------------------- */
  drawStateGlyph(ctx, style, -bell - 26, t, alertness);

  ctx.restore();

  /* ---- investigation marker ------------------------------------------------- */
  if (
    sentry.hasTarget &&
    (sentry.state === SentryState.ALERT || sentry.state === SentryState.SEARCHING)
  ) {
    ctx.save();
    ctx.translate(sentry.investigateX, sentry.investigateY);
    const p = (t * 1.2) % 1;
    ctx.beginPath();
    ctx.arc(0, 0, 10 + p * 18, 0, TAU);
    ctx.strokeStyle = rgba(PALETTE.coral, (1 - p) * 0.6);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-7, -7);
    ctx.lineTo(7, 7);
    ctx.moveTo(7, -7);
    ctx.lineTo(-7, 7);
    ctx.strokeStyle = rgba(PALETTE.coral, 0.8);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
}

function drawStateGlyph(ctx, style, y, t, alertness) {
  const bob = Math.sin(t * 3 * style.pulse) * 2;
  ctx.save();
  ctx.translate(0, y + bob);

  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, TAU);
  ctx.fillStyle = rgba(PALETTE.navyDeep, 0.88);
  ctx.fill();
  ctx.strokeStyle = rgba(style.color, 0.9);
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.strokeStyle = rgba(style.color, 1);
  ctx.fillStyle = rgba(style.color, 1);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';

  switch (style.glyph) {
    case 'bang':
      ctx.beginPath();
      ctx.moveTo(0, -5.5);
      ctx.lineTo(0, 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 4.6, 1.5, 0, TAU);
      ctx.fill();
      break;
    case 'query':
      ctx.beginPath();
      ctx.arc(0, -2.2, 3.2, Math.PI, TAU * 0.78);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(1.6, 0.4);
      ctx.lineTo(0, 2.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 5, 1.4, 0, TAU);
      ctx.fill();
      break;
    case 'scan': {
      const sweep = Math.sin(t * 4) * 0.8;
      ctx.beginPath();
      ctx.arc(0, 0, 5.2, sweep - 0.9, sweep + 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 2.4, sweep - 1.3, sweep + 1.3);
      ctx.stroke();
      break;
    }
    default:
      ctx.beginPath();
      ctx.arc(0, 0, 2.6 + alertness * 1.4, 0, TAU);
      ctx.fill();
      break;
  }
  ctx.restore();
}

/** Expanding rings for live noise events, matched to what sentries hear. */
export function drawNoiseEvents(ctx, noise) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const e of noise.events) {
    const p = clamp01(e.age / e.life);
    const r = noise.ringRadius(e);
    const fade = (1 - p) * e.loudness;
    if (fade < 0.02) continue;

    const tone =
      e.loudness > 0.62 ? PALETTE.coral : e.loudness > 0.34 ? PALETTE.amber : PALETTE.turquoise;

    ctx.beginPath();
    ctx.arc(e.x, e.y, r, 0, TAU);
    ctx.strokeStyle = rgba(tone, fade * 0.6);
    ctx.lineWidth = lerp(3.4, 0.8, p);
    ctx.stroke();

    // A second, inner ring gives the pulse a sense of travel.
    const r2 = r * 0.62;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r2, 0, TAU);
    ctx.strokeStyle = rgba(tone, fade * 0.3);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // The full reach of the event, as a faint boundary.
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius, 0, TAU);
    ctx.strokeStyle = rgba(tone, fade * 0.16);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 9]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

export { SENTRY_STATE_LABEL };
