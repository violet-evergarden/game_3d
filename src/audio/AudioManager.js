/**
 * Pelican City Ride audio engine — 100% procedural Web Audio API.
 * Includes synthesized SFX, an original bouncy background tune scheduled with
 * a look-ahead clock, and speed-reactive bicycle ambience loops.
 * The AudioContext is only created after the first user gesture.
 */

const BPM = 112;
const STEP = 60 / BPM / 2; // eighth-note duration
const TOTAL_STEPS = 64;

const CHORDS = [
  { root: 48, fifth: 55, notes: [60, 64, 67, 72] }, // C
  { root: 45, fifth: 52, notes: [57, 60, 64, 69] }, // Am
  { root: 41, fifth: 48, notes: [53, 57, 60, 65] }, // F
  { root: 43, fifth: 50, notes: [55, 59, 62, 67] }, // G
];

// Original melody (MIDI notes, 0 = rest), 8 bars of 8 eighth-notes.
const MELODY = [
  // C
  76, 0, 79, 81, 79, 76, 0, 74,
  // Am
  72, 0, 76, 79, 76, 74, 72, 0,
  // F
  72, 0, 77, 81, 79, 77, 76, 0,
  // G
  74, 0, 79, 77, 74, 76, 74, 71,
  // C (variation)
  76, 79, 81, 79, 76, 74, 76, 0,
  // Am
  72, 76, 79, 84, 81, 79, 76, 0,
  // F
  77, 0, 81, 84, 81, 79, 77, 76,
  // G
  74, 79, 81, 79, 77, 76, 74, 0,
];

const ARP_PATTERN = [0, -1, 1, 2, -1, 3, 2, 1];
const BASS_PATTERN = [0, -1, -1, 0, 1, -1, 2, -1];

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// 4.13 low-HP heartbeat tuning: interval between "lub-dub" cycles (seconds) and per-beat voice params.
const LOW_HP_HEARTBEAT_NORMAL = 0.95;
const LOW_HP_HEARTBEAT_CRITICAL = 0.62;
const LOW_HP_RETRY_DELAY = 0.25;
const LOW_HP_BEAT_NORMAL = { freq: 60, vol: 0.17, gap: 0.13, dur: 0.11, dur2: 0.09 };
const LOW_HP_BEAT_CRITICAL = { freq: 72, vol: 0.21, gap: 0.11, dur: 0.1, dur2: 0.08 };

/**
 * 4.13: seconds between synthesized low-HP heartbeat cycles.
 * Non-boolean / invalid input falls back to the normal (non-critical) rate.
 */
export function lowHpHeartbeatInterval(critical = false) {
  return critical === true ? LOW_HP_HEARTBEAT_CRITICAL : LOW_HP_HEARTBEAT_NORMAL;
}

export class AudioManager {
  constructor({ music = true, sfx = true } = {}) {
    this.ctx = null;
    this.musicOn = music;
    this.sfxOn = sfx;
    this.musicDuck = 0.85;
    this.unlocked = false;
    this._musicTimer = null;
    this._musicStep = 0;
    this._nextNoteTime = 0;
    this._loops = null;
    this._noiseBuffer = null;
    this._lastHornTime = 0;
    this._lastFireworkTime = -1;
    // 4.13 low-HP heartbeat state
    this._lowHpRequested = false;
    this._lowHpOn = false;
    this._lowHpCritical = false;
    this._lowHpTimer = null;
    this._lowHpTimerCritical = false;
    // 4.1 adaptive music & regional ambience state
    this.musicCtx = { region: 'city', night: 0, chase: 0, race: 0 };
    this.region = 'city';
    this.wavesLevel = 0;
    this._gullT = 4;
    this._foghornT = 14;
  }

  /**
   * 4.1: drive the adaptive arrangement & ambience blending.
   * ctx: { region: 'city'|'park'|'harbor'|'beach'|'pier'|'tunnel'|'inside', night: 0..1, chase: 0..1, race: 0|1 }
   */
  setMusicContext(ctx = {}) {
    const c = this.musicCtx;
    if (ctx.region !== undefined) c.region = ctx.region;
    if (ctx.night !== undefined) c.night = Math.max(0, Math.min(1, ctx.night));
    if (ctx.chase !== undefined) c.chase = ctx.chase ? 1 : 0;
    if (ctx.race !== undefined) c.race = ctx.race ? 1 : 0;
    this.region = c.region;
  }

