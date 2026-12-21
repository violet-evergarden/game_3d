import { describe, it, expect } from 'vitest';
import {
  WANTED_SEARCH, searchRadiusForStars, sightRangeForStars,
  createWantedSearchState, resetWantedSearchState, updateWantedSearchState, canEscapeWanted,
} from '../../src/game/WantedSearch.js';

describe('wanted search circle (4.9)', () => {
  it('tuning constants and per-star radius / sight range', () => {
    expect(WANTED_SEARCH).toMatchObject({
      BASE_RADIUS: 16, PER_STAR: 6, MAX_RADIUS: 48, SIGHT_BASE: 26, SIGHT_PER_STAR: 2.5,
      ESCAPE_CALM: 7, DISGUISE_CALM: 4, ESCAPE_NEAR: 16, DISGUISE_NEAR: 12,
    });
    expect([0, 1, 2, 3, 4, 5].map(searchRadiusForStars)).toEqual([0, 22, 28, 34, 40, 46]);
    expect([0, 1, 2, 3, 4, 5].map(sightRangeForStars)).toEqual([0, 28.5, 31, 33.5, 36, 38.5]);
    expect(searchRadiusForStars(6)).toBe(46);
    expect(searchRadiusForStars(-2)).toBe(0);
    expect(searchRadiusForStars('3')).toBe(34);
    expect(searchRadiusForStars('x')).toBe(0);
    expect(searchRadiusForStars(null)).toBe(0);
    expect(sightRangeForStars(99)).toBe(38.5);
    expect(sightRangeForStars(NaN)).toBe(0);
  });

  it('create / reset state shape', () => {
    const s = createWantedSearchState();
    expect(s).toEqual({ active: false, x: 0, z: 0, radius: 0, sightRange: 0, spotted: false, outside: true, searchT: 0 });
    s.active = true; s.x = 10; s.z = 20; s.radius = 34; s.searchT = 5; s.outside = false;
    expect(resetWantedSearchState(s)).toBe(s);
    expect(s).toEqual({ active: false, x: 0, z: 0, radius: 0, sightRange: 0, spotted: false, outside: true, searchT: 0 });
    const fresh = resetWantedSearchState(null);
    expect(fresh.active).toBe(false);
  });

  it('starts a wanted episode centred on the player; spotted cruisers keep the circle on the player', () => {
    const s = createWantedSearchState();
    updateWantedSearchState(s, { stars: 2, px: 10, pz: 20, nearest: 60, dt: 0.1 });
    expect(s).toMatchObject({ active: true, x: 10, z: 20, radius: 28, sightRange: 31, spotted: false, outside: false, searchT: 0.1 });
    // cruiser closes within sight range → spotted, centre follows the player, search timer resets
    updateWantedSearchState(s, { stars: 2, px: 14, pz: 22, nearest: 20, dt: 0.1 });
    expect(s).toMatchObject({ x: 14, z: 22, spotted: true, outside: false, searchT: 0, radius: 28 });
    // escapes to the edge of the circle while still spotted at exactly sightRange (inclusive)
    updateWantedSearchState(s, { stars: 2, px: 45, pz: 22, nearest: 31, dt: 0.1 });
    expect(s.spotted).toBe(true);
    expect(s).toMatchObject({ x: 45, z: 22, searchT: 0 });
  });

  it('freezes the last-seen point when out of sight / hidden / disguised and tracks outside', () => {
    const s = createWantedSearchState();
    updateWantedSearchState(s, { stars: 3, px: 0, pz: 0, nearest: 5, dt: 0.1 });
    expect(s).toMatchObject({ x: 0, z: 0, radius: 34, searchT: 0, outside: false });

    // out of sight range (34 → 0 at 3★) → centre frozen, player runs away
    updateWantedSearchState(s, { stars: 3, px: 40, pz: 0, nearest: 34.01, dt: 0.5 });
    expect(s).toMatchObject({ x: 0, z: 0, spotted: false, outside: true });
    expect(s.searchT).toBeCloseTo(0.5);
    // still outside and not spotted
    updateWantedSearchState(s, { stars: 3, px: 45, pz: 0, nearest: Infinity, dt: 1 });
    expect(s).toMatchObject({ x: 0, z: 0, spotted: false, outside: true });
    expect(s.searchT).toBeCloseTo(1.5);

    // hiding inside keeps the last-seen spot even if nearest is small
    const h = createWantedSearchState();
    updateWantedSearchState(h, { stars: 2, px: 100, pz: -50, hidden: true, nearest: 1, dt: 0.2 });
    expect(h).toMatchObject({ active: true, x: 100, z: -50, radius: 28, spotted: false, outside: false });
    updateWantedSearchState(h, { stars: 2, px: 101, pz: -50, hidden: true, nearest: 1, dt: 0.2 });
    expect(h).toMatchObject({ x: 100, z: -50, searchT: 0.4 });

    // disguise also freezes the circle
    const d = createWantedSearchState();
    updateWantedSearchState(d, { stars: 2, px: 5, pz: 5, nearest: 2, dt: 0.1 });
    updateWantedSearchState(d, { stars: 2, px: 9, pz: 5, disguised: true, nearest: 2, dt: 0.1 });
    expect(d).toMatchObject({ x: 5, z: 5, spotted: false, outside: false, searchT: 0.1 });

    // circle radius grows with stars mid-episode
    updateWantedSearchState(s, { stars: 5, px: 45, pz: 0, nearest: 100, dt: 0.1 });
    expect(s).toMatchObject({ radius: 46, sightRange: 38.5, outside: false, spotted: false });
  });

  it('clears active state when stars drop to zero and starts fresh on the next episode', () => {
    const s = createWantedSearchState();
    updateWantedSearchState(s, { stars: 2, px: 30, pz: 40, nearest: 1, dt: 0.1 });
    updateWantedSearchState(s, { stars: 0, px: 0, pz: 0, dt: 0.1 });
    expect(s).toMatchObject({ active: false, radius: 0, sightRange: 0, spotted: false, outside: true, searchT: 0 });
    // new episode re-centres on the player's new position
    updateWantedSearchState(s, { stars: 1, px: -20, pz: 10, nearest: 50, dt: 0.1 });
    expect(s).toMatchObject({ active: true, x: -20, z: 10, radius: 22, sightRange: 28.5, spotted: false, searchT: 0.1 });
  });

  it('canEscapeWanted requires calm + distance (+ outside circle unless disguised; never while hidden)', () => {
    const s = createWantedSearchState();
    updateWantedSearchState(s, { stars: 3, px: 0, pz: 0, nearest: 2, dt: 0.1 });
    // inside circle (dist 0)
    expect(canEscapeWanted(s, { calm: 8, nearest: 17 })).toBe(false);
    // outside circle
    updateWantedSearchState(s, { stars: 3, px: 50, pz: 0, nearest: 60, dt: 1 });
    expect(s.outside).toBe(true);
    expect(canEscapeWanted(s, { calm: 7.01, nearest: 16.01 })).toBe(true);
    expect(canEscapeWanted(s, { calm: 7, nearest: 20 })).toBe(false);        // calm must be > 7
    expect(canEscapeWanted(s, { calm: 8, nearest: 16 })).toBe(false);        // nearest must be > 16
    expect(canEscapeWanted(s, { calm: 8, nearest: Infinity })).toBe(false);  // no active cruiser
    expect(canEscapeWanted(s, { calm: 8, nearest: 20, hidden: true })).toBe(false);
    expect(canEscapeWanted(s, { calm: NaN, nearest: 20 })).toBe(false);
    expect(canEscapeWanted(null, { calm: 8, nearest: 20 })).toBe(false);
    // disguise: calm > 4 and nearest > 12 is enough even inside the circle
    expect(canEscapeWanted(s, { calm: 4.5, nearest: 13, disguised: true })).toBe(true);
    expect(canEscapeWanted(s, { calm: 4, nearest: 13, disguised: true })).toBe(false);
    expect(canEscapeWanted(s, { calm: 5, nearest: 12, disguised: true })).toBe(false);
    expect(canEscapeWanted(null, { calm: 4.5, nearest: 13, disguised: true })).toBe(true);
  });

  it('canSee boolean overrides the distance check (4.10 line-of-sight spotting)', () => {
    // canSee=true → spotted even when the nearest cruiser is far beyond sight range
    const s = createWantedSearchState();
    updateWantedSearchState(s, { stars: 2, px: 0, pz: 0, nearest: 5, dt: 0.1 });
    expect(s).toMatchObject({ x: 0, z: 0, spotted: true, searchT: 0 });
    updateWantedSearchState(s, { stars: 2, px: 12, pz: -8, nearest: 999, canSee: true, dt: 0.5 });
    expect(s).toMatchObject({ x: 12, z: -8, spotted: true, outside: false, searchT: 0 });

    // canSee=false → not spotted even when nearest = 1; circle freezes & timer grows
    updateWantedSearchState(s, { stars: 2, px: 20, pz: -8, nearest: 1, canSee: false, dt: 0.5 });
    expect(s).toMatchObject({ x: 12, z: -8, spotted: false, searchT: 0.5 });
    updateWantedSearchState(s, { stars: 2, px: 41, pz: -8, nearest: 0, canSee: false, dt: 1 });
    expect(s).toMatchObject({ x: 12, z: -8, spotted: false, outside: true });
    expect(s.searchT).toBeCloseTo(1.5);

    // canSee=true still cannot spot a hidden or disguised player
    updateWantedSearchState(s, { stars: 2, px: 0, pz: 0, nearest: 0, canSee: true, hidden: true, dt: 0.25 });
    expect(s).toMatchObject({ x: 12, z: -8, spotted: false, searchT: 1.75 });
    updateWantedSearchState(s, { stars: 2, px: 0, pz: 0, nearest: 0, canSee: true, disguised: true, dt: 0.25 });
    expect(s).toMatchObject({ x: 12, z: -8, spotted: false, searchT: 2 });

    // non-boolean canSee falls back to the 4.9 distance check
    const fb = createWantedSearchState();
    updateWantedSearchState(fb, { stars: 2, px: 10, pz: 0, nearest: 10, canSee: undefined, dt: 0.1 });
    expect(fb).toMatchObject({ x: 10, z: 0, spotted: true, searchT: 0 });
    updateWantedSearchState(fb, { stars: 2, px: 30, pz: 0, nearest: 10, canSee: null, dt: 0.2 });
    expect(fb).toMatchObject({ x: 30, z: 0, spotted: true, searchT: 0 });
    updateWantedSearchState(fb, { stars: 2, px: 44, pz: 0, nearest: 10, canSee: 'true', dt: 0.2 });
    expect(fb).toMatchObject({ x: 44, z: 0, spotted: true, searchT: 0 });
    updateWantedSearchState(fb, { stars: 2, px: 80, pz: 0, nearest: 40, canSee: 1, dt: 0.2 });
    expect(fb).toMatchObject({ x: 44, z: 0, spotted: false });
    expect(fb.searchT).toBeCloseTo(0.2);
  });

  it('tolerates malformed state / options without throwing', () => {
    const fresh = updateWantedSearchState(null, { stars: 2, px: 5, pz: 5, nearest: 10, dt: 0.1 });
    expect(fresh).toMatchObject({ active: true, x: 5, z: 5, radius: 28, spotted: true });
    const bad = updateWantedSearchState({ active: true, x: NaN, z: 'x', radius: 'y', searchT: NaN }, { stars: 2, px: 'a', pz: undefined, nearest: 'x', dt: -5 });
    expect(bad.active).toBe(true);
    expect(Number.isFinite(bad.x)).toBe(true);
    expect(Number.isFinite(bad.z)).toBe(true);
    expect(bad.spotted).toBe(false);
    expect(bad.searchT).toBeGreaterThanOrEqual(0);
    expect(updateWantedSearchState(null, null).active).toBe(false);
  });
});
