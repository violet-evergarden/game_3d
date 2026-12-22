/**
 * City layout shared by the scene builder, gameplay physics, traffic routing,
 * walking collision and spawning.
 *
 *  - A 7×7 street grid (49 signalised crossroads, 36 blocks): the original 5×5
 *    core plus an outer ring of 20 new blocks (new shops, a police station, a
 *    street court and a construction site).
 *  - The two central streets (x = 0 and z = 0) continue outwards as radial
 *    connector avenues that feed into…
 *  - …the Ring Boulevard ("环城环岛"): a three-lane, one-way counter-clockwise
 *    circular roundabout (inner radius 162 m, outer 173.4 m) encircling the
 *    whole expanded city, with four junctions at the cardinal points (E/N/W/S).
 */
export const GRID_SPACING = 34;
export const STREETS = [-102, -68, -34, 0, 34, 68, 102];
export const ROAD_HALF = 5.2; // 10.4 m wide two-way streets
export const SIDEWALK = 2.2;
export const LANE_OFFSET = 2.4; // lane centre offset from the street centreline
export const CITY_LIMIT = 108; // outer end of the 16 dead-end side-street stubs
export const PLAYER_LIMIT = CITY_LIMIT - 1.0;
export const BLOCKS_PER_SIDE = STREETS.length - 1; // 6
export const BLOCK_CENTERS = STREETS.slice(0, -1).map((v) => v + GRID_SPACING / 2); // -85,-51,-17,17,51,85
export const BLOCK_SIZE = GRID_SPACING - 2 * ROAD_HALF; // 23.6 (block incl. sidewalks)
export const BLOCK_INNER = GRID_SPACING - 2 * (ROAD_HALF + SIDEWALK); // 19.2 (building / lawn zone)

/* ------------------------------- ring road ------------------------------- */
export const RING_INNER = 162; // inner asphalt edge
export const RING_LANES = 3;
export const RING_LANE_WIDTH = 3.8;
export const RING_OUTER = RING_INNER + RING_LANES * RING_LANE_WIDTH; // 173.4
export const RING_MID = (RING_INNER + RING_OUTER) / 2; // 167.7
export const RING_LANE_RADII = [0, 1, 2].map((i) => RING_INNER + RING_LANE_WIDTH * (i + 0.5)); // 163.9, 167.7, 171.5
export const RING_WALK_INNER = RING_INNER - 2.4; // 159.6
export const RING_WALK_OUTER = RING_OUTER + 3.2; // 176.6
export const CONNECTOR_END = RING_INNER - 0.7; // 161.3: where connector lanes hand over to the ring
export const CONNECTOR_REACH = RING_INNER + 1.4; // drivable overlap of connector with ring

/** The four ring junctions in counter-clockwise order (travel direction). */
export const RING_GATES = [
  { id: 'E', a: 0 },
  { id: 'N', a: Math.PI / 2 },
  { id: 'W', a: Math.PI },
  { id: 'S', a: (Math.PI * 3) / 2 },
];

export const INTERSECTIONS = [];
for (const x of STREETS) for (const z of STREETS) INTERSECTIONS.push({ x, z });

/** Everything that counts as a "discovered crossroads": 49 grid crossroads (7×7) + 4 ring gates = 53. */
export const DISCOVERY_SPOTS = [
  ...INTERSECTIONS.map(({ x, z }) => ({ x, z, r: 6.2, ring: false })),
  ...RING_GATES.map(({ id, a }) => ({ x: Math.cos(a) * RING_MID, z: -Math.sin(a) * RING_MID, r: 11, ring: true, gate: id })),
];

