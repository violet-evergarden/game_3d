import { describe, it, expect } from 'vitest';
import { CHEST_DEFS, SOUVENIR_DEFS, SPECIAL_VEHICLE_DEFS, FISH_BOOK } from '../../src/game/Collectibles.js';

describe('collectible definitions', () => {
  it('has unique ids and in-bounds coordinates', () => {
    const all = [...CHEST_DEFS, ...SOUVENIR_DEFS, ...SPECIAL_VEHICLE_DEFS];
    const ids = all.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const d of all) {
      expect(d.name && d.hint).toBeTruthy();
      expect(Math.abs(d.x)).toBeLessThan(400);
      expect(Math.abs(d.z)).toBeLessThan(400);
      expect(d.coins).toBeGreaterThan(0);
      expect(d.xp).toBeGreaterThan(0);
    }
  });

  it('matches the designed counts (8 chests, 10 souvenirs, 3 special vehicles)', () => {
    expect(CHEST_DEFS).toHaveLength(8);
    expect(SOUVENIR_DEFS).toHaveLength(10);
    expect(SPECIAL_VEHICLE_DEFS).toHaveLength(3);
    expect(SPECIAL_VEHICLE_DEFS.filter((s) => s.kind === 'bike')).toHaveLength(1);
    expect(SPECIAL_VEHICLE_DEFS.filter((s) => s.kind === 'car')).toHaveLength(2);
    expect(FISH_BOOK.map((f) => f.id)).toEqual(['small', 'golden', 'special']);
  });

  it('special vehicles reference real bike / car types', () => {
    const bike = SPECIAL_VEHICLE_DEFS.find((s) => s.kind === 'bike');
    expect(bike.bike).toBe('golden');
    const cars = SPECIAL_VEHICLE_DEFS.filter((s) => s.kind === 'car').map((s) => s.carType);
    expect(cars).toEqual(['gold_sport', 'classic_sedan']);
  });
});
