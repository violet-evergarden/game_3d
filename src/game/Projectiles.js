/**
 * Pelican City Ride 4.8 — pure projectile logic for the slingshot.
 *
 * No THREE / DOM imports so every helper is unit-testable in Node and can be
 * driven by Game.js at any frame rate. Coordinate convention matches the rest
 * of the game: X/Z is the ground plane and forward for yaw is
 * (sin(yaw), cos(yaw)).
 *
 * Shot shape:
 * { kind:'stone', x, z, y, px, pz, py, baseY, vx, vz, speed, traveled,
 *   maxRange, damage, knock, stun, active }
 *   - (px, py, pz) is the previous position, (x, y, z) the current one, so a
 *     fast stone is tested as a swept segment (no tunnelling through targets).
 *   - `y` arcs gently above `baseY` over the flight (`sin(progress * π) * ARC_HEIGHT`).
 */
export const PROJECTILE = Object.freeze({
  MAX_ACTIVE: 8,
  DEFAULT_SPEED: 26,
  DEFAULT_RANGE: 20,
  DEFAULT_DAMAGE: 2,
  DEFAULT_KNOCK: 2.5,
  DEFAULT_STUN: 0.35,
  HIT_RADIUS_THUG: 1.0,
  HIT_RADIUS_PED: 0.9,
  HIT_RADIUS_CAR: 1.2,
  MAX_STEP_DT: 0.05,
  ARC_HEIGHT: 0.25, // subtle visual/logical arc height
});

const LAUNCH_HEIGHT = 1.05;

/** True only for real finite numbers (rejects NaN / ±Infinity / numeric strings). */
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Finite non-negative number or `fallback` (0 is allowed — e.g. stun: 0). */
function nonNeg(v, fallback) {
  return isNum(v) && v >= 0 ? v : fallback;
}

/** Finite strictly-positive number or `fallback` (speed / range). */
function posOr(v, fallback) {
  return isNum(v) && v > 0 ? v : fallback;
}

/**
 * Create a slingshot stone shot from (x, z) toward yaw (forward = sin(yaw), cos(yaw)).
 * `def` is a weapon def from Weapons.js (optional; falls back to defaults).
 * Returns a fresh object:
 * { kind:'stone', x, z, y, px:x, pz:z, py:y, baseY, vx, vz, speed, traveled:0,
 *   maxRange, damage, knock, stun, active:true }
 * Launch height: baseY = (groundY || 0) + 1.05 and y = baseY (the `y` option is
 * accepted for signature compatibility but the simplified launch height is
 * derived from groundY).
 */
export function slingshotShot({ x = 0, z = 0, y = null, groundY = 0, yaw = 0, def = null } = {}) {
  const d = def && typeof def === 'object' ? def : null;
  const speed = posOr(d && (d.projectileSpeed ?? d.speed), PROJECTILE.DEFAULT_SPEED);
  const maxRange = posOr(d && d.range, PROJECTILE.DEFAULT_RANGE);
  const damage = nonNeg(d && d.damage, PROJECTILE.DEFAULT_DAMAGE);
  const knock = nonNeg(d && d.knock, PROJECTILE.DEFAULT_KNOCK);
  const stun = nonNeg(d && d.stun, PROJECTILE.DEFAULT_STUN);

  const sx = isNum(x) ? x : 0;
  const sz = isNum(z) ? z : 0;
  const gy = isNum(groundY) ? groundY : 0;
  const launchYaw = isNum(yaw) ? yaw : 0;

  const baseY = gy + LAUNCH_HEIGHT;
  const launchY = baseY;

  return {
    kind: 'stone',
    x: sx,
    z: sz,
    y: launchY,
    px: sx,
    pz: sz,
    py: launchY,
    baseY,
    vx: Math.sin(launchYaw) * speed,
    vz: Math.cos(launchYaw) * speed,
    speed,
    traveled: 0,
    maxRange,
    damage,
    knock,
    stun,
    active: true,
  };
}

/**
 * Advance a shot by dt (clamped to [0, MAX_STEP_DT]; invalid dt → 0).
 * Mutates shot: px/py/pz = previous position, x/z updated by velocity, y gets
 * the subtle arc `baseY + sin(min(1, traveled / maxRange) * π) * ARC_HEIGHT`,
 * traveled += speed * stepDt. Returns `{ hitRange: boolean }` where hitRange is
 * true when traveled >= maxRange (and sets shot.active = false).
 * A malformed shot is left untouched and yields `{ hitRange: true }`.
 */
