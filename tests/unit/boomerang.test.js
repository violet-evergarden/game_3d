import { describe, it, expect } from 'vitest';
import {
  BOOMERANG,
  throwBoomerang,
  stepBoomerang,
  boomerangHits,
  trimBoomerangs,
} from '../../src/game/Boomerang.js';
import { WEAPONS, resolveWeaponStats } from '../../src/game/Weapons.js';

const SQRT1_2 = Math.SQRT1_2;

/** Build a minimal well-formed boomerang for step / hit / trim tests. */
function makeBoomerang(overrides = {}) {
  return {
    kind: 'boomerang',
    x: 0,
    z: 0,
    y: 1.05,
    px: 0,
    pz: 0,
    py: 1.05,
    baseY: 1.05,
    originX: 0,
    originZ: 0,
    vx: 0,
    vz: 17,
    speed: 17,
    returnSpeed: 19,
    traveled: 0,
    maxRange: 16,
    damage: 2,
    knock: 3.5,
    stun: 0.6,
    phase: 'out',
    active: true,
    caught: false,
    age: 0,
    ...overrides,
  };
}

describe('BOOMERANG constants', () => {
  it('exposes the frozen 4.10 contract values', () => {
    expect(Object.isFrozen(BOOMERANG)).toBe(true);
    expect(BOOMERANG).toEqual({
      DEFAULT_SPEED: 17,
      DEFAULT_RETURN_SPEED: 19,
      DEFAULT_RANGE: 16,
      DEFAULT_DAMAGE: 2,
      DEFAULT_KNOCK: 3.5,
      DEFAULT_STUN: 0.6,
      CATCH_RADIUS: 1.1,
      HIT_RADIUS_THUG: 1.0,
      HIT_RADIUS_PED: 0.9,
      HIT_RADIUS_CAR: 1.2,
      MAX_FLIGHT_TIME: 4.5,
      MAX_STEP_DT: 0.05,
      ARC_HEIGHT: 0.55,
      MAX_ACTIVE: 2,
    });
  });
});

describe('throwBoomerang', () => {
  it('builds a fresh boomerang with defaults and yaw=0 (+Z forward)', () => {
    const shot = throwBoomerang();
    expect(shot).toEqual({
      kind: 'boomerang',
      x: 0,
      z: 0,
      y: 1.05,
      px: 0,
      pz: 0,
      py: 1.05,
      baseY: 1.05,
      originX: 0,
      originZ: 0,
      vx: 0,
      vz: 17,
      speed: 17,
      returnSpeed: 19,
      traveled: 0,
      maxRange: 16,
      damage: 2,
      knock: 3.5,
      stun: 0.6,
      phase: 'out',
      active: true,
      caught: false,
      age: 0,
    });
    const a = throwBoomerang();
    const b = throwBoomerang();
    expect(a).not.toBe(b);
  });

  it('points velocity along (sin(yaw), cos(yaw)) for yaw = 0 / π/2 / π / -π/2 / π/4', () => {
    const px2 = throwBoomerang({ yaw: Math.PI / 2 });
    expect(px2.vx).toBeCloseTo(17, 10);
    expect(px2.vz).toBeCloseTo(0, 10);

    const nx = throwBoomerang({ yaw: -Math.PI / 2 });
    expect(nx.vx).toBeCloseTo(-17, 10);
    expect(nx.vz).toBeCloseTo(0, 10);

    const nz = throwBoomerang({ yaw: Math.PI });
    expect(nz.vx).toBeCloseTo(0, 10);
    expect(nz.vz).toBeCloseTo(-17, 10);

    const diag = throwBoomerang({ yaw: Math.PI / 4 });
    expect(diag.vx).toBeCloseTo(17 * SQRT1_2, 10);
    expect(diag.vz).toBeCloseTo(17 * SQRT1_2, 10);
  });

  it('copies spawn x/z as origin and derives launch height from groundY', () => {
    const shot = throwBoomerang({ x: 7.5, z: -3.25, groundY: 4, yaw: 0 });
    expect(shot.x).toBe(7.5);
    expect(shot.z).toBe(-3.25);
    expect(shot.px).toBe(7.5);
    expect(shot.pz).toBe(-3.25);
    expect(shot.originX).toBe(7.5);
    expect(shot.originZ).toBe(-3.25);
    expect(shot.baseY).toBe(4 + 1.05);
    expect(shot.y).toBe(shot.baseY);
    expect(shot.py).toBe(shot.baseY);
    expect(shot.vz).toBeCloseTo(17, 10);

    // Invalid / missing numbers fall back safely.
    const junk = throwBoomerang({ x: NaN, z: 'x', groundY: Infinity, yaw: 'north' });
    expect(junk.x).toBe(0);
    expect(junk.z).toBe(0);
    expect(junk.originX).toBe(0);
    expect(junk.originZ).toBe(0);
    expect(junk.baseY).toBe(1.05);
    expect(junk.vx).toBe(0);
    expect(junk.vz).toBe(17);
    expect(junk.y).toBe(1.05);
    expect(junk.py).toBe(1.05);
  });

  it('reads range / damage / knock / stun / projectileSpeed / returnSpeed from a weapon def', () => {
    const shot = throwBoomerang({
      x: 1,
      z: 2,
      yaw: 0,
      def: {
        range: 12,
        damage: 5,
        knock: 1.2,
        stun: 0.8,
        projectileSpeed: 18,
        returnSpeed: 22,
      },
    });
    expect(shot.maxRange).toBe(12);
    expect(shot.damage).toBe(5);
    expect(shot.knock).toBe(1.2);
    expect(shot.stun).toBe(0.8);
    expect(shot.speed).toBe(18);
    expect(shot.returnSpeed).toBe(22);
    expect(shot.vx).toBe(0);
    expect(shot.vz).toBeCloseTo(18, 10);

    // The real boomerang weapon def plugs straight in.
    const real = throwBoomerang({ def: WEAPONS.boomerang });
    expect(real.maxRange).toBe(16);
    expect(real.speed).toBe(17);
    expect(real.returnSpeed).toBe(19);
    expect(real.damage).toBe(2);
    expect(real.knock).toBe(3.5);
    expect(real.stun).toBe(0.6);

    // A resolved (upgraded) def is honoured too (Lv3: 23 / 25 / 22 / stun 0.9).
    const maxed = throwBoomerang({ def: resolveWeaponStats('boomerang', { boomerang: 3 }) });
    expect(maxed.speed).toBe(23);
    expect(maxed.returnSpeed).toBe(25);
    expect(maxed.maxRange).toBe(22);
    expect(maxed.damage).toBe(2);
    expect(maxed.knock).toBe(3.5);
    expect(maxed.stun).toBe(0.9);
  });

  it('allows explicit zero stun / knock and rejects invalid def fields', () => {
    const zeroStun = throwBoomerang({
      def: { range: 10, damage: 3, knock: 0, stun: 0, projectileSpeed: 20, returnSpeed: 21 },
    });
    expect(zeroStun.stun).toBe(0);
    expect(zeroStun.knock).toBe(0);

    const bad = throwBoomerang({
      def: {
        range: 0,
        damage: -2,
        knock: NaN,
        stun: -1,
        projectileSpeed: -5,
        returnSpeed: 0,
      },
    });
    expect(bad.maxRange).toBe(BOOMERANG.DEFAULT_RANGE);
    expect(bad.damage).toBe(BOOMERANG.DEFAULT_DAMAGE);
    expect(bad.knock).toBe(BOOMERANG.DEFAULT_KNOCK);
    expect(bad.stun).toBe(BOOMERANG.DEFAULT_STUN);
    expect(bad.speed).toBe(BOOMERANG.DEFAULT_SPEED);
    expect(bad.returnSpeed).toBe(BOOMERANG.DEFAULT_RETURN_SPEED);

    for (const badDef of [null, undefined, 'boomerang', 42, [], { range: Infinity, damage: '2' }]) {
      const s = throwBoomerang({ def: badDef });
      expect(s.maxRange).toBe(16);
      expect(s.damage).toBe(2);
      expect(s.knock).toBe(3.5);
      expect(s.stun).toBe(0.6);
      expect(s.speed).toBe(17);
      expect(s.returnSpeed).toBe(19);
    }
  });
});

