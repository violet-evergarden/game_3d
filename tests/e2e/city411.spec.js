import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.11 — police vision cone & search orbit, boomerang held prop, daily streaks & WantedSystem', () => {
  test('boomerang held prop: bought & equipped in hand, discus throw pose swings & rests, hidden on bike / fists', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(380);
      g.economy.addCoins(2000); g.economy.save();
      g.menus.openWeapons(); await sleep(140);
      document.querySelector('button[data-w="buy"][data-id="boomerang"]')?.click(); await sleep(160);
      const card = document.querySelector('.o-card.active')?.textContent.replace(/\s+/g, ' ').trim() || '';
      g.menus.close(); await sleep(120);
      const rig = g.pelican.heldWeaponRig;
      const prop = rig.weapons.boomerang;
      let meshCount = 0; prop?.group?.traverse((o) => { if (o.isMesh) meshCount++; });
      const rest = { y: rig.mount.rotation.y, z: rig.mount.position.z };
      const out = {
        card, held: g.pelican.heldWeapon, active: rig.activeId, shown: rig.shown, visible: rig.root.visible,
        propVisible: Boolean(prop?.group?.visible), meshes: meshCount, propChildren: prop?.group?.children?.length || 0,
        propName: prop?.group?.name, userData: rig.root.userData.heldWeapon,
      };
      // throw: tryAttack triggers the punch timer, the boomerang swings across
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 0; g.player.z = 0; g.player.yaw = 0; g.player.attackCooldown = 0;
      g.tryAttack(); await sleep(110);
      out.swing = {
        y: +rig.mount.rotation.y.toFixed(2), z: +rig.mount.position.z.toFixed(2),
        moved: Math.abs(rig.mount.rotation.y - rest.y) > 0.6 && Math.abs(rig.mount.position.z - rest.z) > 0.03,
        punchT: g.pelican.anim?.punchT,
        shots: g.boomerangs.length,
      };
      await sleep(620);
      out.afterSwing = { y: +rig.mount.rotation.y.toFixed(3), z: +rig.mount.position.z.toFixed(3), backToRest: Math.abs(rig.mount.rotation.y - rest.y) < 0.01 && Math.abs(rig.mount.position.z - rest.z) < 0.005 };
      g._clearBoomerangs();
      // fists hide the rig, equipping the boomerang shows it again
      const r1 = g.pelican.setWeapon('fists'); await sleep(40);
      out.fists = { ret: r1, held: g.pelican.heldWeapon, rigShown: rig.shown, propVisible: prop.group.visible };
      const r2 = g.pelican.setWeapon('boomerang'); await sleep(40);
      out.back = { ret: r2, held: g.pelican.heldWeapon, rigShown: rig.shown, propVisible: prop.group.visible };
      // riding a bike hides the prop, dismounting restores it
      const bike = g.bikes.list[0];
      g._mountBike(bike, { silent: true }); await sleep(150);
      out.onBike = { held: g.pelican.heldWeapon, rigShown: rig.shown, propVisible: prop.group.visible, rootVisible: rig.root.visible };
      g._dismountBike({ silent: true }); await sleep(150);
      out.onFootAgain = { held: g.pelican.heldWeapon, rigShown: rig.shown, propVisible: prop.group.visible, rootVisible: rig.root.visible };
      return out;
    });

    expect(res.card).toContain('回旋镖');
    expect(res.held).toBe('boomerang');
    expect(res.active).toBe('boomerang');
    expect(res.shown).toBe(true);
    expect(res.visible).toBe(true);
    expect(res.propVisible).toBe(true);
    expect(res.meshes).toBe(5);
    expect(res.propChildren).toBe(5);
    expect(res.propName).toBe('HeldWeapon_boomerang');
    expect(res.userData).toBe('boomerang');
    expect(res.swing.moved).toBe(true);
    expect(res.swing.punchT).toBeGreaterThan(0);
    expect(res.swing.shots).toBe(1);
    expect(res.afterSwing.backToRest).toBe(true);
    expect(res.fists).toEqual({ ret: 'fists', held: 'fists', rigShown: false, propVisible: false });
    expect(res.back).toEqual({ ret: 'boomerang', held: 'boomerang', rigShown: true, propVisible: true });
    expect(res.onBike).toEqual({ held: 'boomerang', rigShown: false, propVisible: false, rootVisible: false });
    expect(res.onFootAgain).toEqual({ held: 'boomerang', rigShown: true, propVisible: true, rootVisible: true });
    expect(errors).toEqual([]);
  });

  test('police vision cone: only spots ahead, loses a player behind, orbits search waypoints & spawns backup around lastSeen when far', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(380);
      g._resetWanted(); g.police.reset(); await sleep(80);
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 0; g.player.z = 20; g.player.yaw = 0;
      g.wantedStars = 2; g.heat = 2.5; g.lastCrimeT = g.elapsed; g._wantedEngaged = true; g._policePressureT = g.elapsed;
      await sleep(140);
      let cop = g.police._spawn(g.player, 2, false);
      if (!cop) cop = g.police.cars.find((c) => c.active && c.chooser && !c.spent);
      const out = { hasCop: Boolean(cop) };
      if (cop) {
        // 12 m straight ahead of the cruiser → inside the ±70° cone, clear LOS → spotted
        g.player.x = cop.x + Math.sin(cop.yaw) * 12;
        g.player.z = cop.z + Math.cos(cop.yaw) * 12;
        await sleep(180);
        out.see = {
          spotted: g.police.spotted, searching: g.police.searching,
          lastSeen: { x: g.police.lastSeen.x, z: g.police.lastSeen.z }, px: g.player.x, pz: g.player.z,
          search: { ...g.wantedSearch }, nearestPlayer: g.police.nearestPlayer,
        };
        // teleport 12 m straight BEHIND the same cruiser: open road & within sight range,
        // but outside the forward cone → not spotted, lastSeen frozen, orbit waypoint created
        const lx = g.police.lastSeen.x, lz = g.police.lastSeen.z;
        g.player.x = cop.x - Math.sin(cop.yaw) * 12;
        g.player.z = cop.z - Math.cos(cop.yaw) * 12;
        await sleep(200);
        const off1 = cop.searchOffset ? { x: cop.searchOffset.x, z: cop.searchOffset.z } : null;
        out.behind = {
          spotted: g.police.spotted, searching: g.police.searching,
          lastSeenFrozen: Math.abs(g.police.lastSeen.x - lx) < 0.01 && Math.abs(g.police.lastSeen.z - lz) < 0.01,
          targetAtSeen: Math.abs(g.police._target.x - lx) < 0.01 && Math.abs(g.police._target.z - lz) < 0.01,
          hasOffset: Boolean(off1),
          offsetDist: off1 ? Math.hypot(off1.x - lx, off1.z - lz) : -1,
          searchT: cop.searchT,
          distCopPlayer: Math.hypot(cop.x - g.player.x, cop.z - g.player.z),
          lastSeen: { x: lx, z: lz },
          search: { ...g.wantedSearch },
        };
        // force the orbit timer to roll over → waypoint rotates around lastSeen
        cop.searchT = 0;
        await sleep(140);
        const off2 = cop.searchOffset ? { x: cop.searchOffset.x, z: cop.searchOffset.z } : null;
        out.orbit = {
          hasOffset: Boolean(off2),
          moved: Boolean(off1 && off2) && Math.hypot(off2.x - off1.x, off2.z - off1.z) > 0.05,
          offsetDist: off2 ? Math.hypot(off2.x - lx, off2.z - lz) : -1,
          searchT: cop.searchT,
          targetAtSeen: Math.abs(g.police._target.x - lx) < 0.01 && Math.abs(g.police._target.z - lz) < 0.01,
        };
        // far spawn: retire every cruiser, teleport the player 160 m from lastSeen;
        // backup must spawn around lastSeen (not the player) and must not be retired next frame
        for (const c of [...g.police.cars]) g.police._retire(c);
        g.player.x = lx;
        g.player.z = lz - 160;
        g.police.spawnTimer = 0;
        await sleep(430);
        const snap = () => g.police.cars.filter((c) => c.active && c.chooser && !c.spent)
          .map((c) => ({ id: c.id, distSeen: Math.hypot(c.x - lx, c.z - lz), distPlayer: Math.hypot(c.x - g.player.x, c.z - g.player.z) }));
        const first = snap();
        await sleep(650);
        const again = snap();
        out.farSpawn = {
          first, again,
          sameIds: first.length > 0 && first.every((f) => again.some((a) => a.id === f.id)),
          searchCenterFrozen: Math.abs(g.wantedSearch.x - lx) < 0.01 && Math.abs(g.wantedSearch.z - lz) < 0.01,
          searchSpotted: g.wantedSearch.spotted,
        };
      }
      g._resetWanted(); g.police.reset();
      return out;
    });

    expect(res.hasCop).toBe(true);
    expect(res.see.spotted).toBe(true);
    expect(res.see.searching).toBe(false);
    expect(res.see.lastSeen.x).toBeCloseTo(res.see.px, 1);
    expect(res.see.lastSeen.z).toBeCloseTo(res.see.pz, 1);
    expect(res.see.search.spotted).toBe(true);
    expect(res.see.search.x).toBeCloseTo(res.see.px, 1);
    expect(res.see.search.z).toBeCloseTo(res.see.pz, 1);
    expect(res.see.nearestPlayer).toBeLessThanOrEqual(16);
    expect(res.behind.spotted).toBe(false);
    expect(res.behind.searching).toBe(true);
    expect(res.behind.lastSeenFrozen).toBe(true);
    expect(res.behind.targetAtSeen).toBe(true);
    expect(res.behind.hasOffset).toBe(true);
    expect(res.behind.offsetDist).toBeGreaterThanOrEqual(6);
    expect(res.behind.offsetDist).toBeLessThanOrEqual(14);
    expect(res.behind.offsetDist).toBeCloseTo(28 * 0.35, 1); // 2★ search radius 28 × 0.35
    expect(res.behind.searchT).toBeGreaterThan(0);
    expect(res.behind.searchT).toBeLessThanOrEqual(2.8);
    expect(res.behind.distCopPlayer).toBeGreaterThan(9); // beyond CLOSE_ALWAYS so the cone matters
    expect(res.behind.search.spotted).toBe(false);
    expect(res.behind.search.x).toBeCloseTo(res.behind.lastSeen.x, 1);
    expect(res.behind.search.z).toBeCloseTo(res.behind.lastSeen.z, 1);
    expect(res.orbit.hasOffset).toBe(true);
    expect(res.orbit.moved).toBe(true);
    expect(res.orbit.offsetDist).toBeGreaterThanOrEqual(6);
    expect(res.orbit.offsetDist).toBeLessThanOrEqual(14);
    expect(res.orbit.targetAtSeen).toBe(true);
    expect(res.farSpawn.first.length).toBeGreaterThanOrEqual(1);
    for (const c of res.farSpawn.first) {
      expect(c.distSeen).toBeLessThanOrEqual(75);
      expect(c.distPlayer).toBeGreaterThan(90);
    }
    expect(res.farSpawn.sameIds).toBe(true);
    expect(res.farSpawn.searchCenterFrozen).toBe(true);
    expect(res.farSpawn.searchSpotted).toBe(false);
    expect(errors).toEqual([]);
  });

  test('daily streak: consecutive claims build streak/best, unlock 连战连捷, reset on a gap & show on the chapter board and radar marker', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(380);
      // spy on radar draws (throttled every other frame while PLAYING)
      const samples = [];
      const origDraw = g.radar.draw.bind(g.radar);
      g.radar.draw = (st) => { samples.push({ daily: st.daily ? { ...st.daily } : null, challenge: st.challenge ? { ...st.challenge } : null }); return origDraw(st); };
      const pad = (n) => String(n).padStart(2, '0');
      const d = new Date();
      const keyOf = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
      const todayKey = keyOf(d);
      const yestKey = keyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));
      const oldKey = keyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 3));
      const days = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
      const site = ['beach', 'quay', 'court'][((days % 3) + 3) % 3];
      const spots = { beach: [294.8, 180.4], quay: [293.8, -34.8], court: [-93.4, 15.8] };
      const colors = { beach: '#fb923c', quay: '#38bdf8', court: '#a78bfa' };
      // seed a 2-day streak ending yesterday → today's claim should extend it to 3
      g.economy.data.dailyChallenge = { date: yestKey, streak: 2, best: 2 };
      await sleep(240);
      const preDaily = samples.filter((s) => s.daily).at(-1)?.daily || null;
      const out = { todayKey, yestKey, oldKey, site, preDaily, expected: { x: spots[site][0], z: spots[site][1], color: colors[site], siteId: site } };
      // board before claiming: carried streak 2, not yet done today, 7 chapter cards intact
      g.menus.openProfile('chapters'); await sleep(180);
      const chip0 = document.querySelector('.pf-stunt-streak');
      out.boardBefore = {
        chapters: document.querySelectorAll('.pf-chapter').length,
        done: document.querySelector('.pf-stunt-daily')?.dataset.dailyDone,
        streak: chip0?.dataset.streak, best: chip0?.dataset.best,
        text: chip0?.textContent.replace(/\s+/g, ' ').trim(),
      };
      g.menus.close(); await sleep(80);
      const runSite = async () => {
        g.player.mode = 'foot'; g.player.inside = null; g.player.ride = null;
        g.player.x = spots[site][0]; g.player.z = spots[site][1]; g.player.actionCooldown = 0;
        await sleep(330); g.tryInteract(); await sleep(210);
        for (let i = 0; i < 2; i++) {
          g.player.trickSpin = Math.PI * 2; g.player.trickFlip = Math.PI * 2; g._onLand(); await sleep(35);
        }
        g.stuntChallenge.timeLeft = 0.02; await sleep(430);
      };
      await runSite(); // 2 → 3
      out.first = {
        dc: { ...g.economy.data.dailyChallenge },
        dailyCount: g.economy.data.stats.dailyChallenges,
        stDaily1: g.achievements.isUnlocked('st_daily1'),
        stStreak3: g.achievements.isUnlocked('st_streak3'),
        stStreak7: g.achievements.isUnlocked('st_streak7'),
        streakProgress: g.achievements.progressOf('st_streak7'),
        toast: document.getElementById('toast-layer').textContent.includes('连续 3 天'),
        dailyToast: document.getElementById('toast-layer').textContent.includes('每日挑战'),
      };
      g.menus.openProfile('chapters'); await sleep(180);
      const chip1 = document.querySelector('.pf-stunt-streak');
      out.boardAfter = {
        chapters: document.querySelectorAll('.pf-chapter').length,
        done: document.querySelector('.pf-stunt-daily')?.dataset.dailyDone,
        streak: chip1?.dataset.streak, best: chip1?.dataset.best,
        text: chip1?.textContent.replace(/\s+/g, ' ').trim(),
        dailyState: document.querySelector('.pf-stunt-daily-state')?.textContent,
        boardText: document.getElementById('pf-stunt-board')?.textContent.replace(/\s+/g, ' ').trim() || '',
      };
      g.menus.close(); await sleep(80);
      await sleep(160);
      out.postDaily = samples.filter((s) => s.daily).at(-1)?.daily || null;
      // gap reset: stored claim 3 days ago with streak 5 / best 7 → today's claim restarts at 1, keeps best 7
      g.economy.data.dailyChallenge = { date: oldKey, streak: 5, best: 7 };
      await runSite();
      out.second = {
        dc: { ...g.economy.data.dailyChallenge },
        dailyCount: g.economy.data.stats.dailyChallenges,
        toast: document.getElementById('toast-layer').textContent.includes('连续 1 天'),
        stStreak3: g.achievements.isUnlocked('st_streak3'),
      };
      g.menus.openProfile('chapters'); await sleep(180);
      const chip2 = document.querySelector('.pf-stunt-streak');
      out.boardGap = { streak: chip2?.dataset.streak, best: chip2?.dataset.best, text: chip2?.textContent.replace(/\s+/g, ' ').trim(), chapters: document.querySelectorAll('.pf-chapter').length };
      g.menus.close(); await sleep(60);
      out.radarSamples = samples.filter((s) => s.daily).length;
      g.radar.draw = origDraw;
      return out;
    });

    expect(['beach', 'quay', 'court']).toContain(res.site);
    expect(res.preDaily).toEqual({ ...res.expected, done: false });
    expect(res.boardBefore).toEqual({ chapters: 7, done: '0', streak: '2', best: '2', text: '🔥 连续 2 天 · 最长 2 天' });
    expect(res.first.dc).toEqual({ date: res.todayKey, streak: 3, best: 3 });
    expect(res.first.dailyCount).toBe(1);
    expect(res.first.stDaily1).toBe(true);
    expect(res.first.stStreak3).toBe(true);
    expect(res.first.stStreak7).toBe(false);
    expect(res.first.streakProgress).toBe(3);
    expect(res.first.toast).toBe(true);
    expect(res.first.dailyToast).toBe(true);
    expect(res.boardAfter.chapters).toBe(7);
    expect(res.boardAfter.done).toBe('1');
    expect(res.boardAfter.streak).toBe('3');
    expect(res.boardAfter.best).toBe('3');
    expect(res.boardAfter.text).toBe('🔥 连续 3 天 · 最长 3 天');
    expect(res.boardAfter.dailyState).toBe('已完成');
    expect(res.boardAfter.boardText).toContain('累计完成 1 次');
    expect(res.postDaily).toEqual({ ...res.expected, done: true });
    expect(res.second.dc).toEqual({ date: res.todayKey, streak: 1, best: 7 });
    expect(res.second.dailyCount).toBe(2);
    expect(res.second.toast).toBe(true);
    expect(res.second.stStreak3).toBe(true);
    expect(res.boardGap).toEqual({ streak: '1', best: '7', text: '🔥 连续 1 天 · 最长 7 天', chapters: 7 });
    expect(res.radarSamples).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test('WantedSystem: Game delegates _addHeat / _updateWanted / _resetWanted to the extracted system without changing behaviour', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(380);
      g._resetWanted(); g.police.reset(); await sleep(80);
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 12; g.player.z = 4;
      const out = {
        hasSystem: Boolean(g.wanted && typeof g.wanted.update === 'function' && typeof g.wanted.addHeat === 'function' && typeof g.wanted.reset === 'function'),
        wrapperNames: { add: g._addHeat.toString().includes('this.wanted.addHeat'), reset: g._resetWanted.toString().includes('this.wanted.reset'), update: g._updateWanted.toString().includes('this.wanted.update') },
      };
      // wrap the system methods to prove the Game delegates route through them
      const hits = { add: 0, update: 0, reset: 0 };
      const oAdd = g.wanted.addHeat.bind(g.wanted), oUp = g.wanted.update.bind(g.wanted), oReset = g.wanted.reset.bind(g.wanted);
      g.wanted.addHeat = (a, l) => { hits.add++; return oAdd(a, l); };
      g.wanted.update = (dt) => { hits.update++; return oUp(dt); };
      g.wanted.reset = () => { hits.reset++; return oReset(); };
      // 4.15: isolate WantedSystem delegation from the distance-tiered witness heat nudge
      // (a close pedestrian near the probe spot would silently add up to +0.15 heat)
      const savedPeds = g.pedestrians.list; g.pedestrians.list = [];
      g._addHeat(1.2, 'probe');
      out.add = {
        heat: g.heat, stars: g.wantedStars, lastSeen: { x: g.police.lastSeen.x, z: g.police.lastSeen.z },
        toast: document.getElementById('toast-layer').textContent.includes('通缉等级 ★1'),
        vehicleKey: g._wantedVehicleKey, hits: { ...hits },
      };
      await sleep(180);
      out.update = {
        hits: { ...hits }, searchActive: g.wantedSearch.active, searchX: g.wantedSearch.x, searchZ: g.wantedSearch.z,
        radius: g.wantedSearch.radius, maxStars: g._wantedMaxStars,
      };
      g._resetWanted();
      out.reset = {
        heat: g.heat, stars: g.wantedStars, searchActive: g.wantedSearch.active, searchRadius: g.wantedSearch.radius,
        spotted: g.police.spotted, maxStars: g._wantedMaxStars, told: g._searchOutsideTold, hits: { ...hits },
        hudWanted: g.hud.lastWanted ?? null,
      };
      // direct system use works too (addHeat clamps heat at 5)
      oReset(); oAdd(7, '直接');
      out.direct = { heat: g.heat, stars: g.wantedStars, policeSpotted: g.police.spotted };
      oReset();
      g.pedestrians.list = savedPeds;
      g.wanted.addHeat = oAdd; g.wanted.update = oUp; g.wanted.reset = oReset;
      return out;
    });

    expect(res.hasSystem).toBe(true);
    expect(res.wrapperNames).toEqual({ add: true, reset: true, update: true });
    expect(res.add.heat).toBeCloseTo(1.2, 6);
    expect(res.add.stars).toBe(1);
    expect(res.add.lastSeen).toEqual({ x: 12, z: 4 });
    expect(res.add.toast).toBe(true);
    expect(res.add.vehicleKey).toBe('foot');
    expect(res.add.hits.add).toBe(1);
    expect(res.update.hits.update).toBeGreaterThan(0);
    expect(res.update.searchActive).toBe(true);
    expect(res.update.searchX).toBe(12);
    expect(res.update.searchZ).toBe(4);
    expect(res.update.radius).toBe(22);
    expect(res.update.maxStars).toBe(1);
    expect(res.reset.heat).toBe(0);
    expect(res.reset.stars).toBe(0);
    expect(res.reset.searchActive).toBe(false);
    expect(res.reset.searchRadius).toBe(0);
    expect(res.reset.spotted).toBe(false);
    expect(res.reset.maxStars).toBe(0);
    expect(res.reset.told).toBe(false);
    expect(res.reset.hits.reset).toBe(1);
    expect(res.direct.heat).toBe(5);
    expect(res.direct.stars).toBe(5);
    expect(res.direct.policeSpotted).toBe(false);
    expect(errors).toEqual([]);
  });
});
