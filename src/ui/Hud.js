/**
 * Hud — the in-game interface.
 *
 * Built once per level, then refreshed field-by-field each frame. The
 * layout deliberately hugs the screen edges: the optical corridors in
 * both levels run through the middle of the stage, so nothing here
 * covers a beam path.
 *
 * Everything critical is stated in words as well as colour — lock states
 * carry text labels, bands carry two-letter codes, sentry awareness is
 * named, and the tide shows a countdown in seconds.
 */

import { el, clear, button, formatTime, announce } from './dom.js';
import { BANDS, describeMask, maskToIds } from '../optics/Spectrum.js';
import { LockState } from '../optics/LockValidator.js';
import { SENTRY_STATE_LABEL } from '../world/Sentry.js';
import { TIDE_STATE_LABEL, timeToNextPhase, timeUntilClear } from '../world/TideSystem.js';
import { componentReadout } from '../render/ComponentArt.js';
import { noiseTierName } from '../world/NoiseSystem.js';
import { FILTER_PRESETS } from '../optics/Components.js';

const MAX_TOASTS = 4;

export class Hud {
  /** @param {HTMLElement} root */
  constructor(root, callbacks = {}) {
    this.root = root;
    this.cb = callbacks;
    this.node = null;
    this.lockRows = new Map();
    this.toasts = [];
    this._lastObjective = '';
    this._lastAnnounce = '';
  }

  /** Build the DOM for a level. Safe to call repeatedly. */
  mount(level) {
    this.destroy();
    this.lockRows.clear();

    const objective = el('div', { class: 'cs-panel hud-objective' }, [
      el('div', { class: 'ho-level', text: `Level ${level.data.number} · ${level.data.name}` }),
      el('div', { class: 'ho-text', text: level.objective }),
    ]);
    this.objectiveText = objective.querySelector('.ho-text');

    const buttons = el('div', { class: 'hud-buttons' }, [
      button('⏸', () => this.cb.onPause?.(), {
        class: 'hud-btn',
        variant: 'ghost',
        ariaLabel: 'Pause (P)',
        title: 'Pause — P',
      }),
      button('↻', () => this.cb.onRestart?.(), {
        class: 'hud-btn',
        variant: 'ghost',
        ariaLabel: 'Restart level (R)',
        title: 'Restart — R',
      }),
      button('♪', () => this.cb.onMute?.(), {
        class: 'hud-btn',
        variant: 'ghost',
        ariaLabel: 'Toggle sound (M)',
        title: 'Mute — M',
      }),
      button('?', () => this.cb.onHelp?.(), {
        class: 'hud-btn',
        variant: 'ghost',
        ariaLabel: 'Controls (H)',
        title: 'Controls — H',
      }),
    ]);
    this.muteButton = buttons.children[2];

    // Undo / redo / hint sit together: all three are "help me" controls.
    const undoBtn = button('↶', () => this.cb.onUndo?.(), {
      class: 'hud-btn',
      variant: 'ghost',
      ariaLabel: 'Undo last adjustment (Z)',
      title: 'Undo — Z',
    });
    const redoBtn = button('↷', () => this.cb.onRedo?.(), {
      class: 'hud-btn',
      variant: 'ghost',
      ariaLabel: 'Redo adjustment (X)',
      title: 'Redo — X',
    });
    const hintBtn = button('Hint', () => this.cb.onHint?.(), {
      class: 'hud-btn is-wide',
      variant: 'ghost',
      ariaLabel: 'Ask for a hint (G)',
      title: 'Hint — G',
    });
    const assist = el('div', { class: 'hud-assist' }, [undoBtn, redoBtn, hintBtn]);
    this.undoButton = undoBtn;
    this.redoButton = redoBtn;
    this.hintButton = hintBtn;

    const top = el('div', { class: 'hud-top' }, [objective, buttons]);

    // --- lock roster ------------------------------------------------
    // The rows scroll inside the panel, not the panel itself — a
    // backdrop-filtered scroll container is composited opaque in Chromium.
    const railScroll = el('div', { class: 'rail-scroll' });
    for (const lock of level.locks) railScroll.appendChild(this._buildLockRow(lock));
    const rail = el('div', { class: 'cs-panel lock-rail', role: 'status' }, [
      el('div', { class: 'rail-title', text: 'Absorption Locks' }),
      railScroll,
    ]);

    // --- inspector ---------------------------------------------------
    const inspector = el('div', { class: 'cs-panel inspector' }, [
      el('div', { class: 'in-kind', text: '—' }),
      el('div', { class: 'in-name', text: 'Nothing selected' }),
      el('div', { class: 'in-desc', text: 'Click a component to inspect it.' }),
      el('div', { class: 'in-stats' }),
      el('div', { class: 'in-hint', text: '' }),
    ]);
    this.inspector = {
      node: inspector,
      kind: inspector.children[0],
      name: inspector.children[1],
      desc: inspector.children[2],
      stats: inspector.children[3],
      hint: inspector.children[4],
    };

    // --- status strip -------------------------------------------------
    const strip = el('div', { class: 'status-strip' });
    this.statusCards = {};
    if (level.sentries.length > 0) {
      strip.appendChild(this._buildStatusCard('awareness', 'Walkway'));
      strip.appendChild(this._buildStatusCard('noise', 'Disturbance'));
    }
    if (level.barriers.some((b) => !b.dormant)) {
      strip.appendChild(this._buildStatusCard('tide', 'Tide Cycle'));
    }
    strip.appendChild(this._buildStatusCard('progress', 'Restoration'));

    // --- hint panel ---------------------------------------------------
    const hintPanel = el('div', { class: 'cs-panel hint-panel', role: 'status' }, [
      el('div', { class: 'hp-head' }, [
        el('span', { class: 'hp-tier', text: 'Hint' }),
        button('✕', () => this.cb.onHintClose?.(), {
          class: 'hp-close',
          variant: 'ghost',
          ariaLabel: 'Dismiss hint',
          title: 'Dismiss',
        }),
      ]),
      el('div', { class: 'hp-title', text: '' }),
      el('div', { class: 'hp-text', text: '' }),
      el('div', { class: 'hp-more', text: '' }),
    ]);
    hintPanel.style.display = 'none';
    this.hintPanel = {
      node: hintPanel,
      tier: hintPanel.querySelector('.hp-tier'),
      title: hintPanel.querySelector('.hp-title'),
      text: hintPanel.querySelector('.hp-text'),
      more: hintPanel.querySelector('.hp-more'),
    };

    const toastStack = el('div', { class: 'toast-stack' });
    this.toastStack = toastStack;

    // The hint sits directly above the inspector in one bottom-left column,
    // so an open hint can never cover the component it is talking about.
    const leftStack = el('div', { class: 'left-stack' }, [hintPanel, inspector]);

    // Toasts stack directly above the status cards in one bottom-centre
    // column, so a burst of tide messages can never cover the readouts.
    const bottomCenter = el('div', { class: 'bottom-center' }, [toastStack, strip]);

    this.node = el('div', {}, [top, assist, rail, leftStack, bottomCenter]);
    this.root.appendChild(this.node);
  }

