/**
 * Pelican City Ride 4.10/4.11 — police line-of-sight, vision cone & search.
 * Pure logic (no THREE / DOM): uses the shared walking-collision field
 * (`isCityWalkable`) to decide whether a cruiser can actually see the player
 * around buildings, park structures and outer-district props.
 *
 * Rules:
 *  - Within CLOSE_ALWAYS metres a cruiser always sees the player (no LOS
 *    sampling / vision-cone check needed — e.g. around a building corner).
 *  - Otherwise the player must be inside the cruiser's forward vision cone
 *    (dot(heading, to-player) >= FOV_COS, ≈ ±70°; skipped when `copYaw` is
 *    omitted or non-finite for backwards compatibility), within the star-based
 *    sight range (26 + 2.5 × stars → 28.5 … 38.5 m) and have an unobstructed
 *    line of sight.
 *  - Hiding indoors or being disguised in a swapped vehicle hides the player.
 *  - `searchWanderPoint` produces the rotating waypoints cruisers drive to
 *    while searching the last-seen spot (4.11); `searchScatterPoint` spreads
 *    several cruisers over inner / middle / outer rings of the search circle
 *    (4.13); `countWitnesses` counts nearby pedestrians for witness reports.
 */
import { isCityWalkable } from './walkArea.js';

export const POLICE_VISION = Object.freeze({
  CLOSE_ALWAYS: 9,     // within 9 m a cruiser always sees the player (no LOS / cone check)
  LOS_STEP: 1.5,       // sampling step (metres) along the sight segment
  LOS_RADIUS: 0.28,    // clearance radius passed to isCityWalkable samples
  FOV_COS: 0.34,       // cos(half-angle) of the forward vision cone ≈ ±70.1°
});

const SIGHT_BASE = 26;
const SIGHT_PER_STAR = 2.5;

/** Star rating clamped to 1..5 (0★ / invalid fall back to 1★ for sight-range maths). */
function sightStarLevel(stars) {
  const n = Number(stars);
  if (!Number.isFinite(n)) return 1;
  return Math.min(5, Math.max(1, Math.floor(n)));
}

function finite4(a, b, c, d) {
  return Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c) && Number.isFinite(d);
}

/**
 * 2D line-of-sight between two world points.
 * Samples interior points along the segment at 1.5 m, 3 m, … (< length); the
 * view is blocked when any sample falls inside a building / non-walkable cell
 * (`isCityWalkable(x, z, LOS_RADIUS)` is false). Endpoints are excluded, water /
 * beach / outer sand are not treated as blocking (isCityWalkable decides).
 * - Same point / zero length → true; non-finite coordinates → false.
 */
export function hasLineOfSight(x0, z0, x1, z1) {
  if (!finite4(x0, z0, x1, z1)) return false;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  if (!Number.isFinite(dist)) return false;
  if (dist === 0) return true;
  const step = POLICE_VISION.LOS_STEP;
  const radius = POLICE_VISION.LOS_RADIUS;
  const inv = 1 / dist;
  for (let k = 1; k * step < dist; k++) {
    const t = k * step * inv;
    if (!isCityWalkable(x0 + dx * t, z0 + dz * t, radius)) return false;
  }
  return true;
}

/**
 * Is the target inside the cruiser's forward vision cone?
 * Heading follows the game convention: forward = (sin(copYaw), cos(copYaw)).
 * - non-finite copYaw → true (no facing restriction — legacy callers / tests).
 * - non-finite coordinates → false.
 * - zero distance → true.
 * - otherwise dot(heading, dir) >= FOV_COS.
 */
export function inVisionCone(copX, copZ, copYaw, targetX, targetZ) {
  if (!Number.isFinite(copYaw)) return true;
  if (!finite4(copX, copZ, targetX, targetZ)) return false;
  const dx = targetX - copX;
  const dz = targetZ - copZ;
  const dist = Math.hypot(dx, dz);
  if (!Number.isFinite(dist)) return false;
  if (dist === 0) return true;
  const fx = Math.sin(copYaw);
  const fz = Math.cos(copYaw);
  return (dx * fx + dz * fz) / dist >= POLICE_VISION.FOV_COS;
}

/**
 * Can a police cruiser at (copX, copZ) see the player?
 * - hidden or disguised → false.
 * - invalid coordinates → false.
 * - dist <= CLOSE_ALWAYS (9 m) → true (ignores cone & LOS).
 * - finite `copYaw` supplied and player outside the forward cone → false.
 * - sight range = 26 + 2.5 × clamp(floor(stars), 1, 5) (28.5..38.5 m); farther → false.
 * - otherwise → hasLineOfSight(copX, copZ, playerX, playerZ).
 */
export function canSeePlayer(options = {}) {
  const opts = options !== null && typeof options === 'object' ? options : {};
  const { copX, copZ, copYaw, playerX, playerZ, stars = 1, hidden = false, disguised = false } = opts;
  if (hidden || disguised) return false;
  if (!finite4(copX, copZ, playerX, playerZ)) return false;
  const dist = Math.hypot(playerX - copX, playerZ - copZ);
  if (!Number.isFinite(dist)) return false;
  if (dist <= POLICE_VISION.CLOSE_ALWAYS) return true;
  if (typeof copYaw === 'number' && Number.isFinite(copYaw)
    && !inVisionCone(copX, copZ, copYaw, playerX, playerZ)) return false;
  const sight = SIGHT_BASE + SIGHT_PER_STAR * sightStarLevel(stars);
  if (dist > sight) return false;
  return hasLineOfSight(copX, copZ, playerX, playerZ);
}

