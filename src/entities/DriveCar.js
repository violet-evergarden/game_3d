import * as THREE from 'three';
import { getCarPrototype } from './TrafficCar.js';
import { groundHeightAt } from '../game/walkArea.js';
import { clamp, damp } from '../utils/math.js';
import { makeGlowTexture } from '../scene/textures.js';

// ---- 4.0: shared drive-rig resources (one geometry / texture per shape, not per car) ----
const _rigBoxCache = new Map();
const _rigHaloTex = { tex: null };
function rigBox(w, h, d) {
  const key = `${w.toFixed(3)}x${h.toFixed(3)}x${d.toFixed(3)}`;
  let geo = _rigBoxCache.get(key);
  if (!geo) { geo = new THREE.BoxGeometry(w, h, d); _rigBoxCache.set(key, geo); }
  return geo;
}
function rigShared(key, make) {
  let v = _rigBoxCache.get('s:' + key);
  if (!v) { v = make(); _rigBoxCache.set('s:' + key, v); }
  return v;
}
function rigHaloTexture() {
  if (!_rigHaloTex.tex) _rigHaloTex.tex = makeGlowTexture(128, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)');
  return _rigHaloTex.tex;
}

/**
 * Handling, durability & economy stats for every drivable vehicle type.
 * max / reverse in m/s, accel / turn as responsiveness, mass scales collision
 * feel & push, grip > 1 sticks to the road, < 1 slides (drifting).
 */
export const VEHICLE_STATS = {
  sedan: { max: 13.8, reverse: 5.0, accel: 5.2, turn: 2.0, hp: 100, mass: 1.0, grip: 1.05, fuel: 45, engine: 'car' },
  taxi: { max: 13.8, reverse: 5.0, accel: 5.2, turn: 2.0, hp: 100, mass: 1.0, grip: 1.05, fuel: 45, engine: 'car' },
  sport: { max: 17.6, reverse: 5.4, accel: 6.7, turn: 2.15, hp: 85, mass: 0.85, grip: 0.8, fuel: 50, engine: 'sport' },
  suv: { max: 14.2, reverse: 5.0, accel: 4.9, turn: 1.8, hp: 135, mass: 1.4, grip: 1.22, fuel: 60, engine: 'truck' },
  moto: { max: 19.2, reverse: 3.6, accel: 8.6, turn: 2.75, hp: 55, mass: 0.45, grip: 0.9, fuel: 22, engine: 'moto' },
  delivery: { max: 12.4, reverse: 4.6, accel: 4.8, turn: 1.75, hp: 125, mass: 1.25, grip: 1.0, fuel: 50, engine: 'van' },
  truck: { max: 11.0, reverse: 4.0, accel: 3.8, turn: 1.45, hp: 185, mass: 2.1, grip: 1.05, fuel: 80, engine: 'truck' },
  bus: { max: 11.2, reverse: 4.0, accel: 4.0, turn: 1.45, hp: 180, mass: 2.1, grip: 1.05, fuel: 85, engine: 'bus' },
  police: { max: 15.4, reverse: 5.2, accel: 5.8, turn: 2.05, hp: 120, mass: 1.1, grip: 1.08, fuel: 55, engine: 'car' },
  ambulance: { max: 13.4, reverse: 4.7, accel: 4.9, turn: 1.72, hp: 150, mass: 1.6, grip: 1.02, fuel: 65, engine: 'van' },
  firetruck: { max: 11.8, reverse: 4.2, accel: 4.2, turn: 1.35, hp: 220, mass: 2.8, grip: 1.05, fuel: 90, engine: 'bus' },
  // 4.0 special collectible vehicles (not sold in the shop — found in the city)
  gold_sport: { max: 19.2, reverse: 5.4, accel: 7.2, turn: 2.2, hp: 95, mass: 0.85, grip: 0.86, fuel: 55, engine: 'sport' },
  classic_sedan: { max: 14.6, reverse: 5.0, accel: 5.4, turn: 2.0, hp: 110, mass: 1.05, grip: 1.08, fuel: 50, engine: 'car' },
  tow: { max: 11.4, reverse: 4.0, accel: 4.1, turn: 1.5, hp: 170, mass: 2.0, grip: 1.05, fuel: 75, engine: 'truck' },
};

