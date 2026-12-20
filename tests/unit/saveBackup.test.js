import { describe, it, expect, beforeEach } from 'vitest';
import { Economy } from '../../src/game/Economy.js';
import { SAVE_KEY, BACKUP_KEY, slotSaveKey, slotBackupKey } from '../../src/game/saveData.js';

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

describe('save backup & restore (4.2)', () => {
  it('seeds a backup on first save and restores from it when the main save is corrupted', () => {
    const eco = new Economy();
    eco.addCoins(130); // fresh profile 500 → 630, first save seeds backup
    expect(storage.getItem(SAVE_KEY)).toBeTruthy();
    expect(storage.getItem(BACKUP_KEY)).toBeTruthy();
    // simulate a corrupted main save
    storage.setItem(SAVE_KEY, '{"coins": 999, broken');
    const eco2 = new Economy();
    expect(eco2.restoredFromBackup).toBe(true);
    expect(eco2.coins).toBe(630);
    expect(eco2.data.saveVersion).toBe(4);
    // main save was repaired from the backup
    expect(JSON.parse(storage.getItem(SAVE_KEY)).coins).toBe(630);
  });

  it('falls back to defaults when both main and backup are corrupt', () => {
    storage.setItem(SAVE_KEY, 'not json');
    storage.setItem(BACKUP_KEY, 'nope');
    const eco = new Economy();
    expect(eco.restoredFromBackup).toBe(false);
    expect(eco.coins).toBe(500);
  });

  it('snapshots the session-start save on boot and keeps it while the session progresses', () => {
    const first = new Economy();
    first.addCoins(100); // 600
    // next boot: backup = the save loaded at startup
    const session = new Economy();
    expect(JSON.parse(storage.getItem(BACKUP_KEY)).coins).toBe(600);
    session.addCoins(250); // 850 saved to main; backup stays at 600
    expect(JSON.parse(storage.getItem(SAVE_KEY)).coins).toBe(850);
    expect(JSON.parse(storage.getItem(BACKUP_KEY)).coins).toBe(600);
    // manual backup refreshes the snapshot
    expect(session.backupNow()).toBe(true);
    expect(JSON.parse(storage.getItem(BACKUP_KEY)).coins).toBe(850);
    expect(session.backupInfo()).toMatchObject({ coins: 850, level: 1, missions: 0, achievements: 0 });
  });

  it('importProfile snapshots the previous profile so a bad import can be undone', () => {
    const eco = new Economy();
    eco.addCoins(300); // 800
    eco.save();
    eco.importProfile({ ...eco.exportProfile(), coins: 42 });
    expect(eco.coins).toBe(42);
    const restored = eco.restoreBackup();
    expect(restored.coins).toBe(800);
    expect(JSON.parse(storage.getItem(SAVE_KEY)).coins).toBe(800);
    expect(eco.restoredFromBackup).toBe(true);
  });

  it('resetAll snapshots the profile before wiping it and restoreBackup brings it back', () => {
    const eco = new Economy();
    eco.addCoins(200); // 700
    eco.save();
    eco.resetAll();
    expect(eco.coins).toBe(500);
    const restored = eco.restoreBackup();
    expect(restored.coins).toBe(700);
  });

  it('backupInfo and restoreBackup handle missing / invalid backups gracefully', () => {
    const eco = new Economy();
    expect(eco.backupInfo()).toBeNull();
    expect(eco.restoreBackup()).toBeNull();
    storage.setItem(BACKUP_KEY, '{"not":"a profile"}');
    expect(eco.backupInfo()).toBeNull();
    expect(eco.restoreBackup()).toBeNull();
  });

  it('works when localStorage is unavailable', () => {
    storage.fail = true;
    const eco = new Economy();
    expect(eco.backupNow()).toBe(false);
    expect(eco.backupInfo()).toBeNull();
    expect(eco.restoreBackup()).toBeNull();
    expect(eco.storageOk).toBe(false);
  });
});

