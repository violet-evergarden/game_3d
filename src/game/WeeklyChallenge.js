/**
 * Pelican City Ride 4.13 — weekly stunt challenge (pure logic).
 *
 * Each ISO week (Monday → Sunday, keyed `YYYY-Www` from the calendar date of
 * the day key) features one of the three stunt sites (beach → quay → court,
 * rotating deterministically every Monday). Reaching that site's gold-medal
 * score during the week lets the caller claim a once-per-week bonus
 * (coins + XP) the first time it happens; the best score of the week is kept
 * even before the target is reached.
 *
 * No three.js / DOM imports so it can be unit-tested in Node and wired into
 * StuntChallengeSystem / GameMenus directly.
 */
import { challengeById } from './StuntChallenge.js';

export const WEEKLY_CHALLENGE = Object.freeze({
  SITES: Object.freeze(['beach', 'quay', 'court']),
  BONUS_COINS: 200,
  BONUS_XP: 150,
});

/** 4.15: maximum entries kept in `profile.weeklyHistory` (most recent weeks). */
export const WEEKLY_HISTORY_MAX = 4;

const DAY_MS = 86400000;
const WEEK_MS = 7 * DAY_MS;
const DAY_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const WEEK_KEY_RE = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;

/**
 * Parse a strict "YYYY-MM-DD" day key as a real UTC calendar date.
 * Returns `{ y, m, d, ms, days }` (days = UTC day number since 1970-01-01) or
 * null when the key is malformed / not a real calendar date.
 */
function parseDayKey(dayKey) {
  if (typeof dayKey !== 'string') return null;
  const match = DAY_KEY_RE.exec(dayKey);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const ms = Date.UTC(y, m - 1, d);
  if (!Number.isFinite(ms)) return null;
  const dt = new Date(ms);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return { y, m, d, ms, days: Math.floor(ms / DAY_MS) };
}

/**
 * Local calendar day key "YYYY-MM-DD" for a Date (defaults to now).
 * Invalid dates — including an explicit `null` — return ''.
 * @param {Date} [date]
 * @returns {string}
 */
