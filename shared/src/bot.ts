import { dist, hasLineOfSight } from './collision';
import { BREAKER_POS, CONSOLE_POS, FUSEBOX_POS, LOCKERS, PATROL_POINTS, SHUTTERS, cellCenter } from './map';
import { NavGrid } from './nav';
import { Keypad } from './puzzles';
import type { RoundSim } from './round';
import type { PlayerInput, Vec2 } from './types';

/**
 * Test-only autopilot. It plays through the same PlayerInput a human produces, so a
 * finished round proves the objectives, reach checks and collision really line up.
 */
export class Bot {
  private readonly nav: NavGrid;
  private path: Vec2[] = [];
  private repathIn = 0;
  private wasPressing = false;
  private refuge: Vec2 | null = null;
  private hiddenFor = 0;
  private keyIn = 0;

  constructor(private readonly sim: RoundSim) {
    this.nav = new NavGrid({ allowAirlock: true, blocked: [SHUTTERS[sim.closedShutter]] });
  }

  private goal(): { at: Vec2 & { y?: number }; interact: boolean } {
    const { sim } = this;
    const p = sim.player.pos;
    // Exercise the side quest and the tools as well as the main objective.
    const near = <T extends Vec2>(list: T[]) => list.sort((a, b) => dist(a, p) - dist(b, p))[0] as T | undefined;
    if (sim.phase === 'COLLECT' || sim.lockBoxes.some((b) => !b.puzzle.solved)) {
      const cell = near(sim.components.filter((c) => !c.taken && !c.locked));
      if (cell) return { at: cell, interact: true };
      const item = near(sim.pickups.filter((i) => !i.taken && !i.locked && ['fuse', 'map', 'bat', 'stapler', 'plunger', 'duck'].includes(i.item)
        && !sim.inventory.slots.some((s) => s?.item === i.item)));
      if (item) return { at: { ...item, y: item.y + 0.15 }, interact: true };
      const unread = near(sim.notes.filter((n) => !n.read));
      const box = near(sim.lockBoxes.filter((b) => !b.puzzle.solved && !(b.puzzle instanceof Keypad && unread)));
      if (box) return { at: { ...box, y: box.y + 0.25 }, interact: true };
      if (unread) return { at: unread, interact: true };
    }
    if (sim.hasFuse) return { at: FUSEBOX_POS, interact: true };
    if (sim.phase === 'BREAKER') return { at: BREAKER_POS, interact: true };
    if (sim.phase === 'SIGNAL') return { at: CONSOLE_POS, interact: true };
    if (sim.phase === 'UNLOCKING') return { at: cellCenter(13, 21), interact: false };
    return { at: cellCenter(16, 21), interact: false };
  }

  /** The point we can reach well before the hunter does. */
  private pickRefuge(): Vec2 {
    const { player, monster, boxes, monsterNav } = this.sim;
    const length = (from: Vec2, to: Vec2) => {
      let at = from;
      let total = 0;
      for (const p of monsterNav.findPath(from, to, boxes, 0.45)) {
        total += dist(at, p);
        at = p;
      }
      return total;
    };
    let best = PATROL_POINTS[0];
    let bestScore = -Infinity;
    for (const p of PATROL_POINTS) {
      if (dist(p, player.pos) <= 4) continue;
      const score = length(monster.pos, p) - length(player.pos, p) * 1.1;
      if (score > bestScore) {
        best = p;
        bestScore = score;
      }
    }
    return best;
  }

  next(dt: number): PlayerInput {
    const { sim } = this;
    const p = sim.player;
    const m = sim.monster;
    let { at, interact } = this.goal();
    const seesMe = m.canSee(
      { pos: p.pos, crouching: false, flashlight: p.flashlight, hidden: false, invulnerable: false }, sim.boxes,
    );
    const input: PlayerInput = {
      moveX: 0, moveY: 0, sprint: false, crouch: false, yaw: p.yaw, pitch: 0, interactPressed: false,
      interactHeld: false, usePressed: false, flashlightPressed: false, selectSlot: null,
    };
    // Working a puzzle at roughly human speed.
    if (sim.puzzle) {
      this.keyIn -= dt;
      const key = this.keyIn <= 0 || sim.cageLock ? sim.puzzle.hint() : null;
      if (key) this.keyIn = 0.4;
      input.puzzleKey = key;
      return input;
    }
    const hunted = m.state === 'CHASE';
    input.sprint = hunted;

    // Cornered: swing, if there is anything to swing.
    const armed = sim.inventory.slots.findIndex((s) => s && s.item !== 'duck' && s.item !== 'noodles');
    if (p.locker === null && hunted && armed >= 0 && m.stunned <= 0 && dist(m.pos, p.pos) < 2.4) {
      input.yaw = Math.atan2(-(m.pos.x - p.pos.x), -(m.pos.z - p.pos.z));
      if (sim.inventory.active !== armed) input.selectSlot = armed;
      else input.usePressed = true;
      return input;
    }

    if (p.locker !== null) {
      this.hiddenFor += dt;
      const safe = m.state === 'PATROL' && dist(m.pos, p.pos) > 7;
      input.interactPressed = p.compromised || safe || this.hiddenFor > 25;
      return input;
    }
    this.hiddenFor = 0;
    // Close enough to finish the round: commit. Otherwise run like a sensible person.
    const commit = sim.phase === 'ESCAPE' && dist(p.pos, at) < 14;
    if (hunted && !commit) {
      const locker = LOCKERS.find((l) => dist(l, p.pos) < 6);
      if (locker && !seesMe) {
        at = { ...locker, y: 1.3 };
        interact = true;
      } else {
        if (!this.refuge || dist(this.refuge, p.pos) < 2) this.refuge = this.pickRefuge();
        at = this.refuge;
        interact = false;
      }
    } else {
      this.refuge = null;
    }

    const close = dist(p.pos, at) < 2.15 && hasLineOfSight(p.pos, at, sim.boxes.filter((b) => b.kind === 'wall'));
    if (interact && close) {
      input.yaw = Math.atan2(-(at.x - p.pos.x), -(at.z - p.pos.z));
      input.pitch = Math.atan2((at.y ?? 1) - 1.62, dist(p.pos, at));
      input.interactHeld = true;
      input.interactPressed = !this.wasPressing;
      this.wasPressing = input.interactPressed;
      return input;
    }
    this.wasPressing = false;

    this.repathIn -= dt;
    if (this.repathIn <= 0 || this.path.length === 0) {
      this.path = this.nav.findPath(p.pos, at, sim.boxes, 0.45);
      this.repathIn = 0.5;
    }
    while (this.path.length > 1 && dist(this.path[0], p.pos) < 0.25) this.path.shift();
    const next = this.path[0];
    if (next) {
      input.yaw = Math.atan2(-(next.x - p.pos.x), -(next.z - p.pos.z));
      input.moveY = dist(next, p.pos) > 0.05 ? 1 : 0;
    }
    // Throw the duck once the hunter is close but has lost sight of us.
    const slot = sim.inventory.slots.findIndex((s) => s?.item === 'duck');
    if (slot >= 0 && hunted && !seesMe && dist(m.pos, p.pos) < 12) {
      if (sim.inventory.active !== slot) input.selectSlot = slot;
      else input.usePressed = true;
    }
    return input;
  }
}
