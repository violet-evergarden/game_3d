/**
 * Pelican City Ride 4.12 — stunt challenge system (extracted from Game.js).
 *
 * Drives the three-site timed stunt combo challenge: registration / loaner bike,
 * cancellation / cleanup and the finish payout (medal + bests + daily challenge
 * streak bonus + achievements). Thin game-wrapper (same pattern as RideSystem /
 * WantedSystem): transient state (`stuntChallenge`, `_challengeLoaner`,
 * `stuntChallengeBests`) stays on the Game instance so GameMenus / HUD / tests
 * can read it directly.
 */
import * as THREE from 'three';
import { GameState } from './GameState.js';
import { STUNT_CHALLENGES, challengeById } from './StuntChallenge.js';
import { dailyStatus, claimDaily, localDayKey } from './DailyChallenge.js';
import { recordWeekly } from './WeeklyChallenge.js';
import { groundHeightAt } from './walkArea.js';

export class StuntChallengeSystem {
  constructor(game) {
    this.g = game;
  }

  start(siteId = 'beach') {
    const g = this.g;
    if (g.state !== GameState.PLAYING || g.dying) return false;
    const p = g.player;
    if (g.stuntChallenge.active) return false;
    const cfg = challengeById(siteId);
    if (p.inside || p.ride || p.sitting) return false;
    if (g.races?.isActive?.()) {
      g.audio?.sfxClick?.();
      g.hud.toast({ title: '比赛进行中', sub: '先完成或放弃当前比赛，再来挑战特技', icon: 'flag', variant: 'banana', duration: 1800 });
      return false;
    }
    if (p.mode === 'car') {
      g.audio?.sfxClick?.();
      g.hud.toast({ title: '需要自行车', sub: '请先下车，再来报名特技挑战', icon: 'bike', variant: 'banana', duration: 1800 });
      return false;
    }
    g._cancelRingToss({ silent: true });
    if (p.mode === 'foot') {
      const type = g.economy.data.bikes?.active || 'standard';
      const st = cfg.start;
      const bike = g.bikes.addTemp(type, st.x, st.z, st.yaw);
      g._mountBike(bike, { silent: true });
      if (g.player.mode !== 'bike') {
        g.bikes.removeTemp(bike);
        g.hud.toast({ title: '无法借用特技车', icon: 'bike', variant: 'banana', duration: 1500 });
        return false;
      }
      g._challengeLoaner = bike;
      p.x = st.x;
      p.z = st.z;
      p.yaw = st.yaw;
      p.speed = 0;
      p.steerVis = 0;
      p.jumpY = 0;
      p.jumpVel = 0;
      p.grounded = true;
      p.knockVx = 0;
      p.knockVz = 0;
      p.groundY = groundHeightAt(st.x, st.z, 0);
      g.pelican.root.position.set(p.x, p.groundY, p.z);
      g.pelican.root.rotation.y = p.yaw;
      g.cameraCtrl.resetChase(g._viewState(0, 0), true);
    }
    p.attackCooldown = 0;
    g.stuntChallenge.start(cfg.id);
    g.audio?.sfxPowerUp?.('boost');
    g.lastHappyT = g.elapsed;
    const goldMin = Math.max(...cfg.tiers.map((t) => t.min));
    g.hud.toast({
      title: `${cfg.name}开始！`,
      sub: `${cfg.duration} 秒内冲上飞坡做转体 / 后空翻 · 转体 1 分 / 后空翻 3 分 / 连招 +2 · ${goldMin} 分金牌`,
      icon: 'sparkles', variant: 'phase', duration: 3000,
    });
    g._floaterWorld?.({
      text: `${cfg.shortName}特技挑战！`,
      sub: `${cfg.duration} 秒 · 冲坡做动作`,
      variant: 'golden',
      world: new THREE.Vector3(p.x, (p.groundY || 0) + 2.2, p.z),
      lift: 1.2,
    });
    return true;
  }

  removeLoaner() {
    const g = this.g;
    const bike = g._challengeLoaner;
    g._challengeLoaner = null;
    if (!bike) return;
    if (g.player.currentBike === bike) g._dismountBike?.({ silent: true });
    g.bikes?.removeTemp?.(bike);
  }

  cancel({ silent = false } = {}) {
    const g = this.g;
    const was = Boolean(g.stuntChallenge?.active);
    g.stuntChallenge?.cancel?.();
    g.hud?.hideChallenge?.();
    this.removeLoaner();
    if (was && !silent) {
      g.hud?.toast({ title: '已退出特技挑战', sub: '随时可以回到沙滩 / 码头 / 球场的挑战牌重新报名', icon: 'bolt', variant: 'info', duration: 1800 });
    }
  }

