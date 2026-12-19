import { describe, it, expect } from 'vitest';
import { BIKE_TYPES, BIKE_ORDER, BIKE_SHOP_ORDER, bikeType, resolveBikeStats, bikeCollectionProgress } from '../../src/game/BikeTypes.js';
import { PLAYER_BASE_SPEED, PLAYER_MAX_SPEED, BOOST_SPEED, JUMP_VELOCITY, JUMP_AIR_SPEED } from '../../src/game/constants.js';

describe('bike types', () => {
  it('defines exactly the 10 required bikes', () => {
    expect(BIKE_ORDER).toHaveLength(10);
    expect(BIKE_ORDER).toEqual(['standard', 'mountain', 'road', 'bmx', 'retro', 'electric', 'racing', 'police', 'stunt', 'golden']);
    expect(Object.keys(BIKE_TYPES)).toHaveLength(10);
    for (const id of BIKE_ORDER) {
      const b = BIKE_TYPES[id];
      expect(b.id).toBe(id);
      expect(b.name && b.desc).toBeTruthy();
      for (const k of ['base', 'max', 'boost', 'accel', 'turn', 'jump', 'air']) expect(b[k]).toBeGreaterThan(0);
      expect(b.style && typeof b.style.frame === 'number').toBe(true);
    }
  });

  it('standard bike matches the classic 3.x handling constants exactly', () => {
    const s = BIKE_TYPES.standard;
    expect(s.base).toBe(PLAYER_BASE_SPEED);
    expect(s.max).toBe(PLAYER_MAX_SPEED);
    expect(s.boost).toBe(BOOST_SPEED);
    expect(s.jump).toBe(JUMP_VELOCITY);
    expect(s.air).toBe(JUMP_AIR_SPEED);
    expect(s.accel).toBe(1);
    expect(s.turn).toBe(1.95);
  });

  it('bikes have meaningfully different stats and looks', () => {
    const styles = new Set(BIKE_ORDER.map((id) => JSON.stringify(BIKE_TYPES[id].style)));
    expect(styles.size).toBe(10); // every bike looks different
    const maxSpeeds = BIKE_ORDER.map((id) => BIKE_TYPES[id].max);
    expect(Math.max(...maxSpeeds)).toBe(BIKE_TYPES.racing.max);
    expect(BIKE_TYPES.racing.max).toBeGreaterThan(BIKE_TYPES.standard.max);
    expect(BIKE_TYPES.bmx.turn).toBe(Math.max(...BIKE_ORDER.map((id) => BIKE_TYPES[id].turn)));
    expect(BIKE_TYPES.stunt.jump).toBe(Math.max(...BIKE_ORDER.map((id) => BIKE_TYPES[id].jump)));
    expect(BIKE_TYPES.electric.accel).toBe(Math.max(...BIKE_ORDER.map((id) => BIKE_TYPES[id].accel)));
    expect(BIKE_TYPES.road.turn).toBeLessThan(BIKE_TYPES.standard.turn);
  });

  it('golden bike is a special hidden ride; shop excludes it', () => {
    expect(BIKE_TYPES.golden.special).toBe(true);
    expect(BIKE_SHOP_ORDER).toHaveLength(9);
    expect(BIKE_SHOP_ORDER).not.toContain('golden');
    for (const id of BIKE_SHOP_ORDER) {
      if (id === 'standard') expect(BIKE_TYPES[id].price).toBe(0);
      else expect(BIKE_TYPES[id].price).toBeGreaterThan(0);
    }
  });

  it('resolveBikeStats applies skill multipliers', () => {
    const base = resolveBikeStats('standard', {});
    expect(base.max).toBe(PLAYER_MAX_SPEED);
    const mod = resolveBikeStats('road', { bikeSpeedMul: 1.1, bikeTurnMul: 1.2, bikeJumpMul: 1.05, jumpMul: 1.1, airMul: 1.04 });
    expect(mod.max).toBeCloseTo(BIKE_TYPES.road.max * 1.1, 6);
    expect(mod.boost).toBeCloseTo(BIKE_TYPES.road.boost * 1.1, 6);
    expect(mod.turn).toBeCloseTo(BIKE_TYPES.road.turn * 1.2, 6);
    expect(mod.jump).toBeCloseTo(BIKE_TYPES.road.jump * 1.05 * 1.1, 6);
    expect(mod.air).toBeCloseTo(BIKE_TYPES.road.air * 1.05 * 1.04, 6);
    expect(bikeType('nope').id).toBe('standard');
  });

  it('collection progress helper', () => {
    expect(bikeCollectionProgress([])).toEqual({ count: 0, total: 10 });
    expect(bikeCollectionProgress(['standard', 'bmx', 'golden', 'standard'])).toEqual({ count: 3, total: 10 });
  });
});
