/**
 * LevelState — the single source of truth for a level in progress.
 *
 * Builds live objects from level data, owns every subsystem, and exposes
 * one `step(dt)` that advances the whole simulation by a fixed slice.
 * Rendering reads this; it never writes to it. Player intent arrives
 * through the `act*` methods, which are the only place noise is emitted.
 */

import { clamp, clamp01, dist, normAngle, DEG } from '../core/MathUtils.js';
import { Random } from '../core/Random.js';
import {
  createComponent,
  resetComponent,
  definitionFor,
  FILTER_PRESETS,
  NOISE,
  plateEnds,
} from '../optics/Components.js';
import { maskOf, MASK_WHITE, MASK_NONE, describeMask } from '../optics/Spectrum.js';
import { traceWorld } from '../optics/Propagator.js';
import {
  createLock,
  resetLock,
  updateLocks,
  allRequiredActive,
  requiredLocks,
  activeCount,
} from '../optics/LockValidator.js';
import { NoiseSystem, noiseTierName } from './NoiseSystem.js';
import { createSentry, resetSentry, updateSentry, groupAwareness, SentryState } from './Sentry.js';
import { createBarrier, resetBarrier, updateBarrier, focusBarrier } from './TideSystem.js';
import { TutorialEngine } from './TutorialEngine.js';
import { History, snapshot } from './History.js';
import { hintFor, MAX_HINT_TIER } from './HintSystem.js';

export const Phase = Object.freeze({
  PLAYING: 'playing',
  VICTORY: 'victory',
  DEFEAT: 'defeat',
});

export const DefeatReason = Object.freeze({
  DETECTED: 'detected',
  OVERLOAD: 'overload',
});

export class LevelState {
  /**
   * @param {object} data  level definition (see src/levels/*)
   * @param {object} hooks { onEvent(name, payload) } — audio / FX taps
   */
  constructor(data, hooks = {}) {
    this.data = data;
    this.hooks = hooks;
    this.rng = new Random(data.seed ?? 1337);

    this.bounds = { ...data.bounds };
    this.occluders = (data.occluders ?? []).map((o, i) => ({ id: `occ-${i}`, ...o }));
    this.decor = data.decor ?? {};

    this.components = (data.components ?? []).map(createComponent);
    for (const c of this.components) this._applyFilterPreset(c, c.presetIndex, true);

    this.locks = (data.locks ?? []).map(createLock);
    this.barriers = (data.barriers ?? []).map(createBarrier);
    this.sentries = (data.sentries ?? []).map(createSentry);
    this.noise = new NoiseSystem(data.noise ?? {});

    this.sources = (data.sources ?? []).map((s, i) => ({
      id: s.id ?? `source-${i}`,
      x: s.x,
      y: s.y,
      angle: (s.angleDeg ?? 0) * DEG,
      mask: s.bands ? maskOf(...s.bands) : MASK_WHITE,
      intensity: s.intensity ?? 1,
      enabled: s.enabled !== false,
      label: s.label ?? 'Atoll Current Intake',
      phase: i * 1.1,
    }));

    // Interaction state
    this.selectedId = null;
    this.hoverId = null;
    this.dragging = null;

    // Trace output
    this.segments = [];
    this.receipts = new Map();
    this.traceStats = {};

    // Progression / stats
    this.phase = Phase.PLAYING;
    this.defeatReason = null;
    this.elapsed = 0;
    this.adjustments = 0;
    this.loudActions = 0;
    this.detectedBy = null;
    this.victoryTimer = 0;
    this.restoration = 0; // 0..1 reef restoration animation driver
    this.shakeT = 0;
    this.shakeMag = 0;

    // Interactive tutorial. Skipped levels simply author no steps.
    this.tutorial = new TutorialEngine(data.tutorialSteps ?? [], {
      onStep: (step, i) => this._emit('tutorial:step', { id: step.id, index: i }),
      onComplete: (reason) => this._emit('tutorial:complete', { reason }),
    });
    this.tutorialEnabled = true;

    // Undo / redo over player adjustments, and the graduated hint ladder.
    this.history = new History();
    this.hintTier = 0;
    this.hint = null;
    this.hintsUsed = 0;

    this.events = [];
    this.reset();
  }

