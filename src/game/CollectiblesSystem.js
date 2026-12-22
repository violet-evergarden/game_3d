/**
 * Pelican City Ride 4.17 — fish & power-up pickup collection (extracted from Game.js).
 *
 * Thin game-wrapper (same pattern as CarControlSystem / RingTossSystem /
 * StuntChallengeSystem): all transient state (fish, power-ups, player, economy,
 * stats, run stats) stays on the Game instance so HUD / spawn / tests can keep
 * reading and seeding it directly. This class only owns the behaviour: per-frame
 * fish pickups (car attract radius vs. on-foot collision), stat / XP / mission /
 * achievement / floater / FX bookkeeping and the shield / magnet / boost /
 * banana power-up effects.
 */
import * as THREE from 'three';
import { FISH_TYPES } from './constants.js';
import { grantShield } from './Health.js';

const MAGNET_DURATION = 8;

export class CollectiblesSystem {
  constructor(game) {
    this.game = game;
  }

  updatePickups() {
    const g = this.game;
    const inCar = g.player.mode === 'car';
    const collected = inCar
      ? g.spawn.collectFish(g.player.x, g.player.z, 2.3)
      : g.collision.collectFish();
    for (const fish of collected) {
      fish.beginCollect();
      const def = FISH_TYPES[fish.type] || FISH_TYPES.small;
      const xpGain = fish.type === 'small' ? 4 : fish.type === 'golden' ? 14 : 40;
      const stFish = g.economy.data.stats;
      if (fish.type === 'golden') stFish.goldenFish = (stFish.goldenFish || 0) + 1;
      else if (fish.type === 'special') stFish.specialFish = (stFish.specialFish || 0) + 1;
      else stFish.fish = (stFish.fish || 0) + 1; // 4.3: small fish count feeds the fish book / collectibles progress
      g.economy.bump('fish', 1);
      if (g._runStats) g._runStats.fish += 1;
      g.missions?.notify('fish', 1);
      g.achievements?.notify('fish', 1);
      if (fish.type === 'golden') g.achievements?.notify('goldenFish', 1);
      if (fish.type === 'special') g.achievements?.notify('specialFish', 1);
      g.addXp(xpGain, 'fish');
      const pos = new THREE.Vector3(fish.x, fish.y || 1, fish.z);
      g.effects.collectFish(pos, fish.type);
      g.audio.sfxCollect(fish.type);
      g.pelican.triggerChomp(def.color, fish.type !== 'small');
      const variant = fish.type === 'golden' ? 'golden' : fish.type === 'special' ? 'special' : 'bonus';
      const sub = fish.type === 'golden' ? '金鱼 · 图鉴 +1' : fish.type === 'special' ? '鱼王！ · 图鉴 +1' : '图鉴 +1';
      g._floaterWorld({ text: `+${xpGain} EXP`, sub, variant, world: pos, lift: 0.5 });
      if (fish.type === 'special') {
        g.hud.toast({ title: '鱼王！+40 EXP', sub: '这可是城市里最稀有的美味 · 已录入图鉴', icon: 'fish', variant: 'special', duration: 2200 });
        g.effects.ring(pos, [0xff6fb0, 0xffe066, 0x5eead4], 3.0, 20);
      } else if (fish.type === 'golden') {
        g.effects.coinBurst(pos);
      }
    }
    const pu = inCar
      ? g.spawn.findPowerUpCollision(g.player.x, g.player.z, 2.7)
      : g.collision.checkPowerUps();
    if (pu) this.collectPowerUp(pu);
  }

  collectPowerUp(pu) {
    const g = this.game;
    const p = g.player;
    const type = pu.type;
    const pos = new THREE.Vector3(pu.x, 1.1, pu.z);
    const palette = {
      shield: [0x58d7ff, 0xbdeeff, 0xffffff],
      magnet: [0xf43f5e, 0xffd6dd, 0xffffff],
      boost: [0xffd447, 0xff9a3c, 0xffffff],
      banana: [0xffd21f, 0xfff3a6, 0x7be495],
    };
    g.spawn.consumePowerUp(pu);
    g.effects.pickupBurst(pos, palette[type] || palette.shield);
    g.addXp(8, 'powerup');
    g.audio.sfxPowerUp(type);
    g.hud.powerUpToast(type);
    g._floaterWorld({ text: { shield: '护盾！', magnet: '磁铁！', boost: '冲刺！', banana: '香蕉皮！' }[type], variant: 'bonus', world: pos, lift: 0.7 });
    if (type === 'shield') { const sh = grantShield(p); p.shieldT = sh.shieldT; p.shieldHp = sh.shieldHp; }
    else if (type === 'magnet') p.magnetT = MAGNET_DURATION;
    else if (type === 'boost') g.tryBoost(true);
    else if (type === 'banana') {
      const cars = g.spawn.skidCarsNear(p.x, p.z, 34);
      g.audio.sfxBananaSkid();
      cars.forEach((car, i) => {
        g.effects.confetti(g._v.hit.set(car.x, 0.8, car.z), [0xffd21f, 0xffffff, 0xfff3a6, 0x9ca3af]);
        if (i < 3) g.effects.smoke(g._v.hit, 0xd1d5db, 0.7);
      });
      if (cars.length > 0) {
        g.hud.toast({ title: `香蕉皮命中 ${cars.length} 辆车！`, sub: '附近的汽车全都原地打滑啦', icon: 'banana', variant: 'banana', duration: 2000 });
        g.cameraCtrl.addShake(0.22);
      }
    }
  }
}
