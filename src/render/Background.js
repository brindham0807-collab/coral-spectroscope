/**
 * Background — the reef environment behind the puzzle.
 *
 * Built in layers, back to front:
 *   1. deep-water gradient and vignette      (baked)
 *   2. distant shelf silhouettes, parallaxed  (baked, offset per frame)
 *   3. god rays sweeping from above           (live, cheap)
 *   4. coral clusters and sea fans            (baked)
 *   5. floating plankton                      (live, pooled)
 *
 * Everything static is drawn once into offscreen canvases when a level
 * loads. Per frame the renderer blits three bitmaps and draws the two
 * cheap live layers, which is what keeps the scene at 60 FPS.
 */

import { Random, valueNoise1D } from '../core/Random.js';
import { PALETTE, rgba, hsl, STAGE } from './Palette.js';
import { drawCoralCluster, drawSeaFan, drawReefBlock, roundRect } from './CoralArt.js';
import { TAU, clamp01 } from '../core/MathUtils.js';

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export class Background {
  constructor() {
    this.baseLayer = null;
    this.farLayer = null;
    this.coralLayer = null;
    this.plankton = [];
    this.levelId = null;
    this.decor = {};
    this.reduceMotion = false;
  }

  /** Bake the static layers for a level. Call once per level load. */
  build(levelData) {
    if (typeof document === 'undefined') return;
    this.levelId = levelData.id;
    this.decor = levelData.decor ?? {};
    const rng = new Random((levelData.seed ?? 1) ^ 0x5eed);

    this.baseLayer = makeCanvas(STAGE.width, STAGE.height);
    this.farLayer = makeCanvas(STAGE.width + 120, STAGE.height);
    this.coralLayer = makeCanvas(STAGE.width, STAGE.height);

    this._bakeBase(this.baseLayer.getContext('2d'), rng.fork(1));
    this._bakeFar(this.farLayer.getContext('2d'), rng.fork(2));
    this._bakeCoral(this.coralLayer.getContext('2d'), levelData, rng.fork(3));
    this._seedPlankton(rng.fork(4), this.decor.planktonCount ?? 150);
  }

  /* ------------------------------------------------------------------ */

  _bakeBase(ctx, rng) {
    const tint = this.decor.waterTint ?? PALETTE.navy;

    // Depth gradient: brighter near the surface, void below.
    const g = ctx.createLinearGradient(0, 0, 0, STAGE.height);
    g.addColorStop(0, tint);
    g.addColorStop(0.35, PALETTE.navy);
    g.addColorStop(0.78, PALETTE.navyDeep);
    g.addColorStop(1, PALETTE.abyss);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);

    // Broad bioluminescent blooms in the water column.
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const x = rng.range(0, STAGE.width);
      const y = rng.range(80, STAGE.height - 80);
      const r = rng.range(180, 420);
      const hue = rng.range(172, 206);
      const bg = ctx.createRadialGradient(x, y, 0, x, y, r);
      bg.addColorStop(0, hsl(hue, 70, 34, 0.1));
      bg.addColorStop(0.5, hsl(hue, 66, 24, 0.045));
      bg.addColorStop(1, hsl(hue, 60, 18, 0));
      ctx.fillStyle = bg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';

    // Fine sediment speckle so flat areas are never truly flat.
    for (let i = 0; i < 900; i++) {
      const x = rng.range(0, STAGE.width);
      const y = rng.range(0, STAGE.height);
      ctx.fillStyle = hsl(rng.range(180, 200), 40, 60, rng.range(0.012, 0.055));
      ctx.fillRect(x, y, rng.range(1, 2.2), rng.range(1, 2.2));
    }

    // Vignette keeps the eye on the optical network.
    const v = ctx.createRadialGradient(
      STAGE.width / 2,
      STAGE.height / 2,
      STAGE.height * 0.32,
      STAGE.width / 2,
      STAGE.height / 2,
      STAGE.height * 0.92,
    );
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  }

  /** Distant shelves: layered silhouettes that parallax a little. */
  _bakeFar(ctx, rng) {
    const W = STAGE.width + 120;
    for (let layer = 0; layer < 3; layer++) {
      const baseY = STAGE.height * (0.56 + layer * 0.13);
      const amp = 40 + layer * 26;
      const alpha = 0.3 - layer * 0.07;
      ctx.beginPath();
      ctx.moveTo(0, STAGE.height);
      ctx.lineTo(0, baseY);
      for (let x = 0; x <= W; x += 24) {
        const n =
          valueNoise1D(x * 0.0042 + layer * 31, 1000 + layer) * 0.68 +
          valueNoise1D(x * 0.014 + layer * 77, 2000 + layer) * 0.32;
        ctx.lineTo(x, baseY - (n - 0.5) * amp * 2);
      }
      ctx.lineTo(W, STAGE.height);
      ctx.closePath();
      const hue = 198 + layer * 5;
      const g = ctx.createLinearGradient(0, baseY - amp, 0, STAGE.height);
      g.addColorStop(0, hsl(hue, 48, 15, alpha));
      g.addColorStop(1, hsl(hue, 55, 5, alpha * 1.15));
      ctx.fillStyle = g;
      ctx.fill();

      // A rim of light along each ridge.
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      for (let x = 0; x <= W; x += 24) {
        const n =
          valueNoise1D(x * 0.0042 + layer * 31, 1000 + layer) * 0.68 +
          valueNoise1D(x * 0.014 + layer * 77, 2000 + layer) * 0.32;
        const y = baseY - (n - 0.5) * amp * 2;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = hsl(hue - 8, 70, 46, 0.12);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';

      // Scattered distant polyps.
      for (let i = 0; i < 22; i++) {
        const x = rng.range(0, W);
        const n =
          valueNoise1D(x * 0.0042 + layer * 31, 1000 + layer) * 0.68 +
          valueNoise1D(x * 0.014 + layer * 77, 2000 + layer) * 0.32;
        const y = baseY - (n - 0.5) * amp * 2 + rng.range(4, 60);
        ctx.globalCompositeOperation = 'lighter';
        const pg = ctx.createRadialGradient(x, y, 0, x, y, 9);
        pg.addColorStop(0, hsl(rng.range(170, 200), 90, 62, 0.3 * alpha * 3));
        pg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  }

  _bakeCoral(ctx, levelData, rng) {
    // Light-absorbing geometry, dressed as reef.
    for (const [i, occ] of (levelData.occluders ?? []).entries()) {
      drawReefBlock(ctx, occ, (levelData.seed ?? 1) + i * 17, 194 + (i % 4) * 6);
    }

    // The central walkway, if this level has one.
    const walk = this.decor.walkway;
    if (walk) this._bakeWalkway(ctx, walk, rng.fork(9));

    for (const fan of this.decor.fans ?? []) drawSeaFan(ctx, fan);
    for (const cluster of this.decor.coral ?? []) drawCoralCluster(ctx, cluster);
  }

  _bakeWalkway(ctx, walk, rng) {
    const { x, y, w, h } = walk;

    // Worn stone causeway.
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, rgba(PALETTE.midnight, 0.9));
    g.addColorStop(0.5, rgba(PALETTE.navy, 0.82));
    g.addColorStop(1, rgba(PALETTE.navyDeep, 0.9));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    // Paving seams.
    const tiles = Math.floor(w / 92);
    for (let i = 1; i < tiles; i++) {
      const tx = x + (i / tiles) * w + rng.range(-4, 4);
      ctx.beginPath();
      ctx.moveTo(tx, y + 3);
      ctx.lineTo(tx + rng.range(-5, 5), y + h - 3);
      ctx.strokeStyle = rgba(PALETTE.abyss, 0.45);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Luminous guide strip down the middle — the sentries' patrol line.
    ctx.globalCompositeOperation = 'lighter';
    const sg = ctx.createLinearGradient(0, y + h / 2 - 9, 0, y + h / 2 + 9);
    sg.addColorStop(0, rgba(PALETTE.turquoise, 0));
    sg.addColorStop(0.5, rgba(PALETTE.turquoise, 0.17));
    sg.addColorStop(1, rgba(PALETTE.turquoise, 0));
    ctx.fillStyle = sg;
    ctx.fillRect(x, y + h / 2 - 9, w, 18);
    ctx.globalCompositeOperation = 'source-over';

    // Lipped edges.
    for (const ey of [y, y + h]) {
      ctx.beginPath();
      ctx.moveTo(x, ey);
      ctx.lineTo(x + w, ey);
      ctx.strokeStyle = rgba(PALETTE.turquoiseDim, 0.5);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  _seedPlankton(rng, count) {
    this.plankton.length = 0;
    for (let i = 0; i < count; i++) {
      this.plankton.push({
        x: rng.range(0, STAGE.width),
        y: rng.range(0, STAGE.height),
        r: rng.range(0.6, 2.4),
        hue: rng.range(165, 205),
        phase: rng.range(0, TAU),
        speed: rng.range(3, 13),
        drift: rng.range(-1, 1),
        bright: rng.range(0.25, 1),
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* per-frame drawing                                                   */
  /* ------------------------------------------------------------------ */

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} time       seconds since the level loaded
   * @param {number} restoration 0..1 reef restoration after victory
   * @param {{x:number,y:number}} parallax pointer-driven offset in [-1,1]
   */
  draw(ctx, time, restoration = 0, parallax = { x: 0, y: 0 }) {
    if (!this.baseLayer) return;
    const t = this.reduceMotion ? 0 : time;

    ctx.drawImage(this.baseLayer, 0, 0);

    // Parallaxed distant shelves.
    const px = -60 + parallax.x * 26;
    const py = parallax.y * 10;
    ctx.drawImage(this.farLayer, px, py);

    this._drawRays(ctx, t, restoration);
    ctx.drawImage(this.coralLayer, parallax.x * 6, parallax.y * 3);
    this._drawPlankton(ctx, t, restoration);

    // Restoration wash: the shelf brightens as the locks come online.
    if (restoration > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(
        STAGE.width * 0.5,
        STAGE.height * 0.5,
        40,
        STAGE.width * 0.5,
        STAGE.height * 0.5,
        STAGE.height,
      );
      const a = clamp01(restoration) * 0.2;
      g.addColorStop(0, rgba(PALETTE.turquoise, a));
      g.addColorStop(0.6, rgba(PALETTE.cyan, a * 0.5));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, STAGE.width, STAGE.height);
      ctx.restore();
    }
  }

  /** Underwater light shafts from the surface. */
  _drawRays(ctx, t, restoration) {
    const count = this.decor.shaftCount ?? 4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < count; i++) {
      const base = (i + 0.5) / count;
      const sway = Math.sin(t * 0.16 + i * 2.1) * 48;
      const x = base * STAGE.width + sway;
      const w = 90 + Math.sin(t * 0.22 + i) * 26;
      const alpha = (0.045 + 0.022 * Math.sin(t * 0.33 + i * 1.7)) * (1 + restoration * 0.8);

      const g = ctx.createLinearGradient(x, 0, x + w * 0.4, STAGE.height);
      g.addColorStop(0, rgba(PALETTE.cyan, alpha));
      g.addColorStop(0.55, rgba(PALETTE.turquoise, alpha * 0.4));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, 0);
      ctx.lineTo(x + w / 2, 0);
      ctx.lineTo(x + w * 1.3, STAGE.height);
      ctx.lineTo(x - w * 0.3, STAGE.height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _drawPlankton(ctx, t, restoration) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lift = 1 + restoration * 1.3;
    for (const p of this.plankton) {
      // Drifting upward on a slow current with a lateral wobble.
      const y =
        ((((p.y - t * p.speed) % (STAGE.height + 40)) + STAGE.height + 40) % (STAGE.height + 40)) -
        20;
      const x = p.x + Math.sin(t * 0.5 + p.phase) * 11 * p.drift;
      const twinkle = 0.45 + 0.55 * Math.sin(t * 1.7 + p.phase * 3);
      const a = p.bright * twinkle * 0.6 * lift;
      if (a < 0.015) continue;
      ctx.fillStyle = hsl(p.hue, 92, 74, a);
      ctx.beginPath();
      ctx.arc(x, y, p.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Letterbox frame drawn over everything, hiding sub-pixel edges. */
  static drawFrame(ctx) {
    ctx.save();
    ctx.strokeStyle = rgba(PALETTE.turquoiseDim, 0.25);
    ctx.lineWidth = 2;
    roundRect(ctx, 6, 6, STAGE.width - 12, STAGE.height - 12, 10);
    ctx.stroke();
    ctx.restore();
  }
}
