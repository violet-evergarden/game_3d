import { describe, it, expect } from 'vitest';
import {
  PROJECTILE,
  slingshotShot,
  stepShot,
  segmentHitsCircle,
  shotHits,
  trimShots,
} from '../../src/game/Projectiles.js';
import { WEAPONS } from '../../src/game/Weapons.js';

const SQRT1_2 = Math.SQRT1_2;

/** Build a minimal well-formed shot for stepShot/hit tests. */
function makeShot(overrides = {}) {
  return {
    kind: 'stone',
    x: 0,
    z: 0,
    y: 1.05,
    px: 0,
    pz: 0,
    py: 1.05,
    baseY: 1.05,
    vx: 0,
    vz: 26,
    speed: 26,
    traveled: 0,
    maxRange: 20,
    damage: 2,
    knock: 2.5,
    stun: 0.35,
    active: true,
    ...overrides,
  };
}

describe('PROJECTILE constants', () => {
  it('exposes the frozen 4.8 contract values', () => {
    expect(Object.isFrozen(PROJECTILE)).toBe(true);
    expect(PROJECTILE).toEqual({
      MAX_ACTIVE: 8,
      DEFAULT_SPEED: 26,
      DEFAULT_RANGE: 20,
      DEFAULT_DAMAGE: 2,
      DEFAULT_KNOCK: 2.5,
      DEFAULT_STUN: 0.35,
      HIT_RADIUS_THUG: 1.0,
      HIT_RADIUS_PED: 0.9,
      HIT_RADIUS_CAR: 1.2,
      MAX_STEP_DT: 0.05,
      ARC_HEIGHT: 0.25,
    });
  });
});

