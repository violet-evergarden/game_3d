import { describe, it, expect } from 'vitest';
import { RACES, RACE_BY_ID, raceReward, rankAtFinish } from '../../src/game/RaceManager.js';
import { ACHIEVEMENTS } from '../../src/game/Achievements.js';

describe('race definitions & pure helpers', () => {
  it('defines the 6 required races with opponents, timing and rewards', () => {
    expect(RACES).toHaveLength(6);
    expect(RACES.map((r) => r.id)).toEqual(['ring_circuit', 'city_sprint', 'bike_stunt', 'car_grand_prix', 'police_chase', 'obstacle_rush']);
    for (const r of RACES) {
      expect(RACE_BY_ID[r.id]).toBe(r);
      expect(r.name && r.desc).toBeTruthy();
      expect(['any', 'bike', 'car']).toContain(r.req);
      expect(['bike', 'car']).toContain(r.rivals);
      expect(r.rivalCount).toBeGreaterThanOrEqual(2);
      expect(r.cps.length).toBeGreaterThanOrEqual(8);
      expect(r.timeLimit).toBeGreaterThan(30);
      expect(r.reward).toBeGreaterThan(0);
      expect(r.xp).toBeGreaterThan(0);
      expect(Number.isFinite(r.start.x) && Number.isFinite(r.start.z) && Number.isFinite(r.start.yaw)).toBe(true);
    }
    const byReq = Object.fromEntries(RACES.map((r) => [r.id, r.req]));
    expect(byReq.bike_stunt).toBe('bike');
    expect(byReq.car_grand_prix).toBe('car');
    expect(byReq.police_chase).toBe('car');
    expect(RACE_BY_ID.police_chase.wanted).toBeGreaterThanOrEqual(2);
    expect(RACE_BY_ID.obstacle_rush.obstacles).toBe(true);
  });

  it('every race route has non-trivial, well-spaced legs', () => {
    for (const r of RACES) {
      let prev = r.start;
      for (const cp of r.cps) {
        const d = Math.hypot(cp.x - prev.x, cp.z - prev.z);
        expect(d).toBeGreaterThan(r.id === 'bike_stunt' ? 3.5 : 10);
        expect(cp.r).toBeGreaterThan(2);
        prev = cp;
      }
    }
  });

  it('raceReward decreases with finishing position', () => {
    const def = RACE_BY_ID.car_grand_prix;
    const r1 = raceReward(def, 1), r2 = raceReward(def, 2), r3 = raceReward(def, 3), r4 = raceReward(def, 4);
    expect(r1).toEqual({ coins: def.reward, xp: def.xp });
    expect(r2.coins).toBeLessThan(r1.coins); expect(r2.coins).toBeGreaterThan(r3.coins); expect(r3.coins).toBeGreaterThan(r4.coins);
    expect(r2.xp).toBeLessThan(r1.xp);
  });

  it('rankAtFinish counts rivals who already finished', () => {
    expect(rankAtFinish([{ finished: false }, { finished: false }, { finished: false }])).toBe(1);
    expect(rankAtFinish([{ finished: true }, { finished: false }, { finished: true }])).toBe(3);
    expect(rankAtFinish([{ finished: true }, { finished: true }])).toBe(3);
  });

  it('race-related achievements exist for finishes, wins and variety', () => {
    const evs = ACHIEVEMENTS.map((a) => a.event);
    expect(evs).toContain('raceFinish');
    expect(evs).toContain('raceWin');
    expect(evs).toContain('raceKinds');
  });
});
