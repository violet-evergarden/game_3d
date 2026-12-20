import { describe, it, expect } from 'vitest';
import { Progression, SKILL_TREE, SKILL_BY_ID, xpForLevel, xpProgress } from '../../src/game/Progression.js';
import { defaultProfile, MAX_LEVEL } from '../../src/game/saveData.js';

function makeEco() {
  const eco = {
    data: defaultProfile(),
    saves: 0,
    save() { this.saves++; },
  };
  return eco;
}

describe('Progression', () => {
  it('XP curve is monotonic and positive', () => {
    let prev = 0;
    for (let lv = 1; lv <= 12; lv++) {
      const need = xpForLevel(lv);
      expect(need).toBeGreaterThan(prev);
      prev = need;
    }
    expect(xpProgress(1, 35).frac).toBeCloseTo(0.5, 5);
    expect(xpProgress(MAX_LEVEL, 0).text).toBe('MAX');
  });

  it('addXp levels up, rolls leftover XP and grants skill points', () => {
    const eco = makeEco();
    const p = new Progression(eco);
    const levels = p.addXp(xpForLevel(1) + 10);
    expect(levels).toEqual([2]);
    expect(p.level).toBe(2);
    expect(p.xp).toBe(10);
    expect(p.skillPoints).toBe(1);
    // huge amount can grant multiple levels
    const more = p.addXp(5000);
    expect(more.length).toBeGreaterThan(2);
    expect(p.level).toBe(more[more.length - 1]);
    expect(p.skillPoints).toBe(1 + more.length);
  });

  it('caps at MAX_LEVEL', () => {
    const eco = makeEco();
    const p = new Progression(eco);
    p.addXp(10_000_000);
    expect(p.level).toBe(MAX_LEVEL);
    expect(p.xp).toBe(0);
    expect(p.addXp(100)).toEqual([]);
  });

  it('skills respect prerequisites, costs and max levels', () => {
    const eco = makeEco();
    const p = new Progression(eco);
    expect(p.unlock('run').ok).toBe(false); // no skill points
    p.grantSkillPoints(10);
    const r1 = p.unlock('run');
    expect(r1.ok).toBe(true);
    expect(p.skillLevel('run')).toBe(1);
    expect(p.skillPoints).toBe(9);
    expect(p.mods().runSpeedMul).toBeCloseTo(1.08, 5);
    // special skill requires prerequisite (and then character level 2)
    expect(p.unlockRequirement('doubleJump')).toMatch(/跳跃能力/);
    expect(p.unlock('doubleJump').ok).toBe(false);
    p.unlock('jump');
    expect(p.unlockRequirement('doubleJump')).toMatch(/Lv\.2/);
    expect(p.unlock('doubleJump').ok).toBe(false);
    p.data.level = 4;
    expect(p.unlock('doubleJump').ok).toBe(true);
    expect(p.mods().doubleJump).toBe(true);
    expect(p.unlock('doubleJump').ok).toBe(false); // max level 1
    // second wind: needs vitality lv1
    expect(p.unlockRequirement('secondWind')).toMatch(/生命值/);
    p.unlock('vitality');
    expect(p.unlock('secondWind').ok).toBe(true);
    expect(p.mods().secondWind).toBe(true);
    // vitality raises max HP: +20 HP per level (100 base → 120 at Lv.1)
    expect(p.mods().maxHp).toBe(120);
    expect(p.mods().maxLives).toBeUndefined();
    // run to lv3 / maxed
    p.unlock('run'); p.unlock('run');
    expect(p.skillLevel('run')).toBe(3);
    expect(p.unlockRequirement('run')).toBe('已满级');
    expect(eco.saves).toBeGreaterThanOrEqual(5);
  });

  it('vitality skill grants +20 max HP per level (100 → 160 HP at Lv.3)', () => {
    const eco = makeEco();
    const p = new Progression(eco);
    expect(p.mods().maxHp).toBe(100);
    p.grantSkillPoints(5);
    expect(p.unlock('vitality').ok).toBe(true);
    expect(p.mods().maxHp).toBe(120);
    p.unlock('vitality');
    p.unlock('vitality');
    expect(p.skillLevel('vitality')).toBe(3);
    expect(p.mods().maxHp).toBe(160);
    expect(p.unlock('vitality').ok).toBe(false); // max level 3
    // skill copy references HP rather than hearts
    expect(SKILL_BY_ID.vitality.desc).toContain('+20 HP');
    expect(SKILL_BY_ID.vitality.perLevel).toBe('生命上限 +20 HP');
    expect(SKILL_BY_ID.secondWind.desc).toContain('1 点生命');
  });

  it('every skill in the tree has valid metadata', () => {
    const ids = SKILL_TREE.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of SKILL_TREE) {
      expect(SKILL_BY_ID[s.id]).toBe(s);
      expect(s.max).toBeGreaterThanOrEqual(1);
      expect(s.cost).toBeGreaterThanOrEqual(1);
      expect(s.name && s.desc && s.icon).toBeTruthy();
      for (const r of s.requires || []) expect(SKILL_BY_ID[r.id]).toBeTruthy();
    }
    const branches = new Set(SKILL_TREE.map((s) => s.branch));
    expect(branches.has('body') && branches.has('ride') && branches.has('drive') && branches.has('special')).toBe(true);
  });
});
