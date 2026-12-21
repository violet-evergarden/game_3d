/**
 * Pelican City Ride 4.10 — melee + ranged weapons.
 *
 * Pure data + helpers (no THREE / DOM imports) so it can be unit-tested in Node.
 * Six weapons: fists (free) → bat → slingshot → crowbar → boomerang → stunRod,
 * each with its own damage / cooldown / reach / knockback / stun profile. The
 * slingshot (`projectileSpeed`) fires stones via Projectiles.js; the boomerang
 * (`ranged: true`, `boomerang: true`, `projectileSpeed`, `returnSpeed`) flies out
 * and returns via Boomerang.js, hitting multiple thugs along the way.
 *
 * Weapon def shape: { id, name, sub, icon, price, damage, cooldown, range,
 *                     halfAngle, knock, stun, desc }
 * Ranged weapons add: { ranged: true, projectileSpeed }
 * Boomerang adds: { boomerang: true, returnSpeed }
 * Save/profile shape: { owned: string[], active: string }
 */
export const WEAPONS = {
  fists:     { id:'fists',     name:'徒手',   sub:'近战 · 出拳', icon:'fist',      price:0,   damage:1, cooldown:0.34, range:2.3,  halfAngle:0.95, knock:3.6, stun:0,    desc:'鹈鹕的铁拳，三拳放倒混混' },
  bat:       { id:'bat',       name:'棒球棍', sub:'近战 · 横扫', icon:'bat',       price:240, damage:2, cooldown:0.50, range:2.9,  halfAngle:1.00, knock:6.0, stun:0,    desc:'两击放倒混混，攻击距离更远' },
  slingshot: { id:'slingshot', name:'弹弓',   sub:'远程 · 弹射', icon:'slingshot', price:360, damage:2, cooldown:0.55, range:20,   halfAngle:0.35, knock:2.5, stun:0.35, ranged:true, projectileSpeed:26, desc:'远程发射石子，20 米内两击放倒混混' },
  crowbar:   { id:'crowbar',   name:'撬棍',   sub:'近战 · 重击', icon:'crowbar',   price:420, damage:3, cooldown:0.62, range:2.8,  halfAngle:0.92, knock:7.5, stun:0,    desc:'一击 KO 混混，击退更强' },
  boomerang: { id:'boomerang', name:'回旋镖', sub:'远程 · 回旋', icon:'boomerang', price:520, damage:2, cooldown:0.90, range:16,   halfAngle:0.5,  knock:3.5, stun:0.6,  ranged:true, boomerang:true, projectileSpeed:17, returnSpeed:19, desc:'掷出后自动飞回，沿途可连续击倒多名混混' },
  stunRod:   { id:'stunRod',   name:'电击棍', sub:'近战 · 电击', icon:'bolt',      price:680, damage:2, cooldown:0.40, range:2.6,  halfAngle:0.95, knock:2.2, stun:1.4,  desc:'快速出手并让混混麻痹 1.4 秒' },
};

/** Canonical display / cycling order (cheapest → priciest). */
export const WEAPON_ORDER = ['fists', 'bat', 'slingshot', 'crowbar', 'boomerang', 'stunRod'];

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

/* ---------------------------- 4.9 weapon upgrades ---------------------------- */

/** Maximum upgrade level for each buyable weapon (0 = base, 3 = max). */
export const WEAPON_UPGRADE_MAX = 3;

/** Coin cost for each upgrade step: 0→1 / 1→2 / 2→3. */
export const WEAPON_UPGRADE_COSTS = Object.freeze([140, 260, 420]);

/**
 * Upgrade description + per-level stat deltas for the five buyable weapons.
 * `fists` cannot be upgraded and therefore has no entry.
 * Deltas are applied as `base + delta × level` by `resolveWeaponStats`.
 */
export const WEAPON_UPGRADES = Object.freeze({
  bat:       Object.freeze({ id:'bat',       name:'棒球棍强化', icon:'bat',       perLevel:'冷却 -0.04s · 击退 +1.2',                    deltas: Object.freeze({ cooldown: -0.04, knock: 1.2 }) }),
  slingshot: Object.freeze({ id:'slingshot', name:'弹弓强化',   icon:'slingshot', perLevel:'冷却 -0.05s · 石子速度 +3 · 射程 +2m · 麻痹 +0.05s', deltas: Object.freeze({ cooldown: -0.05, projectileSpeed: 3, range: 2, stun: 0.05 }) }),
  crowbar:   Object.freeze({ id:'crowbar',   name:'撬棍强化',   icon:'crowbar',   perLevel:'冷却 -0.05s · 击退 +1.5',                    deltas: Object.freeze({ cooldown: -0.05, knock: 1.5 }) }),
  boomerang: Object.freeze({ id:'boomerang', name:'回旋镖强化', icon:'boomerang', perLevel:'冷却 -0.08s · 射程 +2m · 飞行速度 +2 · 回旋速度 +2 · 麻痹 +0.1s', deltas: Object.freeze({ cooldown: -0.08, range: 2, projectileSpeed: 2, returnSpeed: 2, stun: 0.1 }) }),
  stunRod:   Object.freeze({ id:'stunRod',   name:'电击棍强化', icon:'bolt',      perLevel:'冷却 -0.03s · 麻痹 +0.4s · 击退 +0.4',        deltas: Object.freeze({ cooldown: -0.03, stun: 0.4, knock: 0.4 }) }),
});

