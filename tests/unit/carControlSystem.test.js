import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CarControlSystem } from '../../src/game/CarControlSystem.js';
import { DAMAGE, PELICAN_SCALE } from '../../src/game/constants.js';

const gameSrc = readFileSync(fileURLToPath(new URL('../../src/game/Game.js', import.meta.url)), 'utf8');

function makeFakeVehicle(overrides = {}) {
  return {
    type: 'sedan', variant: 0, x: 20.6, z: 25, y: 0.4, yaw: 0,
    speed: 0, hp: 100, maxHp: 100, fuel: 20, halfWidth: 1, halfLength: 2.4,
    parkedId: -1, group: { parent: null }, tireFlatT: 0, warnedLow: false,
    ...overrides,
  };
}

function parkedCar(x, z, overrides = {}) {
  return { x, z, yaw: 0, halfWidth: 1, halfLength: 2.4, taken: false, parkedId: -1, ...overrides };
}

function makeDrivable(overrides = {}) {
  const positions = [];
  const rotations = [];
  return {
    type: 'sedan', variant: 0, x: 0, z: 10, y: 0, yaw: 0, velYaw: 0, speed: 0,
    accelVis: 0, steerVis: 0, throttle: 0, braking: false, reversing: false,
    fuel: 20, maxFuel: 45, lowFuelWarned: false, warnedLow: false,
    hp: 100, maxHp: 100, halfWidth: 1, halfLength: 2.4, wheelRadius: 0.33,
    upgrades: {}, tireFlatT: 0, crashCooldown: 0,
    smokeAcc: 0, fireAcc: 0, driftTime: 0, driftScore: 0, slip: 0, drifting: false,
    roll: 0, pitch: 0, shakeT: 0, spin: 0, parkedId: -1,
    group: { position: { set: (...a) => positions.push(a) }, rotation: { set: (...a) => rotations.push(a) } },
    night: null, lights: [], impacts: 0,
    impact(n) { this.impacts += n; },
    setNight(k) { this.night = k; },
    updateLights(dt, steer, braking, reversing) { this.lights.push([dt, steer, braking, reversing]); },
    positions, rotations,
    ...overrides,
  };
}

