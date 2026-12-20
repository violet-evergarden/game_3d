import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride — core gameplay (browser)', () => {
  test('boots to the menu and starts a run on foot', async ({ page }) => {
    const errors = await bootGame(page);
    const boot = await page.evaluate(() => {
      const g = window.__pelicanGame;
      const menuVisible = document.getElementById('menu-screen').classList.contains('visible');
      const state0 = g.state;
      g.startRun();
      return { menuVisible, state0, state: g.state, mode: g.player.mode, hp: g.player.hp, maxHp: g.maxHp(), hasScore: Boolean(g.score) };
    });
    expect(boot.menuVisible).toBe(true);
    expect(boot.state0).toBe('MENU');
    expect(boot.state).toBe('PLAYING');
    expect(boot.mode).toBe('foot');
    expect(boot.hp).toBe(100);
    expect(boot.maxHp).toBe(100);
    expect(boot.hasScore).toBe(false);
    await expect(page.locator('#hud')).toHaveClass(/visible/);
    await expect(page.locator('#level-chip')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('walk → steal bike → ride → switch type → dismount', async ({ page }) => {
    const errors = await bootGame(page);
    await page.evaluate(() => window.__pelicanGame.startRun());
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame;
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const out = {};
      // walk
      const x0 = g.player.x, z0 = g.player.z;
      g.keys.accel = true; await sleep(600); g.keys.accel = false;
      out.walked = Math.hypot(g.player.x - x0, g.player.z - z0);
      // walk up to the nearest bike & press F (context action)
      const bike = g.bikes.nearest(g.player.x, g.player.z, 40);
      g.player.x = bike.x + 1.2; g.player.z = bike.z; g.player.groundY = 0.2;
      await sleep(120);
      out.promptLabel = g._cityPrompt ? g._cityPrompt.label : null;
      out.interactTarget = Boolean(g._interactTarget && g._interactTarget.kind === 'bike');
      g.tryInteract();
      await sleep(150);
      out.mode1 = g.player.mode;
      out.bikeType = g.player.currentBike?.type;
      out.heroModel = g.pelican.bike.type;
      // ride
      const bx = g.player.x, bz = g.player.z;
      g.keys.accel = true; await sleep(900); g.keys.accel = false;
      out.rode = Math.hypot(g.player.x - bx, g.player.z - bz);
      out.rideSpeed = Math.abs(g.player.speed);
      // dismount
      g.tryInteract();
      await sleep(150);
      out.mode2 = g.player.mode;
      out.bikeDropped = Boolean(g.bikes.list.find((b) => !b.taken && b.type === out.bikeType));
      // distinct bike stats: mount a road bike then a standard one
      const st = g.bikes.addTemp('standard', g.player.x + 0.5, g.player.z, g.player.yaw);
      g._mountBike(st, { silent: true }); await sleep(60);
      const s1 = g._bikeStats();
      g._dismountBike({ silent: true }); await sleep(60);
      const rd = g.bikes.addTemp('road', g.player.x + 0.5, g.player.z, g.player.yaw);
      g._mountBike(rd, { silent: true }); await sleep(60);
      const s2 = g._bikeStats();
      out.stdMax = s1.max; out.roadMax = s2.max;
      out.pelicanSwapped = g.pelican.bike.type;
      g._dismountBike({ silent: true });
      return out;
    });
    expect(res.walked).toBeGreaterThan(0.8);
    expect(res.interactTarget || res.promptLabel).toBeTruthy();
    expect(res.mode1).toBe('bike');
    expect(res.bikeType).toBeTruthy();
    expect(res.heroModel).toBe(res.bikeType);
    expect(res.rode).toBeGreaterThan(2);
    expect(res.rideSpeed).toBeGreaterThan(4);
    expect(res.mode2).toBe('foot');
    expect(res.bikeDropped).toBe(true);
    expect(res.roadMax).toBeGreaterThan(res.stdMax);
    expect(res.pelicanSwapped).toBe('road');
    expect(errors).toEqual([]);
  });

  test('car: enter, drive, hit traffic, explode & eject', async ({ page }) => {
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(200);
      const out = {};
      const rec = g.parkedCars.list.find((c) => !c.taken && c.type === 'sport');
      g.player.x = rec.x + 2; g.player.z = rec.z;
      await sleep(80);
      g.tryInteract(); await sleep(120);
      out.mode1 = g.player.mode; out.vehicleType = g.vehicle?.type;
      const x0 = g.vehicle.x, z0 = g.vehicle.z;
      g.keys.accel = true; await sleep(800); g.keys.accel = false;
      out.drove = Math.hypot(g.vehicle.x - x0, g.vehicle.z - z0);
      // ram a scripted stationary car placed ahead on the road
      const edge = g.traffic.graph.edges[0];
      const parked = g.traffic.addScriptedCar('sedan', 0, edge, edge.length * 0.5, { speed: 0, ignoreFollow: true, ignoreSignals: true });
      parked.speed = 0; parked.baseSpeed = 0;
      const fx = Math.sin(parked.yaw), fz = Math.cos(parked.yaw);
      g.vehicle.x = parked.x - fx * 4.2; g.vehicle.z = parked.z - fz * 4.2; g.vehicle.yaw = parked.yaw; g.vehicle.velYaw = parked.yaw;
      const hp0 = g.vehicle.hp;
      g.vehicle.speed = 9; g.vehicle.crashCooldown = 0;
      await sleep(320);
      out.crashedHp = g.vehicle ? g.vehicle.hp : -1;
      out.carSkidded = parked.skidded || !parked.active;
      out.hp0 = hp0;
      // explosion
      if (g.vehicle) g._damageVehicle(9999);
      await sleep(260);
      out.mode2 = g.player.mode; out.vehicleGone = g.vehicle === null;
      out.particles = g.effects.aliveCount;
      return out;
    });
    expect(res.mode1).toBe('car');
    expect(res.vehicleType).toBe('sport');
    expect(res.drove).toBeGreaterThan(2);
    expect(res.crashedHp).toBeLessThan(res.hp0);
    expect(res.carSkidded).toBe(true);
    expect(res.mode2).toBe('foot');
    expect(res.vehicleGone).toBe(true);
    expect(res.particles).toBeGreaterThan(4);
    expect(errors).toEqual([]);
  });

  test('character death leads to the game-over screen', async ({ page }) => {
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(200);
      g.player.hp = 8; g.player.invulnerable = 0;
      const hitPos = new g._v.hit.constructor(g.player.x, 1.0, g.player.z);
      g._footImpact(g.player.x - 3, g.player.z, 0, hitPos, true, 'crash');
      const dying = g.dying;
      await sleep(1600);
      return { dying, state: g.state, overlay: document.getElementById('gameover-screen').classList.contains('visible'), hp: g.player.hp };
    });
    expect(res.dying).toBe(true);
    expect(res.state).toBe('GAME_OVER');
    expect(res.overlay).toBe(true);
    expect(res.hp).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  test('police chase: wanted level summons cruisers and hiding clears it', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(200);
      g._addHeat(1.0, 'test crime');
      const stars = g.wantedStars;
      let cruiser = false;
      for (let i = 0; i < 90 && !cruiser; i++) { await sleep(100); cruiser = g.police.cars.some((c) => c.active); }
      // hide inside the 24h convenience store until the heat decays to zero
      g._enterInterior('shop24');
      let cleared = false;
      for (let i = 0; i < 150 && !cleared; i++) { await sleep(100); cleared = g.wantedStars === 0 && g.heat <= 0; }
      const out = { stars, cruiser, cleared, inInterior: g.player.inside, escapedAch: g.achievements.isUnlocked('cmb_escape1') };
      g._exitInterior();
      return out;
    });
    await page.waitForTimeout(200);
    expect(res.stars).toBeGreaterThanOrEqual(1);
    expect(res.cruiser).toBe(true);
    expect(res.inInterior).toBe('shop24');
    expect(res.cleared).toBe(true);
    expect(res.escapedAch).toBe(true);
    expect(errors).toEqual([]);
  });

  test('mission success and failure flows', async ({ page }) => {
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(200);
      const out = {};
      const coins0 = g.economy.coins;
      const acc = g.missions.accept('main-1');
      for (const pt of g.missions.active.def.points) {
        g.player.x = pt.x; g.player.z = pt.z; g.player.groundY = 0.2;
        await sleep(120);
      }
      out.accepted = acc;
      out.done = g.economy.isMissionDone('main-1');
      out.coinsGained = g.economy.coins - coins0;
      out.activeAfterWin = g.missions.active;
      out.missionAch = g.achievements.isUnlocked('mis_first');
      // failure: timed delivery mission that runs out of time
      const coins1 = g.economy.coins;
      g.missions.accept('main-2');
      g.missions.active.t = 999;
      await sleep(180);
      out.failedCleared = g.missions.active === null;
      out.failNoReward = g.economy.coins === coins1;
      out.failNotRecorded = !g.economy.isMissionDone('main-2');
      return out;
    });
    expect(res.accepted).toBe(true);
    expect(res.done).toBe(true);
    expect(res.coinsGained).toBeGreaterThanOrEqual(180); // 180 mission reward + achievement bonuses
    expect(res.activeAfterWin).toBeNull();
    expect(res.missionAch).toBe(true);
    expect(res.failedCleared).toBe(true);
    expect(res.failNoReward).toBe(true);
    expect(res.failNotRecorded).toBe(true);
    expect(errors).toEqual([]);
  });

  test('pause / resume, restart and return to home', async ({ page }) => {
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(250);
      g.keys.accel = true; await sleep(250); g.keys.accel = false;
      const t0 = g.elapsed;
      g.pauseRun(); await sleep(120);
      const paused = { state: g.state, overlay: document.getElementById('pause-screen').classList.contains('visible'), t: g.elapsed };
      await sleep(220);
      const frozen = g.elapsed === paused.t;
      g.resumeRun(); await sleep(150);
      const resumed = g.state === 'PLAYING';
      // restart (pause menu → restart) resets the run
      g.player.x = 40; g.player.hp = 10;
      g.pauseRun(); await sleep(80);
      g.restartRun(); await sleep(250);
      const restarted = { state: g.state, mode: g.player.mode, hp: g.player.hp, maxHp: g.maxHp(), x: +g.player.x.toFixed(1), elapsed: g.elapsed };
      g.goHome(); await sleep(250);
      const menu = { state: g.state, overlay: document.getElementById('menu-screen').classList.contains('visible'), hudVisible: document.getElementById('hud').classList.contains('visible') };
      return { paused, frozen, resumed, restarted, menu, t0 };
    });
    expect(res.paused.state).toBe('PAUSED');
    expect(res.paused.overlay).toBe(true);
    expect(res.frozen).toBe(true);
    expect(res.resumed).toBe(true);
    expect(res.restarted.state).toBe('PLAYING');
    expect(res.restarted.mode).toBe('foot');
    expect(res.restarted.hp).toBe(100);
    expect(res.restarted.maxHp).toBe(100);
    expect(res.restarted.x).toBeCloseTo(20.6, 0);
    expect(res.menu.state).toBe('MENU');
    expect(res.menu.overlay).toBe(true);
    expect(res.menu.hudVisible).toBe(false);
    expect(errors).toEqual([]);
  });

  test('save data is persisted to localStorage and restored after reload', async ({ page }) => {
    const errors = await bootGame(page);
    await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(200);
      g.economy.addCoins(777);
      g.economy.buyBike('bmx');
      g.addXp(150, 'test');
      g.economy.setActiveBike('bmx');
      g.economy.save();
    });
    const before = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return { coins: g.economy.coins, level: g.progression.level, bikes: g.economy.data.bikes.owned, active: g.economy.data.bikes.active, raw: JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4')) };
    });
    expect(before.raw.saveVersion).toBe(4);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__pelicanGame && document.getElementById('boot-screen')?.classList.contains('done'), null, { timeout: 30000 });
    const after = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return { coins: g.economy.coins, outfit: g.economy.data.outfit, level: g.progression.level, bikes: g.economy.data.bikes.owned, active: g.economy.data.bikes.active };
    });
    expect(after.coins).toBe(before.coins);
    expect(after.level).toBe(before.level);
    expect(after.bikes).toContain('bmx');
    expect(after.active).toBe('bmx');
    expect(errors).toEqual([]);
  });

  test('legacy v2 save migrates automatically on boot', async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__pelicanGame, null, { timeout: 30000 });
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem('pelican_roundabout_profile_v2', JSON.stringify({
        coins: 2468, outfit: 'royal', outfits: ['classic', 'royal'], owned: [{ id: 1, type: 'suv', variant: 0, upgrades: { engine: 1, handling: 0, armor: 0 } }],
        missions: { 'main-1': { done: true, times: 1, best: null } }, records: { ko: 4 }, stats: { fish: 33 }, _nextOwnedId: 2,
      }));
    });
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__pelicanGame && document.getElementById('boot-screen')?.classList.contains('done'), null, { timeout: 30000 });
    const res = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return {
        coins: g.economy.coins, outfit: g.economy.data.outfit, owned: g.economy.data.owned[0]?.type, fish: g.economy.data.stats.fish,
        version: g.economy.data.saveVersion, migrated: g.economy.migratedFrom, persisted: JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4')).saveVersion,
      };
    });
    expect(res.coins).toBe(2468);
    expect(res.outfit).toBe('royal');
    expect(res.owned).toBe('suv');
    expect(res.fish).toBe(33);
    expect(res.version).toBe(4);
    expect(res.migrated).toEqual({ key: 'pelican_roundabout_profile_v2', version: 2 });
    expect(res.persisted).toBe(4);
  });

  test('window resize keeps canvas, camera and HUD in sync', async ({ page }) => {
    const errors = await bootGame(page);
    await page.evaluate(() => window.__pelicanGame.startRun());
    await page.setViewportSize({ width: 900, height: 600 });
    await page.waitForTimeout(350);
    const small = await page.evaluate(() => {
      const g = window.__pelicanGame;
      const c = g.sm.renderer.domElement;
      return { w: c.clientWidth, h: c.clientHeight, aspect: +g.sm.camera.aspect.toFixed(3), overflow: document.documentElement.scrollWidth - window.innerWidth };
    });
    expect(Math.abs(small.w - 900)).toBeLessThanOrEqual(2);
    expect(Math.abs(small.h - 600)).toBeLessThanOrEqual(2);
    expect(small.aspect).toBeCloseTo(1.5, 2);
    expect(small.overflow).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(300);
    const big = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return { aspect: +g.sm.camera.aspect.toFixed(3), w: g.sm.renderer.domElement.clientWidth };
    });
    expect(big.aspect).toBeCloseTo(1.6, 2);
    expect(Math.abs(big.w - 1440)).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
  });
});
