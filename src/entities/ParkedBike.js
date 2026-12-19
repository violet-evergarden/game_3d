import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeightAt } from '../game/walkArea.js';
import { bikeType, BIKE_ORDER } from '../game/BikeTypes.js';

/**
 * Parked bicycles the pelican can steal ("抢自行车").
 * Each bike is ONE merged vertex-coloured mesh (geometry cached per frame colour).
 */

const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

function tint(geo, colorHex, matrix) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (matrix) g.applyMatrix4(matrix);
  _c.set(colorHex);
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    colors[i * 3] = _c.r;
    colors[i * 3 + 1] = _c.g;
    colors[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function xf(pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  _q.setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
  return new THREE.Matrix4().compose(new THREE.Vector3(pos[0], pos[1], pos[2]), _q, new THREE.Vector3(scale[0], scale[1], scale[2]));
}

function tube(parts, a, b, radius, hex, seg = 7) {
  const va = new THREE.Vector3(a[0], a[1], a[2]);
  const vb = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(radius, radius, len, seg, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(_up, dir.normalize());
  const mid = va.clone().add(vb).multiplyScalar(0.5);
  _m.compose(mid, q, new THREE.Vector3(1, 1, 1));
  parts.push(tint(g, hex, _m.clone()));
}

const FRAME_COLORS = {
  teal: 0x22a39a, coral: 0xef5f4c, yellow: 0xf2b632, blue: 0x4f8ff7, purple: 0x9b7bea, green: 0x4cae62, gold: 0xf7c948, white: 0xf3f7fc,
};

const geoCache = new Map();
export const bikePropMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.18 });

