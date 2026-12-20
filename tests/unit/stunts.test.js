import { describe, it, expect } from 'vitest';
import {
  TRICK, STUNT_RAMPS, evaluateLanding, trickLabel, rampTrigger, StuntManager,
} from '../../src/game/Stunts.js';
import { ACHIEVEMENTS, ACHIEVEMENT_BY_ID, ACH_CATEGORIES } from '../../src/game/Achievements.js';
import { defaultProfile, migrateProfile } from '../../src/game/saveData.js';
import { isCityWalkable } from '../../src/game/walkArea.js';

function makeGame() {
  const p = defaultProfile();
  const eco = { data: p, saves: 0, save() { this.saves++; } };
  const g = {
    economy: eco,
    elapsed: 20,
    dying: false,
    player: { x: 0, z: 0, yaw: 0, mode: 'bike', speed: 0, grounded: true, groundY: 0.2, jumpVel: 0, jumpCount: 0 },
    hud: { toasts: [], toast(o) { this.toasts.push(o); } },
    audio: { sfxStunt() {}, sfxBoost() {}, sfxJump() {} },
    effects: { ring() {}, burst() {}, jumpDust() {}, confetti() {} },
    cameraCtrl: { addShake() {} },
    pelican: { triggerBoost() {} },
    score: { stunts: [], addStunt(n) { this.stunts.push(n); } },
    achievements: { events: [], notify(e, v) { this.events.push([e, v]); } },
    addXp(n) { g.xp = (g.xp || 0) + n; },
    _floaterWorld() {},
    _jumpOver: new Set(['x']),
    _v: { hit: { set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } } },
    lastHappyT: 0,
  };
  return { g, p, eco };
}

