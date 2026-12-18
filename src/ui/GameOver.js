import { formatTime, easeOutCubic } from '../utils/math.js';
import { hydrateIcons } from './icons.js';

const $ = (id) => document.getElementById(id);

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
      score: $('go-score'),
      record: $('go-record'),
      fish: $('go-fish'),
      laps: $('go-laps'),
      best: $('go-best'),
      time: $('go-time'),
      burst: $('record-burst'),
    };
    hydrateIcons(this.el);
    this._raf = null;
    this._timers = [];

    $('btn-retry').addEventListener('click', () => {
      this.audio?.sfxButton();
      onRetry?.();
    });
    $('btn-go-home').addEventListener('click', () => {
      this.audio?.sfxClick();
      onHome?.();
    });
  }

  _cancelAnim() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    this._timers.forEach(clearTimeout);
    this._timers = [];
  }

  show(data) {
    this._cancelAnim();
    const { score, fishCount, lapCount, best, isRecord, time, reason = 'crash' } = data;
    const el = this.el;

    el.classList.toggle('is-record', Boolean(isRecord));
    this.card.classList.toggle('is-record', Boolean(isRecord));

    if (isRecord) {
      this.els.ribbon.textContent = '新纪录';
      this.els.title.textContent = '太厉害啦，新纪录！';
      this.els.subtitle.textContent = '整座城市都在为鹈鹕鼓掌，再来一局刷新它吧！';
      this.els.badge.setAttribute('data-icon', 'trophy');
      this.els.badge.dataset.hydrated = '';
    } else {
      const reasons = {
        police: ['被警察逮住啦！', '通缉犯鹈鹕被警车逼停带走……下次低调点！', '被逮捕'],
        thug: ['被混混打倒了！', '街头斗殴需谨慎——先抢辆车或者躲远点吧！', '被 KO'],
        vehicle: ['汽车爆炸啦！', '车况太差别硬开，记得看冒烟就下车！', '车辆报废'],
      };
      const r = reasons[reason];
      this.els.ribbon.textContent = r ? r[2] : lapCount >= 2 ? '骑行结束' : '继续加油';
      this.els.title.textContent = r ? r[0] : '哎呀，撞车啦！';
      this.els.subtitle.textContent = r
        ? r[1]
        : score >= 300
          ? '这一趟收获满满，离最高分只差一点点！'
          : '没关系，鹈鹕抖抖羽毛，已经准备好再出发啦！';
      this.els.badge.setAttribute('data-icon', 'medal');
      this.els.badge.dataset.hydrated = '';
    }
    hydrateIcons(this.el);

    // Record sparkle burst
    this.els.burst.innerHTML = '';
    if (isRecord) {
      const icons = ['★', '✦', '●', '✦', '★'];
      for (let i = 0; i < 16; i++) {
        const s = document.createElement('span');
        s.textContent = icons[i % icons.length];
        const ang = (i / 16) * Math.PI * 2 + 0.2;
        const dist = 150 + (i % 4) * 38;
        s.style.setProperty('--tx', `${Math.cos(ang) * dist}px`);
        s.style.setProperty('--ty', `${Math.sin(ang) * dist * 0.7}px`);
        s.style.setProperty('--rot', `${(i % 2 ? 1 : -1) * (90 + i * 23)}deg`);
        s.style.setProperty('--delay', `${(i % 5) * 0.12}s`);
        s.style.setProperty('--c', ['#ffd23f', '#ff7a59', '#4fd1b5', '#ff8ac8', '#7cc6ff'][i % 5]);
        this.els.burst.appendChild(s);
      }
    }

    this.els.time.textContent = formatTime(time);
    this.els.best.textContent = String(best);
    this.els.score.textContent = '0';
    this.els.fish.textContent = '0';
    this.els.laps.textContent = '0';

    el.classList.add('visible');
    el.setAttribute('aria-hidden', 'false');

    // Count-up animation
    const dur = 950;
    const start = performance.now();
    const tick = (now) => {
      const t = easeOutCubic(Math.min(1, (now - start) / dur));
      this.els.score.textContent = String(Math.round(score * t));
      this.els.fish.textContent = String(Math.round(fishCount * t));
      this.els.laps.textContent = String(Math.round(lapCount * t));
      if (t < 1) {
        this._raf = requestAnimationFrame(tick);
      } else {
        this._raf = null;
        if (isRecord) this.audio?.sfxNewRecord?.();
      }
    };
    // slight delay so the card pop animation is visible first
    this._timers.push(setTimeout(() => {
      this._raf = requestAnimationFrame(tick);
    }, 180));
  }

  hide() {
    this._cancelAnim();
    this.el.classList.remove('visible');
    this.el.setAttribute('aria-hidden', 'true');
  }
}
