import { describe, it, expect } from 'vitest';
import { radarRangeForMode, radarClickOffset } from '../../src/game/WaypointSystem.js';

describe('waypoint radar helpers (4.4 WaypointSystem extraction)', () => {
  it('uses mode-specific radar ranges (foot 46 / bike 58 / car 80)', () => {
    expect(radarRangeForMode('foot')).toBe(46);
    expect(radarRangeForMode('bike')).toBe(58);
    expect(radarRangeForMode('car')).toBe(80);
    expect(radarRangeForMode(undefined)).toBe(46);
  });

  it('inverse-maps radar pixels back to the original world offset for every yaw', () => {
    const S = 240, R = S / 2;
    for (const mode of ['foot', 'bike', 'car']) {
      const range = radarRangeForMode(mode);
      const scale = (R - 8) / range;
      for (const yaw of [0, 0.6, Math.PI / 2, Math.PI, -2.1]) {
        const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
        for (const [dx, dz] of [[10, 0], [0, 12], [-6, 8], [5, -5], [-9, -4]]) {
          // forward projection as used by Radar.draw(): right = (-cos, sin), forward = (sin, cos) maps to screen up
          const dxs = (dx * -cosY + dz * sinY) * scale;
          const dys = -(dx * sinY + dz * cosY) * scale;
          const back = radarClickOffset(dxs, dys, R, yaw, range);
          expect(back.dx).toBeCloseTo(dx, 6);
          expect(back.dz).toBeCloseTo(dz, 6);
        }
      }
    }
  });

  it('maps the radar centre to the player and scales linearly with the range', () => {
    const center = radarClickOffset(0, 0, 120, 1.2, 46);
    expect(center.dx).toBeCloseTo(0, 9);
    expect(center.dz).toBeCloseTo(0, 9);
    const near = radarClickOffset(30, 0, 120, 0, 46);
    const far = radarClickOffset(30, 0, 120, 0, 80);
    expect(far.dx / near.dx).toBeCloseTo(80 / 46, 6);
  });
});