describe('slingshotShot', () => {
  it('builds a fresh stone shot with defaults and yaw=0 (+Z forward)', () => {
    const shot = slingshotShot();
    expect(shot).toEqual({
      kind: 'stone',
      x: 0,
      z: 0,
      y: 1.05,
      px: 0,
      pz: 0,
      py: 1.05,
      baseY: 1.05,
      vx: 0,
      vz: 26,
      speed: 26,
      traveled: 0,
      maxRange: 20,
      damage: 2,
      knock: 2.5,
      stun: 0.35,
      active: true,
    });
    const a = slingshotShot();
    const b = slingshotShot();
    expect(a).not.toBe(b);
  });

  it('points velocity along (sin(yaw), cos(yaw)) for yaw = 0 / π/2 / π / π/4', () => {
    const px2 = slingshotShot({ yaw: Math.PI / 2 });
    expect(px2.vx).toBeCloseTo(26, 10);
    expect(px2.vz).toBeCloseTo(0, 10);

    const nx = slingshotShot({ yaw: -Math.PI / 2 });
    expect(nx.vx).toBeCloseTo(-26, 10);
    expect(nx.vz).toBeCloseTo(0, 10);

    const nz = slingshotShot({ yaw: Math.PI });
    expect(nz.vx).toBeCloseTo(0, 10);
    expect(nz.vz).toBeCloseTo(-26, 10);

    const diag = slingshotShot({ yaw: Math.PI / 4 });
    expect(diag.vx).toBeCloseTo(26 * SQRT1_2, 10);
    expect(diag.vz).toBeCloseTo(26 * SQRT1_2, 10);
  });

  it('copies spawn x/z and derives launch height from groundY', () => {
    const shot = slingshotShot({ x: 7.5, z: -3.25, groundY: 4 });
    expect(shot.x).toBe(7.5);
    expect(shot.z).toBe(-3.25);
    expect(shot.px).toBe(7.5);
    expect(shot.pz).toBe(-3.25);
    expect(shot.baseY).toBe(4 + 1.05);
    expect(shot.y).toBe(shot.baseY);
    expect(shot.py).toBe(shot.baseY);

    // Invalid / missing numbers fall back safely.
    const junk = slingshotShot({ x: NaN, z: 'x', groundY: Infinity, yaw: 'north' });
    expect(junk.x).toBe(0);
    expect(junk.z).toBe(0);
    expect(junk.baseY).toBe(1.05);
    expect(junk.vx).toBe(0);
    expect(junk.vz).toBe(26);
    expect(junk.y).toBe(1.05);
  });

  it('reads range / damage / knock / stun / projectileSpeed from a weapon def', () => {
    const shot = slingshotShot({
      x: 1,
      z: 2,
      yaw: 0,
      def: { range: 12, damage: 5, knock: 1.2, stun: 0.8, projectileSpeed: 18 },
    });
    expect(shot.maxRange).toBe(12);
    expect(shot.damage).toBe(5);
    expect(shot.knock).toBe(1.2);
    expect(shot.stun).toBe(0.8);
    expect(shot.speed).toBe(18);
    expect(shot.vx).toBe(0);
    expect(shot.vz).toBeCloseTo(18, 10);

    // The real slingshot weapon def plugs straight in.
    const real = slingshotShot({ def: WEAPONS.slingshot });
    expect(real.maxRange).toBe(20);
    expect(real.speed).toBe(26);
    expect(real.damage).toBe(2);
    expect(real.knock).toBe(2.5);
    expect(real.stun).toBe(0.35);
  });

  it('allows explicit zero stun and rejects invalid def fields', () => {
    const zeroStun = slingshotShot({ def: { range: 10, damage: 3, knock: 0, stun: 0, projectileSpeed: 20 } });
    expect(zeroStun.stun).toBe(0);
    expect(zeroStun.knock).toBe(0);

    const bad = slingshotShot({
      def: { range: 0, damage: -2, knock: NaN, stun: -1, projectileSpeed: -5 },
    });
    expect(bad.maxRange).toBe(PROJECTILE.DEFAULT_RANGE);
    expect(bad.damage).toBe(PROJECTILE.DEFAULT_DAMAGE);
    expect(bad.knock).toBe(PROJECTILE.DEFAULT_KNOCK);
    expect(bad.stun).toBe(PROJECTILE.DEFAULT_STUN);
    expect(bad.speed).toBe(PROJECTILE.DEFAULT_SPEED);

    for (const badDef of [null, undefined, 'slingshot', 42, [], { range: Infinity, damage: '2' }]) {
      const s = slingshotShot({ def: badDef });
      expect(s.maxRange).toBe(20);
      expect(s.damage).toBe(2);
      expect(s.knock).toBe(2.5);
      expect(s.stun).toBe(0.35);
      expect(s.speed).toBe(26);
    }
  });
});

