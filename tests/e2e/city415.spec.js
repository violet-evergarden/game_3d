import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.15 — instanced park foliage, tiered witness reports, weekly history & CarControlSystem', () => {
  test('foliage: park trees render through shared InstancedMeshes with live canopy sway; CarControlSystem: Game delegates all 9 car methods and enter/damage/exit still works', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(320);
      const out = {};

      // ---- foliage instancing ----
      const fol = g.cityGrid._foliage;
      const grp = fol?.group;
      const meshes = [];
      if (grp) grp.traverse((o) => { if (o.isInstancedMesh) meshes.push({ name: o.name, count: o.count, cast: o.castShadow, dyn: o.instanceMatrix.usage === 35048 }); });
      const leaf = [];
      if (grp) grp.traverse((o) => { if (o.isInstancedMesh && o.name.startsWith('TreeLeaves:')) leaf.push(o); });
      let swayDelta = 0, finite = true;
      if (leaf.length) {
        const m0 = Array.from(leaf[0].instanceMatrix.array.slice(0, 16));
        await sleep(650);
        for (let i = 0; i < 16; i++) swayDelta = Math.max(swayDelta, Math.abs(leaf[0].instanceMatrix.array[i] - m0[i]));
        for (const l of leaf) for (const v of l.instanceMatrix.array) if (!Number.isFinite(v)) finite = false;
      }
      out.foliage = {
        has: Boolean(fol && grp), items: fol?.items?.length || 0, meshCount: meshes.length, leafMeshes: leaf.length,
        names: meshes.map((m) => m.name), counts: meshes.map((m) => m.count),
        trunksCast: meshes.filter((m) => m.name.startsWith('TreeTrunks:')).every((m) => m.cast),
        leavesDynamic: meshes.filter((m) => m.name.startsWith('TreeLeaves:')).every((m) => m.dyn),
        blossomsCast: meshes.filter((m) => m.name.startsWith('TreeBlossoms:')).every((m) => !m.cast),
        swayItemsShared: g.cityGrid.swayItems === fol?.items,
        swayDelta: +swayDelta.toFixed(5), finite,
      };

      // ---- CarControlSystem delegation ----
      out.delegates = {
        // class names are minified in the production bundle → probe the system surface instead
        system: Boolean(g.carControl && g.carControl.g === g
          && ['enterCar', 'pickExitSpot', 'exitCar', 'carOverlapsParked', 'moveCarConstrained',
            'updateCarControl', 'updateCarWorldCollisions', 'damageVehicle', 'explodeVehicle']
            .every((k) => typeof g.carControl[k] === 'function')),
        enterCar: g._enterCar.toString().includes('this.carControl.enterCar'),
        pickExitSpot: g._pickExitSpot.toString().includes('this.carControl.pickExitSpot'),
        exitCar: g._exitCar.toString().includes('this.carControl.exitCar'),
        overlaps: g._carOverlapsParked.toString().includes('this.carControl.carOverlapsParked'),
        move: g._moveCarConstrained.toString().includes('this.carControl.moveCarConstrained'),
        update: g._updateCarControl.toString().includes('this.carControl.updateCarControl'),
        collisions: g._updateCarWorldCollisions.toString().includes('this.carControl.updateCarWorldCollisions'),
        damage: g._damageVehicle.toString().includes('this.carControl.damageVehicle'),
        explode: g._explodeVehicle.toString().includes('this.carControl.explodeVehicle'),
      };

      // functional flow through the delegates: steal a parked sedan → take damage → exit
      g._resetWanted(); g.wantedStars = 0; g.heat = 0; g.police.reset();
      g.player.mode = 'foot'; g.player.inside = null; g.player.ride = null; g.player.sitting = false;
      g.player.x = 0; g.player.z = 30; g.player.yaw = 0; g.player.attackCooldown = 0;
      await sleep(80);
      const rec = g.parkedCars.add('sedan', 0, 4, 34, 0, {});
      g._enterCar(rec, 'parked', { silent: true }); await sleep(200);
      const v = g.vehicle;
      const hp0 = v ? v.hp : null;
      const entered = {
        mode: g.player.mode, hasVehicle: Boolean(v), sparks: Boolean(g.carControl && g.player.mode === 'car'),
        hp0,
      };
      if (v) g._damageVehicle(10);
      const hp1 = v ? v.hp : null;
      const mul = g.difficulty?.driveDamageMul ?? 1;
      g._exitCar({ silent: true }); await sleep(220);
      out.carFlow = {
        entered,
        hp1,
        damaged: typeof hp0 === 'number' && typeof hp1 === 'number' ? hp1 < hp0 : null,
        afterExit: { mode: g.player.mode, vehicle: Boolean(g.vehicle) },
      };
      g._resetWanted(); g.wantedStars = 0; g.heat = 0;
      return { out, mul };
    });

    expect(res.out.foliage.has).toBe(true);
    expect(res.out.foliage.items).toBe(5);
    expect(res.out.foliage.meshCount).toBe(7);
    expect(res.out.foliage.leafMeshes).toBe(4);
    expect(res.out.foliage.counts.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(51);
    expect(res.out.foliage.trunksCast).toBe(true);
    expect(res.out.foliage.leavesDynamic).toBe(true);
    expect(res.out.foliage.blossomsCast).toBe(true);
    expect(res.out.foliage.swayItemsShared).toBe(true);
    expect(res.out.foliage.swayDelta).toBeGreaterThan(0.001);
    expect(res.out.foliage.finite).toBe(true);

    expect(res.out.delegates).toEqual({
      system: true, enterCar: true, pickExitSpot: true, exitCar: true, overlaps: true,
      move: true, update: true, collisions: true, damage: true, explode: true,
    });
    expect(res.out.carFlow.entered.mode).toBe('car');
    expect(res.out.carFlow.entered.hasVehicle).toBe(true);
    expect(res.out.carFlow.entered.hp0).toBeGreaterThan(0);
    expect(res.out.carFlow.damaged).toBe(true);
    expect(res.out.carFlow.afterExit).toEqual({ mode: 'foot', vehicle: false });
    expect(errors).toEqual([]);
  });

  test('tiered witness reports (far 有人报警 / close 目击者报警 + flee + capped heat nudge) and weekly history rows on the chapter board', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(380);

      // ---- witness tiers ----
      const out = {};
      const realPeds = g.pedestrians.list;
      try {
        g._resetWanted(); g.police.reset(); await sleep(70);
        g.player.mode = 'foot'; g.player.inside = null; g.player.x = 0; g.player.z = 0;
        g.wantedStars = 2; g.heat = 2.5; g.lastCrimeT = g.elapsed; g._wantedEngaged = true;
        g.wantedSearch.active = true; g.wantedSearch.x = 0; g.wantedSearch.z = 0; g.wantedSearch.radius = 28;
        // far-only witness 10 m away → 0.35 s cap, 「有人报警！」, flee 2.4 s, no heat nudge
        const farPed = { wx: 10, wz: 0 };
        g.pedestrians.list = [farPed];
        g.police.spawnTimer = 5; g.police._witnessToastT = g.elapsed - 10;
        g.hud.clearTransient();
        const heat0 = g.heat;
        const farOk = g.police.witnessReport(0, 0);
        const farTxt = document.getElementById('toast-layer').textContent;
        out.far = {
          ok: farOk, spawn: g.police.spawnTimer, flee: farPed.fleeT, heatDelta: +(g.heat - heat0).toFixed(3),
          toastFar: farTxt.includes('有人报警'), toastClose: farTxt.includes('目击者报警'),
        };
        // hidden witness is ignored entirely
        g.pedestrians.list = [{ wx: 1, wz: 0, hidden: true }, { wx: 80, wz: 0 }];
        g.police.spawnTimer = 5;
        out.none = g.police.witnessReport(0, 0);
        // close witness 2 m away → 0.25 s cap, 「目击者报警！」, flee 3.2 s, capped +0.15 heat, no extra heat toast
        const closePed = { wx: 2, wz: 0 };
        g.pedestrians.list = [closePed];
        g.police.spawnTimer = 5; g.police._witnessToastT = g.elapsed - 10;
        g.hud.clearTransient();
        const heat1 = g.heat;
        const closeOk = g.police.witnessReport(0, 0);
        const closeTxt = document.getElementById('toast-layer').textContent;
        out.close = {
          ok: closeOk, spawn: g.police.spawnTimer, flee: closePed.fleeT, heatDelta: +(g.heat - heat1).toFixed(3),
          stars: g.wantedStars, toastClose: closeTxt.includes('目击者报警'), toastHeat: closeTxt.includes('通缉热度'),
        };
        // 5★ → no heat nudge (already max wanted)
        g.wantedStars = 5; g.heat = 4.9;
        g.pedestrians.list = [{ wx: 1, wz: 0 }];
        g.police.spawnTimer = 5;
        const heat2 = g.heat;
        g.police.witnessReport(0, 0);
        out.maxed = { heatDelta: +(g.heat - heat2).toFixed(3), stars: g.wantedStars };
      } finally {
        g.pedestrians.list = realPeds;
      }
      g._resetWanted(); g.police.reset();

      // ---- weekly history on the chapter board ----
      const pad = (n) => String(n).padStart(2, '0');
      const d = new Date();
      const dayMs = 86400000;
      const todayUtc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
      const dow = new Date(todayUtc).getUTCDay() || 7;
      const mondayMs = todayUtc - (dow - 1) * dayMs;
      const isoWeekKey = (ms) => {
        const t = new Date(ms);
        const day = (t.getUTCDay() + 6) % 7;
        t.setUTCDate(t.getUTCDate() - day + 3);
        const isoYear = t.getUTCFullYear();
        const firstThu = new Date(Date.UTC(isoYear, 0, 4));
        const fday = (firstThu.getUTCDay() + 6) % 7;
        firstThu.setUTCDate(firstThu.getUTCDate() - fday + 3);
        const wk = 1 + Math.round((t - firstThu) / (7 * dayMs));
        return `${isoYear}-W${pad(wk)}`;
      };
      const wkIdx = Math.floor(mondayMs / (7 * dayMs));
      const site = ['beach', 'quay', 'court'][((wkIdx % 3) + 3) % 3];
      const thisWeek = isoWeekKey(mondayMs);
      const prevWeek = isoWeekKey(mondayMs - 7 * dayMs);
      const prev2Week = isoWeekKey(mondayMs - 14 * dayMs);
      g.economy.data.weeklyHistory = [
        { week: prev2Week, siteId: 'beach', best: 30, claimed: true },
        { week: thisWeek, siteId: site, best: 26, claimed: true },
        { week: prevWeek, siteId: 'quay', best: 22, claimed: false },
        { week: thisWeek, siteId: site, best: 12, claimed: false }, // duplicate week merges
        { week: 'not-a-week', siteId: 'beach', best: 99, claimed: true }, // dropped
      ];
      g.economy.save();
      g.menus.openProfile('chapters'); await sleep(200);
      const hist = document.querySelector('.pf-weekly-history');
      const rows = [...document.querySelectorAll('.pf-weekly-history .pf-weekly-hist-row')].map((r) => ({
        week: r.dataset.week, site: r.dataset.site, best: r.dataset.best, claimed: r.dataset.claimed,
        text: r.textContent.replace(/\s+/g, ' ').trim(),
        state: r.querySelector('.pf-weekly-hist-state')?.textContent,
      }));
      out.board = {
        hasHistory: Boolean(hist),
        count: rows.length,
        rows,
        title: hist?.querySelector('.pf-weekly-history-title')?.textContent || '',
        cardExists: Boolean(document.querySelector('.pf-weekly-card')),
        chapters: document.querySelectorAll('.pf-chapter').length,
      };
      g.menus.close(); await sleep(60);
      // empty history → no history block rendered
      g.economy.data.weeklyHistory = [];
      g.menus.openProfile('chapters'); await sleep(160);
      out.boardEmpty = { hasHistory: Boolean(document.querySelector('.pf-weekly-history')), cardExists: Boolean(document.querySelector('.pf-weekly-card')) };
      g.menus.close();
      out.weeks = { thisWeek, prevWeek, prev2Week, site };
      return out;
    });

    expect(res.far).toEqual({ ok: true, spawn: 0.35, flee: 2.4, heatDelta: 0, toastFar: true, toastClose: false });
    expect(res.none).toBe(false);
    expect(res.close.ok).toBe(true);
    expect(res.close.spawn).toBe(0.25);
    expect(res.close.flee).toBe(3.2);
    expect(res.close.heatDelta).toBeCloseTo(0.15, 2);
    expect(res.close.stars).toBe(2);
    expect(res.close.toastClose).toBe(true);
    expect(res.close.toastHeat).toBe(false);
    expect(res.maxed).toEqual({ heatDelta: 0, stars: 5 });

    expect(res.board.hasHistory).toBe(true);
    expect(res.board.cardExists).toBe(true);
    expect(res.board.chapters).toBe(7);
    expect(res.board.title).toContain('最近');
    expect(res.board.count).toBe(3);
    expect(res.board.rows[0]).toMatchObject({ week: res.weeks.thisWeek, site: res.weeks.site, best: '26', claimed: '1', state: '已完成' });
    expect(res.board.rows[1]).toMatchObject({ week: res.weeks.prevWeek, site: 'quay', best: '22', claimed: '0', state: '未完成' });
    expect(res.board.rows[2]).toMatchObject({ week: res.weeks.prev2Week, site: 'beach', best: '30', claimed: '1', state: '已完成' });
    expect(res.board.rows[0].text).toContain('最佳 26 分');
    expect(res.boardEmpty).toEqual({ hasHistory: false, cardExists: true });
    expect(errors).toEqual([]);
  });
});