  _buildLockRow(lock) {
    const requiredRow = el('div', { class: 'band-row' }, [
      el('span', { class: 'br-label', text: 'Need' }),
    ]);
    const receivedRow = el('div', { class: 'band-row' }, [
      el('span', { class: 'br-label', text: 'Got' }),
    ]);

    const reqChips = [];
    const gotChips = [];
    for (const b of BANDS) {
      const req = el('span', {
        class: 'band-chip is-off',
        text: b.short,
        title: `${b.label} · ${b.nm} nm`,
      });
      const got = el('span', { class: 'band-chip is-off', text: b.short });
      reqChips.push(req);
      gotChips.push(got);
      requiredRow.appendChild(req);
      receivedRow.appendChild(got);
    }

    const state = el('span', { class: 'li-state', text: 'DORMANT' });
    const progress = el('div', { class: 'lock-progress' }, [el('i', {})]);
    const note = el('div', { class: 'lock-note', text: '' });

    const row = el(
      'div',
      { class: 'lock-item', 'data-lock': lock.id },
      [
        el('div', { class: 'li-head' }, [
          el('span', {
            class: 'li-name',
            text: `${lock.elementDef.glyph} ${lock.name}${lock.optional ? ' (bonus)' : ''}`,
          }),
          state,
        ]),
        requiredRow,
        receivedRow,
        progress,
        note,
      ],
    );

    this.lockRows.set(lock.id, {
      row,
      state,
      note,
      bar: progress.firstChild,
      reqChips,
      gotChips,
    });
    return row;
  }

  _buildStatusCard(key, label) {
    const value = el('div', { class: 'sc-value v-info', text: '—' });
    const meter = el('div', { class: 'sc-meter' }, [el('i', {})]);
    const card = el('div', { class: 'cs-panel status-card' }, [
      el('div', { class: 'sc-label', text: label }),
      value,
      meter,
    ]);
    this.statusCards[key] = { card, value, bar: meter.firstChild, meter };
    return card;
  }

  destroy() {
    if (this.node && this.node.parentNode) this.node.parentNode.removeChild(this.node);
    this.node = null;
    this.toasts.length = 0;
  }

