import { MISSIONS, MISSION_CATEGORIES } from '../game/Missions.js';
import { OUTFITS, UPGRADES } from '../game/Economy.js';
import { CAR_PRICES, CAR_SHOP_ORDER, CAR_LABELS, VEHICLE_STATS } from '../entities/DriveCar.js';
import { SKILL_TREE, SKILL_BRANCHES, xpProgress } from '../game/Progression.js';
import { ACHIEVEMENTS, ACH_CATEGORIES, ACHIEVEMENT_RANKS, achievementPoints, achievementRank } from '../game/Achievements.js';
import { RACES } from '../game/RaceManager.js';
import { JOBS } from '../game/JobsManager.js';
import { CHEST_DEFS, SOUVENIR_DEFS, SPECIAL_VEHICLE_DEFS, FISH_BOOK } from '../game/Collectibles.js';
import { BIKE_TYPES, BIKE_ORDER, BIKE_SHOP_ORDER, BIKE_UPGRADES, BIKE_UPGRADE_ORDER, bikeUpgradeLevels, resolveBikeStats } from '../game/BikeTypes.js';
import { SAVE_VERSION, SLOT_COUNT, normalizeStuntChallengeBests } from '../game/saveData.js';
import { SLOT_NAME_MAX } from '../game/SaveSystem.js';
import { CHAPTERS, chapterStatus } from '../game/Chapters.js';
import { STUNT_CHALLENGES, challengeTier } from '../game/StuntChallenge.js';
import { DAILY_CHALLENGE, dailySiteForDay, dailyStatus, dailyStreak, localDayKey } from '../game/DailyChallenge.js';
import { weeklyStatus, weeklyHistoryFor, weekRangeLabel, WEEKLY_CHALLENGE } from '../game/WeeklyChallenge.js';
import {
  WEAPON_ORDER, WEAPON_UPGRADES, WEAPON_UPGRADE_MAX,
  weaponDef, weaponStatsText, weaponUpgradeLevel, weaponUpgradeCost, resolveWeaponStats,
} from '../game/Weapons.js';
import { iconSvg, hydrateIcons } from './icons.js';

const fmt = (n) => `¥${Math.floor(n)}`;
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
// 4.17: medal rank palette / icons for the achievement points strip.
const ACH_MEDAL_COLORS = {
  rookie: '#9fb6c4', bronze: '#d98b4a', silver: '#aebfd0', gold: '#f0a916', platinum: '#4fc3f7', legend: '#8c6fe6',
};
const ACH_MEDAL_ICONS = { rookie: '🎖', bronze: '🥉', silver: '🥈', gold: '🥇', platinum: '💎', legend: '👑' };
/** Escape dynamic strings before interpolating them into innerHTML. */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * 2.0 modal UI: mission board, outfit boutique, garage/car shop/upgrades,
 * arcade timing mini-game and the police bail dialog. Pure DOM overlay.
 */