describe('stepBoomerang — outbound leg', () => {
  it('moves straight along vx/vz, records previous position and accumulates traveled/age', () => {
    const shot = throwBoomerang({ x: 0, z: 0, yaw: 0 });
    const res = stepBoomerang(shot, 0.05); // 17 * 0.05 = 0.85 m
    expect(res).toEqual({ phase: 'out', caught: false, expired: false });
    expect(shot.x).toBeCloseTo(0, 10);
    expect(shot.z).toBeCloseTo(0.85, 10);
    expect(shot.px).toBe(0);
    expect(shot.pz).toBe(0);
    expect(shot.py).toBeCloseTo(1.05, 10);
    expect(shot.traveled).toBeCloseTo(0.85, 10);
    expect(shot.age).toBeCloseTo(0.05, 10);
    expect(shot.phase).toBe('out');
    expect(shot.active).toBe(true);
    expect(shot.caught).toBe(false);

    const res2 = stepBoomerang(shot, 0.02); // + 0.34 m
    expect(res2).toEqual({ phase: 'out', caught: false, expired: false });
    expect(shot.px).toBeCloseTo(0, 10);
    expect(shot.pz).toBeCloseTo(0.85, 10);
    expect(shot.py).toBeCloseTo(shot.baseY + Math.sin((0.85 / 16) * Math.PI) * 0.55, 10);
    expect(shot.x).toBeCloseTo(0, 10);
    expect(shot.z).toBeCloseTo(1.19, 10);
    expect(shot.traveled).toBeCloseTo(1.19, 10);
    expect(shot.age).toBeCloseTo(0.07, 10);
  });

  it('flies along yaw = π/2 (+X) and respects a custom speed / range', () => {
    const shot = throwBoomerang({ x: 1, z: 2, yaw: Math.PI / 2, def: { projectileSpeed: 10, range: 10 } });
    stepBoomerang(shot, 0.05);
    expect(shot.x).toBeCloseTo(1.5, 10);
    expect(shot.z).toBeCloseTo(2, 10);
    expect(shot.traveled).toBeCloseTo(0.5, 10);
  });

  it('clamps dt to [0, MAX_STEP_DT] and treats invalid dt as 0', () => {
    const big = throwBoomerang({ yaw: 0, def: { range: 100 } });
    stepBoomerang(big, 10); // clamped to 0.05
    expect(big.traveled).toBeCloseTo(0.85, 10);
    expect(big.z).toBeCloseTo(0.85, 10);
    expect(big.age).toBeCloseTo(0.05, 10);

    const neg = throwBoomerang({ yaw: 0 });
    const resNeg = stepBoomerang(neg, -0.5); // clamped to 0
    expect(resNeg).toEqual({ phase: 'out', caught: false, expired: false });
    expect(neg.traveled).toBe(0);
    expect(neg.x).toBe(0);
    expect(neg.z).toBe(0);
    expect(neg.age).toBe(0);
    expect(neg.px).toBe(0);
    expect(neg.pz).toBe(0);
    expect(neg.py).toBeCloseTo(neg.y, 10);

    for (const badDt of [NaN, undefined, null, '0.05', Infinity, -Infinity, {}]) {
      const s = throwBoomerang({ yaw: 0 });
      const r = stepBoomerang(s, badDt);
      expect(r).toEqual({ phase: 'out', caught: false, expired: false });
      expect(s.traveled).toBe(0);
      expect(s.x).toBe(0);
      expect(s.z).toBe(0);
      expect(s.age).toBe(0);
      expect(s.px).toBe(0);
      expect(s.pz).toBe(0);
      expect(Number.isFinite(s.y)).toBe(true);
    }
  });

  it('follows an arc peaking at ARC_HEIGHT mid-flight and ending at baseY at max range', () => {
    const shot = throwBoomerang({ groundY: 2, def: { range: 10, projectileSpeed: 10 } });
    expect(shot.baseY).toBeCloseTo(3.05, 10);
    expect(shot.y).toBeCloseTo(3.05, 10);
    const baseY = shot.baseY;

    let prevY = shot.y;
    for (let i = 1; i <= 10; i++) {
      const r = stepBoomerang(shot, 0.05); // 0.5 m per step → traveled 5 after 10 steps
      expect(r.phase).toBe('out');
      expect(shot.py).toBeCloseTo(prevY, 10);
      expect(shot.y).toBeGreaterThanOrEqual(baseY - 1e-12);
      expect(shot.y).toBeLessThanOrEqual(baseY + BOOMERANG.ARC_HEIGHT + 1e-12);
      prevY = shot.y;
    }
    // Halfway through the range: traveled 5 / 10 → sin(π/2) = 1 → peak.
    expect(shot.traveled).toBeCloseTo(5, 10);
    expect(shot.y).toBeCloseTo(baseY + BOOMERANG.ARC_HEIGHT, 10);
    expect(shot.phase).toBe('out');

    // Finish the remaining half: arc falls back to baseY and phase switches to return.
    let last;
    for (let i = 0; i < 10; i++) last = stepBoomerang(shot, 0.05);
    expect(shot.traveled).toBeCloseTo(10, 10);
    expect(shot.y).toBeCloseTo(baseY, 10);
    expect(shot.phase).toBe('return');
    expect(last).toEqual({ phase: 'return', caught: false, expired: false });
    expect(shot.active).toBe(true);
  });

  it('switches to return at maxRange, clamps traveled = maxRange and does not move backwards that frame', () => {
    const shot = throwBoomerang({ yaw: 0, def: { range: 2, projectileSpeed: 17 } });
    // 0.85 m per step → 2 full outbound steps, 3rd step crosses 2 m.
    expect(stepBoomerang(shot, 0.05)).toEqual({ phase: 'out', caught: false, expired: false });
    expect(shot.traveled).toBeCloseTo(0.85, 10);
    expect(stepBoomerang(shot, 0.05)).toEqual({ phase: 'out', caught: false, expired: false });
    expect(shot.traveled).toBeCloseTo(1.7, 10);
    expect(shot.phase).toBe('out');

    const res = stepBoomerang(shot, 0.05, { x: 0, z: 0 });
    expect(res).toEqual({ phase: 'return', caught: false, expired: false });
    expect(shot.phase).toBe('return');
    // Full outbound movement happened this frame (no backwards motion yet).
    expect(shot.z).toBeCloseTo(2.55, 10);
    expect(shot.x).toBeCloseTo(0, 10);
    expect(shot.vz).toBeCloseTo(17, 10);
    // traveled stays = maxRange (not 2.55) and never grows during the return leg.
    expect(shot.traveled).toBe(2);
    expect(shot.y).toBeCloseTo(shot.baseY, 10);
    expect(shot.age).toBeCloseTo(0.15, 10);
  });

  it('default range (16 m) switches on the 19th 0.05s step', () => {
    const shot = throwBoomerang({ yaw: 0 });
    let crossed = -1;
    for (let i = 1; i <= 25; i++) {
      const r = stepBoomerang(shot, 0.05);
      expect(r.expired).toBe(false);
      if (r.phase === 'return') {
        crossed = i;
        break;
      }
      expect(r.phase).toBe('out');
      expect(shot.phase).toBe('out');
    }
    expect(crossed).toBe(19); // 19 * 0.85 = 16.15 >= 16
    expect(shot.traveled).toBe(16);
    expect(shot.phase).toBe('return');
    expect(shot.active).toBe(true);
  });
});

