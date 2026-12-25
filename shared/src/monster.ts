import { MONSTER, WEAPONS } from './config';
import { dist, hasLineOfSight, isClearWalk, type Box } from './collision';
import { PATROL_POINTS } from './map';
import type { NavGrid } from './nav';
import { audibility } from './noise';
import type { Rng } from './rng';
import type { MonsterState, NoiseEvent, NoiseSource, SimEvent, Vec2, WeaponId } from './types';

export interface MonsterTarget {
  pos: Vec2;
  crouching: boolean;
  flashlight: boolean;
  /** In a locker the monster did not see them enter. */
  hidden: boolean;
  invulnerable: boolean;
}

export interface MonsterContext {
  now: number;
  targets: readonly MonsterTarget[];
  noises: readonly NoiseEvent[];
  boxes: readonly Box[];
  nav: NavGrid;
  powered: boolean;
  /** Set when it has had no contact for a while: a rough area to patrol next, never a sighting. */
  stalk: Vec2 | null;
  emit: (e: SimEvent) => void;
  onHit: (target: MonsterTarget) => void;
}

const angleDelta = (a: number, b: number): number => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/**
 * Finite-state hunter. It only ever knows what it has seen or heard: `goal` changes
 * on a sighting or an audible noise, never by reading a player's position directly.
 */
export class Monster {
  pos: Vec2;
  yaw = 0;
  state: MonsterState = 'PATROL';
  stateTime = 0;
  /** 0..1 suspicion; reaches 1 before a chase can begin. */
  awareness = 0;
  /** Seconds left standing at a decoy, head tilted. */
  confused = 0;
  windup = 0;
  speed = 0;
  /** Seconds left stunned by a weapon. Overlays the current state. */
  stunned = 0;
  /** A plunger is stuck to its face until it recovers. */
  plungered = false;
  /** Seconds left standing still, watching someone wake up in a cage. */
  staring = 0;

  private immune = 0;
  private stunnedBy: WeaponId | null = null;
  private goal: Vec2 | null = null;
  private goalScore = 0;
  private goalSource: NoiseSource | 'sight' = 'sight';
  private path: Vec2[] = [];
  private repathIn = 0;
  private pause = 0;
  private handledNoise = 0;
  private lastSeenAt = -Infinity;
  private blind = false;
  private cooldownFor = MONSTER.cooldownTime;
  private recover = 0;
  private searchLeft = 0;
  private recentPatrol: number[] = [];
  private stride = 0;

  constructor(spawn: Vec2, private readonly rng: Rng) {
    this.pos = { ...spawn };
  }

  canSee(t: MonsterTarget, boxes: readonly Box[]): boolean {
    if (t.hidden) return false;
    const d = dist(this.pos, t.pos);
    const chasing = this.state === 'CHASE';
    let range = chasing ? MONSTER.sightChase : t.flashlight ? MONSTER.sightLit : MONSTER.sightDark;
    if (t.crouching && !chasing) range *= MONSTER.crouchFactor;
    if (d > range) return false;
    const close = d < (chasing ? 6 : t.crouching ? 1.2 : MONSTER.closeRange);
    if (!close) {
      const dot = (-Math.sin(this.yaw) * (t.pos.x - this.pos.x) - Math.cos(this.yaw) * (t.pos.z - this.pos.z)) / d;
      if (dot < MONSTER.fovCos) return false;
    }
    return hasLineOfSight(this.pos, t.pos, boxes, t.crouching);
  }

  update(dt: number, ctx: MonsterContext): void {
    this.stateTime += dt;
    this.repathIn -= dt;
    this.speed = 0;
    this.immune = Math.max(0, this.immune - dt);
    if (this.stunned > 0) {
      this.stunned -= dt;
      if (this.stunned <= 0) this.wake(ctx);
      return;
    }

    const seen = this.blind ? null : this.sense(dt, ctx);
    if (seen && this.awareness >= 1 && this.state !== 'CHASE') this.enter('CHASE', ctx);

    switch (this.state) {
      case 'PATROL':
        this.patrol(dt, ctx, seen);
        break;
      case 'INVESTIGATE':
        this.investigate(dt, ctx, seen);
        break;
      case 'CHASE':
        this.chase(dt, ctx, seen);
        break;
      case 'SEARCH':
        this.search(dt, ctx, seen);
        break;
      case 'COOLDOWN':
        if (this.staring > 0) {
          this.staring -= dt;
          break;
        }
        if (this.blind) this.moveToGoal(dt, MONSTER.withdrawSpeed, ctx);
        if (this.stateTime >= this.cooldownFor) this.enter('PATROL', ctx);
        break;
    }
  }

