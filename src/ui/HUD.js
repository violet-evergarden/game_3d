import { iconSvg, hydrateIcons } from './icons.js';
import { clamp } from '../utils/math.js';

const $ = (id) => document.getElementById(id);
const DEFAULT_MAX_HP = 100;
const ATTACK_LABELS = { fists: '出拳', bat: '挥棍', slingshot: '弹射', crowbar: '劈击', boomerang: '掷镖', stunRod: '电击' };
const POWERUP_META = {
  boost: { label: '冲刺', color: '#fb923c', icon: 'bolt' },
  shield: { label: '护盾', color: '#38bdf8', icon: 'shield' },
  magnet: { label: '磁铁', color: '#f43f5e', icon: 'magnet' },
  banana: { label: '香蕉皮', color: '#facc15', icon: 'banana' },
};

const POWERUP_TEXT = {
  boost: '冲刺中！',
  shield: '护盾启动',
  magnet: '磁铁吸鱼',
  banana: '香蕉皮出击！',
};

/**
 * Pelican City Ride 4.6 — GTA-style HUD.
 * Bottom-left: minimap + 100 HP health bar (green) + armor bar (blue).
 * Top-right: action buttons + cash / wanted stars / time & weather.
 * Top-left: level / XP + waypoint chip + active power-ups, trackers below.
 * Bottom-right: speedometer (bike / car) or weapon chip (on foot) + action / punch buttons.
 */
