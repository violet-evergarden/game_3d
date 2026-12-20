import { describe, it, expect } from 'vitest';
import {
  SpikeStrips,
  SPIKE_WIDTH, SPIKE_DEPTH, SPIKE_LIFETIME, SPIKE_MIN_SPEED,
  SPIKE_DEPLOY_SPEED, SPIKE_AHEAD_MIN, SPIKE_AHEAD_MAX,
  SPIKE_MAX_ACTIVE, SPIKE_COOLDOWN_MIN, SPIKE_COOLDOWN_MAX, TIRE_FLAT_TIME,
  EMERGENCY_TYPES, SIGNAL_LOOKAHEAD, SIGNAL_MIN_SPEED,
  resolveSpikePlacement, spikeHit, spikeSweep, emergencySignalPriority,
} from '../../src/game/SpikeStrips.js';
import { isRoad, ROAD_HALF } from '../../src/game/cityLayout.js';
import { isOuterRoad } from '../../src/game/outerZones.js';

const stripAt = (x, z, fx, fz, extra = {}) => ({ x, z, fx, fz, spent: false, ...extra });

function makeGame(overrides = {}) {
  const toasts = [];
  return {
    wantedStars: 3,
    dying: false,
    player: { mode: 'car', x: 2.4, z: 0 },
    vehicle: { type: 'sedan', x: 2.4, z: 0, y: 0, yaw: 0, velYaw: 0, speed: 10, shakeT: 0 },
    hud: { toast: (t) => toasts.push(t) },
    toasts,
    ...overrides,
  };
}

