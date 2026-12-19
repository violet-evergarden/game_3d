#!/usr/bin/env node
/**
 * Pelican City Ride — performance stress harness (real browser run).
 *
 * Drives the production build in headless Chromium and measures actual frame
 * times, draw calls, JS per-system cost and memory under stress:
 *   • 100 vehicles      • 200 NPCs        • 500 dynamic objects
 *   • 5-star police chase • max particles  • 6 / 12 dynamic lights
 *   • combined worst case
 *
 * Usage: pnpm build && (pnpm preview --port 4173 &) && node tests/tools/stress.mjs [--json]
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const URL = process.env.STRESS_URL || 'http://localhost:4173/';
const cached = [
  path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium-1217/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
  path.join(os.homedir(), '.cache/ms-playwright/chromium-1217/chrome-linux/chrome'),
].find((p) => fs.existsSync(p));
const browser = await chromium.launch({
  headless: true,
  ...(cached ? { executablePath: cached } : {}),
  args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-frame-rate-limit', '--mute-audio'],
});

const results = {};
const consoleErrors = [];

async function openPage(initScript) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => consoleErrors.push('PAGEERR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push('CONSOLE ' + m.text().slice(0, 160)); });
  if (initScript) await page.addInitScript(initScript);
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pelicanGame && document.getElementById('boot-screen')?.classList.contains('done'), null, { timeout: 30000 });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const g = window.__pelicanGame;
    g.events.trySpawnAuto = () => false;
    for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
    // JS profiler: wrap update methods so we can attribute frame cost per system
    window.__prof = {};
    window.__profReset = () => { window.__prof = {}; };
    window.__wrap = (obj, name, label) => {
      if (!obj || typeof obj[name] !== 'function' || obj[name].__wrapped) return;
      const orig = obj[name].bind(obj);
      const fn = (...a) => {
        const t = performance.now();
        const r = orig(...a);
        const d = performance.now() - t;
        const p = window.__prof[label] || (window.__prof[label] = { sum: 0, n: 0, max: 0 });
        p.sum += d; p.n++; if (d > p.max) p.max = d;
        return r;
      };
      fn.__wrapped = true;
      obj[name] = fn;
    };
    const W = window.__wrap;
    W(g.pedestrians, 'update', 'pedestrians');
    W(g.traffic, 'update', 'traffic');
    W(g.spawn, 'update', 'spawn/vehicles');
    W(g.events, 'update', 'events');
    W(g.police, 'update', 'police');
    W(g.policeDispatch, 'update', 'policeDispatch');
    W(g.races, 'update', 'races');
    W(g.collectibles, 'update', 'collectibles');
    W(g.achievements, 'update', 'achievements');
    W(g.interactions, 'update', 'interactions');
    W(g.effects, 'update', 'effects');
    W(g.npcSchedule, 'update', 'npcSchedule');
    W(g.cityLife, 'update', 'cityLife');
    W(g.pelican, 'update', 'pelican');
    W(g.cameraCtrl, 'update', 'camera');
    W(g.hud, 'update', 'hud');
    W(g.missions, 'update', 'missions');
    W(g.sm, 'render', 'render(cpu submit)');
    W(g, '_updatePlaying', '_updatePlaying(total)');
    window.__measure = async (ms = 2200) => {
      window.__profReset();
      const frames = []; let last = performance.now(); let maxCalls = 0, maxTris = 0, maxParts = 0;
      await new Promise((res) => {
        const t0 = performance.now();
        const tick = (now) => {
          frames.push(now - last); last = now;
          maxCalls = Math.max(maxCalls, g.sm.frameInfo.calls);
          maxTris = Math.max(maxTris, g.sm.frameInfo.triangles);
          maxParts = Math.max(maxParts, g.effects.aliveCount);
          if (now - t0 < ms) requestAnimationFrame(tick); else res();
        };
        requestAnimationFrame(tick);
      });
      const sorted = frames.slice(1).sort((a, b) => a - b);
      const avg = sorted.reduce((a, b) => a + b, 0) / Math.max(1, sorted.length);
      const n = Math.max(1, sorted.length);
      const prof = {};
      for (const [k, v] of Object.entries(window.__prof)) prof[k] = { avgMs: +(v.sum / n).toFixed(2), maxMs: +v.max.toFixed(2) };
      return {
        fps: +(1000 / avg).toFixed(1), avgFrameMs: +avg.toFixed(1), p95ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1),
        calls: maxCalls, tris: maxTris, particles: maxParts,
        heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(0) : null,
        geoms: g.sm.renderer.info.memory.geometries, programs: g.sm.renderer.info.programs.length,
        cars: g.spawn.cars.length, peds: g.pedestrians.list.length, policeCars: g.police.cars.filter((c) => c.active).length,
        prof,
      };
    };
  });
  return { ctx, page };
}

/* ------------------------------ scenario 1: baseline + 100 vehicles ------------------------------ */
{
  const { ctx, page } = await openPage();
  const base = await page.evaluate(async () => {
    const g = window.__pelicanGame;
    g._applyQuality('high'); g.startRun();
    await new Promise((r) => setTimeout(r, 900));
    g.sky.setTimeOfDay(10.5); g.sky.setWeather('sunny', true);
    await new Promise((r) => setTimeout(r, 500));
    return window.__measure(2400);
  });
  results.baseline = base;

  results.spawn100 = await page.evaluate(async () => {
    const g = window.__pelicanGame;
    const graph = g.traffic.graph;
    const edges = graph.edges.filter((e) => !e.rev && e.length > 14);
    const t0 = performance.now();
    let n = 0;
    for (let i = 0; i < 100; i++) {
      const e = edges[i % edges.length];
      const types = ['sedan', 'taxi', 'suv', 'sport', 'delivery', 'moto'];
      g.traffic.addScriptedCar(types[i % types.length], i % 4, e, Math.max(2, e.length * (0.3 + 0.4 * ((i * 7) % 5) / 5)), { speed: 4.2 + (i % 3) * 0.5 });
      n++;
    }
    const spawnMs = performance.now() - t0;
    await new Promise((r) => setTimeout(r, 600));
    const m = await window.__measure(2600);
    return { spawned: n, spawnMs: +spawnMs.toFixed(1), ...m };
  });
  results.vehicles100 = results.spawn100;
  await ctx.close();
}

