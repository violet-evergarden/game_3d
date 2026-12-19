/**
 * Pelican City Ride 4.2 — 城市章节「城市新星」主线任务链.
 *
 * Six sequential chapters tie the existing systems together (bikes, missions,
 * jobs, chests, races, stunts, collection, carnival, exploration). Every goal
 * reads from the persisted profile so progress survives reloads, and the logic
 * is pure (no THREE / DOM) so it can be unit-tested directly in Node.
 */
const G = (key, label, target) => ({ key, label, target });

/** Landmark ids written to stats.visits by Game._updateVisits (plus the 4.2 carnival). */
export const LANDMARK_KEYS = ['park', 'court', 'cinema', 'police', 'arcade', 'beach', 'pier', 'lighthouse', 'tunnel', 'harbor', 'carnival'];

export const CHAPTERS = [
  {
    id: 'ch_newbie',
    title: '新手上路',
    subtitle: '从步行到骑行，迈出城市第一步',
    titleReward: '城市新人',
    goals: [
      G('bikeDist', '骑自行车累计行驶 50 米', 50),
      G('missionCount', '完成 1 个城市任务', 1),
      G('level', '角色等级达到 Lv.2', 2),
    ],
    reward: { coins: 80, xp: 40, sp: 0 },
    color: '#4ade80',
  },
  {
    id: 'ch_worker',
    title: '城市打工人',
    subtitle: '接单赚钱、寻宝探路，做一个勤快的港城居民',
    titleReward: '街头打工人',
    goals: [
      G('jobsDone', '完成 2 单职业工作（出租车 / 快递）', 2),
      G('chests', '打开 1 个隐藏宝箱', 1),
      G('discovered', '发现 8 个十字路口或环城入口', 8),
    ],
    reward: { coins: 120, xp: 60, sp: 0 },
    color: '#38bdf8',
  },
  {
    id: 'ch_rider',
    title: '单车好手',
    subtitle: '换上新座驾，在坡道与空中秀出你的特技',
    titleReward: '单车骑士',
    goals: [
      G('bikesOwned', '拥有 3 种不同的自行车', 3),
      G('airTime', '骑自行车腾空累计 8 秒', 8),
      G('stunts', '完成 3 次空中特技动作', 3),
    ],
    reward: { coins: 150, xp: 80, sp: 0 },
    color: '#a78bfa',
  },
  {
    id: 'ch_racer',
    title: '竞速新星',
    subtitle: '报名正式比赛，把奖杯和引擎轰鸣一起带回家',
    titleReward: '竞速新星',
    goals: [
      G('racesRun', '参加 1 场正式比赛', 1),
      G('racesWon', '赢得 1 场正式比赛', 1),
      G('driveDist', '驾车累计行驶 500 米', 500),
    ],
    reward: { coins: 200, xp: 100, sp: 1 },
    color: '#f97316',
  },
  {
    id: 'ch_collector',
    title: '城市收藏家',
    subtitle: '纪念品、隐藏座驾与满满一墙的成就徽章',
    titleReward: '城市收藏家',
    goals: [
      G('souvenirs', '收集 3 件城市纪念品', 3),
      G('specialVehicles', '发现 1 辆特殊载具', 1),
      G('achievements', '解锁 10 项城市成就', 10),
    ],
    reward: { coins: 260, xp: 130, sp: 0 },
    color: '#facc15',
  },
  {
    id: 'ch_legend',
    title: '港城传说',
    subtitle: '等级、赛场与地标全面开花，成为真正的城市传奇',
    titleReward: '港城传说',
    goals: [
      G('level', '角色等级达到 Lv.8', 8),
      G('raceKinds', '在 3 种不同类型的比赛中夺冠', 3),
      G('landmarks', '到访 6 处不同地标（含海滨嘉年华）', 6),
    ],
    reward: { coins: 400, xp: 250, sp: 2 },
    color: '#f472b6',
  },
];

export const CHAPTER_BY_ID = Object.fromEntries(CHAPTERS.map((c) => [c.id, c]));

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Number of discovered crossroads / ring gates (numeric keys in stats.visits). */
export function discoveredCount(profile) {
  const visits = profile?.stats?.visits || {};
  return Object.keys(visits).filter((k) => /^\d+$/.test(k) && visits[k]).length;
}

/** Number of distinct landmark kinds visited (park, beach, carnival, …). */
export function landmarkCount(profile) {
  const visits = profile?.stats?.visits || {};
  return LANDMARK_KEYS.filter((k) => visits[k]).length;
}

export function unlockedAchievementCount(profile) {
  const a = profile?.achievements || {};
  return Object.values(a).filter((r) => r && r.unlocked).length;
}

/** Current value of a chapter goal metric for the given profile. */
export function goalValue(key, profile) {
  const p = profile || {};
  const s = p.stats || {};
  const r = p.records || {};
  switch (key) {
    case 'bikeDist': return num(r.bikeDist);
    case 'driveDist': return num(r.driveDist);
    case 'airTime': return num(r.airTime);
    case 'missionCount': return num(s.missionCount);
    case 'level': return num(p.progression?.level || 1);
    case 'jobsDone': return num(s.taxiFares) + num(s.deliveries);
    case 'chests': return num(s.chests);
    case 'discovered': return discoveredCount(p);
    case 'bikesOwned': return (p.bikes?.owned || []).length;
    case 'stunts': return num(s.stunts);
    case 'racesRun': return num(s.racesRun);
    case 'racesWon': return num(s.racesWon);
    case 'souvenirs': return num(s.souvenirs);
    case 'specialVehicles': return Object.keys(p.collection?.specialVehicles || {}).length;
    case 'achievements': return unlockedAchievementCount(p);
    case 'raceKinds': {
      const wins = s.raceWins || {};
      return Object.keys(wins).filter((k) => num(wins[k]) > 0).length;
    }
    case 'landmarks': return landmarkCount(p);
    default: return 0;
  }
}