  /** It has carried someone to a cage: stand at `at`, watch them, then leave. */
  dropOff(at: Vec2, prisoner: Vec2, stare: number, seconds: number): void {
    this.pos = { ...at };
    this.yaw = Math.atan2(-(prisoner.x - at.x), -(prisoner.z - at.z));
    this.state = 'COOLDOWN';
    this.stateTime = 0;
    this.cooldownFor = seconds;
    this.staring = stare;
    this.blind = true;
    this.awareness = 0;
    this.stunned = 0;
    this.path = [];
    this.repathIn = 0;
    this.goal = this.farPoint();
  }

  /** Struck by a weapon from `from`. A recent stun reduces the next one to a flinch. */
  takeHit(by: WeaponId, from: Vec2, boxes: readonly Box[]): 'stunned' | 'flinch' {
    const w = WEAPONS[by];
    const full = this.immune <= 0 || by === 'plunger';
    this.windup = 0;
    this.goal = { ...from };
    this.goalSource = 'sight';
    if (!full) {
      this.stunned = Math.max(this.stunned, MONSTER.flinch);
      this.stunnedBy ??= by;
      return 'flinch';
    }
    this.stunned = w.stun;
    this.stunnedBy = by;
    this.immune = w.stun + MONSTER.stunImmunity;
    if (by === 'plunger') this.plungered = true;
    const d = dist(this.pos, from);
    if (w.knock > 0 && d > 0.01) {
      const to = {
        x: this.pos.x + ((this.pos.x - from.x) / d) * w.knock,
        z: this.pos.z + ((this.pos.z - from.z) / d) * w.knock,
      };
      if (isClearWalk(this.pos, to, boxes, MONSTER.radius)) this.pos = to;
    }
    return 'stunned';
  }

  /** Come round angry, or, with a plunger on its face, leave to deal with that. */
  private wake(ctx: MonsterContext): void {
    const by = this.stunnedBy;
    this.stunned = 0;
    this.stunnedBy = null;
    if (by === 'plunger') {
      this.withdraw(MONSTER.plungerWithdraw, ctx);
      this.plungered = true;
      return;
    }
    const goal = this.goal;
    if (this.state !== 'CHASE') this.enter('CHASE', ctx);
    this.goal = goal;
    this.awareness = 1;
    this.lastSeenAt = ctx.now;
  }

  /** Update suspicion and return the closest visible target. */
  private sense(dt: number, ctx: MonsterContext): MonsterTarget | null {
    let seen: MonsterTarget | null = null;
    let best = Infinity;
    for (const t of ctx.targets) {
      const d = dist(this.pos, t.pos);
      if (d < best && this.canSee(t, ctx.boxes)) {
        seen = t;
        best = d;
      }
    }
    if (seen) {
      const far = Math.min(1, best / MONSTER.sightLit);
      const rate = MONSTER.awareNear + (MONSTER.awareFar - MONSTER.awareNear) * far;
      this.awareness = Math.min(1, this.awareness + rate * dt);
      this.lastSeenAt = ctx.now;
    } else if (this.state !== 'CHASE') {
      this.awareness = Math.max(0, this.awareness - MONSTER.awareDecay * dt);
    }
    return seen;
  }

  private enter(to: MonsterState, ctx: MonsterContext): void {
    const from = this.state;
    this.state = to;
    this.stateTime = 0;
    this.path = [];
    this.repathIn = 0;
    this.pause = 0;
    this.confused = 0;
    this.windup = 0;
    this.recover = 0;
    this.blind = false;
    this.plungered = false;
    if (to === 'SEARCH') this.searchLeft = MONSTER.searchPoints;
    if (to === 'PATROL') this.goal = null;
    if (to === 'COOLDOWN') {
      this.cooldownFor = MONSTER.cooldownTime;
      this.awareness = Math.min(this.awareness, 0.3);
    }
    if (from !== to) ctx.emit({ type: 'monster-state', from, to });
  }