  /** Must be called from a user gesture (click / keydown / touch). */
  unlock() {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch {
      return;
    }
    this.unlocked = true;
    const ctx = this.ctx;

    // Master chain with a gentle limiter
    this.master = ctx.createGain();
    this.master.gain.value = 0.85;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 22;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.18;
    this.master.connect(this.compressor);
    this.compressor.connect(ctx.destination);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.0001;
    this.musicGain.connect(this.master);
    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = 0.0001;
    this.sfxGain.connect(this.master);

    // White-noise buffer reused by all noise voices
    const len = Math.floor(ctx.sampleRate * 1.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noiseBuffer = buf;

    this._updateGains(true);
    this._startLoops();
    if (this.musicOn) this._startMusicScheduler();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    // 4.13: if low-HP heartbeat was requested before audio unlocked, kick it off now
    if (this._lowHpRequested && this._lowHpOn && this._lowHpTimer === null) {
      this._lowHpTimerCritical = this._lowHpCritical;
      this._scheduleLowHpBeat(0);
    }
  }

  setMusicEnabled(on) {
    this.musicOn = Boolean(on);
    if (this.ctx) {
      this._updateGains();
      if (this.musicOn) this._startMusicScheduler();
      else this._stopMusicScheduler();
    }
  }

  setSfxEnabled(on) {
    this.sfxOn = Boolean(on);
    if (this.ctx) this._updateGains();
    // 4.13: heartbeat follows the SFX switch — pause when muted, resume when re-enabled
    if (this._lowHpRequested) {
      if (this.sfxOn) {
        if (!this._lowHpOn || this._lowHpTimer === null) {
          this._lowHpOn = true;
          this._lowHpTimerCritical = this._lowHpCritical;
          this._scheduleLowHpBeat(0);
        }
      } else {
        this._lowHpOn = false;
        this._clearLowHpTimer();
      }
    }
  }

  /** Duck music depending on game state: 'MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER'. */
  setScene(state) {
    switch (state) {
      case 'MENU':
        this.musicDuck = 0.8;
        break;
      case 'PLAYING':
        this.musicDuck = 1.0;
        break;
      case 'PAUSED':
        this.musicDuck = 0.32;
        break;
      case 'GAME_OVER':
        this.musicDuck = 0.5;
        break;
      default:
        this.musicDuck = 0.85;
    }
    // 4.4: ambience loops (rain / wind / city / ocean) only advance while PLAYING — silence them in menu / pause / game over
    if (state !== 'PLAYING') this.stopAmbient();
    if (this.ctx) this._updateGains();
  }

  /** Fade every continuous ambience loop to silence immediately and reset its smoothed level. */
  stopAmbient() {
    this._rainVol = 0;
    this.wavesLevel = 0;
    const L = this._loops;
    if (!L || !this.ctx) return;
    const t = this.ctx.currentTime;
    for (const k of ['rainGain', 'windGain', 'cityGain', 'waveGain']) {
      const g = L[k];
      if (g) g.gain.setTargetAtTime(0.0001, t, 0.12);
    }
  }

  _updateGains(immediate = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const mTarget = this.musicOn ? this.musicDuck * 0.52 : 0.0001;
    const sTarget = this.sfxOn ? 0.85 : 0.0001;
    if (immediate) {
      this.musicGain.gain.setValueAtTime(Math.max(0.0001, mTarget), t);
      this.sfxGain.gain.setValueAtTime(Math.max(0.0001, sTarget), t);
    } else {
      this.musicGain.gain.setTargetAtTime(Math.max(0.0001, mTarget), t, 0.12);
      this.sfxGain.gain.setTargetAtTime(Math.max(0.0001, sTarget), t, 0.08);
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    // 4.13: hold the low-HP heartbeat while suspended (resume() re-arms it)
    if (this._lowHpOn) this._clearLowHpTimer();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    // 4.13: re-arm the low-HP heartbeat if it was requested and is still enabled
    if (this._lowHpRequested && this._lowHpOn && this._lowHpTimer === null) {
      this._lowHpTimerCritical = this._lowHpCritical;
      this._scheduleLowHpBeat(0);
    }
  }

  /* ------------------------------------------------------------------ */
  /* 4.13 low-HP heartbeat                                                */
  /* ------------------------------------------------------------------ */

  /**
   * Start / stop / retune the synthesized low-HP heartbeat.
   * - active=false stops the loop and clears the saved request.
   * - active=true with critical=false uses the calm 0.95 s "lub-dub" cycle;
   *   critical=true switches to the faster 0.62 s / slightly higher cycle.
   * - Safe before audio unlock or while SFX is disabled: the request is kept
   *   and unlock() / setSfxEnabled(true) / resume() start it automatically.
   */
  setLowHp(active, critical = false) {
    const on = Boolean(active);
    const crit = Boolean(critical);
    const prevReq = this._lowHpRequested;
    const prevCrit = this._lowHpCritical;
    this._lowHpRequested = on;
    this._lowHpCritical = crit;
    if (!on) {
      this._lowHpOn = false;
      this._lowHpTimerCritical = false;
      this._clearLowHpTimer();
      return;
    }
    if (prevReq && prevCrit === crit && this._lowHpOn) {
      // same state: only make sure a timer is actually armed
      if (this.ctx && this.sfxOn && this._lowHpTimer === null) this._scheduleLowHpBeat(0);
      return;
    }
    this._lowHpOn = true;
    this._lowHpTimerCritical = crit;
    this._clearLowHpTimer();
    if (!this.ctx || !this.sfxOn) return; // armed; unlock() / setSfxEnabled(true) / resume() will start it
    this._scheduleLowHpBeat(0);
  }

  _clearLowHpTimer() {
    if (this._lowHpTimer !== null) {
      clearTimeout(this._lowHpTimer);
      this._lowHpTimer = null;
    }
  }

  _scheduleLowHpBeat(delay = 0) {
    this._clearLowHpTimer();
    if (!this._lowHpOn || !this._lowHpRequested || !this.ctx || !this.sfxOn) return;
    const wait = Number.isFinite(delay) && delay > 0 ? delay : LOW_HP_RETRY_DELAY;
    this._lowHpTimer = setTimeout(() => {
      this._lowHpTimer = null;
      if (!this._lowHpOn || !this._lowHpRequested || !this.ctx || !this.sfxOn) return;
      if (this.ctx.state === 'suspended') {
        // paused / suspended: retry gently until audio resumes
        this._scheduleLowHpBeat(LOW_HP_RETRY_DELAY);
        return;
      }
      this._playLowHpBeat(this._lowHpCritical);
      this._scheduleLowHpBeat(lowHpHeartbeatInterval(this._lowHpCritical));
    }, wait * 1000);
  }

  _playLowHpBeat(critical = false) {
    if (!this.ctx || !this.sfxOn) return;
    const p = critical ? LOW_HP_BEAT_CRITICAL : LOW_HP_BEAT_NORMAL;
    const t = this.ctx.currentTime;
    // "lub" (stronger low thump) + soft body harmonic
    this._tone({ freq: p.freq, freqEnd: p.freq * 0.72, type: 'sine', t, dur: p.dur + 0.05, vol: p.vol, attack: 0.008, dest: this.sfxGain });
    this._tone({ freq: p.freq * 1.25, type: 'triangle', t, dur: p.dur * 0.6, vol: p.vol * 0.22, attack: 0.006, dest: this.sfxGain });
    // "dub" (weaker, slightly higher second beat)
    this._tone({ freq: p.freq * 1.12, freqEnd: p.freq * 0.8, type: 'sine', t: t + p.gap, dur: p.dur2 + 0.04, vol: p.vol * 0.72, attack: 0.008, dest: this.sfxGain });
  }

  /* ------------------------------------------------------------------ */
  /* Low-level synth helpers                                              */
  /* ------------------------------------------------------------------ */

  _outWithPan(pan, dest) {
    if (pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      p.connect(dest || this.sfxGain);
      return p;
    }
    return dest || this.sfxGain;
  }

  _tone({ freq, freqEnd = null, type = 'sine', t = 0, dur = 0.2, vol = 0.1, attack = 0.006, pan = 0, dest = null, filter = null, cutoff = 1200, cutoffEnd = null, q = 0.8, vib = 0, vibRate = 5.5, delay = 0 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + t + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), start);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + dur);
    if (vib > 0) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = vibRate;
      const lg = ctx.createGain();
      lg.gain.value = vib;
      lfo.connect(lg);
      lg.connect(osc.frequency);
      lfo.start(start);
      lfo.stop(start + dur + 0.05);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + Math.min(attack, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    let node = osc;
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = filter;
      f.frequency.setValueAtTime(Math.max(40, cutoff), start);
      if (cutoffEnd) f.frequency.exponentialRampToValueAtTime(Math.max(40, cutoffEnd), start + dur);
      f.Q.value = q;
      node.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(this._outWithPan(pan, dest));
    osc.start(start);
    osc.stop(start + dur + 0.04);
  }

  _noise({ t = 0, dur = 0.15, vol = 0.1, type = 'highpass', freq = 4000, freqEnd = null, q = 0.8, attack = 0.004, pan = 0, dest = null, delay = 0 }) {
    if (!this.ctx || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + t + delay;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(Math.max(40, freq), start);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + Math.min(attack, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this._outWithPan(pan, dest));
    src.start(start, Math.random() * 0.5);
    src.stop(start + dur + 0.04);
  }

  /* ------------------------------------------------------------------ */
  /* Music scheduler                                                      */
  /* ------------------------------------------------------------------ */

  _startMusicScheduler() {
    if (!this.ctx || !this.musicOn || this._musicTimer) return;
    this._musicStep = 0;
    this._nextNoteTime = this.ctx.currentTime + 0.14;
    this._musicTimer = setInterval(() => this._scheduleMusic(), 28);
  }

  _stopMusicScheduler() {
    if (this._musicTimer) {
      clearInterval(this._musicTimer);
      this._musicTimer = null;
    }
  }

  _scheduleMusic() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    // If the tab was suspended (or the scheduler stalled) skip missed notes
    // instead of firing a catch-up burst.
    if (this._nextNoteTime < this.ctx.currentTime - 0.05) {
      this._nextNoteTime = this.ctx.currentTime + 0.08;
      this._musicStep = 0;
    }
    const horizon = this.ctx.currentTime + 0.18;
    let guard = 0;
    while (this._nextNoteTime < horizon && guard < 8) {
      this._scheduleStep(this._musicStep, this._nextNoteTime);
      this._nextNoteTime += STEP;
      this._musicStep = (this._musicStep + 1) % TOTAL_STEPS;
      guard++;
    }
  }

  _scheduleStep(step, baseTime) {
    const ctx = this.ctx;
    const swing = step % 2 === 1 ? 0.04 : 0;
    const t = baseTime + swing - ctx.currentTime; // relative delay for helpers
    const bar = Math.floor(step / 8);
    const inBar = step % 8;
    const chordIdx = Math.floor(step / 8) % 4;
    const chord = CHORDS[chordIdx];
    const dest = this.musicGain;
    const section = Math.floor(step / 16) % 2;

    // --- 4.1 adaptive arrangement: region / time-of-day / race / pursuit layers ---
    const mctx = this.musicCtx || { region: 'city', night: 0, chase: 0, race: 0 };
    const region = mctx.region || 'city';
    const coast = region === 'beach' || region === 'pier';
    const harbor = region === 'harbor';
    const park = region === 'park';
    const tunnel = region === 'tunnel';
    const nightK = mctx.night || 0;
    const racing = Boolean(mctx.race);
    const chasing = Boolean(mctx.chase) && !racing;
    const sparse = nightK > 0.55 && !racing && !chasing; // dreamy night arrangement
    const mellow = coast && !racing && !chasing;

    // --- Bass ---
    const bp = BASS_PATTERN[inBar];
    if (bp >= 0) {
      const bassNotes = [chord.root, chord.fifth, chord.root + 12];
      const f = mtof(bassNotes[bp]);
      const bv = racing ? 1.18 : chasing ? 1.1 : mellow ? 0.72 : tunnel ? 0.9 : 1;
      this._tone({ freq: f, type: 'triangle', t, dur: bp === 0 ? 0.42 : 0.24, vol: 0.15 * bv, attack: 0.012, filter: 'lowpass', cutoff: racing || chasing ? 720 : 560, q: 0.5, dest });
      this._tone({ freq: f, type: 'sine', t, dur: bp === 0 ? 0.38 : 0.22, vol: 0.1 * bv, attack: 0.01, dest });
    }
    // Race: driving 8th-note bass pulse; pursuit: urgent off-beat pulse
    if (racing && inBar % 2 === 1) {
      this._tone({ freq: mtof(chord.root + 12), type: 'triangle', t, dur: 0.11, vol: 0.07, attack: 0.006, dest, filter: 'lowpass', cutoff: 900, q: 0.6 });
    }
    if (chasing && inBar % 2 === 0) {
      this._tone({ freq: mtof(chord.root + (inBar === 4 ? 7 : 0)), type: 'sawtooth', t, dur: 0.12, vol: 0.045, attack: 0.005, dest, filter: 'lowpass', cutoff: 520, q: 1.1 });
    }
    // Harbor / industrial: distant metallic clank on the back-beat
    if (harbor && (inBar === 2 || inBar === 6)) {
      this._noise({ t, dur: 0.06, vol: 0.022, type: 'bandpass', freq: 1150, q: 3.2, dest, pan: -0.35 });
      this._tone({ freq: 236, freqEnd: 180, type: 'square', t, dur: 0.06, vol: 0.016, attack: 0.003, dest, filter: 'bandpass', cutoff: 900, q: 2.2, pan: -0.3 });
    }
    // Tunnel: subtle echoing filtered melody doubling
    if (tunnel && inBar === 3) {
      this._noise({ t, dur: 0.16, vol: 0.02, type: 'bandpass', freq: 640, q: 1.4, dest, pan: 0.3 });
    }

    // --- Mallet chord arpeggio ---
    const ap = ARP_PATTERN[inBar];
    if (ap >= 0) {
      const f = mtof(chord.notes[ap]);
      const av = sparse ? 0.75 : mellow ? 0.9 : 1;
      this._mallet(f, t, 0.052 * av, dest, ap % 2 === 0 ? -0.22 : 0.2);
    }
    // Coast: breezy syncopated marimba fifth on the off-beats
    if (coast && (inBar === 2 || inBar === 5 || inBar === 7)) {
      this._mallet(mtof(chord.notes[(inBar + 1) % chord.notes.length] + 12), t, mellow ? 0.034 : 0.026, dest, inBar === 5 ? -0.35 : 0.32);
    }
    // Park: bird-like grace note answering the melody
    if (park && (inBar === 1 || inBar === 5)) {
      const f = mtof(chord.notes[inBar % chord.notes.length] + 24);
      this._tone({ freq: f, freqEnd: f * 1.22, type: 'sine', t, dur: 0.09, vol: 0.018, attack: 0.01, dest, pan: 0.36 });
    }
    // Night: soft bell pad at the top of each bar
    if (sparse && inBar === 0) {
      const f = mtof(chord.notes[0] + 12);
      this._tone({ freq: f, type: 'sine', t, dur: 0.9, vol: 0.035, attack: 0.06, dest, pan: -0.2 });
      this._tone({ freq: mtof(chord.notes[2] + 12), type: 'sine', t, dur: 0.8, vol: 0.024, attack: 0.08, dest, pan: 0.25, delay: 0.12 });
    }

    // --- Melody ---
    const mel = MELODY[step];
    if (mel > 0) {
      const f = mtof(mel);
      const mv = sparse ? 0.72 : mellow ? 0.82 : racing ? 1.08 : 1;
      // Warm triangle lead + soft square shimmer
      this._tone({ freq: f, type: 'triangle', t, dur: 0.3, vol: 0.075 * mv, attack: 0.012, dest, pan: -0.05 });
      this._tone({ freq: f * 2, type: 'sine', t, dur: 0.18, vol: 0.018 * mv, attack: 0.01, dest, pan: 0.15 });
      if (section === 1 && !mellow && !sparse) {
        this._tone({ freq: f, type: 'square', t, dur: 0.16, vol: 0.014, attack: 0.012, dest, filter: 'lowpass', cutoff: 1600, q: 0.4, pan: 0.12 });
      }
      if (racing && inBar % 2 === 0) {
        this._tone({ freq: f * 1.5, type: 'sawtooth', t, dur: 0.08, vol: 0.015, attack: 0.008, dest, filter: 'lowpass', cutoff: 1800, q: 0.6, pan: 0.2, delay: STEP * 0.5 });
      }
    }

    // --- Groove (arrangement varies by region / night / race / chase) ---
    const kickBeats = racing ? [0, 2, 4, 6] : sparse ? [0] : mellow ? [0, 4] : [0, 4];
    for (const kb of kickBeats) {
      if (inBar === kb) {
        const kv = sparse ? 0.09 : racing ? 0.19 : mellow ? 0.12 : 0.17;
        this._tone({ freq: 118, freqEnd: 46, type: 'sine', t, dur: 0.19, vol: kv, attack: 0.004, dest });
      }
    }
    if (!sparse && !mellow && (inBar === 2 || inBar === 6)) {
      // brushed snare / snap
      const sv = racing || chasing ? 1.25 : 1;
      this._noise({ t, dur: 0.09, vol: 0.045 * sv, type: 'bandpass', freq: 1900, q: 0.9, dest });
      this._tone({ freq: 190, freqEnd: 150, type: 'triangle', t, dur: 0.07, vol: 0.035 * sv, attack: 0.003, dest });
    }
    // Shaker on every eighth (lighter at night / coast)
    const shakerV = sparse ? 0.01 : mellow ? 0.014 : 0.025;
    this._noise({ t, dur: 0.035, vol: inBar % 2 === 1 ? shakerV * 1.4 : shakerV, type: 'highpass', freq: 6800, q: 0.6, dest, pan: 0.22 });
    // Pursuit: extra tight snare ticks; race: double-time hats
    if (chasing && inBar % 2 === 1) {
      this._noise({ t, dur: 0.05, vol: 0.03, type: 'bandpass', freq: 2600, q: 1.2, dest, pan: -0.2 });
    }
    if (racing) {
      this._noise({ t: t + STEP * 0.5, dur: 0.03, vol: 0.022, type: 'highpass', freq: 7600, q: 0.7, dest, pan: -0.25 });
    }
    // Playful woodblock on off-beats
    if (!sparse && (inBar === 3 || inBar === 7)) {
      this._tone({ freq: 920, freqEnd: 760, type: 'sine', t, dur: 0.055, vol: mellow ? 0.02 : 0.032, attack: 0.002, dest, pan: -0.25 });
    }
    // Section sparkle: tiny high tick at bar starts of the variation section
    if (section === 1 && inBar === 0 && bar % 2 === 0 && !tunnel) {
      this._tone({ freq: mtof(96), type: 'sine', t, dur: 0.5, vol: 0.02, attack: 0.01, dest, pan: 0.3 });
    }
  }

  _mallet(freq, t, vol, dest, pan = 0) {
    // Marimba-ish voice: sine fundamental with quick decay + octave partial
    this._tone({ freq, type: 'sine', t, dur: 0.34, vol, attack: 0.004, dest, pan });
    this._tone({ freq: freq * 4, type: 'sine', t, dur: 0.07, vol: vol * 0.28, attack: 0.002, dest, pan });
  }

  /* ------------------------------------------------------------------ */
  /* Continuous bicycle / wind loops                                      */
  /* ------------------------------------------------------------------ */

  _startLoops() {
    if (!this.ctx || this._loops) return;
    const ctx = this.ctx;
    // Rolling tyre noise
    const rollSrc = ctx.createBufferSource();
    rollSrc.buffer = this._noiseBuffer;
    rollSrc.loop = true;
    const rollFilter = ctx.createBiquadFilter();
    rollFilter.type = 'bandpass';
    rollFilter.frequency.value = 460;
    rollFilter.Q.value = 0.9;
    const rollGain = ctx.createGain();
    rollGain.gain.value = 0.0001;
    rollSrc.connect(rollFilter);
    rollFilter.connect(rollGain);
    rollGain.connect(this.sfxGain);
    rollSrc.start();

    // Boost jet noise
    const boostSrc = ctx.createBufferSource();
    boostSrc.buffer = this._noiseBuffer;
    boostSrc.loop = true;
    const boostFilter = ctx.createBiquadFilter();
    boostFilter.type = 'bandpass';
    boostFilter.frequency.value = 1400;
    boostFilter.Q.value = 0.7;
    const boostGain = ctx.createGain();
    boostGain.gain.value = 0.0001;
    boostSrc.connect(boostFilter);
    boostFilter.connect(boostGain);
    boostGain.connect(this.sfxGain);
    boostSrc.start();

    // Police siren wail (silent until a wanted level is active nearby)
    const sirenOsc = ctx.createOscillator();
    sirenOsc.type = 'sawtooth';
    sirenOsc.frequency.value = 760;
    const sirenLfo = ctx.createOscillator();
    sirenLfo.type = 'sine';
    sirenLfo.frequency.value = 1.2;
    const sirenLfoGain = ctx.createGain();
    sirenLfoGain.gain.value = 250;
    sirenLfo.connect(sirenLfoGain);
    sirenLfoGain.connect(sirenOsc.frequency);
    const sirenFilter = ctx.createBiquadFilter();
    sirenFilter.type = 'bandpass';
    sirenFilter.frequency.value = 860;
    sirenFilter.Q.value = 1.5;
    const sirenGain = ctx.createGain();
    sirenGain.gain.value = 0.0001;
    sirenOsc.connect(sirenFilter);
    sirenFilter.connect(sirenGain);
    sirenGain.connect(this.sfxGain);
    sirenOsc.start();
    sirenLfo.start();

    // Engine rumble (two detuned oscillators through a low-pass; silent until driving)
    const engOsc1 = ctx.createOscillator();
    engOsc1.type = 'sawtooth';
    engOsc1.frequency.value = 55;
    const engOsc2 = ctx.createOscillator();
    engOsc2.type = 'square';
    engOsc2.frequency.value = 27.5;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 300;
    engFilter.Q.value = 1.2;
    const engGain = ctx.createGain();
    engGain.gain.value = 0.0001;
    engOsc1.connect(engFilter);
    engOsc2.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(this.sfxGain);
    engOsc1.start();
    engOsc2.start();

    // Rain hiss (noise → highpass/lowpass), silent until it rains
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this._noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 2400;
    rainFilter.Q.value = 0.5;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.0001;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(this.sfxGain);
    rainSrc.start();

    // Wind (speed / weather)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this._noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 520;
    windFilter.Q.value = 1.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.0001;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.sfxGain);
    windSrc.start();

    // City murmur (low traffic hum)
    const citySrc = ctx.createBufferSource();
    citySrc.buffer = this._noiseBuffer;
    citySrc.loop = true;
    const cityFilter = ctx.createBiquadFilter();
    cityFilter.type = 'lowpass';
    cityFilter.frequency.value = 360;
    const cityGain = ctx.createGain();
    cityGain.gain.value = 0.0001;
    citySrc.connect(cityFilter);
    cityFilter.connect(cityGain);
    cityGain.connect(this.sfxGain);
    citySrc.start();

    // 4.1: ocean waves (coast / pier) — low-passed noise with a slow swell
    const waveSrc = ctx.createBufferSource();
    waveSrc.buffer = this._noiseBuffer;
    waveSrc.loop = true;
    const waveFilter = ctx.createBiquadFilter();
    waveFilter.type = 'lowpass';
    waveFilter.frequency.value = 480;
    waveFilter.Q.value = 0.4;
    const waveGain = ctx.createGain();
    waveGain.gain.value = 0.0001;
    waveSrc.connect(waveFilter);
    waveFilter.connect(waveGain);
    waveGain.connect(this.sfxGain);
    waveSrc.start();

    this._loops = {
      rollSrc, rollFilter, rollGain, boostSrc, boostFilter, boostGain, sirenOsc, sirenLfo, sirenFilter, sirenGain,
      engOsc1, engOsc2, engFilter, engGain, rainSrc, rainFilter, rainGain, windSrc, windFilter, windGain, citySrc, cityFilter, cityGain,
      waveSrc, waveFilter, waveGain,
    };
    this._birdT = 3 + Math.random() * 4;
    this._ambT = 0;
    this._rainVol = 0;
    this.wavesLevel = 0;
  }

