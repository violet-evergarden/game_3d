import { describe, it, expect } from 'vitest';
import { buildHudState } from '../../src/game/HudState.js';
import { BOOST_COOLDOWN, BOOST_DURATION, SHIELD_MAX, SHIELD_DURATION } from '../../src/game/constants.js';

function makeGame(over = {}) {
  const p = {
    mode: 'foot', speed: 3.2, hp: 80, maxHp: 100, shieldHp: 0, shieldT: 0,
    boostT: 0, boostCooldown: 0, boosting: false, magnetT: 0,
    inside: null, currentBike: null,
    ...(over.player || {}),
  };
  const base = {
    elapsed: 42.5,
    player: p,
    difficulty: { phase: { name: '城市漫游', hint: '探索整座城市' }, progress: 0.25 },
    progression: { level: 4, xp: 30, mods: () => ({ boostCdMul: 1, boostDurMul: 1 }) },
    maxHp: () => over.maxHp ?? 100,
    _bikeStats: () => ({ max: 12 }),
    economy: { coins: 777 },
    wantedStars: 0,
    sky: { hourLabel: '09:30', clock01: 0.4, phaseLabel: '上午', weatherDef: { label: '晴天', icon: '☀' } },
    events: { hudInfo: () => ({ id: 'e1', title: '节日' }) },
    cityLife: { phase: 'day', info: { label: '白天', buses: 2 }, shopsOpen: 5 },
    missions: { hudInfo: () => ({ id: 'm1' }) },
    races: { hudInfo: () => null },
    jobs: { hudInfo: () => null },
    stuntChallenge: { hudInfo: () => null },
    ringToss: { hudInfo: () => null },
    _interactTarget: null,
    _interiorPrompt: null,
    _cityPrompt: null,
    _servicePrompt: null,
    vehicle: null,
  };
  return { ...base, ...over, player: p };
}