describe('stepBoomerang — return leg', () => {
  it('homes toward the player target at returnSpeed, recomputing vx/vz and hovering', () => {
    const shot = makeBoomerang({ phase: 'return', x: 0, z: 0, originX: 0, originZ: 0, age: 1 });
    const res = stepBoomerang(shot, 0.05, { x: 10, z: 0 });
    expect(res).toEqual({ phase: 'return', caught: false, expired: false });
    expect(shot.vx).toBeCloseTo(19, 10);
    expect(shot.vz).toBeCloseTo(0, 10);
    expect(shot.x).toBeCloseTo(0.95, 10);
    expect(shot.z).toBeCloseTo(0, 10);
    expect(shot.phase).toBe('return');
    expect(shot.active).toBe(true);
    expect(shot.age).toBeCloseTo(1.05, 10);
    // Gentle hover: baseY + 0.12 * sin(age * 9).
    expect(shot.y).toBeCloseTo(1.05 + 0.12 * Math.sin(1.05 * 9), 10);
    expect(shot.traveled).toBe(0); // untouched during return
  });

  it('keeps tracking a moving target every frame', () => {
    const shot = makeBoomerang({ phase: 'return', x: 0, z: 0, age: 0 });
    stepBoomerang(shot, 0.05, { x: 10, z: 0 });
    expect(shot.vx).toBeCloseTo(19, 10);
    expect(shot.vz).toBeCloseTo(0, 10);
    expect(shot.x).toBeCloseTo(0.95, 10);
    expect(shot.z).toBeCloseTo(0, 10);

    // Player moves to (10, 5): velocity turns toward the new position.
    const moved = { x: 10, z: 5 };
    const dx = moved.x - shot.x;
    const dz = moved.z - shot.z;
    const dist = Math.hypot(dx, dz);
    const ageBefore = shot.age;
    const res = stepBoomerang(shot, 0.05, moved);
    expect(res).toEqual({ phase: 'return', caught: false, expired: false });
    expect(shot.vx).toBeCloseTo((dx / dist) * 19, 10);
    expect(shot.vz).toBeCloseTo((dz / dist) * 19, 10);
    expect(shot.x).toBeCloseTo(0.95 + (dx / dist) * 19 * 0.05, 10);
    expect(shot.z).toBeCloseTo(0 + (dz / dist) * 19 * 0.05, 10);
    expect(shot.y).toBeCloseTo(1.05 + 0.12 * Math.sin((ageBefore + 0.05) * 9), 10);
  });

  it('catches immediately when starting inside CATCH_RADIUS (even with dt = 0)', () => {
    const shot = makeBoomerang({ phase: 'return', x: 0, z: 0 });
    const res = stepBoomerang(shot, 0, { x: 0.5, z: 0 });
    expect(res).toEqual({ phase: 'done', caught: true, expired: false });
    expect(shot.active).toBe(false);
    expect(shot.caught).toBe(true);
    expect(shot.phase).toBe('done');
    expect(shot.x).toBe(0);
    expect(shot.z).toBe(0);

    // Exactly on the catch radius (1.1) counts; just outside does not.
    const edge = makeBoomerang({ phase: 'return', x: 0, z: 0 });
    expect(stepBoomerang(edge, 0, { x: 1.1, z: 0 })).toEqual({ phase: 'done', caught: true, expired: false });
    const outside = makeBoomerang({ phase: 'return', x: 0, z: 0 });
    expect(stepBoomerang(outside, 0, { x: 1.11, z: 0 })).toEqual({ phase: 'return', caught: false, expired: false });
    expect(outside.active).toBe(true);
    expect(outside.vx).toBeCloseTo(19, 10);
  });

  it('catches on the frame it reaches the player and marks done only once', () => {
    const shot = throwBoomerang({ yaw: 0, def: { range: 2, projectileSpeed: 17 } });
    const player = { x: 0, z: 0 };
    stepBoomerang(shot, 0.05, player);
    stepBoomerang(shot, 0.05, player);
    const switched = stepBoomerang(shot, 0.05, player);
    expect(switched).toEqual({ phase: 'return', caught: false, expired: false });
    expect(shot.z).toBeCloseTo(2.55, 10);

    // Return leg: z = 2.55 → 1.6 (dist 1.6 > 1.1) → 0.65 (caught).
    const r1 = stepBoomerang(shot, 0.05, player);
    expect(r1).toEqual({ phase: 'return', caught: false, expired: false });
    expect(shot.z).toBeCloseTo(1.6, 10);
    expect(shot.traveled).toBe(2);

    const r2 = stepBoomerang(shot, 0.05, player);
    expect(r2).toEqual({ phase: 'done', caught: true, expired: false });
    expect(shot.z).toBeCloseTo(0.65, 10);
    expect(shot.active).toBe(false);
    expect(shot.caught).toBe(true);
    expect(shot.phase).toBe('done');
    expect(shot.traveled).toBe(2); // still = maxRange

    // Stepping a caught boomerang again does nothing and reports caught once.
    const ageBefore = shot.age;
    const xBefore = shot.x;
    const zBefore = shot.z;
    const yBefore = shot.y;
    const again = stepBoomerang(shot, 0.05, player);
    expect(again).toEqual({ phase: 'done', caught: true, expired: false });
    expect(shot.age).toBe(ageBefore);
    expect(shot.x).toBe(xBefore);
    expect(shot.z).toBe(zBefore);
    expect(shot.y).toBe(yBefore);
    expect(shot.caught).toBe(true);
  });

  it('catches a zero-distance target without producing NaN', () => {
    const shot = makeBoomerang({ phase: 'return', x: 3, z: 3, vx: 5, vz: -5 });
    const res = stepBoomerang(shot, 0.05, { x: 3, z: 3 });
    expect(res).toEqual({ phase: 'done', caught: true, expired: false });
    expect(shot.vx).toBe(0);
    expect(shot.vz).toBe(0);
    expect(shot.x).toBe(3);
    expect(shot.z).toBe(3);
    expect(Number.isFinite(shot.y)).toBe(true);
    expect(shot.caught).toBe(true);
  });

  it('homes back to the throw origin when the target is missing or invalid', () => {
    const shot = throwBoomerang({ x: 5, z: 5, yaw: Math.PI }); // origin (5, 5), flies -Z
    shot.phase = 'return';
    shot.x = 5;
    shot.z = -5; // 10 m away from origin
    for (const badTarget of [null, undefined, {}, { x: NaN, z: 0 }, { x: 0, z: Infinity }, 'player', 42]) {
      shot.vx = 0;
      shot.vz = 0;
      shot.x = 5;
      shot.z = -5;
      shot.active = true;
      shot.caught = false;
      shot.phase = 'return';
      const res = stepBoomerang(shot, 0.05, badTarget);
      expect(res).toEqual({ phase: 'return', caught: false, expired: false });
      expect(shot.vx).toBeCloseTo(0, 10);
      expect(shot.vz).toBeCloseTo(19, 10); // +Z back toward origin (5, 5)
      expect(shot.x).toBeCloseTo(5, 10);
      expect(shot.z).toBeCloseTo(-4.05, 10);
    }

    // A valid target wins over the origin (homes away from origin toward the player).
    const chase = throwBoomerang({ x: 0, z: 0, yaw: 0 });
    chase.phase = 'return';
    chase.x = 10;
    chase.z = 0;
    stepBoomerang(chase, 0.05, { x: 20, z: 0 });
    expect(chase.vx).toBeCloseTo(19, 10);
    expect(chase.vz).toBeCloseTo(0, 10);
    expect(chase.x).toBeCloseTo(10.95, 10);
  });

  it('falls back to (0, 0) when both target and origin are invalid', () => {
    const shot = makeBoomerang({ phase: 'return', x: 10, z: 0, originX: NaN, originZ: undefined });
    const res = stepBoomerang(shot, 0.05, null);
    expect(res).toEqual({ phase: 'return', caught: false, expired: false });
    expect(shot.vx).toBeCloseTo(-19, 10);
    expect(shot.vz).toBeCloseTo(0, 10);
    expect(shot.x).toBeCloseTo(9.05, 10);
  });

  it('supports target.wx / wz and recomputes vx/vz using returnSpeed fallback', () => {
    const shot = makeBoomerang({ phase: 'return', x: 0, z: 0, returnSpeed: NaN });
    stepBoomerang(shot, 0.05, { wx: 0, wz: 10 });
    expect(shot.vz).toBeCloseTo(BOOMERANG.DEFAULT_RETURN_SPEED, 10);
    expect(shot.vx).toBeCloseTo(0, 10);
    expect(shot.z).toBeCloseTo(0.95, 10);

    const boosted = makeBoomerang({ phase: 'return', x: 0, z: 0, returnSpeed: 25 });
    stepBoomerang(boosted, 0.05, { x: 0, z: -10 });
    expect(boosted.vz).toBeCloseTo(-25, 10);
    expect(boosted.z).toBeCloseTo(-1.25, 10);
  });
});