describe('backup rotation & multiple backup slots (4.4)', () => {
  /** Build [latest, _2, _3] = [900, 800, 700] on slot 1. */
  function seedThreeBackups() {
    const eco = new Economy();
    eco.addCoins(100); // 600 → first save seeds backup 600
    eco.addCoins(100); // 700
    eco.backupNow(); // latest 700, _2 600
    eco.addCoins(100); // 800
    eco.backupNow(); // latest 800, _2 700, _3 600
    eco.addCoins(100); // 900
    eco.backupNow(); // latest 900, _2 800, _3 700 (600 evicted)
    return eco;
  }

  it('rotates latest → _2 → _3, keeps at most 3 and skips exact duplicates', () => {
    const eco = seedThreeBackups();
    expect(eco.backupList().map((b) => [b.index, b.coins])).toEqual([[0, 900], [1, 800], [2, 700]]);
    expect(JSON.parse(storage.getItem(BACKUP_KEY)).coins).toBe(900);
    expect(JSON.parse(storage.getItem(`${BACKUP_KEY}_2`)).coins).toBe(800);
    expect(JSON.parse(storage.getItem(`${BACKUP_KEY}_3`)).coins).toBe(700);
    expect(eco.backupList()).toHaveLength(3);
    expect(eco.backupInfo()).toMatchObject({ coins: 900, level: 1, missions: 0, achievements: 0 });
    expect(eco.backupInfo().bytes).toBeGreaterThan(0);

    // backing up again with identical content does not rotate or duplicate
    const before = storage.getItem(BACKUP_KEY);
    const before2 = storage.getItem(`${BACKUP_KEY}_2`);
    expect(eco.backupNow()).toBe(true);
    expect(storage.getItem(BACKUP_KEY)).toBe(before);
    expect(storage.getItem(`${BACKUP_KEY}_2`)).toBe(before2);
    expect(eco.backupList().map((b) => b.coins)).toEqual([900, 800, 700]);

    // restoring an older backup and backing it up again dedupes the repeated content
    expect(eco.restoreBackup(1).coins).toBe(800);
    expect(eco.backupNow()).toBe(true);
    expect(eco.backupList().map((b) => [b.index, b.coins])).toEqual([[0, 800], [1, 900], [2, 700]]);
  });

  it('restoreBackup(index) restores the selected backup, newest = 0', () => {
    const eco = seedThreeBackups();
    expect(eco.restoreBackup(2).coins).toBe(700);
    expect(eco.coins).toBe(700);
    expect(eco.restoredFromBackup).toBe(true);
    expect(eco.migratedFrom).toBeNull();
    expect(JSON.parse(storage.getItem(SAVE_KEY)).coins).toBe(700);
    expect(eco.backupList().map((b) => b.coins)).toEqual([900, 800, 700]); // backups untouched

    expect(eco.restoreBackup(1).coins).toBe(800);
    expect(eco.restoreBackup(0).coins).toBe(900);
    expect(eco.backupInfo()).toMatchObject({ coins: 900 });
    expect(eco.restoreBackup(3)).toBeNull();
    expect(eco.restoreBackup(-1)).toBeNull();
    expect(eco.restoreBackup('nope')).toBeNull();
    expect(eco.coins).toBe(900); // failed restores leave the live profile untouched
  });

  it('corrupt main save falls back to older backups newest → oldest', () => {
    const eco = seedThreeBackups();
    // newest backup corrupt → boots from _2 (800)
    storage.setItem(BACKUP_KEY, '{"coins": 9, broken');
    storage.setItem(SAVE_KEY, 'broken main');
    const eco2 = new Economy();
    expect(eco2.restoredFromBackup).toBe(true);
    expect(eco2.coins).toBe(800);
    expect(JSON.parse(storage.getItem(SAVE_KEY)).coins).toBe(800);
    expect(eco2.backupInfo()).toBeNull(); // newest backup itself is corrupt
    expect(eco2.backupList().map((b) => [b.index, b.coins])).toEqual([[1, 800], [2, 700]]);

    // newest and _2 corrupt → boots from _3 (700)
    storage.setItem(SAVE_KEY, 'broken main');
    storage.setItem(`${BACKUP_KEY}_2`, 'also broken');
    const eco3 = new Economy();
    expect(eco3.restoredFromBackup).toBe(true);
    expect(eco3.coins).toBe(700);
    expect(JSON.parse(storage.getItem(SAVE_KEY)).coins).toBe(700);
    expect(eco3.backupList().map((b) => [b.index, b.coins])).toEqual([[2, 700]]);

    // everything corrupt → clean defaults
    storage.setItem(SAVE_KEY, 'broken main');
    storage.setItem(`${BACKUP_KEY}_3`, 'broken too');
    const eco4 = new Economy();
    expect(eco4.restoredFromBackup).toBe(false);
    expect(eco4.coins).toBe(500);
  });

  it('importProfile and resetAll rotate the previous profile into the backup history', () => {
    const eco = new Economy();
    eco.addCoins(100); // 600 (seeded as latest backup)
    eco.importProfile({ ...eco.exportProfile(), coins: 42 });
    expect(eco.coins).toBe(42);
    expect(eco.backupList().map((b) => b.coins)).toEqual([600]);

    eco.restoreBackup(0); // back to 600
    eco.addCoins(50); // 650
    eco.resetAll(); // snapshot 650, reset main to defaults
    expect(eco.coins).toBe(500);
    expect(eco.backupList().map((b) => b.coins)).toEqual([650, 600]);

    eco.addCoins(300); // 800
    eco.importProfile({ ...eco.exportProfile(), coins: 7 });
    expect(eco.coins).toBe(7);
    expect(eco.backupList().map((b) => [b.index, b.coins])).toEqual([[0, 800], [1, 650], [2, 600]]);
    expect(eco.restoreBackup(0).coins).toBe(800);
    expect(eco.restoreBackup(1).coins).toBe(650);
    expect(eco.restoreBackup(2).coins).toBe(600);
  });

  it('keeps backup histories isolated per slot', () => {
    const eco = new Economy();
    eco.addCoins(100); // slot 1 main 600, backup 600
    eco.setSlot(2);
    eco.addCoins(200); // slot 2 main 700, backup 700
    eco.addCoins(10); // slot 2 main 710, backup stays 700
    expect(eco.backupInfo()).toMatchObject({ coins: 700 });
    expect(eco.backupList()).toHaveLength(1);
    expect(JSON.parse(storage.getItem(BACKUP_KEY)).coins).toBe(600);
    expect(JSON.parse(storage.getItem(slotBackupKey(2, 0))).coins).toBe(700);
    expect(JSON.parse(storage.getItem(slotSaveKey(2))).coins).toBe(710);

    // restoring a slot-2 backup only touches slot 2
    expect(eco.restoreBackup().coins).toBe(700);
    expect(JSON.parse(storage.getItem(slotSaveKey(2))).coins).toBe(700);
    expect(JSON.parse(storage.getItem(SAVE_KEY)).coins).toBe(600);

    // back on slot 1, its own save and backup history are intact
    eco.setSlot(1);
    expect(eco.coins).toBe(600);
    expect(eco.backupInfo()).toMatchObject({ coins: 600 });
    eco.addCoins(30); // 630
    expect(eco.restoreBackup().coins).toBe(600);
  });
});
