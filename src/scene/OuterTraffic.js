import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polarXZ, ENTRY_ANGLES, tangentYaw } from '../game/constants.js';
import { TAU } from '../utils/math.js';
import {
  RING_LANE_IN,
  RING_LANE_OUT,
  RING_LANE_SPEED_IN,
  RING_LANE_SPEED_OUT,
  LOCAL_STREETS,
  STREET_END_R,
} from './outerLayout.js';

const GT = Math.PI / 2;
const START_R = 80.0;

function colored(geometry, colorHex, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  g.deleteAttribute('uv');
  const c = new THREE.Color(colorHex);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])),
    new THREE.Vector3(scale[0], scale[1], scale[2]),
  );
  g.applyMatrix4(m);
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

export const carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.18 });
const geoCache = new Map();

/** Low-poly car baked into a single vertex-coloured mesh (one draw call per vehicle). */
export function getCarGeometry(kind, color) {
  const key = `${kind}-${color}`;
  if (geoCache.has(key)) return geoCache.get(key);
  const parts = [];
  const add = (geo, hex, pos, scale, rot) => parts.push(colored(geo, hex, pos, scale, rot));
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const wheel = (x, z, r = 0.32, w = 0.2) => add(new THREE.CylinderGeometry(r, r, w, 10), 0x23272f, [x, r, z], [1, 1, 1], [0, 0, Math.PI / 2]);

  if (kind === 'van') {
    add(box(1.94, 1.5, 4.3), color, [0, 1.12, -0.35]);
    add(box(1.86, 0.95, 1.25), color, [0, 0.9, 1.62]);
    add(box(1.7, 0.52, 0.08), 0x2a4a6b, [0, 1.38, 2.25], [1, 1, 1], [-0.18, 0, 0]);
    add(box(1.96, 0.14, 4.4), 0xfff3d9, [0, 1.92, -0.35]);
    add(box(1.94, 0.14, 0.34), 0x2b3240, [0, 0.5, 2.2]);
    add(box(1.94, 0.14, 0.34), 0x2b3240, [0, 0.5, -2.42]);
    for (const sx of [-0.62, 0.62]) {
      add(box(0.32, 0.16, 0.06), 0xfff2b8, [sx, 0.82, 2.3]);
      add(box(0.3, 0.18, 0.06), 0xe8402f, [sx, 0.92, -2.5]);
    }
    for (const sx of [-0.88, 0.88]) for (const sz of [-1.45, 1.5]) wheel(sx, sz, 0.35, 0.22);
  } else {
    // Sedan / taxi
    add(box(1.78, 0.52, 3.72), color, [0, 0.64, 0]);
    add(box(1.65, 0.16, 1.0), color, [0, 0.94, 1.28]);
    add(box(1.65, 0.16, 0.82), color, [0, 0.94, -1.4]);
    add(box(1.54, 0.46, 1.92), 0x2a4a6b, [0, 1.1, -0.12]);
    add(box(1.42, 0.11, 1.5), color, [0, 1.37, -0.16]);
    for (const sx of [-0.72, 0.72]) {
      add(box(0.09, 0.46, 0.12), color, [sx, 1.1, 0.76], [1, 1, 1], [-0.38, 0, 0]);
      add(box(0.09, 0.44, 0.12), color, [sx, 1.1, -0.98], [1, 1, 1], [0.35, 0, 0]);
    }
    add(box(1.84, 0.14, 0.16), 0x2b3240, [0, 0.44, 1.82]);
    add(box(1.84, 0.14, 0.16), 0x2b3240, [0, 0.44, -1.82]);
    for (const sx of [-0.56, 0.56]) {
      add(box(0.34, 0.14, 0.06), 0xfff2b8, [sx, 0.75, 1.87]);
      add(box(0.34, 0.13, 0.06), 0xe8402f, [sx, 0.78, -1.87]);
    }
    if (kind === 'taxi') {
      add(box(0.56, 0.16, 0.24), 0xffe88a, [0, 1.5, -0.1]);
    }
    for (const sx of [-0.84, 0.84]) for (const sz of [-1.18, 1.2]) wheel(sx, sz, 0.31, 0.2);
  }
  const merged = mergeGeometries(parts, false);
  merged.computeBoundingSphere();
  geoCache.set(key, merged);
  return merged;
}

function localRadial(a, r, lx, y = 0) {
  const tx = -Math.sin(a);
  const tz = -Math.cos(a);
  return new THREE.Vector3(Math.cos(a) * r + tx * lx, y, -Math.sin(a) * r + tz * lx);
}

