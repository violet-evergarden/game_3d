import * as THREE from 'three';
import { makeCarMesh } from '../entities/DriveCar.js';
import { getParkedBikeGeometry, bikePropMat } from '../entities/ParkedBike.js';
import { getWheelGeometry } from '../entities/TrafficCar.js';
import { bikeType } from './BikeTypes.js';
import { groundHeightAt, isCityWalkable } from './walkArea.js';
import { clamp, damp, wrapAngle } from '../utils/math.js';

/**
 * Pelican City Ride 4.0 — the city race league.
 *
 * Six fully playable races with AI rivals, live ranking, timers and rewards:
 *   ring_circuit   环岛竞速     — full lap of the ring boulevard
 *   city_sprint    城市穿梭赛   — grid-street sprint
 *   bike_stunt     自行车特技赛 — tight park slalom (bike only)
 *   car_grand_prix 汽车竞速     — city block circuit (car only)
 *   police_chase   警察追逐赛   — outrun rivals while wanted ★★
 *   obstacle_rush  障碍赛       — road barriers punish sloppy lines
 *
 * AI rivals follow the checkpoint polyline kinematically (rubber-banded), the
 * player must pass every checkpoint in order; rank is decided at the finish.
 * Everything is created on race start and fully removed on finish / abandon.
 */
const ringPt = (a, r = 167.7) => ({ x: Math.cos(a) * r, z: -Math.sin(a) * r });
const RING_CPS = [0.62, 1.36, 2.1, 2.84, 3.58, 4.32, 5.06, 5.9].map((a, i) => ({ ...ringPt(a), r: 15, label: `环岛 ${i + 1}` }));

