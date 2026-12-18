import * as THREE from 'three';
import { GridCar, CAR_TYPE_INFO } from '../entities/GridCar.js';
import { GridFish } from '../entities/GridFish.js';
import { PowerUp } from '../entities/PowerUp.js';
import { SpecialObstacle } from '../entities/SpecialObstacle.js';
import { FISH_TYPES } from './constants.js';
import { buildLanes, CITY_LIMIT } from './cityLayout.js';
import { rand, randInt, pick, clamp } from '../utils/math.js';

const HALF_LEN = { sedan: 2.08, taxi: 2.08, sport: 2.1, bus: 3.98, delivery: 2.7 };
const MAX_SHADOWS = 34;

function laneWorld(lane, along) {
  return lane.axis === 'x' ? { x: along, z: lane.fixed } : { x: lane.fixed, z: along };
}

/** Grid-city spawn manager: traffic, fish, power-ups, roadwork carts and blob shadows. */
export class SpawnSystem {
  constructor(scene, difficulty, handlers = {}) {
    this.scene = scene;
    this.difficulty = difficulty;
    this.handlers = handlers;
    this.group = new THREE.Group();
    this.group.name = 'GridEntities';
    scene.add(this.group);
    this.lanes = buildLanes();

    this.cars = [];
    this.carPool = [];
    this.fish = [];
    this.fishPool = [];
    this.powerups = [];
    this.powerupPool = [];
    this.obstacles = [];
    this.obstaclePool = [];

    // Cheap blob shadows for all grid cars & roadwork carts (one draw call)
    const sg = new THREE.CircleGeometry(1, 18);
    sg.rotateX(-Math.PI / 2);
    this.shadowMesh = new THREE.InstancedMesh(
      sg,
      new THREE.MeshBasicMaterial({ color: 0x0a1a2a, transparent: true, opacity: 0.2, depthWrite: false }),
      MAX_SHADOWS,
    );
    this.shadowMesh.frustumCulled = false;
    this.shadowMesh.renderOrder = 1;
    this.shadowMesh.name = 'GridBlobShadows';
    this.group.add(this.shadowMesh);
    this._dummy = new THREE.Object3D();

    this.reset({ x: 2.4, z: 52, yaw: Math.PI });
  }

  reset(player) {
    for (const c of this.cars) { c.deactivate(); this.carPool.push(c); }
    this.cars.length = 0;
    for (const f of this.fish) { f.deactivate(); this.fishPool.push(f); }
    this.fish.length = 0;
    for (const p of this.powerups) { p.deactivate(); this.powerupPool.push(p); }
    this.powerups.length = 0;
    for (const o of this.obstacles) { o.deactivate(); this.obstaclePool.push(o); }
    this.obstacles.length = 0;

    this.grace = 1.4;
    this.carTimer = 0.8;
    this.fishTimer = 2.0;
    this.powerupTimer = 5.5;
    this.hazardTimer = 3.0;
    this.runTime = 0;
    this.lastSpecialTime = -999;

    // Friendly opening row of fish straight ahead
    const p = player || { x: 2.4, z: 52, yaw: Math.PI };
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    for (let i = 0; i < 6; i++) {
      const d = 8 + i * 2.05;
      const type = i === 5 ? 'golden' : 'small';
      const f = this.fishPool.pop() || new GridFish();
      f.configure(type, p.x + fx * d, p.z + fz * d, FISH_TYPES[type].score, { y: i === 5 ? 1.0 : 0.95, facing: p.yaw + Math.PI });
      this.group.add(f.group);
      this.fish.push(f);
    }
  }

  /* ------------------------------ spawning ---------------------------- */

  _pickCarType() {
    const d = this.difficulty;
    let buses = 0;
    for (const c of this.cars) if (c.active && !c.skidded && c.type === 'bus') buses++;
    const options = [
      ['sedan', 0.5],
      ['taxi', 0.17],
      ['delivery', 0.14],
      ['bus', buses >= 2 ? 0 : d.busChance],
      ['sport', d.sportChance || 0],
    ];
    let total = 0;
    for (const o of options) total += o[1];
    let roll = Math.random() * total;
    for (const [type, w] of options) {
      roll -= w;
      if (roll <= 0) return type;
    }
    return 'sedan';
  }

