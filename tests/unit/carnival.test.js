import { describe, it, expect } from 'vitest';
import {
  CARNIVAL,
  Carnival,
  LUCKY_PRIZES,
  LUCKY_WEIGHT_TOTAL,
  rollLuckyPrize,
} from '../../src/scene/Carnival.js';
import { isCityWalkable } from '../../src/game/walkArea.js';
import { outerStructureBlocked, OUTER } from '../../src/game/outerZones.js';
import { mulberry32 } from '../../src/utils/math.js';
import { AudioManager } from '../../src/audio/AudioManager.js';
import {
  FIREWORKS,
  FIREWORKS_PALETTE,
  FIREWORKS_SPOTS,
  Fireworks,
  buildBurstVelocities,
  burstParticleCount,
  capBurstCount,
  fireworkQuality,
  nextBurstHeight,
  nextFireworkDelay,
  nextParticleLife,
  nextRiseTime,
} from '../../src/scene/Fireworks.js';

describe('beach carnival layout (4.2)', () => {
  it('defines ride and snack prompts with prices', () => {
    const ids = CARNIVAL.prompts.map((p) => p.id);
    expect(ids).toEqual(['ferris', 'carousel', 'cotton', 'popcorn', 'lucky', 'rings']);
    expect(new Set(ids).size).toBe(6);
    for (const p of CARNIVAL.prompts) {
      expect(['ride', 'stall']).toContain(p.kind);
      expect(p.label).toBeTruthy();
      expect(p.price).toBeGreaterThan(0);
      expect(p.r).toBeGreaterThan(1.5);
    }
    expect(CARNIVAL.prompts.filter((p) => p.kind === 'ride').length).toBe(2);
    expect(CARNIVAL.prompts.filter((p) => p.kind === 'stall').length).toBe(4);
    expect(CARNIVAL.stalls.length).toBe(4);
    // every stall (cotton / popcorn / lucky / rings) has a matching stall prompt in the same order
    expect(CARNIVAL.stalls.map((s) => s.id)).toEqual(['cotton', 'popcorn', 'lucky', 'rings']);
    expect(CARNIVAL.prompts.filter((p) => p.kind === 'stall').map((p) => p.id)).toEqual(['cotton', 'popcorn', 'lucky', 'rings']);
  });

  it('adds the 4.5 lucky-draw stall third in the row (purple + gold) with a walkable, unshadowed prompt', () => {
    const stall = CARNIVAL.stalls.find((s) => s.id === 'lucky');
    expect(stall).toBeTruthy();
    expect(stall.x).toBe(292.4);
    expect(stall.z).toBe(236.6);
    expect(stall.color).toBe(0x9775fa); // purple
    expect(stall.accent).toBe(0xffc53d); // gold
    // third in the row to the right of cotton candy (285.2) and popcorn (288.8), ahead of 4.7 rings (295.6)
    expect(CARNIVAL.stalls.map((s) => s.x)).toEqual([285.2, 288.8, 292.4, 295.6]);
    expect(CARNIVAL.stalls.findIndex((s) => s.id === 'lucky')).toBe(2);
    expect(new Set(CARNIVAL.stalls.map((s) => s.id)).size).toBe(4);

    const prompt = CARNIVAL.prompts.find((p) => p.id === 'lucky');
    expect(prompt).toEqual({ id: 'lucky', kind: 'stall', label: '幸运抽奖', icon: 'sparkles', x: 292.4, z: 234.2, r: 2.3, price: 5 });
    expect(isCityWalkable(292.4, 234.2, 0.42, 0.12)).toBe(true);
    // no prompt centre sits inside another prompt's interaction radius (no shadowing)
    for (const a of CARNIVAL.prompts) {
      for (const b of CARNIVAL.prompts) {
        if (a === b) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        expect(d).toBeGreaterThan(Math.max(a.r, b.r));
      }
    }
  });

  it('places every prompt on walkable sand and keeps exits reachable', () => {
    for (const p of CARNIVAL.prompts) {
      expect(isCityWalkable(p.x, p.z, 0.42, 0.12)).toBe(true);
    }
    // exits used by Carnival.endRide
    expect(isCityWalkable(293.2, 232.4, 0.42, 0.12)).toBe(true); // ferris exit
    expect(isCityWalkable(287.0, 218.8, 0.42, 0.12)).toBe(true); // carousel exit
  });

  it('blocks the carousel, Ferris legs, ticket booth and snack stalls', () => {
    expect(outerStructureBlocked(287.0, 223.8, 0.3)).toBe(true); // carousel platform
    expect(outerStructureBlocked(290.3, 223.0, 0.3)).toBe(true); // ferris leg
    expect(outerStructureBlocked(296.1, 231.4, 0.3)).toBe(true); // ferris leg
    expect(outerStructureBlocked(288.6, 232.0, 0.3)).toBe(true); // ticket booth
    expect(outerStructureBlocked(285.2, 236.6, 0.3)).toBe(true); // cotton candy stall
    expect(outerStructureBlocked(288.8, 236.6, 0.3)).toBe(true); // popcorn stall
    expect(outerStructureBlocked(292.4, 236.6, 0.3)).toBe(true); // 4.5 lucky-draw stall
    expect(outerStructureBlocked(295.6, 236.6, 0.3)).toBe(true); // 4.7 ring-toss stall
    // walkways around the carnival stay open
    expect(isCityWalkable(293.2, 227.2, 0.42, 0.12)).toBe(true); // under the wheel (between the legs)
    expect(isCityWalkable(291.0, 234.5, 0.42, 0.12)).toBe(true); // between carousel and stalls
    expect(isCityWalkable(292.4, 234.2, 0.42, 0.12)).toBe(true); // in front of the lucky-draw stall
    expect(isCityWalkable(295.6, 234.2, 0.42, 0.12)).toBe(true); // in front of the ring-toss stall
  });

  it('uses the documented wading limit (OUTER.swimX) and no longer leaves it undefined', () => {
    expect(OUTER.swimX).toBe(OUTER.maxX);
    expect(Number.isFinite(OUTER.swimX)).toBe(true);
  });
});

