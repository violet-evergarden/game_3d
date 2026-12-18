import { hydrateIcons } from './icons.js';

const $ = (id) => document.getElementById(id);

/** Settings + How-to-play modal dialogs. */
export class Modals {
  constructor({ settings, onChange, onResetRecord, audio }) {
    this.settings = settings;
    this.onChange = onChange;
    this.onResetRecord = onResetRecord;
    this.audio = audio;
    this.current = null;
    this._resetArmed = false;
    this._resetTimer = null;

    this.settingsEl = $('settings-modal');
    this.helpEl = $('help-modal');
    this.app = $('app');
    hydrateIcons(this.settingsEl);
    hydrateIcons(this.helpEl);

    // Close buttons + backdrop clicks
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio?.sfxClick();
        this.close();
      });
    });
    [this.settingsEl, this.helpEl].forEach((overlay) => {
      overlay.addEventListener('pointerdown', (e) => {
        if (e.target === overlay) this.close();
      });
    });

    // Toggles
    $('set-music').addEventListener('click', () => this._toggle('music'));
    $('set-sfx').addEventListener('click', () => this._toggle('sfx'));
    $('set-lefty').addEventListener('click', () => this._toggle('leftHanded'));

    // Quality segmented control
    this.qualityBtns = Array.from(document.querySelectorAll('#set-quality button'));
    this.qualityBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.quality;
        if (this.settings.quality === q) return;
        this.settings.quality = q;
        this.sync();
        this.audio?.sfxClick();
        this.onChange?.({ ...this.settings }, 'quality');
      });
    });

    // Reset high score (two-step confirmation)
    this.resetBtn = $('btn-reset-record');
    this.resetBtn.addEventListener('click', () => {
      this.audio?.sfxClick();
      if (!this._resetArmed) {
        this._resetArmed = true;
        this.resetBtn.textContent = '再点一次确认清除';
        this.resetBtn.classList.add('armed');
        clearTimeout(this._resetTimer);
        this._resetTimer = setTimeout(() => this._disarmReset(), 2600);
      } else {
        this._disarmReset();
        this.onResetRecord?.();
        this.resetBtn.textContent = '已清除最高分';
        setTimeout(() => {
          this.resetBtn.textContent = '清除最高分记录';
        }, 1800);
      }
    });

    this.sync();
  }

  _disarmReset() {
    this._resetArmed = false;
    clearTimeout(this._resetTimer);
    this.resetBtn.textContent = '清除最高分记录';
    this.resetBtn.classList.remove('armed');
  }

  _toggle(key) {
    this.settings[key] = !this.settings[key];
    this.sync();
    this.audio?.sfxClick();
    this.onChange?.({ ...this.settings }, key);
  }

  sync() {
    const s = this.settings;
    const setSwitch = (id, on) => {
      const el = $(id);
      el.setAttribute('aria-checked', on ? 'true' : 'false');
      el.classList.toggle('on', Boolean(on));
    };
    setSwitch('set-music', s.music);
    setSwitch('set-sfx', s.sfx);
    setSwitch('set-lefty', s.leftHanded);
    this.qualityBtns.forEach((b) => b.classList.toggle('active', b.dataset.quality === s.quality));
  }

  open(name) {
    this.close(true);
    const el = name === 'settings' ? this.settingsEl : this.helpEl;
    if (!el) return;
    this.current = name;
    this.sync();
    el.classList.add('visible');
    el.setAttribute('aria-hidden', 'false');
    this.app.classList.add('modal-open');
  }

  close(silent = false) {
    if (!this.current) return;
    const el = this.current === 'settings' ? this.settingsEl : this.helpEl;
    el.classList.remove('visible');
    el.setAttribute('aria-hidden', 'true');
    this.app.classList.remove('modal-open');
    this.current = null;
    if (!silent) this._disarmReset();
  }

  isOpen() {
    return this.current !== null;
  }
}
