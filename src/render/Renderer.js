/**
 * Renderer — turns a LevelState into pixels.
 *
 * It owns the canvas, the resolution/letterbox transform, and the layer
 * order. It never writes to simulation state: everything it draws comes
 * from fields the simulation already resolved, which is why the visible
 * beam path is always the simulated one.
 *
 * Layer order, back to front:
 *   background → patrol routes → barriers → sources → beams →
 *   components → locks → sentries → noise rings → particles → overlays
 */

import { STAGE, PALETTE, rgba } from './Palette.js';
import { Background } from './Background.js';
import { drawBeams, drawSource } from './BeamArt.js';
import { drawFocus, resolveFocus } from './FocusArt.js';
import { drawComponent } from './ComponentArt.js';
import { drawLock, drawLockLabel } from './LockArt.js';
import { drawSentry, drawPatrolRoute, drawNoiseEvents } from './SentryArt.js';
import { drawBarrier, drawOccluderEdges } from './TideArt.js';
import { ParticleField } from './Particles.js';
import { clamp01, TAU } from '../core/MathUtils.js';
import { Phase, DefeatReason } from '../world/LevelState.js';

export class Renderer {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    this.background = new Background();
    this.particles = new ParticleField();

    this.dpr = 1;
    this.viewWidth = STAGE.width;
    this.viewHeight = STAGE.height;
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;

