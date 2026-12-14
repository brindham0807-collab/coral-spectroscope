/**
 * TideArt — calcifying tide barriers.
 *
 * A barrier is a frame of ancient conduit that the reef grows shut. The
 * calcite is drawn as interlocking crystal shards that accumulate with
 * coverage, so the player can see how far it has grown and judge whether
 * a beam will still pass. The warning phase is a pulsing amber frame plus
 * a countdown, never a surprise.
 */

import { TAU, clamp01, lerp } from '../core/MathUtils.js';
import { PALETTE, rgba } from './Palette.js';
import { Random } from '../core/Random.js';
import { TideState, timeToNextPhase, timeUntilClear } from '../world/TideSystem.js';
import { roundRect } from './CoralArt.js';

const FRAME_COLORS = {
  open: PALETTE.turquoiseDim,
  warning: PALETTE.amber,
  closing: PALETTE.amber,
  blocked: PALETTE.coral,
  receding: PALETTE.turquoise,
};

export function drawBarrier(ctx, barrier, state) {
  const t = state.reduceMotion ? 0 : state.time;
  const { x, y, w, h } = barrier;
  const frameColor = FRAME_COLORS[barrier.state] ?? PALETTE.turquoiseDim;

  ctx.save();

  /* ---- conduit frame ------------------------------------------------- */
  // Brass jambs either side of the channel.
  const jamb = 7;
  for (const jx of [x - jamb, x + w]) {
    const g = ctx.createLinearGradient(jx, y, jx + jamb, y);
    g.addColorStop(0, rgba(PALETTE.brassDark, 0.95));
    g.addColorStop(0.5, rgba(PALETTE.brass, 0.75));
    g.addColorStop(1, rgba(PALETTE.brassDark, 0.95));
    ctx.fillStyle = g;
    ctx.fillRect(jx, y - 5, jamb, h + 10);
    ctx.strokeStyle = rgba(PALETTE.brassDark, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(jx, y - 5, jamb, h + 10);
  }

  // Channel recess.
  ctx.fillStyle = rgba(PALETTE.abyss, 0.4);
  ctx.fillRect(x, y, w, h);

  // Frame outline; pulses amber during the warning phase.
  const pulse = barrier.state === TideState.WARNING ? barrier.warnPulse : 0;
  ctx.strokeStyle = rgba(frameColor, 0.45 + pulse * 0.5);
  ctx.lineWidth = 1.6 + pulse * 1.6;
  roundRect(ctx, x - 1, y - 5, w + 2, h + 10, 3);
  ctx.stroke();

  if (pulse > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(PALETTE.amber, pulse * 0.4);
    ctx.lineWidth = 9;
    roundRect(ctx, x - 1, y - 5, w + 2, h + 10, 3);
    ctx.stroke();
    ctx.restore();
  }

  /* ---- the calcite itself ---------------------------------------------- */
  if (barrier.coverage > 0.004) drawCalcite(ctx, barrier, t);

  /* ---- occlusion marker --------------------------------------------------- */
  // A hard line showing exactly where light stops. The simulated edge and
  // the drawn edge are the same number.
  if (barrier.occludes) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bx = barrier.blockX;
    const by = barrier.blockY;
    const bw = barrier.blockW;
    const bh = barrier.blockH;
    ctx.strokeStyle = rgba(PALETTE.coral, 0.55);
    ctx.lineWidth = 1.6;
    const horizontal = barrier.grow === 'top' || barrier.grow === 'bottom';
    ctx.beginPath();
    if (horizontal) {
      const edgeY = barrier.grow === 'bottom' ? by : by + bh;
      ctx.moveTo(bx - 4, edgeY);
      ctx.lineTo(bx + bw + 4, edgeY);
    } else {
      const edgeX = barrier.grow === 'right' ? bx : bx + bw;
      ctx.moveTo(edgeX, by - 4);
      ctx.lineTo(edgeX, by + bh + 4);
    }
    ctx.stroke();
    ctx.restore();
  }

  /* ---- status plate --------------------------------------------------------- */
  drawBarrierStatus(ctx, barrier, t);

  ctx.restore();
}