export const RACES = [
  {
    id: 'ring_circuit', name: '环岛竞速', cat: 'street', req: 'any', rivals: 'bike', rivalCount: 3,
    desc: '沿三车道环城大道逆时针跑完一整圈，8 个检查点。自行车或汽车都可以参赛。',
    reward: 320, xp: 90, timeLimit: 100, color: '#22d3ee', icon: 'flag',
    start: { ...ringPt(0), yaw: Math.PI },
    cps: RING_CPS,
  },
  {
    id: 'city_sprint', name: '城市穿梭赛', cat: 'street', req: 'any', rivals: 'bike', rivalCount: 3,
    desc: '从中央大道出发，在街区路口连续直角转弯，穿过 8 个检查点冲向终点。',
    reward: 360, xp: 100, timeLimit: 110, color: '#4ade80', icon: 'flag',
    start: { x: 0, z: 68, yaw: Math.PI },
    cps: [
      { x: 0, z: 34, r: 9, label: '中央大道北口' },
      { x: 0, z: 0, r: 9, label: '中央广场' },
      { x: -34, z: 0, r: 9, label: '西区大道' },
      { x: -68, z: 0, r: 9, label: '影院街口' },
      { x: -68, z: -34, r: 9, label: '西区内街' },
      { x: -68, z: -68, r: 9, label: '西北路口' },
      { x: -34, z: -68, r: 9, label: '北区大道' },
      { x: 0, z: -68, r: 9, label: '北区终点' },
    ],
  },
  {
    id: 'bike_stunt', name: '自行车特技赛', cat: 'stunt', req: 'bike', rivals: 'bike', rivalCount: 3,
    desc: '仅限自行车！在中央公园里绕着喷泉、树木与长椅完成 8 个紧凑绕桩点，考验操控。',
    reward: 300, xp: 100, timeLimit: 70, color: '#c084fc', icon: 'bike',
    start: { x: 17, z: 26.0, yaw: Math.PI },
    cps: [
      { x: 17, z: 21.8, r: 3.4, label: '喷泉南侧' },
      { x: 13.2, z: 20.6, r: 3.2, label: '西南花坛' },
      { x: 12.8, z: 16.5, r: 3.2, label: '西侧步道' },
      { x: 13.2, z: 13.0, r: 3.2, label: '西北长椅' },
      { x: 17.4, z: 12.8, r: 3.2, label: '北侧草坪' },
      { x: 21.4, z: 13.4, r: 3.2, label: '东北树荫' },
      { x: 21.6, z: 17.0, r: 3.2, label: '东侧步道' },
      { x: 20.4, z: 21.0, r: 3.2, label: '东南出口' },
    ],
  },
  {
    id: 'car_grand_prix', name: '汽车竞速', cat: 'street', req: 'car', rivals: 'car', rivalCount: 3,
    desc: '仅限汽车！驾驶赛事跑车在四个街区组成的环线上一决高下，3 名 AI 车手同场竞技。',
    reward: 460, xp: 140, timeLimit: 105, color: '#facc15', icon: 'car',
    start: { x: 34, z: 68, yaw: -Math.PI / 2 },
    cps: [
      { x: 0, z: 68, r: 9.5, label: '北区大道' },
      { x: 0, z: 34, r: 9.5, label: '中央公园北' },
      { x: 0, z: 0, r: 9.5, label: '中央广场' },
      { x: 34, z: 0, r: 9.5, label: '东区大道' },
      { x: 68, z: 0, r: 9.5, label: '东区街口' },
      { x: 68, z: 34, r: 9.5, label: '东南街区' },
      { x: 68, z: 68, r: 9.5, label: '东南大道' },
      { x: 34, z: 68, r: 9.5, label: '终点 · 北区大道' },
    ],
  },
  {
    id: 'police_chase', name: '警察追逐赛', cat: 'chase', req: 'car', rivals: 'car', rivalCount: 2,
    desc: '仅限汽车！起跑即被通缉 ★★：在警车围追堵截下甩开 2 名 AI 逃犯车手冲过 8 个检查点，完赛即解除通缉。',
    reward: 520, xp: 160, timeLimit: 110, color: '#ff6b6b', icon: 'star',
    wanted: 2,
    start: { x: 0, z: 68, yaw: Math.PI },
    cps: [
      { x: 0, z: 34, r: 9.5, label: '中央公园北' },
      { x: 0, z: 0, r: 9.5, label: '中央广场' },
      { x: 0, z: -34, r: 9.5, label: '南区大道' },
      { x: -34, z: -34, r: 9.5, label: '西南街口' },
      { x: -68, z: -34, r: 9.5, label: '西区大道' },
      { x: -68, z: 0, r: 9.5, label: '影院街口' },
      { x: -68, z: 34, r: 9.5, label: '西南外街' },
      { x: -34, z: 34, r: 9.5, label: '终点 · 西区大道' },
    ],
  },
  {
    id: 'obstacle_rush', name: '障碍赛', cat: 'stunt', req: 'any', rivals: 'bike', rivalCount: 3,
    desc: '赛道中横着 7 道路障：撞上去会大幅减速并擦出火花。躲开它们，率先冲过 8 个检查点！',
    reward: 340, xp: 110, timeLimit: 110, color: '#fb923c', icon: 'flag',
    obstacles: true,
    start: { x: -34, z: -68, yaw: Math.PI / 2 },
    cps: [
      { x: 0, z: -68, r: 9, label: '南区大道' },
      { x: 34, z: -68, r: 9, label: '东南街口' },
      { x: 68, z: -68, r: 9, label: '东南大道' },
      { x: 68, z: -34, r: 9, label: '东区内街' },
      { x: 68, z: 0, r: 9, label: '东区大道' },
      { x: 34, z: 0, r: 9, label: '商业街' },
      { x: 0, z: 0, r: 9, label: '中央广场' },
      { x: 0, z: -34, r: 9, label: '终点 · 南区大道' },
    ],
  },
];

export const RACE_BY_ID = Object.fromEntries(RACES.map((r) => [r.id, r]));

/** Pure helper: rewards for a finishing position (1-based). */
export function raceReward(def, rank) {
  const mul = rank === 1 ? [1, 1] : rank === 2 ? [0.6, 0.75] : rank === 3 ? [0.35, 0.55] : [0.15, 0.4];
  return { coins: Math.round(def.reward * mul[0]), xp: Math.round(def.xp * mul[1]) };
}

/** Pure helper: finish order given player time and rivals' state. */
export function rankAtFinish(rivals) {
  return 1 + rivals.filter((r) => r.finished).length;
}

const _v = new THREE.Vector3();

