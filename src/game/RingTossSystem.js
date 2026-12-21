/**
 * Pelican City Ride 4.13 — carnival lucky ring toss system (extracted from Game.js).
 *
 * Thin game-wrapper (same pattern as RideSystem / WantedSystem /
 * StuntChallengeSystem): drives the 4.7 timing mini-game from the Game side —
 * charging the fee, per-throw ring flight FX / rewards / stats, the round clock
 * and cancellation. Transient state (`ringToss`, `ringStall`) stays on the Game
 * instance and the finish payout (`Game._finishRingToss`) is still owned by
 * Game, so HUD / e2e tests keep reading `g.ringToss.*` / `g.ringStall` directly.
 */
import { GameState } from './GameState.js';
import { RING_TOSS } from './RingToss.js';

export class RingTossSystem {
  constructor(game) {
    this.g = game;
  }

  start(prompt) {
    const g = this.g;
    if (g.state !== GameState.PLAYING || g.dying) return false;
    const p = g.player;
    if (p.mode !== 'foot' || p.inside || p.ride || p.sitting) return false;
    if (g.ringToss?.active) return false;
    if (g.stuntChallenge?.active) {
      g.hud.toast({ title: '特技挑战进行中', sub: '先完成特技挑战，再来套圈吧', icon: 'sparkles', variant: 'banana', duration: 1800 });
      return false;
    }
    const price = Number.isFinite(prompt?.price) ? prompt.price : RING_TOSS.cost;
    if (!g.economy.spend(price)) {
      g.audio?.sfxClick?.();
      g.hud.toast({ title: '金币不够', sub: `幸运套圈需要 ¥${price}`, icon: 'coin', variant: 'banana', duration: 1600 });
      return false;
    }
    g.economy.save?.();
    g.ringStall = { x: Number.isFinite(prompt?.x) ? prompt.x : 295.6, z: Number.isFinite(prompt?.z) ? prompt.z : 234.2 };
    g.ringToss.start();
    p.attackCooldown = 0;
    g.hud.setAttackOverride?.('投圈', 'trophy');
    g.audio?.sfxCoin?.();
    g.hud.toast({
      title: '幸运套圈开始！',
      sub: `-¥${price} · ${RING_TOSS.rings} 个圈 · 指针滑到中心时按 J / 点击「投圈」`,
      icon: 'sparkles', variant: 'phase', duration: 2600,
    });
    return true;
  }

  update(dt) {
    const g = this.g;
    const rt = g.ringToss;
    if (!rt?.active) return;
    const p = g.player;
    if (p.mode !== 'foot' || p.inside || p.ride || p.sitting || g.dying) {
      this.cancel({ silent: true });
      return;
    }
    if (g.ringStall && Math.hypot(p.x - g.ringStall.x, p.z - g.ringStall.z) > 6.5) {
      this.cancel({ silent: false });
      return;
    }
    const up = rt.update(dt);
    if (up?.expired) g._finishRingToss(up.summary);
  }

  throwRing() {
    const g = this.g;
    const rt = g.ringToss;
    if (!rt?.active) return false;
    const p = g.player;
    if (p.attackCooldown > 0) return false;
    const res = rt.throwRing();
    if (!res) return false;
    p.attackCooldown = 0.32;
    g.pelican?.triggerPunch?.();
    g.audio?.sfxPunch?.(false, 'fists');
    // 4.9: visible 3D ring flight from the pelican's hand to the stall pegs
    g.carnival?.throwRingFx?.({
      fromX: p.x, fromZ: p.z, fromY: (p.groundY || 0) + 1.1, result: res,
      index: Math.max(0, RING_TOSS.rings - 1 - (rt.ringsLeft ?? 0)),
    });
    const anchor = g._v.hit.set(
      g.ringStall?.x ?? p.x,
      1.35,
      (g.ringStall?.z ?? p.z) + 2.2,
    );
    if (res.coins > 0) g.economy.addCoins(res.coins);
    if (res.xp > 0) g.addXp(res.xp, 'carnival');
    const st = g.economy.data.stats || (g.economy.data.stats = {});
    if (res.landed) st.ringTossRings = (st.ringTossRings || 0) + 1;
    if (res.id === 'perfect') st.ringTossPerfects = (st.ringTossPerfects || 0) + 1;
    g.economy.save();
    if (res.landed) {
      g.audio?.sfxCollect?.(res.id === 'perfect' ? 'golden' : 'small');
      g.effects?.ring?.(anchor, [0x22d3ee, 0xffd447, 0xffffff], 1.4 + res.tier * 0.5, 8 + res.tier * 4);
      g.effects?.confetti?.(anchor, [0x22d3ee, 0xff8a5c, 0xffd447, 0xfff3df]);
      if (res.id === 'perfect') g.audio?.sfxPowerUp?.('shield');
      g.lastHappyT = g.elapsed;
    }
    g._floaterWorld?.({
      text: res.label,
      sub: res.coins > 0 ? `+¥${res.coins} · +${res.xp} EXP` : '谢谢惠顾',
      variant: res.id === 'perfect' ? 'golden' : res.landed ? 'bonus' : 'score',
      world: anchor,
      lift: 1.2,
    });
    if (res.done) g._finishRingToss(res.summary);
    return true;
  }

  cancel({ silent = false } = {}) {
    const g = this.g;
    const rt = g.ringToss;
    const was = Boolean(rt?.active);
    rt?.cancel?.();
    if (was) {
      g.hud.hideRingToss?.();
      g.hud.setAttackOverride?.(null);
      g._syncWeaponHud();
      if (!silent) {
        g.hud.toast({ title: '离开了套圈摊', sub: '本轮套圈已结束', icon: 'sparkles', variant: 'info', duration: 1600 });
      }
    }
  }
}
