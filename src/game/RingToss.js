/**
 * Pelican City Ride 4.7 — 嘉年华「幸运套圈」(carnival ring toss).
 *
 * Pure timing mini-game logic (no THREE / DOM): a pointer swings back and forth
 * across a 0..1 bar and each throw scores by how close it is to the centre
 * (0.5). Three rings per round, 15 seconds on the clock, ¥6 a game.
 *
 * The Game layer owns charging the fee, HUD, rewards, achievements and
 * cancellation. This module only tracks the round state machine and the
 * settlement maths, so it can be unit-tested headless.
 *
 * Scoring (distance = |pos01 - 0.5|):
 *   perfect (<= 0.06) → ¥12 + 10 EXP
 *   great   (<= 0.16) →  ¥6 +  6 EXP
 *   good    (<= 0.30) →  ¥2 +  3 EXP
 *   miss    (else)    →  ¥0 +  0 EXP
 *   all 3 rings landed → extra +¥10 + 10 EXP ("jackpot").
 */

export const RING_TOSS = Object.freeze({
  cost: 6,
  rings: 3,
  duration: 15, // round time limit (seconds)
  speed: 2.4, // pointer angular speed (rad/s)
  perfect: 0.06, // |pos01 - 0.5| <= perfect
  great: 0.16,
  good: 0.30,
  prizes: Object.freeze({
    perfect: Object.freeze({ id: 'perfect', label: '完美套中！', coins: 12, xp: 10, tier: 3 }),
    great: Object.freeze({ id: 'great', label: '漂亮！', coins: 6, xp: 6, tier: 2 }),
    good: Object.freeze({ id: 'good', label: '套中了', coins: 2, xp: 3, tier: 1 }),
    miss: Object.freeze({ id: 'miss', label: '脱靶了…', coins: 0, xp: 0, tier: 0 }),
  }),
  allBonus: Object.freeze({ coins: 10, xp: 10 }), // 3 rings all landed (tier >= 1) extra reward
});

/** Chinese short titles used for the round summary, keyed by tierId. */
const ROUND_TITLES = Object.freeze({
  jackpot: '三环全中！',
  perfect: '完美手感！',
  great: '漂亮的一局！',
  good: '小有收获！',
  none: '再接再厉！',
});

