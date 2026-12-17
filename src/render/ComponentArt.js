/**
 * ComponentArt — the optical instruments.
 *
 * Each device is a built object: a brass housing set into coral, with
 * glass, engraved scales and a luminous core that answers to the light
 * passing through it. Selected and hovered states are drawn as rings and
 * tick marks rather than tinting, so a device's colour always means its
 * optical state and never its UI state.
 */

import { TAU, DEG, normAngle } from '../core/MathUtils.js';
import { PALETTE, rgba } from './Palette.js';
import { maskColor, maskToBands, rgbaString, MASK_NONE, bandFan } from '../optics/Spectrum.js';
import { plateEnds, PRISM_FAN, FILTER_PRESETS } from '../optics/Components.js';
import { drawPlinth } from './CoralArt.js';

/** Dispatch table keyed by component kind. */
const PAINTERS = {
  prism: paintPrism,
  mirror: paintMirror,
  lens: paintLens,
  filter: paintFilter,
  splitter: paintSplitter,
};

export function drawComponent(ctx, comp, state) {
  const painter = PAINTERS[comp.kind];
  if (!painter) return;

  const selected = state.selectedId === comp.id;
  const hovered = state.hoverId === comp.id;
  const t = state.reduceMotion ? 0 : state.time;

  ctx.save();

  // Devices sit on an ancient plinth, except the thin plate types.
  if (comp.def.shape === 'aperture') {
    drawPlinth(ctx, comp.x, comp.y, comp.def.radius, comp.id.length * 7 + 3);
  }

  painter(ctx, comp, t, state);

  if (selected || hovered) drawSelectionRing(ctx, comp, t, selected);
  if (comp.locked) drawLockedBadge(ctx, comp);
  if (comp.isBlocked) drawBlockedBadge(ctx, comp, t);

  ctx.restore();
}

/* ====================================================================== */
/* selection affordances                                                  */
/* ====================================================================== */

function pickRadius(comp) {
  return comp.def.shape === 'surface' ? (comp.def.halfLength ?? 30) + 10 : comp.def.radius + 13;
}

function drawSelectionRing(ctx, comp, t, selected) {
  const r = pickRadius(comp);
  ctx.save();
  ctx.translate(comp.x, comp.y);

  const spin = selected ? t * 0.55 : t * 0.2;
  const alpha = selected ? 0.95 : 0.4;

  // Dashed survey ring.
  ctx.rotate(spin);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.setLineDash(selected ? [9, 7] : [4, 10]);
  ctx.lineWidth = selected ? 2 : 1.2;
  ctx.strokeStyle = rgba(selected ? PALETTE.cyan : PALETTE.inkDim, alpha);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.rotate(-spin);

  if (selected) {
    // Bearing marks every 30°, with a long index mark on the facing.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const long = i % 3 === 0;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r + 3), Math.sin(a) * (r + 3));
      ctx.lineTo(Math.cos(a) * (r + (long ? 11 : 6)), Math.sin(a) * (r + (long ? 11 : 6)));
      ctx.strokeStyle = rgba(PALETTE.cyan, long ? 0.75 : 0.4);
      ctx.lineWidth = long ? 1.6 : 1;
      ctx.stroke();
    }
    // Facing indicator.
    if (comp.rotatable) {
      const a = comp.rotation;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4));
      ctx.lineTo(Math.cos(a) * (r + 20), Math.sin(a) * (r + 20));
      ctx.strokeStyle = rgba(PALETTE.amber, 0.95);
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (r + 20), Math.sin(a) * (r + 20), 3.2, 0, TAU);
      ctx.fillStyle = rgba(PALETTE.amber, 1);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawLockedBadge(ctx, comp) {
  ctx.save();
  ctx.translate(comp.x, comp.y - pickRadius(comp) - 12);
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, TAU);
  ctx.fillStyle = rgba(PALETTE.navyDeep, 0.85);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.inkDim, 0.8);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(-2.6, -1.4, 5.2, 4.4);
  ctx.moveTo(-1.4, -1.4);
  ctx.arc(0, -1.4, 1.4, Math.PI, TAU);
  ctx.strokeStyle = rgba(PALETTE.inkDim, 0.95);
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
}