/* ------------------------------ scenario 2: 200 NPCs + combined worst case ------------------------------ */
{
  const { ctx, page } = await openPage(() => { window.__PELICAN_EXTRA_NPCS__ = 42; });
  results.npcs200 = await page.evaluate(async () => {
    const g = window.__pelicanGame;
    g._applyQuality('high'); g.startRun();
    await new Promise((r) => setTimeout(r, 900));
    g.sky.setTimeOfDay(10.5); g.sky.setWeather('sunny', true);
    g.player.x = 17; g.player.z = 26.5; // central park: busy crowd
    await new Promise((r) => setTimeout(r, 500));
    const m = await window.__measure(2400);
    return { totalDefined: g.pedestrians.list.length, ...m };
  });
  // combined worst case on the 200-NPC page
  results.combinedWorst = await page.evaluate(async () => {
    const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // 100 vehicles
    const graph = g.traffic.graph;
    const edges = graph.edges.filter((e) => !e.rev && e.length > 14);
    for (let i = 0; i < 100; i++) {
      const e = edges[i % edges.length];
      g.traffic.addScriptedCar(['sedan', 'taxi', 'suv', 'sport', 'delivery'][i % 5], i % 4, e, Math.max(2, e.length * 0.5), { speed: 4.2 });
    }
    // 5-star chase (500 dynamic objects are measured separately in scenario 3)
    g.heat = 5; g.wantedStars = 5; g.lastCrimeT = g.elapsed; g._wantedEngaged = false;
    g.hud.setWanted(5, true);
    await sleep(4500);
    // sustained max particles + 6 dynamic lights at night
    g.sky.setTimeOfDay(22.2); g.sky.setWeather('storm', true); g.sky.wetness = 1;
    const lights = [];
    for (let i = 0; i < 6; i++) {
      const L = new g.lighting.ambient.constructor(0xffc070, 26, 22, 2);
      L.position.set(g.player.x + Math.cos(i * 1.05) * 9, 3.2, g.player.z + Math.sin(i * 1.05) * 9);
      g.sm.scene.add(L); lights.push(L);
    }
    const burstTimer = setInterval(() => {
      const p = { x: g.player.x + (Math.random() - 0.5) * 14, y: 1.2, z: g.player.z + (Math.random() - 0.5) *14 };
      g.effects.celebrate?.(p);
    }, 90);
    await sleep(700);
    const m = await window.__measure(2800);
    clearInterval(burstTimer);
    for (const L of lights) g.sm.scene.remove(L);
    g._resetWanted();
    return { policeCars: m.policeCars, particles: m.particles, lights: 6, ...m };
  });
  await ctx.close();
}

