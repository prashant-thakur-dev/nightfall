import { hasLineOfSight, isClearWalk, type Box } from '../../../shared/src/collision';
import { LOCKERS } from '../../../shared/src/map';
import type { Vec2 } from '../../../shared/src/types';
import type { AudioManager } from './audio/AudioManager';
import type { Phantom } from './world/horror';

export interface ScareView {
  pos: Vec2;
  yaw: number;
  eye: number;
  boxes: readonly Box[];
  /** The real creature is too close, or the player is caged, caught or hidden: leave them alone. */
  quiet: boolean;
  /** Hands on a puzzle: sounds only, never cover the panel. */
  busy: boolean;
}
export interface ScareHost {
  audio: AudioManager;
  phantom: Phantom;
  caption(text: string, at?: Vec2): void;
  /** Kill every light for a moment. */
  dim(seconds: number): void;
  shake(amount: number): void;
  calm(): boolean;
  enabled(): boolean;
}
export type ScareKind = 'jump' | 'watcher' | 'runner' | 'behind' | 'locker' | 'whisper' | 'lights';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const JUMP_TIME = 0.6;
/** She starts singing this many seconds before the face may appear. */
const LEAD = 5;

/**
 * Paces frights that are pure theatre: they never damage, block or slow the player, and they stop
 * while the real creature is a threat. The big one waits until the player turns to look around.
 */
export class Scares {
  readonly log: ScareKind[] = [];
  private jumpIn = rand(28, 50);
  private smallIn = rand(12, 22);
  /** Starts part-way, so the first one cannot land in the opening seconds. */
  private sinceJump = 8;
  private look = 0;
  private mode: 'jump' | 'watcher' | 'runner' | null = null;
  private t = 0;
  private seen = 0;
  private sang = false;
  private from: Vec2 = { x: 0, z: 0 };
  private to: Vec2 = { x: 0, z: 0 };

  constructor(private readonly host: ScareHost) {}

  /** The face is filling the screen. */
  get inFace(): boolean {
    return this.mode === 'jump';
  }

  /** A new room or a freshly opened box: a good moment for something to be standing there. */
  tempt(chance: number): void {
    if (this.sinceJump > 32 && Math.random() < chance) this.jumpIn = Math.min(this.jumpIn, LEAD);
  }

  update(dt: number, v: ScareView): void {
    const { phantom } = this.host;
    this.sinceJump += dt;
    // Trails the view by about a second, so slow sideways looks count as much as fast ones.
    this.look += (v.yaw - this.look) * (1 - Math.exp(-0.8 * dt));
    if (v.quiet || !this.host.enabled()) {
      if (this.mode) this.vanish();
      return;
    }
    if (this.mode) {
      this.animate(dt, v);
      return;
    }
    phantom.root.visible = false;
    this.jumpIn -= dt;
    this.smallIn -= dt;
    const turned = v.yaw - this.look;
    if (this.jumpIn <= LEAD && !this.sang) {
      this.sang = true;
      this.sing(v);
    }
    if (this.jumpIn <= 0 && !v.busy && Math.abs(turned) > 0.4 && this.jump(v, Math.sign(turned))) return;
    if (this.smallIn > 0) return;
    this.smallIn = rand(16, 34);
    const options: ScareKind[] = v.busy ? ['behind', 'whisper', 'locker'] : ['watcher', 'watcher', 'runner', 'runner', 'behind', 'locker', 'whisper', 'lights'];
    if (!this.trigger(options[Math.floor(Math.random() * options.length)], v)) this.trigger('whisper', v);
  }

  /** From somewhere off to one side: an invitation to turn and look. */
  private sing(v: ScareView): void {
    const a = v.yaw + (Math.random() < 0.5 ? 1 : -1) * rand(1.2, 2.2);
    const at = { x: v.pos.x - Math.sin(a) * 4, z: v.pos.z - Math.cos(a) * 4 };
    if (this.host.audio.sing(at)) this.host.caption('A little girl is singing', at);
  }

