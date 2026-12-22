/**
 * Pelican City Ride 4.0 — versioned save data & migrations (pure module).
 *
 * Kept free of THREE / DOM imports so the migration chain, validation and
 * export/import payloads can be unit-tested directly in Node.
 *
 * Storage layout:
 *   pelican_roundabout_profile_v4   ← current profile (has `saveVersion: 4`)
 *   pelican_roundabout_profile_v2   ← legacy 2.x / 3.x profile, migrated on first load
 */
import { BIKE_TYPES, BIKE_UPGRADE_ORDER, normalizeBikeUpgrades } from './BikeTypes.js';
import { normalizeWeapons, normalizeWeaponUpgrades } from './Weapons.js';
import { normalizeWeeklyHistory } from './WeeklyChallenge.js';

export const SAVE_KEY = 'pelican_roundabout_profile_v4';
export const BACKUP_KEY = 'pelican_roundabout_profile_v4_backup';
export const LEGACY_KEYS = ['pelican_roundabout_profile_v2'];
export const SAVE_VERSION = 4;
export const MAX_LEVEL = 30;
export const EXPORT_SIGNATURE = 'pelican-city-ride-save';

// 4.4: multi-save slots (slot 1 keeps the legacy SAVE_KEY for backward compatibility)
// and rotating backups (newest → BACKUP_KEY, older → `_2` / `_3`).
export const ACTIVE_SLOT_KEY = 'pelican_roundabout_active_slot_v1';
export const SLOT_COUNT = 3;
export const MAX_BACKUPS = 3;

/** Coerce a slot id to an integer in 1..SLOT_COUNT, or null when invalid. */
export function normalizeSlot(n) {
  if (typeof n === 'string' && n.trim() === '') return null;
  const v = Number(n);
  return Number.isInteger(v) && v >= 1 && v <= SLOT_COUNT ? v : null;
}

/**
 * Storage key for a save slot. Slot 1 reuses `pelican_roundabout_profile_v4`
 * (backward compatible); slots 2 / 3 live under `..._slot2` / `..._slot3`.
 */
export function slotSaveKey(slot = 1) {
  const n = normalizeSlot(slot) ?? 1;
  return n === 1 ? SAVE_KEY : `${SAVE_KEY}_slot${n}`;
}

/**
 * Storage key for a backup position within a slot:
 * index 0 = newest (BACKUP_KEY for slot 1), 1 → `_2`, 2 → `_3`.
 */
export function slotBackupKey(slot = 1, index = 0) {
  const n = normalizeSlot(slot) ?? 1;
  const base = n === 1 ? BACKUP_KEY : `${SAVE_KEY}_slot${n}_backup`;
  const i = Number.isInteger(Number(index)) && Number(index) > 0 ? Math.floor(Number(index)) : 0;
  return i === 0 ? base : `${base}_${i + 1}`;
}

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const STAT_NUMERIC = [
  'earned', 'spent', 'fish', 'goldenFish', 'specialFish', 'chests', 'souvenirs',
  'racesRun', 'racesWon', 'missionCount', 'taxiFares', 'taxiEarned', 'deliveries',
  'deliveryEarned', 'bestCombo', 'stunts', 'trickSpins', 'trickFlips', 'trickBestCombo',
  'carnivalRides', 'carnivalSnacks', 'carnivalDraws',
  // 4.7 weapons, beach stunt challenge & carnival ring toss
  'weaponKos', 'stuntChallenges', 'stuntChallengeBest',
  'ringTossGames', 'ringTossRings', 'ringTossPerfects',
  // 4.8 shield damage absorption (stuntChallengeBests is normalised separately as a whitelisted object)
  'shieldAbsorbed',
  // 4.10 daily stunt challenge completions
  'dailyChallenges',
  // 4.13 weekly stunt challenge completions
  'weeklyChallenges',
];
const RECORD_NUMERIC = [
  'driftBest', 'totalEarned', 'ko', 'deliveries', 'arrests', 'bailPaid', 'bestSpeed',
  'driftTotal', 'flyovers', 'escapes', 'punches', 'walkDist', 'bikeDist', 'driveDist',
  'airTime', 'bikeJumps', 'trickScore',
];
const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const int = (v, fallback = 0, min = -Infinity) => Math.max(min, Math.floor(num(v, fallback)));
const clone = (v) => JSON.parse(JSON.stringify(v));

