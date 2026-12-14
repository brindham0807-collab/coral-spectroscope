/**
 * LockArt — elemental absorption locks.
 *
 * Each element has its own silhouette (a polygon of a distinct side
 * count) and its own glyph, so the locks are told apart by shape as well
 * as colour. Around the rim sits a ring of seven wavelength cells — one
 * per band — which is the player's direct read-out of what the lock
 * requires, what it is receiving, and what it refuses.
 */

import { TAU, clamp01, lerp } from '../core/MathUtils.js';
import { PALETTE, rgba } from './Palette.js';
import { BANDS, maskToBands, rgbaString, maskColor } from '../optics/Spectrum.js';
import { LockState } from '../optics/LockValidator.js';
import { drawPlinth, roundRect } from './CoralArt.js';

function polygonPath(ctx, sides, r, rotation) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation - Math.PI / 2 + (i / sides) * TAU;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function drawLock(ctx, lock, state) {
  const t = state.reduceMotion ? 0 : state.time;
  const el = lock.elementDef;
  const r = lock.radius;
  const active = lock.active;
  const charging = lock.state === LockState.CHARGING;
  const rejected = lock.state === LockState.REJECTED;
  const hovered = state.hoverLockId === lock.id;

  ctx.save();
  drawPlinth(ctx, lock.x, lock.y, r, lock.id.length * 11 + 5);
  ctx.translate(lock.x, lock.y);

  const breathe = 1 + Math.sin(t * 1.5 + lock.x * 0.01) * 0.016;
  const spin = active ? t * 0.3 : charging ? t * 0.5 : t * 0.08;

  /* ---- ambient field ------------------------------------------------ */
  const fieldColor = active
    ? PALETTE.emerald
    : rejected
      ? PALETTE.coral
      : lock.blockedByBarrier
        ? PALETTE.amber
        : el.accent;
  const fieldStrength = active ? 0.55 : charging ? 0.2 + lock.progress * 0.3 : 0.12;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const fg = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 3.1);
  fg.addColorStop(0, rgba(fieldColor, fieldStrength * 0.7));
  fg.addColorStop(0.42, rgba(fieldColor, fieldStrength * 0.26));
  fg.addColorStop(1, rgba(fieldColor, 0));
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(0, 0, r * 3.1, 0, TAU);
  ctx.fill();
  ctx.restore();

  /* ---- activation shockwave ----------------------------------------- */
  if (lock.activationFlash > 0.01) {
    const p = 1 - lock.activationFlash;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.arc(0, 0, r + p * 110, 0, TAU);
    ctx.strokeStyle = rgba(PALETTE.emerald, lock.activationFlash * 0.85);
    ctx.lineWidth = 3 + lock.activationFlash * 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r + p * 64, 0, TAU);
    ctx.strokeStyle = rgba(PALETTE.nacre, lock.activationFlash * 0.5);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  /* ---- outer casing -------------------------------------------------- */
  ctx.save();
  ctx.scale(breathe, breathe);

  polygonPath(ctx, el.sides, r + 10, spin * 0.4);
  const cg = ctx.createLinearGradient(0, -r, 0, r);
  cg.addColorStop(0, rgba(PALETTE.midnightLift, 0.95));
  cg.addColorStop(1, rgba(PALETTE.navyDeep, 0.98));
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = rgba(active ? PALETTE.emerald : PALETTE.brass, active ? 0.95 : 0.75);
  ctx.lineWidth = 2.2;
  ctx.stroke();

  /* ---- wavelength cell ring ------------------------------------------ */
  // Seven cells: required bands are outlined, received bands are filled,
  // refused bands carry a cross. Readable without colour.
  const cellR = r + 19;
  for (let i = 0; i < BANDS.length; i++) {
    const b = BANDS[i];
    const a = -Math.PI / 2 + (i / BANDS.length) * TAU;
    const cx = Math.cos(a) * cellR;
    const cy = Math.sin(a) * cellR;
    const isRequired = (lock.requiredMask >> i) & 1;
    const isReceived = (lock.receivedMask >> i) & 1;
    const isForbidden = (lock.forbiddenMask >> i) & 1;

    ctx.beginPath();
    ctx.arc(cx, cy, 5.4, 0, TAU);
    if (isReceived) {
      ctx.fillStyle = rgba(b.css, 0.95);
      ctx.fill();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 13);
      bg.addColorStop(0, rgba(b.glow, 0.7));
      bg.addColorStop(1, rgba(b.glow, 0));
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = rgba(PALETTE.navyDeep, 0.9);
      ctx.fill();
    }

    // Required cells get a bright ring; others a faint one.
    ctx.beginPath();
    ctx.arc(cx, cy, 5.4, 0, TAU);
    ctx.strokeStyle = isRequired
      ? rgba(PALETTE.nacre, 0.95)
      : rgba(PALETTE.inkDim, 0.35);
    ctx.lineWidth = isRequired ? 1.8 : 0.9;
    ctx.stroke();

    // A required band that is missing shows a hollow pip in the middle.
    if (isRequired && !isReceived) {
      ctx.beginPath();
      ctx.arc(cx, cy, 1.8, 0, TAU);
      ctx.strokeStyle = rgba(PALETTE.amber, 0.85);
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // A refused band is crossed out.
    if (isForbidden) {
      ctx.beginPath();
      ctx.moveTo(cx - 3.6, cy - 3.6);
      ctx.lineTo(cx + 3.6, cy + 3.6);
      ctx.moveTo(cx + 3.6, cy - 3.6);
      ctx.lineTo(cx - 3.6, cy + 3.6);
      ctx.strokeStyle = rgba(PALETTE.coral, 0.9);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  /* ---- inner aperture -------------------------------------------------- */
  polygonPath(ctx, el.sides, r * 0.72, -spin);
  const ag = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.72);
  if (active) {
    ag.addColorStop(0, rgba(PALETTE.nacre, 0.95));
    ag.addColorStop(0.45, rgba(PALETTE.emerald, 0.8));
    ag.addColorStop(1, rgba(PALETTE.emeraldDim, 0.5));
  } else if (lock.receivedMask) {
    const mc = maskColor(lock.receivedMask);
    ag.addColorStop(0, rgbaString(mc, 0.75));
    ag.addColorStop(1, rgbaString(mc, 0.2));
  } else {
    ag.addColorStop(0, rgba(el.accent, 0.2));
    ag.addColorStop(1, rgba(PALETTE.navyDeep, 0.65));
  }
  ctx.fillStyle = ag;
  ctx.fill();
  ctx.strokeStyle = rgba(active ? PALETTE.emerald : el.accent, 0.8);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  /* ---- element glyph ---------------------------------------------------- */
  ctx.save();
  ctx.font = `${Math.round(r * 0.78)}px "Segoe UI Symbol", "Apple Symbols", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = active ? rgba(PALETTE.navyDeep, 0.85) : rgba(PALETTE.nacre, 0.7);
  ctx.fillText(el.glyph, 0, 1);
  ctx.restore();

  /* ---- charge arc -------------------------------------------------------- */
  if (lock.progress > 0.001 && !active) {
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, -Math.PI / 2, -Math.PI / 2 + lock.progress * TAU);
    ctx.strokeStyle = rgba(PALETTE.turquoise, 0.95);
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, -Math.PI / 2, -Math.PI / 2 + lock.progress * TAU);
    ctx.strokeStyle = rgba(PALETTE.turquoise, 0.4);
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.restore();
  }

  /* ---- rejection cross ---------------------------------------------------- */
  if (rejected && lock.rejectFlash > 0.02) {
    ctx.save();
    ctx.globalAlpha = clamp01(lock.rejectFlash);
    ctx.strokeStyle = rgba(PALETTE.coral, 0.9);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, -r * 0.4);
    ctx.lineTo(r * 0.4, r * 0.4);
    ctx.moveTo(r * 0.4, -r * 0.4);
    ctx.lineTo(-r * 0.4, r * 0.4);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore(); // breathe

  /* ---- restored coral crown ------------------------------------------------ */
  if (active) drawCoralCrown(ctx, lock, t, r);

  /* ---- hover ring ----------------------------------------------------------- */
  if (hovered) {
    ctx.beginPath();
    ctx.arc(0, 0, r + 30, 0, TAU);
    ctx.setLineDash([4, 8]);
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.45);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

/**
 * Coral growing out of a restored lock — the visible reward. Growth is a
 * function of how long the lock has been open, so it animates in.
 */
function drawCoralCrown(ctx, lock, t, r) {
  const grow = clamp01(1 - lock.activationFlash);
  if (grow < 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const arms = lock.elementDef.sides;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * TAU + t * 0.12;
    const len = (r * 0.9 + Math.sin(t * 1.3 + i) * 4) * grow;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
    const midA = a + Math.sin(t * 0.8 + i) * 0.22;
    ctx.quadraticCurveTo(
      Math.cos(midA) * (r + len * 0.5),
      Math.sin(midA) * (r + len * 0.5),
      Math.cos(a) * (r + len),
      Math.sin(a) * (r + len),
    );
    ctx.strokeStyle = rgba(PALETTE.emerald, 0.45 * grow);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Tip polyp.
    const tx = Math.cos(a) * (r + len);
    const ty = Math.sin(a) * (r + len);
    const g = ctx.createRadialGradient(tx, ty, 0, tx, ty, 9);
    g.addColorStop(0, rgba(PALETTE.emerald, 0.8 * grow));
    g.addColorStop(1, rgba(PALETTE.emerald, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(tx, ty, 9, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Floating name plate beneath a lock, for at-a-glance identification. */
export function drawLockLabel(ctx, lock, state) {
  const y = lock.y + lock.radius + 36;
  ctx.save();
  ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = lock.name.toUpperCase();
  const w = ctx.measureText(text).width + 18;

  ctx.fillStyle = rgba(PALETTE.navyDeep, 0.72);
  roundRect(ctx, lock.x - w / 2, y - 9, w, 18, 9);
  ctx.fill();
  ctx.strokeStyle = rgba(
    lock.active ? PALETTE.emerald : lock.optional ? PALETTE.inkDim : PALETTE.brass,
    0.55,
  );
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = rgba(lock.active ? PALETTE.emerald : PALETTE.ink, 0.9);
  ctx.fillText(text, lock.x, y);
  ctx.restore();
}

export { maskToBands };
