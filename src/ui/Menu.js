import { hydrateIcons } from './icons.js';

const $ = (id) => document.getElementById(id);

/** Home screen: logo, pelican hero (3D behind), CTA buttons, best score, sound toggles. */
export class Menu {
  constructor({ onStart, onToggleMusic, onToggleSfx, onOpenSettings, onOpenHelp, audio }) {
    this.el = $('menu-screen');
    this.bestEl = $('menu-best');
    this.musicBtn = $('menu-music');
    this.sfxBtn = $('menu-sfx');
    this.audio = audio;

    $('btn-start').addEventListener('click', () => {
      this.audio?.sfxButton();
      onStart?.();
    });
    $('btn-howto').addEventListener('click', () => {
      this.audio?.sfxClick();
      onOpenHelp?.();
    });
    $('menu-settings').addEventListener('click', () => {
      this.audio?.sfxClick();
      onOpenSettings?.();
    });
    this.musicBtn.addEventListener('click', () => {
      onToggleMusic?.();
      this.audio?.sfxClick();
    });
    this.sfxBtn.addEventListener('click', () => {
      onToggleSfx?.();
      this.audio?.sfxClick();
    });
  }

  sync(settings, best) {
    const musicIco = this.musicBtn.querySelector('[data-icon]');
    const sfxIco = this.sfxBtn.querySelector('[data-icon]');
    this.musicBtn.classList.toggle('off', !settings.music);
    this.musicBtn.setAttribute('aria-pressed', settings.music ? 'true' : 'false');
    this.musicBtn.setAttribute('aria-label', settings.music ? '关闭背景音乐' : '开启背景音乐');
    this.musicBtn.title = settings.music ? '背景音乐：开' : '背景音乐：关';
    this.sfxBtn.classList.toggle('off', !settings.sfx);
    this.sfxBtn.setAttribute('aria-pressed', settings.sfx ? 'true' : 'false');
    this.sfxBtn.setAttribute('aria-label', settings.sfx ? '关闭游戏音效' : '开启游戏音效');
    this.sfxBtn.title = settings.sfx ? '音效：开' : '音效：关';
    if (musicIco) {
      musicIco.setAttribute('data-icon', settings.music ? 'music' : 'musicOff');
      musicIco.dataset.hydrated = '';
    }
    if (sfxIco) {
      sfxIco.setAttribute('data-icon', settings.sfx ? 'sound' : 'soundOff');
      sfxIco.dataset.hydrated = '';
    }
    // Re-hydrate changed icons
    hydrateIcons(this.el);
    if (best !== undefined) this.bestEl.textContent = String(best);
  }

  show(best, settings) {
    if (best !== undefined) this.bestEl.textContent = String(best);
    if (settings) this.sync(settings, best);
    this.el.classList.add('visible');
    this.el.setAttribute('aria-hidden', 'false');
  }

  hide() {
    this.el.classList.remove('visible');
    this.el.setAttribute('aria-hidden', 'true');
  }
}