  finish(result) {
    const g = this.g;
    const res = result || g.stuntChallenge.evaluate();
    const cfg = challengeById(res.siteId || g.stuntChallenge.siteId || 'beach');
    const st = g.economy.data.stats || (g.economy.data.stats = {});
    if (!st.stuntChallengeBests || typeof st.stuntChallengeBests !== 'object') st.stuntChallengeBests = { beach: 0, quay: 0, court: 0 };
    const prevBest = Number(st.stuntChallengeBests[cfg.id] || 0);
    const score = res.score || 0;
    const isRecord = score > prevBest;
    st.stuntChallengeBests[cfg.id] = Math.max(prevBest, score);
    st.stuntChallenges = (st.stuntChallenges || 0) + 1;
    st.stuntChallengeBest = Math.max(st.stuntChallengeBest || 0, score);
    if (res.coins > 0) g.economy.addCoins(res.coins);
    if (res.xp > 0) g.addXp(res.xp, 'stunt');
    // 4.10: daily stunt challenge — first completion of today's featured site pays a bonus
    let dailyClaimed = null;
    const todayKey = localDayKey();
    const dailyNow = dailyStatus(g.economy.data, todayKey);
    if (dailyNow.siteId === cfg.id && !dailyNow.done) {
      const claim = claimDaily(g.economy.data, todayKey);
      if (claim.ok) {
        dailyClaimed = claim;
        g.economy.addCoins(claim.bonusCoins);
        g.addXp(claim.bonusXp, 'stunt');
        st.dailyChallenges = (st.dailyChallenges || 0) + 1;
        g.achievements?.notify?.('dailyChallenge', 1);
        g.achievements?.notify?.('dailyStreak', claim.streak || 1);
      }
    }
    // 4.13: weekly stunt challenge — first gold-medal score on this week's featured site pays a bonus
    let weeklyClaimed = null;
    const weekly = recordWeekly(g.economy.data, { siteId: cfg.id, score }, todayKey);
    if (weekly.ok && weekly.claimed) {
      weeklyClaimed = weekly;
      g.economy.addCoins(weekly.bonusCoins);
      g.addXp(weekly.bonusXp, 'stunt');
      st.weeklyChallenges = (st.weeklyChallenges || 0) + 1;
      g.achievements?.notify?.('weeklyChallenge', 1);
    }
    g.economy.save();
    g.achievements?.notify?.('stuntChallenge', 1);
    if (res.tierId === 'gold') g.achievements?.notify?.('stuntChallengeGold', 1);
    if (STUNT_CHALLENGES.every((c) => (st.stuntChallengeBests[c.id] || 0) > 0)) g.achievements?.notify?.('stuntChallengeAll', 1);
    const p = g.player;
    const pos = g._v.hit.set(p.x, (p.groundY || 0) + 1.6, p.z);
    const recordTxt = isRecord && score > 0 ? ' · 新纪录！' : '';
    if (res.tier) {
      g.audio?.sfxMissionComplete?.();
      g.pelican?.ringBell?.();
      g.effects?.celebrate?.(pos);
      g.effects?.ring?.(pos, [res.tier.color, 0xffe066, 0xffffff], 3.2, 20);
      g.effects?.confetti?.(pos, [res.tier.color, 0xffd447, 0xfff3df]);
      const dailyTxt = dailyClaimed ? ` · 每日挑战 +¥${dailyClaimed.bonusCoins} / +${dailyClaimed.bonusXp} EXP · 连续 ${dailyClaimed.streak || 1} 天` : '';
      const weeklyTxt = weeklyClaimed ? ` · 本周挑战 +¥${weeklyClaimed.bonusCoins} / +${weeklyClaimed.bonusXp} EXP` : '';
      g.hud.toast({
        title: `${cfg.name} · ${res.name}！`,
        sub: `${score} 分${recordTxt} · +¥${res.coins} · +${res.xp} EXP${dailyTxt}${weeklyTxt}`,
        icon: res.tierId === 'gold' ? 'trophy' : 'medal',
        variant: 'golden', duration: 3200,
      });
      g.lastHappyT = g.elapsed;
    } else {
      g.audio?.sfxMissionFail?.();
      const bronzeMin = Math.min(...cfg.tiers.map((t) => t.min));
      const dailyTxt = dailyClaimed ? ` · 每日挑战 +¥${dailyClaimed.bonusCoins} / +${dailyClaimed.bonusXp} EXP · 连续 ${dailyClaimed.streak || 1} 天` : '';
      const weeklyTxt = weeklyClaimed ? ` · 本周挑战 +¥${weeklyClaimed.bonusCoins} / +${weeklyClaimed.bonusXp} EXP` : '';
      g.hud.toast({
        title: `${cfg.name}结束`,
        sub: `${score} 分${recordTxt} · 铜牌需要 ${bronzeMin} 分，再来一次吧${dailyTxt}${weeklyTxt}`,
        icon: 'bolt', variant: 'banana', duration: 2600,
      });
    }
    g._floaterWorld?.({
      text: res.tier ? res.name : '挑战结束',
      sub: `${res.score} 分`,
      variant: res.tier ? 'golden' : 'score',
      world: g._v.hit.set(p.x, (p.groundY || 0) + 2.0, p.z),
      lift: 1.6,
    });
    g.hud?.hideChallenge?.();
    this.removeLoaner();
  }

}
