import { DEFAULT_DENSITY } from './NPCScheduleManager.js';

/**
 * Pelican City 3.0 — CityLifeManager
 *
 * Drives the daily rhythm of the city from the 24h clock:
 *   morning   (05:30–11:00) shops open one by one, buses start running, residents head out
 *   noon      (11:00–15:00) lunch crowd at the diner, tourists fill the park, busy shops
 *   afternoon (15:00–18:30) harbor & industrial workers, shoppers
 *   evening   (18:30–22:30) entertainment district / arcade open, shops close, residents go home
 *   night     (22:30–05:30) most shops closed, residents home, more police patrols
 *
 * It publishes `phase`, `density` (for NPCScheduleManager), `busService`
 * (for TrafficManager), `extraTraffic` (ambient traffic target), `nightPatrol`
 * (for PoliceDispatchManager) and the opening state of every interior / shop.
 */

export const SHOP_HOURS = {
  shop24: { open: 0, close: 24, label: '24 小时营业', name: '鲜果便利店' },
  diner: { open: 6.5, close: 22, label: '06:30–22:00', name: '海港快餐' },
  boutique: { open: 9, close: 20, label: '09:00–20:00', name: '鹈鹕服装店' },
  arcade: { open: 9, close: 24, label: '09:00–24:00', name: '星光电玩城' },
  garage: { open: 7, close: 20.5, label: '07:00–20:30', name: '修车厂' },
  parking: { open: 0, close: 24, label: '24 小时开放', name: '立体停车楼' },
};

export const DAY_PHASES = [
  { id: 'morning', label: '早晨', from: 5.5, to: 11 },
  { id: 'noon', label: '午间', from: 11, to: 15 },
  { id: 'afternoon', label: '午后', from: 15, to: 18.5 },
  { id: 'evening', label: '傍晚', from: 18.5, to: 22.5 },
  { id: 'night', label: '深夜', from: 22.5, to: 5.5 },
];

export function phaseForHour(hour) {
  const h = ((hour % 24) + 24) % 24;
  for (const p of DAY_PHASES) {
    if (p.from < p.to) { if (h >= p.from && h < p.to) return p.id; }
    else if (h >= p.from || h < p.to) return p.id;
  }
  return 'morning';
}

const PHASE_TOAST = {
  morning: { title: '清晨 · 新的一天开始', sub: '商店陆续开门，公交车上路，居民出门上班', icon: 'flag' },
  noon: { title: '午间时分', sub: '居民们去餐厅吃午饭，公园游客和商业街人流多了起来', icon: 'fish' },
  afternoon: { title: '午后时光', sub: '海港与工业区一片忙碌，街头车流不少', icon: 'flag' },
  evening: { title: '傍晚 · 夜生活开始', sub: '电玩城和娱乐场所亮灯营业，居民陆续回家，巡警增多', icon: 'sparkles' },
  night: { title: '深夜', sub: '大多数商店已打烊，居民回家休息，夜间警察巡逻加强', icon: 'shield' },
};

const QUALITY_TRAFFIC = { high: 1, medium: 0.8, low: 0.5 };

export class CityLifeManager {
  constructor(game) {
    this.game = game;
    this.hour = 9;
    this.phase = 'morning';
    this.prevPhase = null;
    this.density = { ...DEFAULT_DENSITY.morning };
    this.shopsOpen = {};
    this.busService = { L1: 3, L2: 1 };
    this.nightPatrol = 2;
    this.extraTraffic = 24;
    this.closedIds = new Set();
    this.info = { phase: 'morning', label: '早晨', hour: 9, shops: {}, buses: true };
    this._prevClosed = '';
    this._inited = false;
  }

  isOpen(id, hour = this.hour) {
    const h = ((hour % 24) + 24) % 24;
    const sl = SHOP_HOURS[id];
    if (!sl) return true;
    if (sl.open === 0 && sl.close === 24) return true;
    return h >= sl.open && h < sl.close;
  }

