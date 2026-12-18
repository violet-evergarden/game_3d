import * as THREE from 'three';
import { TrafficCar, CAR_TYPE_INFO } from '../entities/TrafficCar.js';
import { Fish } from '../entities/Fish.js';
import { PowerUp } from '../entities/PowerUp.js';
import { SpecialObstacle } from '../entities/SpecialObstacle.js';
import { LANE_RADII, NUM_LANES, ENTRY_ANGLES, FISH_TYPES, polarXZ } from './constants.js';
import { rand, randInt, pick, wrapAngle } from '../utils/math.js';

const HALF_LENGTHS = { sedan: 2.08, taxi: 2.08, sport: 2.1, bus: 3.98, delivery: 2.7 };
/** Shared cruise angular speed (rad/s) of every ring vehicle at difficulty ×1. */
const BASE_OMEGA = 0.31;
/** Angular sweep of an entering car while it merges from the entry mouth. */
const MERGE_ARC = 0.55;

export class SpawnSystem {
  constructor(scene, difficulty, handlers = {}) {
    this.scene = scene;
    this.difficulty = difficulty;
    this.handlers = handlers;
    this.group = new THREE.Group();
    this.group.name = 'Entities';
    scene.add(this.group);

    this.cars = [];
    this.carPool = [];
    this.fish = [];
    this.fishPool = [];
    this.powerups = [];
    this.powerupPool = [];
    this.obstacles = [];
    this.obstaclePool = [];

    this._pos = new THREE.Vector3();
    this._tmp = new THREE.Vector3();
    this.reset(0, 1);
  }

  /* ------------------------------------------------------------------ */
  /* Lifecycle                                                            */
  /* ------------------------------------------------------------------ */