export function defaultStats() {
  return {
    earned: 0, spent: 0, fish: 0,
    goldenFish: 0, specialFish: 0,
    chests: 0, souvenirs: 0,
    racesRun: 0, racesWon: 0,
    raceWins: {},
    visits: {},
    missionCount: 0,
    // 4.1 city jobs
    taxiFares: 0, taxiEarned: 0,
    deliveries: 0, deliveryEarned: 0, bestCombo: 0,
    // 4.2 street stunts & beach carnival
    stunts: 0, trickSpins: 0, trickFlips: 0, trickBestCombo: 0,
    carnivalRides: 0, carnivalSnacks: 0,
    // 4.5 lucky draw counter (carnival)
    carnivalDraws: 0,
    // 4.7 weapons, beach stunt challenge & carnival ring toss
    weaponKos: 0, stuntChallenges: 0, stuntChallengeBest: 0,
    ringTossGames: 0, ringTossRings: 0, ringTossPerfects: 0,
    // 4.8 three-site stunt challenge bests (beach / quay / court) & shield absorption
    stuntChallengeBests: { beach: 0, quay: 0, court: 0 },
    shieldAbsorbed: 0,
    // 4.10 daily stunt challenge completions
    dailyChallenges: 0,
    // 4.13 weekly stunt challenge completions
    weeklyChallenges: 0,
  };
}

/** Whitelist keys for per-site stunt challenge best scores (4.8). */
export const STUNT_CHALLENGE_SITES = ['beach', 'quay', 'court'];

/**
 * Normalise `stats.stuntChallengeBests` into `{ beach, quay, court }`.
 * Only the whitelisted keys survive; non-numeric / missing / negative / malformed
 * values fall back to 0 (booleans, null, arrays and objects are rejected).
 */
export function normalizeStuntChallengeBests(raw) {
  const src = isObj(raw) ? raw : {};
  const toScore = (v) => {
    if (typeof v === 'number') return Number.isFinite(v) ? Math.max(0, v) : 0;
    if (typeof v === 'string' && v.trim() !== '') {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(0, n) : 0;
    }
    return 0;
  };
  const out = {};
  for (const site of STUNT_CHALLENGE_SITES) {
    const v = Object.prototype.hasOwnProperty.call(src, site) ? src[site] : 0;
    out[site] = toScore(v);
  }
  return out;
}

const DAY_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a strict "YYYY-MM-DD" key that names a real calendar date (UTC round-trip). */
function isValidDayKey(v) {
  if (typeof v !== 'string') return false;
  const m = DAY_KEY_RE.exec(v);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const ms = Date.UTC(y, mo - 1, d);
  if (!Number.isFinite(ms)) return false;
  const dt = new Date(ms);
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/**
 * 4.10/4.11: normalise the daily stunt challenge state to `{ date, streak, best }`.
 * Only strict, real calendar day keys survive; missing / malformed / dirty dates
 * reset everything to `{ date: '', streak: 0, best: 0 }`. A valid date with
 * missing streak / best (4.10 legacy `{ date }`) defaults to streak 1, best 1;
 * streak is clamped to 1..9999 and best is clamped to 0..9999 with best >= streak.
 */
export function normalizeDailyChallenge(raw) {
  const src = isObj(raw) ? raw : {};
  if (!isValidDayKey(src.date)) return { date: '', streak: 0, best: 0 };
  const toInt = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : fallback);
  const streak = Math.min(9999, Math.max(1, toInt(src.streak, 1)));
  const best = Math.min(9999, Math.max(streak, toInt(src.best, 0)));
  return { date: src.date, streak, best };
}

const WEEK_KEY_RE = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;

/**
 * 4.13: normalise the weekly stunt challenge record to
 * `{ week: 'YYYY-Www' | '', best, claimed }`. Only strict ISO-like week keys
 * survive; missing / malformed values reset everything to the empty record.
 */
export function normalizeWeeklyChallenge(raw) {
  const src = isObj(raw) ? raw : {};
  if (typeof src.week !== 'string' || !WEEK_KEY_RE.test(src.week)) {
    return { week: '', best: 0, claimed: false };
  }
  const best = typeof src.best === 'number' && Number.isFinite(src.best)
    ? Math.min(9999, Math.max(0, Math.trunc(src.best))) : 0;
  return { week: src.week, best, claimed: src.claimed === true };
}

export function defaultRecords() {
  return {
    driftBest: 0, raceBest: null, escapeBest: null, totalEarned: 0,
    ko: 0, deliveries: 0, arrests: 0, bailPaid: 0,
    bestSpeed: 0, driftTotal: 0, flyovers: 0, escapes: 0, punches: 0,
    walkDist: 0, bikeDist: 0, driveDist: 0, airTime: 0, bikeJumps: 0,
    trickScore: 0,
  };
}