  setMuted(muted) {
    if (this.muteButton) {
      this.muteButton.textContent = muted ? '♪̷' : '♪';
      this.muteButton.setAttribute('aria-label', muted ? 'Unmute sound (M)' : 'Mute sound (M)');
    }
  }

  /* ------------------------------------------------------------------ */
  /* per-frame refresh                                                   */
  /* ------------------------------------------------------------------ */

  update(level) {
    if (!this.node) return;

    const objective = level.objective;
    if (objective !== this._lastObjective) {
      this.objectiveText.textContent = objective;
      this._lastObjective = objective;
    }

    this._updateLocks(level);
    this._updateInspector(level);
    this._updateStatus(level);
    this._updateAssist(level);
  }

  _updateAssist(level) {
    const u = !level.canUndo;
    if (this.undoButton.disabled !== u) this.undoButton.disabled = u;
    const r = !level.canRedo;
    if (this.redoButton.disabled !== r) this.redoButton.disabled = r;

    const hint = level.hint;
    const p = this.hintPanel;
    if (!hint) {
      if (p.node.style.display !== 'none') p.node.style.display = 'none';
      p._shown = null;
      return;
    }
    if (p.node.style.display !== 'block') p.node.style.display = 'block';
    const key = `${hint.tier}|${hint.title}|${hint.text}`;
    if (p._shown === key) return;
    p._shown = key;
    p.tier.textContent = `Hint ${hint.tier} of ${level.maxHintTier}`;
    p.title.textContent = hint.title;
    p.text.textContent = hint.text;
    p.more.textContent =
      hint.tier < level.maxHintTier ? 'Press Hint again for more detail.' : 'This is the full answer.';
  }

  _updateLocks(level) {
    for (const lock of level.locks) {
      const r = this.lockRows.get(lock.id);
      if (!r) continue;

      const stateLabel = lock.active
        ? 'OPEN'
        : lock.blockedByBarrier && lock.receivedMask === 0
          ? 'SEALED'
          : lock.state.toUpperCase();
      if (r.state.textContent !== stateLabel) r.state.textContent = stateLabel;

      const satisfied = lock.active;
      const blocked = !lock.active && (lock.blockedByBarrier || lock.state === LockState.REJECTED);
      r.row.classList.toggle('is-satisfied', satisfied);
      r.row.classList.toggle('is-blocked', blocked);

      for (let i = 0; i < BANDS.length; i++) {
        const req = (lock.requiredMask >> i) & 1;
        const got = (lock.receivedMask >> i) & 1;
        const forbidden = (lock.forbiddenMask >> i) & 1;

        const reqChip = r.reqChips[i];
        const gotChip = r.gotChips[i];

        const reqOn = req === 1;
        if (reqChip._on !== reqOn || reqChip._forbidden !== (forbidden === 1)) {
          reqChip._on = reqOn;
          reqChip._forbidden = forbidden === 1;
          reqChip.classList.toggle('is-off', !reqOn && !forbidden);
          reqChip.style.background = forbidden
            ? 'rgba(255,107,99,0.3)'
            : reqOn
              ? BANDS[i].css
              : '';
          reqChip.textContent = forbidden ? '✕' : BANDS[i].short;
          reqChip.style.color = reqOn && !forbidden ? 'rgba(2,8,14,0.85)' : '';
        }

        const gotOn = got === 1;
        if (gotChip._on !== gotOn) {
          gotChip._on = gotOn;
          gotChip.classList.toggle('is-off', !gotOn);
          gotChip.style.background = gotOn ? BANDS[i].css : '';
          gotChip.style.color = gotOn ? 'rgba(2,8,14,0.85)' : '';
        }
      }

      const pct = `${Math.round(lock.progress * 100)}%`;
      if (r.bar.style.width !== pct) r.bar.style.width = pct;

      const note = lock.active ? '' : lock.reason;
      if (r.note.textContent !== note) r.note.textContent = note;
    }
  }

  _updateInspector(level) {
    const comp = level.selected;
    const ins = this.inspector;
    if (!comp) {
      if (ins.name.textContent !== 'Nothing selected') {
        ins.kind.textContent = '—';
        ins.name.textContent = 'Nothing selected';
        ins.desc.textContent =
          'Click a component, or press Tab to cycle through the network.';
        clear(ins.stats);
        ins.hint.textContent = '';
      }
      return;
    }

    if (ins._id !== comp.id) {
      ins._id = comp.id;
      ins.kind.textContent = comp.def.label;
      ins.name.textContent = comp.label;
      ins.desc.textContent = comp.def.description;
      ins.hint.textContent = comp.def.hint ?? '';
    }

    // Live stats.
    const bits = [];
    if (comp.rotatable) bits.push(`Facing ${componentReadout(comp)}`);
    else if (comp.kind === 'filter') bits.push(`Pass-band ${componentReadout(comp)}`);
    bits.push(comp.isLit ? `Carrying ${describeMask(comp.litMask)}` : 'Dark');
    if (!comp.rotatable && comp.kind !== 'filter') bits.push('Fixed by the reef');
    if (comp.movable) bits.push('Draggable');

    const text = bits.join('  ·  ');
    if (ins.stats._text !== text) {
      ins.stats._text = text;
      clear(ins.stats);
      for (const b of bits) ins.stats.appendChild(el('span', { text: b }));
    }
  }