function drawCalcite(ctx, barrier, t) {
  const rng = new Random((barrier.id.length * 977) ^ 0x1234);
  const bx = barrier.blockX;
  const by = barrier.blockY;
  const bw = Math.max(0.5, barrier.blockW);
  const bh = Math.max(0.5, barrier.blockH);
  const horizontal = barrier.grow === 'top' || barrier.grow === 'bottom';

  ctx.save();
  // Clip to the grown region so shards never spill past the edge the
  // simulation uses.
  ctx.beginPath();
  ctx.rect(bx, by, bw, bh);
  ctx.clip();

  // Base mass.
  const g = horizontal
    ? ctx.createLinearGradient(0, by, 0, by + bh)
    : ctx.createLinearGradient(bx, 0, bx + bw, 0);
  const dir = barrier.grow === 'bottom' || barrier.grow === 'right';
  g.addColorStop(dir ? 1 : 0, rgba(PALETTE.calcite, 0.82));
  g.addColorStop(dir ? 0 : 1, rgba(PALETTE.calciteCore, 0.42));
  ctx.fillStyle = g;
  ctx.fillRect(bx, by, bw, bh);

  // Crystal shards.
  const shards = 16;
  for (let i = 0; i < shards; i++) {
    const u = rng.next();
    const v = rng.next();
    const sx = bx + u * bw;
    const sy = by + v * bh;
    const size = rng.range(3, 11);
    const rot = rng.range(0, TAU) + Math.sin(t * 0.4 + i) * 0.05;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.55, 0);
    ctx.lineTo(0, size);
    ctx.lineTo(-size * 0.55, 0);
    ctx.closePath();
    ctx.fillStyle = rgba(PALETTE.calcite, rng.range(0.2, 0.55));
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.nacre, 0.35);
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }

  // Growth front: a brighter, serrated edge.
  ctx.globalCompositeOperation = 'lighter';
  const teeth = Math.max(4, Math.round((horizontal ? bw : bh) / 7));
  ctx.beginPath();
  if (horizontal) {
    const edgeY = barrier.grow === 'bottom' ? by : by + bh;
    const sign = barrier.grow === 'bottom' ? 1 : -1;
    ctx.moveTo(bx, edgeY);
    for (let i = 0; i <= teeth; i++) {
      const px = bx + (i / teeth) * bw;
      const py = edgeY + sign * (i % 2 === 0 ? 0 : 5) * (0.6 + 0.4 * Math.sin(t * 2 + i));
      ctx.lineTo(px, py);
    }
  } else {
    const edgeX = barrier.grow === 'right' ? bx : bx + bw;
    const sign = barrier.grow === 'right' ? 1 : -1;
    ctx.moveTo(edgeX, by);
    for (let i = 0; i <= teeth; i++) {
      const py = by + (i / teeth) * bh;
      const px = edgeX + sign * (i % 2 === 0 ? 0 : 5) * (0.6 + 0.4 * Math.sin(t * 2 + i));
      ctx.lineTo(px, py);
    }
  }
  ctx.strokeStyle = rgba(PALETTE.nacre, 0.5);
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.restore();
}

function drawBarrierStatus(ctx, barrier, t) {
  const label =
    barrier.state === TideState.WARNING
      ? `SEALING ${timeToNextPhase(barrier).toFixed(1)}s`
      : barrier.occludes
        ? `SEALED ${timeUntilClear(barrier).toFixed(1)}s`
        : barrier.state === TideState.RECEDING
          ? 'RECEDING'
          : `OPEN ${timeToNextPhase(barrier).toFixed(0)}s`;

  const tone = barrier.occludes
    ? PALETTE.coral
    : barrier.state === TideState.WARNING
      ? PALETTE.amber
      : PALETTE.turquoise;

  const cx = barrier.x + barrier.w / 2;
  const cy = barrier.y - 18;

  ctx.save();
  ctx.font = '600 9.5px "Cascadia Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const wd = ctx.measureText(label).width + 14;

  ctx.fillStyle = rgba(PALETTE.navyDeep, 0.82);
  roundRect(ctx, cx - wd / 2, cy - 8, wd, 16, 8);
  ctx.fill();
  ctx.strokeStyle = rgba(tone, 0.6);
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = rgba(tone, 0.95);
  ctx.fillText(label, cx, cy + 0.5);
  ctx.restore();
}

/** Static coral occluders get a faint outline so their edges read. */
export function drawOccluderEdges(ctx, occluders) {
  ctx.save();
  for (const o of occluders) {
    ctx.strokeStyle = rgba(PALETTE.turquoiseDim, 0.14);
    ctx.lineWidth = 1;
    ctx.strokeRect(o.x + 0.5, o.y + 0.5, o.w - 1, o.h - 1);
  }
  ctx.restore();
}
