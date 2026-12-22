/**
 * Pelican City Ride 4.15 — car entering / exiting / driving / damage (extracted from Game.js).
 *
 * Thin game-wrapper (same pattern as RideSystem / WantedSystem /
 * StuntChallengeSystem): all transient state (`vehicle`, `player`, `spawn.*`,
 * `parkedCars`, `_carHitCd`, ...) stays on the Game instance so HUD / camera /
 * traffic / police / e2e tests can keep reading and seeding it directly. This
 * class only owns the behaviour: stealing & leaving cars, the per-frame driving
 * model, world collisions, vehicle damage and explosions.
 */
import * as THREE from 'three';
import { DAMAGE, PELICAN_SCALE } from './constants.js';
import { isRoad } from './cityLayout.js';
import { isCityWalkable, groundHeightAt } from './walkArea.js';
import { DriveCar, VEHICLE_STATS, CAR_LABELS } from '../entities/DriveCar.js';
import { getCarPrototype } from '../entities/TrafficCar.js';
import { clamp, damp, rand, wrapAngle } from '../utils/math.js';

const CAR_PELICAN_SCALE = PELICAN_SCALE * 0.74;

export class CarControlSystem {
  constructor(game) {
    this.g = game;
  }

  enterCar(source, kind, opts = {}) {
    const g = this.g;
    const p = g.player;
    const silent = Boolean(opts.silent);
    g._cancelStuntChallenge({ silent: true });
    g._cancelRingToss({ silent: true });
    g._clearShots();
    g._clearBoomerangs();
    p.actionCooldown = 0.45;
    let dc;
    let newlyStolen = true;
    if (kind === 'parked') {
      const rec = g.parkedCars.take(source);
      dc = new DriveCar(rec.type, rec.variant, rec.x, rec.z, rec.yaw, {
        group: rec.mesh, proto: getCarPrototype(rec.type, rec.variant), parkedId: rec.id, hp: rec.hp,
        maxHp: rec.maxHp, fuel: rec.fuel, upgrades: rec.upgrades || null,
      });
      dc.velYaw = rec.yaw;
      dc.group.visible = true;
      if (rec.owned) newlyStolen = false;
    } else {
      const cType = source.type, cVar = source.variant, cx = source.x, cz = source.z, cyaw = source.yaw;
      const idx = g.spawn.cars.indexOf(source);
      if (idx >= 0) g.spawn.cars.splice(idx, 1);
      source.deactivate();
      g.spawn.carPool.push(source);
      dc = new DriveCar(cType, cVar, cx, cz, cyaw, { parkedId: -1 });
      g.sm.scene.add(dc.group);
    }
    g.vehicle = dc;
    g.spawn.playerVehicle = dc;
    p.x = dc.x;
    p.z = dc.z;
    p.yaw = dc.yaw;
    p.mode = 'car';
    p.speed = dc.speed;
    p.groundY = dc.y;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.knockVx = 0;
    p.knockVz = 0;
    p.steerVis = 0;
    p.accelVisual = 0.4;
    g._interactTarget = null;
    g._nearBike = null;
    g.stealMarker.visible = false;
    g.pelican.setOnFoot(false);
    g.pelican.root.scale.setScalar(CAR_PELICAN_SCALE);
    g.pelican.root.position.set(dc.x, dc.y, dc.z);
    g.pelican.root.rotation.y = dc.yaw;
    const isPolice = dc.type === 'police';
    const isOwned = kind === 'parked' && Boolean(source.owned);
    if (!silent) {
      g.audio.sfxHorn(0.28, ['bus', 'delivery', 'truck', 'firetruck', 'ambulance'].includes(dc.type), 0, true, dc.engineType);
      g.audio.sfxBell();
      g.cameraCtrl.addShake(0.12);
      g.hud.toast({
        title: isOwned ? '发动座驾！' : isPolice ? '抢到警车！' : '抢到汽车！',
        sub: `${CAR_LABELS[dc.type] || '汽车'} · W 加速 · S 刹车/倒车 · A/D 转向 · 空格 鸣笛 · F 下车`,
        icon: 'car', variant: isPolice ? 'wanted' : 'boost', duration: 2400,
      });
      g._floaterWorld({ text: isOwned ? '出发！' : '抢车成功！', variant: 'golden', world: new THREE.Vector3(dc.x, dc.y + 1.7, dc.z), lift: 1.2 });
    }
    g.hud.setMode('car');
    // Changed vehicle while wanted → brief disguise (police lose track faster)
    if (!silent && g.wantedStars > 0 && g._wantedVehicleKey) {
      const key = `${dc.parkedId}:${dc.type}:${dc.variant}`;
      if (key !== g._wantedVehicleKey && g._disguiseT <= 0) {
        g._disguiseT = 14;
        g._wantedEngaged = true;
        g._policePressureT = g.elapsed - 5.5;
        g.hud.toast({ title: '换车伪装！', sub: '警察暂时没认出你——保持低调 4 秒就会开始降温', icon: 'car', variant: 'phase', duration: 2200 });
      }
    }
    if (p.inside) { p.inside = null; g.interiors.leave(); }
    if (newlyStolen && !isOwned) {
      if (isPolice) g._addHeat(2, '当街抢走警车！');
      else if (kind === 'traffic') g._addHeat(1, '当街抢车！');
      else g._addHeat(1, '抢走汽车！');
    }
    if (g.missions) g.missions.notify('carEnter', 1);
    if (!silent) {
      g.achievements?.notify('carEnter', 1);
      g.addXp(5, 'car');
    }
    g.cameraCtrl.resetChase(g._viewState(0, 0), true);
  }