describe('carnival lucky draw (4.5)', () => {
  it('exposes a frozen, weighted prize table with positive weights summing to 100', () => {
    expect(Object.isFrozen(LUCKY_PRIZES)).toBe(true);
    expect(LUCKY_PRIZES.length).toBe(6);
    expect(LUCKY_PRIZES.map((p) => p.id)).toEqual(['tiny', 'small', 'mid', 'big', 'jackpot', 'grand']);
    let total = 0;
    let evCoins = 0;
    let evXp = 0;
    for (const p of LUCKY_PRIZES) {
      expect(p.name).toBeTruthy();
      expect(Number.isInteger(p.weight)).toBe(true);
      expect(p.weight).toBeGreaterThan(0);
      expect(Number.isInteger(p.coins)).toBe(true);
      expect(p.coins).toBeGreaterThan(0);
      expect(Number.isInteger(p.xp)).toBe(true);
      expect(p.xp).toBeGreaterThan(0);
      expect(Number.isInteger(p.color)).toBe(true);
      expect(p.color).toBeGreaterThanOrEqual(0);
      expect(p.color).toBeLessThanOrEqual(0xffffff);
      total += p.weight;
      evCoins += (p.weight * p.coins) / 100;
      evXp += (p.weight * p.xp) / 100;
    }
    expect(total).toBe(100);
    expect(LUCKY_WEIGHT_TOTAL).toBe(total);
    // rarer prizes pay better; the ¥5 draw stays fun but bounded (EV ≈ ¥6.31, ~4.64 XP)
    for (let i = 1; i < LUCKY_PRIZES.length; i++) {
      expect(LUCKY_PRIZES[i].coins).toBeGreaterThan(LUCKY_PRIZES[i - 1].coins);
      expect(LUCKY_PRIZES[i].xp).toBeGreaterThan(LUCKY_PRIZES[i - 1].xp);
      expect(LUCKY_PRIZES[i].weight).toBeLessThan(LUCKY_PRIZES[i - 1].weight);
    }
    expect(evCoins).toBeCloseTo(6.31, 6);
    expect(evXp).toBeCloseTo(4.64, 6);
    expect(evCoins).toBeGreaterThan(5);
    expect(evCoins).toBeLessThan(8);
  });

  it('rollLuckyPrize maps rand deterministically across the weighted table', () => {
    const byId = Object.fromEntries(LUCKY_PRIZES.map((p) => [p.id, p]));
    expect(rollLuckyPrize(() => 0)).toBe(byId.tiny); // first prize at rand 0
    expect(rollLuckyPrize(() => 0.999)).toBe(byId.grand); // last prize near rand 1
    expect(rollLuckyPrize(() => 1)).toBe(byId.grand); // clamped to last
    expect(rollLuckyPrize(() => -5)).toBe(byId.tiny); // clamped to first
    expect(rollLuckyPrize(() => Number.NaN)).toBe(byId.tiny);
    expect(rollLuckyPrize(() => 0.1)).toBe(byId.tiny);
    expect(rollLuckyPrize(() => 0.4)).toBe(byId.small);
    expect(rollLuckyPrize(() => 0.7)).toBe(byId.mid);
    expect(rollLuckyPrize(() => 0.85)).toBe(byId.big);
    expect(rollLuckyPrize(() => 0.95)).toBe(byId.jackpot);
    expect(rollLuckyPrize(() => 0.995)).toBe(byId.grand);
    // equal-width sweep: counts are proportional to weights (weights × 10 out of 1000)
    const counts = Object.fromEntries(LUCKY_PRIZES.map((p) => [p.id, 0]));
    for (let i = 0; i < 1000; i++) counts[rollLuckyPrize(() => (i + 0.5) / 1000).id]++;
    for (const p of LUCKY_PRIZES) expect(counts[p.id]).toBe(p.weight * 10);
    // deterministic with a seeded RNG; every roll yields a sane prize
    const a = mulberry32(20260425);
    const b = mulberry32(20260425);
    for (let i = 0; i < 50; i++) {
      const pa = rollLuckyPrize(a);
      const pb = rollLuckyPrize(b);
      expect(pa).toBe(pb);
      expect(LUCKY_PRIZES).toContain(pa);
      expect(pa.coins).toBeGreaterThan(0);
      expect(pa.xp).toBeGreaterThan(0);
    }
  });

  function mkDrawGame(coins = 10, stats = {}) {
    const calls = {
      spend: [], addCoins: [], addXp: [], save: 0, notify: [], toasts: [], floaters: [],
      confetti: [], celebrate: [], ring: [], sfx: [],
    };
    const economy = {
      coins,
      data: { coins, stats },
      spend(n) {
        calls.spend.push(n);
        if (this.coins < n) return false;
        this.coins -= n;
        this.data.coins = this.coins;
        return true;
      },
      addCoins(n) {
        calls.addCoins.push(n);
        this.coins += n;
        this.data.coins = this.coins;
        return n;
      },
      save() { calls.save++; },
    };
    const sfx = (name) => (...args) => calls.sfx.push([name, ...args]);
    const game = {
      player: { x: 292.4, z: 234.2, groundY: 0.12 },
      elapsed: 42.5,
      economy,
      addXp: (xp, source) => calls.addXp.push([xp, source]),
      achievements: { notify: (ev, v) => calls.notify.push([ev, v]) },
      hud: { toast: (t) => calls.toasts.push(t) },
      audio: {
        sfxClick: sfx('sfxClick'),
        sfxCash: sfx('sfxCash'),
        sfxCollect: sfx('sfxCollect'),
        sfxPowerUp: sfx('sfxPowerUp'),
        sfxMissionComplete: sfx('sfxMissionComplete'),
      },
      effects: {
        confetti: (...a) => calls.confetti.push(a),
        celebrate: (...a) => calls.celebrate.push(a),
        ring: (...a) => calls.ring.push(a),
      },
      pelican: { ringBell: sfx('ringBell') },
      _v: { hit: { set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } } },
      _floaterWorld: (f) => calls.floaters.push(f),
    };
    const carnival = Object.create(Carnival.prototype);
    carnival.game = game;
    return { carnival, game, calls, economy, prompt: CARNIVAL.prompts.find((p) => p.id === 'lucky') };
  }

  it('_luckyDraw spends ¥5, pays coins + XP, bumps stats and notifies once (tiny outcome)', () => {
    const { carnival, calls, prompt } = mkDrawGame(10, {});
    expect(carnival._luckyDraw(prompt, () => 0)).toBe(true);
    expect(calls.spend).toEqual([5]);
    expect(calls.addCoins).toEqual([1]);
    expect(carnival.game.economy.coins).toBe(6);
    expect(calls.addXp).toEqual([[2, 'carnival']]);
    expect(carnival.game.economy.data.stats.carnivalDraws).toBe(1);
    expect(calls.save).toBeGreaterThanOrEqual(1);
    expect(calls.notify).toEqual([['carnivalDraw', 1]]);
    expect(calls.sfx.some(([n]) => n === 'sfxCash')).toBe(true);
    expect(calls.sfx.some(([n]) => n === 'sfxCollect')).toBe(false);
    expect(calls.confetti.length).toBe(1);
    expect(calls.confetti[0][0]).toMatchObject({ x: 292.4, y: 1.62, z: 234.2 });
    expect(calls.celebrate.length).toBe(0);
    expect(carnival.game.lastHappyT).toBe(42.5);
    expect(calls.toasts[0]).toMatchObject({ title: '幸运抽奖：再来一瓶汽水', sub: '-¥5 · +¥1 · +2 EXP', icon: 'sparkles' });
    expect(calls.floaters[0]).toMatchObject({ text: '再来一瓶汽水', sub: '+¥1' });
  });

  it('_luckyDraw refuses with the usual toast when coins are insufficient', () => {
    const { carnival, calls, prompt } = mkDrawGame(4, {});
    expect(carnival._luckyDraw(prompt, () => 0.995)).toBe(false);
    expect(calls.spend).toEqual([5]);
    expect(carnival.game.economy.coins).toBe(4);
    expect(calls.addCoins).toEqual([]);
    expect(calls.addXp).toEqual([]);
    expect(calls.save).toBe(0);
    expect(calls.notify).toEqual([]);
    expect(carnival.game.economy.data.stats.carnivalDraws).toBeUndefined();
    expect(calls.toasts[0]).toMatchObject({ title: '金币不够', icon: 'coin' });
    expect(calls.sfx.some(([n]) => n === 'sfxClick')).toBe(true);
    expect(calls.floaters.length).toBe(0);
  });

  it('_luckyDraw escalates audio/fanfare for mid+ and the grand prize, and accumulates draws', () => {
    const mid = mkDrawGame(100, { carnivalDraws: 2 });
    expect(mid.carnival._luckyDraw(mid.prompt, () => 0.7)).toBe(true); // mid ¥6
    expect(mid.calls.addCoins).toEqual([6]);
    expect(mid.calls.addXp).toEqual([[5, 'carnival']]);
    expect(mid.carnival.game.economy.data.stats.carnivalDraws).toBe(3);
    expect(mid.calls.sfx.some(([n, t]) => n === 'sfxCollect' && t === 'small')).toBe(true);
    expect(mid.calls.sfx.some(([n]) => n === 'sfxMissionComplete')).toBe(false);

    const jackpot = mkDrawGame(100);
    expect(jackpot.carnival._luckyDraw(jackpot.prompt, () => 0.95)).toBe(true); // jackpot ¥25
    expect(jackpot.calls.addCoins).toEqual([25]);
    expect(jackpot.calls.addXp).toEqual([[12, 'carnival']]);
    expect(jackpot.calls.sfx.some(([n, t]) => n === 'sfxCollect' && t === 'golden')).toBe(true);
    expect(jackpot.calls.sfx.some(([n, t]) => n === 'sfxPowerUp' && t === 'shield')).toBe(true);
    expect(jackpot.calls.toasts[0]).toMatchObject({ title: '幸运抽奖：幸运大奖 ¥25', sub: '-¥5 · +¥25 · +12 EXP', icon: 'trophy' });
    expect(jackpot.calls.notify).toEqual([['carnivalDraw', 1]]); // only the ¥66 grand prize notifies carnivalGrand

    const grand = mkDrawGame(100);
    expect(grand.carnival._luckyDraw(grand.prompt, () => 0.999)).toBe(true); // grand ¥66
    expect(grand.calls.addCoins).toEqual([66]);
    expect(grand.calls.addXp).toEqual([[30, 'carnival']]);
    expect(grand.calls.sfx.some(([n]) => n === 'sfxMissionComplete')).toBe(true);
    expect(grand.calls.celebrate.length).toBe(1);
    expect(grand.calls.ring.length).toBeGreaterThanOrEqual(1);
    expect(grand.calls.confetti.length).toBeGreaterThanOrEqual(1);
    expect(grand.calls.toasts[0]).toMatchObject({ title: '幸运抽奖：嘉年华头奖 ¥66', sub: '-¥5 · +¥66 · +30 EXP', icon: 'trophy' });
    expect(grand.calls.floaters[0]).toMatchObject({ text: '嘉年华头奖 ¥66', variant: 'golden' });
    expect(grand.calls.notify).toEqual([['carnivalDraw', 1], ['carnivalGrand', 1]]);
  });

  it('use() routes the lucky stall to _luckyDraw while snacks keep the snack path', () => {
    const ctx = Object.create(Carnival.prototype);
    ctx._luckyDraw = (p) => `lucky:${p.id}`;
    ctx._buySnack = (p) => `snack:${p.id}`;
    ctx.startRide = (id) => `ride:${id}`;
    expect(ctx.use({ id: 'lucky', kind: 'stall', price: 5 })).toBe('lucky:lucky');
    expect(ctx.use({ id: 'cotton', kind: 'stall', price: 2 })).toBe('snack:cotton');
    expect(ctx.use({ id: 'popcorn', kind: 'stall', price: 3 })).toBe('snack:popcorn');
    expect(ctx.use({ id: 'ferris', kind: 'ride', price: 3 })).toBe('ride:ferris');
    expect(ctx.use(null)).toBe(false);
  });
});

