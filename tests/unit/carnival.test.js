import { describe, it, expect } from 'vitest';
import { CARNIVAL } from '../../src/scene/Carnival.js';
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
    expect(ids).toEqual(['ferris', 'carousel', 'cotton', 'popcorn']);
    expect(new Set(ids).size).toBe(4);
    for (const p of CARNIVAL.prompts) {
      expect(['ride', 'stall']).toContain(p.kind);
      expect(p.label).toBeTruthy();
      expect(p.price).toBeGreaterThan(0);
      expect(p.r).toBeGreaterThan(1.5);
    }
    expect(CARNIVAL.prompts.filter((p) => p.kind === 'ride').length).toBe(2);
    expect(CARNIVAL.stalls.length).toBe(2);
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
    // walkways around the carnival stay open
    expect(isCityWalkable(293.2, 227.2, 0.42, 0.12)).toBe(true); // under the wheel (between the legs)
    expect(isCityWalkable(291.0, 234.5, 0.42, 0.12)).toBe(true); // between carousel and stalls
  });

  it('uses the documented wading limit (OUTER.swimX) and no longer leaves it undefined', () => {
    expect(OUTER.swimX).toBe(OUTER.maxX);
    expect(Number.isFinite(OUTER.swimX)).toBe(true);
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
});
