/**
 * Menu — title screen, level select, instructions, audio settings, credits.
 *
 * The animated underwater backdrop is drawn on the game canvas by the
 * renderer; this layer is the DOM on top of it. Each screen is rebuilt on
 * entry and discarded on exit, so listeners never stack up.
 */

import { el, clear, button } from './dom.js';
import { LEVELS } from '../levels/index.js';
import { controlsTable } from './Overlays.js';
import { BANDS } from '../optics/Spectrum.js';

export class Menu {
  /**
   * @param {HTMLElement} root
   * @param {object} callbacks { onPlay(index), onBack(), audio }
   */
  constructor(root, callbacks = {}) {
    this.root = root;
    this.cb = callbacks;
    this.node = null;
    this.screen = 'title';
    this.progress = callbacks.progress ?? { unlocked: 1, completed: [] };
  }

  mount(screen = 'title') {
    this.destroy();
    this.node = el('div', { class: 'menu-screen' });
    this.root.appendChild(this.node);
    this.show(screen);
  }

  destroy() {
    if (this.node && this.node.parentNode) this.node.parentNode.removeChild(this.node);
    this.node = null;
  }

  setProgress(progress) {
    this.progress = progress;
    if (this.node && this.screen === 'levels') this.show('levels');
  }

  show(screen) {
    if (!this.node) return;
    this.screen = screen;
    clear(this.node);
    const builder = {
      title: () => this._title(),
      levels: () => this._levels(),
      instructions: () => this._instructions(),
      audio: () => this._audio(),
      credits: () => this._credits(),
    }[screen];
    for (const part of builder()) this.node.appendChild(part);

    // Move the card's content into an inner scroller. A translucent,
    // backdrop-filtered panel that is itself a scroll container is
    // composited as an opaque surface in Chromium.
    const card = this.node.querySelector('.menu-card');
    if (card) {
      const scroll = el('div', { class: 'menu-scroll' });
      while (card.firstChild) scroll.appendChild(card.firstChild);
      card.appendChild(scroll);
    }

    const first = this.node.querySelector('.cs-btn, .level-tile');
    if (first) first.focus({ preventScroll: true });
  }

  _hover = () => this.cb.audio?.uiHover();

  _btn(label, onClick, opts = {}) {
    return button(label, onClick, { ...opts, onHover: this._hover });
  }

  _back(to = 'title') {
    return this._btn('Back', () => {
      this.cb.audio?.uiBack();
      this.show(to);
    }, { variant: 'ghost' });
  }

  /* ------------------------------------------------------------------ */

  _title() {
    const next = Math.min(this.progress.unlocked - 1, LEVELS.length - 1);
    const resume = this.progress.completed.length > 0 && next > 0;
    return [
      el('div', { class: 'menu-title' }, [
        el('div', { class: 't-main', text: 'Coral Spectroscope' }),
        el('div', {
          class: 't-sub',
          text: 'An atoll-current optical instrument · Two reef shelves',
        }),
      ]),
      el('div', { class: 'menu-actions' }, [
        this._btn(resume ? `Continue — Level ${next + 1}` : 'Begin Dispersion', () => {
          this.cb.audio?.uiClick();
          this.cb.onPlay?.(resume ? next : 0);
        }, { variant: 'primary' }),
        this._btn('Level Select', () => {
          this.cb.audio?.uiClick();
          this.show('levels');
        }),
        this._btn('Instructions', () => {
          this.cb.audio?.uiClick();
          this.show('instructions');
        }),
        this._btn('Audio', () => {
          this.cb.audio?.uiClick();
          this.show('audio');
        }),
        this._btn('Credits', () => {
          this.cb.audio?.uiClick();
          this.show('credits');
        }, { variant: 'ghost' }),
      ]),
    ];
  }

