import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.10 — boomerang, police vision & search, daily stunt challenge & RideSystem', () => {
  test('boomerang: 6-weapon locker, HUD 掷镖, upgrade stats, multi-target hits in one throw, return catch & achievements', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const txt = (id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim();
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(360);
      const out = {};
      g.economy.addCoins(4000); g.economy.save();
      g.menus.openWeapons(); await sleep(160);
      out.menu = {
        cards: document.querySelectorAll('.o-card').length,
        buys: [...document.querySelectorAll('button[data-w="buy"]')].map((b) => b.dataset.id),
      };
      document.querySelector('button[data-w="buy"][data-id="boomerang"]')?.click(); await sleep(150);
      out.bought = {
        weapon: { ...g.economy.data.weapons }, hudName: txt('weapon-name'), attack: txt('attack-text'), key: txt('weapon-key'),
        icon: Boolean(document.querySelector('#weapon-ico svg')),
        card: document.querySelector('.o-card.active')?.textContent.replace(/\s+/g, ' ').trim() || '',
        upBtn: Boolean(document.querySelector('button[data-w="upgrade"][data-id="boomerang"]')),
      };
      document.querySelector('button[data-w="upgrade"][data-id="boomerang"]')?.click(); await sleep(150);
      out.up1 = { lv: g.economy.weaponUpgradeLevel('boomerang'), cur: g._currentWeapon(), hudSub: txt('weapon-sub'), card: document.querySelector('.o-card.active')?.textContent.replace(/\s+/g, ' ').trim() || '' };
      g.menus.close(); await sleep(90);

      // two thugs lined up in front of the player: one throw KOs both, then the boomerang returns and is caught
      const t0 = g.thugs.list[0], t1 = g.thugs.list[1];
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 0; g.player.z = 0; g.player.yaw = 0; g.player.groundY = 0; g.player.attackCooldown = 0;
      for (const [t, z] of [[t0, 8], [t1, 12]]) {
        t.x = 0; t.z = z; t.home.x = 0; t.home.z = z; t.state = 'idle'; t.hp = 2; t.kx = 0; t.kz = 0; t.stateT = 0;
      }
      const kosBefore = g.economy.data.stats.weaponKos || 0;
      g.tryAttack(); await sleep(70);
      const sh = g.boomerangs[0];
      out.fly = {
        n: g.boomerangs.length, active: sh?.active, phase: sh?.phase,
        visible: g._boomerangMeshes.filter((m) => m.visible).length,
        meshAtShot: Boolean(sh?.mesh && Math.hypot(sh.mesh.position.x - sh.x, sh.mesh.position.z - sh.z) < 0.3),
      };
      await sleep(1100);
      out.hits = {
        t0: { state: t0.state, hp: t0.hp }, t1: { state: t1.state, hp: t1.hp },
        kos: (g.economy.data.stats.weaponKos || 0) - kosBefore,
        boom1: g.achievements.isUnlocked('cmb_boom1'), prog: g.achievements.progressOf('cmb_boom10'),
        stillFlying: g.boomerangs.length, phase: g.boomerangs[0]?.phase || null,
      };
      await sleep(1500);
      out.caught = { n: g.boomerangs.length, visible: g._boomerangMeshes.filter((m) => m.visible).length, flying: g._boomerangMeshes.filter((m) => m.userData.busy).length };
      return out;
    });

    expect(res.menu).toEqual({ cards: 6, buys: ['bat', 'slingshot', 'crowbar', 'boomerang', 'stunRod'] });
    expect(res.bought.weapon).toEqual({ owned: ['fists', 'boomerang'], active: 'boomerang' });
    expect(res.bought.hudName).toBe('回旋镖');
    expect(res.bought.attack).toBe('掷镖');
    expect(res.bought.key).toBe('J·Q');
    expect(res.bought.icon).toBe(true);
    expect(res.bought.card).toContain('伤害 2 · 冷却 0.9s · 射程 16m · 麻痹 0.6s');
    expect(res.bought.card).toContain('强化 0/3');
    expect(res.bought.upBtn).toBe(true);
    expect(res.up1.lv).toBe(1);
    expect(res.up1.cur).toMatchObject({ id: 'boomerang', cooldown: 0.82, range: 18, projectileSpeed: 19, returnSpeed: 21, stun: 0.7, upgradeLevel: 1 });
    expect(res.up1.hudSub).toBe('远程 · 回旋 · 强化 Lv.1');
    expect(res.up1.card).toContain('冷却 0.82s');
    expect(res.up1.card).toContain('射程 18m');
    expect(res.up1.card).toContain('麻痹 0.7s');
    expect(res.up1.card).toContain('强化 1/3');
    expect(res.fly.n).toBe(1);
    expect(res.fly.active).toBe(true);
    expect(res.fly.phase).toBe('out');
    expect(res.fly.visible).toBe(1);
    expect(res.fly.meshAtShot).toBe(true);
    expect(res.hits.t0).toEqual({ state: 'ko', hp: 0 });
    expect(res.hits.t1).toEqual({ state: 'ko', hp: 0 });
    expect(res.hits.kos).toBe(2);
    expect(res.hits.boom1).toBe(true);
    expect(res.hits.prog).toBe(2);
    expect(res.caught).toEqual({ n: 0, visible: 0, flying: 0 });
    expect(errors).toEqual([]);
  });

  test('police vision: spotted refreshes last-seen & chases the player, losing sight freezes the search circle and sends cruisers to the last-seen spot', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(360);
      g._resetWanted(); g.police.reset(); await sleep(80);
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 0; g.player.z = 20; g.player.yaw = 0;
      g.wantedStars = 2; g.heat = 2.5; g.lastCrimeT = g.elapsed; g._wantedEngaged = true; g._policePressureT = g.elapsed;
      await sleep(150);
      let cop = g.police.cars.find((c) => c.active && c.chooser && !c.spent);
      if (!cop) cop = g.police._spawn(g.player, 2, false);
      const out = { hasCop: Boolean(cop) };
      if (cop) {
        // stand 12 m ahead of the cruiser along its heading (open street → unobstructed line of sight)
        g.player.x = cop.x + Math.sin(cop.yaw) * 12;
        g.player.z = cop.z + Math.cos(cop.yaw) * 12;
        await sleep(180);
        out.see = {
          spotted: g.police.spotted,
          lastSeen: { x: g.police.lastSeen.x, z: g.police.lastSeen.z },
          target: { x: g.police._target.x, z: g.police._target.z },
          nearestPlayer: g.police.nearestPlayer,
          px: g.player.x, pz: g.player.z,
          search: { ...g.wantedSearch },
          searching: g.police.searching,
        };
        const lastX = g.police.lastSeen.x, lastZ = g.police.lastSeen.z;
        // vanish far away: out of sight range → spotted false, last-seen frozen, cruisers head to it
        g.player.x = 0; g.player.z = -90;
        await sleep(240);
        const tgt = g.police._target;
        out.lost = {
          spotted: g.police.spotted,
          lastSeenSame: Math.abs(g.police.lastSeen.x - lastX) < 0.01 && Math.abs(g.police.lastSeen.z - lastZ) < 0.01,
          lastSeen: { x: g.police.lastSeen.x, z: g.police.lastSeen.z },
          targetAtLastSeen: Math.abs(tgt.x - lastX) < 0.01 && Math.abs(tgt.z - lastZ) < 0.01,
          searching: g.police.searching,
          nearestPlayer: g.police.nearestPlayer,
          search: { ...g.wantedSearch },
        };
      }
      g._resetWanted(); g.police.reset();
      return out;
    });

    expect(res.hasCop).toBe(true);
    expect(res.see.spotted).toBe(true);
    expect(res.see.lastSeen.x).toBeCloseTo(res.see.px, 1);
    expect(res.see.lastSeen.z).toBeCloseTo(res.see.pz, 1);
    expect(res.see.target.x).toBeCloseTo(res.see.lastSeen.x, 1);
    expect(res.see.target.z).toBeCloseTo(res.see.lastSeen.z, 1);
    expect(res.see.nearestPlayer).toBeLessThanOrEqual(14);
    expect(res.see.search.spotted).toBe(true);
    expect(res.see.search.x).toBeCloseTo(res.see.lastSeen.x, 1);
    expect(res.see.searching).toBe(false);
    expect(res.lost.spotted).toBe(false);
    expect(res.lost.lastSeenSame).toBe(true);
    expect(res.lost.targetAtLastSeen).toBe(true);
    expect(res.lost.searching).toBe(true);
    expect(res.lost.nearestPlayer).toBeGreaterThan(60);
    expect(res.lost.search.spotted).toBe(false);
    expect(res.lost.search.x).toBeCloseTo(res.lost.lastSeen.x, 1);
    expect(res.lost.search.z).toBeCloseTo(res.lost.lastSeen.z, 1);
    expect(res.lost.search.outside).toBe(true);
    expect(res.lost.search.radius).toBe(28);
    expect(errors).toEqual([]);
  });

  test('daily stunt challenge: rotating featured site, first completion pays +¥120 / +60 EXP once, chapter board shows daily state & site bests', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(360);
      const pad = (n) => String(n).padStart(2, '0');
      const d = new Date();
      const todayKey = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const days = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
      const site = ['beach', 'quay', 'court'][((days % 3) + 3) % 3];
      const spots = { beach: [294.8, 180.4], quay: [293.8, -34.8], court: [-93.4, 15.8] };
      const out = { todayKey, site };
      // before claiming: board exists, 7 chapter cards untouched, daily state is 未完成
      g.menus.openProfile('chapters'); await sleep(180);
      out.beforeBoard = {
        exists: Boolean(document.getElementById('pf-stunt-board')),
        chapters: document.querySelectorAll('.pf-chapter').length,
        site: document.querySelector('.pf-stunt-daily')?.dataset.dailySite,
        date: document.querySelector('.pf-stunt-daily')?.dataset.dailyDate,
        done: document.querySelector('.pf-stunt-daily')?.dataset.dailyDone,
        text: document.getElementById('pf-stunt-board')?.textContent.replace(/\s+/g, ' ').trim() || '',
      };
      g.menus.close(); await sleep(80);
      // run today's featured site: 2 combos = 12 points → bronze
      g.player.mode = 'foot'; g.player.inside = null; g.player.ride = null; g.player.x = spots[site][0]; g.player.z = spots[site][1]; g.player.actionCooldown = 0;
      await sleep(340); g.tryInteract(); await sleep(220);
      for (let i = 0; i < 2; i++) { g.player.trickSpin = Math.PI * 2; g.player.trickFlip = Math.PI * 2; g._onLand(); await sleep(40); }
      const coinsBefore = g.economy.coins;
      g.stuntChallenge.timeLeft = 0.02; await sleep(420);
      out.first = {
        date: g.economy.data.dailyChallenge?.date, n: g.economy.data.stats.dailyChallenges,
        ach1: g.achievements.isUnlocked('st_daily1'), coinsDelta: g.economy.coins - coinsBefore,
        toast: document.getElementById('toast-layer').textContent.includes('每日挑战'),
        best: g.economy.data.stats.stuntChallengeBests[site], total: g.economy.data.stats.stuntChallenges,
      };
      // replay the same site: no second daily bonus
      g.player.mode = 'foot'; g.player.x = spots[site][0]; g.player.z = spots[site][1]; g.player.actionCooldown = 0;
      await sleep(340); g.tryInteract(); await sleep(220);
      for (let i = 0; i < 2; i++) { g.player.trickSpin = Math.PI * 2; g.player.trickFlip = Math.PI * 2; g._onLand(); await sleep(40); }
      g.stuntChallenge.timeLeft = 0.02; await sleep(420);
      out.second = { date: g.economy.data.dailyChallenge?.date, n: g.economy.data.stats.dailyChallenges, total: g.economy.data.stats.stuntChallenges, best: g.economy.data.stats.stuntChallengeBests[site] };
      g.menus.openProfile('chapters'); await sleep(200);
      out.afterBoard = {
        chapters: document.querySelectorAll('.pf-chapter').length,
        done: document.querySelector('.pf-stunt-daily')?.dataset.dailyDone,
        stateText: document.querySelector('.pf-stunt-daily-state')?.textContent,
        text: document.getElementById('pf-stunt-board')?.textContent.replace(/\s+/g, ' ').trim() || '',
        siteColors: [...document.querySelectorAll('.pf-stunt-site, .pf-stunt-best')].length,
      };
      g.menus.close();
      return out;
    });

    expect(['beach', 'quay', 'court']).toContain(res.site);
    expect(res.beforeBoard.exists).toBe(true);
    expect(res.beforeBoard.chapters).toBe(7);
    expect(res.beforeBoard.site).toBe(res.site);
    expect(res.beforeBoard.date).toBe(res.todayKey);
    expect(res.beforeBoard.done).toBe('0');
    expect(res.beforeBoard.text).toContain('今日每日特技挑战');
    expect(res.beforeBoard.text).toContain('+¥120 · +60 EXP');
    expect(res.beforeBoard.text).toContain('三站最佳成绩');
    expect(res.first.date).toBe(res.todayKey);
    expect(res.first.n).toBe(1);
    expect(res.first.ach1).toBe(true);
    expect(res.first.coinsDelta).toBeGreaterThanOrEqual(300); // bronze (30–40) + st_challenge 80 + st_daily1 80 + daily 120
    expect(res.first.toast).toBe(true);
    expect(res.first.best).toBe(12);
    expect(res.first.total).toBe(1);
    expect(res.second).toEqual({ date: res.todayKey, n: 1, total: 2, best: 12 });
    expect(res.afterBoard.chapters).toBe(7);
    expect(res.afterBoard.done).toBe('1');
    expect(res.afterBoard.stateText).toBe('已完成');
    expect(res.afterBoard.text).toContain('已完成');
    expect(res.afterBoard.text).toContain('最佳 12 分');
    expect(res.afterBoard.text).toContain('累计完成 2 次');
    expect(res.afterBoard.siteColors).toBeGreaterThanOrEqual(3);
    expect(errors).toEqual([]);
  });

  test('RideSystem: ferris wheel ride updates poses, keeps the city alive through the extracted system and ends cleanly', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(360);
      g.economy.data.coins = 100; g.economy.save();
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 293.2; g.player.z = 231.6; g.player.groundY = 0.12;
      await sleep(220);
      const out = { hasRideSystem: Boolean(g.rides), beforeActive: g.rides?.active };
      const started = g.carnival.startRide('ferris'); await sleep(150);
      const t0 = g.elapsed, tr0 = g.traffic.time, y0 = g.player.groundY;
      await sleep(480);
      out.during = {
        started, ride: g.player.ride?.id, active: g.rides.active,
        advanced: +(g.elapsed - t0).toFixed(2), trafficAdvanced: +(g.traffic.time - tr0).toFixed(2),
        lifted: g.player.groundY > y0, mode: g.player.mode,
        action: (document.getElementById('action-text')?.textContent || '').trim(),
        punchVisible: document.getElementById('btn-attack')?.classList.contains('visible'),
      };
      g.carnival.endRide('manual'); await sleep(160);
      out.after = { ride: g.player.ride, active: g.rides.active, mode: g.player.mode, hp: (document.getElementById('hp-text')?.textContent || '').trim(), weapon: (document.getElementById('weapon-name')?.textContent || '').trim() };
      return out;
    });

    expect(res.hasRideSystem).toBe(true);
    expect(res.beforeActive).toBe(false);
    expect(res.during.started).toBe(true);
    expect(res.during.ride).toBe('ferris');
    expect(res.during.active).toBe(true);
    expect(res.during.advanced).toBeGreaterThan(0.3);
    expect(res.during.trafficAdvanced).toBeGreaterThan(0.3);
    expect(res.during.lifted).toBe(true);
    expect(res.during.mode).toBe('foot');
    expect(res.during.action).toContain('离开摩天轮');
    expect(res.during.punchVisible).toBe(false);
    expect(res.after).toEqual({ ride: null, active: false, mode: 'foot', hp: '100 / 100', weapon: '徒手' });
    expect(errors).toEqual([]);
  });
});