  pickExitSpot(v, skipParkedId = -1) {
    const g = this.g;
    const cs = Math.cos(v.yaw);
    const sn = Math.sin(v.yaw);
    const side = (v.halfWidth || 1) + 0.75;
    const back = (v.halfLength || 2) + 0.85;
    const fx = Math.sin(v.yaw);
    const fz = Math.cos(v.yaw);
    const cands = [
      [v.x + cs * side, v.z - sn * side],
      [v.x - cs * side, v.z + sn * side],
      [v.x - fx * back, v.z - fz * back],
      [v.x + fx * back, v.z + fz * back],
    ];
    for (const [x, z] of cands) {
      if (isCityWalkable(x, z, 0.42) && !g.parkedCars.hitTest(x, z, 0.42, skipParkedId)) return { x, z };
    }
    return { x: cands[0][0], z: cands[0][1] };
  }

  exitCar(opts = {}) {
    const g = this.g;
    const p = g.player;
    if (g.vehicle) g.vehicle.tireFlatT = 0; // exiting resets tyre damage (car is parked)
    const v = g.vehicle;
    const silent = Boolean(opts.silent);
    p.actionCooldown = 0.45;
    if (!v) { p.mode = 'foot'; return; }
    const parked = g.parkedCars.park(v);
    parked.owned = true;
    const spot = this.pickExitSpot(v, parked.id);
    g.vehicle = null;
    g.spawn.playerVehicle = null;
    p.mode = 'foot';
    p.x = spot.x;
    p.z = spot.z;
    p.yaw = v.yaw;
    p.speed = 0;
    p.groundY = groundHeightAt(spot.x, spot.z, v.y || 0);
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.boosting = false;
    p.boostT = 0;
    p.knockVx = 0;
    p.knockVz = 0;
    p.steerVis = 0;
    g.pelican.root.scale.setScalar(PELICAN_SCALE);
    g.pelican.setOnFoot(true);
    g.pelican.root.position.set(p.x, p.groundY, p.z);
    g.pelican.root.rotation.y = p.yaw;
    if (!silent) { g.audio.sfxClick(); g.audio.sfxLand(); }
    g.audio.setEngine(false, 'car', 0, 0);
    if (g.lighting.playerHeadlight) g.lighting.playerHeadlight.intensity = 0;
    if (!silent) g.effects.jumpDust(g._v.hit.set(p.x, p.groundY + 0.05, p.z), 7, 0.9);
    g.hud.setMode('foot');
  }

