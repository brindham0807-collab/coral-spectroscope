/**
 * History — undo and redo for component adjustments.
 *
 * Stores whole-network snapshots rather than inverse operations: the
 * network is a few dozen numbers, and a snapshot cannot drift out of step
 * with the simulation the way a replayed inverse can.
 *
 * Only player-adjustable state is captured. Beam paths, lock charge,
 * sentry suspicion and tide phase are all *derived* or time-based, and
 * deliberately not rewound — undo corrects a mistake, it does not rewind
 * the reef.
 */

const DEFAULT_LIMIT = 60;

/** Capture the adjustable state of every component. */
export function snapshot(components) {
  return components.map((c) => ({
    id: c.id,
    x: c.x,
    y: c.y,
    rotation: c.rotation,
    presetIndex: c.presetIndex,
  }));
}

/** True when two snapshots describe the same network. */
export function sameSnapshot(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const p = a[i];
    const q = b[i];
    if (
      p.id !== q.id ||
      Math.abs(p.x - q.x) > 1e-6 ||
      Math.abs(p.y - q.y) > 1e-6 ||
      Math.abs(p.rotation - q.rotation) > 1e-9 ||
      p.presetIndex !== q.presetIndex
    ) {
      return false;
    }
  }
  return true;
}

export class History {
  constructor(limit = DEFAULT_LIMIT) {
    this.limit = limit;
    this.past = [];
    this.future = [];
  }

  clear() {
    this.past.length = 0;
    this.future.length = 0;
  }

  get canUndo() {
    return this.past.length > 0;
  }

  get canRedo() {
    return this.future.length > 0;
  }

  get depth() {
    return this.past.length;
  }

  /**
   * Record the state *before* a change. Redo is dropped, because the
   * player has just created a new branch.
   */
  record(state) {
    const top = this.past[this.past.length - 1];
    if (sameSnapshot(top, state)) return false;
    this.past.push(state);
    if (this.past.length > this.limit) this.past.shift();
    this.future.length = 0;
    return true;
  }

  /**
   * @param {object[]} current the live state, pushed onto the redo stack
   * @returns {object[]|null} the state to restore
   */
  undo(current) {
    if (!this.canUndo) return null;
    const prev = this.past.pop();
    this.future.push(current);
    return prev;
  }

  /** @returns {object[]|null} the state to restore */
  redo(current) {
    if (!this.canRedo) return null;
    const next = this.future.pop();
    this.past.push(current);
    return next;
  }
}