  /* ------------------------------------------------------------------ */
  /* lifecycle                                                           */
  /* ------------------------------------------------------------------ */

  /**
   * Full reset. Every subsystem returns to its authored state — no timer,
   * meter, particle or latched lock survives.
   */
  reset() {
    this.rng.reset();
    for (const c of this.components) {
      resetComponent(c);
      this._applyFilterPreset(c, c.homePresetIndex, true);
    }
    for (const l of this.locks) resetLock(l);
    for (const b of this.barriers) resetBarrier(b);
    for (const s of this.sentries) resetSentry(s);
    this.noise.reset();

    this.selectedId = this.data.initialSelection ?? null;
    this.hoverId = null;
    this.dragging = null;

    this.segments.length = 0;
    this.receipts.clear();
    this.traceStats = {};

    this.phase = Phase.PLAYING;
    this.defeatReason = null;
    this.elapsed = 0;
    this.adjustments = 0;
    this.loudActions = 0;
    this.detectedBy = null;
    this.victoryTimer = 0;
    this.restoration = 0;
    this.shakeT = 0;
    this.shakeMag = 0;

    this.tutorial.reset();
    this.history.clear();
    this.hintTier = 0;
    this.hint = null;
    this.hintsUsed = 0;
    this.events.length = 0;

    // Trace once so the first frame already shows a correct beam.
    this._trace();
    this._emit('level:reset', { id: this.data.id });
  }

  /** Queue an event for the audio / FX layer to drain. */
  _emit(name, payload = {}) {
    // The tutorial listens to the same event stream the audio layer does,
    // so a step can never wait on something the simulation does not send.
    if (this.tutorial && !name.startsWith('tutorial:')) this.tutorial.note(name, payload);
    this.events.push({ name, payload });
    if (this.hooks.onEvent) this.hooks.onEvent(name, payload);
  }

