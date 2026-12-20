import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride — growth, bikes, collection, races, achievements & save (browser)', () => {
  test('XP → level → skill points → skill unlock affects real gameplay', async ({ page }) => {
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(200);
      const out = {};
      // baseline walk speed before any skill
      g.keys.accel = true; await sleep(900);
      out.baseWalkSpeed = g.player.speed;
      g.keys.accel = false; await sleep(200);
      out.lv0 = g.progression.level;
      g.addXp(240, 'test');
      out.lv1 = g.progression.level;
      out.sp1 = g.progression.skillPoints;
      // unlock run + vitality through the skill API, then compare real movement & max lives
      g.progression.unlock('run');
      g.progression.unlock('vitality');
      g.player.hp = g.maxHp();
      g.hud.setMaxHp(g.maxHp()); g.hud.setHp(g.player.hp, g.maxHp(), false);
      await sleep(80);
      g.keys.accel = true; await sleep(1000); g.keys.accel = false;
      out.walkSpeed = g.player.speed;
      out.maxHp = g.maxHp();
      out.hpText = (document.getElementById('hp-text')?.textContent || '').replace(/\s+/g, ' ');
      // double jump skill end-to-end
      g.progression.grantSkillPoints(4);
      g.progression.unlock('jump');
      g.progression.unlock('doubleJump');
      g.player.speed = 0; g.player.grounded = true; g.player.jumpCount = 0;
      g.tryJump(); await sleep(120);
      out.doubleJumped = g.tryJump() === true && g.player.jumpCount === 2;
      await sleep(1300);
      // second wind survives a lethal hit
      g.addXp(700, 'test'); g.progression.grantSkillPoints(3);
      g.progression.unlock('secondWind');
      g.player.hp = 10; g.player.invulnerable = 0;
      g._footImpact(g.player.x - 3, g.player.z, 0, new g._v.hit.constructor(g.player.x, 1, g.player.z), true, 'crash');
      await sleep(100);
      out.survived = !g.dying && g.player.hp === 1 && g.secondWindReadyAt > g.elapsed;
      return out;
    });
    expect(res.lv1).toBeGreaterThan(res.lv0);
    expect(res.sp1).toBeGreaterThanOrEqual(2);
    expect(res.baseWalkSpeed).toBeGreaterThan(4.6);
    expect(res.walkSpeed).toBeGreaterThan(res.baseWalkSpeed + 0.15);
    expect(res.walkSpeed).toBeGreaterThan(5.15);
    expect(res.maxHp).toBe(120);
    expect(res.hpText).toContain('120');
    expect(res.doubleJumped).toBe(true);
    expect(res.survived).toBe(true);
    expect(errors).toEqual([]);
  });

  test('K opens the profile panel: 7 tabs render and the skill button spends points', async ({ page }) => {
    const errors = await bootGame(page);
    await page.evaluate(() => { const g = window.__pelicanGame; g.startRun(); g.addXp(160, 'test'); });
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(250);
    await expect(page.locator('#v2-overlay')).toHaveClass(/open/);
    const tabs = await page.locator('.pf-tab[data-pf-tab]').evaluateAll((els) => els.map((e) => e.dataset.pfTab));
    expect(tabs).toEqual(['growth', 'chapters', 'collection', 'achievements', 'races', 'jobs', 'save']);
    for (const tab of tabs) {
      await page.locator(`.pf-tab[data-pf-tab="${tab}"]`).click();
      await page.waitForTimeout(120);
      await expect(page.locator('#v2-overlay')).toHaveClass(/open/);
    }
    await page.locator('.pf-tab[data-pf-tab="growth"]').click();
    await page.waitForTimeout(120);
    const before = await page.evaluate(() => window.__pelicanGame.progression.skillPoints);
    await page.locator('button[data-pf-act="skill"]').first().click();
    await page.waitForTimeout(180);
    const after = await page.evaluate(() => ({ sp: window.__pelicanGame.progression.skillPoints, unlocked: Object.keys(window.__pelicanGame.progression.data.skills).length }));
    expect(after.sp).toBe(before - 1);
    expect(after.unlocked).toBe(1);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    await expect(page.locator('#v2-overlay')).not.toHaveClass(/open/);
    expect(errors).toEqual([]);
  });

  test('bike shop: buy & summon all ride types from the garage panel', async ({ page }) => {
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(200);
      g.economy.addCoins(4000);
      g.menus.openGarage(); await sleep(150);
      const out = {};
      out.shopCards = document.querySelectorAll('.pf-bike-card').length;
      const buyBtn = document.querySelector('button[data-b="buy"][data-id="mountain"]');
      out.hasBuy = Boolean(buyBtn);
      buyBtn?.click(); await sleep(200);
      out.owned = g.economy.ownsBike('mountain');
      const rideBtn = document.querySelector('button[data-b="ride"][data-id="mountain"]');
      out.hasRide = Boolean(rideBtn);
      rideBtn?.click(); await sleep(250);
      out.mode = g.player.mode;
      out.riding = g.player.currentBike?.type;
      out.pelicanModel = g.pelican.bike.type;
      out.speedoName = document.getElementById('speedo-name').textContent;
      return out;
    });
    expect(res.shopCards).toBe(10);
    expect(res.hasBuy).toBe(true);
    expect(res.owned).toBe(true);
    expect(res.hasRide).toBe(true);
    expect(res.mode).toBe('bike');
    expect(res.riding).toBe('mountain');
    expect(res.pelicanModel).toBe('mountain');
    expect(res.speedoName).toBe('山地自行车');
    expect(errors).toEqual([]);
  });

  test('collecting: chest via F prompt, souvenir auto-pickup, special vehicle unlock', async ({ page }) => {
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(200);
      const out = {};
      const chest = g.collectibles.chests[0];
      g.player.x = chest.def.x + 0.5; g.player.z = chest.def.z + 0.4; g.player.groundY = 0.2;
      await sleep(120);
      out.prompt = g._cityPrompt?.label;
      const c0 = g.economy.coins;
      g.tryInteract(); await sleep(180);
      out.chestOpened = g.economy.data.collection.chests[chest.def.id] === true;
      out.coinsGained = g.economy.coins - c0;
      out.hudPromptCleared = !g._cityPrompt || g._cityPrompt.label !== '打开宝箱';
      // souvenir auto pickup
      const souv = g.collectibles.souvenirs[0];
      g.player.x = souv.def.x; g.player.z = souv.def.z; await sleep(220);
      out.souvenir = g.economy.data.collection.souvenirs[souv.def.id] === true;
      // special golden bike
      const sp = g.collectibles.specials[0];
      g.player.x = sp.def.x + 1; g.player.z = sp.def.z; g.player.groundY = 0.16; await sleep(120);
      out.specialPrompt = g._cityPrompt?.label;
      g.tryInteract(); await sleep(150);
      out.goldenBikeOwned = g.economy.ownsBike('golden');
      out.chestAch = g.achievements.isUnlocked('col_chest1');
      out.souvAch = g.achievements.isUnlocked('col_souv1');
      out.specialAch = g.achievements.isUnlocked('col_specialveh');
      return out;
    });
    expect(res.prompt).toBe('打开宝箱');
    expect(res.chestOpened).toBe(true);
    expect(res.coinsGained).toBeGreaterThan(0);
    expect(res.hudPromptCleared).toBe(true);
    expect(res.souvenir).toBe(true);
    expect(res.specialPrompt).toBe('解锁黄金单车');
    expect(res.goldenBikeOwned).toBe(true);
    expect(res.chestAch).toBe(true);
    expect(res.souvAch).toBe(true);
    expect(res.specialAch).toBe(true);
    expect(errors).toEqual([]);
  });

  test('race: start from the races tab, HUD tracker + rivals, finish with rewards, records & achievements', async ({ page }) => {
    const errors = await bootGame(page);
    await page.evaluate(() => { const g = window.__pelicanGame; g.startRun(); g.addXp(60, 'test'); });
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(200);
    await page.locator('.pf-tab[data-pf-tab="races"]').click();
    await page.waitForTimeout(150);
    const raceCards = await page.locator('.pf-race').count();
    expect(raceCards).toBe(6);
    await page.locator('button[data-pf-act="race-start"][data-id="bike_stunt"]').click();
    await page.waitForTimeout(350);
    const started = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return { active: g.races.activeId(), mode: g.player.mode, rivals: g.races.race?.rivals.length, biked: g.player.currentBike?.type, tracker: document.getElementById('race-tracker').classList.contains('visible') };
    });
    expect(started.active).toBe('bike_stunt');
    expect(started.mode).toBe('bike');
    expect(started.rivals).toBe(3);
    expect(started.biked).toBeTruthy();
    expect(started.tracker).toBe(true);
    const finished = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const race = g.races.race;
      const coins0 = g.economy.coins;
      race.countdown = 0.01; await sleep(120);
      for (const cp of race.def.cps) {
        if (!g.races.race) break;
        g.player.x = cp.x; g.player.z = cp.z; await sleep(75);
      }
      await sleep(200);
      return {
        done: g.races.race === null, rec: g.economy.raceRecord('bike_stunt'), coinsGained: g.economy.coins - coins0,
        mode: g.player.mode, trackerHidden: !document.getElementById('race-tracker').classList.contains('visible'),
        winAch: g.achievements.isUnlocked('mis_racewin1'), finishAch: g.achievements.isUnlocked('mis_race1'),
      };
    });
    expect(finished.done).toBe(true);
    expect(finished.rec.runs).toBe(1);
    expect(finished.rec.bestRank).toBeGreaterThanOrEqual(1);
    expect(finished.coinsGained).toBeGreaterThan(0);
    expect(finished.mode).toBe('foot');
    expect(finished.trackerHidden).toBe(true);
    expect(finished.finishAch).toBe(true);
    expect(errors).toEqual([]);
  });

  test('save export / import through the save tab UI', async ({ page }) => {
    const errors = await bootGame(page);
    await page.evaluate(() => { const g = window.__pelicanGame; g.startRun(); g.economy.addCoins(555); g.addXp(150, 'test'); g.economy.save(); });
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(200);
    await page.locator('.pf-tab[data-pf-tab="save"]').click();
    await page.waitForTimeout(150);
    const exported = await page.locator('#pf-export-text').inputValue();
    const parsed = JSON.parse(exported);
    expect(parsed.game).toBe('pelican-city-ride-save');
    expect(parsed.saveVersion).toBe(4);
    parsed.profile.coins = 31337;
    await page.evaluate((text) => { document.getElementById('pf-import-text').value = text; }, JSON.stringify(parsed));
    await page.locator('button[data-pf-act="save-import"]').click();
    await page.waitForTimeout(450);
    const after = await page.evaluate(() => ({ coins: window.__pelicanGame.economy.coins, state: window.__pelicanGame.state, overlayOpen: document.getElementById('v2-overlay').classList.contains('open') }));
    expect(after.coins).toBe(31337);
    expect(after.state).toBe('PLAYING');
    expect(after.overlayOpen).toBe(false);
    // invalid import shows an inline error (panel stays open) and keeps the profile intact
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(200);
    await page.locator('.pf-tab[data-pf-tab="save"]').click();
    await page.waitForTimeout(120);
    await page.evaluate(() => { document.getElementById('pf-import-text').value = '{"not":"a save"}'; });
    await page.locator('button[data-pf-act="save-import"]').click();
    await page.waitForTimeout(250);
    const bad = await page.evaluate(() => ({
      coins: window.__pelicanGame.economy.coins,
      inline: document.getElementById('pf-save-msg')?.textContent || '',
      panelOpen: document.getElementById('v2-overlay').classList.contains('open'),
    }));
    expect(bad.coins).toBe(31337);
    expect(bad.inline).toContain('导入失败');
    expect(bad.panelOpen).toBe(true);
    expect(errors).toEqual([]);
  });
});