  /** Engine loop: different timbre & pitch range per vehicle type. */
  setEngine(active, type = 'car', speed01 = 0, load = 0) {
    if (!this._loops || !this.ctx) return;
    const L = this._loops;
    const t = this.ctx.currentTime;
    const profiles = {
      car: [52, 128, 210, 540, 0.05],
      sport: [64, 175, 320, 900, 0.062],
      moto: [88, 230, 480, 1400, 0.05],
      van: [44, 108, 190, 470, 0.05],
      truck: [34, 82, 140, 360, 0.066],
      bus: [30, 74, 130, 340, 0.064],
    };
    const pr = profiles[type] || profiles.car;
    const f = pr[0] + (pr[1] - pr[0]) * speed01 + load * 6;
    L.engOsc1.frequency.setTargetAtTime(f, t, 0.06);
    L.engOsc2.frequency.setTargetAtTime(f * 0.5, t, 0.06);
    L.engFilter.frequency.setTargetAtTime(pr[2] + (pr[3] - pr[2]) * speed01 + load * 180, t, 0.08);
    const vol = active && this.sfxOn ? pr[4] * (0.55 + 0.45 * load + 0.25 * speed01) : 0.0001;
    L.engGain.gain.setTargetAtTime(vol, t, 0.09);
  }