/* ------------------------------ scenario 3: 500 dynamic objects (mesh vs instanced) ------------------------------ */
{
  const { ctx, page } = await openPage();
  results.dynamic500 = await page.evaluate(async () => {
    const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const Mesh = g.stealMarker.constructor;
    const Group = g.interactions.group.constructor;
    g._applyQuality('high'); g.startRun(); await sleep(800);
    g.sky.setTimeOfDay(10.5); g.sky.setWeather('sunny', true);
    await sleep(400);
    const bMesh0 = await window.__measure(1600);
    // 500 individual spinning meshes (naive dynamic content → 500 draw calls)
    const root = new Group();
    g.sm.scene.add(root);
    const mat = g.stealMarker.material.clone();
    const items = [];
    const smallGeo = g.collectibles.souvenirs[0].ring.geometry;
    for (let i = 0; i < 500; i++) {
      const m = new Mesh(smallGeo, mat);
      const a = (i / 500) * Math.PI * 2 * 9;
      const r = 6 + (i % 25) * 0.8;
      m.position.set(g.player.x + Math.cos(a) * r, 0.8 + (i % 7) * 0.35, g.player.z + Math.sin(a) * r);
      m.scale.setScalar(0.12);
      root.add(m);
      items.push(m);
    }
    let t = 0;
    window.__spin = () => { t += 0.05; for (let i = 0; i < items.length; i++) { items[i].rotation.y = t + i; items[i].rotation.x = t * 0.7; } };
    const spinTimer = setInterval(() => window.__spin(), 16);
    await sleep(500);
    const mesh500 = await window.__measure(2200);
    clearInterval(spinTimer);
    g.sm.scene.remove(root);
    // same 500 objects as ONE InstancedMesh
    const Inst = g.spawn.shadowMesh.constructor;
    const inst = new Inst(smallGeo, mat, 500);
    inst.frustumCulled = false;
    const dummy = g.spawn._dummy;
    for (let i = 0; i < 500; i++) {
      const a = (i / 500) * Math.PI * 2 * 9;
      const r = 6 + (i % 25) * 0.8;
      dummy.position.set(g.player.x + Math.cos(a) * r, 0.8 + (i % 7) * 0.35, g.player.z + Math.sin(a) * r);
      dummy.rotation.set(0, i, 0); dummy.scale.setScalar(0.12); dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    g.sm.scene.add(inst);
    let t2 = 0;
    const spin2 = setInterval(() => {
      t2 += 0.05;
      for (let i = 0; i < 500; i++) {
        const a = (i / 500) * Math.PI * 2 * 9;
        const r = 6 + (i % 25) * 0.8;
        dummy.position.set(g.player.x + Math.cos(a) * r, 0.8 + (i % 7) * 0.35, g.player.z + Math.sin(a) * r);
        dummy.rotation.set(t2 * 0.7, t2 + i, 0); dummy.scale.setScalar(0.12); dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    }, 16);
    await sleep(500);
    const inst500 = await window.__measure(2200);
    clearInterval(spin2);
    g.sm.scene.remove(inst);
    return { before: bMesh0, mesh500, inst500 };
  });
  await ctx.close();
}

/* ------------------------------ scenario 4: police chase, particles, dynamic lights ------------------------------ */
{
  const { ctx, page } = await openPage();
  results.policeChase = await page.evaluate(async () => {
    const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    g._applyQuality('high'); g.startRun(); await sleep(800);
    g.sky.setTimeOfDay(22.0); g.sky.setWeather('sunny', true);
    g.player.x = 0; g.player.z = 0;
    g.heat = 5; g.wantedStars = 5; g.lastCrimeT = g.elapsed; g._wantedEngaged = true; g._policePressureT = g.elapsed;
    g.hud.setWanted(5, true);
    for (let i = 0; i < 60; i++) { await sleep(100); if (g.police.cars.filter((c) => c.active).length >= 5) break; }
    const m = await window.__measure(2400);
    return { activePolice: g.police.cars.filter((c) => c.active).length, ...m };
  });
  results.policeChaseAfter = await page.evaluate(async () => {
    const g = window.__pelicanGame;
    g._resetWanted(); g.police.reset?.();
    await new Promise((r) => setTimeout(r, 400));
    return window.__measure(1600);
  });

  results.particlesMax = await page.evaluate(async () => {
    const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    g._applyQuality('high'); await sleep(300);
    const timer = setInterval(() => {
      const p = { x: g.player.x + (Math.random() - 0.5) * 10, y: 1.2, z: g.player.z + (Math.random() - 0.5) * 10 };
      g.effects.explosion(p);
      g.effects.celebrate?.(p);
    }, 70);
    await sleep(700);
    const m = await window.__measure(2400);
    clearInterval(timer);
    return { limit: g.effects.limit, ...m };
  });

  results.lights = await page.evaluate(async () => {
    const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    g._applyQuality('high');
    g.sky.setTimeOfDay(22.2); g.sky.setWeather('sunny', true); await sleep(500);
    const out = {};
    out.before = await window.__measure(1600);
    const makeLights = (n) => {
      const arr = [];
      for (let i = 0; i < n; i++) {
        const L = new g.lighting.ambient.constructor(0xffc070, 30, 24, 2);
        L.position.set(g.player.x + Math.cos(i * 1.05) * 9, 3.2, g.player.z + Math.sin(i * 1.05) * 9);
        g.lighting.scene.add(L); arr.push(L);
      }
      return arr;
    };
    const l6 = makeLights(6);
    await sleep(600);
    out.lights6 = await window.__measure(1800);
    const l6b = makeLights(6);
    await sleep(600);
    out.lights12 = await window.__measure(1800);
    for (const L of [...l6, ...l6b]) g.lighting.scene.remove(L);
    await sleep(400);
    out.after = await window.__measure(1200);
    return out;
  });
  await ctx.close();
}

await browser.close();

/* ------------------------------- report ------------------------------- */
const fmt = (m) => `fps=${m.fps} avg=${m.avgFrameMs}ms p95=${m.p95ms}ms calls=${m.calls} tris=${m.tris} particles=${m.particles} heap=${m.heapMB}MB cars=${m.cars} peds=${m.peds}`;
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(results, null, 1));
} else {
  console.log('=== Pelican City Ride stress report (headless Chromium 1440x900, high quality) ===');
  console.log('baseline       ', fmt(results.baseline));
  console.log('vehicles100    ', `spawn=${results.vehicles100.spawnMs}ms`, fmt(results.vehicles100));
  console.log('npcs200        ', `defined=${results.npcs200.totalDefined}`, fmt(results.npcs200));
  console.log('dynamic500 mesh', fmt(results.dynamic500.mesh500));
  console.log('dynamic500 inst', fmt(results.dynamic500.inst500));
  console.log('policeChase    ', `active=${results.policeChase.activePolice}`, fmt(results.policeChase));
  console.log('particlesMax   ', `limit=${results.particlesMax.limit}`, fmt(results.particlesMax));
  console.log('lights before  ', fmt(results.lights.before));
  console.log('lights x6      ', fmt(results.lights.lights6));
  console.log('lights x12     ', fmt(results.lights.lights12));
  console.log('lights after   ', fmt(results.lights.after));
  console.log('combinedWorst  ', `police=${results.combinedWorst.policeCars} particles=${results.combinedWorst.particles} lights=6`, fmt(results.combinedWorst));
  console.log('\n--- JS per-system average ms/frame (baseline) ---');
  console.log(JSON.stringify(results.baseline.prof));
  console.log('--- JS per-system average ms/frame (100 vehicles) ---');
  console.log(JSON.stringify(results.vehicles100.prof));
  console.log('--- JS per-system average ms/frame (200 NPCs) ---');
  console.log(JSON.stringify(results.npcs200.prof));
  console.log('--- JS per-system average ms/frame (combined worst) ---');
  console.log(JSON.stringify(results.combinedWorst.prof));
  console.log('\nERRORS', consoleErrors.length ? consoleErrors.slice(0, 6) : 'none');
}
fs.writeFileSync(path.resolve('tests/tools/stress-results.json'), JSON.stringify(results, null, 1));