describe('HudState builder (4.9)', () => {
  it('builds the full on-foot snapshot', () => {
    const s = buildHudState(makeGame());
    expect(s).toMatchObject({
      time: 42.5, speed: 3.2, phaseName: '城市漫游', phaseHint: '探索整座城市', phaseProgress: 0.25,
      hp: 80, maxHp: 100, armor: 0, shieldActive: false,
      boostReady: true, boostCdFrac: 1, boostCdRemaining: 0, boostActive: false, powerups: [],
      mode: 'foot', canSteal: false, stealKind: 'bike', interactLabel: null, interactIcon: null,
      event: { id: 'e1', title: '节日' },
      cityPhase: { phase: 'day', label: '白天', buses: 2, open: 5 },
      service: null, serviceKind: null, fuel: null, speedKmh: 3.2 * 3.6, maxSpeedKmh: 0,
      carName: null, bikeName: null, level: 4, race: null, job: null, challenge: null, ringToss: null,
      vehicleHp: null, drift: 0, coins: 777, inside: null, mission: { id: 'm1' },
      clock: '09:30', clock01: 0.4, phaseLabel: '上午',
      weather: { label: '晴天', icon: '☀' }, weatherLabel: '晴天', weatherIcon: '☀', wanted: 0,
    });
    expect(s.xpText).toBeTruthy();
    expect(s.xpFrac).toBeGreaterThanOrEqual(0);
    expect(s.xpFrac).toBeLessThanOrEqual(1);
    expect(Number.isInteger(s.level)).toBe(true);
  });

  it('power-ups, shield armor, boost cooldown and hp scaling', () => {
    const g = makeGame({
      maxHp: 140,
      player: {
        hp: 90, maxHp: 140, shieldHp: 20, shieldT: 6, boostT: 2.5, boostCooldown: 3,
        magnetT: 5, boosting: true, boostCdMul: 1,
      },
      progression: { level: 4, xp: 30, mods: () => ({ boostCdMul: 2, boostDurMul: 1.5 }) },
    });
    const s = buildHudState(g);
    expect(s.maxHp).toBe(140);
    expect(s.armor).toBeCloseTo(20 / SHIELD_MAX, 6);
    expect(s.shieldActive).toBe(true);
    expect(s.boostActive).toBe(true);
    expect(s.boostReady).toBe(false);
    expect(s.boostCdRemaining).toBe(3);
    expect(s.boostCdFrac).toBeCloseTo(1 - 3 / (BOOST_COOLDOWN * 2), 6);
    expect(s.powerups).toEqual([
      { type: 'boost', remaining: 2.5, duration: BOOST_DURATION * 1.5 },
      { type: 'shield', remaining: 6, duration: SHIELD_DURATION },
      { type: 'magnet', remaining: 5, duration: 8 },
    ]);
    // boost ready when both timers are 0 (even with cooldown > 0 until boost ends)
    const s2 = buildHudState(makeGame({ player: { boostT: 0, boostCooldown: 0 } }));
    expect(s2.boostReady).toBe(true);
    expect(s2.boostCdFrac).toBe(1);
  });

  it('car mode exposes vehicle speed, fuel, hp, drift and labels', () => {
    const car = { type: 'sport', speed: -12, fuel: 30, maxFuel: 50, hp: 70, maxHp: 100, driftTime: 0.4 };
    const g = makeGame({
      player: { mode: 'car', speed: 2, hp: 100, maxHp: 100 },
      vehicle: car,
      maxHp: 100,
    });
    const s = buildHudState(g);
    expect(s.mode).toBe('car');
    expect(s.speed).toBe(12);
    expect(s.speedKmh).toBe(12 * 3.6);
    expect(s.fuel).toBeCloseTo(0.6, 6);
    expect(s.vehicleHp).toBeCloseTo(0.7, 6);
    expect(s.drift).toBeCloseTo(0.8, 6);
    expect(s.carName).toBeTruthy();
    expect(s.maxSpeedKmh).toBeGreaterThan(0);
    expect(s.bikeName).toBeNull();
  });

  it('bike mode exposes bike name and top speed', () => {
    const g = makeGame({ player: { mode: 'bike', speed: 8, currentBike: { type: 'road' } } });
    const s = buildHudState(g);
    expect(s.mode).toBe('bike');
    expect(s.speedKmh).toBeCloseTo(8 * 3.6, 6);
    expect(s.maxSpeedKmh).toBeCloseTo(12 * 3.6, 6);
    expect(s.bikeName).toBeTruthy();
    expect(s.carName).toBeNull();
  });

  it('steal / prompt / tracker fields', () => {
    const s1 = buildHudState(makeGame({ _interactTarget: { kind: 'bike' }, _cityPrompt: { label: '特技挑战', icon: 'sparkles' } }));
    expect(s1.canSteal).toBe(true);
    expect(s1.stealKind).toBe('bike');
    expect(s1.interactLabel).toBe('特技挑战');
    expect(s1.interactIcon).toBe('sparkles');
    const s2 = buildHudState(makeGame({ _interiorPrompt: { closed: true } }));
    expect(s2.canSteal).toBe(true);
    expect(s2.stealKind).toBe('door');
    expect(s2.interactLabel).toBe('已打烊');
    expect(s2.interactIcon).toBe('door');
    const s3 = buildHudState(makeGame({ _interiorPrompt: { closed: false }, _interactTarget: { kind: 'parked' }, _servicePrompt: { label: '加油', kind: 'fuel' } }));
    expect(s3.stealKind).toBe('door');
    expect(s3.interactLabel).toBeNull();
    expect(s3.service).toBe('加油');
    expect(s3.serviceKind).toBe('fuel');
    const s4 = buildHudState(makeGame({
      stuntChallenge: { hudInfo: () => ({ id: 'stuntChallenge:quay', name: '码头特技挑战' }) },
      ringToss: { hudInfo: () => ({ id: 'ringToss', pos01: 0.5 }) },
      player: { inside: 'shop24' },
      wantedStars: 3,
    }));
    expect(s4.challenge).toEqual({ id: 'stuntChallenge:quay', name: '码头特技挑战' });
    expect(s4.ringToss).toEqual({ id: 'ringToss', pos01: 0.5 });
    expect(s4.inside).toBe('shop24');
    expect(s4.wanted).toBe(3);
  });

  it('tolerates missing subsystems / malformed game objects', () => {
    const s = buildHudState({ player: { mode: 'foot', hp: 50 }, elapsed: 1 });
    expect(s.mode).toBe('foot');
    expect(s.hp).toBe(50);
    expect(s.maxHp).toBe(100);
    expect(s.event).toBeNull();
    expect(s.cityPhase).toBeNull();
    expect(s.mission).toBeNull();
    expect(s.race).toBeNull();
    expect(s.challenge).toBeNull();
    expect(s.ringToss).toBeNull();
    expect(s.coins).toBe(0);
    expect(s.level).toBe(1);
    expect(s.wanted).toBe(0);
    const empty = buildHudState(null);
    expect(empty.mode).toBe('foot');
    expect(empty.powerups).toEqual([]);
  });

  it('exploration (49 crossroads + 4 ring gates) and fish collection counters', () => {
    // defaults when no visits / stats exist
    const s0 = buildHudState(makeGame());
    expect(s0.explore).toEqual({
      visited: 0, total: 53, pct: 0, ringVisited: 0, ringTotal: 4, complete: false,
    });
    expect(s0.fish).toEqual({ small: 0, golden: 0, special: 0, total: 0 });

    // visited Set (intersections 0..48, ring gates 49..52)
    const s1 = buildHudState(makeGame({
      player: { visited: new Set([0, 1, 2, 49, 51]) },
      economy: { coins: 10, data: { stats: { fish: 5, goldenFish: 2, specialFish: 1 } } },
    }));
    expect(s1.explore).toMatchObject({ visited: 5, total: 53, ringVisited: 2, ringTotal: 4, complete: false });
    expect(s1.explore.pct).toBeCloseTo(5 / 53, 6);
    expect(s1.fish).toEqual({ small: 5, golden: 2, special: 1, total: 8 });

    // all spots visited → complete
    const all = new Set(Array.from({ length: 53 }, (_, i) => i));
    const s2 = buildHudState(makeGame({ player: { visited: all } }));
    expect(s2.explore).toMatchObject({ visited: 53, pct: 1, ringVisited: 4, complete: true });

    // fallback to saved stats.visits when player.visited is absent
    const s3 = buildHudState(makeGame({
      economy: { coins: 0, data: { stats: { visits: { 3: true, 4: true, 52: true, 99: true, 2: false } } } },
    }));
    expect(s3.explore).toMatchObject({ visited: 3, ringVisited: 1, complete: false });
  });
});
