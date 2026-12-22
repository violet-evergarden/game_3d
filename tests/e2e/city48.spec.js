import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.8 — slingshot, held weapon props, three-site stunt challenges, save-slot names & new achievements', () => {
  test('slingshot: 5-weapon locker, held weapon props on foot (hidden on bike), projectile hits / KO / achievements', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const txt = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(360);
      const out = {};
      g.economy.addCoins(3000); g.economy.save();
      g.menus.openWeapons(); await sleep(180);
      out.menu = {
        cards: document.querySelectorAll('.o-card').length,
        buys: [...document.querySelectorAll('button[data-w="buy"]')].map((b) => b.dataset.id),
        slingText: [...document.querySelectorAll('.o-card')].find((c) => c.textContent.includes('弹弓'))?.textContent.replace(/\s+/g, ' ').trim() || '',
      };
      document.querySelector('[data-w="buy"][data-id="slingshot"]')?.click(); await sleep(180);
      out.bought = {
        weapon: { ...g.economy.data.weapons },
        hudName: txt('weapon-name'), sub: txt('weapon-sub'), attack: txt('attack-text'), key: txt('weapon-key'),
        iconSvg: Boolean(document.querySelector('#weapon-ico svg')),
        held: g.pelican.heldWeapon, rigShown: Boolean(g.pelican.heldWeaponRig?.shown), activeProp: g.pelican.heldWeaponRig?.activeId,
      };
      g.menus.close(); await sleep(100);
      // every weapon prop toggles show/hide with setWeapon; fists hides the rig
      out.props = {};
      for (const id of ['bat', 'slingshot', 'crowbar', 'stunRod', 'fists', 'bogus']) {
        const r = g.pelican.setWeapon(id);
        out.props[id] = { returned: r, active: g.pelican.heldWeaponRig?.activeId, shown: Boolean(g.pelican.heldWeaponRig?.shown), meshes: g.pelican.heldWeaponRig?.weapons?.[id] ? g.pelican.heldWeaponRig.weapons[id].group.children.length : 0 };
      }
      g.equipWeapon('slingshot'); await sleep(60);
      const bike = g.bikes.list[0];
      g._mountBike(bike, { silent: true }); await sleep(140);
      out.onBike = { held: g.pelican.heldWeapon, rigShown: Boolean(g.pelican.heldWeaponRig?.shown) };
      g._dismountBike({ silent: true }); await sleep(140);
      out.onFootAgain = { rigShown: Boolean(g.pelican.heldWeaponRig?.shown), active: g.pelican.heldWeaponRig?.activeId };

      // shoot thug #3 at the construction site (5 m away, straight line)
      const thug = g.thugs.list.find((t) => t.id === 3);
      // stand 6 m away (just outside the thug's 5.4 m aggro range) so he stays put as a clean target
      const place = () => {
        thug.state = 'idle'; thug.stateT = 0; thug.kx = 0; thug.kz = 0; thug.x = thug.home.x; thug.z = thug.home.z;
        g.player.mode = 'foot'; g.player.inside = null; g.player.attackCooldown = 0;
        g.player.x = thug.home.x; g.player.z = thug.home.z + 6; g.player.yaw = Math.PI;
      };
      place(); thug.hp = 3;
      g.tryAttack(); await sleep(30);
      out.shot = { shots: g.shots.length, meshVisible: Boolean(g.shots[0]?.mesh?.visible) };
      await sleep(420);
      out.hit1 = { hp: thug.hp, state: thug.state, shots: g.shots.length, visibleMeshes: g._shotMeshes.filter((m) => m.visible).length, slingProg: g.achievements.progressOf('cmb_sling10') };
      place();
      g.tryAttack(); await sleep(440);
      out.hit2 = {
        hp: thug.hp, state: thug.state, shots: g.shots.length, visibleMeshes: g._shotMeshes.filter((m) => m.visible).length,
        weaponKos: g.economy.data.stats.weaponKos, sling1: g.achievements.isUnlocked('cmb_sling1'),
        slingProg: g.achievements.progressOf('cmb_sling10'),
      };
      // firing into the open expires cleanly (20 m at 26 m/s ≈ 0.77 s) and recycles the shot mesh
      g.player.mode = 'foot'; g.player.x = 0; g.player.z = 0; g.player.yaw = 0; g.player.attackCooldown = 0;
      g.tryAttack(); await sleep(40);
      const midShots = g.shots.length;
      // wait for the 20 m / 26 m/s flight to expire by polling (dt is clamped on frame hitches, so a
      // fixed wall-clock sleep can land before the simulation has advanced the full 0.77 s)
      const expireT0 = performance.now();
      while (g.shots.length > 0 && performance.now() - expireT0 < 3000) await sleep(30);
      await sleep(80);
      out.expire = { midShots, shots: g.shots.length, visibleMeshes: g._shotMeshes.filter((m) => m.visible).length };
      return out;
    });

    expect(res.menu.cards).toBe(6);
    expect(res.menu.buys).toEqual(['bat', 'slingshot', 'crowbar', 'boomerang', 'stunRod']);
    expect(res.menu.slingText).toContain('弹弓');
    expect(res.menu.slingText).toContain('射程 20m');
    expect(res.bought.weapon).toEqual({ owned: ['fists', 'slingshot'], active: 'slingshot' });
    expect(res.bought.hudName).toBe('弹弓');
    expect(res.bought.sub).toBe('远程 · 弹射');
    expect(res.bought.attack).toBe('弹射');
    expect(res.bought.key).toBe('J·Q');
    expect(res.bought.iconSvg).toBe(true);
    expect(res.bought.held).toBe('slingshot');
    expect(res.bought.rigShown).toBe(true);
    expect(res.bought.activeProp).toBe('slingshot');
    expect(res.props.bat).toEqual({ returned: 'bat', active: 'bat', shown: true, meshes: expect.any(Number) });
    expect(res.props.bat.meshes).toBeGreaterThan(0);
    expect(res.props.slingshot).toEqual({ returned: 'slingshot', active: 'slingshot', shown: true, meshes: expect.any(Number) });
    expect(res.props.slingshot.meshes).toBeGreaterThan(0);
    expect(res.props.crowbar).toEqual({ returned: 'crowbar', active: 'crowbar', shown: true, meshes: expect.any(Number) });
    expect(res.props.crowbar.meshes).toBeGreaterThan(0);
    expect(res.props.stunRod).toEqual({ returned: 'stunRod', active: 'stunRod', shown: true, meshes: expect.any(Number) });
    expect(res.props.stunRod.meshes).toBeGreaterThan(0);
    expect(res.props.fists).toEqual({ returned: 'fists', active: 'fists', shown: false, meshes: 0 });
    expect(res.props.bogus).toEqual({ returned: 'fists', active: 'fists', shown: false, meshes: 0 });
    expect(res.onBike).toEqual({ held: 'slingshot', rigShown: false });
    expect(res.onFootAgain).toEqual({ rigShown: true, active: 'slingshot' });
    expect(res.shot).toEqual({ shots: 1, meshVisible: true });
    // hp 1 proves the stone hit; the thug may already have recovered from its short
    // stagger into chase/idle when frames are long during a full-suite run (never KO).
    expect(res.hit1).toMatchObject({ hp: 1, shots: 0, visibleMeshes: 0, slingProg: 0 });
    expect(typeof res.hit1.state).toBe('string');
    expect(res.hit1.state).not.toBe('ko');
    expect(res.hit1.state).not.toBe('dead');
    expect(res.hit2).toEqual({ hp: -1, state: 'ko', shots: 0, visibleMeshes: 0, weaponKos: 1, sling1: true, slingProg: 1 });
    expect(res.expire).toEqual({ midShots: 1, shots: 0, visibleMeshes: 0 });
    expect(errors).toEqual([]);
  });

  test('three-site stunt challenges: quay / court / beach prompts, per-site timers & bests, rewards and 3-site achievements', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const txt = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(360);
      const out = { sites: {} };
      const sites = [
        { id: 'quay', spot: [293.8, -34.8], combos: 5, best: 30 },   // gold 26
        { id: 'court', spot: [-93.4, 15.8], combos: 4, best: 24 },   // gold 24
        { id: 'beach', spot: [294.8, 180.4], combos: 2, best: 12 },  // bronze 10
      ];
      for (const s of sites) {
        g.player.mode = 'foot'; g.player.inside = null; g.player.ride = null; g.player.sitting = false; g.player.actionCooldown = 0;
        g.player.x = s.spot[0]; g.player.z = s.spot[1]; g.player.yaw = 0;
        await sleep(360);
        const prompt = { label: g._cityPrompt?.label, owner: g._cityPrompt?.owner, target: g._cityPrompt?.target };
        g.tryInteract(); await sleep(240);
        const started = {
          active: g.stuntChallenge.active, site: g.stuntChallenge.siteId, mode: g.player.mode,
          tracker: document.getElementById('challenge-tracker')?.classList.contains('visible'),
          name: txt('ct-name'), timer: txt('ct-timer'), prog: txt('ct-prog'),
          color: document.getElementById('challenge-tracker')?.style.getPropertyValue('--rt-color'),
        };
        for (let i = 0; i < s.combos; i++) {
          g.player.trickSpin = Math.PI * 2; g.player.trickFlip = Math.PI * 2; g._onLand();
          await sleep(30);
        }
        const score = g.stuntChallenge.score;
        const coinsBefore = g.economy.coins;
        g.stuntChallenge.timeLeft = 0.02;
        await sleep(380);
        out.sites[s.id] = {
          prompt, started, score,
          bests: { ...g.economy.data.stats.stuntChallengeBests },
          overallBest: g.economy.data.stats.stuntChallengeBest,
          count: g.economy.data.stats.stuntChallenges,
          coinsDelta: g.economy.coins - coinsBefore,
          mode: g.player.mode, tracker: document.getElementById('challenge-tracker')?.classList.contains('visible'),
          loanerGone: g._challengeLoaner === null,
          achChallenge: g.achievements.isUnlocked('st_challenge'),
          achGold: g.achievements.isUnlocked('st_challenge_gold'),
          ach3: g.achievements.isUnlocked('st_challenge_3'),
          achAll: g.achievements.isUnlocked('st_challenge_all'),
        };
      }
      // second run at the quay with a lower score must not overwrite its best
      g.player.mode = 'foot'; g.player.x = 293.8; g.player.z = -34.8; g.player.actionCooldown = 0; await sleep(340);
      g.tryInteract(); await sleep(200);
      g.player.trickSpin = Math.PI * 2; g.player.trickFlip = 0; g._onLand(); await sleep(50);
      g.stuntChallenge.timeLeft = 0.02; await sleep(360);
      out.replay = {
        bests: { ...g.economy.data.stats.stuntChallengeBests },
        count: g.economy.data.stats.stuntChallenges,
        overallBest: g.economy.data.stats.stuntChallengeBest,
        ach3: g.achievements.isUnlocked('st_challenge_3'),
      };
      return out;
    });

    expect(res.sites.quay.prompt).toEqual({ label: '特技挑战', owner: 'stunt', target: 'quay' });
    expect(res.sites.quay.started).toEqual({ active: true, site: 'quay', mode: 'bike', tracker: true, name: '码头特技挑战', timer: '⏱ 45s', prog: '0 / 26 分', color: '#38bdf8' });
    expect(res.sites.quay.score).toBe(30);
    expect(res.sites.quay.bests).toEqual({ beach: 0, quay: 30, court: 0 });
    expect(res.sites.quay.overallBest).toBe(30);
    expect(res.sites.quay.count).toBe(1);
    expect(res.sites.quay.coinsDelta).toBeGreaterThanOrEqual(520); // 240 gold + 80 st_challenge + 200 st_challenge_gold
    expect(res.sites.quay.mode).toBe('foot');
    expect(res.sites.quay.tracker).toBe(false);
    expect(res.sites.quay.loanerGone).toBe(true);
    expect(res.sites.quay.achChallenge).toBe(true);
    expect(res.sites.quay.achGold).toBe(true);
    expect(res.sites.quay.ach3).toBe(false);
    expect(res.sites.quay.achAll).toBe(false);

    expect(res.sites.court.prompt).toEqual({ label: '特技挑战', owner: 'stunt', target: 'court' });
    expect(res.sites.court.started).toEqual({ active: true, site: 'court', mode: 'bike', tracker: true, name: '球场特技挑战', timer: '⏱ 40s', prog: '0 / 24 分', color: '#a78bfa' });
    expect(res.sites.court.score).toBe(24);
    expect(res.sites.court.bests).toEqual({ beach: 0, quay: 30, court: 24 });
    expect(res.sites.court.overallBest).toBe(30);
    expect(res.sites.court.count).toBe(2);
    expect(res.sites.court.coinsDelta).toBeGreaterThanOrEqual(220);
    expect(res.sites.court.mode).toBe('foot');
    expect(res.sites.court.loanerGone).toBe(true);
    expect(res.sites.court.ach3).toBe(false);
    expect(res.sites.court.achAll).toBe(false);

    expect(res.sites.beach.prompt).toEqual({ label: '特技挑战', owner: 'stunt', target: 'beach' });
    expect(res.sites.beach.started).toEqual({ active: true, site: 'beach', mode: 'bike', tracker: true, name: '海滩特技挑战', timer: '⏱ 60s', prog: '0 / 32 分', color: '#fb923c' });
    expect(res.sites.beach.score).toBe(12);
    expect(res.sites.beach.bests).toEqual({ beach: 12, quay: 30, court: 24 });
    expect(res.sites.beach.overallBest).toBe(30);
    expect(res.sites.beach.count).toBe(3);
    expect(res.sites.beach.coinsDelta).toBeGreaterThanOrEqual(480); // 40 bronze + 140 st_challenge_3 + 300 st_challenge_all
    expect(res.sites.beach.mode).toBe('foot');
    expect(res.sites.beach.tracker).toBe(false);
    expect(res.sites.beach.loanerGone).toBe(true);
    expect(res.sites.beach.ach3).toBe(true);
    expect(res.sites.beach.achAll).toBe(true);

    expect(res.replay.bests).toEqual({ beach: 12, quay: 30, court: 24 }); // 1 point at quay keeps best 30
    expect(res.replay.count).toBe(4);
    expect(res.replay.overallBest).toBe(30);
    expect(res.replay.ach3).toBe(true);
    expect(errors).toEqual([]);
  });

  test('save-slot rename: inline inputs in the save tab, sanitization, Enter key, persistence across reload & export filename', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    await page.evaluate(async () => {
      const g = window.__pelicanGame; g.events.trySpawnAuto = () => false;
      g.startRun(); await new Promise((r) => setTimeout(r, 360));
      g.menus.openProfile('save'); await new Promise((r) => setTimeout(r, 180));
    });
    const initial = await page.evaluate(() => ({
      inputs: [...document.querySelectorAll('input.pf-slot-name')].map((i) => ({ slot: i.dataset.slot, val: i.value, max: i.getAttribute('maxlength') })),
      names: window.__pelicanGame.saveSystem.slotNames(),
    }));
    expect(initial.inputs).toEqual([
      { slot: '1', val: '槽位 1', max: '12' },
      { slot: '2', val: '槽位 2', max: '12' },
      { slot: '3', val: '槽位 3', max: '12' },
    ]);
    expect(initial.names).toEqual({ 1: '槽位 1', 2: '槽位 2', 3: '槽位 3' });

    await page.locator('input.pf-slot-name[data-slot="1"]').fill('我的港城档');
    await page.locator('button[data-pf-act="rename-slot"][data-id="1"]').click();
    await page.waitForTimeout(160);
    const after1 = await page.evaluate(() => ({
      name: window.__pelicanGame.saveSystem.slotName(1),
      head: document.querySelector('.pf-slot[data-slot="1"] .pf-slot-head b')?.textContent,
      inputVal: document.querySelector('input.pf-slot-name[data-slot="1"]')?.value,
      storage: localStorage.getItem('pelican_roundabout_slot_names_v1'),
      panel: window.__pelicanGame.menus.isOpen() && window.__pelicanGame.menus.kind,
    }));
    expect(after1.name).toBe('我的港城档');
    expect(after1.head).toBe('我的港城档');
    expect(after1.inputVal).toBe('我的港城档');
    expect(JSON.parse(after1.storage)).toEqual({ 1: '我的港城档' });
    expect(after1.panel).toBe('profile');

    // HTML-sensitive chars are stripped and whitespace is capped at 12 code points
    await page.locator('input.pf-slot-name[data-slot="2"]').fill('<b>坏&名</b>');
    await page.locator('button[data-pf-act="rename-slot"][data-id="2"]').click();
    await page.waitForTimeout(140);
    await page.locator('input.pf-slot-name[data-slot="3"]').fill('   ');
    await page.locator('button[data-pf-act="rename-slot"][data-id="3"]').click();
    await page.waitForTimeout(140);
    const sanitized = await page.evaluate(() => window.__pelicanGame.saveSystem.slotNames());
    expect(sanitized[2]).toBe('b坏名/b');
    expect(sanitized[2]).not.toMatch(/[<>&"'`]/);
    expect(sanitized[3]).toBe('槽位 3');

    // Enter key in the input renames the slot too
    await page.locator('input.pf-slot-name[data-slot="2"]').fill('备用2号');
    await page.locator('input.pf-slot-name[data-slot="2"]').press('Enter');
    await page.waitForTimeout(180);
    const afterEnter = await page.evaluate(() => ({
      names: window.__pelicanGame.saveSystem.slotNames(),
      storage: JSON.parse(localStorage.getItem('pelican_roundabout_slot_names_v1') || '{}'),
      inputVal: document.querySelector('input.pf-slot-name[data-slot="2"]')?.value,
    }));
    expect(afterEnter.names).toEqual({ 1: '我的港城档', 2: '备用2号', 3: '槽位 3' });
    expect(afterEnter.storage).toEqual({ 1: '我的港城档', 2: '备用2号' });
    expect(afterEnter.inputVal).toBe('备用2号');

    // export download filename includes slot id + custom name; file content is valid JSON
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 8000 }),
      page.locator('button[data-pf-act="save-download"]').click(),
    ]);
    const suggested = download.suggestedFilename();
    expect(suggested).toContain('pelican-city-ride-slot1');
    expect(suggested).toContain('我的港城档');
    expect(suggested.endsWith('.json')).toBe(true);
    const saved = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    expect(saved.game).toBe('pelican-city-ride-save');

    // names persist across reload (separate localStorage metadata key, inside profile export untouched)
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__pelicanGame && document.getElementById('boot-screen')?.classList.contains('done'), null, { timeout: 30000 });
    await page.waitForTimeout(300);
    const reloaded = await page.evaluate(() => ({ names: window.__pelicanGame.saveSystem.slotNames(), profileHasSlotNames: 'slotNames' in window.__pelicanGame.economy.data }));
    expect(reloaded.names).toEqual({ 1: '我的港城档', 2: '备用2号', 3: '槽位 3' });
    expect(reloaded.profileHasSlotNames).toBe(false);
    expect(errors).toEqual([]);
  });

  test('new 4.8 achievements: shield absorption 100, perfect ring trio, 10 lucky draws & owning all weapons', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(360);
      const out = {};
      // shield: 35 + 40 + 25 = 100 absorbed, HP untouched
      g.player.mode = 'foot'; g.player.hp = 100; g.player.invulnerable = 0;
      const absorb = (n) => { g.player.invulnerable = 0; g.player.shieldT = 10; g.player.shieldHp = 40; g._damagePlayer(n, { cause: 'crash' }); };
      absorb(35); absorb(40); absorb(25);
      out.shield = { stat: g.economy.data.stats.shieldAbsorbed, hp: g.player.hp, ach: g.achievements.isUnlocked('cmb_shield100'), prog: g.achievements.progressOf('cmb_shield100') };

      // ring toss three perfect rings in one round
      g.economy.data.coins = 200; g.economy.save();
      g.player.x = 295.6; g.player.z = 234.2; g.player.yaw = 0; g.player.attackCooldown = 0; await sleep(260);
      g.startRingToss({ x: 295.6, z: 234.2, price: 6 }); await sleep(80);
      g.ringToss.update = () => ({ expired: false, summary: null });
      for (let i = 0; i < 3; i++) { g.ringToss.phase = 0; g.player.attackCooldown = 0; g.tryAttack(); await sleep(60); }
      out.ring = { perfects: g.economy.data.stats.ringTossPerfects, perfect3: g.achievements.isUnlocked('fun_ring_perfect'), rings3: g.achievements.isUnlocked('fun_rings3'), active: g.ringToss.active, attack: document.getElementById('attack-text')?.textContent };

      // 10 lucky draws
      g.economy.data.coins = 500; g.economy.save();
      const prompt = g.carnival.findPrompt(292.4, 234.2);
      for (let i = 0; i < 10; i++) { g.carnival._luckyDraw(prompt, () => 0.5); await sleep(8); }
      out.draw10 = { draws: g.economy.data.stats.carnivalDraws, ach: g.achievements.isUnlocked('fun_draw10'), prog: g.achievements.progressOf('fun_draw10') };

      // own all four buyable weapons
      g.economy.data.coins = 3000; g.economy.save();
      const buys = [];
      for (const id of ['bat', 'slingshot', 'crowbar', 'boomerang', 'stunRod']) buys.push(g.buyWeapon(id).ok);
      out.weapons = { buys, owned: [...g.economy.data.weapons.owned], armory: g.achievements.isUnlocked('cmb_armory'), all: g.achievements.isUnlocked('cmb_all_weapons'), prog: g.achievements.progressOf('cmb_all_weapons') };
      return out;
    });

    expect(res.shield).toEqual({ stat: 100, hp: 100, ach: true, prog: 100 });
    expect(res.ring).toEqual({ perfects: 3, perfect3: true, rings3: true, active: false, attack: '出拳' });
    expect(res.draw10).toEqual({ draws: 10, ach: true, prog: 10 });
    expect(res.weapons).toEqual({
      buys: [true, true, true, true, true],
      owned: ['fists', 'bat', 'slingshot', 'crowbar', 'boomerang', 'stunRod'],
      armory: true, all: true, prog: 5,
    });
    expect(errors).toEqual([]);
  });
});
