import { CAR_PRICES, CAR_LABELS, VEHICLE_STATS } from '../entities/DriveCar.js';
import { BIKE_TYPES, BIKE_UPGRADES, BIKE_UPGRADE_ORDER } from './BikeTypes.js';
import {
  weaponDef, ownedWeaponIds, normalizeWeapons, normalizeWeaponUpgrades,
  resolveWeaponStats, weaponUpgradeLevel, weaponUpgradeCost, WEAPON_UPGRADE_MAX, WEAPON_UPGRADES,
} from './Weapons.js';
import {
  SAVE_KEY, BACKUP_KEY, LEGACY_KEYS, SAVE_VERSION, MAX_BACKUPS, ACTIVE_SLOT_KEY,
  normalizeSlot, slotSaveKey, slotBackupKey, defaultProfile, migrateProfile, normalizeProfile,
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
    this.slot = 1;
    this.slot = this._readActiveSlot();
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

  _remove(key) {
    try {
      window.localStorage.removeItem(key);
      return true;
    } catch {
      this.storageOk = false;
      return false;
    }
  }

  /** Active slot persisted in the meta key (falls back to slot 1). */
  _readActiveSlot() {
    return normalizeSlot(this._read(ACTIVE_SLOT_KEY)) ?? 1;
  }

  _mainKey(slot = this.slot) { return slotSaveKey(slot); }

  _backupKey(index, slot = this.slot) { return slotBackupKey(slot, index); }

  /** Parse a raw save string into a profile object, or null when it is not a valid profile. */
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

  _summaryOf(p) {
    return {
      coins: p.coins,
      level: p.progression.level,
      title: p.chapters?.title || '',
      missions: Object.values(p.missions || {}).filter((m) => m?.done).length,
      achievements: Object.values(p.achievements || {}).filter((a) => a?.unlocked).length,
    };
  }

  /**
   * Write a new latest backup for the active slot, rotating older ones to `_2` / `_3`.
   * Exact duplicates (same content as the current latest) are skipped; at most MAX_BACKUPS kept.
   */
  _writeBackup(raw) {
    if (!raw) return false;
    const keys = Array.from({ length: MAX_BACKUPS }, (_, i) => this._backupKey(i));
    if (this._read(keys[0]) === raw) return true; // already the latest backup: nothing to rotate
    const older = [];
    for (const key of keys) {
      const v = this._read(key);
      if (!v || v === raw) continue;
      if (!this._parseProfile(v)) continue; // drop invalid backups during rotation
      if (!older.includes(v)) older.push(v);
    }
    const list = [raw, ...older].slice(0, MAX_BACKUPS);
    if (!this._write(keys[0], list[0])) return false;
    for (let i = 1; i < keys.length; i++) {
      if (i < list.length) this._write(keys[i], list[i]);
      else if (this._read(keys[i]) != null) this._remove(keys[i]);
    }
    return true;
  }

  load() {
    this.migratedFrom = null;
    this.restoredFromBackup = false;
    const slot = this.slot;
    const mainKey = this._mainKey(slot);
    try {
      let raw = this._read(mainKey);
      let fromKey = mainKey;
      let parsed = this._parseProfile(raw);
      if (!parsed) {
        // Main save missing or corrupted → try the automatic backups newest → oldest.
        for (let i = 0; i < MAX_BACKUPS; i++) {
          const bak = this._parseProfile(this._read(this._backupKey(i, slot)));
          if (bak) {
            this.data = migrateProfile(bak);
            this.restoredFromBackup = true;
            this._write(mainKey, JSON.stringify(this.data));
            return;
          }
        }
        raw = null;
      }
      // Legacy v2 / v3 migration only applies to slot 1 (the historical key).
      if (!raw && slot === 1) {
        for (const key of LEGACY_KEYS) {
          const legacy = this._read(key);
          const lp = this._parseProfile(legacy);
          if (lp) { raw = legacy; fromKey = key; parsed = lp; break; }
        }
      }
      if (!raw || !parsed) { this.data = defaultProfile(); return; }
      const version = Number.isFinite(parsed.saveVersion) ? parsed.saveVersion : 2;
      this.data = migrateProfile(parsed);
      if (fromKey !== mainKey || version < SAVE_VERSION) {
        this.migratedFrom = { key: fromKey, version };
        this.save(); // persist the migrated v4 profile
        if (!this._read(this._backupKey(0, slot))) this._writeBackup(JSON.stringify(this.data));
      } else {
        // Fresh boot from a valid save: snapshot it as the automatic backup for this session.
        this._writeBackup(JSON.stringify(this.data));
      }
    } catch {
      // Corrupted JSON / unavailable storage → fall back to a clean profile without crashing.
      this.data = defaultProfile();
    }
  }

  save() {
    const raw = JSON.stringify(this.data);
    this._write(this._mainKey(), raw);
    // First save of a brand-new profile: seed a backup so corruption is always recoverable.
    if (!this._read(this._backupKey(0))) this._writeBackup(raw);
  }

  /* ---------------- 4.4 save slots ---------------- */

  /**
   * Switch the active slot (1..COUNT). Persists the current profile first, then loads
   * the target slot (empty → fresh default profile; legacy v2 migration is slot-1 only).
   */
  setSlot(n) {
    const target = normalizeSlot(n);
    if (!target) return false;
    if (target === this.slot) { this.save(); return true; }
    this.save(); // persist the current slot before leaving it
    this.slot = target;
    this._write(ACTIVE_SLOT_KEY, String(target));
    this.load();
    return true;
  }

  /** Summary of a save slot for the save tab (null for invalid slot ids, empty when missing/corrupt). */
  slotInfo(n) {
    const slot = normalizeSlot(n);
    if (!slot) return null;
    const empty = { slot, exists: false, level: 0, coins: 0, title: '', missions: 0, achievements: 0 };
    const raw = this._read(slotSaveKey(slot));
    const parsed = this._parseProfile(raw);
    if (!raw || !parsed) return empty;
    const s = this._summaryOf(migrateProfile(parsed));
    return { slot, exists: true, level: s.level, coins: s.coins, title: s.title, missions: s.missions, achievements: s.achievements };
  }

  /* ---------------- backups (rotating, per slot) ---------------- */

  /** Snapshot the current primary save as the newest backup (before import / reset / manual backup). */
  backupNow() {
    try {
      const prev = window.localStorage.getItem(this._mainKey());
      if (prev && this._parseProfile(prev)) return this._writeBackup(prev);
      // No primary save yet (fresh profile) → snapshot the live profile instead.
      return this._writeBackup(JSON.stringify(this.data));
    } catch {
      this.storageOk = false;
      return false;
    }
  }

  _backupSummaryAt(index) {
    const raw = this._read(this._backupKey(index));
    const parsed = this._parseProfile(raw);
    if (!raw || !parsed) return null;
    const p = migrateProfile(parsed);
    const s = this._summaryOf(p);
    return { bytes: raw.length, coins: s.coins, level: s.level, missions: s.missions, achievements: s.achievements };
  }

  /** Summary of the newest automatic backup for the save tab UI (or null when none exists). */
  backupInfo() {
    return this._backupSummaryAt(0);
  }

  /** All valid backups of the active slot, newest first (max MAX_BACKUPS), each with its key `index`. */
  backupList() {
    const out = [];
    for (let i = 0; i < MAX_BACKUPS; i++) {
      const info = this._backupSummaryAt(i);
      if (info) out.push({ index: i, ...info });
    }
    return out;
  }

  /** Restore a backup (index 0 = newest, 1 = `_2`, 2 = `_3`) over the live profile. Returns the profile or null. */
  restoreBackup(index = 0) {
    const i = Number(index);
    if (!Number.isInteger(i) || i < 0 || i >= MAX_BACKUPS) return null;
    const raw = this._read(this._backupKey(i));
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

  /* ---------------- 4.5 bike upgrades ---------------- */

  /** Current level (0..3) of an upgrade line on a bike type; 0 for unknown ids. */
  bikeUpgradeLevel(typeId, key) {
    const def = BIKE_UPGRADES[key];
    if (!def) return 0;
    const rec = this.data.bikes?.upgrades?.[typeId];
    const lv = Math.floor(Number(rec?.[key]));
    return Number.isFinite(lv) ? Math.max(0, Math.min(def.max, lv)) : 0;
  }

  /** Cost of the next level for a bike upgrade line, or null when maxed / invalid. */
  bikeUpgradeCost(typeId, key) {
    const def = BIKE_UPGRADES[key];
    if (!def || !BIKE_TYPES[typeId]) return null;
    const lv = this.bikeUpgradeLevel(typeId, key);
    if (lv >= def.max) return null;
    return def.costs[lv] ?? null;
  }

  /** Buy the next level of a bike upgrade line. Returns { ok, level, cost, def } or { ok: false, reason }. */
  upgradeBike(typeId, key) {
    if (!BIKE_TYPES[typeId]) return { ok: false, reason: '没有这款自行车' };
    const def = BIKE_UPGRADES[key];
    if (!def) return { ok: false, reason: '没有这项改装' };
    if (!this.ownsBike(typeId)) return { ok: false, reason: '尚未拥有这款自行车' };
    const lv = this.bikeUpgradeLevel(typeId, key);
    if (lv >= def.max) return { ok: false, reason: '已满级' };
    const cost = def.costs[lv];
    if (!this.spend(cost)) return { ok: false, reason: '金币不足' };
    const next = {};
    for (const line of BIKE_UPGRADE_ORDER) {
      const n = line === key ? lv + 1 : this.bikeUpgradeLevel(typeId, line);
      if (n > 0) next[line] = n;
    }
    if (!this.data.bikes.upgrades || typeof this.data.bikes.upgrades !== 'object') this.data.bikes.upgrades = {};
    this.data.bikes.upgrades[typeId] = next;
    this.save();
    return { ok: true, level: lv + 1, cost, def };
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

  /* ---------------- Weapons (4.7) ---------------- */

  /** True when the weapon id is known and owned (fists is always owned; malformed/missing data is safe). */
  ownsWeapon(id) {
    if (id === 'fists') return true;
    if (typeof id !== 'string' || weaponDef(id).id !== id) return false;
    return ownedWeaponIds(this.data.weapons).includes(id);
  }

  /**
   * Buy a melee weapon. On success the weapon is added to `weapons.owned`, equipped as
   * `weapons.active` and persisted. Returns { ok: true, def, price } or { ok: false, reason }.
   */
  buyWeapon(id) {
    if (typeof id !== 'string' || weaponDef(id).id !== id) return { ok: false, reason: '未知武器' };
    const def = weaponDef(id);
    if (def.id === 'fists') return { ok: false, reason: '徒手无需购买' };
    if (this.ownsWeapon(def.id)) return { ok: false, reason: '已经拥有这件武器' };
    if (!this.canAfford(def.price)) return { ok: false, reason: '金币不足' };
    if (!this.spend(def.price)) return { ok: false, reason: '金币不足' };
    const cur = normalizeWeapons(this.data.weapons);
    this.data.weapons = normalizeWeapons({ owned: [...cur.owned, def.id], active: def.id });
    this.save();
    return { ok: true, def, price: def.price };
  }

  /** Equip an owned melee weapon (persisted). Returns false for unknown / unowned ids. */
  setWeapon(id) {
    if (typeof id !== 'string' || weaponDef(id).id !== id) return false;
    if (!this.ownsWeapon(id)) return false;
    const cur = normalizeWeapons(this.data.weapons);
    this.data.weapons = normalizeWeapons({ owned: cur.owned, active: id });
    this.save();
    return true;
  }

  /* ---------------- Weapon upgrades (4.9) ---------------- */

  /** Current upgrade level (0..3) for a weapon id. */
  weaponUpgradeLevel(id) {
    return weaponUpgradeLevel(this.data.weaponUpgrades, id);
  }

  /** Coin cost of the next upgrade level, or null when maxed / not upgradable. */
  weaponUpgradeCost(id) {
    return weaponUpgradeCost(this.data.weaponUpgrades, id);
  }

  /**
   * Upgrade an owned buyable weapon by one level (persisted). Returns
   * { ok: true, id, level, cost, maxed, def } or { ok: false, reason }.
   */
  upgradeWeapon(id) {
    if (typeof id !== 'string' || !WEAPON_UPGRADES[id] || weaponDef(id).id !== id) return { ok: false, reason: '无法强化这件武器' };
    if (weaponDef(id).id === 'fists') return { ok: false, reason: '徒手无需强化' };
    if (!this.ownsWeapon(id)) return { ok: false, reason: '尚未拥有这件武器' };
    const cur = normalizeWeaponUpgrades(this.data.weaponUpgrades);
    const lv = weaponUpgradeLevel(cur, id);
    if (lv >= WEAPON_UPGRADE_MAX) return { ok: false, reason: '已经强化到满级' };
    const cost = weaponUpgradeCost(cur, id);
    if (!Number.isFinite(cost)) return { ok: false, reason: '已经强化到满级' };
    if (!this.canAfford(cost)) return { ok: false, reason: '金币不足' };
    if (!this.spend(cost)) return { ok: false, reason: '金币不足' };
    const next = lv + 1;
    this.data.weaponUpgrades = normalizeWeaponUpgrades({ ...cur, [id]: next });
    this.save();
    return {
      ok: true, id, level: next, cost,
      maxed: next >= WEAPON_UPGRADE_MAX,
      def: resolveWeaponStats(id, this.data.weaponUpgrades),
    };
  }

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
