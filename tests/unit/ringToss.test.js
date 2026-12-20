import { describe, it, expect } from 'vitest';
import {
  RING_TOSS,
  ringPos01,
  classifyRing,
  evaluateRing,
  settleRound,
  RingTossRound,
} from '../../src/game/RingToss.js';

describe('ring toss tuning table (4.7)', () => {
  it('exposes the documented costs, timing and prize table', () => {
    expect(RING_TOSS.cost).toBe(6);
    expect(RING_TOSS.rings).toBe(3);
    expect(RING_TOSS.duration).toBe(15);
    expect(RING_TOSS.speed).toBe(2.4);
    expect(RING_TOSS.perfect).toBe(0.06);
    expect(RING_TOSS.great).toBe(0.16);
    expect(RING_TOSS.good).toBe(0.30);
    expect(RING_TOSS.perfect).toBeLessThan(RING_TOSS.great);
    expect(RING_TOSS.great).toBeLessThan(RING_TOSS.good);
    expect(RING_TOSS.good).toBeLessThan(0.5);
    expect(RING_TOSS.prizes).toEqual({
      perfect: { id: 'perfect', label: '完美套中！', coins: 12, xp: 10, tier: 3 },
      great: { id: 'great', label: '漂亮！', coins: 6, xp: 6, tier: 2 },
      good: { id: 'good', label: '套中了', coins: 2, xp: 3, tier: 1 },
      miss: { id: 'miss', label: '脱靶了…', coins: 0, xp: 0, tier: 0 },
    });
    expect(RING_TOSS.allBonus).toEqual({ coins: 10, xp: 10 });
    // tiers are ordered miss < good < great < perfect with rising payouts
    expect(RING_TOSS.prizes.miss.tier).toBe(0);
    expect(RING_TOSS.prizes.perfect.tier).toBeGreaterThan(RING_TOSS.prizes.great.tier);
    expect(RING_TOSS.prizes.great.tier).toBeGreaterThan(RING_TOSS.prizes.good.tier);
    expect(RING_TOSS.prizes.good.tier).toBeGreaterThan(RING_TOSS.prizes.miss.tier);
    expect(RING_TOSS.prizes.perfect.coins).toBeGreaterThan(RING_TOSS.prizes.great.coins);
    expect(RING_TOSS.prizes.great.coins).toBeGreaterThan(RING_TOSS.prizes.good.coins);
    expect(RING_TOSS.prizes.good.coins).toBeGreaterThan(RING_TOSS.prizes.miss.coins);
    expect(RING_TOSS.prizes.perfect.xp).toBeGreaterThan(RING_TOSS.prizes.great.xp);
    expect(RING_TOSS.prizes.great.xp).toBeGreaterThan(RING_TOSS.prizes.good.xp);
    expect(RING_TOSS.prizes.good.xp).toBeGreaterThan(RING_TOSS.prizes.miss.xp);
  });
});

describe('ringPos01 (pure pointer swing)', () => {
  it('maps phase to a 0..1 swing centred on 0.5', () => {
    expect(ringPos01(0)).toBe(0.5);
    expect(ringPos01(Math.PI / 2)).toBe(1);
    expect(ringPos01(-Math.PI / 2)).toBe(0);
    expect(ringPos01(Math.PI)).toBeCloseTo(0.5, 12);
    expect(ringPos01(3 * Math.PI / 2)).toBeCloseTo(0, 12);
    expect(ringPos01(2 * Math.PI)).toBeCloseTo(0.5, 12);
    expect(ringPos01(-Math.PI)).toBeCloseTo(0.5, 12);
  });

  it('is periodic, symmetric and always stays within [0, 1]', () => {
    for (let p = 0; p <= 20; p += 0.13) {
      const v = ringPos01(p);
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(ringPos01(p + 2 * Math.PI)).toBeCloseTo(v, 12);
    }
    for (const p of [0, 0.7, 1.3, 2.5, -0.4]) {
      expect(ringPos01(p) + ringPos01(p + Math.PI)).toBeCloseTo(1, 12);
    }
  });

  it('treats invalid phases as 0 (centre 0.5)', () => {
    for (const bad of [NaN, Infinity, -Infinity, undefined, null, '1.57', {}, [], true]) {
      expect(ringPos01(bad)).toBe(0.5);
    }
  });
});

