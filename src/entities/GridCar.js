import { getCarPrototype, CAR_TYPE_INFO } from './TrafficCar.js';
import { clamp, damp } from '../utils/math.js';

let _uid = 0;

/**
 * A traffic car driving straight along one city-street lane. Reuses the detailed
 * car prototypes from TrafficCar.js, with grid-lane kinematics, spinning wheels,
 * banana-peel spin-outs and oriented-box vs circle collision.
 */
export class GridCar {
  constructor() {
    this.id = ++_uid;
    this.active = false;
    this.group = null;
    this.wheels = [];
    this.type = 'sedan';
    this.halfWidth = 0.95;
    this.halfLength = 2.08;
    this.height = 1.48;
    this.wheelRadius = 0.33;
    this.lane = null;
    this.along = 0;
    this.fixed = 0;
    this.speed = 4;
    this.baseSpeed = 4;
    this.skidded = false;
    this.spinT = 0;
    this.spinDur = 2.1;
    this.spinAngle = 0;
    this.spinSpeed = 6;
    this.phase = 0;
  }

  _attach(type, variant) {
    const proto = getCarPrototype(type, variant);
    if (this.group) this.detach();
    this.group = proto.group.clone(true);
    this.group.name = `GridCar-${type}-${this.id}`;
    this.wheels = [];
    this.group.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = false;
        c.receiveShadow = false;
      }
      if (c.name && c.name.startsWith('wheel')) this.wheels.push(c);
    });
    this.halfWidth = proto.halfWidth;
    this.halfLength = proto.halfLength;
    this.height = proto.height;
    this.wheelRadius = proto.wheelRadius;
  }

  detach() {
    if (this.group && this.group.parent) this.group.parent.remove(this.group);
  }

  deactivate() {
    this.active = false;
    this.detach();
  }

  configure({ type, variant = 0, lane, along, speed }) {
    this._attach(type, variant);
    this.type = type;
    this.active = true;
    this.lane = lane;
    this.along = along;
    this.fixed = lane.fixed;
    this.baseSpeed = speed;
    this.speed = speed;
    this.skidded = false;
    this.spinT = 0;
    this.spinAngle = 0;
    this.phase = Math.random() * Math.PI * 2;
    this._apply(0);
    return this;
  }

  _apply(timeBounce = 0) {
    const g = this.group;
    const lane = this.lane;
    const bounce = this.skidded ? 0 : Math.sin(timeBounce * 12 + this.phase) * 0.008;
    if (lane.axis === 'x') g.position.set(this.along, 0.03 + bounce, this.fixed);
    else g.position.set(this.fixed, 0.03 + bounce, this.along);
    g.rotation.set(0, lane.yaw + (this.skidded ? this.spinAngle : 0), 0);
    if (this.skidded) g.rotation.z = Math.sin(this.spinAngle * 0.8) * 0.1;
  }

  skid(dir = 1) {
    if (!this.active || this.skidded) return;
    this.skidded = true;
    this.spinT = this.spinDur;
    this.spinSpeed = (5.2 + Math.random() * 2.5) * (dir < 0 ? -1 : 1);
  }

  update(dt, elapsed, speedFactor = 1, speedCap = Infinity, gapAhead = Infinity) {
    if (!this.active) return;
    if (this.skidded) {
      this.spinT -= dt;
      this.spinAngle += this.spinSpeed * dt;
      this.speed = damp(this.speed, 0.4, 2.0, dt);
      this.along += this.lane.dir * this.speed * dt;
      // drift sideways toward the kerb while spinning out
      this.fixed += (this.phase > Math.PI ? 1 : -1) * 0.7 * dt;
      this._apply();
      this.group.position.y += Math.abs(Math.sin((1 - this.spinT / this.spinDur) * Math.PI * 3)) * 0.16 * clamp(this.spinT / this.spinDur, 0, 1);
      for (const w of this.wheels) w.rotation.x += 8 * dt;
      if (this.spinT <= 0) {
        this.active = false;
        this.detach();
      }
      return;
    }
    const target = Math.min(this.baseSpeed * speedFactor, speedCap);
    this.speed = damp(this.speed, target, 2.2, dt);
    let step = this.lane.dir * this.speed * dt;
    // Never drive through the car ahead: keep a small bumper-to-bumper gap.
    if (gapAhead < Infinity) {
      const maxStep = Math.max(0, gapAhead - 1.3);
      if (step * this.lane.dir > maxStep) {
        step = this.lane.dir * maxStep;
        this.speed = Math.min(this.speed, maxStep / Math.max(dt, 1e-4));
      }
    }
    this.along += step;
    this._apply(elapsed);
    const spin = (this.speed * dt) / this.wheelRadius;
    for (const w of this.wheels) w.rotation.x += spin;
  }

  get x() {
    return this.group ? this.group.position.x : 0;
  }
  get z() {
    return this.group ? this.group.position.z : 0;
  }

  collidesCircle(px, pz, radius) {
    if (!this.active || this.skidded) return false;
    const x = this.group.position.x;
    const z = this.group.position.z;
    const dx = px - x;
    const dz = pz - z;
    const yaw = this.group.rotation.y;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const cx = clamp(lx, -this.halfWidth, this.halfWidth);
    const cz = clamp(lz, -this.halfLength, this.halfLength);
    const ex = lx - cx;
    const ez = lz - cz;
    return ex * ex + ez * ez < radius * radius;
  }
}

export { CAR_TYPE_INFO };
