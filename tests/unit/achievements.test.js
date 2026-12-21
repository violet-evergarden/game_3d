import { describe, it, expect } from 'vitest';
import { ACHIEVEMENTS, ACHIEVEMENT_BY_ID, ACH_CATEGORIES, AchievementsManager, advanceProgress } from '../../src/game/Achievements.js';
import { defaultProfile } from '../../src/game/saveData.js';

function makeManager() {
  const eco = {
    data: defaultProfile(),
    addCoins(n) { this.data.coins += n; return n; },
    save() { this.saves = (this.saves || 0) + 1; },
  };
  const game = { economy: eco, elapsed: 12.3, xp: 0, addXp(n) { this.xp += n; return n; }, unlocked: [], onAchievementUnlocked(def) { this.unlocked.push(def.id); } };
  const mgr = new AchievementsManager(game);
  return { mgr, eco, game };
}

describe('achievements', () => {
  it('defines at least 30 achievements across all required categories', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(30);
    expect(Object.keys(ACH_CATEGORIES)).toEqual(expect.arrayContaining(['explore', 'drive', 'combat', 'collect', 'mission', 'hidden']));
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const def of ACHIEVEMENTS) {
      expect(ACHIEVEMENT_BY_ID[def.id]).toBe(def);
      expect(def.name && def.desc && def.event).toBeTruthy();
      expect(def.target).toBeGreaterThan(0);
      expect(def.reward.coins).toBeGreaterThanOrEqual(0);
      expect(['sum', 'max', 'flag']).toContain(def.metric);
    }
    const hidden = ACHIEVEMENTS.filter((a) => a.hidden);
    expect(hidden.length).toBeGreaterThanOrEqual(3);
    for (const cat of ['explore', 'drive', 'combat', 'collect', 'mission', 'hidden']) {
      expect(ACHIEVEMENTS.filter((a) => a.cat === cat).length).toBeGreaterThanOrEqual(5);
    }
  });

  it('advanceProgress handles sum / max / flag metrics', () => {
    const sum = { metric: 'sum', target: 10 };
    const max = { metric: 'max', target: 10 };
    const flag = { metric: 'flag', target: 1 };
    expect(advanceProgress(sum, 0, 4)).toBe(4);
    expect(advanceProgress(sum, 8, 5)).toBe(10); // clamped to target
    expect(advanceProgress(max, 5, 3)).toBe(5);
    expect(advanceProgress(max, 5, 9)).toBe(9);
    expect(advanceProgress(flag, 0, 1)).toBe(1);
    expect(advanceProgress(flag, 0, 0)).toBe(0);
  });

  it('notify accumulates progress, unlocks once and grants rewards', () => {
    const { mgr, eco, game } = makeManager();
    const def = ACHIEVEMENT_BY_ID.exp_street; // walkDist 100
    mgr.notify('walkDist', 40);
    expect(mgr.isUnlocked(def.id)).toBe(false);
    expect(mgr.progressOf(def.id)).toBe(40);
    mgr.notify('walkDist', 70);
    expect(mgr.isUnlocked(def.id)).toBe(true);
    const coinsAfter = eco.data.coins;
    expect(coinsAfter).toBe(500 + def.reward.coins);
    expect(game.xp).toBe(def.reward.xp);
    expect(game.unlocked).toEqual([def.id]);
    // firing again must not double reward
    mgr.notify('walkDist', 500);
    expect(eco.data.coins).toBe(coinsAfter);
    expect(game.unlocked).toEqual([def.id]);
  });

  it('max-metric achievements keep the highest value', () => {
    const { mgr } = makeManager();
    mgr.notify('wanted', 2);
    mgr.notify('wanted', 1);
    expect(mgr.progressOf('cmb_wanted3')).toBe(2);
    mgr.notify('wanted', 3);
    expect(mgr.isUnlocked('cmb_wanted3')).toBe(true);
    expect(mgr.isUnlocked('cmb_wanted1')).toBe(true);
  });

  it('achievement with bonus skill point adds it to the profile', () => {
    const { mgr, eco } = makeManager();
    const def = ACHIEVEMENT_BY_ID.exp_cross53;
    expect(def.reward.sp).toBe(1);
    mgr.notify('visited', 53);
    expect(mgr.isUnlocked(def.id)).toBe(true);
    expect(eco.data.progression.skillPoints).toBe(1);
  });

  it('summary counts unlocked achievements per category', () => {
    const { mgr } = makeManager();
    mgr.notify('ko', 1);
    const sum = mgr.summary();
    expect(sum.unlocked).toBeGreaterThanOrEqual(1);
    expect(sum.total).toBe(ACHIEVEMENTS.length);
    expect(sum.cats.combat.unlocked).toBe(1);
    expect(sum.cats.combat.total).toBe(ACHIEVEMENTS.filter((a) => a.cat === 'combat').length);
  });

  it('polled metrics in update() unlock economy-derived achievements', () => {
    const { mgr, eco } = makeManager();
    eco.data.stats.spent = 5000;
    eco.data.progression.level = 5;
    eco.data.owned = [{ id: 1, type: 'sedan' }, { id: 2, type: 'sport' }, { id: 3, type: 'suv' }];
    mgr.update(1);
    expect(mgr.isUnlocked('hid_spender')).toBe(true);
    expect(mgr.isUnlocked('mis_level5')).toBe(true);
    expect(mgr.isUnlocked('drv_cars3')).toBe(true);
  });

  it('4.8: adds 8 achievements (total 92) wired to slingshot / armory / shield / stunt / carnival events', () => {
    const expected = [
      ['cmb_sling1', 'combat', 'koSlingshot', 1],
      ['cmb_sling10', 'combat', 'koSlingshot', 10],
      ['cmb_all_weapons', 'combat', 'weaponBuy', 5],
      ['cmb_shield100', 'combat', 'shieldAbsorb', 100],
      ['st_challenge_3', 'stunt', 'stuntChallenge', 3],
      ['st_challenge_all', 'stunt', 'stuntChallengeAll', 1],
      ['fun_draw10', 'fun', 'carnivalDraw', 10],
      ['fun_ring_perfect', 'fun', 'ringTossPerfect3', 1],
    ];
    for (const [id, cat, event, target] of expected) {
      const def = ACHIEVEMENT_BY_ID[id];
      expect(def).toBeTruthy();
      expect(def.cat).toBe(cat);
      expect(def.event).toBe(event);
      expect(def.target).toBe(target);
    }
    expect(ACHIEVEMENTS.length).toBe(103);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'combat').length).toBe(21);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'stunt').length).toBe(15);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'fun').length).toBe(10);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'story').length).toBe(3);

    const { mgr } = makeManager();
    mgr.notify('koSlingshot', 1);
    expect(mgr.isUnlocked('cmb_sling1')).toBe(true);
    expect(mgr.progressOf('cmb_sling10')).toBe(1);
    for (let i = 0; i < 4; i++) mgr.notify('weaponBuy', 1);
    expect(mgr.isUnlocked('cmb_armory')).toBe(true);
    expect(mgr.isUnlocked('cmb_all_weapons')).toBe(false); // 4.10: 5 buyable weapons
    mgr.notify('weaponBuy', 1);
    expect(mgr.isUnlocked('cmb_all_weapons')).toBe(true);
    mgr.notify('shieldAbsorb', 60);
    expect(mgr.progressOf('cmb_shield100')).toBe(60);
    mgr.notify('shieldAbsorb', 40);
    expect(mgr.isUnlocked('cmb_shield100')).toBe(true);
    mgr.notify('stuntChallenge', 1); mgr.notify('stuntChallenge', 1); mgr.notify('stuntChallenge', 1);
    expect(mgr.isUnlocked('st_challenge_3')).toBe(true);
    mgr.notify('stuntChallengeAll', 1);
    expect(mgr.isUnlocked('st_challenge_all')).toBe(true);
    for (let i = 0; i < 9; i++) mgr.notify('carnivalDraw', 1);
    expect(mgr.isUnlocked('fun_draw10')).toBe(false);
    mgr.notify('carnivalDraw', 1);
    expect(mgr.isUnlocked('fun_draw10')).toBe(true);
    expect(mgr.isUnlocked('fun_ring_perfect')).toBe(false);
    mgr.notify('ringTossPerfect3', 1);
    expect(mgr.isUnlocked('fun_ring_perfect')).toBe(true);
  });

  it('4.9: adds 3 combat achievements (total 95) for weapon upgrades & five-star escape', () => {
    const expected = [
      ['cmb_wpn_up1', 'combat', 'weaponUpgrade', 1],
      ['cmb_wpn_up9', 'combat', 'weaponUpgrade', 9],
      ['cmb_escape5star', 'combat', 'escaped5', 1],
    ];
    for (const [id, cat, event, target] of expected) {
      const def = ACHIEVEMENT_BY_ID[id];
      expect(def).toBeTruthy();
      expect(def.cat).toBe(cat);
      expect(def.event).toBe(event);
      expect(def.target).toBe(target);
    }
    expect(ACHIEVEMENT_BY_ID.cmb_wpn_up9.reward.sp).toBe(1);
    expect(ACHIEVEMENT_BY_ID.cmb_escape5star.reward.sp).toBe(1);
    expect(ACHIEVEMENTS.length).toBe(103);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'combat').length).toBe(21);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'stunt').length).toBe(15);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'fun').length).toBe(10);

    const { mgr } = makeManager();
    expect(mgr.isUnlocked('cmb_wpn_up1')).toBe(false);
    mgr.notify('weaponUpgrade', 1);
    expect(mgr.isUnlocked('cmb_wpn_up1')).toBe(true);
    expect(mgr.progressOf('cmb_wpn_up9')).toBe(1);
    for (let i = 0; i < 7; i++) mgr.notify('weaponUpgrade', 1);
    expect(mgr.isUnlocked('cmb_wpn_up9')).toBe(false);
    mgr.notify('weaponUpgrade', 1);
    expect(mgr.isUnlocked('cmb_wpn_up9')).toBe(true);
    expect(mgr.isUnlocked('cmb_escape5star')).toBe(false);
    mgr.notify('escaped5', 1);
    expect(mgr.isUnlocked('cmb_escape5star')).toBe(true);
  });

  it('4.10: adds 4 achievements (total 99) for boomerang KOs & daily stunt challenges', () => {
    const expected = [
      ['cmb_boom1', 'combat', 'koBoomerang', 1],
      ['cmb_boom10', 'combat', 'koBoomerang', 10],
      ['st_daily1', 'stunt', 'dailyChallenge', 1],
      ['st_daily7', 'stunt', 'dailyChallenge', 7],
    ];
    for (const [id, cat, event, target] of expected) {
      const def = ACHIEVEMENT_BY_ID[id];
      expect(def).toBeTruthy();
      expect(def.cat).toBe(cat);
      expect(def.event).toBe(event);
      expect(def.target).toBe(target);
    }
    expect(ACHIEVEMENT_BY_ID.cmb_all_weapons.target).toBe(5);
    expect(ACHIEVEMENT_BY_ID.st_daily7.reward.sp).toBe(1);
    expect(ACHIEVEMENTS.length).toBe(103);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'combat').length).toBe(21);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'stunt').length).toBe(15);

    const { mgr } = makeManager();
    mgr.notify('koBoomerang', 1);
    expect(mgr.isUnlocked('cmb_boom1')).toBe(true);
    expect(mgr.progressOf('cmb_boom10')).toBe(1);
    for (let i = 0; i < 8; i++) mgr.notify('koBoomerang', 1);
    expect(mgr.isUnlocked('cmb_boom10')).toBe(false);
    mgr.notify('koBoomerang', 1);
    expect(mgr.isUnlocked('cmb_boom10')).toBe(true);
    mgr.notify('dailyChallenge', 1);
    expect(mgr.isUnlocked('st_daily1')).toBe(true);
    expect(mgr.progressOf('st_daily7')).toBe(1);
    for (let i = 0; i < 6; i++) mgr.notify('dailyChallenge', 1);
    expect(mgr.isUnlocked('st_daily7')).toBe(true);
  });

  it('4.11: adds 2 stunt streak achievements (total 101) wired to dailyStreak max metric', () => {
    const def3 = ACHIEVEMENT_BY_ID.st_streak3;
    const def7 = ACHIEVEMENT_BY_ID.st_streak7;
    expect(def3).toMatchObject({ id: 'st_streak3', cat: 'stunt', name: '连战连捷', event: 'dailyStreak', target: 3, metric: 'max' });
    expect(def7).toMatchObject({ id: 'st_streak7', cat: 'stunt', name: '一周不辍', event: 'dailyStreak', target: 7, metric: 'max' });
    expect(def7.reward.sp).toBe(1);
    expect(ACHIEVEMENTS.length).toBe(103);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'stunt').length).toBe(15);
    const { mgr } = makeManager();
    mgr.notify('dailyStreak', 1);
    mgr.notify('dailyStreak', 2);
    expect(mgr.isUnlocked('st_streak3')).toBe(false);
    expect(mgr.progressOf('st_streak3')).toBe(2);
    mgr.notify('dailyStreak', 3);
    expect(mgr.isUnlocked('st_streak3')).toBe(true);
    expect(mgr.progressOf('st_streak7')).toBe(3);
    // a broken streak (notify 1) must not lower the max-metric progress
    mgr.notify('dailyStreak', 1);
    expect(mgr.progressOf('st_streak7')).toBe(3);
    expect(mgr.isUnlocked('st_streak7')).toBe(false);
    mgr.notify('dailyStreak', 6);
    expect(mgr.isUnlocked('st_streak7')).toBe(false);
    mgr.notify('dailyStreak', 7);
    expect(mgr.isUnlocked('st_streak7')).toBe(true);
  });

  it('4.13: adds 2 stunt achievements (total 103) for weekly stunt challenge completions', () => {
    expect(ACHIEVEMENT_BY_ID.st_weekly1).toMatchObject({ id: 'st_weekly1', cat: 'stunt', name: '周挑战先锋', event: 'weeklyChallenge', target: 1 });
    expect(ACHIEVEMENT_BY_ID.st_weekly4).toMatchObject({ id: 'st_weekly4', cat: 'stunt', name: '周挑战达人', event: 'weeklyChallenge', target: 4 });
    expect(ACHIEVEMENT_BY_ID.st_weekly4.reward.sp).toBe(1);
    expect(ACHIEVEMENTS.length).toBe(103);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'stunt').length).toBe(15);
    const { mgr } = makeManager();
    mgr.notify('weeklyChallenge', 1);
    expect(mgr.isUnlocked('st_weekly1')).toBe(true);
    expect(mgr.isUnlocked('st_weekly4')).toBe(false);
    expect(mgr.progressOf('st_weekly4')).toBe(1);
    mgr.notify('weeklyChallenge', 1);
    mgr.notify('weeklyChallenge', 1);
    expect(mgr.isUnlocked('st_weekly4')).toBe(false);
    expect(mgr.progressOf('st_weekly4')).toBe(3);
    mgr.notify('weeklyChallenge', 1);
    expect(mgr.isUnlocked('st_weekly4')).toBe(true);
  });
});