  _levels() {
    const tiles = LEVELS.map((lv, i) => {
      const unlocked = i < this.progress.unlocked;
      const done = this.progress.completed.includes(lv.id);
      const tile = el(
        'button',
        {
          class: `cs-panel level-tile${unlocked ? '' : ' is-locked'}`,
          type: 'button',
          disabled: !unlocked,
          'aria-label': unlocked
            ? `Play level ${lv.number}: ${lv.name}`
            : `Level ${lv.number} locked — complete the previous shelf first`,
          onClick: () => {
            if (!unlocked) return;
            this.cb.audio?.uiClick();
            this.cb.onPlay?.(i);
          },
          onPointerenter: this._hover,
        },
        [
          el('div', { class: 'lt-no', text: `Shelf ${String(lv.number).padStart(2, '0')}` }),
          el('div', { class: 'lt-name', text: lv.name }),
          el('div', { class: 'lt-desc', text: lv.blurb }),
          done ? el('div', { class: 'lt-done', text: '✓ Restored' }) : null,
          unlocked ? null : el('div', { class: 'lt-lock', text: '🔒 Complete Shelf 01 to unlock' }),
        ],
      );
      return tile;
    });

    return [
      el('div', { class: 'cs-panel menu-card' }, [
        el('h2', { text: 'Reef Shelves' }),
        el('div', { class: 'level-grid' }, tiles),
      ]),
      el('div', { class: 'menu-actions' }, [this._back()]),
    ];
  }

  _instructions() {
    const bandRow = el(
      'div',
      { class: 'band-row' },
      BANDS.map((b) =>
        el('span', {
          class: 'band-chip',
          text: b.short,
          title: `${b.label} · ${b.nm} nm`,
          style: { background: b.css, color: 'rgba(2,8,14,0.85)' },
        }),
      ),
    );

    return [
      el('div', { class: 'cs-panel menu-card' }, [
        el('h2', { text: 'Operating the Spectroscope' }),
        el('p', {
          text: 'The atoll intake carries white light — all seven bands at once. Your task is to separate those bands and deliver the right combination to each elemental lock.',
        }),
        bandRow,
        el('h3', { text: 'The instruments' }),
        el('ul', {}, [
          el('li', {
            text: 'Prism — re-emits the full spectrum as a 34° fan along its facing. Green leaves straight ahead; violet trails counter-clockwise, red clockwise.',
          }),
          el('li', {
            text: 'Lens — collimates. Everything entering the aperture leaves along the lens axis, spectrum intact. Use it to gather a pair of neighbouring bands and aim them.',
          }),
          el('li', {
            text: 'Mirror — reflects off its bright face at an equal angle. Light striking the dark back face is absorbed.',
          }),
          el('li', { text: 'Filter — passes only the bands it is tuned to. Retune with Q / E.' }),
          el('li', { text: 'Splitter — sends one beam straight on and reflects a second copy.' }),
        ]),
        el('h3', { text: 'Absorption locks' }),
        el('p', {
          text: 'Each lock lists the bands it needs. The ring around it shows seven wavelength cells: a bright ring marks a required band, a filled cell one it is currently absorbing, and a hollow amber pip a band still missing. The lock charges only while its full signature is present, then latches open.',
        }),
        el('h3', { text: 'The living reef' }),
        el('p', {
          text: 'On the deeper shelf, sound-sensitive sentries patrol the central walkway. Fine adjustments barely carry; coarse turns (Shift) and intake surges are heard across the shelf. Calcifying tide barriers seal optical channels on a fixed, readable cycle — watch the countdown, and have a second route ready.',
        }),
        el('h3', { text: 'Controls' }),
        controlsTable(),
      ]),
      el('div', { class: 'menu-actions' }, [this._back()]),
    ];
  }