describe('classifyRing (pure tier lookup)', () => {
  it('uses inclusive boundaries 0.06 / 0.16 / 0.30', () => {
    expect(classifyRing(0)).toBe('perfect');
    expect(classifyRing(0.06)).toBe('perfect');
    expect(classifyRing(0.0600001)).toBe('great');
    expect(classifyRing(0.16)).toBe('great');
    expect(classifyRing(0.1600001)).toBe('good');
    expect(classifyRing(0.30)).toBe('good');
    expect(classifyRing(0.3000001)).toBe('miss');
    expect(classifyRing(0.5)).toBe('miss');
    expect(classifyRing(1)).toBe('miss');
  });

  it('normalises negative distances and never throws on junk input', () => {
    expect(classifyRing(-0.06)).toBe('perfect');
    expect(classifyRing(-0.5)).toBe('miss');
    for (const bad of [NaN, Infinity, -Infinity, undefined, null, '0.01', {}, []]) {
      expect(classifyRing(bad)).toBe('miss');
    }
  });
});

describe('evaluateRing (pure single-ring result)', () => {
  const expectResult = (pos, expected) => {
    const r = evaluateRing(pos);
    expect(r).toMatchObject(expected);
    return r;
  };

  it('returns fresh prize-shaped results for each tier', () => {
    const p = expectResult(0.5, { id: 'perfect', label: '完美套中！', coins: 12, xp: 10, tier: 3, landed: true });
    expect(p).toEqual({ id: 'perfect', label: '完美套中！', coins: 12, xp: 10, tier: 3, dist: 0, landed: true });
    expect(expectResult(0.55, { id: 'perfect', landed: true }).dist).toBeCloseTo(0.05, 12);
    expect(expectResult(0.45, { id: 'perfect', landed: true }).dist).toBeCloseTo(0.05, 12);

    const g = expectResult(0.6, { id: 'great', label: '漂亮！', coins: 6, xp: 6, tier: 2, landed: true });
    expect(g.dist).toBeCloseTo(0.1, 12);
    expectResult(0.4, { id: 'great', landed: true });

    const o = expectResult(0.75, { id: 'good', label: '套中了', coins: 2, xp: 3, tier: 1, landed: true });
    expect(o.dist).toBeCloseTo(0.25, 12);
    expectResult(0.25, { id: 'good', landed: true });

    const m = expectResult(0.95, { id: 'miss', label: '脱靶了…', coins: 0, xp: 0, tier: 0, landed: false });
    expect(m.dist).toBeCloseTo(0.45, 12);
    expectResult(1, { id: 'miss', landed: false });
    expectResult(0, { id: 'miss', landed: false });
  });

  it('honours a custom center', () => {
    expect(evaluateRing(0.2, 0.2)).toEqual({
      id: 'perfect', label: '完美套中！', coins: 12, xp: 10, tier: 3, dist: 0, landed: true,
    });
    const g = evaluateRing(0.3, 0.2);
    expect(g).toMatchObject({ id: 'great', landed: true });
    expect(g.dist).toBeCloseTo(0.1, 12);
    expect(evaluateRing(0.9, 0.2).id).toBe('miss');
    // invalid center falls back to the default 0.5
    expect(evaluateRing(0.5, NaN)).toEqual(evaluateRing(0.5));
    expect(evaluateRing(0.5, 'nope')).toEqual(evaluateRing(0.5));
  });

  it('handles non-numeric inputs safely and returns copies (table stays frozen)', () => {
    for (const bad of [NaN, undefined, null, '0.5', {}, [], Infinity, -Infinity, true]) {
      const r = evaluateRing(bad);
      expect(r.id).toBe('miss');
      expect(r.label).toBe('脱靶了…');
      expect(r.coins).toBe(0);
      expect(r.xp).toBe(0);
      expect(r.tier).toBe(0);
      expect(r.landed).toBe(false);
      expect(Number.isNaN(r.dist)).toBe(false);
      expect(r.dist).toBeGreaterThan(RING_TOSS.good);
    }
    const fresh = evaluateRing(0.5);
    expect(fresh).not.toBe(RING_TOSS.prizes.perfect);
    fresh.coins = 999;
    fresh.label = 'hacked';
    expect(RING_TOSS.prizes.perfect).toEqual({ id: 'perfect', label: '完美套中！', coins: 12, xp: 10, tier: 3 });
  });

  it('returns an independent mutable copy without touching RING_TOSS', () => {
    const r = evaluateRing(0.5);
    r.coins = 999;
    r.id = 'miss';
    r.landed = false;
    expect(RING_TOSS.prizes.perfect).toEqual({ id: 'perfect', label: '完美套中！', coins: 12, xp: 10, tier: 3 });
    expect(evaluateRing(0.5)).toEqual({
      id: 'perfect', label: '完美套中！', coins: 12, xp: 10, tier: 3, dist: 0, landed: true,
    });
  });
});