/** Display / iteration order of upgradable weapons (fists excluded). */
export const WEAPON_UPGRADABLE_ORDER = ['bat', 'slingshot', 'crowbar', 'boomerang', 'stunRod'];

/** True only for a known upgradable weapon id (guards against prototype keys). */
function isUpgradableId(id) {
  return typeof id === 'string' && HAS_OWN.call(WEAPON_UPGRADES, id);
}

/** Coerce a raw upgrade level (finite number or numeric string) to an integer 1..3, or 0 when invalid / ≤ 0. */
function coerceUpgradeLevel(v) {
  let n;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string' && v.trim() !== '') n = Number(v);
  else return 0;
  if (!Number.isFinite(n)) return 0;
  const lv = Math.floor(n);
  if (lv < 1) return 0;
  return lv > WEAPON_UPGRADE_MAX ? WEAPON_UPGRADE_MAX : lv;
}

/**
 * Normalise saved weapon upgrades into a fresh sparse map `{ [weaponId]: level(1..3) }`.
 * - Only the five buyable weapons are kept; fists / unknown / prototype keys are ignored.
 * - Levels are coerced from finite numbers or numeric strings, floored to integers and
 *   clamped to 1..3; 0 / invalid values are omitted.
 * - Never mutates the input; null / arrays / strings / junk → `{}`.
 */
export function normalizeWeaponUpgrades(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const id of WEAPON_UPGRADABLE_ORDER) {
    if (!HAS_OWN.call(raw, id)) continue;
    const lv = coerceUpgradeLevel(raw[id]);
    if (lv > 0) out[id] = lv;
  }
  return out;
}

/** Upgrade level 0..3 for a weapon id (fists / unknown / invalid → 0). `upgrades` may be undefined. */
export function weaponUpgradeLevel(upgrades, id) {
  if (!isUpgradableId(id)) return 0;
  if (!upgrades || typeof upgrades !== 'object' || Array.isArray(upgrades)) return 0;
  if (!HAS_OWN.call(upgrades, id)) return 0;
  return coerceUpgradeLevel(upgrades[id]);
}

/** Cost in coins for the next upgrade level, or null when maxed (level >= 3) / not upgradable. */
export function weaponUpgradeCost(upgrades, id) {
  if (!isUpgradableId(id)) return null;
  const lv = weaponUpgradeLevel(upgrades, id);
  if (lv >= WEAPON_UPGRADE_MAX) return null;
  return WEAPON_UPGRADE_COSTS[lv] ?? null;
}

/** Round to 2 decimals to avoid floating-point noise (e.g. 0.35 + 0.05). */
function round2(v) {
  return Math.round(v * 100) / 100;
}

/**
 * Return a NEW def object (same shape as `WEAPONS[id]` plus `upgradeLevel`) with stats
 * upgraded for the given sparse upgrades map. `idOrDef` may be an id string or a weapon
 * def; unknown / junk falls back to fists (fists ignores upgrades, upgradeLevel 0).
 * Never mutates `WEAPONS` or the input. Effects per level (= level × delta):
 *   cooldown += delta.cooldown (clamped >= 0.1), knock += delta.knock,
 *   stun += delta.stun (clamped >= 0), range += delta.range,
 *   projectileSpeed += delta.projectileSpeed, returnSpeed += delta.returnSpeed
 *   (boomerang only — skipped for weapons whose base def lacks the field).
 * Numbers are rounded to 2 decimals.
 */
export function resolveWeaponStats(idOrDef, upgrades = {}) {
  let id = 'fists';
  if (typeof idOrDef === 'string') {
    if (isWeaponId(idOrDef)) id = idOrDef;
  } else if (idOrDef && typeof idOrDef === 'object' && isWeaponId(idOrDef.id)) {
    id = idOrDef.id;
  }

  const base = WEAPONS[id];
  const resolved = { ...base, upgradeLevel: 0 };
  if (!isUpgradableId(id)) return resolved;

  const level = weaponUpgradeLevel(upgrades, id);
  resolved.upgradeLevel = level;
  if (level <= 0) return resolved;

  const deltas = WEAPON_UPGRADES[id].deltas;
  for (const key of Object.keys(deltas)) {
    const baseVal = base[key];
    if (typeof baseVal !== 'number' || !Number.isFinite(baseVal)) continue;
    let v = baseVal + deltas[key] * level;
    if (key === 'cooldown') v = Math.max(0.1, v);
    else if (key === 'stun') v = Math.max(0, v);
    resolved[key] = round2(v);
  }
  return resolved;
}
