import { describe, it, expect } from 'vitest';
import {
  defaultProfile, migrateProfile, normalizeProfile, parseImportPayload, buildExportPayload,
  SAVE_VERSION, MAX_LEVEL, EXPORT_SIGNATURE, defaultStats, defaultRecords,
  normalizeStuntChallengeBests, STUNT_CHALLENGE_SITES, normalizeDailyChallenge, normalizeWeeklyChallenge,
} from '../../src/game/saveData.js';
import { normalizeWeeklyHistory } from '../../src/game/WeeklyChallenge.js';

describe('saveData', () => {
  it('default profile is a complete v4 save', () => {
    const p = defaultProfile();
    expect(p.saveVersion).toBe(SAVE_VERSION);
    expect(p.saveVersion).toBe(4);
    expect(p.coins).toBe(500);
    expect(p.progression).toEqual({ level: 1, xp: 0, skillPoints: 0, skills: {} });
    expect(p.bikes).toEqual({ owned: ['standard'], active: 'standard', ridden: { standard: true }, upgrades: {} });
    expect(p.weapons).toEqual({ owned: ['fists'], active: 'fists' });
    expect(p.weaponUpgrades).toEqual({});
    expect(p.collection).toEqual({ chests: {}, souvenirs: {}, specialVehicles: {} });
    expect(p.achievements).toEqual({});
    expect(p.raceRecords).toEqual({});
    expect(p.stats).toEqual(defaultStats());
    expect(p.records).toEqual(defaultRecords());
  });

  it('migrates a legacy v2 profile (no saveVersion) to v4 without losing data', () => {
    const legacy = {
      coins: 1234,
      owned: [{ id: 1, type: 'sport', variant: 0, upgrades: { engine: 2, handling: 1, armor: 0 } }],
      outfit: 'sunny', outfits: ['classic', 'sunny'],
      missions: { 'main-1': { done: true, times: 1, best: null } },
      records: { driftBest: 42, ko: 3 },
      stats: { earned: 2000, spent: 500, fish: 17 },
      _nextOwnedId: 2,
    };
    const p = migrateProfile(legacy);
    expect(p.saveVersion).toBe(4);
    expect(p.coins).toBe(1234);
    expect(p.outfit).toBe('sunny');
    expect(p.owned[0].type).toBe('sport');
    expect(p.owned[0].upgrades.engine).toBe(2);
    expect(p.missions['main-1'].done).toBe(true);
    expect(p.records.driftBest).toBe(42);
    expect(p.records.bailPaid).toBe(0); // defaults merged
    expect(p.stats.fish).toBe(17);
    expect(p.stats.raceWins).toEqual({});
    expect(p.progression.level).toBe(1);
    expect(p.bikes.owned).toEqual(['standard']);
    expect(p._nextOwnedId).toBe(2);
  });

  it('runs the v3 → v4 step (adds raceWins / visits / race counters)', () => {
    const v3 = { saveVersion: 3, coins: 88, stats: { earned: 10 }, progression: { level: 4, xp: 12, skillPoints: 2, skills: { run: 2 } } };
    const p = migrateProfile(v3);
    expect(p.saveVersion).toBe(4);
    expect(p.coins).toBe(88);
    expect(p.progression.level).toBe(4);
    expect(p.progression.skills.run).toBe(2);
    expect(p.stats.raceWins).toEqual({});
    expect(p.stats.visits).toEqual({});
    expect(p.stats.racesRun).toBe(0);
  });

  it('normalizes malformed values safely', () => {
    const p = normalizeProfile({
      coins: -50, progression: { level: 999, xp: -3, skillPoints: -1, skills: { run: -2, bike: 2.9 } },
      bikes: { owned: ['mountain'], active: 'golden', ridden: {} },
      outfits: [], stats: null, records: 'oops', owned: [{ id: 'x', type: 5, upgrades: null }],
    });
    expect(p.coins).toBe(0);
    expect(p.progression.level).toBe(MAX_LEVEL);
    expect(p.progression.xp).toBe(0);
    expect(p.progression.skillPoints).toBe(0);
    expect(p.progression.skills.run).toBe(0);
    expect(p.progression.skills.bike).toBe(2);
    expect(p.bikes.owned).toContain('standard');
    expect(p.bikes.owned).toContain('mountain');
    expect(p.bikes.active).toBe('standard'); // golden not owned → fallback
    expect(p.bikes.ridden.standard).toBe(true);
    expect(p.outfits).toEqual(['classic']);
    expect(p.owned[0].type).toBe('sedan');
  });

  it('keeps saves from a newer game version instead of discarding them', () => {
    const future = { ...defaultProfile(), saveVersion: 99, coins: 777, futureField: { a: 1 } };
    const p = migrateProfile(future);
    expect(p.coins).toBe(777);
    expect(p.saveVersion).toBe(SAVE_VERSION);
  });

  it('ignores invalid raw input', () => {
    expect(migrateProfile(null).coins).toBe(500);
    expect(migrateProfile('broken').coins).toBe(500);
  });

  it('builds and parses an export payload round-trip', () => {
    const profile = defaultProfile();
    profile.coins = 4321;
    profile.progression.level = 6;
    const payload = buildExportPayload({ profile, settings: { music: false, sfx: true, quality: 'ultra', leftHanded: true, lowHpFx: false }, best: 320, stats: { games: 3 } });
    expect(payload.game).toBe(EXPORT_SIGNATURE);
    const parsed = parseImportPayload(JSON.stringify(payload));
    expect(parsed.profile.coins).toBe(4321);
    expect(parsed.profile.progression.level).toBe(6);
    expect(parsed.settings).toEqual({ music: false, sfx: true, quality: 'ultra', leftHanded: true, lowHpFx: false, cameraShake: 'standard', steadyCamera: false });
    expect(parsed.best).toBe(320);
    expect(parsed.stats).toEqual({ games: 3 });
  });

  it('accepts a bare profile JSON object', () => {
    const parsed = parseImportPayload(JSON.stringify({ coins: 999, saveVersion: 2 }));
    expect(parsed.profile.coins).toBe(999);
    expect(parsed.profile.saveVersion).toBe(4);
    expect(parsed.settings).toBeNull();
  });

  it('rejects invalid payloads with readable errors', () => {
    expect(() => parseImportPayload('not json')).toThrow(/JSON/);
    expect(() => parseImportPayload('{}')).toThrow(/找不到角色档案|格式/);
    expect(() => parseImportPayload(JSON.stringify({ hello: 1 }))).toThrow(/格式/);
    expect(() => parseImportPayload(JSON.stringify({ game: 'other-game', profile: { coins: 1 } }))).toThrow(/不是 Pelican City Ride/);
  });

  it('4.3: folds legacy stats.visited into stats.visits and coerces numeric fields', () => {
    const legacy = normalizeProfile({
      coins: 100,
      stats: { visited: { 2: true, 9: true, bad: true }, visits: { park: true }, fish: '7', stunts: 'nope' },
      records: { bikeDist: '12.5', driveDist: null, raceBest: 'abc', trickScore: {} },
    });
    expect(legacy.stats.visits).toMatchObject({ 2: true, 9: true, park: true });
    expect(legacy.stats.visited).toBeUndefined();
    expect('bad' in legacy.stats.visits).toBe(false);
    expect(legacy.stats.fish).toBe(7);
    expect(legacy.stats.stunts).toBe(0);
    expect(legacy.records.bikeDist).toBe(12.5);
    expect(legacy.records.driveDist).toBe(0);
    expect(legacy.records.raceBest).toBeNull();
    expect(legacy.records.trickScore).toBe(0);
  });

  it('4.4: sanitises imported missions / raceRecords / achievements (no HTML or non-numeric values survive)', () => {
    const p = normalizeProfile({
      coins: 10,
      missions: {
        'main-1': { done: true, times: '3', best: '<script>alert(1)</script>', extra: 'x' },
        'main-2': { done: 1, times: 2, best: '12.5', last: 12.5 },
        bad: 'nope',
      },
      raceRecords: {
        ring_circuit: { best: 12.3, bestRank: '<img src=x onerror=alert(1)>', wins: '2', runs: 4 },
        city_sprint: { best: 'oops', bestRank: -5, wins: 1, runs: 1 },
        bad: null,
      },
      achievements: { a1: { unlocked: true, progress: '<b>9</b>', t: '1.5' }, a2: 'nope' },
    });
    expect(p.missions['main-1']).toEqual({ done: true, times: 3, best: null, last: null });
    expect(p.missions['main-2']).toEqual({ done: true, times: 2, best: 12.5, last: 12.5 });
    expect(p.missions.bad).toBeUndefined();
    expect(p.raceRecords.ring_circuit).toEqual({ best: 12.3, last: null, bestRank: null, wins: 2, runs: 4 });
    expect(p.raceRecords.city_sprint.best).toBeNull();
    expect(p.raceRecords.city_sprint.bestRank).toBeNull();
    expect(p.raceRecords.bad).toBeUndefined();
    expect(p.achievements.a1).toEqual({ unlocked: true, progress: 0, t: 1.5 });
    expect(p.achievements.a2).toBeUndefined();
    // records produced by gameplay still round-trip
    expect(p.raceRecords.ring_circuit.best.toFixed(1)).toBe('12.3');
  });

  it('4.5: normalizes bikes.upgrades and the carnivalDraws stat', () => {
    // old saves without upgrades → {}
    expect(normalizeProfile({ coins: 10 }).bikes.upgrades).toEqual({});
    expect(migrateProfile({ coins: 10, bikes: { owned: ['standard'], active: 'standard', ridden: {} } }).bikes.upgrades).toEqual({});
    expect(defaultStats().carnivalDraws).toBe(0);
    const p = normalizeProfile({
      coins: 10,
      stats: { carnivalDraws: '4' },
      bikes: {
        owned: ['standard', 'road', 'bmx'],
        active: 'road',
        upgrades: {
          standard: { frame: 9, tires: -2, fork: 'oops', wings: 2 },
          road: { frame: 2.8, tires: '1', fork: 0 },
          bmx: { frame: 0, tires: 0, fork: 0 },
          ghost: { frame: 3 },
          mountain: null,
          police: ['frame', 3],
        },
      },
    });
    expect(p.bikes.upgrades).toEqual({
      standard: { frame: 3 },
      road: { frame: 2, tires: 1 },
    });
    expect(p.stats.carnivalDraws).toBe(4);
    expect(normalizeProfile({ stats: { carnivalDraws: 'nope' } }).stats.carnivalDraws).toBe(0);
    // array / string upgrades are ignored
    expect(normalizeProfile({ bikes: { owned: ['standard'], upgrades: ['frame', 3] } }).bikes.upgrades).toEqual({});
    expect(normalizeProfile({ bikes: { owned: ['standard'], upgrades: 'nope' } }).bikes.upgrades).toEqual({});
    // round-trip is stable
    const once = normalizeProfile(p);
    const twice = normalizeProfile(JSON.parse(JSON.stringify(once)));
    expect(twice.bikes.upgrades).toEqual(once.bikes.upgrades);
    expect(migrateProfile(once).bikes.upgrades).toEqual(once.bikes.upgrades);
  });

  it('4.7: adds weapons profile and the new weapons / stunt challenge / ring toss stats', () => {
    const d = defaultProfile();
    expect(d.weapons).toEqual({ owned: ['fists'], active: 'fists' });
    expect(d.stats).toMatchObject({
      weaponKos: 0, stuntChallenges: 0, stuntChallengeBest: 0,
      ringTossGames: 0, ringTossRings: 0, ringTossPerfects: 0,
    });
    expect(defaultStats()).toMatchObject({ weaponKos: 0, stuntChallenges: 0, stuntChallengeBest: 0, ringTossGames: 0, ringTossRings: 0, ringTossPerfects: 0 });

    // old saves without `weapons` get the fists-only default
    expect(normalizeProfile({ coins: 10 }).weapons).toEqual({ owned: ['fists'], active: 'fists' });
    expect(migrateProfile({ coins: 10, saveVersion: 2 }).weapons).toEqual({ owned: ['fists'], active: 'fists' });
    expect(migrateProfile({ coins: 10, saveVersion: 3 }).weapons).toEqual({ owned: ['fists'], active: 'fists' });
    expect(migrateProfile({ coins: 10, saveVersion: 4 }).weapons).toEqual({ owned: ['fists'], active: 'fists' });

    // dirty weapons are sanitised through normalizeWeapons (unknown / duplicate / unowned active / missing fists)
    const dirty = normalizeProfile({
      coins: 10,
      weapons: { owned: ['stunRod', 'bat', 'bat', 'hacked', '__proto__', 42, null], active: 'crowbar' },
      stats: { weaponKos: '7', stuntChallenges: '3', stuntChallengeBest: '33', ringTossGames: '2', ringTossRings: '5', ringTossPerfects: '1' },
    });
    expect(dirty.weapons).toEqual({ owned: ['fists', 'bat', 'stunRod'], active: 'fists' }); // crowbar not owned → fists; fists auto-added
    expect(dirty.stats).toMatchObject({ weaponKos: 7, stuntChallenges: 3, stuntChallengeBest: 33, ringTossGames: 2, ringTossRings: 5, ringTossPerfects: 1 });

    // valid active among owned ids survives; missing fists is auto-added first
    expect(normalizeProfile({ weapons: { owned: ['bat', 'crowbar'], active: 'crowbar' } }).weapons)
      .toEqual({ owned: ['fists', 'bat', 'crowbar'], active: 'crowbar' });
    // active not owned → fists fallback
    expect(normalizeProfile({ weapons: { owned: ['bat'], active: 'stunRod' } }).weapons)
      .toEqual({ owned: ['fists', 'bat'], active: 'fists' });
    // non-object / malformed weapons fall back to default
    for (const bad of ['bat', 42, null, true, { owned: 'bat', active: 'bat' }, { owned: ['fists'], active: 9 }]) {
      expect(normalizeProfile({ weapons: bad }).weapons).toEqual({ owned: ['fists'], active: 'fists' });
    }
    // bare array is treated as an owned list (active falls back to fists)
    expect(normalizeProfile({ weapons: ['bat', 'ghost'] }).weapons).toEqual({ owned: ['fists', 'bat'], active: 'fists' });
    // bad numeric stats coerce to 0
    expect(normalizeProfile({ stats: { weaponKos: 'nope', stuntChallenges: {}, ringTossPerfects: null } }).stats)
      .toMatchObject({ weaponKos: 0, stuntChallenges: 0, ringTossPerfects: 0 });

    // export → import round-trip keeps the normalised weapons profile
    const payload = buildExportPayload({ profile: dirty });
    const parsed = parseImportPayload(JSON.stringify(payload));
    expect(parsed.profile.weapons).toEqual(dirty.weapons);
    expect(normalizeProfile(JSON.parse(JSON.stringify(dirty))).weapons).toEqual(dirty.weapons);
  });

  it('4.8: normalizes per-site stunt challenge bests and shieldAbsorbed', () => {
    expect(STUNT_CHALLENGE_SITES).toEqual(['beach', 'quay', 'court']);
    const d = defaultProfile();
    expect(d.stats.stuntChallengeBests).toEqual({ beach: 0, quay: 0, court: 0 });
    expect(d.stats.shieldAbsorbed).toBe(0);
    expect(defaultStats().stuntChallengeBests).toEqual({ beach: 0, quay: 0, court: 0 });
    expect(defaultStats().shieldAbsorbed).toBe(0);
    // fresh profiles never share the nested bests object
    d.stats.stuntChallengeBests.beach = 9;
    expect(defaultProfile().stats.stuntChallengeBests.beach).toBe(0);

    // old saves without the new fields get zero defaults; legacy scalar best is preserved
    for (const raw of [
      { coins: 10 },
      { coins: 10, saveVersion: 2 },
      { coins: 10, saveVersion: 3 },
      { coins: 10, saveVersion: 4, stats: { stuntChallengeBest: 33 } },
    ]) {
      const p = migrateProfile(raw);
      expect(p.stats.stuntChallengeBests).toEqual({ beach: 0, quay: 0, court: 0 });
      expect(p.stats.shieldAbsorbed).toBe(0);
    }
    expect(migrateProfile({ saveVersion: 4, stats: { stuntChallengeBest: 33 } }).stats.stuntChallengeBest).toBe(33);

    // whitelisted keys coerced to finite numbers >= 0; extra keys and junk values dropped
    expect(normalizeStuntChallengeBests({ beach: '12', quay: -5, court: 7.5, extra: 99 }))
      .toEqual({ beach: 12, quay: 0, court: 7.5 });
    for (const bad of [null, undefined, 'nope', 42, [], [1, 2], true, { beach: {}, quay: null, court: true }]) {
      expect(normalizeStuntChallengeBests(bad)).toEqual({ beach: 0, quay: 0, court: 0 });
    }
    expect(normalizeStuntChallengeBests({ beach: Infinity, quay: NaN, court: '  ' }))
      .toEqual({ beach: 0, quay: 0, court: 0 });

    const p = normalizeProfile({
      coins: 10,
      stats: {
        stuntChallengeBests: { beach: '21', quay: 'oops', court: -4, harbor: 50 },
        shieldAbsorbed: '45',
        stuntChallengeBest: '44',
      },
    });
    expect(p.stats.stuntChallengeBests).toEqual({ beach: 21, quay: 0, court: 0 });
    expect(p.stats.shieldAbsorbed).toBe(45);
    expect(p.stats.stuntChallengeBest).toBe(44);
    // non-object bests (array / string) and bad shieldAbsorbed do not survive
    expect(normalizeProfile({ stats: { stuntChallengeBests: ['beach', 5] } }).stats.stuntChallengeBests)
      .toEqual({ beach: 0, quay: 0, court: 0 });
    expect(normalizeProfile({ stats: { stuntChallengeBests: 'nope', shieldAbsorbed: 'nope' } }).stats)
      .toMatchObject({ stuntChallengeBests: { beach: 0, quay: 0, court: 0 }, shieldAbsorbed: 0 });
    expect(normalizeProfile({ stats: { shieldAbsorbed: null } }).stats.shieldAbsorbed).toBe(0);
    expect(normalizeProfile({ stats: { shieldAbsorbed: {} } }).stats.shieldAbsorbed).toBe(0);

    // export → import round-trip keeps both fields
    const payload = buildExportPayload({ profile: p });
    const parsed = parseImportPayload(JSON.stringify(payload));
    expect(parsed.profile.stats.stuntChallengeBests).toEqual({ beach: 21, quay: 0, court: 0 });
    expect(parsed.profile.stats.shieldAbsorbed).toBe(45);
    // normalising twice is stable
    expect(normalizeProfile(JSON.parse(JSON.stringify(p))).stats.stuntChallengeBests)
      .toEqual({ beach: 21, quay: 0, court: 0 });
  });
});

