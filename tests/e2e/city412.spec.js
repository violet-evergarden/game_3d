import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.12 — boomerang hand suppression, low-HP vignette, radar daily rim marker & StuntChallengeSystem', () => {
  test('boomerang throw hides the held prop while in flight and restores it on catch / clear / bike dismount', async ({ page }) => {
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
      g.menus.close(); await sleep(120);
      g.player.mode = 'foot'; g.player.inside = null; g.player.x = 0; g.player.z = 0; g.player.yaw = 0; g.player.attackCooldown = 0;
      const rig = g.pelican.heldWeaponRig;
      const prop = rig.weapons.boomerang.group;
      const out = { rest: { root: rig.root.visible, prop: prop.visible, suppressed: rig.suppressed, active: rig.activeId, shown: rig.shown } };
      // 1) throw: the hand prop disappears while the boomerang is out, the punch swing still plays.
      // Sample the swing peak across frames: a single timed read can land on a frame hitch or near
      // the zero crossing of the wind-up → strike curve when the host is busy.
      g.tryAttack();
      let mountPeak = 0;
      const swingT0 = performance.now();
      while (performance.now() - swingT0 < 360) {
        mountPeak = Math.max(mountPeak, Math.abs(rig.mount.rotation.y));
        await new Promise((r) => requestAnimationFrame(r));
      }
      out.flying = {
        shots: g.boomerangs.length, root: rig.root.visible, prop: prop.visible, suppressed: rig.suppressed,
        shown: rig.shown, active: rig.activeId, held: g.pelican.heldWeapon, mountPeak,
      };
      // 2) return & catch: prop reappears, rig stays visible/equipped
      const catchT0 = performance.now();
      while (g.boomerangs.length > 0 && performance.now() - catchT0 < 4500) await sleep(40);
      await sleep(40);
      out.caught = { shots: g.boomerangs.length, root: rig.root.visible, prop: prop.visible, suppressed: rig.suppressed, active: rig.activeId };
      // 3) manual clear restores immediately
      g.tryAttack(); await sleep(80);
      const mid = { shots: g.boomerangs.length, root: rig.root.visible, prop: prop.visible, suppressed: rig.suppressed };
      g._clearBoomerangs(); await sleep(50);
      out.cleared = { mid, shots: g.boomerangs.length, root: rig.root.visible, prop: prop.visible, suppressed: rig.suppressed };
      // 4) bike hides the prop; dismounting while a throw is still in flight keeps it hidden until cleared
      g.player.attackCooldown = 0;
      g.tryAttack(); await sleep(60);
      const bike = g.bikes.list[0];
      g._mountBike(bike, { silent: true }); await sleep(140);
      const onBike = { shots: g.boomerangs.length, rigShown: rig.shown, root: rig.root.visible, suppressed: rig.suppressed };
      g._dismountBike({ silent: true }); await sleep(140);
      const dismounted = { shots: g.boomerangs.length, rigShown: rig.shown, root: rig.root.visible, prop: prop.visible, suppressed: rig.suppressed };
      g._clearBoomerangs(); await sleep(50);
      out.bike = {
        onBike, dismounted,
        afterClear: { rigShown: rig.shown, root: rig.root.visible, prop: prop.visible, suppressed: rig.suppressed },
      };
      return out;
    });

    expect(res.rest).toEqual({ root: true, prop: true, suppressed: false, active: 'boomerang', shown: true });
    expect(res.flying.shots).toBe(1);
    expect(res.flying.root).toBe(false);
    expect(res.flying.prop).toBe(false);
    expect(res.flying.suppressed).toBe(true);
    expect(res.flying.shown).toBe(true);
    expect(res.flying.active).toBe('boomerang');
    expect(res.flying.held).toBe('boomerang');
    expect(res.flying.mountPeak).toBeGreaterThan(0.2); // throw swing still animates while the prop is hidden
    expect(res.caught).toEqual({ shots: 0, root: true, prop: true, suppressed: false, active: 'boomerang' });
    expect(res.cleared.mid).toEqual({ shots: 1, root: false, prop: false, suppressed: true });
    expect(res.cleared).toMatchObject({ mid: expect.any(Object), shots: 0, root: true, prop: true, suppressed: false });
    expect(res.bike.onBike.shots).toBe(1);
    expect(res.bike.onBike.rigShown).toBe(false);
    expect(res.bike.onBike.root).toBe(false);
    expect(res.bike.onBike.suppressed).toBe(true);
    expect(res.bike.dismounted).toEqual({ shots: 1, rigShown: true, root: false, prop: false, suppressed: true });
    expect(res.bike.afterClear).toEqual({ rigShown: true, root: true, prop: true, suppressed: false });
    expect(errors).toEqual([]);
  });

  test('low-HP screen-edge vignette appears at <=25% (critical at <=10%), clears on heal, toggles in settings and persists across reload', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(380);
      const v = document.getElementById('low-hp-vignette');
      const out = {
        exists: Boolean(v), pointerEvents: getComputedStyle(v).pointerEvents,
        initial: { cls: v.className, visible: v.classList.contains('visible'), opacity: getComputedStyle(v).opacity },
      };
      g.player.hp = 20; await sleep(110);
      out.low = {
        cls: v.className, visible: v.classList.contains('visible'), critical: v.classList.contains('critical'),
        opacity: parseFloat(getComputedStyle(v).opacity), hp: g.hud._hp, hpLow: g.hud._hpLow,
      };
      g.player.hp = 8; await sleep(110);
      out.critical = { cls: v.className, visible: v.classList.contains('visible'), critical: v.classList.contains('critical') };
      g.player.hp = 60; await sleep(110);
      out.healed = { cls: v.className, visible: v.classList.contains('visible'), opacity: getComputedStyle(v).opacity };
      g.player.hp = 0; await sleep(110);
      out.dead = { cls: v.className, visible: v.classList.contains('visible') };
      // settings switch: turn off while low
      g.player.hp = 10; await sleep(110);
      g._openModal('settings'); await sleep(90);
      const sw = document.getElementById('set-lowhp');
      out.switchBefore = { exists: Boolean(sw), aria: sw?.getAttribute('aria-checked'), on: sw?.classList.contains('on'), lowHpFx: g.settings.lowHpFx };
      sw?.click(); await sleep(80);
      out.off = {
        aria: sw?.getAttribute('aria-checked'), on: sw?.classList.contains('on'), lowHpFx: g.settings.lowHpFx,
        cls: v.className, visible: v.classList.contains('visible'),
        saved: JSON.parse(localStorage.getItem('pelican_roundabout_settings_v1') || '{}').lowHpFx,
      };
      g.modals.close(); await sleep(140);
      out.offAfterClose = { cls: v.className, visible: v.classList.contains('visible'), lowHpFx: g.settings.lowHpFx };
      return out;
    });

    expect(res.exists).toBe(true);
    expect(res.pointerEvents).toBe('none');
    expect(res.initial).toEqual({ cls: 'low-hp-vignette', visible: false, opacity: '0' });
    expect(res.low.visible).toBe(true);
    expect(res.low.critical).toBe(false);
    expect(res.low.cls).toContain('visible');
    expect(res.low.hp).toBe(20);
    expect(res.low.hpLow).toBe(true);
    expect(res.low.opacity).toBeGreaterThan(0);
    expect(res.critical).toEqual({ cls: 'low-hp-vignette visible critical', visible: true, critical: true });
    expect(res.healed).toEqual({ cls: 'low-hp-vignette', visible: false, opacity: '0' });
    expect(res.dead.visible).toBe(false);
    expect(res.switchBefore).toEqual({ exists: true, aria: 'true', on: true, lowHpFx: true });
    expect(res.off.aria).toBe('false');
    expect(res.off.on).toBe(false);
    expect(res.off.lowHpFx).toBe(false);
    expect(res.off.visible).toBe(false);
    expect(res.off.saved).toBe(false);
    expect(res.offAfterClose).toEqual({ cls: 'low-hp-vignette', visible: false, lowHpFx: false });

    // reload: the persisted lowHpFx=false disables the vignette even at 10 HP; enabling it via settings brings it back
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__pelicanGame && document.getElementById('boot-screen')?.classList.contains('done'), null, { timeout: 30000 });
    await page.waitForTimeout(300);
    const res2 = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(380);
      const v = document.getElementById('low-hp-vignette');
      const out = { loadedSetting: g.settings.lowHpFx, hudFx: g.hud._lowHpFx };
      g.player.hp = 10; await sleep(110);
      out.stillOff = { cls: v.className, visible: v.classList.contains('visible') };
      g._openModal('settings'); await sleep(80);
      const sw = document.getElementById('set-lowhp');
      out.ariaOff = sw?.getAttribute('aria-checked');
      sw?.click(); await sleep(80);
      out.switchOn = { aria: sw?.getAttribute('aria-checked'), on: sw?.classList.contains('on'), lowHpFx: g.settings.lowHpFx, saved: JSON.parse(localStorage.getItem('pelican_roundabout_settings_v1') || '{}').lowHpFx };
      g.modals.close(); await sleep(130);
      out.afterOn = { cls: v.className, visible: v.classList.contains('visible'), critical: v.classList.contains('critical') };
      return out;
    });
    expect(res2.loadedSetting).toBe(false);
    expect(res2.hudFx).toBe(false);
    expect(res2.stillOff).toEqual({ cls: 'low-hp-vignette', visible: false });
    expect(res2.ariaOff).toBe('false');
    expect(res2.switchOn).toEqual({ aria: 'true', on: true, lowHpFx: true, saved: true });
    expect(res2.afterOn.visible).toBe(true);
    expect(res2.afterOn.critical).toBe(true);
    expect(errors).toEqual([]);
  });

  test('radar daily rim marker: off-range daily site clamps to the rim in its colour and dims once claimed; in-range marker stays on the map', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(380);
      // live radar state includes the daily marker for today's featured site
      const samples = [];
      const orig = g.radar.draw.bind(g.radar);
      g.radar.draw = (st) => { if (st.daily) samples.push({ ...st.daily }); return orig(st); };
      await sleep(220);
      g.radar.draw = orig;
      const Radar = g.radar.constructor;
      const state = (daily) => ({
        x: 0, z: 0, yaw: 0, mode: 'foot', range: 46, elapsed: 0, bikes: [], cars: [], police: [], thugs: [],
        mission: null, events: [], race: null, job: null, challenge: null, daily,
        wantedSearch: null, waypoint: null, spikes: [], collectibles: null, inside: null,
      });
      const scale = (150 - 8) / 46;
      const lim = 132;
      const rimPos = (x, z) => {
        let sdx = x * (-scale), sdy = z * (-scale);
        const len = Math.hypot(sdx, sdy);
        if (len > lim) { sdx = (sdx / len) * lim; sdy = (sdy / len) * lim; }
        return { x: 150 + sdx, y: 150 + sdy };
      };
      const pixelAt = (c, x, y) => Array.from(c.getContext('2d').getImageData(Math.round(x), Math.round(y), 1, 1).data);
      const drawTo = (daily) => {
        const c = document.createElement('canvas'); c.width = 300; c.height = 300;
        c.style.width = '300px'; c.style.height = '300px';
        const r = new Radar(c);
        r.draw(state(daily));
        return c;
      };
      const far = { x: 294.8, z: 180.4, color: '#ff0000', done: false, siteId: 'beach' };
      const p = rimPos(far.x, far.z);
      const cFar = drawTo(far);
      const cDone = drawTo({ ...far, done: true });
      const cNear = drawTo({ ...far, x: 0, z: 30 }); // in-range → drawn on the map, nothing at the rim
      const notDonePx = pixelAt(cFar, p.x, p.y);
      const donePx = pixelAt(cDone, p.x, p.y);
      const nearRimPx = pixelAt(cNear, p.x, p.y);
      return {
        samples,
        rim: { x: p.x, y: p.y, notDonePx, donePx, nearRimPx },
      };
    });

    expect(res.samples.length).toBeGreaterThan(0);
    expect(res.samples.at(-1)).toMatchObject({ siteId: expect.stringMatching(/^(beach|quay|court)$/), x: expect.any(Number), z: expect.any(Number), done: expect.any(Boolean) });
    expect(Math.hypot(res.rim.x - 150, res.rim.y - 150)).toBeCloseTo(132, 0);
    // not-done rim marker is painted in the site colour (red dominance for #ff0000)
    expect(res.rim.notDonePx[0]).toBeGreaterThan(130);
    expect(res.rim.notDonePx[0]).toBeGreaterThan(res.rim.notDonePx[1] * 2 + 40);
    expect(res.rim.notDonePx[0]).toBeGreaterThan(res.rim.notDonePx[2] * 2 + 40);
    // claimed marker dims and paints a dark inner dot at the very centre
    expect(res.rim.donePx[0]).toBeLessThan(res.rim.notDonePx[0] - 30);
    // in-range daily site: nothing red at the rim spot
    const np = res.rim.nearRimPx;
    expect(np[0] > np[1] * 2 + 40 && np[0] > 130).toBe(false);
    expect(errors).toEqual([]);
  });

  test('StuntChallengeSystem: Game delegates start / cancel / removeLoaner / finish to the extracted system without changing behaviour', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g.startRun(); await sleep(380);
      const out = {
        hasSystem: Boolean(g.stuntSystem && typeof g.stuntSystem.start === 'function' && typeof g.stuntSystem.cancel === 'function' && typeof g.stuntSystem.finish === 'function' && typeof g.stuntSystem.removeLoaner === 'function'),
        wrappers: {
          start: g.startStuntChallenge.toString().includes('this.stuntSystem.start'),
          cancel: g._cancelStuntChallenge.toString().includes('this.stuntSystem.cancel'),
          finish: g._finishStuntChallenge.toString().includes('this.stuntSystem.finish'),
          loaner: g._removeChallengeLoaner.toString().includes('this.stuntSystem.removeLoaner'),
        },
      };
      const hits = { start: 0, cancel: 0, finish: 0, removeLoaner: 0 };
      const oStart = g.stuntSystem.start.bind(g.stuntSystem);
      const oCancel = g.stuntSystem.cancel.bind(g.stuntSystem);
      const oFinish = g.stuntSystem.finish.bind(g.stuntSystem);
      const oLoaner = g.stuntSystem.removeLoaner.bind(g.stuntSystem);
      g.stuntSystem.start = (id) => { hits.start++; return oStart(id); };
      g.stuntSystem.cancel = (opts) => { hits.cancel++; return oCancel(opts); };
      g.stuntSystem.finish = (r) => { hits.finish++; return oFinish(r); };
      g.stuntSystem.removeLoaner = () => { hits.removeLoaner++; return oLoaner(); };
      g.player.mode = 'foot'; g.player.inside = null; g.player.ride = null; g.player.x = 294.8; g.player.z = 180.4; g.player.actionCooldown = 0;
      await sleep(300);
      const started = g.startStuntChallenge('beach'); await sleep(80);
      out.started = { started, active: g.stuntChallenge.active, site: g.stuntChallenge.siteId, loaner: Boolean(g._challengeLoaner), mode: g.player.mode, hits: { ...hits } };
      out.cancelled = (() => {
        g._cancelStuntChallenge({ silent: true });
        return { active: g.stuntChallenge.active, loaner: g._challengeLoaner === null, mode: g.player.mode, hits: { ...hits } };
      })();
      await sleep(80);
      // replay and finish: 2 combos = 12 points → bronze, finish routed through the system
      g.player.mode = 'foot'; g.player.x = 294.8; g.player.z = 180.4; g.player.actionCooldown = 0;
      await sleep(300);
      const started2 = g.startStuntChallenge('beach'); await sleep(80);
      for (let i = 0; i < 2; i++) {
        g.player.trickSpin = Math.PI * 2; g.player.trickFlip = Math.PI * 2; g._onLand(); await sleep(40);
      }
      g.stuntChallenge.timeLeft = 0.02; await sleep(430);
      out.finished = {
        started2, active: g.stuntChallenge.active, loaner: g._challengeLoaner === null, mode: g.player.mode,
        best: g.economy.data.stats.stuntChallengeBests.beach, total: g.economy.data.stats.stuntChallenges, hits: { ...hits },
      };
      // direct _removeChallengeLoaner wrapper
      g.player.mode = 'foot'; g.player.x = 294.8; g.player.z = 180.4; g.player.actionCooldown = 0;
      await sleep(300);
      g.startStuntChallenge('beach'); await sleep(60);
      const loanerBefore = Boolean(g._challengeLoaner);
      g._removeChallengeLoaner();
      out.manualLoaner = { loanerBefore, loanerAfter: g._challengeLoaner === null, hits: { ...hits } };
      g._cancelStuntChallenge({ silent: true });
      g.stuntSystem.start = oStart; g.stuntSystem.cancel = oCancel; g.stuntSystem.finish = oFinish; g.stuntSystem.removeLoaner = oLoaner;
      return out;
    });

    expect(res.hasSystem).toBe(true);
    expect(res.wrappers).toEqual({ start: true, cancel: true, finish: true, loaner: true });
    expect(res.started.started).toBe(true);
    expect(res.started.active).toBe(true);
    expect(res.started.site).toBe('beach');
    expect(res.started.loaner).toBe(true);
    expect(res.started.mode).toBe('bike');
    expect(res.started.hits.start).toBe(1);
    expect(res.cancelled.active).toBe(false);
    expect(res.cancelled.loaner).toBe(true);
    expect(res.cancelled.mode).toBe('foot');
    expect(res.cancelled.hits.cancel).toBe(1);
    expect(res.cancelled.hits.removeLoaner).toBeGreaterThanOrEqual(1);
    expect(res.finished.started2).toBe(true);
    expect(res.finished.active).toBe(false);
    expect(res.finished.loaner).toBe(true);
    expect(res.finished.mode).toBe('foot');
    expect(res.finished.best).toBe(12);
    expect(res.finished.total).toBeGreaterThanOrEqual(1);
    expect(res.finished.hits.start).toBe(2);
    expect(res.finished.hits.finish).toBe(1);
    expect(res.finished.hits.removeLoaner).toBeGreaterThanOrEqual(2);
    expect(res.manualLoaner.loanerBefore).toBe(true);
    expect(res.manualLoaner.loanerAfter).toBe(true);
    expect(res.manualLoaner.hits.removeLoaner).toBeGreaterThanOrEqual(3);
    expect(errors).toEqual([]);
  });
});
