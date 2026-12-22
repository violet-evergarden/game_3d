import { describe, it, expect } from 'vitest';
import {
  WEEKLY_CHALLENGE,
  WEEKLY_HISTORY_MAX,
  localDayKey,
  weeklyKeyForDay,
  weeklySiteForDay,
  weeklyTargetForSite,
  isWeeklySite,
  weeklyStatus,
  normalizeWeeklyHistory,
  weeklyHistoryFor,
  recordWeekly,
} from '../../src/game/WeeklyChallenge.js';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEK_RE = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;

describe('4.13 weekly stunt challenge (pure logic)', () => {
  it('exposes frozen WEEKLY_CHALLENGE constants', () => {
    expect(WEEKLY_CHALLENGE.SITES).toEqual(['beach', 'quay', 'court']);
    expect(WEEKLY_CHALLENGE.BONUS_COINS).toBe(200);
    expect(WEEKLY_CHALLENGE.BONUS_XP).toBe(150);
    expect(Object.isFrozen(WEEKLY_CHALLENGE)).toBe(true);
    expect(Object.isFrozen(WEEKLY_CHALLENGE.SITES)).toBe(true);
  });

  it('localDayKey formats local calendar days as zero-padded YYYY-MM-DD', () => {
    expect(localDayKey(new Date(2026, 11, 21, 12))).toBe('2026-12-21');
    expect(localDayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(localDayKey(new Date(2025, 11, 31, 23, 59, 59))).toBe('2025-12-31');
    expect(localDayKey(new Date(2024, 1, 29))).toBe('2024-02-29');
    const now = localDayKey();
    expect(now).toMatch(DAY_RE);
    for (const bad of [new Date('x'), null, '2026-12-21', 0, {}, new Date(NaN)]) {
      expect(localDayKey(bad)).toBe('');
    }
  });

  it('weeklyKeyForDay returns ISO 8601 YYYY-Www keys including year boundaries', () => {
    expect(weeklyKeyForDay('2026-01-01')).toBe('2026-W01');
    expect(weeklyKeyForDay('2025-12-29')).toBe('2026-W01'); // Monday of 2026-W01
    expect(weeklyKeyForDay('2026-01-04')).toBe('2026-W01'); // Sunday ends 2026-W01
    expect(weeklyKeyForDay('2026-01-05')).toBe('2026-W02');
    expect(weeklyKeyForDay('2026-12-21')).toBe('2026-W52');
    expect(weeklyKeyForDay('2026-12-28')).toBe('2026-W53');
    expect(weeklyKeyForDay('2027-01-01')).toBe('2026-W53'); // still 2026-W53
    expect(weeklyKeyForDay('2027-01-04')).toBe('2027-W01');
    expect(weeklyKeyForDay('2024-02-29')).toBe('2024-W09'); // leap day
    expect(weeklyKeyForDay('2024-12-30')).toBe('2025-W01');
    for (const d of ['2026-01-01', '2026-06-15', '2024-12-30', '2027-01-04']) {
      expect(weeklyKeyForDay(d)).toMatch(WEEK_RE);
    }
    for (const bad of ['', 'bad', '2026-13-99', '2026-02-30', '2025-02-29', '2026-1-5', null, undefined, 42, {}, []]) {
      expect(weeklyKeyForDay(bad)).toBe('');
    }
  });

  it('weeklySiteForDay rotates deterministically every Monday across all three sites', () => {
    // anchor weeks around 2026-W52
    expect(weeklySiteForDay('2026-12-21')).toBe('court'); // Monday 2026-W52
    expect(weeklySiteForDay('2026-12-27')).toBe('court'); // Sunday same week
    expect(weeklySiteForDay('2026-12-28')).toBe('beach'); // Monday next week (2026-W53)
    expect(weeklySiteForDay('2027-01-04')).toBe('quay');
    expect(weeklySiteForDay('2027-01-11')).toBe('court');
    // consecutive Mondays always rotate to a different site and cycle all three
    const seen = [];
    for (let i = 0; i < 9; i++) {
      const d = new Date(Date.UTC(2026, 0, 5 + i * 7)); // Mondays starting 2026-01-05
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
      const s = weeklySiteForDay(key);
      expect(WEEKLY_CHALLENGE.SITES).toContain(s);
      if (i > 0) expect(s).not.toBe(seen[i - 1]);
      seen.push(s);
    }
    expect(new Set(seen).size).toBe(3);
    // invalid day keys fall back to beach
    for (const bad of ['', 'bad', '2026-13-99', '2026-02-30', null, 42]) {
      expect(weeklySiteForDay(bad)).toBe('beach');
    }
    // default day key is today
    const today = localDayKey();
    expect(weeklySiteForDay()).toBe(weeklySiteForDay(today));
  });

  it('weeklyTargetForSite returns the gold-medal line of each site', () => {
    expect(weeklyTargetForSite('beach')).toBe(32);
    expect(weeklyTargetForSite('quay')).toBe(26);
    expect(weeklyTargetForSite('court')).toBe(24);
    expect(weeklyTargetForSite('nope')).toBe(32); // challengeById falls back to beach
    expect(weeklyTargetForSite(undefined)).toBe(32);
  });

  it('isWeeklySite only matches the featured site of the given day', () => {
    expect(isWeeklySite('court', '2026-12-21')).toBe(true);
    expect(isWeeklySite('beach', '2026-12-21')).toBe(false);
    expect(isWeeklySite('beach', '2026-12-28')).toBe(true);
    expect(isWeeklySite('nope', '2026-12-28')).toBe(false);
    expect(isWeeklySite('', '2026-12-28')).toBe(false);
    expect(isWeeklySite(null, '2026-12-28')).toBe(false);
    const today = localDayKey();
    expect(isWeeklySite(weeklySiteForDay(today), today)).toBe(true);
  });

  it('weeklyStatus reports the featured site, target, best and done without mutating the profile', () => {
    const key = '2026-12-21'; // 2026-W52 → court (target 24)
    const fresh = weeklyStatus({ weeklyChallenge: { week: '', best: 0, claimed: false } }, key);
    expect(fresh).toEqual({
      dayKey: key, weekKey: '2026-W52', siteId: 'court', target: 24, best: 0, done: false, bonusCoins: 200, bonusXp: 150,
    });
    // current week record is honoured
    expect(weeklyStatus({ weeklyChallenge: { week: '2026-W52', best: 18, claimed: false } }, key)).toMatchObject({ best: 18, done: false });
    expect(weeklyStatus({ weeklyChallenge: { week: '2026-W52', best: 30, claimed: true } }, key)).toMatchObject({ best: 30, done: true });
    // an old week's record is ignored (new week resets best / done)
    expect(weeklyStatus({ weeklyChallenge: { week: '2026-W51', best: 40, claimed: true } }, key)).toMatchObject({ best: 0, done: false });
    // malformed best / claimed / profiles are safe
    expect(weeklyStatus({ weeklyChallenge: { week: '2026-W52', best: -5, claimed: 'yes' } }, key)).toMatchObject({ best: 0, done: false });
    expect(weeklyStatus({ weeklyChallenge: { week: '2026-W52', best: 99999, claimed: true } }, key)).toMatchObject({ best: 9999, done: true });
    expect(weeklyStatus({ weeklyChallenge: { week: '2026-W52', best: 'x', claimed: true } }, key)).toMatchObject({ best: 0, done: true });
    for (const p of [undefined, null, 'x', 42, [], { weeklyChallenge: null }, { weeklyChallenge: 'nope' }]) {
      expect(weeklyStatus(p, key)).toMatchObject({ weekKey: '2026-W52', siteId: 'court', best: 0, done: false });
    }
    // invalid day keys: empty weekKey, beach fallback, done false
    for (const bad of ['', 'bad', '2026-13-99', null, 42]) {
      const st = weeklyStatus({ weeklyChallenge: { week: '2026-W52', best: 30, claimed: true } }, bad);
      expect(st).toMatchObject({ weekKey: '', siteId: 'beach', target: 32, best: 0, done: false, bonusCoins: 200, bonusXp: 150 });
      expect(st.dayKey).toBe(typeof bad === 'string' ? bad : '');
    }
    // read-only
    const p = { weeklyChallenge: { week: '2026-W52', best: 10, claimed: false }, coins: 5 };
    weeklyStatus(p, key);
    expect(p).toEqual({ weeklyChallenge: { week: '2026-W52', best: 10, claimed: false }, coins: 5 });
  });

  it('recordWeekly saves the weekly best below the gold line without paying out', () => {
    const profile = { coins: 500, stats: { stunts: 1 } };
    const statsRef = profile.stats;
    const r1 = recordWeekly(profile, { siteId: 'court', score: 18 }, '2026-12-21');
    expect(r1).toEqual({
      ok: true, weekKey: '2026-W52', siteId: 'court', target: 24, best: 18, claimed: false, done: false, bonusCoins: 0, bonusXp: 0,
    });
    expect(profile).toEqual({
      coins: 500,
      stats: { stunts: 1 },
      weeklyChallenge: { week: '2026-W52', best: 18, claimed: false },
      // 4.15: recordWeekly now also upserts the recent-weeks history
      weeklyHistory: [{ week: '2026-W52', siteId: 'court', best: 18, claimed: false }],
    });
    expect(profile.stats).toBe(statsRef);
    // lower score does not replace best; higher score below target updates it
    expect(recordWeekly(profile, { siteId: 'court', score: 10 }, '2026-12-21')).toMatchObject({ best: 18, claimed: false, done: false });
    expect(recordWeekly(profile, { siteId: 'court', score: 23 }, '2026-12-21')).toMatchObject({ best: 23, claimed: false, done: false });
    expect(profile.weeklyChallenge).toEqual({ week: '2026-W52', best: 23, claimed: false });
    // a score on another site does not touch the weekly record
    expect(recordWeekly(profile, { siteId: 'beach', score: 40 }, '2026-12-21')).toMatchObject({ ok: true, claimed: false, bonusCoins: 0, best: 23 });
    expect(profile.weeklyChallenge).toEqual({ week: '2026-W52', best: 23, claimed: false });
  });

  it('recordWeekly claims the bonus once when the best reaches the gold line and never pays twice', () => {
    const profile = { weeklyChallenge: { week: '2026-W52', best: 20, claimed: false } };
    const hit = recordWeekly(profile, { siteId: 'court', score: 24 }, '2026-12-22');
    expect(hit).toEqual({
      ok: true, weekKey: '2026-W52', siteId: 'court', target: 24, best: 24, claimed: true, done: true, bonusCoins: 200, bonusXp: 150,
    });
    expect(profile.weeklyChallenge).toEqual({ week: '2026-W52', best: 24, claimed: true });
    // same week again (even with a higher gold+ score) → no double bonus
    const again = recordWeekly(profile, { siteId: 'court', score: 36 }, '2026-12-23');
    expect(again).toMatchObject({ ok: true, best: 36, claimed: false, done: true, bonusCoins: 0, bonusXp: 0 });
    expect(profile.weeklyChallenge).toEqual({ week: '2026-W52', best: 36, claimed: true });
    // a single big score can claim immediately
    const fresh = {};
    expect(recordWeekly(fresh, { siteId: 'court', score: 99 }, '2026-12-21')).toMatchObject({ claimed: true, done: true, best: 99, bonusCoins: 200, bonusXp: 150 });
    expect(fresh.weeklyChallenge).toEqual({ week: '2026-W52', best: 99, claimed: true });
    // invalid / negative / NaN score counts as 0 and never claims
    const bad = {};
    expect(recordWeekly(bad, { siteId: 'court', score: -10 }, '2026-12-21')).toMatchObject({ best: 0, claimed: false, bonusCoins: 0 });
    expect(recordWeekly(bad, { siteId: 'court', score: NaN }, '2026-12-21')).toMatchObject({ best: 0, claimed: false });
    expect(bad.weeklyChallenge).toEqual({ week: '2026-W52', best: 0, claimed: false });
    // missing outcome is safe
    expect(recordWeekly({}, null, '2026-12-21')).toMatchObject({ ok: true, claimed: false, best: 0 });
  });

  it('recordWeekly resets on a new week, follows the weekly featured site and sanitises dirty stored values', () => {
    const profile = { weeklyChallenge: { week: '2026-W52', best: 31, claimed: true } };
    // next week (2026-W53) features beach (target 32); court no longer counts
    const nextWeek = recordWeekly(profile, { siteId: 'court', score: 40 }, '2026-12-28');
    expect(nextWeek).toMatchObject({ ok: true, weekKey: '2026-W53', siteId: 'beach', best: 0, claimed: false });
    // beach below its gold line (32) starts a fresh best for the new week
    expect(recordWeekly(profile, { siteId: 'beach', score: 20 }, '2026-12-29')).toMatchObject({ weekKey: '2026-W53', siteId: 'beach', target: 32, best: 20, claimed: false, done: false });
    expect(profile.weeklyChallenge).toEqual({ week: '2026-W53', best: 20, claimed: false });
    // reaching 32 claims the new week's bonus
    expect(recordWeekly(profile, { siteId: 'beach', score: 32 }, '2026-12-30')).toMatchObject({ claimed: true, done: true, best: 32, bonusCoins: 200, bonusXp: 150 });
    expect(profile.weeklyChallenge).toEqual({ week: '2026-W53', best: 32, claimed: true });
    // dirty stored best / claimed are sanitised
    const dirty = { weeklyChallenge: { week: '2026-W53', best: 'x', claimed: 'yes' } };
    expect(recordWeekly(dirty, { siteId: 'beach', score: 10 }, '2026-12-28')).toMatchObject({ best: 10, claimed: false, done: false });
    const huge = { weeklyChallenge: { week: '2026-W53', best: 999999, claimed: true } };
    expect(recordWeekly(huge, { siteId: 'beach', score: 40 }, '2026-12-28')).toMatchObject({ best: 9999, claimed: false, done: true, bonusCoins: 0 });
    // future week record is treated as a new week
    const future = { weeklyChallenge: { week: '2027-W01', best: 50, claimed: true } };
    expect(recordWeekly(future, { siteId: 'court', score: 24 }, '2026-12-21')).toMatchObject({ weekKey: '2026-W52', best: 24, claimed: true, done: true });
  });

  it('recordWeekly rejects invalid day keys / profiles and only touches weeklyChallenge', () => {
    for (const badKey of ['', 'bad', '2026-13-99', '2026-02-30', null, 42, {}]) {
      const p = { weeklyChallenge: { week: '', best: 0, claimed: false } };
      const res = recordWeekly(p, { siteId: 'court', score: 30 }, badKey);
      expect(res).toMatchObject({ ok: false, reason: '无效日期', claimed: false, bonusCoins: 0, bonusXp: 0, best: 0, target: 0, weekKey: '', siteId: '' });
      expect(p).toEqual({ weeklyChallenge: { week: '', best: 0, claimed: false } });
    }
    for (const badProfile of [undefined, null, 'profile', 42, true, [], ['x']]) {
      const res = recordWeekly(badProfile, { siteId: 'court', score: 30 }, '2026-12-21');
      expect(res).toMatchObject({ ok: false, reason: '存档无效', claimed: false, bonusCoins: 0, bonusXp: 0, weekKey: '2026-W52', siteId: 'court', target: 24 });
    }
    const p = { coins: 1, nested: { a: 1 } };
    recordWeekly(p, { siteId: 'court', score: 24 }, '2026-12-21');
    expect(Object.keys(p).sort()).toEqual(['coins', 'nested', 'weeklyChallenge', 'weeklyHistory']);
    expect(p.weeklyHistory).toEqual([{ week: '2026-W52', siteId: 'court', best: 24, claimed: true }]);
    expect(p.coins).toBe(1);
    expect(p.nested).toEqual({ a: 1 });
  });
});

describe('4.15 weekly challenge history', () => {
  it('exposes WEEKLY_HISTORY_MAX = 4', () => {
    expect(WEEKLY_HISTORY_MAX).toBe(4);
  });

  it('normalizeWeeklyHistory accepts only valid items, clamps best, sorts desc, dedupes and truncates', () => {
    // non-arrays → []
    for (const bad of [null, undefined, 'x', 42, true, {}, { 0: { week: '2026-W52' } }]) {
      expect(normalizeWeeklyHistory(bad)).toEqual([]);
    }
    // invalid items (bad week / siteId / non-object) are dropped; extra keys stripped
    const dirty = [
      null, undefined, 'x', 42, [],
      { week: 'bad', siteId: 'court', best: 30, claimed: true },
      { week: '2026-W54', siteId: 'court', best: 30, claimed: true },
      { week: '2026-W52', siteId: 'harbor', best: 30, claimed: true },
      { week: '2026-W52', best: 30, claimed: true },
      { week: '2026-W52', siteId: 'court' },
    ];
    expect(normalizeWeeklyHistory(dirty)).toEqual([
      { week: '2026-W52', siteId: 'court', best: 0, claimed: false },
    ]);
    // best: finite numbers truncated to 0..9999; strings / NaN / Infinity / booleans → 0
    const clamped = normalizeWeeklyHistory([
      { week: '2026-W52', siteId: 'court', best: 18.9, claimed: true, extra: 'x' },
      { week: '2026-W51', siteId: 'quay', best: 99999, claimed: 'yes' },
      { week: '2026-W50', siteId: 'beach', best: -5, claimed: 1 },
      { week: '2026-W49', siteId: 'court', best: '12', claimed: false },
      { week: '2026-W48', siteId: 'quay', best: Infinity, claimed: false },
      { week: '2026-W47', siteId: 'beach', best: NaN, claimed: false },
    ]);
    expect(clamped).toEqual([
      { week: '2026-W52', siteId: 'court', best: 18, claimed: true },
      { week: '2026-W51', siteId: 'quay', best: 9999, claimed: false },
      { week: '2026-W50', siteId: 'beach', best: 0, claimed: false },
      { week: '2026-W49', siteId: 'court', best: 0, claimed: false },
    ]);
    // sorted newest → oldest regardless of input order (ISO year boundary included)
    expect(normalizeWeeklyHistory([
      { week: '2026-W50', siteId: 'quay', best: 1, claimed: false },
      { week: '2027-W01', siteId: 'quay', best: 2, claimed: false },
      { week: '2026-W52', siteId: 'court', best: 3, claimed: false },
    ]).map((h) => h.week)).toEqual(['2027-W01', '2026-W52', '2026-W50']);
    // duplicate weeks merge: best = max, claimed = OR, siteId from the higher best (first seen on a tie)
    expect(normalizeWeeklyHistory([
      { week: '2026-W52', siteId: 'court', best: 12, claimed: true },
      { week: '2026-W52', siteId: 'beach', best: 30, claimed: false },
    ])).toEqual([{ week: '2026-W52', siteId: 'beach', best: 30, claimed: true }]);
    expect(normalizeWeeklyHistory([
      { week: '2026-W52', siteId: 'court', best: 10, claimed: false },
      { week: '2026-W52', siteId: 'beach', best: 10, claimed: true },
    ])).toEqual([{ week: '2026-W52', siteId: 'court', best: 10, claimed: true }]);
    // truncated to the 4 most recent weeks
    const many = normalizeWeeklyHistory([
      { week: '2026-W49', siteId: 'court', best: 1, claimed: false },
      { week: '2026-W50', siteId: 'beach', best: 2, claimed: false },
      { week: '2026-W51', siteId: 'quay', best: 3, claimed: false },
      { week: '2026-W52', siteId: 'court', best: 4, claimed: true },
      { week: '2026-W53', siteId: 'beach', best: 5, claimed: true },
    ]);
    expect(many.map((h) => h.week)).toEqual(['2026-W53', '2026-W52', '2026-W51', '2026-W50']);
    expect(many).toHaveLength(WEEKLY_HISTORY_MAX);
    // never mutates the input
    const input = [{ week: '2026-W52', siteId: 'court', best: 18, claimed: false }];
    const copy = JSON.parse(JSON.stringify(input));
    const out = normalizeWeeklyHistory(input);
    expect(input).toEqual(copy);
    expect(out).not.toBe(input);
    expect(out[0]).not.toBe(input[0]);
  });

  it('weeklyHistoryFor returns a safe normalised copy of profile.weeklyHistory', () => {
    for (const bad of [null, undefined, 'x', 42, [], {}, { weeklyHistory: 'nope' }]) {
      expect(weeklyHistoryFor(bad)).toEqual([]);
    }
    const profile = {
      weeklyHistory: [
        { week: '2026-W51', siteId: 'quay', best: 20, claimed: true },
        { week: 'bad', siteId: 'court', best: 99, claimed: true },
        { week: '2026-W52', siteId: 'court', best: 18, claimed: false },
      ],
    };
    const before = JSON.parse(JSON.stringify(profile));
    expect(weeklyHistoryFor(profile)).toEqual([
      { week: '2026-W52', siteId: 'court', best: 18, claimed: false },
      { week: '2026-W51', siteId: 'quay', best: 20, claimed: true },
    ]);
    expect(profile).toEqual(before);
  });

  it('recordWeekly upserts this week in weeklyHistory (best max, claimed upgrade, no downgrade)', () => {
    const profile = { weeklyHistory: [] };
    expect(recordWeekly(profile, { siteId: 'court', score: 18 }, '2026-12-21')).toMatchObject({ best: 18, claimed: false, done: false });
    expect(profile.weeklyHistory).toEqual([{ week: '2026-W52', siteId: 'court', best: 18, claimed: false }]);
    // lower score keeps the stored best
    recordWeekly(profile, { siteId: 'court', score: 10 }, '2026-12-21');
    expect(profile.weeklyHistory).toEqual([{ week: '2026-W52', siteId: 'court', best: 18, claimed: false }]);
    // reaching the gold line raises best and flips claimed
    recordWeekly(profile, { siteId: 'court', score: 24 }, '2026-12-22');
    expect(profile.weeklyHistory).toEqual([{ week: '2026-W52', siteId: 'court', best: 24, claimed: true }]);
    // later higher score updates best but stays claimed
    recordWeekly(profile, { siteId: 'court', score: 36 }, '2026-12-23');
    expect(profile.weeklyHistory).toEqual([{ week: '2026-W52', siteId: 'court', best: 36, claimed: true }]);
    // single finish on a fresh profile creates the history array
    const bare = {};
    recordWeekly(bare, { siteId: 'court', score: 24 }, '2026-12-21');
    expect(bare.weeklyHistory).toEqual([{ week: '2026-W52', siteId: 'court', best: 24, claimed: true }]);
  });

  it('recordWeekly appends new weeks newest → oldest and keeps at most 4 entries', () => {
    const profile = {};
    recordWeekly(profile, { siteId: 'court', score: 24 }, '2026-12-21'); // 2026-W52
    recordWeekly(profile, { siteId: 'beach', score: 32 }, '2026-12-28'); // 2026-W53
    recordWeekly(profile, { siteId: 'quay', score: 10 }, '2027-01-04'); // 2027-W01
    expect(profile.weeklyHistory).toEqual([
      { week: '2027-W01', siteId: 'quay', best: 10, claimed: false },
      { week: '2026-W53', siteId: 'beach', best: 32, claimed: true },
      { week: '2026-W52', siteId: 'court', best: 24, claimed: true },
    ]);
    recordWeekly(profile, { siteId: 'court', score: 5 }, '2027-01-11'); // 2027-W02
    recordWeekly(profile, { siteId: 'beach', score: 40 }, '2027-01-18'); // 2027-W03
    expect(profile.weeklyHistory).toEqual([
      { week: '2027-W03', siteId: 'beach', best: 40, claimed: true },
      { week: '2027-W02', siteId: 'court', best: 5, claimed: false },
      { week: '2027-W01', siteId: 'quay', best: 10, claimed: false },
      { week: '2026-W53', siteId: 'beach', best: 32, claimed: true },
    ]);
    expect(profile.weeklyHistory).toHaveLength(WEEKLY_HISTORY_MAX);
    // recording a week older than every kept entry still sorts correctly (and is dropped when full)
    const full = {
      weeklyHistory: [
        { week: '2027-W03', siteId: 'beach', best: 40, claimed: true },
        { week: '2027-W02', siteId: 'court', best: 5, claimed: false },
        { week: '2027-W01', siteId: 'quay', best: 10, claimed: false },
        { week: '2026-W53', siteId: 'beach', best: 32, claimed: true },
      ],
    };
    recordWeekly(full, { siteId: 'court', score: 8 }, '2026-12-21'); // 2026-W52 → older than all 4
    expect(full.weeklyHistory.map((h) => h.week)).toEqual(['2027-W03', '2027-W02', '2027-W01', '2026-W53']);
    // inserting a middle week sorts it into position
    const mid = {
      weeklyHistory: [
        { week: '2027-W03', siteId: 'beach', best: 40, claimed: true },
        { week: '2026-W52', siteId: 'court', best: 24, claimed: true },
      ],
    };
    recordWeekly(mid, { siteId: 'beach', score: 12 }, '2026-12-29'); // 2026-W53
    expect(mid.weeklyHistory.map((h) => h.week)).toEqual(['2027-W03', '2026-W53', '2026-W52']);
    expect(mid.weeklyHistory[1]).toEqual({ week: '2026-W53', siteId: 'beach', best: 12, claimed: false });
  });

  it('recordWeekly leaves weeklyHistory untouched for non-featured sites and invalid input', () => {
    const profile = {
      weeklyChallenge: { week: '2026-W52', best: 10, claimed: false },
      weeklyHistory: [{ week: '2026-W51', siteId: 'quay', best: 20, claimed: true }],
    };
    const historyRef = profile.weeklyHistory;
    // 2026-W52 features court → beach does not count
    expect(recordWeekly(profile, { siteId: 'beach', score: 50 }, '2026-12-21')).toMatchObject({
      ok: true, weekKey: '2026-W52', siteId: 'court', best: 10, claimed: false, done: false, bonusCoins: 0, bonusXp: 0,
    });
    expect(profile.weeklyHistory).toBe(historyRef);
    expect(profile.weeklyHistory).toEqual([{ week: '2026-W51', siteId: 'quay', best: 20, claimed: true }]);
    expect(profile.weeklyChallenge).toEqual({ week: '2026-W52', best: 10, claimed: false });
    // invalid day keys never touch the history
    for (const badKey of ['', 'bad', '2026-13-99', '2026-02-30', null, 42, {}]) {
      const p = { weeklyHistory: [{ week: '2026-W51', siteId: 'quay', best: 20, claimed: true }] };
      const ref = p.weeklyHistory;
      expect(recordWeekly(p, { siteId: 'court', score: 30 }, badKey)).toMatchObject({ ok: false, reason: '无效日期' });
      expect(p.weeklyHistory).toBe(ref);
    }
    // invalid profiles are handled without throwing
    for (const badProfile of [undefined, null, 'profile', 42, true, [], ['x']]) {
      expect(recordWeekly(badProfile, { siteId: 'court', score: 30 }, '2026-12-21')).toMatchObject({ ok: false, reason: '存档无效' });
    }
  });

  it('recordWeekly cleans dirty history entries when it records a valid weekly finish', () => {
    const profile = {
      weeklyHistory: [
        { week: 'bad', siteId: 'court', best: 99, claimed: true },
        null, 'x',
        { week: '2026-W51', siteId: 'quay', best: 'oops', claimed: false, junk: '<b>x</b>' },
        { week: '2026-W50', siteId: 'harbor', best: 50, claimed: true },
      ],
    };
    recordWeekly(profile, { siteId: 'court', score: 12 }, '2026-12-21'); // 2026-W52
    expect(profile.weeklyHistory).toEqual([
      { week: '2026-W52', siteId: 'court', best: 12, claimed: false },
      { week: '2026-W51', siteId: 'quay', best: 0, claimed: false },
    ]);
  });
});
