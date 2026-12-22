import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CollectiblesSystem } from '../../src/game/CollectiblesSystem.js';
import { FISH_TYPES, SHIELD_DURATION, SHIELD_MAX } from '../../src/game/constants.js';

const gameSrc = readFileSync(fileURLToPath(new URL('../../src/game/Game.js', import.meta.url)), 'utf8');

const snap = (v) => ({ x: v.x, y: v.y, z: v.z });
const hit = {
  x: 0, y: 0, z: 0,
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; },
};

function makeFish(type, x, z, overrides = {}) {
  const fish = {
    type, x, z, y: 0.6, active: true, collecting: false, began: 0,
    beginCollect() { this.began += 1; },
    ...overrides,
  };
  return fish;
}

function makePu(type, x = 10, z = 20) {
  return { type, x, z, active: true };
}

function makeGame(overrides = {}) {
  const calls = [];
  const toasts = [];
  const floaters = [];
  const xp = [];
  const economyBumps = [];
  const stats = {};
  const runStats = { fish: 0 };
  const ctx = {
    calls, toasts, floaters, xp, economyBumps, stats, runStats,
    footFish: [],
    footPu: null,
    carFish: [],
    carPu: null,
    skidCars: [],
    skidArgs: [],
    carFishArgs: [],
    carPuArgs: [],
    game: null,
    sys: null,
  };
  const player = {
    mode: 'foot', x: 10, z: 20, hp: 100, shieldT: 0, shieldHp: 0, magnetT: 0,
  };
  const game = {
    player,
    economy: {
      data: { stats },
      bump: (k, n) => economyBumps.push([k, n]),
    },
    _runStats: runStats,
    missions: { notify: (e, n) => calls.push(['mission', e, n]) },
    achievements: {
      notify: (e, n) => calls.push(['achievement', e, n]),
    },
    addXp: (n, why) => { xp.push([n, why]); calls.push(['xp', n, why]); },
    effects: {
      collectFish: (pos, type) => calls.push(['collectFish', snap(pos), type]),
      coinBurst: (pos) => calls.push(['coinBurst', snap(pos)]),
      ring: (pos, colors, speed, count) => calls.push(['ring', snap(pos), colors, speed, count]),
      pickupBurst: (pos, colors) => calls.push(['pickupBurst', snap(pos), colors]),
      confetti: (pos, colors) => calls.push(['confetti', snap(pos), colors]),
      smoke: (pos, color, size) => calls.push(['smoke', snap(pos), color, size]),
    },
    audio: {
      sfxCollect: (type) => calls.push(['sfxCollect', type]),
      sfxPowerUp: (type) => calls.push(['sfxPowerUp', type]),
      sfxBananaSkid: () => calls.push(['sfxBananaSkid']),
    },
    pelican: {
      triggerChomp: (color, big) => calls.push(['triggerChomp', color, big]),
    },
    _floaterWorld: (opts) => {
      const entry = { ...opts, world: snap(opts.world) };
      floaters.push(entry);
      calls.push(['floater', entry]);
    },
    hud: {
      toast: (t) => { toasts.push(t); calls.push(['toast', t]); },
      powerUpToast: (type) => calls.push(['powerUpToast', type]),
    },
    cameraCtrl: {
      addShake: (v) => calls.push(['shake', v]),
    },
    tryBoost: (v) => calls.push(['tryBoost', v]),
    _v: { hit },
    collision: {
      collectFish: () => {
        calls.push(['collision.collectFish']);
        return ctx.footFish;
      },
      checkPowerUps: () => {
        calls.push(['collision.checkPowerUps']);
        return ctx.footPu;
      },
    },
    spawn: {
      collectFish: (px, pz, r) => {
        ctx.carFishArgs.push([px, pz, r]);
        calls.push(['spawn.collectFish', px, pz, r]);
        return ctx.carFish;
      },
      findPowerUpCollision: (px, pz, r) => {
        ctx.carPuArgs.push([px, pz, r]);
        calls.push(['spawn.findPowerUpCollision', px, pz, r]);
        return ctx.carPu;
      },
      consumePowerUp: (pu) => {
        pu.active = false;
        calls.push(['consumePowerUp', pu.type]);
      },
      skidCarsNear: (x, z, r) => {
        ctx.skidArgs.push([x, z, r]);
        calls.push(['skidCarsNear', x, z, r]);
        return ctx.skidCars;
      },
    },
    ...overrides,
  };
  ctx.game = game;
  ctx.sys = new CollectiblesSystem(game);
  return ctx;
}

