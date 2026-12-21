import { describe, it, expect } from 'vitest';
import { POLICE_VISION, hasLineOfSight, canSeePlayer } from '../../src/game/PoliceVision.js';
import { isCityWalkable } from '../../src/game/walkArea.js';
import { STREETS, BLOCK_CENTERS } from '../../src/game/cityLayout.js';

// Real city coordinates used below (verified with isCityWalkable):
//  - BLOCK_CENTERS = [-85, -51, -17, 17, 51, 85]
//  - single-building / landmark block centres are NOT walkable:
//    (-51,-85) apt, (-51,-17) office, (-17,51) apt, (85,-17) police, (17,17) park fountain, (85,17) site
//  - every grid street centreline is walkable.
const OPEN_STREET = { x: 0, z: 0 };          // crossroads at the city centre
const PARK_FOUNTAIN = { x: 17, z: 17 };      // round basin, radius 3.05 at the park centre

describe('police vision (4.10) — line of sight & spotting', () => {
  it('exposes the tuned constants', () => {
    expect(POLICE_VISION).toEqual({ CLOSE_ALWAYS: 9, LOS_STEP: 1.5, LOS_RADIUS: 0.28 });
    expect(Object.isFrozen(POLICE_VISION)).toBe(true);
  });

  it('city layout precondition: streets walkable, building block centres blocked', () => {
    expect(BLOCK_CENTERS).toEqual([-85, -51, -17, 17, 51, 85]);
    for (const s of STREETS) {
      expect(isCityWalkable(s, 0, POLICE_VISION.LOS_RADIUS)).toBe(true);
      expect(isCityWalkable(0, s, POLICE_VISION.LOS_RADIUS)).toBe(true);
    }
    expect(isCityWalkable(OPEN_STREET.x, OPEN_STREET.z, POLICE_VISION.LOS_RADIUS)).toBe(true);
    for (const [x, z] of [[-51, -85], [-51, -17], [-17, 51], [85, -17], [17, 17], [85, 17]]) {
      expect(isCityWalkable(x, z, POLICE_VISION.LOS_RADIUS)).toBe(false);
    }
  });

  it('hasLineOfSight: same point & open streets are visible', () => {
    expect(hasLineOfSight(0, 0, 0, 0)).toBe(true);
    expect(hasLineOfSight(OPEN_STREET.x, OPEN_STREET.z, OPEN_STREET.x, OPEN_STREET.z)).toBe(true);
    // zero-length segment inside a building footprint still counts as visible at that point
    expect(hasLineOfSight(-51, -85, -51, -85)).toBe(true);
    // straight down the central streets (both axes, across crossroads)
    expect(hasLineOfSight(0, 0, 0, 30)).toBe(true);
    expect(hasLineOfSight(0, -30, 0, 0)).toBe(true);
    expect(hasLineOfSight(-34, 0, 34, 0)).toBe(true);
    expect(hasLineOfSight(68, 34, 68, 68)).toBe(true);
    // segment shorter than LOS_STEP has no interior sample → visible
    expect(hasLineOfSight(0, 0, 1, 0)).toBe(true);
  });

  it('hasLineOfSight: buildings and the park fountain block the view', () => {
    // between the x = 0 and x = 34 streets at z = -17, through the double-shop block
    expect(hasLineOfSight(0, -17, 34, -17)).toBe(false);
    // between the x = -34 and x = -68 streets at z = -85, through a single apartment block
    expect(hasLineOfSight(-34, -85, -68, -85)).toBe(false);
    // straight across the park fountain: both ends walkable, interior hits the basin
    expect(isCityWalkable(13, 17, POLICE_VISION.LOS_RADIUS)).toBe(true);
    expect(isCityWalkable(21, 17, POLICE_VISION.LOS_RADIUS)).toBe(true);
    expect(hasLineOfSight(13, 17, 21, 17)).toBe(false);
    // clipping a building corner: both endpoints outside, interior sample inside
    expect(isCityWalkable(-42.5, -77.5, POLICE_VISION.LOS_RADIUS)).toBe(true);
    expect(isCityWalkable(-45.5, -74.5, POLICE_VISION.LOS_RADIUS)).toBe(true);
    expect(hasLineOfSight(-42.5, -77.5, -45.5, -74.5)).toBe(false);
  });

  it('hasLineOfSight: invalid coordinates are never visible', () => {
    expect(hasLineOfSight(NaN, 0, 10, 0)).toBe(false);
    expect(hasLineOfSight(0, Infinity, 10, 0)).toBe(false);
    expect(hasLineOfSight(0, 0, -Infinity, 0)).toBe(false);
    expect(hasLineOfSight(undefined, 0, 10, 0)).toBe(false);
    expect(hasLineOfSight('0', 0, 10, 0)).toBe(false);
    expect(hasLineOfSight(0, 0, null, 0)).toBe(false);
  });

  it('canSeePlayer: within CLOSE_ALWAYS (9 m) sees through cover; hidden / disguised never seen', () => {
    // 8 m apart across the park fountain (LOS blocked) → still seen at close range
    expect(hasLineOfSight(13, 17, 21, 17)).toBe(false);
    expect(canSeePlayer({ copX: 13, copZ: 17, playerX: 21, playerZ: 17, stars: 1 })).toBe(true);
    // around a building corner (4.24 m apart, LOS blocked) → seen
    expect(canSeePlayer({ copX: -42.5, copZ: -77.5, playerX: -45.5, playerZ: -74.5, stars: 1 })).toBe(true);
    // exact 9 m boundary is inclusive; 9.1 m falls back to LOS (blocked by the fountain)
    expect(canSeePlayer({ copX: 12.5, copZ: 17, playerX: 21.5, playerZ: 17, stars: 1 })).toBe(true);
    expect(canSeePlayer({ copX: 12.4, copZ: 17, playerX: 21.5, playerZ: 17, stars: 1 })).toBe(false);
    // hidden indoors / disguised → false even at point-blank range and 5 stars
    expect(canSeePlayer({ copX: 0, copZ: 0, playerX: 0, playerZ: 0, stars: 5, hidden: true })).toBe(false);
    expect(canSeePlayer({ copX: 0, copZ: 0, playerX: 1, playerZ: 0, stars: 5, disguised: true })).toBe(false);
    expect(canSeePlayer({ copX: 0, copZ: 0, playerX: 1, playerZ: 0, stars: 5, hidden: true, disguised: true })).toBe(false);
  });

  it('canSeePlayer: star-based sight range boundaries (26 + 2.5 × clamp(floor(stars), 1, 5))', () => {
    const open = (dist, stars) => canSeePlayer({ copX: 0, copZ: -dist, playerX: 0, playerZ: 0, stars });
    // 1★ 28.5 / 2★ 31 / 3★ 33.5 / 4★ 36 / 5★ 38.5 (inclusive)
    expect(open(28.5, 1)).toBe(true);
    expect(open(28.6, 1)).toBe(false);
    expect(open(31, 2)).toBe(true);
    expect(open(31.1, 2)).toBe(false);
    expect(open(33.5, 3)).toBe(true);
    expect(open(33.6, 3)).toBe(false);
    expect(open(36, 4)).toBe(true);
    expect(open(36.1, 4)).toBe(false);
    expect(open(38.5, 5)).toBe(true);
    expect(open(38.6, 5)).toBe(false);
    // fractional stars floor; out-of-range / missing / NaN stars clamp to 1★..5★
    expect(open(34, 3.9)).toBe(false); // floor 3 → 33.5
    expect(open(34, 4)).toBe(true);
    expect(open(28.6, 0)).toBe(false); // ≤0 → 1★
    expect(open(28, 0)).toBe(true);
    expect(open(28.6, -3)).toBe(false);
    expect(open(38.4, 9)).toBe(true); // >5 → 5★
    expect(open(38.6, 9)).toBe(false);
    expect(open(28.6, NaN)).toBe(false); // invalid → 1★
    expect(open(28, NaN)).toBe(true);
    // stars omitted → default 1★
    expect(canSeePlayer({ copX: 0, copZ: -28.6, playerX: 0, playerZ: 0 })).toBe(false);
    expect(canSeePlayer({ copX: 0, copZ: -28, playerX: 0, playerZ: 0 })).toBe(true);
  });

  it('canSeePlayer: occlusion blocks beyond 9 m even inside sight range', () => {
    // 34 m apart on the same row, a double-shop block in between: at 5★ (38.5 m) in range but blocked
    expect(canSeePlayer({ copX: 0, copZ: -17, playerX: 34, playerZ: -17, stars: 5 })).toBe(false);
    // same 34 m distance along the open central street → visible at 5★, not at 3★ (33.5 m)
    expect(canSeePlayer({ copX: 0, copZ: -34, playerX: 0, playerZ: 0, stars: 5 })).toBe(true);
    expect(canSeePlayer({ copX: 0, copZ: -34, playerX: 0, playerZ: 0, stars: 3 })).toBe(false);
    // single-building block between two streets at z = -85
    expect(canSeePlayer({ copX: -34, copZ: -85, playerX: -68, playerZ: -85, stars: 5 })).toBe(false);
    expect(PARK_FOUNTAIN.x).toBe(17);
    // across the park but more than 9 m: no LOS through the fountain
    expect(canSeePlayer({ copX: 11.5, copZ: 17, playerX: 22.5, playerZ: 17, stars: 5 })).toBe(false);
  });

  it('canSeePlayer: tolerates malformed input', () => {
    expect(canSeePlayer()).toBe(false);
    expect(canSeePlayer(null)).toBe(false);
    expect(canSeePlayer({})).toBe(false);
    expect(canSeePlayer({ copX: NaN, copZ: 0, playerX: 0, playerZ: 0, stars: 5 })).toBe(false);
    expect(canSeePlayer({ copX: 0, copZ: 0, playerX: Infinity, playerZ: 0, stars: 5 })).toBe(false);
    expect(canSeePlayer({ copX: '0', copZ: 0, playerX: 1, playerZ: 0, stars: 5 })).toBe(false);
    expect(canSeePlayer({ copX: 0, copZ: 0, playerX: undefined, playerZ: 0, stars: 5 })).toBe(false);
  });
});
