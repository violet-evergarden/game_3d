import { describe, it, expect } from 'vitest';
import {
  STUNT_CHALLENGE, trickChallengePoints, challengeTier, StuntChallengeState,
} from '../../src/game/StuntChallenge.js';
import { trickLabel } from '../../src/game/Stunts.js';

const TIER = Object.fromEntries(STUNT_CHALLENGE.tiers.map((t) => [t.id, t]));

describe('stunt challenge config & pure helpers (4.7)', () => {
  it('exposes the beach challenge contract (60 s, spot, start, tiers, points)', () => {
    expect(STUNT_CHALLENGE).toMatchObject({
      id: 'beach_stunt',
      name: '海滩特技挑战',
      duration: 60,
      spot: { x: 294.8, z: 180.4, r: 2.5 },
      start: { x: 291.5, z: 182.8, yaw: Math.PI },
      points: { spin: 1, flip: 3, comboBonus: 2 },
    });
    expect(STUNT_CHALLENGE.tiers).toEqual([
      { id: 'gold', name: '金牌', min: 32, coins: 300, xp: 150, color: 0xffd447 },
      { id: 'silver', name: '银牌', min: 20, coins: 120, xp: 60, color: 0xcfd8e3 },
      { id: 'bronze', name: '铜牌', min: 10, coins: 40, xp: 20, color: 0xd98b4a },
    ]);
  });

  it('trickChallengePoints: zero / single tricks / combo bonus', () => {
    expect(trickChallengePoints()).toEqual({ points: 0, label: '' });
    expect(trickChallengePoints({})).toEqual({ points: 0, label: '' });
    expect(trickChallengePoints({ spins: 0, flips: 0 })).toEqual({ points: 0, label: '' });

    // pure spins: 1 point each; 2+ actions in one landing also earn the +2 combo bonus
    expect(trickChallengePoints({ spins: 1 })).toEqual({ points: 1, label: '360° 转体' });
    expect(trickChallengePoints({ spins: 2 })).toEqual({ points: 4, label: '720° 转体' });
    expect(trickChallengePoints({ spins: 3 })).toEqual({ points: 5, label: '1080° 转体' });

    // pure backflips: 3 points each (+2 combo bonus from the 2nd trick on)
    expect(trickChallengePoints({ flips: 1 })).toEqual({ points: 3, label: '后空翻' });
    expect(trickChallengePoints({ flips: 2 })).toEqual({ points: 8, label: '2 周后空翻' });
    expect(trickChallengePoints({ flips: 3 })).toEqual({ points: 11, label: '3 周后空翻' });

    // 2+ tricks in one landing: +2 combo bonus
    expect(trickChallengePoints({ spins: 1, flips: 1 })).toEqual({ points: 6, label: '360° 转体 + 后空翻' });
    expect(trickChallengePoints({ spins: 2, flips: 1 })).toEqual({ points: 7, label: '720° 转体 + 后空翻' });
    expect(trickChallengePoints({ spins: 1, flips: 2 })).toEqual({ points: 9, label: '360° 转体 + 2 周后空翻' });
    expect(trickChallengePoints({ spins: 2, flips: 2 })).toEqual({ points: 10, label: '720° 转体 + 2 周后空翻' });
    // combo bonus is flat (+2), not per extra trick: 3+3 tricks → 3*1 + 3*3 + 2 = 14
    expect(trickChallengePoints({ spins: 3, flips: 3 })).toEqual({ points: 14, label: '1080° 转体 + 3 周后空翻' });

    // labels match the Stunts.trickLabel style
    expect(trickChallengePoints({ spins: 2, flips: 1 }).label).toBe(trickLabel(2, 1));
    expect(trickChallengePoints({ flips: 2 }).label).toBe(trickLabel(0, 2));

    // invalid / negative values are sanitised away
    expect(trickChallengePoints({ spins: -2, flips: NaN })).toEqual({ points: 0, label: '' });
    expect(trickChallengePoints({ spins: Infinity })).toEqual({ points: 0, label: '' });
    expect(trickChallengePoints({ spins: 1.9 })).toEqual({ points: 1, label: '360° 转体' });
  });

  it('challengeTier matches medals from high to low, inclusive at each boundary', () => {
    expect(challengeTier(32)).toBe(TIER.gold);
    expect(challengeTier(33)).toBe(TIER.gold);
    expect(challengeTier(100)).toBe(TIER.gold);

    expect(challengeTier(31)).toBe(TIER.silver);
    expect(challengeTier(31.9)).toBe(TIER.silver);
    expect(challengeTier(20)).toBe(TIER.silver);
    expect(challengeTier(25)).toBe(TIER.silver);

    expect(challengeTier(19)).toBe(TIER.bronze);
    expect(challengeTier(10)).toBe(TIER.bronze);
    expect(challengeTier(15)).toBe(TIER.bronze);

    expect(challengeTier(9)).toBeNull();
    expect(challengeTier(9.99)).toBeNull();
    expect(challengeTier(0)).toBeNull();
    expect(challengeTier(-10)).toBeNull();
    expect(challengeTier(NaN)).toBeNull();
    expect(challengeTier(undefined)).toBeNull();
  });

  it('tier rewards match the design targets', () => {
    expect(TIER.gold).toMatchObject({ min: 32, coins: 300, xp: 150, name: '金牌' });
    expect(TIER.silver).toMatchObject({ min: 20, coins: 120, xp: 60, name: '银牌' });
    expect(TIER.bronze).toMatchObject({ min: 10, coins: 40, xp: 20, name: '铜牌' });
  });
});