  _updateStatus(level) {
    const cards = this.statusCards;

    if (cards.awareness) {
      const { level: aware, sentry } = level.awareness;
      const c = cards.awareness;
      const label = sentry ? SENTRY_STATE_LABEL[sentry.state] : 'Calm';
      if (c.value.textContent !== label) c.value.textContent = label;
      c.value.className =
        'sc-value ' + (aware > 0.6 ? 'v-bad' : aware > 0.26 ? 'v-warn' : 'v-calm');
      c.bar.style.width = `${Math.round(aware * 100)}%`;
      c.bar.style.background =
        aware > 0.6 ? 'var(--coral)' : aware > 0.26 ? 'var(--amber)' : 'var(--turquoise)';
    }

    if (cards.noise) {
      const c = cards.noise;
      const label = level.noise.events.length
        ? `${level.noise.lastLabel} · carrying`
        : level.noise.lastLabel === 'Silent'
          ? 'Still water'
          : `${level.noise.lastLabel} · fading`;
      if (c.value.textContent !== label) c.value.textContent = label;
      const p = level.noise.pressure;
      c.value.className = 'sc-value ' + (p > 0.6 ? 'v-bad' : p > 0.25 ? 'v-warn' : 'v-calm');
      c.bar.style.width = `${Math.round(p * 100)}%`;
      c.bar.style.background = p > 0.6 ? 'var(--coral)' : p > 0.25 ? 'var(--amber)' : 'var(--turquoise)';
    }

    if (cards.tide) {
      const b = level.focusedBarrier;
      const c = cards.tide;
      if (b) {
        const secs = b.occludes ? timeUntilClear(b) : timeToNextPhase(b);
        const label = `${b.name}: ${TIDE_STATE_LABEL[b.state]} ${secs.toFixed(1)}s`;
        if (c.value.textContent !== label) c.value.textContent = label;
        c.value.className =
          'sc-value ' + (b.occludes ? 'v-bad' : b.state === 'warning' ? 'v-warn' : 'v-calm');
        c.bar.style.width = `${Math.round(b.coverage * 100)}%`;
        c.bar.style.background = b.occludes
          ? 'var(--coral)'
          : b.state === 'warning'
            ? 'var(--amber)'
            : 'var(--turquoise)';
      }
    }

    if (cards.progress) {
      const s = level.lockSummary;
      const c = cards.progress;
      const bonus = s.bonusTotal > 0 ? ` (+${s.bonusActive}/${s.bonusTotal} bonus)` : '';
      const label = `${s.active} / ${s.total}${bonus} · ${formatTime(level.elapsed)}`;
      if (c.value.textContent !== label) c.value.textContent = label;
      c.value.className = 'sc-value ' + (s.active === s.total ? 'v-calm' : 'v-info');
      c.bar.style.width = `${Math.round((s.active / Math.max(1, s.total)) * 100)}%`;
      c.bar.style.background = 'linear-gradient(90deg,var(--turquoise),var(--emerald))';
    }
  }

  /* ------------------------------------------------------------------ */
  /* toasts                                                              */
  /* ------------------------------------------------------------------ */

  toast(text, tone = 'info') {
    if (!this.toastStack) return;
    const node = el('div', { class: `toast t-${tone}`, text });
    this.toastStack.appendChild(node);
    const entry = { node, ttl: 3.2 };
    this.toasts.push(entry);
    while (this.toasts.length > MAX_TOASTS) {
      const old = this.toasts.shift();
      old.node.remove();
    }
    if (text !== this._lastAnnounce) {
      this._lastAnnounce = text;
      announce(text);
    }
  }

  tickToasts(dt) {
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const t = this.toasts[i];
      t.ttl -= dt;
      if (t.ttl <= 0.6) t.node.style.opacity = String(Math.max(0, t.ttl / 0.6));
      if (t.ttl <= 0) {
        t.node.remove();
        this.toasts.splice(i, 1);
      }
    }
  }

  /** Text for the filter preset currently selected, used by tooltips. */
  static filterLabel(index) {
    return FILTER_PRESETS[index]?.label ?? '—';
  }
}

export { maskToIds, noiseTierName };
