/**
 * Pelican City Ride 4.10/4.11 — daily stunt challenge (pure logic).
 *
 * One of the three stunt sites (beach → quay → court) is featured each local
 * calendar day. Completing that day's site challenge lets the caller claim a
 * once-per-day bonus (coins + XP). The featured site is derived deterministically
 * from the UTC day number of the "YYYY-MM-DD" day key, so consecutive days
 * always rotate to a different site.
 *
 * 4.11: profile.dailyChallenge is `{ date, streak, best }` — claiming on the
 * local calendar day right after the stored date extends the streak, otherwise
 * it restarts at 1; `best` keeps the longest streak ever reached. Legacy
 * `{ date }` saves are read as streak 1 / best 1.
 *
 * No three.js / DOM imports so it can be unit-tested in Node and wired into the
 * Game loop and menus directly.
 */

export const DAILY_CHALLENGE = Object.freeze({
  SITES: Object.freeze(['beach', 'quay', 'court']),
  BONUS_COINS: 120,
  BONUS_XP: 60,
});

const DAY_MS = 86400000;
const DAY_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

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
 * Uses local time (getFullYear / getMonth + 1 / getDate), zero-padded.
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
 * Deterministic site id ('beach' | 'quay' | 'court') for a day key.
 * Parses YYYY-MM-DD as UTC, takes the UTC day number and maps it with
 * `((days % 3) + 3) % 3` onto DAILY_CHALLENGE.SITES, so consecutive valid days
 * rotate to different sites. Invalid day keys fall back to 'beach'.
 * @param {string} dayKey
 * @returns {'beach' | 'quay' | 'court'}
 */
export function dailySiteForDay(dayKey) {
  const parsed = parseDayKey(dayKey);
  if (!parsed) return DAILY_CHALLENGE.SITES[0];
  const sites = DAILY_CHALLENGE.SITES;
  const idx = ((parsed.days % sites.length) + sites.length) % sites.length;
  return sites[idx];
}

/**
 * True when siteId is a valid site and equals dailySiteForDay(dayKey).
 * @param {string} siteId
 * @param {string} [dayKey]
 */
export function isDailySite(siteId, dayKey = localDayKey()) {
  return DAILY_CHALLENGE.SITES.includes(siteId) && siteId === dailySiteForDay(dayKey);
}

/**
 * 4.11: streak summary for the given profile & day key.
 * - claimedToday: the stored date equals dayKey (streak is today's live streak).
 * - yesterday claimed, today not yet claimed: streak stays alive (carried value).
 * - gap of 2+ days, future date, or invalid dayKey → streak 0.
 * - best always reports the stored all-time best (0 when nothing is stored).
 * Read-only; safe for missing / malformed profiles.
 * @param {object | null | undefined} profile
 * @param {string} [dayKey]
 * @returns {{ streak: number, best: number, claimedToday: boolean }}
 */
export function dailyStreak(profile, dayKey = localDayKey()) {
  const key = typeof dayKey === 'string' ? dayKey : '';
  const today = parseDayKey(key);
  if (!today) return { streak: 0, best: 0, claimedToday: false };
  const dc = profile && typeof profile === 'object' && !Array.isArray(profile)
    && profile.dailyChallenge && typeof profile.dailyChallenge === 'object'
    ? profile.dailyChallenge : null;
  if (!dc) return { streak: 0, best: 0, claimedToday: false };
  const prev = parseDayKey(dc.date);
  if (!prev) return { streak: 0, best: 0, claimedToday: false };
  const rawStreak = typeof dc.streak === 'number' && Number.isFinite(dc.streak) ? Math.trunc(dc.streak) : 1;
  const rawBest = typeof dc.best === 'number' && Number.isFinite(dc.best) ? Math.trunc(dc.best) : 0;
  const storedStreak = Math.min(9999, Math.max(1, rawStreak));
  const storedBest = Math.min(9999, Math.max(storedStreak, rawBest));
  if (prev.days === today.days) return { streak: storedStreak, best: storedBest, claimedToday: true };
  if (today.days - prev.days === 1) return { streak: storedStreak, best: storedBest, claimedToday: false };
  return { streak: 0, best: storedBest, claimedToday: false };
}

/**
 * Read-only status for the given profile & day key.
 * Safe for missing profiles and invalid day keys (always returns the full shape;
 * `done` is false unless the day key is valid and already claimed).
 * @param {object | null | undefined} profile
 * @param {string} [dayKey]
 */
export function dailyStatus(profile, dayKey = localDayKey()) {
  const key = typeof dayKey === 'string' ? dayKey : '';
  const valid = parseDayKey(key) !== null;
  const claimed = profile && typeof profile === 'object' ? profile.dailyChallenge?.date : undefined;
  return {
    dayKey: key,
    siteId: dailySiteForDay(key),
    done: valid && typeof claimed === 'string' && claimed === key,
    bonusCoins: DAILY_CHALLENGE.BONUS_COINS,
    bonusXp: DAILY_CHALLENGE.BONUS_XP,
  };
}

/**
 * Claim today's daily bonus for the given profile.
 * Mutates `profile.dailyChallenge = { date: dayKey, streak, best }` on the first
 * successful claim; claiming on the day right after the stored date extends the
 * streak, otherwise it restarts at 1. Invalid day key / non-object profile /
 * already claimed today → `{ ok: false, ..., streak: 0, best: 0 }` with reasons
 * '无效日期' / '存档无效' / '今日已完成'.
 * @param {object} profile
 * @param {string} [dayKey]
 */
export function claimDaily(profile, dayKey = localDayKey()) {
  const key = typeof dayKey === 'string' ? dayKey : '';
  const siteId = dailySiteForDay(key);
  const today = parseDayKey(key);
  const fail = (reason) => ({ ok: false, reason, dayKey: key, siteId, bonusCoins: 0, bonusXp: 0, streak: 0, best: 0 });
  if (!today) return fail('无效日期');
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return fail('存档无效');
  const prev = profile.dailyChallenge && typeof profile.dailyChallenge === 'object'
    ? profile.dailyChallenge
    : null;
  const claimed = prev ? prev.date : undefined;
  if (claimed === key) return fail('今日已完成');
  const prevParsed = prev ? parseDayKey(prev.date) : null;
  const rawPrevStreak = prev && typeof prev.streak === 'number' && Number.isFinite(prev.streak)
    ? Math.trunc(prev.streak) : 1;
  const prevStreak = Math.min(9999, Math.max(1, rawPrevStreak));
  const rawPrevBest = prev && typeof prev.best === 'number' && Number.isFinite(prev.best)
    ? Math.trunc(prev.best) : 0;
  const prevBest = Math.min(9999, Math.max(0, rawPrevBest));
  const streak = prevParsed && today.days - prevParsed.days === 1
    ? Math.min(9999, prevStreak + 1)
    : 1;
  const best = Math.max(streak, prevBest);
  profile.dailyChallenge = { date: key, streak, best };
  return {
    ok: true,
    dayKey: key,
    siteId,
    bonusCoins: DAILY_CHALLENGE.BONUS_COINS,
    bonusXp: DAILY_CHALLENGE.BONUS_XP,
    reason: '',
    streak,
    best,
  };
}