  /** Weather & environment ambience: rain, wind, city murmur, bird chirps. */
  setAmbient(dt, sky, carSpeed01 = 0, ctx = {}) {
    if (!this._loops || !this.ctx || !sky) return;
    const L = this._loops;
    const t = this.ctx.currentTime;
    const on = this.sfxOn;
    const region = ctx.region || this.region || 'city';
    const day = (sky.daylight || 0) > 0.4;
    const dry = (sky.rain || 0) < 0.25;
    const rainTarget = on ? Math.min(1.3, sky.rain || 0) * 0.085 : 0;
    this._rainVol += (rainTarget - this._rainVol) * Math.min(1, dt * 1.5);
    L.rainGain.gain.setTargetAtTime(Math.max(0.0001, this._rainVol), t, 0.25);
    const windVol = on ? 0.012 + 0.02 * (sky.wind || 0.5) + 0.045 * carSpeed01 + (sky.storm || 0) * 0.04 + (region === 'beach' || region === 'pier' ? 0.01 : 0) : 0.0001;
    L.windGain.gain.setTargetAtTime(Math.max(0.0001, windVol), t, 0.3);
    L.windFilter.frequency.setTargetAtTime(420 + 380 * (sky.wind || 0.5) + 520 * carSpeed01, t, 0.3);
    // city bed drops as you reach the coast / park / tunnel
    const cityK = region === 'beach' || region === 'pier' ? 0.3 : region === 'park' ? 0.45 : region === 'tunnel' ? 0.25 : region === 'harbor' ? 0.75 : region === 'inside' ? 0.15 : 1;
    const cityVol = on ? (0.014 + 0.006 * Math.sin(t * 0.3)) * cityK : 0.0001;
    L.cityGain.gain.setTargetAtTime(Math.max(0.0001, cityVol), t, 0.6);
    // 4.1 regional ambience: ocean swell near the beach / pier / harbor coast
    const seaK = region === 'beach' || region === 'pier' ? 1 : region === 'harbor' ? 0.38 : region === 'tunnel' || region === 'inside' ? 0 : region === 'park' ? 0.06 : 0.04;
    const waveTarget = on ? seaK * (0.05 + 0.018 * Math.sin(t * 0.55) + 0.008 * Math.sin(t * 0.21 + 1.3)) * (1 + (sky.storm || 0) * 0.8) : 0;
    this.wavesLevel += (waveTarget - this.wavesLevel) * Math.min(1, dt * (seaK > 0.5 ? 0.8 : 1.4));
    if (L.waveGain) L.waveGain.gain.setTargetAtTime(Math.max(0.0001, this.wavesLevel), t, 0.4);
    if (L.waveFilter) L.waveFilter.frequency.setTargetAtTime(380 + 160 * Math.sin(t * 0.55) + 220 * (sky.storm || 0), t, 0.4);
    // occasional birdsong during the day when it is not raining (more in the park)
    this._birdT -= dt;
    if (this._birdT <= 0) {
      const parkK = region === 'park' ? 0.55 : region === 'city' || region === 'inside' ? 1 : 1.6;
      this._birdT = (day && dry ? 3.5 + Math.random() * 5 : 6 + Math.random() * 8) * parkK;
      if (day && dry && on && region !== 'tunnel' && region !== 'inside' && region !== 'harbor') this.sfxBird?.();
    }
    // seagulls over the coast during the day
    this._gullT -= dt;
    if (this._gullT <= 0) {
      this._gullT = 5 + Math.random() * 8;
      if (on && day && dry && seaK > 0.3) this.sfxGull?.();
    }
    // distant harbor foghorn, more frequent at night / in fog / storms
    this._foghornT -= dt;
    if (this._foghornT <= 0) {
      const harborK = region === 'harbor' ? 1 : region === 'beach' || region === 'pier' ? 0.6 : region === 'city' ? 0.25 : 0;
      this._foghornT = (day ? 26 : 15) + Math.random() * 22;
      if (on && harborK > 0 && (region === 'harbor' || (sky.night || 0) > 0.4 || (sky.storm || 0) > 0.3 || (sky.rain || 0) > 0.4)) this.sfxFoghorn?.(harborK);
    }
  }