describe('saveData 4.9 weapon upgrades', () => {
  it('defaults weaponUpgrades to {} and keeps it across migrations', () => {
    expect(defaultProfile().weaponUpgrades).toEqual({});
    expect(normalizeProfile({ coins: 10 }).weaponUpgrades).toEqual({});
    expect(migrateProfile({ coins: 10, saveVersion: 2 }).weaponUpgrades).toEqual({});
    expect(migrateProfile({ coins: 10, saveVersion: 3 }).weaponUpgrades).toEqual({});
    expect(migrateProfile({ coins: 10, saveVersion: 4 }).weaponUpgrades).toEqual({});
  });

  it('normalizes dirty weaponUpgrades via normalizeWeaponUpgrades', () => {
    const dirty = normalizeProfile({
      coins: 10,
      weaponUpgrades: { bat: 3, slingshot: '2', crowbar: 0, stunRod: 9, fists: 3, hack: 2, __proto__: 1, constructor: 2 },
    });
    expect(dirty.weaponUpgrades).toEqual({ bat: 3, slingshot: 2, stunRod: 3 });
    for (const bad of [null, 'bat', 42, true, ['bat'], { bat: 'x' }, { bat: -1 }, { bat: 1.9 }]) {
      const out = normalizeProfile({ weaponUpgrades: bad });
      expect(out.weaponUpgrades).toBeTypeOf('object');
      expect(Array.isArray(out.weaponUpgrades)).toBe(false);
    }
    expect(normalizeProfile({ weaponUpgrades: null }).weaponUpgrades).toEqual({});
    expect(normalizeProfile({ weaponUpgrades: { bat: 1.9, crowbar: '2.8' } }).weaponUpgrades).toEqual({ bat: 1, crowbar: 2 });
  });

  it('export → import round-trip keeps normalized weaponUpgrades', () => {
    const profile = normalizeProfile({ coins: 999, weaponUpgrades: { bat: 2, crowbar: 1, junk: 9 } });
    const payload = buildExportPayload({ profile });
    const parsed = parseImportPayload(JSON.stringify(payload));
    expect(parsed.profile.weaponUpgrades).toEqual({ bat: 2, crowbar: 1 });
    expect(normalizeProfile(JSON.parse(JSON.stringify(parsed.profile))).weaponUpgrades).toEqual({ bat: 2, crowbar: 1 });
  });
});