export class GameMenus {
  constructor(game) {
    this.game = game;
    this.kind = null;
    this.root = null;
    this._arcadeRaf = 0;
    this._arcadeState = null;
    this._onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      const typing = Boolean(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable));
      if (typing && e.code !== 'Escape') return;
      if (e.code === 'Escape' && this.kind === 'bail') {
        // The bail dialog must be answered explicitly (pay / retry / home); never let Esc dismiss it.
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (this.kind === 'arcade' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        e.stopPropagation();
        this._arcadeStop();
      } else if (e.code === 'Escape' && this.kind && this.kind !== 'bail') {
        // Stop the event here so the game's keyboard handler (bubble phase) does
        // not see the overlay as already closed and pop the pause menu on top.
        e.preventDefault();
        e.stopPropagation();
        this.close();
      } else if ((e.code === 'KeyM' || e.code === 'KeyK') && this.kind && this.kind !== 'bail' && this.kind !== 'arcade') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    };
    window.addEventListener('keydown', this._onKey, true);
  }

  isOpen() { return Boolean(this.kind); }

  _ensure() {
    if (this.root) return;
    const el = document.createElement('div');
    el.id = 'v2-overlay';
    el.className = 'v2-overlay';
    el.innerHTML = `<div class="v2-card" role="dialog" aria-modal="true"><div class="v2-head"><div><h2 id="v2-title"></h2><p id="v2-sub"></p></div><div class="v2-head-r"><span class="v2-coins" id="v2-coins"></span><button class="v2-close" type="button" aria-label="关闭">✕</button></div></div><div class="v2-body" id="v2-body"></div></div>`;
    document.getElementById('app').appendChild(el);
    this.root = el;
    this.titleEl = el.querySelector('#v2-title');
    this.subEl = el.querySelector('#v2-sub');
    this.coinsEl = el.querySelector('#v2-coins');
    this.bodyEl = el.querySelector('#v2-body');
    el.addEventListener('click', (e) => { if (e.target === el && this.kind !== 'bail') this.close(); });
    el.querySelector('.v2-close').addEventListener('click', () => {
      if (this.kind === 'bail') { this.game.audio?.sfxClick?.(); return; }
      this.close();
    });
  }

  _show(kind, title, sub, html) {
    this._ensure();
    this.kind = kind;
    this.titleEl.textContent = title;
    this.subEl.textContent = sub || '';
    this.coinsEl.textContent = `🪙 ${fmt(this.game.economy.coins)}`;
    this.bodyEl.innerHTML = html;
    // 4.4: `.off` (unaffordable / unavailable) buttons are truly disabled, not just styled
    this.bodyEl.querySelectorAll('button.off').forEach((b) => { b.disabled = true; b.setAttribute('aria-disabled', 'true'); });
    this.root.classList.add('open');
    this.root.dataset.kind = kind;
    const closeBtn = this.root.querySelector('.v2-close');
    if (closeBtn) closeBtn.style.visibility = kind === 'bail' ? 'hidden' : '';
  }

  close() {
    if (this._arcadeRaf) cancelAnimationFrame(this._arcadeRaf);
    this._arcadeRaf = 0;
    this._arcadeState = null;
    this.kind = null;
    if (this.root) {
      this.root.classList.remove('open');
      this.root.dataset.kind = '';
    }
  }

  _refreshCoins() { if (this.coinsEl) this.coinsEl.textContent = `🪙 ${fmt(this.game.economy.coins)}`; }

  /* ------------------------------ Missions ------------------------------ */
  openMissions() {
    const g = this.game;
    const rows = MISSIONS.map((m) => {
      const rec = g.economy.missionRecord(m.id);
      const cat = MISSION_CATEGORIES[m.cat] || { label: '任务', color: '#ffd447' };
      const active = g.missions.active && g.missions.active.def.id === m.id;
      const done = g.economy.isMissionDone(m.id);
      const bestTxt = rec && rec.best != null ? ` · 最佳 ${rec.best.toFixed(1)}s` : '';
      const times = rec && rec.times > 1 ? ` · 已完成 ${rec.times} 次` : '';
      return `<div class="m-card ${active ? 'active' : ''} ${done ? 'done' : ''}" style="--c:${cat.color}">
        <div class="m-main">
          <div class="m-top"><span class="m-cat">${cat.label}</span><b>${m.title}</b>${done ? `<span class="m-done">✓ 已完成${bestTxt}${times}</span>` : ''}${active ? '<span class="m-live">● 进行中</span>' : ''}</div>
          <p>${m.desc}</p>
          <small>💡 ${m.hint}${m.timeLimit ? ` · 限时 ${m.timeLimit}s` : ''}${m.needMode === 'car' ? ' · 需要驾驶车辆' : m.needMode === 'bike' ? ' · 需要骑车' : ''}</small>
        </div>
        <div class="m-side"><span class="m-reward">+${fmt(m.reward)}</span>
          ${active ? `<button class="v2-btn warn" data-m="abandon">放弃</button>` : `<button class="v2-btn" data-m="accept" data-id="${m.id}">${done ? '再次接取' : '接取任务'}</button>`}
        </div>
      </div>`;
    }).join('');
    this._show('missions', '任务面板', '完成主线、竞速、配送、挑战与探索任务赚取金币', `<div class="m-list">${rows}</div>`);
    this.bodyEl.querySelectorAll('button[data-m]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.m === 'accept') {
          g.missions.accept(btn.dataset.id);
          this.close();
        } else if (btn.dataset.m === 'abandon') {
          g.missions.abandon();
          this.close();
        }
      });
    });
  }

  /* ------------------------------ Outfits ------------------------------ */
  openOutfits() {
    const g = this.game;
    const eco = g.economy;
    const cur = eco.data.outfit;
    const cards = OUTFITS.map((o) => {
      const owned = eco.ownsOutfit(o.id);
      const isCur = cur === o.id;
      return `<div class="o-card ${isCur ? 'active' : ''}" style="--c:${hex(o.scarf)}">
        <div class="o-swatch" style="--sw-a:${hex(o.scarf)};--sw-b:${hex(o.tip)}"></div>
        <div class="o-info"><b>${o.name}</b><small>${o.desc}</small></div>
        <div class="o-act">${isCur ? '<span class="o-cur">使用中</span>' : owned ? `<button class="v2-btn" data-o="wear" data-id="${o.id}">换上</button>` : `<button class="v2-btn ${eco.canAfford(o.price) ? '' : 'off'}" data-o="buy" data-id="${o.id}">${fmt(o.price)}</button>`}</div>
      </div>`;
    }).join('');
    this._show('outfits', '鹈鹕服装店', '给鹈鹕换一条围巾和一顶帽子，立刻生效并自动保存', `<div class="o-list">${cards}</div>`);
    this.bodyEl.querySelectorAll('button[data-o]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (btn.dataset.o === 'buy') {
          const res = eco.buyOutfit(id);
          if (!res.ok) { g.hud.toast({ title: '买不了', sub: res.reason, icon: 'coin', variant: 'banana', duration: 1400 }); g.audio.sfxClick(); return; }
          eco.setOutfit(id);
          g._applyOutfit();
          g.lastHappyT = g.elapsed;
          g.audio.sfxCash();
          g.hud.toast({ title: '新装扮到手！', sub: OUTFITS.find((o) => o.id === id).name, icon: 'trophy', variant: 'combo', duration: 1800 });
        } else if (btn.dataset.o === 'wear') {
          eco.setOutfit(id);
          g._applyOutfit();
          g.audio.sfxButton();
        }
        this.openOutfits();
      });
    });
  }

  /* ------------------------------ Weapons (4.7) ------------------------------ */
  openWeapons() {
    const g = this.game;
    const eco = g.economy;
    const rawActive = eco.data?.weapons?.active;
    const activeId = eco.ownsWeapon(rawActive) ? rawActive : 'fists';
    const swatch = {
      fists: { bg: 'linear-gradient(135deg, #fb923c, #ef4444)', fg: '#fff7ed' },
      bat: { bg: 'linear-gradient(135deg, #f59e0b, #92400e)', fg: '#fff3d6' },
      slingshot: { bg: 'linear-gradient(135deg, #34d399, #065f46)', fg: '#ecfdf5' },
      crowbar: { bg: 'linear-gradient(135deg, #94a3b8, #334155)', fg: '#f1f5f9' },
      boomerang: { bg: 'linear-gradient(135deg, #facc15, #b45309)', fg: '#fffbeb' },
      stunRod: { bg: 'linear-gradient(135deg, #38bdf8, #6366f1)', fg: '#f0f9ff' },
    };
    const upgrades = eco.data?.weaponUpgrades || {};
    const cards = WEAPON_ORDER.map((id) => {
      const def = weaponDef(id);
      const owned = eco.ownsWeapon(id);
      const isCur = activeId === id;
      const sw = swatch[id] || swatch.fists;
      const freeTxt = def.price === 0 ? ' · 免费' : '';
      const lv = weaponUpgradeLevel(upgrades, id);
      const resolved = resolveWeaponStats(def, upgrades);
      const upInfo = WEAPON_UPGRADES[id] || null;
      const upCost = upInfo ? weaponUpgradeCost(upgrades, id) : null;
      const act = isCur
        ? '<span class="o-cur">使用中</span>'
        : owned
          ? `<button class="v2-btn" data-w="equip" data-id="${def.id}">装备</button>`
          : `<button class="v2-btn ${eco.canAfford(def.price) ? '' : 'off'}" data-w="buy" data-id="${def.id}">${fmt(def.price)}</button>`;
      let upRow = '';
      if (owned && upInfo) {
        const pips = Array.from({ length: WEAPON_UPGRADE_MAX }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
        const upAct = upCost == null
          ? '<em class="wp-up-max">已满级</em>'
          : `<button class="v2-btn sm wp-up-btn ${eco.canAfford(upCost) ? '' : 'off'}" data-w="upgrade" data-id="${id}">强化 ${fmt(upCost)}</button>`;
        upRow = `<div class="wp-up-row">
          <span class="wp-up-lv">强化 ${lv}/${WEAPON_UPGRADE_MAX}</span>
          <span class="g-pips">${pips}</span>
          <small class="wp-up-desc">${esc(upInfo.perLevel)}</small>
          ${upAct}
        </div>`;
      }
      return `<div class="o-card ${isCur ? 'active' : ''}">
        <div class="o-swatch o-swatch--icon" style="--sw-bg:${sw.bg};--sw-fg:${sw.fg}">
          <span data-icon="${def.icon}" class="o-swatch-glyph"></span>
        </div>
        <div class="o-info">
          <b>${esc(def.name)} <small class="o-sub">${esc(def.sub)}</small></b>
          <small>${esc(def.desc)}</small>
          <small class="o-stats">${esc(weaponStatsText(resolved))}${freeTxt}${lv > 0 ? ` · 强化 Lv.${lv}` : ''}</small>
          ${upRow}
        </div>
        <div class="o-act">${act}</div>
      </div>`;
    }).join('');
    this._show('weapons', '五金工具柜 · 武器', '修车厂工具墙 —— 购买、装备并强化近战 / 远程武器，出门按 Q 或点击右下武器芯片切换', `<div class="o-list">${cards}</div>`);
    hydrateIcons(this.bodyEl);
    this.bodyEl.querySelectorAll('button[data-w]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (btn.dataset.w === 'buy') {
          const res = g.buyWeapon(id);
          if (!res?.ok) {
            g.hud.toast({ title: '买不了', sub: res?.reason || '金币不足', icon: 'coin', variant: 'banana', duration: 1400 });
            g.audio.sfxClick();
            return;
          }
          const def = res.def || weaponDef(id);
          g.audio.sfxCash();
          g.lastHappyT = g.elapsed;
          g.hud.toast({ title: '新武器到手！', sub: `${def.name} · ${def.desc}`, icon: def.icon, variant: 'combo', duration: 2100 });
          this.openWeapons();
        } else if (btn.dataset.w === 'equip') {
          const ok = g.equipWeapon(id);
          if (!ok) {
            g.hud.toast({ title: '装备失败', sub: '还没有拥有这件武器', icon: 'coin', variant: 'banana', duration: 1400 });
            g.audio.sfxClick();
            return;
          }
          g.audio.sfxButton();
          this.openWeapons();
        } else if (btn.dataset.w === 'upgrade') {
          const res = g.upgradeWeapon(id);
          if (!res?.ok) {
            g.hud.toast({ title: '强化失败', sub: res?.reason || '金币不足', icon: 'coin', variant: 'banana', duration: 1500 });
            g.audio.sfxClick();
            return;
          }
          const baseDef = weaponDef(id);
          const info = WEAPON_UPGRADES[id];
          g.audio.sfxCash();
          g.audio.sfxPowerUp?.('boost');
          g.lastHappyT = g.elapsed;
          g.hud.toast({
            title: `${baseDef.name} 强化 Lv.${res.level}${res.maxed ? ' · 已满级' : ''}`,
            sub: info?.perLevel || '',
            icon: info?.icon || 'wrench', variant: 'combo', duration: 2000,
          });
          this.openWeapons();
        }
      });
    });
  }

  /* ------------------------------ Garage ------------------------------ */
  openGarage() {
    const g = this.game;
    const eco = g.economy;
    const owned = eco.data.owned || [];
    const ownedHtml = owned.length ? owned.map((rec) => {
      const st = VEHICLE_STATS[rec.type] || VEHICLE_STATS.sedan || { max: 14 };
      const up = rec.upgrades || {};
      const maxHp = eco.ownedMaxHp(rec);
      const upRow = Object.entries(UPGRADES).map(([key, def]) => {
        const lv = up[key] || 0;
        const cost = eco.upgradeCost(rec, key);
        const pips = Array.from({ length: def.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
        return `<div class="g-up"><span>${def.name} <span class="g-pips">${pips}</span></span>${cost == null ? '<em>已满级</em>' : `<button class="v2-btn sm ${eco.canAfford(cost) ? '' : 'off'}" data-g="up" data-id="${rec.id}" data-key="${key}">${fmt(cost)}</button>`}</div>`;
      }).join('');
      return `<div class="g-card">
        <div class="g-top"><b>${esc(CAR_LABELS[rec.type] || '未知车型')}</b><span>极速 ${Math.round(st.max * 1.15 * 3.6)} km/h · 耐久 ${maxHp}</span></div>
        <div class="g-ups">${upRow}</div>
        <button class="v2-btn g-take" data-g="take" data-id="${rec.id}">取出驾驶</button>
      </div>`;
    }).join('') : '<p class="g-empty">车库里还没有车。去下面的「车行」买一辆属于你的座驾吧！</p>';

    const shopHtml = CAR_SHOP_ORDER.map((type) => {
      const st = VEHICLE_STATS[type] || {};
      const price = CAR_PRICES[type];
      const have = eco.hasVehicleType(type);
      const can = eco.canAfford(price);
      return `<div class="s-card ${have ? 'have' : ''}">
        <div class="s-ico">${type === 'moto' ? '🏍' : type === 'sport' ? '🏎' : type === 'ambulance' ? '🚑' : type === 'firetruck' ? '🚒' : type === 'truck' ? '🚚' : type === 'bus' ? '🚌' : type === 'police' ? '🚓' : type === 'suv' ? '🚙' : '🚗'}</div>
        <div class="s-info"><b>${CAR_LABELS[type] || type}</b><small>极速 ${Math.round(st.max * 1.15 * 3.6)} km/h · 加速 ${st.accel} · 抓地 ${st.grip} · 耐久 ${st.hp}</small></div>
        ${have ? '<span class="s-owned">已拥有</span>' : `<button class="v2-btn sm ${can ? '' : 'off'}" data-g="buy" data-type="${type}">${fmt(price)}</button>`}
      </div>`;
    }).join('');

    // ---- 4.0 bike shop (10 bicycle types) + 4.5 per-bike upgrade lines ----
    const activeBike = eco.data.bikes.active;
    const bikeUpgradeMap = eco.data.bikes.upgrades || {};
    const bikeHtml = BIKE_ORDER.map((id) => {
      const b = BIKE_TYPES[id];
      const owned = eco.ownsBike(id);
      const active = owned && activeBike === id;
      const up = bikeUpgradeLevels(bikeUpgradeMap, id);
      const st = owned ? resolveBikeStats(id, {}, up) : b;
      const upTotal = BIKE_UPGRADE_ORDER.reduce((n, k) => n + up[k], 0);
      const upHtml = owned ? `<div class="g-ups pf-bike-ups">${BIKE_UPGRADE_ORDER.map((key) => {
        const def = BIKE_UPGRADES[key];
        const lv = up[key];
        const cost = eco.bikeUpgradeCost(id, key);
        const pips = Array.from({ length: def.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
        return `<div class="g-up" title="${esc(def.desc)}"><span>${def.name} <span class="g-pips">${pips}</span></span>${cost == null ? '<em>已满级</em>' : `<button class="v2-btn sm ${eco.canAfford(cost) ? '' : 'off'}" data-g="bike-up" data-id="${id}" data-key="${key}">${fmt(cost)}</button>`}</div>`;
      }).join('')}</div>` : '';
      const act = b.special
        ? (owned ? '' : '<small class="pf-tag">隐藏座驾 · 到城市里探索发现</small>')
        : (owned ? '' : `<button class="v2-btn sm ${eco.canAfford(b.price) ? '' : 'off'}" data-b="buy" data-id="${id}">${fmt(b.price)}</button>`);
      return `<div class="pf-bike-card ${owned ? 'owned' : ''} ${active ? 'active' : ''}">
        <b>${b.name} ${active ? '· 当前座驾' : ''}${owned ? `<span class="pf-up-count">改装 ${upTotal}/9</span>` : ''}</b>
        <small>${b.desc}</small>
        <div class="pf-statline"><span>极速 <b>${Math.round(st.max * 3.6)}</b></span><span>冲刺 <b>${Math.round(st.boost * 3.6)}</b></span><span>加速 <b>${st.accel.toFixed(2)}×</b></span><span>操控 <b>${st.turn.toFixed(2)}</b></span><span>跳跃 <b>${st.jump.toFixed(1)}</b></span></div>
        ${upHtml}
        <div class="pf-bike-actions">
          ${owned ? `<button class="v2-btn sm" data-b="ride" data-id="${id}">骑上它</button>` : ''}
          ${owned && !active ? `<button class="v2-btn sm ghost" data-b="wear" data-id="${id}">设为座驾</button>` : ''}
          ${act}
        </div>
      </div>`;
    }).join('');

    this._show('garage', '地下车库 · 车行', '提车、改装升级、购买新车与单车——全部自动保存', `
      <div class="pf-save-row pf-tools-row"><button class="v2-btn ghost" data-g="weapons" type="button">工具柜 · 武器商店</button></div>
      <h3 class="v2-h">我的车库</h3><div class="g-grid">${ownedHtml}</div>
      <h3 class="v2-h">车行 · 购车</h3><div class="s-grid">${shopHtml}</div>
      <h3 class="v2-h">单车行 · 10 种自行车</h3><div class="pf-grid pf-grid-bikes">${bikeHtml}</div>`);

    this.bodyEl.querySelectorAll('button[data-b]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.b, id = btn.dataset.id;
        if (act === 'buy') {
          const res = eco.buyBike(id);
          if (!res.ok) { g.hud.toast({ title: '买不了', sub: res.reason, icon: 'coin', variant: 'banana', duration: 1500 }); g.audio.sfxClick(); return; }
          eco.setActiveBike(id);
          g.audio.sfxCash();
          g.lastHappyT = g.elapsed;
          g.hud.toast({ title: `买下了${BIKE_TYPES[id].name}！`, sub: '已设为默认座驾，点击「骑上它」立即出发', icon: 'bike', variant: 'combo', duration: 2400 });
          this.openGarage();
        } else if (act === 'wear') {
          eco.setActiveBike(id);
          g.audio.sfxButton();
          this.openGarage();
        } else if (act === 'ride') {
          this.close();
          g._takeOwnedBike(id);
        }
      });
    });

    this.bodyEl.querySelectorAll('button[data-g]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.g;
        if (act === 'up') {
          const res = eco.upgradeVehicle(Number(btn.dataset.id), btn.dataset.key);
          if (!res.ok) { g.hud.toast({ title: '升级失败', sub: res.reason, icon: 'coin', variant: 'banana', duration: 1400 }); g.audio.sfxClick(); return; }
          g.audio.sfxCash();
          g.hud.toast({ title: `${UPGRADES[btn.dataset.key].name} 升级成功！`, icon: 'bolt', variant: 'boost', duration: 1500 });
          this.openGarage();
        } else if (act === 'buy') {
          const res = eco.buyVehicle(btn.dataset.type);
          if (!res.ok) { g.hud.toast({ title: '买不了', sub: res.reason, icon: 'coin', variant: 'banana', duration: 1400 }); g.audio.sfxClick(); return; }
          g.audio.sfxCash();
          g.lastHappyT = g.elapsed;
          g.hud.toast({ title: `买下了一辆${CAR_LABELS[res.rec.type]}！`, sub: '点击「取出驾驶」就能开出去', icon: 'trophy', variant: 'combo', duration: 2400 });
          this.openGarage();
        } else if (act === 'take') {
          const id = Number(btn.dataset.id);
          this.close();
          g._takeOwnedVehicle(id);
        } else if (act === 'bike-up') {
          const res = eco.upgradeBike(btn.dataset.id, btn.dataset.key);
          if (!res.ok) {
            g.hud.toast({ title: '改装失败', sub: res.reason, icon: 'coin', variant: 'banana', duration: 1500 });
            g.audio.sfxClick?.();
            return;
          }
          g.audio.sfxCash?.();
          g.audio.sfxPowerUp?.(res.def.icon === 'shield' ? 'shield' : 'boost');
          g.achievements?.notify?.('bikeUpgrade', 1);
          g.lastHappyT = g.elapsed;
          g.hud.toast({ title: `改装完成：${res.def.name} Lv.${res.level}`, sub: res.def.perLevel, icon: res.def.icon, variant: 'combo', duration: 1900 });
          this.openGarage();
        } else if (act === 'weapons') {
          g.audio.sfxButton();
          this.openWeapons();
        }
      });
    });
  }

  /* ------------------------------ Arcade ------------------------------ */
  openArcade() {
    const g = this.game;
    if (!g.economy.spend(10)) {
      g.hud.toast({ title: '金币不足', sub: '街机挑战需要 ¥10', icon: 'coin', variant: 'banana', duration: 1400 });
      g.audio.sfxClick();
      return;
    }
    g.audio.sfxCoin();
    this._arcadeState = { pos: 0, dir: 1, speed: 120, done: false, result: null, prize: 0 };
    this._show('arcade', '星光电玩城 · 街机挑战', '投入 ¥10：指针进入绿色区域时按「停！」或按空格', `
      <div class="arc-box">
        <div class="arc-machine"><div class="arc-bar"><div class="arc-zone good"></div><div class="arc-zone great"></div><div class="arc-pointer" id="arc-ptr"></div></div>
        <div class="arc-hint" id="arc-hint">抓准时机停下指针！</div>
        <div class="arc-actions"><button class="v2-btn big" id="arc-stop">停！</button><button class="v2-btn ghost" id="arc-again" style="display:none">再来一次 ¥10</button></div></div>
      </div>`);
    const ptr = this.bodyEl.querySelector('#arc-ptr');
    const hint = this.bodyEl.querySelector('#arc-hint');
    const stopBtn = this.bodyEl.querySelector('#arc-stop');
    const againBtn = this.bodyEl.querySelector('#arc-again');
    this._arcadePtr = ptr;
    this._arcadeHint = hint;
    const tick = () => {
      const st = this._arcadeState;
      if (!st || st.done || this.kind !== 'arcade') return;
      const t = performance.now() / 1000;
      st.pos = 50 + 50 * Math.sin(t * (st.speed / 50) * 1.1) * Math.sin(t * 0.37 + 0.5) * 0.98;
      if (st.pos < 0) st.pos = 0;
      if (ptr) ptr.style.left = `${Math.max(0, Math.min(100, st.pos)).toFixed(1)}%`;
      this._arcadeRaf = requestAnimationFrame(tick);
    };
    this._arcadeRaf = requestAnimationFrame(tick);
    stopBtn?.addEventListener('click', () => this._arcadeStop());
    againBtn?.addEventListener('click', () => { this.close(); this.openArcade(); });
  }

  _arcadeStop() {
    const st = this._arcadeState;
    if (!st || st.done || this.kind !== 'arcade') return;
    st.done = true;
    if (this._arcadeRaf) cancelAnimationFrame(this._arcadeRaf);
    const d = Math.abs(st.pos - 50);
    let prize = 0, msg = '差一点点……谢谢惠顾！';
    if (d <= 6) { prize = 80; msg = '🎉 大奖！完美时机 +¥80！'; }
    else if (d <= 18) { prize = 30; msg = '✨ 不错！+¥30'; }
    else if (d <= 34) { prize = 10; msg = '🙂 安慰奖 +¥10'; }
    st.prize = prize;
    if (prize > 0) { this.game.economy.addCoins(prize); this.game.lastHappyT = this.game.elapsed; }
    this.game.audio[prize >= 30 ? 'sfxMissionComplete' : prize > 0 ? 'sfxCoin' : 'sfxClick']();
    const hint = this._arcadeHint;
    if (hint) { hint.textContent = msg; hint.className = 'arc-hint ' + (prize >= 30 ? 'win' : prize > 0 ? 'ok' : 'lose'); }
    this._refreshCoins();
    const stopBtn = this.bodyEl.querySelector('#arc-stop');
    const againBtn = this.bodyEl.querySelector('#arc-again');
    if (stopBtn) stopBtn.style.display = 'none';
    if (againBtn) againBtn.style.display = '';
  }

  /* ====================== 4.0 profile: growth / collection / achievements / races / save ====================== */
  openProfile(tab = 'growth') {
    const g = this.game;
    const eco = g.economy;
    const prog = g.progression;
    const tabs = [['growth', '成长'], ['chapters', '章节'], ['collection', '图鉴'], ['achievements', '成就'], ['races', '比赛'], ['jobs', '职业'], ['save', '存档']];
    const chDone = chapterStatus(eco.data).doneCount;
    const tabBar = `<div class="pf-tabs">${tabs.map(([id, label]) => `<button type="button" class="pf-tab ${id === tab ? 'active' : ''}" data-pf-tab="${id}">${label}${id === 'achievements' ? ` <small>${g.achievements.unlockedCount()}/${ACHIEVEMENTS.length}</small>` : id === 'races' ? ` <small>${RACES.length}</small>` : id === 'chapters' ? ` <small>${chDone}/${CHAPTERS.length}</small>` : ''}</button>`).join('')}</div>`;
    let title = '鹈鹕成长档案', sub = '完成任务、比赛、收集与探索获取经验值，解锁技能点与城市图鉴', html = '';
    if (tab === 'growth') html = this._profileGrowthHtml();
    else if (tab === 'chapters') { title = '城市章节'; sub = '6 章递进式主线目标 · 完成章节解锁专属头衔与奖励'; html = this._profileChaptersHtml(); }
    else if (tab === 'collection') { title = '城市收集图鉴'; html = this._profileCollectionHtml(); }
    else if (tab === 'achievements') { title = '城市成就'; html = this._profileAchievementsHtml(); }
    else if (tab === 'races') { title = '城市竞速联赛'; sub = '6 项正式比赛 · AI 对手 · 实时排名 · 计时与奖励'; html = this._profileRacesHtml(); }
    else if (tab === 'jobs') { title = '城市职业介绍所'; sub = '出租车司机 · 快递配送 —— 真实接单、载客 / 取送、计时与奖励'; html = this._profileJobsHtml(); }
    else if (tab === 'save') { title = '存档管理'; sub = `版本化存档 v${SAVE_VERSION} · 支持槽位重命名 · 导出 / 导入与旧版迁移`; html = this._profileSaveHtml(); }
    this._show('profile', title, sub, `${tabBar}<div class="pf-body">${html}</div>`);
    this.bodyEl.querySelectorAll('[data-pf-tab]').forEach((btn) => {
      btn.addEventListener('click', () => { g.audio.sfxClick(); this.openProfile(btn.dataset.pfTab); });
    });
    this.bodyEl.querySelectorAll('button[data-pf-act]').forEach((btn) => {
      btn.addEventListener('click', () => this._profileAction(btn.dataset.pfAct, btn.dataset.id, btn));
    });
    const importFile = this.bodyEl.querySelector('#pf-import-file');
    if (importFile) {
      importFile.addEventListener('change', () => {
        const f = importFile.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          const ta = this.bodyEl.querySelector('#pf-import-text');
          if (ta) ta.value = String(reader.result || '');
          g.hud.toast({ title: '已读取存档文件', sub: '点击「导入存档」确认导入', icon: 'book', variant: 'info', duration: 1800 });
        };
        reader.readAsText(f);
      });
    }
    // 4.8: inline slot rename inputs — save on Enter and keep gameplay hotkeys from firing while typing
    this.bodyEl.querySelectorAll('input.pf-slot-name').forEach((input) => {
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter') {
          e.preventDefault();
          this._profileAction('rename-slot', input.dataset.slot, null);
        }
      });
    });
    // 4.17: weekly history rows toggle their detail panel (DOM is rebuilt on every openProfile render)
    this._bindWeeklyHistory();
  }

  /**
   * 4.17: bind click / Enter / Space on weekly history rows to toggle their
   * `.pf-weekly-hist-detail` panel. Called right after each profile render so
   * listeners never pile up across re-renders.
   */
  _bindWeeklyHistory() {
    const rows = this.bodyEl?.querySelectorAll('.pf-weekly-hist-row') || [];
    rows.forEach((row) => {
      const toggle = () => {
        const open = row.classList.toggle('open');
        row.setAttribute('aria-expanded', open ? 'true' : 'false');
        const detail = row.querySelector('.pf-weekly-hist-detail');
        if (detail) detail.hidden = !open;
        this.game?.audio?.sfxClick?.();
      };
      row.addEventListener('click', (e) => {
        if (e.target.closest?.('.pf-weekly-hist-detail')) return;
        toggle();
      });
      row.addEventListener('keydown', (e) => {
        if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          toggle();
        }
      });
    });
  }

  _profileGrowthHtml() {
    const g = this.game;
    const prog = g.progression;
    const mods = prog.mods();
    const xp = xpProgress(prog.level, prog.xp);
    const hero = `<div class="pf-hero">
      <div class="pf-lv">Lv.${prog.level}</div>
      <div class="pf-hero-main">
        <b>经验值 ${Math.floor(prog.xp)} / ${xp.need || 'MAX'} ${prog.level >= prog.maxLevel ? '· 已满级' : ''}</b>
        <div class="pf-xpbar"><span style="--pct:${Math.round(xp.frac * 100)}%"></span></div>
        <small>生命上限 ${mods.maxHp} HP · 步行速度 ×${mods.runSpeedMul.toFixed(2)} · 自行车操控 ×${mods.bikeTurnMul.toFixed(2)} · 汽车极速 ×${mods.driveTopMul.toFixed(2)} · 跳跃 ×${mods.jumpMul.toFixed(2)}${g.economy.data.chapters?.title ? ` · 头衔「${esc(g.economy.data.chapters.title)}」` : ''}</small>
      </div>
      <div class="pf-sp">技能点 ${prog.skillPoints}</div>
    </div>`;
    const branches = Object.entries(SKILL_BRANCHES).map(([bid, br]) => {
      const skills = SKILL_TREE.filter((sk) => sk.branch === bid);
      const cards = skills.map((sk) => {
        const lv = prog.skillLevel(sk.id);
        const maxed = lv >= sk.max;
        const req = prog.unlockRequirement(sk.id);
        const pips = Array.from({ length: sk.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
        const btn = maxed
          ? '<span class="pf-lock">✓ 已满级</span>'
          : req
            ? `<span class="pf-lock">${req}</span>`
            : `<button class="v2-btn sm" data-pf-act="skill" data-id="${sk.id}">解锁 Lv.${lv + 1} · ${sk.cost} 技能点</button>`;
        return `<div class="pf-skill ${maxed ? 'maxed' : ''}" style="--pf-col:${br.color}">
          <div class="pf-skill-top"><span class="pf-skill-ico">${iconSvg(sk.icon)}</span><b>${sk.name}</b><span class="pf-pips">${pips}</span></div>
          <p>${sk.desc}</p>
          <small>${sk.perLevel}</small>
          ${btn}
        </div>`;
      }).join('');
      return `<div class="pf-branch-title" style="--c:${br.color}"><i></i>${br.label}</div><div class="pf-skill-grid">${cards}</div>`;
    }).join('');
    return hero + branches + `<p class="pf-note">💡 每次升级获得 1 点技能点（部分成就额外奖励技能点）。奔跑、自行车、汽车、跳跃与生命值各有 3 级强化，特殊技能包含二段跳、疾风冲刺与浴火重生。</p>`;
  }

  _profileChaptersHtml() {
    const g = this.game;
    const st = g.chapters.status();
    const ch = st.challenge;
    const heroTitle = st.allCleared
      ? '🏆 全部章节与传奇挑战完成！'
      : st.allDone
        ? `全部章节完成 · 挑战周目「${ch.def.title}」${ch.completed ? '已完成' : '进行中'}`
        : `当前章节：第 ${st.currentIndex + 1} 章 · ${st.current.title}`;
    const hero = `<div class="pf-hero">
      <div class="pf-lv">${st.doneCount}/${st.total}</div>
      <div class="pf-hero-main">
        <b>${heroTitle}</b>
        <small>${st.title ? `当前头衔「${esc(st.title)}」 · ` : ''}章节按顺序自动完成：目标达成后立即发放金币、经验与头衔奖励${st.allCleared ? ' · 传奇挑战全部达成' : st.allDone && !ch.completed ? ' · 完成 6 章后解锁挑战周目' : ''}</small>
      </div>
    </div>`;
    const goalRow = (gl) => `<div class="pf-ch-goal ${gl.done ? 'done' : ''}"><span class="pf-ch-check">${gl.done ? '✓' : '○'}</span><span>${esc(gl.label)}</span><em>${Math.floor(gl.value)} / ${gl.target}</em></div>`;
    const rewardText = (rw) => `+¥${rw.coins}${rw.xp ? ` · +${rw.xp} EXP` : ''}${rw.sp ? ` · 技能点 +${rw.sp}` : ''}`;
    const cards = st.list.map((it, i) => {
      const { def, progress } = it;
      const cls = it.completed ? 'done' : it.current ? 'current' : 'locked';
      const stateTxt = it.completed ? '✓ 已完成' : it.current ? '● 进行中' : `第 ${i + 1} 章`;
      const goals = progress.goals.map(goalRow).join('');
      return `<div class="pf-chapter ${cls}" style="--ch-col:${def.color}">
        <div class="pf-ch-head"><span class="pf-ch-no">${i + 1}</span><div class="pf-ch-title"><b>${esc(def.title)}</b><small>${esc(def.subtitle)}</small></div><span class="pf-ch-state">${stateTxt}</span></div>
        <div class="pf-ch-goals">${goals}</div>
        <div class="pf-ch-foot"><span class="pf-ch-title-rw">头衔「${esc(def.titleReward)}」</span><span class="pf-reward">${rewardText(def.reward)}</span></div>
      </div>`;
    }).join('');
    // 4.5 post-game challenge card (tracked separately from the 6 main chapters)
    const cdef = ch.def;
    const ccls = ch.completed ? 'done' : ch.current ? 'current' : 'locked';
    const cstate = ch.completed ? '✓ 已完成' : ch.current ? '● 挑战中' : '完成 6 章后解锁';
    const challengeCard = `<div class="pf-chapter challenge ${ccls}" id="pf-challenge-card" style="--ch-col:${cdef.color}">
        <div class="pf-ch-head"><span class="pf-ch-no">★</span><div class="pf-ch-title"><b>${esc(cdef.title)} <span class="pf-tag">挑战周目</span></b><small>${esc(cdef.subtitle)}</small></div><span class="pf-ch-state">${cstate}</span></div>
        <div class="pf-ch-goals">${ch.progress.goals.map(goalRow).join('')}</div>
        <div class="pf-ch-foot"><span class="pf-ch-title-rw">头衔「${esc(cdef.titleReward)}」</span><span class="pf-reward">${rewardText(cdef.reward)}</span></div>
      </div>`;
    return hero + `<div class="pf-chapters">${cards}${challengeCard}</div><p class="pf-note">💡 章节目标与角色档案同步保存；按顺序完成 6 章后获得头衔「港城传说」，全部通关后解锁挑战周目「${esc(cdef.title)}」——达成后获得头衔「${esc(cdef.titleReward)}」与丰厚奖励。特技玩法：骑车腾空时按住 A/D 转体 360°、按住 S 后空翻，落地结算特技连击与经验。</p>` + this._profileStuntBoardHtml();
  }

  /**
   * 4.10/4.11: daily stunt challenge (with consecutive-day streak chip) +
   * three-site best score board shown at the end of the chapters tab. Display-only
   * (no buttons / actions). Uses the separate `.pf-stunt-board` class so the 7
   * `.pf-chapter` cards stay untouched.
   */
  _profileStuntBoardHtml() {
    const g = this.game;
    const profile = g.economy?.data || null;
    const stats = profile?.stats || {};
    const today = localDayKey();
    const daily = dailyStatus(profile, today);
    const streak = dailyStreak(profile, today);
    const weekly = weeklyStatus(profile, today);
    const weeklySite = STUNT_CHALLENGES.find((s) => s.id === weekly.siteId) || STUNT_CHALLENGES[0];
    const dailySite = STUNT_CHALLENGES.find((s) => s.id === daily.siteId)
      || STUNT_CHALLENGES.find((s) => s.id === dailySiteForDay(today))
      || STUNT_CHALLENGES[0];
    const col = esc(dailySite.color || '#ffd447');
    const bonusCoins = daily.bonusCoins ?? DAILY_CHALLENGE.BONUS_COINS;
    const bonusXp = daily.bonusXp ?? DAILY_CHALLENGE.BONUS_XP;
    const bests = normalizeStuntChallengeBests(stats.stuntChallengeBests);
    const completed = Number.isFinite(Number(stats.stuntChallenges))
      ? Math.max(0, Math.floor(Number(stats.stuntChallenges))) : 0;
    const dailyCard = `<div class="pf-stunt-daily" data-daily-site="${esc(daily.siteId)}" data-daily-date="${esc(daily.dayKey)}" data-daily-done="${daily.done ? '1' : '0'}" style="--site-col:${col}">
        <span class="pf-stunt-daily-site">${esc(dailySite.name)}</span>
        <span class="pf-tag">${esc(dailySite.shortName)}</span>
        <span class="pf-stunt-daily-date" title="今日日期">${esc(daily.dayKey || '—')}</span>
        <span class="pf-stunt-daily-state ${daily.done ? 'done' : ''}">${daily.done ? '已完成' : '未完成'}</span>
        <span class="pf-reward pf-stunt-daily-reward">+¥${bonusCoins} · +${bonusXp} EXP</span>
      </div>`;
    const streakChip = `<div class="pf-stunt-streak-row">
        <span class="pf-stunt-streak" data-streak="${streak.streak}" data-best="${streak.best}">🔥 连续 ${streak.streak} 天 · 最长 ${streak.best} 天</span>
      </div>`;
    const wcol = esc(weeklySite.color || '#ffd447');
    const weeklyCard = `<div class="pf-weekly-card ${weekly.done ? 'done' : ''}" data-weekly-site="${esc(weekly.siteId)}" data-weekly-week="${esc(weekly.weekKey)}" data-weekly-target="${weekly.target}" data-weekly-best="${weekly.best}" data-weekly-done="${weekly.done ? '1' : '0'}" style="--site-col:${wcol}">
        <div class="pf-weekly-head">
          <b class="pf-weekly-title">📅 本周特技挑战</b>
          <span class="pf-tag pf-weekly-week">${esc(weekly.weekKey || '—')}</span>
          <span class="pf-weekly-state ${weekly.done ? 'done' : ''}">${weekly.done ? '已完成' : '进行中'}</span>
        </div>
        <div class="pf-statline pf-weekly-stats">
          <span><b class="pf-weekly-site">${esc(weeklySite.name)}</b></span>
          <span>金牌线 <b>${weekly.target} 分</b></span>
          <span>本周最佳 <b>${weekly.best} 分</b></span>
        </div>
        <div class="pf-weekly-foot">
          <span class="pf-reward pf-weekly-reward">+¥${weekly.bonusCoins} · +${weekly.bonusXp} EXP</span>
          <span class="pf-weekly-hint">本周内在该站点拿到金牌即可领取（每周一次）</span>
        </div>
      </div>`;
    // 4.15: recent weekly history list (max 4, newest first); hidden when empty.
    // Rendered as a sibling after `.pf-weekly-card` so that card's structure /
    // attributes / text stay untouched for the 4.13 weekly e2e assertions.
    const history = weeklyHistoryFor(profile);
    const historySiteName = { beach: '海滩', quay: '码头', court: '球场' };
    const historyHtml = history.length ? `<div class="pf-weekly-history">
        <div class="pf-weekly-history-head">
          <b class="pf-weekly-history-title">🗂 最近四周挑战</b>
          <span class="pf-count pf-weekly-history-count">最近 ${history.length} 周</span>
        </div>
        ${history.map((h) => {
          const hSite = STUNT_CHALLENGES.find((s) => s.id === h.siteId) || STUNT_CHALLENGES[0];
          const hcol = esc(hSite.color || '#ffd447');
          const hGold = Math.max(0, ...hSite.tiers.map((t) => (Number.isFinite(Number(t?.min)) ? Number(t.min) : 0)));
          const rangeLabel = weekRangeLabel(h.week);
          const detailNote = h.claimed
            ? '奖励已领取 ✓'
            : '本周内达到金牌线即可领取 · 历史周不可补领';
          // 4.17: row keeps its original data-* / child classes & exact state text;
          // the expandable detail uses its own `.pf-weekly-hist-detail-*` classes.
          return `<div class="pf-weekly-hist-row" data-week="${esc(h.week)}" data-site="${esc(h.siteId)}" data-best="${h.best}" data-claimed="${h.claimed ? '1' : '0'}" style="--site-col:${hcol}" role="button" tabindex="0" aria-expanded="false">
            <span class="pf-weekly-hist-week">${esc(h.week)}</span>
            <span class="pf-weekly-hist-site">${esc(historySiteName[h.siteId] || h.siteId)}</span>
            <span class="pf-weekly-hist-best">最佳 <b>${h.best} 分</b></span>
            <span class="pf-weekly-hist-state ${h.claimed ? 'done' : ''}">${h.claimed ? '已完成' : '未完成'}</span>
            <span class="pf-weekly-hist-toggle" aria-hidden="true">▾</span>
            <div class="pf-weekly-hist-detail" hidden>
              <div class="pf-weekly-hist-detail-row"><span class="pf-weekly-hist-detail-k">日期范围</span><b class="pf-weekly-hist-detail-v">${esc(rangeLabel)}</b></div>
              <div class="pf-weekly-hist-detail-row"><span class="pf-weekly-hist-detail-k">挑战站点</span><b class="pf-weekly-hist-detail-v">${esc(hSite.name)}</b></div>
              <div class="pf-weekly-hist-detail-row"><span class="pf-weekly-hist-detail-k">金牌线</span><b class="pf-weekly-hist-detail-v">${hGold} 分</b></div>
              <div class="pf-weekly-hist-detail-row"><span class="pf-weekly-hist-detail-k">本周奖励</span><b class="pf-weekly-hist-detail-v pf-weekly-hist-detail-reward">+¥${WEEKLY_CHALLENGE.BONUS_COINS} · +${WEEKLY_CHALLENGE.BONUS_XP} EXP</b></div>
              <p class="pf-weekly-hist-detail-note">${detailNote}</p>
            </div>
          </div>`;
        }).join('')}
      </div>` : '';
    const siteCards = STUNT_CHALLENGES.map((s) => {
      const best = bests[s.id] || 0;
      const goldLine = Math.max(0, ...s.tiers.map((t) => (Number.isFinite(Number(t?.min)) ? Number(t.min) : 0)));
      const medal = challengeTier(best, s);
      const medalName = medal ? medal.name : '未获奖';
      const medalCol = medal && Number.isFinite(Number(medal.color)) ? hex(Number(medal.color)) : '#9fb6c4';
      const sc = esc(s.color || '#ffd447');
      return `<div class="pf-stunt-best" data-stunt-site="${esc(s.id)}" data-best="${best}" data-gold="${goldLine}" data-medal="${medal ? esc(medal.id) : 'none'}" style="--site-col:${sc}">
        <div class="pf-stunt-best-head">
          <b class="pf-stunt-best-name">${esc(s.name)}</b>
          <span class="pf-tag">${esc(s.shortName)}</span>
          <span class="pf-stunt-medal" style="--medal-col:${esc(medalCol)}">${esc(medalName)}</span>
        </div>
        <div class="pf-statline">
          <span>最佳 <b>${best} 分</b></span>
          <span>金牌线 <b>${goldLine} 分</b></span>
        </div>
      </div>`;
    }).join('');
    return `<div class="pf-stunt-board" id="pf-stunt-board">
      <div class="pf-sec"><h4>🎯 今日每日特技挑战</h4><span class="pf-count">每日 0 点刷新</span></div>
      ${dailyCard}
      ${streakChip}
      <p class="pf-stunt-hint">完成当日站点挑战即可领取（每天一次）</p>
      <div class="pf-sec"><h4>🏆 三站最佳成绩</h4><span class="pf-count">累计完成 ${completed} 次</span></div>
      <div class="pf-grid">${siteCards}</div>
      ${weeklyCard}
      ${historyHtml}
    </div>`;
  }

  _profileCollectionHtml() {
    const g = this.game;
    const eco = g.economy;
    const col = eco.data.collection;
    const st = eco.data.stats;
    const fishCards = FISH_BOOK.map((f) => {
      const n = st.fish ? (st[`${f.id}Fish`] || 0) : 0;
      const count = f.id === 'small' ? (st.fish || 0) : (st[`${f.id}Fish`] || 0);
      return `<div class="pf-item ${count > 0 ? 'got' : ''}"><b>${f.name}</b><small>${f.desc}</small><div class="pf-statline"><span>已收集 <b>${count}</b> 条</span></div></div>`;
    }).join('');
    const chestCards = CHEST_DEFS.map((c) => {
      const got = Boolean(col.chests[c.id]);
      return `<div class="pf-item ${got ? 'got' : 'locked'}"><b>${got ? c.name : '？？？隐藏宝箱'}</b><small>${got ? '已开启 ✓' : `线索：${c.hint}`}</small></div>`;
    }).join('');
    const souvenirCards = SOUVENIR_DEFS.map((sv) => {
      const got = Boolean(col.souvenirs[sv.id]);
      return `<div class="pf-item ${got ? 'got' : 'locked'}"><b>${got ? sv.name : '？？？纪念品'}</b><small>${got ? '已收入图鉴 ✓' : `线索：${sv.hint}`}</small></div>`;
    }).join('');
    const specialCards = SPECIAL_VEHICLE_DEFS.map((sp) => {
      const got = Boolean(col.specialVehicles[sp.id]);
      return `<div class="pf-item ${got ? 'got' : 'locked'}"><b>${got ? sp.name : '？？？特殊载具'}</b><small>${got ? sp.desc : `线索：${sp.hint}`}</small></div>`;
    }).join('');
    const bikeCards = BIKE_ORDER.map((id) => {
      const b = BIKE_TYPES[id];
      const owned = eco.ownsBike(id);
      const ridden = Boolean(eco.data.bikes.ridden?.[id]);
      return `<div class="pf-item ${owned || ridden ? 'got' : 'locked'}"><b>${owned || ridden ? b.name : '？？？' + (b.special ? '特殊自行车' : '自行车')}</b><small>${owned ? '已拥有' : ridden ? '曾骑过 · 未拥有' : b.special ? `线索：${'海角灯塔旁'}` : `售价 ¥${b.price}`}</small></div>`;
    }).join('');
    const hiddenTotal = ACHIEVEMENTS.filter((a) => a.hidden).length;
    const hiddenGot = ACHIEVEMENTS.filter((a) => a.hidden && g.achievements.isUnlocked(a.id)).length;
    const bar = (got, total) => `<span class="pf-secbar"><span style="--pct:${Math.round(got / Math.max(1, total) * 100)}%"></span></span><span class="pf-count">${got} / ${total}</span>`;
    const chestN = Object.values(col.chests).filter(Boolean).length;
    const souvN = Object.values(col.souvenirs).filter(Boolean).length;
    const specN = Object.values(col.specialVehicles).filter(Boolean).length;
    const bikeN = (eco.data.bikes.owned || []).length;
    return `
      <div class="pf-sec"><h4>🐟 鱼类图鉴</h4>${bar(FISH_BOOK.filter((f) => (f.id === 'small' ? st.fish : st[`${f.id}Fish`]) > 0).length, FISH_BOOK.length)}</div>
      <div class="pf-grid">${fishCards}</div>
      <div class="pf-sec"><h4>📦 隐藏宝箱</h4>${bar(chestN, CHEST_DEFS.length)}</div>
      <div class="pf-grid">${chestCards}</div>
      <div class="pf-sec"><h4>🏙 城市纪念品</h4>${bar(souvN, SOUVENIR_DEFS.length)}</div>
      <div class="pf-grid">${souvenirCards}</div>
      <div class="pf-sec"><h4>✨ 特殊载具</h4>${bar(specN, SPECIAL_VEHICLE_DEFS.length)}</div>
      <div class="pf-grid">${specialCards}</div>
      <div class="pf-sec"><h4>🚲 自行车图鉴</h4>${bar(bikeN, BIKE_ORDER.length)}</div>
      <div class="pf-grid">${bikeCards}</div>
      <div class="pf-sec"><h4>🏆 隐藏成就</h4>${bar(hiddenGot, hiddenTotal)}</div>
      <p class="pf-note">💡 宝箱与特殊载具靠近后按 F 互动；纪念品走上去自动收集；金鱼与鱼王在街道上收集。集齐纪念品与宝箱还能解锁额外成就与技能点！</p>`;
  }

  _profileAchievementsHtml() {
    const g = this.game;
    const mgr = g.achievements;
    const sum = mgr.summary();
    // 4.17: achievement points + medal rank strip (separate from the `.pf-ach-cat` chips)
    const points = achievementPoints(sum.unlocked);
    const rank = achievementRank(sum.unlocked, sum.total);
    const rankCol = esc(ACH_MEDAL_COLORS[rank.id] || '#4fc3f7');
    const medalPct = Math.round(rank.progress01 * 100);
    const nextHint = rank.next == null
      ? '已达最高等级'
      : `再解锁 ${Math.max(0, rank.next - sum.unlocked)} 项升到${rank.nextLabel}`;
    const medalTiers = ACHIEVEMENT_RANKS.map((r) => {
      const min = r.id === 'legend' ? Math.max(1, sum.total) : r.min;
      const reached = sum.unlocked >= min;
      const current = r.id === rank.id;
      const col = esc(ACH_MEDAL_COLORS[r.id] || '#9fb6c4');
      return `<span class="pf-medal-tier ${reached ? 'reached' : ''} ${current ? 'current' : ''}" style="--tier-col:${col}" title="解锁 ${min} 项">${esc(r.label)}</span>`;
    }).join('');
    const medalStrip = `<div class="pf-medal-strip" data-medal-rank="${esc(rank.id)}" data-medal-points="${points}" style="--medal-col:${rankCol}">
      <div class="pf-medal-head">
        <span class="pf-medal-points">🏅 成就点数 <b>${points}</b></span>
        <span class="pf-medal-badge">${ACH_MEDAL_ICONS[rank.id] || '🎖'} ${esc(rank.label)}</span>
      </div>
      <div class="pf-medal-next">${esc(nextHint)}</div>
      <div class="pf-medal-bar"><i style="--pct:${medalPct}%"></i></div>
      <div class="pf-medal-tiers">${medalTiers}</div>
    </div>`;
    const catBar = `<div class="pf-ach-cat">${Object.entries(ACH_CATEGORIES).map(([id, c]) => {
      const cc = sum.cats[id] || { unlocked: 0, total: 0 };
      return `<span class="pf-tab pf-ach-cat-tab" style="--ac-col:${c.color}">${c.label} ${cc.unlocked}/${cc.total}</span>`;
    }).join('')}<span class="pf-tab pf-ach-cat-tab pf-ach-cat-total">总进度 ${sum.unlocked}/${sum.total}</span></div>`;
    const groups = Object.keys(ACH_CATEGORIES).map((cat) => {
      const defs = ACHIEVEMENTS.filter((a) => a.cat === cat);
      const rows = defs.map((def) => {
        const rec = mgr.data[def.id] || { progress: 0, unlocked: false };
        const hiddenLocked = def.hidden && !rec.unlocked;
        const p = Math.min(def.target, rec.progress || 0);
        const pct = Math.round(p / def.target * 100);
        const col = ACH_CATEGORIES[cat].color;
        return `<div class="pf-ach ${rec.unlocked ? 'unlocked' : ''}" style="--ac-col:${col}">
          <span class="pf-ach-ico">${iconSvg(hiddenLocked ? 'sparkles' : def.icon)}</span>
          <div><b>${hiddenLocked ? '？？？隐藏成就' : def.name}${hiddenLocked ? '' : ` <small class="pf-ach-reward">· +¥${def.reward.coins}${def.reward.xp ? ` · +${def.reward.xp} EXP` : ''}${def.reward.sp ? ' · 技能点+1' : ''}</small>`}</b>
            <small>${hiddenLocked ? '完成某种特殊条件后揭晓' : def.desc}</small>
            ${!rec.unlocked && !hiddenLocked ? `<div class="pf-achbar"><span style="--pct:${pct}%"></span></div>` : ''}
          </div>
          <span class="pf-ach-state ${rec.unlocked ? 'done' : ''}">${rec.unlocked ? '✓ 已解锁' : hiddenLocked ? '隐藏' : `${Math.floor(p)} / ${def.target}`}</span>
        </div>`;
      }).join('');
      return `<div class="pf-sec"><h4 class="pf-ach-cat-title" style="--ac-col:${ACH_CATEGORIES[cat].color}">${ACH_CATEGORIES[cat].label}成就</h4><span class="pf-count">${defs.filter((d) => mgr.isUnlocked(d.id)).length} / ${defs.length}</span></div>${rows}`;
    }).join('');
    return medalStrip + catBar + groups;
  }

  _profileRacesHtml() {
    const g = this.game;
    const reqLabel = { any: '任意载具', bike: '自行车', car: '汽车' };
    const activeId = g.races.activeId();
    const cards = RACES.map((def) => {
      const rec = g.economy.raceRecord(def.id);
      const isActive = activeId === def.id;
      const total = Math.round(def.cps.reduce((sum, cp, i) => {
        const a = i === 0 ? def.start : def.cps[i - 1];
        return sum + Math.hypot(cp.x - a.x, cp.z - a.z);
      }, 0));
      const recordTxt = rec && rec.best != null ? `最佳 ${rec.best.toFixed(1)}s · 最佳名次 第${rec.bestRank}名 · 夺冠 ${rec.wins || 0} 次` : '尚未完成过';
      return `<div class="pf-race ${isActive ? 'active' : ''}" style="--rc-col:${def.color}">
        <span class="pf-race-ico">${iconSvg(def.icon)}</span>
        <div class="pf-race-main">
          <b>${def.name}</b><span class="pf-race-tag">${reqLabel[def.req]} · ${def.cps.length} 检查点 · ${total}m · 限时 ${def.timeLimit}s</span>
          <p>${def.desc}</p>
          <small>🏁 ${esc(recordTxt)}</small>
        </div>
        <div class="pf-race-side">
          <span class="pf-reward">+¥${def.reward} · +${def.xp} EXP</span>
          ${isActive
            ? `<button class="v2-btn sm warn" data-pf-act="race-abandon" data-id="${def.id}">放弃比赛</button>`
            : `<button class="v2-btn sm" data-pf-act="race-start" data-id="${def.id}">开始比赛</button>`}
        </div>
      </div>`;
    }).join('');
    return cards + `<p class="pf-note">💡 点击「开始比赛」后会直接把你和比赛载具送到起点（汽车赛由赛事方提供跑车，自行车赛使用你当前选中的座驾），3-2-1 后与 AI 对手同时出发。按名次发放金币与经验，并在「成就」中记录冠军次数。</p>`;
  }

  _profileJobsHtml() {
    const g = this.game;
    const st = g.economy.data.stats;
    const activeId = g.jobs?.activeId();
    const raceBusy = Boolean(g.races?.isActive());
    const rec = {
      taxi: { line: `已完成 ${st.taxiFares || 0} 单载客 · 累计收入 ¥${st.taxiEarned || 0}`, extra: '公司可派出出租车到最近的空路边（借用，收工后自动归还）' },
      delivery: { line: `已完成 ${st.deliveries || 0} 单配送 · 累计收入 ¥${st.deliveryEarned || 0} · 最高连击 ×${st.bestCombo || 0}`, extra: '没有载具时会借你一辆电动自行车（收工后归还）' },
    };
    const cards = Object.values(JOBS).map((def) => {
      const isActive = activeId === def.id;
      const cur = isActive ? g.jobs.hudInfo() : null;
      return `<div class="pf-race ${isActive ? 'active' : ''}" style="--rc-col:${def.color}">
        <span class="pf-race-ico">${iconSvg(def.icon)}</span>
        <div class="pf-race-main">
          <b>${def.name}</b><span class="pf-race-tag">${def.id === 'taxi' ? '需要出租车' : '自行车 / 汽车均可'}</span>
          <p>${def.desc}</p>
          <small>📈 ${rec[def.id].line}<br/>💡 ${def.hint} · ${rec[def.id].extra}</small>
        </div>
        <div class="pf-race-side">
          ${isActive
            ? `${cur ? `<span class="pf-reward">${cur.reward || ''}</span>` : ''}<button class="v2-btn sm warn" data-pf-act="job-stop" data-id="${def.id}">结束工作</button>`
            : `<button class="v2-btn sm ${raceBusy ? 'off' : ''}" data-pf-act="job-start" data-id="${def.id}" ${raceBusy ? 'disabled' : ''}>开始接单</button>`}
        </div>
      </div>`;
    }).join('');
    return cards + `<p class="pf-note">💡 工作中 HUD 左侧会显示职业追踪面板（状态 / 距离 / 倒计时 / 预计收入），雷达与 3D 光柱会指向乘客与目的地。按 K →「职业」可随时收工；开始比赛会先结束当前工作。载客与配送订单都会奖励金币、经验并计入职业成就（出租车新星 / 金牌司机 / 配送新手 / 闪送之王 / 连击达人）。</p>`;
  }

  /** Live summary of the active slot (used for the current slot card so unsaved changes show up). */
  _liveSlotSummary() {
    const eco = this.game.economy;
    const p = eco.data;
    return {
      slot: eco.slot,
      exists: true,
      level: p.progression?.level || 1,
      coins: Math.floor(p.coins || 0),
      title: p.chapters?.title || '',
      missions: Object.values(p.missions || {}).filter((m) => m?.done).length,
      achievements: Object.values(p.achievements || {}).filter((a) => a?.unlocked).length,
    };
  }

  _profileSaveHtml() {
    const g = this.game;
    const eco = g.economy;
    const mig = eco.migratedFrom
      ? `（本次已从旧存档 ${eco.migratedFrom.key} v${eco.migratedFrom.version} 自动迁移）`
      : eco.restoredFromBackup ? '（本次已从自动备份恢复）' : '';
    const live = this._liveSlotSummary();
    const slotCards = Array.from({ length: SLOT_COUNT }, (_, i) => {
      const n = i + 1;
      const cur = n === eco.slot;
      const info = cur ? live : (eco.slotInfo(n) || { slot: n, exists: false, level: 0, coins: 0, title: '', missions: 0, achievements: 0 });
      const name = g.saveSystem?.slotName?.(n) || `槽位 ${n}`;
      const sum = info.exists
        ? `Lv.${info.level} · ${fmt(info.coins)}${info.title ? ` · 头衔「${esc(info.title)}」` : ''} · ${info.missions} 个任务 · ${info.achievements} 项成就`
        : '空槽位 · 新档从 Lv.1 / ¥500 开始';
      return `<div class="pf-slot ${cur ? 'current' : ''} ${info.exists ? '' : 'empty'}" data-slot="${n}">
        <div class="pf-slot-head"><b title="槽位 ${n}">${esc(name)}</b>${cur ? '<span class="pf-slot-badge">当前</span>' : ''}</div>
        <small>${sum}</small>
        <div class="pf-slot-rename">
          <input class="pf-slot-name" data-slot="${n}" type="text" maxlength="${SLOT_NAME_MAX}" value="${esc(name)}" placeholder="槽位 ${n}" aria-label="槽位 ${n} 名称" autocomplete="off" spellcheck="false" />
          <button type="button" class="v2-btn sm ghost pf-slot-rename-btn" data-pf-act="rename-slot" data-id="${n}">改名</button>
        </div>
        <div class="pf-slot-acts">
          <button class="v2-btn sm ${cur ? 'off' : 'ghost'}" data-pf-act="slot-switch" data-id="${n}" ${cur ? 'disabled' : ''}>${cur ? '当前槽位' : info.exists ? '切换' : '新建并切换'}</button>
          ${cur ? '<button class="v2-btn sm warn" data-pf-act="slot-reset">重置本槽位</button>' : ''}
        </div>
      </div>`;
    }).join('');
    const bak = eco.backupInfo();
    const older = eco.backupList().filter((b) => b.index > 0);
    const bakTxt = bak
      ? `Lv.${bak.level} · ¥${bak.coins} · 已完成 ${bak.missions} 个任务 · ${bak.achievements} 项成就（${bak.bytes} 字符）`
      : '暂无自动备份';
    const olderHtml = older.length
      ? `<div class="pf-backup-list">${older.map((b) => `<div class="pf-backup-row">
          <small>旧备份 #${b.index + 1} · Lv.${b.level} · ¥${b.coins} · 已完成 ${b.missions} 个任务 · ${b.achievements} 项成就（${b.bytes} 字符）</small>
          <button class="v2-btn sm ghost" data-pf-act="save-restore-backup-old" data-id="${b.index}">恢复此备份</button>
        </div>`).join('')}</div>`
      : '';
    const exportStr = g.saveSystem.exportString();
    return `
      <div class="pf-sec"><h4>存档槽位</h4><span class="pf-count">当前：槽位 ${eco.slot} / ${SLOT_COUNT}</span></div>
      <div class="pf-slots">${slotCards}</div>
      <div class="pf-hero"><div class="pf-hero-main"><b>本地存档 v${SAVE_VERSION} ${eco.storageOk ? '· 正常' : '· localStorage 不可用（仅本次会话有效）'}</b>
        <small>存档包含：等级 / 经验 / 技能、金币、车辆与自行车、任务与比赛记录、收集图鉴、成就、章节头衔、服装、设置${mig}</small></div></div>
      <div class="pf-sec"><h4>自动备份</h4><span class="pf-count">${bak ? '可恢复' : older.length ? '仅旧备份' : '暂无'}</span></div>
      <div class="pf-hero"><div class="pf-hero-main"><b>${bakTxt}</b>
        <small>每个槽位最多保留 3 份自动备份（最新 → 旧）；每次启动游戏或导入 / 重置存档前会自动保存一份快照，主存档损坏时会按新 → 旧依次尝试回退。</small></div></div>
      <div class="pf-save-row">
        <button class="v2-btn sm ghost" data-pf-act="save-backup-now">立即备份当前存档</button>
        <button class="v2-btn sm warn ${bak ? '' : 'off'}" data-pf-act="save-restore-backup" ${bak ? '' : 'disabled'}>恢复备份</button>
      </div>
      ${olderHtml}
      <div class="pf-sec"><h4>导出存档</h4><span class="pf-count">${exportStr.length} 字符</span></div>
      <textarea class="pf-textarea" id="pf-export-text" readonly>${esc(exportStr)}</textarea>
      <div class="pf-save-row">
        <button class="v2-btn sm" data-pf-act="save-download">下载存档文件</button>
        <button class="v2-btn sm ghost" data-pf-act="save-copy">复制到剪贴板</button>
      </div>
      <div class="pf-sec"><h4>导入存档</h4><span class="pf-count">支持旧版 v2 / v3 存档自动迁移</span></div>
      <textarea class="pf-textarea" id="pf-import-text" placeholder="把导出的存档 JSON 粘贴到这里，或点击下方按钮选择存档文件…"></textarea>
      <div class="pf-save-row">
        <button class="v2-btn sm" data-pf-act="save-import">导入存档</button>
        <label class="v2-btn sm ghost pf-file-label">选择存档文件…<input type="file" id="pf-import-file" accept="application/json,.json" class="pf-file-input" /></label>
      </div>
      <p class="pf-msg" id="pf-save-msg" role="status" hidden></p>
      <p class="pf-note">⚠️ 导入会覆盖当前槽位（槽位 ${eco.slot}）的角色档案与设置（导入前建议先导出一份备份）。旧版 pelican_roundabout_profile_v2 存档仅会在槽位 1 首次启动时自动升级到 v${SAVE_VERSION}。</p>`;
  }

  /** Inline status / error line inside the save tab (stays visible even when opened over the pause screen). */
  _profileMsg(text, error = false) {
    const el = this.bodyEl?.querySelector('#pf-save-msg');
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || '';
    el.classList.toggle('err', Boolean(error));
  }

  _profileAction(act, id, btn) {
    const g = this.game;
    if (act !== 'slot-reset') this._slotResetArmedAt = 0;
    if (act === 'skill') {
      const res = g.progression.unlock(id);
      if (!res.ok) {
        g.hud.toast({ title: '无法解锁', sub: res.reason, icon: 'info', variant: 'banana', duration: 1600 });
        g.audio.sfxClick();
        return;
      }
      const def = res.skill;
      g.audio.sfxPowerUp?.('boost');
      g.audio.sfxCash?.();
      g.hud.toast({ title: `技能解锁：${def.name} Lv.${res.level}`, sub: def.perLevel, icon: def.icon, variant: 'combo', duration: 2600 });
      if (id === 'vitality') g.player.hp = Math.min(g.maxHp(), (g.player.hp || 0) + 20);
      g.hud.setMaxHp(g.maxHp());
      g.hud.setHp(g.player.hp, g.maxHp(), false);
      g.lastHappyT = g.elapsed;
      this.openProfile('growth');
    } else if (act === 'job-start') {
      if (g.state === 'PAUSED') g.resumeRun(); // starting work from the pause menu resumes the run first
      this.close();
      const res = g.jobs.start(id);
      if (!res.ok) g.hud.toast({ title: '无法开始工作', sub: res.reason || '', icon: 'info', variant: 'banana', duration: 2000 });
    } else if (act === 'job-stop') {
      g.jobs.abandon();
      this.openProfile('jobs');
    } else if (act === 'race-start') {
      if (g.state === 'PAUSED') g.resumeRun(); // starting a race from the pause menu resumes the run first
      this.close();
      const res = g.races.start(id);
      if (!res.ok) g.hud.toast({ title: '无法开始比赛', sub: res.reason || '', icon: 'info', variant: 'banana', duration: 1800 });
    } else if (act === 'race-abandon') {
      g.races.abandon();
      this.openProfile('races');
    } else if (act === 'save-download') {
      const filename = g.saveSystem.download();
      g.hud.toast({ title: '已导出存档', sub: filename, icon: 'check', variant: 'combo', duration: 2200 });
    } else if (act === 'save-copy') {
      const ta = this.bodyEl.querySelector('#pf-export-text');
      const text = ta ? ta.value : g.saveSystem.exportString();
      const done = () => g.hud.toast({ title: '已复制到剪贴板', sub: '妥善保存这份存档文本吧', icon: 'check', variant: 'combo', duration: 1800 });
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done).catch(() => { if (ta) { ta.select(); document.execCommand?.('copy'); done(); } });
      else if (ta) { ta.select(); document.execCommand?.('copy'); done(); }
    } else if (act === 'rename-slot') {
      const slot = Number(id);
      const input = this.bodyEl?.querySelector(`input.pf-slot-name[data-slot="${slot}"]`);
      const name = g.saveSystem.setSlotName(slot, input ? input.value : '');
      g.audio?.sfxButton?.();
      this.openProfile('save');
      g.hud.toast({ title: '槽位已改名', sub: `槽位 ${slot}：${name}`, icon: 'check', variant: 'combo', duration: 2000 });
    } else if (act === 'slot-switch') {
      const target = Number(id);
      if (target === g.economy.slot) { g.audio.sfxClick(); return; }
      try {
        // switchSlot saves the current slot, loads the target and restarts live systems (closes the panel)
        const res = g.saveSystem.switchSlot(target);
        g.hud.toast({ title: `已切换到槽位 ${res.slot}`, sub: `当前档案 Lv.${g.progression.level} · ¥${g.economy.coins}`, icon: 'check', variant: 'golden', duration: 2600 });
        g.audio.sfxMissionComplete?.();
      } catch (err) {
        this._profileMsg(`切换槽位失败：${err?.message || '无效的存档槽位'}`, true);
        g.audio.sfxClick();
      }
    } else if (act === 'slot-reset') {
      const now = Date.now();
      // guarded two-click button: the first click only arms it, the second within 4 s resets the slot
      if (!btn || btn.dataset.armed !== '1' || now > (this._slotResetArmedAt || 0)) {
        if (btn) { btn.dataset.armed = '1'; btn.textContent = '再次点击确认重置'; }
        this._slotResetArmedAt = now + 4000;
        this._profileMsg('再次点击「确认重置」将清空当前槽位（会先把原存档备份为最新自动备份，可在下方恢复）', false);
        g.audio.sfxClick();
        return;
      }
      btn.dataset.armed = '0';
      this._slotResetArmedAt = 0;
      try {
        g.economy.resetAll(); // rotates the current profile into the latest backup first
        g.saveSystem._refreshLive?.();
        g.hud.toast({ title: `已重置槽位 ${g.economy.slot}`, sub: '原存档已备份，可在「存档」页恢复', icon: 'check', variant: 'golden', duration: 2600 });
        g.audio.sfxMissionComplete?.();
      } catch (err) {
        this._profileMsg(`重置槽位失败：${err?.message || '未知错误'}`, true);
        g.audio.sfxClick();
      }
    } else if (act === 'save-backup-now') {
      const ok = g.economy.backupNow();
      g.audio.sfxClick();
      this.openProfile('save');
      this._profileMsg(ok ? '已备份当前存档：主存档损坏或误操作时可在本页恢复' : '备份失败：localStorage 不可用，请检查浏览器隐私设置', !ok);
      if (ok) g.hud.toast({ title: '已备份当前存档', sub: '主存档损坏或误操作时可在「存档」页恢复', icon: 'check', variant: 'combo', duration: 2000 });
    } else if (act === 'save-restore-backup' || act === 'save-restore-backup-old') {
      const index = id === undefined || id === '' ? 0 : Number(id);
      const idx = Number.isInteger(index) && index >= 0 ? index : 0;
      // keep the panel open on failure so the error is readable even above the pause screen
      try {
        g.saveSystem.restoreBackup(idx);
        g.hud.toast({ title: idx === 0 ? '已恢复自动备份！' : `已恢复旧备份 #${idx + 1}！`, sub: `当前档案 Lv.${g.progression.level} · ¥${g.economy.coins}`, icon: 'check', variant: 'golden', duration: 2800 });
        g.audio.sfxMissionComplete?.();
      } catch (err) {
        this._profileMsg(`恢复备份失败：${err?.message || '没有可用的自动备份'}`, true);
        g.audio.sfxClick();
      }
    } else if (act === 'save-import') {
      const ta = this.bodyEl.querySelector('#pf-import-text');
      const text = (ta?.value || '').trim();
      if (!text) { this._profileMsg('没有可导入的内容：请先粘贴存档 JSON 或选择存档文件', true); g.audio.sfxClick(); return; }
      try {
        // importString validates first; on success it refreshes live systems and closes the panel
        g.saveSystem.importString(text);
        g.hud.toast({ title: '存档导入成功！', sub: `已恢复 Lv.${g.progression.level} 的鹈鹕档案 · v${SAVE_VERSION}`, icon: 'check', variant: 'golden', duration: 2800 });
        g.audio.sfxMissionComplete?.();
      } catch (err) {
        this._profileMsg(`存档导入失败：${err?.message || '存档格式不正确'}`, true);
        g.audio.sfxClick();
      }
    }
    void btn;
  }

  /* ------------------------------ Bail / jail ------------------------------ */
  openBail({ fine = 150, stars = 1 } = {}) {
    const g = this.game;
    const can = g.economy.canAfford(fine);
    this._show('bail', '被警察拘留了！', `通缉 ★${stars} 的鹈鹕被带进了警察局——交保释金可以立刻恢复自由（保释金会从金币中扣除）。`, `
      <div class="bail-box">
        <div class="bail-emoji">🚓</div>
        <p>保释金：<b>${fmt(fine)}</b> · 当前金币：<b>${fmt(g.economy.coins)}</b></p>
        ${can ? '' : '<p class="bail-warn">金币不够交保释金……只能重新开始了。</p>'}
        <div class="bail-actions">
          <button class="v2-btn big ${can ? '' : 'off'}" id="bail-pay" ${can ? '' : 'disabled'}>支付 ${fmt(fine)} 保释出狱</button>
          <button class="v2-btn ghost" id="bail-retry">重新开始</button>
          <button class="v2-btn ghost" id="bail-home">返回首页</button>
        </div>
      </div>`);
    this.bodyEl.querySelector('#bail-pay')?.addEventListener('click', () => { if (g.economy.canAfford(fine)) { this.close(); g.menus._afterBail = true; g._bailOut(fine); } });
    this.bodyEl.querySelector('#bail-retry')?.addEventListener('click', () => { this.close(); g.restartRun(); });
    this.bodyEl.querySelector('#bail-home')?.addEventListener('click', () => { this.close(); g.goHome(); });
  }
}