  drainEvents() {
    const out = this.events.slice();
    this.events.length = 0;
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* simulation                                                          */
  /* ------------------------------------------------------------------ */

  /** One fixed simulation slice. */
  step(dt) {
    if (this.phase === Phase.VICTORY) {
      this.victoryTimer += dt;
      this.restoration = clamp01(this.restoration + dt * 0.5);
      this._decayVisuals(dt);
      return;
    }
    if (this.phase === Phase.DEFEAT) {
      this._decayVisuals(dt);
      return;
    }

    this.elapsed += dt;

    // 1. Environment first: barriers decide what the light can reach.
    for (const b of this.barriers) {
      const t = updateBarrier(b, dt);
      if (t.warned) this._emit('tide:warning', { id: b.id, name: b.name });
      if (t.blocked) {
        this._emit('tide:blocked', { id: b.id, name: b.name });
        this.pushToast(`${b.name} has calcified shut.`, 'warn');
      }
      if (t.opened) {
        this._emit('tide:opened', { id: b.id, name: b.name });
        this.pushToast(`${b.name} is receding — the route is open.`, 'good');
      }
    }

    // 2. Optical trace against the world as it now stands.
    this._trace();

    // 3. Locks consume the trace receipts.
    const opened = updateLocks(this.locks, this.receipts, dt);
    for (const lock of opened) {
      this._emit('lock:activated', { id: lock.id, name: lock.name });
      this.pushToast(`${lock.name} resonates — signature matched.`, 'good');
      this.addShake(0.32, 4);
    }

    // 4. Noise field, then the sentries that listen to it.
    this.noise.update(dt);
    for (const s of this.sentries) {
      const prev = s.state;
      const caught = updateSentry(s, this.noise, dt);
      if (s.state !== prev) {
        this._emit('sentry:state', { id: s.id, name: s.name, state: s.state });
        if (s.state === SentryState.ALERT) {
          this.pushToast(`${s.name} is alert — go quiet.`, 'bad');
        } else if (s.state === SentryState.SUSPICIOUS) {
          this.pushToast(`${s.name} heard something.`, 'warn');
        }
      }
      if (caught && this.phase === Phase.PLAYING) {
        this.detectedBy = s;
        this._fail(DefeatReason.DETECTED);
      }
    }

    // 5. Victory check.
    if (this.phase === Phase.PLAYING && allRequiredActive(this.locks) && this.locks.length > 0) {
      this.phase = Phase.VICTORY;
      this.victoryTimer = 0;
      this._emit('level:victory', { id: this.data.id, time: this.elapsed });
      this.addShake(0.8, 7);
    }

    this._advanceTutorial(dt);
    if (this.hintTier > 0) this.refreshHint();
    this._decayVisuals(dt);
  }

  _fail(reason) {
    this.phase = Phase.DEFEAT;
    this.defeatReason = reason;
    this._emit('level:defeat', { id: this.data.id, reason });
    this.addShake(0.9, 12);
  }

  _trace() {
    // The tracer reads barriers through their resolved block rectangle.
    const barrierView = this.barriers.map((b) => ({
      id: b.id,
      x: b.blockX ?? b.x,
      y: b.blockY ?? b.y,
      w: b.blockW ?? b.w,
      h: b.blockH ?? b.h,
      coverHeight: b.blockH ?? 0,
      occludes: b.occludes,
      shieldsLocks: b.shieldsLocks,
      get absorbedBeams() {
        return b.absorbedBeams;
      },
      set absorbedBeams(v) {
        b.absorbedBeams = v;
      },
    }));

    const result = traceWorld({
      components: this.components,
      locks: this.locks,
      barriers: barrierView,
      occluders: this.occluders,
      sources: this.sources,
      bounds: this.bounds,
    });
    this.segments = result.segments;
    this.receipts = result.receipts;
    this.traceStats = result.stats;

    // Mark components whose incoming route is currently sealed.
    for (const c of this.components) {
      if (!c.isLit) {
        c.isBlocked = this.barriers.some(
          (b) => b.occludes && b.shieldsComponents && b.shieldsComponents.includes(c.id),
        );
      }
    }
  }

  _decayVisuals(dt) {
    for (const c of this.components) {
      c.glow = c.isLit ? Math.min(1, c.glow + dt * 4) : Math.max(0, c.glow - dt * 2.6);
      c.spin = Math.max(0, c.spin - dt * 2.2);
      c.pulse = Math.max(0, c.pulse - dt * 1.8);
    }
    for (const l of this.locks) {
      l.pulse = Math.max(0, l.pulse - dt * 1.6);
    }
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      if (this.shakeT === 0) this.shakeMag = 0;
    }
  }

  addShake(duration, magnitude) {
    if (duration > this.shakeT) {
      this.shakeT = duration;
      this.shakeMag = Math.max(this.shakeMag, magnitude);
    }
  }

  /* ------------------------------------------------------------------ */
  /* player actions — the only source of noise                           */
  /* ------------------------------------------------------------------ */

  get selected() {
    return this.components.find((c) => c.id === this.selectedId) ?? null;
  }

  componentById(id) {
    return this.components.find((c) => c.id === id) ?? null;
  }

  /** Inspecting is always free: it never disturbs the water. */
  select(id) {
    if (this.selectedId === id) return;
    this.selectedId = id;
    if (id) {
      const c = this.componentById(id);
      if (c) c.pulse = 1;
      this._emit('ui:select', { id });
    }
  }

  clearSelection() {
    if (this.selectedId !== null) {
      this.selectedId = null;
      this._emit('ui:deselect', {});
    }
  }

