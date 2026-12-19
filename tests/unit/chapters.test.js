import { describe, it, expect } from 'vitest';
import {
  CHAPTERS, CHAPTER_BY_ID, LANDMARK_KEYS,
  goalValue, chapterProgress, chapterStatus, discoveredCount, landmarkCount,
  unlockedAchievementCount, ChaptersManager,
} from '../../src/game/Chapters.js';
import { defaultProfile } from '../../src/game/saveData.js';

function makeGame() {
  const p = defaultProfile();
  const eco = {
    data: p,
    saves: 0,
    save() { this.saves++; },
    addCoins(n) { p.coins += n; },
  };
  const g = {
    economy: eco,
    elapsed: 42.5,
    player: { x: 0, z: 0, groundY: 0.2 },
    hud: { toasts: [], toast(o) { this.toasts.push(o); } },
    audio: { complete: 0, sfxMissionComplete() { this.complete++; } },
    effects: { ring() {}, confetti() {} },
    _v: { hit: { set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } } },
    achievements: { events: [], notify(e, v) { this.events.push([e, v]); } },
    addXp(n) { g.xp = (g.xp || 0) + n; },
    lastHappyT: 0,
  };
  return { g, p, eco };
}

function satisfyChapter(p, id) {
  const def = CHAPTER_BY_ID[id];
  if (id === 'ch_newbie') {
    p.records.bikeDist = 80;
    p.stats.missionCount = 1;
    p.progression.level = 2;
  } else if (id === 'ch_worker') {
    p.stats.taxiFares = 1;
    p.stats.deliveries = 1;
    p.stats.chests = 1;
    for (let i = 0; i < 8; i++) p.stats.visits[i] = true;
  } else if (id === 'ch_rider') {
    p.bikes.owned = ['standard', 'road', 'bmx'];
    p.records.airTime = 9;
    p.stats.stunts = 3;
  } else if (id === 'ch_racer') {
    p.stats.racesRun = 1;
    p.stats.racesWon = 1;
    p.records.driveDist = 600;
  } else if (id === 'ch_collector') {
    p.stats.souvenirs = 3;
    p.collection.specialVehicles.golden_bike = true;
    for (let i = 0; i < 10; i++) p.achievements[`a${i}`] = { unlocked: true, progress: 1 };
  } else if (id === 'ch_legend') {
    p.progression.level = 8;
    p.stats.raceWins = { ring_circuit: 1, city_sprint: 1, bike_stunt: 1 };
    for (const k of ['park', 'beach', 'pier', 'carnival', 'harbor', 'lighthouse']) p.stats.visits[k] = true;
  }
  return def;
}

