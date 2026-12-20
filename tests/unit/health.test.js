import { describe, it, expect } from 'vitest';
import {
  PLAYER_MAX_HP,
  VITALITY_HP_PER_LEVEL,
  SHIELD_MAX,
  SHIELD_DURATION,
  DAMAGE,
} from '../../src/game/constants.js';
import {
  maxHpFor,
  createHealthState,
  applyDamage,
  healHp,
  grantShield,
  tickHealth,
  secondWindRevive,
  armorRatio,
  VITALITY_MAX_LEVEL,
  SECOND_WIND_HP,
  SECOND_WIND_INVULNERABLE,
} from '../../src/game/Health.js';

describe('health constants', () => {
  it('exposes sane 100 HP + shield + damage table values', () => {
    expect(PLAYER_MAX_HP).toBe(100);
    expect(VITALITY_HP_PER_LEVEL).toBe(20);
    expect(SHIELD_MAX).toBe(40);
    expect(SHIELD_DURATION).toBe(10);
    const keys = ['carHit', 'carHeavy', 'carVehicle', 'explosion', 'thug', 'police', 'hazard'];
    expect(Object.keys(DAMAGE).sort()).toEqual(keys.slice().sort());
    for (const k of keys) {
      expect(Number.isFinite(DAMAGE[k])).toBe(true);
      expect(DAMAGE[k]).toBeGreaterThanOrEqual(8);
      expect(DAMAGE[k]).toBeLessThanOrEqual(60);
    }
    // heavier hits hurt more
    expect(DAMAGE.carHeavy).toBeGreaterThan(DAMAGE.carHit);
    expect(DAMAGE.explosion).toBeGreaterThan(DAMAGE.carHeavy);
  });
});

describe('maxHpFor', () => {
  it('scales 100 → 160 across vitality levels 0..3', () => {
    expect(maxHpFor()).toBe(100);
    expect(maxHpFor(0)).toBe(100);
    expect(maxHpFor(1)).toBe(120);
    expect(maxHpFor(2)).toBe(140);
    expect(maxHpFor(3)).toBe(160);
    expect(VITALITY_MAX_LEVEL).toBe(3);
  });

  it('clamps and tolerates junk input', () => {
    expect(maxHpFor(-5)).toBe(100);
    expect(maxHpFor(99)).toBe(160);
    expect(maxHpFor(2.9)).toBe(140); // floor
    expect(maxHpFor(NaN)).toBe(100);
    expect(maxHpFor(undefined)).toBe(100);
    expect(maxHpFor('2')).toBe(140);
    expect(maxHpFor('nope')).toBe(100);
  });
});

describe('createHealthState', () => {
  it('starts full HP with an empty shield and no timers', () => {
    expect(createHealthState()).toEqual({ hp: 100, maxHp: 100, shieldHp: 0, shieldT: 0, invulnerable: 0 });
    expect(createHealthState(3)).toEqual({ hp: 160, maxHp: 160, shieldHp: 0, shieldT: 0, invulnerable: 0 });
  });
});

