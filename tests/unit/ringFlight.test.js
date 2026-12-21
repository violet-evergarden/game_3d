import { describe, it, expect } from 'vitest';
import { RING_FLIGHT, ringFlightPose, ringFlightTarget } from '../../src/scene/Carnival.js';

describe('carnival ring 3D flight (4.9)', () => {
  it('exposes flight constants', () => {
    expect(RING_FLIGHT.DURATION).toBe(0.45);
    expect(RING_FLIGHT.SETTLE_DURATION).toBe(0.45);
    expect(RING_FLIGHT.ARC_HEIGHT).toBe(1.6);
    expect(RING_FLIGHT.MAX_RINGS).toBe(3);
    expect(RING_FLIGHT.PEG_XS).toEqual([295.05, 295.6, 296.15]);
    expect(RING_FLIGHT.PEG_Y).toBe(1.45);
    expect(RING_FLIGHT.STALL_Z).toBe(236.08);
    expect(RING_FLIGHT.MISS_Z).toBe(234.9);
    expect(RING_FLIGHT.LAND_Y).toBe(0.22);
  });

  it('ringFlightPose follows a parabola from → to with arc height', () => {
    const from = { x: 294.4, y: 1.22, z: 233.4 };
    const to = { x: 296.15, y: 1.45, z: 236.08 };
    const p0 = ringFlightPose(0, from, to, 1.6);
    expect(p0.x).toBeCloseTo(from.x, 6);
    expect(p0.y).toBeCloseTo(from.y, 6);
    expect(p0.z).toBeCloseTo(from.z, 6);
    expect(p0.done).toBe(false);

    const mid = ringFlightPose(0.5, from, to, 1.6);
    expect(mid.x).toBeCloseTo((from.x + to.x) / 2, 6);
    expect(mid.z).toBeCloseTo((from.z + to.z) / 2, 6);
    expect(mid.y).toBeCloseTo((from.y + to.y) / 2 + 1.6, 6);
    expect(mid.done).toBe(false);

    const end = ringFlightPose(1, from, to, 1.6);
    expect(end.x).toBeCloseTo(to.x, 6);
    expect(end.y).toBeCloseTo(to.y, 6);
    expect(end.z).toBeCloseTo(to.z, 6);
    expect(end.done).toBe(true);

    // default arc height and clamping
    expect(ringFlightPose(0.25, from, to).y).toBeCloseTo(
      from.y + (to.y - from.y) * 0.25 + Math.sin(0.25 * Math.PI) * RING_FLIGHT.ARC_HEIGHT, 6,
    );
    expect(ringFlightPose(-1, from, to, 1.6)).toEqual(p0);
    expect(ringFlightPose(5, from, to, 1.6)).toEqual({ ...end, done: true });
  });

  it('ringFlightPose sanitises malformed input', () => {
    const p = ringFlightPose(NaN, null, undefined, NaN);
    expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)).toBe(true);
    expect(p).toEqual({ x: 0, y: 0, z: 0, done: false });
    const p2 = ringFlightPose('0.5', { x: '2', y: NaN, z: 4 }, { x: 10, y: 'bad', z: -2 }, 'x');
    expect(Number.isFinite(p2.x) && Number.isFinite(p2.y) && Number.isFinite(p2.z)).toBe(true);
  });

  it('ringFlightTarget lands on the three pegs by index, misses in front of the stall', () => {
    expect(ringFlightTarget({ landed: true, tier: 3 }, 0)).toEqual({ x: 295.05, y: 1.45, z: 236.08, landed: true });
    expect(ringFlightTarget({ landed: true, tier: 2 }, 1)).toEqual({ x: 295.6, y: 1.45, z: 236.08, landed: true });
    expect(ringFlightTarget({ landed: true, tier: 1 }, 2)).toEqual({ x: 296.15, y: 1.45, z: 236.08, landed: true });
    // tier >= 1 counts as landed even if `landed` is omitted
    expect(ringFlightTarget({ id: 'great', tier: 2 }, 4)).toEqual({ x: 295.6, y: 1.45, z: 236.08, landed: true });
    // miss → ground in front of the stall, offset by throw index
    expect(ringFlightTarget({ landed: false, tier: 0, id: 'miss' }, 0)).toEqual({ x: 295.15, y: 0.22, z: 234.9, landed: false });
    expect(ringFlightTarget({ landed: false, tier: 0, id: 'miss' }, 1)).toEqual({ x: 295.6, y: 0.22, z: 234.9, landed: false });
    expect(ringFlightTarget({ landed: false, tier: 0, id: 'miss' }, 2)).toEqual({ x: 296.05, y: 0.22, z: 234.9, landed: false });
    // landed:true is authoritative for the landing spot (tier only drives the glow)
    expect(ringFlightTarget({ landed: true, tier: 0 }, 0)).toEqual({ x: 295.05, y: 1.45, z: 236.08, landed: true });
    // malformed result / index safe
    expect(ringFlightTarget(null, -3)).toEqual({ x: 295.15, y: 0.22, z: 234.9, landed: false });
    expect(ringFlightTarget('x', 'bad').landed).toBe(false);
    expect(ringFlightTarget({ landed: true }, NaN)).toEqual({ x: 295.05, y: 1.45, z: 236.08, landed: true });
  });
});