  /** React to the strongest new noise. Returns true when it changed the plan. */
  private listen(ctx: MonsterContext, threshold: number): boolean {
    let best: NoiseEvent | null = null;
    let bestScore = threshold;
    for (const n of ctx.noises) {
      if (n.id <= this.handledNoise) continue;
      const score = audibility(n, this.pos, ctx.now, ctx.boxes);
      if (score > bestScore) {
        best = n;
        bestScore = score;
      }
    }
    if (!best) return false;
    this.handledNoise = best.id;
    this.goal = { x: best.x, z: best.z };
    this.goalScore = bestScore;
    this.goalSource = best.source;
    this.enter('INVESTIGATE', ctx);
    return true;
  }

  private patrol(dt: number, ctx: MonsterContext, seen: MonsterTarget | null): void {
    if (this.noticeOrHear(ctx, seen)) return;
    if (this.pause > 0) {
      this.pause -= dt;
      this.yaw += Math.sin(this.stateTime * 1.7) * dt * 0.9;
      return;
    }
    if (!this.goal) this.goal = this.nextPatrolPoint(ctx.stalk);
    if (this.moveToGoal(dt, ctx.powered ? MONSTER.poweredPatrolSpeed : MONSTER.patrolSpeed, ctx)) {
      this.goal = null;
      this.pause = MONSTER.patrolPause;
    }
  }

  private noticeOrHear(ctx: MonsterContext, seen: MonsterTarget | null): boolean {
    if (seen && this.awareness >= MONSTER.suspicious) {
      this.goal = { ...seen.pos };
      this.goalSource = 'sight';
      this.goalScore = 1;
      this.enter('INVESTIGATE', ctx);
      return true;
    }
    return this.listen(ctx, 0.02);
  }

  private investigate(dt: number, ctx: MonsterContext, seen: MonsterTarget | null): void {
    this.goalScore = Math.max(0, this.goalScore - 0.12 * dt);
    if (seen) {
      this.goal = { ...seen.pos };
      this.goalSource = 'sight';
      this.goalScore = 1;
      this.confused = 0;
    } else if (this.listen(ctx, this.goalScore)) {
      return;
    }
    if (this.confused > 0) {
      this.confused -= dt;
      if (this.confused <= 0) this.enter('SEARCH', ctx);
      return;
    }
    const arrived = this.moveToGoal(dt, MONSTER.investigateSpeed, ctx);
    if (arrived && !seen) {
      // Whatever it came for has been checked: old echoes must not hold it here.
      this.handledNoise = Math.max(this.handledNoise, ...ctx.noises.map((n) => n.id));
      if (this.goalSource === 'decoy') {
        this.confused = MONSTER.confusedTime;
        ctx.emit({ type: 'monster-confused', x: this.pos.x, z: this.pos.z });
      } else {
        this.enter('SEARCH', ctx);
      }
    } else if (this.stateTime > MONSTER.investigateMax) {
      this.enter('SEARCH', ctx);
    }
  }

  private chase(dt: number, ctx: MonsterContext, seen: MonsterTarget | null): void {
    if (this.recover > 0) {
      this.recover -= dt;
      return;
    }
    if (seen) {
      this.goal = { ...seen.pos };
      this.goalSource = 'sight';
    }
    const unseenFor = ctx.now - this.lastSeenAt;

    if (this.windup > 0) {
      this.windup -= dt;
      if (seen) this.turnTo(seen.pos, dt);
      if (this.windup <= 0) {
        if (seen && !seen.invulnerable && dist(this.pos, seen.pos) <= MONSTER.lungeHit) {
          ctx.onHit(seen);
          this.withdraw(MONSTER.hitCooldownTime, ctx);
        } else {
          this.recover = MONSTER.lungeRecover;
        }
      }
      return;
    }
    if (seen && !seen.invulnerable && dist(this.pos, seen.pos) <= MONSTER.lungeStart) {
      this.windup = MONSTER.lungeWindup;
      ctx.emit({ type: 'monster-lunge' });
      return;
    }
    if (this.stateTime > MONSTER.chaseMax) {
      this.withdraw(MONSTER.exhaustedTime, ctx);
      return;
    }
    // A loud decoy only works once the player has broken line of sight.
    if (unseenFor > MONSTER.loseSightGrace && this.listen(ctx, 0.25)) return;

    const arrived = this.moveToGoal(dt, MONSTER.chaseSpeed, ctx);
    if (!seen && (arrived || unseenFor > MONSTER.chaseBlindMax)) {
      this.awareness = 0.5;
      this.enter('SEARCH', ctx);
    }
  }

