import { describe, it, expect } from 'vitest';
import {
  CHAPTERS, CHAPTER_BY_ID, CHALLENGE_CHAPTER,
  goalValue, chapterProgress, chapterStatus, ChaptersManager,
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
    effects: {
      ringCalls: [], confettiCalls: [],
      ring(...a) { this.ringCalls.push(a); },
      confetti(...a) { this.confettiCalls.push(a); },
    },
    _v: { hit: { set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } } },
    achievements: { events: [], notify(e, v) { this.events.push([e, v]); } },
    xpEvents: [],
    addXp(n, source = '') { g.xp = (g.xp || 0) + n; g.xpEvents.push([n, source]); },
    lastHappyT: 0,
  };
  return { g, p, eco };
}

function satisfyChapter(p, id) {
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
}

function satisfyChallenge(p) {
  p.progression.level = Math.max(p.progression.level || 1, 15);
  p.stats.racesWon = Math.max(p.stats.racesWon || 0, 6);
  p.stats.stunts = Math.max(p.stats.stunts || 0, 25);
  p.stats.carnivalRides = Math.max(p.stats.carnivalRides || 0, 5);
}

describe('post-game challenge chapter 港城传奇 · 挑战周目 (4.5)', () => {
  it('exposes CHALLENGE_CHAPTER metadata & goals using existing metrics, without touching the 6 main chapters', () => {
    expect(CHALLENGE_CHAPTER.id).toBe('ch_legend_plus');
    expect(CHALLENGE_CHAPTER.title).toBe('传奇挑战');
    expect(CHALLENGE_CHAPTER.subtitle).toBeTruthy();
    expect(CHALLENGE_CHAPTER.titleReward).toBe('港城传奇');
    expect(CHALLENGE_CHAPTER.color).toMatch(/^#/);
    expect(CHALLENGE_CHAPTER.reward).toEqual({ coins: 800, xp: 500, sp: 2 });
    expect(CHALLENGE_CHAPTER.goals.map((g) => [g.key, g.target])).toEqual([
      ['level', 15],
      ['racesWon', 6],
      ['stunts', 25],
      ['carnivalRides', 5],
    ]);
    for (const g of CHALLENGE_CHAPTER.goals) {
      expect(g.key && g.label).toBeTruthy();
      expect(g.label).toContain(String(g.target));
      // every goal key is supported by goalValue()
      expect(goalValue(g.key, defaultProfile())).toBe(g.key === 'level' ? 1 : 0);
    }
    // main chapter exports keep their original semantics (6 chapters, no challenge inside)
    expect(CHAPTERS.length).toBe(6);
    expect(CHAPTERS.map((c) => c.id)).not.toContain(CHALLENGE_CHAPTER.id);
    expect(CHAPTER_BY_ID[CHALLENGE_CHAPTER.id]).toBeUndefined();
    expect(new Set(CHAPTERS.map((c) => c.titleReward)).has(CHALLENGE_CHAPTER.titleReward)).toBe(false);

    // carnivalRides reads stats.carnivalRides (incremented by Carnival.endRide)
    const p = defaultProfile();
    expect(goalValue('racesWon', p)).toBe(0);
    expect(goalValue('stunts', p)).toBe(0);
    expect(goalValue('carnivalRides', p)).toBe(0);
    p.stats.carnivalRides = 3;
    expect(goalValue('carnivalRides', p)).toBe(3);
    let prog = chapterProgress(CHALLENGE_CHAPTER, p);
    expect(prog.complete).toBe(false);
    expect(prog.totalGoals).toBe(4);
    expect(prog.doneGoals).toBe(0);
    expect(prog.goals.find((g) => g.key === 'carnivalRides')).toMatchObject({ value: 3, raw: 3, done: false });
    p.stats.carnivalRides = 99;
    prog = chapterProgress(CHALLENGE_CHAPTER, p);
    expect(prog.goals.find((g) => g.key === 'carnivalRides')).toMatchObject({ value: 5, raw: 99, done: true });
  });

  it('does not complete the challenge before all 6 main chapters, even when its goals are met', () => {
    const { g, p } = makeGame();
    const mgr = new ChaptersManager(g);
    satisfyChallenge(p);
    let st = chapterStatus(p);
    expect(st.challenge.available).toBe(false);
    expect(st.challenge.current).toBe(false);
    expect(st.challenge.completed).toBe(false);
    expect(st.challenge.progress.complete).toBe(true);
    expect(st.challengeDone).toBe(false);
    expect(st.allCleared).toBe(false);
    expect(mgr.check()).toBeNull();

    // satisfy the first 4 main chapters only (ch_collector blocks ch_legend)
    for (const id of ['ch_newbie', 'ch_worker', 'ch_rider', 'ch_racer']) satisfyChapter(p, id);
    satisfyChallenge(p); // restore challenge counters overwritten above
    const done = mgr.flush();
    expect(done.map((d) => d.def.id)).toEqual(['ch_newbie', 'ch_worker', 'ch_rider', 'ch_racer']);
    expect(p.chapters.completed[CHALLENGE_CHAPTER.id]).toBeUndefined();
    st = mgr.status();
    expect(st.doneCount).toBe(4);
    expect(st.allDone).toBe(false);
    expect(st.challenge.available).toBe(false);
    expect(st.challenge.current).toBe(false);
    expect(st.challengeDone).toBe(false);
    expect(st.allCleared).toBe(false);
    expect(mgr.check()).toBeNull();
    expect(mgr.flush()).toEqual([]);
  });

  it('reports challenge status flags before/after main completion and after challenge completion', () => {
    const { g, p } = makeGame();
    const mgr = new ChaptersManager(g);
    let st = chapterStatus(p);
    expect(st.challenge.def).toBe(CHALLENGE_CHAPTER);
    expect(st.challenge).toMatchObject({ completed: false, available: false, current: false });
    expect(st.challenge.progress.goals.length).toBe(4);
    expect(st.challengeDone).toBe(false);
    expect(st.allCleared).toBe(false);

    // finish the 6 main chapters (level 8 / racesWon 1 / stunts 3 / carnivalRides 0 → challenge not met)
    for (const c of CHAPTERS) satisfyChapter(p, c.id);
    expect(mgr.flush().length).toBe(6);
    st = mgr.status();
    expect(st.allDone).toBe(true);
    expect(st.current).toBeNull();
    expect(st.list.length).toBe(6);
    expect(st.doneCount).toBe(6);
    expect(st.challenge.available).toBe(true);
    expect(st.challenge.current).toBe(true);
    expect(st.challenge.completed).toBe(false);
    expect(st.challenge.progress.complete).toBe(false);
    expect(st.challengeDone).toBe(false);
    expect(st.allCleared).toBe(false);

    satisfyChallenge(p);
    const res = mgr.flush();
    expect(res.length).toBe(1);
    expect(res[0].def).toBe(CHALLENGE_CHAPTER);
    expect(res[0].challenge).toBe(true);
    st = mgr.status();
    expect(st.allDone).toBe(true);
    expect(st.current).toBeNull();
    expect(st.doneCount).toBe(6);
    expect(st.challenge.available).toBe(true);
    expect(st.challenge.current).toBe(false);
    expect(st.challenge.completed).toBe(true);
    expect(st.challengeDone).toBe(true);
    expect(st.allCleared).toBe(true);

    // defensive: a profile with a challenge entry but unfinished main chapters stays locked
    const p2 = defaultProfile();
    p2.chapters.completed[CHALLENGE_CHAPTER.id] = { index: 6 };
    const st2 = chapterStatus(p2);
    expect(st2.challenge.completed).toBe(true);
    expect(st2.challengeDone).toBe(true);
    expect(st2.challenge.available).toBe(false);
    expect(st2.challenge.current).toBe(false);
    expect(st2.allCleared).toBe(false);
  });

  it('flush() completes remaining main chapters then the challenge in one call, awarding coins/SP/XP/title', () => {
    const { g, p, eco } = makeGame();
    const mgr = new ChaptersManager(g);
    for (const c of CHAPTERS) satisfyChapter(p, c.id);
    satisfyChallenge(p);
    const mainCoins = CHAPTERS.reduce((n, c) => n + c.reward.coins, 0);
    const mainXp = CHAPTERS.reduce((n, c) => n + c.reward.xp, 0);

    const done = mgr.flush();
    expect(done.map((d) => d.def.id)).toEqual([...CHAPTERS.map((c) => c.id), CHALLENGE_CHAPTER.id]);
    const res = done[6];
    expect(res.def).toBe(CHALLENGE_CHAPTER);
    expect(res.challenge).toBe(true);
    expect(res.index).toBe(6);
    expect(res.doneCount).toBe(7);
    expect(res.reward).toEqual({ coins: 800, xp: 500, sp: 2 });

    expect(p.chapters.completed[CHALLENGE_CHAPTER.id]).toMatchObject({ index: 6, t: 42.5 });
    expect(typeof p.chapters.completed[CHALLENGE_CHAPTER.id].at).toBe('number');
    expect(p.chapters.title).toBe('港城传奇');
    expect(p.coins).toBe(500 + mainCoins + 800);
    expect(g.xp).toBe(mainXp + 500);
    expect(g.xpEvents[g.xpEvents.length - 1]).toEqual([500, 'challenge']);
    expect(p.progression.skillPoints).toBe(3 + 2); // ch_racer 1 + ch_legend 2 + challenge 2
    expect(eco.saves).toBeGreaterThan(0);

    expect(mgr.log.length).toBe(7);
    expect(mgr.log[6]).toMatchObject({ id: 'ch_legend_plus', title: '传奇挑战', challenge: true });

    const toast = g.hud.toasts[g.hud.toasts.length - 1];
    expect(toast.title).toBe('挑战完成：传奇挑战 · 港城传奇');
    expect(toast.sub).toContain('+¥800');
    expect(toast.sub).toContain('+500 EXP');
    expect(toast.sub).toContain('技能点 +2');
    expect(g.audio.complete).toBe(7);
    expect(g.effects.ringCalls.length).toBe(7);
    expect(g.effects.confettiCalls.length).toBe(7);
    expect(g.lastHappyT).toBe(42.5);

    expect(g.achievements.events.filter(([e, v]) => e === 'chapter' && v === 1).length).toBe(7);
    expect(g.achievements.events.filter(([e, v]) => e === 'challengeDone' && v === 1).length).toBe(1);

    const st = mgr.status();
    expect(st.challengeDone).toBe(true);
    expect(st.allCleared).toBe(true);
  });

  it('challenge completion is idempotent (second flush/check/update do nothing)', () => {
    const { g, p } = makeGame();
    const mgr = new ChaptersManager(g);
    for (const c of CHAPTERS) satisfyChapter(p, c.id);
    satisfyChallenge(p);
    expect(mgr.flush().length).toBe(7);
    const coinsAfter = p.coins;
    const xpAfter = g.xp;
    const spAfter = p.progression.skillPoints;
    const eventsAfter = g.achievements.events.length;
    const toastsAfter = g.hud.toasts.length;
    const entry = p.chapters.completed[CHALLENGE_CHAPTER.id];

    expect(mgr.flush()).toEqual([]);
    expect(mgr.check()).toBeNull();
    for (let i = 0; i < 10; i++) mgr.update(0.1);
    expect(p.coins).toBe(coinsAfter);
    expect(g.xp).toBe(xpAfter);
    expect(p.progression.skillPoints).toBe(spAfter);
    expect(g.achievements.events.length).toBe(eventsAfter);
    expect(g.hud.toasts.length).toBe(toastsAfter);
    expect(p.chapters.completed[CHALLENGE_CHAPTER.id]).toBe(entry);
    expect(mgr.log.length).toBe(7);
    expect(mgr.status().allCleared).toBe(true);
  });

  it('update() throttles and spaces out the main→challenge chain', () => {
    const { g, p } = makeGame();
    const mgr = new ChaptersManager(g);
    CHAPTERS.slice(0, 5).forEach((c, i) => { p.chapters.completed[c.id] = { index: i }; });
    satisfyChapter(p, 'ch_legend');
    satisfyChallenge(p);
    mgr.update(0.1); // completes ch_legend (last main chapter)
    expect(mgr.status().doneCount).toBe(6);
    expect(mgr.status().challengeDone).toBe(false);
    mgr.update(0.2); // poll timer not elapsed yet
    mgr.update(0.5); // cooldown still active after ch_legend
    expect(mgr.status().challengeDone).toBe(false);
    for (let i = 0; i < 30; i++) mgr.update(0.1);
    const st = mgr.status();
    expect(st.challengeDone).toBe(true);
    expect(st.allCleared).toBe(true);
    expect(p.chapters.completed[CHALLENGE_CHAPTER.id]).toMatchObject({ index: 6, t: 42.5 });
    expect(p.chapters.title).toBe('港城传奇');
  });

  it('update() completes a pending challenge when all main chapters are already done', () => {
    const { g, p } = makeGame();
    const mgr = new ChaptersManager(g);
    CHAPTERS.forEach((c, i) => { p.chapters.completed[c.id] = { index: i }; });
    p.chapters.title = '港城传说';
    satisfyChallenge(p);
    mgr.update(0.05);
    const st = mgr.status();
    expect(st.challengeDone).toBe(true);
    expect(st.allCleared).toBe(true);
    expect(p.chapters.title).toBe('港城传奇');
    expect(p.coins).toBe(500 + 800);
    const coins = p.coins;
    for (let i = 0; i < 20; i++) mgr.update(0.1);
    expect(p.coins).toBe(coins);
  });
});