describe('StuntChallengeState', () => {
  it('starts idle with zeroed stats and ignores input before start()', () => {
    const st = new StuntChallengeState();
    expect(st.active).toBe(false);
    expect(st.timeLeft).toBe(0);
    expect(st.score).toBe(0);
    expect(st.spins).toBe(0);
    expect(st.flips).toBe(0);
    expect(st.landings).toBe(0);
    expect(st.combos).toBe(0);
    expect(st.bestCombo).toBe(0);
    expect(st.lastPoints).toBe(0);

    expect(st.addTrick({ spins: 2, flips: 1 })).toBeNull();
    expect(st.update(5)).toEqual({ ended: false, result: null });
    expect(st.hudInfo()).toBeNull();

    const res = st.evaluate();
    expect(res).toMatchObject({
      score: 0, spins: 0, flips: 0, landings: 0, combos: 0, bestCombo: 0,
      tier: null, tierId: 'none', name: '未获奖', coins: 0, xp: 0,
    });
  });

  it('start() resets all counters and hudInfo mirrors the race tracker shape', () => {
    const st = new StuntChallengeState();
    st.start();
    expect(st.active).toBe(true);
    expect(st.timeLeft).toBe(60);
    expect(st.hudInfo()).toEqual({
      id: 'stuntChallenge',
      name: '海滩特技挑战',
      step: '转体 0 · 后空翻 0 · 落地 0',
      progressText: '0 / 32 分',
      progress01: 0,
      timeLeft: 60,
      timer: '⏱ 60s',
      warn: false,
      rank: '0 分',
      color: '#fb923c',
    });
  });

  it('addTrick accumulates score/spins/flips/landings and tracks combos + bestCombo', () => {
    const st = new StuntChallengeState();
    st.start();

    // zero-trick landing → null, nothing accumulates
    expect(st.addTrick()).toBeNull();
    expect(st.addTrick({})).toBeNull();
    expect(st.addTrick({ spins: 0, flips: 0 })).toBeNull();
    expect(st.landings).toBe(0);
    expect(st.lastPoints).toBe(0);

    // single spin: 1 point, not a combo
    expect(st.addTrick({ spins: 1 })).toEqual({ points: 1, label: '360° 转体', total: 1, lastPoints: 1 });
    expect(st).toMatchObject({ score: 1, spins: 1, flips: 0, landings: 1, combos: 0, bestCombo: 0, lastPoints: 1 });

    // single backflip: 3 points
    expect(st.addTrick({ flips: 1 })).toEqual({ points: 3, label: '后空翻', total: 4, lastPoints: 3 });
    expect(st).toMatchObject({ score: 4, spins: 1, flips: 1, landings: 2, combos: 0, bestCombo: 0, lastPoints: 3 });

    // 2-trick combo: 1 + 3 + 2 bonus = 6
    expect(st.addTrick({ spins: 1, flips: 1 })).toEqual({ points: 6, label: '360° 转体 + 后空翻', total: 10, lastPoints: 6 });
    expect(st).toMatchObject({ score: 10, spins: 2, flips: 2, landings: 3, combos: 1, bestCombo: 2, lastPoints: 6 });

    // 3-trick combo: 2 + 3 + 2 bonus = 7 → raises bestCombo to 3
    expect(st.addTrick({ spins: 2, flips: 1 })).toEqual({ points: 7, label: '720° 转体 + 后空翻', total: 17, lastPoints: 7 });
    expect(st).toMatchObject({ score: 17, spins: 4, flips: 3, landings: 4, combos: 2, bestCombo: 3, lastPoints: 7 });

    // smaller combo afterwards: combos grows, bestCombo keeps the max
    expect(st.addTrick({ spins: 1, flips: 1 })).toEqual({ points: 6, label: '360° 转体 + 后空翻', total: 23, lastPoints: 6 });
    expect(st).toMatchObject({ score: 23, spins: 5, flips: 4, landings: 5, combos: 3, bestCombo: 3, lastPoints: 6 });

    const hud = st.hudInfo();
    expect(hud).toMatchObject({
      step: '转体 5 · 后空翻 4 · 落地 5',
      progressText: '23 / 32 分',
      progress01: 23 / 32,
      rank: '23 分',
      warn: false,
    });
  });

  it('countdown: decrements with dt, ignores invalid dt, warns at <= 10 s', () => {
    const st = new StuntChallengeState();
    st.start();

    expect(st.update(10)).toEqual({ ended: false, result: null });
    expect(st.timeLeft).toBe(50);

    // invalid dt values count as 0
    for (const bad of [NaN, -5, Infinity, -Infinity, undefined, 'abc']) {
      expect(st.update(bad)).toEqual({ ended: false, result: null });
      expect(st.timeLeft).toBe(50);
    }
    expect(st.update(0)).toEqual({ ended: false, result: null });
    expect(st.timeLeft).toBe(50);

    st.update(39); // 11 s left
    expect(st.timeLeft).toBe(11);
    expect(st.hudInfo()).toMatchObject({ timeLeft: 11, timer: '⏱ 11s', warn: false });

    st.update(1); // exactly 10 s left → warn
    expect(st.timeLeft).toBe(10);
    expect(st.hudInfo()).toMatchObject({ timeLeft: 10, timer: '⏱ 10s', warn: true });

    st.update(9.2); // ~0.8 s left → ceil displays 1 s
    expect(st.active).toBe(true);
    expect(st.hudInfo().timer).toBe('⏱ 1s');
    expect(st.hudInfo().warn).toBe(true);

    const out = st.update(0.9); // crosses 0 → ends this run
    expect(out.ended).toBe(true);
    expect(st.active).toBe(false);
    expect(st.timeLeft).toBe(0);
    expect(st.hudInfo()).toBeNull();
  });

  it('ends exactly once and returns the bronze medal for 16 points', () => {
    const st = new StuntChallengeState();
    st.start();
    st.addTrick({ spins: 2, flips: 2 }); // 10
    st.addTrick({ spins: 1, flips: 1 }); // 6 → 16

    expect(st.update(20).ended).toBe(false);
    const out = st.update(40); // 60 s elapsed
    expect(out.ended).toBe(true);
    expect(st.active).toBe(false);
    expect(st.timeLeft).toBe(0);
    expect(out.result).toEqual({
      score: 16,
      spins: 3,
      flips: 3,
      landings: 2,
      combos: 2,
      bestCombo: 4,
      tier: TIER.bronze,
      tierId: 'bronze',
      name: '铜牌',
      coins: 40,
      xp: 20,
    });

    // a finished run never ends again, ignores tricks and stays out of the HUD
    expect(st.update(1)).toEqual({ ended: false, result: null });
    expect(st.update(1)).toEqual({ ended: false, result: null });
    expect(st.addTrick({ spins: 5, flips: 5 })).toBeNull();
    expect(st.score).toBe(16);
    expect(st.hudInfo()).toBeNull();
    // evaluate() still reports the final snapshot
    expect(st.evaluate()).toMatchObject({ score: 16, tierId: 'bronze', coins: 40, xp: 20 });
  });

  it('awards silver at exactly 20 points', () => {
    const st = new StuntChallengeState();
    st.start();
    st.addTrick({ spins: 2, flips: 2 }); // 10
    st.addTrick({ spins: 2, flips: 2 }); // 10 → 20
    expect(st.score).toBe(20);

    const { ended, result } = st.update(60);
    expect(ended).toBe(true);
    expect(result).toMatchObject({
      score: 20,
      spins: 4,
      flips: 4,
      landings: 2,
      combos: 2,
      bestCombo: 4,
      tier: TIER.silver,
      tierId: 'silver',
      name: '银牌',
      coins: 120,
      xp: 60,
    });
  });

  it('awards gold at exactly 32 points and clamps the HUD progress bar', () => {
    const st = new StuntChallengeState();
    st.start();
    st.addTrick({ spins: 2, flips: 2 }); // 10
    st.addTrick({ spins: 2, flips: 2 }); // 10 → 20
    st.addTrick({ spins: 2, flips: 2 }); // 10 → 30
    expect(st.score).toBe(30);
    // NB: 2 spins in one landing is itself a 2-trick combo (4 pts), so reach
    // exactly 32 with two single-spin landings instead.
    st.addTrick({ spins: 1 }); // 1 → 31
    st.addTrick({ spins: 1 }); // 1 → 32
    expect(st.score).toBe(32);
    expect(st.hudInfo()).toMatchObject({
      progressText: '32 / 32 分',
      progress01: 1,
      rank: '32 分',
      step: '转体 8 · 后空翻 6 · 落地 5',
    });

    const { ended, result } = st.update(60);
    expect(ended).toBe(true);
    expect(result).toMatchObject({
      score: 32,
      spins: 8,
      flips: 6,
      landings: 5,
      combos: 3,
      bestCombo: 4,
      tier: TIER.gold,
      tierId: 'gold',
      name: '金牌',
      coins: 300,
      xp: 150,
    });

    // overshooting gold keeps progress01 clamped at 1
    const st2 = new StuntChallengeState();
    st2.start();
    st2.addTrick({ spins: 4, flips: 4 }); // 4 + 12 + 2 = 18
    st2.addTrick({ spins: 4, flips: 4 }); // 18 → 36
    expect(st2.score).toBe(36);
    expect(st2.hudInfo()).toMatchObject({ progressText: '36 / 32 分', progress01: 1, rank: '36 分' });
    expect(st2.update(60).result).toMatchObject({ tierId: 'gold', coins: 300, xp: 150 });
  });

  it('reports no medal when the score stays below bronze', () => {
    const st = new StuntChallengeState();
    st.start();
    st.addTrick({ spins: 1 }); // 1
    st.addTrick({ flips: 1 }); // 3 → 4
    st.addTrick({ spins: 1 }); // 1 → 5
    expect(st.score).toBe(5);

    const { ended, result } = st.update(60);
    expect(ended).toBe(true);
    expect(result).toMatchObject({
      score: 5,
      spins: 2,
      flips: 1,
      landings: 3,
      combos: 0,
      bestCombo: 0,
      tier: null,
      tierId: 'none',
      name: '未获奖',
      coins: 0,
      xp: 0,
    });
  });

  it('a run with no tricks at all ends with 0 score and no medal', () => {
    const st = new StuntChallengeState();
    st.start();
    const { ended, result } = st.update(60);
    expect(ended).toBe(true);
    expect(result).toMatchObject({
      score: 0, spins: 0, flips: 0, landings: 0, combos: 0, bestCombo: 0,
      tier: null, tierId: 'none', name: '未获奖', coins: 0, xp: 0,
    });
    expect(result.tier).toBeNull();
  });

  it('cancel() stops the run without emitting a result', () => {
    const st = new StuntChallengeState();
    st.start();
    st.addTrick({ spins: 2, flips: 2 }); // 10
    expect(st.active).toBe(true);

    st.cancel();
    expect(st.active).toBe(false);
    expect(st.hudInfo()).toBeNull();
    expect(st.update(1)).toEqual({ ended: false, result: null });
    expect(st.update(100)).toEqual({ ended: false, result: null });
    expect(st.addTrick({ spins: 1 })).toBeNull();
    // counters remain as a snapshot but nothing was awarded by the game loop
    expect(st.evaluate()).toMatchObject({ score: 10, spins: 2, flips: 2, tierId: 'bronze' });
  });

  it('start() after a finished or cancelled run fully resets state', () => {
    const st = new StuntChallengeState();
    st.start();
    st.addTrick({ spins: 2, flips: 2 });
    st.update(60);
    expect(st.active).toBe(false);
    expect(st.score).toBe(10);

    st.start();
    expect(st.active).toBe(true);
    expect(st).toMatchObject({
      timeLeft: 60, score: 0, spins: 0, flips: 0, landings: 0, combos: 0, bestCombo: 0, lastPoints: 0,
    });
    expect(st.addTrick({ flips: 1 })).toEqual({ points: 3, label: '后空翻', total: 3, lastPoints: 3 });
    st.cancel();

    st.start();
    expect(st.score).toBe(0);
    expect(st.timeLeft).toBe(60);
  });
});
