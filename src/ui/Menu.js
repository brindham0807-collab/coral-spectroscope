/**
 * Menu — title screen, level select, player guide, instructions, audio
 * settings and credits.
 *
 * The animated underwater backdrop is drawn on the game canvas by the
 * renderer; this layer is the DOM on top of it. Each screen is rebuilt on
 * entry and discarded on exit, so listeners never stack up.
 */

import { el, clear, button, formatTime } from './dom.js';
import { LEVELS } from '../levels/index.js';
import { controlsTable } from './Overlays.js';
import { BANDS } from '../optics/Spectrum.js';
import { guideUrl, GUIDE_FILE } from './guideLink.js';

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
    // The small-window advisory is about playing the puzzle, which needs
    // width. The menus — the player guide especially — are ordinary reading
    // and work at any size, so the advisory stands down while they are up.
    document.body.classList.add('is-menu');
    this.show(screen);
  }

  destroy() {
    if (this.node && this.node.parentNode) this.node.parentNode.removeChild(this.node);
    this.node = null;
    // mount() calls destroy() first and re-adds this immediately, so the
    // flag only actually clears when the menu is left for the stage.
    document.body.classList.remove('is-menu');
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
      guide: () => this._guide(),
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
    return this._btn(
      'Back',
      () => {
        this.cb.audio?.uiBack();
        this.show(to);
      },
      { variant: 'ghost' },
    );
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
        this._btn(
          resume ? `Continue — Level ${next + 1}` : 'Begin Dispersion',
          () => {
            this.cb.audio?.uiClick();
            this.cb.onPlay?.(resume ? next : 0);
          },
          { variant: 'primary' },
        ),
        this._btn('Level Select', () => {
          this.cb.audio?.uiClick();
          this.show('levels');
        }),
        this._btn('How to Play', () => {
          this.cb.audio?.uiClick();
          this.show('guide');
        }),
        this._btn('Instructions', () => {
          this.cb.audio?.uiClick();
          this.show('instructions');
        }),
        this._btn('Audio', () => {
          this.cb.audio?.uiClick();
          this.show('audio');
        }),
        this._btn(
          'Credits',
          () => {
            this.cb.audio?.uiClick();
            this.show('credits');
          },
          { variant: 'ghost' },
        ),
      ]),
    ];
  }

  _levels() {
    const tiles = LEVELS.map((lv, i) => {
      const unlocked = i < this.progress.unlocked;
      const done = this.progress.completed.includes(lv.id);
      const best = this.progress.bestTimes?.[lv.id] ?? null;
      const tile = el(
        'button',
        {
          class: `cs-panel level-tile${unlocked ? '' : ' is-locked'}`,
          type: 'button',
          disabled: !unlocked,
          'aria-label': unlocked
            ? `Play level ${lv.number}: ${lv.name}` +
              (done ? ' — restored' : '') +
              (best != null ? `, best time ${formatTime(best)}` : '')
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
          done
            ? el('div', { class: 'lt-done' }, [
                el('span', { text: '✓ Restored' }),
                best != null
                  ? el('span', {
                      class: 'lt-best',
                      text: `Best ${formatTime(best)}`,
                      title: `Your fastest restoration of this shelf: ${formatTime(best)}`,
                    })
                  : null,
              ])
            : null,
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

  /* ------------------------------------------------------------------ */

  /**
   * The player guide: everything a new player needs, on one page, with the
   * full illustrated PDF a click away. Sections are collapsible so the page
   * opens as a readable summary rather than a wall of text.
   */
  _guide() {
    const url = guideUrl();

    const section = (title, open, children) =>
      el('details', { class: 'guide-section', open: open === true }, [
        el('summary', { text: title }),
        el('div', { class: 'guide-body' }, children),
      ]);

    const defs = (rows) =>
      el(
        'dl',
        { class: 'guide-defs' },
        rows.flatMap(([term, desc]) => [el('dt', { text: term }), el('dd', { text: desc })]),
      );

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
      el('div', { class: 'cs-panel menu-card guide-card' }, [
        el('h2', { text: 'How to Play' }),
        el('p', {
          class: 'guide-lede',
          text: 'You operate an atoll-current spectroscope. White light enters from the intake carrying all seven wavelength bands at once; your job is to separate them and deliver the right combination to each elemental lock. Open every required lock and the reef shelf is restored.',
        }),

        el('div', { class: 'guide-download' }, [
          el('div', { class: 'gd-text' }, [
            el('strong', { text: 'The Complete Player Guide' }),
            el('span', {
              text: '26 pages — both walkthroughs, every instrument, sentry and tide reference.',
            }),
          ]),
          el('div', { class: 'gd-actions' }, [
            el('a', {
              class: 'cs-btn cs-btn--primary',
              href: url,
              target: '_blank',
              rel: 'noopener',
              text: 'Read online',
              onPointerenter: this._hover,
              onClick: () => this.cb.audio?.uiClick(),
            }),
            el('a', {
              class: 'cs-btn',
              href: url,
              download: GUIDE_FILE,
              text: 'Download PDF',
              onPointerenter: this._hover,
              onClick: () => this.cb.audio?.uiClick(),
            }),
          ]),
        ]),

        section('The seven bands', true, [
          el('p', {
            text: 'Light is made of exactly seven bands. White light is all seven together. A lock does not care about brightness — only about which bands arrive at once.',
          }),
          bandRow,
        ]),

        section('The instruments', true, [
          defs([
            [
              'Prism',
              'Re-emits the whole spectrum as a 34° fan along its facing. Green leaves straight ahead, violet trails counter-clockwise, red clockwise. Rotating it aims the entire rainbow.',
            ],
            [
              'Lens',
              'Collects every band entering its aperture and sends them out along the lens axis, spectrum intact. Its position decides what it catches; its rotation decides where that goes.',
            ],
            [
              'Mirror',
              'Reflects off its bright face at an equal angle. Light hitting the dark back face is absorbed — if a beam vanishes at a mirror, turn it around.',
            ],
            [
              'Filter',
              'Passes only the bands it is tuned to and absorbs the rest. Retune with Q and E. A filter can only subtract.',
            ],
            [
              'Splitter',
              'Passes one beam straight through and reflects a second copy, each at about half intensity.',
            ],
          ]),
        ]),

        section('Reading a lock', false, [
          el('p', {
            text: 'Every lock shows the signature it needs, what it is receiving now, and a sentence saying exactly why it is not open. Work backwards from that sentence.',
          }),
          defs([
            ['Dormant', 'Nothing is arriving at all. Trace the route back from the lock.'],
            ['Partial', 'Light is arriving but the signature is incomplete.'],
            ['Rejected', 'A band is arriving that this element refuses.'],
            ['Charging', 'The signature is correct. Hold still while it fills.'],
            ['Open', 'Latched. It will not close again, whatever happens afterwards.'],
          ]),
        ]),

        section('Controls', false, [controlsTable()]),

        section('Shelf 01 — The First Dispersion', false, [
          el('p', {
            text: 'A teaching shelf: no hazards, no time limit, two locks. The Verdant Lock absorbs green; the Azure Lock needs blue and cyan together.',
          }),
          el('ol', { class: 'guide-steps' }, [
            el('li', {
              text: 'Turn the Primary Dispersion Prism from 35° to 0° — seven taps of the left arrow. Green now runs level into the Verdant Lock.',
            }),
            el('li', {
              text: 'Turn the Collimating Lens from 320° to 270° — ten taps. It is already collecting blue and cyan; now it fires them up at the mirror.',
            }),
            el('li', {
              text: 'Turn the Nacre Mirror from 70° to 45° — five taps. The beam folds through a right angle toward the filter.',
            }),
            el('li', {
              text: 'Retune the Calcite Absorption Filter from Green to Blue + Cyan — four presses of E. The Azure Lock charges and opens.',
            }),
          ]),
        ]),

        section('Shelf 02 — The Silent Current', false, [
          el('p', {
            text: 'Two intakes, two grating prisms, five collection nodes, five locks. Four are required; the Tidal Lock is a bonus. Square up both gratings to 0° first — every node downstream depends on where the fan points.',
          }),
          el('ol', { class: 'guide-steps' }, [
            el('li', { text: 'Upper Grating Prism: 25° → 0° (left × 5).' }),
            el('li', {
              text: 'Node A — Short-band: 40° → 350° (left × 10). Feeds the Violet Lock.',
            }),
            el('li', {
              text: 'Node B — Mid-band: 325° → 10° (right × 9). Feeds the bonus Tidal Lock.',
            }),
            el('li', { text: 'Node C — Warm-band: 30° → 355° (left × 7). Feeds the Solar Lock.' }),
            el('li', { text: 'Lower Grating Prism: 340° → 0° (right × 4).' }),
            el('li', { text: 'Node D — Cold-pair: 35° → 355° (left × 8). Feeds the Azure Lock.' }),
            el('li', {
              text: 'Node E — Long-band: 60° → 10° (left × 10). Feeds the Ember approach.',
            }),
            el('li', { text: 'Ember Approach Filter: Cold half → Orange + Red (Q × 1).' }),
          ]),
          el('p', {
            text: 'If the Upper Gate seals the Violet route before you get there, you can simply wait for it to recede — or aim Node A to 0° and turn the Bypass Nacre Mirror to 225° to run underneath it.',
          }),
        ]),

        section('The sentries', false, [
          el('p', {
            text: 'Two sentries patrol the central walkway on the second shelf. They react to sound only — never to light, and never to how many locks you have opened.',
          }),
          defs([
            ['Silent', 'Selecting, hovering, inspecting and reading panels. Always free.'],
            ['95 units', 'A fine turn, a drag, undo or redo.'],
            ['224 units', 'A coarse turn, held with Shift.'],
            ['335 units', 'An intake surge (F) — the loudest thing you can do.'],
          ]),
          el('p', {
            class: 'guide-key',
            text: 'Every instrument on that shelf sits more than 95 units from the patrol routes. So a fine adjustment cannot be heard anywhere in the level: never hold Shift, never press F, and you cannot be caught.',
          }),
          el('p', {
            text: 'Awareness decays on its own. If a sentry turns suspicious, simply stop acting for a few seconds and it will settle and return to its route.',
          }),
        ]),

        section('The tide barriers', false, [
          el('p', {
            text: 'Three calcifying gates seal optical corridors on a fixed, repeating cycle: open, warning, closing, blocked, receding. Nothing about them is random, and each gives at least 2.7 seconds of amber warning before light actually stops.',
          }),
          defs([
            [
              'Upper Gate',
              'Guards the Violet route. 19.3-second cycle, dark for 8.2 of them, first seals about 7 seconds in.',
            ],
            ['Lower Gate', 'Guards the Azure route. 18.9-second cycle, dark for 6.5.'],
            [
              'Ember Channel',
              'Guards the Ember route. 19.1-second cycle, dark for 6.0, and already sealed when you arrive.',
            ],
          ]),
          el('p', {
            text: 'A lock that has already latched open can never be closed by a gate — so bank what you can reach, and spend a sealed corridor on another lock.',
          }),
        ]),

        section('Tips', false, [
          el('ul', {}, [
            el('li', {
              text: 'Selecting and inspecting cost nothing and make no sound. Look freely.',
            }),
            el('li', {
              text: 'Fix the grating prisms first; nothing downstream can be aimed until they are square.',
            }),
            el('li', {
              text: 'Use undo (Z) rather than counting presses backwards. It restores the previous position exactly.',
            }),
            el('li', {
              text: 'Think in pairs — nearly every lock wants two neighbouring bands, and nearly every node is placed to catch exactly one pair.',
            }),
            el('li', {
              text: 'Hints escalate only as far as you ask: the first names the lock, the second explains the optics, the third gives the exact adjustment.',
            }),
            el('li', { text: 'Open locks stay open. Bank the easy ones early.' }),
          ]),
        ]),

        section('Troubleshooting', false, [
          defs([
            [
              'No light reaches the lock',
              'Follow the beam back from the lock. The first place it stops is the problem.',
            ],
            [
              'The wrong colours arrive',
              'Check the grating prism is at 0° before blaming the node.',
            ],
            [
              'A beam vanishes at a mirror',
              'It is hitting the dark back face. Rotate the mirror 180°.',
            ],
            ['The instrument will not rotate', 'Filters never rotate — they tune with Q and E.'],
            [
              'I cannot move it',
              'Most instruments are fixed by the reef. Only ones showing a movement area can be dragged.',
            ],
            [
              'Keys do nothing',
              'Click once on the stage to give it focus, and check the game is not paused.',
            ],
            [
              'No sound',
              'Browsers block audio until you interact. Click or press a key, and check M has not muted it.',
            ],
            ['Completely stuck', 'Press G for a hint. Three presses gives you the exact answer.'],
          ]),
        ]),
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
          el('li', {
            text: 'HTML5 Canvas 2D — every sprite, beam and coral drawn procedurally in code.',
          }),
          el('li', {
            text: 'Web Audio API — the entire soundscape is synthesised at runtime; no audio files.',
          }),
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
