import { expect, it } from 'vitest';
import { dist, isClearWalk } from '../shared/src/collision';
import { INTERACT, PLAYER } from '../shared/src/config';
import { CAGES, FUSEBOX_POS, PLAYER_SPAWN, SHUTTERS, SPOTS, WALL_SLOTS, tileAt, cellOf } from '../shared/src/map';
import { NavGrid } from '../shared/src/nav';
import { RoundSim } from '../shared/src/round';

/** From anywhere a player can walk to near the spot, can they look at the item and get a prompt? */
it('every random spot can be picked up from several standing places', () => {
  const sim = new RoundSim(1);
  sim.monster.update = () => {};
  const nav = new NavGrid({ allowAirlock: true, blocked: [SHUTTERS[sim.closedShutter]] });
  for (const spot of [...SPOTS, FUSEBOX_POS]) {
    for (const p of sim.pickups) p.taken = true;
    for (const c of sim.components) c.taken = true;
    sim.notes.length = sim.lockBoxes.length = 0;
    const isBox = spot === FUSEBOX_POS;
    Object.assign(sim.pickups[0], spot, { taken: isBox, locked: false });
    let good = 0;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const at = { x: spot.x + Math.cos(a) * 1.5, z: spot.z + Math.sin(a) * 1.5 };
      if (!isClearWalk(at, { x: at.x + 0.01, z: at.z }, sim.boxes, PLAYER.radius)) continue;
      const path = nav.findPath(PLAYER_SPAWN, at, sim.boxes, PLAYER.radius);
      if (!path.length || dist(path[path.length - 1], at) > 0.1) continue;
      sim.player.pos = { ...at };
      const y = spot.y + (isBox ? 0 : 0.15);
      sim.step(1 / 60, {
        moveX: 0, moveY: 0, sprint: false, crouch: false, interactPressed: false, interactHeld: false, usePressed: false,
        flashlightPressed: false, selectSlot: null,
        yaw: Math.atan2(-(spot.x - at.x), -(spot.z - at.z)), pitch: Math.atan2(y - PLAYER.eye, dist(at, spot)),
      });
      if (sim.focus?.target.kind === (isBox ? 'fusebox' : 'item')) good++;
    }
    expect(good, JSON.stringify(spot)).toBeGreaterThanOrEqual(3);
  }
});

it('every wall slot can be read from the open floor in front of it, and every cage lets you out onto floor', () => {
  const nav = new NavGrid({ allowAirlock: false, blocked: [SHUTTERS[0], SHUTTERS[1]] });
  const { boxes } = new RoundSim(1);
  expect(WALL_SLOTS.length).toBeGreaterThan(30);
  for (const w of WALL_SLOTS) {
    const at = { x: w.x + w.nx * 0.97, z: w.z + w.nz * 0.97 };
    expect(dist(at, w)).toBeLessThan(INTERACT.range);
    expect(nav.findPath(PLAYER_SPAWN, at, boxes, PLAYER.radius).length, JSON.stringify(w)).toBeGreaterThan(0);
  }
  for (const c of CAGES) {
    const cell = cellOf(c);
    expect(tileAt(cell.r, cell.c)).toBe('K');
    expect(nav.findPath(PLAYER_SPAWN, c.out, boxes, 0.45).length).toBeGreaterThan(0);
    expect(isClearWalk(c.out, { x: c.out.x + 0.01, z: c.out.z }, boxes, 0.45)).toBe(true);
  }
});