  _compute(hour) {
    const h = ((hour % 24) + 24) % 24;
    const phase = phaseForHour(h);
    const sky = this.game.sky;
    const rain = sky ? Math.min(1, (sky.rain || 0) * 0.85) : 0;
    const base = DEFAULT_DENSITY[phase] || DEFAULT_DENSITY.morning;
    const d = { ...base };
    if (rain > 0.05) {
      // rain clears the park & bus queues; people shelter in shops / diners / arcade
      const moved = (d.park || 0) * 0.6 * rain + (d.busstop || 0) * 0.5 * rain;
      d.park = (d.park || 0) * (1 - 0.6 * rain);
      d.busstop = (d.busstop || 0) * (1 - 0.5 * rain);
      d.restaurant = (d.restaurant || 0) + moved * 0.35;
      d.commercial = (d.commercial || 0) + moved * 0.35;
      d.entertainment = (d.entertainment || 0) + moved * 0.3;
    }
    const qf = QUALITY_TRAFFIC[this.game.currentQuality] ?? 0.8;
    const phaseCfg = {
      morning: { traffic: 32, patrol: 2, buses: { L1: 3, L2: 1 } },
      noon: { traffic: 40, patrol: 2, buses: { L1: 4, L2: 1 } },
      afternoon: { traffic: 32, patrol: 2, buses: { L1: 3, L2: 1 } },
      evening: { traffic: 28, patrol: 3, buses: { L1: 3, L2: 1 } },
      night: { traffic: 16, patrol: 4, buses: { L1: 0, L2: 0 } },
    }[phase];
    return { hour: h, phase, density: d, extraTraffic: Math.round(phaseCfg.traffic * qf), nightPatrol: phaseCfg.patrol, busService: phaseCfg.buses, rain };
  }

  _apply(info, announce) {
    this.hour = info.hour;
    this.prevPhase = this.prevPhase || info.phase;
    const phaseChanged = this.phase !== info.phase;
    this.phase = info.phase;
    this.density = info.density;
    this.extraTraffic = info.extraTraffic;
    this.nightPatrol = info.nightPatrol;
    this.busService = info.busService;
    this.shopsOpen = {};
    this.closedIds = new Set();
    for (const id of Object.keys(SHOP_HOURS)) {
      const open = this.isOpen(id, info.hour);
      this.shopsOpen[id] = open;
      if (!open) this.closedIds.add(id);
    }
    const closedKey = [...this.closedIds].sort().join(',');
    if (closedKey !== this._prevClosed) {
      this._prevClosed = closedKey;
      this.game.interiors?.setClosed?.(this.closedIds);
    }
    this.info = { phase: this.phase, label: DAY_PHASES.find((p) => p.id === this.phase)?.label || '', hour: +info.hour.toFixed(2), shops: { ...this.shopsOpen }, buses: (info.busService.L1 || 0) > 0, extraTraffic: this.extraTraffic, nightPatrol: this.nightPatrol };
    if (phaseChanged && announce && this.prevPhase && this._inited) {
      const t = PHASE_TOAST[this.phase];
      if (t) this.game.hud?.toast?.({ title: t.title, sub: t.sub, icon: t.icon, variant: 'info', duration: 2600 });
    }
    this.prevPhase = this.phase;
  }

  update(dt, elapsed) {
    const hour = this.game.sky?.hour ?? 9;
    const info = this._compute(hour);
    this._apply(info, true);
    this._inited = true;
    if (this.game.traffic) this.game.traffic.extraTarget = this.extraTraffic;
  }

  reset() {
    this._inited = false;
    this.prevPhase = null;
    this.phase = 'morning';
    this._prevClosed = '';
    const hour = this.game.sky?.hour ?? 9;
    this._apply(this._compute(hour), false);
  }

  /** Snapshot used by HUD / tests. */
  describe() {
    return {
      hour: +this.hour.toFixed(2),
      phase: this.phase,
      label: DAY_PHASES.find((p) => p.id === this.phase)?.label || '',
      shopsOpen: { ...this.shopsOpen },
      closed: [...this.closedIds],
      busService: { ...this.busService },
      busesRunning: (this.busService.L1 || 0) + (this.busService.L2 || 0) > 0,
      nightPatrol: this.nightPatrol,
      extraTraffic: this.extraTraffic,
      density: { ...this.density },
    };
  }
}
