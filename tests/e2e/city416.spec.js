import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.16 — boot warm-up, hitch-free dynamic resolution & anti-motion-sickness foot camera', () => {
  test('boot warm-up pre-uploads the scene; dynamic resolution only resizes the composer targets (canvas untouched, sub-millisecond) and walking no longer uploads new geometry / programs', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      const sm = g.sm; const r = sm.renderer;
      const out = {};
      out.warm = {
        warmed: sm.warmed === true,
        geoms: r.info.memory.geometries, tex: r.info.memory.textures, programs: r.info.programs.length,
      };

      // composer-backed tier (high): dynamic scale must only touch the post render targets
      g._applyQuality('high'); g.startRun(); await sleep(420);
      g._updateAdaptiveQuality = () => {};
      await sleep(180);
      const canvas = r.domElement;
      const before = { w: canvas.width, h: canvas.height, pr: sm.pixelRatio, rpr: sm.renderPixelRatio, postPr: sm.post._pr };
      const t0 = performance.now();
      sm.setDynamicScale(0.8);
      out.downMs = +(performance.now() - t0).toFixed(2);
      const down = { w: canvas.width, h: canvas.height, pr: sm.pixelRatio, rpr: sm.renderPixelRatio, postPr: sm.post._pr, scale: sm._dynamicScale };
      await sleep(140);
      const t1 = performance.now();
      sm.setDynamicScale(1);
      out.upMs = +(performance.now() - t1).toFixed(2);
      const up = { w: canvas.width, h: canvas.height, pr: sm.pixelRatio, rpr: sm.renderPixelRatio, postPr: sm.post._pr, scale: sm._dynamicScale };

      // direct-render tier (low, no composer): dynamic scale is ignored and never resizes the canvas
      g._applyQuality('low'); await sleep(220);
      const lowBefore = { w: canvas.width, h: canvas.height, pr: sm.pixelRatio, rpr: sm.renderPixelRatio, composer: Boolean(sm.post.composer) };
      const t2 = performance.now();
      sm.setDynamicScale(0.8);
      out.lowMs = +(performance.now() - t2).toFixed(2);
      const lowAfter = { w: canvas.width, h: canvas.height, pr: sm.pixelRatio, rpr: sm.renderPixelRatio, scale: sm._dynamicScale };
      sm.setDynamicScale(1);
      g._applyQuality('high'); await sleep(200);
      sm.setDynamicScale(1);
      g._updateAdaptiveQuality = () => {};
      await sleep(120);

      // walking + turning after the warm-up: geometry / texture / program counts stay flat
      g.player.mode = 'foot'; g.player.inside = null; g.player.ride = null; g.player.sitting = false;
      g.player.x = 0; g.player.z = 18; g.player.yaw = 0; g.player.speed = 0; g.player.groundY = 0;
      g.cameraCtrl.resetChase(g._viewState(0, 0), true);
      await sleep(200);
      const m0 = { geoms: r.info.memory.geometries, tex: r.info.memory.textures, programs: r.info.programs.length };
      g.keys.accel = true; await sleep(1100);
      g.keys.steerRight = true; await sleep(1500);
      g.keys.accel = false; g.keys.steerRight = false; await sleep(180);
      const m1 = { geoms: r.info.memory.geometries, tex: r.info.memory.textures, programs: r.info.programs.length };
      out.mem = { m0, m1, dGeoms: m1.geoms - m0.geoms, dTex: m1.tex - m0.tex, dProgs: m1.programs - m0.programs };
      return { out, before, down, up, lowBefore, lowAfter };
    });

    expect(res.out.warm.warmed).toBe(true);
    expect(res.out.warm.geoms).toBeGreaterThanOrEqual(700);
    expect(res.out.warm.tex).toBeGreaterThanOrEqual(80);
    expect(res.out.warm.programs).toBeGreaterThanOrEqual(100);

    expect(res.before.pr).toBe(res.before.rpr);
    expect(res.out.downMs).toBeLessThan(80);
    expect(res.down).toEqual({
      w: res.before.w, h: res.before.h, pr: res.before.pr, rpr: 0.8, postPr: 0.8, scale: 0.8,
    });
    expect(res.down.rpr).not.toBe(res.down.pr);
    expect(res.out.upMs).toBeLessThan(80);
    expect(res.up).toEqual({
      w: res.before.w, h: res.before.h, pr: res.before.pr, rpr: res.before.pr, postPr: res.before.pr, scale: 1,
    });

    expect(res.lowBefore.composer).toBe(false);
    expect(res.lowBefore.rpr).toBe(res.lowBefore.pr);
    expect(res.out.lowMs).toBeLessThan(80);
    expect(res.lowAfter).toMatchObject({ w: res.lowBefore.w, h: res.lowBefore.h, pr: res.lowBefore.pr, rpr: res.lowBefore.pr });

    expect(res.out.mem.dGeoms).toBeLessThanOrEqual(6);
    expect(res.out.mem.dTex).toBeLessThanOrEqual(3);
    expect(res.out.mem.dProgs).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('foot camera: constant FOV (no walk-speed zoom), zero roll, minimal steering shift and tighter yaw follow while walking & turning', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.events.trySpawnAuto = () => false;
      for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
      g._applyQuality('high'); g.startRun(); await sleep(420);
      g._updateAdaptiveQuality = () => {};
      g._resetWanted?.(); g.police.reset?.();
      g.player.mode = 'foot'; g.player.inside = null; g.player.ride = null; g.player.sitting = false;
      g.player.x = 0; g.player.z = 18; g.player.yaw = 0; g.player.speed = 0; g.player.groundY = 0;
      g.cameraCtrl.resetChase(g._viewState(0, 0), true);
      await sleep(280);
      const cam = g.sm.camera;
      const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
      async function phase(dur) {
        const s = [];
        await new Promise((done) => {
          const t0 = performance.now(); let last = t0;
          const tick = (now) => {
            s.push({ dt: now - last, fov: cam.fov, roll: g.cameraCtrl.curRoll, px: g.player.x, pz: g.player.z,
              pyaw: g.player.yaw, fyaw: g.cameraCtrl.fyaw, spd: g.player.speed,
              cx: cam.position.x, cy: cam.position.y, cz: cam.position.z });
            last = now;
            if (now - t0 < dur) requestAnimationFrame(tick); else done();
          };
          requestAnimationFrame(tick);
        });
        let stepMax = 0, lagMax = 0, lagSum = 0, fovMin = 99, fovMax = -99, rollMax = 0, cyMin = 99, cyMax = -99;
        for (let i = 0; i < s.length; i++) {
          const r = s[i];
          fovMin = Math.min(fovMin, r.fov); fovMax = Math.max(fovMax, r.fov);
          rollMax = Math.max(rollMax, Math.abs(r.roll));
          cyMin = Math.min(cyMin, r.cy); cyMax = Math.max(cyMax, r.cy);
          const lag = Math.abs(wrap(r.pyaw - r.fyaw)) * 180 / Math.PI;
          lagSum += lag; lagMax = Math.max(lagMax, lag);
          if (i > 0) stepMax = Math.max(stepMax, Math.hypot(r.cx - s[i - 1].cx, r.cy - s[i - 1].cy, r.cz - s[i - 1].cz));
        }
        return {
          frames: s.length, fovMin: +fovMin.toFixed(3), fovMax: +fovMax.toFixed(3), rollMax: +rollMax.toFixed(5),
          lagAvg: +(lagSum / Math.max(1, s.length)).toFixed(2), lagMax: +lagMax.toFixed(2),
          stepMax: +stepMax.toFixed(3), cyMin: +cyMin.toFixed(3), cyMax: +cyMax.toFixed(3),
          dist: +Math.hypot(s[s.length - 1].px - s[0].px, s[s.length - 1].pz - s[0].pz).toFixed(2),
          endSpeed: +s[s.length - 1].spd.toFixed(2),
          yawDeltaDeg: +(wrap(s[s.length - 1].pyaw - s[0].pyaw) * 180 / Math.PI).toFixed(1),
        };
      }
      const out = {};
      g.keys.accel = true;
      out.straight = await phase(950);
      g.keys.steerRight = true;
      out.turn = await phase(1100);
      g.keys.accel = false; g.keys.steerRight = false;
      out.stop = await phase(520);
      // standing turn rate: hold steer only for 520 ms → softer top rate (2.15 rad/s on the spot)
      g.player.speed = 0; g.player.yaw = 0; g.player.steerVis = 0; g.player.steerInput = 0;
      await sleep(140);
      g.keys.steerRight = true;
      out.spot = await phase(520);
      g.keys.steerRight = false;
      return out;
    });

    // straight walk: FOV fixed at 50°, no camera roll, tiny height drift, snappy acceleration
    expect(res.straight.fovMin).toBeGreaterThanOrEqual(49.95);
    expect(res.straight.fovMax).toBeLessThanOrEqual(50.05);
    expect(res.straight.rollMax).toBeLessThan(0.0005);
    expect(res.straight.cyMax - res.straight.cyMin).toBeLessThan(0.12);
    expect(res.straight.stepMax).toBeLessThan(0.7);
    expect(res.straight.dist).toBeGreaterThan(3.2);
    expect(res.straight.endSpeed).toBeGreaterThan(4.6);

    // walking turn: still 50° FOV, zero roll, small yaw lag (tight follow), soft turn rate
    expect(res.turn.fovMin).toBeGreaterThanOrEqual(49.9);
    expect(res.turn.fovMax).toBeLessThanOrEqual(50.1);
    expect(res.turn.rollMax).toBeLessThan(0.0005);
    expect(res.turn.lagAvg).toBeLessThan(12);
    expect(res.turn.lagMax).toBeLessThan(15);
    expect(Math.abs(res.turn.yawDeltaDeg)).toBeGreaterThan(80);

    // stopping: no FOV breathing / no roll / height stays flat
    expect(res.stop.fovMin).toBeGreaterThanOrEqual(49.9);
    expect(res.stop.fovMax).toBeLessThanOrEqual(50.1);
    expect(res.stop.rollMax).toBeLessThan(0.0005);
    expect(res.stop.cyMax - res.stop.cyMin).toBeLessThan(0.08);

    // turning on the spot: 2.15 rad/s × ~0.52 s (minus input ramp) lands around 45–70°
    expect(Math.abs(res.spot.yawDeltaDeg)).toBeGreaterThan(35);
    expect(Math.abs(res.spot.yawDeltaDeg)).toBeLessThan(80);
    expect(res.spot.rollMax).toBeLessThan(0.0005);
    expect(errors).toEqual([]);
  });
});
