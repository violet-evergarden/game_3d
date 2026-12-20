/**
 * Pelican City Ride 2.0 — outer districts east of the ring boulevard:
 * Harbor / Port (north), Beach & Boardwalk (east coast), Industrial zone (south),
 * plus an elevated flyover viaduct, a rock tunnel, a pier, lighthouse and a
 * multi-storey parking garage. Pure data + collision/elevation queries; the
 * visuals live in scene/OuterWorld.js and use the same constants.
 */

export const OUTER = {
  minX: 176,
  maxX: 312, // walkers can wade/swim up to here
  swimX: 312, // deepest wading/swimming limit for walkers (matches maxX)
  minZ: -110,
  maxZ: 240,
  shoreX: 298, // waterline
  carWaterX: 297.2, // cars stop here
  roadsH: [-60, 0, 60, 120, 180],
  roadsV: [196, 236, 276],
  roadHalf: 5.2,
  roadX0: 186,
  roadX1: 286,
  quay: { x0: 262, x1: 298, z0: -110, z1: 60 },
  beach: { x0: 280, x1: 298, z0: 60, z1: 240 },
  pier: { x0: 288, x1: 336, z0: 12, z1: 26, y: 0.22 },
  tunnel: { x0: 268, x1: 284, z0: 186, z1: 216 }, // road x=276 bores through the headland
  bridge: { x: 216, halfW: 5.0, deckY: 6.0, zRampN: -60, zDeckN: -38, zDeckS: 96, zRampS: 118, deck: 0.35 },
};

/** Buildings & solid landmarks in the outer districts (also used as collision footprints). */
export const OUTER_STRUCTURES = [
  // ---- Port / harbor (north half) ----
  { id: 'wh-port-1', kind: 'warehouse', x: 216, z: -86, w: 24, d: 20, h: 11, label: '港口仓库', color: '#7aa6d8', roof: '#3f6fa8' },
  { id: 'wh-port-2', kind: 'warehouse', x: 256, z: -86, w: 24, d: 20, h: 12, label: '冷链仓库', color: '#e8a45c', roof: '#9a5b2c' },
  { id: 'repair', kind: 'garage', x: 256, z: -34, w: 22, d: 14, h: 7.5, label: '修车厂', color: '#f2f4f7', roof: '#2f6fb5', accent: '#ff8a2a' },
  { id: 'parking', kind: 'parking', x: 256, z: 30, w: 24, d: 22, h: 10.5, label: '立体停车楼' },
  { id: 'tank-farm', kind: 'tanks', x: 216, z: 212, w: 24, d: 30, h: 9 },
  // ---- Industrial (south half) ----
  { id: 'factory-a', kind: 'factory', x: 256, z: 92, w: 24, d: 22, h: 10, label: '海港制造厂', color: '#d9d2c6', roof: '#8a6f5a' },
  { id: 'factory-b', kind: 'factory', x: 256, z: 152, w: 24, d: 24, h: 11, label: '渔品加工厂', color: '#cfd8d3', roof: '#4f7c74' },
  { id: 'gas', kind: 'gas', x: 216, z: 150, w: 22, d: 24, h: 5.2, label: '加油站' },
  { id: 'depot', kind: 'warehouse', x: 256, z: 212, w: 24, d: 22, h: 10, label: '货运站', color: '#b7c7a8', roof: '#5f7d4f' },
  // ---- Local landmarks ----
  { id: 'lighthouse', kind: 'lighthouse', x: 292.5, z: -96, w: 4.6, d: 4.6, h: 21 },
  { id: 'lifeguard', kind: 'lifeguard', x: 289, z: 118, w: 3.4, d: 3.4, h: 4.2 },
  { id: 'beach-hut-a', kind: 'hut', x: 285.5, z: 86, w: 4.2, d: 3.6, h: 3 },
  { id: 'beach-hut-b', kind: 'hut', x: 285.5, z: 164, w: 4.2, d: 3.6, h: 3 },
  { id: 'tunnel-hill-l', kind: 'rock', x: 256, z: 201, w: 26, d: 34, h: 15 },
  { id: 'tunnel-hill-r', kind: 'rock', x: 292, z: 201, w: 12, d: 34, h: 11 },
];

