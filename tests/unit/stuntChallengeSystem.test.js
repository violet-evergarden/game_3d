import { describe, it, expect } from 'vitest';
import { GameState } from '../../src/game/GameState.js';
import { StuntChallengeState, challengeById } from '../../src/game/StuntChallenge.js';
import { localDayKey, dailySiteForDay } from '../../src/game/DailyChallenge.js';
import { StuntChallengeSystem } from '../../src/game/StuntChallengeSystem.js';

function makeGame(overrides = {}) {
  const events = [];
  const toasts = [];
  const calls = { hideChallenge: 0, save: 0, xp: [], cancels: 0, resetChase: 0, mounts: 0, dismounts: 0, toasts: toasts };
  const list = [];
  const game = {
    state: GameState.PLAYING,
    dying: false,
    elapsed: 100,
    lastHappyT: -9,
    player: {
      x: 10, z: 10, yaw: 0, groundY: 0, inside: null, ride: null, sitting: false, mode: 'foot',
      currentBike: null, speed: 0, steerVis: 0, jumpY: 0, jumpVel: 0, grounded: true, knockVx: 0, knockVz: 0, attackCooldown: 0.5,
    },
    stuntChallenge: new StuntChallengeState(),
    _challengeLoaner: null,
    races: { isActive: () => false },
    audio: { sfxClick: () => {}, sfxPowerUp: () => {}, sfxMissionComplete: () => {}, sfxMissionFail: () => {} },
    hud: {
      toast: (t) => toasts.push(t),
      hideChallenge: () => { calls.hideChallenge++; },
    },
    _cancelRingToss: () => { calls.cancels++; },
    economy: {
      data: { bikes: { active: 'standard' }, stats: {}, dailyChallenge: { date: localDayKey(), streak: 1, best: 1 } },
      addCoins(n) { this.coins = (this.coins || 0) + n; },
      save() { calls.save++; },
    },
    bikes: {
      list,
      addTemp(type, x, z, yaw) { const b = { temp: true, type, x, z, yaw }; list.push(b); return b; },
      removeTemp(b) { const i = list.indexOf(b); if (i >= 0) list.splice(i, 1); },
    },
    _mountBike(bike) { calls.mounts++; this.player.mode = 'bike'; this.player.currentBike = bike; },
    _dismountBike() { calls.dismounts++; this.player.mode = 'foot'; this.player.currentBike = null; },
    pelican: { root: { position: { set: () => {} }, rotation: { y: 0 } }, ringBell: () => {} },
    cameraCtrl: { resetChase: () => { calls.resetChase++; } },
    _viewState: () => ({}),
    _floaterWorld: () => {},
    addXp: (n, why) => { calls.xp.push([n, why]); },
    achievements: { notify: (ev, v) => events.push([ev, v]) },
    effects: { celebrate: () => {}, ring: () => {}, confetti: () => {} },
    _v: { hit: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } } },
    ...overrides,
  };
  return { game, events, toasts, calls, list, ws: new StuntChallengeSystem(game) };
}