  /**
   * Rotate the selected component.
   * @param {number} steps  signed number of rotation steps
   * @param {boolean} coarse  a fast / large adjustment — louder
   */
  rotateSelected(steps, coarse = false) {
    const c = this.selected;
    if (!c || !c.rotatable || this.phase !== Phase.PLAYING) return false;
    this._recordHistory();
    const def = c.def;
    const step = (def.rotationStep ?? 5 * DEG) * (coarse ? 3 : 1);
    c.rotation = normAngle(c.rotation + step * steps);
    c.spin = 1;
    this.adjustments++;
    const loudness = coarse ? def.coarseNoise : def.adjustNoise;
    this._disturb(c.x, c.y, loudness, `rotate:${c.id}`);
    this._emit('component:rotate', { id: c.id, coarse, rotation: c.rotation });
    this.markBeat('rotated');
    this.markBeat(`rotated-${c.kind}`);
    return true;
  }

  /** Nudge a movable component. Dragging reports movement through here. */
  moveComponent(id, x, y, coarse = false) {
    const c = this.componentById(id);
    if (!c || !c.movable || this.phase !== Phase.PLAYING) return false;
    const b = c.bounds;
    let nx = x;
    let ny = y;
    if (b) {
      nx = clamp(x, b.x, b.x + b.w);
      ny = clamp(y, b.y, b.y + b.h);
    } else {
      nx = clamp(x, this.bounds.x + 24, this.bounds.x + this.bounds.w - 24);
      ny = clamp(y, this.bounds.y + 24, this.bounds.y + this.bounds.h - 24);
    }
    const moved = dist(c.x, c.y, nx, ny);
    if (moved < 0.01) return false;
    c.x = nx;
    c.y = ny;
    return true;
  }

  /** Called once when a drag finishes, so a drag makes one sound, not fifty. */
  commitMove(id, totalDistance) {
    const c = this.componentById(id);
    if (!c) return;
    const coarse = totalDistance > 90;
    this.adjustments++;
    this._disturb(c.x, c.y, coarse ? c.def.coarseNoise : c.def.adjustNoise, `move:${c.id}`);
    this._emit('component:move', { id: c.id, coarse });
    this.markBeat('moved');
    this.markBeat(`moved-${c.kind}`);
  }

  /** Cycle a filter's pass-band. */
  retuneSelected(dir = 1) {
    const c = this.selected;
    if (!c || !c.def.cyclable || this.phase !== Phase.PLAYING) return false;
    this._recordHistory();
    const n = FILTER_PRESETS.length;
    const next = (((c.presetIndex + dir) % n) + n) % n;
    this._applyFilterPreset(c, next);
    c.spin = 1;
    this.adjustments++;
    this._disturb(c.x, c.y, c.def.adjustNoise, `retune:${c.id}`);
    this._emit('component:retune', { id: c.id, preset: FILTER_PRESETS[next].label });
    this.markBeat('retuned');
    this.markBeat(`retuned-${c.kind}`);
    return true;
  }

  _applyFilterPreset(comp, index, silent = false) {
    if (!comp.def.cyclable) return;
    const preset = FILTER_PRESETS[index] ?? FILTER_PRESETS[0];
    comp.presetIndex = index;
    comp.passMask = maskOf(...preset.ids);
    comp.presetLabel = preset.label;
    if (!silent) comp.pulse = 1;
  }

  /**
   * A high-energy pulse through the whole network: re-seats every beam
   * and briefly brightens the intake. Loud — and that is the point.
   */
  surgePulse() {
    if (this.phase !== Phase.PLAYING) return false;
    const src = this.sources[0];
    if (!src) return false;
    this._disturb(src.x, src.y, NOISE.high, 'surge');
    for (const c of this.components) c.pulse = 1;
    this.addShake(0.25, 3);
    this._emit('optics:surge', {});
    this.pushToast('Intake surge — the water carries it far.', 'warn');
    return true;
  }

