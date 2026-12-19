import { getCarPrototype, CAR_TYPE_INFO } from './TrafficCar.js';
import { clamp, damp } from '../utils/math.js';
import { advanceAgent, agentPose } from '../game/roadGraph.js';

let _uid = 0;
const _pose = { x: 0, z: 0, yaw: 0 };

/**
 * A traffic car that follows the city lane graph (grid streets, connector
 * avenues and the ring boulevard), taking smooth turn curves at junctions so it
 * never drives into a wall or pops out of existence in view.
 *
 * Rendering: one vertex-coloured body mesh per car (prototype geometry shared
 * across all cars of the same type+variant); wheels are drawn by the spawner's
 * single instanced wheel mesh.
 */
export class GridCar {
  constructor() {
    this.id = ++_uid;
    this.active = false;
    this.group = null;
    this.wheels = [];
    this.type = 'sedan';
    this.variant = 0;
    this.halfWidth = 0.95;
    this.halfLength = 2.08;
    this.height = 1.48;
    this.wheelRadius = 0.33;
    this.spin = 0;
    // route state
    this.graph = null;
    this.edge = null;
    this.s = 0;
    this.mode = 'edge';
    this.turn = null;
    this.turnS = 0;
    this.prevEdge = null;
    this.nextEdge = null;
    // kinematics
    this.speed = 4;
    this.baseSpeed = 4;
    this.x = 0;
    this.z = 0;
    this.yaw = 0;
    this.skidded = false;
    this.spinT = 0;
    this.spinDur = 2.2;
    this.spinAngle = 0;
    this.spinSpeed = 6;
    this.chooser = null;
    this.ai = true;
    this.vx = 0;
    this.vz = 0;
    this.phase = 0;
    this._groupKey = '';
  }

  _attach(type, variant) {
    const key = `${type}:${variant}`;
    if (this.group && this._groupKey === key) return;
    const proto = getCarPrototype(type, variant);
    if (this.group) this.detach();
    this.group = proto.group.clone(true);
    this.group.name = `GridCar-${type}-${this.id}`;
    this.group.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = false;
        c.receiveShadow = false;
      }
    });
    this.wheels = proto.wheels;
    this.halfWidth = proto.halfWidth;
    this.halfLength = proto.halfLength;
    this.height = proto.height;
    this.wheelRadius = proto.wheelRadius;
    this._groupKey = key;
  }

  detach() {
    if (this.group && this.group.parent) this.group.parent.remove(this.group);
  }

  deactivate() {
    this.active = false;
    this.skidded = false;
    this.detach();
  }

  configure({ type, variant = 0, edge, s, speed, graph, chooser = null }) {
    this._attach(type, variant);
    this.type = type;
    this.variant = variant;
    this.active = true;
    this.graph = graph;
    this.chooser = chooser;
    this.baseSpeed = speed;
    this.speed = speed;
    this.edge = edge;
    this.s = clamp(s, 0, edge.length - 0.01);
    this.mode = 'edge';
    this.turn = null;
    this.turnS = 0;
    this.prevEdge = null;
    this.nextEdge = null;
    this.skidded = false;
    this.spinT = 0;
    this.spinAngle = 0;
    this.hitSlow = 0; // >0: driver is braking after knocking a pedestrian down
    // reset per-life traffic script flags so pooled cars never inherit them
    this.managed = false;
    this.scripted = false;
    this.noDespawn = false;
    this.isBus = false;
    this.busLine = null;
    this.busPath = null;
    this.busStopEdges = null;
    this.busIdx = 0;
    this.dwellT = 0;
    this.busLastDwell = null;
    this.emergency = false;
    this.ignoreSignals = false;
    this.ignoreYield = false;
    this.ignoreFollow = false;
    this.fixedDestNode = null;
    this.holdCap = null;
    this.route = null;
    this.routeIdx = -1;
    this.raceFinished = false;
    this.tmCap = Infinity; // traffic-manager speed cap (signals, obstacles, yielding)
    this.ignoreFollow = false; // race cars / fleeing suspects / emergency units ignore headway caps
    this.stopReason = null;
    this.vx = 0;
    this.vz = 0;
    this.phase = Math.random() * Math.PI * 2;
    this._syncPose(0.03);
    return this;
  }

  _syncPose(y = 0.03) {
    agentPose(this, this.graph, _pose);
    this.x = _pose.x;
    this.z = _pose.z;
    this.yaw = _pose.yaw;
    const g = this.group;
    if (g) {
      g.position.set(this.x, y, this.z);
      g.rotation.set(0, this.yaw, 0);
    }
  }

  skid() {
    if (!this.active || this.skidded) return;
    this.skidded = true;
    this.spinT = this.spinDur;
    this.spinSpeed = (5.2 + Math.random() * 2.5) * (Math.random() < 0.5 ? -1 : 1);
    // keep sliding along the current heading while spinning out
    this.vx = Math.sin(this.yaw) * this.speed * 0.8;
    this.vz = Math.cos(this.yaw) * this.speed * 0.8;
    this.spinAngle = 0;
  }

  update(dt, elapsed, speedFactor = 1, speedCap = Infinity, gapAhead = Infinity) {
    if (!this.active) return;
    const g = this.group;
    if (this.skidded) {
      this.spinT -= dt;
      this.spinAngle += this.spinSpeed * dt;
      const k = Math.exp(-1.7 * dt);
      this.vx *= k;
      this.vz *= k;
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.yaw += this.spinSpeed * dt;
      const life = clamp(this.spinT / this.spinDur, 0, 1);
      const hop = Math.abs(Math.sin((1 - life) * Math.PI * 3)) * 0.16 * life;
      g.position.set(this.x, 0.03 + hop, this.z);
      g.rotation.set(0, this.yaw, Math.sin(this.spinAngle * 0.8) * 0.1);
      this.spin += 5 * dt;
      if (this.spinT <= 0) {
        this.active = false;
        this.detach();
      }
      return;
    }
    // Briefly brake to a stop after running someone over, so the car does not
    // roll straight over the knocked-back pelican and hit them a second time.
    const braking = this.hitSlow > 0;
    if (braking) this.hitSlow = Math.max(0, this.hitSlow - dt);
    const target = braking ? 0 : Math.min(this.baseSpeed * speedFactor, speedCap);
    this.speed = damp(this.speed, target, braking ? 7.5 : 2.6, dt);
    if (braking && this.speed < 0.08) this.speed = 0;
    if (speedCap < 0.25 && this.speed < 0.18) this.speed = 0;
    let step = this.speed * dt;
    if (gapAhead < Infinity) {
      const maxStep = Math.max(0, gapAhead - 1.3);
      if (step > maxStep) {
        step = maxStep;
        this.speed = Math.min(this.speed, maxStep / Math.max(dt, 1e-4));
      }
    }
    advanceAgent(this, step, this.graph, (e) => (this.chooser ? this.chooser(e) : this.graph.pickNext(e)));
    const bounce = Math.sin(elapsed * 12 + this.phase) * 0.008;
    this._syncPose(0.03 + bounce);
    g.rotation.z = 0;
    this.spin += (this.speed * dt) / this.wheelRadius;
  }

  collidesCircle(px, pz, radius) {
    if (!this.active || this.skidded) return false;
    const dx = px - this.x;
    const dz = pz - this.z;
    const yaw = this.yaw;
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