  private search(dt: number, ctx: MonsterContext, seen: MonsterTarget | null): void {
    if (this.noticeOrHear(ctx, seen)) return;
    if (this.stateTime > MONSTER.searchMax) {
      this.enter('COOLDOWN', ctx);
      return;
    }
    if (this.pause > 0) {
      this.pause -= dt;
      this.yaw += Math.sin(this.stateTime * 3) * dt * 2.2;
      return;
    }
    if (this.path.length === 0) {
      if (this.searchLeft <= 0) {
        this.enter('COOLDOWN', ctx);
        return;
      }
      this.searchLeft--;
      const p = this.goal && ctx.nav.randomNear(this.goal, MONSTER.searchRadius, this.rng);
      if (p) this.path = ctx.nav.findPath(this.pos, p, ctx.boxes, MONSTER.radius);
      return;
    }
    if (this.follow(dt, MONSTER.searchSpeed, ctx)) this.pause = 0.9;
  }

  /** Leave for a distant patrol point, ignoring sights and sounds on the way. */
  private withdraw(seconds: number, ctx: MonsterContext): void {
    this.enter('COOLDOWN', ctx);
    this.cooldownFor = seconds;
    this.blind = true;
    this.awareness = 0;
    this.handledNoise = Math.max(this.handledNoise, ...ctx.noises.map((n) => n.id));
    this.goal = this.farPoint();
  }

  private farPoint(): Vec2 {
    const far = PATROL_POINTS.filter((p) => dist(p, this.pos) >= MONSTER.withdrawDistance);
    return far[Math.floor(this.rng() * far.length)];
  }

  private nextPatrolPoint(stalk: Vec2 | null): Vec2 {
    let options = PATROL_POINTS.map((_, i) => i).filter((i) => !this.recentPatrol.includes(i));
    if (stalk && this.rng() < MONSTER.stalkChance) {
      options = options.sort((a, b) => dist(PATROL_POINTS[a], stalk) - dist(PATROL_POINTS[b], stalk)).slice(0, 3);
    }
    const pick = options[Math.floor(this.rng() * options.length)];
    this.recentPatrol.push(pick);
    if (this.recentPatrol.length > 6) this.recentPatrol.shift();
    return PATROL_POINTS[pick];
  }

  private moveToGoal(dt: number, speed: number, ctx: MonsterContext): boolean {
    if (!this.goal) return true;
    if (this.repathIn <= 0) {
      this.path = ctx.nav.findPath(this.pos, this.goal, ctx.boxes, MONSTER.radius);
      this.repathIn = 0.25;
    }
    return this.follow(dt, speed, ctx);
  }

  /** Walk the current path. Returns true once it is finished. */
  private follow(dt: number, speed: number, ctx: MonsterContext): boolean {
    let budget = speed * dt;
    while (this.path.length > 0 && budget > 0) {
      const next = this.path[0];
      const d = dist(this.pos, next);
      if (d <= Math.max(budget, 0.05)) {
        this.pos = { ...next };
        this.path.shift();
        budget -= d;
        continue;
      }
      this.turnTo(next, dt);
      this.pos.x += ((next.x - this.pos.x) / d) * budget;
      this.pos.z += ((next.z - this.pos.z) / d) * budget;
      budget = 0;
    }
    if (this.path.length === 0) return true;
    this.speed = speed;
    this.stride += speed * dt;
    if (this.stride > 1.5) {
      this.stride = 0;
      ctx.emit({ type: 'footstep', who: 'monster', x: this.pos.x, z: this.pos.z, loud: speed / MONSTER.chaseSpeed });
    }
    return false;
  }

  private turnTo(p: Vec2, dt: number): void {
    const want = Math.atan2(-(p.x - this.pos.x), -(p.z - this.pos.z));
    const max = MONSTER.turnRate * dt;
    this.yaw += Math.max(-max, Math.min(max, angleDelta(this.yaw, want)));
  }
}

