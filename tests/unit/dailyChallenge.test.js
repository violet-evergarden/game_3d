import { describe, it, expect } from 'vitest';
import {
  DAILY_CHALLENGE,
  localDayKey,
  dailySiteForDay,
  isDailySite,
  dailyStatus,
  dailyStreak,
  claimDaily,
} from '../../src/game/DailyChallenge.js';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

describe('4.10 daily stunt challenge (pure logic)', () => {
  it('exposes frozen DAILY_CHALLENGE constants', () => {
    expect(DAILY_CHALLENGE.SITES).toEqual(['beach', 'quay', 'court']);
    expect(DAILY_CHALLENGE.BONUS_COINS).toBe(120);
    expect(DAILY_CHALLENGE.BONUS_XP).toBe(60);
    expect(Object.isFrozen(DAILY_CHALLENGE)).toBe(true);
    expect(Object.isFrozen(DAILY_CHALLENGE.SITES)).toBe(true);
  });

  it('localDayKey formats local calendar days as zero-padded YYYY-MM-DD', () => {
    expect(localDayKey(new Date(2026, 11, 21, 12))).toBe('2026-12-21');
    expect(localDayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(localDayKey(new Date(2026, 8, 9, 23, 59, 59))).toBe('2026-09-09');
    expect(localDayKey(new Date(2025, 11, 31, 23, 59, 59))).toBe('2025-12-31');
    expect(localDayKey(new Date(2024, 1, 29, 0, 0, 1))).toBe('2024-02-29');
    // default argument is "now" in local time
    const now = localDayKey();
    expect(now).toMatch(DAY_RE);
    expect(now).toBe(localDayKey(new Date()));
    // invalid inputs → ''
    expect(localDayKey(new Date('x'))).toBe('');
    expect(localDayKey(null)).toBe('');
    expect(localDayKey('2026-12-21')).toBe('');
    expect(localDayKey(0)).toBe('');
    expect(localDayKey({})).toBe('');
    expect(localDayKey(new Date(NaN))).toBe('');
  });

  it('dailySiteForDay is deterministic, rotates consecutive days and matches the UTC day-number formula', () => {
    const formula = (key) => {
      const [y, m, d] = key.split('-').map(Number);
      const days = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
      return DAILY_CHALLENGE.SITES[((days % 3) + 3) % 3];
    };
    for (const key of ['2026-12-21', '2026-12-22', '2026-12-23', '2024-02-29', '2025-12-31', '2026-01-01']) {
      const a = dailySiteForDay(key);
      expect(a).toBe(formula(key));
      expect(dailySiteForDay(key)).toBe(a); // deterministic
      expect(DAILY_CHALLENGE.SITES).toContain(a);
    }
    // anchor dates: 2026-12-21 is UTC day 20808 → 20808 % 3 === 0 → beach
    expect(dailySiteForDay('2026-12-21')).toBe('beach');
    expect(dailySiteForDay('2026-12-22')).toBe('quay');
    expect(dailySiteForDay('2026-12-23')).toBe('court');
    expect(dailySiteForDay('2026-12-24')).toBe('beach');

    // consecutive valid days always rotate to a different site (including month / year / leap boundaries)
    const spans = [
      ['2026-12-21', 10],
      ['2026-02-27', 5],
      ['2024-02-27', 5],
      ['2025-12-29', 6],
      ['2026-04-28', 5],
    ];
    for (const [start, count] of spans) {
      const [y, m, d] = start.split('-').map(Number);
      let prev = null;
      const seen = new Set();
      for (let i = 0; i < count; i++) {
        const key = localDayKey(new Date(y, m - 1, d + i, 12));
        expect(key).toMatch(DAY_RE);
        const site = dailySiteForDay(key);
        expect(DAILY_CHALLENGE.SITES).toContain(site);
        if (prev !== null) expect(site).not.toBe(prev);
        prev = site;
        seen.add(site);
      }
      expect(seen.size).toBe(3); // cycles through all three sites
    }
  });

  it('dailySiteForDay falls back to beach for invalid / non-string / impossible day keys', () => {
    const bad = ['', 'bad', '2026-13-99', '2026-02-30', '2025-02-29', '2026-00-10', '2026-12-00',
      '2026-1-5', '2026-12-21T00:00:00Z', ' 2026-12-21 ', '20261221', null, undefined, 20261221, {}, []];
    for (const key of bad) expect(dailySiteForDay(key)).toBe('beach');
  });

  it('isDailySite matches only the featured site of the given day', () => {
    expect(isDailySite('beach', '2026-12-21')).toBe(true);
    expect(isDailySite('quay', '2026-12-21')).toBe(false);
    expect(isDailySite('court', '2026-12-21')).toBe(false);
    expect(isDailySite('quay', '2026-12-22')).toBe(true);
    expect(isDailySite('court', '2026-12-23')).toBe(true);
    expect(isDailySite('nope', '2026-12-22')).toBe(false);
    expect(isDailySite('', '2026-12-22')).toBe(false);
    expect(isDailySite(null, '2026-12-22')).toBe(false);
    // invalid dayKey → dailySiteForDay falls back to 'beach'
    expect(isDailySite('beach', 'bad')).toBe(true);
    expect(isDailySite('quay', 'bad')).toBe(false);
    // default dayKey is today
    const today = localDayKey();
    const todays = dailySiteForDay(today);
    expect(isDailySite(todays)).toBe(true);
    for (const s of DAILY_CHALLENGE.SITES) expect(isDailySite(s)).toBe(s === todays);
  });

  it('dailyStatus reports today\'s site, claim state and bonus amounts', () => {
    const today = localDayKey();
    const todaySite = dailySiteForDay(today);
    const fresh = dailyStatus({ dailyChallenge: { date: '' } });
    expect(fresh).toEqual({
      dayKey: today,
      siteId: todaySite,
      done: false,
      bonusCoins: 120,
      bonusXp: 60,
    });

    const key = '2026-12-22';
    const profile = { dailyChallenge: { date: key } };
    const done = dailyStatus(profile, key);
    expect(done).toEqual({ dayKey: key, siteId: 'quay', done: true, bonusCoins: 120, bonusXp: 60 });
    expect(dailyStatus(profile)).toMatchObject({ dayKey: today, done: today === key });
    // yesterday's claim does not count as done today
    expect(dailyStatus({ dailyChallenge: { date: '2026-12-21' } }, '2026-12-22').done).toBe(false);

    // missing / malformed profiles are safe
    for (const badProfile of [undefined, null, 'x', 42, [], {}, { dailyChallenge: null }, { dailyChallenge: 'nope' }, { dailyChallenge: { date: 20261221 } }]) {
      const st = dailyStatus(badProfile, key);
      expect(st).toEqual({ dayKey: key, siteId: 'quay', done: false, bonusCoins: 120, bonusXp: 60 });
    }

    // invalid day keys still return the shape, with done false even if the stored date matches
    for (const badKey of ['', 'bad', '2026-13-99', '2026-02-30', null, 42]) {
      const st = dailyStatus({ dailyChallenge: { date: badKey } }, badKey);
      expect(st).toMatchObject({ siteId: 'beach', done: false, bonusCoins: 120, bonusXp: 60 });
      expect(st.dayKey).toBe(typeof badKey === 'string' ? badKey : '');
    }
    // read-only: does not mutate the profile
    const p = { dailyChallenge: { date: '' }, coins: 10 };
    dailyStatus(p, key);
    expect(p).toEqual({ dailyChallenge: { date: '' }, coins: 10 });
  });

  it('claimDaily succeeds once per day and mutates only profile.dailyChallenge', () => {
    const profile = { coins: 500, stats: { stunts: 3 }, dailyChallenge: { date: '' } };
    const statsRef = profile.stats;
    const res = claimDaily(profile, '2026-12-21');
    expect(res).toEqual({
      ok: true,
      dayKey: '2026-12-21',
      siteId: 'beach',
      bonusCoins: 120,
      bonusXp: 60,
      reason: '',
      streak: 1,
      best: 1,
    });
    expect(profile.dailyChallenge).toEqual({ date: '2026-12-21', streak: 1, best: 1 });
    expect(profile.coins).toBe(500);
    expect(profile.stats).toBe(statsRef);
    expect(profile.stats).toEqual({ stunts: 3 });
    expect(dailyStatus(profile, '2026-12-21').done).toBe(true);

    // second claim on the same day fails without touching the profile
    const again = claimDaily(profile, '2026-12-21');
    expect(again).toEqual({
      ok: false,
      reason: '今日已完成',
      dayKey: '2026-12-21',
      siteId: 'beach',
      bonusCoins: 0,
      bonusXp: 0,
      streak: 0,
      best: 0,
    });
    expect(profile.dailyChallenge).toEqual({ date: '2026-12-21', streak: 1, best: 1 });

    // the next day succeeds again and overwrites the marker
    const next = claimDaily(profile, '2026-12-22');
    expect(next).toEqual({
      ok: true,
      dayKey: '2026-12-22',
      siteId: 'quay',
      bonusCoins: 120,
      bonusXp: 60,
      reason: '',
      streak: 2,
      best: 2,
    });
    expect(profile.dailyChallenge).toEqual({ date: '2026-12-22', streak: 2, best: 2 });
    expect(dailyStatus(profile, '2026-12-21').done).toBe(false);

    // profile without a dailyChallenge field gets one; dirty field is repaired
    const bare = { coins: 1 };
    expect(claimDaily(bare, '2026-12-23')).toMatchObject({ ok: true, siteId: 'court' });
    expect(bare).toEqual({ coins: 1, dailyChallenge: { date: '2026-12-23', streak: 1, best: 1 } });
    const dirty = { dailyChallenge: 'oops' };
    expect(claimDaily(dirty, '2026-12-23').ok).toBe(true);
    expect(dirty.dailyChallenge).toEqual({ date: '2026-12-23', streak: 1, best: 1 });
  });

  it('claimDaily rejects invalid day keys and non-object profiles', () => {
    const fresh = { dailyChallenge: { date: '' } };
    for (const badKey of ['', 'bad', '2026-13-99', '2026-02-30', '2026-2-3', null, 20261221, {}]) {
      const p = { dailyChallenge: { date: '' } };
      const res = claimDaily(p, badKey);
      expect(res).toMatchObject({ ok: false, reason: '无效日期', siteId: 'beach', bonusCoins: 0, bonusXp: 0 });
      expect(res.dayKey).toBe(typeof badKey === 'string' ? badKey : '');
      expect(p).toEqual({ dailyChallenge: { date: '' } }); // untouched
    }
    for (const badProfile of [undefined, null, 'profile', 42, true, [], ['x']]) {
      const res = claimDaily(badProfile, '2026-12-21');
      expect(res).toEqual({
        ok: false,
        reason: '存档无效',
        dayKey: '2026-12-21',
        siteId: 'beach',
        bonusCoins: 0,
        bonusXp: 0,
        streak: 0,
        best: 0,
      });
    }
    // valid profile with no dailyChallenge → first claim still works
    const p = {};
    expect(claimDaily(p, '2026-12-21').ok).toBe(true);
    expect(p.dailyChallenge).toEqual({ date: '2026-12-21', streak: 1, best: 1 });
    expect(fresh).toEqual({ dailyChallenge: { date: '' } });
    // default dayKey (today) works
    const todayP = {};
    const todayRes = claimDaily(todayP);
    expect(todayRes.ok).toBe(true);
    expect(todayRes.dayKey).toBe(localDayKey());
    expect(todayRes.siteId).toBe(dailySiteForDay(localDayKey()));
    expect(claimDaily(todayP).reason).toBe('今日已完成');
  });

  it('4.11 claimDaily builds consecutive-day streaks, keeps best across a gap and upgrades legacy { date } saves', () => {
    const profile = { dailyChallenge: { date: '' } };
    // legacy 4.10 save: only { date } stored → next day continues from streak 1 → 2
    profile.dailyChallenge = { date: '2026-12-20' };
    expect(dailyStreak(profile, '2026-12-21')).toEqual({ streak: 1, best: 1, claimedToday: false });
    const r1 = claimDaily(profile, '2026-12-21');
    expect(r1).toMatchObject({ ok: true, streak: 2, best: 2 });
    expect(profile.dailyChallenge).toEqual({ date: '2026-12-21', streak: 2, best: 2 });
    // same-day claim first (before streak test) fails and leaves streak intact
    expect(claimDaily(profile, '2026-12-21')).toMatchObject({ ok: false, streak: 0, best: 0 });
    expect(profile.dailyChallenge).toEqual({ date: '2026-12-21', streak: 2, best: 2 });
    // third consecutive day → streak 3, best 3 (month boundary)
    const r2 = claimDaily(profile, '2026-12-22');
    expect(r2).toMatchObject({ ok: true, streak: 3, best: 3 });
    // skip a day → streak resets to 1, best keeps 3
    const r3 = claimDaily(profile, '2026-12-24');
    expect(r3).toMatchObject({ ok: true, streak: 1, best: 3 });
    expect(profile.dailyChallenge).toEqual({ date: '2026-12-24', streak: 1, best: 3 });
    // gap then consecutive run: 2026-12-31 → 2027-01-01 (year boundary) extends to 2
    const p2 = { dailyChallenge: { date: '2026-12-30', streak: 4, best: 4 } };
    expect(claimDaily(p2, '2026-12-31')).toMatchObject({ ok: true, streak: 5, best: 5 });
    expect(claimDaily(p2, '2027-01-01')).toMatchObject({ ok: true, streak: 6, best: 6 });
    expect(p2.dailyChallenge).toEqual({ date: '2027-01-01', streak: 6, best: 6 });
    // leap day continuity: 2024-02-28 → 2024-02-29 → 2024-03-01
    const p3 = { dailyChallenge: { date: '2024-02-28', streak: 1, best: 1 } };
    expect(claimDaily(p3, '2024-02-29')).toMatchObject({ ok: true, streak: 2, best: 2 });
    expect(claimDaily(p3, '2024-03-01')).toMatchObject({ ok: true, streak: 3, best: 3 });
    // dirty stored streak / best are sanitised before computing
    const p4 = { dailyChallenge: { date: '2026-12-21', streak: 'x', best: -5 } };
    expect(claimDaily(p4, '2026-12-22')).toMatchObject({ ok: true, streak: 2, best: 2 });
    const p5 = { dailyChallenge: { date: '2026-12-21', streak: 4.9, best: 9 } };
    expect(claimDaily(p5, '2026-12-22')).toMatchObject({ ok: true, streak: 5, best: 9 });
    // future stored date → considered a gap, streak resets to 1, best kept
    const p6 = { dailyChallenge: { date: '2026-12-25', streak: 7, best: 7 } };
    expect(claimDaily(p6, '2026-12-21')).toMatchObject({ ok: true, streak: 1, best: 7 });
    expect(p6.dailyChallenge).toEqual({ date: '2026-12-21', streak: 1, best: 7 });
  });

  it('4.11 dailyStreak reports the live / carried / broken streak without mutating the profile', () => {
    // today claimed → claimedToday true with today's streak
    const today = { dailyChallenge: { date: '2026-12-21', streak: 3, best: 5 } };
    expect(dailyStreak(today, '2026-12-21')).toEqual({ streak: 3, best: 5, claimedToday: true });
    // yesterday claimed, today not yet → streak is carried (still alive), claimedToday false
    expect(dailyStreak(today, '2026-12-22')).toEqual({ streak: 3, best: 5, claimedToday: false });
    // day after tomorrow → broken (0), best retained
    expect(dailyStreak(today, '2026-12-23')).toEqual({ streak: 0, best: 5, claimedToday: false });
    // day before the stored date (future stored date / not yet started) → broken
    expect(dailyStreak(today, '2026-12-20')).toEqual({ streak: 0, best: 5, claimedToday: false });
    // legacy { date } → streak 1 / best 1
    expect(dailyStreak({ dailyChallenge: { date: '2026-12-21' } }, '2026-12-21')).toEqual({ streak: 1, best: 1, claimedToday: true });
    // best is raised to at least the stored streak
    expect(dailyStreak({ dailyChallenge: { date: '2026-12-21', streak: 4, best: 2 } }, '2026-12-21')).toEqual({ streak: 4, best: 4, claimedToday: true });
    // unstored/empty date, malformed profile or invalid dayKey → all zero/false
    for (const p of [{ dailyChallenge: { date: '' } }, {}, null, undefined, 'x', [], { dailyChallenge: null }, { dailyChallenge: { date: 'bad' } }]) {
      expect(dailyStreak(p, '2026-12-21')).toEqual({ streak: 0, best: 0, claimedToday: false });
    }
    for (const badKey of ['', 'bad', '2026-13-99', null, 42]) {
      expect(dailyStreak(today, badKey)).toEqual({ streak: 0, best: 0, claimedToday: false });
    }
    // default dayKey = today
    const nowKey = localDayKey();
    const nowProfile = { dailyChallenge: { date: nowKey, streak: 2, best: 2 } };
    expect(dailyStreak(nowProfile)).toEqual({ streak: 2, best: 2, claimedToday: true });
    // read-only
    const snap = JSON.parse(JSON.stringify(today));
    dailyStreak(today, '2026-12-22');
    expect(today).toEqual(snap);
  });
});