export function localDayKey(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * ISO 8601 week key `YYYY-Www` for the calendar date encoded in `dayKey`
 * (Monday-based weeks, week 1 contains the year's first Thursday).
 * Invalid day keys return ''.
 * @param {string} dayKey
 * @returns {string}
 */
export function weeklyKeyForDay(dayKey) {
  const parsed = parseDayKey(dayKey);
  if (!parsed) return '';
  const dt = new Date(parsed.ms);
  const day = dt.getUTCDay() || 7; // Mon=1 … Sun=7
  dt.setUTCDate(dt.getUTCDate() + 4 - day); // Thursday of this ISO week
  const isoYear = dt.getUTCFullYear();
  const yearStart = Date.UTC(isoYear, 0, 1);
  const week = Math.ceil(((dt.getTime() - yearStart) / DAY_MS + 1) / 7);
  return `${isoYear}-W${String(week).padStart(2, '0')}`;
}

/** UTC midnight timestamp for a proleptic Gregorian date (safe for years 0–99). */
function utcDayMs(y, m, d) {
  const dt = new Date(0);
  dt.setUTCFullYear(y, m - 1, d);
  dt.setUTCHours(0, 0, 0, 0);
  return dt.getTime();
}

/** Format a UTC timestamp as a zero-padded "YYYY-MM-DD" day key. */
function formatUtcDayKey(ms) {
  const dt = new Date(ms);
  return `${String(dt.getUTCFullYear()).padStart(4, '0')}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/** Number of ISO weeks (52 or 53) in ISO week-year `year`. */
function isoWeeksInYear(year) {
  // Dec 28 is always inside the last ISO week of its calendar year.
  const dec28 = utcDayMs(year, 12, 28);
  const dow = new Date(dec28).getUTCDay() || 7; // Mon=1 … Sun=7
  const thursday = dec28 + (4 - dow) * DAY_MS;
  return Math.ceil(((thursday - utcDayMs(year, 1, 1)) / DAY_MS + 1) / 7);
}

/**
 * 4.17: resolve an ISO week key `YYYY-Www` (Monday → Sunday) to its UTC
 * calendar date range. Returns `{ startKey, endKey, label }` where label is
 * `'YYYY-MM-DD ~ YYYY-MM-DD'`, or null when the key is malformed or the week
 * does not exist in that ISO year (e.g. `2025-W53`).
 * @param {string} weekKey
 * @returns {{ startKey: string, endKey: string, label: string } | null}
 */
export function weekRangeInfo(weekKey) {
  if (typeof weekKey !== 'string' || !WEEK_KEY_RE.test(weekKey)) return null;
  const year = Number(weekKey.slice(0, 4));
  const week = Number(weekKey.slice(6));
  if (!Number.isInteger(year) || !Number.isInteger(week) || week < 1) return null;
  if (week > isoWeeksInYear(year)) return null;
  // ISO week 1 always contains Jan 4; its Monday anchors every other week.
  const jan4 = utcDayMs(year, 1, 4);
  const jan4Dow = new Date(jan4).getUTCDay() || 7; // Mon=1 … Sun=7
  const week1Monday = jan4 - (jan4Dow - 1) * DAY_MS;
  const startMs = week1Monday + (week - 1) * WEEK_MS;
  const endMs = startMs + 6 * DAY_MS;
  const startKey = formatUtcDayKey(startMs);
  const endKey = formatUtcDayKey(endMs);
  return { startKey, endKey, label: `${startKey} ~ ${endKey}` };
}

/**
 * 4.17: readable date range label for an ISO week key
 * (e.g. `'2026-12-21 ~ 2026-12-27'`); invalid / non-existent week keys
 * fall back to `'—'`.
 * @param {string} weekKey
 * @returns {string}
 */
export function weekRangeLabel(weekKey) {
  const info = weekRangeInfo(weekKey);
  return info ? info.label : '—';
}

/** Monday-based week index (integer, increments by 1 every Monday) or null. */
function weekIndexForDay(dayKey) {
  const parsed = parseDayKey(dayKey);
  if (!parsed) return null;
  const dow = new Date(parsed.ms).getUTCDay() || 7;
  const mondayMs = parsed.ms - (dow - 1) * DAY_MS;
  return Math.floor(mondayMs / WEEK_MS);
}

/**
 * Deterministic featured site for the week containing `dayKey`: rotates
 * beach → quay → court every Monday, so consecutive weeks always differ.
 * Invalid day keys fall back to beach.
 * @param {string} [dayKey]
 * @returns {'beach' | 'quay' | 'court'}
 */
export function weeklySiteForDay(dayKey = localDayKey()) {
  const idx = weekIndexForDay(dayKey);
  if (idx === null) return WEEKLY_CHALLENGE.SITES[0];
  const sites = WEEKLY_CHALLENGE.SITES;
  return sites[((idx % sites.length) + sites.length) % sites.length];
}

/**
 * Gold-medal score line for a site (beach 32 / quay 26 / court 24); unknown
 * ids fall back to the beach challenge (same as challengeById).
 * @param {string} siteId
 * @returns {number}
 */
export function weeklyTargetForSite(siteId) {
  const cfg = challengeById(siteId);
  const tiers = Array.isArray(cfg?.tiers) ? cfg.tiers : [];
  let target = 0;
  for (const t of tiers) {
    const min = Number(t?.min);
    if (Number.isFinite(min) && min > target) target = min;
  }
  return target;
}

/**
 * True when siteId is a valid site and equals this week's featured site.
 * @param {string} siteId
 * @param {string} [dayKey]
 */
export function isWeeklySite(siteId, dayKey = localDayKey()) {
  return WEEKLY_CHALLENGE.SITES.includes(siteId) && siteId === weeklySiteForDay(dayKey);
}

/**
 * Read-only weekly status for the profile and day key.
 * Returns `{ dayKey, weekKey, siteId, target, best, done, bonusCoins, bonusXp }`.
 * Only a stored `weeklyChallenge.week` matching the current ISO week counts;
 * old weeks are ignored (best 0 / done false). Safe for missing profiles and
 * invalid day keys; never mutates the profile.
 * @param {object | null | undefined} profile
 * @param {string} [dayKey]
 */
export function weeklyStatus(profile, dayKey = localDayKey()) {
  const key = typeof dayKey === 'string' ? dayKey : '';
  const weekKey = weeklyKeyForDay(key);
  const bonusCoins = WEEKLY_CHALLENGE.BONUS_COINS;
  const bonusXp = WEEKLY_CHALLENGE.BONUS_XP;
  if (!weekKey) {
    const siteId = WEEKLY_CHALLENGE.SITES[0];
    return { dayKey: key, weekKey: '', siteId, target: weeklyTargetForSite(siteId), best: 0, done: false, bonusCoins, bonusXp };
  }
  const siteId = weeklySiteForDay(key);
  const target = weeklyTargetForSite(siteId);
  let best = 0;
  let done = false;
  const wc = profile && typeof profile === 'object' && !Array.isArray(profile)
    && profile.weeklyChallenge && typeof profile.weeklyChallenge === 'object'
    ? profile.weeklyChallenge : null;
  if (wc && wc.week === weekKey) {
    if (typeof wc.best === 'number' && Number.isFinite(wc.best)) {
      best = Math.min(9999, Math.max(0, Math.trunc(wc.best)));
    }
    done = wc.claimed === true;
  }
  return { dayKey: key, weekKey, siteId, target, best, done, bonusCoins, bonusXp };
}

/**
 * 4.15: normalise the weekly challenge history list to at most
 * `WEEKLY_HISTORY_MAX` entries `{ week, siteId, best, claimed }` sorted by
 * week key descending (newest → oldest). Non-array input returns [].
 * Items with an invalid week key or unknown siteId are dropped; `best` is
 * truncated to 0..9999 (non-numeric → 0) and `claimed` is strict true.
 * Duplicate weeks merge into one entry: best = max, claimed = OR, and siteId
 * comes from the entry with the higher best (first seen on a tie).
 * Never mutates the input.
 * @param {unknown} v
 * @returns {Array<{week: string, siteId: string, best: number, claimed: boolean}>}
 */
export function normalizeWeeklyHistory(v) {
  if (!Array.isArray(v)) return [];
  const byWeek = new Map();
  for (const raw of v) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    if (typeof raw.week !== 'string' || !WEEK_KEY_RE.test(raw.week)) continue;
    if (typeof raw.siteId !== 'string' || !WEEKLY_CHALLENGE.SITES.includes(raw.siteId)) continue;
    const best = typeof raw.best === 'number' && Number.isFinite(raw.best)
      ? Math.min(9999, Math.max(0, Math.trunc(raw.best))) : 0;
    const claimed = raw.claimed === true;
    const prev = byWeek.get(raw.week);
    if (!prev) {
      byWeek.set(raw.week, { week: raw.week, siteId: raw.siteId, best, claimed });
    } else {
      byWeek.set(raw.week, {
        week: raw.week,
        siteId: best > prev.best ? raw.siteId : prev.siteId,
        best: Math.max(prev.best, best),
        claimed: prev.claimed || claimed,
      });
    }
  }
  return [...byWeek.values()]
    .sort((a, b) => (a.week < b.week ? 1 : a.week > b.week ? -1 : 0))
    .slice(0, WEEKLY_HISTORY_MAX);
}

/**
 * 4.15: read-only normalised copy of `profile.weeklyHistory` (safe for missing
 * / malformed profiles, never mutates the profile).
 * @param {object | null | undefined} profile
 */
export function weeklyHistoryFor(profile) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return [];
  return normalizeWeeklyHistory(profile.weeklyHistory);
}

/**
 * Record one stunt-challenge finish for the weekly challenge.
 * `outcome` is `{ siteId, score }`. Only a finish on this week's featured site
 * updates `profile.weeklyChallenge = { week, best, claimed }` (best keeps the
 * highest score of the week; claiming happens once per week as soon as best
 * reaches the site's gold-medal target) and upserts this week in
 * `profile.weeklyHistory` (most recent `WEEKLY_HISTORY_MAX` weeks, newest
 * first). Other sites leave the profile untouched. Returns:
 *   { ok, reason?, weekKey, siteId, target, best, claimed, done, bonusCoins, bonusXp }
 * where `claimed` is true only on the call that awards this week's bonus
 * (bonusCoins / bonusXp are 0 otherwise) and `done` reflects whether the week
 * is already claimed after this call.
 * Invalid day key / profile → `{ ok: false, reason, claimed: false, bonusCoins: 0,
 * bonusXp: 0, best: 0, target: 0, weekKey: '', siteId: '', done: false }`.
 * @param {object} profile
 * @param {{siteId?: string, score?: number}} [outcome]
 * @param {string} [dayKey]
 */
export function recordWeekly(profile, outcome = {}, dayKey = localDayKey()) {
  const key = typeof dayKey === 'string' ? dayKey : '';
  const weekKey = weeklyKeyForDay(key);
  const fail = (reason, extra = {}) => ({
    ok: false,
    reason,
    weekKey: extra.weekKey || '',
    siteId: extra.siteId || '',
    target: extra.target || 0,
    best: extra.best || 0,
    claimed: false,
    done: false,
    bonusCoins: 0,
    bonusXp: 0,
  });
  if (!weekKey) return fail('无效日期');
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    return fail('存档无效', { weekKey, siteId: weeklySiteForDay(key), target: weeklyTargetForSite(weeklySiteForDay(key)) });
  }
  const weeklySite = weeklySiteForDay(key);
  const target = weeklyTargetForSite(weeklySite);
  const o = outcome !== null && typeof outcome === 'object' ? outcome : {};
  const siteId = typeof o.siteId === 'string' ? o.siteId : '';
  const rawScore = Number(o.score);
  const score = Number.isFinite(rawScore) && rawScore > 0 ? Math.min(9999, Math.trunc(rawScore)) : 0;

  const prev = profile.weeklyChallenge && typeof profile.weeklyChallenge === 'object'
    ? profile.weeklyChallenge : null;
  const sameWeek = Boolean(prev && prev.week === weekKey);
  const prevBestRaw = sameWeek && typeof prev.best === 'number' && Number.isFinite(prev.best)
    ? Math.trunc(prev.best) : 0;
  const prevBest = Math.min(9999, Math.max(0, prevBestRaw));
  const prevClaimed = sameWeek && prev.claimed === true;

  if (siteId !== weeklySite) {
    // not this week's featured site: best-effort no-op on the stored record
    return {
      ok: true, weekKey, siteId: weeklySite, target, best: prevBest, claimed: false, done: prevClaimed, bonusCoins: 0, bonusXp: 0,
    };
  }

  const best = Math.max(prevBest, score);
  let claimedNow = false;
  let claimedAfter = prevClaimed;
  if (!claimedAfter && best >= target) {
    claimedAfter = true;
    claimedNow = true;
  }
  profile.weeklyChallenge = { week: weekKey, best, claimed: claimedAfter };
  // 4.15: keep the most recent weeks' results alongside the live weekly record.
  // Only a finish on this week's featured site reaches here (other sites leave
  // both `weeklyChallenge` and `weeklyHistory` untouched).
  const history = normalizeWeeklyHistory(profile.weeklyHistory);
  const prevEntry = history.find((h) => h.week === weekKey);
  const nextHistory = history.filter((h) => h.week !== weekKey);
  nextHistory.push({
    week: weekKey,
    siteId: weeklySite,
    best: Math.max(prevEntry ? prevEntry.best : 0, best),
    claimed: (prevEntry ? prevEntry.claimed : false) || claimedAfter,
  });
  nextHistory.sort((a, b) => (a.week < b.week ? 1 : a.week > b.week ? -1 : 0));
  profile.weeklyHistory = nextHistory.slice(0, WEEKLY_HISTORY_MAX);
  return {
    ok: true,
    weekKey,
    siteId: weeklySite,
    target,
    best,
    claimed: claimedNow,
    done: claimedAfter,
    bonusCoins: claimedNow ? WEEKLY_CHALLENGE.BONUS_COINS : 0,
    bonusXp: claimedNow ? WEEKLY_CHALLENGE.BONUS_XP : 0,
  };
}

export { WEEK_KEY_RE };
