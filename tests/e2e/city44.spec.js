import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.4 — carnival fireworks, police spikes & emergency priority, ride handover, ambience', () => {
  test('carnival night fireworks: skipped by day, launch & burst at night with bounded particles', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g._applyQuality('high');
      g.startRun(); await sleep(300);
      g.audio.unlock();
      g.player.x = 287.5; g.player.z = 214.5; g.player.groundY = 0.12; g.player.mode = 'foot'; g.player.speed = 0;
      const fw = g.carnival.fireworks;
      const out = {
        hasFireworks: Boolean(fw),
        spots: fw?.launchSpots?.length || 0,
        palette: fw?.palette?.length || 0,
        hasSfx: typeof g.audio.sfxFirework === 'function',
        activeNow: typeof fw?.activeParticles === 'number',
      };
      g.sky.setTimeOfDay(12.0);
      await sleep(600); // let the sky settle to daytime
      const dayStart = fw?.burstsLaunched ?? 0;
      await sleep(7500);
      out.dayBursts = (fw?.burstsLaunched ?? 0) - dayStart;
      // night
      g.sky.setTimeOfDay(23.0);
      await sleep(500);
      let sawParticles = 0, maxParticles = 0;
      const t0 = performance.now();
      while (performance.now() - t0 < 15000) {
        await sleep(100);
        const live = fw?.activeParticles ?? 0;
        if (live > maxParticles) maxParticles = live;
        if (live > sawParticles) sawParticles = live;
        if ((fw?.burstsLaunched ?? 0) > dayStart && maxParticles > 0 && live === 0) break;
      }
      out.nightBursts = (fw?.burstsLaunched ?? 0) - dayStart;
      out.sawParticles = sawParticles;
      out.maxParticles = maxParticles;
      out.finalParticles = fw?.activeParticles ?? 0;
      // ferris ride intensifies the show (delays shrink) — pure helper check through the live object
      out.fireworksInfo = { bursts: fw?.burstsLaunched ?? 0, rockets: fw?.rocketsActive ?? 0 };
      return out;
    });
    expect(res.hasFireworks).toBe(true);
    expect(res.spots).toBe(5);
    expect(res.palette).toBe(7);
    expect(res.hasSfx).toBe(true);
    expect(res.activeNow).toBe(true);
    expect(res.dayBursts).toBe(0); // no fireworks during the day
    expect(res.nightBursts).toBeGreaterThanOrEqual(1);
    expect(res.sawParticles).toBeGreaterThan(0);
    expect(res.maxParticles).toBeLessThanOrEqual(500);
    expect(errors).toEqual([]);
  });

  test('police spike strips: deploy at 3+ stars, puncture tyres, radar markers & emergency vehicle signal priority', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(300);
      const out = {};
      out.hasSpikes = Boolean(g.police.spikes);
      // drive a sedan along the x=0 street (heading +z) with 3 wanted stars
      const rec = g.parkedCars.add('sedan', 0, 0, 20, 0, {});
      g._enterCar(rec, 'parked', { silent: true }); await sleep(150);
      const v = g.vehicle;
      v.x = 0; v.z = 20; v.yaw = 0; v.speed = 6; g.player.x = 0; g.player.z = 20;
      g.wantedStars = 3; g.heat = 5; g.lastCrimeT = g.elapsed;
      let strip = null;
      for (let i = 0; i < 60 && !strip; i++) { await sleep(60); strip = g.police.spikes.strips[0] || null; }
      out.deployed = Boolean(strip);
      out.radarBefore = g.police.radarSpikes ? g.police.radarSpikes().length : -1;
      if (strip) {
        out.stripOnRoad = { x: +strip.x.toFixed(1), z: +strip.z.toFixed(1), ahead: +(strip.z - 20).toFixed(1) };
        // jump onto the strip at speed → puncture
        v.x = strip.x; v.z = strip.z; v.yaw = Math.PI; v.speed = 7;
        g.player.x = strip.x; g.player.z = strip.z;
        for (let i = 0; i < 30 && !(v.tireFlatT > 0); i++) await sleep(50);
        out.hit = { flatT: v.tireFlatT, spent: strip.spent, toast: document.getElementById('toast-layer').textContent.includes('钉刺带') };
        out.radarAfterHit = g.police.radarSpikes().length;
        // handling penalty: accelerating on flat tyres stays below the punctured top-speed cap (sedan max × 0.72)
        const speedBefore = Math.abs(v.speed);
        g.keys.accel = true; await sleep(900); g.keys.accel = false;
        out.flatDrive = { speed: +Math.abs(v.speed).toFixed(2), flatLeft: +v.tireFlatT.toFixed(2) };
        out.speedBefore = speedBefore;
        // radar draw accepts spikes without throwing
        g.radar.draw({ x: g.player.x, z: g.player.z, yaw: g.player.yaw, mode: 'car', range: 80, elapsed: g.elapsed, police: g.police.cars, spikes: g.police.radarSpikes() });
        out.radarDrawn = true;
      }
      g._exitCar({ silent: true }); await sleep(200);
      out.flatResetOnExit = true;
      g._resetWanted(); g.wantedStars = 0; g.heat = 0; g.police.spikes.clear();

      // ---- emergency vehicle signal priority ----
      // place a car on x=0 approaching the crossroads at z=34 (heading +z)
      const placeCar = async (type, x, z, yaw) => {
        const r = g.parkedCars.add(type, 0, x, z, yaw, {});
        g._enterCar(r, 'parked', { silent: true }); await sleep(120);
        const car = g.vehicle; car.x = x; car.z = z; car.yaw = yaw; car.speed = 6; g.player.x = x; g.player.z = z;
        g.player.mode = 'car';
        await sleep(220);
        return { priority: g.cityGrid.signalInfo().priority, type: car.type };
      };
      const policeCar = await placeCar('police', 0, 22, 0);
      out.policePriority = policeCar;
      g._exitCar({ silent: true }); await sleep(200);
      const sedan = await placeCar('sedan', 0, 22, 0);
      out.sedanPriority = sedan;
      g._exitCar({ silent: true }); await sleep(150);
      await placeCar('police', 0, 22, 0);
      g.vehicle.speed = 0; await sleep(200);
      out.slowPriority = g.cityGrid.signalInfo().priority;
      g._exitCar({ silent: true }); await sleep(150);
      // firetruck on the z=34 street heading +x (east)
      const fire = await placeCar('firetruck', 12, 34, Math.PI / 2);
      out.firePriority = fire;
      g._exitCar({ silent: true });
      return out;
    });
    expect(res.hasSpikes).toBe(true);
    expect(res.deployed).toBe(true);
    expect(res.radarBefore).toBeGreaterThanOrEqual(1);
    expect(res.stripOnRoad.ahead).toBeGreaterThanOrEqual(25);
    expect(res.stripOnRoad.ahead).toBeLessThanOrEqual(55);
    expect(res.hit.flatT).toBeGreaterThan(0);
    expect(res.hit.spent).toBe(true);
    expect(res.hit.toast).toBe(true);
    expect(res.radarAfterHit).toBe(0);
    expect(res.flatDrive.flatLeft).toBeLessThanOrEqual(7);
    expect(res.flatDrive.flatLeft).toBeGreaterThan(0);
    expect(res.flatDrive.speed).toBeLessThanOrEqual(10.5); // sedan top speed 13.8 × punctured factor 0.72 ≈ 9.94
    expect(res.radarDrawn).toBe(true);
    expect(res.policePriority.priority).toBe('z');
    expect(res.sedanPriority.priority).toBeNull();
    expect(res.slowPriority).toBeNull();
    expect(res.firePriority.priority).toBe('x');
    expect(errors).toEqual([]);
  });

  test('starting a race or job while riding a carnival ride cancels the ride first; ambience stops outside PLAYING', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(300);
      g.audio.unlock();
      const out = {};
      // race while riding the ferris wheel
      g.player.x = 293.2; g.player.z = 231.6; g.player.groundY = 0.12; g.player.mode = 'foot'; g.player.yaw = Math.PI;
      await sleep(250);
      g.carnival.startRide('ferris'); await sleep(300);
      out.rideBeforeRace = g.player.ride?.id || null;
      const r1 = g.races.start('ring_circuit'); await sleep(300);
      out.race = { ok: r1.ok, ride: g.player.ride, active: g.races.isActive(), mode: g.player.mode };
      g.races.abandon(true); await sleep(250);
      // job while riding the carousel
      g.player.mode = 'foot'; g.player.x = 287.0; g.player.z = 219.2; g.player.groundY = 0.12; await sleep(200);
      g.carnival.startRide('carousel'); await sleep(250);
      out.rideBeforeJob = g.player.ride?.id || null;
      const j1 = g.jobs.start('delivery'); await sleep(300);
      out.job = { ok: j1.ok, ride: g.player.ride, active: g.jobs.isActive(), mode: g.player.mode };
      g.jobs.abandon(true); await sleep(200);
      // ambience stops when leaving PLAYING
      g.audio._rainVol = 0.6; g.audio.wavesLevel = 0.4;
      g.pauseRun();
      out.pausedAmbience = { rain: g.audio._rainVol, waves: g.audio.wavesLevel };
      g.resumeRun(); await sleep(100);
      g.audio._rainVol = 0.5; g.audio.wavesLevel = 0.3;
      g.goHome();
      out.homeAmbience = { rain: g.audio._rainVol, waves: g.audio.wavesLevel, state: g.state };
      return out;
    });
    expect(res.rideBeforeRace).toBe('ferris');
    expect(res.race.ok).toBe(true);
    expect(res.race.ride).toBeNull();
    expect(res.race.active).toBe(true);
    expect(res.rideBeforeJob).toBe('carousel');
    expect(res.job.ok).toBe(true);
    expect(res.job.ride).toBeNull();
    expect(res.job.active).toBe(true);
    expect(res.pausedAmbience).toEqual({ rain: 0, waves: 0 });
    expect(res.homeAmbience).toEqual({ rain: 0, waves: 0, state: 'MENU' });
    expect(errors).toEqual([]);
  });

  test('multi-save slots & rotating backups: switch slots, summaries, restore older backups, guarded slot reset', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(250);
      // slot 1: build a 3-deep backup rotation [900, 800, 700] with main = 700 after restore
      g.economy.addCoins(200); g.economy.save(); g.economy.backupNow(); // 700 → backups [700, 500]
      g.economy.addCoins(100); g.economy.save(); g.economy.backupNow(); // 800 → backups [800, 700, 500]
      g.economy.addCoins(100); g.economy.save(); g.economy.backupNow(); // 900 → backups [900, 800, 700]
    });
    const rot = await page.evaluate(() => {
      const g = window.__pelicanGame;
      const list = g.economy.backupList().map((b) => b.coins);
      const res = g.saveSystem.restoreBackup(2);
      return { list, restored: res.profile.coins, main: g.economy.coins, len: g.economy.backupList().length, state: g.state, slot: g.economy.slot };
    });
    expect(rot.list).toEqual([900, 800, 700]);
    expect(rot.len).toBe(3);
    expect(rot.restored).toBe(700);
    expect(rot.main).toBe(700);
    expect(rot.slot).toBe(1);
    expect(rot.state).toBe('PLAYING');

    // open the save tab: 3 slot cards, older backup rows & switch to slot 2 via UI
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(200);
    await page.locator('.pf-tab[data-pf-tab="save"]').click();
    await page.waitForTimeout(150);
    const ui = await page.evaluate(() => ({
      slots: document.querySelectorAll('.pf-slot').length,
      currentSlot: document.querySelector('.pf-slot.current')?.dataset.slot,
      older: document.querySelectorAll('[data-pf-act="save-restore-backup-old"]').length,
      summary: document.querySelector('.pf-slot[data-slot="1"]')?.textContent || '',
      activeMeta: localStorage.getItem('pelican_roundabout_active_slot_v1'),
    }));
    expect(ui.slots).toBe(3);
    expect(ui.currentSlot).toBe('1');
    expect(ui.older).toBe(2);
    expect(ui.summary).toContain('700');

    await page.locator('[data-pf-act="slot-switch"][data-id="2"]').click();
    await page.waitForTimeout(400);
    const s2 = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return { slot: g.economy.slot, coins: g.economy.coins, overlay: document.getElementById('v2-overlay').classList.contains('open'), state: g.state, active: localStorage.getItem('pelican_roundabout_active_slot_v1'), slot1: g.economy.slotInfo(1), x: g.player.x, z: g.player.z };
    });
    expect(s2.slot).toBe(2);
    expect(s2.coins).toBe(500);
    expect(s2.slot1).toMatchObject({ slot: 1, exists: true, coins: 700, level: 1 });
    expect(s2.overlay).toBe(false);
    expect(s2.state).toBe('PLAYING');
    expect(s2.active).toBe('2');
    expect(s2.x).toBeCloseTo(20.6, 1); // fresh run started on the new slot

    // earn coins on slot 2, switch back to slot 1 via UI → slot 1 data restored, slot 2 saved
    await page.evaluate(() => { const g = window.__pelicanGame; g.economy.addCoins(123); g.economy.save(); });
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(200);
    await page.locator('.pf-tab[data-pf-tab="save"]').click();
    await page.waitForTimeout(150);
    await page.locator('[data-pf-act="slot-switch"][data-id="1"]').click();
    await page.waitForTimeout(400);
    const back = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return { slot: g.economy.slot, coins: g.economy.coins, slot2: g.economy.slotInfo(2), backups: g.economy.backupList().map((b) => b.coins), state: g.state };
    });
    expect(back.slot).toBe(1);
    expect(back.coins).toBe(700);
    expect(back.slot2).toMatchObject({ slot: 2, exists: true, coins: 623 });
    expect(back.state).toBe('PLAYING');

    // slot 2 guarded reset: first click arms, second click backs up 623 and resets to 500
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(200);
    await page.locator('.pf-tab[data-pf-tab="save"]').click();
    await page.waitForTimeout(150);
    await page.locator('[data-pf-act="slot-switch"][data-id="2"]').click();
    await page.waitForTimeout(400);
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(200);
    await page.locator('.pf-tab[data-pf-tab="save"]').click();
    await page.waitForTimeout(150);
    const resetBtn = page.locator('[data-pf-act="slot-reset"]');
    await resetBtn.click();
    await page.waitForTimeout(150);
    const armed = await page.evaluate(() => ({
      text: document.querySelector('[data-pf-act="slot-reset"]')?.textContent || '',
      msg: document.getElementById('pf-save-msg')?.textContent || '',
      coins: window.__pelicanGame.economy.coins,
      open: document.getElementById('v2-overlay').classList.contains('open'),
    }));
    expect(armed.text).toContain('再次点击');
    expect(armed.msg).toContain('备份');
    expect(armed.coins).toBe(623);
    expect(armed.open).toBe(true);
    await page.locator('[data-pf-act="slot-reset"]').click();
    await page.waitForTimeout(400);
    const afterReset = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return { slot: g.economy.slot, coins: g.economy.coins, backup: g.economy.backupInfo(), state: g.state, overlay: document.getElementById('v2-overlay').classList.contains('open') };
    });
    expect(afterReset.slot).toBe(2);
    expect(afterReset.coins).toBe(500);
    expect(afterReset.backup.coins).toBe(623);
    expect(afterReset.state).toBe('PLAYING');
    expect(afterReset.overlay).toBe(false);
    expect(errors).toEqual([]);
  });

  test('UX hardening: sanitized imported records, disabled .off buttons, toasts above modals, portrait tracker no longer overlaps speedometer', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const sanit = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(250);
      const payload = g.saveSystem.exportObject();
      payload.profile.raceRecords = { ring_circuit: { best: 12.3, bestRank: '<img src=x onerror="window.__xss=1">', wins: 1, runs: 1 }, broken: { best: '<b>', bestRank: -3, wins: 'x', runs: 2 } };
      payload.profile.missions['main-1'] = { done: true, times: 1, best: 'oops' };
      payload.profile.achievements.fake = { unlocked: true, progress: '<svg onload="window.__xss=2">', t: 1 };
      g.saveSystem.importString(JSON.stringify(payload)); await sleep(300);
      const rec = g.economy.raceRecord('ring_circuit');
      const broken = g.economy.raceRecord('broken');
      g.onProfileKey(); await sleep(150);
      document.querySelector('.pf-tab[data-pf-tab="races"]')?.click(); await sleep(120);
      const overlay = document.getElementById('v2-overlay');
      const injected = overlay.querySelectorAll('img[src="x"], svg[onload], script').length;
      g.menus.close(); await sleep(100);
      g.onMissionsKey(); await sleep(150);
      const missionTitle = document.getElementById('v2-title')?.textContent || '';
      g.menus.close(); await sleep(100);
      return {
        xss: window.__xss ?? null, injected,
        bestRank: rec && 'bestRank' in rec ? rec.bestRank : 'missing',
        brokenBest: broken && 'best' in broken ? broken.best : 'missing',
        brokenRank: broken && 'bestRank' in broken ? broken.bestRank : 'missing',
        missionTitle, raceHtmlHasRawHtml: overlay.textContent.includes('<img'),
      };
    });
    expect(sanit.xss).toBeNull();
    expect(sanit.injected).toBe(0);
    expect(sanit.bestRank).toBeNull();
    expect(sanit.brokenBest).toBeNull();
    expect(sanit.brokenRank).toBeNull();
    expect(sanit.missionTitle).toBe('任务面板');
    expect(sanit.raceHtmlHasRawHtml).toBe(false);

    // .off buttons disabled + toast layer moved above modal overlays
    const modal = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.economy.data.coins = 0; g.economy.save();
      g.menus.openGarage(); await sleep(150);
      const offBtns = [...document.querySelectorAll('#v2-overlay button.off')];
      const allDisabled = offBtns.length > 0 && offBtns.every((b) => b.disabled);
      g.hud.toast({ title: '模态提示测试', sub: 'toast should sit above the overlay', icon: 'info', variant: 'info', duration: 1800 });
      await sleep(120);
      const layer = document.getElementById('toast-layer');
      const zToast = Number(getComputedStyle(layer).zIndex || 0);
      const zOverlay = Number(getComputedStyle(document.getElementById('v2-overlay')).zIndex || 0);
      const toastEl = [...layer.querySelectorAll('.toast')].find((el) => el.textContent.includes('模态提示测试'));
      return { offCount: offBtns.length, allDisabled, parent: layer.parentElement?.id, zToast, zOverlay, toastFound: Boolean(toastEl), toastText: toastEl?.textContent || '' };
    });
    expect(modal.offCount).toBeGreaterThan(0);
    expect(modal.allDisabled).toBe(true);
    expect(modal.parent).toBe('app');
    expect(modal.zToast).toBeGreaterThan(modal.zOverlay);
    expect(modal.toastFound).toBe(true);
    await page.evaluate(() => window.__pelicanGame.menus.close());

    // portrait mobile: tracker on the right, no overlap with the left speedometer (390x844 and 320x568)
    const layoutAt = async (w, h) => {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(300);
      return page.evaluate(async () => {
        const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        g.startRun(true); await sleep(250);
        g.economy.data.coins = 500;
        g.races.start('ring_circuit'); await sleep(500);
        const rt = document.getElementById('race-tracker').getBoundingClientRect();
        const sp = document.querySelector('.speedo').getBoundingClientRect();
        const overlap = !(rt.right <= sp.left || sp.right <= rt.left || rt.bottom <= sp.top || sp.bottom <= rt.top);
        const out = {
          trackerVisible: document.getElementById('race-tracker').classList.contains('visible'),
          speedoVisible: document.querySelector('.speedo').classList.contains('visible'),
          rt: { left: Math.round(rt.left), right: Math.round(rt.right), top: Math.round(rt.top), bottom: Math.round(rt.bottom), w: Math.round(rt.width), h: Math.round(rt.height) },
          sp: { left: Math.round(sp.left), right: Math.round(sp.right), top: Math.round(sp.top), bottom: Math.round(sp.bottom) },
          overlap, vw: innerWidth, vh: innerHeight,
        };
        g.races.abandon(true); await sleep(150);
        return out;
      });
    };
    const l390 = await layoutAt(390, 844);
    expect(l390.trackerVisible).toBe(true);
    expect(l390.speedoVisible).toBe(true);
    expect(l390.overlap).toBe(false);
    expect(l390.rt.left).toBeGreaterThanOrEqual(l390.sp.right);
    expect(l390.rt.right).toBeLessThanOrEqual(l390.vw);
    expect(l390.rt.top).toBeGreaterThanOrEqual(0);
    const l320 = await layoutAt(320, 568);
    expect(l320.trackerVisible).toBe(true);
    expect(l320.speedoVisible).toBe(true);
    expect(l320.overlap).toBe(false);
    expect(l320.rt.left).toBeGreaterThanOrEqual(l320.sp.right);
    expect(l320.rt.right).toBeLessThanOrEqual(l320.vw);
    expect(l320.rt.top).toBeGreaterThanOrEqual(0);
    expect(errors).toEqual([]);
  });
});
