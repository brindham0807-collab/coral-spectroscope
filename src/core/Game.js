/**
 * Game — the application shell.
 *
 * Owns the loop, the renderer, the input layer, the audio engine and the
 * DOM UI, and switches between the menu and a live level. It is the only
 * place where player intent is translated into LevelState mutations, and
 * the only place simulation events are turned into sound.
 *
 * Scenes:
 *   MENU    — animated reef backdrop + DOM menu screens
 *   PLAYING — a LevelState advancing in fixed steps
 *   (pause / victory / defeat are overlays over PLAYING, which freeze
 *    simulation but keep rendering so the reef stays alive)
 */

import { Loop, FIXED_DT } from './Loop.js';
import { Renderer } from '../render/Renderer.js';
import { InputManager } from '../input/InputManager.js';
import { audio } from '../audio/AudioEngine.js';
import { LevelState, Phase } from '../world/LevelState.js';
import { LEVELS, levelByIndex, LEVEL_COUNT } from '../levels/index.js';
import { Menu } from '../ui/Menu.js';
import { Hud } from '../ui/Hud.js';
import { Tutorial } from '../ui/Tutorial.js';
import { Overlays } from '../ui/Overlays.js';
import { announce } from '../ui/dom.js';
import { describeMask } from '../optics/Spectrum.js';

const STORAGE_KEY = 'coral-spectroscope/progress/v1';
const SETTINGS_KEY = 'coral-spectroscope/settings/v1';

const Scene = Object.freeze({ MENU: 'menu', PLAYING: 'playing' });