describe('saveData 4.10 daily stunt challenge', () => {
  it('defaults dailyChallenge to { date: "", streak: 0, best: 0 } (fresh object per profile)', () => {
    const d = defaultProfile();
    expect(d.dailyChallenge).toEqual({ date: '', streak: 0, best: 0 });
    expect(d.saveVersion).toBe(4);
    d.dailyChallenge.date = '2026-12-21';
    d.dailyChallenge.streak = 5;
    expect(defaultProfile().dailyChallenge).toEqual({ date: '', streak: 0, best: 0 });
    expect(normalizeProfile({ coins: 10 }).dailyChallenge).toEqual({ date: '', streak: 0, best: 0 });
  });

  it('adds the default for old saves through every migration path', () => {
    for (const raw of [
      { coins: 10 },
      { coins: 10, saveVersion: 2 },
      { coins: 10, saveVersion: 3 },
      { coins: 10, saveVersion: 4 },
      { coins: 10, saveVersion: 99 },
    ]) {
      expect(migrateProfile(raw).dailyChallenge).toEqual({ date: '', streak: 0, best: 0 });
    }
    expect(parseImportPayload(JSON.stringify({ coins: 10, saveVersion: 3 })).profile.dailyChallenge).toEqual({ date: '', streak: 0, best: 0 });
  });

  it('normalizeDailyChallenge keeps only strict real calendar day keys and sanitises streak/best', () => {
    expect(normalizeDailyChallenge({ date: '2026-12-21' })).toEqual({ date: '2026-12-21', streak: 1, best: 1 });
    expect(normalizeDailyChallenge({ date: '2026-01-01' })).toEqual({ date: '2026-01-01', streak: 1, best: 1 });
    expect(normalizeDailyChallenge({ date: '2024-02-29' })).toEqual({ date: '2024-02-29', streak: 1, best: 1 }); // leap day
    expect(normalizeDailyChallenge({ date: '2025-12-31', extra: 'x' })).toEqual({ date: '2025-12-31', streak: 1, best: 1 });
    // 4.11 streak / best are preserved and clamped; best >= streak
    expect(normalizeDailyChallenge({ date: '2026-12-21', streak: 3, best: 5 })).toEqual({ date: '2026-12-21', streak: 3, best: 5 });
    expect(normalizeDailyChallenge({ date: '2026-12-21', streak: 4, best: 2 })).toEqual({ date: '2026-12-21', streak: 4, best: 4 });
    expect(normalizeDailyChallenge({ date: '2026-12-21', streak: 0, best: 0 })).toEqual({ date: '2026-12-21', streak: 1, best: 1 });
    expect(normalizeDailyChallenge({ date: '2026-12-21', streak: -3, best: 2.9 })).toEqual({ date: '2026-12-21', streak: 1, best: 2 });
    expect(normalizeDailyChallenge({ date: '2026-12-21', streak: 2.9, best: 3.9 })).toEqual({ date: '2026-12-21', streak: 2, best: 3 });
    expect(normalizeDailyChallenge({ date: '2026-12-21', streak: '9', best: '99' })).toEqual({ date: '2026-12-21', streak: 1, best: 1 });
    expect(normalizeDailyChallenge({ date: '2026-12-21', streak: Infinity, best: NaN })).toEqual({ date: '2026-12-21', streak: 1, best: 1 });
    expect(normalizeDailyChallenge({ date: '2026-12-21', streak: 50000, best: 99999 })).toEqual({ date: '2026-12-21', streak: 9999, best: 9999 });
    // malformed / impossible / dirty dates → ''
    for (const bad of [
      { date: 20261221 }, { date: 42 }, { date: true }, { date: null }, { date: undefined },
      { date: {} }, { date: [] }, { date: '<script>alert(1)</script>' }, { date: '' },
      { date: '2026-13-99' }, { date: '2026-13-01' }, { date: '2026-00-10' }, { date: '2026-12-00' },
      { date: '2026-02-30' }, { date: '2025-02-29' }, { date: '2026-04-31' },
      { date: '2026-2-3' }, { date: '26-12-21' }, { date: '2026-12-21T00:00:00Z' },
      { date: ' 2026-12-21 ' }, { date: '2026/12/21' }, { date: '2026-12-211' },
    ]) {
      expect(normalizeDailyChallenge(bad)).toEqual({ date: '', streak: 0, best: 0 });
    }
    // non-object / primitive inputs → default
    for (const bad of [null, undefined, '2026-12-21', 42, true, ['2026-12-21'], 'bad']) {
      expect(normalizeDailyChallenge(bad)).toEqual({ date: '', streak: 0, best: 0 });
    }
  });

  it('normalizeProfile sanitises dirty dailyChallenge values and preserves valid ones', () => {
    expect(normalizeProfile({ coins: 10, dailyChallenge: { date: '2026-12-21' } }).dailyChallenge)
      .toEqual({ date: '2026-12-21', streak: 1, best: 1 }); // 4.10 legacy { date } upgraded
    expect(normalizeProfile({ coins: 10, dailyChallenge: { date: '2026-12-21', streak: 4, best: 6 } }).dailyChallenge)
      .toEqual({ date: '2026-12-21', streak: 4, best: 6 });
    for (const bad of [
      { date: 20261221 }, { date: '<script>alert(1)</script>' }, { date: '2026-13-99' },
      { date: {} }, { date: '2026-02-30' }, {}, { date: 'bad', extra: 'x' },
      { date: '2026-13-99', streak: 5, best: 9 }, { date: '', streak: 3, best: 7 },
      '2026-12-21', 42, true, ['2026-12-21'], null, undefined,
    ]) {
      expect(normalizeProfile({ coins: 10, dailyChallenge: bad }).dailyChallenge).toEqual({ date: '', streak: 0, best: 0 });
    }
    // normalising twice is stable and only the whitelisted date / streak / best survive
    const dirty = normalizeProfile({ coins: 10, dailyChallenge: { date: '2026-12-21', streak: 3, best: 2, injected: '<b>x</b>' } });
    expect(dirty.dailyChallenge).toEqual({ date: '2026-12-21', streak: 3, best: 3 });
    expect(normalizeProfile(JSON.parse(JSON.stringify(dirty))).dailyChallenge).toEqual({ date: '2026-12-21', streak: 3, best: 3 });
    // valid date survives migration too
    expect(migrateProfile({ coins: 10, saveVersion: 4, dailyChallenge: { date: '2026-12-21', streak: 2, best: 4 } }).dailyChallenge)
      .toEqual({ date: '2026-12-21', streak: 2, best: 4 });
  });

  it('export → import round-trip keeps dailyChallenge (valid kept, dirty sanitised)', () => {
    const profile = normalizeProfile({ coins: 777, dailyChallenge: { date: '2026-12-21', streak: 3, best: 5 } });
    expect(profile.dailyChallenge).toEqual({ date: '2026-12-21', streak: 3, best: 5 });
    const payload = buildExportPayload({ profile });
    expect(payload.profile.dailyChallenge).toEqual({ date: '2026-12-21', streak: 3, best: 5 });
    const parsed = parseImportPayload(JSON.stringify(payload));
    expect(parsed.profile.dailyChallenge).toEqual({ date: '2026-12-21', streak: 3, best: 5 });
    expect(parsed.profile.coins).toBe(777);
    expect(parsed.profile.saveVersion).toBe(4);

    // dirty dailyChallenge inside an imported payload is sanitised
    const dirtyPayload = buildExportPayload({ profile: { ...defaultProfile(), dailyChallenge: { date: '2026-13-99' } } });
    expect(parseImportPayload(JSON.stringify(dirtyPayload)).profile.dailyChallenge).toEqual({ date: '', streak: 0, best: 0 });
    const rawImport = JSON.stringify({
      game: EXPORT_SIGNATURE, saveVersion: 4, profile: { coins: 50, dailyChallenge: { date: '<img src=x onerror=alert(1)>' } },
    });
    expect(parseImportPayload(rawImport).profile.dailyChallenge).toEqual({ date: '', streak: 0, best: 0 });
    const legacyImport = JSON.stringify({
      game: EXPORT_SIGNATURE, saveVersion: 4, profile: { coins: 50, dailyChallenge: { date: '2025-12-31' } },
    });
    expect(parseImportPayload(legacyImport).profile.dailyChallenge).toEqual({ date: '2025-12-31', streak: 1, best: 1 });
  });
});

