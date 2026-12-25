import { expect, it } from 'vitest';
import { dist, isClearWalk } from '../shared/src/collision';
import { PLAYER } from '../shared/src/config';
import { FUSEBOX_POS, PLAYER_SPAWN, SHUTTERS, SPOTS } from '../shared/src/map';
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
    const isBox = spot === FUSEBOX_POS;
    Object.assign(sim.pickups[0], spot, { taken: isBox });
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
