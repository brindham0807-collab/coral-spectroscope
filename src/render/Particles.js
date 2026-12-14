/**
 * Particles — a fixed-size pool for transient effects.
 *
 * The pool never grows: spawning past capacity recycles the oldest
 * particle. Nothing is allocated per frame, so repeated restarts and long
 * sessions cannot creep the frame budget.
 */

import { TAU, clamp01 } from '../core/MathUtils.js';
import { PALETTE, rgba } from './Palette.js';
import { Random } from '../core/Random.js';

const CAPACITY = 420;

export class ParticleField {
  constructor(capacity = CAPACITY) {
    this.capacity = capacity;
    this.items = new Array(capacity);
    for (let i = 0; i < capacity; i++) {
      this.items[i] = {
        alive: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        color: PALETTE.cyan,
        kind: 'spark',
        drag: 0.96,
        spin: 0,
        rot: 0,
      };
    }
    this.cursor = 0;
    this.rng = new Random(0xc0ffee);
    this.liveCount = 0;
  }

  clear() {
    for (const p of this.items) p.alive = false;
    this.liveCount = 0;
    this.cursor = 0;
    this.rng.reset();
  }

  _take() {
    // Find a dead slot near the cursor; otherwise overwrite the cursor.
    for (let i = 0; i < this.capacity; i++) {
      const idx = (this.cursor + i) % this.capacity;
      if (!this.items[idx].alive) {
        this.cursor = (idx + 1) % this.capacity;
        return this.items[idx];
      }
    }
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.capacity;
    return p;
  }

  spawn(opts) {
    const p = this._take();
    p.alive = true;
    p.x = opts.x;
    p.y = opts.y;
    p.vx = opts.vx ?? 0;
    p.vy = opts.vy ?? 0;
    p.maxLife = opts.life ?? 1;
    p.life = p.maxLife;
    p.size = opts.size ?? 2;
    p.color = opts.color ?? PALETTE.cyan;
    p.kind = opts.kind ?? 'spark';
    p.drag = opts.drag ?? 0.96;
    p.spin = opts.spin ?? 0;
    p.rot = opts.rot ?? 0;
    return p;
  }

  /** A burst of sparks, e.g. a lock activating. */
  burst(x, y, count, color, opts = {}) {
    const n = Math.min(count, 64);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + this.rng.range(-0.2, 0.2);
      const sp = this.rng.range(opts.minSpeed ?? 40, opts.maxSpeed ?? 160);
      this.spawn({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: this.rng.range(0.5, 1.3) * (opts.life ?? 1),
        size: this.rng.range(1.2, 3.4),
        color,
        kind: opts.kind ?? 'spark',
        drag: opts.drag ?? 0.94,
      });
    }
  }

  /** Rising bubbles, e.g. a barrier receding. */
  bubbles(x, y, count, spread = 20) {
    const n = Math.min(count, 24);
    for (let i = 0; i < n; i++) {
      this.spawn({
        x: x + this.rng.range(-spread, spread),
        y: y + this.rng.range(-spread, spread),
        vx: this.rng.range(-8, 8),
        vy: this.rng.range(-70, -26),
        life: this.rng.range(1.1, 2.4),
        size: this.rng.range(1.4, 4),
        color: PALETTE.cyan,
        kind: 'bubble',
        drag: 0.99,
      });
    }
  }

  /** Drifting calcite motes, e.g. a barrier growing. */
  motes(x, y, count, spread = 16) {
    const n = Math.min(count, 20);
    for (let i = 0; i < n; i++) {
      this.spawn({
        x: x + this.rng.range(-spread, spread),
        y: y + this.rng.range(-spread, spread),
        vx: this.rng.range(-22, 22),
        vy: this.rng.range(-14, 20),
        life: this.rng.range(0.7, 1.6),
        size: this.rng.range(1, 3),
        color: PALETTE.calcite,
        kind: 'shard',
        drag: 0.93,
        spin: this.rng.range(-5, 5),
        rot: this.rng.range(0, TAU),
      });
    }
  }

  update(dt) {
    let live = 0;
    for (const p of this.items) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d;
      p.vy *= d;
      if (p.kind === 'bubble') p.vy -= 24 * dt; // buoyancy
      p.rot += p.spin * dt;
      live++;
    }
    this.liveCount = live;
  }

  draw(ctx) {
    if (this.liveCount === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.items) {
      if (!p.alive) continue;
      const a = clamp01(p.life / p.maxLife);
      switch (p.kind) {
        case 'bubble':
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, TAU);
          ctx.strokeStyle = rgba(p.color, a * 0.55);
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(p.x - p.size * 0.3, p.y - p.size * 0.3, p.size * 0.3, 0, TAU);
          ctx.fillStyle = rgba(PALETTE.nacre, a * 0.5);
          ctx.fill();
          break;
        case 'shard':
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.lineTo(p.size * 0.5, 0);
          ctx.lineTo(0, p.size);
          ctx.lineTo(-p.size * 0.5, 0);
          ctx.closePath();
          ctx.fillStyle = rgba(p.color, a * 0.7);
          ctx.fill();
          ctx.restore();
          break;
        default: {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 4);
          g.addColorStop(0, rgba(p.color, a * 0.9));
          g.addColorStop(0.4, rgba(p.color, a * 0.3));
          g.addColorStop(1, rgba(p.color, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 4, 0, TAU);
          ctx.fill();
          ctx.fillStyle = rgba(PALETTE.nacre, a * 0.8);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.5, 0, TAU);
          ctx.fill();
          break;
        }
      }
    }
    ctx.restore();
  }
}
