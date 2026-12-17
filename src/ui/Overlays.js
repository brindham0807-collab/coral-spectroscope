/**
 * Overlays — pause, victory, defeat and the controls sheet.
 *
 * Only one overlay is ever mounted. Each is built fresh when shown and
 * torn down when hidden, so no listener accumulates across restarts, and
 * focus moves to the primary action for keyboard players.
 */

import { el, button, formatTime } from './dom.js';
import { DefeatReason } from '../world/LevelState.js';

const DEFEAT_COPY = {
  [DefeatReason.DETECTED]: {
    title: 'The Current Falls Silent',
    sub: 'A sentry traced your disturbance to the node.',
    body: 'Sentries escalate through suspicion before they ever reach you. Fine adjustments (no Shift) are nearly silent, and a surge is heard across the whole shelf — work the nodes furthest from the walkway while a sentry is near, and let its awareness decay before touching anything close.',
  },
  [DefeatReason.OVERLOAD]: {
    title: 'Optical Overload',
    sub: 'The network took more energy than the conduits could carry.',
    body: 'Ease off the intake surge and route the spectrum through fewer nodes at once.',
  },
};

export class Overlays {
  constructor(root, callbacks = {}) {
    this.root = root;
    this.cb = callbacks;
    this.node = null;
    this.kind = null;
    this._lastFocus = null;
  }

  get isOpen() {
    return this.node !== null;
  }

  hide() {
    if (this.node && this.node.parentNode) this.node.parentNode.removeChild(this.node);
    this.node = null;
    this.kind = null;
    if (this._lastFocus && document.body.contains(this._lastFocus)) {
      this._lastFocus.focus({ preventScroll: true });
    }
    this._lastFocus = null;
  }

