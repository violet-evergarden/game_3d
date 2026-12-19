import { describe, it, expect, beforeEach } from 'vitest';
import { Economy } from '../../src/game/Economy.js';
import { SAVE_KEY, BACKUP_KEY } from '../../src/game/saveData.js';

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
