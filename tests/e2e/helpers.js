/** Shared helpers for the browser end-to-end suites. */
export async function bootGame(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text().slice(0, 200)); });
  await page.goto('/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pelicanGame && document.getElementById('boot-screen')?.classList.contains('done'), null, { timeout: 30000 });
  await page.waitForTimeout(350);
  // keep random city events from interfering with deterministic tests
  await page.evaluate(() => {
    const g = window.__pelicanGame;
    g.events.trySpawnAuto = () => false;
    for (const ev of [...(g.events.events || [])]) g.events.finish(ev, 'expired');
    g._applyQuality('low');
  });
  return errors;
}

export const sleep = (page, ms) => page.waitForTimeout(ms);