  _trySpawnCar(player) {
    const type = this._pickCarType();
    const info = CAR_TYPE_INFO[type];
    const variant = randInt(0, info.variants - 1);
    const halfLen = HALF_LEN[type];
    for (let attempt = 0; attempt < 28; attempt++) {
      const lane = pick(this.lanes);
      const pAlong = lane.axis === 'x' ? player.x : player.z;
      const sign = Math.random() < 0.68 ? lane.dir : -lane.dir;
      let along = pAlong + sign * rand(17, 54);
      if (along < -CITY_LIMIT + halfLen + 3) along = -CITY_LIMIT + halfLen + 3 + rand(0, 12);
      if (along > CITY_LIMIT - halfLen - 3) along = CITY_LIMIT - halfLen - 3 - rand(0, 12);
      const { x, z } = laneWorld(lane, along);
      const distP = Math.hypot(x - player.x, z - player.z);
      if (distP < 15 || distP > 64) continue;
      let ok = true;
      for (const c of this.cars) {
        if (!c.active || c.skidded || c.lane.id !== lane.id) continue;
        if (Math.abs(c.along - along) < halfLen + c.halfLength + 5.5) { ok = false; break; }
      }
      if (!ok) continue;
      for (const o of this.obstacles) {
        if (o.active && o.laneId === lane.id && Math.abs(o.along - along) < halfLen + 5) { ok = false; break; }
      }
      if (!ok) continue;
      for (const pu of this.powerups) if (pu.active && Math.hypot(pu.x - x, pu.z - z) < 6) ok = false;
      if (!ok) continue;

      const car = this.carPool.pop() || new GridCar();
      car.configure({ type, variant, lane, along, speed: rand(info.minSpeed, info.maxSpeed) });
      this.group.add(car.group);
      this.cars.push(car);
      this._clearFishNear(x, z, halfLen + 2.6);
      return true;
    }
    return false;
  }

  _canPlaceFish(x, z) {
    if (Math.abs(x) > CITY_LIMIT - 2.5 || Math.abs(z) > CITY_LIMIT - 2.5) return false;
    for (const c of this.cars) {
      if (!c.active || c.skidded) continue;
      const dx = x - c.x;
      const dz = z - c.z;
      const yaw = c.group.rotation.y;
      const cs = Math.cos(yaw);
      const sn = Math.sin(yaw);
      const lx = dx * cs - dz * sn;
      const lz = dx * sn + dz * cs;
      if (Math.abs(lx) < c.halfWidth + 1.5 && Math.abs(lz) < c.halfLength + 2.3) return false;
    }
    for (const o of this.obstacles) {
      if (!o.active) continue;
      const dx = x - o.group.position.x;
      const dz = z - o.group.position.z;
      if (dx * dx + dz * dz < 3.2 * 3.2) return false;
    }
    for (const f of this.fish) {
      if (!f.active || f.collecting) continue;
      const dx = x - f.x;
      const dz = z - f.z;
      if (dx * dx + dz * dz < 1.2 * 1.2) return false;
    }
    for (const pu of this.powerups) if (pu.active && Math.hypot(x - pu.x, z - pu.z) < 2.5) return false;
    return true;
  }

  _spawnFish(lane, along, type, y) {
    const { x, z } = laneWorld(lane, along);
    if (!this._canPlaceFish(x, z)) return false;
    const f = this.fishPool.pop() || new GridFish();
    f.configure(type, x, z, FISH_TYPES[type].score, { y, facing: lane.yaw });
    this.group.add(f.group);
    this.fish.push(f);
    return true;
  }