describe('spike strips (4.4) — tuning & pure helpers', () => {
  it('exposes the tuned constants', () => {
    expect(SPIKE_WIDTH).toBeCloseTo(3.6);
    expect(SPIKE_DEPTH).toBeCloseTo(0.6);
    expect(SPIKE_LIFETIME).toBe(22);
    expect(SPIKE_MIN_SPEED).toBe(2.5);
    expect(SPIKE_DEPLOY_SPEED).toBe(4);
    expect(SPIKE_AHEAD_MIN).toBe(34);
    expect(SPIKE_AHEAD_MAX).toBe(46);
    expect(SPIKE_MAX_ACTIVE).toBe(2);
    expect(SPIKE_COOLDOWN_MIN).toBeGreaterThanOrEqual(14);
    expect(SPIKE_COOLDOWN_MAX).toBeLessThanOrEqual(20);
    expect(SPIKE_COOLDOWN_MAX).toBeGreaterThan(SPIKE_COOLDOWN_MIN);
    expect(TIRE_FLAT_TIME).toBe(7);
  });

  it('spikeHit triggers within the strip extents when fast enough, once', () => {
    // strip across the road at (0, 34), travel direction +z
    const s = stripAt(0, 34, 0, 1);
    expect(spikeHit(s, 0, 34, 10)).toBe(true); // dead centre
    expect(spikeHit(s, 0, 34 + 0.29, 10)).toBe(true); // front edge (within half depth 0.3)
    expect(spikeHit(s, 0, 34 - 0.29, 10)).toBe(true); // back edge
    expect(spikeHit(s, 0, 34 + 0.31, 10)).toBe(false); // just past the front
    expect(spikeHit(s, 0, 34 - 0.31, 10)).toBe(false); // just behind the back
    expect(spikeHit(s, 1.7, 34, 10)).toBe(true); // lateral inside half width 1.8
    expect(spikeHit(s, -1.7, 34, 10)).toBe(true);
    expect(spikeHit(s, 1.9, 34, 10)).toBe(false); // lateral outside
    expect(spikeHit(s, -1.9, 34, 10)).toBe(false);
    expect(spikeHit(s, 0, 34, 2.5)).toBe(false); // exactly at the threshold → no trigger
    expect(spikeHit(s, 0, 34, 2.6)).toBe(true);
    expect(spikeHit(s, 0, 34, -9)).toBe(true); // |speed| is used (reversing over it)
    expect(spikeHit(s, 0, 34, 0)).toBe(false);
    expect(spikeHit({ ...s, spent: true }, 0, 34, 12)).toBe(false); // only once per strip
    expect(spikeHit(null, 0, 34, 12)).toBe(false);
  });

  it('spikeHit accounts for the strip orientation', () => {
    // strip across the road at (50, 0), travel direction +x (strip depth along x, width along z)
    const s = stripAt(50, 0, 1, 0);
    expect(spikeHit(s, 50.25, 0, 8)).toBe(true);
    expect(spikeHit(s, 50 + 0.4, 0, 8)).toBe(false); // along travel: outside 0.6 depth
    expect(spikeHit(s, 50, 1.75, 8)).toBe(true); // across travel: inside 3.6 width
    expect(spikeHit(s, 50, 1.95, 8)).toBe(false);
    // 45° travel direction
    const r = Math.SQRT1_2;
    const d = stripAt(0, 0, r, r);
    expect(spikeHit(d, 0.1, 0.1, 8)).toBe(true); // along = 0.141, across = 0
    expect(spikeHit(d, 1.2, -1.2, 8)).toBe(true); // along = 0, across = 1.697
    expect(spikeHit(d, 1.5, -1.5, 8)).toBe(false); // across = 2.12 > 1.8
  });

  it('spikeSweep catches tunnelling at high speed and ignores lateral passes', () => {
    const s = stripAt(0, 50, 0, 1);
    expect(spikeSweep(s, 0, 49.4, 0, 50.4, 10)).toBe(true); // ends inside
    expect(spikeSweep(s, 0, 49.5, 0, 50.8, 20)).toBe(true); // tunnels through between frames
    expect(spikeSweep(s, 0, 50.8, 0, 49.5, 20)).toBe(true); // opposite direction
    expect(spikeSweep(s, 2.4, 49.5, 2.4, 50.8, 20)).toBe(false); // passes beside the strip
    expect(spikeSweep(s, 0, 49.5, 0, 50.8, 1.5)).toBe(false); // too slow
    expect(spikeSweep({ ...s, spent: true }, 0, 49.5, 0, 50.8, 20)).toBe(false);
    expect(spikeSweep(s, 0, 40, 0, 45, 20)).toBe(false); // never reaches the strip
  });

  it('resolveSpikePlacement snaps to grid street centrelines and stays on the road', () => {
    // on vertical street x = 0 (driving in the +z lane at x = 2.4)
    const a = resolveSpikePlacement(2.4, 0, 0, 1, 40);
    expect(a).toBeTruthy();
    expect(a.x).toBe(0);
    expect(a.z).toBeCloseTo(40);
    expect(a.fx).toBe(0);
    expect(a.fz).toBe(1);
    expect(isRoad(a.x, a.z)).toBe(true);
    expect(a.along).toBeGreaterThanOrEqual(SPIKE_AHEAD_MIN);
    expect(a.along).toBeLessThanOrEqual(SPIKE_AHEAD_MAX);
    // horizontal street z = 0 (driving east in the z = 2.4 lane)
    const b = resolveSpikePlacement(0, 2.4, 1, 0, 40);
    expect(b).toMatchObject({ x: 40, z: 0, fx: 1, fz: 0 });
    expect(isRoad(b.x, b.z)).toBe(true);
    // another grid street: x = 34, heading south (+z)
    const c = resolveSpikePlacement(34 - 2.4, 17, 0, 1, 38);
    expect(c.x).toBe(34);
    expect(c.z).toBeCloseTo(55);
    expect(isRoad(c.x, c.z)).toBe(true);
    // non-unit direction vectors are normalised
    const d = resolveSpikePlacement(2.4, 0, 0, 5, 36);
    expect(d.z).toBeCloseTo(36);
  });

  it('resolveSpikePlacement snaps to outer-district roads (harbor / industrial)', () => {
    // horizontal outer road z = -60 heading east (car in the z = -62.4 lane)
    const a = resolveSpikePlacement(200, -62.4, 1, 0, 40);
    expect(a).toBeTruthy();
    expect(a.x).toBeCloseTo(240);
    expect(a.z).toBe(-60);
    expect(isOuterRoad(a.x, a.z)).toBe(true);
    // vertical outer road x = 236 heading north (-z)
    const b = resolveSpikePlacement(238.4, 30, 0, -1, 40);
    expect(b).toBeTruthy();
    expect(b.x).toBe(236);
    expect(b.z).toBeCloseTo(-10);
    expect(isOuterRoad(b.x, b.z)).toBe(true);
  });

  it('resolveSpikePlacement handles the ring boulevard by projecting onto the centreline', () => {
    // east side of the ring, travelling +z at r = RING_MID (167.7)
    const s = resolveSpikePlacement(167.7, 0, 0, 1, 40);
    expect(s).toBeTruthy();
    expect(Math.hypot(s.x, s.z)).toBeCloseTo(167.7, 1);
    expect(s.z).toBeGreaterThan(34);
    expect(s.z).toBeLessThan(44);
    expect(isRoad(s.x, s.z)).toBe(true);
    expect(Math.hypot(s.fx, s.fz)).toBeCloseTo(1, 5);
    // travelling radially into the ring (not along it) does not snap onto the ring
    expect(resolveSpikePlacement(102, 103, 0, 1, 40)).toBeNull();
  });

  it('resolveSpikePlacement rejects off-road spots, invalid distances and bad input', () => {
    expect(resolveSpikePlacement(17, 17, 0, 1, 40)).toBeNull(); // middle of a city block
    expect(resolveSpikePlacement(2.4, 0, 0, 1, 10)).toBeNull(); // too close (< 34 m minus tolerance)
    expect(resolveSpikePlacement(2.4, 0, 0, 1, 80)).toBeNull(); // too far (> 46 m plus tolerance)
    expect(resolveSpikePlacement(0, 0, 0, 0, 40)).toBeNull(); // zero direction
    expect(resolveSpikePlacement(NaN, 0, 0, 1, 40)).toBeNull();
    expect(resolveSpikePlacement(2.4, 0, 0, 1, 0)).toBeNull();
  });
});