export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {HTMLElement} uiRoot
   */
  constructor(canvas, uiRoot) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;

    this.renderer = new Renderer(canvas);
    this.input = new InputManager(canvas, this.renderer);
    this.loop = new Loop(
      (dt) => this.update(dt),
      (dt) => this.render(dt),
    );

    this.scene = Scene.MENU;
    this.level = null;
    this.levelIndex = 0;
    this.paused = false;
    this.helpOpen = false;
    this.audioStarted = false;
    this.hoverLockId = null;
    this._victoryDelay = 0;
    this._defeatDelay = 0;

    this.progress = this._loadProgress();
    this.settings = this._loadSettings();

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.reduceMotion = this.settings.reduceMotion ?? prefersReduced;
    this.renderer.setReduceMotion(this.reduceMotion);

    audio.setMuted(this.settings.muted ?? false);
    audio.setMasterVolume(this.settings.master ?? audio.masterVolume);
    audio.setMusicVolume(this.settings.music ?? audio.musicVolume);
    audio.setSfxVolume(this.settings.sfx ?? audio.sfxVolume);

    this.menu = new Menu(uiRoot, {
      audio,
      progress: this.progress,
      onPlay: (i) => this.startLevel(i),
      onMuteChange: (v) => this.setMuted(v),
      onVolume: (which, v) => this.setVolume(which, v),
      reduceMotion: () => this.reduceMotion,
      onReduceMotion: (v) => this.setReduceMotion(v),
    });

    this.hud = new Hud(uiRoot, {
      onPause: () => this.togglePause(),
      onRestart: () => this.restart(),
      onMute: () => this.setMuted(!audio.muted),
      onHelp: () => this.toggleHelp(),
      onUndo: () => this._undo(),
      onRedo: () => this._redo(),
      onHint: () => this._hint(),
      onHintClose: () => this.level?.clearHint(),
    });

    this.tutorial = new Tutorial(uiRoot, {
      onNext: () => this._tutorialNext(),
      onSkip: () => this._tutorialSkip(),
    });

    this.overlays = new Overlays(uiRoot, {
      onResume: () => this.togglePause(),
      onRestart: () => this.restart(),
      onMenu: () => this.toMenu(),
      onNext: () => this.nextLevel(),
      onHelp: () => this.toggleHelp(),
      onReplayTutorial: () => this._replayTutorial(),
    });

    this._bindInput();

    this._onResize = () => this.renderer.resize();
    window.addEventListener('resize', this._onResize);
    this._onVisibility = () => {
      if (document.hidden && this.scene === Scene.PLAYING && !this.paused) this.togglePause();
    };
    document.addEventListener('visibilitychange', this._onVisibility);

    // Any trusted gesture unlocks audio — browsers require this.
    this._onFirstGesture = () => this._startAudio();
    window.addEventListener('pointerdown', this._onFirstGesture);
    window.addEventListener('keydown', this._onFirstGesture);
  }

  /* ------------------------------------------------------------------ */
  /* boot                                                                */
  /* ------------------------------------------------------------------ */

  start() {
    this.renderer.resize();
    this.toMenu();
    this.loop.start();
  }

  destroy() {
    this.loop.stop();
    this.input.destroy();
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    window.removeEventListener('pointerdown', this._onFirstGesture);
    window.removeEventListener('keydown', this._onFirstGesture);
    this.menu.destroy();
    this.hud.destroy();
    this.tutorial.destroy();
    this.overlays.hide();
    audio.dispose();
  }

  async _startAudio() {
    if (this.audioStarted) return;
    this.audioStarted = true;
    window.removeEventListener('pointerdown', this._onFirstGesture);
    window.removeEventListener('keydown', this._onFirstGesture);
    const ok = await audio.unlock();
    if (!ok) return;
    audio.startAmbient(this.level?.data.decor?.mood ?? 'shallow');
  }

  /* ------------------------------------------------------------------ */
  /* persistence                                                         */
  /* ------------------------------------------------------------------ */

  _loadProgress() {
    const fallback = { unlocked: 1, completed: [], campaignComplete: false, bestTimes: {} };
    try {
      const raw = window.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const data = JSON.parse(raw);
      return {
        unlocked: Math.min(Math.max(1, Number(data.unlocked) || 1), LEVEL_COUNT),
        completed: Array.isArray(data.completed)
          ? data.completed.filter((id) => LEVELS.some((l) => l.id === id))
          : [],
        campaignComplete: data.campaignComplete === true,
        bestTimes:
          data.bestTimes && typeof data.bestTimes === 'object' ? { ...data.bestTimes } : {},
      };
    } catch {
      return fallback;
    }
  }

  _saveProgress() {
    try {
      window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.progress));
    } catch {
      /* private browsing — progress simply does not persist */
    }
  }

  _loadSettings() {
    try {
      const raw = window.localStorage?.getItem(SETTINGS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  _saveSettings() {
    try {
      window.localStorage?.setItem(
        SETTINGS_KEY,
        JSON.stringify({
          muted: audio.muted,
          master: audio.masterVolume,
          music: audio.musicVolume,
          sfx: audio.sfxVolume,
          reduceMotion: this.reduceMotion,
          tutorialsDone: this.settings.tutorialsDone ?? {},
        }),
      );
    } catch {
      /* ignore */
    }
  }

  /* ------------------------------------------------------------------ */
  /* settings                                                            */
  /* ------------------------------------------------------------------ */

  setMuted(v) {
    audio.setMuted(v);
    this.hud.setMuted(v);
    this._saveSettings();
    announce(v ? 'Audio muted' : 'Audio on');
  }

  setVolume(which, v) {
    if (which === 'master') audio.setMasterVolume(v);
    else if (which === 'music') audio.setMusicVolume(v);
    else audio.setSfxVolume(v);
    this._saveSettings();
  }

  setReduceMotion(v) {
    this.reduceMotion = v;
    this.renderer.setReduceMotion(v);
    this._saveSettings();
  }

  /* ------------------------------------------------------------------ */
  /* scene switching                                                     */
  /* ------------------------------------------------------------------ */

  toMenu(screen = 'title') {
    this.scene = Scene.MENU;
    this.paused = false;
    this.helpOpen = false;
    this.level = null;
    this.input.enabled = false;
    audio.setAlarm(0);

    this.hud.destroy();
    this.tutorial.destroy();
    this.overlays.hide();
    this.renderer.resetEffects();
    this.renderer.background.build(LEVELS[0]);
    this.menu.setProgress(this.progress);
    this.menu.mount(screen);
    this.loop.resetTiming();
    announce('Coral Spectroscope main menu');
  }

  startLevel(index) {
    const data = levelByIndex(index);
    if (!data) return;
    this.levelIndex = index;
    this.scene = Scene.PLAYING;
    this.paused = false;
    this.helpOpen = false;

    this.menu.destroy();
    this.overlays.hide();
    this._victoryDelay = 0;
    this._defeatDelay = 0;

    this.level = new LevelState(data, { onEvent: (n, p) => this._onSimEvent(n, p) });
    this.renderer.loadLevel(data);
    this.renderer.resetEffects();

    if (this._tutorialSeen(data.id)) this.level.suppressTutorial();
    this.hud.mount(this.level);
    this.hud.setMuted(audio.muted);
    this.tutorial.mount(this.level.tutorialTotal);
    this.input.enabled = true;
    this.loop.resetTiming();

    if (this.audioStarted) {
      audio.startAmbient(data.decor?.mood ?? 'shallow');
      audio.transition();
    }
    announce(`Level ${data.number}: ${data.name}. ${data.objective}.`);
  }

  /**
   * Restart, asking first if the player would lose open locks. An
   * untouched level restarts immediately — a confirmation nobody needs is
   * just a second keypress.
   */
  restart(force = false) {
    if (!this.level) return;
    const openLocks = this.level.lockSummary.allActive;
    if (!force && openLocks > 0 && this.level.phase === Phase.PLAYING) {
      this.input.enabled = false;
      this.overlays.showRestartConfirm(
        this.level,
        () => {
          this.overlays.hide();
          this.restart(true);
        },
        () => {
          this.overlays.hide();
          if (this.paused) this.overlays.showPause(this.level);
          else this.input.enabled = true;
        },
      );
      return;
    }
    this.paused = false;
    this.overlays.hide();
    this._victoryDelay = 0;
    this._defeatDelay = 0;
    this.level.reset();
    if (this._tutorialSeen(this.level.data.id)) this.level.suppressTutorial();
    this.renderer.resetEffects();
    this.hud.mount(this.level);
    this.hud.setMuted(audio.muted);
    this.tutorial.mount(this.level.tutorialTotal);
    this.input.enabled = true;
    audio.setAlarm(0);
    this.loop.resetTiming();
    announce('Level restarted');
  }

  nextLevel() {
    const next = this.levelIndex + 1;
    if (next < LEVEL_COUNT) this.startLevel(next);
    else this.toMenu();
  }

  togglePause() {
    if (this.scene !== Scene.PLAYING || !this.level) return;
    if (this.level.phase !== Phase.PLAYING) return;
    if (this.helpOpen) {
      this.toggleHelp();
      return;
    }
    this.paused = !this.paused;
    this.input.enabled = !this.paused;
    if (this.paused) {
      audio.uiClick();
      this.overlays.showPause(this.level);
      announce('Paused');
    } else {
      this.overlays.hide();
      this.loop.resetTiming();
      announce('Resumed');
    }
  }

  toggleHelp() {
    if (this.helpOpen) {
      this.helpOpen = false;
      this.overlays.hide();
      if (this.paused && this.level) this.overlays.showPause(this.level);
      else if (this.scene === Scene.PLAYING) this.input.enabled = true;
      return;
    }
    this.helpOpen = true;
    audio.uiClick();
    this.overlays.showHelp(() => this.toggleHelp());
    if (this.scene === Scene.PLAYING) this.input.enabled = false;
  }

  /* ------------------------------------------------------------------ */
  /* tutorial, hints and history                                         */
  /* ------------------------------------------------------------------ */

  _tutorialNext() {
    if (!this.level?.tutorialActive) return;
    this.level.acknowledgeTutorial();
    audio.uiClick();
  }

  _tutorialSkip() {
    if (!this.level?.tutorialActive) return;
    this.level.skipTutorial();
    this._markTutorialDone(this.level.data.id);
    audio.uiBack();
  }

  _replayTutorial() {
    if (!this.level) return;
    this.overlays.hide();
    this.paused = false;
    this.input.enabled = true;
    this.level.replayTutorial();
    this.tutorial.mount(this.level.tutorialTotal);
    audio.uiClick();
    announce('Tutorial restarted from the first step');
  }

  _markTutorialDone(levelId) {
    this.settings.tutorialsDone ??= {};
    if (this.settings.tutorialsDone[levelId]) return;
    this.settings.tutorialsDone[levelId] = true;
    this._saveSettings();
  }

  _tutorialSeen(levelId) {
    return this.settings.tutorialsDone?.[levelId] === true;
  }

  _undo() {
    if (this.level?.undo()) audio.uiBack();
  }

  _redo() {
    if (this.level?.redo()) audio.uiClick();
  }

  _hint() {
    if (!this.level || this.level.phase !== Phase.PLAYING) return;
    const hint = this.level.requestHint();
    audio.uiClick();
    announce(`Hint ${hint.tier}. ${hint.title}. ${hint.text}`);
  }

  /* ------------------------------------------------------------------ */
  /* input → simulation                                                  */
  /* ------------------------------------------------------------------ */

  _bindInput() {
    this.input.on({
      hover: ({ x, y }) => {
        if (!this.level) return;
        const comp = this.level.pick(x, y);
        this.level.hoverId = comp ? comp.id : null;
        const lock = comp ? null : this.level.pickLock(x, y);
        this.hoverLockId = lock ? lock.id : null;
        this.canvas.style.cursor = comp ? (comp.movable ? 'grab' : 'pointer') : 'default';
      },

      press: ({ x, y, grab }) => {
        if (!this.level) return;
        const comp = this.level.pick(x, y);
        if (!comp) {
          this.level.clearSelection();
          return;
        }
        this.level.select(comp.id);
        audio.select();
        if (comp.movable && this.level.phase === Phase.PLAYING) {
          grab.id = comp.id;
          grab.movable = true;
          grab.offsetX = comp.x - x;
          grab.offsetY = comp.y - y;
        }
      },

      secondaryPress: () => {
        if (!this.level) return;
        this.level.clearSelection();
        audio.uiBack();
      },

      dragStart: ({ id }) => {
        if (!this.level) return;
        this.level.beginAdjustment();
        this.level.dragging = id;
        this.canvas.style.cursor = 'grabbing';
        audio.drag();
      },

      dragMove: ({ id, x, y }) => {
        this.level?.moveComponent(id, x, y);
      },

      dragEnd: ({ id, distance }) => {
        if (!this.level) return;
        this.level.dragging = null;
        this.canvas.style.cursor = 'grab';
        if (distance > 0.5) this.level.commitMove(id, distance);
      },

      rotate: ({ steps, coarse }) => {
        this.level?.rotateSelected(steps, coarse);
      },

      retune: ({ dir }) => {
        this.level?.retuneSelected(dir);
      },

      cycleSelection: ({ dir }) => {
        if (!this.level) return;
        const list = this.level.components.filter(
          (c) => c.rotatable || c.movable || c.def.cyclable,
        );
        if (list.length === 0) return;
        const at = list.findIndex((c) => c.id === this.level.selectedId);
        const next = (((at + dir) % list.length) + list.length) % list.length;
        this.level.select(list[next].id);
        audio.select();
      },

      selectIndex: ({ index }) => {
        if (!this.level) return;
        const comp = this.level.components[index];
        if (comp) {
          this.level.select(comp.id);
          audio.select();
        }
      },

      confirm: () => {
        if (!this.level) return;
        // Confirm is a free, silent inspection: it reports what the
        // selected component is actually carrying right now.
        const c = this.level.selected;
        if (!c) return;
        c.pulse = 1;
        audio.uiClick();
        this.level.pushToast(
          c.isLit
            ? `${c.label} is carrying ${describeMask(c.litMask)}.`
            : c.isBlocked
              ? `${c.label} is dark — its route is sealed by a barrier.`
              : `${c.label} is receiving no light.`,
          c.isLit ? 'good' : 'warn',
        );
      },

      cancel: () => {
        if (this.helpOpen) {
          this.toggleHelp();
          return;
        }
        if (this.paused) {
          this.togglePause();
          return;
        }
        if (this.scene === Scene.PLAYING) this.level?.clearSelection();
      },

      restart: () => {
        if (this.scene === Scene.PLAYING) this.restart();
      },

      pause: () => {
        if (this.scene === Scene.PLAYING) this.togglePause();
      },

      mute: () => this.setMuted(!audio.muted),

      help: () => this.toggleHelp(),

      surge: () => {
        this.level?.surgePulse();
      },

      undo: () => this._undo(),
      redo: () => this._redo(),
      hint: () => this._hint(),
      tutorialNext: () => this._tutorialNext(),

      blur: () => {
        if (this.level) this.level.dragging = null;
      },
    });
  }

  /* ------------------------------------------------------------------ */
  /* simulation events → audio                                           */
  /* ------------------------------------------------------------------ */

  _onSimEvent(name, payload) {
    switch (name) {
      case 'ui:select':
        break;
      case 'component:rotate':
        audio.rotate(payload.coarse);
        break;
      case 'component:retune':
        audio.retune();
        break;
      case 'component:move':
        audio.redirect();
        break;
      case 'optics:surge':
        audio.disperse();
        break;
      case 'noise:emit':
        audio.disturbance(payload.loudness);
        break;
      case 'lock:activated':
        audio.lockActivated(this.level ? this.level.lockSummary.active : 0);
        break;
      case 'tide:warning':
        audio.barrierWarning();
        break;
      case 'tide:blocked':
        audio.barrierGrow();
        break;
      case 'tide:opened':
        audio.barrierRecede();
        break;
      case 'sentry:state':
        if (payload.state === 'alert') audio.sentryAlert(this._panFor(payload.id));
        else if (payload.state === 'suspicious') audio.sentrySuspicious(this._panFor(payload.id));
        break;
      case 'level:victory':
        this._onVictory();
        break;
      case 'level:defeat':
        this._onDefeat();
        break;
      case 'tutorial:complete':
        if (payload.reason === 'completed' && this.level) {
          this._markTutorialDone(this.level.data.id);
          audio.lockActivated(1);
        }
        break;
      case 'history:undo':
      case 'history:redo':
        audio.redirect();
        break;
      case 'toast':
        this.hud.toast(payload.text, payload.tone);
        break;
      default:
        break;
    }
  }

  _panFor(sentryId) {
    const s = this.level?.sentries.find((x) => x.id === sentryId);
    if (!s) return 0;
    return (s.x / 1600) * 2 - 1;
  }

  _onVictory() {
    const data = this.level.data;
    const time = this.level.elapsed;
    const prevBest = this.progress.bestTimes[data.id] ?? null;
    this._isNewBest = prevBest === null || time < prevBest;
    this._prevBest = prevBest;
    if (this._isNewBest) this.progress.bestTimes[data.id] = time;
    if (!this.progress.completed.includes(data.id)) this.progress.completed.push(data.id);
    this.progress.unlocked = Math.max(
      this.progress.unlocked,
      Math.min(LEVEL_COUNT, this.levelIndex + 2),
    );
    if (this.progress.completed.length >= LEVEL_COUNT) this.progress.campaignComplete = true;
    this._saveProgress();
    audio.setAlarm(0);
    audio.victory();
    this.input.enabled = false;
    // Let the restoration animation breathe before the panel appears.
    this._victoryDelay = 1.9;
  }

  _onDefeat() {
    audio.setAlarm(0);
    audio.defeat();
    this.input.enabled = false;
    this._defeatDelay = 1.1;
  }

  /* ------------------------------------------------------------------ */
  /* frame                                                               */
  /* ------------------------------------------------------------------ */

  update(dt) {
    if (this.scene !== Scene.PLAYING || !this.level) return;
    if (this.paused || this.helpOpen) return;

    this.level.step(dt);

    // Alarm bed tracks live sentry awareness.
    if (this.level.data.stealth && this.level.phase === Phase.PLAYING) {
      audio.setAlarm(this.level.awareness.level);
    }

    if (this._victoryDelay > 0) {
      this._victoryDelay -= dt;
      if (this._victoryDelay <= 0) {
        this._victoryDelay = 0;
        this.overlays.showVictory(this.level, {
          isFinal: this.levelIndex === LEVEL_COUNT - 1,
          hasNext: this.levelIndex + 1 < LEVEL_COUNT,
          bestTime: this._prevBest,
          isNewBest: this._isNewBest === true,
        });
      }
    }
    if (this._defeatDelay > 0) {
      this._defeatDelay -= dt;
      if (this._defeatDelay <= 0) {
        this._defeatDelay = 0;
        this.overlays.showDefeat(this.level);
      }
    }
  }

  render(frameDt) {
    const dt = Math.min(frameDt, 0.05);
    this.renderer.update(dt);

    if (this.scene === Scene.MENU) {
      this.renderer.renderMenuBackdrop();
      this.renderer.drawFps(this.loop.fps);
      return;
    }

    const level = this.level;
    if (!level) return;

    this.renderer.consumeEvents(level.drainEvents(), level);
    // An open hint points at its own target; otherwise the tutorial does.
    const focus = level.hint?.focus
      ? { ...level.hint.focus, tone: 'amber' }
      : (level.tutorialStep?.focus ?? null);
    this.renderer.render(level, {
      hoverId: level.hoverId,
      hoverLockId: this.hoverLockId,
      paused: this.paused,
      focus,
    });
    this.renderer.drawFps(this.loop.fps);

    this.hud.update(level);
    this.hud.tickToasts(dt);
    this.tutorial.update(level);
  }
}

export { Scene, FIXED_DT };
