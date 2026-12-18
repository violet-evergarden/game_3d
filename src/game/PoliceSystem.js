import * as THREE from 'three';
import { GridCar } from '../entities/GridCar.js';
import { clamp } from '../utils/math.js';

const MAX_LIGHT_CARS = 12;

/**
 * Wanted-level police response: police cruisers spawn near the player and
 * chase them along the road graph (greedy road routing toward the player),
 * ramming them on contact. Red/blue roof lights flash via a single InstancedMesh
 * and a wailing siren loop fades in with proximity.
 */
export class PoliceSystem {
  constructor(scene, spawnSystem, game) {
    this.game = game;
    this.spawn = spawnSystem;
    this.graph = spawnSystem.graph;
    this.group = new THREE.Group();
    this.group.name = 'Police';
    scene.add(this.group);
    this.cars = [];
    this.pool = [];
    this.spawnTimer = 0;
    this.nearest = Infinity;

    const geo = new THREE.BoxGeometry(0.36, 0.15, 0.27);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.lightMesh = new THREE.InstancedMesh(geo, mat, MAX_LIGHT_CARS * 2);
    this.lightMesh.frustumCulled = false;
    this.lightMesh.name = 'PoliceLights';
    this.group.add(this.lightMesh);
    this._dummy = new THREE.Object3D();
    this._col = new THREE.Color();
  }

  reset() {
    for (const c of this.cars) this._retire(c);
    this.cars.length = 0;
    this.spawnTimer = 0;
    this.nearest = Infinity;
    this._updateLights(0);
    this.game.audio.setSiren(false, 0);
  }

  _retire(c) {
    const i = this.cars.indexOf(c);
    if (i >= 0) this.cars.splice(i, 1);
    c.deactivate();
    this.pool.push(c);
  }

  _spawn(player, stars) {
    for (let attempt = 0; attempt < 10; attempt++) {
      const pt = this.graph.pickPointNear(player.x, player.z, 28, 54, Math.random, (e, x, z) => {
        const d = Math.hypot(x - player.x, z - player.z);
        if (d < 26) return false;
        // spawn on lanes whose direction of travel actually leads toward the player
        const to = e.toNode;
        if (!to || Math.hypot(to.x - player.x, to.z - player.z) > d - 4) return false;
        if (this.spawn.parkedCars && this.spawn.parkedCars.hitTest(x, z, 6)) return false;
        return true;
      }, 4.5, 5);
      if (!pt) continue;
      if (this.cars.some((c) => c.active && Math.hypot(c.x - pt.x, c.z - pt.z) < 11)) continue;
      const car = this.pool.pop() || new GridCar();
      car.configure({
        type: 'police', variant: 0, edge: pt.edge, s: pt.s, speed: 7, graph: this.graph,
        chooser: (e) => this._chooseEdge(e, player),
      });
      car.spent = false;
      car.leaveT = 0;
      car.baseSpeed = 6.9 + 0.5 * stars;
      this.group.add(car.group);
      this.cars.push(car);
      return true;
    }
    return false;
  }

  /** Greedy routing: at every node pick the outgoing lane that gets closest to the target. */
  _chooseEdge(edge, target) {
    const outs = edge.toNode.out;
    // When close to the target, cruisers may swing around (U-turn) at an
    // intersection so they can come back on the correct lane instead of
    // endlessly orbiting the block on the opposite side of the street.
    const here = Math.hypot(edge.x1 - target.x, edge.z1 - target.z);
    const allowUturn = edge.kind === 'grid' && here < 36;
    let best = null;
    let bd = Infinity;
    for (let i = 0; i < outs.length; i++) {
      const o = outs[i];
      const uTurn = o.physId === edge.physId;
      if (uTurn && !allowUturn) continue;
      if (edge.kind === 'ring' && o.kind === 'ring' && o.laneIndex !== edge.laneIndex) continue;
      if (edge.kind === 'connector' && edge.outbound && o.kind === 'connector') continue;
      let ex;
      let ez;
      if (o.linear) {
        ex = o.x0 + (o.x1 - o.x0) * 0.55;
        ez = o.z0 + (o.z1 - o.z0) * 0.55;
      } else {
        const am = (o.a0 + o.a1) / 2;
        ex = Math.cos(am) * o.r;
        ez = -Math.sin(am) * o.r;
      }
      let d = Math.hypot(ex - target.x, ez - target.z);
      if (uTurn) d += 2.5; // prefer a normal turn when it is about as good
      d += (o.id.length % 4) * 0.15; // tiny deterministic tie-break
      if (d < bd) { bd = d; best = o; }
    }
    return best || this.graph.pickNext(edge);
  }