  carOverlapsParked(v, x, z, yaw) {
    const g = this.g;
    const off = Math.max(0.4, Math.min(v.halfLength - 1.0, 1.2));
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const r1 = v.halfWidth * 0.98;
    for (const c of g.parkedCars.list) {
      if (c.taken) continue;
      if (Math.abs(c.x - x) > 7 || Math.abs(c.z - z) > 7) continue;
      const off2 = Math.max(0.4, Math.min(c.halfLength - 1.0, 1.2));
      const cfx = Math.sin(c.yaw);
      const cfz = Math.cos(c.yaw);
      const r2 = c.halfWidth * 0.98;
      for (const s1 of [-1, 1]) {
        const ax = x + fx * off * s1;
        const az = z + fz * off * s1;
        for (const s2 of [-1, 1]) {
          const bx = c.x + cfx * off2 * s2;
          const bz = c.z + cfz * off2 * s2;
          if (Math.hypot(ax - bx, az - bz) < r1 + r2) return true;
        }
      }
    }
    return false;
  }

  moveCarConstrained(v, dx, dz) {
    const can = (x, z, yaw) => (isRoad(x, z, 1.0) || isCityWalkable(x, z, 1.0, v.y || 0, false)) && !this.carOverlapsParked(v, x, z, yaw);
    const nx = v.x + dx;
    const nz = v.z + dz;
    if (can(nx, nz, v.yaw)) { v.x = nx; v.z = nz; return 'ok'; }
    let moved = false;
    if (Math.abs(dx) > 1e-6 && can(nx, v.z, v.yaw)) { v.x = nx; moved = true; }
    if (Math.abs(dz) > 1e-6 && can(v.x, nz, v.yaw)) { v.z = nz; moved = true; }
    return moved ? 'slide' : 'blocked';
  }