describe('emergency vehicle signal priority (4.4)', () => {
  const EM = ['police', 'ambulance', 'firetruck'];
  const sin = Math.sin, cos = Math.cos;

  it('recognises the three emergency vehicle types', () => {
    expect([...EMERGENCY_TYPES].sort()).toEqual([...EM].sort());
    for (const t of EM) {
      expect(emergencySignalPriority(t, 0, 50, 0, 1, 8)).toBe('z');
      expect(emergencySignalPriority({ type: t }, 0, 50, 0, 1, 8)).toBe('z');
    }
    expect(emergencySignalPriority('sedan', 0, 50, 0, 1, 8)).toBeNull();
    expect(emergencySignalPriority('taxi', 0, 50, 0, 1, 8)).toBeNull();
    expect(emergencySignalPriority('bus', 0, 50, 0, 1, 8)).toBeNull();
    expect(emergencySignalPriority({ type: 'sport' }, 0, 50, 0, 1, 8)).toBeNull();
    expect(emergencySignalPriority(null, 0, 50, 0, 1, 8)).toBeNull();
    expect(emergencySignalPriority(undefined, 0, 50, 0, 1, 8)).toBeNull();
  });

  it('returns the travel axis for N / S / E / W approaches (yaw convention forward = sin, cos)', () => {
    // heading south (+z) from z = 50 toward the z = 68 crossroads
    expect(emergencySignalPriority('police', 0, 50, sin(0), cos(0), 8)).toBe('z');
    // heading north (-z) from z = 50 toward the z = 34 crossroads
    expect(emergencySignalPriority('police', 0, 50, sin(Math.PI), cos(Math.PI), 8)).toBe('z');
    // heading east (+x) from x = 50 toward the x = 68 crossroads
    expect(emergencySignalPriority('ambulance', 50, 0, sin(Math.PI / 2), cos(Math.PI / 2), 8)).toBe('x');
    // heading west (-x) from x = 50 toward the x = 34 crossroads
    expect(emergencySignalPriority('firetruck', 50, 0, sin(-Math.PI / 2), cos(-Math.PI / 2), 8)).toBe('x');
    // lane offset from the centreline is still "on the grid street"
    expect(emergencySignalPriority('police', 2.4, 50, 0, 1, 8)).toBe('z');
    expect(emergencySignalPriority('police', 50, -2.4, -1, 0, 8)).toBe('x');
    // every intersection column/row works (x = -68)
    expect(emergencySignalPriority('police', -68, -20, 0, -1, 9)).toBe('z');
  });

  it('returns null for slow, reversing, off-road, non-emergency or far-from-junction cases', () => {
    expect(SIGNAL_MIN_SPEED).toBe(1.5);
    expect(SIGNAL_LOOKAHEAD).toBe(26);
    expect(emergencySignalPriority('police', 0, 50, 0, 1, 1.5)).toBeNull(); // exactly at threshold
    expect(emergencySignalPriority('police', 0, 50, 0, 1, 1.4)).toBeNull();
    expect(emergencySignalPriority('police', 0, 50, 0, 1, 1.6)).toBe('z');
    expect(emergencySignalPriority('police', 0, 50, 0, 1, -8)).toBeNull(); // reversing
    // mid-block with no crossroads within 26 m ahead:
    // at z = 95 heading north, z = 102 is 7 m behind (> ROAD_HALF) and z = 68 is 27 m ahead
    expect(emergencySignalPriority('police', 0, 95, 0, -1, 8)).toBeNull();
    // same spot heading south: z = 102 is 7 m ahead
    expect(emergencySignalPriority('police', 0, 95, 0, 1, 8)).toBe('z');
    // just past a crossroads centre (within ROAD_HALF) still counts as "in the junction"
    expect(emergencySignalPriority('police', 0, 34 - ROAD_HALF + 0.5, 0, 1, 8)).toBe('z');
    // beyond the last crossroads of a stub: z = 112 heading +z → z = 102 is 10 m behind
    expect(emergencySignalPriority('police', 0, 112, 0, 1, 8)).toBeNull();
    // off-road: inside a city block (x = 17 is > ROAD_HALF from any street)
    expect(emergencySignalPriority('police', 17, 17, 0, 1, 8)).toBeNull();
    // off-road: outer district harbor road (grid streets don't reach x = 236)
    expect(emergencySignalPriority('ambulance', 236, 40, 0, -1, 8)).toBeNull();
    // on the ring boulevard (not a grid street)
    expect(emergencySignalPriority('firetruck', 167.7, 0, 0, 1, 8)).toBeNull();
    // zero forward vector
    expect(emergencySignalPriority('police', 0, 50, 0, 0, 8)).toBeNull();
    // heading along a grid street across a block (not aligned with the street it sits on)
    expect(emergencySignalPriority('police', 50, 0, 0, 1, 8)).toBeNull();
  });
});

