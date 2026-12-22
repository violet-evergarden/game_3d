import { describe, it, expect } from 'vitest';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_RANKS,
  ACHIEVEMENT_POINTS_PER,
  achievementPoints,
  achievementRank,
} from '../../src/game/Achievements.js';
import {
  weekRangeLabel,
  weekRangeInfo,
  weeklyKeyForDay,
} from '../../src/game/WeeklyChallenge.js';

describe('4.17 weekly history date ranges', () => {
  it('weekRangeLabel formats regular ISO weeks as YYYY-MM-DD ~ YYYY-MM-DD', () => {
    expect(weekRangeLabel('2026-W52')).toBe('2026-12-21 ~ 2026-12-27');
    expect(weekRangeLabel('2026-W02')).toBe('2026-01-05 ~ 2026-01-11');
    expect(weekRangeLabel('2027-W01')).toBe('2027-01-04 ~ 2027-01-10');
    expect(weekRangeLabel('2024-W09')).toBe('2024-02-26 ~ 2024-03-03'); // leap day 02-29 inside
    expect(weekRangeLabel('2024-W01')).toBe('2024-01-01 ~ 2024-01-07');
  });

  it('handles ISO week-year boundaries (cross-year ranges, week 52/53)', () => {
    expect(weekRangeLabel('2026-W01')).toBe('2025-12-29 ~ 2026-01-04');
    expect(weekRangeLabel('2025-W01')).toBe('2024-12-30 ~ 2025-01-05');
    expect(weekRangeLabel('2025-W52')).toBe('2025-12-22 ~ 2025-12-28');
    expect(weekRangeLabel('2026-W53')).toBe('2026-12-28 ~ 2027-01-03'); // 2026 has 53 weeks
    expect(weekRangeLabel('2020-W53')).toBe('2020-12-28 ~ 2021-01-03'); // leap year with 53 weeks
    expect(weekRangeLabel('2027-W52')).toBe('2027-12-27 ~ 2028-01-02'); // cross-year week 52
  });

  it('weekRangeInfo matches weeklyKeyForDay for every day of the week (Mon → Sun)', () => {
    const keys = [
      '2024-W01', '2024-W09', '2024-W52',
      '2025-W01', '2025-W52',
      '2026-W01', '2026-W52', '2026-W53',
      '2027-W01',
    ];
    for (const key of keys) {
      const info = weekRangeInfo(key);
      expect(info).toBeTruthy();
      expect(info.label).toBe(`${info.startKey} ~ ${info.endKey}`);
      expect(info.label).toBe(weekRangeLabel(key));
      const start = new Date(`${info.startKey}T00:00:00Z`);
      const end = new Date(`${info.endKey}T00:00:00Z`);
      expect(start.getUTCDay()).toBe(1); // Monday
      expect(end.getUTCDay()).toBe(0); // Sunday
      expect(end.getTime() - start.getTime()).toBe(6 * 86400000);
      expect(weeklyKeyForDay(info.startKey)).toBe(key);
      expect(weeklyKeyForDay(info.endKey)).toBe(key);
      // every day in the range maps back to the same ISO week key
      for (let i = 0; i < 7; i++) {
        const d = new Date(start.getTime() + i * 86400000);
        const dayKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
        expect(weeklyKeyForDay(dayKey)).toBe(key);
      }
    }
  });

  it('falls back to — / null for malformed or non-existent week keys', () => {
    const badKeys = [
      '', 'bad', '2026-W00', '2026-W54', '2026-W1', '2026W01', '2026-w01', '2026-W01x', ' 2026-W01',
      '2025-W53', // 2025 has only 52 ISO weeks
      '2024-W53', // 2024 has only 52 ISO weeks
      '2021-W53', // 2021 has only 52 ISO weeks
      null, undefined, 42, {}, [], true,
    ];
    for (const bad of badKeys) {
      expect(weekRangeInfo(bad)).toBeNull();
      expect(weekRangeLabel(bad)).toBe('—');
    }
  });
});