  _trySpawnFishPattern(player) {
    const t = this.runTime;
    const step = 2.05;

    const chooseLane = (count) => {
      for (let attempt = 0; attempt < 10; attempt++) {
        const lane = pick(this.lanes);
        const pAlong = lane.axis === 'x' ? player.x : player.z;
        const sign = Math.random() < 0.7 ? lane.dir : -lane.dir;
        const span = (count - 1) * step;
        const center = pAlong + sign * rand(16, 38);
        const first = center - (sign * span) / 2;
        const last = center + (sign * span) / 2;
        if (Math.abs(first) > CITY_LIMIT - 5 || Math.abs(last) > CITY_LIMIT - 5) continue;
        let free = 0;
        for (let i = 0; i < count; i++) {
          const w = laneWorld(lane, first + sign * i * step);
          if (this._canPlaceFish(w.x, w.z)) free++;
        }
        if (free >= Math.min(2, count)) return { lane, sign, first, center };
      }
      return null;
    };

    // Rare "fish king" trail
    if (t > 15 && t - this.lastSpecialTime > 22 && Math.random() < 0.55) {
      const c = chooseLane(5);
      if (!c) return false;
      const types = ['small', 'small', 'special', 'small', 'small'];
      let any = false;
      for (let i = 0; i < 5; i++) {
        const ty = types[i];
        if (this._spawnFish(c.lane, c.first + c.sign * i * step, ty, ty === 'special' ? 1.15 : 0.95)) any = true;
      }
      if (any) this.lastSpecialTime = t;
      return any;
    }

    const roll = Math.random();
    if (roll < 0.64) {
      const count = roll < 0.34 ? randInt(5, 7) : 4;
      const c = chooseLane(count);
      if (!c) return false;
      let any = false;
      if (roll < 0.34) {
        for (let i = 0; i < count; i++) if (this._spawnFish(c.lane, c.first + c.sign * i * step, 'small', 0.95)) any = true;
        if (any && t > 6 && Math.random() < 0.42) this._spawnFish(c.lane, c.first + c.sign * count * step, 'golden', 1.0);
      } else {
        for (let i = 0; i < count; i++) {
          const ty = i === count - 1 ? 'golden' : 'small';
          if (this._spawnFish(c.lane, c.first + c.sign * i * step, ty, ty === 'golden' ? 1.0 : 0.95)) any = true;
        }
      }
      return any;
    }
    // Wider-spaced small fish arc
    const count = 6;
    const c = chooseLane(count);
    if (!c) return false;
    let any = false;
    for (let i = 0; i < count; i++) if (this._spawnFish(c.lane, c.first + c.sign * i * (step + 0.4), 'small', 0.95)) any = true;
    return any;
  }

  _trySpawnPowerUp(player) {
    const types = ['shield', 'magnet', 'boost', 'banana'];
    const weights = [0.28, 0.26, 0.24, 0.22];
    let total = 0;
    for (const w of weights) total += w;
    let roll = Math.random() * total;
    let type = types[0];
    for (let i = 0; i < types.length; i++) {
      roll -= weights[i];
      if (roll <= 0) { type = types[i]; break; }
    }
    for (let attempt = 0; attempt < 16; attempt++) {
      const lane = pick(this.lanes);
      const pAlong = lane.axis === 'x' ? player.x : player.z;
      const sign = Math.random() < 0.7 ? lane.dir : -lane.dir;
      const along = Math.max(-CITY_LIMIT + 6, Math.min(CITY_LIMIT - 6, pAlong + sign * rand(16, 42)));
      const { x, z } = laneWorld(lane, along);
      if (Math.hypot(x - player.x, z - player.z) < 11) continue;
      let ok = true;
      for (const c of this.cars) {
        if (!c.active || c.skidded) continue;
        if ((c.lane.id === lane.id && Math.abs(c.along - along) < c.halfLength + 6) || Math.hypot(c.x - x, c.z - z) < 5.5) { ok = false; break; }
      }
      if (!ok) continue;
      for (const o of this.obstacles) if (o.active && Math.hypot(o.group.position.x - x, o.group.position.z - z) < 7) ok = false;
      if (!ok) continue;
      for (const pu of this.powerups) if (pu.active && Math.hypot(pu.x - x, pu.z - z) < 9) ok = false;
      if (!ok) continue;
      for (const f of this.fish) if (f.active && !f.collecting && Math.hypot(f.x - x, f.z - z) < 2.8) ok = false;
      if (!ok) continue;
      const pu = this.powerupPool.pop() || new PowerUp();
      pu.configureGrid(type, x, z, 1.15);
      this.group.add(pu.group);
      this.powerups.push(pu);
      return true;
    }
    return false;
  }

