import { describe, it, expect } from 'vitest';
import { PoliceSystem } from '../../src/game/PoliceSystem.js';

/** Minimal police object with the fields witnessReport touches (no THREE scene needed). */
function makePolice(overrides = {}) {
  const toasts = [];
  const carA = { chooser: () => {}, spent: false, searchOffset: { x: 1, z: 2 }, searchT: 5 };
  const carB = { chooser: null, spent: false, searchOffset: { x: 3, z: 4 }, searchT: 2 };
  const carC = { chooser: () => {}, spent: true, searchOffset: { x: 9, z: 9 }, searchT: 1 };
  const game = {
    wantedStars: 2,
    elapsed: 10,
    pedestrians: { list: [{ wx: 12, wz: 4 }, { wx: 100, wz: 100 }] },
    wantedSearch: { active: true, x: 0, z: 0, radius: 28 },
    hud: { toast: (t) => toasts.push(t) },
    ...overrides.game,
  };
  const police = {
    game,
    lastSeen: { x: 0, z: 0 },
    spotted: false,
    searching: false,
    spawnTimer: 5,
    _witnessToastT: -9,
    cars: [carA, carB, carC],
    ...overrides.police,
  };
  return { police, game, toasts, carA, carB, carC };
}

const report = (police, x, z) => PoliceSystem.prototype.witnessReport.call(police, x, z);

describe('PoliceSystem.witnessReport (4.13) — nearby pedestrians alert the police', () => {
  it('refreshes lastSeen + active search circle, resets chaser orbit waypoints, shortens the spawn timer and toasts once', () => {
    const { police, game, toasts, carA, carB, carC } = makePolice();
    expect(report(police, 12, 4)).toBe(true);
    expect(police.lastSeen).toEqual({ x: 12, z: 4 });
    expect(game.wantedSearch).toMatchObject({ x: 12, z: 4, active: true });
    expect(police.searching).toBe(true);
    expect(carA.searchOffset).toBe(null);
    expect(carA.searchT).toBe(0);
    expect(carB.searchOffset).toEqual({ x: 3, z: 4 }); // non-chaser untouched (chooser null)
    expect(carC.searchOffset).toEqual({ x: 9, z: 9 }); // spent chaser untouched
    expect(police.spawnTimer).toBe(0.35);
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toEqual({
      title: '目击者报警！',
      sub: '路人看到了你的行为，警察正赶往现场——躲进建筑或离开视线',
      icon: 'info', variant: 'wanted', duration: 2000,
    });
    expect(police._witnessToastT).toBe(10);
    // same timestamp → throttled toast, but the report still refreshes coordinates
    expect(report(police, 13, 4)).toBe(true);
    expect(toasts).toHaveLength(1);
    expect(police.lastSeen).toEqual({ x: 13, z: 4 });
    // 2.6 s later → toast allowed again
    game.elapsed = 12.6;
    expect(report(police, 11, 4)).toBe(true);
    expect(toasts).toHaveLength(2);
  });

  it('ignores reports when there is no witness, no wanted level or invalid coordinates', () => {
    const { police, game, toasts } = makePolice();
    expect(report(police, 50, 50)).toBe(false); // 43 m from all pedestrians
    expect(police.lastSeen).toEqual({ x: 0, z: 0 });
    expect(police.searching).toBe(false);
    expect(police.spawnTimer).toBe(5);
    expect(toasts).toEqual([]);
    expect(report(police, NaN, 4)).toBe(false);
    expect(report(police, 12, Infinity)).toBe(false);
    game.wantedStars = 0;
    expect(report(police, 12, 4)).toBe(false);
    expect(game.wantedSearch).toMatchObject({ x: 0, z: 0 });
    // malformed pedestrian lists are safe
    game.wantedStars = 2;
    game.pedestrians = null;
    expect(report(police, 12, 4)).toBe(false);
    game.pedestrians = [{ x: 12, z: 4 }]; // x/z shape works too
    expect(report(police, 12, 4)).toBe(true);
    expect(police.lastSeen).toEqual({ x: 12, z: 4 });
  });

  it('keeps the search circle untouched when inactive and leaves spotted chasers\' waypoints alone', () => {
    const a = makePolice({ game: { wantedSearch: { active: false, x: 0, z: 0, radius: 0 } } });
    a.police.spotted = true;
    expect(report(a.police, 12, 4)).toBe(true);
    expect(a.game.wantedSearch).toEqual({ active: false, x: 0, z: 0, radius: 0 });
    expect(a.police.lastSeen).toEqual({ x: 12, z: 4 });
    expect(a.police.searching).toBe(false);
    expect(a.carA.searchOffset).toEqual({ x: 1, z: 2 }); // spotted → orbit state untouched
    expect(a.carA.searchT).toBe(5);
    expect(a.police.spawnTimer).toBe(0.35); // backup still sped up
  });
});