function drawBlockedBadge(ctx, comp, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 5);
  ctx.save();
  ctx.translate(comp.x, comp.y);
  ctx.beginPath();
  ctx.arc(0, 0, pickRadius(comp) + 5, 0, TAU);
  ctx.strokeStyle = rgba(PALETTE.amber, 0.3 + pulse * 0.4);
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 6]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/* ====================================================================== */
/* prism                                                                  */
/* ====================================================================== */

function paintPrism(ctx, comp, t) {
  const r = comp.def.radius;
  const lit = comp.glow;
  ctx.save();
  ctx.translate(comp.x, comp.y);

  // The spectral fan the prism will throw, shown faintly even unlit so a
  // player can aim before light arrives.
  ctx.save();
  ctx.rotate(comp.rotation);
  ctx.globalCompositeOperation = 'lighter';
  const fanLen = 46 + lit * 24;
  for (const b of maskToBands(0b1111111)) {
    const a = bandFan(b.index) * (PRISM_FAN / 2);
    const g = ctx.createLinearGradient(r, 0, r + fanLen, 0);
    g.addColorStop(0, rgba(b.css, 0.5 * (0.2 + lit * 0.8)));
    g.addColorStop(1, rgba(b.css, 0));
    ctx.strokeStyle = g;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(a) * (r + fanLen), Math.sin(a) * (r + fanLen));
    ctx.stroke();
  }
  ctx.restore();

  // Mount ring with engraved degree scale.
  ctx.beginPath();
  ctx.arc(0, 0, r + 7, 0, TAU);
  const mg = ctx.createLinearGradient(0, -r, 0, r);
  mg.addColorStop(0, rgba(PALETTE.brass, 0.5));
  mg.addColorStop(1, rgba(PALETTE.brassDark, 0.85));
  ctx.strokeStyle = mg;
  ctx.lineWidth = 4;
  ctx.stroke();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r + 5), Math.sin(a) * (r + 5));
    ctx.lineTo(Math.cos(a) * (r + 9), Math.sin(a) * (r + 9));
    ctx.strokeStyle = rgba(PALETTE.brass, i % 9 === 0 ? 0.8 : 0.3);
    ctx.lineWidth = i % 9 === 0 ? 1.4 : 0.7;
    ctx.stroke();
  }

  // The glass triangle itself.
  ctx.rotate(comp.rotation + t * 0.0);
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + (i / 3) * TAU;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  const gg = ctx.createLinearGradient(-r, -r, r, r);
  gg.addColorStop(0, rgba(PALETTE.cyan, 0.1 + lit * 0.18));
  gg.addColorStop(0.45, rgba(PALETTE.nacre, 0.16 + lit * 0.3));
  gg.addColorStop(1, rgba(PALETTE.violet, 0.1 + lit * 0.2));
  ctx.fillStyle = gg;
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.nacre, 0.5 + lit * 0.45);
  ctx.lineWidth = 1.7;
  ctx.stroke();

  // Internal refraction lines.
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(PALETTE.cyan, 0.2 + lit * 0.4);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-r * 0.55, r * 0.3);
  ctx.lineTo(r * 0.3, -r * 0.5);
  ctx.moveTo(-r * 0.2, r * 0.55);
  ctx.lineTo(r * 0.55, 0);
  ctx.stroke();

  // Lit core.
  if (lit > 0.01) {
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.5);
    cg.addColorStop(0, rgbaString(maskColor(comp.litMask || 0b1111111), 0.6 * lit));
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/* ====================================================================== */
/* mirror and splitter (flat plates)                                      */
/* ====================================================================== */

