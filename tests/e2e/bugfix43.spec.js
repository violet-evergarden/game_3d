import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.3 — regression fixes (bail lock, forced restart, settings sync, ride input, engine loop)', () => {
  test('bail dialog cannot be dismissed with Esc / P / Enter / ✕ / backdrop; explicit buttons still work', async ({ page }) => {
    const errors = await bootGame(page);
    await page.evaluate(() => window.__pelicanGame.startRun());
    await page.waitForTimeout(250);

    // trigger a police bust where bail is affordable → bail dialog instead of game-over screen
    const opened = await page.evaluate(() => {
      const g = window.__pelicanGame;
      g.lastHitCause = 'police';
      g.wantedStars = 1;
      g._finishGameOver();
      return {
        kind: g.menus.kind,
        state: g.state,
        hudHidden: document.getElementById('hud').classList.contains('hidden') || getComputedStyle(document.getElementById('hud')).display === 'none',
        closeHidden: getComputedStyle(document.querySelector('#v2-overlay .v2-close')).visibility === 'hidden',
        gameOverVisible: document.getElementById('gameover-screen').classList.contains('visible'),
      };
    });
    expect(opened.kind).toBe('bail');
    expect(opened.state).toBe('GAME_OVER');
    expect(opened.closeHidden).toBe(true);
    expect(opened.gameOverVisible).toBe(false);

    // Esc, P, Enter, close button and backdrop must all leave the bail dialog open
    await page.keyboard.press('Escape');
    await page.waitForTimeout(160);
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(160);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(160);
    await page.evaluate(() => document.querySelector('#v2-overlay .v2-close').click());
    await page.mouse.click(8, 8);
    await page.waitForTimeout(160);
    const still = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return { kind: g.menus.kind, open: document.getElementById('v2-overlay').classList.contains('open'), state: g.state };
    });
    expect(still.kind).toBe('bail');
    expect(still.open).toBe(true);
    expect(still.state).toBe('GAME_OVER');

    // explicit choice: return home works and closes the dialog
    await page.locator('#bail-home').click();
    await page.waitForTimeout(250);
    const home = await page.evaluate(() => ({ kind: window.__pelicanGame.menus.kind, state: window.__pelicanGame.state, menuVisible: !document.getElementById('menu-screen')?.classList.contains('hidden') }));
    expect(home.kind).toBeNull();
    expect(home.state).toBe('MENU');
    void home.menuVisible;
    expect(errors).toEqual([]);
  });

  test('import / restore while PLAYING forces a clean run; textarea keys do not close the panel; ride is cancelled', async ({ page }) => {
    const errors = await bootGame(page);
    await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(250);
      g.economy.addCoins(200); // 700
      g.economy.save();
      g.economy.backupNow(); // backup = 700
      g.economy.addCoins(50); // main = 750
      // dirty the current run and board the Ferris wheel
      g.player.x = 34; g.player.z = 50;
      g.player.hp = 42;
      g.elapsed = 42;
      g.player.x = 293.2; g.player.z = 231.6; g.player.groundY = 0.12;
      await sleep(150);
      window.__rideStarted = g.carnival.startRide('ferris');
      await sleep(200);
      g.onProfileKey(); await sleep(200);
    });
    const riding = await page.evaluate(() => ({ ride: window.__pelicanGame.player.ride?.id, started: window.__rideStarted }));
    expect(riding.started).toBe(true);
    expect(riding.ride).toBe('ferris');

    await page.locator('.pf-tab[data-pf-tab="save"]').click();
    await page.waitForTimeout(150);

    // typing k / m in the import textarea must not close the panel
    const ta = page.locator('#pf-import-text');
    await ta.click();
    await page.keyboard.type('km');
    await page.waitForTimeout(150);
    const typed = await page.evaluate(() => ({
      open: document.getElementById('v2-overlay').classList.contains('open'),
      kind: window.__pelicanGame.menus.kind,
      value: document.getElementById('pf-import-text').value,
    }));
    expect(typed.open).toBe(true);
    expect(typed.kind).toBe('profile');
    expect(typed.value).toBe('km');

    // restore the backup (700 coins, snapped while riding a ride and with a dirty run)
    await page.locator('[data-pf-act="save-restore-backup"]').click();
    await page.waitForTimeout(400);
    const afterRestore = await page.evaluate(() => {
      const g = window.__pelicanGame; const p = g.player;
      return {
        state: g.state, coins: g.economy.coins, ride: p.ride, mode: p.mode,
        override: g.hud._actionOverride ?? null,
        x: p.x, z: p.z,
        elapsed: g.elapsed, hp: p.hp,
        overlayOpen: document.getElementById('v2-overlay').classList.contains('open'),
        actionText: document.getElementById('action-text').textContent,
      };
    });
    expect(afterRestore.state).toBe('PLAYING');
    expect(afterRestore.coins).toBe(700);
    expect(afterRestore.ride).toBeNull();
    expect(afterRestore.mode).toBe('foot');
    expect(afterRestore.override).toBeNull();
    expect(afterRestore.x).toBeCloseTo(20.6, 1);
    expect(afterRestore.z).toBeCloseTo(26.95, 1);
    expect(afterRestore.elapsed).toBeLessThan(2);
    expect(afterRestore.hp).toBe(100); // fresh run restores full HP
    expect(afterRestore.overlayOpen).toBe(false);
    expect(afterRestore.actionText).not.toContain('离开');

    // import a payload while PLAYING also restarts the run and applies the profile
    const payload = await page.evaluate(() => {
      const g = window.__pelicanGame;
      const obj = g.saveSystem.exportObject();
      obj.profile.coins = 999;
      obj.profile.progression.skills.vitality = 2; // maxHp 100 + 2*20 = 140
      g.player.hp = 55;
      g.elapsed = 30;
      g.player.x = 10; g.player.z = 10;
      return JSON.stringify(obj);
    });
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(200);
    await page.locator('.pf-tab[data-pf-tab="save"]').click();
    await page.waitForTimeout(150);
    await page.evaluate((str) => { document.getElementById('pf-import-text').value = str; }, payload);
    await page.locator('button[data-pf-act="save-import"]').click();
    await page.waitForTimeout(400);
    const afterImport = await page.evaluate(() => {
      const g = window.__pelicanGame; const p = g.player;
      return {
        coins: g.economy.coins, x: p.x, z: p.z, elapsed: g.elapsed, hp: p.hp,
        maxHp: g.maxHp(), hpText: document.getElementById('hp-text')?.textContent || '', state: g.state,
      };
    });
    expect(afterImport.coins).toBe(999);
    expect(afterImport.x).toBeCloseTo(20.6, 1);
    expect(afterImport.z).toBeCloseTo(26.95, 1);
    expect(afterImport.elapsed).toBeLessThan(2);
    expect(afterImport.hp).toBe(140);
    expect(afterImport.maxHp).toBe(140);
    expect(afterImport.hpText.replace(/\s+/g, ' ')).toContain('140');
    expect(afterImport.state).toBe('PLAYING');
    expect(errors).toEqual([]);
  });

  test('settings object stays in sync with the modal; boost/punch are blocked during rides and the punch button hides', async ({ page }) => {
    const errors = await bootGame(page);
    await page.evaluate(async () => {
      const g = window.__pelicanGame;
      g.startRun();
      await new Promise((r) => setTimeout(r, 250));
    });

    // settings: modal change replaces Game.settings; menu toggle then modal toggle must not roll back
    const settings = await page.evaluate(() => {
      const g = window.__pelicanGame;
      g._onSettingsChange({ ...g.settings, leftHanded: true }, 'leftHanded');
      g._toggleMusic(); // music -> false on the new settings object
      const musicAfterToggle = g.settings.music;
      const sameRef = g.modals.settings === g.settings;
      g.modals._toggle('sfx'); // modal change goes through _onSettingsChange with a copy
      return { musicAfterToggle, sameRef, musicFinal: g.settings.music, sfxFinal: g.settings.sfx, persisted: JSON.parse(localStorage.getItem('pelican_roundabout_settings_v1')) };
    });
    expect(settings.musicAfterToggle).toBe(false);
    expect(settings.sameRef).toBe(true);
    expect(settings.musicFinal).toBe(false);
    expect(settings.sfxFinal).toBe(false);
    expect(settings.persisted.music).toBe(false);
    expect(settings.persisted.sfx).toBe(false);

    // ride input guards
    await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.player.x = 293.2; g.player.z = 231.6; g.player.groundY = 0.12; g.player.yaw = Math.PI;
      await sleep(300);
      g.tryInteract(); await sleep(350);
      window.__stats0 = { boostT: g.player.boostT, cd: g.player.boostCooldown, atk: g.player.attackCooldown, stunts: g.economy.data.stats.stunts, wanted: g.wantedStars };
    });
    const before = await page.evaluate(() => ({ ride: window.__pelicanGame.player.ride?.id, attackVisible: document.getElementById('btn-attack').classList.contains('visible') }));
    expect(before.ride).toBe('ferris');
    expect(before.attackVisible).toBe(false);
    await page.keyboard.press('ShiftLeft');
    await page.keyboard.press('KeyE');
    await page.keyboard.press('KeyJ');
    await page.waitForTimeout(250);
    const during = await page.evaluate(() => {
      const g = window.__pelicanGame; const p = g.player;
      return {
        boostT: p.boostT, cd: p.boostCooldown, atk: p.attackCooldown, wanted: g.wantedStars, stunts: g.economy.data.stats.stunts,
        toast: document.getElementById('toast-layer').textContent.includes('冲刺！'),
        attackVisible: document.getElementById('btn-attack').classList.contains('visible'),
        ride: p.ride?.id,
      };
    });
    expect(during.boostT).toBe(0);
    expect(during.cd).toBe(0);
    expect(during.atk).toBe(0);
    expect(during.toast).toBe(false);
    expect(during.wanted).toBe(0);
    expect(during.attackVisible).toBe(false);
    expect(during.ride).toBe('ferris');

    // after leaving the ride the punch button comes back and the ride override is cleared
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(350);
    const after = await page.evaluate(() => ({
      ride: window.__pelicanGame.player.ride, attackVisible: document.getElementById('btn-attack').classList.contains('visible'),
      override: window.__pelicanGame.hud._actionOverride ?? null,
    }));
    expect(after.ride).toBeNull();
    expect(after.attackVisible).toBe(true);
    expect(after.override).toBeNull();
    expect(errors).toEqual([]);
  });

  test('real gameplay persists travel records & crossroads into stats.visits so chapters progress', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    // ride a bike along the ring boulevard for a few seconds with the real accelerator key
    await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(250);
      const bike = g.bikes.list[0];
      g.player.x = bike.x; g.player.z = bike.z;
      g._mountBike(bike, { silent: true });
      g.player.x = 167.7; g.player.z = 0; g.player.groundY = 0; g.player.yaw = Math.PI; g.player.speed = 6; g.player.grounded = true;
      await sleep(100);
    });
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(3200);
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(250);
    const ride = await page.evaluate(() => {
      const g = window.__pelicanGame;
      const st = g.chapters.status();
      const ch1 = st.list[0].progress.goals.find((x) => x.key === 'bikeDist');
      const saved = JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4'));
      return {
        bikeDist: g.economy.data.records.bikeDist,
        savedBikeDist: saved.records.bikeDist,
        ch1BikeValue: ch1 ? ch1.value : -1,
        liveRec: g._growth ? 'ok' : 'none',
      };
    });
    expect(ride.bikeDist).toBeGreaterThan(5);
    expect(ride.savedBikeDist).toBeCloseTo(ride.bikeDist, 0);
    expect(ride.ch1BikeValue).toBeGreaterThan(0);

    // crossroads: standing on an intersection writes numeric key into stats.visits (not legacy stats.visited)
    const cross = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.player.mode = 'foot'; g.player.currentBike = null; g.pelican.setOnFoot(true);
      g.player.x = 0; g.player.z = 0; g.player.groundY = 0; g.player.speed = 0;
      await sleep(350);
      const sv = g.economy.data.stats.visits || {};
      const nums = Object.keys(sv).filter((k) => /^\d+$/.test(k) && sv[k]);
      const st = g.chapters.status();
      const discovered = st.list[1].progress.goals.find((x) => x.key === 'discovered');
      const saved = JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4'));
      return {
        nums,
        legacyVisited: g.economy.data.stats.visited === undefined && saved.stats.visited === undefined,
        discoveredValue: discovered ? discovered.value : -1,
        visitedSize: g.player.visited.size,
        savedNumeric: Object.keys(saved.stats.visits || {}).filter((k) => /^\d+$/.test(k)).length,
      };
    });
    expect(cross.nums.length).toBeGreaterThanOrEqual(1);
    expect(cross.legacyVisited).toBe(true);
    expect(cross.discoveredValue).toBeGreaterThanOrEqual(1);
    expect(cross.visitedSize).toBeGreaterThanOrEqual(1);
    expect(cross.savedNumeric).toBeGreaterThanOrEqual(1);

    // a fresh run restores discovered crossroads from the save and does not re-award them
    const again = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(true); await sleep(200);
      const sizeBefore = g.player.visited.size;
      const xpBefore = g.economy.data.progression.xp;
      g.player.x = 0; g.player.z = 0; g.player.groundY = 0;
      await sleep(350);
      return { sizeBefore, sizeAfter: g.player.visited.size, xpBefore, xpAfter: g.economy.data.progression.xp, noScore: typeof g.score === 'undefined' };
    });
    expect(again.sizeBefore).toBeGreaterThanOrEqual(1);
    expect(again.sizeAfter).toBe(again.sizeBefore);
    expect(again.xpAfter).toBe(again.xpBefore);
    expect(again.noScore).toBe(true); // 4.6: legacy score system removed
    expect(errors).toEqual([]);
  });

  test('UI hardening: escaped profile strings, inline import errors, pause-launched race, radar range & compact landscape pause', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(250);
    });

    // 1) HTML injection via profile strings is neutralised in growth / chapters / save tabs
    const xss = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const payload = '<img src=x onerror="window.__xss=1"></textarea><script>window.__xss=2</script>';
      g.economy.data.chapters.title = payload;
      g.economy.save();
      g.onProfileKey(); await sleep(150);
      const growthTitle = document.querySelector('.pf-hero-main small')?.textContent || '';
      document.querySelector('.pf-tab[data-pf-tab="chapters"]')?.click(); await sleep(120);
      document.querySelector('.pf-tab[data-pf-tab="save"]')?.click(); await sleep(120);
      const overlay = document.getElementById('v2-overlay');
      const ta = document.getElementById('pf-export-text');
      const injected = overlay.querySelectorAll('img[src="x"], script').length;
      const val = ta?.value || '';
      let exportJsonOk = false;
      try { exportJsonOk = JSON.parse(val).game === 'pelican-city-ride-save'; } catch { exportJsonOk = false; }
      return { xss: window.__xss ?? null, injected, growthHasRaw: growthTitle.includes('<img'), exportRaw: val.includes('<img src=x') && val.includes('</textarea><script>'), exportRawPayload: val.includes(JSON.stringify(payload).slice(0, 20)), exportJsonOk, exportLen: val.length, exportStarts: val.slice(0, 40) };
    });
    expect(xss.xss).toBeNull();
    expect(xss.injected).toBe(0);
    expect(xss.growthHasRaw).toBe(true); // shown as text, not markup
    expect(xss.exportRaw).toBe(true); // markup characters survive as text inside the textarea
    expect(xss.exportJsonOk).toBe(true); // and the exported JSON still parses
    expect(xss.exportStarts).toContain('{');

    // 2) invalid import keeps the panel open and shows an inline error above any overlay
    await page.evaluate(() => { document.getElementById('pf-import-text').value = '{"not":"a save"}'; });
    await page.locator('button[data-pf-act="save-import"]').click();
    await page.waitForTimeout(200);
    const badImport = await page.evaluate(() => ({
      open: document.getElementById('v2-overlay').classList.contains('open'),
      kind: window.__pelicanGame.menus.kind,
      msg: document.getElementById('pf-save-msg')?.textContent || '',
      msgVisible: document.getElementById('pf-save-msg')?.hidden === false,
      isErr: document.getElementById('pf-save-msg')?.classList.contains('err'),
      state: window.__pelicanGame.state,
    }));
    expect(badImport.open).toBe(true);
    expect(badImport.kind).toBe('profile');
    expect(badImport.msgVisible).toBe(true);
    expect(badImport.isErr).toBe(true);
    expect(badImport.msg).toContain('导入失败');
    expect(badImport.state).toBe('PLAYING');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);

    // 3) radar click range matches the drawn range for foot (46 m) and bike (58 m)
    const radar = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const cvs = g.radar.canvas;
      const rect = cvs.getBoundingClientRect();
      const click = (fx, fy) => {
        cvs.dispatchEvent(new PointerEvent('pointerdown', { clientX: rect.left + rect.width * fx, clientY: rect.top + rect.height * fy, button: 0, bubbles: true, cancelable: true }));
      };
      g.clearWaypoint();
      g.player.mode = 'foot'; g.player.speed = 0;
      click(0.62, 0.5); await sleep(80);
      const foot = Math.hypot(g.waypoint.x - g.player.x, g.waypoint.z - g.player.z);
      const footRange = g._radarRange('foot');
      g.clearWaypoint();
      g.player.mode = 'bike';
      click(0.62, 0.5); await sleep(80);
      const bike = Math.hypot(g.waypoint.x - g.player.x, g.waypoint.z - g.player.z);
      const bikeRange = g._radarRange('bike');
      g.clearWaypoint(); g.player.mode = 'foot';
      return { foot, bike, footRange, bikeRange, ratio: bike / foot };
    });
    expect(radar.footRange).toBe(46);
    expect(radar.bikeRange).toBe(58);
    expect(radar.foot).toBeGreaterThan(2);
    expect(radar.ratio).toBeCloseTo(58 / 46, 1);

    // 4) starting a race from the profile opened over the pause menu resumes the run and starts the race
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await page.locator('#pause-profile').click();
    await page.waitForTimeout(200);
    await page.locator('.pf-tab[data-pf-tab="races"]').click();
    await page.waitForTimeout(150);
    await page.locator('button[data-pf-act="race-start"]').first().click();
    await page.waitForTimeout(350);
    const race = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return { state: g.state, active: g.races.isActive(), overlayOpen: document.getElementById('v2-overlay').classList.contains('open'), pauseVisible: document.getElementById('pause-screen').classList.contains('visible') };
    });
    expect(race.state).toBe('PLAYING');
    expect(race.active).toBe(true);
    expect(race.overlayOpen).toBe(false);
    expect(race.pauseVisible).toBe(false);
    await page.evaluate(() => window.__pelicanGame.races.abandon(true));

    // 5) compact landscape pause fits inside a 568×320 viewport
    await page.setViewportSize({ width: 568, height: 320 });
    await page.waitForTimeout(350);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const land = await page.evaluate(() => {
      const card = document.querySelector('.pause-card').getBoundingClientRect();
      const ov = document.getElementById('pause-screen');
      const cs = getComputedStyle(ov);
      const resume = document.getElementById('btn-resume').getBoundingClientRect();
      const sound = document.querySelector('.pause-sound').getBoundingClientRect();
      const overlay = document.getElementById('pause-screen');
      overlay.scrollTop = 0;
      return { top: card.top, bottom: card.bottom, vh: window.innerHeight, align: cs.alignItems, overflowY: cs.overflowY, scrollH: ov.scrollHeight, clientH: ov.clientHeight, resumeTop: resume.top, resumeBottom: resume.bottom, soundBottom: sound.bottom };
    });
    expect(land.align).toBe('flex-start');
    expect(land.top).toBeGreaterThanOrEqual(0);
    expect(land.resumeTop).toBeGreaterThanOrEqual(0);
    expect(land.resumeBottom).toBeLessThanOrEqual(land.vh);
    expect(Math.min(land.bottom, land.soundBottom)).toBeLessThanOrEqual(land.clientH + land.top + 2);
    expect(errors).toEqual([]);
  });

  test('systems hardening: race vehicle handover, police reset cleanup, bail fails escape mission, vending vitality, fish stats, pooled lights & optimized carnival meshes', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(300);
      const out = {};

      // 1) own car → car race: the old car is parked (not lost) and a loaner sport is given
      const rec = g.parkedCars.add('sedan', 2, g.player.x + 1.5, g.player.z, 0, {});
      g._enterCar(rec, 'parked', { silent: true }); await sleep(150);
      const r1 = g.races.start('car_grand_prix'); await sleep(250);
      const oldRec = g.parkedCars.list.find((c) => c.id === rec.id);
      out.carRace = { ok: r1.ok, vehicle: g.vehicle?.type, oldTaken: oldRec?.taken, inScene: Boolean(g.vehicle?.group?.parent) };
      g.races.abandon(true); await sleep(250);

      // 2) own bike → bike_stunt race (req bike): old bike dropped back into the world, loaner mounted
      const bike = g.bikes.list.find((b) => !b.taken); bike.taken = true; g._mountBike(bike, { silent: true }); await sleep(120);
      const r2 = g.races.start('bike_stunt'); await sleep(250);
      out.bikeRace = { ok: r2.ok, mode: g.player.mode, oldDropped: g.bikes.list.includes(bike) && !bike.taken, loaner: Boolean(g.races.race?.loaner) };
      g.races.abandon(true); await sleep(250);

      // 3) police.reset clears every active cruiser
      g.wantedStars = 3; g.heat = 5; g.lastCrimeT = g.elapsed;
      for (let i = 0; i < 60; i++) { await sleep(120); if (g.police.cars.filter((c) => c.active).length >= 2) break; }
      const carsBefore = g.police.cars.length;
      g.police.reset();
      out.police = { carsBefore, carsAfter: g.police.cars.length, activeLeft: g.police.cars.filter((c) => c.active).length };
      g._resetWanted(); await sleep(150);

      // 4) being arrested fails an active escape mission instead of rewarding it
      g.economy.addCoins(600);
      const coinsBefore = g.economy.coins;
      g.missions.accept('chase-1');
      g.wantedStars = 2; g.heat = 4; g.lastCrimeT = g.elapsed; await sleep(400);
      g._bailOut(140); await sleep(500);
      out.bailMission = { active: Boolean(g.missions.active), record: g.economy.missionRecord('chase-1'), coinsDelta: g.economy.coins - coinsBefore };

      // 5) vending machine heals up to the vitality-raised maximum
      g.progression.data.skills.vitality = 1;
      g.player.maxHp = g.maxHp();
      g.player.hp = 80;
      const v = g.interactions.vendings[0];
      g.interactions._useVending(v); await sleep(100);
      out.vending = { hp: g.player.hp, maxHp: g.maxHp() };
      g.progression.data.skills.vitality = 0;

      // 6) small fish increments stats.fish (collectibles / fish book stat)
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 0; g.player.z = 34; g.player.groundY = 0;
      let fish = null;
      for (let i = 0; i < 60 && !fish; i++) { await sleep(120); fish = g.spawn.fish.find((f) => f.alive !== false && !f.collected && f.active !== false && f.type === 'small'); }
      const fishBefore = g.economy.data.stats.fish || 0;
      if (fish) { g.player.x = fish.x; g.player.z = fish.z; for (let i = 0; i < 20 && (g.economy.data.stats.fish || 0) === fishBefore; i++) await sleep(60); }
      out.fish = { found: Boolean(fish), before: fishBefore, after: g.economy.data.stats.fish || 0 };

      // 7) constant point-light count: interiors + festival + fire all reuse pooled lights
      const countPL = () => { let n = 0, on = 0; g.sm.scene.traverse((o) => { if (o.isPointLight) { n++; if (o.intensity > 0.001) on++; } }); return { n, on }; };
      out.lights = { base: countPL() };
      const roomId = [...g.interiors.rooms.keys()][0];
      g._enterInterior(roomId); await sleep(300);
      out.lights.interior = countPL();
      g._exitInterior(); await sleep(250);
      out.lights.afterInterior = countPL();
      const fest = g.events.trigger('festival', { force: true }); await sleep(300);
      out.lights.festival = { ...countPL(), lit: Boolean(fest?.data?.light?.intensity > 0) };
      if (fest) g.events.finish(fest, 'expired'); await sleep(150);
      const fire = g.events.trigger('fire', { force: true }); await sleep(300);
      out.lights.fire = { ...countPL(), lit: Boolean(fire?.data?.light?.intensity > 0) };
      if (fire) g.events.finish(fire, 'expired'); await sleep(150);
      out.lights.end = { ...countPL(), busy: g.events._lightBusy.slice() };

      // 8) carnival & ramps draw-call optimisation: gondolas instanced (8 meshes), ramps merged (6 meshes)
      // 4.7: one beach challenge sign face (6 → 7); 4.8: three site signs (beach / quay / court) → 6 + 3 faces = 9
      let rampMeshes = 0; g.stuntRamps.group.traverse((o) => { if (o.isMesh) rampMeshes++; });
      out.meshes = { gondolaInstances: g.carnival._gondolaMeshes.length, rampMeshes };
      return out;
    });
    expect(res.carRace).toEqual({ ok: true, vehicle: 'sport', oldTaken: false, inScene: true });
    expect(res.bikeRace).toEqual({ ok: true, mode: 'bike', oldDropped: true, loaner: true });
    expect(res.police.carsBefore).toBeGreaterThanOrEqual(2);
    expect(res.police.carsAfter).toBe(0);
    expect(res.police.activeLeft).toBe(0);
    expect(res.bailMission.active).toBe(false);
    expect(res.bailMission.record).toBeFalsy();
    expect(res.bailMission.coinsDelta).toBeLessThan(0); // only the bail fine was paid, no +520 mission reward
    expect(res.vending).toEqual({ hp: 105, maxHp: 120 });
    expect(res.fish.found).toBe(true);
    expect(res.fish.after).toBe(res.fish.before + 1);
    expect(res.lights.base.n).toBe(4);
    expect(res.lights.interior).toEqual({ n: 4, on: 2 });
    expect(res.lights.afterInterior).toEqual({ n: 4, on: 0 });
    expect(res.lights.festival).toEqual({ n: 4, on: 1, lit: true });
    expect(res.lights.fire).toEqual({ n: 4, on: 1, lit: true });
    expect(res.lights.end).toEqual({ n: 4, on: 0, busy: [false, false] });
    expect(res.meshes).toEqual({ gondolaInstances: 8, rampMeshes: 9 }); // 4.8 three challenge sign faces (+3)
    expect(errors).toEqual([]);
  });

  test('engine loop is stopped on pause, return to home and game over', async ({ page }) => {
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const calls = [];
      const orig = g.audio.setEngine.bind(g.audio);
      g.audio.setEngine = (active, ...rest) => { calls.push(active); return orig(active, ...rest); };
      const take = () => { const v = calls.includes(false); calls.length = 0; return v; };
      g.startRun(); await sleep(200);
      calls.length = 0;
      g.pauseRun();
      const pauseStops = take();
      g.resumeRun(); await sleep(100);
      g.goHome();
      const homeStops = take();
      g.startRun(); await sleep(200);
      calls.length = 0;
      g._finishGameOver();
      const gameOverStops = take();
      return { pauseStops, homeStops, gameOverStops };
    });
    expect(res.pauseStops).toBe(true);
    expect(res.homeStops).toBe(true);
    expect(res.gameOverStops).toBe(true);
    expect(errors).toEqual([]);
  });
});