describe('CollectiblesSystem (4.17) — extracted fish & power-up pickups', () => {
  it('stores the Game reference and Game.js keeps thin delegates + construction', () => {
    const fake = { marker: true };
    const sys = new CollectiblesSystem(fake);
    expect(sys.game).toBe(fake);
    expect(typeof sys.updatePickups).toBe('function');
    expect(typeof sys.collectPowerUp).toBe('function');

    expect(gameSrc).toContain("import { CollectiblesSystem } from './CollectiblesSystem.js';");
    expect(gameSrc).toContain('this.collectiblesSystem = new CollectiblesSystem(this);');
    expect(gameSrc).toContain('this.collectibles = new CollectibleManager(this);');
    expect(gameSrc).toMatch(/\n  _collectPickups\(\) \{\n    this\.collectiblesSystem\?\.updatePickups\(\);\n  \}/);
    expect(gameSrc).toMatch(/\n  _collectPowerUp\(pu\) \{\n    this\.collectiblesSystem\?\.collectPowerUp\(pu\);\n  \}/);
  });

  it('on foot collects small / golden / special fish with stats, XP, notifications, floaters and FX', () => {
    const ctx = makeGame();
    const small = makeFish('small', 10, 20, { y: 0.6 });
    const golden = makeFish('golden', 11, 20, { y: 0 });
    const special = makeFish('special', 12, 20, { y: 1.4 });
    ctx.footFish = [small, golden, special];

    ctx.sys.updatePickups();

    for (const f of [small, golden, special]) expect(f.began).toBe(1);
    expect(ctx.stats).toEqual({ fish: 1, goldenFish: 1, specialFish: 1 });
    expect(ctx.economyBumps).toEqual([['fish', 1], ['fish', 1], ['fish', 1]]);
    expect(ctx.runStats.fish).toBe(3);

    expect(ctx.xp).toEqual([[4, 'fish'], [14, 'fish'], [40, 'fish']]);
    expect(ctx.calls.filter((c) => c[0] === 'mission')).toEqual([
      ['mission', 'fish', 1], ['mission', 'fish', 1], ['mission', 'fish', 1],
    ]);
    expect(ctx.calls.filter((c) => c[0] === 'achievement')).toEqual([
      ['achievement', 'fish', 1],
      ['achievement', 'fish', 1], ['achievement', 'goldenFish', 1],
      ['achievement', 'fish', 1], ['achievement', 'specialFish', 1],
    ]);

    expect(ctx.calls).toContainEqual(['collectFish', { x: 10, y: 0.6, z: 20 }, 'small']);
    expect(ctx.calls).toContainEqual(['collectFish', { x: 11, y: 1, z: 20 }, 'golden']);
    expect(ctx.calls).toContainEqual(['collectFish', { x: 12, y: 1.4, z: 20 }, 'special']);

    expect(ctx.calls.filter((c) => c[0] === 'sfxCollect')).toEqual([
      ['sfxCollect', 'small'], ['sfxCollect', 'golden'], ['sfxCollect', 'special'],
    ]);
    expect(ctx.calls.filter((c) => c[0] === 'triggerChomp')).toEqual([
      ['triggerChomp', FISH_TYPES.small.color, false],
      ['triggerChomp', FISH_TYPES.golden.color, true],
      ['triggerChomp', FISH_TYPES.special.color, true],
    ]);

    expect(ctx.floaters).toEqual([
      { text: '+4 EXP', sub: '图鉴 +1', variant: 'bonus', world: { x: 10, y: 0.6, z: 20 }, lift: 0.5 },
      { text: '+14 EXP', sub: '金鱼 · 图鉴 +1', variant: 'golden', world: { x: 11, y: 1, z: 20 }, lift: 0.5 },
      { text: '+40 EXP', sub: '鱼王！ · 图鉴 +1', variant: 'special', world: { x: 12, y: 1.4, z: 20 }, lift: 0.5 },
    ]);

    // special fish: toast + ring; golden fish: coin burst; small: neither
    expect(ctx.toasts).toEqual([
      { title: '鱼王！+40 EXP', sub: '这可是城市里最稀有的美味 · 已录入图鉴', icon: 'fish', variant: 'special', duration: 2200 },
    ]);
    expect(ctx.calls.filter((c) => c[0] === 'coinBurst')).toEqual([
      ['coinBurst', { x: 11, y: 1, z: 20 }],
    ]);
    expect(ctx.calls.filter((c) => c[0] === 'ring')).toEqual([
      ['ring', { x: 12, y: 1.4, z: 20 }, [0xff6fb0, 0xffe066, 0x5eead4], 3.0, 20],
    ]);

    expect(ctx.calls.some((c) => c[0] === 'collision.checkPowerUps')).toBe(true);
    expect(ctx.calls.some((c) => c[0] === 'spawn.collectFish')).toBe(false);
    expect(ctx.calls.some((c) => c[0] === 'spawn.findPowerUpCollision')).toBe(false);
  });

  it('in a car collects via spawn.collectFish(px, pz, 2.3) and detects power-ups via spawn.findPowerUpCollision(px, pz, 2.7)', () => {
    const ctx = makeGame();
    ctx.game.player.mode = 'car';
    ctx.game.player.x = 30;
    ctx.game.player.z = 40;
    const fish = makeFish('small', 30, 40);
    ctx.carFish = [fish];
    const pu = makePu('magnet', 31, 41);
    ctx.carPu = pu;

    ctx.sys.updatePickups();

    expect(ctx.carFishArgs).toEqual([[30, 40, 2.3]]);
    expect(fish.began).toBe(1);
    expect(ctx.carPuArgs).toEqual([[30, 40, 2.7]]);
    expect(ctx.calls.some((c) => c[0] === 'collision.collectFish')).toBe(false);
    expect(ctx.calls.some((c) => c[0] === 'collision.checkPowerUps')).toBe(false);
    // the detected power-up is collected: magnet sets magnetT
    expect(ctx.game.player.magnetT).toBe(8);
    expect(ctx.calls).toContainEqual(['consumePowerUp', 'magnet']);
  });

  it('walking uses collision.checkPowerUps() and collects the returned power-up', () => {
    const ctx = makeGame();
    ctx.footPu = makePu('boost', 10, 20);

    ctx.sys.updatePickups();

    expect(ctx.calls.some((c) => c[0] === 'collision.checkPowerUps')).toBe(true);
    expect(ctx.calls).toContainEqual(['tryBoost', true]);
  });

  it('collectPowerUp plays the shared pickup sequence for every type', () => {
    for (const type of ['shield', 'magnet', 'boost', 'banana']) {
      const ctx = makeGame();
      const pu = makePu(type, 5, 7);
      ctx.sys.collectPowerUp(pu);

      expect(pu.active).toBe(false);
      const labels = ctx.calls.map((c) => c[0]);
      expect(labels.slice(0, 6)).toEqual([
        'consumePowerUp', 'pickupBurst', 'xp', 'sfxPowerUp', 'powerUpToast', 'floater',
      ]);
      const palette = {
        shield: [0x58d7ff, 0xbdeeff, 0xffffff],
        magnet: [0xf43f5e, 0xffd6dd, 0xffffff],
        boost: [0xffd447, 0xff9a3c, 0xffffff],
        banana: [0xffd21f, 0xfff3a6, 0x7be495],
      }[type];
      expect(ctx.calls[1]).toEqual(['pickupBurst', { x: 5, y: 1.1, z: 7 }, palette]);
      expect(ctx.xp).toEqual([[8, 'powerup']]);
      expect(ctx.calls).toContainEqual(['sfxPowerUp', type]);
      expect(ctx.calls).toContainEqual(['powerUpToast', type]);
      expect(ctx.floaters).toEqual([{
        text: { shield: '护盾！', magnet: '磁铁！', boost: '冲刺！', banana: '香蕉皮！' }[type],
        variant: 'bonus',
        world: { x: 5, y: 1.1, z: 7 },
        lift: 0.7,
      }]);
    }
  });

  it('shield branch grants a shield and writes shieldT / shieldHp onto the player', () => {
    const ctx = makeGame();
    ctx.game.player.shieldT = 0;
    ctx.game.player.shieldHp = 0;
    ctx.sys.collectPowerUp(makePu('shield'));
    expect(ctx.game.player.shieldT).toBe(SHIELD_DURATION);
    expect(ctx.game.player.shieldHp).toBe(SHIELD_MAX);

    // never exceeds the absorb cap and keeps the longer timer
    ctx.game.player.shieldT = 4;
    ctx.game.player.shieldHp = 12;
    ctx.sys.collectPowerUp(makePu('shield'));
    expect(ctx.game.player.shieldT).toBe(SHIELD_DURATION);
    expect(ctx.game.player.shieldHp).toBe(SHIELD_MAX);
  });

  it('magnet branch sets magnetT to 8 seconds', () => {
    const ctx = makeGame();
    ctx.game.player.magnetT = 0;
    ctx.sys.collectPowerUp(makePu('magnet'));
    expect(ctx.game.player.magnetT).toBe(8);
  });

  it('boost branch calls tryBoost(true)', () => {
    const ctx = makeGame();
    ctx.sys.collectPowerUp(makePu('boost'));
    expect(ctx.calls.filter((c) => c[0] === 'tryBoost')).toEqual([['tryBoost', true]]);
  });

  it('banana branch skids nearby cars: confetti for all, smoke for the first 3, toast + shake only when cars are hit', () => {
    const hitCtx = makeGame();
    hitCtx.game.player.x = 12;
    hitCtx.game.player.z = 34;
    hitCtx.skidCars = [{ x: 1, z: 2 }, { x: 3, z: 4 }, { x: 5, z: 6 }, { x: 7, z: 8 }];

    hitCtx.sys.collectPowerUp(makePu('banana'));

    expect(hitCtx.skidArgs).toEqual([[12, 34, 34]]);
    expect(hitCtx.calls).toContainEqual(['sfxBananaSkid']);
    expect(hitCtx.calls.filter((c) => c[0] === 'confetti').map((c) => c[1])).toEqual([
      { x: 1, y: 0.8, z: 2 },
      { x: 3, y: 0.8, z: 4 },
      { x: 5, y: 0.8, z: 6 },
      { x: 7, y: 0.8, z: 8 },
    ]);
    for (const c of hitCtx.calls.filter((c) => c[0] === 'confetti')) {
      expect(c[2]).toEqual([0xffd21f, 0xffffff, 0xfff3a6, 0x9ca3af]);
    }
    expect(hitCtx.calls.filter((c) => c[0] === 'smoke').map((c) => c[1])).toEqual([
      { x: 1, y: 0.8, z: 2 },
      { x: 3, y: 0.8, z: 4 },
      { x: 5, y: 0.8, z: 6 },
    ]);
    for (const c of hitCtx.calls.filter((c) => c[0] === 'smoke')) {
      expect(c[2]).toBe(0xd1d5db);
      expect(c[3]).toBe(0.7);
    }
    expect(hitCtx.toasts).toEqual([
      { title: '香蕉皮命中 4 辆车！', sub: '附近的汽车全都原地打滑啦', icon: 'banana', variant: 'banana', duration: 2000 },
    ]);
    expect(hitCtx.calls.filter((c) => c[0] === 'shake')).toEqual([['shake', 0.22]]);

    const missCtx = makeGame();
    missCtx.skidCars = [];
    missCtx.sys.collectPowerUp(makePu('banana'));
    expect(missCtx.calls).toContainEqual(['sfxBananaSkid']);
    expect(missCtx.calls.filter((c) => c[0] === 'confetti')).toHaveLength(0);
    expect(missCtx.calls.filter((c) => c[0] === 'smoke')).toHaveLength(0);
    expect(missCtx.toasts).toHaveLength(0);
    expect(missCtx.calls.some((c) => c[0] === 'shake')).toBe(false);
  });

  it('reuses g._v.hit for confetti / smoke coordinates like the original implementation', () => {
    const ctx = makeGame();
    ctx.skidCars = [{ x: 2, z: 3 }];
    ctx.sys.collectPowerUp(makePu('banana'));
    expect(ctx.game._v.hit).toMatchObject({ x: 2, y: 0.8, z: 3 });
  });
});