/**
 * 4.11: rotating search waypoint around the last-seen spot for searching
 * cruisers. The radius is clamped to 4..24 m; the angle advances with
 * `elapsed` (0.55 rad/s) and `index` spreads up to `count` cars evenly around
 * the circle. Invalid / missing inputs are handled safely (finite output).
 * @param {{x:number,z:number}} lastSeen
 * @param {{index?:number, elapsed?:number, radius?:number, count?:number}} [opts]
 * @returns {{x:number, z:number}}
 */
export function searchWanderPoint(lastSeen, opts = {}) {
  const o = opts !== null && typeof opts === 'object' ? opts : {};
  const lx = Number.isFinite(lastSeen?.x) ? lastSeen.x : 0;
  const lz = Number.isFinite(lastSeen?.z) ? lastSeen.z : 0;
  if (!Number.isFinite(lastSeen?.x) || !Number.isFinite(lastSeen?.z)) return { x: 0, z: 0 };
  const rRaw = Number.isFinite(o.radius) ? o.radius : 12;
  const radius = Math.min(24, Math.max(4, rRaw));
  const count = Number.isFinite(o.count) && o.count >= 1 ? Math.max(1, Math.trunc(o.count)) : 1;
  const index = Number.isFinite(o.index) ? Math.trunc(o.index) : 0;
  const elapsed = Number.isFinite(o.elapsed) ? o.elapsed : 0;
  const angle = elapsed * 0.55 + (index * Math.PI * 2) / count;
  return { x: lx + Math.cos(angle) * radius, z: lz + Math.sin(angle) * radius };
}

/**
 * 4.13: search waypoint for one cruiser of a searching squad. Cruisers are
 * spread over three rings inside the search circle (index mod 3):
 *   0 → 0.35 × R (inner, 9.8 m for a 2★ circle of 28 m)
 *   1 → 0.50 × R (middle)
 *   2 → 0.65 × R (outer)
 * The radius is clamped to 6..30 m and the search radius itself to 12..48 m.
 * The angle rotates with `elapsed` (0.55 rad/s) and quarters by `index`
 * (`index × π/2`), so four cruisers cover the circle in different directions.
 * Invalid inputs are sanitised to finite output (missing lastSeen → {x:0,z:0}).
 * @param {{x:number,z:number}} lastSeen
 * @param {{index?:number, elapsed?:number, searchRadius?:number}} [opts]
 * @returns {{x:number, z:number}}
 */
export function searchScatterPoint(lastSeen, opts = {}) {
  const o = opts !== null && typeof opts === 'object' ? opts : {};
  if (!Number.isFinite(lastSeen?.x) || !Number.isFinite(lastSeen?.z)) return { x: 0, z: 0 };
  const rawR = Number.isFinite(o.searchRadius) ? o.searchRadius : 22;
  const R = Math.min(48, Math.max(12, rawR));
  const index = Number.isFinite(o.index) ? Math.trunc(o.index) : 0;
  const layer = ((index % 3) + 3) % 3;
  const radius = Math.min(30, Math.max(6, R * (0.35 + 0.15 * layer)));
  const elapsed = Number.isFinite(o.elapsed) ? o.elapsed : 0;
  const angle = elapsed * 0.55 + index * (Math.PI / 2);
  return { x: lastSeen.x + Math.cos(angle) * radius, z: lastSeen.z + Math.sin(angle) * radius };
}

/**
 * 4.13: count pedestrians within `radius` metres of (px, pz) for witness
 * reports. Each entry may expose wx/wz (Pedestrians), x/z or pos:{x,z};
 * entries marked hidden / inside or with non-finite coordinates are skipped.
 * Invalid inputs safely return 0; the result is capped at `max`.
 * @param {number} px
 * @param {number} pz
 * @param {Array} pedestrians
 * @param {{radius?:number, max?:number}} [opts]
 * @returns {number}
 */
export function countWitnesses(px, pz, pedestrians, opts = {}) {
  if (!Number.isFinite(px) || !Number.isFinite(pz)) return 0;
  if (!Array.isArray(pedestrians)) return 0;
  const o = opts !== null && typeof opts === 'object' ? opts : {};
  const radius = Number.isFinite(o.radius) && o.radius >= 0 ? o.radius : 14;
  const max = Number.isFinite(o.max) ? Math.max(0, Math.trunc(o.max)) : 99;
  if (max === 0) return 0;
  const r2 = radius * radius;
  let count = 0;
  for (const p of pedestrians) {
    if (!p || typeof p !== 'object') continue;
    if (p.hidden || p.inside) continue;
    let x = p.wx;
    let z = p.wz;
    if (!Number.isFinite(x) || !Number.isFinite(z)) { x = p.x; z = p.z; }
    if ((!Number.isFinite(x) || !Number.isFinite(z)) && p.pos && typeof p.pos === 'object') { x = p.pos.x; z = p.pos.z; }
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const dx = x - px;
    const dz = z - pz;
    if (dx * dx + dz * dz <= r2) {
      count++;
      if (count >= max) break;
    }
  }
  return count;
}
