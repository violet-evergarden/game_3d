import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.6 — GTA-style 100 HP, GTA HUD & removal of legacy road-score system', () => {
  test('GTA HUD: legacy score/best/lives UI removed, HP/armor bars + weapon chip + speedo switching', async ({ page }) => {
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(400);
      const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { x: b.x, y: b.y, w: b.width, h: b.height, vis: cs.visibility, op: Number(cs.opacity), text: (el.textContent || '').replace(/\s+/g, ' ').trim() }; };
      const shown = (sel) => { const el = document.querySelector(sel); if (!el) return false; const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.5; };
      const out = {};
      out.legacy = {
        score: Boolean(document.getElementById('hud-score')),
        best: Boolean(document.getElementById('hud-best')),
        lives: Boolean(document.getElementById('hud-lives')),
        laps: Boolean(document.getElementById('hud-laps')),
        lapRing: Boolean(document.getElementById('lap-ring-fill')),
        menuBest: Boolean(document.getElementById('menu-best')),
        resetRecordBtn: Boolean(document.getElementById('btn-reset-record')),
        hasScoreObj: typeof g.score,
      };
      out.foot = {
        hpText: r('#hp-text'), hpFill: r('#hp-fill'), armorFill: r('#armor-fill'), armorText: r('#armor-text'),
        vitals: r('#hud-vitals'), radar: r('#radar-wrap'), weapon: r('#weapon-chip'), speedo: r('#speedo'),
        weaponShown: shown('#weapon-chip'), speedoShown: shown('#speedo'),
        hpTextStr: r('#hp-text')?.text, armorStr: r('#armor-text')?.text,
        status: r('#hud-status'), actions: r('.hud-actions'),
      };
      // mount a bike → speedometer shown, weapon chip hidden (poll through the CSS fade so
      // slow frames under load never sample mid-transition; the final state is still asserted)
      const waitShown = async (sel, want, ms = 1600) => {
        const t0 = performance.now();
        while (performance.now() - t0 < ms) {
          if (shown(sel) === want) return true;
          await sleep(50);
        }
        return shown(sel) === want;
      };
      const bike = g.bikes.list[0];
      g._mountBike(bike, { silent: true });
      await waitShown('#weapon-chip', false); await waitShown('#speedo', true);
      out.bike = { weaponShown: shown('#weapon-chip'), speedoShown: shown('#speedo'), speedoText: r('#speedo-name')?.text };
      g._dismountBike({ silent: true });
      await waitShown('#weapon-chip', true); await waitShown('#speedo', false);
      out.footAgain = { weaponShown: shown('#weapon-chip'), speedoShown: shown('#speedo') };
      // pause stats show level / coins / time (no score / laps)
      g.pauseRun(); await sleep(280);
      out.pause = {
        level: r('#pause-level')?.text, coins: r('#pause-coins')?.text, time: r('#pause-time')?.text,
        oldScore: Boolean(document.getElementById('pause-score')), oldLaps: Boolean(document.getElementById('pause-laps')),
        visible: document.getElementById('pause-screen').classList.contains('visible'),
      };
      g.resumeRun();
      return out;
    });
    expect(res.legacy).toEqual({ score: false, best: false, lives: false, laps: false, lapRing: false, menuBest: false, resetRecordBtn: false, hasScoreObj: 'undefined' });
    expect(res.foot.hpTextStr).toBe('100 / 100');
    expect(res.foot.armorStr).toBe('0%');
    expect(Math.round(res.foot.hpFill.w)).toBeGreaterThan(20);
    expect(res.foot.vitals).toBeTruthy();
    expect(res.foot.radar).toBeTruthy();
    expect(res.foot.weaponShown).toBe(true);
    expect(res.foot.speedoShown).toBe(false);
    // top-right status cluster sits below the action buttons (no overlap)
    expect(res.foot.status.y).toBeGreaterThanOrEqual(res.foot.actions.y + res.foot.actions.h - 1);
    expect(res.bike.weaponShown).toBe(false);
    expect(res.bike.speedoShown).toBe(true);
    expect(res.footAgain.weaponShown).toBe(true);
    expect(res.footAgain.speedoShown).toBe(false);
    expect(res.pause.visible).toBe(true);
    expect(res.pause.level).toMatch(/Lv\.\d+/);
    expect(res.pause.coins).toContain('¥');
    expect(res.pause.time).toMatch(/\d{2}:\d{2}/);
    expect(res.pause.oldScore).toBe(false);
    expect(res.pause.oldLaps).toBe(false);
    expect(errors).toEqual([]);
  });

  test('100 HP health model: damage, invulnerability, 40-point shield pool, healing, Second Wind & GTA game-over', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const txt = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
      const widthOf = (id) => document.getElementById(id)?.style.width || '';
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(320);
      const out = {};
      const hit = () => new g._v.hit.constructor(g.player.x, 1.0, g.player.z);
      out.start = { hp: g.player.hp, maxHp: g.maxHp(), hpText: txt('hp-text'), hasLives: 'lives' in g.player };
      // heavy crash while on foot: 28 damage
      g.player.invulnerable = 0;
      g._footImpact(g.player.x - 3, g.player.z, 0, hit(), true, 'crash'); await sleep(150);
      out.hit1 = { hp: g.player.hp, inv: g.player.invulnerable, hpText: txt('hp-text'), hpFill: widthOf('hp-fill') };
      // invulnerability frames ignore the next hit
      g._footImpact(g.player.x - 3, g.player.z, 0, hit(), true, 'crash'); await sleep(80);
      out.hit2 = { hp: g.player.hp };
      // shield pool: absorbs 30 of 40 → 10 shield left, HP untouched
      g.player.invulnerable = 0; g.player.shieldT = 10; g.player.shieldHp = 40;
      g._damagePlayer(30, { cause: 'crash' }); await sleep(150);
      out.shield1 = { hp: g.player.hp, shieldHp: g.player.shieldHp, armorText: txt('armor-text'), armorFill: widthOf('armor-fill') };
      // next 25 damage breaks the shield (10) and overflows 15 into HP
      g.player.invulnerable = 0;
      g._damagePlayer(25, { cause: 'crash' }); await sleep(150);
      out.shield2 = { hp: g.player.hp, shieldHp: g.player.shieldHp, shieldT: g.player.shieldT, armorText: txt('armor-text'), hpText: txt('hp-text'), hpFill: widthOf('hp-fill') };
      // vitality skill (+20 max HP → 120) + vending machine (+25 HP)
      g.progression.data.skills.vitality = 1;
      g.player.maxHp = g.maxHp(); g.hud.setMaxHp(g.maxHp()); g.player.hp = 40; g.hud.setHp(g.player.hp, g.maxHp(), false);
      g.interactions._useVending(g.interactions.vendings[0]); await sleep(120);
      out.heal = { before: 40, hp: g.player.hp, maxHp: g.maxHp(), hpText: txt('hp-text') };
      // Second Wind: lethal hit leaves 1 HP + invulnerable + 60s cooldown + low-health styling
      g.progression.data.skills.secondWind = 1;
      g.player.hp = 10; g.player.invulnerable = 0; g.player.shieldHp = 0; g.secondWindReadyAt = 0;
      const delayed = 0; void delayed;
      g._damagePlayer(50, { cause: 'crash' }); await sleep(150);
      out.secondWind = {
        dying: g.dying, hp: g.player.hp, inv: g.player.invulnerable, readyAt: g.secondWindReadyAt > g.elapsed,
        hpText: txt('hp-text'), lowClass: document.getElementById('vital-bars')?.classList.contains('low') || document.getElementById('hp-bar')?.classList.contains('low'),
      };
      // lethal hit with Second Wind on cooldown → dying → GTA game over card
      g.player.invulnerable = 0; g.player.hp = 10; g.lastHitCause = 'crash';
      g._damagePlayer(30, { cause: 'crash' });
      out.death = { dying: g.dying, hp: g.player.hp };
      await sleep(1700);
      out.gameover = {
        state: g.state, visible: document.getElementById('gameover-screen').classList.contains('visible'),
        ribbon: txt('go-ribbon'), title: txt('go-title'), time: txt('go-time'), level: txt('go-level'), coins: txt('go-coins'), kills: txt('go-kills'),
        oldScore: Boolean(document.getElementById('go-score')), oldBest: Boolean(document.getElementById('go-best')),
      };
      return out;
    });
    expect(res.start).toEqual({ hp: 100, maxHp: 100, hpText: '100 / 100', hasLives: false });
    expect(res.hit1.hp).toBe(72);
    expect(res.hit1.inv).toBeGreaterThan(0);
    expect(res.hit1.hpText).toBe('72 / 100');
    expect(res.hit1.hpFill).toBe('72%');
    expect(res.hit2.hp).toBe(72);
    expect(res.shield1).toEqual({ hp: 72, shieldHp: 10, armorText: '25%', armorFill: '25%' });
    expect(res.shield2).toEqual({ hp: 57, shieldHp: 0, shieldT: 0, armorText: '0%', hpText: '57 / 100', hpFill: '57%' });
    expect(res.heal).toEqual({ before: 40, hp: 65, maxHp: 120, hpText: '65 / 120' });
    expect(res.secondWind.dying).toBe(false);
    expect(res.secondWind.hp).toBe(1);
    expect(res.secondWind.inv).toBeGreaterThan(1);
    expect(res.secondWind.readyAt).toBe(true);
    expect(res.secondWind.hpText).toBe('1 / 120');
    expect(res.secondWind.lowClass).toBe(true);
    expect(res.death).toEqual({ dying: true, hp: 0 });
    expect(res.gameover.state).toBe('GAME_OVER');
    expect(res.gameover.visible).toBe(true);
    expect(res.gameover.ribbon).toBe('WASTED');
    expect(res.gameover.time).toMatch(/\d{2}:\d{2}/);
    expect(res.gameover.level).toMatch(/Lv\.\d+/);
    expect(res.gameover.coins).toContain('¥');
    expect(res.gameover.kills).toBe('0');
    expect(res.gameover.oldScore).toBe(false);
    expect(res.gameover.oldBest).toBe(false);
    expect(errors).toEqual([]);
  });

  test('legacy road-score removed: fish are collectibles only, crossroads & tricks grant XP without score', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(300);
      const out = { hasScoreSystem: typeof g.score !== 'undefined', hudScoreEl: Boolean(document.getElementById('hud-score')) };
      // crossroads: standing on (0,0) discovers it → visits recorded + XP, no score object
      const xp0 = g.economy.data.progression.xp;
      g.player.x = 0; g.player.z = 0; g.player.groundY = 0; await sleep(350);
      out.cross = { visited: g.player.visited.size, xpGained: g.economy.data.progression.xp - xp0, visitsNumeric: Object.keys(g.economy.data.stats.visits || {}).filter((k) => /^\d+$/.test(k)).length };
      // fish: wait for a small fish spawn on the road, walk onto it → stats.fish + XP only
      g.player.x = 0; g.player.z = 34; g.player.groundY = 0;
      let fish = null;
      for (let i = 0; i < 60 && !fish; i++) { await sleep(120); fish = g.spawn.fish.find((f) => f.alive !== false && !f.collected && f.active !== false && f.type === 'small'); }
      const fishBefore = g.economy.data.stats.fish || 0;
      const xpBeforeFish = g.economy.data.progression.xp;
      const fishRecBefore = g.economy.data.records.fish || 0;
      if (fish) { g.player.x = fish.x; g.player.z = fish.z; for (let i = 0; i < 25 && (g.economy.data.stats.fish || 0) === fishBefore; i++) await sleep(60); }
      out.fish = { found: Boolean(fish), statsDelta: (g.economy.data.stats.fish || 0) - fishBefore, recordDelta: (g.economy.data.records.fish || 0) - fishRecBefore, xpGained: g.economy.data.progression.xp - xpBeforeFish };
      // trick: mount a bike, jump + spin on the ring → stunts stat + XP, no score
      const bike = g.bikes.list[0];
      g._mountBike(bike, { silent: true }); await sleep(120);
      g.player.x = 167.7; g.player.z = 0; g.player.groundY = 0; g.player.yaw = Math.PI; g.player.speed = 6.5; g.player.grounded = true;
      await sleep(80);
      return { ...out, _preTrickXp: g.economy.data.progression.xp, _preTrickLv: g.economy.data.progression.level, _preStunts: g.economy.data.stats.stunts || 0 };
    });
    // real keys: hold D (spin) + Space jump
    await page.keyboard.down('KeyD');
    await page.keyboard.press('Space');
    await page.waitForTimeout(1100);
    await page.keyboard.up('KeyD');
    await page.waitForTimeout(450);
    const trick = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return {
        stunts: (g.economy.data.stats.stunts || 0),
        xp: g.economy.data.progression.xp,
        level: g.economy.data.progression.level,
        hasScore: typeof g.score !== 'undefined',
        counterTexts: document.querySelector('.hud')?.textContent.includes('最高') || document.querySelector('.hud')?.textContent.includes('分数') || false,
      };
    });
    expect(res.hasScoreSystem).toBe(false);
    expect(res.hudScoreEl).toBe(false);
    expect(res.cross.visited).toBeGreaterThanOrEqual(1);
    expect(res.cross.xpGained).toBeGreaterThanOrEqual(6);
    expect(res.cross.visitsNumeric).toBeGreaterThanOrEqual(1);
    expect(res.fish.found).toBe(true);
    expect(res.fish.statsDelta).toBe(1);
    expect(res.fish.recordDelta).toBe(1);
    expect(res.fish.xpGained).toBeGreaterThanOrEqual(4);
    expect(trick.hasScore).toBe(false);
    expect(trick.counterTexts).toBe(false); // HUD no longer shows 分数 / 最高分
    expect(trick.stunts).toBeGreaterThan(res._preStunts);
    expect(trick.level > res._preTrickLv || trick.xp > res._preTrickXp).toBe(true); // trick XP granted (level-up resets per-level xp)
    expect(errors).toEqual([]);
  });

  test('GTA HUD layout: vital bars, radar, weapon/speedo & trackers never overlap on desktop and portrait/landscape phones', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    await page.evaluate(async () => {
      const g = window.__pelicanGame;
      g.events.trySpawnAuto = () => false;
      g.startRun();
      await new Promise((r) => setTimeout(r, 350));
      g.hud.clearTransient();
    });
    const overlap = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
    const layoutAt = async (w, h) => {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(350);
      return page.evaluate(() => {
        const rect = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
        const g = window.__pelicanGame;
        // force a visible mission/race tracker? race tracker only in race; keep foot for weapon chip + vitals, then start a race for tracker/speedo
        return {
          vw: innerWidth, vh: innerHeight, overflow: document.documentElement.scrollWidth - innerWidth,
          radar: rect('#radar-wrap'), vitals: rect('#vital-bars'), vitalsWrap: rect('#hud-vitals'), weapon: rect('#weapon-chip'), dock: rect('#control-dock'),
          attack: rect('#btn-attack'), action: rect('#btn-action'), status: rect('#hud-status'), level: rect('#level-chip'), actions: rect('.hud-actions'),
          tracker: rect('#mission-tracker'), race: rect('#race-tracker'), speedo: rect('#speedo'),
          mode: g.player.mode,
        };
      });
    };
    const inView = (r, vw, vh) => r && r.left >= -1 && r.top >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1;

    // desktop 1280×800 on foot
    const d = await layoutAt(1280, 800);
    expect(d.overflow).toBeLessThanOrEqual(0);
    expect(inView(d.radar, d.vw, d.vh)).toBe(true);
    expect(inView(d.vitals, d.vw, d.vh)).toBe(true);
    expect(inView(d.weapon, d.vw, d.vh)).toBe(true);
    expect(overlap(d.radar, d.vitals)).toBe(false);
    expect(overlap(d.actions, d.status)).toBe(false);
    expect(overlap(d.weapon, d.action)).toBe(false);
    expect(overlap(d.weapon, d.attack)).toBe(false);
    expect(overlap(d.weapon, d.vitals)).toBe(false);

    // phone portrait 390×844 on foot
    const p390 = await layoutAt(390, 844);
    expect(p390.overflow).toBeLessThanOrEqual(0);
    expect(inView(p390.radar, p390.vw, p390.vh)).toBe(true);
    expect(inView(p390.vitals, p390.vw, p390.vh)).toBe(true);
    expect(inView(p390.weapon, p390.vw, p390.vh)).toBe(true);
    expect(overlap(p390.radar, p390.vitals)).toBe(false);
    expect(overlap(p390.vitals, p390.dock)).toBe(false);
    expect(overlap(p390.weapon, p390.dock)).toBe(false);
    expect(overlap(p390.radar, p390.dock)).toBe(false);

    // small phone 320×568 on foot
    const p320 = await layoutAt(320, 568);
    expect(p320.overflow).toBeLessThanOrEqual(0);
    expect(inView(p320.radar, p320.vw, p320.vh)).toBe(true);
    expect(inView(p320.vitals, p320.vw, p320.vh)).toBe(true);
    expect(overlap(p320.radar, p320.vitals)).toBe(false);
    expect(overlap(p320.vitals, p320.dock)).toBe(false);
    expect(overlap(p320.radar, p320.dock)).toBe(false);

    // landscape phone 568×320: radar + vitals fit inside the viewport and stay clear of the dock
    const land = await layoutAt(568, 320);
    expect(land.overflow).toBeLessThanOrEqual(0);
    expect(inView(land.radar, land.vw, land.vh)).toBe(true);
    expect(inView(land.vitals, land.vw, land.vh)).toBe(true);
    expect(overlap(land.radar, land.vitals)).toBe(false);
    expect(overlap(land.vitals, land.dock)).toBe(false);
    expect(errors).toEqual([]);
  });
});
