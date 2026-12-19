import { STREETS, BLOCK_CENTERS, BLOCK_INNER, SIDEWALK, CITY_LIMIT, ROAD_HALF } from './cityLayout.js';
import { getWalkFootprints, PARK_CENTER } from './cityBlocks.js';
import {
  isOuterRegion, isOuterConnector, isOuterWalkable, isOnPier, outerHeightAt, outerGroundAt,
  outerStructureBlocked, getOuterFootprints,
} from './outerZones.js';

/** Where the pelican starts every run on foot: on the central park's south sidewalk, next to two parked bikes. */
export const FOOT_SPAWN = { x: 20.6, z: 26.95, yaw: -Math.PI / 2 };

/** Outer edge of the city's outer sidewalk strips (115.6 m). */
export const CITY_HALF = CITY_LIMIT + ROAD_HALF + SIDEWALK + 0.2;
const BLOCK_HALF = BLOCK_INNER / 2 + SIDEWALK; // 11.8

/** Axis-aligned blockers the walking pelican cannot step through (buildings, parked cars, kiosk, site props). */
export const WALK_BLOCKERS = [];
/** Round structural blockers (park fountain, court hoops). */
export const WALK_CIRCLES = [];
/** Street-tree trunks (small round blockers for walkers & bikes on sidewalks). */
export const TREE_TRUNKS = [];
/** Approximate tree canopies (used by the chase camera to stay out of the leaves). */
export const TREE_CANOPIES = [];

{
  const fp = getWalkFootprints();
  WALK_BLOCKERS.push(...fp.rects);
  WALK_CIRCLES.push(...fp.circles);
  // Outer districts (harbor / coast / industrial): same footprints drive visuals & collision.
  const ofp = getOuterFootprints();
  WALK_BLOCKERS.push(...ofp.rects);
  WALK_CIRCLES.push(...ofp.circles);
}

// Trees planted on every block sidewalk (same formula as CityGrid._buildTrees) + the 5 park trees.
const TREE_O = 10.75;
for (const cx of BLOCK_CENTERS) {
  for (const cz of BLOCK_CENTERS) {
    const spots = [[cx + TREE_O, cz - 4.5], [cx - TREE_O, cz + 4.5], [cx - 4.5, cz + TREE_O], [cx + 4.5, cz - TREE_O]];
    for (const [tx, tz] of spots) {
      TREE_TRUNKS.push({ x: tx, z: tz, r: 0.34 });
      TREE_CANOPIES.push({ x: tx, z: tz, r: 2.15, bottom: 1.25, top: 5.2 });
    }
  }
}
for (const [lx, lz, r, top] of [
  [-6.4, -6.4, 2.5, 6.2], [6.4, 6.4, 2.35, 5.8], [6.4, -6.4, 2.2, 5.4], [-6.4, 6.4, 2.25, 5.6], [-2.6, 7.6, 2.0, 4.9],
]) {
  const x = PARK_CENTER.x + lx;
  const z = PARK_CENTER.z + lz;
  TREE_TRUNKS.push({ x, z, r: 0.4 });
  TREE_CANOPIES.push({ x, z, r, bottom: 1.3, top });
}

/** Structural blockers only (buildings, fountain, site props, court hoops): used for camera collision. */
export function isStructureBlocked(x, z, radius = 0.25) {
  if (isOuterRegion(x, z) || isOuterConnector(x, z) || isOnPier(x, z, 0)) return outerStructureBlocked(x, z, radius);
  const lim = CITY_HALF - radius;
  if (Math.abs(x) > lim || Math.abs(z) > lim) return true;
  for (let i = 0; i < WALK_BLOCKERS.length; i++) {
    const r = WALK_BLOCKERS[i];
    if (x > r.x0 - radius && x < r.x1 + radius && z > r.z0 - radius && z < r.z1 + radius) return true;
  }
  for (let i = 0; i < WALK_CIRCLES.length; i++) {
    const c = WALK_CIRCLES[i];
    const dx = x - c.x;
    const dz = z - c.z;
    const rr = c.r + radius;
    if (dx * dx + dz * dz < rr * rr) return true;
  }
  return false;
}

/** Can the walking pelican stand at (x, z) with the given body radius? */
export function isCityWalkable(x, z, radius = 0.42, refY = 0, canSwim = true) {
  // The wooden pier extends east of OUTER.maxX (walkers may wade up to x = 312),
  // so pier tiles are routed straight to the outer-world walkability test.
  if (isOuterRegion(x, z) || isOnPier(x, z, 0)) return isOuterWalkable(x, z, radius, refY, canSwim);
  if (isOuterConnector(x, z)) return !outerStructureBlocked(x, z, radius);
  if (isStructureBlocked(x, z, radius)) return false;
  for (let i = 0; i < TREE_TRUNKS.length; i++) {
    const c = TREE_TRUNKS[i];
    const dx = x - c.x;
    const dz = z - c.z;
    const rr = c.r + radius;
    if (dx * dx + dz * dz < rr * rr) return false;
  }
  return true;
}

/** Ground height (sidewalk / block slabs are raised 0.2 m above the asphalt). */
export function groundHeightAt(x, z, refY = 0) {
  if (isOuterRegion(x, z) || isOuterConnector(x, z) || isOnPier(x, z, 0.5)) return outerHeightAt(x, z, refY);
  const lim = BLOCK_HALF;
  for (let ix = 0; ix < BLOCK_CENTERS.length; ix++) {
    if (Math.abs(x - BLOCK_CENTERS[ix]) > lim) continue;
    for (let iz = 0; iz < BLOCK_CENTERS.length; iz++) {
      if (Math.abs(z - BLOCK_CENTERS[iz]) <= lim) return 0.2;
    }
  }
  return 0;
}

export { STREETS };
