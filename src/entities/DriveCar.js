import * as THREE from 'three';
import { getCarPrototype } from './TrafficCar.js';
import { groundHeightAt } from '../game/walkArea.js';

/** Handling & durability per vehicle type (for the player-driven cars). */
export const VEHICLE_STATS = {
  sedan: { max: 13.8, reverse: 5.0, accel: 5.2, turn: 2.0, hp: 100 },
  taxi: { max: 13.8, reverse: 5.0, accel: 5.2, turn: 2.0, hp: 100 },
  sport: { max: 17.4, reverse: 5.4, accel: 6.6, turn: 2.1, hp: 85 },
  delivery: { max: 12.4, reverse: 4.6, accel: 4.8, turn: 1.75, hp: 125 },
  bus: { max: 11.2, reverse: 4.0, accel: 4.0, turn: 1.45, hp: 180 },
  police: { max: 15.4, reverse: 5.2, accel: 5.8, turn: 2.05, hp: 120 },
};

export const CAR_LABELS = { sedan: '轿车', taxi: '出租车', sport: '跑车', delivery: '快递车', bus: '公交车', police: '警车' };

/** Build a fresh drivable car body from the shared prototypes. */
export function makeCarMesh(type, variant = 0) {
  const proto = getCarPrototype(type, variant);
  const group = proto.group.clone(true);
  group.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = false;
    }
  });
  return { group, proto };
}

function cloneShape(proto) {
  return {
    halfWidth: proto.halfWidth,
    halfLength: proto.halfLength,
    height: proto.height,
    wheelRadius: proto.wheelRadius,
    wheels: proto.wheels.map((w) => [w[0], w[1]]),
  };
}

