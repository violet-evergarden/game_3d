/**
 * Pelican City Ride 4.7 — beach stunt combo challenge (pure logic).
 *
 * A 60-second timed challenge at the beach ramp: every landed trick scores
 * points (spin 1, backflip 3, +2 combo bonus for 2+ tricks in one landing)
 * and the final score maps to bronze / silver / gold rewards.
 *
 * No three.js / DOM imports so it can be unit-tested and wired into the Game
 * and HUD directly.
 */
import { trickLabel } from './Stunts.js';

export const STUNT_CHALLENGE = {
  id: 'beach_stunt',
  name: '海滩特技挑战',
  duration: 60,
  spot: { x: 294.8, z: 180.4, r: 2.5 }, // beach-ramp challenge sign interaction point
  start: { x: 291.5, z: 182.8, yaw: Math.PI }, // borrowed stunt bike spawn, facing the ramp
  tiers: [
    { id: 'gold', name: '金牌', min: 32, coins: 300, xp: 150, color: 0xffd447 },
    { id: 'silver', name: '银牌', min: 20, coins: 120, xp: 60, color: 0xcfd8e3 },
    { id: 'bronze', name: '铜牌', min: 10, coins: 40, xp: 20, color: 0xd98b4a },
  ],
  points: { spin: 1, flip: 3, comboBonus: 2 }, // spins*1 + flips*3 + (spins+flips >= 2 ? 2 : 0)
};

/** Highest medal threshold (gold) — the denominator of the HUD progress bar. */
const TOP_TIER_MIN = Math.max(...STUNT_CHALLENGE.tiers.map((t) => t.min));
/** Tiers ordered from the highest threshold down (matching walks this order). */
const TIERS_DESC = [...STUNT_CHALLENGE.tiers].sort((a, b) => b.min - a.min);

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
/** Sanitise a completed-trick count: non-finite → 0, floor to whole rotations, never negative. */
const count = (v) => Math.max(0, Math.floor(num(v)));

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

/**
 * Highest medal tier whose threshold is met, or null when below bronze.
 * @param {number} score
 */
export function challengeTier(score) {
  const s = num(score);
  for (const tier of TIERS_DESC) {
    if (s >= tier.min) return tier;
  }
  return null;
}

export class StuntChallengeState {
  constructor() {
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

  /** Reset every counter and start a fresh run. */
  start() {
    this._active = true;
    this.timeLeft = STUNT_CHALLENGE.duration;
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

  /** Snapshot the run's totals and medal rewards (works before or after the run ends). */
  evaluate() {
    const tier = challengeTier(this.score);
    return {
      score: this.score,
      spins: this.spins,
      flips: this.flips,
      landings: this.landings,
      combos: this.combos,
      bestCombo: this.bestCombo,
      tier,
      tierId: tier ? tier.id : 'none',
      name: tier ? tier.name : '未获奖',
      coins: tier ? tier.coins : 0,
      xp: tier ? tier.xp : 0,
    };
  }

  /** Race-tracker-shaped HUD payload while active, otherwise null. */
  hudInfo() {
    if (!this._active) return null;
    const progress01 = Math.min(1, Math.max(0, this.score / TOP_TIER_MIN));
    return {
      id: 'stuntChallenge',
      name: STUNT_CHALLENGE.name,
      step: `转体 ${this.spins} · 后空翻 ${this.flips} · 落地 ${this.landings}`,
      progressText: `${this.score} / ${TOP_TIER_MIN} 分`,
      progress01,
      timeLeft: this.timeLeft,
      timer: `⏱ ${Math.ceil(this.timeLeft)}s`,
      warn: this.timeLeft <= 10,
      rank: `${this.score} 分`,
      color: '#fb923c',
    };
  }
}