  update(dt, elapsed, player, stars) {
    const target = stars > 0 ? Math.min(4, stars) : 0;
    let active = 0;
    for (const c of this.cars) if (c.active && !c.spent) active++;
    this.spawnTimer -= dt;
    if (target > 0 && active < target && this.spawnTimer <= 0) {
      if (this._spawn(player, stars)) this.spawnTimer = 1.15;
      else this.spawnTimer = 0.45;
    }

    let nearest = Infinity;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (!c.active) { this.cars.splice(i, 1); this.pool.push(c); continue; }
      const dist = Math.hypot(c.x - player.x, c.z - player.z);
      if (!c.spent) {
        if (dist < nearest) nearest = dist;
        // Urgency: faster when close, faster with higher wanted level, slower against a getaway car
        c.baseSpeed = (6.8 + 0.55 * stars) * (dist < 24 ? 1.1 : 1) * (player.mode === 'car' ? 0.9 : 1);
        c.update(dt, elapsed, 1);
        // Contact with the player
        if (c.active && !c.skidded) {
          const hitPlayer = dist < 3.0 && c.collidesCircle(player.x, player.z, 1.35);
          const rammedByPlayer = player.mode === 'car' && this.game.vehicle && Math.abs(this.game.vehicle.speed) > 4.5 && dist < 3.2;
          if (hitPlayer || rammedByPlayer) {
            if (rammedByPlayer && !hitPlayer) this.game._onPlayerRamsPolice(c);
            else this.game._onPoliceHitPlayer(c);
            c.skid();
            c.spent = true;
            continue;
          }
        }
        if (stars === 0) {
          c.leaveT += dt;
          if (dist > 42 || c.leaveT > 9) { this._retire(c); continue; }
        } else if (dist > 140) {
          this._retire(c);
          continue;
        }
      } else {
        c.update(dt, elapsed, 1);
      }
    }
    this.nearest = nearest;
    this._updateLights(elapsed);
    this.game.audio.setSiren(target > 0 && nearest < 80, clamp(1 - nearest / 60, 0, 1));
  }

  _updateLights(elapsed) {
    const dummy = this._dummy;
    const col = this._col;
    let i = 0;
    const flashOn = Math.sin(elapsed * 15) > 0;
    for (const c of this.cars) {
      if (!c.active || i + 1 >= MAX_LIGHT_CARS * 2) continue;
      const cy = Math.cos(c.yaw);
      const sy = Math.sin(c.yaw);
      const gy = 0.03;
      for (let k = 0; k < 2; k++) {
        const lx = k === 0 ? -0.22 : 0.22;
        const lz = -0.12;
        dummy.position.set(c.x + lx * cy + lz * sy, 1.66 + gy, c.z - lx * sy + lz * cy);
        dummy.rotation.set(0, c.yaw, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        this.lightMesh.setMatrixAt(i, dummy.matrix);
        const lit = k === 0 ? flashOn : !flashOn;
        if (k === 0) col.setHex(lit ? 0xff2d1f : 0x4a0c08);
        else col.setHex(lit ? 0x2f7bff : 0x0a1f52);
        this.lightMesh.setColorAt(i, col);
        i++;
      }
    }
    dummy.position.set(0, -50, 0);
    dummy.scale.setScalar(0.0001);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    for (let k = i; k < MAX_LIGHT_CARS * 2; k++) this.lightMesh.setMatrixAt(k, dummy.matrix);
    this.lightMesh.instanceMatrix.needsUpdate = true;
    if (this.lightMesh.instanceColor) this.lightMesh.instanceColor.needsUpdate = true;
  }
}
