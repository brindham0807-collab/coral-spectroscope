/**
 * AudioEngine — an entirely procedural soundscape, built with Web Audio.
 *
 * No sample files: every sound here is synthesised from oscillators and
 * filtered noise. The ambient bed is a handful of long-running nodes with
 * slow LFOs; one-shots are short voices that disconnect themselves.
 *
 * Browser autoplay policy: nothing starts until `unlock()` is called from
 * a trusted gesture. Until then every call is a no-op, so the rest of the
 * game never has to care whether audio is live.
 *
 * Mixing: master → (music bus, sfx bus) with independent gains, so the
 * volume sliders and mute behave exactly as a player expects.
 */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.masterVolume = 0.7;
    this.musicVolume = 0.55;
    this.sfxVolume = 0.85;

    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this._ambient = [];
    this._noiseBuffer = null;
    this._bubbleTimer = null;
    this._lastSfxAt = new Map();
    this._alarmNode = null;
  }

  /* ------------------------------------------------------------------ */
  /* lifecycle                                                           */
  /* ------------------------------------------------------------------ */

  /** Must be called from a user gesture. Safe to call repeatedly. */
  async unlock() {
    if (this.ready) {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      this.ctx = new AC();
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      this._buildGraph();
      this._buildNoise();
      this.ready = true;
      return true;
    } catch (err) {
      // Audio is a nicety, never a blocker.
      console.warn('Coral Spectroscope: audio unavailable —', err?.message ?? err);
      this.ctx = null;
      return false;
    }
  }

  _buildGraph() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.masterVolume;

    // A gentle limiter keeps layered one-shots from clipping.
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -12;
    this.limiter.knee.value = 18;
    this.limiter.ratio.value = 8;
    this.limiter.attack.value = 0.004;
    this.limiter.release.value = 0.22;

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume;
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;

    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.master.connect(this.limiter);
    this.limiter.connect(ctx.destination);
  }

  /** One second of looping pink-ish noise, reused by every noise voice. */
  _buildNoise() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Simple pink filter — warmer and far less harsh than white.
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.16;
    }
    this._noiseBuffer = buf;
  }

  dispose() {
    this.stopAmbient();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.ready = false;
  }

  /* ------------------------------------------------------------------ */
  /* mixer                                                               */
  /* ------------------------------------------------------------------ */

  setMuted(v) {
    this.muted = v;
    if (this.master) {
      this.master.gain.setTargetAtTime(v ? 0 : this.masterVolume, this.ctx.currentTime, 0.04);
    }
  }

  setMasterVolume(v) {
    this.masterVolume = Math.max(0, Math.min(1, v));
    if (this.master && !this.muted) {
      this.master.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.04);
    }
  }

  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.musicBus) {
      this.musicBus.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.06);
    }
  }

  setSfxVolume(v) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.06);
    }
  }

  /* ------------------------------------------------------------------ */
  /* ambient bed                                                         */
  /* ------------------------------------------------------------------ */

  /**
   * Start the underwater atmosphere.
   * @param {'shallow'|'deep'|'menu'} mood
   */
  startAmbient(mood = 'shallow') {
    if (!this.ready) return;
    this.stopAmbient();
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const deep = mood === 'deep';

    /* --- 1. the water itself: low-passed noise with a breathing filter */
    const water = ctx.createBufferSource();
    water.buffer = this._noiseBuffer;
    water.loop = true;
    const waterFilter = ctx.createBiquadFilter();
    waterFilter.type = 'lowpass';
    waterFilter.frequency.value = deep ? 260 : 420;
    waterFilter.Q.value = 0.7;
    const waterGain = ctx.createGain();
    waterGain.gain.value = 0;
    waterGain.gain.setTargetAtTime(deep ? 0.3 : 0.22, now, 2.5);

    // Slow swell on the cutoff: the current moving past.
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.055;
    const swellAmt = ctx.createGain();
    swellAmt.gain.value = deep ? 90 : 140;
    swell.connect(swellAmt).connect(waterFilter.frequency);

    water.connect(waterFilter).connect(waterGain).connect(this.musicBus);
    water.start();
    swell.start();
    this._ambient.push(water, swell);

    /* --- 2. coral resonance: a quiet drone chord */
    const roots = deep ? [55, 82.41, 110, 164.81] : [65.41, 98, 130.81, 196];
    roots.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;

      // Slight detune per voice gives the drone a living beat.
      const detune = ctx.createOscillator();
      detune.frequency.value = 0.07 + i * 0.031;
      const detuneAmt = ctx.createGain();
      detuneAmt.gain.value = 5 + i * 2;
      detune.connect(detuneAmt).connect(osc.detune);

      const g = ctx.createGain();
      g.gain.value = 0;
      g.gain.setTargetAtTime(0.055 / (i * 0.5 + 1), now, 4 + i);

      // Amplitude LFO so voices drift in and out of the mix.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.033 + i * 0.019;
      const lfoAmt = ctx.createGain();
      lfoAmt.gain.value = 0.03 / (i * 0.5 + 1);
      lfo.connect(lfoAmt).connect(g.gain);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = deep ? 700 : 1100;

      osc.connect(lp).connect(g).connect(this.musicBus);
      osc.start();
      detune.start();
      lfo.start();
      this._ambient.push(osc, detune, lfo);
    });

    /* --- 3. distant reef shimmer: a sparse high band */
    const shimmer = ctx.createBufferSource();
    shimmer.buffer = this._noiseBuffer;
    shimmer.loop = true;
    const shBand = ctx.createBiquadFilter();
    shBand.type = 'bandpass';
    shBand.frequency.value = deep ? 2400 : 3400;
    shBand.Q.value = 7;
    const shGain = ctx.createGain();
    shGain.gain.value = 0;
    shGain.gain.setTargetAtTime(0.03, now, 6);
    const shLfo = ctx.createOscillator();
    shLfo.frequency.value = 0.11;
    const shLfoAmt = ctx.createGain();
    shLfoAmt.gain.value = 0.022;
    shLfo.connect(shLfoAmt).connect(shGain.gain);
    shimmer.connect(shBand).connect(shGain).connect(this.musicBus);
    shimmer.start();
    shLfo.start();
    this._ambient.push(shimmer, shLfo);

    /* --- 4. bubbles, scheduled irregularly */
    const scheduleBubble = () => {
      if (!this.ready || this._ambient.length === 0) return;
      this.bubble();
      this._bubbleTimer = setTimeout(scheduleBubble, 1400 + Math.random() * 4200);
    };
    this._bubbleTimer = setTimeout(scheduleBubble, 1800);
  }

  stopAmbient() {
    if (this._bubbleTimer) {
      clearTimeout(this._bubbleTimer);
      this._bubbleTimer = null;
    }
    for (const node of this._ambient) {
      try {
        node.stop();
      } catch {
        /* already stopped */
      }
      try {
        node.disconnect();
      } catch {
        /* already disconnected */
      }
    }
    this._ambient.length = 0;
    this.setAlarm(0);
  }

  /* ------------------------------------------------------------------ */
  /* voice helpers                                                       */
  /* ------------------------------------------------------------------ */

  /** A short tonal voice that cleans itself up. */
  _tone({
    freq = 440,
    type = 'sine',
    duration = 0.3,
    gain = 0.2,
    attack = 0.006,
    glide = 0,
    filter = null,
    pan = 0,
    delay = 0,
  }) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (glide)
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * glide), t0 + duration);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    let node = osc;
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = filter.type ?? 'lowpass';
      f.frequency.setValueAtTime(filter.freq ?? 1200, t0);
      if (filter.sweepTo) {
        f.frequency.exponentialRampToValueAtTime(filter.sweepTo, t0 + duration);
      }
      f.Q.value = filter.q ?? 1;
      node.connect(f);
      node = f;
    }

    if (pan !== 0 && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(g).connect(p).connect(this.sfxBus);
    } else {
      node.connect(g).connect(this.sfxBus);
    }

    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
    osc.onended = () => {
      try {
        osc.disconnect();
        g.disconnect();
      } catch {
        /* noop */
      }
    };
  }

  /** A short filtered-noise voice — impacts, growth, water movement. */
  _noise({
    duration = 0.3,
    gain = 0.2,
    type = 'bandpass',
    freq = 900,
    sweepTo = null,
    q = 2,
    attack = 0.005,
    pan = 0,
    delay = 0,
  }) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    src.loop = true;

    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t0 + duration);
    f.Q.value = q;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    let tail = g;
    if (pan !== 0 && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      tail = p;
    }
    src.connect(f).connect(g);
    tail.connect(this.sfxBus);

    src.start(t0);
    src.stop(t0 + duration + 0.05);
    src.onended = () => {
      try {
        src.disconnect();
        f.disconnect();
        g.disconnect();
      } catch {
        /* noop */
      }
    };
  }

  /** Rate-limit a repeatable cue so held keys never machine-gun. */
  _throttle(key, ms) {
    const now = this.ctx ? this.ctx.currentTime * 1000 : 0;
    const last = this._lastSfxAt.get(key) ?? -1e9;
    if (now - last < ms) return false;
    this._lastSfxAt.set(key, now);
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* the cue library                                                     */
  /* ------------------------------------------------------------------ */

  bubble() {
    // A rising blip: frequency sweeps up as the bubble shrinks.
    this._tone({
      freq: 380 + Math.random() * 500,
      type: 'sine',
      duration: 0.1 + Math.random() * 0.1,
      gain: 0.035,
      glide: 2.4,
      pan: Math.random() * 1.6 - 0.8,
    });
  }

  uiHover() {
    if (!this._throttle('hover', 60)) return;
    this._tone({ freq: 1180, type: 'sine', duration: 0.05, gain: 0.03 });
  }

  uiClick() {
    this._tone({ freq: 620, type: 'triangle', duration: 0.07, gain: 0.08, glide: 1.5 });
    this._noise({ duration: 0.05, gain: 0.03, freq: 2400, q: 3 });
  }

  uiBack() {
    this._tone({ freq: 420, type: 'triangle', duration: 0.1, gain: 0.07, glide: 0.65 });
  }

  /** Selecting a component: a soft glassy chime. */
  select() {
    this._tone({ freq: 880, type: 'sine', duration: 0.16, gain: 0.07 });
    this._tone({ freq: 1320, type: 'sine', duration: 0.12, gain: 0.035, delay: 0.03 });
  }

  /**
   * Rotating a component. The pitch tracks the adjustment size so the
   * player hears how loud they are being — the stealth layer's main cue.
   */
  rotate(coarse = false) {
    if (!this._throttle('rotate', coarse ? 70 : 40)) return;
    this._noise({
      duration: coarse ? 0.2 : 0.09,
      gain: coarse ? 0.13 : 0.055,
      type: 'bandpass',
      freq: coarse ? 420 : 900,
      sweepTo: coarse ? 180 : 640,
      q: 4,
    });
    this._tone({
      freq: coarse ? 180 : 320,
      type: 'triangle',
      duration: coarse ? 0.22 : 0.1,
      gain: coarse ? 0.07 : 0.03,
      glide: 0.8,
    });
  }

  /** Retuning a filter: a ratcheting detent. */
  retune() {
    this._noise({ duration: 0.07, gain: 0.07, freq: 1500, sweepTo: 900, q: 6 });
    this._tone({ freq: 540, type: 'square', duration: 0.05, gain: 0.025 });
  }

  /** Dragging a component across its mount. */
  drag() {
    if (!this._throttle('drag', 110)) return;
    this._noise({ duration: 0.12, gain: 0.04, type: 'bandpass', freq: 300, q: 2 });
  }

  /** Light entering a prism — a shimmering upward arpeggio of the bands. */
  disperse() {
    if (!this._throttle('disperse', 420)) return;
    const base = 523.25;
    const ratios = [1, 1.122, 1.26, 1.335, 1.498, 1.682, 1.888];
    ratios.forEach((r, i) => {
      this._tone({
        freq: base * r,
        type: 'sine',
        duration: 0.34,
        gain: 0.035,
        delay: i * 0.035,
        filter: { type: 'lowpass', freq: 4200 },
      });
    });
  }

  /** A beam being redirected by a mirror. */
  redirect() {
    if (!this._throttle('redirect', 220)) return;
    this._tone({ freq: 1460, type: 'sine', duration: 0.13, gain: 0.05, glide: 1.4 });
  }

  /** A lock latching open — the game's reward sound. */
  lockActivated(index = 0) {
    const base = 392 * Math.pow(2, (index % 3) / 12);
    [1, 1.5, 2, 3].forEach((m, i) => {
      this._tone({
        freq: base * m,
        type: i === 0 ? 'triangle' : 'sine',
        duration: 1.3 - i * 0.16,
        gain: 0.1 / (i + 1),
        attack: 0.01 + i * 0.01,
        delay: i * 0.05,
        filter: { type: 'lowpass', freq: 5200 },
      });
    });
    this._noise({ duration: 0.7, gain: 0.05, type: 'bandpass', freq: 2600, sweepTo: 5200, q: 2 });
  }

  /** A lock refusing a wavelength. */
  lockRejected() {
    if (!this._throttle('reject', 500)) return;
    this._tone({
      freq: 196,
      type: 'sawtooth',
      duration: 0.26,
      gain: 0.07,
      glide: 0.72,
      filter: { type: 'lowpass', freq: 900 },
    });
  }

  /** Calcite growing across a channel. */
  barrierGrow() {
    this._noise({ duration: 0.9, gain: 0.1, type: 'bandpass', freq: 240, sweepTo: 1700, q: 1.4 });
    this._tone({ freq: 110, type: 'triangle', duration: 0.8, gain: 0.06, glide: 1.6 });
  }

  /** Calcite receding. */
  barrierRecede() {
    this._noise({ duration: 1.1, gain: 0.08, type: 'bandpass', freq: 1700, sweepTo: 260, q: 1.4 });
    this._tone({ freq: 330, type: 'sine', duration: 0.7, gain: 0.05, glide: 0.5 });
  }

  /** The amber pre-seal warning. */
  barrierWarning() {
    [0, 0.14].forEach((d) =>
      this._tone({ freq: 740, type: 'triangle', duration: 0.11, gain: 0.06, delay: d }),
    );
  }

  /**
   * The sound the player themselves makes — a thump whose weight scales
   * with loudness. This is the single most important feedback in the
   * stealth layer, so it is deliberately distinct from every other cue.
   */
  disturbance(loudness) {
    if (loudness <= 0.001) return;
    const dur = 0.16 + loudness * 0.4;
    this._noise({
      duration: dur,
      gain: 0.05 + loudness * 0.22,
      type: 'lowpass',
      freq: 180 + loudness * 320,
      sweepTo: 70,
      q: 0.8,
    });
    this._tone({
      freq: 72 + loudness * 50,
      type: 'sine',
      duration: dur,
      gain: 0.05 + loudness * 0.2,
      glide: 0.6,
    });
    if (loudness > 0.6) {
      this._tone({ freq: 1600, type: 'sine', duration: 0.1, gain: 0.04, delay: 0.02, glide: 0.5 });
    }
  }

  /** A sentry moving — a soft pulsed wash, panned to its position. */
  sentryMove(pan = 0) {
    if (!this._throttle('sentry', 900)) return;
    this._noise({
      duration: 0.35,
      gain: 0.045,
      type: 'bandpass',
      freq: 520,
      sweepTo: 240,
      q: 2,
      pan,
    });
  }

  /** A sentry becoming suspicious. */
  sentrySuspicious(pan = 0) {
    this._tone({ freq: 523, type: 'triangle', duration: 0.18, gain: 0.07, glide: 1.25, pan });
  }

  /** A sentry going to full alert. */
  sentryAlert(pan = 0) {
    [0, 0.13, 0.26].forEach((d, i) =>
      this._tone({
        freq: 880 - i * 110,
        type: 'square',
        duration: 0.12,
        gain: 0.07,
        delay: d,
        pan,
        filter: { type: 'lowpass', freq: 2600 },
      }),
    );
  }

  /**
   * A continuous alarm bed whose level follows the worst sentry's
   * awareness. Created on demand and left connected; the gain is what
   * moves, so there is no per-frame node churn.
   */
  setAlarm(level) {
    if (!this.ready) {
      return;
    }
    const target = Math.max(0, Math.min(1, level));
    if (!this._alarmNode) {
      if (target <= 0.001) return;
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 58;
      const trem = ctx.createOscillator();
      trem.frequency.value = 5.5;
      const tremAmt = ctx.createGain();
      tremAmt.gain.value = 0.35;
      const g = ctx.createGain();
      g.gain.value = 0;
      trem.connect(tremAmt).connect(g.gain);
      osc.connect(g).connect(this.musicBus);
      osc.start();
      trem.start();
      this._alarmNode = { osc, trem, g };
      this._ambient.push(osc, trem);
    }
    const t = this.ctx.currentTime;
    const amt = target < 0.25 ? 0 : (target - 0.25) / 0.75;
    this._alarmNode.g.gain.setTargetAtTime(amt * 0.4, t, 0.25);
  }

  /** Reef restoration — a long, bright swell. */
  victory() {
    const base = 261.63;
    [1, 1.26, 1.5, 2, 2.52, 3].forEach((m, i) => {
      this._tone({
        freq: base * m,
        type: i < 2 ? 'triangle' : 'sine',
        duration: 2.6 - i * 0.2,
        gain: 0.085 / (i * 0.4 + 1),
        attack: 0.08 + i * 0.05,
        delay: i * 0.13,
        filter: { type: 'lowpass', freq: 6000 },
      });
    });
    this._noise({ duration: 2.2, gain: 0.06, type: 'bandpass', freq: 900, sweepTo: 5600, q: 1.2 });
  }

  /** Detection — the network is seized. */
  defeat() {
    [0, 0.18, 0.4].forEach((d, i) =>
      this._tone({
        freq: 180 / (i + 1),
        type: 'sawtooth',
        duration: 1.2,
        gain: 0.1,
        delay: d,
        glide: 0.55,
        filter: { type: 'lowpass', freq: 700, sweepTo: 180 },
      }),
    );
    this._noise({ duration: 1.6, gain: 0.12, type: 'lowpass', freq: 600, sweepTo: 90, q: 1 });
  }

  /** Level transition whoosh. */
  transition() {
    this._noise({ duration: 0.8, gain: 0.08, type: 'bandpass', freq: 300, sweepTo: 3200, q: 1.1 });
  }
}

/** A single shared engine; the UI and the game both talk to this. */
export const audio = new AudioEngine();