describe('stepShot', () => {
  it('moves along velocity, records previous position and accumulates traveled', () => {
    const shot = slingshotShot({ x: 0, z: 0, yaw: 0 });
    const res = stepShot(shot, 0.05); // 26 * 0.05 = 1.3 m
    expect(res).toEqual({ hitRange: false });
    expect(shot.x).toBeCloseTo(0, 10);
    expect(shot.z).toBeCloseTo(1.3, 10);
    expect(shot.px).toBe(0);
    expect(shot.pz).toBe(0);
    expect(shot.traveled).toBeCloseTo(1.3, 10);
    expect(shot.active).toBe(true);

    const res2 = stepShot(shot, 0.02); // + 0.52 m
    expect(res2).toEqual({ hitRange: false });
    expect(shot.px).toBe(0);
    expect(shot.pz).toBeCloseTo(1.3, 10);
    expect(shot.x).toBeCloseTo(0, 10);
    expect(shot.z).toBeCloseTo(1.82, 10);
    expect(shot.traveled).toBeCloseTo(1.82, 10);
  });

  it('clamps dt to [0, MAX_STEP_DT] and treats invalid dt as 0', () => {
    const big = slingshotShot({ yaw: 0, def: { range: 100 } });
    stepShot(big, 10); // clamped to 0.05
    expect(big.traveled).toBeCloseTo(1.3, 10);
    expect(big.z).toBeCloseTo(1.3, 10);

    const neg = slingshotShot({ yaw: 0 });
    const resNeg = stepShot(neg, -0.5); // clamped to 0
    expect(resNeg).toEqual({ hitRange: false });
    expect(neg.traveled).toBe(0);
    expect(neg.x).toBe(0);
    expect(neg.z).toBe(0);

    for (const badDt of [NaN, undefined, null, '0.05', Infinity, -Infinity, {}]) {
      const s = slingshotShot({ yaw: 0 });
      const r = stepShot(s, badDt);
      expect(r).toEqual({ hitRange: false });
      expect(s.traveled).toBe(0);
      expect(s.x).toBe(0);
      expect(s.z).toBe(0);
      expect(s.px).toBe(0);
      expect(s.pz).toBe(0);
    }
  });

  it('follows a subtle arc peaking at ARC_HEIGHT mid-flight and staying in [baseY, baseY+ARC_HEIGHT]', () => {
    const shot = slingshotShot({ groundY: 2, def: { range: 10, projectileSpeed: 10 } });
    expect(shot.baseY).toBeCloseTo(3.05, 10);
    expect(shot.y).toBeCloseTo(3.05, 10);
    const baseY = shot.baseY;

    let prevY = shot.y;
    for (let i = 1; i <= 10; i++) {
      stepShot(shot, 0.05); // 0.5 m per step → traveled 5 after 10 steps
      expect(shot.py).toBeCloseTo(prevY, 10);
      expect(shot.y).toBeGreaterThanOrEqual(baseY - 1e-12);
      expect(shot.y).toBeLessThanOrEqual(baseY + PROJECTILE.ARC_HEIGHT + 1e-12);
      prevY = shot.y;
    }
    // Halfway through the range: traveled 5 / 10 → sin(π/2) = 1 → peak.
    expect(shot.traveled).toBeCloseTo(5, 10);
    expect(shot.y).toBeCloseTo(baseY + PROJECTILE.ARC_HEIGHT, 10);
    expect(shot.active).toBe(true);

    // Finish the remaining half of the flight: arc returns to baseY at max range.
    let lastRes;
    for (let i = 0; i < 10; i++) lastRes = stepShot(shot, 0.05);
    expect(shot.traveled).toBeCloseTo(10, 10);
    expect(shot.y).toBeCloseTo(baseY, 10);
    expect(lastRes).toEqual({ hitRange: true });
    expect(shot.active).toBe(false);
  });

  it('deactivates the shot and reports hitRange once traveled >= maxRange', () => {
    const shot = slingshotShot({ yaw: 0, def: { range: 5 } });
    // 26 * 0.05 = 1.3 per step → 4 steps = 5.2 >= 5.
    expect(stepShot(shot, 0.05)).toEqual({ hitRange: false });
    expect(stepShot(shot, 0.05)).toEqual({ hitRange: false });
    expect(stepShot(shot, 0.05)).toEqual({ hitRange: false });
    expect(shot.active).toBe(true);
    expect(shot.traveled).toBeCloseTo(3.9, 10);
    const res = stepShot(shot, 0.05);
    expect(res).toEqual({ hitRange: true });
    expect(shot.active).toBe(false);
    expect(shot.traveled).toBeCloseTo(5.2, 10);

    // Default range (20 m): 15 steps = 19.5 < 20, 16th step crosses.
    const d = slingshotShot({ yaw: 0 });
    let crossed = -1;
    for (let i = 1; i <= 20; i++) {
      const r = stepShot(d, 0.05);
      if (r.hitRange) {
        crossed = i;
        break;
      }
      expect(d.active).toBe(true);
    }
    expect(crossed).toBe(16);
    expect(d.active).toBe(false);
    expect(d.traveled).toBeCloseTo(20.8, 10);
  });

  it('handles missing speed / maxRange / traveled and invalid baseY safely', () => {
    // No speed field: falls back to |velocity| = hypot(3, 4) = 5.
    const noSpeed = makeShot({ speed: undefined, vx: 3, vz: 4, maxRange: 20 });
    stepShot(noSpeed, 0.05);
    expect(noSpeed.traveled).toBeCloseTo(0.25, 10);
    expect(noSpeed.x).toBeCloseTo(0.15, 10);
    expect(noSpeed.z).toBeCloseTo(0.2, 10);
    expect(Number.isFinite(noSpeed.y)).toBe(true);

    // Missing maxRange falls back to default 20.
    const noRange = makeShot({ maxRange: undefined, speed: 26, vx: 0, vz: 26 });
    for (let i = 0; i < 15; i++) expect(stepShot(noRange, 0.05)).toEqual({ hitRange: false });
    expect(stepShot(noRange, 0.05)).toEqual({ hitRange: true });

    // Invalid baseY falls back to the current y (no NaN).
    const noBase = makeShot({ baseY: undefined, y: 2.5, speed: 0, vx: 0, vz: 0 });
    stepShot(noBase, 0.05);
    expect(noBase.y).toBe(2.5);
    expect(noBase.py).toBe(2.5);

    const nanBase = makeShot({ baseY: NaN, y: 4, speed: 0, vx: 0, vz: 0 });
    stepShot(nanBase, 0.05);
    expect(nanBase.y).toBe(4);

    const allBad = makeShot({ baseY: 'x', y: null, speed: 0, vx: 0, vz: 0 });
    stepShot(allBad, 0.05);
    expect(allBad.y).toBe(0);
  });

  it('returns { hitRange: true } for malformed shots without throwing or mutating', () => {
    for (const bad of [
      null,
      undefined,
      0,
      'shot',
      true,
      [],
      {},
      { x: 0, z: 0 },
      { x: 0, z: 0, vx: 1 },
      { x: 0, z: 0, vx: 1, vz: null },
      { x: NaN, z: 0, vx: 1, vz: 2 },
      { x: 0, z: Infinity, vx: 1, vz: 2 },
      { x: 0, z: 0, vx: NaN, vz: 2 },
      { x: 0, z: 0, vx: 1, vz: 'fast' },
    ]) {
      expect(stepShot(bad, 0.05)).toEqual({ hitRange: true });
    }
    const badObj = { x: 0 };
    stepShot(badObj, 0.05);
    expect(badObj).toEqual({ x: 0 });
  });
});

