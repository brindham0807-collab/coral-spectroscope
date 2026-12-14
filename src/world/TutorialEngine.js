/**
 * TutorialEngine — the interactive onboarding state machine.
 *
 * Headless on purpose: it takes authored steps plus a read-only view of
 * the level and decides which step is current. The DOM layer renders
 * whatever `current` reports and calls `acknowledge()` / `skip()`.
 *
 * DESIGN RULE
 * A step may only wait on a condition the simulation can actually reach.
 * `validateSteps` proves that against real level data, and the regression
 * suite runs it for every level — the class of bug where a card waits
 * forever on an event nobody emits is caught before it ships.
 *
 * A gated step never auto-advances (that is what makes it interactive),
 * so every gated step is required to be escapable: the UI always offers
 * Skip, and `fallback` can give a step its own time limit as well.
 */

/** Conditions a step may wait on. Each maps to one predicate below. */
export const Advance = Object.freeze({
  ACKNOWLEDGE: 'acknowledge', // player presses Next
  TIMER: 'timer',             // seconds elapse
  SELECT: 'select',           // a named component becomes selected
  ROTATE: 'rotate',           // a named component is rotated
  RETUNE: 'retune',           // a named filter is retuned
  MOVE: 'move',               // a named component is dragged
  LIT: 'lit',                 // a named component is carrying light
  LOCK_ACTIVE: 'lockActive',  // a named lock latches open
  LOCK_COUNT: 'lockCount',    // N locks are open
});

/** Conditions that need a target id, and what kind of id it must be. */
const TARGET_KIND = Object.freeze({
  [Advance.SELECT]: 'component',
  [Advance.ROTATE]: 'component',
  [Advance.RETUNE]: 'component',
  [Advance.MOVE]: 'component',
  [Advance.LIT]: 'component',
  [Advance.LOCK_ACTIVE]: 'lock',
});

/** Simulation event names the engine understands, per condition. */
const EVENT_FOR = Object.freeze({
  [Advance.ROTATE]: 'component:rotate',
  [Advance.RETUNE]: 'component:retune',
  [Advance.MOVE]: 'component:move',
});

/**
 * Check authored steps against the level they belong to.
 * @returns {string[]} one message per problem; empty means the steps are sound.
 */
export function validateSteps(steps, level) {
  const problems = [];
  const componentIds = new Set((level.components ?? []).map((c) => c.id));
  const lockIds = new Set((level.locks ?? []).map((l) => l.id));
  const lockTotal = (level.locks ?? []).length;
  const seen = new Set();

  steps.forEach((step, i) => {
    const where = `step ${i + 1} (${step.id ?? 'unnamed'})`;
    if (!step.id) problems.push(`${where}: missing id`);
    else if (seen.has(step.id)) problems.push(`${where}: duplicate id`);
    else seen.add(step.id);

    if (!step.title) problems.push(`${where}: missing title`);
    if (!step.text) problems.push(`${where}: missing text`);

    const adv = step.advance;
    if (!adv || !adv.on) {
      problems.push(`${where}: missing advance condition`);
      return;
    }
    if (!Object.values(Advance).includes(adv.on)) {
      problems.push(`${where}: unknown advance condition "${adv.on}"`);
      return;
    }

    const kind = TARGET_KIND[adv.on];
    if (kind === 'component' && !componentIds.has(adv.target)) {
      problems.push(`${where}: waits on component "${adv.target}", which this level has no such component`);
    }
    if (kind === 'lock' && !lockIds.has(adv.target)) {
      problems.push(`${where}: waits on lock "${adv.target}", which this level does not contain`);
    }
    if (adv.on === Advance.LOCK_COUNT) {
      const n = adv.count ?? 1;
      if (n > lockTotal) {
        problems.push(`${where}: waits for ${n} locks, but the level only has ${lockTotal}`);
      }
    }
    if (adv.on === Advance.TIMER && !(adv.seconds > 0)) {
      problems.push(`${where}: timer condition needs a positive "seconds"`);
    }

    // A rotate/retune/move gate is only reachable if the component really
    // supports that interaction — otherwise the player can never satisfy it.
    if (kind === 'component' && componentIds.has(adv.target)) {
      const comp = level.components.find((c) => c.id === adv.target);
      if (adv.on === Advance.ROTATE && comp.rotatable === false) {
        problems.push(`${where}: "${adv.target}" is not rotatable`);
      }
      if (adv.on === Advance.MOVE && comp.movable !== true) {
        problems.push(`${where}: "${adv.target}" is not movable`);
      }
      if (adv.on === Advance.RETUNE && comp.kind !== 'filter') {
        problems.push(`${where}: "${adv.target}" is not a filter, so it cannot be retuned`);
      }
    }

    if (step.focus && step.focus.id) {
      const f = step.focus;
      const known =
        (f.kind === 'component' && componentIds.has(f.id)) ||
        (f.kind === 'lock' && lockIds.has(f.id)) ||
        (f.kind === 'barrier' && (level.barriers ?? []).some((b) => b.id === f.id)) ||
        (f.kind === 'source' && (level.sources ?? []).some((s) => s.id === f.id));
      if (!known) problems.push(`${where}: focus points at unknown ${f.kind} "${f.id}"`);
    }
  });

  return problems;
}

