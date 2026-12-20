import { describe, it, expect } from 'vitest';
import {
  STUNT_CHALLENGES, STUNT_CHALLENGE, STUNT_CHALLENGE_BY_ID, challengeById,
  trickChallengePoints, challengeTier, StuntChallengeState,
} from '../../src/game/StuntChallenge.js';
import { trickLabel, STUNT_RAMPS, rampTrigger } from '../../src/game/Stunts.js';
import { isCityWalkable } from '../../src/game/walkArea.js';
import { outerStructureBlocked } from '../../src/game/outerZones.js';

const TIER = Object.fromEntries(STUNT_CHALLENGE.tiers.map((t) => [t.id, t]));

const tiersById = (cfg) => Object.fromEntries(cfg.tiers.map((t) => [t.id, t]));

/** Build a list of addTrick() landings that adds up to exactly `target` points. */
function scoreScript(target) {
  const combos = Math.floor(target / 6); // { spins: 1, flips: 1 } → 1 + 3 + 2 = 6
  const rest = target - combos * 6; // single-spin landings → 1 each
  return [
    ...Array.from({ length: combos }, () => ({ spins: 1, flips: 1 })),
    ...Array.from({ length: rest }, () => ({ spins: 1 })),
  ];
}

function playRun(siteId, script) {
  const st = new StuntChallengeState(siteId);
  st.start();
  for (const tricks of script) st.addTrick(tricks);
  const { ended, result } = st.update(STUNT_CHALLENGE_BY_ID[siteId].duration);
  return { st, ended, result };
}

