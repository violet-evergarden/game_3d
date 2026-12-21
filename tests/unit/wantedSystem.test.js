import { describe, it, expect } from 'vitest';
import { WantedSystem } from '../../src/game/WantedSystem.js';
import { createWantedSearchState } from '../../src/game/WantedSearch.js';

function makeGame(overrides = {}) {
  const events = [];
  const toasts = [];
  const hudSetWanted = [];
  const calls = { sfxWanted: 0, sfxClick: 0, siren: null, shake: [] };
  const game = {
    player: { mode: 'foot', x: 0, z: 0, inside: null },
    vehicle: null,
    police: { spotted: false, nearestPlayer: Infinity, nearest: Infinity, lastSeen: { x: 0, z: 0 }, _wasWanted: false, cars: [] },
    wantedSearch: createWantedSearchState(),
    hud: {
      setWanted: (stars, pulse) => hudSetWanted.push([stars, Boolean(pulse)]),
      toast: (t) => toasts.push(t),
    },
    audio: {
      sfxWanted: () => { calls.sfxWanted++; },
      sfxClick: () => { calls.sfxClick++; },
      setSiren: (on, amt) => { calls.siren = [on, amt]; },
    },
    achievements: { notify: (ev, v) => events.push([ev, v]) },
    economy: { data: { stats: {} }, bump: (k, n) => events.push([`bump:${k}`, n]) },
    cameraCtrl: { addShake: (v) => calls.shake.push(v) },
    elapsed: 0,
    heat: 0,
    wantedStars: 0,
    lastCrimeT: -99,
    _lastHeatToastT: -9,
    _wantedEngaged: false,
    _policePressureT: -99,
    _hiddenT: 0,
    _disguiseT: 0,
    _wantedVehicleKey: null,
    _wantedMaxStars: 0,
    _searchOutsideTold: false,
    dying: false,
    ...overrides,
  };
  return { game, events, toasts, hudSetWanted, calls, ws: new WantedSystem(game) };
}

const titles = (toasts) => toasts.map((t) => t.title);
const seq = (events, name) => events.filter(([ev]) => ev === name).map(([, v]) => v);