describe('saveData 4.13 weekly stunt challenge', () => {
  it('defaults weeklyChallenge to an empty record and stats.weeklyChallenges to 0', () => {
    const d = defaultProfile();
    expect(d.weeklyChallenge).toEqual({ week: '', best: 0, claimed: false });
    expect(d.stats.weeklyChallenges).toBe(0);
    expect(defaultStats().weeklyChallenges).toBe(0);
    // fresh object per profile
    d.weeklyChallenge.week = '2026-W52';
    d.weeklyChallenge.best = 24;
    d.weeklyChallenge.claimed = true;
    expect(defaultProfile().weeklyChallenge).toEqual({ week: '', best: 0, claimed: false });
    expect(normalizeProfile({ coins: 10 }).weeklyChallenge).toEqual({ week: '', best: 0, claimed: false });
    for (const raw of [{ coins: 10 }, { coins: 10, saveVersion: 2 }, { coins: 10, saveVersion: 3 }, { coins: 10, saveVersion: 4 }, { coins: 10, saveVersion: 99 }]) {
      expect(migrateProfile(raw).weeklyChallenge).toEqual({ week: '', best: 0, claimed: false });
    }
    expect(parseImportPayload(JSON.stringify({ coins: 10, saveVersion: 3 })).profile.weeklyChallenge).toEqual({ week: '', best: 0, claimed: false });
  });

  it('normalizeWeeklyChallenge validates week keys and sanitises best / claimed', () => {
    expect(normalizeWeeklyChallenge({ week: '2026-W52', best: 24, claimed: true })).toEqual({ week: '2026-W52', best: 24, claimed: true });
    expect(normalizeWeeklyChallenge({ week: '2024-W09', best: 0, claimed: false, extra: 'x' })).toEqual({ week: '2024-W09', best: 0, claimed: false });
    expect(normalizeWeeklyChallenge({ week: '2025-W01', best: 30 })).toEqual({ week: '2025-W01', best: 30, claimed: false });
    expect(normalizeWeeklyChallenge({ week: '2026-W53', claimed: 'yes' })).toEqual({ week: '2026-W53', best: 0, claimed: false });
    // clamp / truncate best
    expect(normalizeWeeklyChallenge({ week: '2026-W52', best: -5, claimed: true })).toEqual({ week: '2026-W52', best: 0, claimed: true });
    expect(normalizeWeeklyChallenge({ week: '2026-W52', best: 24.9, claimed: false })).toEqual({ week: '2026-W52', best: 24, claimed: false });
    expect(normalizeWeeklyChallenge({ week: '2026-W52', best: 99999, claimed: true })).toEqual({ week: '2026-W52', best: 9999, claimed: true });
    expect(normalizeWeeklyChallenge({ week: '2026-W52', best: '99', claimed: true })).toEqual({ week: '2026-W52', best: 0, claimed: true });
    expect(normalizeWeeklyChallenge({ week: '2026-W52', best: Infinity })).toEqual({ week: '2026-W52', best: 0, claimed: false });
    // malformed week keys reset everything
    for (const bad of [
      { week: '' }, { week: '2026-W00' }, { week: '2026-W54' }, { week: '2026-W1' }, { week: '2026-52' },
      { week: '2026-w52' }, { week: ' 2026-W52 ' }, { week: 202652 }, { week: '<b>x</b>' }, {}, { week: 'bad', best: 30, claimed: true },
      null, undefined, '2026-W52', 42, true, ['2026-W52'],
    ]) {
      expect(normalizeWeeklyChallenge(bad)).toEqual({ week: '', best: 0, claimed: false });
    }
  });

  it('normalizeProfile sanitises weeklyChallenge and export / import keeps it', () => {
    expect(normalizeProfile({ coins: 10, weeklyChallenge: { week: '2026-W52', best: 24, claimed: true } }).weeklyChallenge)
      .toEqual({ week: '2026-W52', best: 24, claimed: true });
    const dirty = normalizeProfile({ coins: 10, weeklyChallenge: { week: '2026-W52', best: 30, claimed: false, injected: '<b>x</b>' }, stats: { weeklyChallenges: 3 } });
    expect(dirty.weeklyChallenge).toEqual({ week: '2026-W52', best: 30, claimed: false });
    expect(dirty.stats.weeklyChallenges).toBe(3);
    expect(normalizeProfile({ coins: 10, stats: { weeklyChallenges: '7' } }).stats.weeklyChallenges).toBe(7);
    expect(normalizeProfile({ coins: 10, stats: { weeklyChallenges: 'nope' } }).stats.weeklyChallenges).toBe(0);
    expect(normalizeProfile({ coins: 10, weeklyChallenge: { week: 202652, best: 30, claimed: true } }).weeklyChallenge)
      .toEqual({ week: '', best: 0, claimed: false });
    // export → import round-trip
    const payload = buildExportPayload({ profile: dirty });
    const parsed = parseImportPayload(JSON.stringify(payload));
    expect(parsed.profile.weeklyChallenge).toEqual({ week: '2026-W52', best: 30, claimed: false });
    expect(parsed.profile.stats.weeklyChallenges).toBe(3);
  });
});

