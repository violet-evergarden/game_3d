import * as THREE from 'three';
import { GridCar, CAR_TYPE_INFO } from '../entities/GridCar.js';
import { GridFish, FISH_STYLE } from '../entities/GridFish.js';
import { PowerUp } from '../entities/PowerUp.js';
import { SpecialObstacle } from '../entities/SpecialObstacle.js';
import { getFishGeometry } from '../entities/Fish.js';
import { getWheelGeometry } from '../entities/TrafficCar.js';
import { FISH_TYPES } from './constants.js';
import { RoadGraph } from './roadGraph.js';
import { RING_INNER, RING_OUTER } from './cityLayout.js';
import { makeGlowTexture } from '../scene/textures.js';
import { rand, randInt, pick, clamp, TAU } from '../utils/math.js';

const HALF_LEN = { sedan: 2.08, taxi: 2.08, sport: 2.1, bus: 3.98, delivery: 2.7, police: 2.08, suv: 2.25, moto: 1.2, truck: 3.55, ambulance: 2.85, firetruck: 4.5 };
const MAX_CARS = 58;
const MAX_SHADOWS = 200;
const MAX_WHEELS = 720;
const FISH_CAPS = { small: 44, golden: 12, special: 8 };
const MAX_GLOW = 16;
const MAX_HALOS = 480; // up to 120 vehicles (covers 100-car stress runs)
const _pose = { x: 0, z: 0, yaw: 0 };
const _v = { x: 0, z: 0, yaw: 0 };

/**
 * Grid-city spawn manager: AI-routed traffic, fish, power-ups, roadwork carts
 * and all cheap instanced props (body shadows, wheels, fish, fish glow).
 */