  _trySpawnHazard(player) {
    const d = this.difficulty;
    const type = Math.random() < 0.55 ? 'barrier' : 'cones';
    for (let attempt = 0; attempt < 20; attempt++) {
      const lane = pick(this.lanes);
      const pAlong = lane.axis === 'x' ? player.x : player.z;
      const sign = Math.random() < 0.72 ? lane.dir : -lane.dir;
      const along = Math.max(-CITY_LIMIT + 8, Math.min(CITY_LIMIT - 8, pAlong + sign * rand(20, 46)));
      const w = laneWorld(lane, along);
      if (Math.hypot(w.x - player.x, w.z - player.z) < 16) continue;
      let ok = true;
      for (const c of this.cars) {
        if (!c.active || c.skidded) continue;
        if ((c.lane.id === lane.id && Math.abs(c.along - along) < c.halfLength + 8) || Math.hypot(c.x - w.x, c.z - w.z) < 6.5) { ok = false; break; }
      }
      if (!ok) continue;
      for (const o of this.obstacles) if (o.active && Math.hypot(o.group.position.x - w.x, o.group.position.z - w.z) < 12) ok = false;
      if (!ok) continue;
      for (const pu of this.powerups) if (pu.active && Math.hypot(pu.x - w.x, pu.z - w.z) < 6) ok = false;
      if (!ok) continue;
      const speed = 1.7 + 0.5 * d.trafficSpeedMul;
      const start = along - lane.dir * 1.0;
      const s = laneWorld(lane, start);
      const ob = this.obstaclePool.pop() || new SpecialObstacle();
      ob.configureGrid(type, s.x, s.z, lane.yaw, speed);
      ob.laneId = lane.id;
      ob.along = start;
      ob.gridLane = lane;
      this.group.add(ob.group);
      this.obstacles.push(ob);
      this._clearFishNear(s.x, s.z, 3.0);
      return true;
    }
    return false;
  }

  _clearFishNear(x, z, range) {
    for (const f of this.fish) {
      if (f.active && Math.hypot(f.x - x, f.z - z) < range) f.deactivate();
    }
  }

  consumePowerUp(pu) {
    const i = this.powerups.indexOf(pu);
    if (i >= 0) this.powerups.splice(i, 1);
    pu.deactivate();
    this.powerupPool.push(pu);
  }

  consumeHazard(ob) {
    const i = this.obstacles.indexOf(ob);
    if (i >= 0) this.obstacles.splice(i, 1);
    ob.deactivate();
    this.obstaclePool.push(ob);
  }

  skidCarsNear(x, z, range = 30) {
    const out = [];
    for (const c of this.cars) {
      if (!c.active || c.skidded) continue;
      if (Math.hypot(c.x - x, c.z - z) < range) {
        c.skid(Math.random() < 0.5 ? -1 : 1);
        out.push(c);
      }
    }
    return out;
  }

  /* ------------------------------- update ----------------------------- */