describe('WantedSystem (4.11) — extracted heat / wanted / escape state machine', () => {
  it('addHeat raises heat, escalates stars, seeds lastSeen from the crime scene and resets disguise', () => {
    const { game, events, toasts, hudSetWanted, calls, ws } = makeGame();
    game.elapsed = 10;
    game.player.x = 5;
    game.player.z = 7;
    game.police.lastSeen = { x: 0, z: 0 };
    game._wantedEngaged = true;
    game._policePressureT = 3;
    ws.addHeat(1, 'test crime');
    expect(game.heat).toBe(1);
    expect(game.wantedStars).toBe(1);
    expect(game.lastCrimeT).toBe(10);
    expect(game._wantedVehicleKey).toBe('foot');
    expect(game._disguiseT).toBe(0);
    expect(game._hiddenT).toBe(0);
    expect(game.police.lastSeen).toEqual({ x: 5, z: 7 });
    expect(game.police._wasWanted).toBe(false);
    expect(game.police.spotted).toBe(false);
    expect(hudSetWanted).toEqual([[1, true]]);
    expect(titles(toasts)).toEqual(['通缉等级 ★1']);
    expect(toasts[0].sub).toBe('test crime');
    expect(calls.sfxWanted).toBe(1);
    expect(seq(events, 'wanted')).toEqual([1]);
    expect(calls.shake).toEqual([]);
    // same episode: further heat skips the 1-star reset and keeps lastSeen
    game.player.x = 20;
    game.player.z = -8;
    game.police.lastSeen.x = 20;
    game.police.lastSeen.z = -8;
    game.police.spotted = true;
    ws.addHeat(2.2, '追捕');
    expect(game.heat).toBeCloseTo(3.2, 6);
    expect(game.wantedStars).toBe(3);
    expect(game.police.lastSeen).toEqual({ x: 20, z: -8 });
    expect(game.police.spotted).toBe(true);
    expect(titles(toasts)[1]).toBe('通缉等级 ★3');
    expect(calls.shake).toEqual([0.12]);
    // low-heat repeat toast is throttled to 1.6 s
    const n = toasts.length;
    game._lastHeatToastT = -9;
    ws.addHeat(0.2, '撞击');
    expect(toasts.length).toBe(n + 1);
    expect(titles(toasts).at(-1)).toBe('撞击');
    ws.addHeat(0.1, 'again');
    expect(toasts.length).toBe(n + 1);
    game.elapsed = 12;
    ws.addHeat(0.1, 'later');
    expect(toasts.length).toBe(n + 2);
    // heat clamps at 5 stars; vehicle key uses parkedId:type:variant
    ws.addHeat(10, 'big');
    expect(game.heat).toBe(5);
    expect(game.wantedStars).toBe(5);
    const second = makeGame({ vehicle: { parkedId: 3, type: 'sport', variant: 1 } });
    second.ws.addHeat(0.5, '抢车');
    expect(second.game._wantedVehicleKey).toBe('3:sport:1');
  });

  it('addHeat ignores a dying player', () => {
    const { game, toasts, hudSetWanted, ws } = makeGame({ dying: true });
    ws.addHeat(2, 'dead');
    expect(game.heat).toBe(0);
    expect(game.wantedStars).toBe(0);
    expect(toasts).toEqual([]);
    expect(hudSetWanted).toEqual([]);
  });

  it('reset clears heat, stars, search circle, timers, police flags and UI', () => {
    const { game, hudSetWanted, calls, ws } = makeGame();
    game.heat = 4;
    game.wantedStars = 4;
    game.lastCrimeT = 50;
    game._lastHeatToastT = 49;
    game._wantedEngaged = true;
    game._policePressureT = 48;
    game._hiddenT = 3;
    game._disguiseT = 9;
    game._wantedVehicleKey = 'foot';
    game.police.spotted = true;
    game.police._wasWanted = true;
    game._wantedMaxStars = 5;
    game._searchOutsideTold = true;
    game.wantedSearch.active = true;
    game.wantedSearch.x = 12;
    game.wantedSearch.radius = 34;
    ws.reset();
    expect(game.heat).toBe(0);
    expect(game.wantedStars).toBe(0);
    expect(game.lastCrimeT).toBe(-99);
    expect(game._lastHeatToastT).toBe(-9);
    expect(game._wantedEngaged).toBe(false);
    expect(game._policePressureT).toBe(-99);
    expect(game._hiddenT).toBe(0);
    expect(game._disguiseT).toBe(0);
    expect(game._wantedVehicleKey).toBe(null);
    expect(game.police.spotted).toBe(false);
    expect(game.police._wasWanted).toBe(false);
    expect(game._wantedMaxStars).toBe(0);
    expect(game._searchOutsideTold).toBe(false);
    expect(game.wantedSearch.active).toBe(false);
    expect(game.wantedSearch.radius).toBe(0);
    expect(hudSetWanted).toEqual([[0, false]]);
    expect(calls.siren).toEqual([false, 0]);
  });

  it('update is a no-op (aside from resetting search state) when there is no heat / wanted level', () => {
    const { game, toasts, ws } = makeGame();
    game.wantedSearch.active = true;
    game.wantedSearch.radius = 30;
    game._wantedMaxStars = 4;
    game._searchOutsideTold = true;
    ws.update(0.5);
    expect(game.wantedSearch.active).toBe(false);
    expect(game._wantedMaxStars).toBe(0);
    expect(game._searchOutsideTold).toBe(false);
    expect(toasts).toEqual([]);
  });

  it('hiding indoors cools heat fast only after 4 s out of sight and 3 s after the last crime', () => {
    const { game, events, toasts, calls, ws } = makeGame();
    game.player.inside = 'shop24';
    game.wantedStars = 1;
    game.heat = 1.5;
    game.lastCrimeT = 9;
    game.elapsed = 10;
    ws.update(2); // hiddenT 2, elapsed-lastCrimeT = 1 → no decay
    expect(game._hiddenT).toBe(2);
    expect(game.heat).toBe(1.5);
    expect(game._wantedEngaged).toBe(true);
    game.elapsed = 13;
    ws.update(1); // hiddenT 3 (not > 4) → still no decay
    expect(game.heat).toBe(1.5);
    game.elapsed = 14;
    ws.update(1); // hiddenT 4 (not > 4) → still no decay
    expect(game.heat).toBe(1.5);
    game.elapsed = 14.5;
    ws.update(0.5); // hiddenT 4.5 > 4, elapsed 14.5 - 9 = 5.5 > 3 → decay 0.2 × 0.5 = 0.1
    expect(game.heat).toBeCloseTo(1.4, 6);
    expect(game.wantedStars).toBe(1);
    // drain the rest
    game.heat = 0.05;
    game.elapsed = 15;
    ws.update(0.5); // 0.05 - 0.1 → 0
    expect(game.heat).toBe(0);
    expect(game.wantedStars).toBe(0);
    expect(titles(toasts)).toContain('通缉解除！');
    expect(seq(events, 'escaped')).toEqual([1]);
    expect(seq(events, 'bump:escapes')).toEqual([1]);
    expect(calls.sfxClick).toBe(1);
    expect(game.wantedSearch.active).toBe(false);
    // a very fresh crime still blocks the cooling even when hidden
    const recent = makeGame();
    recent.game.player.inside = 'shop24';
    recent.game.wantedStars = 1;
    recent.game.heat = 1;
    recent.game.lastCrimeT = 10.5;
    recent.game.elapsed = 13.5; // elapsed - lastCrimeT = 3 exactly → not > 3
    recent.game._hiddenT = 4.2;
    recent.ws.update(0.1);
    expect(recent.game.heat).toBe(1);
    recent.game.elapsed = 13.6; // 3.1 > 3 and hiddenT 4.3 > 4 → decays
    recent.ws.update(0.1);
    expect(recent.game.heat).toBeCloseTo(0.98, 6);
  });

  it('spotting refreshes the search circle, freezes it when unseen and toasts once when leaving it', () => {
    const { game, toasts, ws } = makeGame();
    game.wantedStars = 2;
    game.heat = 2.5;
    game.lastCrimeT = 0;
    game.elapsed = 10;
    game._wantedEngaged = true;
    game._policePressureT = 5;
    game.police.spotted = true;
    game.police.nearestPlayer = 12;
    game.player.x = 5;
    game.player.z = 5;
    ws.update(0.5);
    expect(game.wantedSearch.active).toBe(true);
    expect(game.wantedSearch.spotted).toBe(true);
    expect(game.wantedSearch.x).toBe(5);
    expect(game.wantedSearch.z).toBe(5);
    expect(game.wantedSearch.radius).toBe(28);
    expect(game._policePressureT).toBe(10); // closer than 18 m updates pressure timer to elapsed
    expect(game._wantedEngaged).toBe(true);
    // lose sight: circle stays frozen at the last seen spot
    game.police.spotted = false;
    game.police.nearestPlayer = 40;
    game.elapsed = 11;
    ws.update(0.5);
    expect(game.wantedSearch.x).toBe(5);
    expect(game.wantedSearch.z).toBe(5);
    expect(game.wantedSearch.spotted).toBe(false);
    expect(game.wantedSearch.outside).toBe(false);
    expect(game._policePressureT).toBe(10);
    expect(titles(toasts)).toEqual([]);
    // step outside the frozen circle → one-off toast, told flag stays true
    game.player.x = 60;
    game.player.z = 5;
    game.elapsed = 12;
    ws.update(0.5);
    expect(game.wantedSearch.x).toBe(5);
    expect(game.wantedSearch.z).toBe(5);
    expect(game.wantedSearch.outside).toBe(true);
    expect(game._searchOutsideTold).toBe(true);
    expect(titles(toasts)).toEqual(['已离开搜捕圈']);
    ws.update(0.5);
    expect(titles(toasts)).toEqual(['已离开搜捕圈']);
    // re-spotted resets the told flag so a future exit can toast again
    game.police.spotted = true;
    game.police.nearestPlayer = 10;
    game.player.x = 0;
    game.player.z = 0;
    game.elapsed = 13;
    ws.update(0.5);
    expect(game._searchOutsideTold).toBe(false);
    expect(game.wantedSearch.x).toBe(0);
    expect(game.wantedSearch.z).toBe(0);
    expect(titles(toasts).length).toBe(1);
  });

  it('escapes outside the circle after 7 calm seconds (walk 0.13/s, car 0.09/s) and awards five-star escape', () => {
    const setup = (overrides = {}) => {
      const ctx = makeGame(overrides);
      ctx.game.wantedStars = 1;
      ctx.game.heat = 0.9;
      ctx.game.lastCrimeT = 0;
      ctx.game.elapsed = 10;
      ctx.game._wantedEngaged = true;
      ctx.game._policePressureT = 0;
      ctx.game.police.spotted = false;
      ctx.game.police.nearestPlayer = 50;
      ctx.game.player.x = 100; // far outside the frozen circle
      ctx.game.player.z = 100;
      Object.assign(ctx.game.wantedSearch, { active: true, x: 0, z: 0, radius: 22, sightRange: 28.5, spotted: false, outside: true, searchT: 0 });
      return ctx;
    };
    const walk = setup();
    walk.ws.update(2); // 0.9 - 0.13×2 = 0.64 → stars 0
    expect(walk.game.heat).toBeCloseTo(0.64, 6);
    expect(walk.game.wantedStars).toBe(0);
    expect(seq(walk.events, 'escaped')).toEqual([1]);
    expect(seq(walk.events, 'bump:escapes')).toEqual([1]);
    expect(titles(walk.toasts)).toContain('通缉解除！');
    expect(walk.game.wantedSearch.active).toBe(false);

    const car = setup({ player: { mode: 'car', x: 100, z: 100, inside: null } });
    car.ws.update(2); // 0.9 - 0.09×2 = 0.72 → stars 0
    expect(car.game.heat).toBeCloseTo(0.72, 6);
    expect(car.game.wantedStars).toBe(0);

    // not calm enough → no decay
    const early = setup();
    early.game.elapsed = 5;
    early.ws.update(0.5);
    expect(early.game.heat).toBe(0.9);
    // cruiser too close (<= 16) → no decay even after calm
    const close = setup();
    close.game.police.nearestPlayer = 12;
    close.ws.update(0.5);
    expect(close.game.heat).toBe(0.9);
    // five-star escape remembers the episode's max stars
    const five = setup();
    five.game.wantedStars = 5;
    five.game.heat = 0.05;
    five.game.police.nearestPlayer = 60;
    five.ws.update(0.5); // decay 0.065 → heat 0, stars 0
    expect(five.game.wantedStars).toBe(0);
    expect(seq(five.events, 'escaped')).toEqual([1]);
    expect(seq(five.events, 'escaped5')).toEqual([1]);
  });

  it('disguise waives the circle check, requires 4 calm seconds and 12 m from cruisers, and ticks _disguiseT down', () => {
    const make = () => {
      const ctx = makeGame();
      ctx.game.wantedStars = 1;
      ctx.game.heat = 0.9;
      ctx.game.lastCrimeT = 0;
      ctx.game._policePressureT = 0;
      ctx.game._wantedEngaged = true;
      ctx.game.elapsed = 5;
      ctx.game._disguiseT = 2;
      ctx.game.police.spotted = false;
      ctx.game.police.nearestPlayer = 20;
      ctx.game.player.x = 0; // inside the search circle → replaces outside requirement
      ctx.game.player.z = 0;
      return ctx;
    };
    const a = make();
    a.ws.update(0.5); // calm 5 > 4, nearest 20 > 12 (and >= 18 so pressure stays calm) → decay 0.065; disguiseT 2 → 1.5
    expect(a.game._disguiseT).toBeCloseTo(1.5, 6);
    expect(a.game.heat).toBeCloseTo(0.835, 6);
    // too close during disguise → no decay
    const b = make();
    b.game.police.nearestPlayer = 10;
    b.ws.update(0.5);
    expect(b.game.heat).toBe(0.9);
    // between 12 m and 18 m the pressure timer keeps resetting → still no decay
    const c2 = make();
    c2.game.police.nearestPlayer = 14;
    c2.ws.update(0.5);
    expect(c2.game.heat).toBe(0.9);
    expect(c2.game._policePressureT).toBe(5);
    // not calm enough during disguise (calm 3 < 4) → no decay
    const c = make();
    c.game.elapsed = 3;
    c.ws.update(0.5);
    expect(c.game.heat).toBe(0.9);
    // disguise timer clamps at 0
    const d = make();
    d.game._disguiseT = 0.2;
    d.ws.update(0.5);
    expect(d.game._disguiseT).toBe(0);
  });
});