export function defaultProfile() {
  return {
    saveVersion: SAVE_VERSION,
    coins: 500,
    owned: [], // [{ id, type, variant, upgrades: { engine, handling, armor } }]
    outfit: 'classic',
    outfits: ['classic'],
    // 4.7 melee weapons: always owns fists; active must be an owned weapon id
    weapons: { owned: ['fists'], active: 'fists' },
    // 4.9 per-weapon upgrade levels (sparse map: weapon id -> 1..3)
    weaponUpgrades: {},
    missions: {}, // id -> { done, times, best }
    records: defaultRecords(),
    stats: defaultStats(),
    _nextOwnedId: 1,
    progression: { level: 1, xp: 0, skillPoints: 0, skills: {} },
    bikes: { owned: ['standard'], active: 'standard', ridden: { standard: true }, upgrades: {} },
    collection: { chests: {}, souvenirs: {}, specialVehicles: {} },
    achievements: {}, // id -> { unlocked: true, progress, t }
    raceRecords: {}, // id -> { best, bestRank, wins, runs }
    // 4.2 city chapters: completed chapters + the latest earned title
    chapters: { completed: {}, title: '' },
    // 4.10/4.11 daily stunt challenge: last claimed local day key + streak / best
    dailyChallenge: { date: '', streak: 0, best: 0 },
    // 4.13 weekly stunt challenge: ISO week key, best score this week, claimed flag
    weeklyChallenge: { week: '', best: 0, claimed: false },
    // 4.15 recent weekly results (newest first, max 4): [{ week, siteId, best, claimed }]
    weeklyHistory: [],
  };
}

/** v2 (2.x / 3.x legacy save without saveVersion) → v3: add growth, bikes, collection, achievements, races. */
function migrate2to3(p) {
  const d = defaultProfile();
  p.progression = isObj(p.progression) ? p.progression : d.progression;
  p.bikes = isObj(p.bikes) ? p.bikes : d.bikes;
  p.collection = isObj(p.collection) ? p.collection : d.collection;
  p.achievements = isObj(p.achievements) ? p.achievements : {};
  p.raceRecords = isObj(p.raceRecords) ? p.raceRecords : {};
  return p;
}

/** v3 → v4: richer stats (race wins per race, landmark visits) and record counters. */
function migrate3to4(p) {
  const s = isObj(p.stats) ? p.stats : {};
  if (!isObj(s.raceWins)) s.raceWins = {};
  if (!isObj(s.visits)) s.visits = {};
  if (!Number.isFinite(s.racesRun)) s.racesRun = 0;
  if (!Number.isFinite(s.racesWon)) s.racesWon = 0;
  p.stats = s;
  return p;
}

const MIGRATIONS = {
  2: migrate2to3,
  3: migrate3to4,
};

