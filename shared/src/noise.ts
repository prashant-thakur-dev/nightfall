import { NOISE } from './config';
import { dist, hasLineOfSight, type Box } from './collision';
import type { NoiseEvent, NoiseSource, Vec2 } from './types';

const MAX_EVENTS = 32;

/** Bounded, decaying list of sounds the monster may hear. */
export class NoiseField {
  readonly events: NoiseEvent[] = [];
  private nextId = 1;

  emit(at: Vec2, def: { radius: number; intensity: number }, source: NoiseSource, time: number): void {
    this.events.push({ id: this.nextId++, x: at.x, z: at.z, ...def, time, source });
    if (this.events.length > MAX_EVENTS) this.events.shift();
  }

  prune(now: number): void {
    while (this.events.length && now - this.events[0].time > NOISE.life) this.events.shift();
  }
}

/** Perceived loudness 0..1 at a listener; 0 means inaudible. */
export function audibility(n: NoiseEvent, listener: Vec2, now: number, boxes: readonly Box[]): number {
  const age = now - n.time;
  if (age < 0 || age > NOISE.life) return 0;
  const d = dist(n, listener);
  const radius = hasLineOfSight(listener, n, boxes) ? n.radius : n.radius * NOISE.occluded;
  if (d >= radius) return 0;
  return n.intensity * (1 - d / radius) * (1 - age / NOISE.life);
}
