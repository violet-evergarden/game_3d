import { describe, it, expect, beforeEach } from 'vitest';
import {
  BIKE_TYPES, BIKE_UPGRADES, BIKE_UPGRADE_ORDER, BIKE_UPGRADE_MAX,
  resolveBikeStats, normalizeBikeUpgrades, bikeUpgradeLevels,
} from '../../src/game/BikeTypes.js';
import { Economy } from '../../src/game/Economy.js';
import { SAVE_KEY, defaultProfile, defaultStats, normalizeProfile, migrateProfile } from '../../src/game/saveData.js';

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

describe('BIKE_UPGRADES metadata', () => {
  it('defines 3 upgrade lines in order with complete metadata', () => {
    expect(BIKE_UPGRADE_ORDER).toEqual(['frame', 'tires', 'fork']);
    expect(Object.keys(BIKE_UPGRADES).sort()).toEqual(['fork', 'frame', 'tires']);
    expect(BIKE_UPGRADE_MAX).toBe(3);
    for (const key of BIKE_UPGRADE_ORDER) {
      const def = BIKE_UPGRADES[key];
      expect(def.id).toBe(key);
      expect(def.key).toBe(key);
      expect(typeof def.name).toBe('string');
      expect(def.name.length).toBeGreaterThan(0);
      expect(typeof def.desc).toBe('string');
      expect(def.desc.length).toBeGreaterThan(0);
      expect(typeof def.perLevel).toBe('string');
      expect(def.perLevel.length).toBeGreaterThan(0);
      expect(def.max).toBe(3);
      expect(def.costs).toHaveLength(3);
      expect(def.costs.every((c) => Number.isInteger(c) && c > 0)).toBe(true);
      expect(def.costs[0]).toBeLessThan(def.costs[1]);
      expect(def.costs[1]).toBeLessThan(def.costs[2]);
      expect(typeof def.icon).toBe('string');
      expect(def.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('uses the specified names, icons and cost tables', () => {
    expect(BIKE_UPGRADES.frame).toMatchObject({ name: '轻量车架', icon: 'bolt', costs: [120, 240, 420], max: 3 });
    expect(BIKE_UPGRADES.tires).toMatchObject({ name: '抓地轮胎', icon: 'shield', costs: [100, 200, 360], max: 3 });
    expect(BIKE_UPGRADES.fork).toMatchObject({ name: '特技避震前叉', icon: 'sparkles', costs: [110, 220, 380], max: 3 });
  });

  it('normalizeBikeUpgrades / bikeUpgradeLevels clamp and default to zero', () => {
    expect(normalizeBikeUpgrades(undefined)).toEqual({ frame: 0, tires: 0, fork: 0 });
    expect(normalizeBikeUpgrades(null)).toEqual({ frame: 0, tires: 0, fork: 0 });
    expect(normalizeBikeUpgrades('nope')).toEqual({ frame: 0, tires: 0, fork: 0 });
    expect(normalizeBikeUpgrades({ frame: 9, tires: -3, fork: 2.9 })).toEqual({ frame: 3, tires: 0, fork: 2 });
    expect(normalizeBikeUpgrades({ frame: '2', tires: 'x', fork: Infinity })).toEqual({ frame: 2, tires: 0, fork: 0 });
    expect(bikeUpgradeLevels({ road: { frame: 2, tires: 1 } }, 'road')).toEqual({ frame: 2, tires: 1, fork: 0 });
    expect(bikeUpgradeLevels({ road: { frame: 2 } }, 'standard')).toEqual({ frame: 0, tires: 0, fork: 0 });
    expect(bikeUpgradeLevels(null, 'road')).toEqual({ frame: 0, tires: 0, fork: 0 });
    expect(bikeUpgradeLevels({ road: 'bad' }, 'road')).toEqual({ frame: 0, tires: 0, fork: 0 });
  });
});

describe('resolveBikeStats with bike upgrades', () => {
  it('defaults are unchanged when upgrades are omitted or zero', () => {
    const t = BIKE_TYPES.road;
    const plain = resolveBikeStats('road', {});
    expect(plain.max).toBe(t.max);
    expect(plain.base).toBe(t.base);
    expect(plain.boost).toBe(t.boost);
    expect(plain.turn).toBe(t.turn);
    expect(plain.jump).toBe(t.jump);
    expect(plain.air).toBe(t.air);
    expect(resolveBikeStats('road')).toEqual(plain);
    expect(resolveBikeStats('road', {}, {})).toEqual(plain);
    expect(resolveBikeStats('road', {}, { frame: 0, tires: 0, fork: 0 })).toEqual(plain);
    expect(resolveBikeStats('road', {}, null)).toEqual(plain);
  });

  it('frame boosts base / max / boost by 5% per level only', () => {
    const t = BIKE_TYPES.road;
    const up = resolveBikeStats('road', {}, { frame: 3 });
    expect(up.base).toBeCloseTo(t.base * 1.15, 6);
    expect(up.max).toBeCloseTo(t.max * 1.15, 6);
    expect(up.boost).toBeCloseTo(t.boost * 1.15, 6);
    expect(up.accel).toBe(t.accel);
    expect(up.turn).toBe(t.turn);
    expect(up.jump).toBe(t.jump);
    expect(up.air).toBe(t.air);
    expect(resolveBikeStats('road', {}, { frame: 1 }).max).toBeCloseTo(t.max * 1.05, 6);
    expect(resolveBikeStats('road', {}, { frame: 2 }).max).toBeCloseTo(t.max * 1.10, 6);
  });

  it('tires boost turn by 6% per level only', () => {
    const t = BIKE_TYPES.bmx;
    const up = resolveBikeStats('bmx', {}, { tires: 2 });
    expect(up.turn).toBeCloseTo(t.turn * 1.12, 6);
    expect(up.max).toBe(t.max);
    expect(up.jump).toBe(t.jump);
    expect(up.air).toBe(t.air);
    expect(resolveBikeStats('bmx', {}, { tires: 3 }).turn).toBeCloseTo(t.turn * 1.18, 6);
  });

  it('fork boosts jump by 6% and air by 5% per level only', () => {
    const t = BIKE_TYPES.stunt;
    const up = resolveBikeStats('stunt', {}, { fork: 3 });
    expect(up.jump).toBeCloseTo(t.jump * 1.18, 6);
    expect(up.air).toBeCloseTo(t.air * 1.15, 6);
    expect(up.max).toBe(t.max);
    expect(up.turn).toBe(t.turn);
    const lv1 = resolveBikeStats('stunt', {}, { fork: 1 });
    expect(lv1.jump).toBeCloseTo(t.jump * 1.06, 6);
    expect(lv1.air).toBeCloseTo(t.air * 1.05, 6);
  });

  it('upgrades multiply on top of skill mods', () => {
    const t = BIKE_TYPES.road;
    const mods = { bikeSpeedMul: 1.1, bikeTurnMul: 1.2, bikeJumpMul: 1.05, jumpMul: 1.1, airMul: 1.04 };
    const up = { frame: 2, tires: 1, fork: 3 };
    const s = resolveBikeStats('road', mods, up);
    expect(s.base).toBeCloseTo(t.base * 1.1 * 1.10, 6);
    expect(s.max).toBeCloseTo(t.max * 1.1 * 1.10, 6);
    expect(s.boost).toBeCloseTo(t.boost * 1.1 * 1.10, 6);
    expect(s.turn).toBeCloseTo(t.turn * 1.2 * 1.06, 6);
    expect(s.jump).toBeCloseTo(t.jump * 1.05 * 1.1 * 1.18, 6);
    expect(s.air).toBeCloseTo(t.air * 1.05 * 1.04 * 1.15, 6);
  });

  it('clamps out-of-range upgrade levels', () => {
    const t = BIKE_TYPES.standard;
    const maxed = resolveBikeStats('standard', {}, { frame: 3, tires: 3, fork: 3 });
    expect(resolveBikeStats('standard', {}, { frame: 99, tires: 99, fork: 99 })).toEqual(maxed);
    expect(resolveBikeStats('standard', {}, { frame: -5, tires: -1, fork: -9 })).toEqual(resolveBikeStats('standard', {}));
    expect(resolveBikeStats('standard', {}, { frame: 2.9, tires: '2', fork: 'bad' }).max).toBeCloseTo(t.max * 1.10, 6);
    expect(resolveBikeStats('standard', {}, { frame: 2.9, tires: '2', fork: 'bad' }).turn).toBeCloseTo(t.turn * 1.12, 6);
    expect(resolveBikeStats('standard', {}, { frame: 2.9, tires: '2', fork: 'bad' }).jump).toBe(t.jump);
  });
});

describe('Economy bike upgrades', () => {
  it('reports levels and next costs', () => {
    const eco = new Economy();
    expect(eco.bikeUpgradeLevel('standard', 'frame')).toBe(0);
    expect(eco.bikeUpgradeLevel('standard', 'nope')).toBe(0);
    expect(eco.bikeUpgradeLevel('ufo', 'frame')).toBe(0);
    expect(eco.bikeUpgradeCost('standard', 'frame')).toBe(120);
    expect(eco.bikeUpgradeCost('standard', 'tires')).toBe(100);
    expect(eco.bikeUpgradeCost('standard', 'fork')).toBe(110);
    expect(eco.bikeUpgradeCost('standard', 'nope')).toBeNull();
    expect(eco.bikeUpgradeCost('ufo', 'frame')).toBeNull();
  });

  it('requires ownership, a valid type/key and enough coins', () => {
    const eco = new Economy();
    const noOwn = eco.upgradeBike('road', 'frame');
    expect(noOwn).toEqual({ ok: false, reason: '尚未拥有这款自行车' });
    expect(eco.coins).toBe(500);

    expect(eco.upgradeBike('ufo', 'frame')).toEqual({ ok: false, reason: '没有这款自行车' });
    expect(eco.upgradeBike('standard', 'wings')).toEqual({ ok: false, reason: '没有这项改装' });

    // 500 coins: frame Lv1 (120) + Lv2 (240) = 360 → 140 left, cannot afford Lv3 (420)
    const r1 = eco.upgradeBike('standard', 'frame');
    expect(r1).toMatchObject({ ok: true, level: 1, cost: 120 });
    expect(r1.def).toBe(BIKE_UPGRADES.frame);
    expect(eco.coins).toBe(380);
    const r2 = eco.upgradeBike('standard', 'frame');
    expect(r2).toMatchObject({ ok: true, level: 2, cost: 240 });
    expect(eco.coins).toBe(140);
    expect(eco.bikeUpgradeCost('standard', 'frame')).toBe(420);
    const poor = eco.upgradeBike('standard', 'frame');
    expect(poor).toEqual({ ok: false, reason: '金币不足' });
    expect(eco.coins).toBe(140);
    expect(eco.bikeUpgradeLevel('standard', 'frame')).toBe(2);
    expect(eco.data.stats.spent).toBe(360);
  });

  it('increments levels to max, rejects further upgrades, and isolates per bike/line', () => {
    const eco = new Economy();
    eco.addCoins(5000);
    expect(eco.upgradeBike('standard', 'frame').level).toBe(1);
    expect(eco.upgradeBike('standard', 'frame').level).toBe(2);
    const third = eco.upgradeBike('standard', 'frame');
    expect(third).toMatchObject({ ok: true, level: 3, cost: 420 });
    expect(eco.bikeUpgradeLevel('standard', 'frame')).toBe(3);
    expect(eco.bikeUpgradeCost('standard', 'frame')).toBeNull();
    expect(eco.upgradeBike('standard', 'frame')).toEqual({ ok: false, reason: '已满级' });

    // other lines on the same bike are independent
    expect(eco.upgradeBike('standard', 'tires')).toMatchObject({ ok: true, level: 1, cost: 100 });
    expect(eco.upgradeBike('standard', 'fork')).toMatchObject({ ok: true, level: 1, cost: 110 });

    // per-bike isolation
    expect(eco.buyBike('road').ok).toBe(true);
    expect(eco.upgradeBike('road', 'tires')).toMatchObject({ ok: true, level: 1, cost: 100 });
    expect(eco.bikeUpgradeLevel('standard', 'tires')).toBe(1);
    expect(eco.bikeUpgradeLevel('road', 'tires')).toBe(1);
    expect(eco.bikeUpgradeLevel('road', 'frame')).toBe(0);

    // special bike can be upgraded once granted
    expect(eco.grantBike('golden')).toBe(true);
    expect(eco.upgradeBike('golden', 'fork')).toMatchObject({ ok: true, level: 1, cost: 110 });

    expect(eco.data.bikes.upgrades).toEqual({
      standard: { frame: 3, tires: 1, fork: 1 },
      road: { tires: 1 },
      golden: { fork: 1 },
    });
  });

  it('persists upgrades across reloads', () => {
    const eco = new Economy();
    eco.addCoins(2000);
    eco.buyBike('bmx');
    expect(eco.upgradeBike('standard', 'tires').ok).toBe(true);
    expect(eco.upgradeBike('standard', 'tires').ok).toBe(true);
    expect(eco.upgradeBike('bmx', 'fork').ok).toBe(true);
    const coinsAfter = eco.coins;

    const saved = JSON.parse(storage.getItem(SAVE_KEY));
    expect(saved.bikes.upgrades).toEqual({ standard: { tires: 2 }, bmx: { fork: 1 } });

    const eco2 = new Economy();
    expect(eco2.coins).toBe(coinsAfter);
    expect(eco2.bikeUpgradeLevel('standard', 'tires')).toBe(2);
    expect(eco2.bikeUpgradeLevel('standard', 'frame')).toBe(0);
    expect(eco2.bikeUpgradeLevel('bmx', 'fork')).toBe(1);
    expect(eco2.bikeUpgradeCost('standard', 'tires')).toBe(360);
    expect(eco2.data.bikes.upgrades).toEqual({ standard: { tires: 2 }, bmx: { fork: 1 } });
  });

  it('old saves without upgrades still work and start at level 0', () => {
    const legacy = defaultProfile();
    delete legacy.bikes.upgrades;
    storage.setItem(SAVE_KEY, JSON.stringify(legacy));
    const eco = new Economy();
    expect(eco.data.bikes.upgrades).toEqual({});
    expect(eco.bikeUpgradeLevel('standard', 'frame')).toBe(0);
    expect(eco.upgradeBike('standard', 'frame')).toMatchObject({ ok: true, level: 1 });
    expect(JSON.parse(storage.getItem(SAVE_KEY)).bikes.upgrades).toEqual({ standard: { frame: 1 } });
  });
});

describe('saveData bike upgrades normalization', () => {
  it('default profile has empty upgrades and the carnivalDraws stat', () => {
    const p = defaultProfile();
    expect(p.bikes.upgrades).toEqual({});
    expect(p.stats.carnivalDraws).toBe(0);
    expect(defaultStats().carnivalDraws).toBe(0);
  });

  it('drops invalid bike types, unknown lines, zero levels and clamps integers', () => {
    const p = normalizeProfile({
      bikes: {
        owned: ['standard', 'road'],
        upgrades: {
          standard: { frame: 7, tires: -1, fork: 'x', turbo: 2 },
          road: { frame: 1.9, tires: 2, fork: 3 },
          ghost: { frame: 3 },
          bmx: { frame: 0, tires: 0, fork: 0 },
          police: null,
        },
      },
    });
    expect(p.bikes.upgrades).toEqual({
      standard: { frame: 3 },
      road: { frame: 1, tires: 2, fork: 3 },
    });
  });

  it('round-trips through migrateProfile / JSON without changes', () => {
    const p = normalizeProfile({ bikes: { owned: ['standard', 'road'], upgrades: { road: { frame: 2 } } } });
    const json = JSON.parse(JSON.stringify(p));
    expect(normalizeProfile(json).bikes.upgrades).toEqual({ road: { frame: 2 } });
    expect(migrateProfile(json).bikes.upgrades).toEqual({ road: { frame: 2 } });
    expect(migrateProfile({ coins: 50, bikes: { owned: ['standard'], active: 'standard', ridden: {} } }).bikes.upgrades).toEqual({});
  });
});