function makeGame(overrides = {}) {
  const toasts = [];
  const calls = [];
  const hitCalls = [];
  let hitFn = () => null;
  const parkedList = [];
  const player = {
    x: 20.6, z: 25, yaw: 0, groundY: 0.2, inside: null, mode: 'foot', speed: 0,
    knockVx: 0, knockVz: 0, jumpY: 0, jumpVel: 0, grounded: true, boosting: false, boostT: 0,
    steerVis: 0, accelVisual: 0, actionCooldown: 0,
  };
  const parkedGroup = { add(mesh) { mesh.parent = parkedGroup; } };
  const parkedCars = {
    list: parkedList,
    group: parkedGroup,
    hitTest(cx, cz, r, skipId = -1) {
      hitCalls.push([cx, cz, r, skipId]);
      return hitFn(cx, cz, r, skipId);
    },
    take(car) { car.taken = true; if (car.mesh) car.mesh.visible = false; return car; },
    park(vehicle) {
      let car = parkedList.find((c) => c.taken && c.id === vehicle.parkedId);
      if (!car) {
        car = { id: 100 + parkedList.length, home: null, taken: true };
        parkedList.push(car);
      }
      car.group = vehicle.group;
      car.mesh = vehicle.group;
      car.type = vehicle.type;
      car.variant = vehicle.variant;
      car.halfWidth = vehicle.halfWidth;
      car.halfLength = vehicle.halfLength;
      car.x = vehicle.x;
      car.z = vehicle.z;
      car.yaw = vehicle.yaw;
      car.hp = Math.max(10, vehicle.hp);
      car.maxHp = vehicle.maxHp;
      car.fuel = vehicle.fuel;
      car.taken = false;
      vehicle.parkedId = car.id;
      return car;
    },
  };
  const hit = {
    x: 0, y: 0, z: 0,
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; },
  };
  const game = {
    player,
    vehicle: null,
    dying: false,
    elapsed: 100,
    keys: { accel: false, brake: false, steerLeft: false, steerRight: false },
    progression: { mods: () => ({ driveTopMul: 1, driveAccelMul: 1, driveTurnMul: 1, driveFuelMul: 1, driveDamageMul: 1 }) },
    hud: {
      toast: (t) => toasts.push(t),
      flashHit: () => calls.push('flashHit'),
      setMode: (m) => calls.push(['setMode', m]),
    },
    audio: {
      sfxClick: () => calls.push('sfxClick'),
      sfxLand: () => calls.push('sfxLand'),
      sfxExplosion: () => calls.push('sfxExplosion'),
      sfxCrash: () => calls.push('sfxCrash'),
      sfxHorn: (...a) => calls.push(['sfxHorn', ...a]),
      sfxSkid: () => calls.push('sfxSkid'),
      sfxPunch: (...a) => calls.push(['sfxPunch', ...a]),
      sfxHazardHit: () => calls.push('sfxHazardHit'),
      setEngine: (...a) => calls.push(['setEngine', ...a]),
    },
    cameraCtrl: {
      addShake: (v) => calls.push(['shake', v]),
      resetChase: () => calls.push('resetChase'),
    },
    effects: {
      explosion: (pos) => calls.push(['explosion', pos.x, pos.y, pos.z]),
      hurtFlash: (pos) => calls.push(['hurtFlash', pos.x, pos.y, pos.z]),
      burst: () => calls.push('burst'),
      sparks: () => calls.push('sparks'),
      crash: () => calls.push('crash'),
      smoke: () => calls.push('smoke'),
      flame: () => calls.push('flame'),
      driftSmoke: () => calls.push('driftSmoke'),
      skidMark: () => calls.push('skidMark'),
      tireSpray: () => calls.push('tireSpray'),
      jumpDust: (...a) => calls.push(['jumpDust', ...a]),
    },
    pelican: {
      root: {
        scale: { setScalar: (s) => calls.push(['scale', s]) },
        position: { set: (x, y, z) => calls.push(['pelicanPos', x, y, z]) },
        rotation: { y: 0 },
      },
      setOnFoot: (v) => calls.push(['setOnFoot', v]),
    },
    lighting: {
      playerHeadlight: {
        intensity: 1,
        position: { set: (x, y, z) => calls.push(['hlPos', x, y, z]) },
        target: { position: { set() {} }, updateMatrixWorld() { calls.push('hlTargetUpdate'); } },
      },
    },
    parkedCars,
    spawn: {
      cars: [], obstacles: [], carPool: [], playerVehicle: null,
      consumeHazard: (o) => calls.push(['consumeHazard', o]),
    },
    pedestrians: { hitTest: () => null, alarm() {} },
    thugs: { list: [], hitByCar: () => false },
    sky: { night: 0.5, storm: 0 },
    weatherFx: null,
    _carHitCd: new Map(),
    _v: { hit },
    lastHitCause: 'crash',
    economy: { data: { records: {} } },
    _damagePlayer: (dmg, opts) => calls.push(['damagePlayer', dmg, opts]),
    _floaterWorld: (opts) => calls.push(['floater', opts]),
    _addHeat: (a, label) => calls.push(['heat', a, label]),
    _viewState: () => ({}),
    addXp: (n, why) => calls.push(['xp', n, why]),
    achievements: { notify: (e, v) => calls.push(['ach', e, v]) },
    missions: { notify: (e, v) => calls.push(['mission', e, v]) },
    interiors: { leave: () => calls.push('interiorsLeave') },
    stealMarker: { visible: true },
    _interactTarget: {},
    _nearBike: {},
    _clearShots: () => calls.push('clearShots'),
    _clearBoomerangs: () => calls.push('clearBoomerangs'),
    _cancelStuntChallenge: (o) => calls.push(['cancelStunt', o]),
    _cancelRingToss: (o) => calls.push(['cancelRingToss', o]),
    wantedStars: 0,
    _wantedVehicleKey: null,
    _disguiseT: 0,
    _wantedEngaged: false,
    _policePressureT: -99,
    ...overrides,
  };
  const sys = new CarControlSystem(game);
  return { game, sys, calls, toasts, parkedList, parkedGroup, hitCalls, setHit: (fn) => { hitFn = fn; } };
}

