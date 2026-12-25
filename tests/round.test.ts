import { describe, expect, it } from 'vitest';
import { ITEMS, MONSTER, NOODLES, PLAYER, ROUND, WEAPONS } from '../shared/src/config';
import { Inventory } from '../shared/src/items';
import { BREAKER_POS, CONSOLE_POS, FUSEBOX_POS, LOCKERS, cellCenter, cellOf, roomAt } from '../shared/src/map';
import { RoundSim } from '../shared/src/round';
import type { PlayerInput, SimEvent, Vec2 } from '../shared/src/types';

const DT = 1 / 60;
const idle = (over: Partial<PlayerInput> = {}): PlayerInput => ({
  moveX: 0, moveY: 0, sprint: false, crouch: false, yaw: 0, pitch: 0, interactPressed: false, interactHeld: false,
  usePressed: false, flashlightPressed: false, selectSlot: null, ...over,
});
/** A sim whose monster is parked far away unless a test moves it. */
function quiet(seed = 7) {
  const sim = new RoundSim(seed);
  sim.monster.update = () => {};
  return sim;
}
function run(sim: RoundSim, seconds: number, input = idle()): SimEvent[] {
  for (let i = 0; i < Math.round(seconds / DT); i++) sim.step(DT, input);
  return sim.drainEvents();
}
function face(sim: RoundSim, at: Vec2 & { y: number }, from: Vec2): Partial<PlayerInput> {
  sim.player.pos = { ...from };
  const d = Math.hypot(at.x - from.x, at.z - from.z);
  return { yaw: Math.atan2(-(at.x - from.x), -(at.z - from.z)), pitch: Math.atan2(at.y - PLAYER.eye, d) };
}
/** Centre of a neighbouring open cell. */
function beside(sim: RoundSim, at: Vec2): Vec2 {
  const { r, c } = cellOf(at);
  const [dr, dc] = [[0, 1], [0, -1], [1, 0], [-1, 0]].find(([a, b]) => sim.monsterNav.isOpen(r + a, c + b))!;
  return cellCenter(r + dr, c + dc);
}
const atBreaker = { x: BREAKER_POS.x + 1.3, z: BREAKER_POS.z };
const atConsole = { x: CONSOLE_POS.x - 1.3, z: CONSOLE_POS.z };

describe('objectives', () => {
  it('enforces order, counts each cell once, opens the exit and escapes', () => {
    const sim = quiet();
    let look = face(sim, BREAKER_POS, atBreaker);
    let ev = run(sim, 2, idle({ ...look, interactHeld: true, interactPressed: true }));
    expect(ev.some((e) => e.type === 'denied')).toBe(true);
    expect(sim.powered).toBe(false);
    look = face(sim, CONSOLE_POS, atConsole);
    run(sim, 6, idle({ ...look, interactHeld: true }));
    expect(sim.phase).toBe('COLLECT');

    for (const c of sim.components) {
      const l = face(sim, c, beside(sim, c));
      run(sim, 0.2, idle({ ...l, interactPressed: true }));
    }
    expect(sim.stats.components).toBe(3);
    expect(sim.phase).toBe('BREAKER');
    look = face(sim, BREAKER_POS, atBreaker);
    run(sim, 1.4, idle({ ...look, interactHeld: true }));
    expect(sim.phase).toBe('SIGNAL');
    look = face(sim, CONSOLE_POS, atConsole);
    run(sim, 5.1, idle({ ...look, interactHeld: true }));
    expect(sim.phase).toBe('UNLOCKING');
    expect(sim.exitOpen).toBe(false);
    ev = run(sim, ROUND.exitDelay + 0.1);
    expect(ev.some((e) => e.type === 'exit-open')).toBe(true);
    sim.player.pos = cellCenter(13, 21);
    ev = run(sim, 3, idle({ yaw: Math.PI, moveY: 1 }));
    expect(ev.filter((e) => e.type === 'end')).toEqual([{ type: 'end', outcome: 'escaped' }]);
  });

  it('ends on timeout exactly once', () => {
    const sim = quiet();
    const ends = run(sim, ROUND.duration + 2).filter((e) => e.type === 'end');
    expect(ends).toEqual([{ type: 'end', outcome: 'timeout' }]);
  });

  it('varies layouts by seed, one cell per room, and is reproducible', () => {
    const key = (s: number) => JSON.stringify(new RoundSim(s).components);
    expect(key(3)).toBe(key(3));
    expect(new Set([1, 2, 3, 4, 5, 6].map(key)).size).toBeGreaterThan(3);
    for (let s = 0; s < 50; s++) {
      const c = new RoundSim(s).components;
      expect(c.length).toBe(3);
      expect(new Set(c.map(roomAt)).size).toBe(3);
    }
  });
});

