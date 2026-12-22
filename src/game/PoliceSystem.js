import * as THREE from 'three';
import { GridCar } from '../entities/GridCar.js';
import { clamp } from '../utils/math.js';
import { GeometryBatch } from '../utils/three.js';
import { groundHeightAt } from './walkArea.js';
import { SpikeStrips } from './SpikeStrips.js';
import { canSeePlayer, searchScatterPoint, countWitnessesWeighted, pedestrianPos, WITNESS_TIERS } from './PoliceVision.js';

const MAX_LIGHT_CARS = 12;

/**
 * Wanted-level police response with a proper behaviour loop:
 *  - patrol cruisers roam the streets even at 0 stars;
 *  - on a wanted level, nearby patrols convert to chasers + backup spawns
 *    (up to 4 cars, faster & bolder at higher stars);
 *  - greedy lane routing (with U-turns near the player) and ramming contact;
 *  - 4.10: cruisers need line of sight (PoliceVision.js) to spot the player; the
 *    last-seen point only refreshes while spotted, and when the player is out
 *    of view (hidden, disguised or behind buildings) chasers search that spot;
 *  - 4.11: spotting also needs the player inside the cruiser's forward vision
 *    cone beyond 9 m; searching cruisers orbit rotating waypoints around the
 *    last-seen spot (`searchWanderPoint`), and backup spawns centre on the
 *    last-seen spot when the player is far away (no spawn / retire churn);
 *  - 4.13: searching squads spread over inner / middle / outer rings inside the
 *    search circle (`searchScatterPoint`), and crimes witnessed by pedestrians
 *    trigger `witnessReport` (refresh the last-seen spot / search circle,
 *    reset orbit waypoints and speed up the next backup spawn);
 *  - 4.15: witness reports are distance-tiered — close witnesses (≤ 7 m) speed
 *    backup spawns more (≤ 0.25 s), add a small capped heat nudge while wanted,
 *    flee longer (3.2 s) and toast 「目击者报警！」; far-only witnesses (≤ 14 m)
 *    use 0.35 s / 2.4 s and toast 「有人报警！」;
 *  - roadblocks are set up ahead of the player at 3+ stars;
 *  - spike strips (`this.spikes`, SpikeStrips.js) are dropped ahead of the player at 3+ stars;
 *  - changing vehicles while wanted briefly fools them (disguise).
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
    this.lastSeen = { x: 0, z: 0 };
    this._target = { x: 0, z: 0 };
    this.blockades = [];
    this.blockadeTimer = 0;
    this.searching = false;
    this._wasHidden = false;
    this.spotted = false;
    this.nearestPlayer = Infinity;
    this._wasWanted = false;
    this._witnessToastT = -9;
    this._inWitnessReport = false;

    const geo = new THREE.BoxGeometry(0.36, 0.15, 0.27);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.lightMesh = new THREE.InstancedMesh(geo, mat, MAX_LIGHT_CARS * 2);
    this.lightMesh.frustumCulled = false;
    this.lightMesh.name = 'PoliceLights';
    this.group.add(this.lightMesh);
    this._dummy = new THREE.Object3D();
    this._col = new THREE.Color();
    // 4.4: spike strips (deployed ahead of the player at 3+ stars)
    this.spikes = new SpikeStrips(game);
  }

  reset() {
    // iterate copies: _retire / _removeBlockade splice the live arrays
    for (const c of [...this.cars]) this._retire(c);
    this.cars.length = 0;
    this.spawnTimer = 0;
    this.nearest = Infinity;
    this.nearestPlayer = Infinity;
    this._witnessToastT = -9;
    this._inWitnessReport = false;
    this.searching = false;
    this.spotted = false;
    this._wasWanted = false;
    this._wasHidden = false;
    this.lastSeen.x = 0;
    this.lastSeen.z = 0;
    for (const b of [...this.blockades]) this._removeBlockade(b);
    this.blockades.length = 0;
    this.blockadeTimer = 0;
    this.spikes?.clear();
    this.patrolTarget = this.patrolTarget || 2;
    this._updateLights(0);
    this.game.audio.setSiren(false, 0);
  }

  _retire(c) {
    const i = this.cars.indexOf(c);
    if (i >= 0) this.cars.splice(i, 1);
    c.chooser = null;
    c.searchOffset = null;
    c.searchT = 0;
    c.deactivate();
    this.pool.push(c);
  }

  _spawn(player, stars, patrol = false) {
    const far = this.game._disguiseT > 0;
    const rMin = patrol ? 34 : far ? 48 : 28;
    const rMax = patrol ? 74 : far ? 82 : 54;
    // 4.11: while searching with the player far from the last-seen spot, spawn
    // backup around that spot instead of the player (avoids instant retire churn).
    const farFromSeen = !patrol && this.searching
      && Math.hypot(player.x - this.lastSeen.x, player.z - this.lastSeen.z) > 80;
    const center = farFromSeen ? this.lastSeen : player;
    for (let attempt = 0; attempt < 12; attempt++) {
      const pt = this.graph.pickPointNear(center.x, center.z, rMin, rMax, Math.random, (e, x, z) => {
        const d = Math.hypot(x - center.x, z - center.z);
        if (d < 26) return false;
        if (!patrol) {
          // see the target (last seen spot when hidden) — spawn on lanes heading toward them
          const tx = this._target.x, tz = this._target.z;
          const to = e.toNode;
          if (!to || Math.hypot(to.x - tx, to.z - tz) > d - 4) return false;
        }
        if (this.spawn.parkedCars && this.spawn.parkedCars.hitTest(x, z, 6)) return false;
        return true;
      }, 4.5, 5);
      if (!pt) continue;
      if (this.cars.some((c) => c.active && Math.hypot(c.x - pt.x, c.z - pt.z) < 10)) continue;
      const car = this.pool.pop() || new GridCar();
      car.configure({
        type: 'police', variant: 0, edge: pt.edge, s: pt.s, speed: patrol ? 5.6 : 7, graph: this.graph,
        chooser: patrol ? null : (e) => this._chooseEdge(e, car.searchOffset || this._target),
      });
      car.patrol = patrol;
      car.spent = false;
      car.leaveT = 0;
      car.baseSpeed = patrol ? 5.4 : 6.9 + 0.5 * stars;
      car.searchT = 0;
      car.searchOffset = null;
      this.group.add(car.group);
      this.cars.push(car);
      return car;
    }
    return null;
  }

  /** Make sure a car is driven by the chasing brain (used when converting patrols). */
  _setChaser(car) {
    if (!car.chooser) {
      car.chooser = (e) => this._chooseEdge(e, car.searchOffset || this._target);
      car.patrol = false;
      car.spent = false;
      car.leaveT = 0;
      car.searchOffset = null;
      if (car.searchT === undefined) car.searchT = 0;
    }
  }

  /** Greedy routing: at every node pick the outgoing lane that gets closest to the target. */
  _chooseEdge(edge, target) {
    const outs = edge.toNode.out;
    const here = Math.hypot(edge.x1 - target.x, edge.z1 - target.z);
    const allowUturn = (edge.kind === 'grid' || edge.kind === 'outer') && here < 36;
    // While searching (player hidden) the cruising speed drops; also jitter the pick now and then
    if (this.searching && here < 12 && Math.random() < 0.28) return this.graph.pickNext(edge);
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
      if (uTurn) d += 2.5;
      d += (o.id.length % 4) * 0.15;
      if (d < bd) { bd = d; best = o; }
    }
    return best || this.graph.pickNext(edge);
  }

  /* ------------------------------ roadblocks ------------------------------ */
  _makeBlockadeMesh(yaw) {
    const g = new THREE.Group();
    const b = new GeometryBatch();
    const orange = new THREE.MeshStandardMaterial({ color: 0xff8a2a, roughness: 0.6 });
    const white = new THREE.MeshStandardMaterial({ color: 0xfff6e8, roughness: 0.6 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2b3445, roughness: 0.6 });
    for (let i = 0; i < 8; i++) {
      b.addBox(0.82, 0.62, 0.16, i % 2 ? white : orange, { pos: [-2.87 + i * 0.82, 0.95, 0] });
      b.addBox(0.82, 0.26, 0.14, i % 2 ? orange : white, { pos: [-2.87 + i * 0.82, 0.46, 0] });
    }
    for (const sx of [-3.2, 0, 3.2]) b.addBox(0.16, 1.25, 0.16, dark, { pos: [sx, 0.64, 0] });
    const body = b.build({ castShadow: true, receiveShadow: false, name: 'Blockade' });
    g.add(body);
    // traffic cones
    const cones = new GeometryBatch();
    for (const sx of [-4.2, -2.2, 2.2, 4.2]) {
      cones.addCylinder(0.05, 0.3, 0.72, orange, { pos: [sx, 0.38, 0.5], segments: 10 });
      cones.addCylinder(0.13, 0.19, 0.2, white, { pos: [sx, 0.42, 0.5], segments: 10 });
      cones.addBox(0.56, 0.06, 0.56, dark, { pos: [sx, 0.05, 0.5] });
    }
    g.add(cones.build({ castShadow: true, receiveShadow: false, name: 'BlockadeCones' }));
    // warning beacons
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffb020, toneMapped: false });
    for (const sx of [-3.2, 3.2]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), beaconMat);
      lamp.position.set(sx, 1.45, 0);
      g.add(lamp);
    }
    g.rotation.y = yaw;
    return g;
  }

  _spawnBlockade() {
    if (this.blockades.length >= 2) return;
    const p = this.game.player;
    const tx = this._target.x, tz = this._target.z;
    const pt = this.graph.pickPointNear(tx, tz, 34, 58, Math.random, (e, x, z) => {
      if (!e.linear) return false;
      if (Math.hypot(x - p.x, z - p.z) < 26) return false;
      if (this.cars.some((c) => c.active && Math.hypot(c.x - x, c.z - z) < 8)) return false;
      for (const b of this.blockades) if (Math.hypot(b.x - x, b.z - z) < 20) return false;
      return true;
    }, 4, 6);
    if (!pt) return;
    const pose = this.graph.posOnEdge(pt.edge, pt.s, { x: 0, z: 0, yaw: 0 });
    const yaw = pose.yaw + Math.PI / 2;
    const mesh = this._makeBlockadeMesh(yaw);
    const gy = groundHeightAt(pose.x, pose.z);
    mesh.position.set(pose.x, gy + 0.02, pose.z);
    this.group.add(mesh);
    const b = { x: pose.x, z: pose.z, yaw, mesh, age: 0 };
    this.blockades.push(b);
    this.game.hud.toast({ title: '前方设有路障！', sub: '警察在前面的路口设了卡——绕路或冲过去', icon: 'warn', variant: 'wanted', duration: 2200 });
  }

  _removeBlockade(b) {
    if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
    const i = this.blockades.indexOf(b);
    if (i >= 0) this.blockades.splice(i, 1);
  }

  _updateBlockades(dt, hidden) {
    const p = this.game.player;
    const v = this.game.vehicle;
    for (let i = this.blockades.length - 1; i >= 0; i--) {
      const b = this.blockades[i];
      b.age += dt;
      if (b.age > 24 || this.game.wantedStars === 0) { this._removeBlockade(b); continue; }
      if (hidden) continue;
      // collision with the player
      const dx = p.x - b.x, dz = p.z - b.z;
      const cs = Math.cos(b.yaw), sn = Math.sin(b.yaw);
      const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      const halfW = 4.6, halfD = 0.6;
      const ex = Math.max(Math.abs(lx) - halfW, 0), ez = Math.max(Math.abs(lz) - halfD, 0);
      if (Math.hypot(ex, ez) < 0.95) {
        if (p.mode === 'car' && v) {
          if (Math.abs(v.speed) > 3 && this.game.elapsed - (this.game._carHitCd.get('blockade') || -9) > 1.2) {
            this.game._carHitCd.set('blockade', this.game.elapsed);
            const dmg = 12 + Math.min(18, Math.abs(v.speed) * 1.2);
            v.speed *= -0.35;
            v.velYaw = v.yaw;
            v.shakeT = 0.6;
            this.game.cameraCtrl.addShake(0.8);
            this.game.audio.sfxCrash();
            this.game.effects.crash(new THREE.Vector3(b.x, 0.9, b.z));
            this.game._damageVehicle(dmg);
            this.game._floaterWorld({ text: '撞上路障！', variant: 'danger', world: new THREE.Vector3(b.x, 1.3, b.z), lift: 1.2 });
            this._removeBlockade(b);
          }
        } else if (p.invulnerable <= 0 && this.game.elapsed - (this.game._carHitCd.get('blockade') || -9) > 1.2) {
          this.game._carHitCd.set('blockade', this.game.elapsed);
          this.game._onPoliceHitPlayer({ x: b.x - dx * 1.4, z: b.z - dz * 1.4, yaw: Math.atan2(dx, dz) });
        }
      }
    }
  }

  update(dt, elapsed, player, stars) {
    const hidden = Boolean(player.inside);
    const disguised = (this.game._disguiseT || 0) > 0;
    const wanted = stars > 0;

    // 4.10: any active cruiser (patrolling or chasing) that isn't wrecked can
    // spot the player — needs open air, sight range and an unobstructed LOS.
    let rawSpotted = false;
    if (wanted && !hidden && !disguised) {
      for (let i = 0; i < this.cars.length; i++) {
        const c = this.cars[i];
        if (!c.active || c.spent) continue;
        if (canSeePlayer({ copX: c.x, copZ: c.z, copYaw: c.yaw, playerX: player.x, playerZ: player.z, stars, hidden, disguised })) {
          rawSpotted = true;
          break;
        }
      }
    }
    // A fresh wanted episode seeds the last-seen point at the crime scene
    // (the player's position) unless a cruiser already has eyes on them.
    if (wanted && !this._wasWanted && !rawSpotted) {
      this.lastSeen.x = player.x;
      this.lastSeen.z = player.z;
    }
    this._wasWanted = wanted;
    this.spotted = wanted && !hidden && !disguised && rawSpotted;
    // Only refresh the last-seen point while actually spotted; hidden,
    // disguised or out-of-view keeps the previous spot frozen.
    if (this.spotted) {
      this.lastSeen.x = player.x;
      this.lastSeen.z = player.z;
    }
    if (hidden && !this._wasHidden && wanted) {
      this.searching = true;
    }
    this._wasHidden = hidden;
    // Searching whenever the player is not in sight: cruisers head for the
    // last-seen spot, slow down and wander around it (see _chooseEdge).
    this.searching = wanted && (hidden || !this.spotted);
    const offSight = hidden || !this.spotted;
    this._target.x = offSight ? this.lastSeen.x : player.x;
    this._target.z = offSight ? this.lastSeen.z : player.z;

    let target = stars > 0 ? Math.min(4, stars) : 0;
    if (disguised && target > 1) target -= 1;
    const patrolTarget = this.patrolTarget || 2;

    // count chasers & total active
    let chasers = 0, active = 0;
    for (const c of this.cars) {
      if (!c.active) continue;
      active++;
      if (!c.spent && c.chooser) chasers++;
    }
    // convert nearby patrol cruisers into chasers first
    if (chasers < target) {
      const cands = this.cars.filter((c) => c.active && !c.spent && !c.chooser)
        .sort((a, b) => Math.hypot(a.x - this._target.x, a.z - this._target.z) - Math.hypot(b.x - this._target.x, b.z - this._target.z));
      for (const c of cands) {
        if (chasers >= target) break;
        if (Math.hypot(c.x - this._target.x, c.z - this._target.z) < 90) {
          this._setChaser(c);
          chasers++;
          this.game.audio.sfxWanted?.();
        }
      }
    }
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      if (chasers < target) {
        if (this._spawn(player, stars, false)) { this.spawnTimer = target >= 3 ? 0.9 : 1.15; chasers++; active++; }
        else this.spawnTimer = 0.45;
      } else if (target === 0 && active < patrolTarget) {
        if (this._spawn(player, 0, true)) { this.spawnTimer = 2.4; active++; }
        else this.spawnTimer = 1.2;
      } else this.spawnTimer = 0.6;
    }
    // roadblocks at 3+ stars
    if (stars >= 3 && !hidden) {
      this.blockadeTimer -= dt;
      if (this.blockadeTimer <= 0) {
        this.blockadeTimer = 12 + Math.random() * 6;
        this._spawnBlockade();
      }
    }
    this._updateBlockades(dt, hidden);
    // 4.4: spike strips — age, player-car hit test, deployment (3+ stars)
    this.spikes?.update(dt, elapsed);

    let nearest = Infinity;
    let nearestPlayer = Infinity;
    let chaserOrdinal = 0;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (!c.active) { this.cars.splice(i, 1); this.pool.push(c); continue; }
      const dist = Math.hypot(c.x - this._target.x, c.z - this._target.z);
      if (c.chooser) {
        // chaser
        if (!c.spent) {
          const chaserIndex = chaserOrdinal++;
          if (dist < nearest) nearest = dist;
          const playerDist = Math.hypot(c.x - player.x, c.z - player.z);
          if (playerDist < nearestPlayer) nearestPlayer = playerDist;
          // 4.13: while searching, spread the squad over rings inside the search circle
          if (this.searching) {
            c.searchT = (c.searchT || 0) - dt;
            if (!c.searchOffset || c.searchT <= 0) {
              c.searchOffset = searchScatterPoint(this.lastSeen, {
                index: chaserIndex, elapsed, searchRadius: this.game.wantedSearch?.radius || 22,
              });
              c.searchT = 2.8;
            }
          } else {
            c.searchOffset = null;
            c.searchT = 0;
          }
          const urgency = this.searching ? 0.58 : (stars >= 4 ? 1.14 : dist < 24 ? 1.1 : 1.0);
          c.baseSpeed = (6.8 + 0.55 * stars) * urgency * (player.mode === 'car' ? 0.9 : 1);
          c.update(dt, elapsed, 1);
          if (c.active && !c.skidded && !hidden && !disguised) {
            const realDist = Math.hypot(c.x - player.x, c.z - player.z);
            const hitPlayer = realDist < 3.0 && c.collidesCircle(player.x, player.z, 1.35);
            const rammedByPlayer = player.mode === 'car' && this.game.vehicle && Math.abs(this.game.vehicle.speed) > 4.5 && realDist < 3.2;
            if (hitPlayer || rammedByPlayer) {
              if (rammedByPlayer && !hitPlayer) this.game._onPlayerRamsPolice(c);
              else this.game._onPoliceHitPlayer(c);
              c.skid();
              c.spent = true;
              continue;
            }
          } else if (c.active && !c.skidded && disguised && !hidden) {
            // disguised: only collide if very close (they haven't recognised you yet)
            const realDist = Math.hypot(c.x - player.x, c.z - player.z);
            if (realDist < 1.8 && c.collidesCircle(player.x, player.z, 1.2)) {
              this.game._onPoliceHitPlayer(c);
              c.skid();
              c.spent = true;
              continue;
            }
          }
          if (stars === 0) {
            c.leaveT += dt;
            if (dist > 46 || c.leaveT > 9) { this._retire(c); continue; }
          } else if (dist > 150) {
            this._retire(c);
            continue;
          }
        } else {
          c.update(dt, elapsed, 1);
          if (!c.active) { this.cars.splice(i, 1); this.pool.push(c); }
        }
      } else {
        // patrol cruiser
        c.update(dt, elapsed, 1);
        // Give up patrol duty when the player is far away or interior
        const playerDist = Math.hypot(c.x - player.x, c.z - player.z);
        if (playerDist > 120 || hidden) {
          c.leaveT = (c.leaveT || 0) + dt;
          if (c.leaveT > 6) { this._retire(c); continue; }
        } else c.leaveT = 0;
      }
    }
    this.nearest = nearest;
    this.nearestPlayer = nearestPlayer;
    this._updateLights(elapsed);
    // 4.0: red / blue strobe flare particles on nearby cruisers
    const fx = this.game.effects;
    if (fx && fx.policeFlash && nearest < 46) {
      this._flashFxT = (this._flashFxT || 0) - dt;
      if (this._flashFxT <= 0) {
        this._flashFxT = 0.24;
        const red = Math.sin(elapsed * 15) > 0;
        for (const c of this.cars) {
          if (!c.active) continue;
          if (Math.hypot(c.x - this.game.player.x, c.z - this.game.player.z) < 38) fx.policeFlash({ x: c.x, y: 1.72, z: c.z }, red);
        }
      }
    }
    const sirenOn = stars > 0 && nearestPlayer < 85;
    this.game.audio.setSiren(sirenOn, clamp(1 - nearestPlayer / 60, 0, 1));
  }

  /**
   * 4.13/4.15: a crime was committed at (x, z). When at least one pedestrian
   * is within 14 m (not hidden / inside), refresh the last-seen spot and the
   * active search circle to the crime scene, reset orbit waypoints so chasers
   * re-scatter around it, speed up the next backup spawn (≤ 0.25 s with a
   * close witness ≤ 7 m, else ≤ 0.35 s), make nearby witnesses flee, nudge
   * heat slightly for close witnesses while wanted (capped below the next star
   * threshold) and toast (throttled to one per 2.5 s; 「目击者报警！」 when a
   * close witness saw it, 「有人报警！」 for far-only witnesses). Returns true
   * when a witness report was filed.
   */
  witnessReport(x, z) {
    if (this._inWitnessReport) return false;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const g = this.game;
    if (!(Number(g?.wantedStars) > 0)) return false;
    const peds = g.pedestrians?.list || (Array.isArray(g.pedestrians) ? g.pedestrians : []);
    const stats = countWitnessesWeighted(x, z, peds, {
      radius: WITNESS_TIERS.FAR_RADIUS,
      closeRadius: WITNESS_TIERS.CLOSE_RADIUS,
    });
    if (stats.total <= 0) return false;
    const close = stats.close > 0;
    this.lastSeen.x = x;
    this.lastSeen.z = z;
    if (g.wantedSearch && g.wantedSearch.active) {
      g.wantedSearch.x = x;
      g.wantedSearch.z = z;
    }
    if (!this.spotted) {
      this.searching = true;
      for (const c of this.cars) {
        if (c && c.chooser && !c.spent) {
          c.searchOffset = null;
          c.searchT = 0;
        }
      }
    }
    this.spawnTimer = Math.min(Number.isFinite(this.spawnTimer) ? this.spawnTimer : 1, close ? 0.25 : 0.35);
    // 4.15: nearby witnesses scatter from the crime scene (hidden / inside skipped).
    const r2 = WITNESS_TIERS.FAR_RADIUS * WITNESS_TIERS.FAR_RADIUS;
    const cr2 = WITNESS_TIERS.CLOSE_RADIUS * WITNESS_TIERS.CLOSE_RADIUS;
    for (const ped of peds) {
      const pos = pedestrianPos(ped);
      if (!pos) continue;
      const dx = pos.x - x;
      const dz = pos.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 > r2) continue;
      const prev = Number.isFinite(ped.fleeT) ? ped.fleeT : 0;
      ped.fleeT = Math.max(prev, d2 <= cr2 ? 3.2 : 2.4);
    }
    // 4.15: close witnesses while already wanted add a small heat nudge (max
    // +0.15), capped at 0.01 below the next star threshold so it can never
    // escalate the star rating. The _inWitnessReport guard breaks the
    // addHeat → witnessReport recursion.
    const starsNow = Math.floor(Number(g.wantedStars));
    if (close && starsNow > 0 && starsNow < 5) {
      const curHeat = Number.isFinite(g.heat) ? g.heat : starsNow;
      const capHeat = starsNow + 1 - 0.01;
      const add = Math.min(0.15, capHeat - curHeat);
      const addHeat = typeof g._addHeat === 'function'
        ? (amount, label) => g._addHeat(amount, label)
        : (typeof g.wanted?.addHeat === 'function' ? (amount, label) => g.wanted.addHeat(amount, label) : null);
      if (add > 1e-6 && addHeat) {
        this._inWitnessReport = true;
        try {
          // Empty label: the nudge is silent — the witness toast narrates the report
          // (a label would also pop a separate 「通缉热度 +0.15」 info toast).
          addHeat(add, '');
        } finally {
          this._inWitnessReport = false;
        }
      }
    }
    const now = Number.isFinite(g.elapsed) ? g.elapsed : 0;
    const lastToast = Number.isFinite(this._witnessToastT) ? this._witnessToastT : -Infinity;
    if (now - lastToast > 2.5) {
      this._witnessToastT = now;
      g.hud?.toast?.({
        title: close ? '目击者报警！' : '有人报警！',
        sub: '路人看到了你的行为，警察正赶往现场——躲进建筑或离开视线',
        icon: 'info', variant: 'wanted', duration: 2000,
      });
    }
    return true;
  }

  /** 4.4: active (untriggered) spike strips for radar markers / HUD: [{ x, z }]. */
  radarSpikes() {
    return this.spikes ? this.spikes.radarInfo() : [];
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