/** Shipping container stacks: [x, z, yaw, colorIndex, stackLevels]. */
export const OUTER_CONTAINERS = [
  // port container yard (under / beside the viaduct)
  [207.5, 22, 0, 0, 2], [207.5, 27.5, 0, 1, 1], [207.5, 33, 0, 2, 2], [207.5, 38.5, 0, 3, 1],
  [225.5, 22, 0, 4, 1], [225.5, 27.5, 0, 5, 2], [225.5, 33, 0, 1, 1], [225.5, 38.5, 0, 0, 2],
  [207.5, 70, 0, 2, 1], [207.5, 75.5, 0, 3, 2], [225.5, 70, 0, 5, 1], [225.5, 75.5, 0, 4, 2],
  [207.5, 128, 0, 1, 2], [207.5, 133.5, 0, 0, 1], [225.5, 128, 0, 4, 1], [225.5, 133.5, 0, 2, 2],
  // freight depot south
  [245, 200, 0, 0, 2], [245, 205.5, 0, 3, 1], [266, 200, 0, 2, 1], [266, 205.5, 0, 5, 2],
  [245, 222, 0, 4, 1], [250.5, 222, 0, 1, 2], [266, 222, 0, 0, 1],
  // harbor aprons
  [270.5, -36, Math.PI / 2, 2, 1], [270.5, -30, Math.PI / 2, 5, 2], [270.5, 44, Math.PI / 2, 3, 1],
];

/** Palm / tree spots in the outer districts [x, z, height]. */
export const OUTER_PALMS = [
  [282.6, 68, 6.4], [282.6, 78, 5.8], [282.6, 98, 6.8], [282.6, 108, 6.2], [282.6, 136, 6.6], [282.6, 146, 6.0],
  [282.6, 176, 6.5], [282.6, 224, 6.2], [283, -52, 5.8], [283, -66, 6.2], [283, -18, 5.6], [283, 34, 6.0],
  [190, -66, 5.4], [246, -66, 5.8], [190, 186, 5.6], [246, 186, 5.5], [202, 184, 5.2], [266, -98, 5.4],
];

/** Sunshade / beach umbrella spots [x, z, colorIndex]. */
export const OUTER_UMBRELLAS = [
  [287, 72, 0], [291, 80, 1], [288, 92, 2], [293, 104, 3], [287, 130, 1], [292, 140, 0],
  [288.5, 152, 3], [293, 170, 2], [288, 184, 0], [291.5, 196, 1],
  // 4.2: two umbrellas moved aside to make room for the beach carnival
  [285.6, 214.5, 3], [284.6, 218, 2],
];

const inRect = (x, z, r, pad = 0) => x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;

