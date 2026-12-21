/**
 * Pelican City Ride 4.10 — pure boomerang logic.
 *
 * No THREE / DOM imports so every helper is unit-testable in Node and can be
 * driven by Game.js at any frame rate. Coordinate convention matches the rest
 * of the game: X/Z is the ground plane and forward for yaw is
 * (sin(yaw), cos(yaw)).
 *
 * Boomerang shape (fresh object from `throwBoomerang`):
 * { kind:'boomerang', x, z, y, px, pz, py, baseY, originX, originZ, vx, vz,
 *   speed, returnSpeed, traveled, maxRange, damage, knock, stun,
 *   phase:'out', active:true, caught:false, age:0 }
 *   - (px, py, pz) is the previous position, (x, y, z) the current one, so a
 *     fast boomerang is tested as a swept segment (no tunnelling through targets).
 *   - Outbound: flies straight along (vx, vz) up to `maxRange` while `y` arcs
 *     above `baseY` (`sin(progress * π) * ARC_HEIGHT`).
 *   - Return: homes toward the player's current `{ x, z }` (or the throw origin
 *     when the target is missing / invalid) at `returnSpeed`, hovering gently
 *     with `y = baseY + 0.12 * sin(age * 9)`. Reaching within CATCH_RADIUS ends
 *     the flight as `caught: true`; exceeding MAX_FLIGHT_TIME expires it.
 */
export const BOOMERANG = Object.freeze({
  DEFAULT_SPEED: 17,
  DEFAULT_RETURN_SPEED: 19,
  DEFAULT_RANGE: 16,
  DEFAULT_DAMAGE: 2,
  DEFAULT_KNOCK: 3.5,
  DEFAULT_STUN: 0.6,
  CATCH_RADIUS: 1.1,
  HIT_RADIUS_THUG: 1.0,
  HIT_RADIUS_PED: 0.9,
  HIT_RADIUS_CAR: 1.2,
  MAX_FLIGHT_TIME: 4.5,
  MAX_STEP_DT: 0.05,
  ARC_HEIGHT: 0.55,
  MAX_ACTIVE: 2,
});

const LAUNCH_HEIGHT = 1.05;
const HOVER_AMPLITUDE = 0.12;
const HOVER_FREQ = 9;

/** True only for real finite numbers (rejects NaN / ±Infinity / numeric strings). */
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Finite non-negative number or `fallback` (0 is allowed — e.g. stun: 0). */
function nonNeg(v, fallback) {
  return isNum(v) && v >= 0 ? v : fallback;
}

/** Finite strictly-positive number or `fallback` (speed / range / return speed). */
function posOr(v, fallback) {
  return isNum(v) && v > 0 ? v : fallback;
}

/**
 * Create a boomerang throw from (x, z) toward yaw (forward = sin(yaw), cos(yaw)).
 * `def` is a weapon def from Weapons.js (optional; falls back to defaults).
 * Returns a fresh object:
 * { kind:'boomerang', x, z, y, px:x, pz:z, py:y, baseY, originX:x, originZ:z,
 *   vx, vz, speed, returnSpeed, traveled:0, maxRange, damage, knock, stun,
 *   phase:'out', active:true, caught:false, age:0 }
 * Launch height: baseY = (finite groundY ? groundY : 0) + 1.05 and y = baseY.
 */
export function throwBoomerang({ x = 0, z = 0, groundY = 0, yaw = 0, def = null } = {}) {
  const d = def && typeof def === 'object' ? def : null;
  const speed = posOr(d && (d.projectileSpeed ?? d.speed), BOOMERANG.DEFAULT_SPEED);
  const returnSpeed = posOr(d && d.returnSpeed, BOOMERANG.DEFAULT_RETURN_SPEED);
  const maxRange = posOr(d && d.range, BOOMERANG.DEFAULT_RANGE);
  const damage = nonNeg(d && d.damage, BOOMERANG.DEFAULT_DAMAGE);
  const knock = nonNeg(d && d.knock, BOOMERANG.DEFAULT_KNOCK);
  const stun = nonNeg(d && d.stun, BOOMERANG.DEFAULT_STUN);

  const sx = isNum(x) ? x : 0;
  const sz = isNum(z) ? z : 0;
  const gy = isNum(groundY) ? groundY : 0;
  const launchYaw = isNum(yaw) ? yaw : 0;

  const baseY = gy + LAUNCH_HEIGHT;
  const launchY = baseY;

  return {
    kind: 'boomerang',
    x: sx,
    z: sz,
    y: launchY,
    px: sx,
    pz: sz,
    py: launchY,
    baseY,
    originX: sx,
    originZ: sz,
    vx: Math.sin(launchYaw) * speed,
    vz: Math.cos(launchYaw) * speed,
    speed,
    returnSpeed,
    traveled: 0,
    maxRange,
    damage,
    knock,
    stun,
    phase: 'out',
    active: true,
    caught: false,
    age: 0,
  };
}