describe('stepBoomerang — timeout, full flight & safety', () => {
  it('expires once after MAX_FLIGHT_TIME on the return leg (strict >)', () => {
    const shot = makeBoomerang({ phase: 'return', x: 30, z: 0, returnSpeed: 1, age: BOOMERANG.MAX_FLIGHT_TIME - 0.02 });
    const res = stepBoomerang(shot, 0.05, { x: 0, z: 0 });
    expect(res).toEqual({ phase: 'done', caught: false, expired: true });
    expect(shot.active).toBe(false);
    expect(shot.caught).toBe(false);
    expect(shot.phase).toBe('done');

    // Second call reports done without expiring again or mutating.
    const ageBefore = shot.age;
    const xBefore = shot.x;
    const again = stepBoomerang(shot, 0.05, { x: 0, z: 0 });
    expect(again).toEqual({ phase: 'done', caught: false, expired: false });
    expect(shot.age).toBe(ageBefore);
    expect(shot.x).toBe(xBefore);

    // Exactly at MAX_FLIGHT_TIME is not yet expired.
    const edge = makeBoomerang({ phase: 'return', x: 30, z: 0, returnSpeed: 1, age: BOOMERANG.MAX_FLIGHT_TIME });
    expect(stepBoomerang(edge, 0, { x: 0, z: 0 })).toEqual({ phase: 'return', caught: false, expired: false });
    expect(edge.active).toBe(true);
  });

  it('expires an outbound boomerang that exceeds MAX_FLIGHT_TIME (e.g. very slow throw)', () => {
    const shot = makeBoomerang({ phase: 'out', x: 0, z: 0, vx: 0, vz: 1, speed: 1, age: BOOMERANG.MAX_FLIGHT_TIME - 0.02 });
    const res = stepBoomerang(shot, 0.05);
    expect(res).toEqual({ phase: 'done', caught: false, expired: true });
    expect(shot.active).toBe(false);
    expect(shot.caught).toBe(false);
    expect(shot.phase).toBe('done');
    expect(Number.isFinite(shot.y)).toBe(true);
  });

  it('catch wins over same-frame timeout', () => {
    const shot = makeBoomerang({ phase: 'return', x: 0.5, z: 0, age: BOOMERANG.MAX_FLIGHT_TIME + 1 });
    const res = stepBoomerang(shot, 0.05, { x: 0, z: 0 });
    expect(res).toEqual({ phase: 'done', caught: true, expired: false });
    expect(shot.caught).toBe(true);
  });

  it('completes a full out → return → caught round trip with the real boomerang def', () => {
    const shot = throwBoomerang({ def: WEAPONS.boomerang });
    const player = { x: 0, z: 0 };
    let res = null;
    let sawOut = false;
    let sawReturn = false;
    let maxZ = 0;
    for (let i = 0; i < 200; i++) {
      res = stepBoomerang(shot, 0.05, player);
      expect(Number.isFinite(shot.x)).toBe(true);
      expect(Number.isFinite(shot.z)).toBe(true);
      expect(Number.isFinite(shot.y)).toBe(true);
      expect(Number.isFinite(shot.vx)).toBe(true);
      expect(Number.isFinite(shot.vz)).toBe(true);
      if (res.phase === 'out') sawOut = true;
      if (res.phase === 'return') sawReturn = true;
      maxZ = Math.max(maxZ, shot.z);
      if (res.phase === 'done') break;
    }
    expect(res).toEqual({ phase: 'done', caught: true, expired: false });
    expect(sawOut).toBe(true);
    expect(sawReturn).toBe(true);
    expect(shot.active).toBe(false);
    expect(shot.caught).toBe(true);
    expect(shot.phase).toBe('done');
    expect(shot.traveled).toBe(16);
    expect(maxZ).toBeGreaterThan(16);
    expect(Math.hypot(shot.x - player.x, shot.z - player.z)).toBeLessThanOrEqual(BOOMERANG.CATCH_RADIUS);
    expect(shot.age).toBeLessThan(BOOMERANG.MAX_FLIGHT_TIME);
  });

  it('handles missing speed / maxRange / traveled / baseY safely', () => {
    // No speed field: falls back to |velocity| = hypot(3, 4) = 5.
    const noSpeed = makeBoomerang({ speed: undefined, vx: 3, vz: 4 });
    stepBoomerang(noSpeed, 0.05);
    expect(noSpeed.traveled).toBeCloseTo(0.25, 10);
    expect(noSpeed.x).toBeCloseTo(0.15, 10);
    expect(noSpeed.z).toBeCloseTo(0.2, 10);
    expect(Number.isFinite(noSpeed.y)).toBe(true);

    // Missing maxRange falls back to default 16 (switch on the 19th step).
    const noRange = makeBoomerang({ maxRange: undefined, speed: 17, vx: 0, vz: 17 });
    for (let i = 0; i < 18; i++) expect(stepBoomerang(noRange, 0.05).phase).toBe('out');
    expect(stepBoomerang(noRange, 0.05).phase).toBe('return');
    expect(noRange.traveled).toBe(16);

    // Missing traveled starts at 0.
    const noTraveled = makeBoomerang({ traveled: undefined });
    stepBoomerang(noTraveled, 0.05);
    expect(noTraveled.traveled).toBeCloseTo(0.85, 10);

    // Invalid baseY falls back to the current y (no NaN).
    const noBase = makeBoomerang({ baseY: undefined, y: 2.5, speed: 0, vx: 0, vz: 0 });
    stepBoomerang(noBase, 0.05);
    expect(noBase.y).toBe(2.5);
    expect(noBase.py).toBe(2.5);

    const nanBase = makeBoomerang({ baseY: NaN, y: 4, speed: 0, vx: 0, vz: 0 });
    stepBoomerang(nanBase, 0.05);
    expect(nanBase.y).toBe(4);

    const allBad = makeBoomerang({ baseY: 'x', y: null, speed: 0, vx: 0, vz: 0 });
    stepBoomerang(allBad, 0.05);
    expect(allBad.y).toBe(0);

    // Return leg with invalid baseY still yields a finite hover height.
    const retBadBase = makeBoomerang({ phase: 'return', baseY: NaN, y: 4, x: 0, z: 0 });
    stepBoomerang(retBadBase, 0.05, { x: 20, z: 0 });
    expect(retBadBase.y).toBeCloseTo(4 + 0.12 * Math.sin(0.45), 10);
  });

  it('returns { phase:"done", caught:false, expired:true } for malformed shots without throwing or mutating', () => {
    for (const bad of [
      null,
      undefined,
      0,
      'boomerang',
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
      expect(stepBoomerang(bad, 0.05)).toEqual({ phase: 'done', caught: false, expired: true });
    }
    const badObj = { x: 0 };
    stepBoomerang(badObj, 0.05);
    expect(badObj).toEqual({ x: 0 });
  });

  it('treats a shot deactivated by trimBoomerangs as finished', () => {
    const shot = throwBoomerang();
    shot.active = false;
    const res = stepBoomerang(shot, 0.05);
    expect(res).toEqual({ phase: 'done', caught: false, expired: false });
    expect(shot.age).toBe(0);
    expect(shot.z).toBe(0);
  });
});

describe('boomerangHits', () => {
  it('detects a target on the flight segment and misses when off the line', () => {
    const shot = makeBoomerang({ px: 0, pz: 0, x: 10, z: 0 });
    expect(boomerangHits(shot, { x: 5, z: 0 })).toBe(true);
    expect(boomerangHits(shot, { x: 0, z: 0 })).toBe(true);
    expect(boomerangHits(shot, { x: 10, z: 0 })).toBe(true);
    expect(boomerangHits(shot, { x: 5, z: 0.99 })).toBe(true);
    expect(boomerangHits(shot, { x: 5, z: 1 })).toBe(true); // exactly on the radius counts
    expect(boomerangHits(shot, { x: 5, z: 1.01 })).toBe(false);
    expect(boomerangHits(shot, { x: 5, z: -1.01 })).toBe(false);
    expect(boomerangHits(shot, { x: -2, z: 0 })).toBe(false);
    expect(boomerangHits(shot, { x: 12, z: 0 })).toBe(false);
  });

  it('sweeps the whole px→x segment so fast boomerangs cannot tunnel through targets', () => {
    const fast = makeBoomerang({ px: 0, pz: 0, x: 10, z: 0 });
    // Target sits in the middle, far from both endpoints.
    expect(boomerangHits(fast, { x: 5, z: 0 })).toBe(true);
    expect(boomerangHits(fast, { x: 5, z: 0.9 })).toBe(true);
    expect(boomerangHits(fast, { x: 5, z: 1.1 })).toBe(false);
    // Works in any direction.
    const diag = makeBoomerang({ px: 0, pz: 0, x: 10, z: 10 });
    expect(boomerangHits(diag, { x: 5, z: 5 })).toBe(true);
    expect(boomerangHits(diag, { x: 5, z: 8 })).toBe(false);
    // Endpoint clamping: nearest point is the segment end, not the infinite line.
    expect(boomerangHits(fast, { x: 10.8, z: 0.5 })).toBe(true);
    expect(boomerangHits(fast, { x: 11.2, z: 0.5 })).toBe(false);
  });

  it('defaults to radius 1.0 and respects thug / ped / car radii', () => {
    const shot = makeBoomerang({ px: 0, pz: 0, x: 10, z: 0 });
    expect(boomerangHits(shot, { x: 5, z: 0.95 })).toBe(true);
    expect(boomerangHits(shot, { x: 5, z: 1.05 })).toBe(false);
    expect(boomerangHits(shot, { x: 5, z: 0.95 }, BOOMERANG.HIT_RADIUS_PED)).toBe(false);
    expect(boomerangHits(shot, { x: 5, z: 0.85 }, BOOMERANG.HIT_RADIUS_PED)).toBe(true);
    expect(boomerangHits(shot, { x: 5, z: 0.95 }, BOOMERANG.HIT_RADIUS_THUG)).toBe(true);
    expect(boomerangHits(shot, { x: 5, z: 1.15 }, BOOMERANG.HIT_RADIUS_THUG)).toBe(false);
    expect(boomerangHits(shot, { x: 5, z: 1.15 }, BOOMERANG.HIT_RADIUS_CAR)).toBe(true);
    expect(boomerangHits(shot, { x: 5, z: 1.25 }, BOOMERANG.HIT_RADIUS_CAR)).toBe(false);
    // Invalid explicit radius never hits.
    expect(boomerangHits(shot, { x: 5, z: 0 }, NaN)).toBe(false);
    expect(boomerangHits(shot, { x: 5, z: 0 }, -1)).toBe(false);
    expect(boomerangHits(shot, { x: 5, z: 0 }, '1')).toBe(false);
    // Radius 0 is a pure segment-vs-point test.
    expect(boomerangHits(shot, { x: 5, z: 0 }, 0)).toBe(true);
    expect(boomerangHits(shot, { x: 5, z: 0.001 }, 0)).toBe(false);
  });

  it('falls back to target.wx / wz for pedestrians when x / z are not finite', () => {
    const shot = makeBoomerang({ px: 0, pz: 0, x: 10, z: 0 });
    expect(boomerangHits(shot, { wx: 5, wz: 0 })).toBe(true);
    expect(boomerangHits(shot, { wx: 5, wz: 0.5 })).toBe(true);
    expect(boomerangHits(shot, { wx: 5, wz: 2 })).toBe(false);
    expect(boomerangHits(shot, { x: undefined, z: undefined, wx: 5, wz: 0 })).toBe(true);
    expect(boomerangHits(shot, { x: null, z: null, wx: 5, wz: 0.9 })).toBe(true);
    // Per-axis fallback: finite x wins, non-finite z falls back to wz.
    expect(boomerangHits(shot, { x: 5, z: NaN, wx: 0, wz: 0.5 })).toBe(true);
    expect(boomerangHits(shot, { x: 5, z: undefined, wx: 999, wz: 0 })).toBe(true);
    // Finite target.x is NOT overridden by wx.
    expect(boomerangHits(shot, { x: 99, z: 0, wx: 5, wz: 0 })).toBe(false);
    // Non-finite target.wx when x is missing also loses safely.
    expect(boomerangHits(shot, { x: NaN, z: 0, wx: '5', wz: 0 })).toBe(false);
  });

  it('treats a zero-length segment (unstepped boomerang) as a point test at x/z', () => {
    const fresh = makeBoomerang({ px: 2, pz: 3, x: 2, z: 3 });
    expect(boomerangHits(fresh, { x: 2, z: 3 })).toBe(true);
    expect(boomerangHits(fresh, { x: 2, z: 3.99 })).toBe(true);
    expect(boomerangHits(fresh, { x: 2, z: 4.01 })).toBe(false);
    expect(boomerangHits(fresh, { x: 5, z: 3 })).toBe(false);

    // A freshly thrown boomerang has px=x, pz=z, so it already hits a thug at spawn.
    const created = throwBoomerang({ x: 4, z: -2 });
    expect(created.px).toBe(4);
    expect(created.pz).toBe(-2);
    expect(boomerangHits(created, { x: 4, z: -1.5 })).toBe(true);
    expect(boomerangHits(created, { x: 4, z: 0 })).toBe(false);
  });

  it('detects a real stepped boomerang passing near a target on the way out and back', () => {
    const shot = throwBoomerang({ x: 0, z: 0, yaw: 0 });
    const outTarget = { x: 0.4, z: 8 };
    let hitOut = false;
    let switchFrame = -1;
    for (let i = 0; i < 19; i++) {
      const r = stepBoomerang(shot, 0.05, { x: 0, z: 0 });
      if (!hitOut && boomerangHits(shot, outTarget, BOOMERANG.HIT_RADIUS_THUG)) hitOut = true;
      if (r.phase === 'return' && switchFrame < 0) switchFrame = i;
    }
    expect(hitOut).toBe(true);
    expect(switchFrame).toBe(18); // 19th step (0-indexed 18) switches to return
    expect(shot.z).toBeGreaterThan(16);

    // A target well off the line is never hit during the same flight.
    const miss = throwBoomerang({ x: 0, z: 0, yaw: 0 });
    let missed = true;
    for (let i = 0; i < 18; i++) {
      stepBoomerang(miss, 0.05, { x: 0, z: 0 });
      if (boomerangHits(miss, { x: 4, z: 8 }, BOOMERANG.HIT_RADIUS_THUG)) missed = false;
    }
    expect(missed).toBe(true);

    // On the return leg the swept segment still catches a target near the path.
    const back = throwBoomerang({ x: 0, z: 0, yaw: 0, def: { range: 4, projectileSpeed: 17 } });
    const player = { x: 0, z: 0 };
    let hitBack = false;
    let sawReturn = false;
    for (let i = 0; i < 40; i++) {
      const r = stepBoomerang(back, 0.05, player);
      if (r.phase === 'return') sawReturn = true;
      if (sawReturn && boomerangHits(back, { x: 0.3, z: 2.0 }, BOOMERANG.HIT_RADIUS_THUG)) hitBack = true;
      if (r.phase === 'done') break;
    }
    expect(sawReturn).toBe(true);
    expect(hitBack).toBe(true);
    expect(back.caught).toBe(true);
  });

  it('returns false for malformed shots, targets or non-finite coordinates', () => {
    const shot = makeBoomerang({ px: 0, pz: 0, x: 10, z: 0 });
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
      expect(boomerangHits(shot, badTarget)).toBe(false);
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
      expect(boomerangHits(badShot, { x: 0, z: 0 })).toBe(false);
    }
  });
});