/** Strict finite-number check (numeric strings / null / NaN are rejected). */
function isNum(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Pure: pointer position (0..1) for a swing phase in radians.
 * Centre (0.5) at phase 0, 1 at +π/2, 0 at -π/2. Invalid phase is treated as 0.
 */
export function ringPos01(phase) {
  const ph = isNum(phase) ? phase : 0;
  return 0.5 + 0.5 * Math.sin(ph);
}

/**
 * Pure: classify a centre distance into 'perfect' | 'great' | 'good' | 'miss'.
 * Boundaries are inclusive; non-numbers fall back to 'miss'.
 */
export function classifyRing(dist) {
  const d = isNum(dist) ? Math.abs(dist) : Infinity;
  if (d <= RING_TOSS.perfect) return 'perfect';
  if (d <= RING_TOSS.great) return 'great';
  if (d <= RING_TOSS.good) return 'good';
  return 'miss';
}

/**
 * Pure: evaluate one ring at pointer position `pos01` against `center` (default 0.5).
 * Returns a fresh object: `{ ...prize, id, dist, landed }`. Non-numeric input is
 * handled safely (classified as 'miss' with dist = Infinity); an invalid center
 * falls back to 0.5.
 */
export function evaluateRing(pos01, center = 0.5) {
  const c = isNum(center) ? center : 0.5;
  const valid = isNum(pos01);
  const dist = valid ? Math.abs(pos01 - c) : Infinity;
  const id = valid ? classifyRing(dist) : 'miss';
  const prize = RING_TOSS.prizes[id];
  return { ...prize, id, dist, landed: prize.tier >= 1 };
}

/**
 * Pure: settle a round from an array of evaluateRing results.
 * Coins / XP sum every ring's prize; when exactly 3 throws were made and all
 * landed (tier >= 1), RING_TOSS.allBonus is added on top (coins/xp include it,
 * bonusCoins/bonusXp report the bonus portion).
 *
 * tierId: 'jackpot' (3/3 landed) > 'perfect' > 'great' > 'good' > 'none'.
 * Unknown or malformed throw entries are treated as misses.
 */
export function settleRound(throws = []) {
  const list = Array.isArray(throws) ? throws : [];
  let landed = 0;
  let perfects = 0;
  let misses = 0;
  let coins = 0;
  let xp = 0;
  let bestId = 'miss';
  let bestTier = 0;
  for (const t of list) {
    const rawId = t && typeof t.id === 'string' ? t.id : '';
    const id = Object.prototype.hasOwnProperty.call(RING_TOSS.prizes, rawId) ? rawId : 'miss';
    const prize = RING_TOSS.prizes[id];
    if (prize.tier >= 1) {
      landed += 1;
      if (prize.id === 'perfect') perfects += 1;
      coins += prize.coins;
      xp += prize.xp;
      if (prize.tier > bestTier) {
        bestTier = prize.tier;
        bestId = prize.id;
      }
    } else {
      misses += 1;
    }
  }
  const allBonus = list.length === RING_TOSS.rings && landed === RING_TOSS.rings;
  const bonusCoins = allBonus ? RING_TOSS.allBonus.coins : 0;
  const bonusXp = allBonus ? RING_TOSS.allBonus.xp : 0;
  coins += bonusCoins;
  xp += bonusXp;
  const tierId = allBonus ? 'jackpot' : bestTier >= 1 ? bestId : 'none';
  return {
    landed,
    perfects,
    misses,
    coins,
    xp,
    allBonus,
    bonusCoins,
    bonusXp,
    tierId,
    title: ROUND_TITLES[tierId],
  };
}

/**
 * One ring-toss round: pointer swing, 3 throws, 15 s clock.
 * `active` is false while idle / after the 3rd throw / after expiry / finish / cancel.
 */
export class RingTossRound {
  constructor() {
    this._active = false;
    this.ringsLeft = 0;
    this.timeLeft = 0;
    this.phase = 0;
    this.throws = [];
    this.last = null;
    this.throwCooldown = 0;
  }

  get active() {
    return this._active;
  }

  set active(v) {
    this._active = Boolean(v);
  }

  /** Begin a fresh round (resets all timers / throws). Returns this. */
  start() {
    this._active = true;
    this.ringsLeft = RING_TOSS.rings;
    this.timeLeft = RING_TOSS.duration;
    this.phase = 0;
    this.throws = [];
    this.last = null;
    this.throwCooldown = 0;
    return this;
  }

  /**
   * Advance the round clock, pointer phase and throw cooldown.
   * Inactive → `{ expired: false, summary: null }`.
   * Active + clock hits 0 → deactivates and returns `{ expired: true, summary }`
   * exactly once (later updates see an inactive round).
   * Invalid or negative `dt` counts as 0.
   */
  update(dt) {
    if (!this._active) return { expired: false, summary: null };
    const step = isNum(dt) && dt > 0 ? dt : 0;
    this.timeLeft = Math.max(0, this.timeLeft - step);
    this.phase += RING_TOSS.speed * step;
    this.throwCooldown = Math.max(0, this.throwCooldown - step);
    if (this.timeLeft <= 0) {
      this._active = false;
      return { expired: true, summary: settleRound(this.throws) };
    }
    return { expired: false, summary: null };
  }

  /** Current pointer position 0..1. */
  pos01() {
    return ringPos01(this.phase);
  }

  /**
   * Throw the current ring at the current pointer position.
   * Returns null when inactive or out of rings. Does NOT read or set
   * `throwCooldown` (input cadence is controlled by the Game layer).
   * The 3rd throw deactivates the round and carries `{ done: true, summary }`.
   */
  throwRing() {
    if (!this._active || this.ringsLeft <= 0) return null;
    const result = evaluateRing(this.pos01());
    this.throws.push(result);
    this.last = result;
    this.ringsLeft -= 1;
    if (this.ringsLeft <= 0) {
      this.ringsLeft = 0;
      this._active = false;
      return { ...result, done: true, summary: settleRound(this.throws) };
    }
    return { ...result, done: false, summary: null };
  }

  /**
   * End the round early and settle the throws made so far (for awarding).
   * Returns null when the round is not active — including right after the 3rd
   * throw, which already settled itself.
   */
  finish() {
    if (!this._active) return null;
    this._active = false;
    return settleRound(this.throws);
  }

  /** Silently abort the round (no award). */
  cancel() {
    this._active = false;
  }

  /** HUD payload while active, null otherwise. */
  hudInfo() {
    if (!this._active) return null;
    return {
      id: 'ringToss',
      name: '幸运套圈',
      pos01: this.pos01(),
      ringsLeft: this.ringsLeft,
      rings: RING_TOSS.rings,
      timeLeft: this.timeLeft,
      timer: `⏱ ${Math.ceil(this.timeLeft)}s`,
      warn: this.timeLeft <= 5,
      last: this.last ? { id: this.last.id, label: this.last.label, tier: this.last.tier } : null,
      throws: this.throws.map((t) => t.id),
    };
  }
}