describe('segmentHitsCircle', () => {
  it('detects a circle in front of the segment (head-on and near misses)', () => {
    expect(segmentHitsCircle(-2, 0, 2, 0, 0, 0, 1)).toBe(true);
    expect(segmentHitsCircle(-2, 0, 2, 0, 0, 0, 0.5)).toBe(true);
    expect(segmentHitsCircle(-2, 0, 2, 0, 0, 0.99, 1)).toBe(true);
    // Exactly at radius r counts as a hit (<=).
    expect(segmentHitsCircle(-2, 1, 2, 1, 0, 0, 1)).toBe(true);
    expect(segmentHitsCircle(-2, 1.001, 2, 1.001, 0, 0, 1)).toBe(false);
    expect(segmentHitsCircle(0, 2, 10, 2, 5, 0, 1)).toBe(false);
  });

  it('tests endpoints when the closest point lies beyond the segment', () => {
    // Circle at the start endpoint.
    expect(segmentHitsCircle(0, 0, 5, 0, 0, 0, 1)).toBe(true);
    expect(segmentHitsCircle(0, 0, 5, 0, -1, 0, 1)).toBe(true);
    expect(segmentHitsCircle(0, 0, 5, 0, -1.01, 0, 1)).toBe(false);
    // Circle at the end endpoint.
    expect(segmentHitsCircle(0, 0, 5, 0, 5, 0, 1)).toBe(true);
    expect(segmentHitsCircle(0, 0, 5, 0, 6, 0, 1)).toBe(true);
    expect(segmentHitsCircle(0, 0, 5, 0, 6.01, 0, 1)).toBe(false);
    // Nearest point clamps to (1, 0), not the infinite line through y=0.
    expect(segmentHitsCircle(0, 0, 1, 0, 1.8, 0.5, 1)).toBe(true);
    expect(segmentHitsCircle(0, 0, 1, 0, 2, 0.5, 1)).toBe(false);
  });

  it('handles zero-length segments as point tests', () => {
    expect(segmentHitsCircle(3, 3, 3, 3, 3, 3, 0.5)).toBe(true);
    expect(segmentHitsCircle(3, 3, 3, 3, 3.4, 3, 0.5)).toBe(true);
    expect(segmentHitsCircle(3, 3, 3, 3, 4, 3, 0.5)).toBe(false);
    expect(segmentHitsCircle(3, 3, 3, 3, 4, 3, 1)).toBe(true);
    expect(segmentHitsCircle(3, 3, 3, 3, 4.01, 3, 1)).toBe(false);
  });

  it('supports radius 0 and rejects invalid numbers / negative radius', () => {
    expect(segmentHitsCircle(0, 0, 2, 0, 1, 0, 0)).toBe(true);
    expect(segmentHitsCircle(0, 0, 2, 0, 1, 0.001, 0)).toBe(false);
    const bad = [NaN, Infinity, -Infinity, undefined, null, '1', {}];
    for (const v of bad) {
      expect(segmentHitsCircle(v, 0, 2, 0, 1, 0, 1)).toBe(false);
      expect(segmentHitsCircle(0, v, 2, 0, 1, 0, 1)).toBe(false);
      expect(segmentHitsCircle(0, 0, v, 0, 1, 0, 1)).toBe(false);
      expect(segmentHitsCircle(0, 0, 2, v, 1, 0, 1)).toBe(false);
      expect(segmentHitsCircle(0, 0, 2, 0, v, 0, 1)).toBe(false);
      expect(segmentHitsCircle(0, 0, 2, 0, 1, v, 1)).toBe(false);
      expect(segmentHitsCircle(0, 0, 2, 0, 1, 0, v)).toBe(false);
    }
    expect(segmentHitsCircle(0, 0, 2, 0, 1, 0, -0.001)).toBe(false);
    expect(segmentHitsCircle(0, 0, 2, 0, 1, 0, -5)).toBe(false);
  });
});