/** Axis-aligned rectangle collision footprints for all outer structures & props. */
export function getOuterFootprints() {
  const rects = [];
  const circles = [];
  for (const s of OUTER_STRUCTURES) {
    const hw = s.w / 2;
    const hd = s.d / 2;
    if (s.kind === 'lighthouse') { circles.push({ x: s.x, z: s.z, r: 2.3 }); continue; }
    if (s.kind === 'gas') {
      // forecourt kiosk on the back half + pump islands
      rects.push({ x0: s.x - 4.5, x1: s.x + 4.5, z0: s.z + 5.5, z1: s.z + 11.5 });
      circles.push({ x: s.x - 4.2, z: s.z - 2, r: 0.7 }, { x: s.x + 4.2, z: s.z - 2, r: 0.7 });
      continue;
    }
    if (s.kind === 'tanks') {
      for (const [ox, oz] of [[-6.5, -9], [6.5, -9], [0, 6]]) circles.push({ x: s.x + ox, z: s.z + oz, r: 4.6 });
      continue;
    }
    if (s.kind === 'parking') {
      // open-sided decks: solid core (ramp tower) + corner columns + back wall
      rects.push({ x0: s.x + hw - 3.2, x1: s.x + hw, z0: s.z - hd, z1: s.z - hd + 6 });
      for (const cx of [-hw + 0.5, -2.5, 2.5, hw - 0.5]) for (const cz of [-hd + 0.5, hd - 0.5]) circles.push({ x: s.x + cx, z: s.z + cz, r: 0.55 });
      continue;
    }
    if (s.kind === 'rock') {
      rects.push({ x0: s.x - hw, x1: s.x + hw, z0: s.z - hd, z1: s.z + hd });
      continue;
    }
    rects.push({ x0: s.x - hw, x1: s.x + hw, z0: s.z - hd, z1: s.z + hd });
  }
  // Pavilions / canopy posts of the gas station (4 posts) — light blockers
  for (const [cx, cz] of OUTER_CONTAINERS) {
    rects.push({ x0: cx - 1.45, x1: cx + 1.45, z0: cz - 3.3, z1: cz + 3.3 });
  }
  for (const [px, pz] of OUTER_PALMS) circles.push({ x: px, z: pz, r: 0.38 });
  for (const [ux, uz] of OUTER_UMBRELLAS) circles.push({ x: ux, z: uz, r: 0.25 });
  // 4.2 beach carnival (visuals in scene/Carnival.js — keep footprints in sync):
  // carousel platform, four Ferris-wheel legs, ticket booth and the snack / lucky-draw / ring-toss stalls.
  circles.push({ x: 287.0, z: 223.8, r: 3.5 });
  for (const fx of [290.3, 296.1]) for (const fz of [223.0, 231.4]) circles.push({ x: fx, z: fz, r: 0.6 });
  rects.push({ x0: 287.5, x1: 289.7, z0: 231.1, z1: 232.9 });
  rects.push({ x0: 283.9, x1: 286.5, z0: 235.5, z1: 237.7 });
  rects.push({ x0: 287.5, x1: 290.1, z0: 235.5, z1: 237.7 });
  rects.push({ x0: 291.1, x1: 293.7, z0: 235.5, z1: 237.7 }); // 4.5 lucky draw stall
  rects.push({ x0: 294.3, x1: 296.9, z0: 235.5, z1: 237.7 }); // 4.7 ring toss stall
  return { rects, circles };
}

export const TUNNEL = {
  x0: OUTER.tunnel.x0, x1: OUTER.tunnel.x1, z0: OUTER.tunnel.z0, z1: OUTER.tunnel.z1,
};

export function isOuterRoad(x, z, margin = 0.55) {
  const half = OUTER.roadHalf - margin;
  for (const sz of OUTER.roadsH) {
    if (Math.abs(z - sz) > half) continue;
    const x0 = sz === 0 ? 170 : OUTER.roadX0 - half;
    if (x >= x0 && x <= OUTER.roadX1 + 1) return true;
  }
  for (const sx of OUTER.roadsV) {
    if (Math.abs(x - sx) > half) continue;
    const z0 = OUTER.roadsH[0] - half;
    const z1 = sx === 276 ? 230 : OUTER.roadsH[OUTER.roadsH.length - 1] + half;
    if (z >= z0 && z <= z1) return true;
  }
  if (Math.abs(z) <= half && x >= 170 && x <= OUTER.roadX1 + 1) return true;
  return false;
}

export function isOnPier(x, z, pad = 0) {
  return inRect(x, z, OUTER.pier, pad);
}

/** True for sea water (not pier deck). */
export function isOuterWater(x, z) {
  if (x <= OUTER.shoreX) return false;
  if (isOnPier(x, z, 0)) return false;
  return true;
}

/** Is (x,z) inside the outer districts at all (land, shore or shallow water)? */
export function isOuterRegion(x, z) {
  return x >= OUTER.minX && x <= OUTER.maxX && z >= OUTER.minZ && z <= OUTER.maxZ;
}

/** Height of the elevated viaduct deck/ramp at (x,z), or null when off it. */
export function bridgeHeightAt(x, z) {
  const b = OUTER.bridge;
  if (Math.abs(x - b.x) > b.halfW + 0.4) return null;
  if (z >= b.zDeckN && z <= b.zDeckS) return b.deckY;
  if (z >= b.zRampN && z < b.zDeckN) return 0.02 + ((z - b.zRampN) / (b.zDeckN - b.zRampN)) * (b.deckY - 0.02);
  if (z > b.zDeckS && z <= b.zRampS) return b.deckY - ((z - b.zDeckS) / (b.zRampS - b.zDeckS)) * (b.deckY - 0.02);
  return null;
}

