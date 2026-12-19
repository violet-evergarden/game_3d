import { describe, it, expect } from 'vitest';
import { CARNIVAL } from '../../src/scene/Carnival.js';
import { isCityWalkable } from '../../src/game/walkArea.js';
import { outerStructureBlocked, OUTER } from '../../src/game/outerZones.js';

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