describe('carnival ring toss (4.7)', () => {
  it('adds the rings stall fourth in the row (cyan + orange) with a walkable, unshadowed prompt', () => {
    const stall = CARNIVAL.stalls.find((s) => s.id === 'rings');
    expect(stall).toEqual({ id: 'rings', x: 295.6, z: 236.6, color: 0x22d3ee, accent: 0xff8a5c });
    expect(stall.x).toBe(295.6);
    expect(stall.z).toBe(236.6);
    expect(stall.color).toBe(0x22d3ee); // cyan
    expect(stall.accent).toBe(0xff8a5c); // orange
    // fourth in the row, to the right of lucky (292.4) and clear of the waterline (x = 298)
    expect(CARNIVAL.stalls.map((s) => s.x)).toEqual([285.2, 288.8, 292.4, 295.6]);
    expect(CARNIVAL.stalls.findIndex((s) => s.id === 'rings')).toBe(3);
    expect(new Set(CARNIVAL.stalls.map((s) => s.id)).size).toBe(4);
    expect(stall.x).toBeLessThan(OUTER.shoreX);

    const prompt = CARNIVAL.prompts.find((p) => p.id === 'rings');
    expect(prompt).toEqual({ id: 'rings', kind: 'stall', label: '幸运套圈', icon: 'sparkles', x: 295.6, z: 234.2, r: 2.3, price: 6 });
    expect(isCityWalkable(prompt.x, prompt.z, 0.42, 0.12)).toBe(true);
    // the prompt centre sits on sand in front of the stall, not inside the footprint
    expect(outerStructureBlocked(prompt.x, prompt.z, 0.3)).toBe(false);

    // rings and lucky prompts (3.2 m apart) never shadow each other or any other prompt
    const lucky = CARNIVAL.prompts.find((p) => p.id === 'lucky');
    const dLuckyRings = Math.hypot(lucky.x - prompt.x, lucky.z - prompt.z);
    expect(dLuckyRings).toBeCloseTo(3.2, 6);
    expect(dLuckyRings).toBeGreaterThan(Math.max(lucky.r, prompt.r));
    for (const a of CARNIVAL.prompts) {
      for (const b of CARNIVAL.prompts) {
        if (a === b) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        expect(d).toBeGreaterThan(Math.max(a.r, b.r));
      }
    }
  });

  it('blocks the ring-toss stall footprint and keeps the surrounding sand walkable', () => {
    // footprint rect x 294.3–296.9, z 235.5–237.7 (aligned with the other stalls)
    expect(outerStructureBlocked(295.6, 236.6, 0.3)).toBe(true); // stall centre
    expect(outerStructureBlocked(294.4, 235.6, 0.1)).toBe(true); // near west/front corner
    expect(outerStructureBlocked(296.8, 237.6, 0.1)).toBe(true); // near east/back corner
    // just outside the rect stays open
    expect(outerStructureBlocked(295.6, 235.0, 0.3)).toBe(false); // in front
    expect(outerStructureBlocked(294.0, 236.6, 0.2)).toBe(false); // gap toward lucky stall
    // walkable in front of the stall and behind the stall row
    expect(isCityWalkable(295.6, 234.2, 0.42, 0.12)).toBe(true); // prompt spot
    expect(isCityWalkable(295.6, 238.6, 0.42, 0.12)).toBe(true); // behind the stalls
    // the stall sits on dry beach sand west of the waterline
    expect(OUTER.beach.x0).toBeLessThanOrEqual(294.3);
    expect(OUTER.beach.x1).toBe(298);
    expect(OUTER.shoreX).toBe(298);
    expect(295.6).toBeGreaterThan(OUTER.beach.x0);
    expect(295.6).toBeLessThan(OUTER.shoreX);
    expect(295.6).toBeLessThan(OUTER.carWaterX);
  });

  it('findPrompt() resolves the rings stall near its prompt and still prefers the nearest prompt', () => {
    const carnival = Object.create(Carnival.prototype);
    const found = carnival.findPrompt(295.6, 234.2);
    expect(found).toMatchObject({ id: 'rings', kind: 'stall', label: '幸运套圈', price: 6 });
    expect(found.dist).toBe(0);
    expect(carnival.findPrompt(295.0, 234.8).id).toBe('rings');
    expect(carnival.findPrompt(292.4, 234.2).id).toBe('lucky'); // still closest to lucky
    expect(carnival.findPrompt(286.0, 234.2).id).toBe('cotton'); // closest to cotton candy
    expect(carnival.findPrompt(295.6, 238.6)).toBeNull(); // 4.4 m behind the stall, out of range (r 2.3)
  });

  it('use() dispatches the rings stall to game.startRingToss and fails safely without it', () => {
    const ctx = Object.create(Carnival.prototype);
    ctx.startRide = (id) => `ride:${id}`;
    ctx._luckyDraw = (p) => `lucky:${p.id}`;
    ctx._buySnack = (p) => `snack:${p.id}`;
    const ringsPrompt = CARNIVAL.prompts.find((p) => p.id === 'rings');
    // Game not wired yet → false, no throw
    expect(ctx.use(ringsPrompt)).toBe(false);
    const calls = [];
    ctx.game = { startRingToss: (p) => { calls.push(p); return 'rings-started'; } };
    expect(ctx.use(ringsPrompt)).toBe('rings-started');
    expect(calls).toEqual([ringsPrompt]);
    // other stalls / rides keep their paths untouched
    expect(ctx.use({ id: 'lucky', kind: 'stall', price: 5 })).toBe('lucky:lucky');
    expect(ctx.use({ id: 'cotton', kind: 'stall', price: 2 })).toBe('snack:cotton');
    expect(ctx.use({ id: 'popcorn', kind: 'stall', price: 3 })).toBe('snack:popcorn');
    expect(ctx.use({ id: 'ferris', kind: 'ride', price: 3 })).toBe('ride:ferris');
    expect(ctx.use(null)).toBe(false);
  });
});

