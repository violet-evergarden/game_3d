import { MISSIONS, MISSION_CATEGORIES } from '../game/Missions.js';
import { OUTFITS, UPGRADES } from '../game/Economy.js';
import { CAR_PRICES, CAR_SHOP_ORDER, CAR_LABELS, VEHICLE_STATS } from '../entities/DriveCar.js';

const fmt = (n) => `¥${Math.floor(n)}`;
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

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
      } else if (e.code === 'KeyM' && this.kind && this.kind !== 'bail' && this.kind !== 'arcade') {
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
    el.addEventListener('click', (e) => { if (e.target === el) this.close(); });
    el.querySelector('.v2-close').addEventListener('click', () => this.close());
  }

  _show(kind, title, sub, html) {
    this._ensure();
    this.kind = kind;
    this.titleEl.textContent = title;
    this.subEl.textContent = sub || '';
    this.coinsEl.textContent = `🪙 ${fmt(this.game.economy.coins)}`;
    this.bodyEl.innerHTML = html;
    this.root.classList.add('open');
    this.root.dataset.kind = kind;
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
      return `<div class="m-card ${active ? 'active' : ''} ${done ? 'done' : ''}">
        <div class="m-main">
          <div class="m-top"><span class="m-cat" style="background:${cat.color}22;color:${cat.color};border-color:${cat.color}66">${cat.label}</span><b>${m.title}</b>${done ? `<span class="m-done">✓ 已完成${bestTxt}${times}</span>` : ''}${active ? '<span class="m-live">● 进行中</span>' : ''}</div>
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
      return `<div class="o-card ${isCur ? 'active' : ''}">
        <div class="o-swatch" style="background:linear-gradient(135deg, ${hex(o.scarf)} 0 58%, ${hex(o.tip)} 58% 100%)"></div>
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

  /* ------------------------------ Garage ------------------------------ */
  openGarage() {
    const g = this.game;
    const eco = g.economy;
    const owned = eco.data.owned || [];
    const ownedHtml = owned.length ? owned.map((rec) => {
      const st = VEHICLE_STATS[rec.type] || {};
      const up = rec.upgrades || {};
      const maxHp = eco.ownedMaxHp(rec);
      const upRow = Object.entries(UPGRADES).map(([key, def]) => {
        const lv = up[key] || 0;
        const cost = eco.upgradeCost(rec, key);
        const pips = Array.from({ length: def.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
        return `<div class="g-up"><span>${def.name} <span class="g-pips">${pips}</span></span>${cost == null ? '<em>已满级</em>' : `<button class="v2-btn sm ${eco.canAfford(cost) ? '' : 'off'}" data-g="up" data-id="${rec.id}" data-key="${key}">${fmt(cost)}</button>`}</div>`;
      }).join('');
      return `<div class="g-card">
        <div class="g-top"><b>${CAR_LABELS[rec.type] || rec.type}</b><span>极速 ${Math.round(st.max * 1.15 * 3.6)} km/h · 耐久 ${maxHp}</span></div>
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

    this._show('garage', '地下车库 · 车行', '提车、改装升级、购买新车——全部自动保存', `
      <h3 class="v2-h">我的车库</h3><div class="g-grid">${ownedHtml}</div>
      <h3 class="v2-h">车行 · 购车</h3><div class="s-grid">${shopHtml}</div>`);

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

  /* ------------------------------ Bail / jail ------------------------------ */
  openBail({ fine = 150, stars = 1 } = {}) {
    const g = this.game;
    const can = g.economy.canAfford(fine);
    this._show('bail', '被警察拘留了！', `通缉 ★${stars} 的鹈鹕被带进了警察局——交保释金可以立刻恢复自由（已花费的分数不受影响）。`, `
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