describe('trimBoomerangs', () => {
  it('deactivates the oldest active boomerangs beyond MAX_ACTIVE (2) and returns the same list', () => {
    const list = Array.from({ length: 5 }, (_, i) => makeBoomerang({ id: i }));
    const out = trimBoomerangs(list);
    expect(out).toBe(list);
    expect(list).toHaveLength(5);
    expect(list.map((s) => s.active)).toEqual([false, false, false, true, true]);
    expect(list.filter((s) => s.active).map((s) => s.id)).toEqual([3, 4]);
  });

  it('leaves lists at or under the limit untouched', () => {
    const list = Array.from({ length: BOOMERANG.MAX_ACTIVE }, () => makeBoomerang());
    trimBoomerangs(list);
    expect(list.every((s) => s.active === true)).toBe(true);
    const few = [makeBoomerang(), makeBoomerang()];
    trimBoomerangs(few, 5);
    expect(few.every((s) => s.active === true)).toBe(true);
    expect(trimBoomerangs([])).toEqual([]);
  });

  it('honours a custom max and only counts active boomerangs', () => {
    const list = Array.from({ length: 4 }, () => makeBoomerang());
    trimBoomerangs(list, 1);
    expect(list.map((s) => s.active)).toEqual([false, false, false, true]);

    // Caught / done boomerangs in the list do not consume a slot.
    const gap = [
      makeBoomerang({ id: 0 }),
      makeBoomerang({ id: 1, active: false, phase: 'done', caught: true }),
      makeBoomerang({ id: 2 }),
      makeBoomerang({ id: 3 }),
      makeBoomerang({ id: 4 }),
    ];
    trimBoomerangs(gap, 2);
    expect(gap.map((s) => s.active)).toEqual([false, false, false, true, true]);
    expect(gap.filter((s) => s.active).map((s) => s.id)).toEqual([3, 4]);
  });

  it('deactivates all active boomerangs when max is 0', () => {
    const list = [makeBoomerang(), makeBoomerang({ active: false }), makeBoomerang()];
    trimBoomerangs(list, 0);
    expect(list.every((s) => s.active === false)).toBe(true);
  });

  it('falls back to MAX_ACTIVE for invalid max and tolerates malformed entries', () => {
    for (const badMax of [NaN, Infinity, -Infinity, -1, '2', null, {}]) {
      const list = Array.from({ length: 4 }, () => makeBoomerang());
      trimBoomerangs(list, badMax);
      expect(list.filter((s) => s.active).length).toBe(2);
      expect(list[0].active).toBe(false);
      expect(list[1].active).toBe(false);
      expect(list[2].active).toBe(true);
      expect(list[3].active).toBe(true);
    }
    // undefined uses the default parameter (MAX_ACTIVE).
    const undef = Array.from({ length: 3 }, () => makeBoomerang());
    trimBoomerangs(undef, undefined);
    expect(undef.filter((s) => s.active).length).toBe(2);
    expect(undef[0].active).toBe(false);

    // Nulls / non-shots in the list are ignored and don't count as active.
    const dirty = [null, makeBoomerang({ id: 0 }), undefined, {}, makeBoomerang({ id: 1 }), makeBoomerang({ id: 2 })];
    expect(trimBoomerangs(dirty, 1)).toBe(dirty);
    expect(dirty[1].active).toBe(false);
    expect(dirty[4].active).toBe(false);
    expect(dirty[5].active).toBe(true);
  });

  it('returns non-array input untouched and never throws on frozen boomerangs', () => {
    for (const bad of [null, undefined, 'list', 42, {}, { 0: makeBoomerang() }]) {
      expect(trimBoomerangs(bad)).toBe(bad);
    }
    const frozen = Object.freeze(makeBoomerang({ id: 0 }));
    const list = [frozen, makeBoomerang({ id: 1 }), makeBoomerang({ id: 2 })];
    expect(() => trimBoomerangs(list, 1)).not.toThrow();
    expect(frozen.active).toBe(true); // cannot be mutated, trimming continues safely
    expect(list[1].active).toBe(false);
    expect(list[2].active).toBe(true);
  });
});