export class SpawnSystem {
  constructor(scene, difficulty, handlers = {}) {
    this.scene = scene;
    this.difficulty = difficulty;
    this.handlers = handlers;
    this.group = new THREE.Group();
    this.group.name = 'GridEntities';
    scene.add(this.group);
    this.graph = new RoadGraph();

    this.cars = [];
    this.carPool = [];
    this.fish = [];
    this.fishPool = [];
    this.powerups = [];
    this.powerupPool = [];
    this.obstacles = [];
    this.obstaclePool = [];
    this.maxCars = MAX_CARS;
    this.traffic = null; // set by Game: TrafficManager (routing, signals, buses, ambient target)
    this.extraTarget = 0;
    this.parkedCars = null; // set by Game: drivable parked cars (wheels & blob shadows)
    this.playerVehicle = null; // set by Game while the pelican drives a car
    this.policeCars = null; // set by Game: police cruisers (wheels & blob shadows)
    this._dummy = new THREE.Object3D();

    // ---- Blob shadows for cars & roadwork carts (1 draw call) ----
    const sg = new THREE.CircleGeometry(1, 16);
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

    // ---- All traffic wheels in one InstancedMesh (1 draw call) ----
    const wheelGeo = getWheelGeometry(1, 0.72);
    this.wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.12, envMapIntensity: 0.75 });
    this.wheelMesh = new THREE.InstancedMesh(wheelGeo, this.wheelMat, MAX_WHEELS);
    this.wheelMesh.frustumCulled = false;
    this.wheelMesh.name = 'GridCarWheels';
    this.group.add(this.wheelMesh);

    // ---- AI traffic headlight / tail-light halos at night (1 InstancedMesh) ----
    const haloGeo = new THREE.PlaneGeometry(1, 1);
    const haloTex = makeGlowTexture(128, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    this.haloMat = new THREE.MeshBasicMaterial({
      map: haloTex, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false, fog: false,
    });
    this.haloMesh = new THREE.InstancedMesh(haloGeo, this.haloMat, MAX_HALOS);
    this.haloMesh.frustumCulled = false;
    this.haloMesh.renderOrder = 6;
    this.haloMesh.visible = false;
    this.haloMesh.name = 'TrafficLightHalos';
    const hc = new THREE.Color();
    const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let k = 0; k < MAX_HALOS / 4; k++) {
      for (let j = 0; j < 4; j++) {
        const idx = k * 4 + j;
        this.haloMesh.setMatrixAt(idx, zeroM);
        if (j < 2) hc.setRGB(1.0, 0.92, 0.72); else hc.setRGB(1.0, 0.17, 0.1);
        this.haloMesh.setColorAt(idx, hc);
      }
    }
    this.haloMesh.instanceMatrix.needsUpdate = true;
    if (this.haloMesh.instanceColor) this.haloMesh.instanceColor.needsUpdate = true;
    this._haloDummy = new THREE.Object3D();
    this.group.add(this.haloMesh);

    // ---- Fish rendered through 3 InstancedMeshes + 1 glow Points batch ----
    this.fishMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.18, emissive: 0x1a1a22, emissiveIntensity: 0.22 });
    this.fishMeshes = {};
    for (const type of ['small', 'golden', 'special']) {
      const mesh = new THREE.InstancedMesh(getFishGeometry(type), this.fishMat, FISH_CAPS[type]);
      mesh.frustumCulled = false;
      mesh.name = `Fish-${type}`;
      this.group.add(mesh);
      this.fishMeshes[type] = mesh;
    }
    const glowPos = new Float32Array(MAX_GLOW * 3);
    const glowCol = new Float32Array(MAX_GLOW * 3);
    for (let i = 0; i < MAX_GLOW; i++) glowPos[i * 3 + 1] = -100;
    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute('position', new THREE.BufferAttribute(glowPos, 3));
    glowGeo.setAttribute('color', new THREE.BufferAttribute(glowCol, 3));
    const glowTex = makeGlowTexture(128, 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0.35)');
    this.fishGlow = new THREE.Points(glowGeo, new THREE.PointsMaterial({
      map: glowTex, size: 2.7, sizeAttenuation: true, transparent: true, opacity: 0.7,
      vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.fishGlow.frustumCulled = false;
    this.fishGlow.name = 'FishGlow';
    this.group.add(this.fishGlow);

    this.reset({ x: 2.4, z: 53, yaw: Math.PI });
  }

  reset(player) {
    for (const c of this.cars) { c.deactivate(); this.carPool.push(c); }
    this.cars.length = 0;
    for (const f of this.fish) f.deactivate();
    this.fish.length = 0;
    this.fishPool.length = 0;
    for (const p of this.powerups) p.deactivate();
    this.powerups.length = 0;
    for (const o of this.obstacles) o.deactivate();
    this.obstacles.length = 0;

    this.grace = 1.4;
    this.carTimer = 0.7;
    this.fishTimer = 1.8;
    this.powerupTimer = 5.5;
    this.hazardTimer = 3.0;
    this.runTime = 0;
    this.lastSpecialTime = -999;

    // Friendly opening row of fish straight ahead on the central avenue
    const p = player || { x: 2.4, z: 53, yaw: Math.PI };
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    for (let i = 0; i < 6; i++) {
      const d = 6.5 + i * 2.05;
      const type = i === 5 ? 'golden' : 'small';
      const f = this.fishPool.pop() || new GridFish();
      f.configure(type, p.x + fx * d, p.z + fz * d, FISH_TYPES[type].score, { y: i === 5 ? 1.0 : 0.95, facing: p.yaw + Math.PI });
      this.fish.push(f);
    }
    this._updateFishInstances(0, 0, null);
  }

  /* ------------------------------ spawning ---------------------------- */

  _pickCarType() {
    const d = this.difficulty;
    const cnt = {};
    for (const c of this.cars) if (c.active && !c.skidded) cnt[c.type] = (cnt[c.type] || 0) + 1;
    const options = [
      ['sedan', 0.38],
      ['taxi', 0.14],
      ['delivery', 0.11],
      ['suv', 0.14],
      ['moto', (cnt.moto || 0) >= 2 ? 0 : 0.12],
      ['truck', (cnt.truck || 0) >= 2 ? 0 : 0.085],
      ['ambulance', (cnt.ambulance || 0) >= 1 ? 0 : 0.045],
      ['firetruck', (cnt.firetruck || 0) >= 1 ? 0 : 0.035],
      ['bus', (cnt.bus || 0) >= 2 ? 0 : d.busChance],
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

  _laneClearForCar(edge, s, halfLen) {
    for (const c of this.cars) {
      if (!c.active || c.skidded) continue;
      if (c.edge === edge && c.mode === 'edge' && Math.abs(c.s - s) < halfLen + c.halfLength + 6.0) return false;
    }
    return true;
  }

  _trySpawnCar(player, overhead = false) {
    const type = this._pickCarType();
    const info = CAR_TYPE_INFO[type];
    const variant = randInt(0, info.variants - 1);
    const halfLen = HALF_LEN[type];
    const rMin = overhead ? 30 : 20;
    const rMax = overhead ? 92 : 62;
    for (let attempt = 0; attempt < 24; attempt++) {
      const pt = this.graph.pickPointNear(player.x, player.z, rMin, rMax, Math.random, (e, x, z) => {
        if (Math.hypot(x - player.x, z - player.z) < (overhead ? 28 : 19)) return false;
        for (const pu of this.powerups) if (pu.active && Math.hypot(pu.x - x, pu.z - z) < 5) return false;
        if (this.parkedCars) {
          for (const pc of this.parkedCars.list) if (!pc.taken && Math.hypot(pc.x - x, pc.z - z) < 8) return false;
        }
        if (this.playerVehicle && Math.hypot(this.playerVehicle.x - x, this.playerVehicle.z - z) < 9) return false;
        return true;
      }, halfLen + 3.2, 6);
      if (!pt) continue;
      if (!this._laneClearForCar(pt.edge, pt.s, halfLen)) continue;
      // Also keep some breathing room in Euclidean space from other cars
      let ok = true;
      for (const o of this.cars) {
        if (o.active && Math.hypot(o.x - pt.x, o.z - pt.z) < 8.5) { ok = false; break; }
      }
      if (!ok) continue;
      const car = this.carPool.pop() || new GridCar();
      car.configure({ type, variant, edge: pt.edge, s: pt.s, speed: rand(info.minSpeed, info.maxSpeed), graph: this.graph });
      this.group.add(car.group);
      this.cars.push(car);
      if (this.traffic) this.traffic.onCarSpawned(car);
      this._clearFishNear(pt.x, pt.z, halfLen + 2.8);
      return true;
    }
    return false;
  }

  _canPlaceFish(x, z) {
    if (Math.abs(x) > RING_OUTER + 2 || Math.abs(z) > RING_OUTER + 2) return false;
    for (const c of this.cars) {
      if (!c.active || c.skidded) continue;
      const dx = x - c.x;
      const dz = z - c.z;
      if (dx * dx + dz * dz > 64) continue;
      const cs = Math.cos(c.yaw);
      const sn = Math.sin(c.yaw);
      const lx = dx * cs - dz * sn;
      const lz = dx * sn + dz * cs;
      if (Math.abs(lx) < c.halfWidth + 1.5 && Math.abs(lz) < c.halfLength + 2.3) return false;
    }
    for (const o of this.obstacles) {
      if (!o.active) continue;
      const dx = x - o.gx;
      const dz = z - o.gz;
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

  _spawnFishAt(edge, s, type, y) {
    if (s < 1.5 || s > edge.length - 1.5) return false;
    this.graph.posOnEdge(edge, s, _pose);
    if (!this._canPlaceFish(_pose.x, _pose.z)) return false;
    const f = this.fishPool.pop() || new GridFish();
    f.configure(type, _pose.x, _pose.z, FISH_TYPES[type].score, { y, facing: _pose.yaw });
    this.fish.push(f);
    return true;
  }

  _pickFishEdge(player, span) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const pt = this.graph.pickPointNear(player.x, player.z, 14, 40, Math.random, null, span + 3, 4);
      if (!pt) continue;
      // keep the whole trail inside this edge
      const s0 = clamp(pt.s - span / 2, 2.5, pt.edge.length - 2.5 - span);
      if (s0 < 2.5 || s0 + span > pt.edge.length - 2.5) continue;
      return { edge: pt.edge, s0, dir: Math.random() < 0.78 ? 1 : -1 };
    }
    return null;
  }

  _trySpawnFishPattern(player) {
    const t = this.runTime;
    const step = 2.05;

    // Rare "fish king" trail
    if (t > 15 && t - this.lastSpecialTime > 22 && Math.random() < 0.55) {
      const span = 4 * step;
      const c = this._pickFishEdge(player, span);
      if (!c) return false;
      const types = ['small', 'small', 'special', 'small', 'small'];
      let any = false;
      for (let i = 0; i < 5; i++) {
        const ty = types[i];
        if (this._spawnFishAt(c.edge, c.s0 + c.dir * i * step, ty, ty === 'special' ? 1.5 : 0.95)) any = true;
      }
      if (any) this.lastSpecialTime = t;
      return any;
    }

    const roll = Math.random();
    let count;
    let spacing = step;
    let withGolden = false;
    if (roll < 0.34) {
      count = randInt(5, 7);
      withGolden = t > 6 && Math.random() < 0.42;
    } else if (roll < 0.64) {
      count = 4;
      withGolden = true;
    } else {
      count = 6;
      spacing = step + 0.4;
    }
    const span = (count - 1) * spacing + (withGolden ? spacing : 0);
    const c = this._pickFishEdge(player, span);
    if (!c) return false;
    let any = false;
    for (let i = 0; i < count; i++) {
      const ty = withGolden && i === count - 1 ? 'golden' : 'small';
      if (this._spawnFishAt(c.edge, c.s0 + c.dir * i * spacing, ty, ty === 'golden' ? 1.0 : 0.95)) any = true;
    }
    if (withGolden) this._spawnFishAt(c.edge, c.s0 + c.dir * count * spacing, 'golden', 1.0);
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
      const pt = this.graph.pickPointNear(player.x, player.z, 15, 40, Math.random, null, 3, 4);
      if (!pt) continue;
      const { x, z } = pt;
      if (Math.hypot(x - player.x, z - player.z) < 11) continue;
      let ok = true;
      for (const c of this.cars) {
        if (!c.active || c.skidded) continue;
        if ((c.edge === pt.edge && Math.abs(c.s - pt.s) < c.halfLength + 6) || Math.hypot(c.x - x, c.z - z) < 5.5) { ok = false; break; }
      }
      if (!ok) continue;
      for (const o of this.obstacles) if (o.active && Math.hypot(o.gx - x, o.gz - z) < 7) ok = false;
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

  _trySpawnHazard(player, overhead = false) {
    const d = this.difficulty;
    const type = Math.random() < 0.55 ? 'barrier' : 'cones';
    for (let attempt = 0; attempt < 20; attempt++) {
      const pt = this.graph.pickPointNear(player.x, player.z, 20, 50, Math.random, null, 4, 5);
      if (!pt) continue;
      const { x, z } = pt;
      if (Math.hypot(x - player.x, z - player.z) < 16) continue;
      let ok = true;
      for (const c of this.cars) {
        if (!c.active || c.skidded) continue;
        if ((c.edge === pt.edge && Math.abs(c.s - pt.s) < c.halfLength + 8) || Math.hypot(c.x - x, c.z - z) < 6.5) { ok = false; break; }
      }
      if (!ok) continue;
      for (const o of this.obstacles) if (o.active && Math.hypot(o.gx - x, o.gz - z) < 12) ok = false;
      if (!ok) continue;
      for (const pu of this.powerups) if (pu.active && Math.hypot(pu.x - x, pu.z - z) < 6) ok = false;
      if (!ok) continue;
      for (const f of this.fish) if (f.active && !f.collecting && Math.hypot(f.x - x, f.z - z) < 3) ok = false;
      if (!ok) continue;
      const speed = 1.7 + 0.5 * d.trafficSpeedMul;
      const ob = this.obstaclePool.pop() || new SpecialObstacle();
      ob.configureGridRoute(type, pt.edge, pt.s, speed, this.graph);
      this.group.add(ob.group);
      this.obstacles.push(ob);
      this._clearFishNear(x, z, 3.2);
      return true;
    }
    return false;
  }

  _clearFishNear(x, z, range) {
    const r2 = range * range;
    for (const f of this.fish) {
      if (f.active && !f.collecting) {
        const dx = f.x - x;
        const dz = f.z - z;
        if (dx * dx + dz * dz < r2) f.deactivate();
      }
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
        c.skid();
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
    const overhead = Boolean(activeEffects.overhead);
    const speedFactor = d.trafficSpeedMul;

    // ---- Traffic: per-edge car-following constraints (including turning cars) ----
    const groups = new Map();
    const addTo = (edgeId, car, s) => {
      let arr = groups.get(edgeId);
      if (!arr) { arr = []; groups.set(edgeId, arr); }
      arr.push({ car, s });
    };
    for (const c of this.cars) {
      if (!c.active || c.skidded) continue;
      if (c.mode === 'edge') addTo(c.edge.id, c, c.s);
      else {
        addTo(c.prevEdge.id, c, c.prevEdge.length + c.turnS);
        addTo(c.nextEdge.id, c, -(c.turn.length - c.turnS));
      }
    }
    const caps = new Map();
    for (const arr of groups.values()) {
      if (arr.length > 1) arr.sort((a, b) => a.s - b.s);
      for (let i = 0; i < arr.length; i++) {
        const cur = arr[i];
        if (cur.car.ignoreFollow) continue;
        let ahead = null;
        for (let j = i + 1; j < arr.length; j++) {
          if (arr[j].car !== cur.car) { ahead = arr[j]; break; }
        }
        if (!ahead) continue;
        const gap = ahead.s - ahead.car.halfLength - (cur.s + cur.car.halfLength);
        const cap = ahead.car.speed * clamp((gap - 2.4) / 7, 0.1, 1);
        const prev = caps.get(cur.car);
        if (!prev || gap < prev.gap) caps.set(cur.car, { cap, gap });
      }
    }
    for (const c of this.cars) {
      if (!c.active) continue;
      if (c.skidded) { c.update(dt, elapsed, speedFactor); continue; }
      const con = caps.get(c);
      let cap = con ? con.cap : Infinity;
      if (c.tmCap !== undefined && c.tmCap < cap) cap = c.tmCap;
      c.update(dt, elapsed, speedFactor, cap, con ? con.gap : Infinity);
    }
    // Despawn: only far away or well behind the rider (never pops in view)
    const fy = Math.sin(player.yaw || 0);
    const fz = Math.cos(player.yaw || 0);
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      const dx = c.x - player.x;
      const dz = c.z - player.z;
      const dist = Math.hypot(dx, dz);
      const behindDot = dx * fy + dz * fz;
      const moving = (player.speed || 0) > 2.5;
      const gone = !c.noDespawn && (overhead ? dist > 145 : dist > 105 || (moving && behindDot < -8 && dist > 56));
      if (!c.active || gone) {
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
        const carTarget = d.targetCars + (this.extraTarget || 0);
        if (n < carTarget && this.cars.length < MAX_CARS && this._trySpawnCar(player, overhead)) {
          // Fill up quickly when traffic is sparse, then settle to the phase rhythm
          const fill = n < carTarget * 0.7 ? 0.3 : 1;
          this.carTimer = d.spawnInterval * fill * rand(0.8, 1.2);
        } else this.carTimer = 0.35;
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
        f.deactivate();
        this.fish.splice(i, 1);
        this.fishPool.push(f);
      }
    }
    this._updateFishInstances(dt, elapsed, player);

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
        if (n < 3 && this._trySpawnHazard(player, overhead)) this.hazardTimer = rand(3.2, 5.0) / Math.max(0.2, d.hazardChance * 4.2);
        else this.hazardTimer = 0.9;
      }
    }
    for (const o of this.obstacles) {
      if (!o.active) continue;
      o.update(dt, elapsed);
    }
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      const dx = o.gx - player.x;
      const dz = o.gz - player.z;
      const dist = Math.hypot(dx, dz);
      const behindDot = dx * fy + dz * fz;
      const moving = (player.speed || 0) > 2.5;
      const gone = overhead ? dist > 145 : dist > 100 || (moving && behindDot < -8 && dist > 58);
      if (!o.active || gone) {
        o.deactivate();
        this.obstacles.splice(i, 1);
        this.obstaclePool.push(o);
      }
    }

    this._updateHalos(player, activeEffects);
    this._updateWetSpray(dt, player, activeEffects);
    this._updateShadows();
    this._updateWheels();
  }

  /* --------------------- night light halos & wet spray ------------------ */

  _updateHalos(player, ctx) {
    const mesh = this.haloMesh;
    if (!mesh) return;
    const night = ctx.night ?? 0;
    const on = ctx.halos !== false && night > 0.05;
    mesh.visible = on;
    if (!on) return;
    this.haloMat.opacity = Math.min(1, night * 0.95);
    const dummy = this._haloDummy;
    let i = 0;
    for (const c of this.cars) {
      if (!c.active) continue;
      if (i + 4 > MAX_HALOS) break;
      const isMoto = c.type === 'moto';
      const hw = c.halfWidth || 0.95;
      const hl = c.halfLength || 2.0;
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
      const off = isMoto ? 0 : hw * 0.56;
      const hy = isMoto ? 1.06 : Math.min(0.86, (c.height || 1.5) * 0.55);
      const ty = isMoto ? 0.96 : Math.min(0.92, (c.height || 1.5) * 0.55);
      // front pair (headlights)
      for (let k = 0; k < 2; k++) {
        const s = k === 0 ? -1 : 1;
        dummy.position.set(c.x + rx * off * s + fx * (hl + 0.12), hy, c.z + rz * off * s + fz * (hl + 0.12));
        dummy.rotation.set(0, c.yaw, 0);
        dummy.scale.set(isMoto ? 1.3 : 1.1, isMoto ? 1.05 : 0.82, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i++, dummy.matrix);
      }
      // rear pair (tail lights)
      for (let k = 0; k < 2; k++) {
        const s = k === 0 ? -1 : 1;
        dummy.position.set(c.x + rx * off * s - fx * (hl + 0.1), ty, c.z + rz * off * s - fz * (hl + 0.1));
        dummy.rotation.set(0, c.yaw + Math.PI, 0);
        dummy.scale.set(isMoto ? 0.9 : 0.8, isMoto ? 0.75 : 0.6, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i++, dummy.matrix);
      }
    }
    dummy.position.set(0, -50, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0.0001);
    dummy.updateMatrix();
    for (let k = i; k < MAX_HALOS; k++) mesh.setMatrixAt(k, dummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Rainy roads: AI cars kick up a fine spray behind their tyres. */
  _updateWetSpray(dt, player, ctx) {
    const wet = ctx.wet ?? 0;
    const fx = ctx.effects;
    if (!fx || wet < 0.3) return;
    let budget = 2;
    for (const c of this.cars) {
      if (budget <= 0) break;
      if (!c.active || c.speed < 3.2) continue;
      const dx = c.x - player.x, dz = c.z - player.z;
      if (dx * dx + dz * dz > 46 * 46) continue;
      if (Math.random() > dt * 6.5 * wet) continue;
      fx.tireSpray({ x: c.x, y: 0.05, z: c.z }, c.yaw, clamp(c.speed / 11, 0.5, 1.3));
      budget--;
    }
  }

  /* --------------------------- instanced rendering --------------------- */

  _updateFishInstances(dt, elapsed, player) {
    const dummy = this._dummy;
    const counts = { small: 0, golden: 0, special: 0 };
    const glowPos = this.fishGlow.geometry.attributes.position;
    const glowCol = this.fishGlow.geometry.attributes.color;
    let gi = 0;
    for (const f of this.fish) {
      if (!f.active) continue;
      const mesh = this.fishMeshes[f.type];
      const idx = counts[f.type];
      if (!mesh || idx >= FISH_CAPS[f.type]) continue;
      counts[f.type] = idx + 1;
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(f.pitch, f.yaw, f.roll);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      const style = FISH_STYLE[f.type];
      if (style.glow && gi < MAX_GLOW) {
        glowPos.setXYZ(gi, f.x, f.y + 0.12, f.z);
        const c = style.glow;
        glowCol.setXYZ(gi, ((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255);
        gi++;
      }
    }
    for (const type of ['small', 'golden', 'special']) {
      const mesh = this.fishMeshes[type];
      const n = counts[type];
      dummy.position.set(0, -50, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.0001);
      dummy.updateMatrix();
      for (let i = n; i < FISH_CAPS[type]; i++) mesh.setMatrixAt(i, dummy.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (let i = gi; i < MAX_GLOW; i++) glowPos.setXYZ(i, 0, -100, 0);
    glowPos.needsUpdate = true;
    glowCol.needsUpdate = true;
  }

  _updateShadows() {
    const dummy = this._dummy;
    let i = 0;
    for (const c of this.cars) {
      if (!c.active || c.skidded || i >= MAX_SHADOWS) continue;
      dummy.position.set(c.x, 0.049, c.z);
      dummy.rotation.set(0, c.yaw, 0);
      dummy.scale.set(c.halfWidth * 1.22, 1, c.halfLength * 1.03);
      dummy.updateMatrix();
      this.shadowMesh.setMatrixAt(i++, dummy.matrix);
    }
    for (const o of this.obstacles) {
      if (!o.active || i >= MAX_SHADOWS) continue;
      dummy.position.set(o.gx, 0.049, o.gz);
      dummy.rotation.set(0, o.gyaw, 0);
      dummy.scale.set(o.halfWidth * 1.15, 1, o.halfLength * 1.6);
      dummy.updateMatrix();
      this.shadowMesh.setMatrixAt(i++, dummy.matrix);
    }
    // Extra vehicles: drivable parked cars + the player's car
    const addExtraShadow = (v) => {
      if (!v || v.taken || v.active === false || i >= MAX_SHADOWS) return;
      dummy.position.set(v.x, 0.049 + (v.y || 0), v.z);
      dummy.rotation.set(0, v.yaw, 0);
      dummy.scale.set(v.halfWidth * 1.22, 1, v.halfLength * 1.03);
      dummy.updateMatrix();
      this.shadowMesh.setMatrixAt(i++, dummy.matrix);
    };
    if (this.playerVehicle) addExtraShadow(this.playerVehicle);
    if (this.parkedCars) for (const pc of this.parkedCars.list) addExtraShadow(pc);
    if (this.policeCars) for (const pc of this.policeCars) addExtraShadow(pc);
    for (let k = i; k < MAX_SHADOWS; k++) {
      dummy.position.set(0, -20, 0);
      dummy.scale.setScalar(0.001);
      dummy.updateMatrix();
      this.shadowMesh.setMatrixAt(k, dummy.matrix);
    }
    this.shadowMesh.instanceMatrix.needsUpdate = true;
  }

  _updateWheels() {
    const dummy = this._dummy;
    let i = 0;
    for (const c of this.cars) {
      if (!c.active) continue;
      const cy = Math.cos(c.yaw);
      const sy = Math.sin(c.yaw);
      const r = c.wheelRadius;
      for (const w of c.wheels) {
        if (i >= MAX_WHEELS) break;
        const lx = w[0];
        const lz = w[1];
        dummy.position.set(c.x + lx * cy + lz * sy, r + (c.group.position.y - 0.03), c.z - lx * sy + lz * cy);
        dummy.rotation.set(c.spin, c.yaw, 0, 'YXZ');
        dummy.scale.setScalar(r);
        dummy.updateMatrix();
        this.wheelMesh.setMatrixAt(i++, dummy.matrix);
      }
    }
    // Extra vehicles: drivable parked cars + the player's car
    const addExtraWheels = (v) => {
      if (!v || v.taken || v.active === false) return;
      const cy = Math.cos(v.yaw);
      const sy = Math.sin(v.yaw);
      const r = v.wheelRadius;
      const baseY = (v.y || 0) + 0.03;
      for (const w of v.wheels) {
        if (i >= MAX_WHEELS) return;
        dummy.position.set(v.x + w[0] * cy + w[1] * sy, r + baseY, v.z - w[0] * sy + w[1] * cy);
        dummy.rotation.set(v.spin || 0, v.yaw, 0, 'YXZ');
        dummy.scale.setScalar(r);
        dummy.updateMatrix();
        this.wheelMesh.setMatrixAt(i++, dummy.matrix);
      }
    };
    if (this.playerVehicle) addExtraWheels(this.playerVehicle);
    if (this.parkedCars) for (const pc of this.parkedCars.list) addExtraWheels(pc);
    if (this.policeCars) for (const pc of this.policeCars) addExtraWheels(pc);
    dummy.rotation.set(0, 0, 0, 'XYZ');
    dummy.position.set(0, -50, 0);
    dummy.scale.setScalar(0.0001);
    dummy.updateMatrix();
    for (let k = i; k < MAX_WHEELS; k++) this.wheelMesh.setMatrixAt(k, dummy.matrix);
    this.wheelMesh.instanceMatrix.needsUpdate = true;
  }

  /* ------------------------------- queries ---------------------------- */

  findCarCollision(px, pz, radius, skip = null) {
    for (const c of this.cars) {
      if (!c.active || c.skidded) continue;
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
      const dx = f.x - px;
      const dz = f.z - pz;
      if (dx * dx + dz * dz < rr * rr) found.push(f);
    }
    return found;
  }

  findPowerUpCollision(px, pz, radius = 1.75) {
    for (const p of this.powerups) {
      if (!p.active) continue;
      const dx = p.x - px;
      const dz = p.z - pz;
      if (dx * dx + dz * dz < radius * radius) return p;
    }
    return null;
  }
}