  reset(playerAngle = 0, playerLane = 1) {
    for (const c of this.cars) {
      c.deactivate();
      this.carPool.push(c);
    }
    this.cars.length = 0;
    for (const f of this.fish) {
      f.deactivate();
      this.fishPool.push(f);
    }
    this.fish.length = 0;
    for (const p of this.powerups) {
      p.deactivate();
      this.powerupPool.push(p);
    }
    this.powerups.length = 0;
    for (const o of this.obstacles) {
      o.deactivate();
      this.obstaclePool.push(o);
    }
    this.obstacles.length = 0;

    this.grace = 1.35;
    this.carTimer = 0.9;
    this.fishTimer = 2.0;
    this.powerupTimer = 5.5;
    this.hazardTimer = 3.0;
    this.currentOmega = BASE_OMEGA;
    this.lastSpecialTime = -999;
    this.runTime = 0;

    // Friendly opening row of fish straight ahead in the starting lane
    const startLane = playerLane ?? 1;
    const a0 = playerAngle + 0.72;
    for (let i = 0; i < 6; i++) {
      const isLast = i === 5;
      this._spawnFishDirect(i === 5 ? 'golden' : 'small', startLane, a0 + i * 0.105);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Vehicle placement helpers                                            */
  /* ------------------------------------------------------------------ */

  _sameLaneClear(lane, angle, halfLen, { ignoreFish = true } = {}) {
    const r = LANE_RADII[lane];
    for (const car of this.cars) {
      if (!car.active || car.skidded || car.lane !== lane) continue;
      const ca = car.angle;
      if (Math.abs((ca - angle) * r) < halfLen + car.halfLength + 2.8) return false;
    }
    for (const ob of this.obstacles) {
      if (!ob.active || ob.lane !== lane) continue;
      if (Math.abs((ob.angle - angle) * r) < halfLen + 1.6 + 2.6) return false;
    }
    if (!ignoreFish) {
      for (const f of this.fish) {
        if (!f.active || f.collecting) continue;
        if (Math.abs(f.radius - r) < 1.5 && Math.abs((f.angle - angle) * r) < halfLen + 1.8) return false;
      }
    }
    return true;
  }

  /**
   * Sector occupancy bitmask (lane bits per 7.5° slice). Each vehicle reserves
   * its lane in every slice its body touches plus a 3.2 m safety cushion, which
   * models the reaction distance the player needs to switch lanes.
   */
  _computeOccupancy() {
    const S = 48;
    const sw = (Math.PI * 2) / S;
    const occ = new Uint8Array(S);
    const mark = (lane, center, halfLen) => {
      const r = LANE_RADII[lane];
      const halfArc = halfLen + 3.2;
      const s0 = Math.floor((center - halfArc / r) / sw);
      const s1 = Math.floor((center + halfArc / r) / sw);
      for (let s = s0; s <= s1; s++) occ[((s % S) + S) % S] |= 1 << lane;
    };
    for (const car of this.cars) {
      if (!car.active || car.skidded) continue;
      if (car.merging) {
        // Merging cars advance at the same angular speed ω in the outer lane.
        mark(2, car.angle, car.halfLength);
      } else {
        mark(car.lane, car.angle, car.halfLength);
      }
    }
    for (const ob of this.obstacles) {
      if (ob.active) mark(ob.lane, ob.angle, 1.4);
    }
    return occ;
  }

  /**
   * Fairness rule: a new vehicle/hazard may only be placed if, after placing it,
   * every 7.5° slice of the roundabout still keeps at least one lane clear
   * (candidate's own lane + the other two lanes checked via the occupancy mask).
   * This guarantees an always-open escape lane with reaction room.
   */
  _canPlaceVehicle(lane, angle, halfLen) {
    if (!this._sameLaneClear(lane, angle, halfLen)) return false;
    const S = 48;
    const sw = (Math.PI * 2) / S;
    const r = LANE_RADII[lane];
    const halfArc = halfLen + 3.2;
    const occ = this._computeOccupancy();
    const ownBit = 1 << lane;
    const allBits = 0b111;
    const s0 = Math.floor((angle - halfArc / r) / sw);
    const s1 = Math.floor((angle + halfArc / r) / sw);
    for (let s = s0; s <= s1; s++) {
      const k = ((s % S) + S) % S;
      if ((occ[k] | ownBit) === allBits) return false;
    }
    return true;
  }

  _countActiveCars() {
    let n = 0;
    for (const c of this.cars) if (c.active && !c.skidded) n++;
    return n;
  }

  _pickCarType(player) {
    const d = this.difficulty;
    let buses = 0;
    for (const c of this.cars) if (c.active && !c.skidded && c.type === 'bus') buses++;
    const options = [
      ['sedan', 0.52],
      ['taxi', 0.16],
      ['delivery', 0.13],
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
    const d = this.difficulty;
    const type = this._pickCarType(player);
    const info = CAR_TYPE_INFO[type];
    const variant = randInt(0, info.variants - 1);
    const halfLen = HALF_LENGTHS[type];
    const omega = this.currentOmega;

    // 1) Entry merge attempt — car joins from an approach road onto the outer lane.
    //    Its angular position advances at ω from the moment it appears, so the
    //    escape-lane guarantee made at spawn time holds for the whole merge.
    if (d.mergeChance > 0 && Math.random() < d.mergeChance) {
      const entries = [...ENTRY_ANGLES].sort(() => Math.random() - 0.5);
      for (const entry of entries) {
        const finalAhead = wrapAngle(entry + 0.08 + MERGE_ARC - player.angle);
        if (finalAhead < 1.18 || finalAhead > 2.75) continue;
        const A = player.angle + finalAhead;
        const mergeEntry = A - MERGE_ARC;
        const startAngle = mergeEntry + 0.08;
        const lane = 2;
        if (!this._sameLaneClear(lane, startAngle, halfLen)) continue;
        if (!this._sameLaneClear(lane, startAngle + 0.02, halfLen + 0.2)) continue;
        if (!this._canPlaceVehicle(lane, startAngle, halfLen)) continue;
        const car = this._spawnCar({
          type,
          variant,
          angle: A,
          lane,
          omega,
          merging: true,
          mergeEntry,
          mergeDur: MERGE_ARC / omega,
          mergeArc: MERGE_ARC,
        });
        // Remove fish sitting in the entry mouth / merge path
        this._clearFishAt(lane, mergeEntry + 0.34, 3.6);
        this.handlers.onMerge?.(car);
        return true;
      }
    }

    // 2) Regular ring entry ahead of the player
    for (let attempt = 0; attempt < 24; attempt++) {
      const lane = randInt(0, NUM_LANES - 1);
      const ahead = rand(1.08, 1.7) + (attempt > 16 ? 0.25 : 0);
      const A = player.angle + ahead;
      if (!this._canPlaceVehicle(lane, A, halfLen)) continue;
      this._spawnCar({
        type,
        variant,
        angle: A,
        lane,
        radius: LANE_RADII[lane],
        omega,
        speed: omega * LANE_RADII[lane],
        merging: false,
      });
      // Fish that would sit underneath the freshly spawned vehicle are removed.
      this._clearFishAt(lane, A, halfLen + 2.6);
      return true;
    }
    return false;
  }

  _spawnCar(cfg) {
    const car = this.carPool.pop() || new TrafficCar();
    car.configure(cfg);
    car.update(0.001, 0, this.currentOmega);
    this.group.add(car.group);
    this.cars.push(car);
    return car;
  }

  _clearFishAt(lane, angle, arcRange) {
    const r = LANE_RADII[lane];
    for (const f of this.fish) {
      if (!f.active || f.collecting) continue;
      if (Math.abs(f.radius - r) < 1.6 && Math.abs((f.angle - angle) * r) < arcRange) {
        f.deactivate();
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Fish                                                                 */
  /* ------------------------------------------------------------------ */

  _canPlaceFish(lane, angle) {
    const r = LANE_RADII[lane];
    for (const car of this.cars) {
      if (!car.active || car.skidded) continue;
      const ca = car.angle + (car.merging ? 0.16 : 0);
      // Fish in any lane should not be hidden inside a car body
      if (Math.abs(car.radius - r) < 1.7 && Math.abs((ca - angle) * r) < car.halfLength + 2.2) return false;
      if (car.merging && Math.abs((car.mergeEntry + 0.25 - angle) * r) < 3.4 && Math.abs(car.mergeTargetR - r) < 2.0) return false;
    }
    for (const ob of this.obstacles) {
      if (!ob.active) continue;
      if (Math.abs(ob.radius - r) < 1.7 && Math.abs((ob.angle - angle) * r) < 2.8) return false;
    }
    for (const f of this.fish) {
      if (!f.active || f.collecting) continue;
      if (Math.abs(f.radius - r) < 0.9 && Math.abs((f.angle - angle) * r) < 1.15) return false;
    }
    for (const pu of this.powerups) {
      if (!pu.active) continue;
      if (Math.abs(pu.radius - r) < 1.3 && Math.abs((pu.angle - angle) * r) < 2.4) return false;
    }
    return true;
  }

  _spawnFishDirect(type, lane, angle) {
    const fish = this.fishPool.pop() || new Fish();
    const def = FISH_TYPES[type];
    const y = type === 'special' ? 1.15 : type === 'golden' ? 1.0 : 0.92;
    fish.configure(type, angle, LANE_RADII[lane], def.score, { y });
    this.group.add(fish.group);
    this.fish.push(fish);
    return fish;
  }

  _trySpawnFishPattern(player) {
    const t = this.runTime;
    const start = player.angle + rand(0.86, 1.1);
    const step = 0.112;

    // Rare big special fish pattern
    if (t > 15 && t - this.lastSpecialTime > 22 && Math.random() < 0.55) {
      const lane = this._pickFishLane(start, 5, step);
      if (lane < 0) return false;
      const types = ['small', 'small', 'special', 'small', 'small'];
      let any = false;
      for (let i = 0; i < types.length; i++) {
        const a = start + i * step;
        if (this._canPlaceFish(lane, a)) {
          this._spawnFishDirect(types[i], lane, a);
          any = true;
        }
      }
      if (any) {
        this.lastSpecialTime = t;
        return true;
      }
      return false;
    }

    // Choose a pattern
    const roll = Math.random();
    if (roll < 0.34) {
      // Straight line, often finished with a golden fish
      const count = randInt(5, 7);
      const lane = this._pickFishLane(start, count, step);
      if (lane < 0) return false;
      let any = false;
      for (let i = 0; i < count; i++) {
        const a = start + i * step;
        if (this._canPlaceFish(lane, a)) {
          this._spawnFishDirect('small', lane, a);
          any = true;
        }
      }
      if (any && t > 6 && Math.random() < 0.42) {
        const ga = start + count * step + 0.02;
        if (this._canPlaceFish(lane, ga)) this._spawnFishDirect('golden', lane, ga);
      }
      return any;
    } else if (roll < 0.64) {
      // Golden run: small fish leading into a golden fish
      const startLane = randInt(0, NUM_LANES - 1);
      let any = false;
      const count = 4;
      for (let i = 0; i < count; i++) {
        const a = start + i * step;
        if (this._canPlaceFish(startLane, a)) {
          this._spawnFishDirect(i === count - 1 ? 'golden' : 'small', startLane, a);
          any = true;
        } else if (i === count - 1) {
          // Still try golden at next slot
          if (this._canPlaceFish(startLane, a + step)) {
            this._spawnFishDirect('golden', startLane, a + step);
            any = true;
          }
        }
      }
      return any;
    } else {
      // Winding wave across neighbouring lanes
      const startLane = pick([0, 1, 2]);
      const dir = startLane === 0 ? 1 : startLane === 2 ? -1 : pick([-1, 1]);
      let lane = startLane;
      let any = false;
      for (let i = 0; i < 8; i++) {
        if (i > 0 && i % 2 === 0 && i < 6) {
          const next = lane + dir;
          if (next >= 0 && next < NUM_LANES) lane = next;
        }
        const a = start + i * (step + 0.012);
        if (this._canPlaceFish(lane, a)) {
          this._spawnFishDirect('small', lane, a);
          any = true;
        }
      }
      return any;
    }
  }

  _pickFishLane(start, count, step) {
    const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
    let best = -1;
    let bestScore = -1;
    for (const lane of lanes) {
      let free = 0;
      for (let i = 0; i < count; i++) {
        if (this._canPlaceFish(lane, start + i * step)) free++;
      }
      if (free > bestScore) {
        bestScore = free;
        best = lane;
      }
    }
    return bestScore >= Math.min(3, count) ? best : -1;
  }

  /* ------------------------------------------------------------------ */
  /* Power-ups                                                            */
  /* ------------------------------------------------------------------ */

  _trySpawnPowerUp(player) {
    const types = ['shield', 'magnet', 'boost', 'banana'];
    const weights = [0.28, 0.26, 0.24, 0.22];
    let total = 0;
    for (const w of weights) total += w;
    let roll = Math.random() * total;
    let type = types[0];
    for (let i = 0; i < types.length; i++) {
      roll -= weights[i];
      if (roll <= 0) {
        type = types[i];
        break;
      }
    }
    for (let attempt = 0; attempt < 12; attempt++) {
      const lane = randInt(0, NUM_LANES - 1);
      const angle = player.angle + rand(0.88, 1.2);
      const r = LANE_RADII[lane];
      // Do not put pickups inside traffic or other pickups
      let ok = true;
      for (const car of this.cars) {
        if (!car.active || car.skidded) continue;
        if (Math.abs(car.radius - r) < 1.8 && Math.abs((car.angle - angle) * r) < car.halfLength + 3.2) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      for (const ob of this.obstacles) {
        if (ob.active && Math.abs(ob.radius - r) < 1.8 && Math.abs((ob.angle - angle) * r) < 4.0) ok = false;
      }
      if (!ok) continue;
      for (const pu of this.powerups) {
        if (pu.active && Math.abs(pu.radius - r) < 1.8 && Math.abs((pu.angle - angle) * r) < 5.0) ok = false;
      }
      if (!ok) continue;
      for (const f of this.fish) {
        if (f.active && !f.collecting && Math.abs(f.radius - r) < 2.4 && Math.abs((f.angle - angle) * r) < 3.0) ok = false;
      }
      if (!ok) continue;
      const pu = this.powerupPool.pop() || new PowerUp();
      pu.configure(type, angle, r);
      this.group.add(pu.group);
      this.powerups.push(pu);
      return pu;
    }
    return null;
  }

  consumePowerUp(pu) {
    const idx = this.powerups.indexOf(pu);
    if (idx >= 0) this.powerups.splice(idx, 1);
    pu.deactivate();
    this.powerupPool.push(pu);
  }

  /* ------------------------------------------------------------------ */
  /* Special hazards (120s+)                                              */
  /* ------------------------------------------------------------------ */

  _trySpawnHazard(player) {
    const d = this.difficulty;
    const type = Math.random() < 0.55 ? 'barrier' : 'cones';
    for (let attempt = 0; attempt < 16; attempt++) {
      const lane = randInt(0, NUM_LANES - 1);
      const A = player.angle + rand(1.15, 1.7) + (attempt > 10 ? 0.25 : 0);
      if (!this._canPlaceVehicle(lane, A, 1.4)) continue;
      const ob = this.obstaclePool.pop() || new SpecialObstacle();
      // Roadwork carts cruise with the traffic (same ω), keeping the sector
      // pattern static and the escape lane guaranteed.
      ob.configure(type, A, LANE_RADII[lane], lane, this.currentOmega);
      this.group.add(ob.group);
      this.obstacles.push(ob);
      this._clearFishAt(lane, A, 3.2);
      return ob;
    }
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Banana peel: skid nearby cars                                        */
  /* ------------------------------------------------------------------ */

  skidCarsNear(playerAngle, playerRadius, range = 30) {
    polarXZ(playerAngle, playerRadius, 0, this._pos);
    const result = [];
    for (const car of this.cars) {
      if (!car.active || car.skidded) continue;
      const p = car.group.position;
      const dx = p.x - this._pos.x;
      const dz = p.z - this._pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < range) {
        car.skid(Math.random() < 0.5 ? -1 : 1);
        result.push(car);
      }
    }
    return result;
  }

  /* ------------------------------------------------------------------ */
  /* Frame update                                                         */
  /* ------------------------------------------------------------------ */

  update(dt, elapsed, player, activeEffects = {}) {
    this.runTime = elapsed;
    const d = this.difficulty;
    const magnet = Boolean(activeEffects.magnet);

    const omega = BASE_OMEGA * d.trafficSpeedMul;
    this.currentOmega = omega;

    // ---- Cars ----
    for (const car of this.cars) {
      if (car.active) car.update(dt, elapsed, omega);
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i];
      if (!car.active) {
        this.cars.splice(i, 1);
        this.carPool.push(car);
      } else if (!car.merging && car.angle < player.angle - 0.55) {
        // Player has cleanly passed this car
        car.deactivate();
        this.cars.splice(i, 1);
        this.carPool.push(car);
      }
    }

    // Spawn traffic
    if (this.grace > 0) {
      this.grace -= dt;
    } else {
      this.carTimer -= dt;
      if (this.carTimer <= 0 && this._countActiveCars() < d.targetCars) {
        if (this._trySpawnCar(player)) {
          this.carTimer = d.spawnInterval * rand(0.78, 1.25);
        } else {
          this.carTimer = 0.3;
        }
      } else if (this.carTimer <= 0) {
        this.carTimer = 0.25;
      }
    }

    // ---- Fish ----
    this.fishTimer -= dt;
    if (this.fishTimer <= 0) {
      const ok = this._trySpawnFishPattern(player);
      this.fishTimer = ok ? rand(1.15, 1.75) * (d.fishGap + 0.25) : 0.35;
    }
    const magnetTarget = magnet ? { angle: player.angle, radius: player.radius } : null;
    for (const f of this.fish) {
      if (f.active) f.update(dt, elapsed, magnetTarget, magnet);
    }
    for (let i = this.fish.length - 1; i >= 0; i--) {
      const f = this.fish[i];
      if (!f.active) {
        this.fish.splice(i, 1);
        this.fishPool.push(f);
      } else if (!f.collecting && f.angle < player.angle - 0.42) {
        f.deactivate();
        this.fish.splice(i, 1);
        this.fishPool.push(f);
      }
    }

    // ---- Power-ups ----
    this.powerupTimer -= dt;
    if (this.powerupTimer <= 0) {
      let activeCount = 0;
      for (const p of this.powerups) if (p.active) activeCount++;
      if (activeCount < 2 && this._trySpawnPowerUp(player)) {
        this.powerupTimer = d.powerupInterval * rand(0.85, 1.15);
      } else {
        this.powerupTimer = 1.0;
      }
    }
    for (const p of this.powerups) if (p.active) p.update(dt, elapsed);
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i];
      if (!p.active || p.angle < player.angle - 0.42) {
        p.deactivate();
        this.powerups.splice(i, 1);
        this.powerupPool.push(p);
      }
    }

    // ---- Special hazards ----
    if (d.phaseIndex >= 3) {
      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0) {
        let activeHaz = 0;
        for (const o of this.obstacles) if (o.active) activeHaz++;
        if (activeHaz < 3 && this._trySpawnHazard(player)) {
          const base = rand(3.0, 4.6);
          this.hazardTimer = base / Math.max(0.2, d.hazardChance * 4.2);
        } else {
          this.hazardTimer = 0.9;
        }
      }
    }
    for (const ob of this.obstacles) if (ob.active) ob.update(dt, elapsed, omega);
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const ob = this.obstacles[i];
      if (!ob.active || ob.angle < player.angle - 0.45) {
        ob.deactivate();
        this.obstacles.splice(i, 1);
        this.obstaclePool.push(ob);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Collision queries used by Game                                       */
  /* ------------------------------------------------------------------ */

  findCarCollision(px, pz, radius, skip = null) {
    for (const car of this.cars) {
      if (!car.active) continue;
      if (skip && skip(car)) continue;
      if (car.collidesCircle(px, pz, radius)) return car;
    }
    return null;
  }

  findHazardCollision(px, pz, radius, skip = null) {
    for (const ob of this.obstacles) {
      if (!ob.active) continue;
      if (skip && skip(ob)) continue;
      if (ob.collidesCircle(px, pz, radius)) return ob;
    }
    return null;
  }

  consumeHazard(ob) {
    const idx = this.obstacles.indexOf(ob);
    if (idx >= 0) this.obstacles.splice(idx, 1);
    ob.deactivate();
    this.obstaclePool.push(ob);
  }

  /** Fish collection: uses world-space distance to the player's forward point. */
  collectFish(px, pz, attractRadius = 1.45) {
    const found = [];
    for (const f of this.fish) {
      if (!f.active || f.collecting || !f.group) continue;
      const dx = f.group.position.x - px;
      const dz = f.group.position.z - pz;
      const rr = attractRadius + (f.type === 'special' ? 0.28 : f.type === 'golden' ? 0.1 : 0);
      if (dx * dx + dz * dz < rr * rr) found.push(f);
    }
    return found;
  }

  findPowerUpCollision(px, pz, radius = 1.75) {
    for (const p of this.powerups) {
      if (!p.active || !p.group) continue;
      const dx = p.group.position.x - px;
      const dz = p.group.position.z - pz;
      if (dx * dx + dz * dz < radius * radius) return p;
    }
    return null;
  }
}