export const CAR_LABELS = {
  sedan: '轿车', taxi: '出租车', sport: '跑车', suv: '越野车', moto: '摩托车', delivery: '快递车',
  truck: '货车', bus: '公交车', police: '警车', ambulance: '救护车', firetruck: '消防车',
  gold_sport: '黄金跑车', classic_sedan: '经典老爷车', tow: '拖车',
};

/** Showroom prices (coins) for the garage / car shop. */
export const CAR_PRICES = {
  sedan: 600, taxi: 750, sport: 1800, suv: 1100, moto: 850, delivery: 1000,
  truck: 1500, bus: 1600, ambulance: 1900, firetruck: 2600, police: 3200,
};
export const CAR_SHOP_ORDER = ['moto', 'sedan', 'taxi', 'suv', 'delivery', 'sport', 'truck', 'ambulance', 'bus', 'firetruck', 'police'];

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
      { type: 'moto', variant: 0, x: 30.0, z: O, yaw: Math.PI / 2 },
      { type: 'delivery', variant: 0, x: -10.5, z: O, yaw: Math.PI / 2 },
      // West district / street court
      { type: 'sport', variant: 1, x: -85.0, z: O, yaw: Math.PI / 2 },
      { type: 'sedan', variant: 4, x: -85.0, z: -34 + O, yaw: Math.PI / 2 },
      { type: 'suv', variant: 0, x: -51.0, z: 34 - O, yaw: -Math.PI / 2 },
      { type: 'truck', variant: 1, x: -51.0, z: -34 + O, yaw: Math.PI / 2 },
      // East district
      { type: 'sedan', variant: 0, x: -24.0, z: -34 + O, yaw: Math.PI / 2 },
      { type: 'sedan', variant: 2, x: 51.0, z: -34 + O, yaw: Math.PI / 2 },
      { type: 'ambulance', variant: 0, x: 51.0, z: 34 - O, yaw: -Math.PI / 2 },
      // Outside the police station (police cruiser — stealing it is extra naughty)
      { type: 'police', variant: 0, x: 85.0, z: -O, yaw: -Math.PI / 2 },
      // South-east side street
      { type: 'delivery', variant: 1, x: 68 + O, z: 51.0, yaw: Math.PI },
      // Outer harbor district: fire engine parked by the z=60 road
      { type: 'firetruck', variant: 0, x: 256.0, z: 55.82, yaw: -Math.PI / 2 },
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
      fuel: undefined,
      temp: false,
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
      car = { id: this._nextId++, home: null, taken: true, temp: true };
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
    car.fuel = vehicle.fuel;
    car.spin = 0;
    car.taken = false;
    // wipe active-light materials back to an idle look
    vehicle.setParked?.();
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
      if (c.x < x - maxDist - 4 || c.x > x + maxDist + 4 || c.z < z - maxDist - 4 || c.z > z + maxDist + 4) continue;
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
      if (c.x < cx - r - 5 || c.x > cx + r + 5 || c.z < cz - r - 5 || c.z > cz + r + 5) continue;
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

  /** 4.0: remove a temporary (loaner / race) car entry from the world. */
  removeById(id) {
    const i = this.list.findIndex((c) => c.id === id);
    if (i < 0) return false;
    const c = this.list[i];
    if (c.mesh && c.mesh.parent) c.mesh.parent.remove(c.mesh);
    this.list.splice(i, 1);
    return true;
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
      c.maxHp = VEHICLE_STATS[c.type]?.hp ?? 100;
      c.hp = c.maxHp;
      c.fuel = undefined;
      c.y = groundHeightAt(c.x, c.z);
      c.mesh.position.set(c.x, c.y + 0.03, c.z);
      c.mesh.rotation.set(0, c.yaw, 0);
    }
  }
}

