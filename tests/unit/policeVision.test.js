import { describe, it, expect } from 'vitest';
import { POLICE_VISION, hasLineOfSight, canSeePlayer, inVisionCone, searchWanderPoint, searchScatterPoint, countWitnesses, WITNESS_TIERS, witnessTier, countWitnessesWeighted, pedestrianPos } from '../../src/game/PoliceVision.js';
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
    expect(POLICE_VISION).toEqual({ CLOSE_ALWAYS: 9, LOS_STEP: 1.5, LOS_RADIUS: 0.28, FOV_COS: 0.34 });
    expect(POLICE_VISION.FOV_COS).toBeGreaterThan(0);
    expect(POLICE_VISION.FOV_COS).toBeLessThan(1);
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

  it('4.11 vision cone: inVisionCone checks the forward half-cone around copYaw', () => {
    // forward = (sin(yaw), cos(yaw)); yaw 0 faces +Z
    expect(inVisionCone(0, -20, 0, 0, 0)).toBe(true);          // straight ahead (north)
    expect(inVisionCone(0, -20, Math.PI, 0, 0)).toBe(false);   // facing away (south)
    expect(inVisionCone(0, -20, Math.PI / 2, 0, 0)).toBe(false); // 90° to the side
    expect(inVisionCone(0, -20, Math.PI / 2, 20, -20)).toBe(true); // east target, facing east
    // ±60° off-axis is inside the ≈ ±70.1° cone; ±75° is outside (cos 60° = 0.5, cos 75° ≈ 0.259)
    expect(inVisionCone(0, -20, Math.PI / 3, 0, 0)).toBe(true);
    expect(inVisionCone(0, -20, -Math.PI / 3, 0, 0)).toBe(true);
    expect(inVisionCone(0, -20, Math.PI * 0.4167, 0, 0)).toBe(false); // 75° off-axis
    // zero distance is always in the cone
    expect(inVisionCone(5, 5, Math.PI, 5, 5)).toBe(true);
    // non-finite yaw → no facing restriction; invalid coords → false
    expect(inVisionCone(0, -20, NaN, 0, 0)).toBe(true);
    expect(inVisionCone(0, -20, undefined, 0, 0)).toBe(true);
    expect(inVisionCone(NaN, 0, 0, 10, 0)).toBe(false);
    expect(inVisionCone(0, 0, 0, Infinity, 0)).toBe(false);
  });

  it('4.11 canSeePlayer: beyond 9 m a cruiser must face the player; close range ignores facing', () => {
    const base = { copX: 0, copZ: -20, playerX: 0, playerZ: 0, stars: 2 };
    expect(canSeePlayer({ ...base, copYaw: 0 })).toBe(true);            // facing player, open street
    expect(canSeePlayer({ ...base, copYaw: Math.PI })).toBe(false);     // back turned, LOS open
    expect(canSeePlayer({ ...base, copYaw: Math.PI / 2 })).toBe(false); // side-on
    expect(canSeePlayer({ ...base, copYaw: Math.PI / 3 })).toBe(true);  // 60° off-axis still visible
    expect(canSeePlayer({ ...base, copYaw: Math.PI * 0.4167 })).toBe(false); // 75° off-axis
    // opposite street positions: cop north of player facing north → player is behind → not seen
    const north = { copX: 0, copZ: 20, playerX: 0, playerZ: 0, stars: 2 };
    expect(canSeePlayer({ ...north, copYaw: 0 })).toBe(false);
    expect(canSeePlayer({ ...north, copYaw: Math.PI })).toBe(true);
    // within 9 m (CLOSE_ALWAYS) facing no longer matters
    expect(canSeePlayer({ copX: 0, copZ: -5, copYaw: Math.PI, playerX: 0, playerZ: 0, stars: 2 })).toBe(true);
    // omitted / non-finite copYaw keeps the 4.10 behaviour (no cone check)
    expect(canSeePlayer(base)).toBe(true);
    expect(canSeePlayer({ ...base, copYaw: NaN })).toBe(true);
    expect(canSeePlayer({ ...base, copYaw: null })).toBe(true);
    // cone does not bypass hidden / disguised
    expect(canSeePlayer({ ...base, copYaw: 0, hidden: true })).toBe(false);
    expect(canSeePlayer({ ...base, copYaw: 0, disguised: true })).toBe(false);
    // cone is evaluated before sight range / LOS: facing away beyond range is still false
    expect(canSeePlayer({ copX: 0, copZ: -60, copYaw: Math.PI, playerX: 0, playerZ: 0, stars: 5 })).toBe(false);
  });

  it('4.11 searchWanderPoint: rotating waypoints around the last-seen spot', () => {
    const last = { x: 10, z: -5 };
    const p0 = searchWanderPoint(last, { index: 0, elapsed: 0, radius: 10, count: 4 });
    expect(p0.x).toBeCloseTo(20, 6);
    expect(p0.z).toBeCloseTo(-5, 6);
    // 4 cars spread evenly around the circle; all stay on the radius
    const pts = [];
    for (let i = 0; i < 4; i++) {
      const p = searchWanderPoint(last, { index: i, elapsed: 0, radius: 10, count: 4 });
      pts.push(p);
      expect(Math.hypot(p.x - last.x, p.z - last.z)).toBeCloseTo(10, 6);
    }
    expect(pts[1].x).toBeCloseTo(10, 5);
    expect(pts[1].z).toBeCloseTo(5, 5);
    expect(pts[2].x).toBeCloseTo(0, 5);
    expect(pts[2].z).toBeCloseTo(-5, 5);
    expect(pts[3].x).toBeCloseTo(10, 5);
    expect(pts[3].z).toBeCloseTo(-15, 5);
    // distinct cars get distinct points; rotation advances with elapsed
    expect(Math.hypot(pts[0].x - pts[1].x, pts[0].z - pts[1].z)).toBeGreaterThan(10);
    const a = searchWanderPoint(last, { index: 0, elapsed: 1, radius: 8, count: 4 });
    const b = searchWanderPoint(last, { index: 0, elapsed: 2, radius: 8, count: 4 });
    expect(a.x).not.toBeCloseTo(b.x, 3);
    expect(Math.hypot(b.x - last.x, b.z - last.z)).toBeCloseTo(8, 6);
    // radius clamped to 4..24; missing radius defaults to 12
    expect(Math.hypot(searchWanderPoint(last, { radius: 0.5 }).x - last.x, searchWanderPoint(last, { radius: 0.5 }).z - last.z)).toBeCloseTo(4, 6);
    expect(Math.hypot(searchWanderPoint(last, { radius: 999 }).x - last.x, searchWanderPoint(last, { radius: 999 }).z - last.z)).toBeCloseTo(24, 6);
    expect(Math.hypot(searchWanderPoint(last, { elapsed: 0 }).x - last.x, searchWanderPoint(last, { elapsed: 0 }).z - last.z)).toBeCloseTo(12, 6);
    // malformed inputs stay finite / safe
    expect(searchWanderPoint(null)).toEqual({ x: 0, z: 0 });
    expect(searchWanderPoint(undefined)).toEqual({ x: 0, z: 0 });
    expect(searchWanderPoint({ x: NaN, z: 0 })).toEqual({ x: 0, z: 0 });
    const safe = searchWanderPoint(last, { index: NaN, elapsed: Infinity, radius: NaN, count: 0 });
    expect(Number.isFinite(safe.x)).toBe(true);
    expect(Number.isFinite(safe.z)).toBe(true);
    expect(Math.hypot(safe.x - last.x, safe.z - last.z)).toBeCloseTo(12, 6);
  });

  it('4.13 searchScatterPoint: spreads cruisers over inner / middle / outer rings inside the search circle', () => {
    const last = { x: 10, z: -5 };
    const pt = (index, extra = {}) => searchScatterPoint(last, { index, elapsed: 0, searchRadius: 28, ...extra });
    // 2★ search radius 28 → index 0: 0.35R = 9.8 (matches the existing city411 searchOffset assertion)
    const p0 = pt(0);
    expect(p0.x).toBeCloseTo(19.8, 6);
    expect(p0.z).toBeCloseTo(-5, 6);
    expect(Math.hypot(p0.x - last.x, p0.z - last.z)).toBeCloseTo(9.8, 6);
    // index 1: 0.50R = 14, rotated 90°; index 2: 0.65R = 18.2, rotated 180°
    const p1 = pt(1);
    expect(p1.x).toBeCloseTo(10, 6);
    expect(p1.z).toBeCloseTo(9, 6);
    expect(Math.hypot(p1.x - last.x, p1.z - last.z)).toBeCloseTo(14, 6);
    const p2 = pt(2);
    expect(p2.x).toBeCloseTo(-8.2, 6);
    expect(p2.z).toBeCloseTo(-5, 6);
    expect(Math.hypot(p2.x - last.x, p2.z - last.z)).toBeCloseTo(18.2, 6);
    // index 3 wraps to the inner ring at 270°, index 4 to the middle ring at 0°
    const p3 = pt(3);
    expect(p3.x).toBeCloseTo(10, 6);
    expect(p3.z).toBeCloseTo(-14.8, 6);
    const p4 = pt(4);
    expect(p4.x).toBeCloseTo(24, 6);
    expect(p4.z).toBeCloseTo(-5, 6);
    // three rings are distinct and all inside the search circle
    const radii = [p0, p1, p2].map((p) => Math.hypot(p.x - last.x, p.z - last.z));
    expect(radii[0]).toBeLessThan(radii[1]);
    expect(radii[1]).toBeLessThan(radii[2]);
    for (const r of radii) expect(r).toBeLessThan(28);
    // rotation with elapsed keeps the ring radius
    const a = searchScatterPoint(last, { index: 1, elapsed: 1, searchRadius: 28 });
    const b = searchScatterPoint(last, { index: 1, elapsed: 2, searchRadius: 28 });
    expect(a.x).not.toBeCloseTo(b.x, 3);
    expect(Math.hypot(a.x - last.x, a.z - last.z)).toBeCloseTo(14, 6);
    expect(Math.hypot(b.x - last.x, b.z - last.z)).toBeCloseTo(14, 6);
    // radius clamps: searchRadius 12..48, ring radius 6..30
    expect(Math.hypot(pt(0, { searchRadius: 1 }).x - last.x, pt(0, { searchRadius: 1 }).z - last.z)).toBeCloseTo(6, 6);
    expect(Math.hypot(pt(2, { searchRadius: 100 }).x - last.x, pt(2, { searchRadius: 100 }).z - last.z)).toBeCloseTo(30, 6);
    expect(Math.hypot(pt(0, { searchRadius: 48 }).x - last.x, pt(0, { searchRadius: 48 }).z - last.z)).toBeCloseTo(16.8, 6);
    // default radius (22) and safe fallbacks
    expect(Math.hypot(searchScatterPoint(last, { index: 0, elapsed: 0 }).x - last.x, searchScatterPoint(last, { index: 0, elapsed: 0 }).z - last.z)).toBeCloseTo(22 * 0.35, 6);
    expect(searchScatterPoint(null)).toEqual({ x: 0, z: 0 });
    expect(searchScatterPoint({ x: NaN, z: 0 })).toEqual({ x: 0, z: 0 });
    const safe = searchScatterPoint(last, { index: NaN, elapsed: Infinity, searchRadius: NaN });
    expect(Number.isFinite(safe.x)).toBe(true);
    expect(Number.isFinite(safe.z)).toBe(true);
    expect(Math.hypot(safe.x - last.x, safe.z - last.z)).toBeCloseTo(22 * 0.35, 6);
  });

  it('4.13 countWitnesses: counts nearby pedestrians across field shapes, radius and cap', () => {
    const peds = [
      { wx: 10, wz: 0 },          // 0 m (boundary of own position) → counted
      { wx: 23, wz: 0 },          // exactly 13 m (<= radius 14) → counted
      { wx: 24.1, wz: 0 },        // 14.1 m → outside
      { x: 5, z: 0 },             // x/z fallback → counted
      { pos: { x: 0, z: 6 } },    // pos fallback → counted (dist ≈ 11.66)
      { wx: NaN, wz: 0, x: 0, z: 0 }, // NaN wx/wz falls back to x/z → counted
      { wx: 'bad', wz: 'bad' },   // invalid → skipped
      null, 42, 'x', {},           // junk → skipped
      { wx: 1, wz: 1, hidden: true },
      { wx: 1, wz: 1, inside: true },
    ];
    expect(countWitnesses(10, 0, peds)).toBe(5); // (10,0), (23,0), (5,0), (0,6), (0,0 fallback)
    expect(countWitnesses(10, 0, peds, { radius: 3 })).toBe(1); // only { wx: 10, wz: 0 }
    expect(countWitnesses(10, 0, peds, { max: 2 })).toBe(2);
    expect(countWitnesses(10, 0, peds, { max: 0 })).toBe(0);
    expect(countWitnesses(10, 0, null)).toBe(0);
    expect(countWitnesses(10, 0, { length: 3 })).toBe(0);
    expect(countWitnesses(NaN, 0, peds)).toBe(0);
    expect(countWitnesses(10, 0, peds, { radius: -5 })).toBe(5); // invalid radius falls back to 14
    // empty list
    expect(countWitnesses(0, 0, [])).toBe(0);
  });

  it('4.15 witnessTier / WITNESS_TIERS: close ≤ 7 m (weight 1), far ≤ 14 m (weight 0.5), beyond → null', () => {
    expect(WITNESS_TIERS).toEqual({
      CLOSE: 'close', FAR: 'far',
      CLOSE_RADIUS: 7, FAR_RADIUS: 14,
      CLOSE_WEIGHT: 1, FAR_WEIGHT: 0.5,
    });
    expect(Object.isFrozen(WITNESS_TIERS)).toBe(true);
    expect(witnessTier(0)).toBe('close');
    expect(witnessTier(3.5)).toBe('close');
    expect(witnessTier(7)).toBe('close');
    expect(witnessTier(7.0001)).toBe('far');
    expect(witnessTier(10)).toBe('far');
    expect(witnessTier(14)).toBe('far');
    expect(witnessTier(14.0001)).toBe(null);
    expect(witnessTier(100)).toBe(null);
    // invalid distances
    expect(witnessTier(-1)).toBe(null);
    expect(witnessTier(NaN)).toBe(null);
    expect(witnessTier(Infinity)).toBe(null);
    expect(witnessTier(undefined)).toBe(null);
    expect(witnessTier(null)).toBe(null);
    expect(witnessTier('5')).toBe(null);
    // custom thresholds (object opts, numeric override)
    expect(witnessTier(5, { closeRadius: 4 })).toBe('far');
    expect(witnessTier(4, { closeRadius: 4 })).toBe('close');
    expect(witnessTier(8, { radius: 7 })).toBe(null);
    expect(witnessTier(5, 4)).toBe('far');
    expect(witnessTier(5, 4, 10)).toBe('far');
    expect(witnessTier(9, 4, 10)).toBe('far');
    expect(witnessTier(11, 4, 10)).toBe(null);
  });

  it('4.15 countWitnessesWeighted: close/far split, weights, compat fields, hidden/inside skipping and caps', () => {
    const peds = [
      { wx: 10, wz: 0 },              // 0 m → close
      { wx: 23, wz: 0 },              // 13 m → far
      { wx: 24.1, wz: 0 },            // 14.1 m → outside
      { x: 5, z: 0 },                 // 5 m → close (x/z fallback)
      { pos: { x: 0, z: 6 } },        // √136 ≈ 11.66 m → far (pos fallback)
      { wx: NaN, wz: 0, x: 0, z: 0 }, // NaN wx/wz → x/z fallback, 10 m → far
      { wx: 10, wz: 0, hidden: true },// hidden → skipped
      { wx: 10, wz: 0, inside: true },// inside → skipped
      { wx: 'bad', wz: 'bad' },       // invalid → skipped
      null, 42, 'x', {},              // junk → skipped
    ];
    expect(countWitnessesWeighted(10, 0, peds)).toEqual({ total: 5, close: 2, far: 3, weight: 3.5 });
    // countWitnesses stays identical to weighted.total across options
    for (const opts of [undefined, { radius: 3 }, { max: 2 }, { max: 0 }, { radius: -5 }, { radius: 13 }]) {
      expect(countWitnesses(10, 0, peds, opts)).toBe(countWitnessesWeighted(10, 0, peds, opts).total);
    }
    // radius 3 → only the 0 m witness (close)
    expect(countWitnessesWeighted(10, 0, peds, { radius: 3 })).toEqual({ total: 1, close: 1, far: 0, weight: 1 });
    // max caps the scan in list order: first two valid are (10,0) close + (23,0) far
    expect(countWitnessesWeighted(10, 0, peds, { max: 2 })).toEqual({ total: 2, close: 1, far: 1, weight: 1.5 });
    expect(countWitnessesWeighted(10, 0, peds, { max: 0 })).toEqual({ total: 0, close: 0, far: 0, weight: 0 });
    // closeRadius override: 13 m includes the 13 m witness as close
    expect(countWitnessesWeighted(10, 0, peds, { closeRadius: 13 })).toEqual({ total: 5, close: 5, far: 0, weight: 5 });
    // closeRadius 0 → only the exact 0 m witness is close
    expect(countWitnessesWeighted(10, 0, peds, { closeRadius: 0 })).toEqual({ total: 5, close: 1, far: 4, weight: 3 });
    // radius negative falls back to 14; previous test's boundary stays
    expect(countWitnessesWeighted(10, 0, peds, { radius: -5 })).toEqual({ total: 5, close: 2, far: 3, weight: 3.5 });
    // malformed inputs return the zero shape
    const zero = { total: 0, close: 0, far: 0, weight: 0 };
    expect(countWitnessesWeighted(NaN, 0, peds)).toEqual(zero);
    expect(countWitnessesWeighted(10, 0, null)).toEqual(zero);
    expect(countWitnessesWeighted(10, 0, { length: 3 })).toEqual(zero);
    expect(countWitnessesWeighted(0, 0, [])).toEqual(zero);
    expect(countWitnessesWeighted(10, 0, peds, null)).toEqual({ total: 5, close: 2, far: 3, weight: 3.5 });
  });

  it('4.15 pedestrianPos: resolves wx/wz → x/z → pos, skips hidden/inside/invalid entries', () => {
    expect(pedestrianPos({ wx: 1, wz: 2 })).toEqual({ x: 1, z: 2 });
    expect(pedestrianPos({ x: 3, z: 4 })).toEqual({ x: 3, z: 4 });
    expect(pedestrianPos({ pos: { x: 5, z: 6 } })).toEqual({ x: 5, z: 6 });
    expect(pedestrianPos({ wx: NaN, wz: NaN, x: 7, z: 8 })).toEqual({ x: 7, z: 8 });
    expect(pedestrianPos({ wx: 1, wz: 2, hidden: true })).toBe(null);
    expect(pedestrianPos({ wx: 1, wz: 2, inside: true })).toBe(null);
    expect(pedestrianPos({ wx: 'a', wz: 2 })).toBe(null);
    expect(pedestrianPos(null)).toBe(null);
    expect(pedestrianPos(42)).toBe(null);
    expect(pedestrianPos({})).toBe(null);
  });
});
