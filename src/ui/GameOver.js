import { formatTime } from '../utils/math.js';
import { hydrateIcons } from './icons.js';

const $ = (id) => document.getElementById(id);

const WASTED_REASONS = {
  crash: {
    title: '鹈鹕倒下了',
    subtitle: '撞得太狠啦……下次注意躲开车辆与路障！',
  },
  vehicle: {
    title: '汽车爆炸了',
    subtitle: '车况太差别硬开，记得看冒烟就下车！',
  },
  thug: {
    title: '被混混打倒了',
    subtitle: '街头斗殴需谨慎——先抢辆车或者躲远点吧！',
  },
};

const BUSTED_REASON = {
  title: '被警察逮住了',
  subtitle: '通缉等级太高，被警车逼停带走……下次低调点！',
};

/**
 * GTA-style "wasted / busted" game-over screen.
 * show({ time, reason = 'crash', level = 1, coins = 0, kills = 0 })
 */
export class GameOver {
  constructor({ onRetry, onHome, audio }) {
    this.el = $('gameover-screen');
    this.card = $('gameover-card');
    this.audio = audio;
    this.els = {
      ribbon: $('go-ribbon'),
      title: $('go-title'),
      subtitle: $('go-subtitle'),
      badge: $('go-badge'),
      time: $('go-time'),
      level: $('go-level'),
      coins: $('go-coins'),
      kills: $('go-kills'),
    };
    hydrateIcons(this.el);

    $('btn-retry').addEventListener('click', () => {
      this.audio?.sfxButton();
      onRetry?.();
    });
    $('btn-go-home').addEventListener('click', () => {
      this.audio?.sfxClick();
      onHome?.();
    });
  }

  show({ time = 0, reason = 'crash', level = 1, coins = 0, kills = 0 } = {}) {
    const el = this.el;
    const card = this.card;
    const busted = reason === 'police';
    const known = busted || Boolean(WASTED_REASONS[reason]);
    const copy = busted ? BUSTED_REASON : (WASTED_REASONS[reason] || WASTED_REASONS.crash);
    const ribbon = busted ? 'BUSTED' : (known ? 'WASTED' : '淘汰');

    card.classList.toggle('is-busted', busted);
    card.classList.toggle('is-wasted', !busted && known);
    card.classList.toggle('is-fallback', !known);
    el.classList.toggle('busted', busted);
    el.classList.toggle('wasted', !busted && known);

    this.els.ribbon.textContent = ribbon;
    this.els.title.textContent = known ? copy.title : '本次冒险结束';
    this.els.subtitle.textContent = known ? copy.subtitle : '休整一下，再出发吧！';
    if (this.els.badge) {
      this.els.badge.setAttribute('data-icon', busted ? 'star' : (known ? 'heartEmpty' : 'flag'));
      this.els.badge.dataset.hydrated = '';
    }
    hydrateIcons(this.el);

    if (this.els.time) this.els.time.textContent = formatTime(time);
    if (this.els.level) this.els.level.textContent = `Lv.${Math.max(1, Math.round(Number(level) || 1))}`;
    if (this.els.coins) this.els.coins.textContent = `¥${Math.max(0, Math.round(Number(coins) || 0))}`;
    if (this.els.kills) this.els.kills.textContent = String(Math.max(0, Math.round(Number(kills) || 0)));

    el.classList.add('visible');
    el.setAttribute('aria-hidden', 'false');
  }

  hide() {
    this.el.classList.remove('visible');
    this.el.setAttribute('aria-hidden', 'true');
  }
}