describe('stunt challenge config & pure helpers (4.7)', () => {
  it('exposes the beach challenge contract (60 s, spot, start, tiers, points)', () => {
    expect(STUNT_CHALLENGE).toMatchObject({
      id: 'beach',
      name: '海滩特技挑战',
      shortName: '沙滩',
      duration: 60,
      spot: { x: 294.8, z: 180.4, r: 2.5 },
      start: { x: 291.5, z: 182.8, yaw: Math.PI },
      points: { spin: 1, flip: 3, comboBonus: 2 },
      color: '#fb923c',
      warnAt: 10,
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

describe('stunt challenge sites (4.8)', () => {
  it('exports three sites in fixed order with a beach compatibility alias', () => {
    expect(STUNT_CHALLENGES).toHaveLength(3);
    expect(STUNT_CHALLENGES.map((c) => c.id)).toEqual(['beach', 'quay', 'court']);
    expect(new Set(STUNT_CHALLENGES.map((c) => c.id)).size).toBe(3);
    expect(new Set(STUNT_CHALLENGES.map((c) => c.name)).size).toBe(3);
    expect(new Set(STUNT_CHALLENGES.map((c) => c.shortName)).size).toBe(3);

    // 4.7 alias is the very same beach config object
    expect(STUNT_CHALLENGE).toBe(STUNT_CHALLENGES[0]);
    expect(STUNT_CHALLENGE.id).toBe('beach');

    expect(STUNT_CHALLENGE_BY_ID).toEqual({
      beach: STUNT_CHALLENGES[0],
      quay: STUNT_CHALLENGES[1],
      court: STUNT_CHALLENGES[2],
    });
    for (const cfg of STUNT_CHALLENGES) {
      expect(challengeById(cfg.id)).toBe(cfg);
      expect(STUNT_CHALLENGE_BY_ID[cfg.id]).toBe(cfg);
    }
  });

  it('challengeById falls back to the beach site for unknown / invalid ids', () => {
    for (const bad of ['nope', 'beach_stunt', '', 'BEACH', null, undefined, 0, 42, {}, [], true]) {
      expect(challengeById(bad)).toBe(STUNT_CHALLENGE);
    }
    // prototype keys must not leak through the lookup table
    expect(challengeById('toString')).toBe(STUNT_CHALLENGE);
    expect(challengeById('__proto__')).toBe(STUNT_CHALLENGE);
  });

  it('defines per-site durations, colours, warn windows, points and medal tiers', () => {
    const expected = {
      beach: {
        name: '海滩特技挑战',
        shortName: '沙滩',
        duration: 60,
        color: '#fb923c',
        warnAt: 10,
        tiers: [
          { id: 'gold', name: '金牌', min: 32, coins: 300, xp: 150, color: 0xffd447 },
          { id: 'silver', name: '银牌', min: 20, coins: 120, xp: 60, color: 0xcfd8e3 },
          { id: 'bronze', name: '铜牌', min: 10, coins: 40, xp: 20, color: 0xd98b4a },
        ],
      },
      quay: {
        name: '码头特技挑战',
        shortName: '码头',
        duration: 45,
        color: '#38bdf8',
        warnAt: 9,
        tiers: [
          { id: 'gold', name: '金牌', min: 26, coins: 240, xp: 120, color: 0xffd447 },
          { id: 'silver', name: '银牌', min: 16, coins: 100, xp: 50, color: 0xcfd8e3 },
          { id: 'bronze', name: '铜牌', min: 8, coins: 35, xp: 18, color: 0xd98b4a },
        ],
      },
      court: {
        name: '球场特技挑战',
        shortName: '球场',
        duration: 40,
        color: '#a78bfa',
        warnAt: 8,
        tiers: [
          { id: 'gold', name: '金牌', min: 24, coins: 220, xp: 110, color: 0xffd447 },
          { id: 'silver', name: '银牌', min: 14, coins: 90, xp: 45, color: 0xcfd8e3 },
          { id: 'bronze', name: '铜牌', min: 7, coins: 30, xp: 15, color: 0xd98b4a },
        ],
      },
    };
    for (const cfg of STUNT_CHALLENGES) {
      const ex = expected[cfg.id];
      expect(cfg).toMatchObject({
        name: ex.name,
        shortName: ex.shortName,
        duration: ex.duration,
        color: ex.color,
        warnAt: ex.warnAt,
        points: { spin: 1, flip: 3, comboBonus: 2 },
      });
      expect(cfg.spot.r).toBeGreaterThan(2);
      expect(cfg.tiers).toEqual(ex.tiers);
      const t = tiersById(cfg);
      expect(t.bronze.min).toBeLessThan(t.silver.min);
      expect(t.silver.min).toBeLessThan(t.gold.min);
      expect(t.gold.min).toBeGreaterThan(0);
      expect(cfg.warnAt).toBeGreaterThan(0);
      expect(cfg.warnAt).toBeLessThan(cfg.duration);
    }
    // shorter runs also get a shorter urgent-timer window
    expect(STUNT_CHALLENGE_BY_ID.beach.warnAt).toBeGreaterThan(STUNT_CHALLENGE_BY_ID.quay.warnAt);
    expect(STUNT_CHALLENGE_BY_ID.quay.warnAt).toBeGreaterThan(STUNT_CHALLENGE_BY_ID.court.warnAt);
  });

  it('places every site spot / start on walkable, unobstructed ground facing its ramp', () => {
    const ramps = Object.fromEntries(STUNT_RAMPS.map((r) => [r.id, r]));
    for (const cfg of STUNT_CHALLENGES) {
      const ramp = ramps[cfg.id];
      expect(ramp).toBeTruthy();
      expect(cfg.spot.r).toBeGreaterThan(2);

      // sign spot + loaner-bike start are walkable and clear of outer structures
      for (const p of [cfg.spot, cfg.start]) {
        expect(isCityWalkable(p.x, p.z, 0.42, 0.12)).toBe(true);
        expect(outerStructureBlocked(p.x, p.z, 0.4)).toBe(false);
      }

      // the start faces the same way as the ramp (and not backwards)
      const sin = Math.sin(cfg.start.yaw);
      const cos = Math.cos(cfg.start.yaw);
      const facing = sin * Math.sin(ramp.yaw) + cos * Math.cos(ramp.yaw);
      expect(facing).toBeGreaterThan(0.99);

      // a point 3–5 m ahead of the start sits inside the ramp's launch trigger
      const triggerHits = [3, 3.5, 4, 4.5, 5].filter((d) => rampTrigger(
        ramp, cfg.start.x + sin * d, cfg.start.z + cos * d, cfg.start.yaw, 6,
      ));
      expect(triggerHits.length).toBeGreaterThan(0);

      // start lies straight ahead of the ramp, 2.5–6 m before the trigger zone (along ∈ [-0.5, 2.2])
      const dx = cfg.start.x - ramp.x;
      const dz = cfg.start.z - ramp.z;
      const along = dx * Math.sin(ramp.yaw) + dz * Math.cos(ramp.yaw);
      const lat = dx * Math.cos(ramp.yaw) - dz * Math.sin(ramp.yaw);
      expect(Math.abs(lat)).toBeLessThan(0.5);
      const startToTrigger = -0.5 - along;
      expect(startToTrigger).toBeGreaterThanOrEqual(2.5);
      expect(startToTrigger).toBeLessThanOrEqual(6);

      // the approach from the start into the ramp is walkable
      for (let d = 0; d <= 4; d += 1) {
        const x = cfg.start.x + sin * d;
        const z = cfg.start.z + cos * d;
        expect(isCityWalkable(x, z, 0.42, 0.12)).toBe(true);
        expect(outerStructureBlocked(x, z, 0.4)).toBe(false);
      }

      // the sign spot is an easy walk from the loaner-bike start
      const dSpot = Math.hypot(cfg.spot.x - cfg.start.x, cfg.spot.z - cfg.start.z);
      expect(dSpot).toBeGreaterThan(1);
      expect(dSpot).toBeLessThanOrEqual(4.5);
    }
  });

  it('challengeTier honours per-site thresholds and accepts configs / tiers arrays', () => {
    const beach = tiersById(STUNT_CHALLENGE_BY_ID.beach);
    const quay = tiersById(STUNT_CHALLENGE_BY_ID.quay);
    const court = tiersById(STUNT_CHALLENGE_BY_ID.court);

    // the same score maps to different medals per site
    expect(challengeTier(19)).toBe(beach.bronze);
    expect(challengeTier(19, 'beach')).toBe(beach.bronze);
    expect(challengeTier(19, 'quay')).toBe(quay.silver);
    expect(challengeTier(19, 'court')).toBe(court.silver);
    expect(challengeTier(9)).toBeNull();
    expect(challengeTier(9, 'beach')).toBeNull();
    expect(challengeTier(9, 'quay')).toBe(quay.bronze);
    expect(challengeTier(9, 'court')).toBe(court.bronze);
    expect(challengeTier(31)).toBe(beach.silver);
    expect(challengeTier(31, 'quay')).toBe(quay.gold);
    expect(challengeTier(31, 'court')).toBe(court.gold);

    // quay boundaries: gold 26 / silver 16 / bronze 8
    expect(challengeTier(26, 'quay')).toBe(quay.gold);
    expect(challengeTier(100, 'quay')).toBe(quay.gold);
    expect(challengeTier(25.9, 'quay')).toBe(quay.silver);
    expect(challengeTier(16, 'quay')).toBe(quay.silver);
    expect(challengeTier(15.9, 'quay')).toBe(quay.bronze);
    expect(challengeTier(8, 'quay')).toBe(quay.bronze);
    expect(challengeTier(7.9, 'quay')).toBeNull();
    expect(challengeTier(0, 'quay')).toBeNull();
    expect(challengeTier(NaN, 'quay')).toBeNull();
    expect(challengeTier(undefined, 'quay')).toBeNull();

    // court boundaries: gold 24 / silver 14 / bronze 7
    expect(challengeTier(24, 'court')).toBe(court.gold);
    expect(challengeTier(23.9, 'court')).toBe(court.silver);
    expect(challengeTier(14, 'court')).toBe(court.silver);
    expect(challengeTier(13.9, 'court')).toBe(court.bronze);
    expect(challengeTier(7, 'court')).toBe(court.bronze);
    expect(challengeTier(6.9, 'court')).toBeNull();

    // explicit site config object or raw tiers array
    expect(challengeTier(26, STUNT_CHALLENGE_BY_ID.quay)).toBe(quay.gold);
    expect(challengeTier(16, STUNT_CHALLENGE_BY_ID.quay)).toBe(quay.silver);
    expect(challengeTier(8, STUNT_CHALLENGE_BY_ID.quay)).toBe(quay.bronze);
    expect(challengeTier(24, STUNT_CHALLENGE_BY_ID.court.tiers)).toBe(court.gold);
    expect(challengeTier(14, STUNT_CHALLENGE_BY_ID.court.tiers)).toBe(court.silver);
    expect(challengeTier(7, STUNT_CHALLENGE_BY_ID.court.tiers)).toBe(court.bronze);
    expect(challengeTier(6, STUNT_CHALLENGE_BY_ID.court.tiers)).toBeNull();
    expect(challengeTier(19, [...STUNT_CHALLENGE_BY_ID.court.tiers].reverse())).toBe(court.silver);

    // unknown / invalid site selectors fall back to the beach thresholds
    expect(challengeTier(32, 'nope')).toBe(beach.gold);
    expect(challengeTier(19, null)).toBe(beach.bronze);
    expect(challengeTier(32, {})).toBe(beach.gold);
    expect(challengeTier(9, undefined)).toBeNull();
  });
});

describe('StuntChallengeState', () => {
  it('starts idle with zeroed stats and ignores input before start()', () => {
    const st = new StuntChallengeState();
    expect(st.active).toBe(false);
    expect(st.siteId).toBe('beach');
    expect(st.config).toBe(STUNT_CHALLENGE);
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
      siteId: 'beach', siteName: '海滩特技挑战',
      score: 0, spins: 0, flips: 0, landings: 0, combos: 0, bestCombo: 0,
      tier: null, tierId: 'none', name: '未获奖', coins: 0, xp: 0,
    });
  });

  it('start() resets all counters and hudInfo mirrors the race tracker shape', () => {
    const st = new StuntChallengeState();
    st.start();
    expect(st.active).toBe(true);
    expect(st.siteId).toBe('beach');
    expect(st.timeLeft).toBe(60);
    expect(st.hudInfo()).toEqual({
      id: 'stuntChallenge:beach',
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
      siteId: 'beach',
      siteName: '海滩特技挑战',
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
    expect(st.evaluate()).toMatchObject({ siteId: 'beach', siteName: '海滩特技挑战', score: 16, tierId: 'bronze', coins: 40, xp: 20 });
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
      siteId: 'beach',
      siteName: '海滩特技挑战',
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
      siteId: 'beach',
      siteName: '海滩特技挑战',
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
      siteId: 'beach',
      siteName: '海滩特技挑战',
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
      siteId: 'beach', siteName: '海滩特技挑战',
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
    expect(st.evaluate()).toMatchObject({ siteId: 'beach', siteName: '海滩特技挑战', score: 10, spins: 2, flips: 2, tierId: 'bronze' });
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

  it('constructs with a site id and falls back to beach for unknown ids', () => {
    const quay = new StuntChallengeState('quay');
    expect(quay.active).toBe(false);
    expect(quay.siteId).toBe('quay');
    expect(quay.config).toBe(STUNT_CHALLENGE_BY_ID.quay);
    expect(quay.hudInfo()).toBeNull();
    expect(quay.evaluate()).toMatchObject({
      siteId: 'quay', siteName: '码头特技挑战',
      score: 0, tier: null, tierId: 'none', coins: 0, xp: 0,
    });

    const bad = new StuntChallengeState('nope');
    expect(bad.siteId).toBe('beach');
    expect(bad.config).toBe(STUNT_CHALLENGE);
    bad.start('missing');
    expect(bad.siteId).toBe('beach');
    expect(bad.timeLeft).toBe(60);
    expect(bad.hudInfo()).toMatchObject({ id: 'stuntChallenge:beach', name: '海滩特技挑战', color: '#fb923c' });
  });

  it('new StuntChallengeState("quay") uses quay duration, HUD colour, gold line and warnAt', () => {
    const st = new StuntChallengeState('quay');
    st.start();
    expect(st.active).toBe(true);
    expect(st.siteId).toBe('quay');
    expect(st.timeLeft).toBe(45);
    expect(st.hudInfo()).toEqual({
      id: 'stuntChallenge:quay',
      name: '码头特技挑战',
      step: '转体 0 · 后空翻 0 · 落地 0',
      progressText: '0 / 26 分',
      progress01: 0,
      timeLeft: 45,
      timer: '⏱ 45s',
      warn: false,
      rank: '0 分',
      color: '#38bdf8',
    });

    // warnAt 9 s: 10 s left is calm, 9 s left warns
    st.update(35); // 10 s left
    expect(st.timeLeft).toBe(10);
    expect(st.hudInfo()).toMatchObject({ timeLeft: 10, timer: '⏱ 10s', warn: false, id: 'stuntChallenge:quay' });
    st.update(1); // 9 s left → warn
    expect(st.timeLeft).toBe(9);
    expect(st.hudInfo()).toMatchObject({ timeLeft: 9, timer: '⏱ 9s', warn: true });

    // scoring uses the quay board: 3 combos = 18 → silver, progress 18 / 26
    st.addTrick({ spins: 1, flips: 1 }); // 6
    st.addTrick({ spins: 1, flips: 1 }); // 6 → 12
    st.addTrick({ spins: 1, flips: 1 }); // 6 → 18
    expect(st.hudInfo()).toMatchObject({
      id: 'stuntChallenge:quay',
      step: '转体 3 · 后空翻 3 · 落地 3',
      progressText: '18 / 26 分',
      progress01: 18 / 26,
      rank: '18 分',
      warn: true,
      color: '#38bdf8',
    });

    st.update(8.5); // ~0.5 s left → ceil displays 1 s
    expect(st.active).toBe(true);
    expect(st.hudInfo()).toMatchObject({ timer: '⏱ 1s', warn: true });

    const out = st.update(0.6);
    expect(out.ended).toBe(true);
    expect(st.active).toBe(false);
    expect(st.hudInfo()).toBeNull();
    expect(out.result).toMatchObject({
      siteId: 'quay',
      siteName: '码头特技挑战',
      score: 18,
      spins: 3,
      flips: 3,
      landings: 3,
      combos: 3,
      bestCombo: 2,
      tier: tiersById(STUNT_CHALLENGE_BY_ID.quay).silver,
      tierId: 'silver',
      name: '银牌',
      coins: 100,
      xp: 50,
    });
  });

  it('start("court") switches site, resets counters and reports court rewards', () => {
    const st = new StuntChallengeState('quay');
    st.start();
    st.addTrick({ spins: 2, flips: 2 }); // 10
    st.addTrick({ spins: 1, flips: 1 }); // 6 → 16 → quay silver
    st.update(2);
    expect(st.score).toBe(16);
    expect(st.timeLeft).toBe(43);
    expect(st.evaluate()).toMatchObject({ siteId: 'quay', siteName: '码头特技挑战', tierId: 'silver', coins: 100, xp: 50 });

    // switching to the court site restarts everything under the court rules
    st.start('court');
    expect(st.active).toBe(true);
    expect(st.siteId).toBe('court');
    expect(st.config).toBe(STUNT_CHALLENGE_BY_ID.court);
    expect(st).toMatchObject({
      timeLeft: 40, score: 0, spins: 0, flips: 0, landings: 0, combos: 0, bestCombo: 0, lastPoints: 0,
    });
    expect(st.hudInfo()).toEqual({
      id: 'stuntChallenge:court',
      name: '球场特技挑战',
      step: '转体 0 · 后空翻 0 · 落地 0',
      progressText: '0 / 24 分',
      progress01: 0,
      timeLeft: 40,
      timer: '⏱ 40s',
      warn: false,
      rank: '0 分',
      color: '#a78bfa',
    });

    // warnAt 8 s on the court site
    st.update(31); // 9 s left
    expect(st.timeLeft).toBe(9);
    expect(st.hudInfo()).toMatchObject({ timeLeft: 9, timer: '⏱ 9s', warn: false, id: 'stuntChallenge:court' });
    st.update(1); // 8 s left → warn
    expect(st.timeLeft).toBe(8);
    expect(st.hudInfo()).toMatchObject({ timeLeft: 8, timer: '⏱ 8s', warn: true });

    // 6 + 6 + 6 + 1 = 19 points → silver on the court board (14 ≤ 19 < 24)
    st.addTrick({ spins: 1, flips: 1 }); // 6
    st.addTrick({ spins: 1, flips: 1 }); // 6 → 12
    st.addTrick({ spins: 1, flips: 1 }); // 6 → 18
    st.addTrick({ spins: 1 }); // 1 → 19
    expect(st.score).toBe(19);
    expect(st.hudInfo()).toMatchObject({
      id: 'stuntChallenge:court',
      name: '球场特技挑战',
      step: '转体 4 · 后空翻 3 · 落地 4',
      progressText: '19 / 24 分',
      progress01: 19 / 24,
      rank: '19 分',
      color: '#a78bfa',
    });

    const out = st.update(8); // crosses 0 → ends
    expect(out.ended).toBe(true);
    expect(st.active).toBe(false);
    expect(out.result).toEqual({
      siteId: 'court',
      siteName: '球场特技挑战',
      score: 19,
      spins: 4,
      flips: 3,
      landings: 4,
      combos: 3,
      bestCombo: 2,
      tier: tiersById(STUNT_CHALLENGE_BY_ID.court).silver,
      tierId: 'silver',
      name: '银牌',
      coins: 90,
      xp: 45,
    });

    // start() with no argument keeps the last selected site
    st.start();
    expect(st.siteId).toBe('court');
    expect(st.timeLeft).toBe(40);
    expect(st.hudInfo()).toMatchObject({ id: 'stuntChallenge:court', progressText: '0 / 24 分', timer: '⏱ 40s' });
    st.cancel();
  });

  it('every site scores, accumulates and pays out at its own bronze / silver / gold boundaries', () => {
    const specs = [
      {
        id: 'beach', duration: 60, gold: 32, silverMin: 20, bronzeMin: 10,
        goldReward: { coins: 300, xp: 150 }, silverReward: { coins: 120, xp: 60 }, bronzeReward: { coins: 40, xp: 20 },
      },
      {
        id: 'quay', duration: 45, gold: 26, silverMin: 16, bronzeMin: 8,
        goldReward: { coins: 240, xp: 120 }, silverReward: { coins: 100, xp: 50 }, bronzeReward: { coins: 35, xp: 18 },
      },
      {
        id: 'court', duration: 40, gold: 24, silverMin: 14, bronzeMin: 7,
        goldReward: { coins: 220, xp: 110 }, silverReward: { coins: 90, xp: 45 }, bronzeReward: { coins: 30, xp: 15 },
      },
    ];

    for (const spec of specs) {
      const cfg = STUNT_CHALLENGE_BY_ID[spec.id];
      const tier = tiersById(cfg);
      const accum = (score) => {
        const combos = Math.floor(score / 6);
        const rest = score - combos * 6;
        return {
          spins: combos + rest, flips: combos, landings: combos + rest,
          combos, bestCombo: combos > 0 ? 2 : 0,
        };
      };

      // exact gold threshold
      const goldRun = playRun(spec.id, scoreScript(spec.gold));
      expect(goldRun.ended).toBe(true);
      expect(goldRun.st.timeLeft).toBe(0);
      expect(goldRun.result).toEqual({
        siteId: spec.id,
        siteName: cfg.name,
        score: spec.gold,
        ...accum(spec.gold),
        tier: tier.gold,
        tierId: 'gold',
        name: '金牌',
        ...spec.goldReward,
      });

      // one point short of gold → silver
      const nearGold = playRun(spec.id, scoreScript(spec.gold - 1));
      expect(nearGold.result).toMatchObject({
        siteId: spec.id, siteName: cfg.name, score: spec.gold - 1,
        ...accum(spec.gold - 1),
        tier: tier.silver, tierId: 'silver', name: '银牌', ...spec.silverReward,
      });

      // exact silver threshold
      const silverRun = playRun(spec.id, scoreScript(spec.silverMin));
      expect(silverRun.result).toMatchObject({
        siteId: spec.id, score: spec.silverMin,
        ...accum(spec.silverMin),
        tier: tier.silver, tierId: 'silver', name: '银牌', ...spec.silverReward,
      });

      // one point below silver → bronze
      const nearSilver = playRun(spec.id, scoreScript(spec.silverMin - 1));
      expect(nearSilver.result).toMatchObject({
        siteId: spec.id, score: spec.silverMin - 1,
        ...accum(spec.silverMin - 1),
        tier: tier.bronze, tierId: 'bronze', name: '铜牌', ...spec.bronzeReward,
      });

      // exact bronze threshold
      const bronzeRun = playRun(spec.id, scoreScript(spec.bronzeMin));
      expect(bronzeRun.result).toMatchObject({
        siteId: spec.id, score: spec.bronzeMin,
        ...accum(spec.bronzeMin),
        tier: tier.bronze, tierId: 'bronze', name: '铜牌', ...spec.bronzeReward,
      });

      // one point short of bronze → no medal
      const noneRun = playRun(spec.id, scoreScript(spec.bronzeMin - 1));
      expect(noneRun.result).toMatchObject({
        siteId: spec.id, siteName: cfg.name, score: spec.bronzeMin - 1,
        ...accum(spec.bronzeMin - 1),
        tier: null, tierId: 'none', name: '未获奖', coins: 0, xp: 0,
      });
      expect(noneRun.result.tier).toBeNull();

      // HUD progress uses the site's own gold line and clamps when overshooting
      const st = new StuntChallengeState(spec.id);
      st.start();
      expect(st.timeLeft).toBe(spec.duration);
      for (const trick of scoreScript(spec.gold)) st.addTrick(trick);
      expect(st.score).toBe(spec.gold);
      expect(st.hudInfo()).toMatchObject({
        id: `stuntChallenge:${spec.id}`,
        name: cfg.name,
        color: cfg.color,
        progressText: `${spec.gold} / ${spec.gold} 分`,
        progress01: 1,
        rank: `${spec.gold} 分`,
        warn: false,
      });
      st.addTrick({ spins: 1 });
      expect(st.hudInfo()).toMatchObject({
        progressText: `${spec.gold + 1} / ${spec.gold} 分`,
        progress01: 1,
        rank: `${spec.gold + 1} 分`,
      });
      st.cancel();
    }
  });
});