  /** Register a disturbance, with the level's noise scaling applied. */
  _disturb(x, y, loudness, source) {
    if (!this.data.stealth) {
      // Levels without sentries still report noise for teaching purposes,
      // but nothing listens.
      this.noise.lastLoudness = loudness;
      this.noise.lastLabel = noiseTierName(loudness);
      return;
    }
    const scaled = loudness * (this.data.noiseScale ?? 1);
    const ev = this.noise.emit(x, y, scaled, source);
    if (scaled >= NOISE.medium) this.loudActions++;
    if (ev) this._emit('noise:emit', { loudness: scaled, x, y, label: noiseTierName(scaled) });
  }

  /* ------------------------------------------------------------------ */
  /* picking                                                             */
  /* ------------------------------------------------------------------ */

  /** Topmost component under a world-space point, or null. */
  pick(wx, wy) {
    let best = null;
    let bestD = Infinity;
    for (const c of this.components) {
      const r = c.def.shape === 'surface' ? (c.def.halfLength ?? 30) : c.def.radius + 6;
      const d = dist(wx, wy, c.x, c.y);
      if (d <= r && d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  /** Lock under a point — used for inspect-on-hover. */
  pickLock(wx, wy) {
    for (const l of this.locks) {
      if (dist(wx, wy, l.x, l.y) <= l.radius + 8) return l;
    }
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* undo, redo and hints                                                */
  /* ------------------------------------------------------------------ */

  /** Snapshot the network before a change. Drags call this once, on grab. */
  _recordHistory() {
    this.history.record(snapshot(this.components));
  }

  /** Called when a drag begins, so the whole drag is one undo step. */
  beginAdjustment() {
    if (this.phase === Phase.PLAYING) this._recordHistory();
  }

  _restore(state) {
    for (const s of state) {
      const c = this.componentById(s.id);
      if (!c) continue;
      c.x = s.x;
      c.y = s.y;
      c.rotation = s.rotation;
      if (c.def.cyclable && c.presetIndex !== s.presetIndex) {
        this._applyFilterPreset(c, s.presetIndex, true);
      }
      c.pulse = 1;
    }
    this._trace();
  }

  get canUndo() {
    return this.phase === Phase.PLAYING && this.history.canUndo;
  }

  get canRedo() {
    return this.phase === Phase.PLAYING && this.history.canRedo;
  }

  /**
   * Step back one adjustment. The component really does move, so it makes
   * the same small sound a fine adjustment makes — undo is a correction,
   * not a way to move the network for free.
   */
  undo() {
    if (!this.canUndo) return false;
    const state = this.history.undo(snapshot(this.components));
    if (!state) return false;
    this._restore(state);
    this._disturb(this._centroid().x, this._centroid().y, NOISE.low, 'undo');
    this._emit('history:undo', { depth: this.history.depth });
    this.pushToast('Adjustment undone.', 'info');
    return true;
  }

  redo() {
    if (!this.canRedo) return false;
    const state = this.history.redo(snapshot(this.components));
    if (!state) return false;
    this._restore(state);
    this._disturb(this._centroid().x, this._centroid().y, NOISE.low, 'redo');
    this._emit('history:redo', { depth: this.history.depth });
    this.pushToast('Adjustment restored.', 'info');
    return true;
  }

  /** Mean position of the network — where an undo's small sound comes from. */
  _centroid() {
    if (this.components.length === 0) return { x: this.bounds.x, y: this.bounds.y };
    let x = 0;
    let y = 0;
    for (const c of this.components) {
      x += c.x;
      y += c.y;
    }
    return { x: x / this.components.length, y: y / this.components.length };
  }

  /** Ask for help. Each press escalates one tier, up to the guided answer. */
  requestHint() {
    this.hintTier = Math.min(MAX_HINT_TIER, this.hintTier + 1);
    this.hint = hintFor(this, this.hintTier);
    this.hintsUsed++;
    this._emit('hint:shown', { tier: this.hintTier });
    return this.hint;
  }

  /** Re-read the current tier against the live state, or clear it. */
  refreshHint() {
    if (this.hintTier > 0) this.hint = hintFor(this, this.hintTier);
  }

  clearHint() {
    this.hint = null;
    this.hintTier = 0;
  }

  get maxHintTier() {
    return MAX_HINT_TIER;
  }

  /* ------------------------------------------------------------------ */
  /* interactive tutorial                                                */
  /* ------------------------------------------------------------------ */

  /** Backwards-compatible marker, still used by a few call sites. */
  markBeat(name) {
    this._beats ??= new Set();
    this._beats.add(name);
  }

  get tutorialStep() {
    return this.tutorialEnabled ? this.tutorial.current : null;
  }

  get tutorialPosition() {
    return this.tutorial.position;
  }

  get tutorialTotal() {
    return this.tutorial.total;
  }

  get tutorialActive() {
    return this.tutorialEnabled && !this.tutorial.isComplete;
  }

  /** Player pressed Next on an acknowledge-gated card. */
  acknowledgeTutorial() {
    return this.tutorial.acknowledge();
  }

  /** Player dismissed the whole sequence. */
  skipTutorial() {
    const did = this.tutorial.skip();
    if (did) this.pushToast('Tutorial skipped — press ? for the controls at any time.', 'info');
    return did;
  }

  /** Replay from the first step. */
  replayTutorial() {
    this.tutorialEnabled = true;

    // Undo / redo over player adjustments, and the graduated hint ladder.
    this.history = new History();
    this.hintTier = 0;
    this.hint = null;
    this.hintsUsed = 0;
    this.tutorial.reset();
    return this.tutorial.total > 0;
  }

  /** Start a level with the tutorial already dismissed (returning players). */
  suppressTutorial() {
    this.tutorialEnabled = false;
    this.tutorial.skip();
  }

  _advanceTutorial(dt) {
    if (!this.tutorialEnabled || this.tutorial.isComplete) return;
    this.tutorial.update(dt, {
      selectedId: this.selectedId,
      componentById: (id) => this.componentById(id),
      lockById: (id) => this.locks.find((l) => l.id === id) ?? null,
      activeLocks: activeCount(this.locks),
    });
  }

  /* ------------------------------------------------------------------ */
  /* toasts & readouts                                                   */
  /* ------------------------------------------------------------------ */

  pushToast(text, tone = 'info') {
    this._emit('toast', { text, tone });
  }

  get awareness() {
    return groupAwareness(this.sentries);
  }

  get focusedBarrier() {
    return focusBarrier(this.barriers);
  }

  get lockSummary() {
    const req = requiredLocks(this.locks);
    const bonus = this.locks.filter((l) => l.optional);
    return {
      total: req.length,
      active: req.filter((l) => l.active).length,
      bonusTotal: bonus.length,
      bonusActive: bonus.filter((l) => l.active).length,
      all: this.locks.length,
      allActive: activeCount(this.locks),
      perfect: activeCount(this.locks) === this.locks.length,
    };
  }

  /** Objective line for the HUD. */
  get objective() {
    const s = this.lockSummary;
    if (this.phase === Phase.VICTORY) return 'Reef shelf restored.';
    if (this.phase === Phase.DEFEAT) return 'The network has been seized.';
    const bonus = s.bonusTotal > 0 ? ` · bonus ${s.bonusActive}/${s.bonusTotal}` : '';
    return `${this.data.objective} — main ${s.active}/${s.total}${bonus}`;
  }

  /** Snapshot for the end-of-level panel. */
  get summary() {
    return {
      time: this.elapsed,
      adjustments: this.adjustments,
      loudActions: this.loudActions,
      locks: this.lockSummary,
      peakAwareness: this.sentries.reduce((m, s) => Math.max(m, s.peakSuspicion), 0),
      detectedBy: this.detectedBy ? this.detectedBy.name : null,
      hintsUsed: this.hintsUsed,
      undos: this.history.future.length,
    };
  }
}

export { describeMask, plateEnds, definitionFor, MASK_NONE };
