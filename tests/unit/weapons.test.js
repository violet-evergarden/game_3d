import { describe, it, expect } from 'vitest';
import {
  WEAPONS,
  WEAPON_ORDER,
  weaponDef,
  normalizeWeapons,
  ownedWeaponIds,
  cycleWeapon,
  weaponStatsText,
} from '../../src/game/Weapons.js';
import { ICONS } from '../../src/ui/icons.js';

describe('weapon definitions', () => {
  it('exposes four valid weapons in canonical order', () => {
    expect(WEAPON_ORDER).toEqual(['fists', 'bat', 'crowbar', 'stunRod']);
    expect(Object.keys(WEAPONS).sort()).toEqual(WEAPON_ORDER.slice().sort());

    const ids = new Set();
    for (const id of WEAPON_ORDER) {
      const def = WEAPONS[id];
      expect(def).toBeTruthy();
      expect(def.id).toBe(id);
      expect(ids.has(def.id)).toBe(false);
      ids.add(def.id);
      expect(typeof def.name).toBe('string');
      expect(def.name.length).toBeGreaterThan(0);
      expect(typeof def.sub).toBe('string');
      expect(def.sub.startsWith('近战')).toBe(true);
      expect(typeof def.desc).toBe('string');
      expect(def.desc.length).toBeGreaterThan(0);
      expect(typeof def.icon).toBe('string');
      expect(typeof def.price).toBe('number');
      expect(def.price).toBeGreaterThanOrEqual(0);
      expect(def.damage).toBeGreaterThan(0);
      expect(def.cooldown).toBeGreaterThan(0);
      expect(def.range).toBeGreaterThan(0);
      expect(def.halfAngle).toBeGreaterThan(0);
      expect(def.knock).toBeGreaterThan(0);
      expect(def.stun).toBeGreaterThanOrEqual(0);
    }
  });

  it('matches the 4.7 balance table', () => {
    const rows = [
      ['fists', 0, 1, 0.34, 2.3, 0.95, 3.6, 0],
      ['bat', 240, 2, 0.50, 2.9, 1.00, 6.0, 0],
      ['crowbar', 420, 3, 0.62, 2.8, 0.92, 7.5, 0],
      ['stunRod', 680, 2, 0.40, 2.6, 0.95, 2.2, 1.4],
    ];
    for (const [id, price, damage, cooldown, range, halfAngle, knock, stun] of rows) {
      const def = WEAPONS[id];
      expect(def.price).toBe(price);
      expect(def.damage).toBe(damage);
      expect(def.cooldown).toBe(cooldown);
      expect(def.range).toBe(range);
      expect(def.halfAngle).toBe(halfAngle);
      expect(def.knock).toBe(knock);
      expect(def.stun).toBe(stun);
    }
    // progression sanity: pricier weapons hit harder / reach further or stun
    expect(WEAPONS.bat.damage).toBeGreaterThan(WEAPONS.fists.damage);
    expect(WEAPONS.crowbar.damage).toBeGreaterThan(WEAPONS.bat.damage);
    expect(WEAPONS.stunRod.stun).toBeGreaterThan(0);
    expect(WEAPONS.bat.price).toBeLessThan(WEAPONS.crowbar.price);
    expect(WEAPONS.crowbar.price).toBeLessThan(WEAPONS.stunRod.price);
  });

  it('references icons that exist in the icon set', () => {
    for (const id of WEAPON_ORDER) {
      const icon = WEAPONS[id].icon;
      expect(typeof ICONS[icon]).toBe('string');
      expect(ICONS[icon]).toContain('<svg');
      expect(ICONS[icon]).toContain('viewBox="0 0 24 24"');
    }
    expect(ICONS.bat).toBeTruthy();
    expect(ICONS.crowbar).toBeTruthy();
    expect(ICONS.bat).not.toBe(ICONS.crowbar);
  });
});

describe('weaponDef', () => {
  it('returns the matching definition for every known id', () => {
    for (const id of WEAPON_ORDER) {
      expect(weaponDef(id)).toBe(WEAPONS[id]);
    }
  });

  it('falls back to fists for unknown or junk ids', () => {
    const junk = [undefined, null, '', 'hacker', 'BAT', 0, 42, true, {}, [], ['bat'], '__proto__', 'toString', 'constructor', 'hasOwnProperty'];
    for (const id of junk) {
      expect(weaponDef(id)).toBe(WEAPONS.fists);
    }
  });
});

