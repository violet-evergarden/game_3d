import { CAR_PRICES, CAR_LABELS, VEHICLE_STATS } from '../entities/DriveCar.js';
import { BIKE_TYPES } from './BikeTypes.js';
import {
  SAVE_KEY, BACKUP_KEY, LEGACY_KEYS, SAVE_VERSION, defaultProfile, migrateProfile, normalizeProfile,
} from './saveData.js';

const isProfileObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
  && ('coins' in v || 'saveVersion' in v || 'progression' in v || 'owned' in v);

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

export { SAVE_KEY, SAVE_VERSION };

/**
 * Persistent wallet, garage, upgrades, outfits, mission records, progression,
 * bikes, collectibles, achievements and race records (save v4).
 *
 * Old 2.x / 3.x profiles stored under `pelican_roundabout_profile_v2` are
 * migrated transparently on first load (see saveData.js).
 */
export class Economy {
  constructor() {
    this.data = defaultProfile();
    this.storageOk = true;
    this.migratedFrom = null;
    this.restoredFromBackup = false;
    this.load();
  }

  _read(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      this.storageOk = false;
      return null;
    }
  }

  _write(key, value) {
    try {
      window.localStorage.setItem(key, value);
      this.storageOk = true;
      return true;
    } catch {
      this.storageOk = false;
      return false;
    }
  }

  /** Parse a raw save string into a migrated profile, or null when it is not a valid profile. */
  _parseProfile(raw) {
    if (!raw) return null;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
    if (!isProfileObj(parsed)) return null;
    return parsed;
  }

  load() {
    this.migratedFrom = null;
    this.restoredFromBackup = false;
    try {
      let raw = this._read(SAVE_KEY);
      let fromKey = SAVE_KEY;
      let parsed = this._parseProfile(raw);
      if (!parsed) {
        // Main save missing or corrupted → try the automatic backup before giving up.
        const bak = this._parseProfile(this._read(BACKUP_KEY));
        if (bak) {
          this.data = migrateProfile(bak);
          this.restoredFromBackup = true;
          this._write(SAVE_KEY, JSON.stringify(this.data));
          return;
        }
        raw = null;
      }
      if (!raw) {
        for (const key of LEGACY_KEYS) {
          const legacy = this._read(key);
          const lp = this._parseProfile(legacy);
          if (lp) { raw = legacy; fromKey = key; parsed = lp; break; }
        }
      }
      if (!raw || !parsed) { this.data = defaultProfile(); return; }
      const version = Number.isFinite(parsed.saveVersion) ? parsed.saveVersion : 2;
      this.data = migrateProfile(parsed);
      if (fromKey !== SAVE_KEY || version < SAVE_VERSION) {
        this.migratedFrom = { key: fromKey, version };
        this.save(); // persist the migrated v4 profile
        if (!this._read(BACKUP_KEY)) this._write(BACKUP_KEY, JSON.stringify(this.data));
      } else {
        // Fresh boot from a valid save: snapshot it as the automatic backup for this session.
        this._write(BACKUP_KEY, JSON.stringify(this.data));
      }
    } catch {
      // Corrupted JSON / unavailable storage → fall back to a clean profile without crashing.
      this.data = defaultProfile();
    }
  }

  save() {
    this._write(SAVE_KEY, JSON.stringify(this.data));
    // First save of a brand-new profile: seed a backup so corruption is always recoverable.
    if (!this._read(BACKUP_KEY)) this._write(BACKUP_KEY, JSON.stringify(this.data));
  }

  /** Snapshot the current primary save as the automatic backup (before import / reset / manual backup). */
  backupNow() {
    try {
      const prev = window.localStorage.getItem(SAVE_KEY);
      if (prev && this._parseProfile(prev)) return this._write(BACKUP_KEY, prev);
      // No primary save yet (fresh profile) → snapshot the live profile instead.
      return this._write(BACKUP_KEY, JSON.stringify(this.data));
    } catch {
      this.storageOk = false;
      return false;
    }
  }

  /** Summary of the automatic backup for the save tab UI (or null when none exists). */
  backupInfo() {
    const raw = this._read(BACKUP_KEY);
    const parsed = this._parseProfile(raw);
    if (!raw || !parsed) return null;
    const p = migrateProfile(parsed);
    return {
      bytes: raw.length,
      coins: p.coins,
      level: p.progression.level,
      missions: Object.values(p.missions || {}).filter((m) => m?.done).length,
      achievements: Object.values(p.achievements || {}).filter((a) => a?.unlocked).length,
    };
  }

  /** Restore the automatic backup over the live profile. Returns the restored profile or null. */
  restoreBackup() {
    const raw = this._read(BACKUP_KEY);
    const parsed = this._parseProfile(raw);
    if (!raw || !parsed) return null;
    this.data = migrateProfile(parsed);
    this.restoredFromBackup = true;
    this.migratedFrom = null;
    this.save();
    return this.data;
  }

  resetAll() {
    this.backupNow();
    const keep = this.data._nextOwnedId || 1;
    this.data = defaultProfile();
    this.data._nextOwnedId = keep + 1;
    this.save();
  }

  /** Replace the whole profile (save import). Returns false if invalid. */
  importProfile(profile) {
    if (!profile || typeof profile !== 'object') return false;
    this.backupNow();
    this.data = normalizeProfile(profile);
    this.save();
    return true;
  }

  exportProfile() {
    return JSON.parse(JSON.stringify(this.data));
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
    if (price === undefined) return { ok: false, reason: '这辆特殊座驾需要去城市里探索发现' };
    if (this.hasVehicleType(type)) return { ok: false, reason: '已拥有该车型' };
    if (!this.spend(price)) return { ok: false, reason: '金币不足' };
    const rec = { id: this.data._nextOwnedId++, type, variant: 0, upgrades: { engine: 0, handling: 0, armor: 0 } };
    this.data.owned.push(rec);
    this.save();
    return { ok: true, rec };
  }

  /** Grant a special vehicle found in the world (collectible). */
  grantVehicle(type) {
    if (this.hasVehicleType(type)) return this.data.owned.find((o) => o.type === type);
    const rec = { id: this.data._nextOwnedId++, type, variant: 0, upgrades: { engine: 0, handling: 0, armor: 0 } };
    this.data.owned.push(rec);
    this.save();
    return rec;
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

  /* ---------------- Bikes ---------------- */
  ownsBike(id) { return (this.data.bikes?.owned || []).includes(id); }

  buyBike(id) {
    const def = BIKE_TYPES[id];
    if (!def) return { ok: false, reason: '没有这款自行车' };
    if (def.special) return { ok: false, reason: '特殊座驾需要去城市里探索发现' };
    if (this.ownsBike(id)) return { ok: false, reason: '已拥有这款自行车' };
    if (!this.spend(def.price)) return { ok: false, reason: '金币不足' };
    this.data.bikes.owned.push(id);
    this.data.bikes.ridden[id] = true;
    this.save();
    return { ok: true };
  }

  grantBike(id) {
    if (!BIKE_TYPES[id]) return false;
    if (!this.data.bikes.owned.includes(id)) {
      this.data.bikes.owned.push(id);
      this.data.bikes.ridden[id] = true;
      this.save();
      return true;
    }
    return false;
  }

  setActiveBike(id) {
    if (!this.ownsBike(id)) return false;
    this.data.bikes.active = id;
    this.save();
    return true;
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
    this.data.stats.missionCount = (this.data.stats.missionCount || 0) + 1;
    this.save();
    return cur;
  }

  /* ---------------- Race records ---------------- */
  raceRecord(id) { return this.data.raceRecords[id] || null; }

  recordRace(id, { time = null, rank = 1, won = false } = {}) {
    const cur = this.data.raceRecords[id] || { best: null, bestRank: null, wins: 0, runs: 0 };
    cur.runs = (cur.runs || 0) + 1;
    if (time != null) {
      if (cur.best == null || time < cur.best) cur.best = time;
      cur.last = time;
    }
    if (cur.bestRank == null || rank < cur.bestRank) cur.bestRank = rank;
    if (won) {
      cur.wins = (cur.wins || 0) + 1;
      this.data.stats.racesWon = (this.data.stats.racesWon || 0) + 1;
      this.data.stats.raceWins[id] = (this.data.stats.raceWins[id] || 0) + 1;
    }
    this.data.stats.racesRun = (this.data.stats.racesRun || 0) + 1;
    this.data.raceRecords[id] = cur;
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