/** Is (x,z) inside the drivable asphalt? margin keeps wheels off the kerb. */
export function isRoad(x, z, margin = 0.55) {
  const half = ROAD_HALF - margin;
  // Circular ring boulevard
  const r = Math.hypot(x, z);
  if (r >= RING_INNER + margin && r <= RING_OUTER - margin) return true;
  for (const sx of STREETS) {
    if (Math.abs(x - sx) > half) continue;
    const lim = sx === 0 ? CONNECTOR_REACH : PLAYER_LIMIT;
    if (Math.abs(z) <= lim) return true;
  }
  for (const sz of STREETS) {
    if (Math.abs(z - sz) > half) continue;
    const lim = sz === 0 ? CONNECTOR_REACH : PLAYER_LIMIT;
    if (Math.abs(x) <= lim) return true;
  }
  return false;
}

/** True while riding on the ring boulevard itself (not on a connector). */
export function isOnRing(x, z) {
  const r = Math.hypot(x, z);
  return r >= RING_INNER - 0.6 && r <= RING_OUTER + 0.6;
}

/** Distance from a point to the closest street centreline on each axis. */
export function nearestStreet(v) {
  let best = STREETS[0];
  let bd = Math.abs(v - best);
  for (const s of STREETS) {
    const d = Math.abs(v - s);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return { value: best, dist: bd };
}

/** Polar (angle, radius) → world XZ for the ring (same convention as the old roundabout). */
export function ringXZ(a, r, out = { x: 0, z: 0 }) {
  out.x = Math.cos(a) * r;
  out.z = -Math.sin(a) * r;
  return out;
}

/**
 * Rounded rectangular loop around the central park block, used by the pelican
 * for the menu showcase ride. Returns { x, z, yaw } by distance along it.
 */
function buildMenuLoop() {
  const lo = 0 + LANE_OFFSET; // 2.4
  const hi = GRID_SPACING - LANE_OFFSET; // 31.6
  const r = 3.4;
  // Clockwise loop around block [0,34]²: east along z=lo → south along x=hi → west along z=hi → north along x=lo
  const pts = [];
  const pushSegment = (ax, az, bx, bz, n = 8) => {
    for (let i = 0; i < n; i++) pts.push({ x: ax + ((bx - ax) * i) / n, z: az + ((bz - az) * i) / n });
  };
  const pushCorner = (cx, cz, inDx, inDz, outDx, outDz, n = 7) => {
    // quadratic bezier from (corner - in*r) to (corner + out*r) with control (corner)
    const sx = cx - inDx * r;
    const sz = cz - inDz * r;
    const ex = cx + outDx * r;
    const ez = cz + outDz * r;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const u = 1 - t;
      pts.push({ x: u * u * sx + 2 * u * t * cx + t * t * ex, z: u * u * sz + 2 * u * t * cz + t * t * ez });
    }
  };
  pushSegment(lo + r, lo, hi - r, lo);
  pushCorner(hi, lo, 1, 0, 0, 1);
  pushSegment(hi, lo + r, hi, hi - r);
  pushCorner(hi, hi, 0, 1, -1, 0);
  pushSegment(hi - r, hi, lo + r, hi);
  pushCorner(lo, hi, -1, 0, 0, -1);
  pushSegment(lo, hi - r, lo, lo + r);
  pushCorner(lo, lo, 0, -1, 1, 0);
  let total = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    p.d = total;
    total += Math.hypot(q.x - p.x, q.z - p.z);
  });
  return { pts, total };
}
export const MENU_LOOP = buildMenuLoop();
export const MENU_LOOP_LENGTH = MENU_LOOP.total;

export function menuPose(dist, out = { x: 0, z: 0, yaw: 0 }) {
  const L = MENU_LOOP_LENGTH;
  let d = ((dist % L) + L) % L;
  const pts = MENU_LOOP.pts;
  let i = 0;
  while (i < pts.length - 1 && pts[i + 1].d <= d) i++;
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  const segLen = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const t = (d - a.d) / segLen;
  out.x = a.x + (b.x - a.x) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.yaw = Math.atan2(b.x - a.x, b.z - a.z);
  return out;
}