describe('settleRound (pure round payout)', () => {
  const P = evaluateRing(0.5); // perfect
  const G = evaluateRing(0.6); // great
  const O = evaluateRing(0.75); // good
  const M = evaluateRing(0.95); // miss

  it('settles an empty or non-array round as all zeros / none', () => {
    const zero = {
      landed: 0, perfects: 0, misses: 0, coins: 0, xp: 0,
      allBonus: false, bonusCoins: 0, bonusXp: 0, tierId: 'none', title: '再接再厉！',
    };
    expect(settleRound()).toEqual(zero);
    expect(settleRound([])).toEqual(zero);
    expect(settleRound(null)).toEqual(zero);
    expect(settleRound('nope')).toEqual(zero);
    expect(settleRound(undefined)).toEqual(zero);
  });

  it('all misses pay nothing and rank as none', () => {
    expect(settleRound([M, M, M])).toEqual({
      landed: 0, perfects: 0, misses: 3, coins: 0, xp: 0,
      allBonus: false, bonusCoins: 0, bonusXp: 0, tierId: 'none', title: '再接再厉！',
    });
  });

  it('mixed rounds sum prizes, pick the best tier and skip the bonus', () => {
    expect(settleRound([P, G, M])).toEqual({
      landed: 2, perfects: 1, misses: 1, coins: 18, xp: 16,
      allBonus: false, bonusCoins: 0, bonusXp: 0, tierId: 'perfect', title: '完美手感！',
    });
    expect(settleRound([G, O, M])).toEqual({
      landed: 2, perfects: 0, misses: 1, coins: 8, xp: 9,
      allBonus: false, bonusCoins: 0, bonusXp: 0, tierId: 'great', title: '漂亮的一局！',
    });
    expect(settleRound([O, M, M])).toEqual({
      landed: 1, perfects: 0, misses: 2, coins: 2, xp: 3,
      allBonus: false, bonusCoins: 0, bonusXp: 0, tierId: 'good', title: '小有收获！',
    });
    // tier precedence: perfect > great > good within the same round
    expect(settleRound([G, P]).tierId).toBe('perfect');
    expect(settleRound([O, G]).tierId).toBe('great');
    expect(settleRound([M, O]).tierId).toBe('good');
  });

  it('awards the allBonus jackpot when exactly 3 rings all land', () => {
    // 3 perfects: 36 + 10 coins, 30 + 10 XP
    expect(settleRound([P, P, P])).toEqual({
      landed: 3, perfects: 3, misses: 0, coins: 46, xp: 40,
      allBonus: true, bonusCoins: 10, bonusXp: 10, tierId: 'jackpot', title: '三环全中！',
    });
    // 3 goods still reach jackpot (all landed) with coins/xp including bonus
    expect(settleRound([O, O, O])).toEqual({
      landed: 3, perfects: 0, misses: 0, coins: 16, xp: 19,
      allBonus: true, bonusCoins: 10, bonusXp: 10, tierId: 'jackpot', title: '三环全中！',
    });
    // mix of landed tiers: 12 + 2 + 2 + 10 coins, 10 + 3 + 3 + 10 XP
    expect(settleRound([P, O, O])).toEqual({
      landed: 3, perfects: 1, misses: 0, coins: 26, xp: 26,
      allBonus: true, bonusCoins: 10, bonusXp: 10, tierId: 'jackpot', title: '三环全中！',
    });
    expect(settleRound([P, G, O]).coins).toBe(12 + 6 + 2 + 10);
    expect(settleRound([P, G, O]).xp).toBe(10 + 6 + 3 + 10);
    // 2/3 landed does NOT trigger the jackpot
    const twoLanded = settleRound([P, G, M]);
    expect(twoLanded.allBonus).toBe(false);
    expect(twoLanded.bonusCoins).toBe(0);
    expect(twoLanded.bonusXp).toBe(0);
    expect(twoLanded.tierId).toBe('perfect');
  });

  it('does not award the bonus when throws.length is not exactly 3', () => {
    const two = settleRound([P, P]);
    expect(two.landed).toBe(2);
    expect(two.allBonus).toBe(false);
    expect(two.bonusCoins).toBe(0);
    expect(two.coins).toBe(24);
    expect(two.xp).toBe(20);
    expect(two.tierId).toBe('perfect');

    const four = settleRound([O, O, O, O]);
    expect(four.landed).toBe(4);
    expect(four.misses).toBe(0);
    expect(four.allBonus).toBe(false);
    expect(four.bonusCoins).toBe(0);
    expect(four.bonusXp).toBe(0);
    expect(four.coins).toBe(8);
    expect(four.xp).toBe(12);
    expect(four.tierId).toBe('good');

    const fourMixed = settleRound([G, G, G, G]);
    expect(fourMixed.landed).toBe(4);
    expect(fourMixed.allBonus).toBe(false);
    expect(fourMixed.tierId).toBe('great');
  });

  it('looks payouts up from the prize table by id and treats malformed throws as misses', () => {
    // minimal fixtures (id only) still pay from the canonical prize table
    expect(settleRound([{ id: 'good' }, { id: 'good' }, { id: 'good' }])).toMatchObject({
      landed: 3, coins: 16, xp: 19, allBonus: true, tierId: 'jackpot',
    });
    for (const bad of [null, undefined, {}, { id: 'bogus' }, { id: 'toString' }, 'perfect', 42]) {
      const s = settleRound([P, P, bad]);
      expect(s.landed).toBe(2);
      expect(s.perfects).toBe(2);
      expect(s.misses).toBe(1);
      expect(s.allBonus).toBe(false);
      expect(s.coins).toBe(24);
      expect(s.tierId).toBe('perfect');
    }
  });

  it('is pure: does not mutate the throws array or its entries', () => {
    const throws = [P, G, M];
    const before = JSON.stringify(throws);
    settleRound(throws);
    expect(JSON.stringify(throws)).toBe(before);
    expect(throws.length).toBe(3);
    expect(throws.map((t) => t.id)).toEqual(['perfect', 'great', 'miss']);
  });
});

