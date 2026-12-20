import { MAX_LEVEL } from './saveData.js';
import { PLAYER_MAX_HP, VITALITY_HP_PER_LEVEL } from './constants.js';

/**
 * Pelican City Ride 4.0 — character growth: XP, levels, skill points & skill tree.
 * Pure logic (operates on the Economy profile object, no THREE / DOM).
 */
export const SKILL_BRANCHES = {
  body: { label: '体魄', color: '#ff8a3c' },
  ride: { label: '骑行', color: '#22d3ee' },
  drive: { label: '驾驶', color: '#facc15' },
  special: { label: '特殊技能', color: '#c084fc' },
};

export const SKILL_TREE = [
  {
    id: 'run', branch: 'body', name: '奔跑速度', icon: 'bolt', max: 3, cost: 1,
    desc: '每级：步行速度 +8%，步行冲刺速度 +8%',
    perLevel: '步行 / 冲刺速度 +8%', requires: [],
  },
  {
    id: 'jump', branch: 'body', name: '跳跃能力', icon: 'arrowUp', max: 3, cost: 1,
    desc: '每级：跳跃初速度 +8%，空中前进速度 +4%',
    perLevel: '跳跃 +8% · 空中速度 +4%', requires: [],
  },
  {
    id: 'vitality', branch: 'body', name: '生命值', icon: 'heart', max: 3, cost: 1,
    desc: '每级：生命上限 +20 HP（立即回复 20 HP）',
    perLevel: '生命上限 +20 HP', requires: [],
  },
  {
    id: 'bike', branch: 'ride', name: '自行车操控', icon: 'bike', max: 3, cost: 1,
    desc: '每级：自行车转向 +7%、极速 / 冲刺速度 +5%、跳跃 +5%',
    perLevel: '转向 +7% · 极速 +5% · 跳跃 +5%', requires: [],
  },
  {
    id: 'drive', branch: 'drive', name: '汽车驾驶', icon: 'car', max: 3, cost: 1,
    desc: '每级：汽车极速 +5%、加速 +8%、转向 +5%，撞击损伤 -8%',
    perLevel: '极速 +5% · 加速 +8% · 损伤 -8%', requires: [],
  },
  {
    id: 'doubleJump', branch: 'special', name: '二段跳', icon: 'sparkles', max: 1, cost: 2,
    desc: '特殊技能：腾空后可再按一次空格 / 跳跃键完成二段跳',
    perLevel: '解锁空中二段跳', requires: [{ id: 'jump', level: 1 }], minLevel: 2,
  },
  {
    id: 'boostMaster', branch: 'special', name: '疾风冲刺', icon: 'bolt', max: 1, cost: 2,
    desc: '特殊技能：冲刺持续时间 +30%，冲刺冷却 -25%',
    perLevel: '冲刺更久、冷却更短', requires: [{ id: 'run', level: 1 }], minLevel: 2,
  },
  {
    id: 'secondWind', branch: 'special', name: '浴火重生', icon: 'shield', max: 1, cost: 3,
    desc: '特殊技能：每 60 秒一次，受到致命伤害时以 1 点生命存活并短暂无敌',
    perLevel: '致命伤害免疫（60 秒冷却）', requires: [{ id: 'vitality', level: 1 }], minLevel: 4,
  },
];

export const SKILL_BY_ID = Object.fromEntries(SKILL_TREE.map((s) => [s.id, s]));
export const SKILL_ORDER = SKILL_TREE.map((s) => s.id);

/** XP needed to advance from `level` to `level + 1`. */
export function xpForLevel(level) {
  const n = Math.max(1, Math.floor(level));
  return Math.round(70 + (n - 1) * 55 + Math.pow(Math.max(0, n - 1), 1.55) * 9);
}

export function xpProgress(level, xp) {
  if (level >= MAX_LEVEL) return { need: 0, frac: 1, text: 'MAX' };
  const need = xpForLevel(level);
  return { need, frac: Math.max(0, Math.min(1, xp / need)), text: `${Math.floor(xp)}/${need}` };
}

export class Progression {
  constructor(economy) {
    this.eco = economy;
  }