describe('applyDamage', () => {
  it('subtracts HP without mutating the input state', () => {
    const s = createHealthState();
    const res = applyDamage(s, 18);
    expect(res).toEqual({
      applied: true, absorbed: 0, hpLoss: 18, hp: 82, shieldHp: 0, shieldBroken: false, died: false,
    });
    expect(s.hp).toBe(100);
  });

  it('ignores damage while invulnerable unless forced', () => {
    const s = { ...createHealthState(), invulnerable: 1.2 };
    const blocked = applyDamage(s, DAMAGE.carHit);
    expect(blocked).toEqual({
      applied: false, absorbed: 0, hpLoss: 0, hp: 100, shieldHp: 0, shieldBroken: false, died: false,
    });
    // invulnerability still blocks lethal damage
    expect(applyDamage(s, 500).hp).toBe(100);
    // ignoreInvulnerable bypasses the window
    const forced = applyDamage(s, 18, { ignoreInvulnerable: true });
    expect(forced.applied).toBe(true);
    expect(forced.hp).toBe(82);
  });

  it('shield absorbs damage first and overflows to HP', () => {
    const s = { ...createHealthState(), shieldHp: SHIELD_MAX, shieldT: SHIELD_DURATION };
    // fully absorbed, shield survives
    const a = applyDamage(s, 12);
    expect(a).toEqual({
      applied: true, absorbed: 12, hpLoss: 0, hp: 100, shieldHp: 28, shieldBroken: false, died: false,
    });
    // exact break: 28 absorbed, 0 overflow, broken flag
    const b = applyDamage({ ...s, shieldHp: 28 }, 28);
    expect(b.absorbed).toBe(28);
    expect(b.hpLoss).toBe(0);
    expect(b.hp).toBe(100);
    expect(b.shieldHp).toBe(0);
    expect(b.shieldBroken).toBe(true);
    expect(b.died).toBe(false);
    // overflow: 30 dmg vs 20 shield → 20 absorbed, 10 to HP, broken
    const c = applyDamage({ ...s, shieldHp: 20 }, 30);
    expect(c).toEqual({
      applied: true, absorbed: 20, hpLoss: 10, hp: 90, shieldHp: 0, shieldBroken: true, died: false,
    });
  });

  it('lethal damage sets died and clamps HP at 0 (overkill)', () => {
    const s = { ...createHealthState(), hp: 30 };
    const exact = applyDamage(s, 30);
    expect(exact.hp).toBe(0);
    expect(exact.hpLoss).toBe(30);
    expect(exact.died).toBe(true);
    expect(exact.applied).toBe(true);
    const overkill = applyDamage({ ...createHealthState(), hp: 20 }, 999);
    expect(overkill.hp).toBe(0);
    expect(overkill.hpLoss).toBe(20);
    expect(overkill.died).toBe(true);
  });

  it('a broken shield does not prevent lethal HP overflow', () => {
    const s = { ...createHealthState(), hp: 10, shieldHp: 15 };
    const res = applyDamage(s, 40);
    expect(res.absorbed).toBe(15);
    expect(res.hpLoss).toBe(10);
    expect(res.hp).toBe(0);
    expect(res.shieldHp).toBe(0);
    expect(res.shieldBroken).toBe(true);
    expect(res.died).toBe(true);
  });

  it('zero / negative / NaN amounts are harmless no-ops', () => {
    const s = createHealthState();
    for (const amt of [0, -25, NaN, undefined, 'abc']) {
      const res = applyDamage(s, amt);
      expect(res).toEqual({
        applied: false, absorbed: 0, hpLoss: 0, hp: 100, shieldHp: 0, shieldBroken: false, died: false,
      });
    }
    // zero damage never breaks a shield
    const shielded = { ...s, shieldHp: 10 };
    const zero = applyDamage(shielded, 0);
    expect(zero.applied).toBe(false);
    expect(zero.shieldHp).toBe(10);
    expect(zero.shieldBroken).toBe(false);
  });

  it('handles an empty / malformed state', () => {
    const res = applyDamage({}, 10);
    expect(res.hp).toBe(0);
    expect(res.hpLoss).toBe(0);
    expect(res.died).toBe(true);
    expect(res.applied).toBe(false);
  });
});

describe('healHp', () => {
  it('heals up to maxHp and reports the actual amount', () => {
    const s = { ...createHealthState(), hp: 50 };
    expect(healHp(s, 20)).toEqual({ healed: 20, hp: 70 });
    expect(healHp(s, 999)).toEqual({ healed: 50, hp: 100 });
    expect(healHp(createHealthState(), 20)).toEqual({ healed: 0, hp: 100 });
    expect(healHp(s, 0)).toEqual({ healed: 0, hp: 50 });
    expect(healHp(s, -10)).toEqual({ healed: 0, hp: 50 });
    expect(healHp(s, NaN)).toEqual({ healed: 0, hp: 50 });
  });

  it('refuses to heal dead targets (hp <= 0)', () => {
    expect(healHp({ ...createHealthState(), hp: 0 }, 25)).toEqual({ healed: 0, hp: 0 });
    expect(healHp({ ...createHealthState(), hp: -5 }, 25)).toEqual({ healed: 0, hp: 0 });
  });

  it('respects a raised maxHp from Vitality', () => {
    const s = { ...createHealthState(3), hp: 150 };
    expect(healHp(s, 25)).toEqual({ healed: 10, hp: 160 });
  });
});