describe('StuntChallengeSystem (4.12) — extracted start / cancel / finish / loaner', () => {
  it('rejects start when not playing, dying, already active, in a car or racing, with the matching toasts', () => {
    const a = makeGame({ state: GameState.MENU });
    expect(a.ws.start('beach')).toBe(false);
    const b = makeGame({ dying: true });
    expect(b.ws.start('beach')).toBe(false);
    const c = makeGame({ races: { isActive: () => true } });
    expect(c.ws.start('beach')).toBe(false);
    expect(c.toasts.at(-1).title).toBe('比赛进行中');
    const d = makeGame();
    d.game.player.mode = 'car';
    expect(d.ws.start('beach')).toBe(false);
    expect(d.toasts.at(-1).title).toBe('需要自行车');
    const e = makeGame();
    expect(e.ws.start('beach')).toBe(true);
    expect(e.ws.start('quay')).toBe(false); // already active
    expect(e.game.stuntChallenge.siteId).toBe('beach');
    for (const ctx of [a, b, c, d]) expect(ctx.game.stuntChallenge.active).toBe(false);
  });

  it('start borrows a loaner bike on foot, teleports to the site start, starts the clock and returns true', () => {
    const { game, toasts, calls, list, ws } = makeGame();
    expect(game.player.mode).toBe('foot');
    expect(ws.start('quay')).toBe(true);
    const cfg = challengeById('quay');
    expect(game.stuntChallenge.active).toBe(true);
    expect(game.stuntChallenge.siteId).toBe('quay');
    expect(game.player.mode).toBe('bike');
    expect(game._challengeLoaner).toBeTruthy();
    expect(game.player.currentBike).toBe(game._challengeLoaner);
    expect(list).toContain(game._challengeLoaner);
    expect(list).toHaveLength(1);
    expect(game.player.x).toBe(cfg.start.x);
    expect(game.player.z).toBe(cfg.start.z);
    expect(game.player.yaw).toBe(cfg.start.yaw);
    expect(game.player.attackCooldown).toBe(0);
    expect(game.player.groundY).toBeGreaterThanOrEqual(0);
    expect(calls.cancels).toBe(1);
    expect(calls.resetChase).toBe(1);
    expect(calls.mounts).toBe(1);
    expect(game.lastHappyT).toBe(100);
    expect(toasts.at(-1).title).toContain(cfg.name);
    // already riding on a bike: no extra loaner is borrowed
    const b = makeGame();
    b.game.player.mode = 'bike';
    expect(b.ws.start('court')).toBe(true);
    expect(b.list).toHaveLength(0);
    expect(b.game._challengeLoaner).toBe(null);
    expect(b.game.stuntChallenge.active).toBe(true);
  });

  it('cancel stops the clock, hides the HUD, dismounts and removes the loaner (with optional toast)', () => {
    const { game, ws, calls, toasts, list } = makeGame();
    ws.start('beach');
    expect(list).toHaveLength(1);
    ws.cancel({ silent: true });
    expect(game.stuntChallenge.active).toBe(false);
    expect(calls.hideChallenge).toBe(1);
    expect(game._challengeLoaner).toBe(null);
    expect(game.player.mode).toBe('foot');
    expect(calls.dismounts).toBe(1);
    expect(list).toHaveLength(0);
    expect(toasts.some((t) => t.title === '已退出特技挑战')).toBe(false);
    // non-silent cancel on an inactive challenge does not toast either
    ws.cancel();
    expect(toasts.some((t) => t.title === '已退出特技挑战')).toBe(false);
    // non-silent cancel while active toasts once
    ws.start('beach');
    ws.cancel();
    expect(toasts.some((t) => t.title === '已退出特技挑战')).toBe(true);
    expect(game._challengeLoaner).toBe(null);
    expect(list).toHaveLength(0);
  });

  it('finish pays the medal reward, updates three-site bests / stats, saves, notifies achievements and removes the loaner', () => {
    const { game, ws, calls, events, toasts, list } = makeGame();
    // make today's daily already claimed so the daily bonus does not interfere
    const today = dailySiteForDay(localDayKey());
    const site = today === 'quay' ? 'beach' : 'quay';
    ws.start(site);
    expect(list).toHaveLength(1);
    const res = { siteId: site, score: 18, coins: 120, xp: 60, tierId: 'silver', name: '银牌', tier: { color: 0xc0c0c0 } };
    ws.finish(res);
    const st = game.economy.data.stats;
    expect(st.stuntChallengeBests[site]).toBe(18);
    expect(st.stuntChallenges).toBe(1);
    expect(st.stuntChallengeBest).toBe(18);
    expect(st.dailyChallenges).toBeUndefined();
    expect(game.economy.coins).toBe(120);
    expect(calls.xp).toEqual([[60, 'stunt']]);
    expect(calls.save).toBe(1);
    expect(calls.hideChallenge).toBe(1);
    expect(game._challengeLoaner).toBe(null);
    expect(game.player.mode).toBe('foot');
    expect(list).toHaveLength(0);
    expect(events).toContainEqual(['stuntChallenge', 1]);
    expect(events).not.toContainEqual(['dailyChallenge', 1]); // different site than today's featured one
  });
});