describe('saveData 4.15 weekly challenge history', () => {
  it('defaults weeklyHistory to [] (fresh array per profile) and fills old saves across migrations', () => {
    const d = defaultProfile();
    expect(d.weeklyHistory).toEqual([]);
    expect(Array.isArray(d.weeklyHistory)).toBe(true);
    expect(d.weeklyChallenge).toEqual({ week: '', best: 0, claimed: false });
    d.weeklyHistory.push({ week: '2026-W52', siteId: 'court', best: 24, claimed: true });
    expect(defaultProfile().weeklyHistory).toEqual([]);
    expect(normalizeProfile({ coins: 10 }).weeklyHistory).toEqual([]);
    for (const raw of [
      { coins: 10 }, { coins: 10, saveVersion: 2 }, { coins: 10, saveVersion: 3 },
      { coins: 10, saveVersion: 4 }, { coins: 10, saveVersion: 99 },
    ]) {
      expect(migrateProfile(raw).weeklyHistory).toEqual([]);
    }
    expect(parseImportPayload(JSON.stringify({ coins: 10, saveVersion: 3 })).profile.weeklyHistory).toEqual([]);
    // valid history survives migrations from every save version
    const valid = [
      { week: '2026-W52', siteId: 'court', best: 24, claimed: true },
      { week: '2026-W51', siteId: 'quay', best: 12, claimed: false },
    ];
    expect(migrateProfile({ coins: 10, saveVersion: 4, weeklyHistory: valid }).weeklyHistory).toEqual(valid);
    expect(migrateProfile({ coins: 10, saveVersion: 2, weeklyHistory: valid }).weeklyHistory).toEqual(valid);
    expect(migrateProfile({ coins: 10, weeklyHistory: valid }).weeklyHistory).toEqual(valid);
  });

  it('normalizeWeeklyHistory cleans, sorts, dedupes and truncates the history list', () => {
    for (const bad of [null, undefined, 'x', 42, true, {}, { week: '2026-W52' }]) {
      expect(normalizeWeeklyHistory(bad)).toEqual([]);
    }
    const dirty = [
      { week: '2026-W50', siteId: 'quay', best: 10.9, claimed: true, injected: '<b>x</b>' },
      { week: '2026-W54', siteId: 'court', best: 30, claimed: true }, // invalid week
      { week: '2026-W52', siteId: 'harbor', best: 30, claimed: true }, // invalid site
      null, 'x', [1], 42,
      { week: '2026-W52', siteId: 'court', best: 18, claimed: false },
      { week: '2026-W52', siteId: 'court', best: 24, claimed: true }, // duplicate merges
      { week: '2026-W53', siteId: 'beach', best: 99999, claimed: 'yes' },
      { week: '2026-W51', siteId: 'quay', best: -3, claimed: false },
    ];
    expect(normalizeWeeklyHistory(dirty)).toEqual([
      { week: '2026-W53', siteId: 'beach', best: 9999, claimed: false },
      { week: '2026-W52', siteId: 'court', best: 24, claimed: true },
      { week: '2026-W51', siteId: 'quay', best: 0, claimed: false },
      { week: '2026-W50', siteId: 'quay', best: 10, claimed: true },
    ]);
  });

  it('normalizeProfile sanitises dirty weeklyHistory and keeps valid entries', () => {
    expect(normalizeProfile({ coins: 10, weeklyHistory: 'nope' }).weeklyHistory).toEqual([]);
    expect(normalizeProfile({ coins: 10, weeklyHistory: [] }).weeklyHistory).toEqual([]);
    const dirty = normalizeProfile({
      coins: 10,
      weeklyHistory: [
        { week: '2026-W52', siteId: 'court', best: 24, claimed: true, extra: 'x' },
        { week: '<script>alert(1)</script>', siteId: 'court', best: 1, claimed: true },
        { week: '2026-W52', siteId: 'court', best: 12, claimed: false },
        { week: '2026-W51', siteId: 'quay', best: '99', claimed: true },
      ],
    });
    expect(dirty.weeklyHistory).toEqual([
      { week: '2026-W52', siteId: 'court', best: 24, claimed: true },
      { week: '2026-W51', siteId: 'quay', best: 0, claimed: true },
    ]);
    // normalising twice is stable
    expect(normalizeProfile(JSON.parse(JSON.stringify(dirty))).weeklyHistory).toEqual(dirty.weeklyHistory);
    expect(migrateProfile(dirty).weeklyHistory).toEqual(dirty.weeklyHistory);
  });

  it('export → import round-trip keeps weeklyHistory (dirty payloads sanitised)', () => {
    const entries = [
      { week: '2026-W53', siteId: 'beach', best: 33, claimed: true },
      { week: '2026-W52', siteId: 'court', best: 24, claimed: true },
      { week: '2026-W51', siteId: 'quay', best: 15, claimed: false },
      { week: '2026-W50', siteId: 'beach', best: 8, claimed: false },
      { week: '2026-W49', siteId: 'court', best: 5, claimed: false }, // 5th → dropped
    ];
    const profile = normalizeProfile({ coins: 777, weeklyHistory: entries });
    expect(profile.weeklyHistory).toHaveLength(4);
    expect(profile.weeklyHistory.map((h) => h.week)).toEqual(['2026-W53', '2026-W52', '2026-W51', '2026-W50']);
    const payload = buildExportPayload({ profile });
    expect(payload.profile.weeklyHistory).toEqual(profile.weeklyHistory);
    const parsed = parseImportPayload(JSON.stringify(payload));
    expect(parsed.profile.weeklyHistory).toEqual(profile.weeklyHistory);
    expect(parsed.profile.coins).toBe(777);
    expect(parsed.profile.saveVersion).toBe(4);
    // dirty history inside an imported payload is sanitised
    const rawImport = JSON.stringify({
      game: EXPORT_SIGNATURE,
      saveVersion: 4,
      profile: {
        coins: 50,
        weeklyHistory: [
          { week: '2026-W52', siteId: 'court', best: 30, claimed: true },
          { week: '<img src=x onerror=alert(1)>', siteId: 'quay', best: 99, claimed: true },
          { week: '2026-W51', siteId: 'nope', best: 99, claimed: true },
        ],
      },
    });
    expect(parseImportPayload(rawImport).profile.weeklyHistory).toEqual([
      { week: '2026-W52', siteId: 'court', best: 30, claimed: true },
    ]);
    // export without weeklyHistory still imports cleanly with []
    const legacy = JSON.stringify({ game: EXPORT_SIGNATURE, saveVersion: 4, profile: { coins: 50 } });
    expect(parseImportPayload(legacy).profile.weeklyHistory).toEqual([]);
  });
});