describe('CarControlSystem (4.15) — extracted car control / damage / explosion', () => {
  it('stores the Game reference and Game.js keeps thin delegates for all 9 methods', () => {
    const fake = { marker: true };
    const sys = new CarControlSystem(fake);
    expect(sys.g).toBe(fake);
    for (const name of ['enterCar', 'pickExitSpot', 'exitCar', 'carOverlapsParked', 'moveCarConstrained', 'updateCarControl', 'updateCarWorldCollisions', 'damageVehicle', 'explodeVehicle']) {
      expect(typeof sys[name]).toBe('function');
    }
    expect(gameSrc).toContain("import { CarControlSystem } from './CarControlSystem.js';");
    expect(gameSrc).toContain('this.carControl = new CarControlSystem(this);');
    const pairs = [
      ['_enterCar', 'enterCar'],
      ['_pickExitSpot', 'pickExitSpot'],
      ['_exitCar', 'exitCar'],
      ['_carOverlapsParked', 'carOverlapsParked'],
      ['_moveCarConstrained', 'moveCarConstrained'],
      ['_updateCarControl', 'updateCarControl'],
      ['_updateCarWorldCollisions', 'updateCarWorldCollisions'],
      ['_damageVehicle', 'damageVehicle'],
      ['_explodeVehicle', 'explodeVehicle'],
    ];
    for (const [oldName, sysName] of pairs) {
      const re = new RegExp(`\\n  ${oldName}\\([^\\n]*\\) \\{\\n    return this\\.carControl\\.${sysName}\\([^\\n]*\\);\\n  \\}`);
      expect(gameSrc).toMatch(re);
    }
  });

  it('damageVehicle scales damage, warns low HP once and explodes at zero', () => {
    const ctx = makeGame({ progression: { mods: () => ({ driveDamageMul: 2 }) } });
    ctx.sys.damageVehicle(10); // no vehicle → no-op
    expect(ctx.calls).toHaveLength(0);

    ctx.game.dying = true;
    ctx.game.vehicle = makeFakeVehicle({ hp: 80 });
    ctx.sys.damageVehicle(10);
    expect(ctx.game.vehicle.hp).toBe(80);
    ctx.game.dying = false;

    ctx.sys.damageVehicle(10); // 80 - 10 * 2
    expect(ctx.game.vehicle.hp).toBe(60);
    expect(ctx.toasts).toHaveLength(0);

    ctx.game.vehicle.hp = 50;
    ctx.sys.damageVehicle(10); // 50 - 20 = 30 <= 45 → warning
    expect(ctx.game.vehicle.hp).toBe(30);
    expect(ctx.game.vehicle.warnedLow).toBe(true);
    expect(ctx.toasts.map((t) => t.title)).toEqual(['车辆冒烟了！']);
    expect(ctx.calls).toContain('sfxClick');

    ctx.sys.damageVehicle(1); // 30 - 2 = 28 → no second warning
    expect(ctx.game.vehicle.hp).toBe(28);
    expect(ctx.toasts).toHaveLength(1);

    ctx.sys.damageVehicle(20); // 28 - 40 <= 0 → explosion
    expect(ctx.game.vehicle).toBeNull();
    expect(ctx.calls).toContain('sfxExplosion');
    expect(ctx.calls.some((c) => Array.isArray(c) && c[0] === 'damagePlayer')).toBe(true);
  });

  it('carOverlapsParked checks oriented two-circle footprints and ignores taken cars', () => {
    const ctx = makeGame();
    const v = { halfWidth: 1, halfLength: 2.4 };
    expect(ctx.sys.carOverlapsParked(v, 0, 0, 0)).toBe(false);

    ctx.parkedList.push(parkedCar(0, 0, { taken: true }));
    expect(ctx.sys.carOverlapsParked(v, 0, 0, 0)).toBe(false);

    ctx.parkedList.length = 0;
    ctx.parkedList.push(parkedCar(0, 0));
    expect(ctx.sys.carOverlapsParked(v, 0, 0, 0)).toBe(true); // same spot
    expect(ctx.sys.carOverlapsParked(v, 1.5, 0, 0)).toBe(true); // lateral 1.5 < 1.96
    expect(ctx.sys.carOverlapsParked(v, 2.1, 0, 0)).toBe(false); // lateral 2.1 > 1.96
    expect(ctx.sys.carOverlapsParked(v, 5, 0, 0)).toBe(false);

    ctx.parkedList.length = 0;
    ctx.parkedList.push(parkedCar(0, 4.0));
    expect(ctx.sys.carOverlapsParked(v, 0, 0, 0)).toBe(true); // ends 1.6 apart (< 1.96)
    ctx.parkedList.length = 0;
    ctx.parkedList.push(parkedCar(0, 4.5));
    expect(ctx.sys.carOverlapsParked(v, 0, 0, 0)).toBe(false); // ends 2.1 apart (> 1.96)

    // yaw rotates the two footprint circles: at (3,0) only a rotated parked car overlaps
    ctx.parkedList.length = 0;
    ctx.parkedList.push(parkedCar(3, 0, { yaw: 0 }));
    expect(ctx.sys.carOverlapsParked(v, 0, 0, Math.PI / 2)).toBe(false);
    ctx.parkedList[0].yaw = Math.PI / 2;
    expect(ctx.sys.carOverlapsParked(v, 0, 0, Math.PI / 2)).toBe(true);

    // narrow vehicles shrink the combined radius
    const narrow = { halfWidth: 0.25, halfLength: 2.4 };
    ctx.parkedList.length = 0;
    ctx.parkedList.push(parkedCar(0.5, 0, { halfWidth: 0.25 }));
    expect(ctx.sys.carOverlapsParked(narrow, 0, 0, 0)).toBe(false);
    ctx.parkedList[0].x = 0.45;
    expect(ctx.sys.carOverlapsParked(narrow, 0, 0, 0)).toBe(true);
  });

  it('pickExitSpot prefers the left side, then right, then behind/in front, passing skipParkedId', () => {
    const v = { x: 20.6, z: 25, yaw: 0, halfWidth: 1, halfLength: 2.4 };

    const a = makeGame();
    const spot0 = a.sys.pickExitSpot(v);
    expect(spot0.x).toBeCloseTo(22.35, 6);
    expect(spot0.z).toBeCloseTo(25, 6);
    expect(a.hitCalls).toHaveLength(1);
    expect(a.hitCalls[0][2]).toBe(0.42);
    expect(a.hitCalls[0][3]).toBe(-1);

    const b = makeGame();
    b.setHit((x) => (Math.abs(x - 22.35) < 1e-6 ? { id: 7 } : null));
    const spot1 = b.sys.pickExitSpot(v, 7);
    expect(spot1.x).toBeCloseTo(18.85, 6);
    expect(spot1.z).toBeCloseTo(25, 6);
    expect(b.hitCalls).toHaveLength(2);
    expect(b.hitCalls.every((c) => c[2] === 0.42 && c[3] === 7)).toBe(true);

    const c = makeGame();
    c.setHit((x, z) => (Math.abs(z - 25) < 1e-6 ? { id: 1 } : null));
    const spot2 = c.sys.pickExitSpot(v);
    expect(spot2.x).toBeCloseTo(20.6, 6);
    expect(spot2.z).toBeCloseTo(21.75, 6);

    const d = makeGame();
    d.setHit(() => ({ id: 1 }));
    const fallback = d.sys.pickExitSpot(v);
    expect(fallback.x).toBeCloseTo(22.35, 6);
    expect(fallback.z).toBeCloseTo(25, 6);
    expect(d.hitCalls).toHaveLength(4);
  });

  it('moveCarConstrained moves, slides a single axis and blocks when both axes collide', () => {
    const ok = makeGame();
    const v1 = { x: 0, z: 10, y: 0, yaw: 0, halfWidth: 1, halfLength: 2.4 };
    expect(ok.sys.moveCarConstrained(v1, 0.5, 0.2)).toBe('ok');
    expect(v1.x).toBeCloseTo(0.5, 6);
    expect(v1.z).toBeCloseTo(10.2, 6);

    const slide = makeGame();
    slide.parkedList.push(parkedCar(3, 10));
    const v2 = { x: 0, z: 10, y: 0, yaw: 0, halfWidth: 1, halfLength: 2.4 };
    expect(slide.sys.moveCarConstrained(v2, 3, 1)).toBe('slide');
    expect(v2.x).toBe(0);
    expect(v2.z).toBeCloseTo(11, 6);

    const blocked = makeGame();
    blocked.parkedList.push(parkedCar(0, 10));
    const v3 = { x: 0, z: 10, y: 0, yaw: 0, halfWidth: 1, halfLength: 2.4 };
    expect(blocked.sys.moveCarConstrained(v3, 0.1, 0.1)).toBe('blocked');
    expect(v3.x).toBe(0);
    expect(v3.z).toBe(10);
  });

  it('exitCar parks the car, resets tyre/boost state, moves the player out and handles silent vs loud', () => {
    const empty = makeGame();
    empty.game.player.mode = 'car';
    empty.game.player.actionCooldown = 0.1;
    empty.sys.exitCar({ silent: true });
    expect(empty.game.player.mode).toBe('foot');
    expect(empty.game.player.actionCooldown).toBe(0.45);
    expect(empty.parkedList).toHaveLength(0);

    const ctx = makeGame();
    const rec = { id: 5, taken: true, home: null, owned: false, mesh: { parent: null, visible: false } };
    ctx.parkedList.push(rec);
    const v = makeFakeVehicle({ x: 20.6, z: 25, y: 0.4, yaw: 0, speed: 4, hp: 70, maxHp: 100, fuel: 30, parkedId: 5, tireFlatT: 0.7 });
    ctx.game.vehicle = v;
    ctx.game.spawn.playerVehicle = v;
    ctx.game.player.mode = 'car';
    ctx.sys.exitCar({ silent: true });
    expect(v.tireFlatT).toBe(0);
    expect(rec.taken).toBe(false);
    expect(rec.owned).toBe(true);
    expect(ctx.game.vehicle).toBeNull();
    expect(ctx.game.spawn.playerVehicle).toBeNull();
    expect(ctx.game.player.mode).toBe('foot');
    expect(ctx.game.player.x).toBeCloseTo(22.35, 6);
    expect(ctx.game.player.z).toBeCloseTo(25, 6);
    expect(ctx.game.player.yaw).toBe(0);
    expect(ctx.game.player.speed).toBe(0);
    expect(ctx.game.player.groundY).toBeCloseTo(0.2, 6);
    expect(ctx.game.player.grounded).toBe(true);
    expect(ctx.game.lighting.playerHeadlight.intensity).toBe(0);
    expect(ctx.calls).toContainEqual(['setMode', 'foot']);
    expect(ctx.calls).toContainEqual(['scale', PELICAN_SCALE]);
    expect(ctx.calls).toContainEqual(['setOnFoot', true]);
    expect(ctx.calls).toContainEqual(['setEngine', false, 'car', 0, 0]);
    expect(ctx.calls).not.toContain('sfxClick');
    expect(ctx.calls).not.toContain('sfxLand');
    expect(ctx.calls.some((c) => Array.isArray(c) && c[0] === 'jumpDust')).toBe(false);

    const loud = makeGame();
    loud.game.vehicle = makeFakeVehicle({ x: 20.6, z: 25, yaw: 0, parkedId: -1 });
    loud.game.player.mode = 'car';
    loud.sys.exitCar();
    expect(loud.calls).toContain('sfxClick');
    expect(loud.calls).toContain('sfxLand');
    expect(loud.calls.some((c) => Array.isArray(c) && c[0] === 'jumpDust')).toBe(true);
    expect(loud.parkedList).toHaveLength(1);
    expect(loud.parkedList[0].owned).toBe(true);
  });

  it('explodeVehicle plays FX in order, clears the car, resets the parked record and knocks the player out', () => {
    const ctx = makeGame();
    const recMesh = { parent: { remove() {} }, visible: true };
    const rec = {
      id: 5, taken: true, hp: 12, maxHp: 100, owned: true,
      home: { x: 20.6, z: 25, yaw: 0 }, mesh: recMesh,
      x: 20.6, z: 25, yaw: 0, halfWidth: 1, halfLength: 2.4,
    };
    ctx.parkedList.push(rec);
    const v = makeFakeVehicle({ x: 20.6, z: 25, y: 0.4, yaw: 0, speed: 6, hp: -1, parkedId: 5, group: null });
    ctx.game.vehicle = v;
    ctx.game.spawn.playerVehicle = v;
    ctx.game.player.mode = 'car';
    ctx.game.player.x = 20.6;
    ctx.game.player.z = 25;
    ctx.game.player.groundY = 0.2;

    ctx.sys.explodeVehicle();
    const labels = ctx.calls.map((c) => (Array.isArray(c) ? c[0] : c));
    expect(labels.slice(0, 6)).toEqual(['explosion', 'sfxExplosion', 'sfxCrash', 'shake', 'flashHit', 'hurtFlash']);
    const exp = ctx.calls[0];
    expect(exp[1]).toBeCloseTo(20.6, 6);
    expect(exp[2]).toBeCloseTo(1.2, 6);
    expect(exp[3]).toBeCloseTo(25, 6);
    expect(ctx.toasts[0].title).toBe('汽车爆炸了！');

    expect(rec.taken).toBe(true);
    expect(rec.hp).toBe(100);
    expect(rec.owned).toBe(false);
    expect(recMesh.visible).toBe(false);
    expect(recMesh.parent).toBe(ctx.parkedGroup);
    expect(ctx.game.spawn.playerVehicle).toBeNull();
    expect(ctx.game.vehicle).toBeNull();
    expect(ctx.game.lighting.playerHeadlight.intensity).toBe(0);

    const p = ctx.game.player;
    expect(p.mode).toBe('foot');
    expect(p.x).toBeCloseTo(22.35, 6);
    expect(p.z).toBeCloseTo(25, 6);
    expect(p.yaw).toBe(0);
    expect(p.speed).toBe(0);
    expect(p.groundY).toBeCloseTo(0.2, 6);
    expect(p.jumpY).toBe(0);
    expect(p.jumpVel).toBe(0);
    expect(p.grounded).toBe(true);
    expect(p.boosting).toBe(false);
    expect(p.boostT).toBe(0);
    expect(p.steerVis).toBe(0);
    expect(p.knockVx).toBeCloseTo(8, 6);
    expect(p.knockVz).toBeCloseTo(0, 6);
    expect(ctx.game.lastHitCause).toBe('vehicle');
    expect(ctx.calls).toContainEqual(['damagePlayer', DAMAGE.explosion, { cause: 'vehicle', floater: '汽车爆炸！' }]);
    expect(ctx.calls).toContainEqual(['scale', PELICAN_SCALE]);
    expect(ctx.calls).toContainEqual(['setOnFoot', true]);
    expect(ctx.calls).toContainEqual(['setMode', 'foot']);
    expect(labels.indexOf('explosion')).toBeLessThan(labels.indexOf('damagePlayer'));
    expect(labels.indexOf('damagePlayer')).toBeLessThan(labels.indexOf('setMode'));
    expect(ctx.hitCalls[0][3]).toBe(5);

    // ad-hoc stolen car (no parked record): removes the mesh from its parent
    const ctx2 = makeGame();
    const parent = { removed: [], remove(m) { this.removed.push(m); } };
    const group = { parent };
    const v2 = makeFakeVehicle({ x: 20.6, z: 25, yaw: 0, parkedId: -1, group });
    ctx2.game.vehicle = v2;
    ctx2.sys.explodeVehicle();
    expect(parent.removed).toEqual([group]);
    expect(ctx2.game.vehicle).toBeNull();
    expect(ctx2.hitCalls[0][3]).toBe(-1);

    const ctx3 = makeGame();
    ctx3.sys.explodeVehicle(); // no vehicle → no-op
    expect(ctx3.calls).toHaveLength(0);
  });

  it('updateCarControl advances the driving model, drains fuel, mirrors the player and damages on crashes', () => {
    const ctx = makeGame();
    ctx.game.keys.accel = true;
    const v = makeDrivable();
    ctx.game.vehicle = v;
    ctx.sys.updateCarControl(1 / 60, 1 / 60);
    expect(v.speed).toBeGreaterThan(0.5);
    expect(v.speed).toBeLessThan(13.8);
    expect(v.throttle).toBeCloseTo(v.accelVis, 6);
    expect(v.fuel).toBeLessThan(20);
    expect(v.z).toBeGreaterThan(10);
    const p = ctx.game.player;
    expect(p.x).toBeCloseTo(v.x, 6);
    expect(p.z).toBeCloseTo(v.z, 6);
    expect(p.yaw).toBe(v.yaw);
    expect(p.speed).toBe(v.speed);
    expect(p.groundY).toBe(v.y);
    expect(p.grounded).toBe(true);
    expect(v.positions).toHaveLength(1);
    expect(v.positions[0][0]).toBeCloseTo(v.x, 6);
    expect(v.positions[0][1]).toBeCloseTo(v.y + 0.03, 6);
    expect(v.positions[0][2]).toBeCloseTo(v.z, 6);
    expect(v.rotations).toHaveLength(1);
    expect(v.night).toBe(0.5);
    expect(ctx.game.lighting.playerHeadlight.intensity).toBeCloseTo(39, 6);
    expect(v.lights).toHaveLength(1);

    // low-fuel warning fires once when crossing 20%
    const low = makeGame();
    const lv = makeDrivable({ fuel: 1 });
    low.game.vehicle = lv;
    low.sys.updateCarControl(1 / 60, 1 / 60);
    expect(lv.fuel).toBeLessThan(1);
    expect(lv.lowFuelWarned).toBe(true);
    expect(low.toasts[0].title).toBe('油量不足！');

    // blocked ahead → bounce, crash FX and vehicle damage
    const crash = makeGame();
    const cv = makeDrivable({ x: 0, z: 10, speed: 12 });
    crash.game.vehicle = cv;
    crash.parkedList.push(parkedCar(0, 14.45));
    crash.sys.updateCarControl(1 / 60, 1 / 60);
    expect(cv.speed).toBeLessThan(0);
    expect(cv.hp).toBe(86); // impact > 9 → 14 damage
    expect(cv.shakeT).toBeGreaterThan(0);
    expect(cv.impacts).toBeGreaterThan(0);
    expect(crash.calls).toContain('sfxCrash');
    expect(crash.calls.some((c) => Array.isArray(c) && c[0] === 'shake')).toBe(true);
    expect(crash.game.player.x).toBeCloseTo(cv.x, 6);
    expect(crash.game.player.z).toBeCloseTo(cv.z, 6);
  });
});