/** Extract finite (x, z) from a target, falling back to (wx, wz) for pedestrians. */
function targetXZ(target) {
  if (!target || typeof target !== 'object') return null;
  const tx = isNum(target.x) ? target.x : target.wx;
  const tz = isNum(target.z) ? target.z : target.wz;
  if (!isNum(tx) || !isNum(tz)) return null;
  return { x: tx, z: tz };
}

/** Where a returning boomerang should home: the target, else its throw origin. */
function returnGoal(shot, target) {
  const t = targetXZ(target);
  if (t) return t;
  if (isNum(shot.originX) && isNum(shot.originZ)) {
    return { x: shot.originX, z: shot.originZ };
  }
  return { x: 0, z: 0 };
}

/**
 * Advance a boomerang by dt (clamped to [0, MAX_STEP_DT]; invalid dt → 0).
 * Mutates `shot` in place and returns { phase: 'out'|'return'|'done', caught, expired }.
 *  - Always saves px/pz/py = previous position and adds stepDt to `age`.
 *  - 'out': moves straight along vx/vz, traveled += speed * stepDt,
 *    y = baseY + sin(min(1, traveled / maxRange) * π) * ARC_HEIGHT.
 *    When traveled >= maxRange it switches to 'return' (traveled stays = maxRange,
 *    no backwards motion this frame).
 *  - 'return': homes toward `target` { x, z } (or shot.originX/originZ when the
 *    target is invalid / missing) at returnSpeed, recomputing vx/vz as the unit
 *    direction × returnSpeed; y = baseY + 0.12 * sin(age * 9). Within CATCH_RADIUS
 *    of the goal → active=false, caught=true, phase='done'.
 *  - age > MAX_FLIGHT_TIME while still active → active=false, caught=false,
 *    phase='done', expired=true.
 *  - Already-finished shots are left untouched and report their finished state
 *    (expired only on the frame it actually expires, never twice).
 *  - Malformed shots (non-finite x/z/vx/vz or non-object) return
 *    { phase:'done', caught:false, expired:true } without throwing.
 */
export function stepBoomerang(shot, dt, target = null) {
  if (!shot || typeof shot !== 'object') {
    return { phase: 'done', caught: false, expired: true };
  }
  if (!isNum(shot.x) || !isNum(shot.z) || !isNum(shot.vx) || !isNum(shot.vz)) {
    return { phase: 'done', caught: false, expired: true };
  }
  if (shot.active === false || shot.phase === 'done') {
    return { phase: 'done', caught: shot.caught === true, expired: false };
  }

  const stepDt = isNum(dt) ? Math.min(Math.max(dt, 0), BOOMERANG.MAX_STEP_DT) : 0;
  const baseY = isNum(shot.baseY) ? shot.baseY : (isNum(shot.y) ? shot.y : 0);

  // Remember where we were this frame (swept hit tests read px/pz → x/z).
  shot.px = shot.x;
  shot.pz = shot.z;
  shot.py = isNum(shot.y) ? shot.y : 0;

  const age = nonNeg(shot.age, 0) + stepDt;
  shot.age = age;

  if (shot.phase === 'return') {
    return stepReturn(shot, stepDt, age, baseY, target);
  }

  /* ------------------------------ outbound leg ------------------------------ */
  const speed = posOr(shot.speed, Math.hypot(shot.vx, shot.vz));
  const maxRange = posOr(shot.maxRange, BOOMERANG.DEFAULT_RANGE);
  const prevTraveled = nonNeg(shot.traveled, 0);

  shot.x += shot.vx * stepDt;
  shot.z += shot.vz * stepDt;
  shot.traveled = prevTraveled + speed * stepDt;

  // Arc: 0 at launch, peaks at ARC_HEIGHT mid-flight, 0 again at max range.
  const progress = Math.max(0, Math.min(1, shot.traveled / maxRange));
  shot.y = baseY + Math.sin(progress * Math.PI) * BOOMERANG.ARC_HEIGHT;

  if (shot.traveled >= maxRange) {
    shot.traveled = maxRange;
    shot.phase = 'return';
  } else {
    shot.phase = 'out';
  }

  if (age > BOOMERANG.MAX_FLIGHT_TIME) {
    shot.active = false;
    shot.caught = false;
    shot.phase = 'done';
    return { phase: 'done', caught: false, expired: true };
  }

  if (shot.phase === 'return') return { phase: 'return', caught: false, expired: false };
  return { phase: 'out', caught: false, expired: false };
}

