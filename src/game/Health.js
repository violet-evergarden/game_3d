import {
  PLAYER_MAX_HP,
  VITALITY_HP_PER_LEVEL,
  SHIELD_MAX,
  SHIELD_DURATION,
} from './constants.js';

/**
 * Pelican City Ride 4.6 — GTA-style 100 HP health model.
 * Pure logic (no THREE / DOM): every function returns fresh plain objects and
 * never mutates the state passed in. All helpers tolerate missing / NaN fields.
 *
 * Health state shape: { hp, maxHp, shieldHp, shieldT, invulnerable }.
 */

/** Maximum Vitality skill level (mirrors SKILL_BY_ID.vitality.max). */
export const VITALITY_MAX_LEVEL = 3;
/** HP kept when Second Wind (浴火重生) triggers on a lethal hit. */
export const SECOND_WIND_HP = 1;
/** Invulnerability window (seconds) granted by Second Wind. */
export const SECOND_WIND_INVULNERABLE = 3.2;

/** Coerce to a finite number, falling back to `fallback` for NaN / null / undefined. */
function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Max HP for a Vitality skill level: 100 at Lv.0 → 160 at Lv.3 (+20 per level). */
export function maxHpFor(vitalityLevel = 0) {
  const lv = Math.max(0, Math.min(VITALITY_MAX_LEVEL, Math.floor(num(vitalityLevel))));
  return PLAYER_MAX_HP + lv * VITALITY_HP_PER_LEVEL;
}

/** Fresh full-health state for a Vitality skill level. */
export function createHealthState(vitalityLevel = 0) {
  const maxHp = maxHpFor(vitalityLevel);
  return { hp: maxHp, maxHp, shieldHp: 0, shieldT: 0, invulnerable: 0 };
}

/**
 * Apply `amount` damage to `state` (pure). Shield absorbs first; overflow hits HP.
 * Invulnerable states ignore the hit unless `ignoreInvulnerable` is set.
 * Callers should clear the shield timer when `shieldBroken` is true.
 *
 * @returns {{ applied: boolean, absorbed: number, hpLoss: number, hp: number,
 *             shieldHp: number, shieldBroken: boolean, died: boolean }}
 */
export function applyDamage(state, amount, { ignoreInvulnerable = false } = {}) {
  const s = state || {};
  const hp = Math.max(0, num(s.hp));
  const shieldHp = Math.max(0, num(s.shieldHp));
  const invulnerable = Math.max(0, num(s.invulnerable));
  const dmg = Math.max(0, num(amount));

  if (invulnerable > 0 && !ignoreInvulnerable) {
    return { applied: false, absorbed: 0, hpLoss: 0, hp, shieldHp, shieldBroken: false, died: false };
  }

  const absorbed = Math.min(shieldHp, dmg);
  const nextShield = shieldHp - absorbed;
  const shieldBroken = shieldHp > 0 && nextShield <= 0;
  const remaining = dmg - absorbed;
  const hpLoss = Math.min(hp, remaining);
  const nextHp = hp - hpLoss;
  return {
    applied: absorbed > 0 || hpLoss > 0,
    absorbed,
    hpLoss,
    hp: nextHp,
    shieldHp: nextShield,
    shieldBroken,
    died: nextHp <= 0,
  };
}

/**
 * Heal HP up to `maxHp` (pure). Refuses dead targets (hp <= 0) and non-positive amounts.
 * @returns {{ healed: number, hp: number }}
 */
export function healHp(state, amount) {
  const s = state || {};
  const hp = Math.max(0, num(s.hp));
  const maxHp = Math.max(0, num(s.maxHp, PLAYER_MAX_HP));
  const amt = Math.max(0, num(amount));
  if (hp <= 0 || amt <= 0) return { healed: 0, hp };
  const next = Math.max(hp, Math.min(maxHp, hp + amt));
  return { healed: next - hp, hp: next };
}

/**
 * Grant / refresh the shield pool (pure): fills up to `absorb` HP (never stacks past it)
 * and refreshes the timer without shortening a longer active timer.
 * @returns {{ shieldHp: number, shieldT: number }}
 */
export function grantShield(state, { duration = SHIELD_DURATION, absorb = SHIELD_MAX } = {}) {
  const s = state || {};
  const dur = Math.max(0, num(duration, SHIELD_DURATION));
  const cap = Math.max(0, num(absorb, SHIELD_MAX));
  const curT = Math.max(0, num(s.shieldT));
  // Fill to the pool cap (refresh / upgrade); a second pickup never exceeds `absorb`.
  const shieldHp = cap;
  return { shieldHp, shieldT: Math.max(curT, dur) };
}

/**
 * Decrement invulnerability and shield timers by `dt` seconds (pure).
 * When the shield timer runs out while shield remains, the shield expires (shieldHp → 0).
 * @returns {{ invulnerable: number, shieldT: number, shieldHp: number, shieldExpired: boolean }}
 */
export function tickHealth(state, dt) {
  const s = state || {};
  const step = Math.max(0, num(dt));
  const invulnerable = Math.max(0, num(s.invulnerable) - step);
  const shieldT = Math.max(0, num(s.shieldT) - step);
  let shieldHp = Math.max(0, num(s.shieldHp));
  let shieldExpired = false;
  if (shieldT <= 0 && shieldHp > 0) {
    shieldHp = 0;
    shieldExpired = true;
  }
  return { invulnerable, shieldT, shieldHp, shieldExpired };
}

/**
 * Second Wind (浴火重生) revive payload — only when hp <= 0.
 * Keeps 1 HP and grants at least 3.2 s of invulnerability; returns null if still alive.
 * @returns {{ hp: number, invulnerable: number } | null}
 */
export function secondWindRevive(state) {
  const s = state || {};
  const hp = num(s.hp);
  if (hp > 0) return null;
  return {
    hp: SECOND_WIND_HP,
    invulnerable: Math.max(0, num(s.invulnerable), SECOND_WIND_INVULNERABLE),
  };
}

/** Armor / shield bar fill (0..1) relative to the 40-point shield pool. */
export function armorRatio(state) {
  const s = state || {};
  const shieldHp = Math.max(0, num(s.shieldHp));
  return Math.max(0, Math.min(1, shieldHp / SHIELD_MAX));
}