export function stepShot(shot, dt) {
  if (!shot || typeof shot !== 'object') return { hitRange: true };
  if (!isNum(shot.x) || !isNum(shot.z) || !isNum(shot.vx) || !isNum(shot.vz)) {
    return { hitRange: true };
  }

  const stepDt = isNum(dt) ? Math.min(Math.max(dt, 0), PROJECTILE.MAX_STEP_DT) : 0;
  const speed = isNum(shot.speed) && shot.speed >= 0 ? shot.speed : Math.hypot(shot.vx, shot.vz);
  const maxRange = posOr(shot.maxRange, PROJECTILE.DEFAULT_RANGE);
  const prevTraveled = nonNeg(shot.traveled, 0);

  // Remember where we were this frame (for swept hit tests).
  shot.px = shot.x;
  shot.py = isNum(shot.y) ? shot.y : 0;
  shot.pz = shot.z;

  // Integrate movement and distance traveled.
  shot.traveled = prevTraveled + speed * stepDt;
  shot.x += shot.vx * stepDt;
  shot.z += shot.vz * stepDt;

  // Subtle arc: 0 at launch, peaks at ARC_HEIGHT mid-flight, 0 at max range.
  const progress = Math.max(0, Math.min(1, shot.traveled / maxRange));
  const arc = Math.sin(progress * Math.PI) * PROJECTILE.ARC_HEIGHT;
  if (isNum(shot.baseY)) {
    shot.y = shot.baseY + arc;
  } else {
    // Invalid baseY: fall back to the current y (never produce NaN).
    shot.y = isNum(shot.y) ? shot.y : 0;
  }

  const hitRange = shot.traveled >= maxRange;
  if (hitRange) shot.active = false;
  return { hitRange };
}

/**
 * 2D distance test: does segment (x0,z0)-(x1,z1) come within r of circle (cx,cz)?
 * Handles zero-length segments (point test) and clamps to both endpoints.
 * Any non-finite coordinate, or a negative / non-finite r, returns false.
 */
export function segmentHitsCircle(x0, z0, x1, z1, cx, cz, r) {
  if (
    !isNum(x0) || !isNum(z0) || !isNum(x1) || !isNum(z1) ||
    !isNum(cx) || !isNum(cz) || !isNum(r) || r < 0
  ) {
    return false;
  }

  const dx = x1 - x0;
  const dz = z1 - z0;
  const lenSq = dx * dx + dz * dz;
  const rSq = r * r;

  if (lenSq === 0) {
    const ex = cx - x0;
    const ez = cz - z0;
    return ex * ex + ez * ez <= rSq;
  }

  // Project the circle centre onto the (infinite) line, clamped to the segment.
  let t = ((cx - x0) * dx + (cz - z0) * dz) / lenSq;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = x0 + dx * t;
  const pz = z0 + dz * t;
  const ex = cx - px;
  const ez = cz - pz;
  return ex * ex + ez * ez <= rSq;
}

/** Extract finite (x, z) from a target, falling back to (wx, wz) for pedestrians. */
function targetXZ(target) {
  if (!target || typeof target !== 'object') return null;
  const tx = isNum(target.x) ? target.x : target.wx;
  const tz = isNum(target.z) ? target.z : target.wz;
  if (!isNum(tx) || !isNum(tz)) return null;
  return { x: tx, z: tz };
}

/**
 * True when this frame's movement segment (px,pz → x,z) hits `target` within r
 * (default 1.0). Targets may expose `x/z` or `wx/wz` (pedestrians); `x`/`z`
 * win when finite. Non-finite shot or target coords safely return false.
 * The swept segment prevents high-speed shots from tunnelling through targets.
 */
export function shotHits(shot, target, r = 1.0) {
  if (!shot || typeof shot !== 'object') return false;
  if (!isNum(shot.px) || !isNum(shot.pz) || !isNum(shot.x) || !isNum(shot.z)) return false;
  const pos = targetXZ(target);
  if (!pos) return false;
  return segmentHitsCircle(shot.px, shot.pz, shot.x, shot.z, pos.x, pos.z, r);
}

/**
 * Keep at most `max` active shots: deactivate the oldest active shots (lowest
 * indices = fired first) beyond `max`. Mutates the list in place, returns the
 * same list. Non-array input is returned untouched; invalid `max` falls back
 * to PROJECTILE.MAX_ACTIVE.
 */
export function trimShots(list, max = PROJECTILE.MAX_ACTIVE) {
  if (!Array.isArray(list)) return list;
  const limit = isNum(max) && max >= 0 ? Math.floor(max) : PROJECTILE.MAX_ACTIVE;

  let activeCount = 0;
  for (const shot of list) {
    if (shot && typeof shot === 'object' && shot.active) activeCount++;
  }
  let excess = activeCount - limit;
  if (excess <= 0) return list;

  for (const shot of list) {
    if (excess <= 0) break;
    if (shot && typeof shot === 'object' && shot.active) {
      try {
        shot.active = false;
      } catch {
        // Frozen shot: keep trimming the rest safely.
      }
      excess--;
    }
  }
  return list;
}