  _audio() {
    const audio = this.cb.audio;
    const rows = [];

    const muteSwitch = el('div', {
      class: 'switch',
      role: 'switch',
      tabindex: '0',
      'aria-checked': audio?.muted ? 'true' : 'false',
      'aria-label': 'Mute all audio',
    });
    const toggleMute = () => {
      const next = !(muteSwitch.getAttribute('aria-checked') === 'true');
      muteSwitch.setAttribute('aria-checked', next ? 'true' : 'false');
      this.cb.onMuteChange?.(next);
      if (!next) audio?.uiClick();
    };
    muteSwitch.addEventListener('click', toggleMute);
    muteSwitch.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        toggleMute();
      }
    });
    rows.push(el('div', { class: 'setting-row' }, [el('label', { text: 'Mute' }), muteSwitch]));

    const slider = (label, initial, onInput) => {
      const val = el('span', { class: 'val', text: `${Math.round(initial * 100)}%` });
      const input = el('input', {
        type: 'range',
        min: '0',
        max: '100',
        step: '1',
        value: String(Math.round(initial * 100)),
        'aria-label': label,
      });
      input.addEventListener('input', () => {
        const v = Number(input.value) / 100;
        val.textContent = `${input.value}%`;
        onInput(v);
      });
      return el('div', { class: 'setting-row' }, [el('label', { text: label }), input, val]);
    };

    rows.push(slider('Master', audio?.masterVolume ?? 0.7, (v) => this.cb.onVolume?.('master', v)));
    rows.push(
      slider('Ambience', audio?.musicVolume ?? 0.55, (v) => this.cb.onVolume?.('music', v)),
    );
    rows.push(slider('Effects', audio?.sfxVolume ?? 0.85, (v) => this.cb.onVolume?.('sfx', v)));

    const reduce = el('div', {
      class: 'switch',
      role: 'switch',
      tabindex: '0',
      'aria-checked': this.cb.reduceMotion?.() ? 'true' : 'false',
      'aria-label': 'Reduced motion',
    });
    const toggleReduce = () => {
      const next = !(reduce.getAttribute('aria-checked') === 'true');
      reduce.setAttribute('aria-checked', next ? 'true' : 'false');
      this.cb.onReduceMotion?.(next);
    };
    reduce.addEventListener('click', toggleReduce);
    reduce.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        toggleReduce();
      }
    });
    rows.push(
      el('div', { class: 'setting-row' }, [el('label', { text: 'Reduced motion' }), reduce]),
    );

    return [
      el('div', { class: 'cs-panel menu-card' }, [
        el('h2', { text: 'Audio & Accessibility' }),
        el('p', {
          text: 'Sound carries information here: every adjustment you make is audible, and how loud it is tells you how far it travelled. Audio starts on your first interaction, as browsers require.',
        }),
        ...rows,
        el('p', {
          text: 'Reduced motion calms particles, parallax and camera shake. It follows your system preference by default.',
        }),
      ]),
      el('div', { class: 'menu-actions' }, [this._back()]),
    ];
  }

  _credits() {
    return [
      el('div', { class: 'cs-panel menu-card' }, [
        el('h2', { text: 'Credits' }),
        el('p', { text: 'Coral Spectroscope — a bioluminescent optics puzzle.' }),
        el('h3', { text: 'Built with' }),
        el('ul', {}, [
          el('li', { text: 'HTML5 Canvas 2D — every sprite, beam and coral drawn procedurally in code.' }),
          el('li', { text: 'Web Audio API — the entire soundscape is synthesised at runtime; no audio files.' }),
          el('li', { text: 'Vite + Vitest — build tooling and the optical regression suite.' }),
          el('li', { text: 'No game engine, no art assets, no runtime dependencies.' }),
        ]),
        el('h3', { text: 'Design notes' }),
        el('p', {
          text: 'The spectrum is modelled as a seven-bit mask, so every dispersion, filter and lock comparison is an exact integer operation — the beam you see is the beam the simulation traced.',
        }),
      ]),
      el('div', { class: 'menu-actions' }, [this._back()]),
    ];
  }
}
