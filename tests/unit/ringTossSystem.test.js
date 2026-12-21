import { describe, it, expect } from 'vitest';
import { GameState } from '../../src/game/GameState.js';
import { RING_TOSS, RingTossRound } from '../../src/game/RingToss.js';
import { RingTossSystem } from '../../src/game/RingTossSystem.js';

const snap = (v) => (v && typeof v === 'object' ? { x: v.x, y: v.y, z: v.z } : v);

function makeGame(overrides = {}) {
  const events = [];
  const toasts = [];
  const floaters = [];
  const calls = {
    spend: [],
    save: 0,
    addCoins: [],
    xp: [],
    punch: 0,
    ringBell: 0,
    hideRingToss: 0,
    attackOverride: [],
    syncWeaponHud: 0,
    sfx: [],
    ringFx: [],
    finishes: [],
    effects: { ring: [], confetti: [], celebrate: [] },
  };
  const hit = {
    x: 0, y: 0, z: 0,
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; },
  };
  const sfx = (name) => (...args) => calls.sfx.push([name, ...args]);
  const game = {
    state: GameState.PLAYING,
    dying: false,
    elapsed: 100,
    lastHappyT: -9,
    player: {
      x: 295.6, z: 234.2, groundY: 0, attackCooldown: 0.5,
      mode: 'foot', inside: null, ride: null, sitting: false,
    },
    ringToss: new RingTossRound(),
    ringStall: null,
    stuntChallenge: { active: false },
    economy: {
      coins: 50,
      data: { stats: {} },
      spend(price) {
        const v = Math.max(0, Math.floor(price));
        calls.spend.push(v);
        if (this.coins < v) return false;
        this.coins -= v;
        return true;
      },
      addCoins(n) {
        const v = Math.max(0, Math.floor(n));
        calls.addCoins.push(v);
        this.coins += v;
        return v;
      },
      save() { calls.save++; },
    },
    hud: {
      toast: (t) => toasts.push(t),
      setAttackOverride: (...a) => calls.attackOverride.push(a),
      hideRingToss: () => { calls.hideRingToss++; },
    },
    audio: {
      sfxClick: sfx('click'),
      sfxCoin: sfx('coin'),
      sfxPunch: sfx('punch'),
      sfxCollect: sfx('collect'),
      sfxPowerUp: sfx('powerUp'),
      sfxMissionComplete: sfx('missionComplete'),
      sfxCash: sfx('cash'),
    },
    effects: {
      ring: (pos, colors, radius, count) => calls.effects.ring.push({ pos: snap(pos), colors, radius, count }),
      confetti: (pos, colors) => calls.effects.confetti.push({ pos: snap(pos), colors }),
      celebrate: (pos) => calls.effects.celebrate.push({ pos: snap(pos) }),
    },
    pelican: {
      triggerPunch: () => { calls.punch++; },
      ringBell: () => { calls.ringBell++; },
    },
    carnival: {
      throwRingFx: (arg) => { calls.ringFx.push(arg); },
    },
    achievements: { notify: (ev, v) => events.push([ev, v]) },
    addXp: (n, why) => { calls.xp.push([n, why]); },
    _syncWeaponHud: () => { calls.syncWeaponHud++; },
    _floaterWorld: (arg) => { floaters.push({ ...arg, world: snap(arg.world) }); },
    _v: { hit },
    // Mirror of Game._finishRingToss (stays on Game in 4.13; RingTossSystem calls it
    // when the 3rd ring is thrown or the clock expires).
    _finishRingToss(summary) {
      const rt = this.ringToss;
      const res = summary || (rt?.finish?.() || null);
      rt?.cancel?.();
      calls.finishes.push(res);
      this.hud.hideRingToss?.();
      this.hud.setAttackOverride?.(null);
      this._syncWeaponHud();
      if (!res) return;
      const st = this.economy.data.stats || (this.economy.data.stats = {});
      st.ringTossGames = (st.ringTossGames || 0) + 1;
      let bonusCoins = 0;
      let bonusXp = 0;
      if (res.allBonus) {
        bonusCoins = res.bonusCoins ?? RING_TOSS.allBonus.coins;
        bonusXp = res.bonusXp ?? RING_TOSS.allBonus.xp;
        if (bonusCoins > 0) this.economy.addCoins(bonusCoins);
        if (bonusXp > 0) this.addXp(bonusXp, 'carnival');
      }
      this.economy.save();
      this.achievements?.notify?.('ringTossPlay', 1);
      if (res.landed >= RING_TOSS.rings) this.achievements?.notify?.('ringTossAll', 1);
      if (res.perfects >= RING_TOSS.rings) this.achievements?.notify?.('ringTossPerfect3', 1);
      const p = this.player;
      const pos = this._v.hit.set(p.x, (p.groundY || 0) + 1.7, p.z);
      if (res.allBonus) {
        this.audio?.sfxMissionComplete?.();
        this.pelican?.ringBell?.();
        this.effects?.celebrate?.(pos);
        this.effects?.ring?.(pos, [0x22d3ee, 0xffd447, 0xffffff], 3.4, 22);
        this.effects?.confetti?.(pos, [0x22d3ee, 0xff8a5c, 0xffd447, 0xfff3df]);
        this.lastHappyT = this.elapsed;
      } else if (res.landed > 0) {
        this.audio?.sfxCash?.();
      } else {
        this.audio?.sfxClick?.();
      }
      const bonusTxt = res.allBonus ? `（含三环全中奖励 +¥${bonusCoins} · +${bonusXp} EXP）` : '';
      this.hud.toast({
        title: res.allBonus ? `幸运套圈 · ${res.title}` : '幸运套圈结束',
        sub: `套中 ${res.landed}/${RING_TOSS.rings} · 本轮共 +¥${res.coins} · +${res.xp} EXP${bonusTxt}`,
        icon: res.allBonus ? 'trophy' : 'sparkles',
        variant: res.allBonus ? 'golden' : res.landed > 0 ? 'combo' : 'banana',
        duration: res.allBonus ? 3000 : 2200,
      });
      this._floaterWorld?.({
        text: res.allBonus ? res.title : `套中 ${res.landed} 环`,
        sub: `+¥${res.coins}${res.xp ? ` · +${res.xp} EXP` : ''}`,
        variant: res.allBonus ? 'golden' : res.landed > 0 ? 'bonus' : 'score',
        world: this._v.hit.set(p.x, (p.groundY || 0) + 2.0, p.z),
        lift: 1.4,
      });
    },
    ...overrides,
  };
  return { game, events, toasts, floaters, calls, ws: new RingTossSystem(game) };
}