function paintPlate(ctx, comp, t, { halfSilvered }) {
  const ends = plateEnds(comp);
  const lit = comp.glow;
  const nx = Math.cos(comp.rotation);
  const ny = Math.sin(comp.rotation);

  ctx.save();

  // Back shell — the absorbing side, visibly dark and ribbed.
  ctx.beginPath();
  ctx.moveTo(ends.ax - nx * 5, ends.ay - ny * 5);
  ctx.lineTo(ends.bx - nx * 5, ends.by - ny * 5);
  ctx.lineTo(ends.bx - nx * 12, ends.by - ny * 12);
  ctx.lineTo(ends.ax - nx * 12, ends.ay - ny * 12);
  ctx.closePath();
  ctx.fillStyle = rgba(PALETTE.navyDeep, 0.95);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.brassDark, 0.9);
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Ribs on the dark face.
  const ribs = 5;
  for (let i = 1; i < ribs; i++) {
    const u = i / ribs;
    const px = ends.ax + (ends.bx - ends.ax) * u;
    const py = ends.ay + (ends.by - ends.ay) * u;
    ctx.beginPath();
    ctx.moveTo(px - nx * 5, py - ny * 5);
    ctx.lineTo(px - nx * 12, py - ny * 12);
    ctx.strokeStyle = rgba(PALETTE.brassDark, 0.55);
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Reflective face.
  const fg = ctx.createLinearGradient(ends.ax, ends.ay, ends.bx, ends.by);
  if (halfSilvered) {
    fg.addColorStop(0, rgba(PALETTE.turquoise, 0.3 + lit * 0.3));
    fg.addColorStop(0.5, rgba(PALETTE.nacre, 0.5 + lit * 0.4));
    fg.addColorStop(1, rgba(PALETTE.turquoise, 0.3 + lit * 0.3));
  } else {
    fg.addColorStop(0, rgba(PALETTE.cyanDim, 0.6));
    fg.addColorStop(0.42, rgba(PALETTE.nacre, 0.92));
    fg.addColorStop(0.62, rgba(PALETTE.cyan, 0.8));
    fg.addColorStop(1, rgba(PALETTE.cyanDim, 0.6));
  }
  ctx.beginPath();
  ctx.moveTo(ends.ax, ends.ay);
  ctx.lineTo(ends.bx, ends.by);
  ctx.lineWidth = halfSilvered ? 3.4 : 5;
  ctx.strokeStyle = fg;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Half-silvered membranes read as a dotted surface.
  if (halfSilvered) {
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = rgba(PALETTE.navyDeep, 0.8);
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Bloom off the bright face.
  ctx.globalCompositeOperation = 'lighter';
  const bloom = 0.16 + lit * 0.5;
  ctx.beginPath();
  ctx.moveTo(ends.ax + nx * 2, ends.ay + ny * 2);
  ctx.lineTo(ends.bx + nx * 2, ends.by + ny * 2);
  ctx.lineWidth = 16;
  ctx.strokeStyle = rgba(halfSilvered ? PALETTE.turquoise : PALETTE.cyan, bloom * 0.3);
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.strokeStyle = rgba(PALETTE.nacre, bloom * 0.4);
  ctx.stroke();

  // End caps: brass pivots.
  ctx.globalCompositeOperation = 'source-over';
  for (const [cx, cy] of [
    [ends.ax, ends.ay],
    [ends.bx, ends.by],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 4.2, 0, TAU);
    const pg = ctx.createRadialGradient(cx - 1, cy - 1, 0, cx, cy, 4.2);
    pg.addColorStop(0, rgba(PALETTE.brass, 1));
    pg.addColorStop(1, rgba(PALETTE.brassDark, 1));
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.navyDeep, 0.8);
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // Central hub with a facing arrow — the normal direction, always visible.
  ctx.beginPath();
  ctx.arc(comp.x, comp.y, 6, 0, TAU);
  ctx.fillStyle = rgba(PALETTE.navy, 0.95);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.brass, 0.9);
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(comp.x + nx * 3, comp.y + ny * 3);
  ctx.lineTo(comp.x + nx * 13, comp.y + ny * 13);
  ctx.strokeStyle = rgba(PALETTE.nacre, 0.7);
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.restore();
}

function paintMirror(ctx, comp, t) {
  paintPlate(ctx, comp, t, { halfSilvered: false });
}

function paintSplitter(ctx, comp, t) {
  paintPlate(ctx, comp, t, { halfSilvered: true });
}

/* ====================================================================== */
/* lens                                                                   */
/* ====================================================================== */

