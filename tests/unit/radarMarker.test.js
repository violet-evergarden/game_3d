import { describe, it, expect } from 'vitest';
import { radarRimMarker } from '../../src/ui/Radar.js';

describe('radar rim marker helper (4.12)', () => {
  const opts = { yaw: 0, range: 46, size: 300, margin: 18 };
  // R = 150, scale = (150 - 8) / 46 ≈ 3.087, lim = 132

  it('maps yaw 0 forward (+Z) to screen up and east (+X) to screen left (GTA rotating radar)', () => {
    const up = radarRimMarker(0, 10, opts);
    expect(up.x).toBeCloseTo(150, 6);
    expect(up.y).toBeLessThan(150);
    expect(up.clamped).toBe(false);
    const left = radarRimMarker(10, 0, opts);
    expect(left.x).toBeLessThan(150);
    expect(left.y).toBeCloseTo(150, 6);
    expect(left.clamped).toBe(false);
    // exact radius: 10 m north → 10 * 142/46 ≈ 30.87 px above centre
    expect(up.y).toBeCloseTo(150 - 10 * (142 / 46), 6);
  });

  it('clamps far markers onto the rim circle at radius R - margin and reports clamped', () => {
    const p = radarRimMarker(294.8, 180.4, opts);
    expect(p.clamped).toBe(true);
    expect(Math.hypot(p.x - 150, p.y - 150)).toBeCloseTo(132, 6);
    // far north stays centred horizontally
    const n = radarRimMarker(0, 1000, opts);
    expect(n.x).toBeCloseTo(150, 6);
    expect(n.y).toBeCloseTo(150 - 132, 6);
    expect(n.clamped).toBe(true);
    // far east clamps to the left rim
    const e = radarRimMarker(1000, 0, opts);
    expect(e.x).toBeCloseTo(150 - 132, 6);
    expect(e.y).toBeCloseTo(150, 6);
  });

  it('rotates with player yaw: forward = (sin yaw, cos yaw) always appears straight up', () => {
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 0.73, -2.1]) {
      // point 12 m straight ahead of the player in world space
      const fx = Math.sin(yaw) * 12;
      const fz = Math.cos(yaw) * 12;
      const p = radarRimMarker(fx, fz, { ...opts, yaw });
      expect(p.x).toBeCloseTo(150, 5);
      expect(p.y).toBeCloseTo(150 - 12 * (142 / 46), 5);
      expect(p.clamped).toBe(false);
    }
  });

  it('honours custom size / range / margin and tolerates invalid inputs', () => {
    const p = radarRimMarker(0, 1000, { yaw: 0, range: 46, size: 200, margin: 10 });
    expect(p.x).toBeCloseTo(100, 6);
    expect(p.y).toBeCloseTo(100 - 90, 6);
    // invalid values fall back safely to finite numbers
    const safe = radarRimMarker(NaN, Infinity, { yaw: NaN, range: -5, size: 0, margin: NaN });
    expect(Number.isFinite(safe.x)).toBe(true);
    expect(Number.isFinite(safe.y)).toBe(true);
    expect(safe.x).toBeCloseTo(150, 6);
    expect(safe.y).toBeCloseTo(150, 6);
    const zero = radarRimMarker(0, 0, opts);
    expect(zero).toEqual({ x: 150, y: 150, clamped: false });
  });
});