describe('shotHits', () => {
  it('sweeps the whole px→x segment so fast shots cannot tunnel through targets', () => {
    const fast = makeShot({ px: 0, pz: 0, x: 10, z: 0 });
    // Target sits in the middle, far from both endpoints.
    expect(shotHits(fast, { x: 5, z: 0 })).toBe(true);
    expect(shotHits(fast, { x: 5, z: 0.9 })).toBe(true);
    expect(shotHits(fast, { x: 5, z: 1.1 })).toBe(false);
    // Works in any direction.
    const diag = makeShot({ px: 0, pz: 0, x: 10, z: 10 });
    expect(shotHits(diag, { x: 5, z: 5 })).toBe(true);
    expect(shotHits(diag, { x: 5, z: 8 })).toBe(false);
  });

  it('detects a real stepped shot passing near a target', () => {
    const shot = slingshotShot({ x: 0, z: 0, yaw: Math.PI / 2 });
    const target = { x: 10, z: 0.4 };
    let hit = false;
    for (let i = 0; i < 20 && !hit; i++) {
      stepShot(shot, 0.05);
      if (shotHits(shot, target, 0.4)) hit = true;
    }
    expect(hit).toBe(true);
    expect(shot.x).toBeGreaterThan(10);

    // A target well off the line is never hit during the same flight.
    const miss = slingshotShot({ x: 0, z: 0, yaw: Math.PI / 2 });
    let missed = true;
    for (let i = 0; i < 16; i++) {
      stepShot(miss, 0.05);
      if (shotHits(miss, { x: 10, z: 5 }, PROJECTILE.HIT_RADIUS_THUG)) missed = false;
    }
    expect(missed).toBe(true);
  });

  it('defaults to radius 1.0 and respects explicit radii (thug / ped / car)', () => {
    const shot = makeShot({ px: 0, pz: 0, x: 10, z: 0 });
    expect(shotHits(shot, { x: 5, z: 0.95 })).toBe(true);
    expect(shotHits(shot, { x: 5, z: 1.05 })).toBe(false);
    // Pedestrians have a tighter hit radius (0.9), thugs 1.0, cars 1.2.
    expect(shotHits(shot, { x: 5, z: 0.95 }, PROJECTILE.HIT_RADIUS_PED)).toBe(false);
    expect(shotHits(shot, { x: 5, z: 0.85 }, PROJECTILE.HIT_RADIUS_PED)).toBe(true);
    expect(shotHits(shot, { x: 5, z: 0.95 }, PROJECTILE.HIT_RADIUS_THUG)).toBe(true);
    expect(shotHits(shot, { x: 5, z: 1.15 }, PROJECTILE.HIT_RADIUS_THUG)).toBe(false);
    expect(shotHits(shot, { x: 5, z: 1.15 }, PROJECTILE.HIT_RADIUS_CAR)).toBe(true);
    expect(shotHits(shot, { x: 5, z: 1.25 }, PROJECTILE.HIT_RADIUS_CAR)).toBe(false);
    // Invalid explicit radius never hits.
    expect(shotHits(shot, { x: 5, z: 0 }, NaN)).toBe(false);
    expect(shotHits(shot, { x: 5, z: 0 }, -1)).toBe(false);
  });

  it('falls back to target.wx / wz for pedestrians when x / z are not finite', () => {
    const shot = makeShot({ px: 0, pz: 0, x: 10, z: 0 });
    expect(shotHits(shot, { wx: 5, wz: 0 })).toBe(true);
    expect(shotHits(shot, { wx: 5, wz: 0.5 })).toBe(true);
    expect(shotHits(shot, { wx: 5, wz: 2 })).toBe(false);
    expect(shotHits(shot, { x: undefined, z: undefined, wx: 5, wz: 0 })).toBe(true);
    expect(shotHits(shot, { x: null, z: null, wx: 5, wz: 0.9 })).toBe(true);
    // Per-axis fallback: finite x wins, non-finite z falls back to wz.
    expect(shotHits(shot, { x: 5, z: NaN, wx: 0, wz: 0.5 })).toBe(true);
    expect(shotHits(shot, { x: 5, z: undefined, wx: 999, wz: 0 })).toBe(true);
    // Finite target.x is NOT overridden by wx.
    expect(shotHits(shot, { x: 99, z: 0, wx: 5, wz: 0 })).toBe(false);
    // Non-finite target.wx when x is missing also loses safely.
    expect(shotHits(shot, { x: NaN, z: 0, wx: '5', wz: 0 })).toBe(false);
  });

  it('returns false for malformed shots, targets or non-finite coordinates', () => {
    const shot = makeShot({ px: 0, pz: 0, x: 10, z: 0 });
    for (const badTarget of [
      null,
      undefined,
      'target',
      42,
      {},
      { x: 5 },
      { z: 0 },
      { x: NaN, z: 0 },
      { x: Infinity, z: 0 },
      { x: 5, z: NaN },
      { wx: 5, wz: NaN },
      { x: 5, wx: 5, wz: undefined },
      { wx: '5', wz: 0 },
    ]) {
      expect(shotHits(shot, badTarget)).toBe(false);
    }
    for (const badShot of [
      null,
      undefined,
      'shot',
      {},
      { x: 0, z: 0 },
      { px: 0, pz: 0, x: NaN, z: 0 },
      { px: 0, pz: 0, x: 1, z: Infinity },
      { px: NaN, pz: 0, x: 1, z: 0 },
      { px: 0, pz: undefined, x: 1, z: 0 },
    ]) {
      expect(shotHits(badShot, { x: 0, z: 0 })).toBe(false);
    }
  });

  it('treats a zero-length segment (unstepped shot) as a point test at x,z', () => {
    const fresh = makeShot({ px: 2, pz: 3, x: 2, z: 3 });
    expect(shotHits(fresh, { x: 2, z: 3 })).toBe(true);
    expect(shotHits(fresh, { x: 2, z: 3.99 })).toBe(true);
    expect(shotHits(fresh, { x: 2, z: 4.01 })).toBe(false);
    expect(shotHits(fresh, { x: 5, z: 3 })).toBe(false);
    // A freshly created shot from slingshotShot has px=x, pz=z.
    const created = slingshotShot({ x: 4, z: -2 });
    expect(created.px).toBe(4);
    expect(created.pz).toBe(-2);
    expect(shotHits(created, { x: 4, z: -1.5 })).toBe(true);
  });
});