/** Build the parked-bike geometry (world scale: wheel radius 0.52 m, same size as the hero bike). */
export function getParkedBikeGeometry(colorName = 'teal') {
  if (geoCache.has(colorName)) return geoCache.get(colorName);
  const frame = FRAME_COLORS[colorName] || FRAME_COLORS.teal;
  const S = 1.15; // hero bike model → world scale
  const parts = [];
  const WHEEL_R = 0.46 * S;
  const REAR = -0.63 * S;
  const FRONT = 0.63 * S;
  const tire = 0x252a33, cream = 0xf7e8c9, metal = 0xd6dee8, dark = 0x343c4b;

  // Wheels: tire + cream rim + hub (torus stands upright in the YZ plane)
  for (const z of [REAR, FRONT]) {
    const rotY = [0, Math.PI / 2, 0];
    parts.push(tint(new THREE.TorusGeometry(WHEEL_R - 0.07, 0.068, 8, 22), tire, xf([0, WHEEL_R, z], rotY)));
    parts.push(tint(new THREE.TorusGeometry(WHEEL_R - 0.14, 0.024, 6, 20), cream, xf([0, WHEEL_R, z], rotY)));
    parts.push(tint(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 8), metal, xf([0, WHEEL_R, z], [0, 0, Math.PI / 2])));
    // a few spokes for readability
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI;
      parts.push(tint(new THREE.BoxGeometry(0.02, (WHEEL_R - 0.16) * 2, 0.02), metal, xf([0, WHEEL_R, z], [a, 0, 0])));
    }
  }
  // Frame tubes
  const BB = [0, 0.45 * S, -0.08 * S];
  const SEAT_TOP = [0, 0.96 * S, -0.31 * S];
  const HEAD_BOT = [0, 0.84 * S, 0.46 * S];
  const HEAD_TOP = [0, 1.1 * S, 0.38 * S];
  const R = 0.042 * S;
  tube(parts, [0, WHEEL_R, REAR], SEAT_TOP, 0.032 * S, frame); // seat stay
  tube(parts, [0, WHEEL_R, REAR], BB, 0.036 * S, frame); // chain stay
  tube(parts, BB, SEAT_TOP, R, frame); // seat tube
  tube(parts, BB, HEAD_BOT, R, frame); // down tube
  tube(parts, SEAT_TOP, HEAD_TOP, R, frame); // top tube
  tube(parts, [0, WHEEL_R, FRONT], [0, 1.14 * S, 0.42 * S], 0.034 * S, frame); // fork
  tube(parts, HEAD_BOT, [0, 1.14 * S, 0.42 * S], 0.03 * S, frame); // fork crown/steerer
  // Handlebar + grips
  parts.push(tint(new THREE.CylinderGeometry(0.026 * S, 0.026 * S, 0.56 * S, 7), metal, xf([0, 1.2 * S, 0.42 * S], [0, 0, Math.PI / 2])));
  for (const sx of [-0.28, 0.28]) {
    parts.push(tint(new THREE.CylinderGeometry(0.038 * S, 0.038 * S, 0.16 * S, 7), dark, xf([sx * S, 1.2 * S, 0.42 * S], [0, 0, Math.PI / 2])));
  }
  // Saddle + seat post
  tube(parts, SEAT_TOP, [0, 1.04 * S, -0.34 * S], 0.028 * S, dark);
  parts.push(tint(new THREE.SphereGeometry(1, 10, 7), 0x5b3a26, xf([0, 1.07 * S, -0.34 * S], [0, 0, 0], [0.13 * S, 0.045 * S, 0.2 * S])));
  // Front basket (cute wire basket, matches the hero bike)
  parts.push(tint(new THREE.BoxGeometry(0.34 * S, 0.24 * S, 0.26 * S), 0xf3dfb4, xf([0, 1.0 * S, 0.6 * S], [0.05, 0, 0])));
  parts.push(tint(new THREE.BoxGeometry(0.36 * S, 0.045 * S, 0.28 * S), 0xb98a52, xf([0, 1.125 * S, 0.6 * S], [0.05, 0, 0])));
  parts.push(tint(new THREE.BoxGeometry(0.3 * S, 0.03 * S, 0.04 * S), 0xb98a52, xf([0, 0.99 * S, 0.735 * S], [0.05, 0, 0])));
  // Chainring, cranks & pedals
  parts.push(tint(new THREE.CylinderGeometry(0.13 * S, 0.13 * S, 0.04, 12), 0x9aa4b2, xf([0.05 * S, BB[1], BB[2]], [0, 0, Math.PI / 2])));
  tube(parts, [0.08 * S, BB[1], BB[2]], [0.12 * S, BB[1] - 0.18 * S, BB[2] + 0.12 * S], 0.022 * S, dark);
  parts.push(tint(new THREE.BoxGeometry(0.12 * S, 0.03 * S, 0.08 * S), dark, xf([0.17 * S, BB[1] - 0.18 * S, BB[2] + 0.12 * S])));
  // Rear rack + fender hint
  parts.push(tint(new THREE.BoxGeometry(0.22 * S, 0.03 * S, 0.42 * S), dark, xf([0, 0.86 * S, -0.62 * S])));
  // Kickstand
  tube(parts, [0.06 * S, BB[1], BB[2] - 0.06 * S], [0.2 * S, 0.02, -0.12 * S], 0.022 * S, dark);

  const merged = mergeGeometries(parts, false);
  merged.computeBoundingSphere();
  geoCache.set(colorName, merged);
  return merged;
}

/** Initial parking spots around the city (kept clear of trees, lamps, bins & buildings). */
export const BIKE_SPOTS = [
  // Outside the bike shop (单车行) — right next to the on-foot spawn
  { x: -15.4, z: -6.35, yaw: Math.PI / 2, color: 'teal' },
  { x: -13.7, z: -6.35, yaw: Math.PI / 2, color: 'coral' },
  { x: -12.0, z: -6.35, yaw: Math.PI / 2, color: 'yellow' },
  { x: -24.5, z: -6.35, yaw: -Math.PI / 2, color: 'blue' },
  // Central park south sidewalk
  { x: 16.2, z: 27.65, yaw: -Math.PI / 2, color: 'teal' },
  { x: 18.0, z: 27.65, yaw: -Math.PI / 2, color: 'purple' },
  // Car park east sidewalk (avenue)
  { x: -6.3, z: 15.2, yaw: 0, color: 'yellow' },
  { x: -6.3, z: 17.0, yaw: 0, color: 'green' },
  // Ice-cream / pizza row
  { x: 14.0, z: -6.35, yaw: Math.PI / 2, color: 'coral' },
  { x: 15.5, z: -6.35, yaw: Math.PI / 2, color: 'teal' },
  // Café / bakery row (north-west)
  { x: -47.6, z: -40.3, yaw: Math.PI / 2, color: 'blue' },
  { x: -45.9, z: -40.3, yaw: Math.PI / 2, color: 'yellow' },
  // Tea house row (south-west)
  { x: -44.6, z: 40.3, yaw: -Math.PI / 2, color: 'purple' },
  { x: -42.9, z: 40.3, yaw: -Math.PI / 2, color: 'green' },
  // Cinema row (south-east)
  { x: 49.0, z: 40.3, yaw: -Math.PI / 2, color: 'coral' },
  { x: 50.7, z: 40.3, yaw: -Math.PI / 2, color: 'teal' },
  // Apartment row (north-east)
  { x: 41.4, z: -40.3, yaw: Math.PI / 2, color: 'green' },
  { x: 43.1, z: -40.3, yaw: Math.PI / 2, color: 'blue' },
  // New outer district: street court row (west) & arcade row (north-west)
  { x: -90.6, z: 6.35, yaw: Math.PI / 2, color: 'coral' },
  { x: -88.9, z: 6.35, yaw: Math.PI / 2, color: 'teal' },
  { x: -86.8, z: -74.35, yaw: Math.PI / 2, color: 'purple' },
  { x: -85.1, z: -74.35, yaw: Math.PI / 2, color: 'yellow' },
];