/** A parked (but drivable / stealable) car standing on a curb or forecourt. */
export class ParkedCars {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'ParkedCarsDrivable';
    scene.add(this.group);
    this.list = [];
    this._nextId = 1;
    const O = 4.18; // curb parking offset from the street centreline
    const spots = [
      // Central park south curb (street z = 34): right next to the on-foot spawn
      { type: 'taxi', variant: 0, x: 24.8, z: 34 - O, yaw: -Math.PI / 2 },
      { type: 'sedan', variant: 1, x: 10.2, z: 34 - O, yaw: -Math.PI / 2 },
      // Central park north curb (street z = 0)
      { type: 'sport', variant: 0, x: 13.2, z: O, yaw: Math.PI / 2 },
      { type: 'delivery', variant: 0, x: -10.5, z: O, yaw: Math.PI / 2 },
      // West district / street court
      { type: 'sport', variant: 1, x: -85.0, z: O, yaw: Math.PI / 2 },
      { type: 'sedan', variant: 4, x: -85.0, z: -34 + O, yaw: Math.PI / 2 },
      // East district
      { type: 'sedan', variant: 0, x: -24.0, z: -34 + O, yaw: Math.PI / 2 },
      { type: 'sedan', variant: 2, x: 51.0, z: -34 + O, yaw: Math.PI / 2 },
      // Outside the police station (police cruiser — stealing it is extra naughty)
      { type: 'police', variant: 0, x: 85.0, z: -O, yaw: -Math.PI / 2 },
      // South-east side street
      { type: 'delivery', variant: 1, x: 68 + O, z: 51.0, yaw: Math.PI },
    ];
    for (const s of spots) this.add(s.type, s.variant, s.x, s.z, s.yaw, { home: { ...s } });
  }

  add(type, variant, x, z, yaw, extra = {}) {
    const { group, proto } = makeCarMesh(type, variant);
    const shape = cloneShape(proto);
    const car = {
      id: this._nextId++,
      type, variant, x, z, yaw,
      y: groundHeightAt(x, z),
      spin: 0,
      taken: false,
      hp: VEHICLE_STATS[type]?.hp ?? 100,
      maxHp: VEHICLE_STATS[type]?.hp ?? 100,
      ...shape,
      group,
      mesh: group,
      home: extra.home || null,
      owned: false,
      ...extra,
    };
    group.position.set(x, car.y, z);
    group.rotation.set(0, yaw, 0);
    this.group.add(group);
    this.list.push(car);
    return car;
  }

  /** Park a (possibly damaged) driven car back on the street. */
  park(vehicle) {
    let car = this.list.find((c) => c.taken && c.id === vehicle.parkedId);
    if (!car) {
      car = { id: this._nextId++, home: null, taken: true };
      this.list.push(car);
    }
    if (vehicle.group.parent !== this.group) this.group.add(vehicle.group);
    car.group = vehicle.group;
    car.mesh = vehicle.group;
    car.type = vehicle.type;
    car.variant = vehicle.variant;
    car.wheels = vehicle.wheels;
    car.halfWidth = vehicle.halfWidth;
    car.halfLength = vehicle.halfLength;
    car.height = vehicle.height;
    car.wheelRadius = vehicle.wheelRadius;
    car.x = vehicle.x;
    car.z = vehicle.z;
    car.yaw = vehicle.yaw;
    car.y = groundHeightAt(vehicle.x, vehicle.z);
    car.hp = Math.max(10, vehicle.hp);
    car.maxHp = vehicle.maxHp;
    car.taken = false;
    car.spin = 0;
    car.mesh.visible = true;
    car.mesh.position.set(car.x, car.y + 0.03, car.z);
    car.mesh.rotation.set(0, car.yaw, 0);
    vehicle.parkedId = car.id;
    return car;
  }

  /** Distance from a point to each parked car's oriented footprint (for interaction prompts). */
  nearest(x, z, maxDist = 2.2) {
    let best = null;
    let bd = maxDist;
    for (const c of this.list) {
      if (c.taken) continue;
      const dx = x - c.x;
      const dz = z - c.z;
      const cs = Math.cos(c.yaw);
      const sn = Math.sin(c.yaw);
      const lx = dx * cs - dz * sn;
      const lz = dx * sn + dz * cs;
      const ex = Math.max(Math.abs(lx) - c.halfWidth, 0);
      const ez = Math.max(Math.abs(lz) - c.halfLength, 0);
      const d = Math.hypot(ex, ez);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  /** Circle (cx,cz,r) vs any parked car; returns the car or null. Ignores `skipId`. */
  hitTest(cx, cz, r, skipId = -1) {
    for (const c of this.list) {
      if (c.taken || c.id === skipId) continue;
      if (c.x < cx - r - 3.2 || c.x > cx + r + 3.2 || c.z < cz - r - 3.2 || c.z > cz + r + 3.2) continue;
      const dx = cx - c.x;
      const dz = cz - c.z;
      const cs = Math.cos(c.yaw);
      const sn = Math.sin(c.yaw);
      const lx = dx * cs - dz * sn;
      const lz = dx * sn + dz * cs;
      const ex = lx - Math.max(-c.halfWidth, Math.min(c.halfWidth, lx));
      const ez = lz - Math.max(-c.halfLength, Math.min(c.halfLength, lz));
      if (ex * ex + ez * ez < r * r) return c;
    }
    return null;
  }

  /** Mark a parked car as taken (driven away) and hide its prop mesh. */
  take(car) {
    car.taken = true;
    car.mesh.visible = false;
    return car;
  }

  reset() {
    // Remove ad-hoc cars parked from stolen traffic cars; restore the original home cars
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      if (!c.home) {
        if (c.mesh && c.mesh.parent) c.mesh.parent.remove(c.mesh);
        this.list.splice(i, 1);
        continue;
      }
      c.x = c.home.x; c.z = c.home.z; c.yaw = c.home.yaw;
      c.mesh.visible = true;
      c.taken = false;
      c.owned = false;
      c.hp = c.maxHp;
      c.maxHp = VEHICLE_STATS[c.type]?.hp ?? 100;
      c.y = groundHeightAt(c.x, c.z);
      c.mesh.position.set(c.x, c.y + 0.03, c.z);
      c.mesh.rotation.set(0, c.yaw, 0);
    }
  }
}

/**
 * The car currently driven by the player. Wraps a prototype mesh + the same
 * wheel/shadow hooks SpawnSystem uses for traffic cars.
 */
export class DriveCar {
  constructor(type, variant, x, z, yaw, opts = {}) {
    const { group, proto } = opts.group ? { group: opts.group, proto: opts.proto || getCarPrototype(type, variant) } : makeCarMesh(type, variant);
    const shape = cloneShape(proto);
    this.type = type;
    this.variant = variant;
    this.parkedId = opts.parkedId ?? -1;
    Object.assign(this, shape);
    this.group = group;
    this.group.position.set(x, 0.03, z);
    this.group.rotation.set(0, yaw, 0);
    this.group.visible = true;
    this.group.traverse((c) => { if (c.isMesh) c.castShadow = true; c.receiveShadow = false; });
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.y = groundHeightAt(x, z);
    this.speed = 0;
    this.steerVis = 0;
    this.spin = 0;
    this.hp = opts.hp ?? VEHICLE_STATS[type]?.hp ?? 100;
    this.maxHp = VEHICLE_STATS[type]?.hp ?? 100;
    this.accelVis = 0;
    this.crashCooldown = 0;
    this.warnedLow = false;
    this.smokeAcc = 0;
    this.active = true;
  }
}
