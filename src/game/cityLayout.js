/**
 * City street grid layout shared by the scene builder, gameplay physics and
 * traffic spawning. Five north–south streets cross five east–west streets,
 * producing 25 signalised crossroads and 16 city blocks.
 */
export const GRID_SPACING = 34;
export const STREETS = [-68, -34, 0, 34, 68];
export const ROAD_HALF = 5.2; // 10.4 m wide two-way streets
export const SIDEWALK = 2.2;
export const LANE_OFFSET = 2.4; // lane centre offset from the street centreline
export const CITY_LIMIT = 74; // road ends / edge of the playable grid
export const PLAYER_LIMIT = CITY_LIMIT - 1.0;
export const BLOCK_CENTERS = STREETS.slice(0, 4).map((v) => v + GRID_SPACING / 2); // -51,-17,17,51
export const BLOCK_SIZE = GRID_SPACING - 2 * ROAD_HALF; // 23.6 (block incl. sidewalks)
export const BLOCK_INNER = GRID_SPACING - 2 * (ROAD_HALF + SIDEWALK); // 19.2 (building / lawn zone)

export const INTERSECTIONS = [];
for (const x of STREETS) for (const z of STREETS) INTERSECTIONS.push({ x, z });

/** Is (x,z) inside the drivable asphalt corridor? margin keeps wheels off the kerb. */
export function isRoad(x, z, margin = 0.55) {
  const half = ROAD_HALF - margin;
  const lim = PLAYER_LIMIT;
  if (Math.abs(z) <= lim) {
    for (const sx of STREETS) if (Math.abs(x - sx) <= half) return true;
  }
  if (Math.abs(x) <= lim) {
    for (const sz of STREETS) if (Math.abs(z - sz) <= half) return true;
  }
  return false;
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

/** All 20 directed traffic lanes (2 per street). */
export function buildLanes() {
  const lanes = [];
  for (const s of STREETS) {
    // Horizontal (east–west) streets: eastbound z = s + off, westbound z = s - off
    lanes.push({ id: `h${s}+`, axis: 'x', fixed: s + LANE_OFFSET, dir: 1, yaw: Math.PI / 2, street: s });
    lanes.push({ id: `h${s}-`, axis: 'x', fixed: s - LANE_OFFSET, dir: -1, yaw: -Math.PI / 2, street: s });
    // Vertical (north–south) streets: southbound x = s - off, northbound x = s + off
    lanes.push({ id: `v${s}+`, axis: 'z', fixed: s - LANE_OFFSET, dir: 1, yaw: 0, street: s });
    lanes.push({ id: `v${s}-`, axis: 'z', fixed: s + LANE_OFFSET, dir: -1, yaw: Math.PI, street: s });
  }
  return lanes;
}

/**
 * Rounded rectangular loop around the central park block, used by the pelican
 * for the menu showcase ride. Returns { x, z, yaw, speed } by distance along it.
 */
function buildMenuLoop() {
  const lo = 0 + LANE_OFFSET; // 2.4
  const hi = GRID_SPACING - LANE_OFFSET; // 31.6
  const r = 3.4;
  const corners = [
    { x: lo, z: lo, in: [1, 0], out: [0, 1] }, // enter from west heading east? built below sequentially
  ];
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