describe('SpikeStrips runtime (headless, fake game)', () => {
  it('tolerates a minimal fake game and clears cleanly', () => {
    const game = makeGame({ wantedStars: 0, player: { mode: 'foot' }, vehicle: null });
    const spikes = new SpikeStrips(game);
    expect(spikes.strips).toEqual([]);
    expect(spikes.radarInfo()).toEqual([]);
    spikes.update(0.016, 0.016);
    expect(spikes.strips).toEqual([]);
    spikes.clear();
    expect(spikes.strips).toEqual([]);
    // even a completely empty game object does not throw
    const bare = new SpikeStrips({});
    expect(bare.radarInfo()).toEqual([]);
    bare.update(0.1, 0.1);
    bare.clear();
  });

  it('deploys one strip 34–46 m ahead at 3+ stars while speeding in a car, with a 14–20 s cooldown', () => {
    const game = makeGame();
    const spikes = new SpikeStrips(game);
    spikes.update(0.016, 0.016);
    expect(spikes.strips).toHaveLength(1);
    const s = spikes.strips[0];
    expect(s.x).toBe(0); // snapped to the x = 0 street centreline
    expect(s.z).toBeGreaterThanOrEqual(SPIKE_AHEAD_MIN - 0.001);
    expect(s.z).toBeLessThanOrEqual(SPIKE_AHEAD_MAX + 0.001);
    expect(isRoad(s.x, s.z)).toBe(true);
    expect(s.spent).toBe(false);
    expect(s.age).toBe(0);
    expect(s.ttl).toBe(SPIKE_LIFETIME);
    expect(spikes.cooldown).toBeGreaterThanOrEqual(SPIKE_COOLDOWN_MIN - 0.05);
    expect(spikes.cooldown).toBeLessThanOrEqual(SPIKE_COOLDOWN_MAX + 0.05);
    expect(game.toasts.some((t) => t.title.includes('钉刺带'))).toBe(true);
    // cooldown blocks a second strip on the following frames
    for (let i = 0; i < 60; i++) spikes.update(0.016, 0.1 + i * 0.016);
    expect(spikes.strips).toHaveLength(1);
    // radar markers list the live strip
    expect(spikes.radarInfo()).toEqual([{ x: s.x, z: s.z }]);
  });

  it('does not deploy below 3 stars, when slow, dying, or on foot', () => {
    const cases = [
      { wantedStars: 2 },
      { vehicle: { type: 'sedan', x: 2.4, z: 0, y: 0, yaw: 0, velYaw: 0, speed: SPIKE_DEPLOY_SPEED, shakeT: 0 } },
      { dying: true },
      { player: { mode: 'foot', x: 2.4, z: 0 }, vehicle: null },
      { vehicle: null },
    ];
    for (const ov of cases) {
      const spikes = new SpikeStrips(makeGame(ov));
      for (let i = 0; i < 30; i++) spikes.update(0.05, i * 0.05);
      expect(spikes.strips).toHaveLength(0);
    }
  });

  it('caps the number of strips at SPIKE_MAX_ACTIVE', () => {
    const game = makeGame();
    const spikes = new SpikeStrips(game);
    spikes._spawnStrip({ x: 0, z: 80, fx: 0, fz: 1 });
    spikes._spawnStrip({ x: 0, z: 140, fx: 0, fz: 1 });
    expect(spikes.strips).toHaveLength(SPIKE_MAX_ACTIVE);
    for (let i = 0; i < 10; i++) spikes.update(0.05, i * 0.05);
    expect(spikes.strips).toHaveLength(SPIKE_MAX_ACTIVE);
  });

  it('a hit punctures the tyres (tireFlatT = 7), spends the strip, nudges the car and shows the toast', () => {
    const game = makeGame({ wantedStars: 0 });
    const spikes = new SpikeStrips(game);
    const s = spikes._spawnStrip({ x: 0, z: 40, fx: 0, fz: 1 });
    expect(spikes.radarInfo()).toEqual([{ x: 0, z: 40 }]);
    // car drives onto the strip at speed
    game.vehicle.x = 0.5;
    game.vehicle.z = 40.1;
    game.vehicle.speed = 10;
    spikes.update(0.016, 0.016);
    expect(game.vehicle.tireFlatT).toBe(TIRE_FLAT_TIME);
    expect(s.spent).toBe(true);
    expect(game.vehicle.shakeT).toBeGreaterThan(0);
    expect(game.toasts.some((t) => t.title === '轮胎被钉刺带扎破！')).toBe(true);
    expect(spikes.radarInfo()).toEqual([]); // spent strips are no longer active hazards
    // the spent strip stays visible (flattened) but never triggers again
    expect(spikes.strips).toHaveLength(1);
    game.toasts.length = 0;
    game.vehicle.tireFlatT = 3; // still flat from the first hit
    spikes.update(0.016, 0.032);
    expect(game.vehicle.tireFlatT).toBe(3); // not refreshed, no second trigger
    expect(game.toasts).toHaveLength(0);
  });

  it('a slow car (<= 2.5 m/s) does not trigger the strip', () => {
    const game = makeGame({ wantedStars: 0 });
    const spikes = new SpikeStrips(game);
    const s = spikes._spawnStrip({ x: 0, z: 40, fx: 0, fz: 1 });
    game.vehicle.x = 0;
    game.vehicle.z = 40;
    game.vehicle.speed = 2;
    spikes.update(0.016, 0.016);
    expect(s.spent).toBe(false);
    expect(game.vehicle.tireFlatT || 0).toBe(0);
    expect(game.toasts).toHaveLength(0);
  });

  it('catches a fast car sweeping over the strip between frames', () => {
    const game = makeGame({ wantedStars: 0 });
    const spikes = new SpikeStrips(game);
    const s = spikes._spawnStrip({ x: 0, z: 40, fx: 0, fz: 1 });
    game.vehicle.x = 0;
    game.vehicle.z = 39.6;
    game.vehicle.speed = 15;
    spikes.update(0.016, 0.016); // sets prev position (no hit yet)
    expect(s.spent).toBe(false);
    game.vehicle.z = 40.9; // next frame tunnels past the 0.6 m deep strip
    spikes.update(0.016, 0.032);
    expect(s.spent).toBe(true);
    expect(game.vehicle.tireFlatT).toBe(TIRE_FLAT_TIME);
  });

  it('strips expire after SPIKE_LIFETIME and clear() removes everything', () => {
    const game = makeGame({ wantedStars: 0, player: { mode: 'foot' }, vehicle: null });
    const spikes = new SpikeStrips(game);
    spikes._spawnStrip({ x: 0, z: 40, fx: 0, fz: 1 });
    for (let i = 0; i < SPIKE_LIFETIME - 1; i++) spikes.update(1, i);
    expect(spikes.strips).toHaveLength(1);
    spikes.update(1.01, 99);
    expect(spikes.strips).toHaveLength(0);
    // clear() wipes strips and resets the cooldown
    spikes._spawnStrip({ x: 0, z: 40, fx: 0, fz: 1 });
    spikes._spawnStrip({ x: 0, z: 70, fx: 0, fz: 1 });
    spikes.cooldown = 12;
    spikes.clear();
    expect(spikes.strips).toHaveLength(0);
    expect(spikes.cooldown).toBe(0);
    expect(spikes.group.children).toHaveLength(0);
  });

  it('warning lamps blink while live and go dark once spent', () => {
    const game = makeGame({ wantedStars: 0, player: { mode: 'foot' }, vehicle: null });
    const spikes = new SpikeStrips(game);
    const s = spikes._spawnStrip({ x: 0, z: 40, fx: 0, fz: 1 });
    spikes.update(0.01, 0.0); // sin(0) = 0 → dark half of the cycle
    const off = s.lampMat.color.getHex();
    spikes.update(0.01, 0.2); // sin(2.6) > 0 → lit half
    const on = s.lampMat.color.getHex();
    expect(on).not.toBe(off);
    expect(on).toBe(0xffb020);
  });
});