/** Return leg for an active boomerang (homing + gentle hover + catch / timeout). */
function stepReturn(shot, stepDt, age, baseY, target) {
  const returnSpeed = posOr(shot.returnSpeed, BOOMERANG.DEFAULT_RETURN_SPEED);
  const goal = returnGoal(shot, target);

  const dx = goal.x - shot.x;
  const dz = goal.z - shot.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0) {
    const k = returnSpeed / dist;
    shot.vx = dx * k;
    shot.vz = dz * k;
  } else {
    shot.vx = 0;
    shot.vz = 0;
  }

  shot.x += shot.vx * stepDt;
  shot.z += shot.vz * stepDt;
  shot.y = baseY + HOVER_AMPLITUDE * Math.sin(age * HOVER_FREQ);

  const afterDist = Math.hypot(goal.x - shot.x, goal.z - shot.z);
  if (afterDist <= BOOMERANG.CATCH_RADIUS) {
    shot.active = false;
    shot.caught = true;
    shot.phase = 'done';
    return { phase: 'done', caught: true, expired: false };
  }

  if (age > BOOMERANG.MAX_FLIGHT_TIME) {
    shot.active = false;
    shot.caught = false;
    shot.phase = 'done';
    return { phase: 'done', caught: false, expired: true };
  }

  return { phase: 'return', caught: false, expired: false };
}

/**
 * 2D distance test: does segment (x0,z0)-(x1,z1) come within r of circle (cx,cz)?
 * Handles zero-length segments (point test) and clamps to both endpoints.
 * Any non-finite coordinate, or a negative / non-finite r, returns false.
 */
function segmentHitsCircle(x0, z0, x1, z1, cx, cz, r) {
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

/**
 * Swept hit test: does this frame's segment (px,pz → x,z) come within r of
 * `target` (or { wx, wz })? Safe on junk (non-finite coords → false). The swept
 * segment stops fast boomerangs from tunnelling through targets; an unstepped
 * shot (px === x, pz === z) is tested as a point.
 */
export function boomerangHits(shot, target, r = BOOMERANG.HIT_RADIUS_THUG) {
  if (!shot || typeof shot !== 'object') return false;
  if (!isNum(shot.px) || !isNum(shot.pz) || !isNum(shot.x) || !isNum(shot.z)) return false;
  const pos = targetXZ(target);
  if (!pos) return false;
  return segmentHitsCircle(shot.px, shot.pz, shot.x, shot.z, pos.x, pos.z, r);
}

/**
 * Deactivate the oldest active boomerangs (front of list = oldest) beyond
 * `max` (default MAX_ACTIVE). Mutates the list in place and returns the same
 * list. Non-array input is returned untouched; invalid `max` falls back to
 * BOOMERANG.MAX_ACTIVE.
 */
export function trimBoomerangs(list, max = BOOMERANG.MAX_ACTIVE) {
  if (!Array.isArray(list)) return list;
  const limit = isNum(max) && max >= 0 ? Math.floor(max) : BOOMERANG.MAX_ACTIVE;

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