  trigger(kind: ScareKind, v: ScareView): boolean {
    const { audio } = this.host;
    const back = { x: v.pos.x + Math.sin(v.yaw) * 1.2, z: v.pos.z + Math.cos(v.yaw) * 1.2 };
    switch (kind) {
      case 'jump':
        return this.jump(v, 1);
      case 'watcher':
        for (let i = 0; i < 24; i++) {
          const p = this.point(v, i % 2 ? rand(-1.3, 1.3) : rand(-0.12, 0.12), rand(5.5, 12));
          if (!p) continue;
          this.show('watcher', p, p);
          audio.sing(p, 7);
          return true;
        }
        return false;
      case 'runner':
        for (let i = 0; i < 24; i++) {
          const side = Math.random() < 0.5 ? 1 : -1;
          // Across the view in a room; away into the dark in a corridor too narrow for that.
          const across = i < 12;
          const d = across ? rand(4, 8) : rand(4, 5.5);
          const a = this.point(v, across ? side * rand(0.3, 0.6) : rand(-0.12, 0.12), d);
          const b = this.point(v, across ? -side * rand(0.3, 0.6) : rand(-0.06, 0.06), across ? d : d + 5);
          if (!a || !b) continue;
          this.show('runner', a, b);
          audio.scurry(a, b);
          audio.giggle(b);
          this.host.caption('Something runs past', b);
          return true;
        }
        return false;
      case 'behind':
        audio.runUp(v.pos, v.yaw);
        this.host.caption('Running footsteps, right behind you', back);
        break;
      case 'locker': {
        const l = LOCKERS.find((k) => Math.hypot(k.x - v.pos.x, k.z - v.pos.z) < 11);
        if (!l) return false;
        audio.clank(l);
        this.host.caption('A locker slams by itself', l);
        break;
      }
      case 'whisper':
        audio.whisper(back);
        this.host.caption('Whispering, very close', back);
        break;
      case 'lights':
        this.host.dim(1.7);
        audio.powerDip();
        if (!audio.sing(back, 6)) audio.whisper(back);
        this.host.caption('The lights die. Something breathes');
        break;
    }
    this.log.push(kind);
    return true;
  }

  private point(v: ScareView, angle: number, d: number): Vec2 | null {
    const p = { x: v.pos.x - Math.sin(v.yaw + angle) * d, z: v.pos.z - Math.cos(v.yaw + angle) * d };
    return hasLineOfSight(v.pos, p, v.boxes) && isClearWalk(p, { x: p.x + 0.01, z: p.z }, v.boxes, 0.35) ? p : null;
  }

  private show(mode: 'jump' | 'watcher' | 'runner', from: Vec2, to: Vec2): void {
    this.mode = mode;
    this.t = this.seen = 0;
    this.from = from;
    this.to = to;
    this.log.push(mode);
  }

  private jump(v: ScareView, side: number): boolean {
    const a = v.yaw + side * 0.12;
    const p = { x: v.pos.x - Math.sin(a), z: v.pos.z - Math.cos(a) };
    if (!isClearWalk(v.pos, p, v.boxes, 0.1)) return false;
    this.show('jump', p, p);
    this.jumpIn = rand(50, 95);
    this.smallIn = Math.max(this.smallIn, 14);
    this.sinceJump = 0;
    this.sang = false;
    this.host.audio.stinger();
    this.host.shake(1);
    this.host.caption('A SCREAM, in your face');
    return true;
  }

  private vanish(): void {
    this.mode = null;
    this.host.phantom.root.visible = false;
  }

  private animate(dt: number, v: ScareView): void {
    const { phantom } = this.host;
    this.t += dt;
    const calm = this.host.calm();
    phantom.root.visible = true;
    if (this.mode === 'jump') {
      // Pinned to the view: there is no looking away in time.
      const k = Math.min(1, this.t / 0.13);
      const d = 1.15 - 0.58 * k;
      const jitter = calm ? 0 : 0.022;
      const x = v.pos.x - Math.sin(v.yaw) * d;
      const z = v.pos.z - Math.cos(v.yaw) * d;
      phantom.pose({ x: x + rand(-jitter, jitter), z: z + rand(-jitter, jitter) }, v.eye - 0.02 + rand(-jitter, jitter), v.yaw + Math.PI, 1, 0.6 + 0.4 * k);
      if (this.t > JUMP_TIME) {
        this.vanish();
        if (!calm) this.host.dim(0.55);
      }
      return;
    }
    const face = (p: Vec2) => Math.atan2(-(v.pos.x - p.x), -(v.pos.z - p.z));
    if (this.mode === 'watcher') {
      const dx = this.from.x - v.pos.x;
      const dz = this.from.z - v.pos.z;
      const d = Math.hypot(dx, dz);
      const looking = (-Math.sin(v.yaw) * dx - Math.cos(v.yaw) * dz) / d > 0.86;
      if (looking) this.seen += dt;
      phantom.pose(this.from, 1.85, face(this.from), 0.55, 0.2);
      if (this.seen > 1.3 || d < 4 || this.t > 9) {
        this.vanish();
        if (this.seen > 0) {
          if (!calm) this.host.dim(0.3);
          this.host.audio.whisper(this.from);
        }
      }
      return;
    }
    const k = this.t / 0.75;
    const at = { x: this.from.x + (this.to.x - this.from.x) * k, z: this.from.z + (this.to.z - this.from.z) * k };
    phantom.pose(at, 1.6 + Math.abs(Math.sin(this.t * 28)) * 0.08, Math.atan2(-(this.to.x - at.x), -(this.to.z - at.z)) || 0, 0.5, 0.4);
    if (k >= 1) this.vanish();
  }
}