  /** 4.1: seagull cry (coast / harbor ambience). */
  sfxGull() {
    if (!this._canSfx()) return;
    const base = 1500 + Math.random() * 320;
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const f0 = base + (Math.random() - 0.5) * 120;
      this._tone({ freq: f0, freqEnd: f0 * 0.62, type: 'sine', dur: 0.22, vol: 0.028, attack: 0.02, vib: 38, vibRate: 26, pan: Math.random() * 1.4 - 0.7, delay: i * 0.2 });
      this._tone({ freq: f0 * 1.5, freqEnd: f0 * 0.9, type: 'triangle', dur: 0.16, vol: 0.01, attack: 0.02, pan: Math.random() * 1.2 - 0.6, delay: i * 0.2 });
    }
  }

  /** 4.1: distant harbor foghorn (low, warm, far away). */
  sfxFoghorn(gain = 1) {
    if (!this._canSfx()) return;
    const v = 0.05 * Math.max(0.3, Math.min(1, gain));
    this._tone({ freq: 88, freqEnd: 84, type: 'sawtooth', dur: 1.5, vol: v, attack: 0.25, filter: 'lowpass', cutoff: 320, q: 0.5, pan: -0.35 });
    this._tone({ freq: 131, freqEnd: 126, type: 'triangle', dur: 1.4, vol: v * 0.55, attack: 0.3, pan: -0.25, delay: 0.05 });
  }

  sfxBird() {
    if (!this._canSfx()) return;
    const n = 2 + Math.floor(Math.random() * 2);
    const base = 2100 + Math.random() * 900;
    for (let i = 0; i < n; i++) {
      this._tone({ freq: base + i * 140, freqEnd: base + 480 + i * 120, type: 'sine', dur: 0.09, vol: 0.022, attack: 0.012, delay: i * 0.11, pan: Math.random() * 1.2 - 0.6 });
    }
  }

  sfxSkid(intensity = 0.3) {
    if (!this._canSfx()) return;
    this._noise({ dur: 0.3, vol: 0.12 * (0.6 + intensity), type: 'bandpass', freq: 1650, freqEnd: 1100, q: 1.6, attack: 0.03 });
    this._tone({ freq: 880, freqEnd: 640, type: 'sawtooth', dur: 0.24, vol: 0.03 * (0.5 + intensity), filter: 'bandpass', cutoff: 1300, q: 2 });
  }

  sfxRefuel() {
    if (!this._canSfx()) return;
    for (let i = 0; i < 6; i++) this._tone({ freq: 320 + i * 46, type: 'triangle', dur: 0.1, vol: 0.05, delay: i * 0.09 });
    this._tone({ freq: 988, type: 'sine', dur: 0.22, vol: 0.06, delay: 0.58 });
    this._tone({ freq: 1318, type: 'sine', dur: 0.3, vol: 0.06, delay: 0.68 });
  }

  sfxRepair() {
    if (!this._canSfx()) return;
    for (let i = 0; i < 3; i++) {
      this._tone({ freq: 280, freqEnd: 160, type: 'square', dur: 0.07, vol: 0.05, delay: i * 0.14, filter: 'lowpass', cutoff: 900 });
      this._noise({ dur: 0.05, vol: 0.05, type: 'bandpass', freq: 2600, delay: i * 0.14 + 0.02 });
    }
    this._tone({ freq: 659, type: 'sine', dur: 0.16, vol: 0.05, delay: 0.48 });
    this._tone({ freq: 988, type: 'sine', dur: 0.24, vol: 0.05, delay: 0.6 });
  }

  sfxThunder(seed = 0.5) {
    if (!this._canSfx()) return;
    const d = 1.4 + seed * 1.1;
    this._noise({ dur: d, vol: 0.28, type: 'lowpass', freq: 320, freqEnd: 90, q: 0.6, attack: 0.04 });
    this._tone({ freq: 58, freqEnd: 30, type: 'sine', dur: d * 0.9, vol: 0.3, attack: 0.05 });
    this._noise({ dur: 0.3, vol: 0.16, type: 'lowpass', freq: 900, freqEnd: 200, delay: 0.12 });
  }

  sfxCoin() {
    if (!this._canSfx()) return;
    this._tone({ freq: 1318, type: 'square', dur: 0.07, vol: 0.035, filter: 'lowpass', cutoff: 5000 });
    this._tone({ freq: 1760, type: 'square', dur: 0.16, vol: 0.035, delay: 0.07, filter: 'lowpass', cutoff: 5000 });
  }

  sfxCash() {
    if (!this._canSfx()) return;
    this._tone({ freq: 1046, type: 'sine', dur: 0.1, vol: 0.05 });
    this._tone({ freq: 1318, type: 'sine', dur: 0.1, vol: 0.05, delay: 0.08 });
    this._tone({ freq: 1568, type: 'sine', dur: 0.2, vol: 0.055, delay: 0.16 });
    this._noise({ dur: 0.08, vol: 0.04, type: 'highpass', freq: 5200, delay: 0.02 });
  }

  sfxDoor() {
    if (!this._canSfx()) return;
    this._tone({ freq: 520, freqEnd: 392, type: 'triangle', dur: 0.12, vol: 0.05 });
    this._noise({ dur: 0.08, vol: 0.04, type: 'highpass', freq: 3000 });
    this._tone({ freq: 1046, type: 'sine', dur: 0.16, vol: 0.035, delay: 0.14 });
  }

  sfxEat() {
    if (!this._canSfx()) return;
    for (let i = 0; i < 3; i++) this._noise({ dur: 0.07, vol: 0.06, type: 'bandpass', freq: 1500 + i * 200, q: 1.2, delay: i * 0.13 });
    this._tone({ freq: 523, type: 'sine', dur: 0.14, vol: 0.05, delay: 0.42 });
    this._tone({ freq: 784, type: 'sine', dur: 0.22, vol: 0.05, delay: 0.54 });
  }

  sfxSplash(strength = 0.5) {
    if (!this._canSfx()) return;
    this._noise({ dur: 0.35, vol: 0.08 + 0.1 * strength, type: 'bandpass', freq: 1400, freqEnd: 600, q: 0.9, attack: 0.01 });
  }

  sfxMissionComplete() {
    if (!this._canSfx()) return;
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((f, i) => {
      this._tone({ freq: f, type: 'triangle', dur: 0.22, vol: 0.075, delay: i * 0.11 });
      this._tone({ freq: f * 2, type: 'sine', dur: 0.16, vol: 0.03, delay: i * 0.11 });
    });
    this._tone({ freq: 1568, type: 'sine', dur: 0.5, vol: 0.06, delay: 0.58 });
    this._noise({ dur: 0.5, vol: 0.03, type: 'highpass', freq: 6000, delay: 0.58 });
  }

  sfxMissionFail() {
    if (!this._canSfx()) return;
    [392, 349, 311, 262].forEach((f, i) => {
      this._tone({ freq: f, freqEnd: f * 0.94, type: 'triangle', dur: 0.24, vol: 0.07, delay: i * 0.16 });
    });
  }

  sfxSecret() {
    if (!this._canSfx()) return;
    [784, 988, 1175, 1568].forEach((f, i) => this._tone({ freq: f, type: 'sine', dur: 0.18, vol: 0.05, delay: i * 0.07 }));
  }

  /** Wailing police siren: active when wanted units are chasing, intensity 0..1 by proximity. */
  setSiren(active, intensity = 0) {
    if (!this._loops || !this.ctx) return;
    const t = this.ctx.currentTime;
    const vol = active && this.sfxOn ? 0.016 + 0.04 * intensity : 0.0001;
    this._loops.sirenGain.gain.setTargetAtTime(vol, t, 0.22);
    this._loops.sirenFilter.frequency.setTargetAtTime(820 + 300 * intensity, t, 0.3);
    this._loops.sirenLfo.frequency.setTargetAtTime(1.05 + 0.35 * intensity, t, 0.3);
  }

  /**
   * Update cycling ambience. speed01 0..1, boost01 0..1, active = riding.
   */
  setRiding(active, speed01, boost01 = 0) {
    if (!this._loops || !this.ctx) return;
    const t = this.ctx.currentTime;
    const roll = active && this.sfxOn ? 0.015 + 0.05 * speed01 : 0.0001;
    const jet = active && this.sfxOn ? 0.11 * boost01 : 0.0001;
    this._loops.rollGain.gain.setTargetAtTime(roll, t, 0.12);
    this._loops.boostGain.gain.setTargetAtTime(jet, t, 0.08);
    this._loops.rollFilter.frequency.setTargetAtTime(360 + speed01 * 760, t, 0.15);
    this._loops.boostFilter.frequency.setTargetAtTime(900 + boost01 * 1700, t, 0.12);
  }

  /* ------------------------------------------------------------------ */
  /* Sound effects                                                        */
  /* ------------------------------------------------------------------ */

  _canSfx() {
    return Boolean(this.ctx && this.sfxOn && this.ctx.state === 'running');
  }

  sfxClick() {
    if (!this._canSfx()) return;
    this._tone({ freq: 640, freqEnd: 900, type: 'sine', dur: 0.075, vol: 0.07, attack: 0.004 });
    this._noise({ dur: 0.025, vol: 0.025, type: 'highpass', freq: 3500 });
  }

  sfxButton() {
    if (!this._canSfx()) return;
    this._tone({ freq: 540, freqEnd: 720, type: 'triangle', dur: 0.09, vol: 0.085, attack: 0.004 });
    this._tone({ freq: 1080, type: 'sine', dur: 0.12, vol: 0.035, attack: 0.004, delay: 0.035 });
  }

  sfxBell() {
    if (!this._canSfx()) return;
    const ding = (delay) => {
      const partials = [
        [2093, 0.075, 0.55],
        [3136, 0.045, 0.42],
        [4186, 0.03, 0.32],
        [1046, 0.04, 0.5],
      ];
      for (const [f, vol, dur] of partials) {
        this._tone({ freq: f, type: 'sine', dur, vol, attack: 0.002, delay });
        this._tone({ freq: f * 1.008, type: 'sine', dur: dur * 0.8, vol: vol * 0.45, attack: 0.002, delay, pan: 0.15 });
      }
    };
    ding(0);
    ding(0.13);
  }

  sfxCollect(type = 'small') {
    if (!this._canSfx()) return;
    if (type === 'small') {
      const base = 880 + Math.random() * 70;
      this._tone({ freq: base, freqEnd: base * 1.35, type: 'sine', dur: 0.11, vol: 0.11, attack: 0.004 });
      this._tone({ freq: base * 1.5, freqEnd: base * 2.0, type: 'triangle', dur: 0.14, vol: 0.07, attack: 0.004, delay: 0.055 });
      this._noise({ dur: 0.035, vol: 0.025, type: 'highpass', freq: 5000, delay: 0.02 });
    } else if (type === 'golden') {
      const notes = [1046.5, 1318.5, 1568, 2093];
      notes.forEach((f, i) => {
        this._tone({ freq: f, type: 'sine', dur: 0.28, vol: 0.095, attack: 0.004, delay: i * 0.055, pan: (i - 1.5) * 0.12 });
        this._tone({ freq: f * 2, type: 'sine', dur: 0.16, vol: 0.03, attack: 0.003, delay: i * 0.055, pan: (i - 1.5) * 0.12 });
      });
      this._noise({ dur: 0.25, vol: 0.03, type: 'highpass', freq: 6500, delay: 0.05 });
    } else {
      const notes = [784, 988, 1175, 1568, 1976, 2349];
      notes.forEach((f, i) => {
        this._tone({ freq: f, type: 'triangle', dur: 0.34, vol: 0.095, attack: 0.004, delay: i * 0.06, pan: Math.sin(i) * 0.3 });
        this._tone({ freq: f * 2, type: 'sine', dur: 0.28, vol: 0.05, attack: 0.003, delay: i * 0.06 + 0.01, pan: Math.sin(i) * 0.3 });
      });
      this._noise({ dur: 0.45, vol: 0.04, type: 'highpass', freq: 5200, delay: 0.08 });
      this._tone({ freq: 2637, type: 'sine', dur: 0.75, vol: 0.055, attack: 0.006, delay: 0.38 });
    }
  }

  sfxPowerUp(type = 'shield') {
    if (!this._canSfx()) return;
    if (type === 'shield') {
      const notes = [523, 659, 784, 1046, 1318];
      notes.forEach((f, i) => {
        this._tone({ freq: f, type: 'sine', dur: 0.42, vol: 0.075, attack: 0.008, delay: i * 0.04 });
        this._tone({ freq: f * 1.005, type: 'triangle', dur: 0.3, vol: 0.04, attack: 0.008, delay: i * 0.04 });
      });
      this._noise({ dur: 0.35, vol: 0.035, type: 'highpass', freq: 5000, freqEnd: 8000 });
    } else if (type === 'magnet') {
      for (let i = 0; i < 4; i++) {
        this._tone({ freq: 420 + i * 130, freqEnd: 640 + i * 130, type: 'triangle', dur: 0.13, vol: 0.085, attack: 0.008, delay: i * 0.07, vib: 22, vibRate: 16 });
      }
      this._tone({ freq: 880, type: 'sine', dur: 0.35, vol: 0.05, attack: 0.01, delay: 0.32 });
    } else if (type === 'boost') {
      this.sfxBoost();
    } else {
      // banana peel: cheeky slide + splat
      this._tone({ freq: 300, freqEnd: 760, type: 'triangle', dur: 0.16, vol: 0.09, attack: 0.01 });
      this._tone({ freq: 760, freqEnd: 180, type: 'sawtooth', dur: 0.36, vol: 0.075, attack: 0.01, delay: 0.12, filter: 'lowpass', cutoff: 1500, cutoffEnd: 600 });
      this._noise({ dur: 0.16, vol: 0.06, type: 'bandpass', freq: 720, q: 1.2, delay: 0.3 });
    }
  }

  sfxBoost() {
    if (!this._canSfx()) return;
    this._noise({ dur: 0.65, vol: 0.16, type: 'bandpass', freq: 300, freqEnd: 2400, q: 0.9, attack: 0.08 });
    this._tone({ freq: 170, freqEnd: 760, type: 'sawtooth', dur: 0.5, vol: 0.07, attack: 0.04, filter: 'lowpass', cutoff: 320, cutoffEnd: 1700 });
    this._tone({ freq: 520, freqEnd: 1560, type: 'square', dur: 0.38, vol: 0.035, attack: 0.03, filter: 'lowpass', cutoff: 700, cutoffEnd: 2600, delay: 0.06 });
    this._tone({ freq: 1568, type: 'sine', dur: 0.35, vol: 0.05, attack: 0.005, delay: 0.38 });
  }

  sfxHorn(duration = 0.28, low = false, pan = 0, force = false, kind = '') {
    if (!this.ctx || !this.sfxOn) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (!force && now - this._lastHornTime < 0.55) return;
    this._lastHornTime = now;
    let f1 = low ? 233 : 392;
    let f2 = low ? 294 : 494;
    if (kind === 'moto') { f1 = 587; f2 = 740; }
    else if (kind === 'sport') { f1 = 440; f2 = 554; }
    else if (kind === 'truck' || kind === 'bus') { f1 = 196; f2 = 247; }
    else if (kind === 'van') { f1 = 262; f2 = 330; }
    for (const f of [f1, f2]) {
      this._tone({ freq: f, type: 'sawtooth', dur: duration, vol: 0.065, attack: 0.015, pan, filter: 'lowpass', cutoff: 1700, q: 0.7 });
      this._tone({ freq: f * 1.004, type: 'square', dur: duration, vol: 0.028, attack: 0.02, pan, filter: 'lowpass', cutoff: 1200, q: 0.6 });
    }
  }

  sfxCrash() {
    if (!this._canSfx()) return;
    // Thump
    this._tone({ freq: 150, freqEnd: 38, type: 'sine', dur: 0.34, vol: 0.36, attack: 0.004 });
    // Noise crunch
    this._noise({ dur: 0.42, vol: 0.3, type: 'lowpass', freq: 2400, freqEnd: 260, q: 0.6, attack: 0.004 });
    this._noise({ dur: 0.16, vol: 0.16, type: 'bandpass', freq: 1400, q: 0.8 });
    // Metallic clank + comic boing
    this._tone({ freq: 780, freqEnd: 420, type: 'triangle', dur: 0.28, vol: 0.1, attack: 0.003, vib: 34, vibRate: 19 });
    this._tone({ freq: 1320, freqEnd: 960, type: 'square', dur: 0.14, vol: 0.04, attack: 0.002, delay: 0.02, filter: 'lowpass', cutoff: 2000 });
  }

  sfxShieldBlock() {
    if (!this._canSfx()) return;
    this._tone({ freq: 620, freqEnd: 1860, type: 'sine', dur: 0.22, vol: 0.16, attack: 0.003 });
    this._tone({ freq: 1860, freqEnd: 2480, type: 'triangle', dur: 0.36, vol: 0.09, attack: 0.003, delay: 0.04 });
    this._noise({ dur: 0.3, vol: 0.1, type: 'highpass', freq: 3200, freqEnd: 6200 });
    this._tone({ freq: 110, freqEnd: 55, type: 'sine', dur: 0.2, vol: 0.2, attack: 0.004 });
  }

  sfxBananaSkid() {
    if (!this._canSfx()) return;
    this._tone({ freq: 980, freqEnd: 260, type: 'sine', dur: 0.55, vol: 0.09, attack: 0.02, vib: 28, vibRate: 7 });
    this._noise({ dur: 0.5, vol: 0.07, type: 'bandpass', freq: 1900, freqEnd: 700, q: 1.3, attack: 0.03 });
  }

  sfxJump() {
    if (!this._canSfx()) return;
    this._tone({ freq: 290, freqEnd: 760, type: 'triangle', dur: 0.24, vol: 0.13, attack: 0.008 });
    this._tone({ freq: 580, freqEnd: 1320, type: 'sine', dur: 0.2, vol: 0.07, attack: 0.006, delay: 0.03 });
    this._noise({ dur: 0.2, vol: 0.07, type: 'bandpass', freq: 700, freqEnd: 2100, q: 0.9, attack: 0.03 });
  }

  sfxLand() {
    if (!this._canSfx()) return;
    this._tone({ freq: 150, freqEnd: 55, type: 'sine', dur: 0.16, vol: 0.16, attack: 0.004 });
    this._noise({ dur: 0.12, vol: 0.09, type: 'lowpass', freq: 900, freqEnd: 260, q: 0.7 });
    this._tone({ freq: 210, freqEnd: 130, type: 'triangle', dur: 0.12, vol: 0.06, attack: 0.004, delay: 0.02 });
  }

  sfxStunt() {
    if (!this._canSfx()) return;
    const notes = [987.8, 1318.5, 1760];
    notes.forEach((f, i) => {
      this._tone({ freq: f, type: 'triangle', dur: 0.22, vol: 0.08, attack: 0.004, delay: i * 0.055, pan: (i - 1) * 0.2 });
      this._tone({ freq: f * 2, type: 'sine', dur: 0.16, vol: 0.03, attack: 0.003, delay: i * 0.055 });
    });
    this._noise({ dur: 0.25, vol: 0.03, type: 'highpass', freq: 5200, delay: 0.04 });
  }

  sfxLap() {
    if (!this._canSfx()) return;
    const notes = [1046.5, 1318.5, 1568, 2093];
    notes.forEach((f, i) => {
      this._tone({ freq: f, type: 'triangle', dur: 0.36, vol: 0.085, attack: 0.006, delay: i * 0.075, pan: (i - 1.5) * 0.15 });
      this._tone({ freq: f, type: 'sine', dur: 0.5, vol: 0.05, attack: 0.006, delay: i * 0.075 });
    });
  }

  sfxStart() {
    if (!this._canSfx()) return;
    const seq = [
      [523.25, 0.0, 0.16],
      [659.25, 0.11, 0.16],
      [783.99, 0.22, 0.18],
      [1046.5, 0.34, 0.5],
    ];
    seq.forEach(([f, d, dur], i) => {
      this._tone({ freq: f, type: 'triangle', dur, vol: 0.11, attack: 0.008, delay: d });
      this._tone({ freq: f, type: 'square', dur: dur * 0.7, vol: 0.03, attack: 0.008, delay: d, filter: 'lowpass', cutoff: 2200 });
      if (i === seq.length - 1) {
        this._tone({ freq: f * 1.5, type: 'sine', dur: 0.6, vol: 0.055, attack: 0.006, delay: d + 0.03 });
        this._tone({ freq: f * 2, type: 'sine', dur: 0.45, vol: 0.035, attack: 0.006, delay: d + 0.03 });
      }
    });
    this._noise({ dur: 0.4, vol: 0.035, type: 'highpass', freq: 6200, delay: 0.34 });
  }

  sfxGameOver() {
    if (!this._canSfx()) return;
    // Comic descending "wah-wah-wah-waaah"
    const seq = [
      [392, 0.0, 0.22],
      [349.2, 0.22, 0.22],
      [311.1, 0.44, 0.24],
      [261.6, 0.68, 0.62],
    ];
    seq.forEach(([f, d, dur], i) => {
      const vib = i === 3 ? 14 : 0;
      this._tone({ freq: f, type: 'sawtooth', dur, vol: 0.095, attack: 0.02, delay: d, filter: 'lowpass', cutoff: i === 3 ? 900 : 1300, q: 1.4, vib, vibRate: 6.5 });
      this._tone({ freq: f, type: 'triangle', dur, vol: 0.075, attack: 0.02, delay: d });
    });
    this._noise({ dur: 0.5, vol: 0.05, type: 'lowpass', freq: 700, freqEnd: 200, delay: 0.68 });
  }

  sfxNewRecord() {
    if (!this._canSfx()) return;
    const notes = [784, 988, 1175, 1568, 1976, 2349];
    notes.forEach((f, i) => {
      this._tone({ freq: f, type: 'triangle', dur: 0.42, vol: 0.085, attack: 0.005, delay: i * 0.065 });
      this._tone({ freq: f, type: 'sine', dur: 0.5, vol: 0.045, attack: 0.005, delay: i * 0.065 });
    });
    this._noise({ dur: 0.6, vol: 0.035, type: 'highpass', freq: 6000, delay: 0.1 });
  }

  /** Crime / wanted-level stinger: two punchy low brass blips + alarm shimmer. */
  sfxWanted() {
    if (!this._canSfx()) return;
    this._tone({ freq: 196, freqEnd: 185, type: 'sawtooth', dur: 0.16, vol: 0.1, attack: 0.004, filter: 'lowpass', cutoff: 900 });
    this._tone({ freq: 233, freqEnd: 220, type: 'sawtooth', dur: 0.22, vol: 0.1, attack: 0.004, delay: 0.14, filter: 'lowpass', cutoff: 1100 });
    this._tone({ freq: 1046, type: 'square', dur: 0.07, vol: 0.04, delay: 0.02, filter: 'lowpass', cutoff: 2400 });
    this._tone({ freq: 1318, type: 'square', dur: 0.07, vol: 0.035, delay: 0.12, filter: 'lowpass', cutoff: 2600 });
  }

  /**
   * Melee attack: short swing whoosh, then impact when `hit` is true.
   * `weapon` selects the timbre — fists (default, original punch), bat
   * (low woody thunk), crowbar (ringing metal clang + echo) or stunRod
   * (electric buzz + crackle). Unknown ids fall back to fists.
   */
  sfxPunch(hit = true, weapon = 'fists') {
    if (!this._canSfx()) return;
    const w = weapon === 'bat' || weapon === 'crowbar' || weapon === 'stunRod' ? weapon : 'fists';

    if (!hit) {
      // Per-weapon short whiff (no impact).
      if (w === 'bat') {
        this._noise({ dur: 0.13, vol: 0.085, type: 'bandpass', freq: 820, freqEnd: 260, q: 0.9 });
      } else if (w === 'crowbar') {
        this._noise({ dur: 0.11, vol: 0.075, type: 'bandpass', freq: 2200, freqEnd: 760, q: 1.2 });
        this._tone({ freq: 1480, freqEnd: 920, type: 'triangle', dur: 0.09, vol: 0.016, attack: 0.006 });
      } else if (w === 'stunRod') {
        this._noise({ dur: 0.09, vol: 0.06, type: 'bandpass', freq: 2800, freqEnd: 1100, q: 1.4 });
        this._tone({ freq: 520, freqEnd: 760, type: 'square', dur: 0.07, vol: 0.02, attack: 0.004, filter: 'lowpass', cutoff: 2000, vib: 70, vibRate: 36 });
      } else {
        this._noise({ dur: 0.09, vol: 0.1, type: 'bandpass', freq: 1500, freqEnd: 500, q: 0.8 });
      }
      return;
    }

    if (w === 'bat') {
      // Baseball bat: low woody thunk.
      this._noise({ dur: 0.08, vol: 0.07, type: 'bandpass', freq: 900, freqEnd: 320, q: 0.8 });
      this._tone({ freq: 150, freqEnd: 62, type: 'triangle', dur: 0.18, vol: 0.24, attack: 0.003, filter: 'lowpass', cutoff: 520 });
      this._tone({ freq: 340, freqEnd: 170, type: 'square', dur: 0.055, vol: 0.06, attack: 0.002, filter: 'lowpass', cutoff: 900 });
      this._noise({ dur: 0.1, vol: 0.17, type: 'lowpass', freq: 680, freqEnd: 260, delay: 0.008 });
    } else if (w === 'crowbar') {
      // Crowbar: sharp metal clang + ringing overtones with a short echo.
      this._noise({ dur: 0.07, vol: 0.07, type: 'bandpass', freq: 1800, freqEnd: 700, q: 1.0 });
      this._noise({ dur: 0.06, vol: 0.15, type: 'bandpass', freq: 3400, freqEnd: 1600, q: 2.2 });
      this._tone({ freq: 1240, type: 'square', dur: 0.09, vol: 0.06, attack: 0.002, filter: 'lowpass', cutoff: 3600 });
      this._tone({ freq: 1860, freqEnd: 1560, type: 'triangle', dur: 0.34, vol: 0.08, attack: 0.002 });
      this._tone({ freq: 2680, type: 'sine', dur: 0.26, vol: 0.04, attack: 0.002, delay: 0.01 });
      this._tone({ freq: 920, freqEnd: 760, type: 'sine', dur: 0.42, vol: 0.028, attack: 0.004, delay: 0.04 });
      this._tone({ freq: 1860, freqEnd: 1560, type: 'triangle', dur: 0.22, vol: 0.026, attack: 0.004, delay: 0.09 });
      this._tone({ freq: 190, freqEnd: 70, type: 'triangle', dur: 0.12, vol: 0.16, attack: 0.003, filter: 'lowpass', cutoff: 600 });
    } else if (w === 'stunRod') {
      // Stun rod: electric buzz + crackling sparks.
      this._noise({ dur: 0.07, vol: 0.06, type: 'bandpass', freq: 2200, freqEnd: 900, q: 1.0 });
      this._tone({ freq: 140, freqEnd: 96, type: 'sawtooth', dur: 0.16, vol: 0.1, attack: 0.002, filter: 'lowpass', cutoff: 1400, vib: 46, vibRate: 38 });
      this._tone({ freq: 1560, freqEnd: 620, type: 'square', dur: 0.12, vol: 0.055, attack: 0.002, filter: 'lowpass', cutoff: 3200, vib: 280, vibRate: 52 });
      this._noise({ dur: 0.045, vol: 0.13, type: 'highpass', freq: 4200 });
      this._noise({ dur: 0.04, vol: 0.095, type: 'bandpass', freq: 5200, q: 2.6, delay: 0.07 });
      this._noise({ dur: 0.035, vol: 0.07, type: 'bandpass', freq: 3800, q: 2.6, delay: 0.14 });
    } else {
      // Fists: original punch whoosh + thud.
      this._noise({ dur: 0.09, vol: 0.1, type: 'bandpass', freq: 1500, freqEnd: 500, q: 0.8 });
      this._tone({ freq: 190, freqEnd: 70, type: 'triangle', dur: 0.14, vol: 0.2, attack: 0.003, filter: 'lowpass', cutoff: 700 });
      this._noise({ dur: 0.08, vol: 0.16, type: 'lowpass', freq: 900, delay: 0.01 });
    }
  }

  /**
   * 4.8 slingshot: elastic band twang + stone zipping through the air.
   * When `hit` is true, adds a crisp stone slap + short low thud on impact.
   */
  sfxSlingshot(hit = true) {
    if (!this._canSfx()) return;
    // Band release: wobbling low twang + rising string snap.
    this._tone({ freq: 300, freqEnd: 175, type: 'triangle', dur: 0.09, vol: 0.085, attack: 0.002, vib: 55, vibRate: 38 });
    this._tone({ freq: 720, freqEnd: 1280, type: 'sine', dur: 0.06, vol: 0.045, attack: 0.001 });
    // Stone cutting through the air.
    this._noise({ dur: 0.11, vol: 0.075, type: 'bandpass', freq: 2600, freqEnd: 900, q: 1.2, attack: 0.004 });
    if (!hit) return;
    // Impact: crisp slap + brief crack + soft thud.
    this._noise({ dur: 0.05, vol: 0.15, type: 'bandpass', freq: 3400, freqEnd: 1500, q: 2.2, delay: 0.012 });
    this._tone({ freq: 1040, freqEnd: 480, type: 'square', dur: 0.04, vol: 0.05, attack: 0.002, delay: 0.012, filter: 'lowpass', cutoff: 2800 });
    this._tone({ freq: 170, freqEnd: 64, type: 'triangle', dur: 0.11, vol: 0.13, attack: 0.003, delay: 0.012, filter: 'lowpass', cutoff: 600 });
  }

  /**
   * 4.10 boomerang: `kind` selects the cue —
   *   'throw' (default): spinning whoosh as it leaves the hand;
   *   'hit': woody / hard knock when it clips a thug;
   *   'catch': short wooden clack when it is caught back.
   * Unknown kinds fall back to 'throw'.
   */
  sfxBoomerang(kind = 'throw') {
    if (!this._canSfx()) return;
    const k = kind === 'hit' || kind === 'catch' ? kind : 'throw';

    if (k === 'hit') {
      // Wooden / hard knock: brief crack + low woody body + soft thud.
      this._noise({ dur: 0.06, vol: 0.08, type: 'bandpass', freq: 1400, freqEnd: 500, q: 1.0 });
      this._tone({ freq: 260, freqEnd: 120, type: 'triangle', dur: 0.12, vol: 0.2, attack: 0.002, filter: 'lowpass', cutoff: 900 });
      this._tone({ freq: 640, freqEnd: 320, type: 'square', dur: 0.045, vol: 0.05, attack: 0.002, filter: 'lowpass', cutoff: 1500 });
      this._noise({ dur: 0.07, vol: 0.14, type: 'lowpass', freq: 900, freqEnd: 300, delay: 0.006 });
      return;
    }

    if (k === 'catch') {
      // Catch: short crisp "clack" into the palm + tiny wooden tail.
      this._noise({ dur: 0.035, vol: 0.1, type: 'bandpass', freq: 1900, freqEnd: 900, q: 1.8 });
      this._tone({ freq: 420, freqEnd: 260, type: 'triangle', dur: 0.075, vol: 0.12, attack: 0.002, filter: 'lowpass', cutoff: 1100 });
      this._noise({ dur: 0.05, vol: 0.07, type: 'lowpass', freq: 700, delay: 0.012 });
      return;
    }

    // Throw: rotating blade whoosh — swirling air + wobbling spin tone.
    this._noise({ dur: 0.3, vol: 0.1, type: 'bandpass', freq: 520, freqEnd: 1500, q: 1.1, attack: 0.03 });
    this._noise({ dur: 0.22, vol: 0.06, type: 'bandpass', freq: 1800, freqEnd: 700, q: 1.6, attack: 0.02, delay: 0.05 });
    this._tone({ freq: 240, freqEnd: 360, type: 'triangle', dur: 0.26, vol: 0.035, attack: 0.03, vib: 38, vibRate: 22, filter: 'lowpass', cutoff: 900 });
  }

  /** Car explosion: deep boom + crackling noise tail. */
  sfxExplosion() {
    if (!this._canSfx()) return;
    this._tone({ freq: 110, freqEnd: 34, type: 'sine', dur: 0.7, vol: 0.32, attack: 0.004 });
    this._tone({ freq: 72, freqEnd: 28, type: 'square', dur: 0.5, vol: 0.12, attack: 0.004, filter: 'lowpass', cutoff: 420 });
    this._noise({ dur: 0.75, vol: 0.34, type: 'lowpass', freq: 2400, freqEnd: 260 });
    this._noise({ dur: 0.3, vol: 0.12, type: 'highpass', freq: 3200, delay: 0.04 });
  }

  /**
   * 4.4: carnival firework burst — low boom + airy pop + crackling tail.
   * One-shot nodes auto-stop; safe no-op when locked / sfx off; throttled against spam.
   */
  sfxFirework(gain = 1) {
    if (!this._canSfx()) return;
    const now = this.ctx.currentTime;
    if (now - this._lastFireworkTime < 0.12) return;
    this._lastFireworkTime = now;
    const v = Math.max(0.2, Math.min(1.2, Number.isFinite(gain) ? gain : 1));
    const seed = Math.random();
    // low boom (shell report)
    this._tone({ freq: 118 + seed * 34, freqEnd: 34, type: 'sine', dur: 0.62, vol: 0.26 * v, attack: 0.004 });
    this._tone({ freq: 64, freqEnd: 28, type: 'triangle', dur: 0.5, vol: 0.11 * v, attack: 0.004, filter: 'lowpass', cutoff: 280, q: 0.6 });
    // airy burst noise
    this._noise({ dur: 0.42, vol: 0.17 * v, type: 'bandpass', freq: 1700 + seed * 900, freqEnd: 420, q: 0.7, attack: 0.006 });
    this._noise({ dur: 0.16, vol: 0.1 * v, type: 'highpass', freq: 2600, attack: 0.002 });
    // crackling tail: short bright pops trailing off
    for (let i = 0; i < 5; i++) {
      this._noise({
        dur: 0.05,
        vol: (0.055 - i * 0.007) * v,
        type: 'bandpass',
        freq: 3600 + Math.random() * 2200,
        q: 2.6,
        delay: 0.24 + i * 0.09 + Math.random() * 0.05,
      });
    }
    // faint sparkle shimmer
    this._tone({ freq: 1760 + seed * 420, freqEnd: 1180, type: 'sine', dur: 0.3, vol: 0.022 * v, attack: 0.01, delay: 0.05, pan: seed * 0.6 - 0.3 });
  }

  sfxHazardHit() {
    if (!this._canSfx()) return;
    this._noise({ dur: 0.3, vol: 0.24, type: 'bandpass', freq: 1600, freqEnd: 420, q: 1.0 });
    this._tone({ freq: 240, freqEnd: 70, type: 'square', dur: 0.22, vol: 0.1, attack: 0.004, filter: 'lowpass', cutoff: 900 });
    this._tone({ freq: 880, freqEnd: 520, type: 'triangle', dur: 0.2, vol: 0.07, attack: 0.003, vib: 30, vibRate: 22 });
  }
}
