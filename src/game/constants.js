import * as THREE from 'three';

/** Number of concentric driving lanes. */
export const NUM_LANES = 3;
/** Width of a single lane in metres. */
export const LANE_WIDTH = 3.8;
/** Inner and outer asphalt edges of the roundabout ring. */
export const ROAD_INNER = 12.2;
export const ROAD_OUTER = ROAD_INNER + NUM_LANES * LANE_WIDTH; // 23.6
/** Radius of each lane centre, from innermost to outermost. */
export const LANE_RADII = Array.from(
  { length: NUM_LANES },
  (_, i) => ROAD_INNER + LANE_WIDTH * (i + 0.5),
);
export const DEFAULT_LANE = 1;
export const ISLAND_RADIUS = 12.2;
export const OUTER_SIDEWALK_INNER = ROAD_OUTER + 0.5;
export const OUTER_SIDEWALK_OUTER = ROAD_OUTER + 4.2;
/** Roads join the roundabout at these polar angles (0 = east, PI/2 = north …). */
export const ENTRY_ANGLES = [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2];
export const ENTRY_NAMES = ['东', '北', '西', '南'];
export const APPROACH_HALF_WIDTH = 4.4;

/** Speed tuning (metres / second). */
export const PLAYER_BASE_SPEED = 7.4;
export const PLAYER_MIN_SPEED = 0;
export const PLAYER_MAX_SPEED = 12.8;
export const PLAYER_ACCEL = 4.8;
export const PLAYER_BRAKE = 8.5;
export const BOOST_SPEED = 17.5;
export const BOOST_DURATION = 2.8;
export const BOOST_COOLDOWN = 7.0;
/** GTA-style health model (4.6): 100 HP base, +20 max HP per Vitality skill level. */
export const PLAYER_MAX_HP = 100;
export const VITALITY_HP_PER_LEVEL = 20;
/** Shield power-up: a 40-point pool that absorbs damage first and expires after 10 s. */
export const SHIELD_MAX = 40;
export const SHIELD_DURATION = 10;
/**
 * Numeric HP damage table per hit source (tuned within 8–60 HP).
 * carHit: low-speed car / bike collision; carHeavy: bus or delivery van;
 * carVehicle: player in a vehicle bumps traffic; explosion: vehicle blast;
 * thug: brawler punch; police: police cruiser contact; hazard: roadwork cart.
 */
export const DAMAGE = {
  carHit: 18,
  carHeavy: 28,
  carVehicle: 12,
  explosion: 45,
  thug: 12,
  police: 15,
  hazard: 20,
};
export const INVULNERABLE_TIME = 1.8;
export const LANE_CHANGE_TIME = 0.34; // seconds for a full lane jump
export const PELICAN_SCALE = 1.15;

/** Jump tuning (metres / seconds). Apex ≈ 3.07 m, airtime ≈ 1.3 s; clears cars & roadwork carts, not buses/vans. */
export const JUMP_VELOCITY = 9.4;
export const JUMP_GRAVITY = 14.4;
export const JUMP_AIR_SPEED = 12.4; // forward surge while airborne makes hopping over cars feel snappy

export const FISH_TYPES = {
  small: { score: 10, label: '小鱼', color: '#38bdf8' },
  golden: { score: 30, label: '金鱼', color: '#fbbf24' },
  special: { score: 100, label: '鱼王', color: '#f472b6' },
};

export const POWERUP_TYPES = {
  boost: { label: '冲刺', color: '#fb923c', duration: 0.1 },
  shield: { label: '护盾', color: '#38bdf8', duration: 10 },
  magnet: { label: '磁铁', color: '#f43f5e', duration: 8 },
  banana: { label: '香蕉皮', color: '#facc15', duration: 0.1 },
};

/** Convert polar roundabout coordinates (unwrapped angle, radius) to world space. */
export function polarXZ(angle, radius, y = 0, out = new THREE.Vector3()) {
  return out.set(Math.cos(angle) * radius, y, -Math.sin(angle) * radius);
}

/** Inverse of polarXZ (angle wrapped to (-PI, PI]). */
export function angleOfXZ(x, z) {
  return Math.atan2(-z, x);
}

/** Unit tangent in the direction of travel (increasing angle) at a polar angle. */
export function tangentAt(angle, out = new THREE.Vector3()) {
  return out.set(-Math.sin(angle), 0, -Math.cos(angle));
}

/** Unit radial vector pointing away from the roundabout centre. */
export function outwardAt(angle, out = new THREE.Vector3()) {
  return out.set(Math.cos(angle), 0, -Math.sin(angle));
}

/** Yaw (rotation.y) so that an object's local +Z axis points along the travel tangent. */
export function tangentYaw(angle) {
  return angle + Math.PI;
}

export const COLORS = {
  skyTop: 0x3ea5ee,
  skyHorizon: 0xcdefff,
  fog: 0xcdeaf8,
  asphalt: 0x4b5568,
  asphaltDark: 0x3f4859,
  sidewalk: 0xf0e3cd,
  curb: 0xfbf4e8,
  grass: 0x74c04b,
  grassDark: 0x57a33d,
  treeGreen: 0x3f9d47,
  treeLight: 0x6cc657,
  treeDeep: 0x2f7d44,
  water: 0x49b8e8,
  coral: 0xff6b57,
  sunny: 0xffc93c,
  teal: 0x18a7a0,
  cream: 0xfff3da,
  charcoal: 0x2c3442,
};
