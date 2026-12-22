import { hydrateIcons } from './icons.js';

const $ = (id) => document.getElementById(id);

/** Settings + How-to-play modal dialogs. */
export class Modals {
  constructor({ settings, onChange, audio }) {
    this.settings = settings;
    this.onChange = onChange;
    this.audio = audio;
    this.current = null;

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
      overlay?.addEventListener('pointerdown', (e) => {
        if (e.target === overlay) this.close();
      });
    });

    // Toggles
    $('set-music')?.addEventListener('click', () => this._toggle('music'));
    $('set-sfx')?.addEventListener('click', () => this._toggle('sfx'));
    $('set-lefty')?.addEventListener('click', () => this._toggle('leftHanded'));
    $('set-lowhp')?.addEventListener('click', () => this._toggle('lowHpFx'));
    $('set-steady')?.addEventListener('click', () => this._toggle('steadyCamera'));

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

    // 4.17 camera shake segmented control
    this.shakeBtns = Array.from(document.querySelectorAll('#set-camera-shake button'));
    this.shakeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const v = btn.dataset.shake;
        if (this.settings.cameraShake === v) return;
        this.settings.cameraShake = v;
        this.sync();
        this.audio?.sfxClick();
        this.onChange?.({ ...this.settings }, 'cameraShake');
      });
    });

    this.sync();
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
      if (!el) return;
      el.setAttribute('aria-checked', on ? 'true' : 'false');
      el.classList.toggle('on', Boolean(on));
    };
    setSwitch('set-music', s.music);
    setSwitch('set-sfx', s.sfx);
    setSwitch('set-lefty', s.leftHanded);
    setSwitch('set-lowhp', s.lowHpFx !== false);
    setSwitch('set-steady', s.steadyCamera === true);
    this.qualityBtns.forEach((b) => b.classList.toggle('active', b.dataset.quality === s.quality));
    this.shakeBtns?.forEach((b) => b.classList.toggle('active', b.dataset.shake === (s.cameraShake || 'standard')));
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
    el?.classList.remove('visible');
    el?.setAttribute('aria-hidden', 'true');
    this.app.classList.remove('modal-open');
    this.current = null;
  }

  isOpen() {
    return this.current !== null;
  }
}