describe('street stunts (4.2)', () => {
  it('defines 3 stunt ramps on walkable ground inside the city bounds', () => {
    expect(STUNT_RAMPS.length).toBe(3);
    expect(new Set(STUNT_RAMPS.map((r) => r.id)).size).toBe(3);
    for (const r of STUNT_RAMPS) {
      expect(r.name && r.id).toBeTruthy();
      expect(r.w).toBeGreaterThan(2);
      expect(r.l).toBeGreaterThan(3);
      expect(r.h).toBeGreaterThan(1);
      // base + a point a few metres before the base + the lip must be walkable
      const sin = Math.sin(r.yaw), cos = Math.cos(r.yaw);
      expect(isCityWalkable(r.x, r.z, 0.4, 0.15)).toBe(true);
      expect(isCityWalkable(r.x - sin * 3, r.z - cos * 3, 0.4, 0.15)).toBe(true);
      expect(isCityWalkable(r.x + sin * (r.l + 6), r.z + cos * (r.l + 6), 0.4, 0.15)).toBe(true);
    }
  });

  it('evaluateLanding converts full rotations into tricks, points, XP and labels', () => {
    expect(evaluateLanding({})).toEqual({ spins: 0, flips: 0, tricks: 0, points: 0, xp: 0, label: '' });
    expect(evaluateLanding({ spin: 5.5, flip: 0 }).tricks).toBe(0); // not a full 360°
    const one = evaluateLanding({ spin: Math.PI * 2 + 0.05, flip: 0 });
    expect(one).toMatchObject({ spins: 1, flips: 0, tricks: 1, points: TRICK.SPIN_POINTS, xp: 10, label: '360° 转体' });
    const back = evaluateLanding({ spin: 0, flip: -(Math.PI * 2 + 0.1) });
    expect(back).toMatchObject({ spins: 0, flips: 1, tricks: 1, points: TRICK.FLIP_POINTS, xp: 10, label: '后空翻' });
    const combo = evaluateLanding({ spin: Math.PI * 4, flip: -Math.PI * 2 });
    expect(combo.spins).toBe(2);
    expect(combo.flips).toBe(1);
    expect(combo.tricks).toBe(3);
    expect(combo.points).toBe(2 * TRICK.SPIN_POINTS + TRICK.FLIP_POINTS + 2 * TRICK.COMBO_BONUS);
    expect(combo.xp).toBe(6 + 3 * 4 + 4);
    expect(combo.label).toBe('720° 转体 + 后空翻');
    expect(trickLabel(0, 2)).toBe('2 周后空翻');
  });

  it('rampTrigger only fires when entering the launch zone facing the ramp direction', () => {
    const r = STUNT_RAMPS.find((x) => x.id === 'quay'); // yaw = 0 → forward = +z
    expect(rampTrigger(r, r.x, r.z + 0.6, 0, 6)).toBe(true);
    expect(rampTrigger(r, r.x, r.z - 3, 0, 6)).toBe(false); // behind the trigger
    expect(rampTrigger(r, r.x, r.z + 0.6, Math.PI, 6)).toBe(false); // riding away
    expect(rampTrigger(r, r.x, r.z + 0.6, 0, -6)).toBe(false); // rolling backwards
    expect(rampTrigger(r, r.x + 3.2, r.z + 0.6, 0, 6)).toBe(false); // too far sideways
    const court = STUNT_RAMPS.find((x) => x.id === 'court'); // yaw = π/2 → forward = +x
    expect(rampTrigger(court, court.x + 1, court.z, Math.PI / 2, 5)).toBe(true);
    expect(rampTrigger(court, court.x + 1, court.z, 0, 5)).toBe(false);
  });

  it('StuntManager.onLand rewards bike tricks, updates stats/records and resets rotations', () => {
    const { g, p, eco } = makeGame();
    const sm = new StuntManager(g);
    // on foot: ignored, rotations still reset
    const foot = { mode: 'foot', trickSpin: 8, trickFlip: 0, groundY: 0.2, x: 0, z: 0 };
    expect(sm.onLand(foot)).toBeNull();
    expect(foot.trickSpin).toBe(0);
    // bike: 360° spin
    const pl = { mode: 'bike', trickSpin: Math.PI * 2 + 0.05, trickFlip: 0, groundY: 0.2, x: 3, z: 4 };
    const res = sm.onLand(pl);
    expect(res.tricks).toBe(1);
    expect(pl.trickSpin).toBe(0);
    expect(p.stats.stunts).toBe(1);
    expect(p.stats.trickSpins).toBe(1);
    expect(p.stats.trickFlips).toBe(0);
    expect(p.stats.trickBestCombo).toBe(1);
    expect(p.records.trickScore).toBe(50);
    expect(g.xp).toBe(10);
    expect(g.score.stunts).toEqual([50]);
    expect(g.achievements.events).toContainEqual(['stunt', 1]);
    expect(g.achievements.events).toContainEqual(['stuntSpin', 1]);
    expect(eco.saves).toBeGreaterThan(0);
    expect(g._floaterWorld).toBeTruthy();
    // bike: spin + backflip combo
    const pl2 = { mode: 'bike', trickSpin: -Math.PI * 2, trickFlip: -Math.PI * 2, groundY: 0.2, x: 3, z: 4 };
    const res2 = sm.onLand(pl2);
    expect(res2.tricks).toBe(2);
    expect(res2.points).toBe(TRICK.SPIN_POINTS + TRICK.FLIP_POINTS + TRICK.COMBO_BONUS);
    expect(p.stats.stunts).toBe(3);
    expect(p.stats.trickFlips).toBe(1);
    expect(p.stats.trickBestCombo).toBe(2);
    expect(g.achievements.events).toContainEqual(['stuntFlip', 1]);
    expect(g.achievements.events).toContainEqual(['stuntCombo', 2]);
    // no trick → nothing
    expect(sm.onLand({ mode: 'bike', trickSpin: 1.2, trickFlip: 0.4, groundY: 0.2, x: 0, z: 0 })).toBeNull();
    expect(p.stats.stunts).toBe(3);
  });

  it('StuntManager.checkRamps launches a speeding bike, respects cooldown and direction', () => {
    const { g } = makeGame();
    const sm = new StuntManager(g);
    const r = STUNT_RAMPS.find((x) => x.id === 'beach'); // yaw = π → forward = -z
    const p = g.player;
    p.x = r.x; p.z = r.z - 0.4; p.yaw = Math.PI; p.speed = 6; p.grounded = true; p.mode = 'bike';
    expect(sm.checkRamps(p)).toBe(r);
    expect(p.grounded).toBe(false);
    expect(p.jumpVel).toBe(TRICK.RAMP_LAUNCH_BIKE);
    expect(p.jumpCount).toBe(1);
    // second check while cooldown active does nothing
    p.grounded = true; p.jumpVel = 0;
    expect(sm.checkRamps(p)).toBeNull();
    // after the cooldown decays the ramp can fire again
    sm.update(TRICK.RAMP_COOLDOWN + 0.1);
    expect(sm.checkRamps(p)).toBe(r);
    // too slow → no launch even after cooldown
    sm.update(TRICK.RAMP_COOLDOWN + 0.1);
    p.grounded = true; p.speed = 1.5;
    expect(sm.checkRamps(p)).toBeNull();
    // on foot: lower launch
    p.speed = 5; p.mode = 'foot';
    expect(sm.checkRamps(p)).toBe(r);
    expect(p.jumpVel).toBe(TRICK.RAMP_LAUNCH_FOOT);
    // cars never launch
    sm.update(TRICK.RAMP_COOLDOWN + 0.1);
    p.grounded = true; p.mode = 'car';
    expect(sm.checkRamps(p)).toBeNull();
  });

  it('adds stunt / fun / story categories, achievements and save defaults', () => {
    expect(ACH_CATEGORIES.stunt && ACH_CATEGORIES.fun && ACH_CATEGORIES.story).toBeTruthy();
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'stunt').length).toBe(5);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'fun').length).toBe(6);
    expect(ACHIEVEMENTS.filter((a) => a.cat === 'story').length).toBe(3);
    expect(ACHIEVEMENT_BY_ID.st_combo2.metric).toBe('max');
    expect(ACHIEVEMENT_BY_ID.story_all.target).toBe(6);
    expect(ACHIEVEMENTS.length).toBe(76);
    const p = defaultProfile();
    expect(p.stats).toMatchObject({ stunts: 0, trickSpins: 0, trickFlips: 0, trickBestCombo: 0, carnivalRides: 0, carnivalSnacks: 0 });
    expect(p.records.trickScore).toBe(0);
    expect(p.chapters).toEqual({ completed: {}, title: '' });
    const migrated = migrateProfile({ coins: 100, saveVersion: 4, stats: { fish: 2 } });
    expect(migrated.stats.stunts).toBe(0);
    expect(migrated.records.trickScore).toBe(0);
    expect(migrated.chapters.completed).toEqual({});
    expect(migrated.stats.fish).toBe(2);
  });
});