  update(dt, elapsed, player, activeEffects = {}) {
    this.runTime = elapsed;
    const d = this.difficulty;
    const magnet = Boolean(activeEffects.magnet);
    const speedFactor = d.trafficSpeedMul;

    // ---- Cars ---- (per-lane car-following keeps cars from driving through each other)
    const laneGroups = new Map();
    for (const c of this.cars) {
      if (!c.active) continue;
      if (c.skidded) { c.update(dt, elapsed, speedFactor); continue; }
      let arr = laneGroups.get(c.lane.id);
      if (!arr) { arr = []; laneGroups.set(c.lane.id, arr); }
      arr.push(c);
    }
    for (const arr of laneGroups.values()) {
      if (arr.length > 1) arr.sort((a, b) => (b.along - a.along) * a.lane.dir);
      let front = null;
      for (const c of arr) {
        let cap = Infinity;
        let gap = Infinity;
        if (front) {
          gap = (front.along - c.along) * c.lane.dir - front.halfLength - c.halfLength;
          cap = front.speed * clamp((gap - 2.4) / 7, 0.12, 1);
        }
        c.update(dt, elapsed, speedFactor, cap, gap);
        front = c;
      }
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      const far = Math.hypot(c.x - player.x, c.z - player.z) > 92;
      const off = Math.abs(c.along) > CITY_LIMIT - 0.6 && !c.skidded;
      if (!c.active || far || off) {
        if (c.active) c.deactivate();
        this.cars.splice(i, 1);
        this.carPool.push(c);
      }
    }
    if (this.grace > 0) {
      this.grace -= dt;
    } else {
      this.carTimer -= dt;
      if (this.carTimer <= 0) {
        const n = this.cars.filter((c) => c.active && !c.skidded).length;
        if (n < d.targetCars && this._trySpawnCar(player)) this.carTimer = d.spawnInterval * rand(0.8, 1.2);
        else this.carTimer = 0.35;
      }
    }

    // ---- Fish ----
    this.fishTimer -= dt;
    if (this.fishTimer <= 0) {
      let activeFish = 0;
      for (const f of this.fish) if (f.active && !f.collecting) activeFish++;
      const ok = activeFish < 34 && this._trySpawnFishPattern(player);
      this.fishTimer = ok ? rand(1.05, 1.65) * (d.fishGap + 0.25) : 0.35;
    }
    for (const f of this.fish) if (f.active) f.update(dt, elapsed, magnet ? player : null, magnet);
    for (let i = this.fish.length - 1; i >= 0; i--) {
      const f = this.fish[i];
      if (!f.active || (!f.collecting && Math.hypot(f.x - player.x, f.z - player.z) > 64)) {
        if (f.active) f.deactivate();
        this.fish.splice(i, 1);
        this.fishPool.push(f);
      }
    }

    // ---- Power-ups ----
    this.powerupTimer -= dt;
    if (this.powerupTimer <= 0) {
      let n = 0;
      for (const p of this.powerups) if (p.active) n++;
      if (n < 3 && this._trySpawnPowerUp(player)) this.powerupTimer = d.powerupInterval * rand(0.85, 1.15);
      else this.powerupTimer = 1.0;
    }
    for (const p of this.powerups) if (p.active) p.update(dt, elapsed);
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i];
      if (!p.active || Math.hypot(p.x - player.x, p.z - player.z) > 82) {
        p.deactivate();
        this.powerups.splice(i, 1);
        this.powerupPool.push(p);
      }
    }

    // ---- Special hazards (120 s+) ----
    if (d.phaseIndex >= 3) {
      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0) {
        let n = 0;
        for (const o of this.obstacles) if (o.active) n++;
        if (n < 3 && this._trySpawnHazard(player)) this.hazardTimer = rand(3.2, 5.0) / Math.max(0.2, d.hazardChance * 4.2);
        else this.hazardTimer = 0.9;
      }
    }
    for (const o of this.obstacles) {
      if (!o.active) continue;
      o.update(dt, elapsed);
      if (o.gridLane) o.along = o.gridLane.axis === 'x' ? o.gx : o.gz;
    }
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      const far = Math.hypot(o.group.position.x - player.x, o.group.position.z - player.z) > 86;
      if (!o.active || far || Math.abs(o.along ?? 0) > CITY_LIMIT - 0.5) {
        o.deactivate();
        this.obstacles.splice(i, 1);
        this.obstaclePool.push(o);
      }
    }

    this._updateShadows();
  }

  _updateShadows() {
    const dummy = this._dummy;
    let i = 0;
    for (const c of this.cars) {
      if (!c.active || c.skidded || i >= MAX_SHADOWS) continue;
      const k = c.group.scale.x;
      dummy.position.set(c.x, 0.049, c.z);
      dummy.rotation.set(0, c.group.rotation.y, 0);
      dummy.scale.set(c.halfWidth * 1.22 * k, 1, c.halfLength * 1.03 * k);
      dummy.updateMatrix();
      this.shadowMesh.setMatrixAt(i++, dummy.matrix);
    }
    for (const o of this.obstacles) {
      if (!o.active || i >= MAX_SHADOWS) continue;
      dummy.position.set(o.group.position.x, 0.049, o.group.position.z);
      dummy.rotation.set(0, o.group.rotation.y, 0);
      dummy.scale.set(o.halfWidth * 1.15, 1, o.halfLength * 1.6);
      dummy.updateMatrix();
      this.shadowMesh.setMatrixAt(i++, dummy.matrix);
    }
    for (let k = i; k < MAX_SHADOWS; k++) {
      dummy.position.set(0, -20, 0);
      dummy.scale.setScalar(0.001);
      dummy.updateMatrix();
      this.shadowMesh.setMatrixAt(k, dummy.matrix);
    }
    this.shadowMesh.instanceMatrix.needsUpdate = true;
  }

  findCarCollision(px, pz, radius, skip = null) {
    for (const c of this.cars) {
      if (!c.active) continue;
      if (skip && skip(c)) continue;
      if (c.collidesCircle(px, pz, radius)) return c;
    }
    return null;
  }

  findHazardCollision(px, pz, radius, skip = null) {
    for (const o of this.obstacles) {
      if (!o.active) continue;
      if (skip && skip(o)) continue;
      if (o.collidesCircle(px, pz, radius)) return o;
    }
    return null;
  }

  collectFish(px, pz, attractRadius = 1.45) {
    const found = [];
    for (const f of this.fish) {
      if (!f.active || f.collecting) continue;
      const rr = attractRadius + (f.type === 'special' ? 0.28 : f.type === 'golden' ? 0.1 : 0);
      if (Math.hypot(f.x - px, f.z - pz) < rr) found.push(f);
    }
    return found;
  }

  findPowerUpCollision(px, pz, radius = 1.75) {
    for (const p of this.powerups) {
      if (!p.active) continue;
      if (Math.hypot(p.x - px, p.z - pz) < radius) return p;
    }
    return null;
  }
}
