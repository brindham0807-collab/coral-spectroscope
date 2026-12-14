/**
 * Tutorial — the contextual guidance card.
 *
 * Beats live in level data, not here; this only renders whichever beat
 * LevelState currently considers active, and offers a dismiss control so a
 * player who already understands is never held up.
 */

import { el, announce } from './dom.js';

export class Tutorial {
  constructor(root, callbacks = {}) {
    this.root = root;
    this.cb = callbacks;
    this.node = null;
    this._shownTitle = null;
  }

  mount() {
    this.destroy();
    const icon = el('div', { class: 'tb-icon', text: '◈' });
    const title = el('div', { class: 'tb-title', text: '' });
    const text = el('div', { class: 'tb-text', text: '' });
    const dismiss = el('button', {
      class: 'tb-dismiss',
      type: 'button',
      text: '✕',
      'aria-label': 'Dismiss this hint',
      title: 'Dismiss',
      onClick: () => this.cb.onDismiss?.(),
    });

    this.node = el('div', { class: 'cs-panel tutorial-box', role: 'note' }, [
      icon,
      el('div', { class: 'tb-body' }, [title, text]),
      dismiss,
    ]);
    this.titleNode = title;
    this.textNode = text;
    this.node.style.display = 'none';
    this.root.appendChild(this.node);
  }

  destroy() {
    if (this.node && this.node.parentNode) this.node.parentNode.removeChild(this.node);
    this.node = null;
    this._shownTitle = null;
  }

  update(level) {
    if (!this.node) return;
    const beat = level.currentTutorial;
    if (!beat) {
      if (this.node.style.display !== 'none') this.node.style.display = 'none';
      this._shownTitle = null;
      return;
    }
    if (this.node.style.display !== 'flex') this.node.style.display = 'flex';
    if (this._shownTitle !== beat.title) {
      this._shownTitle = beat.title;
      this.titleNode.textContent = beat.title;
      this.textNode.textContent = beat.text;
      announce(`${beat.title}. ${beat.text}`);
    }
  }
}
