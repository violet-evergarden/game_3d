import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Economy } from '../../src/game/Economy.js';
import { SAVE_KEY, LEGACY_KEYS } from '../../src/game/saveData.js';

class MemStorage {
  constructor() { this.map = new Map(); this.fail = false; }
  getItem(k) { if (this.fail) throw new Error('storage disabled'); return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { if (this.fail) throw new Error('quota'); this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

let storage;
beforeEach(() => {
  storage = new MemStorage();
  globalThis.window = { localStorage: storage };
});

describe('Economy (save v4)', () => {
  it('starts from a fresh v4 profile with 500 coins', () => {
    const eco = new Economy();
    expect(eco.coins).toBe(500);
    expect(eco.data.saveVersion).toBe(4);
    expect(eco.data.bikes.owned).toEqual(['standard']);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
  });

  it('earns & spends coins and persists to localStorage', () => {
    const eco = new Economy();
    eco.addCoins(250);
    expect(eco.coins).toBe(750);
    expect(eco.spend(100)).toBe(true);
    expect(eco.coins).toBe(650);
    expect(eco.spend(99999)).toBe(false);
    const saved = JSON.parse(storage.getItem(SAVE_KEY));
    expect(saved.coins).toBe(650);
    expect(saved.stats.spent).toBe(100);
  });

  it('migrates a legacy v2 profile on first load and writes v4', () => {
    storage.setItem(LEGACY_KEYS[0], JSON.stringify({ coins: 777, outfit: 'mint', outfits: ['classic', 'mint'], stats: { fish: 5 }, records: { driftBest: 90 } }));
    const eco = new Economy();
    expect(eco.coins).toBe(777);
    expect(eco.data.outfit).toBe('mint');
    expect(eco.data.stats.fish).toBe(5);
    expect(eco.data.records.driftBest).toBe(90);
    expect(eco.migratedFrom).toEqual({ key: LEGACY_KEYS[0], version: 2 });
    expect(JSON.parse(storage.getItem(SAVE_KEY)).saveVersion).toBe(4);
  });

  it('falls back to defaults on corrupted JSON without throwing', () => {
    storage.setItem(SAVE_KEY, '{not valid json');
    const eco = new Economy();
    expect(eco.coins).toBe(500);
    expect(eco.data.saveVersion).toBe(4);
  });

  it('survives unavailable localStorage (private mode / quota)', () => {
    storage.fail = true;
    const eco = new Economy();
    expect(eco.coins).toBe(500);
    expect(eco.addCoins(10)).toBe(10);
    expect(eco.storageOk).toBe(false);
    eco.save();
    expect(eco.storageOk).toBe(false);
  });

  it('bike shop: buy, own, grant special, set active', () => {
    const eco = new Economy();
    eco.addCoins(5000);
    const res = eco.buyBike('road');
    expect(res.ok).toBe(true);
    expect(eco.ownsBike('road')).toBe(true);
    expect(eco.buyBike('road').ok).toBe(false);
    expect(eco.buyBike('golden').ok).toBe(false); // special: found in the world
    expect(eco.buyBike('nonexistent').ok).toBe(false);
    expect(eco.setActiveBike('road')).toBe(true);
    expect(eco.data.bikes.active).toBe('road');
    expect(eco.setActiveBike('bmx')).toBe(false);
    expect(eco.grantBike('golden')).toBe(true);
    expect(eco.ownsBike('golden')).toBe(true);
    expect(eco.grantBike('golden')).toBe(false);
  });

  it('vehicles: buy, grant special car, upgrades & records', () => {
    const eco = new Economy();
    eco.addCoins(5000);
    expect(eco.buyVehicle('sport').ok).toBe(true);
    expect(eco.buyVehicle('sport').ok).toBe(false);
    expect(eco.buyVehicle('gold_sport').ok).toBe(false); // not sold
    const rec = eco.grantVehicle('gold_sport');
    expect(rec.type).toBe('gold_sport');
    expect(eco.hasVehicleType('gold_sport')).toBe(true);
    const up = eco.upgradeVehicle(rec.id, 'engine');
    expect(up.ok).toBe(true);
    expect(eco.ownedMaxHp(rec)).toBeGreaterThan(0);
    const r1 = eco.recordRace('ring_circuit', { time: 61.2, rank: 1, won: true });
    const r2 = eco.recordRace('ring_circuit', { time: 58.9, rank: 2, won: false });
    expect(r1.wins).toBe(1);
    expect(r2.best).toBe(58.9);
    expect(r2.bestRank).toBe(1);
    expect(eco.data.stats.racesRun).toBe(2);
    expect(eco.data.stats.racesWon).toBe(1);
    expect(eco.data.stats.raceWins.ring_circuit).toBe(1);
  });

  it('missions, outfits and record helpers work', () => {
    const eco = new Economy();
    const cur = eco.recordMission('main-1', { reward: 180, best: null });
    expect(cur.done).toBe(true);
    expect(eco.isMissionDone('main-1')).toBe(true);
    expect(eco.data.stats.missionCount).toBe(1);
    eco.addCoins(500);
    expect(eco.buyOutfit('sunny').ok).toBe(true);
    expect(eco.setOutfit('sunny')).toBe(true);
    expect(eco.activeOutfit().id).toBe('sunny');
    expect(eco.setRecord('driftBest', 50)).toBe(true);
    expect(eco.setRecord('driftBest', 30)).toBe(false);
    eco.bump('ko', 2);
    expect(eco.data.records.ko).toBe(2);
  });

  it('importProfile normalizes & persists; exportProfile returns a deep copy', () => {
    const eco = new Economy();
    expect(eco.importProfile(null)).toBe(false);
    expect(eco.importProfile({ coins: 'oops', saveVersion: 99, progression: { level: 8 } })).toBe(true);
    expect(eco.coins).toBe(500); // malformed coins fall back to the default wallet
    expect(eco.data.progression.level).toBe(8);
    const copy = eco.exportProfile();
    copy.coins = 999999;
    expect(eco.coins).toBe(500);
  });

  it('resetAll keeps the owned-car id counter and restores defaults', () => {
    const eco = new Economy();
    eco.addCoins(1000);
    eco.buyVehicle('sedan');
    eco.resetAll();
    expect(eco.coins).toBe(500);
    expect(eco.data.owned).toHaveLength(0);
    expect(eco.data._nextOwnedId).toBeGreaterThanOrEqual(2);
  });

  it('4.7 weapons: buy deducts coins, auto-equips, persists and rejects bad purchases', () => {
    const eco = new Economy();
    expect(eco.ownsWeapon('fists')).toBe(true);
    expect(eco.ownsWeapon('bat')).toBe(false);
    expect(eco.ownsWeapon('nope')).toBe(false);
    expect(eco.ownsWeapon(null)).toBe(false);
    expect(eco.ownsWeapon('__proto__')).toBe(false);

    // bat costs 240 out of 500
    const res = eco.buyWeapon('bat');
    expect(res.ok).toBe(true);
    expect(res.price).toBe(240);
    expect(res.def.id).toBe('bat');
    expect(eco.coins).toBe(260);
    expect(eco.data.stats.spent).toBe(240);
    expect(eco.ownsWeapon('bat')).toBe(true);
    expect(eco.data.weapons).toEqual({ owned: ['fists', 'bat'], active: 'bat' });
    // persisted to localStorage
    const saved = JSON.parse(storage.getItem(SAVE_KEY));
    expect(saved.weapons).toEqual({ owned: ['fists', 'bat'], active: 'bat' });

    // duplicate purchase rejected, no extra charge
    const dup = eco.buyWeapon('bat');
    expect(dup.ok).toBe(false);
    expect(dup.reason).toBe('已经拥有这件武器');
    expect(eco.coins).toBe(260);

    // fists cannot be bought; unknown ids rejected
    expect(eco.buyWeapon('fists')).toEqual({ ok: false, reason: '徒手无需购买' });
    expect(eco.buyWeapon('laser')).toEqual({ ok: false, reason: '未知武器' });
    expect(eco.buyWeapon('__proto__')).toEqual({ ok: false, reason: '未知武器' });
    expect(eco.buyWeapon(null)).toEqual({ ok: false, reason: '未知武器' });
    expect(eco.coins).toBe(260);

    // insufficient coins: crowbar costs 420, only 260 left
    const poor = eco.buyWeapon('crowbar');
    expect(poor.ok).toBe(false);
    expect(poor.reason).toBe('金币不足');
    expect(eco.coins).toBe(260);
    expect(eco.ownsWeapon('crowbar')).toBe(false);
  });

  it('4.7 weapons: equip only owned weapons and survive reload / malformed data', () => {
    const eco = new Economy();
    expect(eco.setWeapon('bat')).toBe(false); // not owned
    expect(eco.setWeapon('nope')).toBe(false);
    expect(eco.setWeapon(null)).toBe(false);
    expect(eco.setWeapon('fists')).toBe(true);
    expect(eco.data.weapons.active).toBe('fists');

    eco.addCoins(1000);
    expect(eco.buyWeapon('crowbar').ok).toBe(true);
    expect(eco.data.weapons).toEqual({ owned: ['fists', 'crowbar'], active: 'crowbar' });
    expect(eco.setWeapon('bat')).toBe(false); // still not owned
    expect(eco.setWeapon('fists')).toBe(true);
    expect(eco.data.weapons.active).toBe('fists');
    expect(eco.setWeapon('crowbar')).toBe(true);
    expect(eco.data.weapons.active).toBe('crowbar');

    // persisted: a new Economy instance loaded from localStorage sees the same state
    const reloaded = new Economy();
    expect(reloaded.ownsWeapon('crowbar')).toBe(true);
    expect(reloaded.data.weapons).toEqual({ owned: ['fists', 'crowbar'], active: 'crowbar' });

    // malformed / missing weapons data (bypassing normalizeProfile) is handled safely
    reloaded.data.weapons = undefined;
    expect(reloaded.ownsWeapon('fists')).toBe(true);
    expect(reloaded.ownsWeapon('bat')).toBe(false);
    expect(reloaded.setWeapon('bat')).toBe(false);
    expect(reloaded.setWeapon('fists')).toBe(true);
    expect(reloaded.data.weapons).toEqual({ owned: ['fists'], active: 'fists' });

    reloaded.data.weapons = { owned: ['bat', 'bat', 'ghost'], active: 'stunRod' };
    expect(reloaded.ownsWeapon('bat')).toBe(true);
    expect(reloaded.ownsWeapon('ghost')).toBe(false);
    expect(reloaded.setWeapon('bat')).toBe(true);
    expect(reloaded.data.weapons).toEqual({ owned: ['fists', 'bat'], active: 'bat' });

    reloaded.data.weapons = undefined;
    reloaded.addCoins(1000);
    expect(reloaded.buyWeapon('stunRod').ok).toBe(true);
    expect(reloaded.data.weapons).toEqual({ owned: ['fists', 'stunRod'], active: 'stunRod' });
  });

  it('4.9 weapon upgrades: costs, validation, persistence and stat resolution', () => {
    const eco = new Economy();
    expect(eco.weaponUpgradeLevel('bat')).toBe(0);
    expect(eco.weaponUpgradeCost('bat')).toBe(140);
    // cannot upgrade an unowned / non-upgradable / unknown weapon
    expect(eco.upgradeWeapon('bat')).toEqual({ ok: false, reason: '尚未拥有这件武器' });
    expect(eco.upgradeWeapon('fists').ok).toBe(false);
    expect(eco.upgradeWeapon('nope').ok).toBe(false);
    expect(eco.upgradeWeapon('__proto__').ok).toBe(false);
    expect(eco.coins).toBe(500);

    // buy bat (240) → 260 coins, upgrade once (140) → 120 coins; second level (260) unaffordable
    expect(eco.buyWeapon('bat').ok).toBe(true);
    const up1 = eco.upgradeWeapon('bat');
    expect(up1).toMatchObject({ ok: true, id: 'bat', level: 1, cost: 140, maxed: false });
    expect(up1.def).toMatchObject({ id: 'bat', cooldown: 0.46, knock: 7.2, upgradeLevel: 1 });
    expect(eco.coins).toBe(120);
    expect(eco.weaponUpgradeLevel('bat')).toBe(1);
    expect(eco.weaponUpgradeCost('bat')).toBe(260);
    expect(eco.data.weaponUpgrades).toEqual({ bat: 1 });
    const saved = JSON.parse(storage.getItem(SAVE_KEY));
    expect(saved.weaponUpgrades).toEqual({ bat: 1 });
    const poor = eco.upgradeWeapon('bat');
    expect(poor).toEqual({ ok: false, reason: '金币不足' });
    expect(eco.coins).toBe(120);

    // give coins and max out the bat
    eco.addCoins(2000);
    const up2 = eco.upgradeWeapon('bat');
    expect(up2).toMatchObject({ ok: true, level: 2, cost: 260, maxed: false });
    const up3 = eco.upgradeWeapon('bat');
    expect(up3).toMatchObject({ ok: true, level: 3, cost: 420, maxed: true });
    expect(up3.def).toMatchObject({ cooldown: 0.38, knock: 9.6, upgradeLevel: 3 });
    expect(eco.weaponUpgradeLevel('bat')).toBe(3);
    expect(eco.weaponUpgradeCost('bat')).toBeNull();
    expect(eco.upgradeWeapon('bat')).toEqual({ ok: false, reason: '已经强化到满级' });
    // upgrades are independent per weapon
    eco.buyWeapon('slingshot');
    expect(eco.weaponUpgradeLevel('slingshot')).toBe(0);
    const sl = eco.upgradeWeapon('slingshot');
    expect(sl.def).toMatchObject({ cooldown: 0.50, projectileSpeed: 29, range: 22, stun: 0.40, upgradeLevel: 1 });

    // reload from localStorage keeps both weapons & upgrades
    const reloaded = new Economy();
    expect(reloaded.data.weaponUpgrades).toEqual({ bat: 3, slingshot: 1 });
    expect(reloaded.weaponUpgradeLevel('bat')).toBe(3);
    // malformed weaponUpgrades data is handled safely
    reloaded.data.weaponUpgrades = undefined;
    expect(reloaded.weaponUpgradeLevel('bat')).toBe(0);
    expect(reloaded.weaponUpgradeCost('bat')).toBe(140);
  });
});
