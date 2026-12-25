import type { Vec2 } from './types';

export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  kind: string;
}

/** Push a circle out of every box it overlaps. Mutates and returns pos. */
export function resolveCircle(pos: Vec2, radius: number, boxes: readonly Box[]): Vec2 {
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const b of boxes) {
      const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      moved = true;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        pos.x = cx + (dx / d) * radius;
        pos.z = cz + (dz / d) * radius;
      } else {
        // Centre is inside the box: leave through the nearest face.
        const l = pos.x - b.minX;
        const r = b.maxX - pos.x;
        const n = pos.z - b.minZ;
        const s = b.maxZ - pos.z;
        const m = Math.min(l, r, n, s);
        if (m === l) pos.x = b.minX - radius;
        else if (m === r) pos.x = b.maxX + radius;
        else if (m === n) pos.z = b.minZ - radius;
        else pos.z = b.maxZ + radius;
      }
    }
    if (!moved) break;
  }
  return pos;
}

/** Does segment a-b touch the box grown by pad? */
export function segmentHitsBox(a: Vec2, b: Vec2, box: Box, pad = 0): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const slabs = [
    [dx, a.x, box.minX - pad, box.maxX + pad],
    [dz, a.z, box.minZ - pad, box.maxZ + pad],
  ];
  for (const [d, o, lo, hi] of slabs) {
    if (Math.abs(d) < 1e-9) {
      if (o <= lo || o >= hi) return false;
      continue;
    }
    let near = (lo - o) / d;
    let far = (hi - o) / d;
    if (near > far) [near, far] = [far, near];
    t0 = Math.max(t0, near);
    t1 = Math.min(t1, far);
    if (t0 >= t1) return false;
  }
  return true;
}

/** Line of sight. Low furniture only hides targets that are crouching. */
export function hasLineOfSight(a: Vec2, b: Vec2, boxes: readonly Box[], targetCrouching = false): boolean {
  const minHeight = targetCrouching ? 0.8 : 1.5;
  for (const box of boxes) {
    if (box.height >= minHeight && segmentHitsBox(a, b, box)) return false;
  }
  return true;
}

export function isClearWalk(a: Vec2, b: Vec2, boxes: readonly Box[], radius: number): boolean {
  for (const box of boxes) if (segmentHitsBox(a, b, box, radius)) return false;
  return true;
}

export const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