// 4.0: street parking spots are stocked with all nine regular bike types
// (the golden bike is a hidden collectible, not sold or parked on the street).
const STREET_TYPES = BIKE_ORDER.filter((id) => id !== 'golden');

export class ParkedBikes {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'ParkedBikes';
    scene.add(this.group);
    this._nextTempId = 1000;
    this.list = BIKE_SPOTS.map((s, i) => {
      const type = s.type || STREET_TYPES[i % STREET_TYPES.length];
      const color = bikeType(type).colorName || s.color;
      const mesh = new THREE.Mesh(getParkedBikeGeometry(color), bikePropMat);
      mesh.name = `ParkedBike-${i}`;
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      this.group.add(mesh);
      const bike = { id: i, x: s.x, z: s.z, yaw: s.yaw, color, type, taken: false, mesh, home: s };
      this._place(bike);
      return bike;
    });
  }

  /** Spawn a temporary bike (owned bike summon / race loaner). Returns the bike entry. */
  addTemp(type, x, z, yaw = 0) {
    const t = bikeType(type);
    const color = t.colorName || 'teal';
    const mesh = new THREE.Mesh(getParkedBikeGeometry(color), bikePropMat);
    mesh.name = `TempBike-${t.id}`;
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    this.group.add(mesh);
    const bike = { id: this._nextTempId++, x, z, yaw, color, type: t.id, taken: false, mesh, home: null, temp: true };
    this._place(bike);
    this.list.push(bike);
    return bike;
  }

  /** Remove a temporary bike from the world & list (race cleanup). */
  removeTemp(bike) {
    if (!bike || !bike.temp) return false;
    const i = this.list.indexOf(bike);
    if (i >= 0) this.list.splice(i, 1);
    if (bike.mesh.parent) bike.mesh.parent.remove(bike.mesh);
    return true;
  }

  _place(bike) {
    bike.mesh.position.set(bike.x, groundHeightAt(bike.x, bike.z), bike.z);
    bike.mesh.rotation.y = bike.yaw;
  }

  reset() {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      if (b.temp) {
        if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
        this.list.splice(i, 1);
        continue;
      }
      b.x = b.home.x; b.z = b.home.z; b.yaw = b.home.yaw;
      b.taken = false;
      b.mesh.visible = true;
      this._place(b);
    }
  }

  /** Nearest untaken bike within maxDist of (x, z), or null. */
  nearest(x, z, maxDist = 2.6) {
    let best = null;
    let bd = maxDist * maxDist;
    for (const b of this.list) {
      if (b.taken) continue;
      const dx = b.x - x;
      const dz = b.z - z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  take(bike) {
    bike.taken = true;
    bike.mesh.visible = false;
  }

  /** Leave a bike parked at (x, z, yaw) so it can be stolen again. */
  drop(bike, x, z, yaw) {
    bike.x = x; bike.z = z; bike.yaw = yaw;
    bike.taken = false;
    bike.mesh.visible = true;
    this._place(bike);
  }
}