describe('normalizeWeapons', () => {
  it('defaults malformed / missing input to fists only', () => {
    const empty = { owned: ['fists'], active: 'fists' };
    for (const input of [undefined, null, '', 'fists', 'bat', 0, 42, NaN, true, false, () => {}, {}, [], ['hacker', null, 5]]) {
      expect(normalizeWeapons(input)).toEqual(empty);
    }
    expect(normalizeWeapons({ owned: 'bat', active: 'bat' })).toEqual(empty);
    expect(normalizeWeapons({ owned: {}, active: 'bat' })).toEqual(empty);
    expect(normalizeWeapons({ owned: null })).toEqual(empty);
  });

  it('always adds fists when the owned list lacks it', () => {
    expect(normalizeWeapons({ owned: ['bat'] })).toEqual({ owned: ['fists', 'bat'], active: 'fists' });
    expect(normalizeWeapons({ owned: ['bat'], active: 'bat' })).toEqual({ owned: ['fists', 'bat'], active: 'bat' });
  });

  it('filters unknown entries and removes duplicates', () => {
    expect(normalizeWeapons({ owned: ['fists', 'bat', 'bat', 'hacker', null] })).toEqual({
      owned: ['fists', 'bat'],
      active: 'fists',
    });
    expect(normalizeWeapons({ owned: ['crowbar', 'crowbar', '__proto__', 'constructor', 'toString', undefined, 7, {}] })).toEqual({
      owned: ['fists', 'crowbar'],
      active: 'fists',
    });
  });

  it('sorts owned ids into WEAPON_ORDER and keeps a valid active weapon', () => {
    expect(normalizeWeapons({ owned: ['stunRod', 'crowbar', 'fists', 'bat'], active: 'crowbar' })).toEqual({
      owned: ['fists', 'bat', 'crowbar', 'stunRod'],
      active: 'crowbar',
    });
    expect(normalizeWeapons({ owned: ['stunRod', 'bat'], active: 'stunRod' })).toEqual({
      owned: ['fists', 'bat', 'stunRod'],
      active: 'stunRod',
    });
  });

  it('falls back to fists when active is not owned or not a string', () => {
    expect(normalizeWeapons({ owned: ['fists', 'bat'], active: 'crowbar' }).active).toBe('fists');
    expect(normalizeWeapons({ owned: ['bat'], active: 'crowbar' }).active).toBe('fists');
    expect(normalizeWeapons({ owned: ['fists', 'bat'], active: null }).active).toBe('fists');
    expect(normalizeWeapons({ owned: ['fists', 'bat'], active: 2 }).active).toBe('fists');
    expect(normalizeWeapons({ owned: ['fists', 'bat'], active: ['bat'] }).active).toBe('fists');
    expect(normalizeWeapons({ owned: ['fists', 'bat'], active: 'constructor' }).active).toBe('fists');
  });

  it('treats a bare array as an owned-id list', () => {
    expect(normalizeWeapons(['bat', 'crowbar', 'bat', 'nope'])).toEqual({
      owned: ['fists', 'bat', 'crowbar'],
      active: 'fists',
    });
  });

  it('never mutates the input and returns fresh arrays', () => {
    const input = { owned: ['bat', 'fists'], active: 'bat', extra: 'keep' };
    const snapshot = JSON.parse(JSON.stringify(input));
    const out = normalizeWeapons(input);
    expect(input).toEqual(snapshot);
    expect(out).not.toBe(input);
    expect(out.owned).not.toBe(input.owned);

    const a = normalizeWeapons(input);
    const b = normalizeWeapons(input);
    expect(a.owned).not.toBe(b.owned);
    a.owned.push('crowbar');
    expect(b.owned).toEqual(['fists', 'bat']);
    expect(ownedWeaponIds(input)).toEqual(['fists', 'bat']);
  });
});

describe('ownedWeaponIds', () => {
  it('returns canonically ordered ids starting with fists', () => {
    expect(ownedWeaponIds({ owned: ['stunRod', 'bat', 'fists', 'crowbar'], active: 'bat' })).toEqual([
      'fists', 'bat', 'crowbar', 'stunRod',
    ]);
    expect(ownedWeaponIds({ owned: ['crowbar', 'bat'] })).toEqual(['fists', 'bat', 'crowbar']);
    expect(ownedWeaponIds({ owned: ['bat', 'bat'] })).toEqual(['fists', 'bat']);
  });

  it('handles empty / junk input and returns a fresh array', () => {
    expect(ownedWeaponIds(null)).toEqual(['fists']);
    expect(ownedWeaponIds(undefined)).toEqual(['fists']);
    expect(ownedWeaponIds('bat')).toEqual(['fists']);
    expect(ownedWeaponIds({})).toEqual(['fists']);
    const w = { owned: ['bat'] };
    const ids = ownedWeaponIds(w);
    ids.push('crowbar');
    expect(ownedWeaponIds(w)).toEqual(['fists', 'bat']);
  });
});