  _show(kind, card) {
    this.hide();
    this._lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.kind = kind;
    this.node = el(
      'div',
      { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': kind },
      [card],
    );
    this.root.appendChild(this.node);
    const primary = card.querySelector('.cs-btn--primary') ?? card.querySelector('.cs-btn');
    if (primary) primary.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------ */

  showPause(level) {
    const card = el('div', { class: 'cs-panel overlay-card' }, [
      el('h2', { text: 'Paused' }),
      el('div', {
        class: 'oc-sub',
        text: `Level ${level.data.number} · ${level.data.name}`,
      }),
      el('div', { class: 'overlay-stats' }, [
        statItem('Elapsed', formatTime(level.elapsed)),
        statItem('Locks', `${level.lockSummary.active} / ${level.lockSummary.total}`),
        statItem('Adjustments', String(level.adjustments)),
      ]),
      el('div', { class: 'overlay-actions' }, [
        button('Resume', () => this.cb.onResume?.(), { variant: 'primary' }),
        button('Restart Level', () => this.cb.onRestart?.()),
        level.tutorialTotal > 0
          ? button('Replay Tutorial', () => this.cb.onReplayTutorial?.(), { variant: 'ghost' })
          : null,
        button('Controls', () => this.cb.onHelp?.(), { variant: 'ghost' }),
        button('Return to Menu', () => this.cb.onMenu?.(), { variant: 'ghost' }),
      ]),
    ]);
    this._show('pause', card);
  }

  showVictory(level, { isFinal, hasNext, bestTime = null, isNewBest = false }) {
    const s = level.summary;
    const sum = s.locks;
    const card = el('div', { class: 'cs-panel overlay-card v-win' }, [
      el('h2', { text: isFinal ? 'The Reef Remembers' : 'Shelf Restored' }),
      el('div', {
        class: 'oc-sub',
        text: isFinal
          ? 'Every elemental lock on the atoll is answering. The spectroscope network is whole.'
          : `Level ${level.data.number} complete — ${level.data.name}`,
      }),
      sum.perfect
        ? el('div', {
            class: 'oc-badge',
            text: '✦ Perfect reading — every lock on the shelf is open',
          })
        : null,
      el('div', { class: 'overlay-stats' }, [
        statItem(
          'Time',
          formatTime(s.time),
          isNewBest ? 'New best' : bestTime ? `Best ${formatTime(bestTime)}` : null,
        ),
        statItem('Main objectives', `${sum.active} / ${sum.total}`),
        sum.bonusTotal > 0
          ? statItem('Bonus objective', `${sum.bonusActive} / ${sum.bonusTotal}`)
          : null,
        statItem('Adjustments', String(s.adjustments)),
        statItem('Hints used', String(s.hintsUsed)),
        level.data.stealth ? statItem('Loud actions', String(s.loudActions)) : null,
        level.data.stealth
          ? statItem('Peak awareness', `${Math.round(s.peakAwareness * 100)}%`)
          : null,
      ]),
      el('div', { class: 'overlay-actions' }, [
        hasNext
          ? button('Continue', () => this.cb.onNext?.(), { variant: 'primary' })
          : button('Return to Menu', () => this.cb.onMenu?.(), { variant: 'primary' }),
        button('Replay Level', () => this.cb.onRestart?.()),
        hasNext ? button('Return to Menu', () => this.cb.onMenu?.(), { variant: 'ghost' }) : null,
      ]),
    ]);
    this._show('victory', card);
  }

  showDefeat(level) {
    const copy = DEFEAT_COPY[level.defeatReason] ?? DEFEAT_COPY[DefeatReason.DETECTED];
    const s = level.summary;
    const card = el('div', { class: 'cs-panel overlay-card v-lose' }, [
      el('h2', { text: copy.title }),
      el('div', {
        class: 'oc-sub',
        text: s.detectedBy ? `${s.detectedBy}: ${copy.sub}` : copy.sub,
      }),
      el('div', { class: 'oc-body', text: copy.body }),
      el('div', { class: 'overlay-stats' }, [
        statItem('Survived', formatTime(s.time)),
        statItem('Main objectives', `${s.locks.active} / ${s.locks.total}`),
        statItem('Loud actions', String(s.loudActions)),
      ]),
      el('div', { class: 'overlay-actions' }, [
        button('Restart Level', () => this.cb.onRestart?.(), { variant: 'primary' }),
        button('Return to Menu', () => this.cb.onMenu?.(), { variant: 'ghost' }),
      ]),
    ]);
    this._show('defeat', card);
  }

  /**
   * Confirm a restart that would throw away real progress. Called only
   * when at least one lock is open — an untouched level restarts at once.
   */
  showRestartConfirm(level, onConfirm, onCancel) {
    const s = level.lockSummary;
    const card = el('div', { class: 'cs-panel overlay-card' }, [
      el('h2', { text: 'Restart this shelf?' }),
      el('div', {
        class: 'oc-sub',
        text: `${s.allActive} ${s.allActive === 1 ? 'lock is' : 'locks are'} already open. Restarting resets every component, lock, sentry and tide timer.`,
      }),
      el('div', { class: 'overlay-actions' }, [
        button('Restart', () => onConfirm(), { variant: 'danger' }),
        button('Keep playing', () => onCancel(), { variant: 'primary' }),
      ]),
    ]);
    this._show('confirm-restart', card);
  }

  showHelp(onClose) {
    const card = el('div', { class: 'cs-panel overlay-card' }, [
      el('h2', { text: 'Controls' }),
      el('div', { class: 'oc-sub', text: 'Every action has a mouse alternative.' }),
      controlsTable(),
      el('div', { class: 'overlay-actions' }, [
        button('Close', () => onClose(), { variant: 'primary' }),
      ]),
    ]);
    this._show('help', card);
  }
}

function statItem(label, value, note = null) {
  return el('div', { class: 'os-item' }, [
    el('div', { class: 'os-label', text: label }),
    el('div', { class: 'os-value', text: value }),
    note ? el('div', { class: 'os-note', text: note }) : null,
  ]);
}

export const CONTROLS = [
  ['Select / inspect', 'Click a component · Tab or ↑ ↓ to cycle · 1–9 by index'],
  ['Rotate', 'Mouse wheel · ← → (hold Shift for a coarse, louder turn)'],
  ['Move', 'Drag a movable component inside its mount'],
  ['Retune a filter', 'Q / E'],
  ['Intake surge', 'F — re-seats every beam, and is heard a long way off'],
  ['Undo', 'Z · Ctrl/Cmd+Z · the ↶ button'],
  ['Redo', 'X · Ctrl/Cmd+Shift+Z · the ↷ button'],
  ['Ask for a hint', 'G · the Hint button (press again for more detail)'],
  ['Tutorial: next step', 'N · the Next button on the card'],
  ['Confirm / inspect', 'Space or Enter'],
  ['Cancel selection', 'Escape'],
  ['Pause', 'P'],
  ['Restart level', 'R'],
  ['Mute audio', 'M'],
  ['Controls', 'H'],
];

export function controlsTable() {
  const rows = CONTROLS.map(([a, b]) =>
    el('tr', {}, [el('td', { text: a }), el('td', { text: b })]),
  );
  return el('table', { class: 'key-table' }, [el('tbody', {}, rows)]);
}
