import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.5 — bike upgrades, lucky draw stall, living city while riding & post-game challenge chapter', () => {
  test('bike upgrades: garage UI buys upgrades, boosts real bike stats, notifies achievements and persists', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const before = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(250);
      g.economy.addCoins(2000); g.economy.save();
      g.menus.openGarage(); await sleep(150);
      window.__before = { coins: g.economy.coins, st: { ...g._bikeStats() } };
      return {
        coins: g.economy.coins,
        st: { ...g._bikeStats() },
        upButtons: document.querySelectorAll('[data-g="bike-up"][data-id="standard"]').length,
        cardText: document.querySelector('.pf-bike-card.active')?.textContent || '',
      };
    });
    expect(before.upButtons).toBe(3);
    expect(before.cardText).toContain('改装 0/9');

    // upgrade frame once
    await page.locator('[data-g="bike-up"][data-id="standard"][data-key="frame"]').click();
    await page.waitForTimeout(200);
    const l1 = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return {
        level: g.economy.bikeUpgradeLevel('standard', 'frame'),
        st: { ...g._bikeStats() },
        coins: g.economy.coins,
        ach: g.achievements.isUnlocked('col_bike_up1'),
        saved: JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4')).bikes.upgrades,
        text: document.querySelector('.pf-bike-card.active')?.textContent || '',
      };
    });
    expect(l1.level).toBe(1);
    expect(l1.ach).toBe(true);
    expect(l1.saved.standard).toEqual({ frame: 1 });
    expect(l1.st.max).toBeCloseTo(before.st.max * 1.05, 2);
    expect(l1.st.boost).toBeCloseTo(before.st.boost * 1.05, 2);
    expect(l1.st.turn).toBeCloseTo(before.st.turn, 3);
    expect(l1.coins).toBe(before.coins - 120 + 60); // cost 120, 改装学徒 achievement pays +60
    expect(l1.text).toContain('改装 1/9');

    // tires + fork once each
    await page.locator('[data-g="bike-up"][data-id="standard"][data-key="tires"]').click();
    await page.waitForTimeout(180);
    await page.locator('[data-g="bike-up"][data-id="standard"][data-key="fork"]').click();
    await page.waitForTimeout(180);
    const l2 = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return { st: { ...g._bikeStats() }, saved: JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4')).bikes.upgrades };
    });
    expect(l2.st.turn).toBeCloseTo(before.st.turn * 1.06, 3);
    expect(l2.st.jump).toBeCloseTo(before.st.jump * 1.06, 2);
    expect(l2.st.air).toBeCloseTo(before.st.air * 1.05, 2);
    expect(l2.saved.standard).toEqual({ frame: 1, tires: 1, fork: 1 });

    // max out frame (levels 2 & 3) → button disappears / 已满级
    await page.locator('[data-g="bike-up"][data-id="standard"][data-key="frame"]').click();
    await page.waitForTimeout(180);
    await page.locator('[data-g="bike-up"][data-id="standard"][data-key="frame"]').click();
    await page.waitForTimeout(200);
    const maxed = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return {
        level: g.economy.bikeUpgradeLevel('standard', 'frame'),
        cost: g.economy.bikeUpgradeCost('standard', 'frame'),
        btn: Boolean(document.querySelector('[data-g="bike-up"][data-id="standard"][data-key="frame"]')),
        text: document.querySelector('.pf-bike-card.active')?.textContent || '',
        st: { ...g._bikeStats() },
        again: g.economy.upgradeBike('standard', 'frame'),
      };
    });
    expect(maxed.level).toBe(3);
    expect(maxed.cost).toBeNull();
    expect(maxed.btn).toBe(false);
    expect(maxed.text).toContain('已满级');
    expect(maxed.text).toContain('改装 5/9');
    expect(maxed.st.max).toBeCloseTo(before.st.max * 1.15, 2);
    expect(maxed.again.ok).toBe(false);

    // unaffordable upgrade buttons are truly disabled
    await page.evaluate(() => { const g = window.__pelicanGame; g.economy.data.coins = 0; g.economy.save(); g.menus.openGarage(); });
    await page.waitForTimeout(200);
    const broke = await page.evaluate(() => {
      const offs = [...document.querySelectorAll('#v2-overlay button.off')];
      return { count: offs.length, allDisabled: offs.length > 0 && offs.every((b) => b.disabled) };
    });
    expect(broke.count).toBeGreaterThan(0);
    expect(broke.allDisabled).toBe(true);
    expect(errors).toEqual([]);
  });

  test('lucky draw stall, city stays alive while riding & night ferris firework achievement', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g._applyQuality('medium');
      g.startRun(); await sleep(300);
      g.sky.setTimeOfDay(12.0);
      const out = {};
      // ---- lucky draw ----
      g.player.x = 292.4; g.player.z = 234.2; g.player.groundY = 0.12; g.player.mode = 'foot'; g.player.yaw = Math.PI;
      await sleep(350);
      out.prompt = g._cityPrompt ? g._cityPrompt.label : null;
      const coinsBefore = g.economy.coins;
      const origRandom = Math.random;
      Math.random = () => 0.999; // deterministic grand prize
      g.tryInteract();
      Math.random = origRandom;
      await sleep(250);
      out.draw = {
        draws: g.economy.data.stats.carnivalDraws,
        coinsDelta: g.economy.coins - coinsBefore,
        achDraw: g.achievements.isUnlocked('fun_draw'),
        achGrand: g.achievements.isUnlocked('fun_grand'),
        // the toast layer keeps at most 3 toasts, so a burst of beach-landmark / beach-visit toasts flushed
        // during the 250 ms wait can evict the draw + achievement toasts; also accept the prize world floater
        toast: /幸运抽奖|头奖传说|嘉年华头奖/.test(document.getElementById('toast-layer').textContent + ' ' + document.getElementById('floater-layer').textContent),
        savedDraws: JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4')).stats.carnivalDraws,
      };
      await sleep(350);
      // broke: no fee, no draw, no negative coins
      g.economy.data.coins = 0; g.economy.save();
      const draws0 = g.economy.data.stats.carnivalDraws;
      g.tryInteract(); await sleep(200);
      out.broke = { draws: g.economy.data.stats.carnivalDraws, coins: g.economy.coins, same: g.economy.data.stats.carnivalDraws === draws0 };
      g.economy.data.coins = 500; g.economy.save();

      // ---- city stays alive while riding the Ferris wheel ----
      g.player.x = 293.2; g.player.z = 231.6; g.player.groundY = 0.12; g.player.mode = 'foot'; await sleep(300);
      const started = g.carnival.startRide('ferris'); await sleep(250);
      const snapshot = () => g.spawn.cars.filter((c) => c.active).map((c) => ({ id: c.id, x: c.x, z: c.z }));
      // ambient traffic can momentarily dip to zero between spawn waves under load — wait for a wave while riding
      let s0 = snapshot();
      for (let i = 0; i < 40 && s0.length === 0; i++) { await sleep(100); s0 = snapshot(); }
      const t0 = g.traffic.time; const pedCount = g.pedestrians.list.length;
      await sleep(1300);
      const s1 = snapshot(); const t1 = g.traffic.time;
      let maxMoved = 0;
      for (const a of s0) { const b = s1.find((c) => c.id === a.id); if (b) maxMoved = Math.max(maxMoved, Math.hypot(b.x - a.x, b.z - a.z)); }
      out.rideCity = { started, ride: g.player.ride?.id || null, cars: s0.length, maxMoved: +maxMoved.toFixed(2), trafficAdvance: +(t1 - t0).toFixed(2), pedCount };

      // ---- night ferris fireworks achievement ----
      g.sky.setTimeOfDay(22.6);
      let unlocked = false;
      for (let i = 0; i < 150 && !unlocked; i++) { await sleep(100); unlocked = g.achievements.isUnlocked('fun_ferris_fw'); }
      out.nightRide = {
        unlocked,
        ride: g.player.ride?.id || null,
        bursts: g.carnival.fireworks?.burstsLaunched || 0,
        stars: g.achievements.isUnlocked('fun_ferris_fw'),
        toast: document.getElementById('toast-layer').textContent.includes('夜空中最亮的星'),
      };
      return out;
    });
    expect(res.prompt).toBe('幸运抽奖');
    expect(res.draw.draws).toBe(1);
    expect(res.draw.savedDraws).toBe(1);
    expect(res.draw.coinsDelta).toBeGreaterThanOrEqual(61); // -5 fee, +66 grand prize (+ achievement coins)
    expect(res.draw.achDraw).toBe(true);
    expect(res.draw.achGrand).toBe(true);
    expect(res.draw.toast).toBe(true);
    expect(res.broke.same).toBe(true);
    expect(res.broke.coins).toBe(0);
    expect(res.rideCity.started).toBe(true);
    expect(res.rideCity.ride).toBe('ferris');
    expect(res.rideCity.cars).toBeGreaterThan(0);
    expect(res.rideCity.maxMoved).toBeGreaterThan(0.4); // traffic keeps moving during the ride
    expect(res.rideCity.trafficAdvance).toBeGreaterThan(1.0);
    expect(res.nightRide.unlocked).toBe(true);
    expect(res.nightRide.ride).toBe('ferris');
    expect(res.nightRide.bursts).toBeGreaterThanOrEqual(1);
    expect(res.nightRide.toast).toBe(true);
    expect(errors).toEqual([]);
  });

  test('post-game challenge chapter 「传奇挑战」: unlocks after 6 chapters, completes with title + reward + achievement and renders in the chapters tab', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(250);
      const d = g.economy.data;
      // satisfy all 6 main chapters + challenge goals EXCEPT carnivalRides (0) so the challenge stays in progress
      d.records.bikeDist = 100; d.records.driveDist = 700; d.records.airTime = 20;
      d.stats.missionCount = 1; d.stats.taxiFares = 1; d.stats.deliveries = 1; d.stats.chests = 1;
      d.stats.visits = d.stats.visits || {};
      for (let i = 0; i < 8; i++) d.stats.visits[i] = true;
      for (const k of ['park', 'beach', 'pier', 'carnival', 'harbor', 'lighthouse']) d.stats.visits[k] = true;
      d.bikes.owned = ['standard', 'road', 'bmx'];
      d.stats.stunts = 25; d.stats.racesRun = 2; d.stats.racesWon = 6;
      d.stats.raceWins = { ring_circuit: 1, city_sprint: 1, bike_stunt: 1, car_grand_prix: 1, police_chase: 1, obstacle_rush: 1 };
      d.stats.souvenirs = 4; d.collection.specialVehicles.golden_bike = true;
      d.progression.level = 15;
      for (let i = 0; i < 12; i++) d.achievements[`synth_${i}`] = { unlocked: true, progress: 1 };
      d.stats.carnivalRides = 0;
      g.economy.save();
      const done = g.chapters.flush();
      const st1 = g.chapters.status();
      const out = {
        flushed: done.map((r) => r.def.id),
        st1: { allDone: st1.allDone, current: st1.current, challengeDone: st1.challengeDone, allCleared: st1.allCleared, title: st1.title, available: st1.challenge.available, currentChallenge: st1.challenge.current },
        achStory: g.achievements.isUnlocked('story_all'),
        achChallenge1: g.achievements.isUnlocked('story_challenge'),
      };
      // UI while challenge is in progress
      g.onProfileKey(); await sleep(150);
      document.querySelector('.pf-tab[data-pf-tab="chapters"]')?.click(); await sleep(150);
      const card1 = document.getElementById('pf-challenge-card');
      out.ui1 = {
        exists: Boolean(card1),
        classes: card1?.className || '',
        state: card1?.querySelector('.pf-ch-state')?.textContent || '',
        hero: document.querySelector('.pf-hero')?.textContent || '',
        cards: document.querySelectorAll('.pf-chapter').length,
        badge: document.querySelector('.pf-tab[data-pf-tab="chapters"] small')?.textContent || '',
      };
      g.menus.close(); await sleep(100);

      // now satisfy the last challenge goal → challenge completes
      g.economy.data.stats.carnivalRides = 5; g.economy.save();
      const coins0 = g.economy.coins; const xp0 = g.economy.data.progression.xp; const lv0 = g.economy.data.progression.level;
      const sp0 = g.economy.data.progression.skillPoints;
      const done2 = g.chapters.flush();
      const st2 = g.chapters.status();
      const saved = JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4'));
      out.challenge = {
        flushed: done2.map((r) => r.def.id),
        allDone: st2.allDone, challengeDone: st2.challengeDone, allCleared: st2.allCleared, title: st2.title, current: st2.current,
        savedTitle: saved.chapters.title, savedCompleted: Boolean(saved.chapters.completed.ch_legend_plus),
        achChallenge: g.achievements.isUnlocked('story_challenge'),
        coinsDelta: g.economy.coins - coins0, xpOrLevel: g.economy.data.progression.xp > xp0 || g.economy.data.progression.level > lv0,
        spDelta: g.economy.data.progression.skillPoints - sp0,
        idempotent: g.chapters.flush().length,
      };
      // UI after completion
      g.onProfileKey(); await sleep(150);
      document.querySelector('.pf-tab[data-pf-tab="chapters"]')?.click(); await sleep(150);
      const card2 = document.getElementById('pf-challenge-card');
      out.ui2 = {
        classes: card2?.className || '',
        state: card2?.querySelector('.pf-ch-state')?.textContent || '',
        hero: document.querySelector('.pf-hero')?.textContent || '',
        note: document.querySelector('.pf-note')?.textContent || '',
      };
      g.menus.close();
      return out;
    });
    expect(res.flushed).toEqual(['ch_newbie', 'ch_worker', 'ch_rider', 'ch_racer', 'ch_collector', 'ch_legend']);
    expect(res.st1).toEqual({ allDone: true, current: null, challengeDone: false, allCleared: false, title: '港城传说', available: true, currentChallenge: true });
    expect(res.achStory).toBe(true);
    expect(res.achChallenge1).toBe(false);
    expect(res.ui1.exists).toBe(true);
    expect(res.ui1.cards).toBe(7);
    expect(res.ui1.classes).toContain('current');
    expect(res.ui1.classes).not.toContain('done');
    expect(res.ui1.state).toContain('挑战中');
    expect(res.ui1.hero).toContain('传奇挑战');
    expect(res.ui1.badge).toBe('6/6');
    expect(res.challenge.flushed).toEqual(['ch_legend_plus']);
    expect(res.challenge).toMatchObject({ allDone: true, challengeDone: true, allCleared: true, title: '港城传奇', current: null, savedTitle: '港城传奇', savedCompleted: true, achChallenge: true, idempotent: 0 });
    expect(res.challenge.coinsDelta).toBeGreaterThanOrEqual(800);
    expect(res.challenge.xpOrLevel).toBe(true);
    expect(res.challenge.spDelta).toBeGreaterThanOrEqual(2);
    expect(res.ui2.classes).toContain('done');
    expect(res.ui2.state).toContain('已完成');
    expect(res.ui2.hero).toContain('港城传奇');
    expect(res.ui2.note).toContain('挑战周目');
    expect(errors).toEqual([]);
  });
});