function paintLens(ctx, comp, _t) {
  const r = comp.def.radius;
  const lit = comp.glow;
  ctx.save();
  ctx.translate(comp.x, comp.y);

  // Housing ring.
  ctx.beginPath();
  ctx.arc(0, 0, r + 6, 0, TAU);
  const hg = ctx.createLinearGradient(0, -r, 0, r);
  hg.addColorStop(0, rgba(PALETTE.brass, 0.55));
  hg.addColorStop(1, rgba(PALETTE.brassDark, 0.9));
  ctx.strokeStyle = hg;
  ctx.lineWidth = 4.5;
  ctx.stroke();

  ctx.rotate(comp.rotation);

  // Biconvex glass: two arcs meeting at the rim.
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.78, 0, 0, r);
  ctx.quadraticCurveTo(-r * 0.78, 0, 0, -r);
  ctx.closePath();
  const gg = ctx.createLinearGradient(-r * 0.6, 0, r * 0.6, 0);
  gg.addColorStop(0, rgba(PALETTE.turquoise, 0.13 + lit * 0.2));
  gg.addColorStop(0.5, rgba(PALETTE.nacre, 0.2 + lit * 0.34));
  gg.addColorStop(1, rgba(PALETTE.cyan, 0.16 + lit * 0.26));
  ctx.fillStyle = gg;
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.nacre, 0.55 + lit * 0.4);
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Specular streak.
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ctx.ellipse(-r * 0.22, -r * 0.3, r * 0.1, r * 0.4, -0.3, 0, TAU);
  ctx.fillStyle = rgba(PALETTE.nacre, 0.3 + lit * 0.25);
  ctx.fill();

  // Convergence marks on the output side.
  const conv = 0.25 + lit * 0.75;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(r * 0.5, i * r * 0.55);
    ctx.lineTo(r + 26, i * 2);
    ctx.strokeStyle = rgba(PALETTE.turquoise, 0.35 * conv);
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }

  // Focal flare.
  if (lit > 0.01) {
    const fg = ctx.createRadialGradient(r + 26, 0, 0, r + 26, 0, 20);
    fg.addColorStop(0, rgbaString(maskColor(comp.litMask || 0b1111111), 0.5 * lit));
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(r + 26, 0, 20, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/* ====================================================================== */
/* filter                                                                 */
/* ====================================================================== */

function paintFilter(ctx, comp, _t) {
  const r = comp.def.radius;
  const lit = comp.glow;
  const bands = maskToBands(comp.passMask);
  ctx.save();
  ctx.translate(comp.x, comp.y);

  // Octagonal wafer frame.
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    const px = Math.cos(a) * (r + 5);
    const py = Math.sin(a) * (r + 5);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = rgba(PALETTE.navy, 0.92);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.brass, 0.85);
  ctx.lineWidth = 2;
  ctx.stroke();

  // The calcite wafer, tinted by its pass-band. With no bands it reads
  // as an opaque dark disc — "nothing gets through".
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  if (bands.length === 0) {
    ctx.fillStyle = rgba(PALETTE.navyDeep, 0.95);
    ctx.fill();
  } else {
    const wg = ctx.createLinearGradient(0, -r, 0, r);
    bands.forEach((b, i) => {
      wg.addColorStop(
        bands.length === 1 ? 0 : i / (bands.length - 1),
        rgba(b.css, 0.45 + lit * 0.3),
      );
    });
    if (bands.length === 1) wg.addColorStop(1, rgba(bands[0].css, 0.45 + lit * 0.3));
    ctx.fillStyle = wg;
    ctx.fill();
  }
  ctx.strokeStyle = rgba(PALETTE.calcite, 0.5);
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Crystalline striations across the wafer.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-r, i * 7 + 2);
    ctx.lineTo(r, i * 7 - 2);
    ctx.strokeStyle = rgba(PALETTE.calcite, 0.14);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();

  // Tuning collar: eight notches, the lit ones showing the pass-band.
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i / 7) * TAU;
    const on = (comp.passMask >> i) & 1;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * (r + 11), Math.sin(a) * (r + 11), 2.6, 0, TAU);
    ctx.fillStyle = on ? rgba(maskToBands(1 << i)[0].css, 0.95) : rgba(PALETTE.inkDim, 0.28);
    ctx.fill();
  }

  // Transmission bloom on the far side when lit.
  if (lit > 0.01 && bands.length > 0) {
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.8);
    g.addColorStop(0, rgbaString(maskColor(comp.passMask), 0.4 * lit));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.8, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Short human label for the HUD and the inspector. */
export function componentReadout(comp) {
  if (comp.kind === 'filter') {
    return FILTER_PRESETS[comp.presetIndex]?.label ?? '—';
  }
  return `${Math.round((normAngle(comp.rotation) / DEG) % 360)}°`;
}

export { MASK_NONE };
