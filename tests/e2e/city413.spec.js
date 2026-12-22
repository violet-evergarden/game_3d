import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.13 — weekly stunt challenge, police scatter & witness alarm, low-HP heartbeat & RingTossSystem', () => {
  test('RingTossSystem: Game delegates start / update / throwRing / cancel to the extracted system without changing behaviour', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(380);
      const out = {
        hasSystem: Boolean(g.ringTossSystem && typeof g.ringTossSystem.start === 'function' && typeof g.ringTossSystem.update === 'function'
          && typeof g.ringTossSystem.throwRing === 'function' && typeof g.ringTossSystem.cancel === 'function'),
        wrappers: {
          start: g.startRingToss.toString().includes('this.ringTossSystem.start'),
          update: g._updateRingToss.toString().includes('this.ringTossSystem.update'),
          throwRing: g._throwRing.toString().includes('this.ringTossSystem.throwRing'),
          cancel: g._cancelRingToss.toString().includes('this.ringTossSystem.cancel'),
        },
        finishStillOnGame: typeof g._finishRingToss === 'function',
      };
      const hits = { start: 0, update: 0, throwRing: 0, cancel: 0 };
      const oStart = g.ringTossSystem.start.bind(g.ringTossSystem);
      const oUpdate = g.ringTossSystem.update.bind(g.ringTossSystem);
      const oThrow = g.ringTossSystem.throwRing.bind(g.ringTossSystem);
      const oCancel = g.ringTossSystem.cancel.bind(g.ringTossSystem);
      g.ringTossSystem.start = (p) => { hits.start++; return oStart(p); };
      g.ringTossSystem.update = (dt) => { hits.update++; return oUpdate(dt); };
      g.ringTossSystem.throwRing = () => { hits.throwRing++; return oThrow(); };
      g.ringTossSystem.cancel = (opts) => { hits.cancel++; return oCancel(opts); };
      g.economy.data.coins = 100; g.economy.save();
      g.player.mode = 'foot'; g.player.inside = null; g.player.ride = null; g.player.sitting = false;
      g.player.x = 295.6; g.player.z = 234.2; g.player.groundY = 0.12; g.player.attackCooldown = 0;
      g.player.attackCooldown = 0;
      // let the periodic landmark/visit flush (every 0.3 s) award the beach discovery bonus first,
      // then reset coins so the fee / prize deltas below are not shifted by the +40 achievement reward
      await sleep(600);
      g.economy.data.coins = 100; g.economy.save();
      await sleep(80);
      const coinsBefore = g.economy.coins;
      const startOk = g.startRingToss({ x: 295.6, z: 234.2, price: 6 });
      await sleep(70);
      out.started = {
        startOk, active: g.ringToss.active, ringsLeft: g.ringToss.ringsLeft, stall: g.ringStall,
        override: document.getElementById('attack-text')?.textContent.trim(),
        coinsBefore, coinsAfterFee: g.economy.coins, hits: { ...hits },
      };
      g.ringToss.phase = 0; g.player.attackCooldown = 0;
      const fx0 = g.carnival.ringFx?.length || 0;
      const thrown = g._throwRing();
      await sleep(80);
      out.thrown = {
        thrown, fx: (g.carnival.ringFx?.length || 0) - fx0, ringsLeft: g.ringToss.ringsLeft,
        coins: g.economy.coins, stats: { ...g.economy.data.stats }, hits: { ...hits },
      };
      g._cancelRingToss({ silent: true }); await sleep(60);
      out.cancelled = {
        active: g.ringToss.active, override: document.getElementById('attack-text')?.textContent.trim(), hits: { ...hits },
      };
      // clock expiry path runs through the delegated update → Game._finishRingToss
      g.economy.data.coins = 100; g.economy.save();
      g.player.mode = 'foot'; g.player.x = 295.6; g.player.z = 234.2; g.player.groundY = 0.12; g.player.attackCooldown = 0;
      await sleep(120);
      const start2 = g.startRingToss({ x: 295.6, z: 234.2, price: 6 });
      await sleep(60);
      const gamesBefore = g.economy.data.stats.ringTossGames || 0;
      g.ringToss.timeLeft = 0.02;
      await sleep(160);
      out.expired = {
        start2, active: g.ringToss.active, gamesDelta: (g.economy.data.stats.ringTossGames || 0) - gamesBefore,
        override: document.getElementById('attack-text')?.textContent.trim(), hits: { ...hits },
      };
      g.ringTossSystem.start = oStart; g.ringTossSystem.update = oUpdate; g.ringTossSystem.throwRing = oThrow; g.ringTossSystem.cancel = oCancel;
      // ensure round is stopped for later tests / page close
      g._cancelRingToss({ silent: true });
      return out;
    });

    expect(res.hasSystem).toBe(true);
    expect(res.wrappers).toEqual({ start: true, update: true, throwRing: true, cancel: true });
    expect(res.finishStillOnGame).toBe(true);
    expect(res.started.startOk).toBe(true);
    expect(res.started.active).toBe(true);
    expect(res.started.ringsLeft).toBe(3);
    expect(res.started.stall).toEqual({ x: 295.6, z: 234.2 });
    expect(res.started.override).toBe('投圈');
    expect(res.started.coinsAfterFee).toBe(res.started.coinsBefore - 6);
    expect(res.started.hits.start).toBe(1);
    expect(res.thrown.thrown).toBe(true);
    expect(res.thrown.fx).toBe(1);
    expect(res.thrown.ringsLeft).toBe(2);
    expect(res.thrown.coins).toBe(res.started.coinsBefore - 6 + 12); // perfect +¥12
    expect(res.thrown.stats.ringTossRings).toBe(1);
    expect(res.thrown.stats.ringTossPerfects).toBe(1);
    expect(res.thrown.hits.throwRing).toBe(1);
    expect(res.cancelled.active).toBe(false);
    expect(res.cancelled.override).toBe('出拳');
    expect(res.cancelled.hits.cancel).toBe(1);
    expect(res.expired.start2).toBe(true);
    expect(res.expired.active).toBe(false);
    expect(res.expired.gamesDelta).toBe(1);
    expect(res.expired.override).toBe('出拳');
    expect(res.expired.hits.update).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test('police: searching squad spreads over search-circle rings and witnessReport refreshes lastSeen / circle, resets orbit & speeds backup', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(380);
      g._resetWanted(); g.police.reset(); await sleep(80);
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 0; g.player.z = 20; g.player.yaw = 0;
      g.wantedStars = 3; g.heat = 4.5; g.lastCrimeT = g.elapsed; g._wantedEngaged = true; g._policePressureT = g.elapsed;
      await sleep(160); // let _updateWanted activate the 3★ search circle (radius 34)
      const out = {};
      const makeChasers = (n) => {
        for (const c of [...g.police.cars]) g.police._retire(c);
        for (let i = 0; i < n; i++) g.police._spawn(g.player, 3, false);
      };
      makeChasers(3);
      // freeze the last-seen circle at (0, 20) then teleport the player far away so the squad searches
      g.police.lastSeen.x = 0; g.police.lastSeen.z = 20;
      g.wantedSearch.x = 0; g.wantedSearch.z = 20;
      g.player.x = 0; g.player.z = -120;
      await sleep(340);
      const chasers = g.police.cars.filter((c) => c.active && c.chooser && !c.spent);
      const offsets = chasers.map((c) => (c.searchOffset ? Math.hypot(c.searchOffset.x - 0, c.searchOffset.z - 20) : -1)).sort((a, b) => a - b);
      out.scatter = {
        searching: g.police.searching, spotted: g.police.spotted, count: chasers.length, offsets: offsets.map((v) => +v.toFixed(2)),
        target: { x: g.police._target.x, z: g.police._target.z },
        radius: g.wantedSearch.radius,
      };
      // witnessReport at a pedestrian's position
      g._resetWanted(); g.police.reset(); await sleep(80);
      g.wantedStars = 2; g.heat = 2.5; g.lastCrimeT = g.elapsed; g._wantedEngaged = true; g._policePressureT = g.elapsed;
      g.wantedSearch.active = true; g.wantedSearch.x = 0; g.wantedSearch.z = 0; g.wantedSearch.radius = 28;
      g.player.x = 0; g.player.z = 20;
      await sleep(120);
      g.police._spawn(g.player, 2, false);
      await sleep(140);
      const wcar = g.police.cars.find((c) => c.active && c.chooser && !c.spent);
      if (wcar) { wcar.searchOffset = { x: 1, z: 2 }; wcar.searchT = 2.5; }
      g.police.spawnTimer = 5;
      const ped = g.pedestrians.list.find((p) => Number.isFinite(p.wx) && Number.isFinite(p.wz));
      g.player.x = ped.wx; g.player.z = ped.wz;
      const far = g.police.witnessReport(999, 999);
      const wit = g.police.witnessReport(ped.wx, ped.wz);
      const tStamp = g.police._witnessToastT;
      const toast1 = document.getElementById('toast-layer').textContent.includes('目击者报警');
      const wit2 = g.police.witnessReport(ped.wx, ped.wz);
      out.witness = {
        far, wit, wit2, sameToastStamp: g.police._witnessToastT === tStamp, toast1,
        lastSeen: { x: g.police.lastSeen.x, z: g.police.lastSeen.z },
        circle: { x: g.wantedSearch.x, z: g.wantedSearch.z },
        ped: { wx: ped.wx, wz: ped.wz },
        carReset: wcar ? { offset: wcar.searchOffset, searchT: wcar.searchT } : null,
        spawnTimer: g.police.spawnTimer, searching: g.police.searching,
        toastText: document.getElementById('toast-layer').textContent.includes('路人看到了你的行为'),
      };
      // real crime (_addHeat → WantedSystem → police.witnessReport) near a pedestrian
      g._resetWanted(); g.police.reset(); await sleep(80);
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = ped.wx; g.player.z = ped.wz;
      g._addHeat(1.0, '测试犯罪');
      await sleep(120);
      out.crime = {
        stars: g.wantedStars, lastSeen: { x: g.police.lastSeen.x, z: g.police.lastSeen.z },
        player: { x: g.player.x, z: g.player.z },
        seenNearPlayer: Math.hypot(g.police.lastSeen.x - g.player.x, g.police.lastSeen.z - g.player.z) < 1.5,
        toast: document.getElementById('toast-layer').textContent.includes('目击者报警'),
      };
      g._resetWanted(); g.police.reset();
      return out;
    });

    expect(res.scatter.searching).toBe(true);
    expect(res.scatter.spotted).toBe(false);
    expect(res.scatter.count).toBe(3);
    expect(res.scatter.radius).toBe(34);
    expect(res.scatter.target).toEqual({ x: 0, z: 20 });
    // 3★ search radius 34 → rings 0.35R=11.9, 0.50R=17.0, 0.65R=22.1 (three distinct rings inside the circle)
    expect(res.scatter.offsets).toHaveLength(3);
    const ringExpected = [34 * 0.35, 34 * 0.50, 34 * 0.65];
    for (const r of ringExpected) {
      expect(res.scatter.offsets.some((o) => Math.abs(o - r) < 0.9)).toBe(true);
    }
    for (const o of res.scatter.offsets) expect(o).toBeLessThan(34);
    expect(res.witness.far).toBe(false);
    expect(res.witness.wit).toBe(true);
    expect(res.witness.wit2).toBe(true);
    expect(res.witness.sameToastStamp).toBe(true);
    expect(res.witness.toast1).toBe(true);
    expect(res.witness.toastText).toBe(true);
    expect(res.witness.lastSeen.x).toBeCloseTo(res.witness.ped.wx, 3);
    expect(res.witness.lastSeen.z).toBeCloseTo(res.witness.ped.wz, 3);
    expect(res.witness.circle.x).toBeCloseTo(res.witness.ped.wx, 3);
    expect(res.witness.circle.z).toBeCloseTo(res.witness.ped.wz, 3);
    expect(res.witness.carReset).toEqual({ offset: null, searchT: 0 });
    expect(res.witness.spawnTimer).toBeLessThanOrEqual(0.35);
    expect(res.witness.searching).toBe(true);
    expect(res.crime.stars).toBe(1);
    expect(res.crime.seenNearPlayer).toBe(true);
    expect(res.crime.toast).toBe(true);
    expect(errors).toEqual([]);
  });

  test('low-HP heartbeat: HUD drives audio.setLowHp on state transitions and boomerang catch shows a floater', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(380);
      const out = { hasMethod: typeof g.audio.setLowHp === 'function' };
      const calls = [];
      const orig = g.audio.setLowHp.bind(g.audio);
      g.audio.setLowHp = (on, crit) => { calls.push([Boolean(on), Boolean(crit)]); return orig(on, crit); };
      out.initial = calls.slice();
      g.player.hp = 20; await sleep(140);
      out.low = calls.slice();
      g.player.hp = 8; await sleep(140);
      out.critical = calls.slice();
      // staying in the same state does not re-call setLowHp every frame
      await sleep(120);
      out.stillCritical = calls.slice();
      g.player.hp = 60; await sleep(140);
      out.healed = calls.slice();
      g.player.hp = 10; await sleep(140);
      g._onSettingsChange({ ...g.settings, lowHpFx: false }, 'lowHpFx'); await sleep(60);
      out.disabled = calls.slice();
      g._onSettingsChange({ ...g.settings, lowHpFx: true }, 'lowHpFx'); await sleep(60);
      out.reenabled = calls.slice();
      g.player.hp = 100; await sleep(120);
      out.restored = calls.slice();
      g.player.hp = 0; await sleep(120);
      out.dead = calls.slice();
      g.player.hp = 100; await sleep(120);
      g.audio.setLowHp = orig;

      // boomerang catch floater
      g.economy.addCoins(2000); g.economy.save();
      g.menus.openWeapons(); await sleep(140);
      document.querySelector('button[data-w="buy"][data-id="boomerang"]')?.click(); await sleep(150);
      g.menus.close(); await sleep(100);
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 0; g.player.z = 0; g.player.yaw = 0; g.player.attackCooldown = 0;
      g.hud.clearTransient();
      g.tryAttack(); await sleep(70);
      const flying = { shots: g.boomerangs.length, prop: g.pelican.heldWeaponRig.root.visible };
      let caught = false;
      for (let i = 0; i < 80 && !caught; i++) { await sleep(50); caught = g.boomerangs.length === 0; }
      const floaterTxt = document.getElementById('floater-layer')?.textContent || '';
      out.catch = {
        flying, caught,
        floater: floaterTxt.includes('回旋镖已接住'),
        floaterSub: floaterTxt.includes('可以再次掷出'),
        propAfter: g.pelican.heldWeaponRig.root.visible,
      };
      return out;
    });

    expect(res.hasMethod).toBe(true);
    expect(res.initial).toEqual([]);
    expect(res.low).toEqual([[true, false]]);
    expect(res.critical).toEqual([[true, false], [true, true]]);
    expect(res.stillCritical).toEqual([[true, false], [true, true]]);
    expect(res.healed).toEqual([[true, false], [true, true], [false, false]]);
    expect(res.disabled).toEqual([[true, false], [true, true], [false, false], [true, true], [false, false]]);
    expect(res.reenabled).toEqual([[true, false], [true, true], [false, false], [true, true], [false, false], [true, true]]);
    expect(res.restored).toEqual([[true, false], [true, true], [false, false], [true, true], [false, false], [true, true], [false, false]]);
    expect(res.dead).toEqual(res.restored);
    expect(res.catch.flying).toEqual({ shots: 1, prop: false });
    expect(res.catch.caught).toBe(true);
    expect(res.catch.floater).toBe(true);
    expect(res.catch.floaterSub).toBe(true);
    expect(res.catch.propAfter).toBe(true);
    expect(errors).toEqual([]);
  });

  test('weekly stunt challenge: saves best below target, pays +¥200 / +150 EXP once at the gold line, shows on the chapter board & unlocks 周挑战先锋', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(380);
      const pad = (n) => String(n).padStart(2, '0');
      const d = new Date();
      const todayKey = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const dow = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).getUTCDay() || 7;
      const mondayMs = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - (dow - 1) * 86400000;
      const wkIdx = Math.floor(mondayMs / (7 * 86400000));
      const site = ['beach', 'quay', 'court'][((wkIdx % 3) + 3) % 3];
      const spots = { beach: [294.8, 180.4], quay: [293.8, -34.8], court: [-93.4, 15.8] };
      const targets = { beach: 32, quay: 26, court: 24 };
      const target = targets[site];
      // ISO week key computed independently in the test page
      const iso = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
      const day = iso.getUTCDay() || 7;
      iso.setUTCDate(iso.getUTCDate() + 4 - day);
      const isoYear = iso.getUTCFullYear();
      const week = Math.ceil((((iso.getTime() - Date.UTC(isoYear, 0, 1)) / 86400000) + 1) / 7);
      const weekKey = `${isoYear}-W${pad(week)}`;
      const out = { todayKey, site, target, weekKey };
      const run = async (combos) => {
        g.player.mode = 'foot'; g.player.inside = null; g.player.ride = null;
        g.player.x = spots[site][0]; g.player.z = spots[site][1]; g.player.actionCooldown = 0;
        await sleep(330); g.tryInteract(); await sleep(210);
        for (let i = 0; i < combos; i++) {
          g.player.trickSpin = Math.PI * 2; g.player.trickFlip = Math.PI * 2; g._onLand(); await sleep(30);
        }
        g.hud.clearTransient();
        g.stuntChallenge.timeLeft = 0.02; await sleep(430);
        return document.getElementById('toast-layer').textContent;
      };
      // 1) 2 combos = 12 points → below gold target (24/26/32): best saved, no bonus
      let toast = await run(2);
      out.below = {
        wc: { ...g.economy.data.weeklyChallenge }, n: g.economy.data.stats.weeklyChallenges || 0,
        best: g.economy.data.stats.stuntChallengeBests[site], toastWeekly: toast.includes('本周挑战'),
        ach1: g.achievements.isUnlocked('st_weekly1'),
      };
      g.menus.openProfile('chapters'); await sleep(180);
      let card = document.querySelector('.pf-weekly-card');
      out.boardBefore = {
        exists: Boolean(card), site: card?.dataset.weeklySite, week: card?.dataset.weeklyWeek, target: card?.dataset.weeklyTarget,
        best: card?.dataset.weeklyBest, done: card?.dataset.weeklyDone, state: card?.querySelector('.pf-weekly-state')?.textContent,
        text: card?.textContent.replace(/\s+/g, ' ').trim() || '', chapters: document.querySelectorAll('.pf-chapter').length,
      };
      g.menus.close(); await sleep(70);
      // 2) enough combos to reach the gold line → weekly bonus + achievement
      const combosToGold = Math.ceil(target / 6);
      toast = await run(combosToGold);
      out.hit = {
        wc: { ...g.economy.data.weeklyChallenge }, n: g.economy.data.stats.weeklyChallenges || 0,
        best: g.economy.data.stats.stuntChallengeBests[site], toastWeekly: toast.includes('本周挑战'),
        toastBonus: toast.includes('本周挑战 +¥200 / +150 EXP'),
        ach1: g.achievements.isUnlocked('st_weekly1'), ach4: g.achievements.isUnlocked('st_weekly4'),
        prog4: g.achievements.progressOf('st_weekly4'),
      };
      g.menus.openProfile('chapters'); await sleep(180);
      card = document.querySelector('.pf-weekly-card');
      out.boardAfter = {
        site: card?.dataset.weeklySite, week: card?.dataset.weeklyWeek, target: card?.dataset.weeklyTarget,
        best: card?.dataset.weeklyBest, done: card?.dataset.weeklyDone, state: card?.querySelector('.pf-weekly-state')?.textContent,
        text: card?.textContent.replace(/\s+/g, ' ').trim() || '', chapters: document.querySelectorAll('.pf-chapter').length,
      };
      g.menus.close(); await sleep(70);
      return out;
    });

    expect(['beach', 'quay', 'court']).toContain(res.site);
    expect(res.below.wc).toMatchObject({ week: res.weekKey, claimed: false });
    expect(res.below.wc.best).toBeGreaterThanOrEqual(12);
    expect(res.below.wc.best).toBeLessThan(res.target);
    expect(res.below.n).toBe(0);
    expect(res.below.best).toBe(res.below.wc.best);
    expect(res.below.toastWeekly).toBe(false);
    expect(res.below.ach1).toBe(false);
    expect(res.boardBefore.exists).toBe(true);
    expect(res.boardBefore.site).toBe(res.site);
    expect(res.boardBefore.week).toBe(res.weekKey);
    expect(res.boardBefore.target).toBe(String(res.target));
    expect(res.boardBefore.best).toBe(String(res.below.wc.best));
    expect(res.boardBefore.done).toBe('0');
    expect(res.boardBefore.state).toBe('进行中');
    expect(res.boardBefore.chapters).toBe(7);
    expect(res.boardBefore.text).toContain('本周特技挑战');
    expect(res.boardBefore.text).toContain('+¥200 · +150 EXP');
    expect(res.hit.wc).toMatchObject({ week: res.weekKey, claimed: true });
    expect(res.hit.wc.best).toBeGreaterThanOrEqual(res.target);
    expect(res.hit.n).toBe(1);
    expect(res.hit.best).toBe(res.hit.wc.best);
    expect(res.hit.toastWeekly).toBe(true);
    expect(res.hit.toastBonus).toBe(true);
    expect(res.hit.ach1).toBe(true);
    expect(res.hit.ach4).toBe(false);
    expect(res.hit.prog4).toBe(1);
    expect(res.boardAfter.site).toBe(res.site);
    expect(res.boardAfter.week).toBe(res.weekKey);
    expect(res.boardAfter.target).toBe(String(res.target));
    expect(res.boardAfter.best).toBe(String(res.hit.wc.best));
    expect(res.boardAfter.done).toBe('1');
    expect(res.boardAfter.state).toBe('已完成');
    expect(res.boardAfter.chapters).toBe(7);
    expect(res.boardAfter.text).toContain('已完成');
    expect(res.boardAfter.text).toContain('本周最佳');

    // 3) replaying the same week does not pay the weekly bonus twice (fresh check in page)
    await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const pad = (n) => String(n).padStart(2, '0');
      const d = new Date();
      const dow = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).getUTCDay() || 7;
      const mondayMs = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - (dow - 1) * 86400000;
      const wkIdx = Math.floor(mondayMs / (7 * 86400000));
      const site = ['beach', 'quay', 'court'][((wkIdx % 3) + 3) % 3];
      const spots = { beach: [294.8, 180.4], quay: [293.8, -34.8], court: [-93.4, 15.8] };
      const targets = { beach: 32, quay: 26, court: 24 };
      g.player.mode = 'foot'; g.player.inside = null; g.player.ride = null;
      g.player.x = spots[site][0]; g.player.z = spots[site][1]; g.player.actionCooldown = 0;
      await sleep(330); g.tryInteract(); await sleep(210);
      const combos = Math.ceil(targets[site] / 6);
      for (let i = 0; i < combos; i++) { g.player.trickSpin = Math.PI * 2; g.player.trickFlip = Math.PI * 2; g._onLand(); await sleep(30); }
      g.hud.clearTransient();
      g.stuntChallenge.timeLeft = 0.02; await sleep(430);
      window.__replay = {
        wc: { ...g.economy.data.weeklyChallenge }, n: g.economy.data.stats.weeklyChallenges,
        toastWeekly: document.getElementById('toast-layer').textContent.includes('本周挑战'),
        ach1: g.achievements.isUnlocked('st_weekly1'),
      };
    });
    const replay = await page.evaluate(() => window.__replay);
    expect(replay.wc.claimed).toBe(true);
    expect(replay.wc.week).toBe(res.weekKey);
    expect(replay.n).toBe(1);
    expect(replay.toastWeekly).toBe(false);
    expect(replay.ach1).toBe(true);
    expect(errors).toEqual([]);
  });
});
