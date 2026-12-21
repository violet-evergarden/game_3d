import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.9 — weapon upgrades, wanted search circle, 3D ring flight & HudState builder', () => {
  test('weapon upgrades: locker pips / costs / buttons, upgraded stats apply to combat, HUD level tag, persistence & 2 achievements', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const txt = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(360);
      const out = {};
      g.economy.addCoins(5000); g.economy.save();
      g.menus.openWeapons(); await sleep(160);
      out.before = {
        upBtns: document.querySelectorAll('button[data-w="upgrade"]').length,
        cards: document.querySelectorAll('.o-card').length,
        buys: [...document.querySelectorAll('button[data-w="buy"]')].map((b) => b.dataset.id),
      };
      // buy bat → upgrade button appears with ¥140
      document.querySelector('button[data-w="buy"][data-id="bat"]')?.click(); await sleep(140);
      out.afterBuy = {
        upIds: [...document.querySelectorAll('button[data-w="upgrade"]')].map((b) => b.dataset.id),
        upText: txt('v2-title') ? '' : '',
        batCard: document.querySelector('.o-card.active')?.textContent.replace(/\s+/g, ' ').trim() || '',
      };
      const upBtnText = document.querySelector('button[data-w="upgrade"][data-id="bat"]')?.textContent.replace(/\s+/g, ' ').trim();
      out.afterBuy.upText = upBtnText;
      const coinsBefore = g.economy.coins;
      const spentBefore = g.economy.data.stats.spent;
      document.querySelector('button[data-w="upgrade"][data-id="bat"]')?.click(); await sleep(160);
      out.up1 = {
        lv: g.economy.weaponUpgradeLevel('bat'),
        spentDelta: g.economy.data.stats.spent - spentBefore,
        coinsDelta: g.economy.coins - coinsBefore, // -140 cost + 60 cmb_wpn_up1 reward
        ach1: g.achievements.isUnlocked('cmb_wpn_up1'),
        batCard: document.querySelector('.o-card.active')?.textContent.replace(/\s+/g, ' ').trim() || '',
        cur: g._currentWeapon(),
        hudSub: txt('weapon-sub'),
        saved: JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4') || '{}').weaponUpgrades,
      };
      // max the bat via the UI
      document.querySelector('button[data-w="upgrade"][data-id="bat"]')?.click(); await sleep(120);
      document.querySelector('button[data-w="upgrade"][data-id="bat"]')?.click(); await sleep(140);
      out.batMax = {
        lv: g.economy.weaponUpgradeLevel('bat'),
        upBtn: Boolean(document.querySelector('button[data-w="upgrade"][data-id="bat"]')),
        batCard: document.querySelector('.o-card.active')?.textContent.replace(/\s+/g, ' ').trim() || '',
        cur: g._currentWeapon(),
        hudSub: txt('weapon-sub'),
      };
      // buy slingshot, upgrade once, then equip bat & upgrade slingshot + crowbar to 3 for 9 upgrades total
      const clickUp = async (id, times) => {
        for (let i = 0; i < times; i++) { document.querySelector(`button[data-w="upgrade"][data-id="${id}"]`)?.click(); await sleep(110); }
      };
      document.querySelector('button[data-w="buy"][data-id="slingshot"]')?.click(); await sleep(130);
      await clickUp('slingshot', 1);
      out.sling1 = { lv: g.economy.weaponUpgradeLevel('slingshot'), cur: g._currentWeapon() };
      await clickUp('slingshot', 2);
      document.querySelector('button[data-w="buy"][data-id="crowbar"]')?.click(); await sleep(130);
      await clickUp('crowbar', 3);
      out.nine = {
        levels: { ...g.economy.data.weaponUpgrades },
        total: Object.values(g.economy.data.weaponUpgrades).reduce((a, b) => a + b, 0),
        ach9: g.achievements.isUnlocked('cmb_wpn_up9'),
        crowbar: g._currentWeapon(),
      };
      // equip bat via UI → HUD sub shows Lv.3
      document.querySelector('button[data-w="equip"][data-id="bat"]')?.click(); await sleep(120);
      out.equippedBat = { active: g.economy.data.weapons.active, hudName: txt('weapon-name'), hudSub: txt('weapon-sub') };
      // invalid upgrades are rejected cleanly
      out.rejects = {
        fists: g.upgradeWeapon('fists'),
        unowned: g.upgradeWeapon('stunRod'),
        maxed: g.upgradeWeapon('bat'),
        unknown: g.upgradeWeapon('nope').ok,
      };
      g.menus.close(); await sleep(80);
      // slingshot upgraded stats reach the actual projectile (range 26, damage 2, stun 0.5)
      g.equipWeapon('slingshot');
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 0; g.player.z = 0; g.player.yaw = 0; g.player.attackCooldown = 0;
      g.tryAttack();
      out.slingShot = g.shots[0] ? { maxRange: g.shots[0].maxRange, speed: g.shots[0].speed, damage: g.shots[0].damage, stun: g.shots[0].stun } : null;
      g._clearShots();
      return out;
    });

    expect(res.before).toEqual({ upBtns: 0, cards: 6, buys: ['bat', 'slingshot', 'crowbar', 'boomerang', 'stunRod'] });
    expect(res.afterBuy.upIds).toEqual(['bat']);
    expect(res.afterBuy.upText).toBe('强化 ¥140');
    expect(res.afterBuy.batCard).toContain('强化 0/3');
    expect(res.afterBuy.batCard).toContain('冷却 0.5s');
    expect(res.up1.lv).toBe(1);
    expect(res.up1.spentDelta).toBe(140);
    expect(res.up1.coinsDelta).toBe(-80); // -140 upgrade + 60 cmb_wpn_up1 reward
    expect(res.up1.ach1).toBe(true);
    expect(res.up1.batCard).toContain('冷却 0.46s');
    expect(res.up1.batCard).toContain('强化 1/3');
    expect(res.up1.batCard).toContain('强化 ¥260');
    expect(res.up1.cur).toMatchObject({ id: 'bat', cooldown: 0.46, knock: 7.2, upgradeLevel: 1 });
    expect(res.up1.hudSub).toBe('近战 · 横扫 · 强化 Lv.1');
    expect(res.up1.saved).toEqual({ bat: 1 });

    expect(res.batMax.lv).toBe(3);
    expect(res.batMax.upBtn).toBe(false); // replaced by 已满级
    expect(res.batMax.batCard).toContain('冷却 0.38s');
    expect(res.batMax.batCard).toContain('强化 3/3');
    expect(res.batMax.batCard).toContain('已满级');
    expect(res.batMax.cur).toMatchObject({ cooldown: 0.38, knock: 9.6, upgradeLevel: 3 });
    expect(res.batMax.hudSub).toBe('近战 · 横扫 · 强化 Lv.3');

    expect(res.sling1.lv).toBe(1);
    expect(res.sling1.cur).toMatchObject({ id: 'slingshot', cooldown: 0.50, projectileSpeed: 29, range: 22, stun: 0.40, upgradeLevel: 1 });
    expect(res.nine.levels).toEqual({ bat: 3, slingshot: 3, crowbar: 3 });
    expect(res.nine.total).toBe(9);
    expect(res.nine.ach9).toBe(true);
    expect(res.nine.crowbar).toMatchObject({ id: 'crowbar', cooldown: 0.47, knock: 12.0, upgradeLevel: 3 });
    expect(res.equippedBat).toEqual({ active: 'bat', hudName: '棒球棍', hudSub: '近战 · 横扫 · 强化 Lv.3' });
    expect(res.rejects.fists.ok).toBe(false);
    expect(res.rejects.unowned).toEqual({ ok: false, reason: '尚未拥有这件武器' });
    expect(res.rejects.maxed).toEqual({ ok: false, reason: '已经强化到满级' });
    expect(res.rejects.unknown).toBe(false);
    expect(res.slingShot).toEqual({ maxRange: 26, speed: 35, damage: 2, stun: 0.5 });
    expect(errors).toEqual([]);
  });

  test('wanted search circle: freezes at last-seen spot, gates escape outside the circle, radar receives it & 5-star escape achievement', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(360);
      g.pauseRun(); await sleep(80); // freeze the live loop so the test can step _updateWanted deterministically
      const out = {};
      const toastText = () => document.getElementById('toast-layer').textContent;

      // --- spotted → centre follows player; break sight → centre freezes, player outside, toast ---
      g._resetWanted();
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 0; g.player.z = 0;
      g.wantedStars = 3; g.heat = 3.9; g.lastCrimeT = g.elapsed; g._wantedEngaged = true; g._policePressureT = g.elapsed - 20;
      g.police.nearest = 10; g.police.nearestPlayer = 10; g.police.spotted = true;
      g._updateWanted(0.1);
      out.spotted = { ...g.wantedSearch, max: g._wantedMaxStars };
      g.player.x = 50; g.police.nearest = 60; g.police.nearestPlayer = 60; g.police.spotted = false;
      g._updateWanted(1);
      out.frozen = { ...g.wantedSearch, told: g._searchOutsideTold, toast: toastText().includes('已离开搜捕圈') };
      // inside circle with calm → no decay (escape gated by outside)
      g._resetWanted();
      g.player.x = 0; g.player.z = 0;
      g.wantedStars = 3; g.heat = 3.9; g.lastCrimeT = g.elapsed - 20; g._wantedEngaged = true; g._policePressureT = g.elapsed - 20;
      g.police.nearest = 50; g.police.nearestPlayer = 50; g.police.spotted = false; // no LOS: centre stays on the player → player inside
      g._updateWanted(0.1);
      const heatInsideBefore = g.heat;
      g._updateWanted(1);
      out.insideGate = { outside: g.wantedSearch.outside, heatBefore: heatInsideBefore, heatAfter: g.heat };
      // now step outside the circle → decay begins
      g.player.x = 40; g.police.nearest = 50; g.police.nearestPlayer = 50; g.police.spotted = false;
      g._updateWanted(1);
      out.outsideDecay = { outside: g.wantedSearch.outside, heat: g.heat };
      // --- disguise shortens the requirement (calm > 4 & nearest > 12, no outside needed) ---
      g._resetWanted();
      g.player.x = 0; g.player.z = 0;
      g.wantedStars = 2; g.heat = 2.9; g.lastCrimeT = g.elapsed - 20; g._wantedEngaged = true; g._policePressureT = g.elapsed - 20;
      g._disguiseT = 10; g.police.nearest = 20; g.police.nearestPlayer = 20; g.police.spotted = false;
      g._updateWanted(0.1);
      const heatDisguise = g.heat;
      g._updateWanted(1);
      out.disguise = { outside: g.wantedSearch.outside, heatBefore: heatDisguise, heatAfter: g.heat };
      g._disguiseT = 0;

      // --- five-star escape → escaped5 achievement ---
      g._resetWanted();
      g.player.x = 0; g.player.z = 0;
      g.wantedStars = 5; g.heat = 5.6; g.lastCrimeT = g.elapsed; g._wantedEngaged = true; g._policePressureT = g.elapsed;
      g.police.nearest = 5; g.police.nearestPlayer = 5; g.police.spotted = true;
      g._updateWanted(0.1);
      const maxStars = g._wantedMaxStars;
      g.player.x = 60; g.police.nearest = 60; g.police.nearestPlayer = 60; g.police.spotted = false;
      g._updateWanted(1);
      const outside5 = { ...g.wantedSearch };
      g.lastCrimeT = g.elapsed - 20; g._policePressureT = g.elapsed - 20;
      let steps = 0;
      while (g.wantedStars > 0 && steps < 90) { g.elapsed += 1; g._updateWanted(1); steps++; }
      out.escape5 = {
        maxStars, outside5: { outside: outside5.outside, radius: outside5.radius, spotted: outside5.spotted },
        stars: g.wantedStars, escaped5: g.achievements.isUnlocked('cmb_escape5star'), escaped: g.achievements.isUnlocked('cmb_escape1'),
        search: { ...g.wantedSearch }, steps,
      };

      // --- radar.draw receives wantedSearch from the live loop ---
      let lastRadar = null;
      const origDraw = g.radar.draw.bind(g.radar);
      g.radar.draw = (state) => { lastRadar = { wantedSearch: state.wantedSearch, wanted: state.wanted }; origDraw(state); };
      g._resetWanted();
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 0; g.player.z = 20;
      g.wantedStars = 2; g.heat = 2.6; g.lastCrimeT = g.elapsed; g._wantedEngaged = true; g._policePressureT = g.elapsed;
      g.police.nearest = 50;
      g.wantedSearch.active = true; g.wantedSearch.x = 0; g.wantedSearch.z = 20; g.wantedSearch.radius = 28;
      g.resumeRun(); await sleep(220);
      g.pauseRun(); await sleep(60);
      g.radar.draw = origDraw;
      out.radar = { got: Boolean(lastRadar?.wantedSearch), x: lastRadar?.wantedSearch?.x, z: lastRadar?.wantedSearch?.z, radius: lastRadar?.wantedSearch?.radius };
      // direct draw with an off-radar centre (rim marker path) must not throw
      g.radar.draw({ x: 0, z: 0, yaw: 0, mode: 'foot', range: 46, elapsed: 2, wantedSearch: { x: 120, z: -90, radius: 34 } });
      g._resetWanted();
      return out;
    });

    expect(res.spotted).toMatchObject({ active: true, x: 0, z: 0, radius: 34, sightRange: 33.5, spotted: true, outside: false, searchT: 0, max: 3 });
    expect(res.frozen).toMatchObject({ active: true, x: 0, z: 0, radius: 34, spotted: false, outside: true, searchT: 1, told: true, toast: true });
    expect(res.insideGate.outside).toBe(false);
    expect(res.insideGate.heatAfter).toBe(res.insideGate.heatBefore);
    expect(res.outsideDecay.outside).toBe(true);
    expect(res.outsideDecay.heat).toBeLessThan(3.9);
    expect(res.disguise.outside).toBe(false);
    expect(res.disguise.heatAfter).toBeLessThan(res.disguise.heatBefore);
    expect(res.escape5.maxStars).toBe(5);
    expect(res.escape5.outside5).toEqual({ outside: true, radius: 46, spotted: false });
    expect(res.escape5.stars).toBe(0);
    expect(res.escape5.escaped5).toBe(true);
    expect(res.escape5.escaped).toBe(true);
    expect(res.escape5.search.active).toBe(false);
    expect(res.radar.got).toBe(true);
    expect(res.radar.radius).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test('carnival ring toss 3D flight: pooled ring launches from the pelican, arcs to the pegs, recycles and clears on restart', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const txt = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(360);
      const out = { poolSize: g.carnival._ringPool?.length, poolHidden: g.carnival._ringPool?.every((m) => !m.visible && !m.userData.flying) };
      g.economy.data.coins = 120; g.economy.save();
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 295.6; g.player.z = 234.2; g.player.yaw = 0; g.player.attackCooldown = 0;
      await sleep(260);
      const started = g.startRingToss({ x: 295.6, z: 234.2, price: 6 });
      await sleep(80);
      g.ringToss.phase = 0; g.ringToss.update = () => ({ expired: false, summary: null });
      g.hud.clearTransient();
      g.player.attackCooldown = 0;
      g.tryAttack(); await sleep(40);
      const fl0 = g.carnival.ringFx[0];
      out.launch = {
        started, fx: g.carnival.ringFx.length, visible: g.carnival._ringPool.filter((m) => m.visible).length,
        landed: fl0?.landed, tier: fl0?.tier, from: fl0 ? { x: +fl0.from.x.toFixed(1), y: +fl0.from.y.toFixed(2), z: +fl0.from.z.toFixed(1) } : null,
        to: fl0 ? { x: fl0.to.x, y: fl0.to.y, z: fl0.to.z } : null,
        last: g.ringToss.last?.id, hud: document.getElementById('ring-hud')?.classList.contains('visible'), attack: txt('attack-text'),
      };
      await sleep(200);
      const fl1 = g.carnival.ringFx[0];
      out.mid = fl1 ? { t: +fl1.t.toFixed(2), x: +fl1.mesh.position.x.toFixed(2), y: +fl1.mesh.position.y.toFixed(2), z: +fl1.mesh.position.z.toFixed(2), visible: fl1.mesh.visible } : null;
      await sleep(950);
      out.done = { fx: g.carnival.ringFx.length, visible: g.carnival._ringPool.filter((m) => m.visible).length, flying: g.carnival._ringPool.filter((m) => m.userData.flying).length };
      // a miss also launches, and clearRingFx (restart) hides/recycles everything
      g.player.attackCooldown = 0; g.ringToss.phase = Math.PI / 2; g.ringToss.update = () => ({ expired: false, summary: null });
      g.tryAttack(); await sleep(60);
      const missRing = g.carnival.ringFx[0];
      out.miss = { fx: g.carnival.ringFx.length, landed: missRing?.landed, tier: missRing?.tier, toY: missRing?.to?.y, toZ: missRing?.to?.z, last: g.ringToss.last?.id };
      g.startRun(true); await sleep(160);
      out.afterRestart = { fx: g.carnival.ringFx.length, visible: g.carnival._ringPool.filter((m) => m.visible).length, flying: g.carnival._ringPool.filter((m) => m.userData.flying).length };
      return out;
    });

    expect(res.poolSize).toBe(3);
    expect(res.poolHidden).toBe(true);
    expect(res.launch.started).toBe(true);
    expect(res.launch.fx).toBe(1);
    expect(res.launch.visible).toBe(1);
    expect(res.launch.landed).toBe(true);
    expect(res.launch.tier).toBe(3);
    expect(res.launch.from.x).toBe(295.6);
    expect(res.launch.from.z).toBe(234.2);
    expect(res.launch.from.y).toBeGreaterThan(0.8);
    expect(res.launch.from.y).toBeLessThan(1.3);
    expect(res.launch.to).toEqual({ x: 295.05, y: 1.45, z: 236.08 });
    expect(res.launch.last).toBe('perfect');
    expect(res.launch.hud).toBe(true);
    expect(res.launch.attack).toBe('投圈');
    expect(res.mid.t).toBeGreaterThan(0.3);
    expect(res.mid.t).toBeLessThan(1);
    expect(res.mid.visible).toBe(true);
    expect(res.mid.y).toBeGreaterThan(1.9); // arc apex lifts the ring well above the launch height
    expect(res.mid.z).toBeGreaterThan(234.2);
    expect(res.done).toEqual({ fx: 0, visible: 0, flying: 0 });
    expect(res.miss).toEqual({ fx: 1, landed: false, tier: 0, toY: 0.22, toZ: 234.9, last: 'miss' });
    expect(res.afterRestart).toEqual({ fx: 0, visible: 0, flying: 0 });
    expect(errors).toEqual([]);
  });

  test('4.9 HUD & locker regression: upgraded weapon chip sub / level / stats render in HUD and the 5-card locker with upgrade rows fits a 390px phone', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      g.startRun(); await sleep(360);
      g.economy.addCoins(1200); g.economy.save();
      g.buyWeapon('bat');
      g.upgradeWeapon('bat'); g.upgradeWeapon('bat');
      g._syncWeaponHud();
      // HUD vitals / coins / weapon state still work after the HudState extraction
      g.hud.toast({ title: 'x' });
      await sleep(120);
    });
    const hudDesktop = await page.evaluate(() => {
      const g = window.__pelicanGame; const txt = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
      const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }; };
      return {
        name: txt('weapon-name'), sub: txt('weapon-sub'), attack: txt('attack-text'), key: txt('weapon-key'),
        hp: txt('hp-text'), armor: txt('armor-text'), coins: txt('hud-coins'), level: txt('level-num'),
        vitals: r('#vital-bars'), radar: r('#radar-wrap'), weapon: r('#weapon-chip'), vw: innerWidth, vh: innerHeight,
      };
    });
    expect(hudDesktop.name).toBe('棒球棍');
    expect(hudDesktop.sub).toBe('近战 · 横扫 · 强化 Lv.2');
    expect(hudDesktop.attack).toBe('挥棍');
    expect(hudDesktop.key).toBe('J·Q');
    expect(hudDesktop.hp).toBe('100 / 100');
    expect(hudDesktop.armor).toBe('0%');
    expect(hudDesktop.coins).toBeTruthy();
    expect(hudDesktop.level).toMatch(/Lv\.\d+/);

    // bike hides weapon chip / speedo takes over, dismount restores the upgraded chip
    const bike = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g._mountBike(g.bikes.list[0], { silent: true }); await sleep(160);
      const shown = (sel) => { const el = document.querySelector(sel); const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && Number(cs.opacity) > 0.5; };
      const onBike = { weapon: shown('#weapon-chip'), speedo: shown('#speedo'), speedName: document.getElementById('speedo-name')?.textContent };
      g._dismountBike({ silent: true }); await sleep(160);
      const tm = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
      return { onBike, onFoot: { weapon: shown('#weapon-chip'), sub: tm('weapon-sub') } };
    });
    expect(bike.onBike.weapon).toBe(false);
    expect(bike.onBike.speedo).toBe(true);
    expect(bike.onFoot.weapon).toBe(true);
    expect(bike.onFoot.sub).toBe('近战 · 横扫 · 强化 Lv.2');

    // 390×844 phone: 5-card locker with upgrade rows stays inside the viewport, no horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(async () => { const g = window.__pelicanGame; g.menus.openWeapons(); await new Promise((r) => setTimeout(r, 220)); });
    const mobile = await page.evaluate(() => {
      const vw = innerWidth;
      const cards = [...document.querySelectorAll('.o-card')];
      const upBtns = [...document.querySelectorAll('button[data-w="upgrade"]')];
      const rects = cards.map((c) => { const b = c.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right) }; });
      return {
        vw, overflow: document.documentElement.scrollWidth - vw,
        cards: cards.length, upBtns: upBtns.length,
        inView: rects.every((r) => r.l >= -1 && r.r <= vw + 1),
        upInView: upBtns.every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= vw + 1 && r.width > 20; }),
        cardTexts: cards.map((c) => c.textContent.replace(/\s+/g, ' ').trim()),
      };
    });
    expect(mobile.overflow).toBeLessThanOrEqual(0);
    expect(mobile.cards).toBe(6);
    expect(mobile.upBtns).toBe(1); // bat is owned & upgradable (Lv2 → next button)
    expect(mobile.inView).toBe(true);
    expect(mobile.upInView).toBe(true);
    expect(mobile.cardTexts[1]).toContain('强化 2/3');
    expect(mobile.cardTexts[1]).toContain('冷却 0.42s');
    await page.evaluate(() => window.__pelicanGame.menus.close());
    expect(errors).toEqual([]);
  });
});