  get data() { return this.eco.data.progression; }
  get level() { return this.data.level || 1; }
  get xp() { return this.data.xp || 0; }
  get skillPoints() { return this.data.skillPoints || 0; }
  get maxLevel() { return MAX_LEVEL; }

  skillLevel(id) { return this.data.skills[id] || 0; }

  /**
   * Add XP; returns the list of levels gained (e.g. [3, 4]). Mutates the profile;
   * the caller (Game.addXp) persists and shows feedback.
   */
  addXp(amount) {
    const v = Math.max(0, Math.floor(Number(amount) || 0));
    if (!v) return [];
    const levels = [];
    if (this.level >= MAX_LEVEL) { this.data.xp = 0; return levels; }
    this.data.xp = (this.data.xp || 0) + v;
    while (this.level < MAX_LEVEL) {
      const need = xpForLevel(this.level);
      if (this.data.xp < need) break;
      this.data.xp -= need;
      this.data.level += 1;
      this.data.skillPoints = (this.data.skillPoints || 0) + 1;
      levels.push(this.data.level);
    }
    if (this.level >= MAX_LEVEL) this.data.xp = 0;
    return levels;
  }

  /** Why a skill cannot be unlocked right now (or null when it can). */
  unlockRequirement(id) {
    const def = SKILL_BY_ID[id];
    if (!def) return '没有这个技能';
    const lv = this.skillLevel(id);
    if (lv >= def.max) return '已满级';
    for (const req of def.requires || []) {
      if (this.skillLevel(req.id) < req.level) {
        const rd = SKILL_BY_ID[req.id];
        return `需要「${rd?.name || req.id}」达到 ${req.level} 级`;
      }
    }
    if (def.minLevel && this.level < def.minLevel) return `需要角色等级 Lv.${def.minLevel}`;
    const cost = def.cost * (lv + 1 <= def.max ? 1 : 1); // every step costs `cost` points
    if (this.skillPoints < cost) return `技能点不足（需要 ${cost} 点，当前 ${this.skillPoints} 点）`;
    return null;
  }

  canUnlock(id) { return this.unlockRequirement(id) === null; }

  unlock(id) {
    const reason = this.unlockRequirement(id);
    if (reason) return { ok: false, reason };
    const def = SKILL_BY_ID[id];
    this.data.skillPoints -= def.cost;
    this.data.skills[id] = this.skillLevel(id) + 1;
    this.eco.data.stats.skillsUnlocked = (this.eco.data.stats.skillsUnlocked || 0) + 1;
    this.eco.save();
    return { ok: true, skill: def, level: this.data.skills[id] };
  }

  /** Add bonus skill points (e.g. from achievements). */
  grantSkillPoints(n) {
    const v = Math.max(0, Math.floor(n));
    if (!v) return 0;
    this.data.skillPoints = (this.data.skillPoints || 0) + v;
    return v;
  }

  /** Effective gameplay modifiers derived from unlocked skills. */
  mods() {
    const lv = (id) => this.skillLevel(id);
    const run = lv('run'), jump = lv('jump'), vit = lv('vitality'), bike = lv('bike'), drive = lv('drive');
    return {
      runSpeedMul: 1 + run * 0.08,
      footBoostMul: 1 + run * 0.08,
      jumpMul: 1 + jump * 0.08,
      airMul: 1 + jump * 0.04,
      maxHp: PLAYER_MAX_HP + vit * VITALITY_HP_PER_LEVEL,
      bikeTurnMul: 1 + bike * 0.07,
      bikeSpeedMul: 1 + bike * 0.05,
      bikeJumpMul: 1 + bike * 0.05,
      driveTopMul: 1 + drive * 0.05,
      driveAccelMul: 1 + drive * 0.08,
      driveTurnMul: 1 + drive * 0.05,
      driveDamageMul: 1 - drive * 0.08,
      driveFuelMul: 1 - drive * 0.06,
      doubleJump: lv('doubleJump') > 0,
      boostDurMul: lv('boostMaster') > 0 ? 1.3 : 1,
      boostCdMul: lv('boostMaster') > 0 ? 0.75 : 1,
      secondWind: lv('secondWind') > 0,
    };
  }
}
