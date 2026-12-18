import { CAR_PRICES, CAR_LABELS, VEHICLE_STATS } from '../entities/DriveCar.js';

const PROFILE_KEY = 'pelican_roundabout_profile_v2';

/** Buyable pelican outfits (scarf colour + tip + hat accessory). */
export const OUTFITS = [
  { id: 'classic', name: '经典红围巾', desc: '最初的鹈鹕造型', price: 0, scarf: 0xe63c48, tip: 0xfff3da, hat: null },
  { id: 'sunny', name: '阳光橙 · 棒球帽', desc: '橙色围巾 + 黄色棒球帽', price: 160, scarf: 0xff8a3c, tip: 0xffe9c0, hat: 'cap' },
  { id: 'mint', name: '薄荷青 · 墨镜', desc: '青色围巾 + 酷炫墨镜', price: 220, scarf: 0x18a7a0, tip: 0xd9fff6, hat: 'shades' },
  { id: 'royal', name: '皇家紫 · 礼帽', desc: '紫色围巾 + 绅士礼帽', price: 320, scarf: 0x8b5cf6, tip: 0xf3e8ff, hat: 'tophat' },
  { id: 'racer', name: '赛车黄 · 头盔', desc: '黄色围巾 + 赛车头盔', price: 420, scarf: 0xffc93c, tip: 0xfff6d6, hat: 'helmet' },
];

export const UPGRADES = {
  engine: { name: '引擎强化', desc: '每级极速 +7% · 加速 +10%', max: 3, costs: [180, 320, 520] },
  handling: { name: '操控调校', desc: '每级转向 +6% · 抓地 +7%', max: 3, costs: [150, 280, 460] },
  armor: { name: '装甲加固', desc: '每级最大耐久 +30', max: 3, costs: [160, 300, 480] },
};

function defaultProfile() {
  return {
    coins: 500,
    owned: [], // [{ id, type, variant, upgrades: {engine,handling,armor} }]
    outfit: 'classic',
    outfits: ['classic'],
    missions: {}, // id -> { done, times, best }
    records: { driftBest: 0, raceBest: null, escapeBest: null, totalEarned: 0, ko: 0, deliveries: 0, arrests: 0, bailPaid: 0 },
    stats: { earned: 0, spent: 0, fish: 0 },
    _nextOwnedId: 1,
  };
}

/** Persistent wallet, garage, upgrades, outfits and mission records. */
export class Economy {
  constructor() {
    this.data = defaultProfile();
    this.load();
  }