describe('movement', () => {
  it('sprint drains stamina, locks when exhausted, then recovers', () => {
    const sim = quiet();
    sim.player.pos = cellCenter(13, 1);
    run(sim, 5.8, idle({ yaw: -Math.PI / 2, moveY: 1, sprint: true }));
    expect(sim.player.exhausted).toBe(true);
    expect(sim.player.sprinting).toBe(false);
    run(sim, 4);
    expect(sim.player.exhausted).toBe(false);
  });

  it('cannot leave the vestibule through walls at any heading', () => {
    for (let a = 0; a < 16; a++) {
      const sim = quiet();
      run(sim, 3, idle({ yaw: Math.PI / 2 + (a / 15) * Math.PI, moveY: 1, sprint: true }));
      expect(roomAt(sim.player.pos)).toBe('entry');
    }
  });
});

describe('cursed rubber duck', () => {
  it('is thrown once per press, lands, squeaks three times and makes decoy noise there', () => {
    const sim = quiet();
    sim.inventory.add('duck');
    sim.inventory.add('duck');
    const ev = run(sim, 0.5, idle({ usePressed: true })); // held down: cooldown must block repeats
    expect(ev.filter((e) => e.type === 'duck-throw').length).toBe(1);
    expect(sim.inventory.held?.count).toBe(1);
    const later = run(sim, 4);
    expect(later.filter((e) => e.type === 'duck-squeak').length).toBe(3);
    const decoy = sim.noise.events.find((n) => n.source === 'decoy')!;
    expect(decoy.x).toBeCloseTo(sim.ducks[0].x);
    expect(Math.hypot(sim.ducks[0].x - sim.player.pos.x, sim.ducks[0].z - sim.player.pos.z)).toBeGreaterThan(3);
  });
});

describe('emergency noodles', () => {
  const start = () => {
    const sim = quiet();
    sim.inventory.add('noodles');
    sim.player.stamina = 10;
    sim.step(DT, idle({ usePressed: true }));
    return sim;
  };
  it('restores stamina only on completion, costs one charge and makes noise', () => {
    const sim = start();
    expect(sim.noise.events.some((n) => n.source === 'slurp')).toBe(true);
    expect(sim.inventory.held?.count).toBe(1);
    const ev = run(sim, NOODLES.duration + 0.1);
    expect(ev.some((e) => e.type === 'slurp-done')).toBe(true);
    expect(sim.player.stamina).toBeGreaterThanOrEqual(10 + NOODLES.restore);
    expect(sim.inventory.held).toBeNull();
  });
  it('is interrupted by sprinting and keeps the charge', () => {
    const sim = start();
    const ev = run(sim, 0.1, idle({ sprint: true, moveY: 1 }));
    expect(ev).toContainEqual({ type: 'slurp-cancel', reason: 'sprint' });
    expect(sim.inventory.held?.count).toBe(1);
    expect(sim.player.stamina).toBeLessThan(20);
  });
  it('is interrupted when a chase begins', () => {
    const sim = new RoundSim(7);
    sim.inventory.add('noodles');
    sim.player.stamina = 10;
    sim.player.pos = cellCenter(13, 8);
    sim.monster.pos = cellCenter(13, 5);
    sim.monster.yaw = -Math.PI / 2;
    sim.step(DT, idle({ usePressed: true }));
    expect(run(sim, 2)).toContainEqual({ type: 'slurp-cancel', reason: 'chase' });
  });
});

