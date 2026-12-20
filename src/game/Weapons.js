/**
 * Pelican City Ride 4.8 — melee + ranged weapons.
 *
 * Pure data + helpers (no THREE / DOM imports) so it can be unit-tested in Node.
 * Five weapons: fists (free) → bat → slingshot → crowbar → stunRod, each with its
 * own damage / cooldown / reach / knockback / stun profile. The slingshot is the
 * first ranged weapon (`ranged: true`, `projectileSpeed`) and fires stones via
 * Projectiles.js instead of swinging.
 *
 * Weapon def shape: { id, name, sub, icon, price, damage, cooldown, range,
 *                     halfAngle, knock, stun, desc }
 * Ranged weapons add: { ranged: true, projectileSpeed }
 * Save/profile shape: { owned: string[], active: string }
 */
export const WEAPONS = {
  fists:     { id:'fists',     name:'徒手',   sub:'近战 · 出拳', icon:'fist',      price:0,   damage:1, cooldown:0.34, range:2.3,  halfAngle:0.95, knock:3.6, stun:0,    desc:'鹈鹕的铁拳，三拳放倒混混' },
  bat:       { id:'bat',       name:'棒球棍', sub:'近战 · 横扫', icon:'bat',       price:240, damage:2, cooldown:0.50, range:2.9,  halfAngle:1.00, knock:6.0, stun:0,    desc:'两击放倒混混，攻击距离更远' },
  slingshot: { id:'slingshot', name:'弹弓',   sub:'远程 · 弹射', icon:'slingshot', price:360, damage:2, cooldown:0.55, range:20,   halfAngle:0.35, knock:2.5, stun:0.35, ranged:true, projectileSpeed:26, desc:'远程发射石子，20 米内两击放倒混混' },
  crowbar:   { id:'crowbar',   name:'撬棍',   sub:'近战 · 重击', icon:'crowbar',   price:420, damage:3, cooldown:0.62, range:2.8,  halfAngle:0.92, knock:7.5, stun:0,    desc:'一击 KO 混混，击退更强' },
  stunRod:   { id:'stunRod',   name:'电击棍', sub:'近战 · 电击', icon:'bolt',      price:680, damage:2, cooldown:0.40, range:2.6,  halfAngle:0.95, knock:2.2, stun:1.4,  desc:'快速出手并让混混麻痹 1.4 秒' },
};

/** Canonical display / cycling order (cheapest → priciest). */
export const WEAPON_ORDER = ['fists', 'bat', 'slingshot', 'crowbar', 'stunRod'];

const HAS_OWN = Object.prototype.hasOwnProperty;

/** True only for a known weapon id string (guards against prototype keys). */
function isWeaponId(id) {
  return typeof id === 'string' && HAS_OWN.call(WEAPONS, id);
}

/** Weapon definition for `id`; unknown / non-string ids fall back to fists. */
export function weaponDef(id) {
  return isWeaponId(id) ? WEAPONS[id] : WEAPONS.fists;
}

/**
 * Normalize a saved weapons profile into a fresh `{ owned, active }` object.
 * - Always owns `fists` (first), filters unknown / duplicate ids, sorts by WEAPON_ORDER.
 * - `active` must be one of the owned ids, otherwise falls back to `fists`.
 * - Never mutates the input; null / undefined / primitives / malformed fields are safe.
 *   A bare array is treated as an owned-id list.
 */
export function normalizeWeapons(w) {
  let rawOwned = null;
  let rawActive = null;
  if (Array.isArray(w)) {
    rawOwned = w;
  } else if (w && typeof w === 'object') {
    rawOwned = Array.isArray(w.owned) ? w.owned : null;
    rawActive = w.active;
  }

  const have = new Set(['fists']);
  if (rawOwned) {
    for (const id of rawOwned) {
      if (isWeaponId(id)) have.add(id);
    }
  }

  const owned = WEAPON_ORDER.filter((id) => have.has(id));
  const active = typeof rawActive === 'string' && have.has(rawActive) ? rawActive : 'fists';
  return { owned, active };
}

/** Owned weapon ids in canonical order (always starts with `fists`). */
export function ownedWeaponIds(w) {
  return normalizeWeapons(w).owned;
}

/**
 * Cycle `w.active` in place to the next owned weapon (wraps around).
 * dir > 0 moves forward, dir < 0 moves backward (0 / NaN default to forward).
 * With a single owned weapon `active` stays `fists`. Only `w.active` is written;
 * `w.owned` is never modified. Non-object input safely returns 'fists'.
 */
export function cycleWeapon(w, dir = 1) {
  if (!w || typeof w !== 'object' || Array.isArray(w)) return 'fists';
  const owned = ownedWeaponIds(w);
  let active = owned[0];
  if (owned.length > 1) {
    const cur = owned.includes(w.active) ? w.active : owned[0];
    const step = dir < 0 ? -1 : 1;
    const idx = owned.indexOf(cur);
    active = owned[(idx + step + owned.length) % owned.length];
  }
  try {
    w.active = active;
  } catch {
    // Frozen / read-only object: still report the intended weapon safely.
  }
  return active;
}

/**
 * True when the weapon fires projectiles (`def.ranged === true`).
 * Accepts a weapon def object or a weapon id string; junk safely returns false.
 */
export function isRangedWeapon(defOrId) {
  const d = typeof defOrId === 'string' ? weaponDef(defOrId) : defOrId;
  return !!d && typeof d === 'object' && d.ranged === true;
}

/**
 * One-line stats summary for shop / detail UI, e.g.
 * `伤害 2 · 冷却 0.5s · 距离 2.9m` (+ ` · 麻痹 1.4s` when stun > 0).
 * Ranged weapons show `射程` instead of `距离`:
 * `伤害 2 · 冷却 0.55s · 射程 20m · 麻痹 0.35s`.
 * Accepts a weapon def, a weapon id string, or junk (falls back to fists).
 */
export function weaponStatsText(def) {
  let d = def;
  if (typeof def === 'string') {
    d = weaponDef(def);
  } else if (!def || typeof def !== 'object' || !Number.isFinite(def.damage)) {
    d = weaponDef(def && typeof def === 'object' ? def.id : def);
  }
  const stun = Number.isFinite(d.stun) ? d.stun : 0;
  const reachLabel = d.ranged === true ? '射程' : '距离';
  const text = `伤害 ${d.damage} · 冷却 ${d.cooldown}s · ${reachLabel} ${d.range}m`;
  return stun > 0 ? `${text} · 麻痹 ${stun}s` : text;
}