/** Deep-normalise a profile so missing / malformed fields can never crash the game. */
export function normalizeProfile(input) {
  const d = defaultProfile();
  const p = isObj(input) ? input : {};
  const out = clone(d);
  out.saveVersion = SAVE_VERSION;
  out.coins = int(p.coins, d.coins, 0);
  out.outfit = typeof p.outfit === 'string' ? p.outfit : 'classic';
  out.outfits = Array.isArray(p.outfits) && p.outfits.length ? p.outfits.filter((x) => typeof x === 'string') : ['classic'];
  if (!out.outfits.includes('classic')) out.outfits.unshift('classic');
  out.owned = Array.isArray(p.owned) ? p.owned.filter(isObj).map((o) => ({
    id: int(o.id, 1, 1),
    type: typeof o.type === 'string' ? o.type : 'sedan',
    variant: int(o.variant, 0, 0),
    upgrades: {
      engine: int(o.upgrades?.engine, 0, 0),
      handling: int(o.upgrades?.handling, 0, 0),
      armor: int(o.upgrades?.armor, 0, 0),
    },
  })) : [];
  out._nextOwnedId = Math.max(int(p._nextOwnedId, 1, 1), ...out.owned.map((o) => o.id + 1));
  // 4.4: whitelist + coerce imported mission / race / achievement records (prevents HTML injection & non-numeric .toFixed crashes)
  out.missions = {};
  if (isObj(p.missions)) {
    for (const [id, m] of Object.entries(p.missions)) {
      if (!isObj(m)) continue;
      out.missions[id] = {
        done: Boolean(m.done),
        times: int(m.times, 0, 0),
        best: m.best != null && Number.isFinite(Number(m.best)) ? Number(m.best) : null,
        last: m.last != null && Number.isFinite(Number(m.last)) ? Number(m.last) : null,
      };
    }
  }
  out.records = { ...defaultRecords(), ...(isObj(p.records) ? p.records : {}) };
  for (const k of RECORD_NUMERIC) out.records[k] = num(out.records[k], 0);
  if (out.records.raceBest != null) out.records.raceBest = Number.isFinite(Number(out.records.raceBest)) ? Number(out.records.raceBest) : null;
  out.stats = { ...defaultStats(), ...(isObj(p.stats) ? p.stats : {}) };
  for (const k of STAT_NUMERIC) out.stats[k] = num(out.stats[k], 0);
  // 4.8: per-site stunt challenge bests are a whitelisted object, never coerced as a scalar
  out.stats.stuntChallengeBests = normalizeStuntChallengeBests(out.stats.stuntChallengeBests);
  if (!isObj(out.stats.raceWins)) out.stats.raceWins = {};
  if (!isObj(out.stats.visits)) out.stats.visits = {};
  // 4.3: crossroads were stored under the legacy `stats.visited` key; fold them into `stats.visits`
  // (numeric keys) so chapter / achievement exploration counters share one source of truth.
  if (isObj(out.stats.visited)) {
    for (const [k, v] of Object.entries(out.stats.visited)) {
      if (v && /^\d+$/.test(k) && !out.stats.visits[k]) out.stats.visits[k] = true;
    }
  }
  delete out.stats.visited;
  // progression
  const pr = isObj(p.progression) ? p.progression : {};
  out.progression = {
    level: Math.min(MAX_LEVEL, int(pr.level, 1, 1)),
    xp: int(pr.xp, 0, 0),
    skillPoints: int(pr.skillPoints, 0, 0),
    skills: isObj(pr.skills) ? Object.fromEntries(Object.entries(pr.skills).map(([k, v]) => [k, int(v, 0, 0)])) : {},
  };
  // bikes
  const bk = isObj(p.bikes) ? p.bikes : {};
  const ownedBikes = Array.isArray(bk.owned) ? bk.owned.filter((x) => typeof x === 'string') : ['standard'];
  if (!ownedBikes.includes('standard')) ownedBikes.unshift('standard');
  // 4.5: per-bike upgrade levels (map: bike type id → { frame, tires, fork }, 0..3, sparse)
  const bikeUpgrades = {};
  if (isObj(bk.upgrades)) {
    for (const [typeId, raw] of Object.entries(bk.upgrades)) {
      if (!BIKE_TYPES[typeId] || !isObj(raw)) continue;
      const lv = normalizeBikeUpgrades(raw);
      const kept = {};
      for (const line of BIKE_UPGRADE_ORDER) if (lv[line] > 0) kept[line] = lv[line];
      if (Object.keys(kept).length) bikeUpgrades[typeId] = kept;
    }
  }
  out.bikes = {
    owned: [...new Set(ownedBikes)],
    active: typeof bk.active === 'string' && ownedBikes.includes(bk.active) ? bk.active : 'standard',
    ridden: isObj(bk.ridden) ? { ...bk.ridden } : { standard: true },
    upgrades: bikeUpgrades,
  };
  if (!out.bikes.ridden.standard) out.bikes.ridden.standard = true;
  // 4.7: melee weapons (old saves → fists only; unknown / duplicate ids filtered, active must be owned)
  out.weapons = normalizeWeapons(p.weapons);
  // 4.9: sparse per-weapon upgrade levels (only buyable weapons, 1..3; junk stripped)
  out.weaponUpgrades = normalizeWeaponUpgrades(p.weaponUpgrades);
  // collection
  const col = isObj(p.collection) ? p.collection : {};
  out.collection = {
    chests: isObj(col.chests) ? { ...col.chests } : {},
    souvenirs: isObj(col.souvenirs) ? { ...col.souvenirs } : {},
    specialVehicles: isObj(col.specialVehicles) ? { ...col.specialVehicles } : {},
  };
  out.achievements = {};
  if (isObj(p.achievements)) {
    for (const [id, a] of Object.entries(p.achievements)) {
      if (!isObj(a)) continue;
      out.achievements[id] = { unlocked: Boolean(a.unlocked), progress: num(a.progress, 0), t: num(a.t, 0) };
    }
  }
  out.raceRecords = {};
  if (isObj(p.raceRecords)) {
    for (const [id, r] of Object.entries(p.raceRecords)) {
      if (!isObj(r)) continue;
      const rank = int(r.bestRank, 0, 0);
      out.raceRecords[id] = {
        best: r.best != null && Number.isFinite(Number(r.best)) ? Number(r.best) : null,
        last: r.last != null && Number.isFinite(Number(r.last)) ? Number(r.last) : null,
        bestRank: rank > 0 ? rank : null,
        wins: int(r.wins, 0, 0),
        runs: int(r.runs, 0, 0),
      };
    }
  }
  const ch = isObj(p.chapters) ? p.chapters : {};
  out.chapters = {
    completed: isObj(ch.completed) ? clone(ch.completed) : {},
    title: typeof ch.title === 'string' ? ch.title : '',
  };
  // 4.10: daily stunt challenge claim marker (strict day key whitelist; old saves → { date: '' })
  out.dailyChallenge = normalizeDailyChallenge(p.dailyChallenge);
  // 4.13: weekly stunt challenge record (strict week key whitelist; old saves → empty record)
  out.weeklyChallenge = normalizeWeeklyChallenge(p.weeklyChallenge);
  // 4.15: recent weekly history (validated, deduped, sorted newest → oldest, max 4)
  out.weeklyHistory = normalizeWeeklyHistory(p.weeklyHistory);
  return out;
}

