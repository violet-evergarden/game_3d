import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.7 — melee weapons, beach stunt challenge & carnival ring toss', () => {
  test('melee weapons: garage locker shop, purchase / equip, Q & chip cycling, weapon damage / stun / KO + achievements', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const txt = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(360);
      const out = {};
      out.start = { weapon: g.economy.data.weapons, hudName: txt('weapon-name'), attack: txt('attack-text'), key: txt('weapon-key') };

      // enter the garage interior, stand on the weapon-locker pad and press interact
      g._enterInterior('garage');
      // interior rooms are offset in world space: the pelican enters at local z = +3.2; the weapon locker pad is at local (0, -5.2)
      g.player.z -= 8.4;
      g.player.actionCooldown = 0;
      await sleep(120);
      g.tryInteract(); await sleep(180);
      out.locker = {
        open: g.menus.isOpen(),
        cards: document.querySelectorAll('.o-card').length,
        buys: [...document.querySelectorAll('button[data-w="buy"]')].map((b) => b.dataset.id),
        batOff: document.querySelector('[data-w="buy"][data-id="bat"]')?.classList.contains('off'),
        stunOff: document.querySelector('[data-w="buy"][data-id="stunRod"]')?.classList.contains('off'),
      };
      g.economy.addCoins(2000); g.economy.save();
      const coinsBeforeBuy = g.economy.coins;
      document.querySelector('[data-w="buy"][data-id="bat"]')?.click(); await sleep(140);
      out.bat = { weapon: { ...g.economy.data.weapons }, spent: coinsBeforeBuy - g.economy.coins, hudName: txt('weapon-name'), sub: txt('weapon-sub'), attack: txt('attack-text'), key: txt('weapon-key'), icon: Boolean(document.querySelector('#weapon-ico svg')) };
      g.economy.addCoins(2000); g.economy.save();
      document.querySelector('[data-w="buy"][data-id="crowbar"]')?.click(); await sleep(100);
      document.querySelector('[data-w="buy"][data-id="stunRod"]')?.click(); await sleep(100);
      out.allBought = {
        owned: [...g.economy.data.weapons.owned], active: g.economy.data.weapons.active,
        armory: g.achievements.isUnlocked('cmb_armory'),
        saved: JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4') || '{}').weapons,
      };
      // equip buttons in the locker
      document.querySelector('[data-w="equip"][data-id="bat"]')?.click(); await sleep(100);
      out.equipBtn = { active: g.economy.data.weapons.active, hudName: txt('weapon-name') };
      g.menus.close(); await sleep(80);
      g._exitInterior(); await sleep(160);

      // keyboard Q cycles owned weapons: bat → crowbar → stunRod → fists
      const pressQ = async () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'q', bubbles: true })); await sleep(40); };
      await pressQ(); out.q1 = { active: g.economy.data.weapons.active, hud: txt('weapon-name'), attack: txt('attack-text') };
      await pressQ(); out.q2 = { active: g.economy.data.weapons.active, hud: txt('weapon-name'), attack: txt('attack-text') };
      await pressQ(); out.q3 = { active: g.economy.data.weapons.active, hud: txt('weapon-name'), attack: txt('attack-text') };
      // clicking the HUD weapon chip cycles: fists → bat
      document.getElementById('weapon-chip')?.click(); await sleep(80);
      out.chip = { active: g.economy.data.weapons.active, hud: txt('weapon-name'), key: txt('weapon-key') };

      // crowbar: one-hit KO (damage 3) + achievements / stats
      g.equipWeapon('crowbar');
      const place = (thug) => {
        g.player.mode = 'foot'; g.player.inside = null; g.player.attackCooldown = 0;
        g.player.x = thug.x; g.player.z = thug.z + 1.5; g.player.yaw = Math.PI;
        thug.state = 'idle'; thug.hp = 3; thug.stateT = 0;
      };
      const t0 = g.thugs.list[0]; place(t0);
      g.tryAttack(); await sleep(60);
      out.crowbar = { state: t0.state, hp: t0.hp, koEvent: g.achievements.progressOf('cmb_crowbar'), weaponKos: g.economy.data.stats.weaponKos };

      // bat: two hits KO (damage 2) + koBat achievement
      g.equipWeapon('bat');
      const t1 = g.thugs.list[1]; place(t1);
      g.tryAttack();
      out.batHit = { state: t1.state, hp: t1.hp };
      g.player.attackCooldown = 0; t1.x = g.player.x; t1.z = g.player.z - 1.5;
      g.tryAttack();
      out.batKo = { state: t1.state, hp: t1.hp, batAch: g.achievements.isUnlocked('cmb_bat') };

      // stun rod: damage 2 + 1.4 s stun on non-lethal hit
      g.equipWeapon('stunRod');
      const t2 = g.thugs.list[2]; place(t2);
      g.tryAttack();
      out.stun = { state: t2.state, hp: t2.hp, stateT: Number(t2.stateT.toFixed(2)) };
      // persistence after reload-safe save
      g.economy.save();
      out.persist = JSON.parse(localStorage.getItem('pelican_roundabout_profile_v4') || '{}').weapons;
      return out;
    });

    expect(res.start.weapon).toEqual({ owned: ['fists'], active: 'fists' });
    expect(res.start.hudName).toBe('徒手');
    expect(res.start.attack).toBe('出拳');
    expect(res.start.key).toBe('J');
    expect(res.locker.open).toBe(true);
    expect(res.locker.cards).toBe(6); // 4.10: boomerang joins the locker
    expect(res.locker.buys).toEqual(['bat', 'slingshot', 'crowbar', 'boomerang', 'stunRod']);
    expect(res.locker.batOff).toBe(false);
    expect(res.locker.stunOff).toBe(true); // 540 starting coins can't afford the ¥680 stun rod
    expect(res.bat.weapon.owned).toEqual(['fists', 'bat']);
    expect(res.bat.weapon.active).toBe('bat');
    expect(res.bat.spent).toBe(240);
    expect(res.bat.hudName).toBe('棒球棍');
    expect(res.bat.attack).toBe('挥棍');
    expect(res.bat.key).toBe('J·Q');
    expect(res.bat.icon).toBe(true);
    expect(res.allBought.owned).toEqual(['fists', 'bat', 'crowbar', 'stunRod']);
    expect(res.allBought.active).toBe('stunRod');
    expect(res.allBought.armory).toBe(true);
    expect(res.allBought.saved).toEqual({ owned: ['fists', 'bat', 'crowbar', 'stunRod'], active: 'stunRod' });
    expect(res.equipBtn).toEqual({ active: 'bat', hudName: '棒球棍' });
    expect(res.q1).toEqual({ active: 'crowbar', hud: '撬棍', attack: '劈击' });
    expect(res.q2).toEqual({ active: 'stunRod', hud: '电击棍', attack: '电击' });
    expect(res.q3).toEqual({ active: 'fists', hud: '徒手', attack: '出拳' });
    expect(res.chip).toEqual({ active: 'bat', hud: '棒球棍', key: 'J·Q' });
    expect(res.crowbar).toEqual({ state: 'ko', hp: 0, koEvent: 1, weaponKos: 1 });
    expect(res.batHit).toEqual({ state: 'stagger', hp: 1 });
    expect(res.batKo).toEqual({ state: 'ko', hp: -1, batAch: true });
    expect(res.stun).toEqual({ state: 'stagger', hp: 1, stateT: 1.4 });
    expect(res.persist).toEqual({ owned: ['fists', 'bat', 'crowbar', 'stunRod'], active: 'stunRod' });
    expect(errors).toEqual([]);
  });

  test('beach stunt challenge: sign prompt, loaner bike, 60 s HUD tracker, gold payout, achievements & cleanup', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(360);
      // 4.10: mark today's daily stunt bonus as already claimed so the exact beach payout stays deterministic
      { const d = new Date(); g.economy.data.dailyChallenge = { date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }; }
      g.player.x = 294.8; g.player.z = 180.4; g.player.yaw = 0;
      await sleep(260);
    });
    const prompt = await page.evaluate(() => ({ label: window.__pelicanGame._cityPrompt?.label, owner: window.__pelicanGame._cityPrompt?.owner }));
    expect(prompt).toEqual({ label: '特技挑战', owner: 'stunt' });
    await page.keyboard.press('f');
    await page.waitForTimeout(220);
    const start = await page.evaluate(() => {
      const g = window.__pelicanGame; const txt = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
      return {
        active: g.stuntChallenge.active, mode: g.player.mode, loaner: Boolean(g._challengeLoaner),
        tracker: document.getElementById('challenge-tracker')?.classList.contains('visible'),
        rank: txt('ct-rank'), timer: txt('ct-timer'), step: txt('ct-step'), prog: txt('ct-prog'),
        onLoaner: g.player.currentBike === g._challengeLoaner,
      };
    });
    expect(start.active).toBe(true);
    expect(start.mode).toBe('bike');
    expect(start.loaner).toBe(true);
    expect(start.onLoaner).toBe(true);
    expect(start.tracker).toBe(true);
    expect(start.rank).toBe('0 分');
    expect(start.timer).toContain('60s');
    expect(start.step).toBe('转体 0 · 后空翻 0 · 落地 0');
    expect(start.prog).toBe('0 / 32 分');

    const scored = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const txt = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
      // 3 landings of a 360° spin + backflip combo = 1 + 3 + 2 = 6 points each → 18 (silver), then 3 more → 36 (gold)
      for (let i = 0; i < 6; i++) {
        g.player.trickSpin = Math.PI * 2; g.player.trickFlip = Math.PI * 2;
        g._onLand();
        await sleep(35);
      }
      const out = { score: g.stuntChallenge.score, rank: txt('ct-rank'), step: txt('ct-step'), prog: txt('ct-prog'), active: g.stuntChallenge.active };
      const before = g.economy.coins;
      const lvlBefore = g.progression.level; const xpBefore = g.progression.xp;
      g.stuntChallenge.timeLeft = 0.02;
      await sleep(420);
      out.end = {
        active: g.stuntChallenge.active, mode: g.player.mode,
        coinsDelta: g.economy.coins - before, levelUp: g.progression.level > lvlBefore || g.progression.xp > xpBefore,
        stats: { n: g.economy.data.stats.stuntChallenges, best: g.economy.data.stats.stuntChallengeBest },
        ach: [g.achievements.isUnlocked('st_challenge'), g.achievements.isUnlocked('st_challenge_gold')],
        tracker: document.getElementById('challenge-tracker')?.classList.contains('visible'),
        loanerRemoved: !g.bikes.list.includes(g._challengeLoaner) && g._challengeLoaner === null,
      };
      // report a bronze/silver run to confirm tier mapping in-game (cancel run first)
      g.startStuntChallenge(); await sleep(80);
      const started2 = g.stuntChallenge.active;
      g.player.trickSpin = Math.PI * 2; g.player.trickFlip = 0; g._onLand(); // 1 point (spin only)
      await sleep(40);
      out.second = { started: started2, score: g.stuntChallenge.score, tier: g.stuntChallenge.evaluate().tierId };
      g._cancelStuntChallenge({ silent: true }); await sleep(80);
      out.second.cancelled = !g.stuntChallenge.active && g.player.mode === 'foot' && g._challengeLoaner === null;
      out.second.statsUnchanged = g.economy.data.stats.stuntChallenges;
      return out;
    });
    expect(scored.score).toBe(36);
    expect(scored.rank).toBe('36 分');
    expect(scored.step).toBe('转体 6 · 后空翻 6 · 落地 6');
    expect(scored.active).toBe(true);
    // gold: ¥300 reward + ¥80 (st_challenge) + ¥200 (st_challenge_gold) + ¥80 (mis_level5 reached from the reward XP)
    expect(scored.end.active).toBe(false);
    expect(scored.end.mode).toBe('foot');
    expect(scored.end.coinsDelta).toBe(660);
    expect(scored.end.levelUp).toBe(true);
    expect(scored.end.stats).toEqual({ n: 1, best: 36 });
    expect(scored.end.ach).toEqual([true, true]);
    expect(scored.end.tracker).toBe(false);
    expect(scored.end.loanerRemoved).toBe(true);
    expect(scored.second).toEqual({ started: true, score: 1, tier: 'none', cancelled: true, statsUnchanged: 1 });
    expect(errors).toEqual([]);
  });

  test('carnival ring toss: F prompt, fee, timing throws, prizes, three-ring bonus, achievements & walk-away cancel', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(360);
      g.economy.data.coins = 100; g.economy.save();
      g.player.x = 295.6; g.player.z = 234.2; g.player.yaw = 0;
      await sleep(520); // let the beach-visit achievement (+¥40) flush before reading the prompt-time balance
    });
    const info = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return { label: g._cityPrompt?.label, owner: g._cityPrompt?.owner, coins: g.economy.coins };
    });
    expect(info.label).toBe('幸运套圈');
    expect(info.owner).toBe('carnival');
    await page.keyboard.press('f');
    await page.waitForTimeout(180);
    const started = await page.evaluate(() => {
      const g = window.__pelicanGame; const txt = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
      // freeze the pointer at centre (pos01 = 0.5) so real J key presses land perfect throws deterministically
      g.ringToss.phase = 0;
      g.ringToss.update = () => ({ expired: false, summary: null });
      return {
        active: g.ringToss.active, coins: g.economy.coins, hud: document.getElementById('ring-hud')?.classList.contains('visible'),
        attack: txt('attack-text'), rings: txt('ring-rings'), timer: txt('ring-timer'),
      };
    });
    expect(info.label).toBe('幸运套圈');
    expect(started.active).toBe(true);
    // standing on the beach unlocks exp_beach (+¥40) before F is pressed, so compare against the prompt-time balance
    expect(started.coins).toBe(info.coins - 6);
    expect(started.hud).toBe(true);
    expect(started.attack).toBe('投圈');
    expect(started.rings).toBe('●●●');
    expect(started.timer).toContain('15s');

    await page.keyboard.press('j');
    await page.waitForTimeout(380);
    const after1 = await page.evaluate(() => {
      const g = window.__pelicanGame;
      g.ringToss.phase = 0;
      return {
        active: g.ringToss.active, ringsLeft: g.ringToss.ringsLeft, last: g.ringToss.last?.id,
        hudLast: document.getElementById('ring-last')?.textContent, hudRings: document.getElementById('ring-rings')?.textContent,
        coins: g.economy.coins, marker: document.getElementById('ring-marker')?.style.left,
      };
    });
    expect(after1.active).toBe(true);
    expect(after1.ringsLeft).toBe(2);
    expect(after1.last).toBe('perfect');
    expect(after1.hudLast).toBe('完美套中！');
    expect(after1.hudRings).toBe('●●○');
    expect(after1.coins).toBe(info.coins - 6 + 12);
    expect(after1.marker).toBe('50%');

    const beforeRest = await page.evaluate(() => ({ coins: window.__pelicanGame.economy.coins, lvl: window.__pelicanGame.progression.level, xp: window.__pelicanGame.progression.xp }));
    await page.keyboard.press('j');
    await page.waitForTimeout(380);
    await page.evaluate(() => { window.__pelicanGame.ringToss.phase = 0; window.__pelicanGame.player.attackCooldown = 0; });
    await page.keyboard.press('j');
    await page.waitForTimeout(300);
    const finished = await page.evaluate(() => {
      const g = window.__pelicanGame; const txt = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
      return {
        active: g.ringToss.active, coins: g.economy.coins, hud: document.getElementById('ring-hud')?.classList.contains('visible'),
        attack: txt('attack-text'),
        stats: { games: g.economy.data.stats.ringTossGames, rings: g.economy.data.stats.ringTossRings, perfects: g.economy.data.stats.ringTossPerfects },
        ach: [g.achievements.isUnlocked('fun_rings'), g.achievements.isUnlocked('fun_rings3')],
        lvl: g.progression.level, xp: g.progression.xp,
      };
    });
    expect(finished.active).toBe(false);
    expect(finished.hud).toBe(false);
    expect(finished.attack).toBe('出拳');
    // 2nd + 3rd perfect: +24 coins; three-ring bonus +10; achievements +50 (fun_rings) +120 (fun_rings3) +160 (4.8 fun_ring_perfect)
    expect(finished.coins).toBe(beforeRest.coins + 24 + 10 + 50 + 120 + 160);
    expect(finished.stats).toEqual({ games: 1, rings: 3, perfects: 3 });
    expect(finished.ach).toEqual([true, true]);
    expect(finished.lvl > beforeRest.lvl || finished.xp > beforeRest.xp).toBe(true);

    // second round: miss (pointer at edge), then walking away cancels the round without counting a game
    const cancel = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const coinsBefore = g.economy.coins;
      const ok = g.startRingToss({ x: 295.6, z: 234.2, price: 6 }); await sleep(90);
      g.ringToss.phase = Math.PI / 2; g.ringToss.update = () => ({ expired: false, summary: null });
      g.player.attackCooldown = 0; g.tryAttack(); await sleep(90);
      const miss = { last: g.ringToss.last?.id, landed: g.ringToss.last?.landed, ringsLeft: g.ringToss.ringsLeft, fee: coinsBefore - g.economy.coins };
      g.player.x = 306; await sleep(320);
      const out = { ok, miss, active: g.ringToss.active, hud: document.getElementById('ring-hud')?.classList.contains('visible'), games: g.economy.data.stats.ringTossGames, attack: document.getElementById('attack-text')?.textContent };
      // broke: cannot start
      g.economy.data.coins = 0; g.economy.save();
      out.broke = g.startRingToss({ x: 295.6, z: 234.2, price: 6 });
      out.brokeActive = g.ringToss.active;
      return out;
    });
    expect(cancel.ok).toBe(true);
    expect(cancel.miss).toEqual({ last: 'miss', landed: false, ringsLeft: 2, fee: 6 });
    expect(cancel.active).toBe(false);
    expect(cancel.hud).toBe(false);
    expect(cancel.games).toBe(1);
    expect(cancel.attack).toBe('出拳');
    expect(cancel.broke).toBe(false);
    expect(cancel.brokeActive).toBe(false);
    expect(errors).toEqual([]);
  });

  test('4.7 HUD layout: ring-toss timing bar & challenge tracker fit without overlap on desktop and portrait/landscape phones', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    await page.evaluate(async () => {
      const g = window.__pelicanGame;
      g.events.trySpawnAuto = () => false;
      g.startRun();
      await new Promise((r) => setTimeout(r, 360));
      g.hud.clearTransient();
    });
    const overlap = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
    const inView = (r, vw, vh) => r && r.left >= -1 && r.top >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1;
    const measure = async (w, h, mode) => {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate((m) => {
        const g = window.__pelicanGame;
        g.ringToss.cancel(); g.stuntChallenge.cancel();
        if (m === 'ring') { g.ringToss.start(); g.ringToss.update = () => ({ expired: false, summary: null }); }
        else { g.stuntChallenge.start(); }
      }, mode);
      await page.waitForTimeout(380);
      return page.evaluate(() => {
        const rect = (sel) => { const el = document.querySelector(sel); if (!el) return null; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.5) return null; const b = el.getBoundingClientRect(); return { left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
        return {
          vw: innerWidth, vh: innerHeight, overflow: document.documentElement.scrollWidth - innerWidth,
          ring: rect('#ring-hud'), challenge: rect('#challenge-tracker'),
          radar: rect('#radar-wrap'), vitals: rect('#vital-bars'), weapon: rect('#weapon-chip'), dock: rect('#control-dock'),
          attack: rect('#btn-attack'), action: rect('#btn-action'), status: rect('#hud-status'), level: rect('#level-chip'), actions: rect('.hud-actions'),
        };
      });
    };
    for (const [w, h] of [[1280, 800], [390, 844], [320, 568], [568, 320]]) {
      const r = await measure(w, h, 'ring');
      expect(r.overflow, `ring ${w}x${h} overflow`).toBeLessThanOrEqual(0);
      expect(r.ring, `ring ${w}x${h} visible`).toBeTruthy();
      expect(inView(r.ring, r.vw, r.vh), `ring ${w}x${h} in view`).toBe(true);
      for (const key of ['radar', 'vitals', 'weapon', 'dock', 'attack', 'action', 'status', 'level', 'actions']) {
        expect(overlap(r.ring, r[key]), `ring overlaps ${key} @ ${w}x${h}`).toBe(false);
      }
      const c = await measure(w, h, 'challenge');
      expect(c.overflow, `challenge ${w}x${h} overflow`).toBeLessThanOrEqual(0);
      expect(c.challenge, `challenge ${w}x${h} visible`).toBeTruthy();
      expect(inView(c.challenge, c.vw, c.vh), `challenge ${w}x${h} in view`).toBe(true);
      for (const key of ['radar', 'vitals', 'weapon', 'dock', 'attack', 'action', 'status', 'level', 'actions']) {
        expect(overlap(c.challenge, c[key]), `challenge overlaps ${key} @ ${w}x${h}`).toBe(false);
      }
    }
    expect(errors).toEqual([]);
  });
});
