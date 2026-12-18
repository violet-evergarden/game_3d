import { STREETS, BLOCK_CENTERS, BLOCK_INNER, SIDEWALK } from './cityLayout.js';

/** Where the pelican starts every run on foot: on the sidewalk in front of the bike shop. */
export const FOOT_SPAWN = { x: 20.6, z: 26.95, yaw: -Math.PI / 2 };

export const CITY_HALF = 75.6; // outer edge of the city's outer sidewalk strips
const BLOCK_HALF = BLOCK_INNER / 2 + SIDEWALK; // 11.8

/** Axis-aligned blockers the walking pelican cannot step through (buildings, parked cars, kiosk). */
export const WALK_BLOCKERS = [];
/** Round structural blockers (park fountain). */
export const WALK_CIRCLES = [];
/** Street-tree trunks (small round blockers for walkers & bikes on sidewalks). */
export const TREE_TRUNKS = [];
/** Approximate tree canopies (used by the chase camera to stay out of the leaves). */
export const TREE_CANOPIES = [];

const SINGLE_BLOCKS = new Set(['1,0', '3,0', '0,1', '0,2', '1,3', '2,3']);
const PARK_BLOCK = '2,2';
const PARKING_BLOCK = '1,2';

const PARK = { x: 17, z: 17 };

// Mirrors the building / parking layout of CityGrid (same constants, same block grid).
for (let ix = 0; ix < 4; ix++) {
  for (let iz = 0; iz < 4; iz++) {
    const cx = BLOCK_CENTERS[ix];
    const cz = BLOCK_CENTERS[iz];
    const key = `${ix},${iz}`;
    const dir = cz < 0 ? 1 : -1;
    if (key === PARK_BLOCK) {
      WALK_CIRCLES.push({ x: PARK.x, z: PARK.z, r: 3.05 }); // fountain & basin
    } else if (key === PARKING_BLOCK) {
      // Six parked cars + kiosk inside the car park
      for (const [lx, lz] of [[-6.0, 5.1], [-1.2, 5.1], [3.6, 5.1], [-3.6, -5.1], [1.2, -5.1], [6.0, -5.1]]) {
        WALK_BLOCKERS.push({ x0: cx + lx - 1.15, x1: cx + lx + 1.15, z0: cz + lz - 2.45, z1: cz + lz + 2.45 });
      }
      WALK_BLOCKERS.push({ x0: cx + 7.7 - 1.25, x1: cx + 7.7 + 1.25, z0: cz - 7.5 - 1.25, z1: cz - 7.5 + 1.25 });
    } else if (SINGLE_BLOCKS.has(key)) {
      const zc = cz + dir * 3.1;
      WALK_BLOCKERS.push({ x0: cx - 7.6, x1: cx + 7.6, z0: zc - 6.5, z1: zc + 6.5 });
    } else {
      const zc = cz + dir * 3.6;
      for (const sx of [-4.95, 4.95]) {
        WALK_BLOCKERS.push({ x0: cx + sx - 4.4, x1: cx + sx + 4.4, z0: zc - 6.0, z1: zc + 6.0 });
      }
    }
  }
}

// Trees planted on every block sidewalk (same formula as CityGrid._buildTrees) + the 5 park trees.
const TREE_O = 10.75;
for (let ix = 0; ix < 4; ix++) {
  for (let iz = 0; iz < 4; iz++) {
    const cx = BLOCK_CENTERS[ix];
    const cz = BLOCK_CENTERS[iz];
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
  const x = PARK.x + lx;
  const z = PARK.z + lz;
  TREE_TRUNKS.push({ x, z, r: 0.4 });
  TREE_CANOPIES.push({ x, z, r, bottom: 1.3, top });
}

/** Structural blockers only (buildings + fountain): used for camera collision. */
export function isStructureBlocked(x, z, radius = 0.25) {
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
export function isCityWalkable(x, z, radius = 0.42) {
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
export function groundHeightAt(x, z) {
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