  load() {
    try {
      const raw = window.localStorage.getItem(PROFILE_KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      const d = defaultProfile();
      this.data = {
        ...d,
        ...(p && typeof p === 'object' ? p : {}),
        records: { ...d.records, ...(p?.records || {}) },
        stats: { ...d.stats, ...(p?.stats || {}) },
        missions: { ...(p?.missions || {}) },
        outfits: Array.isArray(p?.outfits) && p.outfits.length ? p.outfits : ['classic'],
        owned: Array.isArray(p?.owned) ? p.owned : [],
      };
      for (const o of this.data.owned) {
        if (!o.upgrades) o.upgrades = { engine: 0, handling: 0, armor: 0 };
      }
      if (!OUTFITS.some((o) => o.id === this.data.outfit)) this.data.outfit = 'classic';
      if (!this.data.outfits.includes('classic')) this.data.outfits.unshift('classic');
    } catch {
      this.data = defaultProfile();
    }
  }

  save() {
    try {
      window.localStorage.setItem(PROFILE_KEY, JSON.stringify(this.data));
    } catch { /* storage unavailable */ }
  }

  resetAll() {
    const keep = this.data._nextOwnedId || 1;
    this.data = defaultProfile();
    this.data._nextOwnedId = keep + 1;
    this.save();
  }

  get coins() { return Math.floor(this.data.coins || 0); }

  addCoins(n, silent = false) {
    const v = Math.max(0, Math.floor(n));
    if (!v) return 0;
    this.data.coins = (this.data.coins || 0) + v;
    this.data.records.totalEarned = (this.data.records.totalEarned || 0) + v;
    this.data.stats.earned = (this.data.stats.earned || 0) + v;
    this.save();
    return v;
  }

  canAfford(n) { return this.coins >= n; }

  spend(n) {
    const v = Math.max(0, Math.floor(n));
    if (this.coins < v) return false;
    this.data.coins -= v;
    this.data.stats.spent = (this.data.stats.spent || 0) + v;
    this.save();
    return true;
  }

  /* ---------------- Garage ---------------- */
  hasVehicleType(type) { return this.data.owned.some((o) => o.type === type); }

  buyVehicle(type) {
    const price = CAR_PRICES[type];
    if (!price) return { ok: false, reason: '无此车型' };
    if (this.hasVehicleType(type)) return { ok: false, reason: '已拥有该车型' };
    if (!this.spend(price)) return { ok: false, reason: '金币不足' };
    const rec = { id: this.data._nextOwnedId++, type, variant: 0, upgrades: { engine: 0, handling: 0, armor: 0 } };
    this.data.owned.push(rec);
    this.save();
    return { ok: true, rec };
  }

  ownedById(id) { return this.data.owned.find((o) => o.id === id) || null; }

  upgradeCost(rec, key) {
    const def = UPGRADES[key];
    const lv = rec.upgrades?.[key] || 0;
    if (!def || lv >= def.max) return null;
    return def.costs[lv];
  }

  upgradeVehicle(id, key) {
    const rec = this.ownedById(id);
    if (!rec) return { ok: false, reason: '没有这辆车' };
    const cost = this.upgradeCost(rec, key);
    if (cost == null) return { ok: false, reason: '已满级' };
    if (!this.spend(cost)) return { ok: false, reason: '金币不足' };
    rec.upgrades = rec.upgrades || { engine: 0, handling: 0, armor: 0 };
    rec.upgrades[key] = (rec.upgrades[key] || 0) + 1;
    this.save();
    return { ok: true, rec };
  }

  /** Effective max HP for an owned vehicle with armor upgrades. */
  ownedMaxHp(rec) {
    const base = VEHICLE_STATS[rec.type]?.hp ?? 100;
    return base + 30 * (rec.upgrades?.armor || 0);
  }

  /* ---------------- Outfits ---------------- */
  ownsOutfit(id) { return this.data.outfits.includes(id); }

  buyOutfit(id) {
    const def = OUTFITS.find((o) => o.id === id);
    if (!def) return { ok: false, reason: '没有这套装扮' };
    if (this.ownsOutfit(id)) return { ok: false, reason: '已拥有' };
    if (!this.spend(def.price)) return { ok: false, reason: '金币不足' };
    this.data.outfits.push(id);
    this.save();
    return { ok: true };
  }

  setOutfit(id) {
    if (!this.ownsOutfit(id)) return false;
    this.data.outfit = id;
    this.save();
    return true;
  }

  activeOutfit() { return OUTFITS.find((o) => o.id === this.data.outfit) || OUTFITS[0]; }

  /* ---------------- Missions ---------------- */
  missionRecord(id) { return this.data.missions[id] || null; }
  isMissionDone(id) { return Boolean(this.data.missions[id]?.done); }

  recordMission(id, { reward = 0, best = null } = {}) {
    const cur = this.data.missions[id] || { done: false, times: 0, best: null };
    cur.done = true;
    cur.times = (cur.times || 0) + 1;
    if (best != null) {
      if (cur.best == null || best < cur.best) cur.best = best;
      cur.last = best;
    }
    this.data.missions[id] = cur;
    this.save();
    return cur;
  }

  setRecord(key, value, higherIsBetter = true) {
    const cur = this.data.records[key];
    const better = cur == null || (higherIsBetter ? value > cur : value < cur);
    if (better) {
      this.data.records[key] = value;
      this.save();
      return true;
    }
    return false;
  }

  bump(key, amount = 1) {
    this.data.records[key] = (this.data.records[key] || 0) + amount;
    this.save();
  }
}

export { CAR_PRICES, CAR_LABELS };