describe('damage and hiding', () => {
  it('takes three separated hits to lose', () => {
    const sim = new RoundSim(7);
    sim.player.pos = cellCenter(13, 8);
    sim.monster.pos = cellCenter(13, 6);
    sim.monster.yaw = -Math.PI / 2;
    const hits: number[] = [];
    while (!sim.outcome) {
      sim.step(DT, idle());
      if (sim.drainEvents().some((e) => e.type === 'hit')) hits.push(sim.time);
    }
    expect(sim.outcome).toBe('caught');
    expect(hits.length).toBe(PLAYER.health);
    for (let i = 1; i < hits.length; i++) expect(hits[i] - hits[i - 1]).toBeGreaterThan(MONSTER.hitCooldownTime);
  });
  it('a locker hides the player unless the monster watched them get in', () => {
    for (const watched of [false, true]) {
      const sim = new RoundSim(7);
      const l = LOCKERS.find((k) => roomAt(k) === 'hall')!;
      const look = face(sim, { ...l, y: 1.3 }, { x: l.x, z: l.z + 1 });
      sim.monster.pos = { x: l.x + 6, z: l.z + 1 };
      sim.monster.yaw = Math.PI / 2;
      if (watched) sim.monster.state = 'CHASE';
      sim.step(DT, idle({ ...look, interactPressed: true }));
      expect(sim.player.locker).toBe(l.id);
      expect(sim.player.compromised).toBe(watched);
      const hit = run(sim, 5, idle(look)).some((e) => e.type === 'hit');
      expect(hit).toBe(watched);
    }
  });
});

describe('inventory', () => {
  it('caps stacks and never goes negative', () => {
    const inv = new Inventory();
    for (let i = 0; i < 6; i++) inv.add('duck');
    expect(inv.held?.count).toBe(ITEMS.duck.maxStack);
    for (let i = 0; i < ITEMS.duck.maxStack; i++) expect(inv.consume('duck')).toBe(true);
    expect(inv.consume('duck')).toBe(false);
  });
});

describe('random placement', () => {
  it('puts every kind of pickup in many different rooms, without overlaps', () => {
    const rooms: Record<string, Set<string>> = {};
    for (let seed = 0; seed < 120; seed++) {
      const sim = new RoundSim(seed);
      const all = [...sim.components, ...sim.pickups];
      expect(new Set(all.map((p) => `${p.x},${p.z}`)).size).toBe(all.length);
      expect(sim.pickups.filter((p) => p.item === 'fuse').length).toBe(1);
      expect(sim.pickups.filter((p) => p.item === 'map').length).toBe(1);
      expect(roomAt(sim.pickups[0])).toBe('entry');
      for (const p of sim.pickups) (rooms[p.item] ??= new Set()).add(roomAt(p));
      for (const c of sim.components) (rooms.cell ??= new Set()).add(roomAt(c));
    }
    for (const [item, seen] of Object.entries(rooms)) expect(seen.size, item).toBeGreaterThanOrEqual(6);
  });
});