describe('cycleWeapon', () => {
  it('cycles forward through owned weapons in canonical order and wraps', () => {
    const w = { owned: ['crowbar', 'fists', 'bat'], active: 'fists' };
    expect(cycleWeapon(w)).toBe('bat');
    expect(w.active).toBe('bat');
    expect(cycleWeapon(w, 1)).toBe('crowbar');
    expect(w.active).toBe('crowbar');
    expect(cycleWeapon(w, 1)).toBe('fists');
    expect(w.active).toBe('fists');
    // owned untouched
    expect(w.owned).toEqual(['crowbar', 'fists', 'bat']);
  });

  it('cycles backward with a negative dir and wraps the other way', () => {
    const w = { owned: ['fists', 'bat', 'crowbar', 'stunRod'], active: 'fists' };
    expect(cycleWeapon(w, -1)).toBe('stunRod');
    expect(w.active).toBe('stunRod');
    expect(cycleWeapon(w, -1)).toBe('crowbar');
    // only the sign of dir matters: negative steps back exactly one weapon
    expect(cycleWeapon(w, -3)).toBe('bat');
    expect(cycleWeapon(w, -1)).toBe('fists');
    expect(w.active).toBe('fists');
  });

  it('keeps fists when only one weapon is owned', () => {
    const w = { owned: ['fists'], active: 'fists' };
    expect(cycleWeapon(w, 1)).toBe('fists');
    expect(w.active).toBe('fists');
    const one = { owned: ['hacker', null] };
    expect(cycleWeapon(one, 1)).toBe('fists');
    expect(one.active).toBe('fists');
    expect(cycleWeapon(one, -1)).toBe('fists');
    expect(one.owned).toEqual(['hacker', null]);
  });

  it('handles empty / missing fields and invalid active values', () => {
    const empty = {};
    expect(cycleWeapon(empty)).toBe('fists');
    expect(empty.active).toBe('fists');
    expect(empty.owned).toBeUndefined();

    const stale = { owned: ['bat', 'crowbar'], active: 'stunRod' };
    expect(cycleWeapon(stale, 1)).toBe('bat');
    expect(stale.active).toBe('bat');
    stale.active = 'stunRod';
    expect(cycleWeapon(stale, -1)).toBe('crowbar');
    expect(stale.active).toBe('crowbar');
  });

  it('handles dirty owned lists without touching the original array', () => {
    const owned = ['bat', 'nope', 'crowbar', 'bat', null];
    const w = { owned, active: 'bat' };
    expect(cycleWeapon(w, 1)).toBe('crowbar');
    expect(w.active).toBe('crowbar');
    expect(cycleWeapon(w, 1)).toBe('fists');
    expect(w.owned).toBe(owned);
    expect(owned).toEqual(['bat', 'nope', 'crowbar', 'bat', null]);
  });

  it('safely returns fists for non-object input', () => {
    for (const bad of [null, undefined, 'fists', 'bat', 0, 42, true, ['fists', 'bat']]) {
      expect(cycleWeapon(bad)).toBe('fists');
      expect(cycleWeapon(bad, -1)).toBe('fists');
    }
  });

  it('normalizes non-positive / non-finite dir to forward without throwing on frozen objects', () => {
    const w = { owned: ['fists', 'bat'], active: 'fists' };
    expect(cycleWeapon(w, 0)).toBe('bat');
    w.active = 'fists';
    expect(cycleWeapon(w, NaN)).toBe('bat');
    w.active = 'fists';
    expect(cycleWeapon(w, undefined)).toBe('bat');
    const frozen = Object.freeze({ owned: Object.freeze(['fists', 'bat']), active: 'fists' });
    expect(cycleWeapon(frozen, 1)).toBe('bat');
    expect(frozen.active).toBe('fists');
  });
});

describe('weaponStatsText', () => {
  it('formats damage / cooldown / range and appends stun only when > 0', () => {
    expect(weaponStatsText(WEAPONS.fists)).toBe('伤害 1 · 冷却 0.34s · 距离 2.3m');
    expect(weaponStatsText(WEAPONS.bat)).toBe('伤害 2 · 冷却 0.5s · 距离 2.9m');
    expect(weaponStatsText(WEAPONS.crowbar)).toBe('伤害 3 · 冷却 0.62s · 距离 2.8m');
    expect(weaponStatsText(WEAPONS.stunRod)).toBe('伤害 2 · 冷却 0.4s · 距离 2.6m · 麻痹 1.4s');
    expect(weaponStatsText(WEAPONS.bat)).not.toContain('麻痹');
  });

  it('resolves id strings and falls back to fists for junk', () => {
    expect(weaponStatsText('stunRod')).toBe('伤害 2 · 冷却 0.4s · 距离 2.6m · 麻痹 1.4s');
    expect(weaponStatsText('crowbar')).toBe('伤害 3 · 冷却 0.62s · 距离 2.8m');
    expect(weaponStatsText('nope')).toBe('伤害 1 · 冷却 0.34s · 距离 2.3m');
    expect(weaponStatsText(null)).toBe('伤害 1 · 冷却 0.34s · 距离 2.3m');
    expect(weaponStatsText(undefined)).toBe('伤害 1 · 冷却 0.34s · 距离 2.3m');
    expect(weaponStatsText({})).toBe('伤害 1 · 冷却 0.34s · 距离 2.3m');
  });

  it('uses custom fields when a plain def object is passed', () => {
    expect(weaponStatsText({ damage: 5, cooldown: 1.2, range: 4, stun: 0.8 })).toBe(
      '伤害 5 · 冷却 1.2s · 距离 4m · 麻痹 0.8s',
    );
  });
});