describe('carnival night fireworks (4.4)', () => {
  it('places 3–5 launch spots on open beach sand around the carnival', () => {
    expect(FIREWORKS_SPOTS.length).toBeGreaterThanOrEqual(3);
    expect(FIREWORKS_SPOTS.length).toBeLessThanOrEqual(5);
    const B = OUTER.beach;
    for (const s of FIREWORKS_SPOTS) {
      expect(Number.isFinite(s.x) && Number.isFinite(s.z)).toBe(true);
      expect(s.x).toBeGreaterThanOrEqual(B.x0);
      expect(s.x).toBeLessThan(B.x1);
      expect(s.x).toBeLessThan(OUTER.shoreX); // dry sand, never in the ocean
      expect(s.x).toBeGreaterThanOrEqual(284);
      expect(s.x).toBeLessThanOrEqual(298);
      expect(s.z).toBeGreaterThanOrEqual(214);
      expect(s.z).toBeLessThanOrEqual(238);
      expect(s.z).toBeGreaterThan(218); // clear of the tunnel-headland rock (ends at z=218)
      expect(outerStructureBlocked(s.x, s.z, 0.6)).toBe(false); // no carnival props / structures
      expect(isCityWalkable(s.x, s.z, 0.42, 0.12)).toBe(true);
    }
    for (let i = 0; i < FIREWORKS_SPOTS.length; i++) {
      for (let j = i + 1; j < FIREWORKS_SPOTS.length; j++) {
        const d = Math.hypot(FIREWORKS_SPOTS[i].x - FIREWORKS_SPOTS[j].x, FIREWORKS_SPOTS[i].z - FIREWORKS_SPOTS[j].z);
        expect(d).toBeGreaterThan(4);
      }
    }
  });

  it('exposes a valid festive palette', () => {
    expect(Array.isArray(FIREWORKS_PALETTE)).toBe(true);
    expect(FIREWORKS_PALETTE.length).toBe(7);
    expect(new Set(FIREWORKS_PALETTE).size).toBe(FIREWORKS_PALETTE.length);
    for (const c of FIREWORKS_PALETTE) {
      expect(Number.isInteger(c)).toBe(true);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(0xffffff);
    }
    for (const c of [0xffd447, 0xff6b6b, 0x5ce1ff, 0x7dffb2, 0xb28cff, 0xff6ad5, 0xffffff]) {
      expect(FIREWORKS_PALETTE).toContain(c);
    }
  });

  it('schedules fireworks every 3.5–6.5 s and faster while riding the Ferris wheel', () => {
    const rng = mulberry32(20260420);
    for (let i = 0; i < 200; i++) {
      const d = nextFireworkDelay(rng, false);
      expect(d).toBeGreaterThanOrEqual(FIREWORKS.minDelay);
      expect(d).toBeLessThanOrEqual(FIREWORKS.maxDelay);
    }
    expect(nextFireworkDelay(() => 0, false)).toBeCloseTo(3.5, 6);
    expect(nextFireworkDelay(() => 0.999999, false)).toBeLessThanOrEqual(6.5);
    expect(nextFireworkDelay(() => 0.5, true)).toBeCloseTo(nextFireworkDelay(() => 0.5, false) * 0.55, 6);
    for (let i = 0; i < 100; i++) {
      const d = nextFireworkDelay(rng, true);
      expect(d).toBeGreaterThanOrEqual(3.5 * 0.55 - 1e-9);
      expect(d).toBeLessThanOrEqual(6.5 * 0.55 + 1e-9);
    }
    // deterministic with a seeded RNG
    const a = mulberry32(7);
    const b = mulberry32(7);
    for (let i = 0; i < 8; i++) expect(nextFireworkDelay(a, false)).toBe(nextFireworkDelay(b, false));
  });

  it('builds deterministic, capped bursts and velocities within range', () => {
    for (let i = 0; i < 200; i++) {
      const c = burstParticleCount('high', mulberry32(100 + i));
      expect(Number.isInteger(c)).toBe(true);
      expect(c).toBeGreaterThanOrEqual(36);
      expect(c).toBeLessThanOrEqual(64);
    }
    expect(burstParticleCount('high', () => 0)).toBe(36);
    expect(burstParticleCount('high', () => 0.999999)).toBe(64);
    expect(burstParticleCount('low', () => 0)).toBe(18); // half of 36
    expect(burstParticleCount('low', () => 0.999999)).toBe(32); // half of 64
    expect(burstParticleCount(undefined, () => 0)).toBe(36); // unknown quality falls back to high

    const v1 = buildBurstVelocities(48, mulberry32(42));
    const v2 = buildBurstVelocities(48, mulberry32(42));
    expect(v1.length).toBe(48 * 3);
    expect(Array.from(v1)).toEqual(Array.from(v2));
    let up = 0;
    let down = 0;
    for (let i = 0; i < 48; i++) {
      const vx = v1[i * 3];
      const vy = v1[i * 3 + 1];
      const vz = v1[i * 3 + 2];
      const sp = Math.hypot(vx, vy, vz);
      expect(Number.isFinite(sp)).toBe(true);
      expect(sp).toBeGreaterThanOrEqual(FIREWORKS.minSpeed - 1e-4);
      expect(sp).toBeLessThanOrEqual(FIREWORKS.maxSpeed + 1e-4);
      if (vy > 0) up++;
      else down++;
    }
    expect(up).toBeGreaterThan(0);
    expect(down).toBeGreaterThan(0);
    // reusable output buffer (no per-frame allocation)
    const scratch = new Float32Array(64 * 3);
    expect(buildBurstVelocities(40, mulberry32(9), scratch)).toBe(scratch);

    const rng = mulberry32(3);
    for (let i = 0; i < 60; i++) {
      const h = nextBurstHeight(rng);
      expect(h).toBeGreaterThanOrEqual(14);
      expect(h).toBeLessThanOrEqual(22);
      const r = nextRiseTime(rng);
      expect(r).toBeGreaterThanOrEqual(1.0);
      expect(r).toBeLessThanOrEqual(1.3);
      const l = nextParticleLife(rng);
      expect(l).toBeGreaterThanOrEqual(1.1);
      expect(l).toBeLessThanOrEqual(1.6);
    }
  });

  it('scales particle budget and cadence by quality tier and caps live particles', () => {
    const low = fireworkQuality('low');
    const med = fireworkQuality('medium');
    const high = fireworkQuality('high');
    const ultra = fireworkQuality('ultra');
    expect(low.particleScale).toBe(0.5);
    expect(low.particleScale).toBeLessThan(med.particleScale);
    expect(med.particleScale).toBeLessThan(high.particleScale);
    expect(low.delayScale).toBeGreaterThan(high.delayScale);
    expect(med.delayScale).toBeGreaterThan(high.delayScale);
    expect(high).toEqual({ particleScale: 1, delayScale: 1 });
    expect(ultra).toEqual(high);
    expect(fireworkQuality(undefined)).toBe(high);
    expect(fireworkQuality('unknown')).toBe(high);

    expect(FIREWORKS.maxLiveParticles).toBe(500);
    expect(capBurstCount(64, 0)).toBe(64);
    expect(capBurstCount(64, 480)).toBe(20);
    expect(capBurstCount(64, 500)).toBe(0);
    expect(capBurstCount(64, 900)).toBe(0);
    expect(capBurstCount(999, 0)).toBeLessThanOrEqual(FIREWORKS.maxLiveParticles);
  });

  it('runs headless without scene/audio/effects and respects night, state, distance, inside & ride rules', () => {
    const sim = (game, seconds = 14, night = 0.85, rand = mulberry32(1234)) => {
      const fw = new Fireworks(game, { rand });
      let peak = 0;
      let maxRockets = 0;
      for (let i = 0; i < Math.round(seconds * 60); i++) {
        fw.update(1 / 60, i / 60, night);
        peak = Math.max(peak, fw.activeParticles);
        maxRockets = Math.max(maxRockets, fw.rocketsActive);
      }
      return { fw, peak, maxRockets };
    };

    // missing everything except state → must not throw and can still run
    const bare = sim({ state: 'PLAYING' });
    expect(bare.fw.burstsLaunched).toBeGreaterThan(0);
    expect(bare.peak).toBeGreaterThan(0);
    expect(bare.peak).toBeLessThanOrEqual(FIREWORKS.maxLiveParticles);
    expect(bare.fw.activeParticles).toBeLessThanOrEqual(FIREWORKS.maxLiveParticles);
    expect(bare.maxRockets).toBeLessThanOrEqual(FIREWORKS.maxRockets);
    expect(bare.fw.launchSpots).toBe(FIREWORKS_SPOTS);
    expect(bare.fw.palette).toBe(FIREWORKS_PALETTE);

    // daytime → nothing launches
    expect(sim({ state: 'PLAYING' }, 14, 0.3).fw.burstsLaunched).toBe(0);
    // paused / menu → nothing launches
    expect(sim({ state: 'PAUSED' }, 14).fw.burstsLaunched).toBe(0);
    expect(sim({ state: 'MENU' }, 14).fw.burstsLaunched).toBe(0);
    // far player (> 150 m from the carnival) → nothing launches
    expect(sim({ state: 'PLAYING', player: { x: 20, z: 26, inside: false } }).fw.burstsLaunched).toBe(0);
    // indoors → nothing launches
    expect(sim({ state: 'PLAYING', player: { x: 290, z: 228, inside: true } }).fw.burstsLaunched).toBe(0);
    // near player → launches
    expect(sim({ state: 'PLAYING', player: { x: 290, z: 228, inside: false, ride: null } }).fw.burstsLaunched).toBeGreaterThan(0);

    // riding the Ferris wheel → livelier show (more bursts than standing nearby, same seed)
    const near = { state: 'PLAYING', player: { x: 290, z: 228, inside: false, ride: null } };
    const rider = { state: 'PLAYING', player: { x: 293, z: 229, inside: false, ride: { id: 'ferris' } } };
    const plain = sim(near, 40, 0.85, mulberry32(77));
    const riding = sim(rider, 40, 0.85, mulberry32(77));
    expect(riding.fw.burstsLaunched).toBeGreaterThan(plain.fw.burstsLaunched);
    expect(riding.peak).toBeLessThanOrEqual(FIREWORKS.maxLiveParticles);

    // low quality → fewer particles and slower cadence than high with the same seed
    const lowSim = sim({ state: 'PLAYING', sm: { quality: 'low' }, player: { x: 290, z: 228, inside: false } }, 20, 0.85, mulberry32(55));
    const highSim = sim({ state: 'PLAYING', sm: { quality: 'high' }, player: { x: 290, z: 228, inside: false } }, 20, 0.85, mulberry32(55));
    expect(lowSim.fw.burstsLaunched).toBeLessThan(highSim.fw.burstsLaunched);
    expect(lowSim.peak).toBeLessThan(highSim.peak);
  });

  it('sfxFirework is a safe no-op before unlock and schedules throttled one-shot nodes', () => {
    const idle = new AudioManager({ music: false, sfx: true });
    expect(() => idle.sfxFirework(1)).not.toThrow();
    expect(() => idle.sfxFirework()).not.toThrow();

    const mkParam = () => ({
      value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {},
    });
    const am = new AudioManager({ music: false, sfx: true });
    const starts = [];
    am.ctx = {
      currentTime: 10,
      state: 'running',
      destination: {},
      createGain: () => ({ gain: mkParam(), connect() {} }),
      createOscillator: () => ({ type: 'sine', frequency: mkParam(), connect() {}, start() { starts.push('osc'); }, stop() {} }),
      createBiquadFilter: () => ({ type: 'lowpass', frequency: mkParam(), Q: mkParam(), connect() {} }),
      createBufferSource: () => ({ buffer: null, loop: false, connect() {}, start() { starts.push('noise'); }, stop() {} }),
    };
    am._noiseBuffer = {};
    am.sfxGain = { connect() {} };

    am.sfxFirework(1);
    const first = starts.length;
    expect(first).toBeGreaterThan(3);
    am.sfxFirework(1); // immediate repeat → throttled
    expect(starts.length).toBe(first);
    am.ctx.currentTime = 11;
    am.sfxFirework(0.5); // later → plays again
    expect(starts.length).toBeGreaterThan(first);
    am.sfxOn = false;
    const before = starts.length;
    am.ctx.currentTime = 13;
    am.sfxFirework(1);
    expect(starts.length).toBe(before);
  });

  it('notifies ferrisFireworks once per burst only while riding the Ferris wheel at night', () => {
    const sim = (player, seconds = 40, rand = mulberry32(77)) => {
      const calls = [];
      const game = { state: 'PLAYING', player, achievements: { notify: (ev, v) => calls.push([ev, v]) } };
      const fw = new Fireworks(game, { rand });
      for (let i = 0; i < Math.round(seconds * 60); i++) fw.update(1 / 60, i / 60, 0.85);
      return { fw, calls };
    };
    const riding = sim({ x: 293, z: 229, inside: false, ride: { id: 'ferris' } });
    expect(riding.fw.burstsLaunched).toBeGreaterThan(0);
    expect(riding.calls.length).toBe(riding.fw.burstsLaunched); // exactly one notify per burst
    for (const [ev, v] of riding.calls) expect([ev, v]).toEqual(['ferrisFireworks', 1]);

    const standing = sim({ x: 290, z: 228, inside: false, ride: null });
    expect(standing.fw.burstsLaunched).toBeGreaterThan(0);
    expect(standing.calls.length).toBe(0);

    const carousel = sim({ x: 287, z: 222, inside: false, ride: { id: 'carousel' } });
    expect(carousel.fw.burstsLaunched).toBeGreaterThan(0);
    expect(carousel.calls.length).toBe(0);

    // daytime shows never burst, so nothing is notified
    const daytimeCalls = [];
    const dayFw = new Fireworks(
      { state: 'PLAYING', player: { x: 293, z: 229, ride: { id: 'ferris' } }, achievements: { notify: (ev, v) => daytimeCalls.push([ev, v]) } },
      { rand: mulberry32(9) },
    );
    for (let i = 0; i < 240; i++) dayFw.update(1 / 60, i / 60, 0.2);
    expect(dayFw.burstsLaunched).toBe(0);
    expect(daytimeCalls.length).toBe(0);

    // missing achievements → still safe
    const fw = new Fireworks({ state: 'PLAYING', player: { x: 293, z: 229, ride: { id: 'ferris' } } }, { rand: mulberry32(5) });
    for (let i = 0; i < 600; i++) expect(() => fw.update(1 / 60, i / 60, 0.85)).not.toThrow();
    expect(fw.burstsLaunched).toBeGreaterThan(0);
  });
});
