import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.1 — jobs, adaptive signals, tow truck, waypoint & adaptive audio', () => {
  test('taxi driver job: hailer → pickup → ride → drop-off → fare, rewards & cleanup', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(250);
      const out = {};
      const start = g.jobs.start('taxi');
      await sleep(250);
      out.started = start.ok;
      out.mode = g.player.mode;
      out.vehicle = g.vehicle?.type;
      out.loanerId = g.jobs.job.loanerCarId;
      // wait for a hailing pedestrian to be selected
      let hailer = null;
      for (let i = 0; i < 100 && !hailer; i++) { await sleep(100); hailer = g.jobs.job?.state === 'hailing' ? g.jobs.job.hailer : null; }
      out.hailed = Boolean(hailer);
      out.hailerPinned = Boolean(hailer?.jobPin && hailer?.jobState === 'hailing');
      out.trackerVisible = document.getElementById('job-tracker').classList.contains('visible');
      out.trackerStep = document.getElementById('jt-step').textContent;
      out.radarTarget = g.jobs.radarInfo();
      // pull the taxi up next to the hailer and stop → passenger boards
      const v = g.vehicle;
      v.x = hailer.wx; v.z = hailer.wz; v.speed = 0; v.velYaw = v.yaw = 0;
      g.player.x = v.x; g.player.z = v.z;
      let state = '';
      for (let i = 0; i < 70; i++) { await sleep(100); state = g.jobs.job?.state || ''; if (state === 'riding') break; }
      out.boardedState = state;
      out.passengerHidden = Boolean(hailer.hidden && hailer.jobState === 'riding');
      out.destName = g.jobs.job?.dest?.name;
      out.radarDest = g.jobs.radarInfo()?.target;
      await sleep(400);
      // drive to the destination (accumulate some distance first)
      const dest = g.jobs.job.dest;
      const coins0 = g.economy.coins;
      g.vehicle.x = dest.x; g.vehicle.z = dest.z; g.vehicle.speed = 0;
      g.player.x = dest.x; g.player.z = dest.z;
      let fare = null;
      for (let i = 0; i < 40; i++) { await sleep(100); fare = g.jobs.log.find((l) => l.kind === 'fare'); if (fare) break; }
      out.fare = fare || null;
      out.stateAfter = g.jobs.job?.state;
      out.coinsGained = g.economy.coins - coins0;
      out.taxiFares = g.economy.data.stats.taxiFares;
      out.taxiEarned = g.economy.data.stats.taxiEarned;
      out.ach = g.achievements.isUnlocked('job_taxi1');
      out.pedReleased = hailer.jobState === 'leaving' && hailer.jobPin === true;
      // stop working → loaner taxi cleaned up
      const stillActive = g.jobs.isActive();
      g.jobs.abandon(true);
      await sleep(200);
      out.wasActive = stillActive;
      out.afterAbandon = { active: g.jobs.isActive(), loanerGone: !g.parkedCars.list.some((c) => c.id === out.loanerId), mode: g.player.mode, trackerHidden: !document.getElementById('job-tracker').classList.contains('visible') };
      return out;
    });
    expect(res.started).toBe(true);
    expect(res.mode).toBe('car');
    expect(res.vehicle).toBe('taxi');
    expect(res.hailed).toBe(true);
    expect(res.hailerPinned).toBe(true);
    expect(res.trackerVisible).toBe(true);
    expect(res.trackerStep).toMatch(/招手|停车|接/);
    expect(res.radarTarget?.extras?.length).toBeGreaterThan(0);
    expect(res.boardedState).toBe('riding');
    expect(res.passengerHidden).toBe(true);
    expect(res.destName).toBeTruthy();
    expect(res.radarDest).toBeTruthy();
    expect(res.fare).toBeTruthy();
    expect(res.fare.total).toBeGreaterThanOrEqual(12);
    expect(res.stateAfter).toBe('idle');
    expect(res.coinsGained).toBeGreaterThanOrEqual(res.fare.total); // fare + any achievement bonuses unlocked on the way
    expect(res.taxiFares).toBe(1);
    expect(res.taxiEarned).toBe(res.fare.total);
    expect(res.ach).toBe(true);
    expect(res.pedReleased).toBe(true);
    expect(res.wasActive).toBe(true);
    expect(res.afterAbandon.active).toBe(false);
    expect(res.afterAbandon.loanerGone).toBe(true);
    expect(res.afterAbandon.mode).toBe('foot');
    expect(res.afterAbandon.trackerHidden).toBe(true);
    expect(errors).toEqual([]);
  });

  test('delivery job: e-bike loaner, pickup → timed delivery, combo payout, timeout & cleanup', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(250);
      const out = {};
      out.start = g.jobs.start('delivery').ok;
      await sleep(150);
      out.mode = g.player.mode;
      out.bike = g.player.currentBike?.type;
      out.loanerBike = Boolean(g.jobs.job.loanerBike);
      out.state1 = g.jobs.job.state;
      out.pickup = g.jobs.job.pickup?.name;
      out.dest = g.jobs.job.dest?.name;
      out.radar1 = g.jobs.radarInfo()?.target;
      // go to pickup
      const pk = g.jobs.job.pickup;
      g.player.x = pk.x; g.player.z = pk.z; g.player.groundY = 0.2;
      for (let i = 0; i < 30 && g.jobs.job.state === 'pickup'; i++) await sleep(80);
      out.state2 = g.jobs.job.state;
      out.limit = g.jobs.job.limit;
      out.timer = g.jobs.job.timer;
      out.parcelVisible = g.jobs.parcel.visible;
      out.trackerReward = document.getElementById('jt-reward').textContent;
      // deliver
      const dest = g.jobs.job.dest;
      const coins0 = g.economy.coins;
      g.player.x = dest.x; g.player.z = dest.z;
      for (let i = 0; i < 30 && g.jobs.job.state !== 'between'; i++) await sleep(80);
      out.state3 = g.jobs.job.state;
      out.combo = g.jobs.job.combo;
      out.done = g.jobs.job.done;
      out.coinsGained = g.economy.coins - coins0;
      out.deliveries = g.economy.data.stats.deliveries;
      out.bestCombo = g.economy.data.stats.bestCombo;
      out.ach = g.achievements.isUnlocked('job_del1');
      out.parcelAfter = g.jobs.parcel.visible;
      // next order appears automatically
      for (let i = 0; i < 30 && g.jobs.job.state !== 'pickup'; i++) await sleep(80);
      out.nextOrder = g.jobs.job.state;
      // timeout: pick up then let the timer run out
      const pk2 = g.jobs.job.pickup;
      g.player.x = pk2.x; g.player.z = pk2.z;
      for (let i = 0; i < 30 && g.jobs.job.state === 'pickup'; i++) await sleep(80);
      g.jobs.job.timer = 0.05;
      await sleep(250);
      out.afterTimeout = { state: g.jobs.job.state, combo: g.jobs.job.combo };
      // abandon → loaner removed, parcel hidden
      const loaner = g.jobs.job.loanerBike;
      g.jobs.abandon(true); await sleep(200);
      out.cleanup = { active: g.jobs.isActive(), mode: g.player.mode, loanerGone: !g.bikes.list.includes(loaner), parcelHidden: !g.jobs.parcel.visible };
      return out;
    });
    expect(res.start).toBe(true);
    expect(res.mode).toBe('bike');
    expect(res.loanerBike).toBe(true);
    expect(['standard', 'mountain', 'road', 'bmx', 'retro', 'electric', 'racing', 'police', 'stunt', 'golden']).toContain(res.bike);
    expect(res.state1).toBe('pickup');
    expect(res.pickup && res.dest && res.pickup !== res.dest).toBe(true);
    expect(res.radar1).toBeTruthy();
    expect(res.state2).toBe('deliver');
    expect(res.limit).toBeGreaterThan(40);
    expect(res.timer).toBeGreaterThan(0);
    expect(res.parcelVisible).toBe(true);
    expect(res.state3).toBe('between');
    expect(res.combo).toBe(1);
    expect(res.done).toBe(1);
    expect(res.coinsGained).toBeGreaterThanOrEqual(14);
    expect(res.deliveries).toBe(1);
    expect(res.bestCombo).toBeGreaterThanOrEqual(1);
    expect(res.ach).toBe(true);
    expect(res.parcelAfter).toBe(false);
    expect(res.nextOrder).toBe('pickup');
    expect(res.afterTimeout.state).toBe('between');
    expect(res.afterTimeout.combo).toBe(0);
    expect(res.cleanup.active).toBe(false);
    expect(res.cleanup.mode).toBe('foot');
    expect(res.cleanup.loanerGone).toBe(true);
    expect(res.cleanup.parcelHidden).toBe(true);
    expect(errors).toEqual([]);
  });

  test('adaptive traffic signals: gap-out, demand extension & emergency pre-emption', async ({ page }) => {
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(200);
      const cg = g.cityGrid;
      const waitPhase = async (pred, maxMs) => { const t0 = performance.now(); while (performance.now() - t0 < maxMs) { if (pred(cg.signalInfo())) return (performance.now() - t0) / 1000; await sleep(40); } return -1; };
      const out = {};
      // isolate the controller from live traffic demand / emergency feed for a deterministic check
      const origDemand = cg.setSignalDemand.bind(cg);
      const origPrio = cg.setSignalPriority.bind(cg);
      cg.setSignalDemand = (z, x) => { if (!window.__sigIso) origDemand(z, x); };
      cg.setSignalPriority = (ax) => { if (!window.__sigIso) origPrio(ax); };
      window.__sigIso = true;
      // 1) gap-out: NS green with no NS demand and waiting EW cars → switches early (~3.2s + 1s yellow)
      cg._sig.phase = 0; cg._sig.t = 0; origPrio(null); origDemand(0, 5);
      out.gapOutToXGreen = await waitPhase((s) => s.greenAxis === 'x' && s.phase === 2, 6000);
      // 2) green extension: heavy demand on the green axis keeps it green beyond the old 5 s mark
      cg._sig.phase = 0; cg._sig.t = 0; origDemand(9, 3);
      let stillGreenAt5 = false;
      { const t0 = performance.now(); while (performance.now() - t0 < 5200) { origDemand(9, 3); if (cg.signalInfo().phase !== 0) break; await sleep(50); stillGreenAt5 = performance.now() - t0 > 5000; } }
      out.extendedPast5s = stillGreenAt5;
      out.switchByMax = await waitPhase((s) => s.greenAxis !== 'z', 4000);
      // 3) emergency pre-emption: cross-axis priority ends the green after min green
      cg._sig.phase = 0; cg._sig.t = 0; origDemand(4, 4); origPrio('x');
      out.preemptTime = await waitPhase((s) => s.phase === 2, 6500);
      window.__sigIso = false; cg.setSignalDemand = origDemand; cg.setSignalPriority = origPrio;
      origPrio(null);;
      // 4) night timing is shorter than day timing
      cg.setSignalNight(true);
      out.nightMax = cg.signalInfo().timing.max;
      cg.setSignalNight(false);
      out.dayMax = cg.signalInfo().timing.max;
      // 5) signal lamps follow the controller (one axis green, the other red)
      const s = cg.signalInfo();
      out.statesValid = (s.z === 'green' && s.x === 'red') || (s.x === 'green' && s.z === 'red') || s.z === 'yellow' || s.x === 'yellow';
      out.info = s;
      return out;
    });
    expect(res.gapOutToXGreen).toBeGreaterThan(0);
    expect(res.gapOutToXGreen).toBeLessThan(5.2); // old fixed cycle needed 6.0 s
    expect(res.extendedPast5s).toBe(true);
    expect(res.switchByMax).toBeGreaterThanOrEqual(0);
    expect(res.switchByMax).toBeLessThan(4);
    expect(res.preemptTime).toBeGreaterThan(0);
    expect(res.preemptTime).toBeLessThan(5.2);
    expect(res.nightMax).toBeLessThan(res.dayMax);
    expect(res.statesValid).toBe(true);
    expect(errors).toEqual([]);
  });

  test('accident event: tow truck arrives, removes wrecks, drives off and cleans up', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(250);
      const ev = g.events.trigger('accident', { force: true });
      const out = { spawned: Boolean(ev) };
      if (!ev) return out;
      out.hasCars = Boolean(ev.data.carA && ev.data.carB);
      // fast-forward near the tow dispatch moment
      ev.age = ev.ttl - 11.3;
      let tow = null;
      for (let i = 0; i < 40 && !tow; i++) { await sleep(80); tow = ev.data.tow; }
      out.towSpawned = Boolean(tow);
      out.towInScene = Boolean(tow?.group?.parent);
      out.towWheels = tow?.wheels?.length || 0;
      const towGroup = tow?.group;
      out.towPhase0 = tow?.phase;
      // let it arrive, dwell (hook both wrecks) and leave
      let finished = false;
      for (let i = 0; i < 150; i++) {
        await sleep(100);
        if (!g.events.events.includes(ev)) { finished = true; break; }
      }
      out.finished = finished;
      out.history = g.events.history.slice(-1)[0];
      out.wrecksReleased = !ev.data.carA && !ev.data.carB;
      out.towRemoved = !towGroup?.parent;
      out.obstacleCleared = g.traffic.obstacles.every((o) => o !== ev.data.obstacle);
      return out;
    });
    expect(res.spawned).toBe(true);
    expect(res.hasCars).toBe(true);
    expect(res.towSpawned).toBe(true);
    expect(res.towInScene).toBe(true);
    expect(res.towWheels).toBe(6);
    expect(res.finished).toBe(true);
    expect(res.history?.type).toBe('accident');
    expect(res.history?.reason).toBe('done');
    expect(res.wrecksReleased).toBe(true);
    expect(res.towRemoved).toBe(true);
    expect(res.obstacleCleared).toBe(true);
    expect(errors).toEqual([]);
  });

  test('radar click sets a waypoint, HUD chip shows distance, arrival auto-clears it', async ({ page }) => {
    const errors = await bootGame(page);
    await page.evaluate(() => window.__pelicanGame.startRun());
    await page.waitForTimeout(300);
    const box = await page.locator('#radar').boundingBox();
    expect(box).toBeTruthy();
    await page.mouse.click(box.x + box.width * 0.5 + 28, box.y + box.height * 0.5 - 12);
    await page.waitForTimeout(250);
    const wp = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return g.waypoint ? { x: g.waypoint.x, z: g.waypoint.z, px: g.player.x, pz: g.player.z, chipHidden: document.getElementById('wp-chip').hidden, distTxt: document.getElementById('wp-dist').textContent, beamVisible: g._wpGroup.visible } : null;
    });
    expect(wp).toBeTruthy();
    expect(wp.beamVisible).toBe(true);
    expect(wp.chipHidden).toBe(false);
    expect(wp.distTxt).toMatch(/m$/);
    const d = Math.hypot(wp.x - wp.px, wp.z - wp.pz);
    expect(d).toBeGreaterThan(4);
    expect(d).toBeLessThan(46);
    // clicking the chip clears the waypoint
    await page.locator('#wp-chip').click();
    await page.waitForTimeout(150);
    const cleared = await page.evaluate(() => ({ wp: window.__pelicanGame.waypoint, hidden: document.getElementById('wp-chip').hidden, beam: window.__pelicanGame._wpGroup.visible }));
    expect(cleared.wp).toBeNull();
    expect(cleared.hidden).toBe(true);
    expect(cleared.beam).toBe(false);
    // arrival auto-clear
    const arrival = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const p = g.player;
      g.setWaypoint(p.x + 14, p.z + 2);
      await sleep(120);
      const setOk = Boolean(g.waypoint) && !document.getElementById('wp-chip').hidden;
      p.x = g.waypoint.x; p.z = g.waypoint.z;
      await sleep(220);
      return { setOk, after: g.waypoint, hidden: document.getElementById('wp-chip').hidden, toast: document.getElementById('toast-layer').textContent.includes('到达导航点') };
    });
    expect(arrival.setOk).toBe(true);
    expect(arrival.after).toBeNull();
    expect(arrival.hidden).toBe(true);
    expect(arrival.toast).toBe(true);
    expect(errors).toEqual([]);
  });

  test('adaptive audio: region detection, music context & coastal ambience without errors', async ({ page }) => {
    const errors = await bootGame(page);
    await page.evaluate(async () => {
      const g = window.__pelicanGame;
      g.audio.unlock();
      g.startRun();
      await new Promise((r) => setTimeout(r, 250));
    });
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const out = {};
      out.ctxUnlocked = Boolean(g.audio.ctx);
      out.loops = Boolean(g.audio._loops?.waveGain && g.audio._loops?.waveFilter);
      const regionAt = async (x, z, gy = 0.2) => { g.player.x = x; g.player.z = z; g.player.groundY = gy; await sleep(180); return { region: g._regionNow(), ctxRegion: g.audio.musicCtx.region }; };
      out.city = await regionAt(34, 50);
      out.park = await regionAt(17, 17);
      out.beach = await regionAt(289, 120, 0.12);
      // let the wave ambience ramp while standing on the beach
      await sleep(1300);
      out.beachWaves = +g.audio.wavesLevel.toFixed(4);
      out.beachCtx = { ...g.audio.musicCtx };
      out.harbor = await regionAt(283, 20, 0.16);
      out.tunnel = await regionAt(276, 201, 0.02);
      // race context flag
      g.player.x = 34; g.player.z = 50; await sleep(150);
      g.races.start('bike_stunt'); await sleep(250);
      out.raceCtx = g.audio.musicCtx.race;
      g.races.abandon(true); await sleep(150);
      // back in the city → waves fade
      await sleep(600);
      out.cityWaves = +g.audio.wavesLevel.toFixed(4);
      out.cityCtx = { ...g.audio.musicCtx };
      out.hasSfx = typeof g.audio.sfxGull === 'function' && typeof g.audio.sfxFoghorn === 'function';
      return out;
    });
    expect(res.ctxUnlocked).toBe(true);
    expect(res.loops).toBe(true);
    expect(res.city.region).toBe('city');
    expect(res.city.ctxRegion).toBe('city');
    expect(res.park.region).toBe('park');
    expect(res.beach.region).toBe('beach');
    expect(res.beach.ctxRegion).toBe('beach');
    expect(res.beachWaves).toBeGreaterThan(0.02);
    expect(res.beachCtx.night).toBeLessThan(0.5);
    expect(res.harbor.region).toBe('harbor');
    expect(res.tunnel.region).toBe('tunnel');
    expect(res.raceCtx).toBe(1);
    expect(res.cityWaves).toBeLessThan(res.beachWaves);
    expect(res.city.ctxRegion).toBe('city');
    expect(res.hasSfx).toBe(true);
    expect(errors).toEqual([]);
  });
});