/**
 * Migrate any legacy profile (raw object) up to the current save version.
 * Older saves (v2, no `saveVersion`) go through each migration in order.
 */
export function migrateProfile(raw) {
  if (!isObj(raw)) return defaultProfile();
  let version = Number.isFinite(raw.saveVersion) ? Math.floor(raw.saveVersion) : 2;
  if (version > SAVE_VERSION) {
    // Save from a newer build: keep what we understand instead of discarding it.
    return normalizeProfile(raw);
  }
  let data = clone(raw);
  while (version < SAVE_VERSION) {
    const fn = MIGRATIONS[version];
    if (fn) data = fn(data);
    version++;
    data.saveVersion = version;
  }
  return normalizeProfile(data);
}

/**
 * Parse an exported save payload (string or object).
 * Returns { profile, settings, best, stats } or throws an Error with a readable (Chinese) message.
 */
export function parseImportPayload(input) {
  let obj = input;
  if (typeof input === 'string') {
    try {
      obj = JSON.parse(input);
    } catch {
      throw new Error('存档格式错误：不是有效的 JSON 文本');
    }
  }
  if (!isObj(obj)) throw new Error('存档格式错误：缺少存档数据');
  let profileRaw;
  let settings = null;
  let best = null;
  let stats = null;
  if (isObj(obj.profile)) {
    if (obj.game !== undefined && obj.game !== EXPORT_SIGNATURE) throw new Error('这不是 Pelican City Ride 的存档文件');
    profileRaw = obj.profile;
    if (isObj(obj.settings)) settings = obj.settings;
    if (Number.isFinite(obj.best)) best = Math.max(0, Math.floor(obj.best));
    if (isObj(obj.stats)) stats = obj.stats;
  } else if (isObj(obj.data) && isObj(obj.data.profile)) {
    profileRaw = obj.data.profile;
    if (isObj(obj.data.settings)) settings = obj.data.settings;
    if (Number.isFinite(obj.data.best)) best = Math.max(0, Math.floor(obj.data.best));
    if (isObj(obj.data.stats)) stats = obj.data.stats;
  } else {
    // A bare profile object (e.g. exported by hand or an older tool)
    profileRaw = obj;
  }
  if (!isObj(profileRaw)) throw new Error('存档格式错误：找不到角色档案');
  const hasShape = 'coins' in profileRaw || 'saveVersion' in profileRaw || 'progression' in profileRaw || 'owned' in profileRaw;
  if (!hasShape) throw new Error('存档格式错误：不是有效的角色档案');
  const profile = migrateProfile(profileRaw);
  return { profile, settings: settings ? normalizeSettings(settings) : null, best, stats: isObj(stats) ? stats : null };
}

export function normalizeSettings(s) {
  const src = isObj(s) ? s : {};
  return {
    music: src.music !== false,
    sfx: src.sfx !== false,
    quality: ['auto', 'low', 'medium', 'high', 'ultra'].includes(src.quality) ? src.quality : 'auto',
    leftHanded: src.leftHanded === true,
    lowHpFx: src.lowHpFx !== false,
    cameraShake: ['standard', 'gentle', 'off'].includes(src.cameraShake) ? src.cameraShake : 'standard',
    steadyCamera: src.steadyCamera === true,
  };
}

/** Build the portable export payload for a profile (settings / best / stats added by SaveSystem). */
export function buildExportPayload({ profile, settings, best, stats }) {
  return {
    game: EXPORT_SIGNATURE,
    saveVersion: SAVE_VERSION,
    exportedAt: new Date().toISOString(),
    profile: clone(profile),
    settings: settings ? clone(settings) : undefined,
    best: Number.isFinite(best) ? best : undefined,
    stats: stats ? clone(stats) : undefined,
  };
}