describe('4.17 achievement points & medal ranks', () => {
  it('exposes the fixed rank ladder constants unchanged', () => {
    expect(ACHIEVEMENT_POINTS_PER).toBe(10);
    expect(ACHIEVEMENT_RANKS.map((r) => r.id)).toEqual(['rookie', 'bronze', 'silver', 'gold', 'platinum', 'legend']);
    expect(ACHIEVEMENT_RANKS.map((r) => r.label)).toEqual(['新手', '铜牌', '银牌', '金牌', '白金', '传奇']);
    expect(ACHIEVEMENT_RANKS.map((r) => r.min)).toEqual([0, 10, 30, 60, 90, 103]);
    expect(Object.isFrozen(ACHIEVEMENT_RANKS)).toBe(true);
    expect(ACHIEVEMENT_RANKS.every((r) => Object.isFrozen(r))).toBe(true);
  });

  it('achievementPoints awards 10 points per unlocked achievement', () => {
    expect(achievementPoints(0)).toBe(0);
    expect(achievementPoints(1)).toBe(10);
    expect(achievementPoints(15)).toBe(150);
    expect(achievementPoints(12.9)).toBe(120); // truncated to whole achievements
    expect(achievementPoints(ACHIEVEMENTS.length)).toBe(ACHIEVEMENTS.length * 10);
    expect(achievementPoints(103)).toBe(1030);
  });

  it('achievementPoints returns 0 for invalid / negative / non-finite input', () => {
    for (const bad of [-1, -100, -0.5, NaN, Infinity, -Infinity, '10', null, undefined, {}, [], true, false]) {
      expect(achievementPoints(bad)).toBe(0);
    }
  });

  it('achievementRank maps unlocked counts onto the 0 / 10 / 30 / 60 / 90 / 103 ladder', () => {
    expect(achievementRank(0)).toMatchObject({ id: 'rookie', label: '新手', min: 0, next: 10, progress01: 0, nextId: 'bronze', nextLabel: '铜牌' });
    expect(achievementRank(9)).toMatchObject({ id: 'rookie', label: '新手', min: 0, next: 10 });
    expect(achievementRank(9).progress01).toBeCloseTo(0.9, 5);

    expect(achievementRank(10)).toMatchObject({ id: 'bronze', label: '铜牌', min: 10, next: 30, progress01: 0, nextId: 'silver', nextLabel: '银牌' });
    expect(achievementRank(20)).toMatchObject({ id: 'bronze', min: 10, next: 30 });
    expect(achievementRank(20).progress01).toBeCloseTo(0.5, 5);
    expect(achievementRank(29)).toMatchObject({ id: 'bronze', min: 10, next: 30 });
    expect(achievementRank(29).progress01).toBeCloseTo(0.95, 5);

    expect(achievementRank(30)).toMatchObject({ id: 'silver', label: '银牌', min: 30, next: 60, progress01: 0, nextId: 'gold', nextLabel: '金牌' });
    expect(achievementRank(45).progress01).toBeCloseTo(0.5, 5);

    expect(achievementRank(60)).toMatchObject({ id: 'gold', label: '金牌', min: 60, next: 90, progress01: 0, nextId: 'platinum', nextLabel: '白金' });
    expect(achievementRank(75).progress01).toBeCloseTo(0.5, 5);

    expect(achievementRank(90)).toMatchObject({ id: 'platinum', label: '白金', min: 90, next: 103, progress01: 0, nextId: 'legend', nextLabel: '传奇' });
    expect(achievementRank(100).progress01).toBeCloseTo(10 / 13, 5);

    expect(achievementRank(103)).toEqual({
      id: 'legend', label: '传奇', min: 103, next: null, progress01: 1, nextId: null, nextLabel: null,
    });
    expect(achievementRank(200)).toEqual({
      id: 'legend', label: '传奇', min: 103, next: null, progress01: 1, nextId: null, nextLabel: null,
    });
  });

  it('achievementRank defaults the legend tier to ACHIEVEMENTS.length and honours an explicit total', () => {
    expect(achievementRank(102, ACHIEVEMENTS.length).id).toBe('platinum');
    expect(achievementRank(102, ACHIEVEMENTS.length).next).toBe(ACHIEVEMENTS.length);
    expect(achievementRank(ACHIEVEMENTS.length).id).toBe('legend');
    expect(achievementRank(99, 99)).toMatchObject({ id: 'legend', min: 99, next: null, progress01: 1 });
    expect(achievementRank(98, 99)).toMatchObject({ id: 'platinum', min: 90, next: 99 });
    expect(achievementRank(98, 99).progress01).toBeCloseTo(8 / 9, 5);
    // total smaller than fixed thresholds drops unreachable tiers so the ladder stays rising
    expect(achievementRank(49, 50)).toMatchObject({ id: 'silver', min: 30, next: 50, nextLabel: '传奇' });
    expect(achievementRank(50, 50)).toMatchObject({ id: 'legend', min: 50, next: null, progress01: 1 });
    // larger total extends only the legend tier
    expect(achievementRank(90, 120)).toMatchObject({ id: 'platinum', min: 90, next: 120 });
    expect(achievementRank(119, 120)).toMatchObject({ id: 'platinum', next: 120 });
    expect(achievementRank(120, 120)).toMatchObject({ id: 'legend', min: 120, next: null });
  });

  it('achievementRank is safe for invalid unlocked / total input', () => {
    for (const bad of [-5, NaN, Infinity, -Infinity, '10', null, undefined, {}, [], true]) {
      const r = achievementRank(bad);
      expect(r).toMatchObject({ id: 'rookie', label: '新手', min: 0, next: 10, progress01: 0 });
    }
    for (const badTotal of [0, -3, NaN, Infinity, -Infinity, '103', null, {}, []]) {
      expect(achievementRank(103, badTotal)).toMatchObject({ id: 'legend', min: 103, next: null });
      expect(achievementRank(10, badTotal)).toMatchObject({ id: 'bronze', min: 10, next: 30 });
    }
  });
});