describe('RingTossSystem (4.13) — extracted start / throwRing / update / cancel', () => {
  it('start rejects non-playing, dying, non-foot, already-active, stunt-challenge and broke states without charging', () => {
    const menu = makeGame();
    menu.game.state = GameState.MENU;
    expect(menu.ws.start()).toBe(false);
    expect(menu.calls.spend).toEqual([]);
    expect(menu.game.ringToss.active).toBe(false);

    const dying = makeGame();
    dying.game.dying = true;
    expect(dying.ws.start()).toBe(false);
    expect(dying.calls.spend).toEqual([]);

    for (const mutate of [
      (g) => { g.player.mode = 'bike'; },
      (g) => { g.player.inside = 'shop'; },
      (g) => { g.player.ride = { id: 'ferris' }; },
      (g) => { g.player.sitting = true; },
    ]) {
      const ctx = makeGame();
      mutate(ctx.game);
      expect(ctx.ws.start()).toBe(false);
      expect(ctx.calls.spend).toEqual([]);
      expect(ctx.game.ringToss.active).toBe(false);
    }

    const busy = makeGame();
    busy.game.ringToss.start();
    expect(busy.ws.start()).toBe(false);
    expect(busy.calls.spend).toEqual([]);

    const stunt = makeGame();
    stunt.game.stuntChallenge.active = true;
    expect(stunt.ws.start()).toBe(false);
    expect(stunt.calls.spend).toEqual([]);
    expect(stunt.toasts.at(-1)).toEqual({
      title: '特技挑战进行中', sub: '先完成特技挑战，再来套圈吧', icon: 'sparkles', variant: 'banana', duration: 1800,
    });

    const broke = makeGame();
    broke.game.economy.coins = 3;
    expect(broke.ws.start({ x: 295.6, z: 234.2, price: 6 })).toBe(false);
    expect(broke.game.economy.coins).toBe(3);
    expect(broke.game.ringToss.active).toBe(false);
    expect(broke.game.ringStall).toBe(null);
    expect(broke.toasts.at(-1)).toEqual({ title: '金币不够', sub: '幸运套圈需要 ¥6', icon: 'coin', variant: 'banana', duration: 1600 });
    expect(broke.calls.sfx).toEqual([['click']]);
  });

  it('start charges the fee, records the stall, starts the round and fires HUD feedback (with defaults)', () => {
    const a = makeGame();
    expect(a.ws.start({ x: 300, z: 240, price: 4 })).toBe(true);
    expect(a.game.economy.coins).toBe(46);
    expect(a.calls.spend).toEqual([4]);
    expect(a.calls.save).toBe(1);
    expect(a.game.ringStall).toEqual({ x: 300, z: 240 });
    expect(a.game.ringToss.active).toBe(true);
    expect(a.game.ringToss.ringsLeft).toBe(RING_TOSS.rings);
    expect(a.game.ringToss.timeLeft).toBe(RING_TOSS.duration);
    expect(a.game.player.attackCooldown).toBe(0);
    expect(a.calls.attackOverride).toEqual([['投圈', 'trophy']]);
    expect(a.calls.sfx).toEqual([['coin']]);
    expect(a.toasts.at(-1)).toEqual({
      title: '幸运套圈开始！',
      sub: `-¥4 · ${RING_TOSS.rings} 个圈 · 指针滑到中心时按 J / 点击「投圈」`,
      icon: 'sparkles', variant: 'phase', duration: 2600,
    });

    // missing / non-finite prompt fields fall back to the default cost and stall position
    const b = makeGame();
    expect(b.ws.start({ x: NaN, z: 'x', price: Infinity })).toBe(true);
    expect(b.calls.spend).toEqual([RING_TOSS.cost]);
    expect(b.game.economy.coins).toBe(50 - RING_TOSS.cost);
    expect(b.game.ringStall).toEqual({ x: 295.6, z: 234.2 });
    expect(b.toasts.at(-1).sub.startsWith(`-¥${RING_TOSS.cost} · `)).toBe(true);
  });

  it('throwRing settles a perfect throw: coins, EXP, stats, 3D ring FX, effects, floater and cooldown', () => {
    const { game, ws, calls, floaters } = makeGame();
    expect(ws.throwRing()).toBe(false); // inactive round
    expect(ws.start({ x: 295.6, z: 234.2, price: 6 })).toBe(true);
    game.player.groundY = 2;
    game.player.x = 297;
    game.player.z = 235;
    game.ringToss.phase = 0; // pos01 = 0.5 → perfect
    expect(ws.throwRing()).toBe(true);
    expect(game.player.attackCooldown).toBe(0.32);
    expect(calls.punch).toBe(1);
    expect(calls.sfx).toContainEqual(['punch', false, 'fists']);
    expect(calls.ringFx).toHaveLength(1);
    expect(calls.ringFx[0]).toMatchObject({ fromX: 297, fromZ: 235, fromY: 3.1, index: 0 });
    expect(calls.ringFx[0].result).toMatchObject({ id: 'perfect', landed: true, coins: 12, xp: 10, tier: 3 });
    expect(calls.ringFx[0].result.result); // no accidental nesting
    // 50 - 6 fee + 12 prize
    expect(game.economy.coins).toBe(44 + 12);
    expect(calls.addCoins).toEqual([12]);
    expect(calls.xp).toEqual([[10, 'carnival']]);
    expect(game.economy.data.stats).toEqual({ ringTossRings: 1, ringTossPerfects: 1 });
    expect(calls.save).toBe(2); // start + throw
    expect(calls.sfx).toContainEqual(['collect', 'golden']);
    expect(calls.sfx).toContainEqual(['powerUp', 'shield']);
    expect(calls.effects.ring).toHaveLength(1);
    expect(calls.effects.ring[0]).toMatchObject({
      pos: { x: 295.6, y: 1.35 },
      colors: [0x22d3ee, 0xffd447, 0xffffff],
      radius: 1.4 + 3 * 0.5,
      count: 8 + 3 * 4,
    });
    expect(calls.effects.ring[0].pos.z).toBeCloseTo(236.4, 6);
    expect(calls.effects.confetti).toHaveLength(1);
    expect(calls.effects.confetti[0].colors).toEqual([0x22d3ee, 0xff8a5c, 0xffd447, 0xfff3df]);
    expect(game.lastHappyT).toBe(100);
    expect(floaters.at(-1)).toMatchObject({
      text: '完美套中！', sub: '+¥12 · +10 EXP', variant: 'golden', lift: 1.2,
    });
    expect(floaters.at(-1).world.x).toBeCloseTo(295.6, 6);
    expect(floaters.at(-1).world.y).toBeCloseTo(1.35, 6);
    expect(floaters.at(-1).world.z).toBeCloseTo(236.4, 6);
    expect(calls.finishes).toHaveLength(0);
    expect(game.ringToss.active).toBe(true);
    // cooldown blocks an immediate second throw without consuming a ring
    expect(ws.throwRing()).toBe(false);
    expect(game.ringToss.ringsLeft).toBe(2);
    expect(calls.ringFx).toHaveLength(1);
  });

  it('throwRing scores great / good / miss tiers with their own payouts and effects', () => {
    // great: pos01 = 0.6 → dist 0.1
    const a = makeGame();
    expect(a.ws.start()).toBe(true);
    a.game.ringToss.phase = Math.asin(0.2);
    a.game.player.attackCooldown = 0;
    expect(a.ws.throwRing()).toBe(true);
    expect(a.game.economy.coins).toBe(44 + 6);
    expect(a.calls.addCoins).toEqual([6]);
    expect(a.calls.xp).toEqual([[6, 'carnival']]);
    expect(a.game.economy.data.stats).toEqual({ ringTossRings: 1 });
    expect(a.calls.sfx).toContainEqual(['collect', 'small']);
    expect(a.calls.sfx.some(([n]) => n === 'powerUp')).toBe(false);
    expect(a.calls.effects.ring[0]).toMatchObject({ radius: 1.4 + 2 * 0.5, count: 8 + 2 * 4 });
    expect(a.floaters.at(-1)).toMatchObject({ text: '漂亮！', sub: '+¥6 · +6 EXP', variant: 'bonus' });
    expect(a.game.lastHappyT).toBe(100);

    // good: pos01 = 0.75 → dist 0.25
    const b = makeGame();
    expect(b.ws.start()).toBe(true);
    b.game.ringToss.phase = Math.asin(0.5);
    b.game.player.attackCooldown = 0;
    expect(b.ws.throwRing()).toBe(true);
    expect(b.game.economy.coins).toBe(44 + 2);
    expect(b.calls.xp).toEqual([[3, 'carnival']]);
    expect(b.game.economy.data.stats).toEqual({ ringTossRings: 1 });
    expect(b.floaters.at(-1)).toMatchObject({ text: '套中了', sub: '+¥2 · +3 EXP', variant: 'bonus' });

    // miss: pos01 = 1 → dist 0.5
    const c = makeGame();
    expect(c.ws.start()).toBe(true);
    c.game.ringToss.phase = Math.PI / 2;
    c.game.player.attackCooldown = 0;
    expect(c.ws.throwRing()).toBe(true);
    expect(c.game.economy.coins).toBe(44);
    expect(c.calls.addCoins).toEqual([]);
    expect(c.calls.xp).toEqual([]);
    expect(c.game.economy.data.stats).toEqual({});
    expect(c.calls.save).toBe(2); // still persists the throw
    expect(c.calls.sfx).toContainEqual(['punch', false, 'fists']);
    expect(c.calls.sfx.some(([n]) => n === 'collect' || n === 'powerUp' || n === 'cash')).toBe(false);
    expect(c.calls.effects.ring).toHaveLength(0);
    expect(c.calls.effects.confetti).toHaveLength(0);
    expect(c.game.lastHappyT).toBe(-9);
    expect(c.floaters.at(-1)).toMatchObject({ text: '脱靶了…', sub: '谢谢惠顾', variant: 'score' });
    expect(c.calls.ringFx[0].result).toMatchObject({ id: 'miss', landed: false });
    expect(c.calls.finishes).toHaveLength(0);
  });

  it('three perfect rings trigger the jackpot summary and hand it to Game._finishRingToss', () => {
    const { game, ws, calls, toasts, floaters, events } = makeGame();
    expect(ws.start({ x: 295.6, z: 234.2, price: 6 })).toBe(true);
    for (let i = 0; i < 3; i++) {
      game.player.attackCooldown = 0;
      game.ringToss.phase = 0;
      expect(ws.throwRing()).toBe(true);
      if (i < 2) {
        expect(calls.finishes).toHaveLength(0);
        expect(game.ringToss.active).toBe(true);
      }
    }
    expect(calls.ringFx.map((f) => f.index)).toEqual([0, 1, 2]);
    expect(calls.ringFx.every((f) => f.result.id === 'perfect')).toBe(true);
    expect(game.ringToss.active).toBe(false);
    expect(game.ringToss.ringsLeft).toBe(0);
    expect(calls.finishes).toHaveLength(1);
    expect(calls.finishes[0]).toMatchObject({
      landed: 3, perfects: 3, misses: 0, coins: 46, xp: 40,
      allBonus: true, bonusCoins: 10, bonusXp: 10, tierId: 'jackpot', title: '三环全中！',
    });
    // 3 × 12 coins + 10 all-rings bonus; 3 × 10 EXP + 10 bonus
    expect(game.economy.coins).toBe(44 + 36 + 10);
    expect(calls.addCoins).toEqual([12, 12, 12, 10]);
    expect(calls.xp).toEqual([[10, 'carnival'], [10, 'carnival'], [10, 'carnival'], [10, 'carnival']]);
    expect(game.economy.data.stats).toEqual({ ringTossRings: 3, ringTossPerfects: 3, ringTossGames: 1 });
    expect(events).toEqual([['ringTossPlay', 1], ['ringTossAll', 1], ['ringTossPerfect3', 1]]);
    expect(calls.hideRingToss).toBe(1);
    expect(calls.attackOverride.at(-1)).toEqual([null]);
    expect(calls.syncWeaponHud).toBe(1);
    expect(calls.sfx).toContainEqual(['missionComplete']);
    expect(calls.ringBell).toBe(1);
    expect(calls.effects.celebrate).toHaveLength(1);
    expect(calls.effects.ring.at(-1)).toMatchObject({ radius: 3.4, count: 22 });
    expect(calls.effects.confetti).toHaveLength(4); // 3 throws + finish celebration
    expect(game.lastHappyT).toBe(100);
    expect(toasts.at(-1)).toEqual({
      title: '幸运套圈 · 三环全中！',
      sub: '套中 3/3 · 本轮共 +¥46 · +40 EXP（含三环全中奖励 +¥10 · +10 EXP）',
      icon: 'trophy', variant: 'golden', duration: 3000,
    });
    expect(floaters.at(-1)).toMatchObject({
      text: '三环全中！', sub: '+¥46 · +40 EXP', variant: 'golden', lift: 1.4,
      world: { x: 295.6, y: 2.0, z: 234.2 },
    });
  });

  it('update advances the pointer / clock within range and is a no-op when inactive', () => {
    const { game, ws, calls } = makeGame();
    ws.update(0.5); // inactive → no-op
    expect(calls.hideRingToss).toBe(0);
    expect(calls.finishes).toHaveLength(0);

    expect(ws.start({ x: 295.6, z: 234.2 })).toBe(true);
    const t0 = game.ringToss.timeLeft;
    const ph0 = game.ringToss.phase;
    ws.update(0.25);
    expect(game.ringToss.phase).toBeCloseTo(ph0 + RING_TOSS.speed * 0.25, 10);
    expect(game.ringToss.timeLeft).toBeCloseTo(t0 - 0.25, 10);
    expect(game.ringToss.active).toBe(true);

    // inside the 6.5-unit range the round keeps going
    game.player.x = 295.6 + 6.4;
    ws.update(0.1);
    expect(game.ringToss.active).toBe(true);

    // missing ringStall skips the range check entirely
    game.ringStall = null;
    game.player.x = 9999;
    ws.update(0.1);
    expect(game.ringToss.active).toBe(true);
    expect(calls.hideRingToss).toBe(0);
    expect(calls.finishes).toHaveLength(0);
  });

  it('update cancels silently when leaving foot mode / dying and with a toast when walking away', () => {
    for (const mutate of [
      (g) => { g.player.mode = 'bike'; },
      (g) => { g.player.inside = 'shop'; },
      (g) => { g.player.ride = { id: 'ferris' }; },
      (g) => { g.player.sitting = true; },
      (g) => { g.dying = true; },
    ]) {
      const ctx = makeGame();
      expect(ctx.ws.start()).toBe(true);
      mutate(ctx.game);
      ctx.ws.update(0.1);
      expect(ctx.game.ringToss.active).toBe(false);
      expect(ctx.calls.hideRingToss).toBe(1);
      expect(ctx.calls.attackOverride.at(-1)).toEqual([null]);
      expect(ctx.calls.syncWeaponHud).toBe(1);
      expect(ctx.toasts.some((t) => t.title === '离开了套圈摊')).toBe(false);
    }

    // walking more than 6.5 units away from the stall cancels non-silently
    const { game, ws, calls, toasts } = makeGame();
    expect(ws.start({ x: 295.6, z: 234.2 })).toBe(true);
    game.player.x = 295.6 + 6.6;
    ws.update(0.1);
    expect(game.ringToss.active).toBe(false);
    expect(calls.hideRingToss).toBe(1);
    expect(calls.attackOverride.at(-1)).toEqual([null]);
    expect(calls.syncWeaponHud).toBe(1);
    expect(toasts.at(-1)).toEqual({
      title: '离开了套圈摊', sub: '本轮套圈已结束', icon: 'sparkles', variant: 'info', duration: 1600,
    });
    // further updates are no-ops
    ws.update(0.1);
    expect(calls.hideRingToss).toBe(1);
    expect(calls.syncWeaponHud).toBe(1);
    expect(toasts.filter((t) => t.title === '离开了套圈摊')).toHaveLength(1);
  });

  it('update finishes the round through Game._finishRingToss when the clock expires', () => {
    // one perfect ring landed, clock runs out → '完美手感！' summary, no all-rings bonus
    const a = makeGame();
    expect(a.ws.start({ x: 295.6, z: 234.2 })).toBe(true);
    a.game.ringToss.phase = 0;
    a.game.player.attackCooldown = 0;
    expect(a.ws.throwRing()).toBe(true);
    a.game.ringToss.timeLeft = 0.05;
    a.ws.update(0.1);
    expect(a.game.ringToss.active).toBe(false);
    expect(a.calls.finishes).toHaveLength(1);
    expect(a.calls.finishes[0]).toMatchObject({
      landed: 1, perfects: 1, misses: 0, coins: 12, xp: 10,
      allBonus: false, bonusCoins: 0, bonusXp: 0, tierId: 'perfect', title: '完美手感！',
    });
    expect(a.game.economy.data.stats).toEqual({ ringTossRings: 1, ringTossPerfects: 1, ringTossGames: 1 });
    expect(a.events).toEqual([['ringTossPlay', 1]]);
    expect(a.calls.hideRingToss).toBe(1);
    expect(a.calls.attackOverride.at(-1)).toEqual([null]);
    expect(a.calls.syncWeaponHud).toBe(1);
    expect(a.calls.sfx).toContainEqual(['cash']);
    expect(a.calls.ringBell).toBe(0);
    expect(a.calls.effects.celebrate).toHaveLength(0);
    expect(a.toasts.at(-1)).toEqual({
      title: '幸运套圈结束',
      sub: '套中 1/3 · 本轮共 +¥12 · +10 EXP',
      icon: 'sparkles', variant: 'combo', duration: 2200,
    });
    // subsequent updates are no-ops once the round is over
    a.ws.update(0.1);
    expect(a.calls.finishes).toHaveLength(1);

    // no throws at all → '再接再厉！' summary with a miss sound and banana toast
    const b = makeGame();
    expect(b.ws.start()).toBe(true);
    b.game.ringToss.timeLeft = 0.05;
    b.ws.update(0.1);
    expect(b.game.ringToss.active).toBe(false);
    expect(b.calls.finishes[0]).toMatchObject({
      landed: 0, perfects: 0, misses: 0, coins: 0, xp: 0,
      allBonus: false, tierId: 'none', title: '再接再厉！',
    });
    expect(b.game.economy.data.stats).toEqual({ ringTossGames: 1 });
    expect(b.events).toEqual([['ringTossPlay', 1]]);
    expect(b.calls.sfx).toContainEqual(['click']);
    expect(b.toasts.at(-1)).toMatchObject({
      title: '幸运套圈结束', sub: '套中 0/3 · 本轮共 +¥0 · +0 EXP', icon: 'sparkles', variant: 'banana', duration: 2200,
    });
    expect(b.calls.effects.ring).toHaveLength(0);
    expect(b.calls.effects.confetti).toHaveLength(0);
  });

  it('cancel cleans HUD / attack override / weapon HUD and toasts only on non-silent active cancels (idempotent)', () => {
    // silent cancel
    const a = makeGame();
    expect(a.ws.start()).toBe(true);
    a.ws.cancel({ silent: true });
    expect(a.game.ringToss.active).toBe(false);
    expect(a.calls.hideRingToss).toBe(1);
    expect(a.calls.attackOverride.at(-1)).toEqual([null]);
    expect(a.calls.syncWeaponHud).toBe(1);
    expect(a.toasts.some((t) => t.title === '离开了套圈摊')).toBe(false);
    // idempotent: later cancels do nothing and never toast on an inactive round
    a.ws.cancel({ silent: true });
    a.ws.cancel();
    expect(a.calls.hideRingToss).toBe(1);
    expect(a.calls.syncWeaponHud).toBe(1);
    expect(a.toasts.some((t) => t.title === '离开了套圈摊')).toBe(false);

    // non-silent cancel on an inactive round is a no-op
    const b = makeGame();
    b.ws.cancel();
    expect(b.calls.hideRingToss).toBe(0);
    expect(b.calls.syncWeaponHud).toBe(0);
    expect(b.toasts).toHaveLength(0);

    // non-silent cancel while active toasts once and does not count as a played game
    expect(b.ws.start({ x: 295.6, z: 234.2 })).toBe(true);
    b.ws.cancel();
    expect(b.game.ringToss.active).toBe(false);
    expect(b.calls.hideRingToss).toBe(1);
    expect(b.calls.attackOverride.at(-1)).toEqual([null]);
    expect(b.calls.syncWeaponHud).toBe(1);
    expect(b.toasts.at(-1)).toEqual({
      title: '离开了套圈摊', sub: '本轮套圈已结束', icon: 'sparkles', variant: 'info', duration: 1600,
    });
    expect(b.game.economy.data.stats.ringTossGames).toBeUndefined();
    expect(b.calls.finishes).toHaveLength(0);
    // ringStall is left as-is for Game to reset on menu / new run
    expect(b.game.ringStall).toEqual({ x: 295.6, z: 234.2 });
  });
});