describe('trimShots', () => {
  it('deactivates the oldest shots beyond MAX_ACTIVE and returns the same list', () => {
    const list = Array.from({ length: 10 }, (_, i) => makeShot({ id: i }));
    const out = trimShots(list);
    expect(out).toBe(list);
    expect(list).toHaveLength(10);
    expect(list.map((s) => s.active)).toEqual([
      false, false, true, true, true, true, true, true, true, true,
    ]);
    // Exactly MAX_ACTIVE shots are left active, newest ones.
    expect(list.filter((s) => s.active).map((s) => s.id)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('leaves lists at or under the limit untouched', () => {
    const list = Array.from({ length: PROJECTILE.MAX_ACTIVE }, () => makeShot());
    trimShots(list);
    expect(list.every((s) => s.active === true)).toBe(true);
    const few = [makeShot(), makeShot()];
    trimShots(few, 5);
    expect(few.every((s) => s.active === true)).toBe(true);
    expect(trimShots([])).toEqual([]);
  });

  it('honours a custom max and only counts active shots', () => {
    const list = Array.from({ length: 5 }, () => makeShot());
    trimShots(list, 2);
    expect(list.map((s) => s.active)).toEqual([false, false, false, true, true]);

    // An inactive gap does not consume one of the slots.
    const gap = [
      makeShot({ id: 0 }),
      makeShot({ id: 1, active: false }),
      makeShot({ id: 2 }),
      makeShot({ id: 3 }),
      makeShot({ id: 4 }),
    ];
    trimShots(gap, 2);
    expect(gap.map((s) => s.active)).toEqual([false, false, false, true, true]);
    expect(gap.filter((s) => s.active).map((s) => s.id)).toEqual([3, 4]);
  });

  it('deactivates all active shots when max is 0', () => {
    const list = [makeShot(), makeShot({ active: false }), makeShot()];
    trimShots(list, 0);
    expect(list.every((s) => s.active === false)).toBe(true);
  });

  it('falls back to MAX_ACTIVE for invalid max and tolerates malformed entries', () => {
    for (const badMax of [NaN, Infinity, -Infinity, -1, '2', null, {}]) {
      // Note: default parameter only covers undefined; invalid values fall back.
      const list = Array.from({ length: 9 }, () => makeShot());
      if (badMax === null) {
        // null is not finite → default 8 too.
        trimShots(list, badMax);
      } else {
        trimShots(list, badMax);
      }
      expect(list.filter((s) => s.active).length).toBe(8);
      expect(list[0].active).toBe(false);
      expect(list[1].active).toBe(true);
    }
    // undefined uses the default parameter (MAX_ACTIVE).
    const undef = Array.from({ length: 9 }, () => makeShot());
    trimShots(undef, undefined);
    expect(undef.filter((s) => s.active).length).toBe(8);

    // Nulls / non-shots in the list are ignored and don't count as active.
    const dirty = [null, makeShot({ id: 0 }), undefined, {}, makeShot({ id: 1 }), makeShot({ id: 2 })];
    expect(trimShots(dirty, 2)).toBe(dirty);
    expect(dirty[1].active).toBe(false);
    expect(dirty[4].active).toBe(true);
    expect(dirty[5].active).toBe(true);
  });

  it('returns non-array input untouched and never throws on frozen shots', () => {
    for (const bad of [null, undefined, 'shots', 42, {}, { 0: makeShot() }]) {
      expect(trimShots(bad)).toBe(bad);
    }
    const frozen = Object.freeze(makeShot({ id: 0 }));
    const list = [frozen, makeShot({ id: 1 }), makeShot({ id: 2 }), makeShot({ id: 3 })];
    expect(() => trimShots(list, 2)).not.toThrow();
    expect(frozen.active).toBe(true); // cannot be mutated, but trim continues
    expect(list[1].active).toBe(false);
    expect(list[2].active).toBe(true);
    expect(list[3].active).toBe(true);
  });
});