/** Per-goal progress + overall completion for one chapter. */
export function chapterProgress(def, profile) {
  const goals = def.goals.map((g) => {
    const value = goalValue(g.key, profile);
    return { ...g, value: Math.min(value, g.target), raw: value, done: value >= g.target };
  });
  return { goals, complete: goals.every((g) => g.done), doneGoals: goals.filter((g) => g.done).length, totalGoals: goals.length };
}

/**
 * Sequential chapter status for the profile:
 *   currentIndex  index of the first uncompleted chapter (CHAPTERS.length when all done)
 *   list          [{ def, completed, current, progress }]
 */
export function chapterStatus(profile) {
  const completed = profile?.chapters?.completed || {};
  const list = [];
  let currentIndex = CHAPTERS.length;
  for (let i = 0; i < CHAPTERS.length; i++) {
    const def = CHAPTERS[i];
    const done = Boolean(completed[def.id]);
    if (!done && currentIndex === CHAPTERS.length) currentIndex = i;
    list.push({ def, completed: done, current: false, progress: chapterProgress(def, profile) });
  }
  if (currentIndex < CHAPTERS.length) list[currentIndex].current = true;
  const doneCount = list.filter((it) => it.completed).length;
  return {
    list,
    currentIndex,
    current: currentIndex < CHAPTERS.length ? CHAPTERS[currentIndex] : null,
    doneCount,
    total: CHAPTERS.length,
    allDone: doneCount >= CHAPTERS.length,
    title: profile?.chapters?.title || '',
  };
}

export class ChaptersManager {
  constructor(game) {
    this.game = game;
    this.eco = game.economy;
    this.log = [];
    this._t = 0;
    this._cd = 0;
  }

  get data() { return this.eco.data.chapters || (this.eco.data.chapters = { completed: {}, title: '' }); }

  status() { return chapterStatus(this.eco.data); }

  current() { return this.status().current; }

  /**
   * Evaluate the current chapter and complete it when every goal is met.
   * Returns { def, reward, index, doneCount } or null.
   */
  check() {
    const st = this.status();
    const cur = st.current;
    if (!cur) return null;
    const prog = st.list[st.currentIndex].progress;
    if (!prog.complete) return null;
    const g = this.game;
    const eco = this.eco;
    const idx = st.currentIndex;
    const data = this.data;
    data.completed[cur.id] = { index: idx, t: Math.round((g.elapsed || 0) * 10) / 10, at: Date.now() };
    data.title = cur.titleReward;
    const reward = cur.reward || { coins: 0, xp: 0, sp: 0 };
    if (reward.coins > 0) eco.addCoins(reward.coins);
    if (reward.sp > 0) eco.data.progression.skillPoints = (eco.data.progression.skillPoints || 0) + reward.sp;
    eco.save();
    const doneCount = idx + 1;
    this.log.push({ id: cur.id, title: cur.title, at: Date.now() });
    if (this.log.length > 20) this.log.shift();
    g.hud?.toast({
      title: `章节完成：${cur.title} · ${cur.titleReward}`,
      sub: `奖励 +¥${reward.coins}${reward.xp ? ` · +${reward.xp} EXP` : ''}${reward.sp ? ` · 技能点 +${reward.sp}` : ''} · 头衔已佩戴`,
      icon: 'trophy', variant: 'golden', duration: 3400,
    });
    g.audio?.sfxMissionComplete?.();
    if (g.effects && g.player) {
      g.effects.ring?.(g._v.hit.set(g.player.x, (g.player.groundY || 0) + 1.2, g.player.z), [0xffe066, 0xff9a3c, 0xffffff], 2.8, 18);
      g.effects.confetti?.(g._v.hit.set(g.player.x, (g.player.groundY || 0) + 1.4, g.player.z), [0xffd447, 0xff9a3c, 0x7be8ff, 0xffffff, 0xff8fb8]);
    }
    g.lastHappyT = g.elapsed;
    g.achievements?.notify('chapter', 1);
    if (reward.xp > 0) g.addXp?.(reward.xp, 'chapter');
    return { def: cur, reward, index: idx, doneCount };
  }

  update(dt) {
    if (this._cd > 0) this._cd = Math.max(0, this._cd - dt);
    this._t -= dt;
    if (this._t > 0) return;
    this._t = 0.4;
    if (this._cd > 0) return;
    const res = this.check();
    if (res) this._cd = 1.3; // space out chained chapter toasts
  }

  /** Force-check every ready chapter now (tests / after importing a save). */
  flush() {
    const done = [];
    for (let i = 0; i < CHAPTERS.length + 1; i++) {
      const res = this.check();
      if (!res) break;
      done.push(res);
    }
    return done;
  }
}
