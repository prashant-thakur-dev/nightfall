import { describe, expect, it } from 'vitest';
import { INTERACT } from '../shared/src/config';
import { dist, hasLineOfSight, isClearWalk, resolveCircle } from '../shared/src/collision';
import {
  BREAKER_POS, COLS, COMPONENT_SPOTS, CONSOLE_POS, DUCK_FIXED, GAGS, ITEM_SPOTS, LOCKERS, MAP_ROWS, NOODLES_FIXED,
  PATROL_POINTS, PLAYER_SPAWN, SHUTTERS, STATIC_BOXES, cellCenter, exitDoorBox, shutterBox,
} from '../shared/src/map';
import { NavGrid } from '../shared/src/nav';

describe('map', () => {
  it('is rectangular and sealed', () => {
    for (const row of MAP_ROWS) expect(row.length).toBe(COLS);
    expect(MAP_ROWS[0]).toMatch(/^#+$/);
    expect(MAP_ROWS.at(-1)).toMatch(/^#+$/);
    for (const row of MAP_ROWS) expect(row[0] + row.at(-1)).toBe('##');
  });

  it.each([0, 1])('keeps every point of interest reachable with shutter %i closed', (closed) => {
    const nav = new NavGrid({ allowAirlock: true, blocked: [SHUTTERS[closed]] });
    const boxes = [...STATIC_BOXES, shutterBox(closed)];
    const points = [
      ...COMPONENT_SPOTS, ...ITEM_SPOTS, ...GAGS, ...LOCKERS, ...PATROL_POINTS,
      DUCK_FIXED, NOODLES_FIXED, BREAKER_POS, CONSOLE_POS, cellCenter(16, 21),
    ];
    for (const p of points) {
      const path = nav.findPath(PLAYER_SPAWN, p, boxes, 0.35);
      expect(path.length, JSON.stringify(p)).toBeGreaterThan(0);
      expect(dist(path.at(-1)!, p), JSON.stringify(p)).toBeLessThan(INTERACT.range);
      let at = PLAYER_SPAWN;
      for (const next of path) {
        expect(isClearWalk(at, next, boxes, 0.3)).toBe(true);
        at = next;
      }
    }
  });

  it('walls stop movement and sight; low furniture only hides crouchers', () => {
    const pos = resolveCircle({ x: 2.1, z: 13 }, 0.35, STATIC_BOXES);
    expect(pos.x).toBeCloseTo(2.35);
    expect(hasLineOfSight(cellCenter(2, 3), cellCenter(6, 3), STATIC_BOXES)).toBe(false);
    const a = cellCenter(2, 12);
    const b = cellCenter(4, 12);
    expect(hasLineOfSight(a, b, STATIC_BOXES)).toBe(true);
    expect(hasLineOfSight(a, b, STATIC_BOXES, true)).toBe(false);
  });

  it('exit door seals the airlock', () => {
    expect(isClearWalk(cellCenter(13, 21), cellCenter(15, 21), [exitDoorBox()], 0.35)).toBe(false);
  });
});
