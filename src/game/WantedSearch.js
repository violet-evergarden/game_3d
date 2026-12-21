/**
 * Pelican City Ride 4.9 — GTA-style wanted search circle (last-seen area).
 * Pure logic (no THREE / DOM). `updateWantedSearchState` mutates the state
 * object in place and returns it; every helper tolerates missing / NaN /
 * invalid fields.
 *
 * Wanted search state shape:
 * { active, x, z, radius, sightRange, spotted, outside, searchT }
 */

export const WANTED_SEARCH = Object.freeze({
  BASE_RADIUS: 16,
  PER_STAR: 6,          // 1★22 / 2★28 / 3★34 / 4★40 / 5★46
  MAX_RADIUS: 48,
  SIGHT_BASE: 26,       // 警方目击范围 = 26 + 2.5 × 星级（1★28.5 … 5★38.5）
  SIGHT_PER_STAR: 2.5,
  ESCAPE_CALM: 7,       // 普通状态冷静 7 秒
  DISGUISE_CALM: 4,     // 换车伪装冷静 4 秒
  ESCAPE_NEAR: 16,      // 普通状态需与最近警车距离 > 16 m
  DISGUISE_NEAR: 12,    // 伪装状态 > 12 m
});

const MAX_STARS = 5;

/** Coerce to a finite number, falling back to `fallback` for NaN / null / non-numeric. */
function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Strict finite-number check (no coercion — rejects numeric strings, null, Infinity, NaN). */
function strictFinite(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Integer star rating clamped to 0..5; invalid / <= 0 / NaN → 0. */
function normalizeStars(stars) {
  const n = Number(stars);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(0, Math.min(MAX_STARS, Math.floor(n)));
}

/** Search circle radius (metres) for a star level: 0★ 0, 1★ 22 … 5★ 46. */
export function searchRadiusForStars(stars) {
  const s = normalizeStars(stars);
  if (s <= 0) return 0;
  return Math.min(WANTED_SEARCH.MAX_RADIUS, WANTED_SEARCH.BASE_RADIUS + WANTED_SEARCH.PER_STAR * s);
}

/** Police sight range (metres) for a star level: 0★ 0, 1★ 28.5 … 5★ 38.5. */
export function sightRangeForStars(stars) {
  const s = normalizeStars(stars);
  if (s <= 0) return 0;
  return WANTED_SEARCH.SIGHT_BASE + WANTED_SEARCH.SIGHT_PER_STAR * s;
}

/** Fresh default search state. */
export function createWantedSearchState() {
  return {
    active: false,
    x: 0,
    z: 0,
    radius: 0,
    sightRange: 0,
    spotted: false,
    outside: true,
    searchT: 0,
  };
}

/**
 * Reset `state` in place to the default values and return it.
 * Invalid (non-object) states yield a fresh default object instead.
 */
export function resetWantedSearchState(state) {
  const target = state !== null && typeof state === 'object' ? state : createWantedSearchState();
  target.active = false;
  target.x = 0;
  target.z = 0;
  target.radius = 0;
  target.sightRange = 0;
  target.spotted = false;
  target.outside = true;
  target.searchT = 0;
  return target;
}

/**
 * Advance the wanted search state for one frame (in place) and return it.
 * Invalid `state` yields a fresh default object that is then updated; invalid
 * options / fields are sanitized.
 *
 * Options: { stars = 0, px = 0, pz = 0, hidden = false, disguised = false,
 *            nearest = Infinity, dt = 0, canSee }
 * `canSee` (4.10): when it is a boolean (police line-of-sight result) it alone
 * decides whether the player is spotted (no distance check); when omitted /
 * non-boolean the 4.9 distance-based check (`nearest <= sightRange`) is kept.
 */
export function updateWantedSearchState(state, options = {}) {
  const target = state !== null && typeof state === 'object' ? state : createWantedSearchState();
  const opts = options !== null && typeof options === 'object' ? options : {};
  const starsInt = normalizeStars(opts.stars);

  // No wanted level: fully quiesce (x/z kept harmlessly).
  if (starsInt <= 0) {
    target.active = false;
    target.radius = 0;
    target.sightRange = 0;
    target.spotted = false;
    target.outside = true;
    target.searchT = 0;
    return target;
  }

  const px = num(opts.px, 0);
  const pz = num(opts.pz, 0);
  const hidden = Boolean(opts.hidden);
  const disguised = Boolean(opts.disguised);
  const nearest = opts.nearest;
  const dt = Math.max(0, num(opts.dt, 0));

  // New wanted episode: centre the search circle on the player's position.
  if (!target.active) {
    target.active = true;
    target.x = px;
    target.z = pz;
    target.searchT = 0;
  }

  const radius = searchRadiusForStars(starsInt);
  const sightRange = sightRangeForStars(starsInt);

  // Police refresh the last-seen point only when the player is in the open
  // (not hiding indoors, not disguised in a swapped vehicle) and is spotted:
  // a boolean `canSee` (line-of-sight result from PoliceSystem) overrides the
  // distance check; otherwise a cruiser within sight range counts as spotted.
  // When not spotted the circle stays frozen where it was.
  const spotted = !hidden && !disguised && (
    typeof opts.canSee === 'boolean'
      ? opts.canSee === true
      : strictFinite(nearest) && nearest <= sightRange
  );
  if (spotted) {
    target.x = px;
    target.z = pz;
    target.searchT = 0;
  } else {
    if (!strictFinite(target.x)) target.x = 0;
    if (!strictFinite(target.z)) target.z = 0;
    const prevT = num(target.searchT, 0);
    target.searchT = prevT + dt;
  }

  const dx = px - target.x;
  const dz = pz - target.z;
  const dist = Math.hypot(dx, dz);
  const outside = Number.isFinite(dist) ? dist > radius : false;

  target.active = true;
  target.radius = radius;
  target.sightRange = sightRange;
  target.spotted = spotted;
  target.outside = outside;
  return target;
}

/**
 * Whether the wanted level may cool down this frame.
 * - Hiding indoors is handled separately by Game (always false here).
 * - `calm` must be a finite number greater than 7 s (4 s while disguised).
 * - `nearest` must be a finite number greater than 16 m (12 m while disguised);
 *   no active cruiser (Infinity) does not count as escaped.
 * - Normal mode additionally requires the player to be outside the search
 *   circle (`state.outside`); disguise mode keeps the existing vehicle-swap
 *   feel and does not require leaving the circle.
 *
 * Options: { calm = 0, disguised = false, nearest = Infinity, hidden = false }
 */
export function canEscapeWanted(state, options = {}) {
  const opts = options !== null && typeof options === 'object' ? options : {};
  if (Boolean(opts.hidden)) return false;

  const disguised = Boolean(opts.disguised);
  const calm = opts.calm;
  const need = disguised ? WANTED_SEARCH.DISGUISE_CALM : WANTED_SEARCH.ESCAPE_CALM;
  const near = disguised ? WANTED_SEARCH.DISGUISE_NEAR : WANTED_SEARCH.ESCAPE_NEAR;

  if (!strictFinite(calm) || !(calm > need)) return false;
  if (!strictFinite(opts.nearest) || !(opts.nearest > near)) return false;

  if (disguised) return true;
  return Boolean(state?.outside);
}