export class RaceManager {
  constructor(game) {
    this.game = game;
    this.race = null;
    this.log = [];
    this.group = new THREE.Group();
    this.group.name = 'RaceWorld';
    game.sm.scene.add(this.group);
    // checkpoint beacon
    this.beaconMat = new THREE.MeshBasicMaterial({ color: 0xffd447, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.8, 24, 16, 1, true), this.beaconMat);
    this.beacon.position.y = 12;
    this.beacon.visible = false;
    this.beacon.frustumCulled = false;
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.9, 32), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.group.add(this.beacon, this.ring);
    this.rivals = [];
    this.obstacles = [];
    this._obstacleCd = 0;
  }

  isActive() { return Boolean(this.race); }
  activeId() { return this.race?.def.id || null; }
  defOf(id) { return RACE_BY_ID[id] || null; }

  list(economy) {
    return RACES.map((def) => ({
      def,
      record: economy?.raceRecord(def.id) || null,
      active: this.race?.def.id === def.id,
    }));
  }

  /* ------------------------------ lifecycle ------------------------------ */

  start(id) {
    const def = RACE_BY_ID[id];
    if (!def) return { ok: false, reason: '没有这场比赛' };
    const g = this.game;
    const p = g.player;
    if (g.dying || g.state !== 'PLAYING') return { ok: false, reason: '现在无法开始比赛' };
    // 4.7: a race / job replaces any active beach stunt challenge or ring-toss round
    g._cancelStuntChallenge?.({ silent: true });
    g._cancelRingToss?.({ silent: true });
    g.jobs?.abandon?.(true, 'race');
    this.abandon(true);
    if (p.ride) g.carnival?.cancelRide?.(); // 4.4: leave any carnival ride before starting

    // 1. leave any ride that is not used by this race (park the old car / drop the old bike properly)
    if (p.inside) g._exitInterior?.();
    if (p.sitting) g.interactions?.standUp(true);
    const keepOwnCar = def.req === 'any' && p.mode === 'car' && Boolean(g.vehicle);
    const keepOwnBike = def.req === 'any' && p.mode === 'bike' && Boolean(p.currentBike);
    if (p.mode === 'car' && g.vehicle && !keepOwnCar) g._exitCar?.({ silent: true });
    if (p.mode === 'bike' && p.currentBike && !keepOwnBike) g._dismountBike?.({ silent: true });

    // 2. place the player on the start line with the right vehicle
    const start = def.start;
    let loaner = null;
    let loanerCarId = -1;
    p.x = start.x; p.z = start.z; p.yaw = start.yaw;
    p.speed = 0; p.steerVis = 0; p.jumpY = 0; p.jumpVel = 0; p.grounded = true; p.knockVx = 0; p.knockVz = 0;
    p.groundY = groundHeightAt(start.x, start.z, 0);
    g.pelican.root.position.set(p.x, p.groundY, p.z);
    g.pelican.root.rotation.y = p.yaw;

    if (def.req === 'car') {
      // hand the player a loaner race car (fix: the previous ride was parked by _exitCar)
      const rec = g.parkedCars.add('sport', def.cat === 'chase' ? 1 : 0, start.x, start.z, start.yaw, { temp: true, owned: true, loaner: true });
      loaner = rec;
      loanerCarId = rec.id;
      g._enterCar(rec, 'parked', { silent: true });
    } else if (keepOwnCar) {
      // bring the player's own car to the grid
      const v = g.vehicle;
      v.x = start.x; v.z = start.z; v.yaw = start.yaw; v.velYaw = start.yaw; v.speed = 0;
      v.y = p.groundY; v.group.position.set(v.x, v.y + 0.03, v.z); v.group.rotation.set(0, v.yaw, 0);
      g.cameraCtrl.resetChase(g._viewState(0, 0), true);
    } else if (keepOwnBike) {
      // already riding: just teleport the pelican + bike to the grid
      g.pelican.root.position.set(p.x, p.groundY, p.z);
      g.pelican.root.rotation.y = p.yaw;
      g.cameraCtrl.resetChase(g._viewState(0, 0), true);
    } else {
      // borrow a bike of the player's selected type
      const activeType = g.economy.data.bikes?.active || 'standard';
      const bike = g.bikes.addTemp(activeType, start.x, start.z, start.yaw);
      loaner = bike;
      g._mountBike(bike, { silent: true });
      p.x = start.x; p.z = start.z; p.yaw = start.yaw; p.speed = 0; p.groundY = groundHeightAt(start.x, start.z, 0);
      g.pelican.root.position.set(p.x, p.groundY, p.z);
      g.pelican.root.rotation.y = p.yaw;
      g.cameraCtrl.resetChase(g._viewState(0, 0), true);
    }

    // 3. build race state
    const capped = def.req === 'any' && p.mode === 'car';
    const adjust = capped ? 1.12 : 1; // AI cars are a bit faster when the player brings their own car
    const race = {
      def, phase: 'countdown', countdown: 2.2, time: 0, pi: 0, total: def.cps.length,
      loaner, loanerCarId, rank: 1, finished: false, rivals: [], rivalKind: def.rivals,
      legLens: [], totalLen: 0, obT: 0,
    };
    if (capped && def.rivals === 'bike') race.rivalKind = def.rivals;
    for (let i = 0; i < def.cps.length; i++) {
      const a = i === 0 ? start : def.cps[i - 1];
      const b = def.cps[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      race.legLens.push(len);
      race.totalLen += len;
    }
    this.race = race;
    this._spawnRivals(race, adjust * (def.rivalSpeedMul || 1));
    if (def.obstacles) this._spawnObstacles(race);
    this._updateMarker(race);

    // 4. police chase wanted level
    if (def.wanted) {
      g.heat = Math.max(g.heat, def.wanted);
      g.wantedStars = Math.max(g.wantedStars, def.wanted);
      g.lastCrimeT = g.elapsed;
      g._wantedEngaged = false;
      g.hud.setWanted(g.wantedStars, true);
      g.audio.sfxWanted?.();
    }

    g.audio.sfxButton?.();
    g.audio.sfxStart?.();
    g.hud.toast({ title: `比赛开始：${def.name}`, sub: `${def.rivals === 'car' ? '汽车' : '自行车'}对手 ${def.rivals === 'car' ? def.rivalCount : def.rivalCount} 名 · 按顺序通过 ${def.cps.length} 个检查点`, icon: 'flag', variant: 'phase', duration: 2600 });
    this.log.push({ kind: 'start', id, t: +g.elapsed.toFixed(1) });
    return { ok: true, race };
  }

  abandon(silent = false, reason = '') {
    const race = this.race;
    if (!race) return false;
    const g = this.game;
    this._cleanupActors(race);
    if (race.def.wanted && !race.finished) {
      g._resetWanted?.();
      g.hud.setWanted(0, false);
    }
    this.race = null;
    this.beacon.visible = false;
    this.ring.visible = false;
    this._removeLoaner(race);
    if (!race.finished) {
      this.log.push({ kind: 'abandon', id: race.def.id, reason, t: +g.elapsed.toFixed(1) });
      if (!silent) g.hud.toast({ title: '已退出比赛', sub: reason || '随时可以在成长面板重新开始', icon: 'info', variant: 'info', duration: 1800 });
    }
    return true;
  }

  _removeLoaner(race) {
    const g = this.game;
    if (!race) return;
    if (race.loaner && race.loaner.temp) {
      if (g.player.currentBike === race.loaner) {
        // drop it first, then remove the temporary prop
        g._dismountBike?.({ silent: true });
      }
      g.bikes.removeTemp(race.loaner);
      race.loaner = null;
    } else if (race.loanerCarId >= 0) {
      const rec = g.parkedCars.list.find((c) => c.id === race.loanerCarId);
      if (rec) {
        if (g.vehicle && g.vehicle.parkedId === rec.id) g._exitCar?.({ silent: true });
        g.parkedCars.removeById(race.loanerCarId);
      }
      race.loanerCarId = -1;
    }
  }

  /* ------------------------------- rivals -------------------------------- */

  _spawnRivals(race, speedMul = 1) {
    const def = race.def;
    const start = def.start;
    const fx = Math.sin(start.yaw), fz = Math.cos(start.yaw);
    const rx = Math.cos(start.yaw), rz = -Math.sin(start.yaw);
    const n = def.rivalCount;
    const carTypes = ['sport', 'sport', 'suv'];
    const carColors = [1, 2, 0];
    const bikeTypes = ['road', 'racing', 'stunt', 'mountain'];
    const shirtCols = [0xef5f4c, 0x4f8ff7, 0xf2b632, 0x53c26b];
    for (let i = 0; i < n; i++) {
      const lane = (i - (n - 1) / 2) * 2.1;
      const back = -3.2 - i * 2.4;
      const x = start.x + fx * back + rx * lane;
      const z = start.z + fz * back + rz * lane;
      const gy = groundHeightAt(x, z, 0);
      const group = new THREE.Group();
      group.name = `RaceRival-${i}`;
      let wheels = null;
      let bikeApi = null;
      const kind = race.rivalKind;
      if (kind === 'car') {
        const type = carTypes[i % carTypes.length];
        const { group: cg, proto } = makeCarMesh(type, carColors[i % carColors.length]);
        group.add(cg);
        if (!this._unitWheelGeo) this._unitWheelGeo = getWheelGeometry(1, 0.72);
        wheels = [];
        for (const w of proto.wheels) {
          const wm = new THREE.Mesh(this._unitWheelGeo, bikePropMat);
          wm.scale.setScalar(proto.wheelRadius);
          wm.position.set(w[0], proto.wheelRadius, w[1]);
          wm.castShadow = true;
          group.add(wm);
          wheels.push(wm);
        }
        group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
      } else {
        const tId = bikeTypes[i % bikeTypes.length];
        const t = bikeType(tId);
        const bikeMesh = new THREE.Mesh(getParkedBikeGeometry(t.colorName), bikePropMat);
        bikeMesh.scale.setScalar(1 / 1.15);
        bikeMesh.castShadow = true;
        group.add(bikeMesh);
        // simple rider (torso + head + cap)
        const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 3, 8), new THREE.MeshStandardMaterial({ color: shirtCols[i % shirtCols.length], roughness: 0.8 }));
        torso.position.set(0, 1.2, -0.08);
        torso.rotation.x = -0.32;
        torso.castShadow = true;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 14, 10), new THREE.MeshStandardMaterial({ color: 0xffd7b5, roughness: 0.8 }));
        head.position.set(0, 1.64, 0.1);
        head.castShadow = true;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.11, 12), new THREE.MeshStandardMaterial({ color: t.style.frame, roughness: 0.7 }));
        cap.position.set(0, 1.79, 0.08);
        group.add(torso, head, cap);
        // 4.0 audit fix: track per-race rider resources so cleanup can dispose them
        group.userData.ownedRes = [torso.geometry, head.geometry, cap.geometry, torso.material, head.material, cap.material];
      }
      group.position.set(x, gy, z);
      group.rotation.y = start.yaw;
      this.group.add(group);

      const spd = kind === 'car'
        ? (10.4 + i * 0.55) * speedMul
        : (6.7 + i * 0.45) * speedMul;
      race.rivals.push({
        i, kind, group, wheels, bikeApi,
        x, z, yaw: start.yaw, speed: 0, baseSpeed: spd, accel: kind === 'car' ? 3.0 : 3.4,
        idx: 0, finished: false, finishT: null, progress: 0, spin: 0, gy,
        name: kind === 'car' ? ['疾风', '赤焰', '重装'][i % 3] : ['闪电', '疾风', '旋风', '山猫'][i % 4],
      });
    }
  }

  _updateRivals(dt, race, playerProgress) {
    const cps = race.def.cps;
    for (const r of race.rivals) {
      if (r.finished) { r.speed = damp(r.speed, 0, 3, dt); continue; }
      const target = cps[r.idx];
      const dx = target.x - r.x, dz = target.z - r.z;
      const dist = Math.hypot(dx, dz);
      const wantYaw = Math.atan2(dx, dz);
      const err = wrapAngle(wantYaw - r.yaw);
      const turnRate = r.kind === 'car' ? 2.5 : 3.4;
      r.yaw += clamp(err, -turnRate * dt, turnRate * dt);
      // rubber banding: rivals far behind speed up, far ahead ease off
      const diff = playerProgress - r.progress;
      const rubber = clamp(1 + diff / 150 * 0.28, 0.8, 1.24);
      const corner = Math.abs(err) > 0.5 ? 0.62 : 1;
      const targetSpeed = r.baseSpeed * rubber * corner;
      const prevSpeed = r.speed;
      r.speed = damp(r.speed, targetSpeed, r.accel, dt);
      const vx = Math.sin(r.yaw) * r.speed * dt;
      const vz = Math.cos(r.yaw) * r.speed * dt;
      const nx = r.x + vx, nz = r.z + vz;
      // keep rivals inside the world
      if (Math.abs(nx) < 430 && Math.abs(nz) < 430) { r.x = nx; r.z = nz; }
      r.gy = groundHeightAt(r.x, r.z, r.gy || 0);
      r.group.position.set(r.x, r.gy + 0.02, r.z);
      r.group.rotation.set(0, r.yaw, r.kind === 'car' ? clamp(-err, -0.12, 0.12) : clamp(-err, -0.25, 0.25));
      // wheels / spin
      if (r.wheels) {
        r.spin += (r.speed * dt) / 0.34;
        for (const w of r.wheels) w.rotation.x = r.spin;
      }
      // progress along the polyline
      const legLen = race.legLens[r.idx] || 1;
      let finishedLegs = 0;
      for (let k = 0; k < r.idx; k++) finishedLegs += race.legLens[k];
      r.progress = finishedLegs + clamp(legLen - dist, 0, legLen);
      if (dist < (target.r || 6) * 0.82) {
        r.idx++;
        if (r.idx >= cps.length) {
          r.finished = true;
          r.finishT = race.time;
          r.progress = race.totalLen;
        }
      }
      void prevSpeed;
    }
  }

  /* ------------------------------ obstacles ------------------------------ */

  _spawnObstacles(race) {
    const cps = race.def.cps;
    const start = race.def.start;
    const mats = [
      new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.55, metalness: 0.15 }),
      new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.6 }),
      new THREE.MeshBasicMaterial({ color: 0xffb020, toneMapped: false }),
    ];
    race.ownedMats = mats;
    const n = Math.min(7, cps.length - 1);
    for (let i = 0; i < n; i++) {
      const a = i === 0 ? start : cps[i - 1];
      const b = cps[i];
      const fx = Math.sin(Math.atan2(b.x - a.x, b.z - a.z));
      const fz = Math.cos(Math.atan2(b.x - a.x, b.z - a.z));
      const rx = Math.cos(Math.atan2(b.x - a.x, b.z - a.z));
      const rz = -Math.sin(Math.atan2(b.x - a.x, b.z - a.z));
      const off = (i % 2 === 0 ? -1 : 1) * 1.5;
      const x = a.x + (b.x - a.x) * 0.55 + rx * off;
      const z = a.z + (b.z - a.z) * 0.55 + rz * off;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const g = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.42, 0.24), mats[0]);
      bar.position.y = 0.62;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.14, 0.26), mats[1]);
      stripe.position.y = 0.62;
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.5), mats[1]);
      legL.position.set(-1.15, 0.31, 0);
      const legR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.5), mats[1]);
      legR.position.set(1.15, 0.31, 0);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), mats[2]);
      lamp.position.set(0, 1.0, 0);
      g.add(bar, stripe, legL, legR, lamp);
      g.position.set(x, groundHeightAt(x, z, 0), z);
      g.rotation.y = yaw;
      g.traverse((o) => { if (o.isMesh && o !== lamp) o.castShadow = true; });
      this.group.add(g);
      race.obstacles = race.obstacles || [];
      race.obstacles.push({ x, z, mesh: g, hitCd: 0 });
    }
  }

  /* -------------------------------- update ------------------------------- */

  update(dt, elapsed) {
    const race = this.race;
    if (!race) return;
    const g = this.game;
    const p = g.player;

    // marker idle animation
    if (this.beacon.visible) {
      this.beacon.rotation.y += dt * 0.7;
      this.ringMat.opacity = 0.65 + 0.3 * Math.sin(elapsed * 4);
      this.ring.scale.setScalar(1);
    }
    if (race.phase === 'countdown') {
      race.countdown -= dt;
      if (race.countdown <= 0) {
        race.phase = 'racing';
        g.audio.sfxStart?.();
        g.hud.toast({ title: '出发！', sub: '冲啊——', icon: 'flag', variant: 'boost', duration: 1200 });
      }
      // rivals stay on the grid; marker still shows the first checkpoint
      return;
    }
    if (race.finished) return;

    race.time += dt;
    if (race.time > race.def.timeLimit) { this._finish(race, 'timeout'); return; }

    // required vehicle check
    const modeOk = race.def.req === 'any' ? p.mode !== 'foot' : (race.def.req === 'car' ? p.mode === 'car' : p.mode === 'bike');
    if (!modeOk || g.dying) {
      this.abandon(false, g.dying ? '鹈鹕倒下了……' : '离开了比赛载具，比赛取消');
      return;
    }

    // player progress
    const cps = race.def.cps;
    const cp = cps[race.pi];
    const px = p.x, pz = p.z;
    const distToCp = Math.hypot(cp.x - px, cp.z - pz);
    let prevLegs = 0;
    for (let k = 0; k < race.pi; k++) prevLegs += race.legLens[k];
    const playerProgress = prevLegs + clamp((race.legLens[race.pi] || 0) - distToCp, 0, race.legLens[race.pi] || 0);

    // update rivals + live rank
    this._updateRivals(dt, race, playerProgress);
    race.rank = 1 + race.rivals.filter((r) => r.finished || r.progress > playerProgress).length;

    // checkpoint pass
    const reach = (cp.r || 8) + (p.mode === 'car' ? 1.5 : 0);
    if (distToCp < reach) {
      g.audio.sfxLap?.();
      g.effects.ring(this.game._v.hit.set(cp.x, 1.2, cp.z), [0xffe066, 0xffffff, 0x7be8ff], 2.4, 12);
      race.pi++;
      if (race.pi >= cps.length) { this._finish(race, 'done'); return; }
      this._updateMarker(race);
      g.hud.toast({ title: `${cp.label} ✓`, sub: `检查点 ${race.pi} / ${cps.length} · 当前第 ${race.rank} 名`, icon: 'flag', variant: 'phase', duration: 1100 });
    }

    // obstacles
    if (race.obstacles) {
      race.obstacles.forEach((o) => { if (o.hitCd > 0) o.hitCd -= dt; });
      if (this._obstacleCd > 0) this._obstacleCd -= dt;
      if (this._obstacleCd <= 0) {
        for (const o of race.obstacles) {
          if (o.hitCd > 0) continue;
          if (Math.abs(o.x - px) > 4 || Math.abs(o.z - pz) > 4) continue;
          if (Math.hypot(o.x - px, o.z - pz) < 1.9) {
            o.hitCd = 1.2;
            this._obstacleCd = 0.5;
            if (p.mode === 'car' && g.vehicle) { g.vehicle.speed *= 0.5; g.vehicle.impact?.(1.1); g._damageVehicle?.(4); }
            else { p.speed *= 0.42; }
            g.audio.sfxCrash?.();
            g.cameraCtrl.addShake(0.4);
            g.effects.sparks(this.game._v.hit.set(px, 1.0, pz), { count: 18, power: 1.2 });
            g._floaterWorld?.({ text: '撞上路障！', variant: 'danger', world: new THREE.Vector3(px, 1.6, pz), lift: 1.2 });
          }
        }
      }
    }
  }

  _updateMarker(race) {
    const cp = race.def.cps[race.pi];
    if (!cp) { this.beacon.visible = false; this.ring.visible = false; return; }
    const gy = groundHeightAt(cp.x, cp.z, 0);
    this.beacon.visible = true;
    this.ring.visible = true;
    this.beacon.position.set(cp.x, gy + 12, cp.z);
    this.ring.position.set(cp.x, gy + 0.12, cp.z);
    const col = new THREE.Color(race.def.color || '#ffd447');
    this.beaconMat.color.copy(col).multiplyScalar(1.3);
    this.ringMat.color.copy(col).multiplyScalar(1.5);
    void _v;
  }

  _cleanupActors(race) {
    for (const r of race.rivals || []) {
      const own = r.group?.userData?.ownedRes;
      if (own) for (const res of own) res?.dispose?.();
      if (r.group && r.group.parent) r.group.parent.remove(r.group);
    }
    for (const o of race.obstacles || []) {
      if (o.mesh) {
        o.mesh.traverse?.((c) => {
          if (c.isMesh && c.geometry) c.geometry.dispose?.();
        });
        if (o.mesh.parent) o.mesh.parent.remove(o.mesh);
      }
    }
    for (const m of race.ownedMats || []) m.dispose?.();
    race.ownedMats = [];
    race.rivals = [];
    race.obstacles = [];
  }

  _finish(race, how) {
    const g = this.game;
    race.finished = true;
    const def = race.def;
    const timedOut = how === 'timeout';
    const rank = timedOut ? race.rivals.length + 1 : 1 + race.rivals.filter((r) => r.finished).length;
    race.rank = rank;
    const time = +race.time.toFixed(2);
    const reward = timedOut ? { coins: 0, xp: 0 } : raceReward(def, rank);
    const eco = g.economy;
    eco.recordRace(def.id, { time: timedOut ? null : time, rank, won: !timedOut && rank === 1 });
    if (reward.coins > 0) eco.addCoins(reward.coins);
    eco.save();
    if (reward.xp > 0) g.addXp(reward.xp, 'race');
    g.achievements?.notify('raceFinish', 1);
    if (!timedOut && rank === 1) g.achievements?.notify('raceWin', 1);
    if (def.wanted) {
      g._resetWanted?.();
      g.hud.setWanted(0, false);
      g.police?.reset?.();
    }
    this.log.push({ kind: 'finish', id: def.id, rank, time, how, t: +g.elapsed.toFixed(1) });
    const posTxt = timedOut ? '超时未完赛' : `第 ${rank} 名 / ${race.rivals.length + 1}`;
    const sub = timedOut ? '时间到了——再试一次吧！' : `用时 ${time.toFixed(1)} 秒 · 奖励 +¥${reward.coins} · +${reward.xp} EXP${rank === 1 ? ' · 冠军！' : ''}`;
    g.hud.toast({ title: `${def.name} · ${posTxt}`, sub, icon: timedOut ? 'close' : rank === 1 ? 'trophy' : 'flag', variant: timedOut ? 'wanted' : rank === 1 ? 'golden' : 'combo', duration: 3600 });
    if (!timedOut && rank === 1) {
      g.lastHappyT = g.elapsed;
      g.audio.sfxMissionComplete?.();
      g.effects.celebrate?.(new THREE.Vector3(g.player.x, (g.player.groundY || 0) + 2.0, g.player.z));
    } else if (!timedOut) {
      g.audio.sfxMissionComplete?.();
    } else {
      g.audio.sfxMissionFail?.();
    }
    this._cleanupActors(race);
    this.beacon.visible = false;
    this.ring.visible = false;
    this._removeLoaner(race);
    this.race = null;
  }

  /* ----------------------------- HUD / radar ----------------------------- */

  hudInfo() {
    const race = this.race;
    if (!race) return null;
    const def = race.def;
    const cp = def.cps[race.pi];
    const p = this.game.player;
    const dist = cp ? Math.hypot(cp.x - p.x, cp.z - p.z) : 0;
    const total = def.cps.length;
    const countdown = race.phase === 'countdown';
    return {
      id: def.id, name: def.name, color: def.color || '#ffd447', icon: def.icon,
      rank: race.rank, total: race.rivals.length + 1,
      step: countdown ? '准备出发…' : (cp ? cp.label : ''),
      progressText: countdown ? `共 ${total} 个检查点` : `${race.pi} / ${total}`,
      progress01: race.pi / total,
      time: race.time, timeLeft: Math.max(0, def.timeLimit - race.time),
      dist, countdown: countdown ? Math.max(0, race.countdown) : 0,
    };
  }

  radarInfo() {
    const race = this.race;
    if (!race) return null;
    const cp = race.def.cps[race.pi];
    return {
      color: race.def.color || '#ffd447',
      target: cp ? { x: cp.x, z: cp.z, r: cp.r || 8 } : null,
      rivals: race.rivals.map((r) => ({ x: +r.x.toFixed(1), z: +r.z.toFixed(1), kind: r.kind })),
    };
  }

  reset() {
    if (this.race) this.abandon(true);
    this.beacon.visible = false;
    this.ring.visible = false;
  }
}