/** Ground elevation of the outer districts (without viaduct). */
export function outerGroundAt(x, z) {
  if (isOnPier(x, z, 0.5)) return OUTER.pier.y;
  if (x > OUTER.shoreX) return -0.45; // wading / swimming
  if (inRect(x, z, OUTER.beach)) return 0.12;
  if (inRect(x, z, OUTER.quay, 0)) return 0.16;
  if (inRect(x, z, OUTER.tunnel, 0)) return 0.02;
  if (isOuterRoad(x, z, 0)) return 0.02;
  return 0.03;
}

/**
 * Ground height with the viaduct: returns the deck height when the entity is
 * already at/above the ramp (refY), otherwise the ground below the bridge.
 */
export function outerHeightAt(x, z, refY = null) {
  const base = outerGroundAt(x, z);
  const bh = bridgeHeightAt(x, z);
  if (bh === null) return base;
  if (refY === null || refY === undefined) return base;
  if (bh <= refY + 1.75) return Math.max(base, bh);
  return base;
}

/** True when (x,z,radius) lies inside an outer structural footprint. */
export function outerStructureBlocked(x, z, radius = 0.3) {
  const fp = _fp || (_fp = getOuterFootprints());
  for (let i = 0; i < fp.rects.length; i++) {
    const r = fp.rects[i];
    if (x > r.x0 - radius && x < r.x1 + radius && z > r.z0 - radius && z < r.z1 + radius) return true;
  }
  for (let i = 0; i < fp.circles.length; i++) {
    const c = fp.circles[i];
    const dx = x - c.x;
    const dz = z - c.z;
    const rr = c.r + radius;
    if (dx * dx + dz * dz < rr * rr) return true;
  }
  return false;
}
let _fp = null;

/**
 * Walkability in the outer world (on foot / bike / car share this):
 *  - inside outer bounds, on the pier or the shallow wading strip;
 *  - not inside a structure;
 *  - guard rails keep entities on the viaduct deck and the pier;
 *  - cars (canSwim = false) cannot drive into the sea.
 */
export function isOuterWalkable(x, z, radius = 0.42, refY = 0, canSwim = true) {
  if (x < OUTER.minX - 1.2 || z < OUTER.minZ + 0.4 || z > OUTER.maxZ - 0.4) return false;
  const onPier = isOnPier(x, z, 0);
  if (onPier) {
    const p = OUTER.pier;
    if (x > p.x1 - 1.1 - radius) return false;
    if (Math.abs(z - (p.z0 + p.z1) / 2) > (p.z1 - p.z0) / 2 - 0.7 - radius) return false;
  } else {
    const cw = OUTER.carWaterX;
    if (x > OUTER.swimX - radius) return false;
    if (x > cw && !canSwim) return false;
  }
  const bh = bridgeHeightAt(x, z);
  if (bh !== null && refY > 0.9) {
    const b = OUTER.bridge;
    if (bh > 0.65 && Math.abs(x - b.x) > b.halfW - radius - 0.3) return false;
  }
  if (outerStructureBlocked(x, z, radius)) return false;
  return true;
}

/** Is there a walkable link between the ring promenade and the harbor (east gate)? */
export function isOuterConnector(x, z) {
  return x >= 158 && x <= OUTER.minX + 2 && z >= -8.5 && z <= 8.5;
}

/** A point on the harbor coast road for nav/missions. */
export const HARBOR_POIS = {
  spawnPier: { x: 322, z: 19 },
  lighthouse: { x: 288, z: -92 },
  beach: { x: 289, z: 150 },
  gasStation: { x: 216, z: 138 },
  repair: { x: 256, z: -14 },
  garageDoor: { x: 256, z: -25.5 },
  parking: { x: 256, z: 30 },
  tunnel: { x: 276, z: 201 },
  factory: { x: 256, z: 120 },
  bridgeTop: { x: 216, z: 30 },
};
