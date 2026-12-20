/**
 * Pelican City Ride 4.7/4.8 — stunt combo challenges (pure logic).
 *
 * Three timed challenges at the beach, harbor quay and basketball court ramps:
 * every landed trick scores points (spin 1, backflip 3, +2 combo bonus for 2+
 * tricks in one landing) and the final score maps to bronze / silver / gold
 * rewards using the site's own thresholds, duration, warn window and HUD colour.
 *
 * No three.js / DOM imports so it can be unit-tested and wired into the Game
 * and HUD directly.
 */
import { trickLabel } from './Stunts.js';

const TIER_COLORS = { gold: 0xffd447, silver: 0xcfd8e3, bronze: 0xd98b4a };
const tier = (id, name, min, coins, xp) => ({ id, name, min, coins, xp, color: TIER_COLORS[id] });

export const STUNT_CHALLENGES = [
  {
    id: 'beach',
    name: '海滩特技挑战',
    shortName: '沙滩',
    duration: 60,
    spot: { x: 294.8, z: 180.4, r: 2.5 }, // beach-ramp challenge sign interaction point
    start: { x: 291.5, z: 182.8, yaw: Math.PI }, // borrowed stunt bike spawn, facing the ramp
    tiers: [
      tier('gold', '金牌', 32, 300, 150),
      tier('silver', '银牌', 20, 120, 60),
      tier('bronze', '铜牌', 10, 40, 20),
    ],
    color: '#fb923c',
    points: { spin: 1, flip: 3, comboBonus: 2 }, // spins*1 + flips*3 + (spins+flips >= 2 ? 2 : 0)
    warnAt: 10, // HUD timer turns urgent at <= 10 s
  },
  {
    id: 'quay',
    name: '码头特技挑战',
    shortName: '码头',
    duration: 45,
    spot: { x: 293.8, z: -34.8, r: 2.5 }, // harbor-quay ramp challenge sign interaction point
    start: { x: 291, z: -36.2, yaw: 0 }, // loaner stunt bike spawn, facing +z into the quay ramp
    tiers: [
      tier('gold', '金牌', 26, 240, 120),
      tier('silver', '银牌', 16, 100, 50),
      tier('bronze', '铜牌', 8, 35, 18),
    ],
    color: '#38bdf8',
    points: { spin: 1, flip: 3, comboBonus: 2 },
    warnAt: 9,
  },
  {
    id: 'court',
    name: '球场特技挑战',
    shortName: '球场',
    duration: 40,
    spot: { x: -93.4, z: 15.8, r: 2.5 }, // basketball-court ramp challenge sign interaction point
    start: { x: -93.4, z: 13.5, yaw: Math.PI / 2 }, // loaner stunt bike spawn, facing +x into the court ramp
    tiers: [
      tier('gold', '金牌', 24, 220, 110),
      tier('silver', '银牌', 14, 90, 45),
      tier('bronze', '铜牌', 7, 30, 15),
    ],
    color: '#a78bfa',
    points: { spin: 1, flip: 3, comboBonus: 2 },
    warnAt: 8,
  },
];

/** 4.7 compatibility alias: the beach site stays the default challenge. */
export const STUNT_CHALLENGE = STUNT_CHALLENGES[0];
export const STUNT_CHALLENGE_BY_ID = Object.fromEntries(STUNT_CHALLENGES.map((c) => [c.id, c]));

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
/** Sanitise a completed-trick count: non-finite → 0, floor to whole rotations, never negative. */
const count = (v) => Math.max(0, Math.floor(num(v)));

/**
 * Resolve a site config from an id (known ids only); unknown / invalid ids
 * fall back to the beach site.
 * @param {string} id
 */
export function challengeById(id) {
  if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(STUNT_CHALLENGE_BY_ID, id)) {
    return STUNT_CHALLENGE_BY_ID[id];
  }
  return STUNT_CHALLENGE;
}

/**
 * Score one landing for the challenge. Pure function.
 * @param {{ spins?: number, flips?: number }} [tricks]
 * @returns {{ points: number, label: string }}
 */
export function trickChallengePoints({ spins = 0, flips = 0 } = {}) {
  const s = count(spins);
  const f = count(flips);
  const tricks = s + f;
  if (tricks <= 0) return { points: 0, label: '' };
  const { spin, flip, comboBonus } = STUNT_CHALLENGE.points;
  const points = s * spin + f * flip + (tricks >= 2 ? comboBonus : 0);
  return { points, label: trickLabel(s, f) };
}

/** Tiers of a site id, site config object or raw tiers array (defaults to beach). */
function tiersOf(siteOrId) {
  if (Array.isArray(siteOrId)) return siteOrId;
  if (siteOrId && typeof siteOrId === 'object' && Array.isArray(siteOrId.tiers)) return siteOrId.tiers;
  return challengeById(siteOrId).tiers;
}

