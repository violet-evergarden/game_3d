import { describe, it, expect } from 'vitest';
import {
  WEAPONS, WEAPON_ORDER, WEAPON_UPGRADE_MAX, WEAPON_UPGRADE_COSTS, WEAPON_UPGRADES, WEAPON_UPGRADABLE_ORDER,
  normalizeWeaponUpgrades, weaponUpgradeLevel, weaponUpgradeCost, resolveWeaponStats, weaponStatsText,
} from '../../src/game/Weapons.js';

describe('weapon upgrades (4.9)', () => {
  it('exposes upgrade metadata for the five buyable weapons only', () => {
    expect(WEAPON_UPGRADE_MAX).toBe(3);
    expect(WEAPON_UPGRADE_COSTS).toEqual([140, 260, 420]);
    expect(WEAPON_UPGRADABLE_ORDER).toEqual(['bat', 'slingshot', 'crowbar', 'boomerang', 'stunRod']);
    expect(Object.keys(WEAPON_UPGRADES)).toEqual(WEAPON_UPGRADABLE_ORDER);
    // Order matches WEAPON_ORDER with fists removed.
    expect(WEAPON_UPGRADABLE_ORDER).toEqual(WEAPON_ORDER.filter((id) => id !== 'fists'));
    for (const id of WEAPON_UPGRADABLE_ORDER) {
      expect(WEAPON_UPGRADES[id].id).toBe(id);
      expect(WEAPON_UPGRADES[id].name).toContain('强化');
      expect(WEAPON_UPGRADES[id].perLevel).toBeTruthy();
      expect(Object.keys(WEAPON_UPGRADES[id].deltas).length).toBeGreaterThan(0);
      expect(WEAPON_ORDER).toContain(id);
      expect(WEAPONS[id].price).toBeGreaterThan(0);
      // Every delta targets a real numeric base stat.
      for (const key of Object.keys(WEAPON_UPGRADES[id].deltas)) {
        expect(typeof WEAPONS[id][key]).toBe('number');
      }
      expect(WEAPON_UPGRADES[id].icon).toBe(WEAPONS[id].icon);
    }
    expect(WEAPON_UPGRADES.fists).toBeUndefined();
    // Boomerang upgrade metadata (4.10).
    expect(WEAPON_UPGRADES.boomerang.name).toBe('回旋镖强化');
    expect(WEAPON_UPGRADES.boomerang.icon).toBe('boomerang');
    expect(WEAPON_UPGRADES.boomerang.deltas).toEqual({
      cooldown: -0.08, range: 2, projectileSpeed: 2, returnSpeed: 2, stun: 0.1,
    });
    expect(WEAPON_UPGRADES.boomerang.perLevel).toContain('回旋速度');
  });

  it('normalizeWeaponUpgrades keeps sparse valid levels and ignores junk', () => {
    expect(normalizeWeaponUpgrades(null)).toEqual({});
    expect(normalizeWeaponUpgrades(undefined)).toEqual({});
    expect(normalizeWeaponUpgrades([])).toEqual({});
    expect(normalizeWeaponUpgrades(['bat'])).toEqual({});
    expect(normalizeWeaponUpgrades('bat')).toEqual({});
    expect(normalizeWeaponUpgrades(42)).toEqual({});

    const input = {
      bat: 2, slingshot: '3', crowbar: 0, boomerang: 2, stunRod: 9,
      fists: 3, hack: 2, __proto__: 2, constructor: 1, toString: 2,
    };
    const out = normalizeWeaponUpgrades(input);
    expect(out).toEqual({ bat: 2, slingshot: 3, boomerang: 2, stunRod: 3 });
    expect(Object.keys(out)).toEqual(['bat', 'slingshot', 'boomerang', 'stunRod']);
    // fractional / negative / NaN / booleans are floored / ignored
    expect(normalizeWeaponUpgrades({ bat: 2.9, crowbar: -1, slingshot: NaN, boomerang: NaN, stunRod: true })).toEqual({ bat: 2 });
    expect(normalizeWeaponUpgrades({ bat: 1.2, boomerang: '3', stunRod: 3.8 })).toEqual({ bat: 1, boomerang: 3, stunRod: 3 });
    // input not mutated
    expect(input.bat).toBe(2);
    // returned object is fresh
    const once = normalizeWeaponUpgrades({ bat: 1 });
    once.bat = 3;
    expect(normalizeWeaponUpgrades({ bat: 1 })).toEqual({ bat: 1 });
  });

  it('weaponUpgradeLevel and weaponUpgradeCost cover every level and invalid input', () => {
    const up = { bat: 1, slingshot: 2, crowbar: 3, boomerang: 2 };
    expect(weaponUpgradeLevel(up, 'bat')).toBe(1);
    expect(weaponUpgradeLevel(up, 'slingshot')).toBe(2);
    expect(weaponUpgradeLevel(up, 'crowbar')).toBe(3);
    expect(weaponUpgradeLevel(up, 'boomerang')).toBe(2);
    expect(weaponUpgradeLevel(up, 'stunRod')).toBe(0);
    expect(weaponUpgradeLevel(up, 'fists')).toBe(0);
    expect(weaponUpgradeLevel(up, 'nope')).toBe(0);
    expect(weaponUpgradeLevel(null, 'bat')).toBe(0);
    expect(weaponUpgradeLevel({ __proto__: 2 }, 'bat')).toBe(0);
    expect(weaponUpgradeLevel({ bat: '2' }, 'bat')).toBe(2);
    expect(weaponUpgradeLevel({ boomerang: '3' }, 'boomerang')).toBe(3);
    expect(weaponUpgradeLevel({ boomerang: 9 }, 'boomerang')).toBe(3);

    expect(weaponUpgradeCost({}, 'bat')).toBe(140);
    expect(weaponUpgradeCost({ bat: 1 }, 'bat')).toBe(260);
    expect(weaponUpgradeCost({ bat: 2 }, 'bat')).toBe(420);
    expect(weaponUpgradeCost({ bat: 3 }, 'bat')).toBeNull();
    expect(weaponUpgradeCost({}, 'boomerang')).toBe(140);
    expect(weaponUpgradeCost({ boomerang: 1 }, 'boomerang')).toBe(260);
    expect(weaponUpgradeCost({ boomerang: 2 }, 'boomerang')).toBe(420);
    expect(weaponUpgradeCost({ boomerang: 3 }, 'boomerang')).toBeNull();
    expect(weaponUpgradeCost({}, 'fists')).toBeNull();
    expect(weaponUpgradeCost({}, 'nope')).toBeNull();
    expect(weaponUpgradeCost(null, 'slingshot')).toBe(140);
  });

  it('resolveWeaponStats upgrades bat / slingshot / crowbar / boomerang / stunRod per level without mutating WEAPONS', () => {
    const baseBat = { ...WEAPONS.bat };
    const baseSling = { ...WEAPONS.slingshot };
    const baseBoom = { ...WEAPONS.boomerang };
    // bat: -0.04 cooldown & +1.2 knock per level
    expect(resolveWeaponStats('bat', {})).toMatchObject({ id: 'bat', cooldown: 0.50, knock: 6.0, damage: 2, upgradeLevel: 0 });
    expect(resolveWeaponStats('bat', { bat: 1 })).toMatchObject({ cooldown: 0.46, knock: 7.2, upgradeLevel: 1 });
    expect(resolveWeaponStats('bat', { bat: 2 })).toMatchObject({ cooldown: 0.42, knock: 8.4, upgradeLevel: 2 });
    expect(resolveWeaponStats('bat', { bat: 3 })).toMatchObject({ cooldown: 0.38, knock: 9.6, upgradeLevel: 3 });
    // slingshot: cooldown -0.05, speed +3, range +2, stun +0.05 per level
    expect(resolveWeaponStats('slingshot', { slingshot: 3 })).toMatchObject({
      id: 'slingshot', cooldown: 0.40, projectileSpeed: 35, range: 26, stun: 0.50, damage: 2, ranged: true, upgradeLevel: 3,
    });
    expect(resolveWeaponStats('slingshot', { slingshot: 1 })).toMatchObject({ cooldown: 0.50, projectileSpeed: 29, range: 22, stun: 0.40 });
    // crowbar: cooldown -0.05, knock +1.5
    expect(resolveWeaponStats('crowbar', { crowbar: 3 })).toMatchObject({ cooldown: 0.47, knock: 12.0, damage: 3, upgradeLevel: 3 });
    expect(resolveWeaponStats('crowbar', { crowbar: 1 })).toMatchObject({ cooldown: 0.57, knock: 9.0 });
    // boomerang: cooldown -0.08, range +2, projectileSpeed +2, returnSpeed +2, stun +0.1 per level
    expect(resolveWeaponStats('boomerang', {})).toMatchObject({
      id: 'boomerang', cooldown: 0.90, range: 16, projectileSpeed: 17, returnSpeed: 19, stun: 0.6,
      damage: 2, knock: 3.5, ranged: true, boomerang: true, upgradeLevel: 0,
    });
    expect(resolveWeaponStats('boomerang', { boomerang: 1 })).toMatchObject({
      cooldown: 0.82, range: 18, projectileSpeed: 19, returnSpeed: 21, stun: 0.7, damage: 2, knock: 3.5, upgradeLevel: 1,
    });
    expect(resolveWeaponStats('boomerang', { boomerang: 2 })).toMatchObject({
      cooldown: 0.74, range: 20, projectileSpeed: 21, returnSpeed: 23, stun: 0.8, upgradeLevel: 2,
    });
    expect(resolveWeaponStats('boomerang', { boomerang: 3 })).toMatchObject({
      cooldown: 0.66, range: 22, projectileSpeed: 23, returnSpeed: 25, stun: 0.9, upgradeLevel: 3,
    });
    // exact rounded values (no floating-point noise)
    expect(resolveWeaponStats('boomerang', { boomerang: 1 })).toMatchObject({
      cooldown: 0.82, range: 18, projectileSpeed: 19, returnSpeed: 21, stun: 0.7,
    });
    expect(resolveWeaponStats('boomerang', { boomerang: 2 }).stun).toBe(0.8);
    expect(resolveWeaponStats('boomerang', { boomerang: 3 }).cooldown).toBe(0.66);
    // stun rod: cooldown -0.03, stun +0.4, knock +0.4
    expect(resolveWeaponStats('stunRod', { stunRod: 3 })).toMatchObject({ cooldown: 0.31, stun: 2.6, knock: 3.4, upgradeLevel: 3 });
    expect(resolveWeaponStats('stunRod', { stunRod: 2 })).toMatchObject({ cooldown: 0.34, stun: 2.2, knock: 3.0 });

    // source defs untouched
    expect(WEAPONS.bat).toEqual(baseBat);
    expect(WEAPONS.slingshot).toEqual(baseSling);
    expect(WEAPONS.boomerang).toEqual(baseBoom);
    expect(WEAPONS.bat.cooldown).toBe(0.50);
    expect(WEAPONS.slingshot.range).toBe(20);
    expect(WEAPONS.boomerang.cooldown).toBe(0.90);

    // def object or id string are equivalent and return fresh copies
    const a = resolveWeaponStats(WEAPONS.crowbar, { crowbar: 2 });
    const b = resolveWeaponStats('crowbar', { crowbar: 2 });
    expect(a).toEqual(b);
    expect(a).not.toBe(WEAPONS.crowbar);
    const c = resolveWeaponStats(WEAPONS.boomerang, { boomerang: 2 });
    const d = resolveWeaponStats('boomerang', { boomerang: 2 });
    expect(c).toEqual(d);
    expect(c).not.toBe(WEAPONS.boomerang);
  });

  it('fists / unknown / malformed ids fall back safely', () => {
    expect(resolveWeaponStats('fists', { bat: 3 })).toMatchObject({ id: 'fists', cooldown: 0.34, upgradeLevel: 0 });
    expect(resolveWeaponStats('nope', { bat: 3 }).id).toBe('fists');
    expect(resolveWeaponStats(null).id).toBe('fists');
    expect(resolveWeaponStats('__proto__', { bat: 3 }).id).toBe('fists');
    expect(resolveWeaponStats('bat', null)).toMatchObject({ cooldown: 0.50, knock: 6.0, upgradeLevel: 0 });
    expect(resolveWeaponStats('bat', { bat: 99 })).toMatchObject({ cooldown: 0.38, knock: 9.6, upgradeLevel: 3 });
    // numbers stay rounded to 2 decimals
    expect(resolveWeaponStats('slingshot', { slingshot: 2 }).stun).toBe(0.45);
    expect(resolveWeaponStats('slingshot', { slingshot: 3 }).cooldown).toBe(0.4);
  });

  it('weaponStatsText formats upgraded stats', () => {
    expect(weaponStatsText(resolveWeaponStats('bat', { bat: 3 }))).toBe('伤害 2 · 冷却 0.38s · 距离 2.9m');
    expect(weaponStatsText(resolveWeaponStats('slingshot', { slingshot: 3 }))).toBe('伤害 2 · 冷却 0.4s · 射程 26m · 麻痹 0.5s');
    expect(weaponStatsText(resolveWeaponStats('crowbar', { crowbar: 1 }))).toBe('伤害 3 · 冷却 0.57s · 距离 2.8m');
    expect(weaponStatsText(resolveWeaponStats('stunRod', { stunRod: 2 }))).toBe('伤害 2 · 冷却 0.34s · 距离 2.6m · 麻痹 2.2s');
    expect(weaponStatsText(resolveWeaponStats('slingshot', {}))).toBe('伤害 2 · 冷却 0.55s · 射程 20m · 麻痹 0.35s');
    // boomerang (4.10): base and upgraded format.
    expect(weaponStatsText(resolveWeaponStats('boomerang', {}))).toBe('伤害 2 · 冷却 0.9s · 射程 16m · 麻痹 0.6s');
    expect(weaponStatsText(resolveWeaponStats('boomerang', { boomerang: 1 }))).toBe('伤害 2 · 冷却 0.82s · 射程 18m · 麻痹 0.7s');
    expect(weaponStatsText(resolveWeaponStats('boomerang', { boomerang: 2 }))).toBe('伤害 2 · 冷却 0.74s · 射程 20m · 麻痹 0.8s');
    expect(weaponStatsText(resolveWeaponStats('boomerang', { boomerang: 3 }))).toBe('伤害 2 · 冷却 0.66s · 射程 22m · 麻痹 0.9s');
  });
});
