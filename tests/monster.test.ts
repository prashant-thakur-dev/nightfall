import { describe, expect, it } from 'vitest';
import { MONSTER, NOISE } from '../shared/src/config';
import { dist } from '../shared/src/collision';
import { STATIC_BOXES, SHUTTERS, cellCenter } from '../shared/src/map';
import { Monster, type MonsterContext, type MonsterTarget } from '../shared/src/monster';
import { NavGrid } from '../shared/src/nav';
import { NoiseField, audibility } from '../shared/src/noise';
import { createRng } from '../shared/src/rng';
import type { SimEvent, Vec2 } from '../shared/src/types';

const DT = 1 / 60;
function setup(spawn: Vec2, playerAt: Vec2, hidden = false) {
  const monster = new Monster(spawn, createRng(1));
  const noise = new NoiseField();
  const events: SimEvent[] = [];
  let hits = 0;
  const target: MonsterTarget = {
    pos: playerAt, crouching: false, flashlight: true, hidden, invulnerable: false,
  };
  const ctx: MonsterContext = {
    now: 0, targets: [target], noises: noise.events, boxes: STATIC_BOXES,
    nav: new NavGrid({ allowAirlock: false, blocked: [SHUTTERS[0]] }),
    powered: false, stalk: null, emit: (e) => events.push(e), onHit: () => { hits++; },
  };
  const run = (seconds: number, until?: () => boolean) => {
    for (let t = 0; t < seconds; t += DT) {
      ctx.now += DT;
      noise.prune(ctx.now);
      monster.update(DT, ctx);
      if (until?.()) return true;
    }
    return false;
  };
  /** Hold the patrol still so the test controls the geometry. */
  const hold = () => Object.assign(monster, { pause: 5 });
  return { hold, monster, noise, events, target, ctx, run, hits: () => hits };
}
const FAR = cellCenter(17, 11);
const west = -Math.PI / -2; // yaw facing -x

describe('monster', () => {
  it('patrols around the whole facility without sticking', () => {
    const s = setup(cellCenter(4, 20), FAR, true);
    const cells = new Set<string>();
    let still = 0;
    let worst = 0;
    let last = { ...s.monster.pos };
    s.run(240, () => {
      still = dist(last, s.monster.pos) < 1e-6 ? still + DT : 0;
      worst = Math.max(worst, still);
      last = { ...s.monster.pos };
      cells.add(`${Math.floor(last.x / 8)},${Math.floor(last.z / 8)}`);
      return false;
    });
    expect(s.monster.state).toBe('PATROL');
    expect(worst).toBeLessThan(MONSTER.patrolPause + 0.5);
    expect(cells.size).toBeGreaterThan(8);
  });

  it('builds awareness before chasing a visible player, then lands a telegraphed hit', () => {
    const s = setup(cellCenter(6, 12), cellCenter(6, 8));
    s.monster.yaw = west;
    s.hold();
    s.run(0.2);
    expect(s.monster.state).not.toBe('CHASE');
    expect(s.run(2, () => s.monster.state === 'CHASE')).toBe(true);
    expect(s.run(6, () => s.hits() > 0)).toBe(true);
    expect(s.events.some((e) => e.type === 'monster-lunge')).toBe(true);
    expect(s.monster.state).toBe('COOLDOWN');
    s.run(3);
    expect(s.hits()).toBe(1);
  });

  it('cannot see through walls, behind itself, or into a locker', () => {
    const s = setup(cellCenter(6, 4), cellCenter(4, 4));
    s.monster.yaw = 0;
    expect(s.monster.canSee(s.target, STATIC_BOXES)).toBe(false);
    s.target.pos = cellCenter(6, 8);
    s.monster.yaw = west;
    expect(s.monster.canSee(s.target, STATIC_BOXES)).toBe(false);
    s.monster.yaw = -west;
    expect(s.monster.canSee(s.target, STATIC_BOXES)).toBe(true);
    s.target.hidden = true;
    expect(s.monster.canSee(s.target, STATIC_BOXES)).toBe(false);
  });

  it('searches the last known position instead of tracking a vanished player, then gives up', () => {
    const s = setup(cellCenter(6, 12), cellCenter(6, 8));
    s.monster.yaw = west;
    s.hold();
    s.run(2, () => s.monster.state === 'CHASE');
    s.target.hidden = true;
    expect(s.run(MONSTER.chaseBlindMax + 1, () => s.monster.state === 'SEARCH')).toBe(true);
    expect(dist(s.monster.pos, cellCenter(6, 8))).toBeLessThan(4);
    expect(s.run(MONSTER.searchMax + 1, () => s.monster.state === 'COOLDOWN')).toBe(true);
    expect(s.run(MONSTER.cooldownTime + 1, () => s.monster.state === 'PATROL')).toBe(true);
  });

  it('tires of a chase it cannot finish and withdraws', () => {
    const s = setup(cellCenter(6, 12), cellCenter(6, 8));
    s.monster.yaw = west;
    s.hold();
    s.target.invulnerable = true;
    expect(s.run(3, () => s.monster.state === 'CHASE')).toBe(true);
    expect(s.run(MONSTER.chaseMax + 0.5, () => s.monster.state === 'COOLDOWN')).toBe(true);
    expect(s.hits()).toBe(0);
  });

  it('walks to a decoy, is confused, and returns to patrol in bounded time', () => {
    const s = setup(cellCenter(6, 12), FAR, true);
    const duck = cellCenter(6, 5);
    s.noise.emit(duck, NOISE.squeak, 'decoy', 0);
    const start = { ...s.monster.pos };
    s.run(DT * 2);
    expect(s.monster.state).toBe('INVESTIGATE');
    expect(dist(start, s.monster.pos)).toBeLessThan(0.2);
    expect(s.run(10, () => s.events.some((e) => e.type === 'monster-confused'))).toBe(true);
    expect(dist(s.monster.pos, duck)).toBeLessThan(0.6);
    expect(s.run(25, () => s.monster.state === 'PATROL')).toBe(true);
  });

  it('ignores out-of-range noise, and walls and age muffle sound', () => {
    const s = setup(cellCenter(6, 23), FAR, true);
    s.noise.emit(cellCenter(6, 1), NOISE.squeak, 'decoy', 0);
    s.run(1);
    expect(s.monster.state).toBe('PATROL');
    const n = { id: 1, ...cellCenter(6, 8), ...NOISE.sprint, time: 0, source: 'footstep' as const };
    const clear = audibility(n, cellCenter(6, 10), 0, STATIC_BOXES);
    expect(clear).toBeGreaterThan(audibility(n, cellCenter(4, 8), 0, STATIC_BOXES));
    expect(clear).toBeGreaterThan(audibility(n, cellCenter(6, 10), 2, STATIC_BOXES));
    expect(audibility(n, cellCenter(6, 10), NOISE.life + 1, STATIC_BOXES)).toBe(0);
  });
});
