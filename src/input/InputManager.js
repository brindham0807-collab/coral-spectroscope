/**
 * InputManager — mouse and keyboard, with every important action
 * reachable by either.
 *
 * It owns no gameplay logic: it translates raw events into intents and
 * hands them to a set of callbacks. Listeners are registered once and
 * torn down by `destroy()`, so repeated level loads cannot stack
 * duplicate handlers.
 */

const DRAG_THRESHOLD = 4;

export class InputManager {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Renderer} renderer  used for client→stage coordinate mapping
   */
  constructor(canvas, renderer) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.enabled = true;

    /** @type {Record<string, Function>} */
    this.handlers = {};

    this.pointer = { x: 0, y: 0, inside: false, down: false };
    this.drag = null;
    this._keysDown = new Set();

    this._bound = {
      move: this._onPointerMove.bind(this),
      down: this._onPointerDown.bind(this),
      up: this._onPointerUp.bind(this),
      leave: this._onPointerLeave.bind(this),
      wheel: this._onWheel.bind(this),
      keyDown: this._onKeyDown.bind(this),
      keyUp: this._onKeyUp.bind(this),
      contextMenu: (e) => e.preventDefault(),
      blur: this._onBlur.bind(this),
    };

    canvas.addEventListener('pointermove', this._bound.move);
    canvas.addEventListener('pointerdown', this._bound.down);
    window.addEventListener('pointerup', this._bound.up);
    canvas.addEventListener('pointerleave', this._bound.leave);
    canvas.addEventListener('wheel', this._bound.wheel, { passive: false });
    canvas.addEventListener('contextmenu', this._bound.contextMenu);
    window.addEventListener('keydown', this._bound.keyDown);
    window.addEventListener('keyup', this._bound.keyUp);
    window.addEventListener('blur', this._bound.blur);
  }

  destroy() {
    const c = this.canvas;
    c.removeEventListener('pointermove', this._bound.move);
    c.removeEventListener('pointerdown', this._bound.down);
    window.removeEventListener('pointerup', this._bound.up);
    c.removeEventListener('pointerleave', this._bound.leave);
    c.removeEventListener('wheel', this._bound.wheel);
    c.removeEventListener('contextmenu', this._bound.contextMenu);
    window.removeEventListener('keydown', this._bound.keyDown);
    window.removeEventListener('keyup', this._bound.keyUp);
    window.removeEventListener('blur', this._bound.blur);
    this.handlers = {};
  }

  /** Register intent callbacks. */
  on(map) {
    Object.assign(this.handlers, map);
  }

  _fire(name, payload) {
    const fn = this.handlers[name];
    if (fn) fn(payload);
  }

  /* ------------------------------------------------------------------ */
  /* pointer                                                             */
  /* ------------------------------------------------------------------ */

  _onPointerMove(e) {
    const p = this.renderer.toStage(e.clientX, e.clientY);
    this.pointer.x = p.x;
    this.pointer.y = p.y;
    this.pointer.inside = true;
    this.renderer.pointer.x = p.x;
    this.renderer.pointer.y = p.y;
    this.renderer.pointer.inside = true;

    if (!this.enabled) return;

    if (this.drag) {
      const dx = p.x - this.drag.startX;
      const dy = p.y - this.drag.startY;
      if (!this.drag.active && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
        this.drag.active = true;
        this._fire('dragStart', { id: this.drag.id });
      }
      if (this.drag.active) {
        this.drag.total += Math.hypot(p.x - this.drag.lastX, p.y - this.drag.lastY);
        this.drag.lastX = p.x;
        this.drag.lastY = p.y;
        this._fire('dragMove', {
          id: this.drag.id,
          x: p.x + this.drag.grabX,
          y: p.y + this.drag.grabY,
        });
      }
      return;
    }

    this._fire('hover', { x: p.x, y: p.y });
  }

  _onPointerDown(e) {
    if (!this.enabled) return;
    if (e.button !== 0 && e.button !== 2) return;
    const p = this.renderer.toStage(e.clientX, e.clientY);
    this.pointer.down = true;

    if (e.button === 2) {
      this._fire('secondaryPress', { x: p.x, y: p.y });
      return;
    }

    // The game decides whether this point grabs something.
    const grab = {};
    this._fire('press', { x: p.x, y: p.y, grab });

    if (grab.id !== undefined && grab.movable) {
      this.drag = {
        id: grab.id,
        startX: p.x,
        startY: p.y,
        lastX: p.x,
        lastY: p.y,
        grabX: grab.offsetX ?? 0,
        grabY: grab.offsetY ?? 0,
        total: 0,
        active: false,
      };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        /* capture is a nicety */
      }
    }
  }

  _onPointerUp(e) {
    this.pointer.down = false;
    if (this.drag) {
      const d = this.drag;
      this.drag = null;
      if (d.active) this._fire('dragEnd', { id: d.id, distance: d.total });
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* noop */
      }
    }
  }

  _onPointerLeave() {
    this.pointer.inside = false;
    this.renderer.pointer.inside = false;
    this._fire('hover', { x: -1, y: -1 });
  }

  _onWheel(e) {
    if (!this.enabled) return;
    e.preventDefault();
    const dir = e.deltaY > 0 ? 1 : -1;
    this._fire('rotate', { steps: dir, coarse: e.shiftKey });
  }

  /* ------------------------------------------------------------------ */
  /* keyboard                                                            */
  /* ------------------------------------------------------------------ */

  _onKeyDown(e) {
    // Never swallow browser chrome shortcuts.
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const target = e.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    const code = e.code;
    const repeat = e.repeat;
    this._keysDown.add(code);

    // Keys the game always owns.
    const owned = new Set([
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'Space',
      'Enter',
      'Escape',
      'Tab',
      'KeyR',
      'KeyP',
      'KeyM',
      'KeyQ',
      'KeyE',
      'KeyF',
      'KeyH',
      'KeyZ',
      'KeyX',
      'KeyG',
      'KeyN',
      'BracketLeft',
      'BracketRight',
      'Digit1',
      'Digit2',
      'Digit3',
      'Digit4',
      'Digit5',
      'Digit6',
      'Digit7',
      'Digit8',
      'Digit9',
    ]);
    if (owned.has(code)) e.preventDefault();

    if (!this.enabled) {
      // Pause, mute and restart still work while input is otherwise locked.
      if (code === 'KeyP') this._fire('pause', {});
      if (code === 'KeyM') this._fire('mute', {});
      if (code === 'Escape') this._fire('cancel', {});
      return;
    }

    // Undo / redo also answer to the platform shortcut, so the habit works.
    const mod = e.ctrlKey || e.metaKey;
    if (mod && code === 'KeyZ') {
      if (!repeat) this._fire(e.shiftKey ? 'redo' : 'undo', {});
      return;
    }
    if (mod && code === 'KeyY') {
      if (!repeat) this._fire('redo', {});
      return;
    }
    if (mod) return; // leave every other browser shortcut alone

    switch (code) {
      case 'ArrowLeft':
        this._fire('rotate', { steps: -1, coarse: e.shiftKey, repeat });
        break;
      case 'ArrowRight':
        this._fire('rotate', { steps: 1, coarse: e.shiftKey, repeat });
        break;
      case 'ArrowUp':
        this._fire('cycleSelection', { dir: -1 });
        break;
      case 'ArrowDown':
        this._fire('cycleSelection', { dir: 1 });
        break;
      case 'Tab':
        this._fire('cycleSelection', { dir: e.shiftKey ? -1 : 1 });
        break;
      case 'KeyQ':
        this._fire('retune', { dir: -1 });
        break;
      case 'KeyE':
        this._fire('retune', { dir: 1 });
        break;
      case 'Space':
      case 'Enter':
        if (!repeat) this._fire('confirm', {});
        break;
      case 'Escape':
        this._fire('cancel', {});
        break;
      case 'KeyR':
        if (!repeat) this._fire('restart', {});
        break;
      case 'KeyP':
        if (!repeat) this._fire('pause', {});
        break;
      case 'KeyM':
        if (!repeat) this._fire('mute', {});
        break;
      case 'KeyF':
        if (!repeat) this._fire('surge', {});
        break;
      case 'KeyH':
        if (!repeat) this._fire('help', {});
        break;
      case 'KeyZ':
        if (!repeat) this._fire('undo', {});
        break;
      case 'KeyX':
        if (!repeat) this._fire('redo', {});
        break;
      case 'KeyG':
        if (!repeat) this._fire('hint', {});
        break;
      case 'KeyN':
        if (!repeat) this._fire('tutorialNext', {});
        break;
      default:
        if (/^Digit[1-9]$/.test(code)) {
          this._fire('selectIndex', { index: Number(code.slice(5)) - 1 });
        }
        break;
    }
  }

  _onKeyUp(e) {
    this._keysDown.delete(e.code);
  }

  _onBlur() {
    this._keysDown.clear();
    this.pointer.down = false;
    if (this.drag) {
      const d = this.drag;
      this.drag = null;
      if (d.active) this._fire('dragEnd', { id: d.id, distance: d.total });
    }
    this._fire('blur', {});
  }

  isDown(code) {
    return this._keysDown.has(code);
  }
}