export class HUD {
  constructor({ audio, isTouch = false }) {
    this.el = $('hud');
    this.lowHpVignette = $('low-hp-vignette');
    this._lowHpFx = true;
    this._hpLow = false;
    this._lowHpAudioOn = false;
    this._lowHpAudioCritical = false;
    this.audio = audio;
    this.isTouch = isTouch;

    // ---- GTA vitals: health / armor ----
    this.hudVitals = $('hud-vitals');
    this.vitalsEl = $('vital-bars');
    this.vitalHp = $('vital-hp');
    this.vitalArmor = $('vital-armor');
    this.hpBar = $('hp-bar');
    this.hpFill = $('hp-fill');
    this.hpText = $('hp-text');
    this.armorBar = $('armor-bar');
    this.armorFill = $('armor-fill');
    this.armorText = $('armor-text');
    this.weaponChip = $('weapon-chip');
    this.weaponIco = $('weapon-ico');
    this.weaponName = $('weapon-name');
    this.weaponSub = $('weapon-sub');
    this.weaponKey = $('weapon-key');
    this.attackText = $('attack-text');
    this.attackIco = $('attack-ico');
    this.onCycleWeapon = null;
    this._weaponAttackLabel = '出拳';
    this._weaponAttackIcon = 'fist';
    this._attackOverride = null;

    this.phaseNameEl = $('phase-name');
    this.phaseHintEl = $('phase-hint');
    this.phaseFill = $('phase-fill');
    this.phasePill = $('phase-pill');
    this.powerStack = $('powerup-stack');
    this.toastLayer = $('toast-layer');
    // 4.4: toasts live directly under #app so they render above modal overlays (profile / shop / pause)
    {
      const app = document.getElementById('app');
      if (app && this.toastLayer && this.toastLayer.parentElement !== app) app.appendChild(this.toastLayer);
    }
    this.floaterLayer = $('floater-layer');
    this.boostBtn = $('btn-boost');
    this.boostRing = $('boost-ring');
    this.boostLabel = $('boost-label');
    this.viewTag = $('view-tag');
    this.tipEl = $('hud-tip');
    this.hitFx = $('hit-fx');
    this.boostFx = $('boost-fx');
    this.actionBtn = $('btn-action');
    this.actionText = $('action-text');
    this.actionKey = $('action-key');
    this.actionIco = $('action-ico');
    this.attackBtn = $('btn-attack');
    this.wantedEl = $('wanted');
    this.coinEl = $('hud-coins');
    this.coinChip = $('coin-chip');
    this.envIco = $('env-ico');
    this.envTime = $('env-time');
    this.envLabel = $('env-label');
    this.levelChip = $('level-chip');
    this.levelNum = $('level-num');
    this.xpFill = $('xp-fill');
    this.xpText = $('xp-text');
    this.fishChip = $('fish-chip');
    this.fishCount = $('hud-fish');
    this.exploreChip = $('explore-chip');
    this.exploreCount = $('explore-count');
    this.exploreTotal = $('explore-total');
    this.exploreFill = $('explore-fill');
    this.explorePips = $('explore-pips');
    this.raceEl = $('race-tracker');
    this.rtCat = $('rt-cat');
    this.rtName = $('rt-name');
    this.rtRank = $('rt-rank');
    this.rtStep = $('rt-step');
    this.rtFill = $('rt-fill');
    this.rtProg = $('rt-prog');
    this.rtTimer = $('rt-timer');
    this.rtDist = $('rt-dist');
    this.jobEl = $('job-tracker');
    this.jtCat = $('jt-cat');
    this.jtName = $('jt-name');
    this.jtReward = $('jt-reward');
    this.jtStep = $('jt-step');
    this.jtFill = $('jt-fill');
    this.jtProg = $('jt-prog');
    this.jtTimer = $('jt-timer');
    this.jtDist = $('jt-dist');
    this.challengeEl = $('challenge-tracker');
    this.ctCat = $('ct-cat');
    this.ctName = $('ct-name');
    this.ctRank = $('ct-rank');
    this.ctStep = $('ct-step');
    this.ctFill = $('ct-fill');
    this.ctProg = $('ct-prog');
    this.ctTimer = $('ct-timer');
    this.ctDist = $('ct-dist');
    this.ringEl = $('ring-hud');
    this.ringTitle = $('ring-title');
    this.ringTimer = $('ring-timer');
    this.ringBar = $('ring-bar');
    this.ringMarker = $('ring-marker');
    this.ringRings = $('ring-rings');
    this.ringHint = $('ring-hint');
    this.ringLast = $('ring-last');
    this.missionEl = $('mission-tracker');
    this.mtCat = $('mt-cat');
    this.mtTitle = $('mt-title');
    this.mtReward = $('mt-reward');
    this.mtStep = $('mt-step');
    this.mtFill = $('mt-fill');
    this.mtProg = $('mt-prog');
    this.mtTimer = $('mt-timer');
    this.mtDist = $('mt-dist');
    this.eventEl = $('event-banner');
    this.ebIco = $('eb-ico');
    this.ebTitle = $('eb-title');
    this.ebHint = $('eb-hint');
    this.ebMeta = $('eb-meta');
    this.speedoEl = $('speedo');
    this.speedoArc = $('speedo-arc');
    this.speedoVal = $('speedo-val');
    this.speedoName = $('speedo-name');
    this.speedoFuelBar = $('speedo-fuel-bar');
    this.speedoFuel = $('speedo-fuel');
    this.speedoHp = $('speedo-hp');
    this._speedoLen = 2 * Math.PI * 50 * 0.75;
    if (this.speedoArc) {
      this.speedoArc.style.strokeDasharray = `${this._speedoLen}`;
      this.speedoArc.style.strokeDashoffset = `${this._speedoLen}`;
    }

    this._mode = 'foot';
    this._wanted = 0;
    this._maxHp = DEFAULT_MAX_HP;
    this._hp = -1;
    this._armor = -1;
    this._shieldOn = false;

    if (this.wantedEl) {
      this.wantedEl.innerHTML = Array.from({ length: 5 }, () => `<span class="w-star">${iconSvg('star')}</span>`).join('');
      this.wStars = [...this.wantedEl.querySelectorAll('.w-star')];
    } else this.wStars = [];

    hydrateIcons(this.el);
    this.weaponChip?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.weaponChip.classList.contains('visible')) this.onCycleWeapon?.();
    });

    // Cache to avoid unnecessary DOM writes
    this._cache = {};
    this._powerEls = new Map();
    this._tipTimer = null;
    this._hitTimer = null;
    this._tipEl = this.tipEl;
  }

  /* ------------------------------------------------------------------ */
  /* GTA vitals: 100 HP health bar + armor / shield bar                   */
  /* ------------------------------------------------------------------ */

  /** 4.12: toggle the low-HP screen-edge vignette (settings.lowHpFx). */
  setLowHpFxEnabled(enabled) {
    this._lowHpFx = enabled !== false;
    this._syncLowHpFx();
  }

  /** Sync the screen-edge vignette (and 4.13 heartbeat SFX) with HP ratio, visibility and the settings switch. */
  _syncLowHpFx() {
    const v = this.lowHpVignette;
    const low = Boolean(this._hpLow) && this._lowHpFx && this._hp > 0 && Boolean(this.el?.classList.contains('visible'));
    const critical = low && this._maxHp > 0 && this._hp / this._maxHp <= 0.1;
    if (v) {
      v.classList.toggle('visible', low);
      v.classList.toggle('critical', critical);
    }
    // 4.13: heartbeat loop follows the same low / critical state, only on actual transitions
    if (low !== this._lowHpAudioOn || critical !== this._lowHpAudioCritical) {
      this._lowHpAudioOn = low;
      this._lowHpAudioCritical = critical;
      this.audio?.setLowHp?.(low, critical);
    }
  }

  /** Update the maximum HP (e.g. Vitality skill raises it to 120 / 140 / 160). */
  setMaxHp(maxHp) {
    const v = Math.max(1, Math.round(Number(maxHp) || DEFAULT_MAX_HP));
    if (v === this._maxHp) return;
    this._maxHp = v;
    if (this._hp > v) this._hp = v;
    this._renderHp();
  }

  /** Set current HP (0..maxHp). Animates the bar when taking damage / healing. */
  setHp(hp, maxHp = this._maxHp, animate = true) {
    const m = Math.max(1, Math.round(Number(maxHp) || this._maxHp || DEFAULT_MAX_HP));
    const raw = Number(hp);
    const v = Math.max(0, Math.min(m, Number.isFinite(raw) ? raw : m));
    const prev = this._hp;
    this._maxHp = m;
    this._hp = v;
    this._renderHp();
    if (animate && prev >= 0) {
      if (v < prev - 0.001) this._pulse(this.hpBar, 'hit');
      else if (v > prev + 0.001) this._pulse(this.hpBar, 'heal');
    }
  }

  /** Set the armor / shield pool ratio (0..1) and whether the shield power-up is active. */
  setArmor(ratio = 0, active = false) {
    const r = clamp(Number(ratio) || 0, 0, 1);
    const pct = Math.round(r * 100);
    const on = Boolean(active);
    const c = this._cache;
    if (c.armorPct !== pct) {
      const prev = c.armorPct;
      c.armorPct = pct;
      if (this.armorFill) this.armorFill.style.width = `${pct}%`;
      if (this.armorBar) {
        this.armorBar.setAttribute('aria-valuenow', String(pct));
        this.armorBar.classList.toggle('empty', pct <= 0);
        if (prev !== undefined && pct < prev) this._pulse(this.armorBar, 'hit');
      }
      if (this.vitalArmor) this.vitalArmor.classList.toggle('empty', pct <= 0);
      if (this.armorText) this.armorText.textContent = `${pct}%`;
    }
    if (c.shieldOn !== on) {
      c.shieldOn = on;
      this.armorBar?.classList.toggle('active', on);
      this.armorBar?.classList.toggle('shielded', on);
      this.vitalsEl?.classList.toggle('shielded', on);
    }
    this._armor = r;
    this._shieldOn = on;
  }

  _renderHp() {
    const m = Math.max(1, this._maxHp);
    const hp = Math.max(0, Math.min(m, this._hp < 0 ? m : this._hp));
    const pct = Math.round((hp / m) * 100);
    const shown = Math.ceil(hp);
    const txt = `${shown} / ${m}`;
    const low = hp / m <= 0.25;
    this._hpLow = low;
    const c = this._cache;
    if (c.hpPct !== pct) {
      c.hpPct = pct;
      if (this.hpFill) this.hpFill.style.width = `${pct}%`;
    }
    if (this.hpBar) {
      if (c.hpMax !== m) {
        c.hpMax = m;
        this.hpBar.setAttribute('aria-valuemax', String(m));
      }
      if (c.hpNow !== shown) {
        c.hpNow = shown;
        this.hpBar.setAttribute('aria-valuenow', String(shown));
      }
      if (c.hpLow !== low) {
        c.hpLow = low;
        this.hpBar.classList.toggle('low', low);
        this.vitalHp?.classList.toggle('low', low);
        this.vitalsEl?.classList.toggle('low', low);
      }
    }
    if (this.hpText && c.hpText !== txt) {
      c.hpText = txt;
      this.hpText.textContent = txt;
    }
    this._syncLowHpFx();
  }

  _pulse(el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  /** 4.7: update the on-foot weapon chip and attack button for the equipped melee weapon. */
  setWeapon(def, { canCycle = false } = {}) {
    if (!def) return;
    const c = this._cache;
    if (this.weaponName && c.wName !== def.name) {
      c.wName = def.name;
      this.weaponName.textContent = def.name;
    }
    const sub = def.sub || '';
    if (this.weaponSub && c.wSub !== sub) {
      c.wSub = sub;
      this.weaponSub.textContent = sub;
    }
    if (this.weaponIco && c.wIcon !== def.icon) {
      c.wIcon = def.icon;
      this.weaponIco.innerHTML = iconSvg(def.icon) || iconSvg('fist');
    }
    const key = canCycle ? 'J·Q' : 'J';
    if (this.weaponKey && c.wKey !== key) {
      c.wKey = key;
      this.weaponKey.textContent = key;
    }
    this._weaponAttackLabel = ATTACK_LABELS[def.id] || '出拳';
    this._weaponAttackIcon = def.icon || 'fist';
    if (!this._attackOverride) this._applyAttackLabel(this._weaponAttackLabel, this._weaponAttackIcon);
  }

  /** 4.7: hide the ring-toss overlay immediately (used when a ride / menu cancels it outside HUD.update). */
  hideRingToss() {
    if (!this.ringEl) return;
    this._cache.ringActive = false;
    this._cache.ringPos = undefined;
    this._cache.ringLast = undefined;
    this.ringEl.classList.remove('visible');
    this.ringEl.setAttribute('aria-hidden', 'true');
  }

  hideChallenge() {
    if (!this.challengeEl) return;
    this._cache.challengeId = null;
    this.challengeEl.classList.remove('visible');
  }

  /** 4.7: temporary attack button override (e.g. 投圈 during the ring-toss minigame). */
  setAttackOverride(label, icon = 'trophy') {
    if (!label) {
      this._attackOverride = null;
      this._applyAttackLabel(this._weaponAttackLabel, this._weaponAttackIcon);
      return;
    }
    this._attackOverride = { label, icon };
    this._applyAttackLabel(label, icon);
  }

  _applyAttackLabel(label, icon) {
    if (!this.attackBtn) return;
    const c = this._cache;
    if (this.attackText && c.atLabel !== label) {
      c.atLabel = label;
      this.attackText.textContent = label;
      this.attackBtn.setAttribute('aria-label', label);
    }
    if (this.attackIco && c.atIcon !== icon) {
      c.atIcon = icon;
      this.attackIco.innerHTML = iconSvg(icon) || iconSvg('fist');
    }
  }

  _setWeaponVisible(visible) {
    const v = Boolean(visible);
    if (this._cache.weaponVisible === v) return;
    this._cache.weaponVisible = v;
    if (this.weaponChip) {
      this.weaponChip.classList.toggle('visible', v);
      this.weaponChip.setAttribute('aria-hidden', v ? 'false' : 'true');
    }
  }

  _tipHtml(mode) {
    if (mode === 'foot') {
      return this.isTouch
        ? '按住左右转向，靠近车点「<span>抢车</span>」，点「出拳」斗殴'
        : '按 <b>W</b><b>A</b><b>S</b><b>D</b> 走动 · <b>F</b> 抢车 · <b>J</b> 出拳';
    }
    if (mode === 'car') {
      return this.isTouch
        ? '按住左右转向与加减速，点「<span>下车</span>」离开汽车'
        : '<b>W</b> 加速 · <b>S</b> 刹车/倒车 · <b>A</b>/<b>D</b> 转向 · <b>空格</b> 鸣笛 · <b>F</b> 下车';
    }
    return this.isTouch
      ? '按住左右按钮<span>转向</span>，点「下车」可步行'
      : '按住 <b>A</b> / <b>D</b> 左右转向，按 <b>F</b> 下车 · 靠近汽车可抢车';
  }

  /** Update the GTA-style wanted stars (0–5). */
  setWanted(stars, bump = false) {
    const n = Math.max(0, Math.min(5, Math.round(stars || 0)));
    if (!this.wantedEl) return;
    const prev = this._wanted;
    this._wanted = n;
    this.wantedEl.classList.toggle('visible', n > 0);
    this.wantedEl.classList.toggle('hot', n >= 3);
    this.wantedEl.setAttribute('aria-hidden', n > 0 ? 'false' : 'true');
    this.wStars.forEach((el, i) => el.classList.toggle('on', i < n));
    if (bump && n > prev) {
      this.wantedEl.classList.remove('bump');
      void this.wantedEl.offsetWidth;
      this.wantedEl.classList.add('bump');
    }
  }

  _showTip(html, ms = 4800) {
    if (!this._tipEl) return;
    this._tipEl.innerHTML = html;
    this._tipEl.classList.add('visible');
    clearTimeout(this._tipTimer);
    this._tipTimer = setTimeout(() => this._tipEl.classList.remove('visible'), ms);
  }

  /** Switch the tip text and weapon chip when the pelican mounts / leaves a vehicle. */
  setMode(mode, { silent = false } = {}) {
    if (this._mode === mode) return;
    this._mode = mode;
    this._setWeaponVisible(mode === 'foot');
    if (!silent && this.el.classList.contains('visible')) this._showTip(this._tipHtml(mode), 4200);
  }

  show({ mode = 'foot', hp = DEFAULT_MAX_HP, maxHp = DEFAULT_MAX_HP } = {}) {
    this.el.classList.add('visible');
    this.el.setAttribute('aria-hidden', 'false');
    this._cache = {};
    this.ringEl?.classList.remove('visible');
    this.ringEl?.setAttribute('aria-hidden', 'true');
    this.challengeEl?.classList.remove('visible');
    this._attackOverride = null;
    this._hp = -1;
    this._armor = -1;
    this._shieldOn = false;
    this._maxHp = Math.max(1, Math.round(Number(maxHp) || DEFAULT_MAX_HP));
    this.hpBar?.classList.remove('hit', 'heal');
    this.armorBar?.classList.remove('hit');
    this.setHp(hp, this._maxHp, false);
    this.setArmor(0, false);
    this._mode = mode;
    this._setWeaponVisible(mode === 'foot');
    this.speedoEl?.classList.remove('visible', 'car');
    this._showTip(this._tipHtml(mode), 5200);
    this.setBoostState({ ready: true, cdFrac: 0, cdRemaining: 0, active: false });
  }

  hide() {
    this.el.classList.remove('visible');
    this.el.setAttribute('aria-hidden', 'true');
    this.el.classList.remove('boosting');
    this.boostFx?.classList.remove('active');
    clearTimeout(this._tipTimer);
    this._tipEl?.classList.remove('visible');
    this.actionBtn?.classList.remove('visible', 'highlight');
    this.attackBtn?.classList.remove('visible');
    this.weaponChip?.classList.remove('visible');
    this.ringEl?.classList.remove('visible');
    this.challengeEl?.classList.remove('visible');
    this._cache.weaponVisible = false;
    this._cache.punch = false;
    this._syncLowHpFx();
  }

  setViewLabel(label) {
    if (this.viewTag) this.viewTag.textContent = label;
  }

  /**
   * Frame update with only changed DOM writes.
   * state: { hp, maxHp, armor, shieldActive, time, speed, mode, phaseName, phaseHint, phaseProgress,
   *          boostReady, boostCdFrac, boostCdRemaining, boostActive, powerups,
   *          coins, clock, weather, ... trackers, speedo fields, action fields }
   */
  update(state) {
    const c = this._cache;
    const mode = state.mode || this._mode || 'foot';
    if (mode !== this._mode) this.setMode(mode, { silent: true });

    // ---- GTA vitals ----
    if (state.hp !== undefined) this.setHp(state.hp, state.maxHp ?? this._maxHp, true);
    else if (state.maxHp !== undefined) this.setMaxHp(state.maxHp);
    if (state.armor !== undefined || state.shieldActive !== undefined) {
      this.setArmor(state.armor || 0, Boolean(state.shieldActive));
    }
    if (state.wanted !== undefined) {
      const w = Math.max(0, Math.min(5, Math.round(state.wanted || 0)));
      if (w !== this._wanted) this.setWanted(w, w > this._wanted);
    }

    if (state.phaseName !== c.phaseName) {
      c.phaseName = state.phaseName;
      this.phaseNameEl.textContent = state.phaseName;
      this.phasePill.classList.remove('flash');
      void this.phasePill.offsetWidth;
      this.phasePill.classList.add('flash');
    }
    if (state.phaseHint !== c.phaseHint) {
      c.phaseHint = state.phaseHint;
      this.phaseHintEl.textContent = state.phaseHint;
    }
    const pp = Math.round(clamp(state.phaseProgress, 0, 1) * 100);
    if (pp !== c.phaseP) {
      c.phaseP = pp;
      this.phaseFill.style.width = `${pp}%`;
    }

    this.setBoostState({
      ready: state.boostReady,
      cdFrac: state.boostCdFrac,
      cdRemaining: state.boostCdRemaining,
      active: state.boostActive,
    });
    this._updatePowerUps(state.powerups || []);

    const boosting = Boolean(state.boostActive);
    if (boosting !== c.boosting) {
      c.boosting = boosting;
      this.el.classList.toggle('boosting', boosting);
      this.boostFx?.classList.toggle('active', boosting);
    }

    // GTA-style context action button: steal / enter / exit / refuel / repair
    if (this._actionOverride) {
      this._applyAction(this._actionOverride.label, this._actionOverride.icon, true, false);
    } else if (this.actionBtn) {
      const ride = mode !== 'foot';
      const service = state.service || null;
      const show = service ? true : (ride ? true : Boolean(state.canSteal));
      let label = ride ? '下车' : '抢车';
      let highlight = Boolean(service) || (mode === 'foot' && Boolean(state.canSteal));
      let icon = ride ? (mode === 'car' ? 'car' : 'bike') : (state.stealKind === 'car' ? 'car' : 'bike');
      if (service) { label = service; icon = state.serviceKind === 'fuel' ? 'fuel' : 'wrench'; }
      else if (!ride && state.interactLabel) { label = state.interactLabel; icon = state.interactIcon || 'info'; }
      else if (state.stealKind === 'door') { label = '进入'; icon = 'door'; }
      if (c.aShow !== show) { c.aShow = show; this.actionBtn.classList.toggle('visible', show); }
      if (c.aRide !== ride) { c.aRide = ride; this.actionBtn.classList.toggle('ride', ride); this.actionKey.textContent = 'F'; }
      if (c.aHi !== highlight) { c.aHi = highlight; this.actionBtn.classList.toggle('highlight', highlight); }
      if (c.aLabel !== label) {
        c.aLabel = label;
        this.actionText.textContent = label;
        this.actionBtn.setAttribute('aria-label', label);
      }
      if (c.aIcon !== icon && this.actionIco) {
        c.aIcon = icon;
        this.actionIco.dataset.icon = icon;
        this.actionIco.innerHTML = iconSvg(icon);
      }
    }
    // ---- coins & environment chip ----
    if (state.coins !== undefined && state.coins !== c.coins) {
      const prev = c.coins;
      c.coins = state.coins;
      if (this.coinEl) this.coinEl.textContent = String(state.coins);
      if (this.coinChip && prev !== undefined && state.coins > prev) {
        this.coinChip.classList.remove('bump');
        void this.coinChip.offsetWidth;
        this.coinChip.classList.add('bump');
      }
    }
    if (state.clock && state.clock !== c.clock) {
      c.clock = state.clock;
      if (this.envTime) this.envTime.textContent = state.clock;
    }
    if (state.weatherLabel && state.weatherLabel !== c.weatherLabel) {
      c.weatherLabel = state.weatherLabel;
      if (this.envLabel) this.envLabel.textContent = state.weatherLabel;
      if (this.envIco) this.envIco.textContent = state.weatherIcon || '☀';
    }
    if (state.phaseLabel && state.phaseLabel !== c.phaseLabel) {
      c.phaseLabel = state.phaseLabel;
      if (this.envIco) {
        const t = state.clock01 || 0;
        const night = t < 0.24 || t > 0.8;
        this.envIco.textContent = (state.weather === 'rain' || state.weather === 'storm') ? '🌧' : state.weather === 'fog' ? '🌫' : state.weather === 'cloudy' ? '☁' : night ? '🌙' : '☀';
      }
    }
    // ---- mission tracker ----
    if (this.missionEl) {
      const m = state.mission;
      if (m) {
        if (c.missionId !== m.id) {
          c.missionId = m.id;
          this.missionEl.classList.add('visible');
          this.missionEl.style.setProperty('--mt-color', m.color || '#ffd447');
          this.mtCat.textContent = m.cat || '任务';
          this.mtTitle.textContent = m.title || '';
          this.mtReward.textContent = `+¥${m.reward || 0}`;
          this.mtStep.textContent = m.step || '';
        } else if (c.mtStep !== m.step) {
          c.mtStep = m.step;
          this.mtStep.textContent = m.step || '';
        }
        if (c.mtProg !== m.progressText) { c.mtProg = m.progressText; this.mtProg.textContent = m.progressText || ''; }
        const pct = Math.round(Math.max(0, Math.min(1, m.progress01 || 0)) * 100);
        if (c.mtPct !== pct) { c.mtPct = pct; this.mtFill.style.width = `${pct}%`; }
        const timerTxt = m.timeLeft != null ? `⏱ ${m.timeLeft.toFixed(0)}s` : '';
        if (c.mtTimer !== timerTxt) { c.mtTimer = timerTxt; this.mtTimer.textContent = timerTxt; this.mtTimer.classList.toggle('warn', m.timeLeft != null && m.timeLeft < 15); }
        const distTxt = m.dist != null ? `📍 ${m.dist < 100 ? Math.round(m.dist) + 'm' : (m.dist / 1000).toFixed(1) + 'km'}` : '';
        const distKey = distTxt + (m.needMode || '');
        if (c.mtDist !== distKey) { c.mtDist = distKey; this.mtDist.textContent = distTxt + (m.needMode === 'car' && mode !== 'car' ? ' · 需开车' : m.needMode === 'bike' && mode !== 'bike' ? ' · 需骑车' : ''); }
      } else if (c.missionId !== null) {
        c.missionId = null;
        this.missionEl.classList.remove('visible');
      }
    }
    // ---- dynamic city event banner ----
    if (this.eventEl) {
      const ev = state.event;
      const show = Boolean(ev);
      if (c.evShow !== show) {
        c.evShow = show;
        this.eventEl.classList.toggle('visible', show);
        if (show) this.eventEl.style.setProperty('--ev-color', ev.type === 'festival' ? '#ffd447' : ev.type === 'robbery' || ev.type === 'fight' || ev.type === 'accident' ? '#ff6b6b' : '#5ce1ff');
      }
      if (ev) {
        const key = ev.id + '|' + ev.title + '|' + ev.icon;
        if (c.evKey !== key) {
          c.evKey = key;
          this.ebTitle.textContent = ev.title || '城市事件';
          this.ebIco.innerHTML = iconSvg(ev.icon) || iconSvg('flag');
        }
        if (c.evHint !== ev.hint) { c.evHint = ev.hint; this.ebHint.textContent = ev.hint || ''; }
        const meta = `${ev.distance < 100 ? ev.distance + 'm' : (ev.distance / 1000).toFixed(1) + 'km'} · ${Math.max(0, Math.round(ev.remaining))}s${ev.joined ? ' · 已参与' : ''}`;
        if (c.evMeta !== meta) { c.evMeta = meta; this.ebMeta.textContent = meta; }
      }
    }
    // ---- 4.0 level / XP chip ----
    if (this.levelChip) {
      if (state.level !== undefined && state.level !== c.level) {
        c.level = state.level;
        this.levelNum.textContent = `Lv.${state.level}`;
        this.levelChip.classList.remove('bump');
        void this.levelChip.offsetWidth;
        this.levelChip.classList.add('bump');
      }
      const xpPct = Math.round(Math.max(0, Math.min(1, state.xpFrac || 0)) * 100);
      if (c.xpPct !== xpPct) { c.xpPct = xpPct; this.xpFill.style.width = `${xpPct}%`; }
      if (state.xpText !== undefined && c.xpText !== state.xpText) { c.xpText = state.xpText; this.xpText.textContent = state.xpText; }
    }
    // ---- 4.17 city exploration (49 crossroads + 4 ring gates = 53) chip ----
    if (this.exploreChip && state.explore) {
      const ex = state.explore;
      const total = ex.total || 53;
      const visited = Math.max(0, Math.min(total, ex.visited || 0));
      if (c.expTotal !== total) {
        c.expTotal = total;
        if (this.exploreTotal) this.exploreTotal.textContent = String(total);
      }
      if (c.expVisited !== visited) {
        const prev = c.expVisited;
        c.expVisited = visited;
        if (this.exploreCount) this.exploreCount.textContent = String(visited);
        if (prev !== undefined && visited > prev) {
          this.exploreChip.classList.remove('bump');
          void this.exploreChip.offsetWidth;
          this.exploreChip.classList.add('bump');
        }
      }
      const pct = Math.round(clamp(ex.pct ?? (total ? visited / total : 0), 0, 1) * 100);
      if (c.expPct !== pct) { c.expPct = pct; if (this.exploreFill) this.exploreFill.style.width = `${pct}%`; }
      const ringTotal = ex.ringTotal || 4;
      const ringN = Math.max(0, Math.min(ringTotal, ex.ringVisited || 0));
      if (c.expRing !== ringN && this.explorePips) {
        c.expRing = ringN;
        const pips = this.explorePips.children;
        for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('on', i < ringN);
      }
      const done = Boolean(ex.complete);
      if (c.expDone !== done) {
        c.expDone = done;
        this.exploreChip.classList.toggle('complete', done);
      }
      const tip = done
        ? `全城探索完成！${visited}/${total} · 环城入口 ${ringN}/${ringTotal}`
        : `探索城市：路口与环城入口 ${visited}/${total} · 环城入口 ${ringN}/${ringTotal} · 每发现一处 +6 EXP`;
      if (c.expTip !== tip) {
        c.expTip = tip;
        this.exploreChip.dataset.tip = tip;
        this.exploreChip.setAttribute('aria-label', tip);
      }
    }
    // ---- 4.17 fish collection chip ----
    if (this.fishChip && state.fish) {
      const f = state.fish;
      const total = Number.isFinite(f.total) ? f.total : ((f.small || 0) + (f.golden || 0) + (f.special || 0));
      if (c.fishTotal !== total) {
        const prev = c.fishTotal;
        c.fishTotal = total;
        if (this.fishCount) this.fishCount.textContent = String(total);
        if (prev !== undefined && total > prev) {
          this.fishChip.classList.remove('bump');
          void this.fishChip.offsetWidth;
          this.fishChip.classList.add('bump');
        }
      }
      const tip = `已收集鱼类 ${total} 条 · 小鱼 ${f.small || 0} · 金鱼 ${f.golden || 0} · 鱼王 ${f.special || 0}`;
      if (c.fishTip !== tip) {
        c.fishTip = tip;
        this.fishChip.dataset.tip = tip;
        this.fishChip.setAttribute('aria-label', tip);
      }
    }
    // ---- 4.0 race tracker ----
    if (this.raceEl) {
      const r = state.race;
      if (r) {
        if (c.raceId !== r.id) {
          c.raceId = r.id;
          this.raceEl.classList.add('visible');
          this.raceEl.style.setProperty('--rt-color', r.color || '#ffd447');
          this.rtCat.textContent = '比赛';
          this.rtName.textContent = r.name || '';
        }
        const rankTxt = `第 ${r.rank} / ${r.total} 名`;
        if (c.rtRank !== rankTxt) { c.rtRank = rankTxt; this.rtRank.textContent = rankTxt; }
        if (c.rtStep !== r.step) { c.rtStep = r.step; this.rtStep.textContent = r.step || ''; }
        if (c.rtProg !== r.progressText) { c.rtProg = r.progressText; this.rtProg.textContent = r.progressText || ''; }
        const pct = Math.round(Math.max(0, Math.min(1, r.progress01 || 0)) * 100);
        if (c.rtPct !== pct) { c.rtPct = pct; this.rtFill.style.width = `${pct}%`; }
        const timerTxt = r.countdown > 0 ? `出发 ${r.countdown.toFixed(1)}s` : `⏱ ${r.time.toFixed(1)}s / ${Math.max(0, Math.round(r.timeLeft))}s`;
        if (c.rtTimer !== timerTxt) { c.rtTimer = timerTxt; this.rtTimer.textContent = timerTxt; this.rtTimer.classList.toggle('warn', r.countdown <= 0 && r.timeLeft < 15); }
        const distTxt = r.countdown > 0 ? '准备出发' : `📍 ${r.dist < 100 ? Math.round(r.dist) + 'm' : (r.dist / 1000).toFixed(1) + 'km'}`;
        if (c.rtDist !== distTxt) { c.rtDist = distTxt; this.rtDist.textContent = distTxt; }
      } else if (c.raceId !== null) {
        c.raceId = null;
        this.raceEl.classList.remove('visible');
      }
    }
    // ---- 4.1 city job tracker (taxi / delivery) ----
    if (this.jobEl) {
      const j = state.job;
      if (j) {
        if (c.jobId !== j.id) {
          c.jobId = j.id;
          this.jobEl.classList.add('visible');
          this.jobEl.style.setProperty('--rt-color', j.color || '#ffd447');
          this.jtCat.textContent = '职业';
          this.jtName.textContent = j.name || '';
        }
        if (c.jtReward !== j.reward) { c.jtReward = j.reward; this.jtReward.textContent = j.reward || ''; }
        if (c.jtStep !== j.step) { c.jtStep = j.step; this.jtStep.textContent = j.step || ''; }
        if (c.jtProg !== j.progressText) { c.jtProg = j.progressText; this.jtProg.textContent = j.progressText || ''; }
        const pct = Math.round(Math.max(0, Math.min(1, j.progress01 || 0)) * 100);
        if (c.jtPct !== pct) { c.jtPct = pct; this.jtFill.style.width = `${pct}%`; }
        const timerTxt = j.timer || '';
        if (c.jtTimer !== timerTxt) { c.jtTimer = timerTxt; this.jtTimer.textContent = timerTxt; this.jtTimer.classList.toggle('warn', Boolean(j.warn)); }
        const distTxt = j.dist != null ? `📍 ${j.dist < 100 ? Math.round(j.dist) + 'm' : (j.dist / 1000).toFixed(1) + 'km'}` : '';
        if (c.jtDist !== distTxt) { c.jtDist = distTxt; this.jtDist.textContent = distTxt; }
      } else if (c.jobId !== null) {
        c.jobId = null;
        this.jobEl.classList.remove('visible');
      }
    }
    // ---- 4.7 stunt challenge tracker (shares the race tracker slot) ----
    if (this.challengeEl) {
      const ch = state.challenge;
      if (ch) {
        if (c.challengeId !== ch.id) {
          c.challengeId = ch.id;
          this.challengeEl.classList.add('visible');
          this.challengeEl.style.setProperty('--rt-color', ch.color || '#fb923c');
          this.ctCat.textContent = ch.cat || '特技挑战';
          this.ctName.textContent = ch.name || '';
        }
        if (c.ctRank !== ch.rank) { c.ctRank = ch.rank; this.ctRank.textContent = ch.rank || ''; }
        if (c.ctStep !== ch.step) { c.ctStep = ch.step; this.ctStep.textContent = ch.step || ''; }
        if (c.ctProg !== ch.progressText) { c.ctProg = ch.progressText; this.ctProg.textContent = ch.progressText || ''; }
        const pct = Math.round(Math.max(0, Math.min(1, ch.progress01 || 0)) * 100);
        if (c.ctPct !== pct) { c.ctPct = pct; this.ctFill.style.width = `${pct}%`; }
        const timerTxt = ch.timer || '';
        if (c.ctTimer !== timerTxt) { c.ctTimer = timerTxt; this.ctTimer.textContent = timerTxt; this.ctTimer.classList.toggle('warn', Boolean(ch.warn)); }
        const distTxt = ch.dist || '';
        if (c.ctDist !== distTxt) { c.ctDist = distTxt; this.ctDist.textContent = distTxt; }
      } else if (c.challengeId !== null) {
        c.challengeId = null;
        this.challengeEl.classList.remove('visible');
      }
    }
    // ---- 4.7 lucky ring-toss timing bar ----
    if (this.ringEl) {
      const r = state.ringToss;
      if (r) {
        if (!c.ringActive) {
          c.ringActive = true;
          this.ringEl.classList.add('visible');
          this.ringEl.setAttribute('aria-hidden', 'false');
        }
        const pct = Math.round(Math.max(0, Math.min(1, r.pos01 || 0)) * 1000) / 10;
        if (c.ringPos !== pct) { c.ringPos = pct; this.ringMarker.style.left = `${pct}%`; }
        const timerTxt = r.timer || '';
        if (c.ringTimer !== timerTxt) { c.ringTimer = timerTxt; this.ringTimer.textContent = timerTxt; this.ringTimer.classList.toggle('warn', Boolean(r.warn)); }
        const left = Math.max(0, r.ringsLeft || 0);
        const total = Math.max(left, r.rings || 3);
        const ringsTxt = '●'.repeat(left) + '○'.repeat(total - left);
        if (c.ringRings !== ringsTxt) { c.ringRings = ringsTxt; this.ringRings.textContent = ringsTxt; }
        if (r.hint && c.ringHint !== r.hint) { c.ringHint = r.hint; this.ringHint.textContent = r.hint; }
        const last = r.last ? r.last.label : '';
        if (c.ringLast !== last) {
          c.ringLast = last;
          this.ringLast.textContent = last;
          this.ringLast.dataset.tier = r.last ? String(r.last.tier ?? '') : '';
        }
      } else if (c.ringActive) {
        c.ringActive = false;
        c.ringPos = undefined;
        c.ringLast = undefined;
        this.ringEl.classList.remove('visible');
        this.ringEl.setAttribute('aria-hidden', 'true');
      }
    }
    // ---- speedometer (bike / car) — mutually exclusive with the foot weapon chip ----
    if (this.speedoEl) {
      const activeSpeedo = mode === 'car' || mode === 'bike';
      if (c.speedoActive !== activeSpeedo) {
        c.speedoActive = activeSpeedo;
        this.speedoEl.classList.toggle('visible', activeSpeedo);
        this.speedoEl.classList.toggle('car', mode === 'car');
        this.speedoEl.setAttribute('aria-hidden', activeSpeedo ? 'false' : 'true');
      }
      if (activeSpeedo) {
        const kmh = Math.round(state.speedKmh || 0);
        if (c.speedoKmh !== kmh) {
          c.speedoKmh = kmh;
          this.speedoVal.textContent = String(kmh);
        }
        const maxK = state.maxSpeedKmh ? state.maxSpeedKmh : 50;
        const frac = Math.max(0, Math.min(1, (state.speedKmh || 0) / maxK));
        const off = (this._speedoLen * (1 - frac)).toFixed(1);
        if (c.speedoOff !== off) { c.speedoOff = off; this.speedoArc.style.strokeDashoffset = off; }
        const name = mode === 'car' ? (state.carName || '汽车') : (state.bikeName || '自行车');
        if (c.speedoName !== name) { c.speedoName = name; this.speedoName.textContent = name; }
        if (mode === 'car') {
          const fuelPct = Math.round(Math.max(0, Math.min(1, state.fuel ?? 1)) * 100);
          const hpPct = Math.round(Math.max(0, Math.min(1, state.vehicleHp ?? 1)) * 100);
          if (c.fuelPct !== fuelPct) { c.fuelPct = fuelPct; this.speedoFuel.style.width = `${fuelPct}%`; this.speedoFuelBar.classList.toggle('low', fuelPct < 22); }
          if (c.hpPct !== hpPct) { c.hpPct = hpPct; this.speedoHp.style.width = `${hpPct}%`; this.speedoHp.classList.toggle('low', hpPct < 30); }
        }
      }
    }
    // Weapon chip "徒手 / J" while on foot; hidden while riding (speedo takes its place)
    this._setWeaponVisible(mode === 'foot');

    // Melee "出拳" button while walking
    if (this.attackBtn) {
      const punch = mode === 'foot';
      if (c.punch !== punch) {
        c.punch = punch;
        this.attackBtn.classList.toggle('visible', punch);
      }
    }
  }

  setBoostState({ ready, cdFrac, cdRemaining, active }) {
    const c = this._cache;
    const cdDeg = Math.round(clamp(cdFrac, 0, 1) * 360);
    if (c.cdDeg !== cdDeg) {
      c.cdDeg = cdDeg;
      this.boostBtn.style.setProperty('--cd', `${cdDeg}deg`);
    }
    if (c.boostReady !== ready) {
      c.boostReady = ready;
      this.boostBtn.classList.toggle('ready', ready);
      this.boostBtn.classList.toggle('cooling', !ready);
      this.boostBtn.setAttribute('aria-disabled', ready ? 'false' : 'true');
    }
    if (c.boostActive !== active) {
      c.boostActive = active;
      this.boostBtn.classList.toggle('active', active);
    }
    const label = ready ? '冲刺' : `${Math.max(1, Math.ceil(cdRemaining))}s`;
    if (c.boostLabel !== label) {
      c.boostLabel = label;
      this.boostLabel.textContent = label;
    }
  }

  _updatePowerUps(list) {
    const seen = new Set();
    for (const p of list) {
      seen.add(p.type);
      let entry = this._powerEls.get(p.type);
      if (!entry) {
        const meta = POWERUP_META[p.type] || POWERUP_META.shield;
        const el = document.createElement('div');
        el.className = `pu-chip pu-${p.type}`;
        el.style.setProperty('--pu-color', meta.color);
        el.innerHTML = `<span class="pu-icon">${iconSvg(meta.icon)}</span><div class="pu-body"><span class="pu-name">${meta.label}</span><div class="pu-bar"><i></i></div></div><span class="pu-time"></span>`;
        this.powerStack.appendChild(el);
        el.classList.add('enter');
        entry = { el, fill: el.querySelector('.pu-bar i'), time: el.querySelector('.pu-time'), lastFrac: -1, lastSec: -1 };
        this._powerEls.set(p.type, entry);
      }
      const frac = clamp(p.remaining / p.duration, 0, 1);
      const pct = Math.round(frac * 100);
      if (pct !== entry.lastFrac) {
        entry.lastFrac = pct;
        entry.fill.style.width = `${pct}%`;
      }
      const sec = Math.ceil(p.remaining);
      if (sec !== entry.lastSec) {
        entry.lastSec = sec;
        entry.time.textContent = `${sec}s`;
      }
      entry.el.classList.toggle('expiring', p.remaining < 2.5);
    }
    for (const [type, entry] of this._powerEls) {
      if (!seen.has(type)) {
        entry.el.classList.add('leave');
        const el = entry.el;
        setTimeout(() => el.remove(), 220);
        this._powerEls.delete(type);
      }
    }
  }

  spawnFloater({ text, sub = '', x, y, variant = 'score' }) {
    if (!this.floaterLayer) return;
    const el = document.createElement('div');
    el.className = `floater floater-${variant}`;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.innerHTML = `<span>${text}</span>${sub ? `<small>${sub}</small>` : ''}`;
    this.floaterLayer.appendChild(el);
    const remove = () => el.remove();
    el.addEventListener('animationend', remove, { once: true });
    setTimeout(remove, 1500);
  }

  toast({ title, sub = '', icon = 'info', variant = 'info', duration = 2300 }) {
    if (!this.toastLayer) return;
    while (this.toastLayer.children.length >= 3) this.toastLayer.firstElementChild?.remove();
    const el = document.createElement('div');
    el.className = `toast toast-${variant}`;
    el.innerHTML = `<span class="toast-ico">${iconSvg(icon)}</span><div class="toast-text"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
    this.toastLayer.appendChild(el);
    const kill = () => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 320);
    };
    setTimeout(kill, duration);
  }

  powerUpToast(type) {
    const meta = POWERUP_META[type] || POWERUP_META.shield;
    const subMap = {
      boost: '高速冲刺，撞开挡路的汽车！',
      shield: '获得 40 点护甲，优先吸收伤害，持续 10 秒',
      magnet: '附近的鱼儿都会被吸过来',
      banana: '附近汽车原地打滑！',
    };
    this.toast({ title: POWERUP_TEXT[type] || meta.label, sub: subMap[type] || '', icon: meta.icon, variant: type, duration: 2100 });
  }

  flashHit() {
    if (!this.hitFx) return;
    this.hitFx.classList.remove('flash');
    void this.hitFx.offsetWidth;
    this.hitFx.classList.add('flash');
    clearTimeout(this._hitTimer);
    this._hitTimer = setTimeout(() => this.hitFx.classList.remove('flash'), 560);
  }

  /** Show / hide the punch button independently of the normal per-frame update (used during rides). */
  setPunchVisible(visible) {
    if (!this.attackBtn) return;
    this._cache.punch = Boolean(visible);
    this.attackBtn.classList.toggle('visible', Boolean(visible));
  }

  /** Pin the action button to a custom label (e.g. "离开摩天轮" while riding a carnival ride). */
  setActionOverride(label, icon = 'heart') {
    if (!label) {
      if (!this._actionOverride) return;
      this._actionOverride = null;
      const c = this._cache;
      c.aShow = undefined; c.aRide = undefined; c.aLabel = undefined; c.aIcon = undefined; c.aHi = undefined;
      return;
    }
    this._actionOverride = { label, icon };
    this._applyAction(label, icon, true, false);
  }

  _applyAction(label, icon, show, ride) {
    if (!this.actionBtn) return;
    const c = this._cache;
    if (c.aShow !== show) { c.aShow = show; this.actionBtn.classList.toggle('visible', show); }
    if (c.aRide !== ride) { c.aRide = ride; this.actionBtn.classList.toggle('ride', ride); this.actionKey.textContent = 'F'; }
    if (c.aHi !== true) { c.aHi = true; this.actionBtn.classList.add('highlight'); }
    if (c.aLabel !== label) {
      c.aLabel = label;
      this.actionText.textContent = label;
      this.actionBtn.setAttribute('aria-label', label);
    }
    if (c.aIcon !== icon && this.actionIco) {
      c.aIcon = icon;
      this.actionIco.dataset.icon = icon;
      this.actionIco.innerHTML = iconSvg(icon);
    }
  }

  clearTransient() {
    this._actionOverride = null;
    if (this.toastLayer) this.toastLayer.innerHTML = '';
    if (this.floaterLayer) this.floaterLayer.innerHTML = '';
    for (const entry of this._powerEls.values()) entry.el.remove();
    this._powerEls.clear();
    this.hitFx?.classList.remove('flash');
    this.el.classList.remove('boosting');
    this.boostFx?.classList.remove('active');
    this._cache.aShow = undefined;
    this._cache.punch = undefined;
    this._cache.missionId = undefined;
    this._cache.raceId = undefined;
    this._cache.jobId = undefined;
    this._cache.challengeId = undefined;
    this._cache.ctRank = undefined;
    this._cache.ctStep = undefined;
    this._cache.ctProg = undefined;
    this._cache.ctPct = undefined;
    this._cache.ctTimer = undefined;
    this._cache.ctDist = undefined;
    this._cache.ringActive = false;
    this._cache.ringPos = undefined;
    this._cache.ringTimer = undefined;
    this._cache.ringRings = undefined;
    this._cache.ringHint = undefined;
    this._cache.ringLast = undefined;
    this._cache.evShow = undefined;
    this._cache.evKey = undefined;
    this.fishChip?.classList.remove('bump');
    this.exploreChip?.classList.remove('bump');
    this.actionBtn?.classList.remove('visible', 'highlight');
    this.attackBtn?.classList.remove('visible');
    this.missionEl?.classList.remove('visible');
    this.raceEl?.classList.remove('visible');
    this.jobEl?.classList.remove('visible');
    this.challengeEl?.classList.remove('visible');
    this.ringEl?.classList.remove('visible');
    this.ringEl?.setAttribute('aria-hidden', 'true');
  }
}
