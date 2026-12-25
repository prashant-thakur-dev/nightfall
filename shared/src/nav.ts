import { isClearWalk, resolveCircle, type Box } from './collision';
import { CELL, COLS, ROWS, cellCenter, cellOf, tileAt } from './map';
import type { Vec2 } from './types';

const DIRS = [
  [0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1],
] as const;

export interface NavOptions {
  blocked?: readonly { r: number; c: number }[];
  /** The monster may not enter the airlock: the exit can never be camped from inside. */
  allowAirlock: boolean;
}

/** Grid A* with line-of-walk smoothing. */
export class NavGrid {
  private readonly open: boolean[] = [];

  constructor(opts: NavOptions) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = tileAt(r, c);
        const airlock = r >= 14 && c >= 18;
        const blocked = opts.blocked?.some((b) => b.r === r && b.c === c) ?? false;
        this.open.push('.%XE'.includes(t) && (opts.allowAirlock || !airlock) && !blocked);
      }
    }
  }

  isOpen(r: number, c: number): boolean {
    return r >= 0 && c >= 0 && r < ROWS && c < COLS && this.open[r * COLS + c];
  }

  nearestOpen(p: Vec2): { r: number; c: number } {
    const { r, c } = cellOf(p);
    if (this.isOpen(r, c)) return { r, c };
    let best = { r, c };
    let bestD = Infinity;
    for (let i = 0; i < this.open.length; i++) {
      if (!this.open[i]) continue;
      const rr = Math.floor(i / COLS);
      const cc = i % COLS;
      const q = cellCenter(rr, cc);
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = { r: rr, c: cc };
      }
    }
    return best;
  }

  /** Waypoints from `from` (excluded) to `to`; empty when already there or unreachable. */
  findPath(from: Vec2, target: Vec2, boxes: readonly Box[], radius: number): Vec2[] {
    // A target against a wall or on furniture is approached as closely as the body allows.
    const to = resolveCircle({ ...target }, radius + 0.02, boxes);
    if (isClearWalk(from, to, boxes, radius) && this.isReachableCell(to)) return [{ ...to }];
    const s = this.nearestOpen(from);
    const g = this.nearestOpen(target);
    const start = s.r * COLS + s.c;
    const goal = g.r * COLS + g.c;
    const cost = new Map<number, number>([[start, 0]]);
    const prev = new Map<number, number>();
    const frontier = new Set<number>([start]);
    const closed = new Set<number>();
    const h = (i: number) => Math.hypot(Math.floor(i / COLS) - g.r, (i % COLS) - g.c);

    while (frontier.size > 0) {
      let cur = -1;
      let curF = Infinity;
      for (const i of frontier) {
        const f = cost.get(i)! + h(i);
        if (f < curF) {
          curF = f;
          cur = i;
        }
      }
      if (cur === goal) break;
      frontier.delete(cur);
      closed.add(cur);
      const r = Math.floor(cur / COLS);
      const c = cur % COLS;
      for (const [dr, dc] of DIRS) {
        if (!this.isOpen(r + dr, c + dc)) continue;
        // Never cut corners.
        if (dr !== 0 && dc !== 0 && (!this.isOpen(r + dr, c) || !this.isOpen(r, c + dc))) continue;
        const n = (r + dr) * COLS + c + dc;
        if (closed.has(n)) continue;
        const next = cost.get(cur)! + Math.hypot(dr, dc);
        if (next < (cost.get(n) ?? Infinity)) {
          cost.set(n, next);
          prev.set(n, cur);
          frontier.add(n);
        }
      }
    }
    if (goal !== start && !prev.has(goal)) return [];

    const cells: Vec2[] = [];
    for (let i: number | undefined = goal; i !== undefined; i = prev.get(i)) {
      cells.unshift(cellCenter(Math.floor(i / COLS), i % COLS));
    }
    if (isClearWalk(cells[cells.length - 1], to, boxes, radius) && this.isReachableCell(to)) cells.push({ ...to });

    const out: Vec2[] = [];
    let at = from;
    let i = 0;
    while (i < cells.length) {
      let j = i;
      for (let k = Math.min(cells.length - 1, i + 8); k > i; k--) {
        if (isClearWalk(at, cells[k], boxes, radius)) {
          j = k;
          break;
        }
      }
      out.push(cells[j]);
      at = cells[j];
      i = j + 1;
    }
    return out;
  }

  /** Open cell, or a furniture cell next to one (standing beside a table is reachable). */
  private isReachableCell(p: Vec2): boolean {
    const { r, c } = cellOf(p);
    if (this.isOpen(r, c)) return true;
    if (tileAt(r, c) === '#' || (r >= 14 && c >= 18)) return false;
    return DIRS.some(([dr, dc]) => this.isOpen(r + dr, c + dc));
  }

  randomNear(center: Vec2, radius: number, rng: () => number): Vec2 | null {
    const cells: Vec2[] = [];
    for (let i = 0; i < this.open.length; i++) {
      if (!this.open[i]) continue;
      const p = cellCenter(Math.floor(i / COLS), i % COLS);
      const d = Math.hypot(p.x - center.x, p.z - center.z);
      if (d <= radius && d >= CELL) cells.push(p);
    }
    return cells.length ? cells[Math.floor(rng() * cells.length)] : null;
  }
}
