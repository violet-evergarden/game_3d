import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.2 — street stunts, city chapters, beach carnival & save backup', () => {
  test('street stunts: air spin + backflip via keys, combo rewards, stats & achievements; ramp launch', async ({ page }) => {
    const errors = await bootGame(page);
    // mount a bike and place it on an open road
    const setup = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(250);
      const bike = g.bikes.list[0];
      g.player.x = bike.x; g.player.z = bike.z;
      g._mountBike(bike, { silent: true });
      g.player.x = 34; g.player.z = 50; g.player.groundY = 0; g.player.yaw = 0;
      g.player.speed = 6.5; g.player.grounded = true;
      await sleep(150);
      return { mode: g.player.mode, bike: g.player.currentBike?.type, hintBefore: g.stunts._tipShown };
    });
    expect(setup.mode).toBe('bike');
    expect(setup.hintBefore).toBe(false);

    // jump, then hold D (spin) + S (backflip) for the whole airtime
    await page.keyboard.down('KeyD');
    await page.keyboard.down('KeyS');
    await page.keyboard.press('Space');
    await page.waitForTimeout(1250);
    await page.keyboard.up('KeyS');
    await page.keyboard.up('KeyD');
    await page.waitForTimeout(450);

    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const out = {};
      out.trick = {
        grounded: g.player.grounded,
        spin: g.player.trickSpin,
        flip: g.player.trickFlip,
        stunts: g.economy.data.stats.stunts,
        spins: g.economy.data.stats.trickSpins,
        flips: g.economy.data.stats.trickFlips,
        best: g.economy.data.stats.trickBestCombo,
        trickScore: g.economy.data.records.trickScore,
        xp: g.economy.data.progression.xp,
        achFirst: g.achievements.isUnlocked('st_first'),
        achCombo: g.achievements.isUnlocked('st_combo2'),
        achFlip: g.achievements.isUnlocked('st_flip5'),
        hintShown: g.stunts._tipShown,
        saved: JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4')).stats.stunts,
      };
      // ramp launch: beach ramp faces -z from (291.5, 178)
      const st0 = g.economy.data.stats.stunts;
      g.player.x = 291.5; g.player.z = 179.6; g.player.yaw = Math.PI; g.player.speed = 7;
      g.player.grounded = true; g.player.groundY = 0.12; g.player.jumpY = 0; g.player.jumpVel = 0;
      let launch = null;
      for (let i = 0; i < 30; i++) {
        await sleep(30);
        if (!g.player.grounded) { launch = { jumpVel: g.player.jumpVel, cooldown: g.stunts._rampCd.get('beach') || 0, jumpCount: g.player.jumpCount }; break; }
      }
      out.launch = launch;
      out.launchedAtZ = g.player.z;
      // let the jump finish (no trick input) → no extra stunt points
      for (let i = 0; i < 70 && !g.player.grounded; i++) await sleep(40);
      out.landed = { grounded: g.player.grounded, stuntsAfter: g.economy.data.stats.stunts, sameAsBefore: g.economy.data.stats.stunts === st0 };
      // trick label pure check through the manager evaluation result
      out.label = g.stunts.onLand({ mode: 'bike', trickSpin: Math.PI * 4, trickFlip: -Math.PI * 2, groundY: 0.2, x: 0, z: 0 })?.label || '';
      return out;
    });

    expect(res.trick.grounded).toBe(true);
    expect(res.trick.stunts).toBeGreaterThanOrEqual(2);
    expect(res.trick.spins).toBeGreaterThanOrEqual(1);
    expect(res.trick.flips).toBeGreaterThanOrEqual(1);
    expect(res.trick.best).toBeGreaterThanOrEqual(2);
    expect(res.trick.trickScore).toBeGreaterThan(0);
    expect(res.trick.xp).toBeGreaterThan(0);
    expect(res.trick.achFirst).toBe(true);
    expect(res.trick.achCombo).toBe(true);
    expect(res.trick.hintShown).toBe(true);
    expect(res.trick.saved).toBe(res.trick.stunts);
    expect(res.launch).toBeTruthy();
    expect(res.launch.jumpVel).toBeGreaterThan(8);
    expect(res.launch.cooldown).toBeGreaterThan(0);
    expect(res.launch.jumpCount).toBe(1);
    expect(res.launchedAtZ).toBeLessThan(179.6);
    expect(res.landed.grounded).toBe(true);
    expect(res.landed.sameAsBefore).toBe(true);
    expect(res.label).toBe('720° 转体 + 后空翻');
    expect(errors).toEqual([]);
  });

  test('city chapters: auto completion, rewards, titles, achievements & chapters tab UI', async ({ page }) => {
    const errors = await bootGame(page);
    await page.evaluate(() => window.__pelicanGame.startRun());
    await page.waitForTimeout(250);

    // chapter 1 goals
    const ch1 = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const coins0 = g.economy.coins;
      g.economy.data.records.bikeDist = 80;
      g.economy.data.stats.missionCount = 1;
      g.economy.data.progression.level = Math.max(2, g.economy.data.progression.level);
      g.economy.save();
      const before = g.chapters.status();
      const done = g.chapters.flush();
      await sleep(100);
      const after = g.chapters.status();
      const saved = JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4'));
      return {
        beforeDone: before.doneCount,
        beforeCurrent: before.current?.id,
        doneIds: done.map((d) => d.def.id),
        afterDone: after.doneCount,
        current: after.current?.id,
        title: saved.chapters.title,
        savedCompleted: Object.keys(saved.chapters.completed),
        coinsGained: g.economy.coins - coins0,
        ach: g.achievements.isUnlocked('story_ch1'),
        toast: document.getElementById('toast-layer').textContent.includes('章节完成'),
      };
    });
    expect(ch1.beforeDone).toBe(0);
    expect(ch1.beforeCurrent).toBe('ch_newbie');
    expect(ch1.doneIds).toEqual(['ch_newbie']);
    expect(ch1.afterDone).toBe(1);
    expect(ch1.current).toBe('ch_worker');
    expect(ch1.title).toBe('城市新人');
    expect(ch1.savedCompleted).toEqual(['ch_newbie']);
    expect(ch1.coinsGained).toBeGreaterThanOrEqual(80);
    expect(ch1.ach).toBe(true);
    expect(ch1.toast).toBe(true);

    // chapter 2 completes automatically through update() polling
    const ch2 = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.economy.data.stats.taxiFares = 1;
      g.economy.data.stats.deliveries = 1;
      g.economy.data.stats.chests = 1;
      g.economy.data.stats.visits = g.economy.data.stats.visits || {};
      for (let i = 0; i < 8; i++) g.economy.data.stats.visits[i] = true;
      g.economy.save();
      for (let i = 0; i < 40 && g.chapters.status().doneCount < 2; i++) await sleep(100);
      return { done: g.chapters.status().doneCount, title: g.economy.data.chapters.title, current: g.chapters.status().current?.id };
    });
    expect(ch2.done).toBe(2);
    expect(ch2.title).toBe('街头打工人');
    expect(ch2.current).toBe('ch_rider');

    // chapters tab UI
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(200);
    const tabs = await page.locator('.pf-tab[data-pf-tab]').evaluateAll((els) => els.map((e) => e.dataset.pfTab));
    expect(tabs).toEqual(['growth', 'chapters', 'collection', 'achievements', 'races', 'jobs', 'save']);
    await page.locator('.pf-tab[data-pf-tab="chapters"]').click();
    await page.waitForTimeout(150);
    const ui = await page.evaluate(() => ({
      title: document.getElementById('v2-title').textContent,
      cards: document.querySelectorAll('.pf-chapter').length,
      doneCards: document.querySelectorAll('.pf-chapter.done').length,
      currentCards: document.querySelectorAll('.pf-chapter.current').length,
      hero: document.querySelector('.pf-hero')?.textContent || '',
      tabBadge: document.querySelector('.pf-tab[data-pf-tab="chapters"] small')?.textContent,
    }));
    expect(ui.title).toBe('城市章节');
    expect(ui.cards).toBe(7); // 6 main chapters + 4.5 challenge card
    expect(ui.doneCards).toBe(2);
    expect(ui.currentCards).toBe(1);
    expect(ui.hero).toContain('第 3 章');
    expect(ui.hero).toContain('街头打工人');
    expect(ui.tabBadge).toBe('2/6');
    await page.locator('.pf-tab[data-pf-tab="growth"]').click();
    await page.waitForTimeout(120);
    const growth = await page.evaluate(() => document.querySelector('.pf-hero-main small')?.textContent || '');
    expect(growth).toContain('街头打工人');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);

    // finish the whole story → allDone, final title & story_all achievement
    const all = await page.evaluate(() => {
      const g = window.__pelicanGame;
      const d = g.economy.data;
      d.bikes.owned = ['standard', 'road', 'bmx'];
      d.records.airTime = 20; d.stats.stunts = 5; d.stats.racesRun = 2; d.stats.racesWon = 2; d.records.driveDist = 900;
      d.stats.souvenirs = 4; d.collection.specialVehicles.golden_bike = true;
      d.progression.level = 9;
      d.stats.raceWins = { ring_circuit: 1, city_sprint: 1, bike_stunt: 1 };
      for (const k of ['park', 'beach', 'pier', 'carnival', 'harbor', 'lighthouse']) d.stats.visits[k] = true;
      for (let i = 0; i < 12; i++) d.achievements[`synth_${i}`] = { unlocked: true, progress: 1 };
      g.economy.save();
      g.chapters.flush();
      const st = g.chapters.status();
      return { done: st.doneCount, allDone: st.allDone, title: d.chapters.title, current: st.current, achAll: g.achievements.isUnlocked('story_all') };
    });
    expect(all.done).toBe(6);
    expect(all.allDone).toBe(true);
    expect(all.title).toBe('港城传说');
    expect(all.current).toBeNull();
    expect(all.achAll).toBe(true);
    expect(errors).toEqual([]);
  });

  test('beach carnival: prompts, Ferris wheel & carousel rides, snacks, island cleanup & achievements', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    await page.evaluate(async () => {
      const g = window.__pelicanGame;
      g.startRun();
      await new Promise((r) => setTimeout(r, 300));
      g.player.x = 293.2; g.player.z = 231.6; g.player.groundY = 0.12; g.player.yaw = Math.PI;
    });
    await page.waitForTimeout(350);

    // Ferris wheel prompt + real F key
    const prompt = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return {
        prompt: g._cityPrompt ? { kind: g._cityPrompt.kind, label: g._cityPrompt.label, owner: g._cityPrompt.owner } : null,
        action: document.getElementById('action-text').textContent,
        actionVisible: document.getElementById('btn-action').classList.contains('visible'),
        landmark: g.economy.data.stats.visits.carnival === true,
      };
    });
    expect(prompt.prompt).toMatchObject({ kind: 'ride', owner: 'carnival' });
    expect(prompt.prompt.label).toContain('摩天轮');
    expect(prompt.action).toContain('摩天轮');
    expect(prompt.actionVisible).toBe(true);

    const spentBefore = await page.evaluate(() => window.__pelicanGame.economy.data.stats.spent || 0);
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(350);
    const ride1 = await page.evaluate(() => {
      const g = window.__pelicanGame; const p = g.player;
      return {
        ride: p.ride ? { id: p.ride.id, gondola: p.ride.gondola, dur: p.ride.dur } : null,
        spent: g.economy.data.stats.spent || 0, y: p.groundY, z: p.z,
        action: document.getElementById('action-text').textContent,
        btnVisible: document.getElementById('btn-action').classList.contains('visible'),
      };
    });
    expect(ride1.ride).toBeTruthy();
    expect(ride1.ride.id).toBe('ferris');
    expect(ride1.ride.dur).toBeGreaterThan(10);
    expect(ride1.action).toBe('离开摩天轮');
    expect(ride1.btnVisible).toBe(true);
    await page.waitForTimeout(1300);
    const moved = await page.evaluate(() => {
      const g = window.__pelicanGame; const p = g.player;
      return { y: p.groundY, z: p.z, coins: g.economy.coins };
    });
    expect(ride1.spent - spentBefore).toBe(3); // Ferris wheel ticket = ¥3
    expect(Math.abs(moved.z - ride1.z) + Math.abs(moved.y - ride1.y)).toBeGreaterThan(0.2);

    // hop off with F → exit spot, stats, achievement, HUD override cleared
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(350);
    const afterFerris = await page.evaluate(() => {
      const g = window.__pelicanGame; const p = g.player;
      return {
        ride: p.ride, mode: p.mode, x: +p.x.toFixed(1), z: +p.z.toFixed(1),
        rides: g.economy.data.stats.carnivalRides,
        ach: g.achievements.isUnlocked('fun_ferris'),
        action: document.getElementById('action-text').textContent,
      };
    });
    expect(afterFerris.ride).toBeNull();
    expect(afterFerris.mode).toBe('foot');
    expect(afterFerris.x).toBeCloseTo(293.2, 1);
    expect(afterFerris.z).toBeCloseTo(232.4, 1);
    expect(afterFerris.rides).toBe(1);
    expect(afterFerris.ach).toBe(true);
    expect(afterFerris.action).toContain('摩天轮');

    // Carousel: F boards, Space exits, platform rotates the rider
    await page.evaluate(() => {
      const g = window.__pelicanGame; const p = g.player;
      p.x = 287.0; p.z = 219.2; p.groundY = 0.12; p.yaw = Math.PI;
    });
    await page.waitForTimeout(350);
    const carPrompt = await page.evaluate(() => window.__pelicanGame._cityPrompt?.label || '');
    expect(carPrompt).toContain('旋转木马');
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(650);
    const car1 = await page.evaluate(() => {
      const g = window.__pelicanGame; const p = g.player;
      return { ride: p.ride?.id, x: p.x, z: p.z, y: +p.groundY.toFixed(2), action: document.getElementById('action-text').textContent };
    });
    expect(car1.ride).toBe('carousel');
    expect(car1.action).toBe('离开旋转木马');
    expect(car1.y).toBeGreaterThan(0.6);
    await page.waitForTimeout(700);
    const car2 = await page.evaluate(() => { const p = window.__pelicanGame.player; return { x: p.x, z: p.z }; });
    expect(Math.hypot(car2.x - car1.x, car2.z - car1.z)).toBeGreaterThan(0.4);
    await page.keyboard.press('Space');
    await page.waitForTimeout(350);
    const carDone = await page.evaluate(() => {
      const g = window.__pelicanGame; const p = g.player;
      return { ride: p.ride, x: +p.x.toFixed(1), z: +p.z.toFixed(1), rides: g.economy.data.stats.carnivalRides, ach: g.achievements.isUnlocked('fun_carousel') };
    });
    expect(carDone.ride).toBeNull();
    expect(carDone.x).toBe(287);
    expect(carDone.z).toBeCloseTo(218.8, 1);
    expect(carDone.rides).toBe(2);
    expect(carDone.ach).toBe(true);

    // Snacks: cotton candy restores 25 HP (rejected at full HP), popcorn grants XP
    await page.evaluate(() => {
      const g = window.__pelicanGame; const p = g.player;
      p.hp = 40; p.maxHp = g.maxHp(); p.x = 285.2; p.z = 234.2; p.groundY = 0.12;
    });
    await page.waitForTimeout(350);
    expect(await page.evaluate(() => window.__pelicanGame._cityPrompt?.label || '')).toContain('棉花糖');
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(250);
    const cotton = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return { hp: g.player.hp, maxHp: g.maxHp(), snacks: g.economy.data.stats.carnivalSnacks, ach: g.achievements.isUnlocked('fun_snack'), coins: g.economy.coins };
    });
    expect(cotton.hp).toBe(65);
    expect(cotton.maxHp).toBe(100);
    expect(cotton.snacks).toBe(1);
    expect(cotton.ach).toBe(true);
    await page.waitForTimeout(350);
    await page.evaluate(() => { const g = window.__pelicanGame; g.player.hp = g.maxHp(); });
    await page.keyboard.press('KeyF'); // full HP → politely rejected, no charge
    await page.waitForTimeout(250);
    const cottonFull = await page.evaluate(() => ({ hp: window.__pelicanGame.player.hp, coins: window.__pelicanGame.economy.coins, snacks: window.__pelicanGame.economy.data.stats.carnivalSnacks }));
    expect(cottonFull.hp).toBe(100);
    expect(cottonFull.coins).toBe(cotton.coins);
    expect(cottonFull.snacks).toBe(1);

    await page.evaluate(() => {
      const g = window.__pelicanGame; const p = g.player;
      p.x = 288.8; p.z = 234.2; p.groundY = 0.12;
      window.__xp0 = g.progression.xp; window.__coins0 = g.economy.coins; window.__lvl0 = g.progression.level;
    });
    await page.waitForTimeout(350);
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(250);
    const popcorn = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return { snacks: g.economy.data.stats.carnivalSnacks, coinsDelta: g.economy.coins - window.__coins0, xpGained: (g.progression.level > window.__lvl0) || g.progression.xp > window.__xp0 };
    });
    expect(popcorn.snacks).toBe(2);
    expect(popcorn.coinsDelta).toBe(-3);
    expect(popcorn.xpGained).toBe(true);

    // restarting mid-ride cleans up the ride and the action-button override
    const cleanup = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.economy.addCoins(10);
      g.player.x = 293.2; g.player.z = 231.6; await sleep(300);
      g.carnival.startRide('ferris'); await sleep(250);
      const riding = Boolean(g.player.ride);
      g.pauseRun(); g.restartRun(); await sleep(300);
      return { riding, rideAfter: g.player.ride, mode: g.player.mode, overrideCleared: g.hud._actionOverride == null, actionText: document.getElementById('action-text').textContent };
    });
    expect(cleanup.riding).toBe(true);
    expect(cleanup.rideAfter).toBeNull();
    expect(cleanup.mode).toBe('foot');
    expect(cleanup.overrideCleared).toBe(true);
    expect(cleanup.actionText).not.toContain('离开');
    expect(errors).toEqual([]);
  });

  test('pause menu shortcuts + automatic save backup & restore (including corruption fallback)', async ({ page }) => {
    const errors = await bootGame(page);
    await page.evaluate(() => window.__pelicanGame.startRun());
    await page.waitForTimeout(300);

    // open pause via Escape → profile shortcut keeps the pause screen underneath
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await expect(page.locator('#pause-screen')).toHaveClass(/visible/);
    await page.locator('#pause-profile').click();
    await page.waitForTimeout(250);
    const fromPause = await page.evaluate(() => ({
      overlayOpen: document.getElementById('v2-overlay').classList.contains('open'),
      pauseStillVisible: document.getElementById('pause-screen').classList.contains('visible'),
      title: document.getElementById('v2-title').textContent,
      state: window.__pelicanGame.state,
    }));
    expect(fromPause.overlayOpen).toBe(true);
    expect(fromPause.pauseStillVisible).toBe(true);
    expect(fromPause.title).toBe('鹈鹕成长档案');
    expect(fromPause.state).toBe('PAUSED');
    await page.keyboard.press('Escape'); // closes the profile, keeps the pause screen
    await page.waitForTimeout(200);
    const back = await page.evaluate(() => ({
      overlayOpen: document.getElementById('v2-overlay').classList.contains('open'),
      pauseVisible: document.getElementById('pause-screen').classList.contains('visible'),
      state: window.__pelicanGame.state,
    }));
    expect(back.overlayOpen).toBe(false);
    expect(back.pauseVisible).toBe(true);
    expect(back.state).toBe('PAUSED');

    // missions shortcut
    await page.locator('#pause-missions').click();
    await page.waitForTimeout(250);
    await expect(page.locator('#v2-overlay')).toHaveClass(/open/);
    expect(await page.evaluate(() => document.getElementById('v2-title').textContent)).toBe('任务面板');
    await page.locator('#v2-overlay .v2-close').click();
    await page.waitForTimeout(150);
    await page.locator('#btn-resume').click();
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.__pelicanGame.state)).toBe('PLAYING');

    // backup & restore through the save tab
    const bak = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.economy.addCoins(200); // 700
      g.economy.save();
      g.economy.backupNow();
      g.economy.addCoins(50); // main = 750, backup = 700
      await sleep(100);
      return { main: g.economy.coins, backup: g.economy.backupInfo() };
    });
    expect(bak.main).toBe(750);
    expect(bak.backup).toMatchObject({ coins: 700, level: 1, missions: 0, achievements: 0 });

    await page.keyboard.press('KeyK');
    await page.waitForTimeout(200);
    await page.locator('.pf-tab[data-pf-tab="save"]').click();
    await page.waitForTimeout(150);
    const saveTab = await page.evaluate(() => ({
      text: document.querySelector('#v2-body')?.textContent || '',
      backupBtn: Boolean(document.querySelector('[data-pf-act="save-backup-now"]')),
      restoreBtn: Boolean(document.querySelector('[data-pf-act="save-restore-backup"]')),
      restoreDisabled: document.querySelector('[data-pf-act="save-restore-backup"]')?.disabled,
    }));
    expect(saveTab.backupBtn).toBe(true);
    expect(saveTab.restoreBtn).toBe(true);
    expect(saveTab.restoreDisabled).toBe(false);
    expect(saveTab.text).toContain('自动备份');
    expect(saveTab.text).toContain('Lv.1');
    expect(saveTab.text).toContain('700');

    await page.locator('[data-pf-act="save-restore-backup"]').click();
    await page.waitForTimeout(400);
    const restored = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return {
        coins: g.economy.coins,
        restoredFlag: g.economy.restoredFromBackup,
        overlayOpen: document.getElementById('v2-overlay').classList.contains('open'),
        state: g.state,
        mainCoins: JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4')).coins,
      };
    });
    expect(restored.coins).toBe(700);
    expect(restored.mainCoins).toBe(700);
    expect(restored.restoredFlag).toBe(true);
    expect(restored.overlayOpen).toBe(false);
    expect(restored.state).toBe('PLAYING');

    // corrupt the main save and reload → boots from the automatic backup automatically
    await page.evaluate(() => {
      const g = window.__pelicanGame;
      g.economy.addCoins(30); // main = 730, backup = 700
      g.economy.save();
      localStorage.setItem('pelican_roundabout_profile_v4', '{"coins": 9, broken');
    });
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__pelicanGame && document.getElementById('boot-screen')?.classList.contains('done'), null, { timeout: 30000 });
    await page.waitForTimeout(300);
    const afterReload = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return {
        coins: g.economy.coins,
        restoredFlag: g.economy.restoredFromBackup,
        mainValid: JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4')).coins,
      };
    });
    expect(afterReload.coins).toBe(700);
    expect(afterReload.mainValid).toBe(700);
    expect(afterReload.restoredFlag).toBe(true);
    expect(errors).toEqual([]);
  });
});
