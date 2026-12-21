/**
 * Pelican City Ride 4.10 — police line-of-sight & spotting.
 * Pure logic (no THREE / DOM): uses the shared walking-collision field
 * (`isCityWalkable`) to decide whether a cruiser can actually see the player
 * around buildings, park structures and outer-district props.
 *
 * Rules:
 *  - Within CLOSE_ALWAYS metres a cruiser always sees the player (no LOS
 *    sampling needed — e.g. around a building corner).
 *  - Otherwise the player must be within the star-based sight range
 *    (26 + 2.5 × stars → 28.5 … 38.5 m) and have an unobstructed line of sight.
 *  - Hiding indoors or being disguised in a swapped vehicle hides the player.
 */
import { isCityWalkable } from './walkArea.js';

export const POLICE_VISION = Object.freeze({
  CLOSE_ALWAYS: 9,     // within 9 m a cruiser always sees the player (no LOS sampling needed)
  LOS_STEP: 1.5,       // sampling step (metres) along the sight segment
  LOS_RADIUS: 0.28,    // clearance radius passed to isCityWalkable samples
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
 * Can a police cruiser at (copX, copZ) see the player?
 * - hidden or disguised → false.
 * - invalid coordinates → false.
 * - dist <= CLOSE_ALWAYS (9 m) → true.
 * - sight range = 26 + 2.5 × clamp(floor(stars), 1, 5) (28.5..38.5 m); farther → false.
 * - otherwise → hasLineOfSight(copX, copZ, playerX, playerZ).
 */
export function canSeePlayer(options = {}) {
  const opts = options !== null && typeof options === 'object' ? options : {};
  const { copX, copZ, playerX, playerZ, stars = 1, hidden = false, disguised = false } = opts;
  if (hidden || disguised) return false;
  if (!finite4(copX, copZ, playerX, playerZ)) return false;
  const dist = Math.hypot(playerX - copX, playerZ - copZ);
  if (!Number.isFinite(dist)) return false;
  if (dist <= POLICE_VISION.CLOSE_ALWAYS) return true;
  const sight = SIGHT_BASE + SIGHT_PER_STAR * sightStarLevel(stars);
  if (dist > sight) return false;
  return hasLineOfSight(copX, copZ, playerX, playerZ);
}
