/**
 * Tutorial — the interactive onboarding card.
 *
 * Renders whichever step TutorialEngine considers current and offers the
 * two controls every step must have: Next (where the step waits on an
 * acknowledgement) and Skip, which abandons the sequence outright. The
 * card never traps the player — Skip is present on every step.
 *
 * Contextual highlighting lives on the canvas, not here: the things being
 * pointed at are canvas objects, so Renderer draws the ring and pointer.
 */

import { el, announce } from './dom.js';

export class Tutorial {
  constructor(root, callbacks = {}) {
    this.root = root;
    this.cb = callbacks;
    this.node = null;
    this._shownId = null;
    this._dotCount = 0;
  }

  mount(total = 0) {
    this.destroy();

    const counter = el('div', { class: 'tb-counter', text: '' });
    const title = el('div', { class: 'tb-title', text: '' });
    const text = el('div', { class: 'tb-text', text: '' });
    const hint = el('div', { class: 'tb-hint', text: '' });

    const dots = el('div', { class: 'tb-dots', 'aria-hidden': 'true' });
    for (let i = 0; i < total; i++) dots.appendChild(el('i', {}));
    this._dotCount = total;

    const next = el('button', {
      class: 'cs-btn tb-next',
      type: 'button',
      text: 'Next',
      onClick: () => this.cb.onNext?.(),
    });
    const skip = el('button', {
      class: 'cs-btn is-ghost tb-skip',
      type: 'button',
      text: 'Skip tutorial',
      onClick: () => this.cb.onSkip?.(),
    });

    this.node = el(
      'div',
      { class: 'cs-panel tutorial-box', role: 'region', 'aria-label': 'Tutorial' },
      [
        el('div', { class: 'tb-head' }, [
          el('div', { class: 'tb-icon', text: '◈' }),
          counter,
          dots,
        ]),
        el('div', { class: 'tb-body' }, [title, text, hint]),
        el('div', { class: 'tb-actions' }, [skip, next]),
      ],
    );

    this.counterNode = counter;
    this.titleNode = title;
    this.textNode = text;
    this.hintNode = hint;
    this.dotsNode = dots;
    this.nextButton = next;

    this.node.style.display = 'none';
    this.root.appendChild(this.node);
  }

  destroy() {
    if (this.node && this.node.parentNode) this.node.parentNode.removeChild(this.node);
    this.node = null;
    this._shownId = null;
  }

  update(level) {
    if (!this.node) return;
    const step = level.tutorialStep;

    if (!step) {
      if (this.node.style.display !== 'none') this.node.style.display = 'none';
      this._shownId = null;
      return;
    }
    if (this.node.style.display !== 'block') this.node.style.display = 'block';
    if (this._shownId === step.id) return;

    this._shownId = step.id;
    const pos = level.tutorialPosition;
    const total = level.tutorialTotal;

    this.counterNode.textContent = `Step ${pos} of ${total}`;
    this.titleNode.textContent = step.title;
    this.textNode.textContent = step.text;

    // A waiting step shows what to do; an acknowledge step shows its button.
    const waits = step.advance.on !== 'acknowledge';
    this.hintNode.textContent = step.hint ?? '';
    this.hintNode.style.display = step.hint ? 'block' : 'none';
    this.nextButton.textContent = step.cta ?? 'Next';
    this.nextButton.style.display = waits ? 'none' : '';
    this.node.classList.toggle('is-waiting', waits);

    for (let i = 0; i < this.dotsNode.children.length; i++) {
      const dot = this.dotsNode.children[i];
      dot.className = i < pos - 1 ? 'is-done' : i === pos - 1 ? 'is-now' : '';
    }

    announce(`Tutorial step ${pos} of ${total}. ${step.title}. ${step.text}`);
  }
}