  updateCarControl(dt, simDt) {
    const g = this.g;
    const p = g.player;
    const v = g.vehicle;
    const st = VEHICLE_STATS[v.type] || VEHICLE_STATS.sedan;
    const up = v.upgrades || {};
    const engLv = up.engine || 0;
    const hLv = up.handling || 0;
    // 4.0: Driving skill — top speed, acceleration, steering & fuel economy
    const gmC = g.progression.mods();
    // 4.4 spike strips: punctured tyres cut top speed & grip and make the car wobble until tireFlatT expires
    const flatT = Math.max(0, v.tireFlatT || 0);
    const flatK = flatT > 0 ? Math.min(1, flatT / 0.8) : 0;
    const maxF = (p.boosting ? st.max * 1.24 : st.max) * (1 + 0.07 * engLv) * gmC.driveTopMul * (1 - 0.28 * flatK);
    const accelMul = (1 + 0.1 * engLv) * gmC.driveAccelMul;
    const turnMul = (1 + 0.06 * hLv) * gmC.driveTurnMul;
    const grip = Math.max(0.55, st.grip * (1 + 0.07 * hLv)) * (1 - 0.38 * flatK);
    const noFuel = v.fuel <= 0 && !g.dying;
    let target = 0;
    let accelIn = 0;
    if (g.dying) {
      target = 0;
      accelIn = -0.6;
    } else if (g.keys.brake && !g.keys.accel) {
      if (v.speed > 0.5) { target = 0; accelIn = -1; }
      else { target = -st.reverse * (1 + 0.05 * engLv); accelIn = -0.6; }
    } else if (g.keys.accel && !g.keys.brake && !noFuel) {
      target = maxF;
      accelIn = 1;
    } else {
      accelIn = v.speed > 0.4 ? 0.1 : 0;
    }
    const baseRate = target === 0 ? (g.keys.brake ? 4.8 : 2.7) : v.speed * target < 0 ? 10 : p.boosting ? st.accel * 1.5 : st.accel;
    v.speed = damp(v.speed, target, baseRate * (target > 0.5 ? accelMul : 1), simDt);
    if (Math.abs(v.speed) < 0.04) v.speed = 0;
    v.braking = (g.keys.brake && v.speed > 0.02) || (target === 0 && v.speed > 0.5 && accelIn < 0);
    v.reversing = v.speed < -0.3;
    // fuel consumption
    if (!g.dying && v.fuel > 0) {
      const burn = (0.14 + Math.abs(v.accelVis) * 0.85 + Math.abs(v.speed) * 0.022 + (p.boosting ? 0.6 : 0)) * simDt * gmC.driveFuelMul;
      v.fuel = Math.max(0, v.fuel - burn);
      if (!v.lowFuelWarned && v.fuel < v.maxFuel * 0.2) {
        v.lowFuelWarned = true;
        g.hud.toast({ title: '油量不足！', sub: '开到海港加油站按 F 加油 · 点击画面可打开导航任务', icon: 'fuel', variant: 'banana', duration: 2600 });
      }
      if (v.fuel <= 0) {
        g.hud.toast({ title: '没油了！', sub: '车辆熄火——按 F 下车，加油站就在工业区北侧', icon: 'fuel', variant: 'banana', duration: 2600 });
        g.audio.sfxClick();
      }
    }
    v.accelVis = damp(v.accelVis, accelIn, 6, dt);
    v.throttle = clamp(v.accelVis, 0, 1);
    p.accelVisual = v.accelVis;
    v.steerVis = p.steerVis;

    // steering: speed sensitive, inverted when reversing
    const spdK = clamp(Math.abs(v.speed) / 4.2, 0, 1) * (Math.abs(v.speed) > maxF * 0.84 ? 0.8 : 1);
    const dirSign = v.speed < -0.25 ? -1 : 1;
    v.yaw -= p.steerVis * st.turn * turnMul * spdK * dirSign * simDt;
    if (flatK > 0) {
      v.yaw += Math.sin(g.elapsed * 7.5) * 0.32 * flatK * spdK * dirSign * simDt;
      if (Math.abs(v.speed) > 2 && Math.random() < dt * 14) {
        const bx = v.x - Math.sin(v.yaw) * (v.halfLength || 2) * 0.7;
        const bz = v.z - Math.cos(v.yaw) * (v.halfLength || 2) * 0.7;
        g.effects.smoke?.(g._v.hit.set(bx, (v.y || 0) + 0.35, bz), 0x9ca3af, 0.45);
      }
    }

    // travel direction lags behind heading → drift when grip is low
    const gripK = clamp(2.2 + grip * 5.2, 2, 10);
    const slipErr = wrapAngle(v.yaw - v.velYaw);
    v.velYaw += slipErr * (1 - Math.exp(-gripK * simDt));
    if (Math.abs(v.speed) < 0.5) v.velYaw = v.yaw;
    v.slip = wrapAngle(v.yaw - v.velYaw);
    const spdNow = Math.abs(v.speed);
    v.drifting = spdNow > 6.5 && Math.abs(v.slip) > 0.13;
    if (v.drifting) {
      v.driftTime += dt;
      const pts = Math.abs(v.slip) * spdNow * dt * 3.2;
      v.driftScore += pts;
      v._driftAcc = (v._driftAcc || 0) + dt;
      if (v._driftAcc > 0.045) {
        v._driftAcc = 0;
        const fx0 = Math.sin(v.yaw), fz0 = Math.cos(v.yaw);
        const bx = v.x - fx0 * v.halfLength * 0.62;
        const bz = v.z - fz0 * v.halfLength * 0.62;
        const cs = Math.cos(v.yaw), sn = Math.sin(v.yaw);
        for (const side of [-1, 1]) {
          const wx = bx + cs * side * v.halfWidth * 0.72;
          const wz = bz - sn * side * v.halfWidth * 0.72;
          g.effects.driftSmoke(g._v.hit.set(wx, v.y + 0.26, wz), clamp(Math.abs(v.slip) * 2.4, 0.55, 1.45));
          g.effects.skidMark(wx, wz, v.yaw, v.halfWidth * 0.5);
        }
      }
      if (g.elapsed - (g._carHitCd.get('screech') || -9) > 0.45) {
        g._carHitCd.set('screech', g.elapsed);
        g.audio.sfxSkid?.(0.32);
      }
      g.missions?.notify('drift', pts);
      g.achievements?.notify('drift', pts);
      g.economy.data.records.driftTotal = Math.round((g.economy.data.records.driftTotal || 0) + pts);
    } else {
      v.driftTime = Math.max(0, v.driftTime - dt * 2);
    }

    const fx = Math.sin(v.velYaw);
    const fz = Math.cos(v.velYaw);
    const step = v.speed * simDt;
    if (Math.abs(step) > 0.0005) {
      const res = this.moveCarConstrained(v, fx * step, fz * step);
      if (res === 'blocked') {
        const impact = Math.abs(v.speed);
        v.speed *= -0.2;
        v.velYaw = v.yaw;
        v.shakeT = Math.max(v.shakeT, Math.min(0.5, impact * 0.05));
        if (impact > 4.2) {
          g.cameraCtrl.addShake(Math.min(0.8, impact * 0.055));
          g.audio.sfxCrash();
          const hp = g._v.hit.set(v.x + fx * (v.halfLength * 0.8), v.y + 0.7, v.z + fz * (v.halfLength * 0.8));
          g.effects.burst(hp, { count: 10, colors: [0xffd23f, 0xffffff, 0x9aa4b2, 0xff7a1a], speed: [2, 6], up: 3, size: [0.14, 0.3], life: [0.25, 0.5], gravity: 7, radius: 0.3 });
          g.effects.sparks(hp, { count: 20, dirX: -fx, dirZ: -fz, power: 1.15 });
          v.impact?.(Math.min(1.5, impact / 8 + 0.25));
          this.damageVehicle(impact > 9 ? 14 : 6);
        }
      } else if (res === 'slide') {
        v.velYaw += wrapAngle(v.yaw - v.velYaw) * Math.min(1, dt * 8);
        if (Math.abs(v.speed) > 5 && g.elapsed - (g._carHitCd.get('scrapeT') || -9) > 0.25) {
          g._carHitCd.set('scrapeT', g.elapsed);
          const sp = g._v.hit.set(v.x + fx * (v.halfLength * 0.7), v.y + 0.5, v.z + fz * (v.halfLength * 0.7));
          g.effects.burst(sp, { count: 5, colors: [0xffd23f, 0xffffff, 0xff8a3c], speed: [1.5, 3.5], up: 2.4, size: [0.1, 0.22], life: [0.2, 0.4], gravity: 8, radius: 0.2 });
          g.effects.sparks(sp, { count: 7, dirX: fx, dirZ: fz, power: 0.75 });
          this.damageVehicle(1.5);
        }
        v.speed *= Math.max(0, 1 - 1.25 * dt);
      }
    }

    v.spin += (v.speed * simDt) / (v.wheelRadius || 0.33);
    v.y = damp(v.y, groundHeightAt(v.x, v.z, v.y || 0), 14, dt);

    // suspension: body roll from cornering, pitch from acceleration / braking, collision shake
    const lean = p.steerVis * spdK * (0.05 + 0.022 * clamp(spdNow / 16, 0, 1)) * (1.4 - Math.min(1.1, grip) * 0.45) + clamp(v.slip, -0.5, 0.5) * 0.2;
    v.roll = damp(v.roll, lean, 8, dt);
    const targetPitch = -v.accelVis * 0.034 + (v.braking ? 0.045 : 0);
    v.pitch = damp(v.pitch, targetPitch, 7, dt);
    let shR = 0, shP = 0;
    if (v.shakeT > 0) {
      v.shakeT = Math.max(0, v.shakeT - dt);
      shR = Math.sin(g.elapsed * 62) * v.shakeT * 0.2;
      shP = Math.cos(g.elapsed * 55) * v.shakeT * 0.12;
    }
    v.group.position.set(v.x, v.y + 0.03, v.z);
    v.group.rotation.set(v.pitch + shP, v.yaw, v.roll + shR);
    // working lights (shared headlight SpotLight follows the car)
    const nightK = Math.max(g.sky.night, g.sky.storm * 0.55);
    v.setNight(nightK);
    v.updateLights(dt, p.steerVis, v.braking, v.reversing);
    const hl = g.lighting.playerHeadlight;
    if (hl) {
      const hfx = Math.sin(v.yaw), hfz = Math.cos(v.yaw);
      hl.position.set(v.x + hfx * v.halfLength * 0.6, v.y + 1.05, v.z + hfz * v.halfLength * 0.6);
      hl.target.position.set(v.x + hfx * (v.halfLength + 16), v.y + 0.2, v.z + hfz * (v.halfLength + 16));
      hl.target.updateMatrixWorld();
      hl.intensity = Math.max(0, Math.min(1, nightK)) * 78;
    }
    // 4.0: wet-road tyre spray behind the player's car
    if (!g.dying && g.weatherFx && g.weatherFx.wetLevel > 0.28 && Math.abs(v.speed) > 3.5) {
      v._sprayAcc = (v._sprayAcc || 0) + dt * (4 + Math.abs(v.speed) * 0.9) * g.weatherFx.wetLevel;
      let n = 0;
      while (v._sprayAcc >= 1 && n++ < 3) {
        v._sprayAcc -= 1;
        g.effects.tireSpray({ x: v.x, y: v.y + 0.08, z: v.z }, v.yaw, clamp(Math.abs(v.speed) / 12, 0.6, 1.4));
      }
    }

    // damage smoke & fire
    if (v.hp < 50) {
      v.smokeAcc += dt * (v.hp < 22 ? 13 : 6.5);
      while (v.smokeAcc >= 1) {
        v.smokeAcc -= 1;
        g.effects.smoke(g._v.hit.set(v.x + Math.sin(v.yaw) * (v.halfLength * 0.72) + rand(-0.25, 0.25), v.y + 1.0, v.z + Math.cos(v.yaw) * (v.halfLength * 0.72) + rand(-0.25, 0.25)), v.hp < 22 ? 0x4b5563 : 0x9ca3af, 0.55);
      }
    }
    if (v.hp < 20) {
      v.fireAcc += dt * 13;
      while (v.fireAcc >= 1) {
        v.fireAcc -= 1;
        g.effects.flame(g._v.hit.set(v.x + Math.sin(v.yaw) * (v.halfLength * 0.62) + rand(-0.2, 0.2), v.y + 1.05, v.z + Math.cos(v.yaw) * (v.halfLength * 0.62) + rand(-0.2, 0.2)));
      }
    }

    // mirror onto the player state (camera, discovery, spawning all read p.*)
    p.x = v.x;
    p.z = v.z;
    p.yaw = v.yaw;
    p.speed = v.speed;
    p.groundY = v.y;
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;

    this.updateCarWorldCollisions(dt);
  }