/** Highest medal threshold (gold line) of a tier list — the HUD progress denominator. */
function topTierMin(tiers) {
  let top = 0;
  for (const t of tiers) top = Math.max(top, num(t && t.min));
  return top;
}

/**
 * Highest medal tier whose threshold is met, or null when below bronze.
 * @param {number} score
 * @param {string | object | Array} [siteOrId] site id, site config object or tiers array (default beach)
 */
export function challengeTier(score, siteOrId = 'beach') {
  const s = num(score);
  let best = null;
  for (const t of tiersOf(siteOrId)) {
    if (!t || typeof t !== 'object') continue;
    const min = num(t.min);
    if (s >= min && (!best || min > num(best.min))) best = t;
  }
  return best;
}

export class StuntChallengeState {
  constructor(siteId = 'beach') {
    this._config = challengeById(siteId);
    this._siteId = this._config.id;
    this._active = false;
    this.timeLeft = 0;
    this.score = 0;
    this.spins = 0;
    this.flips = 0;
    this.landings = 0;
    this.combos = 0;
    this.bestCombo = 0;
    this.lastPoints = 0;
  }

  get active() { return this._active; }

  /** Current site id ('beach' | 'quay' | 'court'). */
  get siteId() { return this._siteId; }

  /** Current site config object (from STUNT_CHALLENGES). */
  get config() { return this._config; }

  /**
   * Reset every counter and start a fresh run at the given site (defaults to
   * the current site). Switching sites also swaps the active config.
   * @param {string} [siteId]
   */
  start(siteId = this.siteId || 'beach') {
    const cfg = challengeById(siteId);
    this._config = cfg;
    this._siteId = cfg.id;
    this._active = true;
    this.timeLeft = cfg.duration;
    this.score = 0;
    this.spins = 0;
    this.flips = 0;
    this.landings = 0;
    this.combos = 0;
    this.bestCombo = 0;
    this.lastPoints = 0;
  }

  /**
   * Register one successful trick landing. Returns null while inactive or when
   * the landing contains no completed trick (points === 0).
   * @param {{ spins?: number, flips?: number }} [tricks]
   * @returns {{ points: number, label: string, total: number, lastPoints: number } | null}
   */
  addTrick({ spins = 0, flips = 0 } = {}) {
    if (!this._active) return null;
    const s = count(spins);
    const f = count(flips);
    const { points, label } = trickChallengePoints({ spins: s, flips: f });
    if (points <= 0) return null;
    const tricks = s + f;
    this.spins += s;
    this.flips += f;
    this.landings += 1;
    this.score += points;
    if (tricks >= 2) {
      this.combos += 1;
      if (tricks > this.bestCombo) this.bestCombo = tricks;
    }
    this.lastPoints = points;
    return { points, label, total: this.score, lastPoints: points };
  }

  /**
   * Advance the countdown. Invalid dt (NaN / negative / non-finite) counts as 0.
   * Ends the run exactly once when time runs out.
   * @param {number} dt
   * @returns {{ ended: boolean, result: object | null }}
   */
  update(dt) {
    if (!this._active) return { ended: false, result: null };
    const d = Number(dt);
    const step = Number.isFinite(d) && d > 0 ? d : 0;
    this.timeLeft -= step;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this._active = false;
      return { ended: true, result: this.evaluate() };
    }
    return { ended: false, result: null };
  }

  /** Abort the run without rewards. */
  cancel() {
    this._active = false;
  }

  /** Snapshot the run's totals and medal rewards for the current site (works before or after the run ends). */
  evaluate() {
    const cfg = this._config;
    const medal = challengeTier(this.score, cfg);
    return {
      siteId: this._siteId,
      siteName: cfg.name,
      score: this.score,
      spins: this.spins,
      flips: this.flips,
      landings: this.landings,
      combos: this.combos,
      bestCombo: this.bestCombo,
      tier: medal,
      tierId: medal ? medal.id : 'none',
      name: medal ? medal.name : '未获奖',
      coins: medal ? medal.coins : 0,
      xp: medal ? medal.xp : 0,
    };
  }

  /** Race-tracker-shaped HUD payload while active, otherwise null. */
  hudInfo() {
    if (!this._active) return null;
    const cfg = this._config;
    const goldMin = topTierMin(cfg.tiers);
    const progress01 = goldMin > 0 ? Math.min(1, Math.max(0, num(this.score) / goldMin)) : 0;
    return {
      id: `stuntChallenge:${this._siteId}`,
      name: cfg.name,
      step: `转体 ${this.spins} · 后空翻 ${this.flips} · 落地 ${this.landings}`,
      progressText: `${this.score} / ${goldMin} 分`,
      progress01,
      timeLeft: this.timeLeft,
      timer: `⏱ ${Math.ceil(this.timeLeft)}s`,
      warn: this.timeLeft <= cfg.warnAt,
      rank: `${this.score} 分`,
      color: cfg.color,
    };
  }
}