describe('fuse and map', () => {
  it('needs the fuse to fix the lights, once, and a new round loses both', () => {
    const sim = quiet();
    const look = face(sim, FUSEBOX_POS, { x: FUSEBOX_POS.x - 1.2, z: FUSEBOX_POS.z });
    let ev = run(sim, 0.1, idle({ ...look, interactPressed: true }));
    expect(ev.some((e) => e.type === 'denied')).toBe(true);
    expect(sim.lightsOn).toBe(false);
    for (const item of ['fuse', 'map']) {
      const p = sim.pickups.find((i) => i.item === item)!;
      const l = face(sim, { ...p, y: p.y + 0.15 }, beside(sim, p));
      run(sim, 0.05, idle({ ...l, interactPressed: true }));
    }
    expect([sim.hasFuse, sim.hasMap]).toEqual([true, true]);
    ev = run(sim, 0.1, idle({ ...face(sim, FUSEBOX_POS, { x: FUSEBOX_POS.x - 1.2, z: FUSEBOX_POS.z }), interactPressed: true }));
    expect(ev.filter((e) => e.type === 'lights-on').length).toBe(1);
    expect([sim.lightsOn, sim.hasFuse, sim.phase]).toEqual([true, false, 'COLLECT']);
    const next = new RoundSim(8);
    expect([next.lightsOn, next.hasFuse, next.hasMap]).toEqual([false, false, false]);
  });
});

describe('weapons', () => {
  /** Monster 2 m ahead in the south corridor, about to attack. */
  const duel = (item: 'bat' | 'plunger' | 'stapler', gap = 2) => {
    const sim = new RoundSim(7);
    sim.inventory.add(item);
    sim.player.pos = cellCenter(13, 8);
    sim.monster.pos = { x: sim.player.pos.x + gap, z: sim.player.pos.z };
    sim.monster.yaw = Math.PI / 2;
    sim.monster.state = 'CHASE';
    return sim;
  };
  const aim = idle({ yaw: -Math.PI / 2, usePressed: true });

  it('bat stuns, then only flinches until the immunity passes', () => {
    const sim = duel('bat');
    sim.step(DT, aim);
    expect(sim.drainEvents()).toContainEqual({ type: 'attack', item: 'bat', result: 'stunned' });
    expect(sim.inventory.held?.count).toBe(ITEMS.bat.charges - 1);
    const at = { ...sim.monster.pos };
    run(sim, WEAPONS.bat.stun - 0.3);
    expect(sim.monster.pos).toEqual(at);
    sim.player.pos = { x: sim.monster.pos.x - 1.5, z: sim.monster.pos.z };
    sim.step(DT, aim);
    expect(sim.drainEvents()).toContainEqual({ type: 'attack', item: 'bat', result: 'flinch' });
  });
  it('mashing the bat cannot hold the monster forever', () => {
    const sim = duel('bat');
    const ev = run(sim, 40, idle({ yaw: -Math.PI / 2, usePressed: true }));
    expect(ev.some((e) => e.type === 'weapon-spent')).toBe(true);
    expect(ev.some((e) => e.type === 'hit')).toBe(true);
  });
  it('plunger sticks, and the monster leaves', () => {
    const sim = duel('plunger');
    sim.step(DT, aim);
    expect(sim.monster.plungered).toBe(true);
    expect(sim.inventory.held).toBeNull();
    run(sim, WEAPONS.plunger.stun + 0.1);
    expect(sim.monster.state).toBe('COOLDOWN');
    expect(run(sim, 3).some((e) => e.type === 'hit')).toBe(false);
  });
  it('staples reach across a room but not through walls, and each shot is spent', () => {
    const sim = duel('stapler', 8);
    sim.step(DT, aim);
    expect(sim.monster.stunned).toBeGreaterThan(0);
    const wall = duel('stapler', 4);
    wall.monster.pos = cellCenter(11, 9);
    wall.step(DT, idle({ yaw: 0, usePressed: true }));
    expect(wall.drainEvents()).toContainEqual({ type: 'attack', item: 'stapler', result: 'miss' });
    expect(wall.inventory.held?.count).toBe(ITEMS.stapler.charges - 1);
  });
  it('a melee miss costs nothing', () => {
    const sim = duel('bat', 6);
    sim.step(DT, aim);
    expect(sim.inventory.held?.count).toBe(ITEMS.bat.charges);
  });
});