    this.time = 0;
    this.reduceMotion = false;
    this.showFps = false;
    this.pointer = { x: STAGE.width / 2, y: STAGE.height / 2, inside: false };
    this.parallax = { x: 0, y: 0 };
    this._levelId = null;
  }

  setReduceMotion(v) {
    this.reduceMotion = v;
    this.background.reduceMotion = v;
  }

  /** Recompute the letterbox transform for the current viewport. */
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    // Cap the device pixel ratio: beyond 2x the extra fill cost buys nothing.
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    const pxW = Math.round(cssW * this.dpr);
    const pxH = Math.round(cssH * this.dpr);
    if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
      this.canvas.width = pxW;
      this.canvas.height = pxH;
    }
    this.viewWidth = cssW;
    this.viewHeight = cssH;

    // Fit the logical stage inside the viewport, preserving aspect.
    this.scale = Math.min(cssW / STAGE.width, cssH / STAGE.height);
    this.offsetX = (cssW - STAGE.width * this.scale) / 2;
    this.offsetY = (cssH - STAGE.height * this.scale) / 2;
  }

  /** Convert a client-space point into stage coordinates. */
  toStage(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left - this.offsetX) / this.scale;
    const y = (clientY - rect.top - this.offsetY) / this.scale;
    return { x, y };
  }

  /** Bake the static layers for a level. */
  loadLevel(levelData) {
    this._levelId = levelData.id;
    this.background.build(levelData);
    this.particles.clear();
    this.time = 0;
  }

  resetEffects() {
    this.particles.clear();
  }

  /**
   * Drain simulation events into visual effects.
   * @param {Array<{name:string,payload:object}>} events
   * @param {LevelState} level
   */
  consumeEvents(events, level) {
    for (const ev of events) {
      switch (ev.name) {
        case 'lock:activated': {
          const lock = level.locks.find((l) => l.id === ev.payload.id);
          if (lock) {
            this.particles.burst(lock.x, lock.y, 48, PALETTE.emerald, { maxSpeed: 220 });
            this.particles.bubbles(lock.x, lock.y, 14, 26);
          }
          break;
        }
        case 'component:rotate':
        case 'component:retune': {
          const c = level.componentById(ev.payload.id);
          if (c) this.particles.burst(c.x, c.y, ev.payload.coarse ? 16 : 8, PALETTE.cyan, {
            maxSpeed: ev.payload.coarse ? 120 : 60,
            life: 0.6,
          });
          break;
        }
        case 'component:move': {
          const c = level.componentById(ev.payload.id);
          if (c) this.particles.motes(c.x, c.y, 8, 14);
          break;
        }
        case 'tide:blocked': {
          const b = level.barriers.find((x) => x.id === ev.payload.id);
          if (b) this.particles.motes(b.x + b.w / 2, b.y + b.h / 2, 16, Math.max(b.w, b.h) * 0.5);
          break;
        }
        case 'tide:opened': {
          const b = level.barriers.find((x) => x.id === ev.payload.id);
          if (b) this.particles.bubbles(b.x + b.w / 2, b.y + b.h / 2, 16, Math.max(b.w, b.h) * 0.4);
          break;
        }
        case 'optics:surge': {
          for (const s of level.sources) {
            this.particles.burst(s.x, s.y, 20, PALETTE.nacre, { maxSpeed: 200, life: 0.8 });
          }
          break;
        }
        case 'level:victory': {
          for (const l of level.locks) {
            if (l.active) this.particles.burst(l.x, l.y, 40, PALETTE.emerald, { maxSpeed: 260 });
          }
          break;
        }
        case 'level:defeat': {
          if (level.detectedBy) {
            this.particles.burst(level.detectedBy.x, level.detectedBy.y, 56, PALETTE.coral, {
              maxSpeed: 260,
            });
          }
          break;
        }
        default:
          break;
      }
    }
  }

  /** Advance purely visual state. */
  update(dt) {
    this.time += dt;
    this.particles.update(dt);

    // Pointer parallax, eased so it never snaps.
    const tx = this.pointer.inside ? (this.pointer.x / STAGE.width) * 2 - 1 : 0;
    const ty = this.pointer.inside ? (this.pointer.y / STAGE.height) * 2 - 1 : 0;
    const k = this.reduceMotion ? 1 : 1 - Math.pow(0.001, dt);
    this.parallax.x += (tx - this.parallax.x) * k;
    this.parallax.y += (ty - this.parallax.y) * k;
  }

  /**
   * Draw one frame.
   * @param {LevelState} level
   * @param {object} view { showRoutes, hoverId, hoverLockId }
   */
  render(level, view = {}) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.abyss;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);

    // Camera shake on impact events.
    if (level.shakeT > 0 && !this.reduceMotion) {
      const k = level.shakeT;
      const mag = level.shakeMag * k;
      ctx.translate(
        Math.sin(this.time * 61) * mag,
        Math.cos(this.time * 47) * mag * 0.7,
      );
    }

    // Clip to the stage so nothing bleeds into the letterbox.
    ctx.beginPath();
    ctx.rect(0, 0, STAGE.width, STAGE.height);
    ctx.clip();

    const state = {
      time: this.time,
      reduceMotion: this.reduceMotion,
      selectedId: level.selectedId,
      hoverId: view.hoverId ?? level.hoverId,
      hoverLockId: view.hoverLockId ?? null,
    };

    /* ---- environment -------------------------------------------- */
    this.background.draw(ctx, this.time, level.restoration, this.parallax);
    drawOccluderEdges(ctx, level.occluders);

    /* ---- sentries' routes, under everything they walk on --------- */
    if (view.showRoutes !== false) {
      for (const s of level.sentries) drawPatrolRoute(ctx, s);
    }

    /* ---- barriers ------------------------------------------------- */
    for (const b of level.barriers) {
      if (b.dormant) continue;
      drawBarrier(ctx, b, state);
    }

    /* ---- light ----------------------------------------------------- */
    for (const s of level.sources) drawSource(ctx, s, this.time, this.reduceMotion);
    drawBeams(ctx, level.segments, this.time, { reduceMotion: this.reduceMotion });

    /* ---- instruments ------------------------------------------------ */
    for (const c of level.components) drawComponent(ctx, c, state);

    /* ---- locks -------------------------------------------------------- */
    for (const l of level.locks) drawLock(ctx, l, state);
    for (const l of level.locks) drawLockLabel(ctx, l, state);

    /* ---- living reef ----------------------------------------------------- */
    for (const s of level.sentries) drawSentry(ctx, s, state);
    if (level.noise.events.length) drawNoiseEvents(ctx, level.noise, this.time);

    /* ---- contextual focus (tutorial / hint) --------------------------------- */
    const focus = view.focus ?? null;
    if (focus) {
      const target = resolveFocus(level, focus);
      if (target) {
        drawFocus(ctx, target, this.time, {
          reduceMotion: this.reduceMotion,
          tone: focus.tone ?? 'cyan',
        });
      }
    }

    /* ---- effects ----------------------------------------------------------- */
    this.particles.draw(ctx);

    /* ---- full-screen tints -------------------------------------------------- */
    this._drawPhaseTint(ctx, level);

    ctx.restore();
  }

  _drawPhaseTint(ctx, level) {
    // Alarm wash while a sentry is closing in.
    const aware = level.awareness.level;
    if (aware > 0.3 && level.phase === Phase.PLAYING) {
      const a = (aware - 0.3) / 0.7;
      const pulse = this.reduceMotion ? 0.6 : 0.5 + 0.5 * Math.sin(this.time * 5);
      ctx.save();
      const g = ctx.createRadialGradient(
        STAGE.width / 2,
        STAGE.height / 2,
        STAGE.height * 0.4,
        STAGE.width / 2,
        STAGE.height / 2,
        STAGE.height * 0.95,
      );
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, rgba(PALETTE.coral, a * 0.3 * (0.6 + pulse * 0.4)));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, STAGE.width, STAGE.height);
      ctx.restore();
    }

    if (level.phase === Phase.DEFEAT) {
      ctx.save();
      ctx.fillStyle = rgba(PALETTE.coralDim, 0.22);
      ctx.fillRect(0, 0, STAGE.width, STAGE.height);
      ctx.restore();
    }

    if (level.phase === Phase.VICTORY) {
      const a = clamp01(level.restoration);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba(PALETTE.emerald, a * 0.07);
      ctx.fillRect(0, 0, STAGE.width, STAGE.height);
      ctx.restore();
    }
  }

  /** The frame-rate readout, drawn in device pixels so it never scales. */
  drawFps(fps) {
    if (!this.showFps) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.font = '600 11px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = rgba(PALETTE.inkDim, 0.8);
    ctx.fillText(
      `${fps.toFixed(0)} fps · ${this.particles.liveCount} fx`,
      this.viewWidth - 14,
      this.viewHeight - 32,
    );
    ctx.restore();
  }

  /** Menu backdrop: the reef with no puzzle in it. */
  renderMenuBackdrop() {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.abyss;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);
    ctx.beginPath();
    ctx.rect(0, 0, STAGE.width, STAGE.height);
    ctx.clip();

    this.background.draw(ctx, this.time, 0.25, this.parallax);
    this._drawTitleOptics(ctx);
    this.particles.draw(ctx);
    ctx.restore();
  }

  /**
   * A slow decorative dispersion behind the title — the same spectral
   * language as the game, drawn as pure ornament.
   */
  _drawTitleOptics(ctx) {
    const t = this.reduceMotion ? 0 : this.time;
    const cx = STAGE.width * 0.5;
    const cy = STAGE.height * 0.76;
    const sweep = Math.sin(t * 0.18) * 0.34;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Incoming white beam.
    const bx = cx - 420;
    ctx.beginPath();
    ctx.moveTo(bx - 360, cy);
    ctx.lineTo(bx, cy);
    ctx.strokeStyle = rgba(PALETTE.nacre, 0.3);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.1);
    ctx.lineWidth = 16;
    ctx.stroke();

    // The prism.
    ctx.save();
    ctx.translate(bx, cy);
    ctx.rotate(sweep * 0.3);
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(26, 18);
    ctx.lineTo(-26, 18);
    ctx.closePath();
    ctx.strokeStyle = rgba(PALETTE.nacre, 0.5);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = rgba(PALETTE.cyan, 0.08);
    ctx.fill();
    ctx.restore();

    // Fanned spectrum.
    const bands = [
      '#9b6cff',
      '#4d7cff',
      '#45e6ff',
      '#4ce36e',
      '#ffe34d',
      '#ff9c3d',
      '#ff5a52',
    ];
    bands.forEach((col, i) => {
      const a = (i / (bands.length - 1) - 0.5) * 0.5 + sweep;
      const len = 700;
      const g = ctx.createLinearGradient(bx, cy, bx + Math.cos(a) * len, cy + Math.sin(a) * len);
      g.addColorStop(0, rgba(col, 0.42));
      g.addColorStop(0.65, rgba(col, 0.14));
      g.addColorStop(1, rgba(col, 0));
      ctx.strokeStyle = g;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(bx, cy);
      ctx.lineTo(bx + Math.cos(a) * len, cy + Math.sin(a) * len);
      ctx.stroke();
    });

    ctx.restore();
  }
}

export { STAGE, DefeatReason };
