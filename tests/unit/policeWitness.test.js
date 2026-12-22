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
    expect(police.spawnTimer).toBe(0.25); // 4.15: close witness (0 m) → ≤ 0.25 s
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
    expect(a.police.spawnTimer).toBe(0.25); // backup still sped up (close witness 0 m)
  });
});

describe('PoliceSystem.witnessReport (4.15) — witness tiers, scatter & heat nudge', () => {
  it('far-only witnesses: 0.35 s spawn cap, 「有人报警！」 toast, 2.4 s flee, no heat nudge, no police needed', () => {
    const near = { wx: 24, wz: 4 }; // 12 m from (12,4) → far
    const preFlee = { wx: 23, wz: 4, fleeT: 5 }; // 11 m far; existing longer fleeT kept
    const hidden = { wx: 13, wz: 4, hidden: true }; // 1 m but hidden → skipped
    const inside = { wx: 13, wz: 4, inside: true }; // 1 m but inside → skipped
    const outsider = { wx: 40, wz: 4 }; // 28 m → untouched
    const { police, toasts } = makePolice({
      police: { cars: [] },
      game: {
        wantedStars: 2,
        heat: 2.5,
        pedestrians: { list: [near, preFlee, hidden, inside, outsider] },
        _addHeat: () => { throw new Error('far-only witness must not add heat'); },
      },
    });
    expect(report(police, 12, 4)).toBe(true);
    expect(police.spawnTimer).toBe(0.35);
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({ title: '有人报警！', icon: 'info', variant: 'wanted', duration: 2000 });
    expect(near.fleeT).toBe(2.4);
    expect(preFlee.fleeT).toBe(5);
    expect(hidden.fleeT).toBeUndefined();
    expect(inside.fleeT).toBeUndefined();
    expect(outsider.fleeT).toBeUndefined();
  });

  it('close witnesses: 0.25 s spawn cap, 「目击者报警！」 toast, 3.2 s / 2.4 s flee and +0.15 heat (recursion guarded)', () => {
    const closePed = { wx: 14, wz: 6 }; // √8 ≈ 2.83 m → close
    const edgeClose = { wx: 19, wz: 4 }; // exactly 7 m → close
    const farPed = { wx: 24, wz: 4 }; // 12 m → far
    const hidden = { wx: 12, wz: 4, hidden: true };
    const outsider = { wx: 30, wz: 4 }; // 18 m
    const { police, game, toasts } = makePolice({
      game: {
        wantedStars: 2,
        heat: 2.5,
        player: { x: 50, z: 50 },
        pedestrians: { list: [closePed, edgeClose, farPed, hidden, outsider] },
      },
    });
    const heatCalls = [];
    const nested = [];
    let flagDuring = null;
    game._addHeat = (amount, label) => {
      heatCalls.push([amount, label]);
      flagDuring = police._inWitnessReport;
      game.heat = Math.min(5, game.heat + amount);
      game.wantedStars = Math.min(5, Math.max(game.wantedStars, Math.floor(game.heat + 1e-4)));
      // mimic WantedSystem.addHeat calling back into witnessReport
      nested.push(report(police, game.player.x, game.player.z));
    };
    expect(report(police, 12, 4)).toBe(true);
    expect(police.spawnTimer).toBe(0.25);
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({
      title: '目击者报警！',
      sub: '路人看到了你的行为，警察正赶往现场——躲进建筑或离开视线',
      icon: 'info', variant: 'wanted', duration: 2000,
    });
    expect(closePed.fleeT).toBe(3.2);
    expect(edgeClose.fleeT).toBe(3.2);
    expect(farPed.fleeT).toBe(2.4);
    expect(hidden.fleeT).toBeUndefined();
    expect(outsider.fleeT).toBeUndefined();
    expect(heatCalls).toEqual([[0.15, '']]); // silent nudge: empty label avoids a second heat toast
    expect(game.heat).toBeCloseTo(2.65, 6);
    expect(game.wantedStars).toBe(2);
    expect(flagDuring).toBe(true);
    expect(nested).toEqual([false]); // re-entrant call blocked
    expect(police._inWitnessReport).toBe(false);
    expect(police.lastSeen).toEqual({ x: 12, z: 4 }); // nested report did not overwrite
    expect(toasts).toHaveLength(1);
  });

  it('caps the close-witness heat nudge below the next star threshold (never escalates, never past 5★)', () => {
    // 2★ at 2.95 heat → only +0.04, heat stops at 2.99, still 2★
    const h2 = makePolice({ game: { wantedStars: 2, heat: 2.95, pedestrians: { list: [{ wx: 12, wz: 4 }] } } });
    const calls2 = [];
    h2.game._addHeat = (amount, label) => {
      calls2.push([amount, label]);
      h2.game.heat = Math.min(5, h2.game.heat + amount);
      h2.game.wantedStars = Math.min(5, Math.max(h2.game.wantedStars, Math.floor(h2.game.heat + 1e-4)));
    };
    expect(report(h2.police, 12, 4)).toBe(true);
    expect(calls2).toHaveLength(1);
    expect(calls2[0][0]).toBeCloseTo(0.04, 5);
    expect(calls2[0][1]).toBe('');
    expect(h2.game.heat).toBeCloseTo(2.99, 6);
    expect(h2.game.wantedStars).toBe(2);
    expect(Math.floor(h2.game.heat + 1e-4)).toBe(2);

    // already at the cap → no heat call at all
    const stuck = makePolice({ game: { wantedStars: 2, heat: 2.99, pedestrians: { list: [{ wx: 12, wz: 4 }] } } });
    let stuckCalls = 0;
    stuck.game._addHeat = () => { stuckCalls++; };
    expect(report(stuck.police, 12, 4)).toBe(true);
    expect(stuckCalls).toBe(0);

    // 4★ near 5★: nudge stays at 4★ (never crosses into 5★ by itself)
    const h4 = makePolice({ game: { wantedStars: 4, heat: 4.95, pedestrians: { list: [{ wx: 12, wz: 4 }] } } });
    const calls4 = [];
    h4.game._addHeat = (amount, label) => {
      calls4.push([amount, label]);
      h4.game.heat = Math.min(5, h4.game.heat + amount);
      h4.game.wantedStars = Math.min(5, Math.max(h4.game.wantedStars, Math.floor(h4.game.heat + 1e-4)));
    };
    expect(report(h4.police, 12, 4)).toBe(true);
    expect(calls4).toHaveLength(1);
    expect(calls4[0][0]).toBeCloseTo(0.04, 5);
    expect(h4.game.heat).toBeCloseTo(4.99, 6);
    expect(h4.game.wantedStars).toBe(4);

    // 5★ → no heat nudge at all
    const maxed = makePolice({ game: { wantedStars: 5, heat: 4.9, pedestrians: { list: [{ wx: 12, wz: 4 }] } } });
    let maxedCalls = 0;
    maxed.game._addHeat = () => { maxedCalls++; };
    expect(report(maxed.police, 12, 4)).toBe(true);
    expect(maxedCalls).toBe(0);
    expect(maxed.game.heat).toBe(4.9);
  });

  it('witnessReport returns false immediately while a report is already in flight', () => {
    const { police, game, toasts } = makePolice();
    police._inWitnessReport = true;
    expect(report(police, 12, 4)).toBe(false);
    expect(police.lastSeen).toEqual({ x: 0, z: 0 });
    expect(police.spawnTimer).toBe(5);
    expect(toasts).toEqual([]);
    expect(game.wantedSearch).toMatchObject({ x: 0, z: 0 });
    expect(police._inWitnessReport).toBe(true); // outer call's flag is not clobbered
    police._inWitnessReport = false;
    expect(report(police, 12, 4)).toBe(true);
  });

  it('keeps the 2.5 s toast throttle across tiers while refreshing report state', () => {
    const far = { wx: 24, wz: 4 }; // 12 m → far
    const close = { wx: 12, wz: 4 }; // 0 m → close
    const { police, game, toasts } = makePolice({ game: { pedestrians: { list: [far] } } });
    expect(report(police, 12, 4)).toBe(true);
    expect(toasts).toHaveLength(1);
    expect(toasts[0].title).toBe('有人报警！');
    expect(police.spawnTimer).toBe(0.35);
    // 1 s later a close witness reports: throttled toast, but state upgrades to close
    game.elapsed = 11;
    game.pedestrians = { list: [close] };
    expect(report(police, 12, 4)).toBe(true);
    expect(toasts).toHaveLength(1);
    expect(police.spawnTimer).toBe(0.25);
    expect(close.fleeT).toBe(3.2);
    expect(police._witnessToastT).toBe(10);
    // 2.6 s after the first toast → toast allowed again with the close title
    game.elapsed = 12.6;
    expect(report(police, 12, 4)).toBe(true);
    expect(toasts).toHaveLength(2);
    expect(toasts[1].title).toBe('目击者报警！');
    expect(police._witnessToastT).toBe(12.6);
  });
});