  updateCarWorldCollisions(dt) {
    const g = this.g;
    const v = g.vehicle;
    if (!v) return;
    if (v.crashCooldown > 0) v.crashCooldown -= dt;
    const fx = Math.sin(v.yaw);
    const fz = Math.cos(v.yaw);
    const spd = Math.abs(v.speed);
    const off = Math.max(0.4, Math.min(v.halfLength - 1.0, 1.2));

    // ---- traffic cars ----
    if (spd > 0.8 && v.crashCooldown <= 0) {
      for (const c of g.spawn.cars) {
        if (!c.active || c.skidded) continue;
        if (Math.abs(c.x - v.x) > 6 || Math.abs(c.z - v.z) > 6) continue;
        let hit = false;
        for (const s of [-1, 1]) {
          if (c.collidesCircle(v.x + fx * off * s, v.z + fz * off * s, v.halfWidth * 0.92)) { hit = true; break; }
        }
        if (!hit) continue;
        v.crashCooldown = 0.55;
        const rel = spd + c.speed;
        c.skid();
        const hx = (c.x + v.x) * 0.5;
        const hz = (c.z + v.z) * 0.5;
        g.effects.crash(new THREE.Vector3(hx, 0.9, hz));
        const ip = g._v.hit.set(hx, 0.9, hz);
        g.effects.burst(ip, { count: 10, colors: [0xffd23f, 0xffffff, 0xff7a1a], speed: [2, 5], up: 3, size: [0.14, 0.28] });
        g.effects.sparks(ip, { count: 26, dirX: -fx, dirZ: -fz, power: 1.4 });
        g.audio.sfxHorn(0.3, c.type === 'bus' || c.type === 'delivery', 0, true);
        g.audio.sfxCrash();
        g.cameraCtrl.addShake(0.55);
        v.speed *= 0.42;
        v.impact?.(Math.min(1.6, rel / 8 + 0.3));
        this.damageVehicle(Math.min(30, 4 + rel * 1.4));
        if (rel > 8) g._addHeat(0.4, '鲁莽驾驶！');
        g._floaterWorld({ text: '砰！', variant: 'danger', world: new THREE.Vector3(hx, 1.2, hz), lift: 1.0 });
        break;
      }
    }
    // ---- roadwork obstacles ----
    for (const o of g.spawn.obstacles) {
      if (!o.active) continue;
      if (Math.abs(o.gx - v.x) > 5 || Math.abs(o.gz - v.z) > 5) continue;
      if (o.collidesCircle(v.x + fx * off, v.z + fz * off, 1.15) || o.collidesCircle(v.x - fx * off, v.z - fz * off, 1.15)) {
        g.spawn.consumeHazard(o);
        g.effects.crash(new THREE.Vector3(o.gx, 0.8, o.gz));
        g.effects.sparks(g._v.hit.set(o.gx, 0.8, o.gz), { count: 18, dirX: -fx, dirZ: -fz, power: 1.1 });
        v.impact?.(0.9);
        g.audio.sfxHazardHit();
        g.cameraCtrl.addShake(0.4);
        v.speed *= 0.55;
        this.damageVehicle(10);
        g._floaterWorld({ text: '撞飞路障！', variant: 'golden', world: new THREE.Vector3(o.gx, 1.0, o.gz), lift: 1.0 });
      }
    }
    // ---- pedestrians ----
    if (spd > 2.2) {
      for (const s of [-1, 1]) {
        const ped = g.pedestrians.hitTest(v.x + fx * off * s, v.z + fz * off * s, v.halfWidth * 0.95 + 0.15);
        if (ped) {
          ped.hitCd = 5;
          g.pedestrians.alarm(ped.wx, ped.wz, 13, 6);
          g.audio.sfxHorn(0.22, false, 0, true);
          g.effects.burst(g._v.hit.set(ped.wx, 1.0, ped.wz), { count: 10, colors: [0xffffff, 0xffd23f, 0xff8a5c], speed: [2, 4.5], up: 3.4, size: [0.16, 0.3] });
          g._addHeat(1, '撞到路人！');
          g._floaterWorld({ text: '通缉 +1', variant: 'danger', world: new THREE.Vector3(ped.wx, 1.4, ped.wz), lift: 1.2 });
          v.speed *= 0.82;
          break;
        }
      }
    }
    // ---- thugs run over ----
    if (spd > 3.0) {
      for (const t of g.thugs.list) {
        if (t.state === 'ko') continue;
        if (Math.hypot(t.x - v.x, t.z - v.z) > v.halfLength + 1.0) continue;
        const dir = v.speed < 0 ? -1 : 1;
        const ko = g.thugs.hitByCar(t, fx * dir, fz * dir, clamp(spd / 10, 0, 1));
        g.audio.sfxPunch(true);
        g.effects.burst(g._v.hit.set(t.x, 1.1, t.z), { count: 8, colors: [0xffe066, 0xffffff, 0xff8a5c], speed: [2, 4.5], up: 3, size: [0.14, 0.28] });
        g.cameraCtrl.addShake(0.3);
        g._addHeat(0.4, ko ? '开车撞倒混混！' : '开车撞人！');
        v.speed *= 0.75;
        break;
      }
    }
  }

