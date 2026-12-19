import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

test.describe('mobile touch & layout', () => {
  test('touch controls drive the pelican and the profile panel fits on a phone', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text().slice(0, 200)); });
    await page.goto('/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__pelicanGame && document.getElementById('boot-screen')?.classList.contains('done'), null, { timeout: 30000 });
    await page.waitForTimeout(300);
    const boot = await page.evaluate(async () => {
      const g = window.__pelicanGame;
      g.events.trySpawnAuto = () => false;
      g.startRun();
      await new Promise((r) => setTimeout(r, 250));
      return { touch: g.isTouch, quality: g.currentQuality, qualityAuto: g._resolveQuality('auto') };
    });
    expect(boot.touch).toBe(true);
    expect(['low', 'medium']).toContain(boot.qualityAuto);
    // hold the accel touch button → pelican walks forward
    const start = await page.evaluate(() => ({ x: window.__pelicanGame.player.x, z: window.__pelicanGame.player.z }));
    await page.locator('#btn-accel').dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true });
    await page.waitForTimeout(700);
    await page.locator('#btn-accel').dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true });
    await page.waitForTimeout(120);
    const moved = await page.evaluate(() => { const p = window.__pelicanGame.player; return Math.hypot(p.x, p.z); });
    const dist = await page.evaluate(([x, z]) => Math.hypot(window.__pelicanGame.player.x - x, window.__pelicanGame.player.z - z), [start.x, start.z]);
    expect(moved).toBeGreaterThan(0);
    expect(dist).toBeGreaterThan(0.6);
    // profile panel opens from the HUD button and fits horizontally
    await page.locator('#btn-profile').click();
    await page.waitForTimeout(300);
    const layout = await page.evaluate(() => {
      const card = document.querySelector('#v2-overlay .v2-card').getBoundingClientRect();
      const tabs = [...document.querySelectorAll('.pf-tab[data-pf-tab]')].map((b) => b.getBoundingClientRect().width);
      return { open: document.getElementById('v2-overlay').classList.contains('open'), left: card.left, right: card.right, vw: window.innerWidth, overflow: document.documentElement.scrollWidth - window.innerWidth, tabs: tabs.length, minTab: Math.min(...tabs) };
    });
    expect(layout.open).toBe(true);
    expect(layout.left).toBeGreaterThanOrEqual(0);
    expect(layout.right).toBeLessThanOrEqual(layout.vw + 1);
    expect(layout.overflow).toBeLessThanOrEqual(0);
    expect(layout.tabs).toBe(6);
    expect(layout.minTab).toBeGreaterThan(30);
    await page.screenshot({ path: 'test-results/mobile-profile.png' }).catch(() => {});
    expect(errors).toEqual([]);
  });
});
