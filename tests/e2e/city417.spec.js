import { test, expect } from '@playwright/test';
import { bootGame } from './helpers.js';

test.describe('Pelican City Ride 4.17 — camera comfort settings, weekly history details, achievement medals & pickup system', () => {
  test('camera comfort: settings UI, live apply, persistence across reload, shake tiers & steady view', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);

    // default camera response (standard / steady off): car speed + boost breathes FOV and steers with roll
    const baseline = await page.evaluate(() => {
      const g = window.__pelicanGame;
      const cc = g.cameraCtrl;
      const state = {
        mode: 'car', aspect: 16 / 9, x: 0, z: 0, yaw: 0, speed: 14, boost: 1, steer: 1,
        jumpY: 0, groundY: 0, inside: null, camBounds: null,
      };
      cc.mode = 'chase'; cc.overhead = false; cc.fspeed = 14; cc.boostVis = 1; cc.steerVis = 1;
      cc.applyComfort({ cameraShake: 'standard', steadyCamera: false });
      cc._computeDesired(state);
      const norm = { fov: cc._targetFov, roll: cc._rollTarget, x: cc._dPos ? cc._dPos.x : null };
      cc.applyComfort({ cameraShake: 'standard', steadyCamera: true });
      cc._computeDesired(state);
      const steady = { fov: cc._targetFov, roll: cc._rollTarget };
      cc.applyComfort({ cameraShake: 'standard', steadyCamera: false });
      return { norm, steady };
    });
    expect(baseline.norm.fov).toBeGreaterThan(60);
    expect(baseline.norm.roll).toBeLessThan(-0.01);
    expect(baseline.steady.fov).toBe(56);
    expect(baseline.steady.roll).toBe(0);

    // open settings from the main menu
    await page.click('#menu-settings');
    await page.waitForTimeout(260);
    const initial = await page.evaluate(() => ({
      open: document.getElementById('settings-modal')?.classList.contains('visible'),
      activeShake: document.querySelector('#set-camera-shake button.active')?.dataset.shake,
      steadyChecked: document.getElementById('set-steady')?.getAttribute('aria-checked'),
      labels: [...document.querySelectorAll('#set-camera-shake button')].map((b) => b.textContent.trim()),
    }));
    expect(initial).toEqual({ open: true, activeShake: 'standard', steadyChecked: 'false', labels: ['标准', '轻柔', '关闭'] });

    await page.click('#set-camera-shake [data-shake="gentle"]');
    await page.click('#set-steady');
    await page.waitForTimeout(120);
    const changed = await page.evaluate(() => {
      const g = window.__pelicanGame;
      const stored = JSON.parse(localStorage.getItem('pelican_roundabout_settings_v1') || '{}');
      return {
        settings: { cameraShake: g.settings.cameraShake, steadyCamera: g.settings.steadyCamera },
        stored: { cameraShake: stored.cameraShake, steadyCamera: stored.steadyCamera },
        shakeScale: g.cameraCtrl.shakeScale,
        steady: g.cameraCtrl.steady,
        activeShake: document.querySelector('#set-camera-shake button.active')?.dataset.shake,
        steadyChecked: document.getElementById('set-steady')?.getAttribute('aria-checked'),
      };
    });
    expect(changed.settings).toEqual({ cameraShake: 'gentle', steadyCamera: true });
    expect(changed.stored).toEqual({ cameraShake: 'gentle', steadyCamera: true });
    expect(changed.shakeScale).toBeCloseTo(0.35, 5);
    expect(changed.steady).toBe(true);
    expect(changed.activeShake).toBe('gentle');
    expect(changed.steadyChecked).toBe('true');

    // gentle scales addShake by 0.35
    const gentleShake = await page.evaluate(() => {
      const cc = window.__pelicanGame.cameraCtrl;
      cc.shake = 0; cc.addShake(0.4);
      const gentle = cc.shake;
      cc.shake = 0;
      window.__pelicanGame._onSettingsChange({ ...window.__pelicanGame.settings, cameraShake: 'off' }, 'cameraShake');
      cc.addShake(1);
      const off = cc.shake;
      return { gentle, off, scale: cc.shakeScale };
    });
    expect(gentleShake.gentle).toBeCloseTo(0.14, 5);
    expect(gentleShake.off).toBe(0);
    expect(gentleShake.scale).toBe(0);

    // reload: settings + camera controller state are restored before the first frame
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__pelicanGame && document.getElementById('boot-screen')?.classList.contains('done'), null, { timeout: 60000 });
    await page.waitForTimeout(250);
    const restored = await page.evaluate(() => {
      const g = window.__pelicanGame;
      return {
        settings: { cameraShake: g.settings.cameraShake, steadyCamera: g.settings.steadyCamera },
        shakeScale: g.cameraCtrl.shakeScale,
        steady: g.cameraCtrl.steady,
      };
    });
    expect(restored.settings).toEqual({ cameraShake: 'off', steadyCamera: true });
    expect(restored.shakeScale).toBe(0);
    expect(restored.steady).toBe(true);

    // reopen settings after reload: UI reflects persisted values
    await page.click('#menu-settings');
    await page.waitForTimeout(240);
    const reopened = await page.evaluate(() => ({
      activeShake: document.querySelector('#set-camera-shake button.active')?.dataset.shake,
      steadyChecked: document.getElementById('set-steady')?.getAttribute('aria-checked'),
    }));
    expect(reopened).toEqual({ activeShake: 'off', steadyChecked: 'true' });
    await page.click('#set-steady');
    await page.waitForTimeout(80);
    const afterToggle = await page.evaluate(() => ({
      steadyCamera: window.__pelicanGame.settings.steadyCamera,
      steady: window.__pelicanGame.cameraCtrl.steady,
    }));
    expect(afterToggle).toEqual({ steadyCamera: false, steady: false });

    expect(errors).toEqual([]);
  });

  test('weekly history rows expand into date/reward details and the achievements tab shows points + medal rank', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(320); g.hud.clearTransient();
      g.economy.data.weeklyHistory = [
        { week: '2026-W50', siteId: 'court', best: 18, claimed: false },
        { week: '2026-W52', siteId: 'beach', best: 26, claimed: true },
        { week: '2026-W51', siteId: 'quay', best: 31, claimed: false },
      ];
      g.economy.save();
      g.menus.openProfile('chapters'); await sleep(220);
      const rows = [...document.querySelectorAll('.pf-weekly-history .pf-weekly-hist-row')];
      const first = rows[0];
      const out = { count: rows.length };
      out.order = rows.map((r) => ({ week: r.dataset.week, site: r.dataset.site, best: r.dataset.best, claimed: r.dataset.claimed, state: r.querySelector('.pf-weekly-hist-state')?.textContent }));
      out.initial = {
        expanded: first.getAttribute('aria-expanded'),
        open: first.classList.contains('open'),
        detailHidden: first.querySelector('.pf-weekly-hist-detail')?.hidden,
        rowText: first.textContent.replace(/\s+/g, ' ').trim(),
      };
      first.click(); await sleep(80);
      const detail = first.querySelector('.pf-weekly-hist-detail');
      out.opened = {
        expanded: first.getAttribute('aria-expanded'),
        open: first.classList.contains('open'),
        detailHidden: detail?.hidden,
        detailText: detail?.textContent.replace(/\s+/g, ' ').trim() || '',
        detailVisible: Boolean(detail && !detail.hidden && detail.getBoundingClientRect().height > 10),
      };
      // second row toggles via keyboard Enter
      rows[1].focus();
      rows[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      await sleep(80);
      out.keyboard = { open: rows[1].classList.contains('open'), expanded: rows[1].getAttribute('aria-expanded') };
      // click again closes the first row
      first.click(); await sleep(60);
      out.closed = { open: first.classList.contains('open'), detailHidden: detail?.hidden };
      out.chapters = document.querySelectorAll('.pf-chapter').length;
      out.tabLabel = document.querySelector('.pf-tab[data-pf-tab="chapters"] small')?.textContent;

      // achievements tab: points + medal rank strip (default 0 unlocked)
      g.menus.openProfile('achievements'); await sleep(220);
      const strip = document.querySelector('.pf-medal-strip');
      out.ach0 = {
        unlocked: g.achievements.unlockedCount(),
        points: strip?.dataset.medalPoints,
        rank: strip?.dataset.medalRank,
        text: strip?.textContent.replace(/\s+/g, ' ').trim() || '',
        tiers: [...(strip?.querySelectorAll('.pf-medal-tier') || [])].map((el) => el.textContent.trim()),
        tabs: [...document.querySelectorAll('.pf-tab[data-pf-tab]')].map((el) => el.dataset.pfTab),
        catChips: document.querySelectorAll('.pf-ach-cat .pf-ach-cat-tab').length,
      };

      // unlock 12 achievements in the save → bronze (120 points, next silver at 30)
      const unlockedIds = [];
      for (const defs of g.achievements._byEvent.values()) {
        for (const def of defs) {
          if (unlockedIds.length < 12) unlockedIds.push(def.id);
        }
      }
      for (const id of unlockedIds) g.economy.data.achievements[id] = { progress: 999, unlocked: true };
      g.menus.openProfile('achievements'); await sleep(220);
      const strip12 = document.querySelector('.pf-medal-strip');
      out.ach12 = {
        unlocked: g.achievements.unlockedCount(),
        points: strip12?.dataset.medalPoints,
        rank: strip12?.dataset.medalRank,
        text: strip12?.textContent.replace(/\s+/g, ' ').trim() || '',
        barPct: strip12?.querySelector('.pf-medal-bar i')?.style.getPropertyValue('--pct'),
        reached: strip12?.querySelectorAll('.pf-medal-tier.reached').length,
      };
      g.menus.close();
      return out;
    });

    expect(res.count).toBe(3);
    expect(res.order).toEqual([
      { week: '2026-W52', site: 'beach', best: '26', claimed: '1', state: '已完成' },
      { week: '2026-W51', site: 'quay', best: '31', claimed: '0', state: '未完成' },
      { week: '2026-W50', site: 'court', best: '18', claimed: '0', state: '未完成' },
    ]);
    expect(res.initial).toMatchObject({ expanded: 'false', open: false, detailHidden: true });
    expect(res.initial.rowText).toContain('最佳 26 分');
    expect(res.opened).toMatchObject({ expanded: 'true', open: true, detailHidden: false, detailVisible: true });
    expect(res.opened.detailText).toContain('2026-12-21 ~ 2026-12-27');
    expect(res.opened.detailText).toContain('海滩特技挑战');
    expect(res.opened.detailText).toContain('金牌线');
    expect(res.opened.detailText).toContain('+¥200 · +150 EXP');
    expect(res.opened.detailText).toContain('奖励已领取');
    expect(res.keyboard).toEqual({ open: true, expanded: 'true' });
    expect(res.closed).toEqual({ open: false, detailHidden: true });
    expect(res.chapters).toBe(7);
    expect(res.tabLabel).toMatch(/^\d+\/6$/);

    expect(res.ach0.unlocked).toBe(0);
    expect(res.ach0).toMatchObject({ points: '0', rank: 'rookie' });
    expect(res.ach0.text).toContain('成就点数 0');
    expect(res.ach0.text).toContain('新手');
    expect(res.ach0.text).toContain('再解锁 10 项升到铜牌');
    expect(res.ach0.tiers).toEqual(['新手', '铜牌', '银牌', '金牌', '白金', '传奇']);
    expect(res.ach0.catChips).toBeGreaterThanOrEqual(11);
    expect(res.ach0.tabs).toEqual(['growth', 'chapters', 'collection', 'achievements', 'races', 'jobs', 'save']);

    expect(res.ach12.unlocked).toBe(12);
    expect(res.ach12).toMatchObject({ points: '120', rank: 'bronze', barPct: '10%', reached: 2 });
    expect(res.ach12.text).toContain('成就点数 120');
    expect(res.ach12.text).toContain('铜牌');
    expect(res.ach12.text).toContain('再解锁 18 项升到银牌');

    expect(errors).toEqual([]);
  });

  test('CollectiblesSystem pickup pipeline updates fish stats and the HUD fish chip', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await bootGame(page);
    const res = await page.evaluate(async () => {
      const g = window.__pelicanGame; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      g.startRun(); await sleep(600); g.hud.clearTransient(); await sleep(120);
      let fish = null;
      for (let i = 0; i < 60 && !fish; i++) { await sleep(100); fish = g.spawn.fish.find((f) => f.alive !== false && !f.collected && f.active !== false && f.type === 'small'); }
      const before = g.economy.data.stats.fish || 0;
      if (fish) { g.player.x = fish.x; g.player.z = fish.z; for (let i = 0; i < 25 && (g.economy.data.stats.fish || 0) === before; i++) await sleep(60); }
      await sleep(220);
      const st = g.economy.data.stats;
      const total = (st.fish || 0) + (st.goldenFish || 0) + (st.specialFish || 0);
      return {
        found: Boolean(fish),
        before, after: st.fish || 0,
        hasSystem: typeof g.collectiblesSystem?.updatePickups === 'function' && typeof g.collectiblesSystem?.collectPowerUp === 'function',
        hud: document.getElementById('hud-fish')?.textContent,
        chipTip: document.getElementById('fish-chip')?.dataset.tip || '',
        total,
      };
    });
    expect(res.found).toBe(true);
    expect(res.after).toBe(res.before + 1);
    expect(res.hasSystem).toBe(true);
    expect(res.hud).toBe(String(res.total));
    expect(res.chipTip).toContain(`已收集鱼类 ${res.total} 条`);
    expect(errors).toEqual([]);
  });
});