export class TutorialEngine {
  /**
   * @param {object[]} steps  authored steps (level.tutorialSteps)
   * @param {object} hooks    { onStep(step, index), onComplete(reason) }
   */
  constructor(steps = [], hooks = {}) {
    this.steps = steps;
    this.hooks = hooks;
    this.index = 0;
    this.timer = 0;
    this.acknowledged = false;
    this.finished = steps.length === 0;
    this.finishReason = steps.length === 0 ? 'empty' : null;
    this.seenEvents = new Set();
    this.completedSteps = [];
  }

  reset() {
    this.index = 0;
    this.timer = 0;
    this.acknowledged = false;
    this.finished = this.steps.length === 0;
    this.finishReason = this.steps.length === 0 ? 'empty' : null;
    this.seenEvents.clear();
    this.completedSteps.length = 0;
    if (!this.finished) this.hooks.onStep?.(this.current, 0);
  }

  get current() {
    if (this.finished || this.index >= this.steps.length) return null;
    return this.steps[this.index];
  }

  get total() {
    return this.steps.length;
  }

  /** 1-based position, for "Step 3 of 7". */
  get position() {
    return Math.min(this.index + 1, this.steps.length);
  }

  get isComplete() {
    return this.finished;
  }

  /** Record a simulation event for the current step to match against. */
  note(name, payload = {}) {
    if (this.finished) return;
    this.seenEvents.add(name);
    if (payload.id) this.seenEvents.add(`${name}#${payload.id}`);
  }

  /** The player pressed Next. */
  acknowledge() {
    if (this.finished) return false;
    this.acknowledged = true;
    return true;
  }

  /** Abandon the whole tutorial. */
  skip() {
    if (this.finished) return false;
    this.finished = true;
    this.finishReason = 'skipped';
    this.hooks.onComplete?.('skipped');
    return true;
  }

  /** Jump straight to a step — used by "replay from here" and by tests. */
  goTo(index) {
    if (index < 0 || index >= this.steps.length) return false;
    this.index = index;
    this.timer = 0;
    this.acknowledged = false;
    this.finished = false;
    this.finishReason = null;
    this.seenEvents.clear();
    this.hooks.onStep?.(this.current, index);
    return true;
  }

  /**
   * Advance the machine.
   * @param {number} dt seconds
   * @param {object} ctx { selectedId, componentById(id), lockById(id), activeLocks }
   */
  update(dt, ctx) {
    const step = this.current;
    if (!step) return;

    this.timer += dt;
    if (this.timer < (step.minTime ?? 0)) return;

    if (this._satisfied(step, ctx) || this._timedOut(step)) this._next();
  }

  _timedOut(step) {
    return typeof step.fallback === 'number' && this.timer >= step.fallback;
  }

  _satisfied(step, ctx) {
    const adv = step.advance;
    switch (adv.on) {
      case Advance.ACKNOWLEDGE:
        return this.acknowledged;
      case Advance.TIMER:
        return this.timer >= adv.seconds;
      case Advance.SELECT:
        return ctx.selectedId === adv.target;
      case Advance.ROTATE:
      case Advance.RETUNE:
      case Advance.MOVE:
        return this.seenEvents.has(`${EVENT_FOR[adv.on]}#${adv.target}`);
      case Advance.LIT: {
        const c = ctx.componentById(adv.target);
        return !!c && c.isLit === true;
      }
      case Advance.LOCK_ACTIVE: {
        const l = ctx.lockById(adv.target);
        return !!l && l.active === true;
      }
      case Advance.LOCK_COUNT:
        return ctx.activeLocks >= (adv.count ?? 1);
      default:
        return false;
    }
  }

  _next() {
    const done = this.current;
    if (done) this.completedSteps.push(done.id);
    this.index++;
    this.timer = 0;
    this.acknowledged = false;
    this.seenEvents.clear();
    if (this.index >= this.steps.length) {
      this.finished = true;
      this.finishReason = 'completed';
      this.hooks.onComplete?.('completed');
    } else {
      this.hooks.onStep?.(this.current, this.index);
    }
  }
}