describe('RingTossRound state machine', () => {
  it('starts idle with zeroed state and inert methods', () => {
    const r = new RingTossRound();
    expect(r.active).toBe(false);
    expect(r.ringsLeft).toBe(0);
    expect(r.timeLeft).toBe(0);
    expect(r.phase).toBe(0);
    expect(r.throws).toEqual([]);
    expect(r.last).toBeNull();
    expect(r.throwCooldown).toBe(0);
    expect(r.pos01()).toBe(0.5);
    expect(r.hudInfo()).toBeNull();
    expect(r.throwRing()).toBeNull();
    expect(r.finish()).toBeNull();
    expect(r.update(1)).toEqual({ expired: false, summary: null });
    // idle updates never mutate the clock / phase
    expect(r.timeLeft).toBe(0);
    expect(r.phase).toBe(0);
    expect(() => r.cancel()).not.toThrow();
    expect(r.active).toBe(false);
  });

  it('start() resets every field and returns this', () => {
    const r = new RingTossRound();
    expect(r.start()).toBe(r);
    expect(r.active).toBe(true);
    expect(r.ringsLeft).toBe(RING_TOSS.rings);
    expect(r.timeLeft).toBe(RING_TOSS.duration);
    expect(r.phase).toBe(0);
    expect(r.throws).toEqual([]);
    expect(r.last).toBeNull();
    expect(r.throwCooldown).toBe(0);

    // can restart after a finished round with a fresh throws array
    const oldThrows = r.throws;
    r.phase = 0;
    r.throwRing();
    r.cancel();
    expect(r.start()).toBe(r);
    expect(r.active).toBe(true);
    expect(r.ringsLeft).toBe(RING_TOSS.rings);
    expect(r.timeLeft).toBe(RING_TOSS.duration);
    expect(r.throws).toEqual([]);
    expect(r.throws).not.toBe(oldThrows);
    expect(r.last).toBeNull();
    expect(r.throwCooldown).toBe(0);
  });

  it('update() advances the clock, pointer phase and cooldown', () => {
    const r = new RingTossRound();
    r.start();
    expect(r.update(0.25)).toEqual({ expired: false, summary: null });
    expect(r.active).toBe(true);
    expect(r.timeLeft).toBeCloseTo(14.75, 12);
    expect(r.phase).toBeCloseTo(RING_TOSS.speed * 0.25, 12);
    expect(r.pos01()).toBeCloseTo(ringPos01(0.6), 12);
    expect(r.pos01()).toBeCloseTo(0.5 + 0.5 * Math.sin(0.6), 12);

    // pointer sweeps back and forth across the bar over time
    const seen = [];
    for (let i = 0; i < 30; i++) {
      r.update(0.05);
      seen.push(r.pos01());
    }
    expect(Math.max(...seen)).toBeGreaterThan(0.9);
    expect(Math.min(...seen)).toBeLessThan(0.1);

    // throwCooldown counts down and clamps at 0
    r.throwCooldown = 0.5;
    r.update(0.2);
    expect(r.throwCooldown).toBeCloseTo(0.3, 12);
    r.update(0.45);
    expect(r.throwCooldown).toBe(0);
    r.update(0.45);
    expect(r.throwCooldown).toBe(0);
  });

  it('update() treats invalid or negative dt as 0', () => {
    const r = new RingTossRound();
    r.start();
    r.update(0.5);
    r.throwCooldown = 0.4;
    const snap = { timeLeft: r.timeLeft, phase: r.phase, throwCooldown: r.throwCooldown };
    for (const bad of [NaN, undefined, null, 'x', {}, [], Infinity, -Infinity, -1, -0.5]) {
      expect(r.update(bad)).toEqual({ expired: false, summary: null });
      expect(r.active).toBe(true);
      expect(r.timeLeft).toBe(snap.timeLeft);
      expect(r.phase).toBe(snap.phase);
      expect(r.throwCooldown).toBe(snap.throwCooldown);
    }
    // zero dt is a no-op
    expect(r.update(0)).toEqual({ expired: false, summary: null });
    expect(r.timeLeft).toBe(snap.timeLeft);
    expect(r.phase).toBe(snap.phase);
  });

  it('throwRing() evaluates the pointer, counts rings and ends on the 3rd throw', () => {
    const r = new RingTossRound();
    r.start();

    // phase 0 → pointer at centre (0.5) → perfect
    r.phase = 0;
    const t1 = r.throwRing();
    expect(t1).toMatchObject({
      id: 'perfect', label: '完美套中！', coins: 12, xp: 10, tier: 3, landed: true,
      done: false, summary: null,
    });
    expect(t1.dist).toBe(0);
    expect(r.active).toBe(true);
    expect(r.ringsLeft).toBe(2);
    expect(r.throws.length).toBe(1);
    expect(r.last).toMatchObject({ id: 'perfect', label: '完美套中！', tier: 3 });
    expect(r.last).toEqual(r.throws[0]);

    // phase +π/2 → pointer at 1 → dist 0.5 → miss
    r.phase = Math.PI / 2;
    const t2 = r.throwRing();
    expect(t2).toMatchObject({ id: 'miss', label: '脱靶了…', coins: 0, xp: 0, tier: 0, landed: false, done: false, summary: null });
    expect(t2.dist).toBeCloseTo(0.5, 12);
    expect(r.active).toBe(true);
    expect(r.ringsLeft).toBe(1);
    expect(r.throws.length).toBe(2);

    // phase -π/2 → pointer at 0 → dist 0.5 → miss; final ring ends the round
    r.phase = -Math.PI / 2;
    const t3 = r.throwRing();
    expect(t3).toMatchObject({ id: 'miss', landed: false, done: true });
    expect(t3.summary).toEqual({
      landed: 1, perfects: 1, misses: 2, coins: 12, xp: 10,
      allBonus: false, bonusCoins: 0, bonusXp: 0, tierId: 'perfect', title: '完美手感！',
    });
    expect(r.active).toBe(false);
    expect(r.ringsLeft).toBe(0);
    expect(r.throws.map((x) => x.id)).toEqual(['perfect', 'miss', 'miss']);
    expect(r.last.id).toBe('miss');

    // round is over: no more throws, no double settlement, no expiry
    expect(r.throwRing()).toBeNull();
    expect(r.finish()).toBeNull();
    expect(r.update(5)).toEqual({ expired: false, summary: null });
    expect(r.hudInfo()).toBeNull();
    expect(r.ringsLeft).toBe(0);
  });

  it('three landed rings settle as the jackpot with the all-landed bonus', () => {
    const r = new RingTossRound();
    r.start();
    r.phase = 0;
    expect(r.throwRing().done).toBe(false);
    r.phase = 0;
    expect(r.throwRing().done).toBe(false);
    r.phase = 0;
    const last = r.throwRing();
    expect(last.done).toBe(true);
    expect(last).toMatchObject({ id: 'perfect', landed: true });
    expect(last.summary).toEqual({
      landed: 3, perfects: 3, misses: 0, coins: 46, xp: 40,
      allBonus: true, bonusCoins: 10, bonusXp: 10, tierId: 'jackpot', title: '三环全中！',
    });
    expect(r.active).toBe(false);
    expect(r.finish()).toBeNull();
    expect(r.throwRing()).toBeNull();
  });

  it('mixes great / good tiers through real pointer phases', () => {
    const r = new RingTossRound();
    r.start();
    r.phase = Math.PI / 6; // ringPos01 = 0.75 → dist 0.25 → good
    expect(r.throwRing().id).toBe('good');
    r.phase = Math.asin(0.2); // ringPos01 = 0.6 → dist 0.1 → great
    const second = r.throwRing();
    expect(second.id).toBe('great');
    expect(second.id).toBe(evaluateRing(ringPos01(r.phase)).id);
    r.phase = 0; // ringPos01 = 0.5 → perfect
    const last = r.throwRing();
    expect(last.done).toBe(true);
    expect(last.id).toBe('perfect');
    expect(last.summary).toEqual({
      landed: 3, perfects: 1, misses: 0, coins: 30, xp: 29,
      allBonus: true, bonusCoins: 10, bonusXp: 10, tierId: 'jackpot', title: '三环全中！',
    });
  });

  it('throwRing() ignores and never modifies throwCooldown', () => {
    const r = new RingTossRound();
    r.start();
    r.throwCooldown = 0.5;
    const t = r.throwRing();
    expect(t).not.toBeNull();
    expect(r.throwCooldown).toBe(0.5);
  });

  it('finish() settles early throws once and returns null when inactive', () => {
    const r = new RingTossRound();
    r.start();
    r.phase = 0;
    r.throwRing();
    const summary = r.finish();
    expect(summary).toEqual({
      landed: 1, perfects: 1, misses: 0, coins: 12, xp: 10,
      allBonus: false, bonusCoins: 0, bonusXp: 0, tierId: 'perfect', title: '完美手感！',
    });
    expect(r.active).toBe(false);
    expect(r.finish()).toBeNull();
    expect(r.throwRing()).toBeNull();
    expect(r.update(1)).toEqual({ expired: false, summary: null });
    expect(r.hudInfo()).toBeNull();

    // finishing before any throw yields a zeroed summary (no award)
    const r2 = new RingTossRound();
    r2.start();
    expect(r2.finish()).toEqual({
      landed: 0, perfects: 0, misses: 0, coins: 0, xp: 0,
      allBonus: false, bonusCoins: 0, bonusXp: 0, tierId: 'none', title: '再接再厉！',
    });
    expect(r2.active).toBe(false);
  });

  it('cancel() aborts silently without paying out', () => {
    const r = new RingTossRound();
    r.start();
    r.phase = 0;
    r.throwRing();
    expect(r.cancel()).toBeUndefined();
    expect(r.active).toBe(false);
    expect(r.finish()).toBeNull();
    expect(r.throwRing()).toBeNull();
    expect(r.update(1)).toEqual({ expired: false, summary: null });
    expect(r.hudInfo()).toBeNull();
    // cancelling again is harmless
    expect(() => r.cancel()).not.toThrow();
    expect(r.active).toBe(false);
  });

  it('expires once when the clock runs out and reports the throws made', () => {
    const r = new RingTossRound();
    r.start();
    r.phase = 0;
    r.throwRing(); // perfect
    r.phase = 0.6; // ringPos01 ≈ 0.782 → dist ≈ 0.282 → good
    expect(r.throwRing().id).toBe('good');

    const mid = r.update(RING_TOSS.duration - 1);
    expect(mid).toEqual({ expired: false, summary: null });
    expect(r.active).toBe(true);
    expect(r.timeLeft).toBeCloseTo(1, 12);

    const expired = r.update(1);
    expect(expired.expired).toBe(true);
    expect(expired.summary).toEqual({
      landed: 2, perfects: 1, misses: 0, coins: 14, xp: 13,
      allBonus: false, bonusCoins: 0, bonusXp: 0, tierId: 'perfect', title: '完美手感！',
    });
    expect(r.active).toBe(false);
    expect(r.timeLeft).toBe(0);

    // only fires once
    expect(r.update(1)).toEqual({ expired: false, summary: null });
    expect(r.update(100)).toEqual({ expired: false, summary: null });
    expect(r.finish()).toBeNull();
    expect(r.throwRing()).toBeNull();
    expect(r.hudInfo()).toBeNull();
  });

  it('expires exactly at the limit even with no throws (zeroed summary)', () => {
    const r = new RingTossRound();
    r.start();
    expect(r.update(0)).toEqual({ expired: false, summary: null });
    const res = r.update(RING_TOSS.duration);
    expect(res.expired).toBe(true);
    expect(res.summary).toEqual({
      landed: 0, perfects: 0, misses: 0, coins: 0, xp: 0,
      allBonus: false, bonusCoins: 0, bonusXp: 0, tierId: 'none', title: '再接再厉！',
    });
    expect(r.active).toBe(false);

    // a round whose 3 rings were already thrown never "expires" afterwards
    const r2 = new RingTossRound();
    r2.start();
    for (let i = 0; i < 3; i++) {
      r2.phase = 0;
      r2.throwRing();
    }
    expect(r2.active).toBe(false);
    expect(r2.update(20)).toEqual({ expired: false, summary: null });
  });

  it('hudInfo() exposes the documented payload only while active', () => {
    const r = new RingTossRound();
    expect(r.hudInfo()).toBeNull();
    r.start();
    expect(r.hudInfo()).toEqual({
      id: 'ringToss',
      name: '幸运套圈',
      pos01: 0.5,
      ringsLeft: 3,
      rings: 3,
      timeLeft: 15,
      timer: '⏱ 15s',
      warn: false,
      last: null,
      throws: [],
    });

    r.update(0.25); // timeLeft 14.75 → ceil 15
    let h = r.hudInfo();
    expect(h.pos01).toBeCloseTo(ringPos01(0.6), 12);
    expect(h.timeLeft).toBeCloseTo(14.75, 12);
    expect(h.timer).toBe('⏱ 15s');
    expect(h.warn).toBe(false);

    r.update(0.6); // timeLeft 14.15 → ceil 15
    expect(r.hudInfo().timer).toBe('⏱ 15s');
    r.update(0.3); // timeLeft 13.85 → ceil 14
    expect(r.hudInfo().timer).toBe('⏱ 14s');

    // warn turns on at <= 5 s (boundary inclusive) and persists below it
    r.start();
    r.update(10);
    h = r.hudInfo();
    expect(h.timeLeft).toBeCloseTo(5, 12);
    expect(h.timer).toBe('⏱ 5s');
    expect(h.warn).toBe(true);
    r.update(0.01); // 4.99 → ceil 5
    h = r.hudInfo();
    expect(h.timer).toBe('⏱ 5s');
    expect(h.warn).toBe(true);
    r.update(4); // 0.99 → ceil 1
    h = r.hudInfo();
    expect(h.timeLeft).toBeCloseTo(0.99, 12);
    expect(h.timer).toBe('⏱ 1s');
    expect(h.warn).toBe(true);
    expect(r.active).toBe(true);
  });

  it('hudInfo() reports remaining rings, throws and the last result snapshot', () => {
    const r = new RingTossRound();
    r.start();
    r.phase = 0;
    r.throwRing();
    let h = r.hudInfo();
    expect(h.ringsLeft).toBe(2);
    expect(h.throws).toEqual(['perfect']);
    expect(h.last).toEqual({ id: 'perfect', label: '完美套中！', tier: 3 });
    expect(Object.keys(h.last).sort()).toEqual(['id', 'label', 'tier']);
    // last is a snapshot copy, not the stored result object
    h.last.id = 'hacked';
    expect(r.last.id).toBe('perfect');

    r.phase = Math.PI / 2;
    r.throwRing();
    h = r.hudInfo();
    expect(h.ringsLeft).toBe(1);
    expect(h.throws).toEqual(['perfect', 'miss']);
    expect(h.last).toEqual({ id: 'miss', label: '脱靶了…', tier: 0 });
    expect(h.throws).not.toBe(r.throws);

    r.phase = 0;
    r.throwRing();
    expect(r.hudInfo()).toBeNull();
  });
});