/**
 * Purely decorative outer-district traffic: cars cruising Ring Avenue in both
 * directions, plus a few cars on the radial avenues and diagonal local streets.
 * Each car is a single merged mesh, so all 14 vehicles cost just 14 draw calls.
 */
export class OuterTraffic {
  constructor(parent, { quality = 'high' } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'OuterTraffic';
    parent.add(this.group);
    this.cars = [];
    this.reduced = quality === 'low';
    this._build();
  }

  _addCar(kind, color, route) {
    const mesh = new THREE.Mesh(getCarGeometry(kind, color), carMat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = true;
    this.group.add(mesh);
    const car = { mesh, kind, color, route, ...route };
    this.cars.push(car);
    this._place(car, 0);
  }

  _build() {
    // --- Ring Avenue: inner lane flows +angle, outer lane flows -angle ---
    const ringIn = [
      { a: 0.35, kind: 'sedan', color: 0xef5350 },
      { a: 2.45, kind: 'taxi', color: 0xf7c531 },
      { a: 4.55, kind: 'van', color: 0x4f8ff7 },
    ];
    for (const c of ringIn) this._addCar(c.kind, c.color, { type: 'ring', r: RING_LANE_IN, dir: 1, speed: RING_LANE_SPEED_IN, angle: c.a });
    const ringOut = [
      { a: 1.15, kind: 'van', color: 0x4fd1b5 },
      { a: 3.3, kind: 'sedan', color: 0xa78bfa },
      { a: 5.4, kind: 'taxi', color: 0xf7c531 },
    ];
    for (const c of ringOut) this._addCar(c.kind, c.color, { type: 'ring', r: RING_LANE_OUT, dir: -1, speed: RING_LANE_SPEED_OUT, angle: c.a });

    if (this.reduced) return;

    // --- Radial avenues (outside Ring Avenue) ---
    const radialDefs = [
      { entry: 0, dir: 1, kind: 'sedan', color: 0xf5f2ea, r: 92 },
      { entry: 1, dir: -1, kind: 'van', color: 0xff9f43, r: 118 },
      { entry: 2, dir: 1, kind: 'taxi', color: 0xf7c531, r: 108 },
      { entry: 3, dir: -1, kind: 'sedan', color: 0x38bdf8, r: 132 },
    ];
    for (const d of radialDefs) {
      this._addCar(d.kind, d.color, { type: 'radial', a: ENTRY_ANGLES[d.entry], dir: d.dir, lx: d.dir > 0 ? -2.25 : 2.25, r: d.r, speed: d.dir > 0 ? 6.8 : 7.4 });
    }

    // --- Diagonal local streets ---
    const localDefs = [
      { street: 0, dir: -1, kind: 'sedan', color: 0xef5350, r: 112 },
      { street: 1, dir: 1, kind: 'van', color: 0x22c55e, r: 96 },
      { street: 2, dir: -1, kind: 'taxi', color: 0xf7c531, r: 124 },
      { street: 3, dir: 1, kind: 'sedan', color: 0x60a5fa, r: 104 },
    ];
    for (const d of localDefs) {
      this._addCar(d.kind, d.color, {
        type: 'local',
        a: LOCAL_STREETS[d.street],
        dir: d.dir,
        lx: d.dir > 0 ? -1.45 : 1.45,
        r: d.r,
        speed: d.dir > 0 ? 5.6 : 6.2,
      });
    }
  }

  _place(car, dt) {
    const m = car.mesh;
    if (car.type === 'ring') {
      car.angle += car.dir * (car.speed / car.r) * dt;
      if (car.angle > TAU) car.angle -= TAU;
      if (car.angle < 0) car.angle += TAU;
      polarXZ(car.angle, car.r, 0.035, m.position);
      m.rotation.y = tangentYaw(car.angle) + (car.dir > 0 ? 0 : Math.PI);
    } else {
      car.r += car.dir * car.speed * dt;
      if (car.r > STREET_END_R - 2) car.r = START_R + 1;
      if (car.r < START_R) car.r = STREET_END_R - 3;
      m.position.copy(localRadial(car.a, car.r, car.lx, 0.035));
      m.rotation.y = car.a + GT + (car.dir > 0 ? 0 : Math.PI);
    }
  }

  update(dt) {
    for (const car of this.cars) this._place(car, dt);
  }
}