describe('city chapters (4.2)', () => {
  it('defines 6 sequential chapters with 3 goals, rewards and titles', () => {
    expect(CHAPTERS.length).toBe(6);
    expect(new Set(CHAPTERS.map((c) => c.id)).size).toBe(6);
    expect(new Set(CHAPTERS.map((c) => c.titleReward)).size).toBe(6);
    for (const c of CHAPTERS) {
      expect(CHAPTER_BY_ID[c.id]).toBe(c);
      expect(c.title && c.subtitle && c.titleReward).toBeTruthy();
      expect(c.goals.length).toBeGreaterThanOrEqual(3);
      expect(c.reward.coins).toBeGreaterThan(0);
      expect(c.reward.xp).toBeGreaterThan(0);
      expect(c.color).toMatch(/^#/);
      for (const g of c.goals) {
        expect(g.key && g.label).toBeTruthy();
        expect(g.target).toBeGreaterThan(0);
        expect(goalValue(g.key, defaultProfile())).toBe(['level', 'bikesOwned'].includes(g.key) ? 1 : 0);
      }
    }
  });

  it('computes goal metrics from the persisted profile', () => {
    const p = defaultProfile();
    expect(discoveredCount(p)).toBe(0);
    expect(landmarkCount(p)).toBe(0);
    expect(unlockedAchievementCount(p)).toBe(0);
    p.stats.visits = { 0: true, 5: true, 12: true, park: true, beach: true, harbor: true, tunnel: true, cinema: true };
    expect(discoveredCount(p)).toBe(3);
    expect(landmarkCount(p)).toBe(5); // park, beach, harbor, tunnel, cinema
    p.stats.taxiFares = 2;
    p.stats.deliveries = 3;
    expect(goalValue('jobsDone', p)).toBe(5);
    p.stats.raceWins = { a: 1, b: 0, c: 2 };
    expect(goalValue('raceKinds', p)).toBe(2);
    p.collection.specialVehicles = { classic_sedan: true, golden_bike: true };
    expect(goalValue('specialVehicles', p)).toBe(2);
    p.achievements = { x: { unlocked: true }, y: { unlocked: false }, z: { unlocked: true } };
    expect(goalValue('achievements', p)).toBe(2);
    expect(LANDMARK_KEYS).toContain('carnival');
  });

  it('reports sequential status: only the first incomplete chapter is current', () => {
    const p = defaultProfile();
    let st = chapterStatus(p);
    expect(st.currentIndex).toBe(0);
    expect(st.current.id).toBe('ch_newbie');
    expect(st.doneCount).toBe(0);
    expect(st.list[0].current).toBe(true);
    // even when chapter 2 goals are met, chapter 1 still has to be completed first
    satisfyChapter(p, 'ch_worker');
    st = chapterStatus(p);
    expect(st.current.id).toBe('ch_newbie');
    expect(st.list[1].progress.complete).toBe(true);
    expect(st.list[1].current).toBe(false);
    p.chapters.completed.ch_newbie = { index: 0 };
    st = chapterStatus(p);
    expect(st.current.id).toBe('ch_worker');
    expect(st.list[0].completed).toBe(true);
    expect(st.list[1].current).toBe(true);
  });

  it('completes a chapter when goals are met: coins, title, save, XP, achievement notify', () => {
    const { g, p, eco } = makeGame();
    const mgr = new ChaptersManager(g);
    expect(mgr.check()).toBeNull();
    satisfyChapter(p, 'ch_newbie');
    const prog = chapterProgress(CHAPTER_BY_ID.ch_newbie, p);
    expect(prog.complete).toBe(true);
    expect(prog.doneGoals).toBe(3);
    const coins0 = p.coins;
    const res = mgr.check();
    expect(res).toBeTruthy();
    expect(res.def.id).toBe('ch_newbie');
    expect(res.index).toBe(0);
    expect(res.doneCount).toBe(1);
    expect(p.chapters.title).toBe('城市新人');
    expect(p.chapters.completed.ch_newbie).toMatchObject({ index: 0, t: 42.5 });
    expect(p.coins).toBe(coins0 + 80);
    expect(g.xp).toBe(40);
    expect(eco.saves).toBeGreaterThan(0);
    expect(g.achievements.events).toContainEqual(['chapter', 1]);
    expect(g.hud.toasts[0].title).toMatch(/章节完成/);
    expect(mgr.log.length).toBe(1);
    expect(mgr.check()).toBeNull(); // ch2 goals not met yet
  });

  it('flush() chains every satisfied chapter in order and finishes the story', () => {
    const { g, p } = makeGame();
    const mgr = new ChaptersManager(g);
    for (const c of CHAPTERS) satisfyChapter(p, c.id);
    // level 8 & race wins set by ch_legend also satisfy earlier chapters' checks
    const done = mgr.flush();
    expect(done.map((d) => d.def.id)).toEqual(CHAPTERS.map((c) => c.id));
    const st = mgr.status();
    expect(st.allDone).toBe(true);
    expect(st.current).toBeNull();
    expect(st.doneCount).toBe(6);
    expect(p.chapters.title).toBe('港城传说');
    const totalCoins = CHAPTERS.reduce((n, c) => n + c.reward.coins, 0);
    const totalXp = CHAPTERS.reduce((n, c) => n + c.reward.xp, 0);
    expect(p.coins).toBe(500 + totalCoins);
    expect(g.xp).toBe(totalXp);
    expect(p.progression.skillPoints).toBe(3); // ch_racer 1 + ch_legend 2
    expect(g.achievements.events.filter(([e]) => e === 'chapter').length).toBe(6);
    expect(mgr.flush()).toEqual([]);
  });

  it('update() is throttled and spaces out chained completions', () => {
    const { g, p } = makeGame();
    const mgr = new ChaptersManager(g);
    satisfyChapter(p, 'ch_newbie');
    satisfyChapter(p, 'ch_worker');
    mgr.update(0.1);
    expect(mgr.status().doneCount).toBe(1);
    mgr.update(0.2); // poll timer not elapsed yet
    expect(mgr.status().doneCount).toBe(1);
    mgr.update(0.5); // cooldown still active
    expect(mgr.status().doneCount).toBe(1);
    for (let i = 0; i < 30; i++) mgr.update(0.1);
    expect(mgr.status().doneCount).toBe(2);
  });
});