describe('grantShield + tickHealth', () => {
  it('grants a 40 HP shield for 10 s and refreshes without stacking', () => {
    const s = createHealthState();
    expect(grantShield(s)).toEqual({ shieldHp: SHIELD_MAX, shieldT: SHIELD_DURATION });
    // partial shield + timer: refreshed back to full pool and full duration
    expect(grantShield({ ...s, shieldHp: 15, shieldT: 3 })).toEqual({ shieldHp: 40, shieldT: 10 });
    // active longer timer is not shortened
    expect(grantShield({ ...s, shieldHp: 40, shieldT: 20 }, { duration: 10 })).toEqual({ shieldHp: 40, shieldT: 20 });
    // never exceeds the absorb cap
    expect(grantShield({ ...s, shieldHp: 40, shieldT: 10 })).toEqual({ shieldHp: 40, shieldT: 10 });
    // custom absorb / duration
    expect(grantShield(s, { absorb: 25, duration: 4 })).toEqual({ shieldHp: 25, shieldT: 4 });
  });

  it('tickHealth decrements timers and expires the shield at shieldT = 0', () => {
    const s = { ...createHealthState(), shieldHp: 40, shieldT: 10, invulnerable: 1.5 };
    const mid = tickHealth(s, 0.5);
    expect(mid).toEqual({ invulnerable: 1, shieldT: 9.5, shieldHp: 40, shieldExpired: false });
    // still active while timer > 0
    const almost = tickHealth({ shieldHp: 40, shieldT: 0.2, invulnerable: 0 }, 0.1);
    expect(almost).toEqual({ invulnerable: 0, shieldT: 0.1, shieldHp: 40, shieldExpired: false });
    // timer hits 0 → shield pool cleared + flagged
    const gone = tickHealth({ shieldHp: 40, shieldT: 0.2, invulnerable: 0.1 }, 0.3);
    expect(gone).toEqual({ invulnerable: 0, shieldT: 0, shieldHp: 0, shieldExpired: true });
  });

  it('tickHealth never goes negative and ignores expired/empty shields', () => {
    const res = tickHealth({ invulnerable: 0.1, shieldT: 0, shieldHp: 0 }, 5);
    expect(res).toEqual({ invulnerable: 0, shieldExpired: false, shieldHp: 0, shieldT: 0 });
    // broken shield (shieldHp 0, timer left) is not reported as expired again
    expect(tickHealth({ shieldHp: 0, shieldT: 4, invulnerable: 0 }, 5)).toEqual({
      invulnerable: 0, shieldT: 0, shieldHp: 0, shieldExpired: false,
    });
    // malformed input
    expect(tickHealth(null, 1)).toEqual({ invulnerable: 0, shieldT: 0, shieldHp: 0, shieldExpired: false });
    expect(tickHealth({ invulnerable: NaN, shieldT: 'x', shieldHp: undefined }, 1)).toEqual({
      invulnerable: 0, shieldT: 0, shieldHp: 0, shieldExpired: false,
    });
  });

  it('shield flow: absorb → overflow → break → timer expiry', () => {
    let s = { ...createHealthState(), shieldHp: 40, shieldT: 10 };
    const hit = applyDamage(s, 30);
    s = { ...s, hp: hit.hp, shieldHp: hit.shieldHp, shieldT: hit.shieldBroken ? 0 : s.shieldT };
    expect(s.shieldHp).toBe(10);
    const tick = tickHealth(s, 10);
    expect(tick.shieldExpired).toBe(true);
    expect(tick.shieldHp).toBe(0);
  });
});

describe('secondWindRevive', () => {
  it('revives a downed player with 1 HP and 3.2 s invulnerability', () => {
    const s = { ...createHealthState(), hp: 0 };
    expect(secondWindRevive(s)).toEqual({ hp: 1, invulnerable: SECOND_WIND_INVULNERABLE });
    expect(SECOND_WIND_HP).toBe(1);
    expect(SECOND_WIND_INVULNERABLE).toBeGreaterThanOrEqual(3);
    // keeps a longer existing invulnerability window
    expect(secondWindRevive({ ...s, invulnerable: 5 })).toEqual({ hp: 1, invulnerable: 5 });
    // negative / malformed hp counts as downed; no invulnerable field
    expect(secondWindRevive({ hp: -3 })).toEqual({ hp: 1, invulnerable: 3.2 });
    expect(secondWindRevive(null)).toEqual({ hp: 1, invulnerable: 3.2 });
  });

  it('does nothing when the player is still alive', () => {
    expect(secondWindRevive(createHealthState())).toBeNull();
    expect(secondWindRevive({ ...createHealthState(), hp: 1 })).toBeNull();
    expect(secondWindRevive({ hp: NaN })).toEqual({ hp: 1, invulnerable: 3.2 }); // NaN treated as downed
  });

  it('a revived player can take damage again after invulnerability ticks out', () => {
    const revived = secondWindRevive({ ...createHealthState(), hp: 0 });
    let s = { ...createHealthState(), ...revived };
    expect(applyDamage(s, 12).applied).toBe(false); // protected
    const tick = tickHealth({ ...s, shieldHp: 0, shieldT: 0 }, 4);
    s = { ...s, invulnerable: tick.invulnerable };
    const hit = applyDamage(s, 12);
    expect(hit.applied).toBe(true);
    expect(hit.hp).toBe(0);
    expect(hit.died).toBe(true);
  });
});

describe('armorRatio', () => {
  it('maps shieldHp onto a clamped 0..1 bar', () => {
    expect(armorRatio(createHealthState())).toBe(0);
    expect(armorRatio({ shieldHp: 20 })).toBeCloseTo(0.5, 5);
    expect(armorRatio({ shieldHp: 40 })).toBe(1);
    expect(armorRatio({ shieldHp: 99 })).toBe(1);
    expect(armorRatio({ shieldHp: -10 })).toBe(0);
    expect(armorRatio({ shieldHp: NaN })).toBe(0);
    expect(armorRatio(null)).toBe(0);
    expect(armorRatio({})).toBe(0);
  });
});
