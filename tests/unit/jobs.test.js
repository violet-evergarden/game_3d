import { describe, it, expect } from 'vitest';
import { JOBS, TAXI_DROPS, DELIVERY_SPOTS } from '../../src/game/JobsManager.js';
import { ACHIEVEMENTS, ACHIEVEMENT_BY_ID, ACH_CATEGORIES } from '../../src/game/Achievements.js';
import { defaultProfile, defaultStats, migrateProfile } from '../../src/game/saveData.js';

describe('city jobs (4.1)', () => {
  it('defines the taxi driver and delivery jobs with metadata', () => {
    expect(Object.keys(JOBS).sort()).toEqual(['delivery', 'taxi']);
    for (const def of Object.values(JOBS)) {
      expect(def.name && def.desc && def.hint).toBeTruthy();
      expect(def.icon).toBeTruthy();
      expect(def.color).toMatch(/^#/);
    }
  });

  it('taxi drop-offs and delivery spots are unique and in bounds', () => {
    expect(TAXI_DROPS.length).toBeGreaterThanOrEqual(10);
    expect(DELIVERY_SPOTS.length).toBeGreaterThanOrEqual(8);
    const all = [...TAXI_DROPS, ...DELIVERY_SPOTS];
    expect(new Set(TAXI_DROPS.map((d) => d.id)).size).toBe(TAXI_DROPS.length);
    expect(new Set(DELIVERY_SPOTS.map((d) => d.id)).size).toBe(DELIVERY_SPOTS.length);
    for (const s of all) {
      expect(s.name).toBeTruthy();
      expect(s.r).toBeGreaterThan(4);
      expect(Math.abs(s.x)).toBeLessThan(350);
      expect(Math.abs(s.z)).toBeLessThan(350);
    }
  });

  it('adds 5 job achievements in a dedicated category', () => {
    expect(ACH_CATEGORIES.job).toBeTruthy();
    const jobs = ACHIEVEMENTS.filter((a) => a.cat === 'job');
    expect(jobs.length).toBe(5);
    const events = jobs.map((a) => a.event).sort();
    expect(events).toEqual(['deliveryCombo', 'deliveryDone', 'deliveryDone', 'taxiFare', 'taxiFare']);
    expect(ACHIEVEMENT_BY_ID.job_combo5.metric).toBe('max');
    expect(ACHIEVEMENT_BY_ID.job_taxi8.reward.sp).toBe(1);
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(60);
  });

  it('job stats are part of the save defaults and migrate cleanly from old saves', () => {
    const st = defaultStats();
    expect(st).toMatchObject({ taxiFares: 0, taxiEarned: 0, deliveries: 0, deliveryEarned: 0, bestCombo: 0 });
    const migrated = migrateProfile({ coins: 100, stats: { fish: 3 }, saveVersion: 4 });
    expect(migrated.stats.taxiFares).toBe(0);
    expect(migrated.stats.deliveries).toBe(0);
    expect(migrated.stats.fish).toBe(3);
    expect(defaultProfile().stats.bestCombo).toBe(0);
  });
});