/**
 * The car currently driven by the player. Wraps a prototype mesh + the same
 * wheel/shadow hooks SpawnSystem uses, plus working tail/brake/turn lights, a
 * headlight, steering wheel, suspension tilt, drift state and fuel.
 */
export class DriveCar {
  constructor(type, variant, x, z, yaw, opts = {}) {
    const { group, proto } = opts.group ? { group: opts.group, proto: opts.proto || getCarPrototype(type, variant) } : makeCarMesh(type, variant);
    const shape = cloneShape(proto);
    this.type = type;
    this.variant = variant;
    this.parkedId = opts.parkedId ?? -1;
    Object.assign(this, shape);
    const st = (this.stats = VEHICLE_STATS[type] || VEHICLE_STATS.sedan);
    this.mass = st.mass;
    this.grip = st.grip;
    this.engineType = st.engine;
    this.upgrades = opts.upgrades || null;
    this.group = group;
    this.group.rotation.order = 'YXZ';
    this.group.position.set(x, 0.03, z);
    this.group.rotation.set(0, yaw, 0);
    this.group.visible = true;
    this.group.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = false; } });
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.y = groundHeightAt(x, z);
    this.speed = 0;
    this.steerVis = 0;
    this.spin = 0;
    this.hp = opts.hp ?? st.hp;
    this.maxHp = opts.maxHp ?? st.hp;
    this.fuel = opts.fuel ?? st.fuel;
    this.maxFuel = st.fuel;
    this.accelVis = 0;
    this.crashCooldown = 0;
    this.warnedLow = false;
    this.lowFuelWarned = false;
    this.smokeAcc = 0;
    this.fireAcc = 0;
    this.active = true;
    // dynamics
    this.velYaw = yaw;
    this.slip = 0;
    this.drifting = false;
    this.driftScore = 0;
    this.driftTime = 0;
    this.roll = 0;
    this.pitch = 0;
    this.shakeT = 0;
    // 4.4: seconds of punctured-tyre penalty remaining (set to TIRE_FLAT_TIME by
    // SpikeStrips on a hit; ticks down + wobbles visually in updateLights; read by
    // Game._updateCarControl for the handling penalty). New / re-entered cars start at 0.
    this.tireFlatT = 0;
    this.braking = false;
    this.reversing = false;
    this.throttle = 0;
    this.steerSpeed = 0;
    this._night = 0;
    this._blink = 0;
    this._buildRig(type);
  }

  /** Working lights, headlight beam, steering wheel and turn signals. */
  _buildRig(type) {
    const g = this.group;
    const hw = this.halfWidth;
    const hl = this.halfLength;
    const isMoto = type === 'moto';
    const rig = new THREE.Group();
    rig.name = 'DriveRig';
    const box = (w, h, d, mat, x, y, z) => {
      const m = new THREE.Mesh(rigBox(w, h, d), mat);
      m.position.set(x, y, z);
      rig.add(m);
      return m;
    };
    // own materials so every car lights up independently
    this.brakeMat = new THREE.MeshBasicMaterial({ color: 0x9c1a12, toneMapped: false });
    this.indLMat = new THREE.MeshBasicMaterial({ color: 0x3a2408, toneMapped: false });
    this.indRMat = new THREE.MeshBasicMaterial({ color: 0x3a2408, toneMapped: false });
    this.revMat = new THREE.MeshBasicMaterial({ color: 0x33383f, toneMapped: false });
    this.headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.2, 1.7), toneMapped: false });
    const tailY = isMoto ? 0.98 : Math.min(0.95, this.height * 0.52);
    if (isMoto) {
      box(0.16, 0.08, 0.05, this.brakeMat, 0, tailY, -hl - 0.02);
      box(0.11, 0.1, 0.05, this.headMat, 0, 1.08, hl + 0.02);
      box(0.06, 0.06, 0.05, this.indLMat, 0.16, 0.96, -hl + 0.04);
      box(0.06, 0.06, 0.05, this.indRMat, -0.16, 0.96, -hl + 0.04);
    } else {
      const sx = hw * 0.6;
      box(0.34, 0.13, 0.05, this.brakeMat, sx, tailY, -hl - 0.02);
      box(0.34, 0.13, 0.05, this.brakeMat, -sx, tailY, -hl - 0.02);
      box(0.1, 0.11, 0.05, this.indLMat, hw * 0.86, tailY + 0.02, -hl - 0.005);
      box(0.1, 0.11, 0.05, this.indRMat, -hw * 0.86, tailY + 0.02, -hl - 0.005);
      box(0.2, 0.09, 0.05, this.revMat, hw * 0.34, tailY - 0.13, -hl - 0.02);
      box(0.2, 0.09, 0.05, this.revMat, -hw * 0.34, tailY - 0.13, -hl - 0.02);
      box(0.3, 0.15, 0.05, this.headMat, sx, 0.8, hl + 0.015);
      box(0.3, 0.15, 0.05, this.headMat, -sx, 0.8, hl + 0.015);
    }
    rig.traverse((c) => { if (c.isMesh) c.castShadow = false; });
    g.add(rig);

    // 4.0: the headlight beam is a single shared SpotLight owned by Lighting
    // (Game moves it with the car) — keeping one permanent spot light avoids the
    // shader-recompile hitch that adding/removing a light per car used to cause.
    this.headSpot = null;

    // 4.0: additive lamp halos — glowing headlights & tail lights at night / in storms
    const haloTex = rigHaloTexture();
    this.haloHeadMat = new THREE.MeshBasicMaterial({ map: haloTex, color: 0xfff0c2, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    this.haloTailMat = new THREE.MeshBasicMaterial({ map: haloTex, color: 0xff3a28, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    this.halos = [];
    const haloPlane = rigShared('haloPlane', () => new THREE.PlaneGeometry(1, 1));
    const addHalo = (mat, x, y, z, w, h, flip) => {
      const m = new THREE.Mesh(haloPlane, mat);
      m.scale.set(w, h, 1);
      m.position.set(x, y, z);
      if (flip) m.rotation.y = Math.PI;
      m.renderOrder = 6;
      m.visible = false;
      m.castShadow = false;
      g.add(m);
      this.halos.push(m);
      return m;
    };
    if (isMoto) {
      addHalo(this.haloHeadMat, 0, 1.08, hl + 0.08, 1.35, 1.15, false);
      addHalo(this.haloTailMat, 0, 0.98, -hl - 0.08, 0.95, 0.85, true);
    } else {
      const hx = hw * 0.6;
      for (const sgn of [-1, 1]) {
        addHalo(this.haloHeadMat, sgn * hx, 0.8, hl + 0.1, 1.2, 0.9, false);
        addHalo(this.haloTailMat, sgn * hx, tailY, -hl - 0.1, 0.88, 0.68, true);
      }
    }

    // steering wheel in front of the pelican driver (not for motorcycle)
    if (!isMoto) {
      const pivot = new THREE.Group();
      pivot.position.set(0, Math.min(1.16, this.height * 0.56), hl * 0.13);
      pivot.rotation.x = -0.5;
      const wheel = new THREE.Mesh(rigShared('steerWheel', () => new THREE.TorusGeometry(0.19, 0.028, 7, 18)), rigShared('steerWheelMat', () => new THREE.MeshStandardMaterial({ color: 0x2b3340, roughness: 0.6 })));
      wheel.castShadow = false;
      const hub = new THREE.Mesh(rigShared('steerHub', () => new THREE.BoxGeometry(0.26, 0.03, 0.03)), rigShared('steerHubMat', () => new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.5 })));
      wheel.add(hub);
      pivot.add(wheel);
      g.add(pivot);
      this.steerWheel = wheel;
    }
  }

  /** Applied by the game every frame (0 = day, 1 = deep night / heavy storm). */
  setNight(k) {
    this._night = k;
    const n = Math.max(0, Math.min(1, k));
    if (this.headSpot) this.headSpot.intensity = n * 78;
    if (this.haloHeadMat) this.haloHeadMat.opacity = n * 0.85;
    if (this.haloTailMat) this.haloTailMat.opacity = n * ((this.braking || this.reversing) ? 0.9 : 0.5);
    if (this.halos && this.halos.length) {
      const vis = n > 0.03;
      if (this.halos[0].visible !== vis) for (const h of this.halos) h.visible = vis;
    }
  }

  /** 4.0: physical collision feedback — sharper body shake + brief light flicker. */
  impact(strength = 1) {
    this.shakeT = Math.max(this.shakeT || 0, Math.min(0.75, 0.2 + 0.22 * strength));
    this.hitFlashT = 0.2;
  }

  /** Reset dynamic light states when parked. */
  setParked() {
    this.setNight(0);
    if (this.brakeMat) this.brakeMat.color.setRGB(0.55, 0.08, 0.06);
    if (this.indLMat) this.indLMat.color.setRGB(0.2, 0.12, 0.04);
    if (this.indRMat) this.indRMat.color.setRGB(0.2, 0.12, 0.04);
    if (this.revMat) this.revMat.color.setRGB(0.18, 0.19, 0.2);
    if (this.headMat) this.headMat.color.setRGB(1.6, 1.5, 1.25);
    this.group.rotation.set(0, this.yaw, 0);
    this.group.position.y = this.y + 0.03;
  }

  /** Per-frame light animation: brake, turn indicators, reverse light, steering wheel. */
  updateLights(dt, steerInput, braking, reversing) {
    const t = (this._blink += dt);
    // 4.4: punctured tyre — count the timer down and add a safe visual wobble. This is
    // DriveCar's only per-frame hook (Game._updateCarControl calls it right after writing
    // the car's position/rotation), so the countdown lives here and the handling penalty
    // only needs to read `this.tireFlatT` in Game.
    if (this.tireFlatT > 0) {
      this.tireFlatT = Math.max(0, this.tireFlatT - dt);
      const k = Math.min(1, this.tireFlatT / 1.2); // ease the wobble out over the last 1.2 s
      const moving = Math.min(1, Math.abs(this.speed || 0) / 6);
      if (moving > 0.02) {
        this.group.rotation.z += Math.sin(t * 26) * 0.03 * k * moving;
        this.group.rotation.x += Math.cos(t * 33) * 0.014 * k * moving;
        this.group.position.y += Math.sin(t * 40) * 0.014 * k * moving;
      }
    } else if (this.tireFlatT < 0) this.tireFlatT = 0;
    const blinkOn = (t % 0.62) < 0.34;
    if (this.brakeMat) {
      if (braking || this.braking) this.brakeMat.color.setRGB(3.4, 0.26, 0.15);
      else this.brakeMat.color.setRGB(0.9, 0.11, 0.08);
    }
    const leftOn = steerInput < -0.2 && blinkOn;
    const rightOn = steerInput > 0.2 && blinkOn;
    if (this.indLMat) this.indLMat.color.setRGB(leftOn ? 3.0 : 0.2, leftOn ? 1.45 : 0.12, leftOn ? 0.12 : 0.04);
    if (this.indRMat) this.indRMat.color.setRGB(rightOn ? 3.0 : 0.2, rightOn ? 1.45 : 0.12, rightOn ? 0.12 : 0.04);
    if (this.revMat) {
      if (reversing) this.revMat.color.setRGB(1.9, 1.9, 1.8);
      else this.revMat.color.setRGB(0.2, 0.21, 0.22);
    }
    if (this.steerWheel) this.steerWheel.rotation.z = -steerInput * 1.7;
    // 4.0: brighter tail-light halo under braking / reversing
    if (this.haloTailMat) {
      const n = Math.max(0, Math.min(1, this._night || 0));
      const hot = braking || this.braking || reversing;
      this.haloTailMat.opacity = n * (hot ? 0.95 : 0.5);
      if (hot) this.haloTailMat.color.setRGB(1.0, 0.34, 0.22);
      else this.haloTailMat.color.setRGB(0.78, 0.14, 0.09);
    }
  }
}
