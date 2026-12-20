import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Economy } from '../../src/game/Economy.js';
import { SaveSystem } from '../../src/game/SaveSystem.js';
import {
  SLOT_NAMES_KEY, SLOT_NAME_MAX, defaultSlotName, sanitizeSlotName, slotFileSegment,
} from '../../src/game/SaveSystem.js';
import {
  SAVE_KEY, BACKUP_KEY, ACTIVE_SLOT_KEY, LEGACY_KEYS, SLOT_COUNT, MAX_BACKUPS,
  normalizeSlot, slotSaveKey, slotBackupKey,
} from '../../src/game/saveData.js';

class MemStorage {
  constructor() { this.map = new Map(); this.fail = false; }
  getItem(k) { if (this.fail) throw new Error('storage disabled'); return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { if (this.fail) throw new Error('quota'); this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

let storage;
beforeEach(() => {
  storage = new MemStorage();
  globalThis.window = { localStorage: storage };
});

describe('save slots key layout (4.4)', () => {
  it('keeps slot 1 on the legacy keys and derives slot 2 / 3 prefixes', () => {
    expect(SLOT_COUNT).toBe(3);
    expect(MAX_BACKUPS).toBe(3);
    expect(slotSaveKey()).toBe(SAVE_KEY);
    expect(slotSaveKey(1)).toBe(SAVE_KEY);
    expect(slotSaveKey(2)).toBe(`${SAVE_KEY}_slot2`);
    expect(slotSaveKey(3)).toBe(`${SAVE_KEY}_slot3`);
    expect(slotSaveKey(99)).toBe(SAVE_KEY); // invalid → slot 1
    expect(slotBackupKey(1, 0)).toBe(BACKUP_KEY);
    expect(slotBackupKey(1, 1)).toBe(`${BACKUP_KEY}_2`);
    expect(slotBackupKey(1, 2)).toBe(`${BACKUP_KEY}_3`);
    expect(slotBackupKey(2, 0)).toBe(`${SAVE_KEY}_slot2_backup`);
    expect(slotBackupKey(2, 1)).toBe(`${SAVE_KEY}_slot2_backup_2`);
    expect(slotBackupKey(3, 2)).toBe(`${SAVE_KEY}_slot3_backup_3`);
    expect(slotBackupKey(2, 0)).not.toBe(BACKUP_KEY);
  });

  it('normalizeSlot accepts 1..3 (numbers or numeric strings) and rejects everything else', () => {
    expect(normalizeSlot(1)).toBe(1);
    expect(normalizeSlot('2')).toBe(2);
    expect(normalizeSlot(3)).toBe(3);
    expect(normalizeSlot(0)).toBeNull();
    expect(normalizeSlot(4)).toBeNull();
    expect(normalizeSlot(-1)).toBeNull();
    expect(normalizeSlot(1.5)).toBeNull();
    expect(normalizeSlot('')).toBeNull();
    expect(normalizeSlot('abc')).toBeNull();
    expect(normalizeSlot(null)).toBeNull();
    expect(normalizeSlot(undefined)).toBeNull();
  });
});

describe('Economy save slots (4.4)', () => {
  it('defaults to slot 1 and persists the active slot across boots', () => {
    const eco = new Economy();
    expect(eco.slot).toBe(1);
    expect(storage.getItem(ACTIVE_SLOT_KEY)).toBeNull();
    eco.addCoins(100); // 600
    expect(JSON.parse(storage.getItem(SAVE_KEY)).coins).toBe(600);

    // switching saves slot 1, then loads slot 2 (empty → fresh defaultProfile)
    expect(eco.setSlot(2)).toBe(true);
    expect(eco.slot).toBe(2);
    expect(eco.coins).toBe(500);
    expect(storage.getItem(ACTIVE_SLOT_KEY)).toBe('2');
    expect(JSON.parse(storage.getItem(slotSaveKey(2)))).toBeNull(); // nothing written until first change

    eco.addCoins(40); // slot 2 = 540
    expect(JSON.parse(storage.getItem(slotSaveKey(2))).coins).toBe(540);
    expect(JSON.parse(storage.getItem(SAVE_KEY)).coins).toBe(600); // slot 1 untouched

    // a new session resumes the persisted active slot
    const eco2 = new Economy();
    expect(eco2.slot).toBe(2);
    expect(eco2.coins).toBe(540);

    // switching back saves slot 2 and restores slot 1
    expect(eco2.setSlot(1)).toBe(true);
    expect(eco2.slot).toBe(1);
    expect(eco2.coins).toBe(600);
    expect(JSON.parse(storage.getItem(slotSaveKey(2))).coins).toBe(540);
    expect(storage.getItem(ACTIVE_SLOT_KEY)).toBe('1');

    // invalid slot ids are rejected without touching state
    expect(eco2.setSlot(0)).toBe(false);
    expect(eco2.setSlot(4)).toBe(false);
    expect(eco2.setSlot('nope')).toBe(false);
    expect(eco2.slot).toBe(1);
    expect(eco2.coins).toBe(600);
  });

  it('slotInfo summarizes each slot and treats missing / corrupt slots as empty', () => {
    const eco = new Economy();
    const empty = { exists: false, level: 0, coins: 0, title: '', missions: 0, achievements: 0 };
    expect(eco.slotInfo(1)).toEqual({ slot: 1, ...empty });
    expect(eco.slotInfo(3)).toEqual({ slot: 3, ...empty });
    expect(eco.slotInfo(0)).toBeNull();
    expect(eco.slotInfo(4)).toBeNull();
    expect(eco.slotInfo('x')).toBeNull();

    eco.recordMission('main-1');
    eco.data.progression.level = 5;
    eco.data.chapters.title = '城市新人';
    eco.data.achievements = { a: { unlocked: true }, b: { unlocked: false }, c: { unlocked: true } };
    eco.addCoins(123); // 500 + 123 = 623, saves the mutated fields too
    expect(eco.slotInfo(1)).toEqual({
      slot: 1, exists: true, level: 5, coins: 623, title: '城市新人', missions: 1, achievements: 2,
    });

    // slot 2 gets its own independent summary
    eco.setSlot(2);
    eco.addCoins(30); // 530
    expect(eco.slotInfo(2)).toMatchObject({ slot: 2, exists: true, level: 1, coins: 530, title: '', missions: 0, achievements: 0 });
    expect(eco.slotInfo(1)).toMatchObject({ exists: true, level: 5, coins: 623, title: '城市新人' });

    // corrupt / malformed saves are reported as empty, never throw
    storage.setItem(slotSaveKey(3), '{"coins": 999, broken');
    expect(eco.slotInfo(3)).toEqual({ slot: 3, ...empty });
    storage.setItem(slotSaveKey(3), '{"not":"a profile"}');
    expect(eco.slotInfo(3).exists).toBe(false);

    // storage unavailable → null-safe empty summaries
    storage.fail = true;
    expect(eco.slotInfo(1)).toEqual({ slot: 1, ...empty });
    expect(eco.slotInfo(2).exists).toBe(false);
  });

  it('legacy v2 migration only applies to slot 1', () => {
    storage.setItem(LEGACY_KEYS[0], JSON.stringify({ coins: 777, outfit: 'mint', outfits: ['classic', 'mint'] }));
    storage.setItem(ACTIVE_SLOT_KEY, '2');
    const eco = new Economy();
    expect(eco.slot).toBe(2);
    expect(eco.coins).toBe(500); // slot 2 ignores the legacy key
    expect(eco.migratedFrom).toBeNull();
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(storage.getItem(slotSaveKey(2))).toBeNull();
    expect(eco.slotInfo(1).exists).toBe(false);

    // switching to slot 1 picks up the legacy profile and migrates it to v4
    expect(eco.setSlot(1)).toBe(true);
    expect(eco.coins).toBe(777);
    expect(eco.data.outfit).toBe('mint');
    expect(eco.migratedFrom).toEqual({ key: LEGACY_KEYS[0], version: 2 });
    expect(JSON.parse(storage.getItem(SAVE_KEY)).saveVersion).toBe(4);
    expect(eco.slotInfo(1)).toMatchObject({ exists: true, coins: 777 });
    expect(JSON.parse(storage.getItem(slotSaveKey(2))).coins).toBe(500); // slot 2 saved on switch
  });

  it('corrupt main save falls back to that slot backups only, leaving other slots intact', () => {
    const eco = new Economy();
    eco.addCoins(100); // slot 1 = 600
    eco.setSlot(2);
    eco.addCoins(200); // slot 2 = 700 (seeded as latest backup)
    eco.addCoins(100); // slot 2 main = 800
    eco.backupNow(); // slot 2 latest = 800, _2 = 700

    storage.setItem(slotSaveKey(2), '{"coins": 1, broken');
    storage.setItem(slotBackupKey(2, 0), 'not json');
    storage.setItem(ACTIVE_SLOT_KEY, '2');
    const eco2 = new Economy();
    expect(eco2.slot).toBe(2);
    expect(eco2.restoredFromBackup).toBe(true);
    expect(eco2.coins).toBe(700);
    expect(JSON.parse(storage.getItem(slotSaveKey(2))).coins).toBe(700); // repaired
    expect(JSON.parse(storage.getItem(SAVE_KEY)).coins).toBe(600); // slot 1 untouched
    expect(eco2.backupInfo()).toBeNull(); // newest slot-2 backup is corrupt
    expect(eco2.backupList().map((b) => [b.index, b.coins])).toEqual([[1, 700]]);

    // corrupt every slot-2 backup too → slot 2 starts fresh defaults
    storage.setItem(slotSaveKey(2), 'broken');
    storage.setItem(slotBackupKey(2, 1), 'broken');
    const eco3 = new Economy();
    expect(eco3.slot).toBe(2);
    expect(eco3.restoredFromBackup).toBe(false);
    expect(eco3.coins).toBe(500);
    expect(JSON.parse(storage.getItem(SAVE_KEY)).coins).toBe(600); // slot 1 still intact
  });

  it('resetAll only resets the active slot and rotates its backup first', () => {
    const eco = new Economy();
    eco.addCoins(100); // slot 1 = 600
    eco.setSlot(3);
    eco.addCoins(120); // slot 3 = 620 (backup seeded 620)
    eco.addCoins(30); // slot 3 main = 650
    eco.resetAll();
    expect(eco.slot).toBe(3);
    expect(eco.coins).toBe(500);
    expect(eco.backupList().map((b) => b.coins)).toEqual([650, 620]); // pre-reset profile rotated to newest

    // slot 1 is untouched by the slot-3 reset
    expect(JSON.parse(storage.getItem(SAVE_KEY)).coins).toBe(600);
    expect(eco.slotInfo(1)).toMatchObject({ exists: true, coins: 600 });
    expect(eco.restoreBackup(0).coins).toBe(650);
    eco.setSlot(1);
    expect(eco.coins).toBe(600);
  });
});

describe('SaveSystem.switchSlot & restoreBackup(index) (4.4)', () => {
  function makeGame(eco, state = 'MENU') {
    const spies = {
      sync: vi.fn(), reset: vi.fn(), hide: vi.fn(), close: vi.fn(),
      menuSync: vi.fn(), settingsUI: vi.fn(), startRun: vi.fn(),
    };
    const game = {
      economy: eco,
      state,
      progression: { level: 1 },
      settings: {},
      score: { best: 0 },
      collectibles: { sync: spies.sync },
      races: { reset: spies.reset },
      pauseMenu: { hide: spies.hide },
      menus: { close: spies.close },
      menu: { sync: spies.menuSync },
      _syncSettingsUI: spies.settingsUI,
      startRun: spies.startRun,
    };
    return { game, spies };
  }

  it('switches slots, refreshes live systems and restarts a clean run while PLAYING', () => {
    const eco = new Economy();
    eco.addCoins(100); // slot 1 = 600
    const { game, spies } = makeGame(eco, 'MENU');
    const ss = new SaveSystem(game);

    const res = ss.switchSlot(2);
    expect(res).toMatchObject({ ok: true, slot: 2 });
    expect(eco.slot).toBe(2);
    expect(eco.coins).toBe(500);
    expect(spies.sync).toHaveBeenCalled();
    expect(spies.reset).toHaveBeenCalled();
    expect(spies.close).toHaveBeenCalled();
    expect(spies.hide).toHaveBeenCalled();
    expect(spies.menuSync).toHaveBeenCalled(); // MENU → resync main menu
    expect(spies.startRun).not.toHaveBeenCalled();

    // switching while PLAYING forces a fresh run with the target profile
    game.state = 'PLAYING';
    eco.addCoins(222); // slot 2 = 722
    const res2 = ss.switchSlot(1);
    expect(res2).toMatchObject({ ok: true, slot: 1 });
    expect(eco.coins).toBe(600);
    expect(spies.startRun).toHaveBeenCalledWith(true);

    // switching back by string id loads the persisted slot-2 profile
    game.state = 'PAUSED';
    ss.switchSlot('2');
    expect(eco.slot).toBe(2);
    expect(eco.coins).toBe(722);
    expect(spies.startRun.mock.calls.length).toBe(2);

    // invalid slots throw and leave the active slot untouched
    expect(() => ss.switchSlot(0)).toThrow(/无效/);
    expect(() => ss.switchSlot(4)).toThrow(/无效/);
    expect(() => ss.switchSlot('x')).toThrow(/无效/);
    expect(eco.slot).toBe(2);
    expect(eco.coins).toBe(722);

    // switching to a corrupted slot without backups starts from a clean default profile
    storage.setItem(slotSaveKey(3), '{"broken');
    const res3 = ss.switchSlot(3);
    expect(res3).toMatchObject({ ok: true, slot: 3 });
    expect(eco.coins).toBe(500);
  });

  it('restoreBackup(index) restores the selected backup and forwards the index', () => {
    const eco = new Economy();
    eco.addCoins(100); // 600 (backup 600)
    eco.addCoins(100); // 700
    eco.backupNow(); // latest 700, _2 600
    eco.addCoins(100); // 800
    eco.backupNow(); // latest 800, _2 700, _3 600
    expect(eco.backupList().map((b) => b.coins)).toEqual([800, 700, 600]);

    const { game, spies } = makeGame(eco, 'PLAYING');
    const ss = new SaveSystem(game);
    const res = ss.restoreBackup(2);
    expect(res.profile.coins).toBe(600);
    expect(eco.coins).toBe(600);
    expect(eco.restoredFromBackup).toBe(true);
    expect(ss.lastImport).toMatchObject({ backup: true, index: 2 });
    expect(spies.startRun).toHaveBeenCalledWith(true);
    expect(eco.backupList().map((b) => b.coins)).toEqual([800, 700, 600]); // backups untouched

    // default index 0 restores the newest backup
    expect(ss.restoreBackup().profile.coins).toBe(800);
    expect(ss.lastImport).toMatchObject({ backup: true, index: 0 });

    // invalid / missing backups throw readable errors
    expect(() => ss.restoreBackup(9)).toThrow(/没有可用的自动备份/);
  });

  it('restoreBackup throws when there is no backup at all', () => {
    const eco = new Economy();
    const { game } = makeGame(eco);
    const ss = new SaveSystem(game);
    expect(() => ss.restoreBackup()).toThrow(/没有可用的自动备份/);
  });
});

describe('SaveSystem slot names (4.8)', () => {
  it('defaults to 槽位 N, stores sanitized names per slot and persists to localStorage', () => {
    const ss = new SaveSystem({});
    expect(SLOT_NAMES_KEY).toBe('pelican_roundabout_slot_names_v1');
    expect(SLOT_NAME_MAX).toBe(12);
    expect(defaultSlotName(1)).toBe('槽位 1');
    expect(defaultSlotName(99)).toBe('槽位 1');
    expect(ss.slotName(1)).toBe('槽位 1');
    expect(ss.slotName(2)).toBe('槽位 2');
    expect(ss.slotName(3)).toBe('槽位 3');
    expect(ss.slotNames()).toEqual({ 1: '槽位 1', 2: '槽位 2', 3: '槽位 3' });

    // set / read / independent slots
    expect(ss.setSlotName(2, '海滨大道')).toBe('海滨大道');
    expect(ss.slotName(2)).toBe('海滨大道');
    expect(ss.slotName('2')).toBe('海滨大道');
    expect(ss.slotName(1)).toBe('槽位 1');
    expect(ss.slotName(3)).toBe('槽位 3');
    expect(ss.slotNames()).toEqual({ 1: '槽位 1', 2: '海滨大道', 3: '槽位 3' });
    expect(JSON.parse(storage.getItem(SLOT_NAMES_KEY))).toEqual({ 2: '海滨大道' });

    // persisted across SaveSystem instances (boots)
    const ss2 = new SaveSystem({});
    expect(ss2.slotName(2)).toBe('海滨大道');
    expect(ss2.slotNames()).toEqual({ 1: '槽位 1', 2: '海滨大道', 3: '槽位 3' });

    // overwriting a slot keeps the others intact
    ss2.setSlotName(2, '新名字');
    ss2.setSlotName(3, '三号');
    expect(JSON.parse(storage.getItem(SLOT_NAMES_KEY))).toEqual({ 2: '新名字', 3: '三号' });
    expect(ss2.slotName(1)).toBe('槽位 1');
  });

  it('sanitizes names: trims, collapses whitespace, strips HTML/control chars, caps at 12 chars (CJK-aware)', () => {
    const ss = new SaveSystem({});
    expect(ss.setSlotName(1, '  我的  存档  ')).toBe('我的 存档');
    expect(ss.slotName(1)).toBe('我的 存档');

    // angle brackets & HTML-sensitive characters are stripped (then capped at 12 chars)
    expect(sanitizeSlotName('<b>x</b>')).toBe('bx/b');
    const stripped = sanitizeSlotName('<script>alert(1)</script>');
    expect(stripped).toBe('scriptalert(');
    expect(stripped).not.toMatch(/[<>&"'`]/);
    expect(sanitizeSlotName('<img src=x onerror=alert(1)>')).not.toMatch(/[<>]/);
    expect(ss.setSlotName(1, `  <b>"君子"&'Test'\`</b>  `)).toBe('b君子Test/b');
    expect(ss.slotName(1)).not.toMatch(/[<>&"'`]/);

    // control characters (NUL / tab / newline / DEL) removed
    expect(ss.setSlotName(1, 'A\u0000B\tC\nD\u007fE')).toBe('ABCDE');

    // truncation counts Unicode code points, not UTF-16 units
    expect(ss.setSlotName(2, '一二三四五六七八九十甲乙丙')).toBe('一二三四五六七八九十甲乙');
    expect(Array.from(ss.slotName(2)).length).toBe(12);
    expect(ss.setSlotName(2, '123456789012345')).toBe('123456789012');
    expect(sanitizeSlotName('😀😀😀😀😀😀😀😀😀😀😀😀😀')).toBe('😀'.repeat(12));
    expect(ss.setSlotName(2, `  ${'a'.repeat(20)}  `)).toBe('a'.repeat(12));
  });

  it('empty / junk names restore the default without touching other slots', () => {
    const ss = new SaveSystem({});
    ss.setSlotName(1, '主存档');
    ss.setSlotName(2, '副存档');
    expect(ss.setSlotName(1, '   ')).toBe('槽位 1');
    expect(ss.slotName(1)).toBe('槽位 1');
    expect(ss.slotName(2)).toBe('副存档'); // other slots untouched
    expect(ss.setSlotName(2, '<>')).toBe('槽位 2');
    expect(storage.getItem(SLOT_NAMES_KEY)).toBeNull();
    // clearing the last custom name removes the key entirely
    storage.setItem(SLOT_NAMES_KEY, JSON.stringify({ 2: '临时' }));
    expect(ss.setSlotName(2, null)).toBe('槽位 2');
    expect(ss.setSlotName(3, undefined)).toBe('槽位 3');
    expect(storage.getItem(SLOT_NAMES_KEY)).toBeNull();
  });

  it('invalid slot ids fall back to slot 1 safely', () => {
    const ss = new SaveSystem({});
    ss.setSlotName(1, '一号');
    for (const bad of [0, 4, -1, 1.5, 'x', '', null, undefined, NaN]) {
      expect(ss.slotName(bad)).toBe('一号');
    }
    expect(ss.setSlotName(0, '改')).toBe('改');
    expect(ss.slotName(1)).toBe('改');
    expect(ss.slotName(3)).toBe('槽位 3'); // still independent
    expect(JSON.parse(storage.getItem(SLOT_NAMES_KEY))).toEqual({ 1: '改' });
  });

  it('survives corrupt slot-name storage and unavailable localStorage', () => {
    const ss = new SaveSystem({});
    storage.setItem(SLOT_NAMES_KEY, '{"broken');
    expect(ss.slotName(1)).toBe('槽位 1');
    expect(ss.slotNames()).toEqual({ 1: '槽位 1', 2: '槽位 2', 3: '槽位 3' });

    // non-object payloads are ignored
    storage.setItem(SLOT_NAMES_KEY, '["x"]');
    expect(ss.slotName(1)).toBe('槽位 1');
    storage.setItem(SLOT_NAMES_KEY, 'null');
    expect(ss.slotName(1)).toBe('槽位 1');

    // stored names are re-sanitized + only valid slots kept
    storage.setItem(SLOT_NAMES_KEY, JSON.stringify({ 1: '<b>脏</b>', 2: 42, 3: '  ', 9: '越界' }));
    expect(ss.slotNames()).toEqual({ 1: 'b脏/b', 2: '42', 3: '槽位 3' });

    storage.fail = true;
    expect(ss.slotName(1)).toBe('槽位 1');
    expect(ss.slotNames()).toEqual({ 1: '槽位 1', 2: '槽位 2', 3: '槽位 3' });
    expect(ss.setSlotName(1, '不可用')).toBe('不可用'); // returns the sanitized name, never throws
    expect(ss.slotName(1)).toBe('槽位 1');
  });

  it('keeps slot names across switching / resetting slots and importing saves', () => {
    const eco = new Economy();
    const game = {
      economy: eco,
      state: 'MENU',
      settings: {},
      progression: { level: 1 },
      collectibles: { sync() {} },
      races: { reset() {} },
      pauseMenu: { hide() {} },
      menus: { close() {} },
      menu: { sync() {} },
      _syncSettingsUI() {},
      startRun() {},
    };
    const ss = new SaveSystem(game);
    eco.addCoins(50);
    ss.setSlotName(1, '一号世界');
    ss.setSlotName(2, '二号世界');
    expect(ss.switchSlot(2).ok).toBe(true);
    expect(ss.slotName(1)).toBe('一号世界');
    expect(ss.slotName(2)).toBe('二号世界');
    eco.resetAll();
    expect(ss.slotName(2)).toBe('二号世界');
    ss.importString(JSON.stringify(ss.exportObject()));
    expect(ss.slotName(2)).toBe('二号世界');
    eco.setSlot(1);
    expect(ss.slotName(1)).toBe('一号世界');
    expect(eco.exportProfile().slotNames).toBeUndefined(); // names are local UI metadata, not part of the profile
  });

  it('download filename carries the active slot number and sanitized custom name', () => {
    const eco = new Economy();
    const ss = new SaveSystem({ economy: eco, state: 'MENU' });
    expect(ss.download()).toBe('pelican-city-ride-slot1-save.json');
    ss.setSlotName(1, '海风 / 存档');
    const fn = ss.download();
    expect(fn).toBe('pelican-city-ride-slot1-海风-存档.json');
    expect(fn.endsWith('.json')).toBe(true);
    expect(fn).not.toMatch(/[\\/:*?"<>|]/);
    eco.setSlot(2);
    ss.setSlotName(2, '二号世界');
    expect(ss.download()).toBe('pelican-city-ride-slot2-二号世界.json');
    expect(slotFileSegment('  ')).toBe('save');
    expect(slotFileSegment('../a\\b:c')).toBe('abc');
  });
});
