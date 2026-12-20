import { formatTime } from '../utils/math.js';
import { hydrateIcons } from './icons.js';

const $ = (id) => document.getElementById(id);

export class PauseMenu {
  constructor({ onResume, onRestart, onHome, onOpenProfile, onOpenMissions, onToggleMusic, onToggleSfx, onOpenSettings, audio }) {
    this.el = $('pause-screen');
    this.audio = audio;
    this.els = {
      level: $('pause-level'),
      coins: $('pause-coins'),
      time: $('pause-time'),
      music: $('pause-music'),
      sfx: $('pause-sfx'),
    };
    hydrateIcons(this.el);

    $('btn-resume').addEventListener('click', () => {
      this.audio?.sfxButton();
      onResume?.();
    });
    $('btn-restart').addEventListener('click', () => {
      this.audio?.sfxButton();
      onRestart?.();
    });
    $('btn-home').addEventListener('click', () => {
      this.audio?.sfxClick();
      onHome?.();
    });
    this.els.music.addEventListener('click', () => {
      onToggleMusic?.();
      this.audio?.sfxClick();
    });
    this.els.sfx.addEventListener('click', () => {
      onToggleSfx?.();
      this.audio?.sfxClick();
    });
    $('pause-settings').addEventListener('click', () => {
      this.audio?.sfxClick();
      onOpenSettings?.();
    });
    $('pause-profile')?.addEventListener('click', () => {
      this.audio?.sfxClick();
      onOpenProfile?.();
    });
    $('pause-missions')?.addEventListener('click', () => {
      this.audio?.sfxClick();
      onOpenMissions?.();
    });
  }

  sync(settings) {
    if (!settings) return;
    const musicOn = Boolean(settings.music);
    this.els.music.classList.toggle('on', musicOn);
    this.els.music.classList.toggle('off', !musicOn);
    this.els.music.querySelector('b').textContent = musicOn ? '开' : '关';
    this.els.music.setAttribute('aria-pressed', musicOn ? 'true' : 'false');
    const sfxOn = Boolean(settings.sfx);
    this.els.sfx.classList.toggle('on', sfxOn);
    this.els.sfx.classList.toggle('off', !sfxOn);
    this.els.sfx.querySelector('b').textContent = sfxOn ? '开' : '关';
    this.els.sfx.setAttribute('aria-pressed', sfxOn ? 'true' : 'false');
  }

  show({ level = 1, coins = 0, time = 0, settings } = {}) {
    if (this.els.level) this.els.level.textContent = `Lv.${Math.max(1, Math.round(Number(level) || 1))}`;
    if (this.els.coins) this.els.coins.textContent = `¥${Math.max(0, Math.round(Number(coins) || 0))}`;
    if (this.els.time) this.els.time.textContent = formatTime(time);
    if (settings) this.sync(settings);
    this.el.classList.add('visible');
    this.el.setAttribute('aria-hidden', 'false');
  }

  hide() {
    this.el.classList.remove('visible');
    this.el.setAttribute('aria-hidden', 'true');
  }
}