  damageVehicle(amount) {
    const g = this.g;
    const v = g.vehicle;
    if (!v || g.dying) return;
    v.hp -= amount * g.progression.mods().driveDamageMul;
    if (!v.warnedLow && v.hp <= 45) {
      v.warnedLow = true;
      g.hud.toast({ title: '车辆冒烟了！', sub: '快按 F 下车，不然就要爆炸啦', icon: 'bolt', variant: 'banana', duration: 2300 });
      g.audio.sfxClick();
    }
    if (v.hp <= 0) this.explodeVehicle();
  }

  explodeVehicle() {
    const g = this.g;
    const v = g.vehicle;
    if (!v) return;
    const p = g.player;
    const ex = v.x;
    const ez = v.z;
    const eyaw = v.yaw;
    const pos = new THREE.Vector3(ex, v.y + 0.8, ez);
    g.effects.explosion(pos);
    g.audio.sfxExplosion();
    g.audio.sfxCrash();
    g.cameraCtrl.addShake(1.3);
    g.hud.flashHit();
    g.effects?.hurtFlash?.(g._v.hit.set(g.player.x, (g.player.groundY || 0) + 1.3, g.player.z));
    g.hud.toast({ title: '汽车爆炸了！', sub: '鹈鹕被气浪掀翻在地……', icon: 'bolt', variant: 'banana', duration: 2500 });

    const rec = g.parkedCars.list.find((c) => c.taken && c.id === v.parkedId);
    if (rec) {
      rec.taken = true;
      rec.hp = rec.maxHp;
      rec.owned = false;
      if (rec.home) {
        if (rec.mesh.parent !== g.parkedCars.group) g.parkedCars.group.add(rec.mesh);
        rec.mesh.visible = false;
      } else {
        if (rec.mesh.parent) rec.mesh.parent.remove(rec.mesh);
        const idx = g.parkedCars.list.indexOf(rec);
        if (idx >= 0) g.parkedCars.list.splice(idx, 1);
      }
    } else if (v.group && v.group.parent) {
      v.group.parent.remove(v.group);
    }
    g.spawn.playerVehicle = null;
    g.vehicle = null;
    if (g.lighting.playerHeadlight) g.lighting.playerHeadlight.intensity = 0;

    const spot = this.pickExitSpot(v, rec ? rec.id : -1);
    p.mode = 'foot';
    p.x = spot.x;
    p.z = spot.z;
    p.yaw = eyaw;
    p.speed = 0;
    p.groundY = groundHeightAt(spot.x, spot.z);
    p.jumpY = 0;
    p.jumpVel = 0;
    p.grounded = true;
    p.boosting = false;
    p.boostT = 0;
    p.steerVis = 0;
    g.pelican.root.scale.setScalar(PELICAN_SCALE);
    g.pelican.setOnFoot(true);
    g.pelican.root.position.set(p.x, p.groundY, p.z);
    g.pelican.root.rotation.y = p.yaw;
    let ax = spot.x - ex;
    let az = spot.z - ez;
    const al = Math.hypot(ax, az) || 1;
    p.knockVx = (ax / al) * 8;
    p.knockVz = (az / al) * 8;
    g.lastHitCause = 'vehicle';
    g._damagePlayer(DAMAGE.explosion, { cause: 'vehicle', floater: '汽车爆炸！' });
    g.hud.setMode('foot');
  }
}
