/** Shared layout constants for the outer city district (Ring Avenue + local streets). */
export const RING_IN = 65.2;
export const RING_OUT = 73.2;
export const RING_MID = (RING_IN + RING_OUT) / 2; // 69.2
export const RING_LANE_IN = 67.2; // inner lane: traffic flows counter-clockwise (+angle)
export const RING_LANE_OUT = 71.2; // outer lane: traffic flows clockwise (-angle)
export const OUTER_WALK_INNER = 73.2;
export const OUTER_WALK_OUTER = 76.0;
export const LOCAL_HALF = 2.9; // half width of the diagonal local streets
export const LOCAL_STREETS = [Math.PI / 4, (Math.PI * 3) / 4, (Math.PI * 5) / 4, (Math.PI * 7) / 4];
export const STREET_END_R = 151;
export const OUTER_FACE_R = 76.0; // front face radius of the outer-row buildings
export const TOWER_FACE_R = 96.0; // front face radius of the skyline towers
export const RING_LANE_SPEED_IN = 5.1;
export const RING_LANE_SPEED_OUT = 5.5;
