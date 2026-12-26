import type { PuzzleView } from '../../../shared/src/puzzles';
import type { ItemId, Outcome, RoundStats } from '../../../shared/src/types';

export interface Toast {
  id: number;
  kind: 'info' | 'item' | 'joke' | 'warn';
  title: string;
  text?: string;
}
export interface Caption {
  id: number;
  text: string;
}
export type Threat = 'calm' | 'near' | 'alert' | 'searching' | 'hunted' | 'stunned';

/** Slow-changing state React may render. Per-frame values never go through here. */
export interface HudState {
  title: string;
  hint: string;
  /** Optional side job line. */
  side: string;
  components: number;
  seconds: number;
  health: number;
  stamina: number;
  exhausted: boolean;
  slots: ({ item: ItemId; count: number } | null)[];
  activeSlot: number;
  prompt: { text: string; ready: boolean; progress: number | null } | null;
  slurp: number | null;
  room: string;
  crouching: boolean;
  flashlight: boolean;
  hidden: boolean;
  /** Looking out through the locker door. */
  slats: boolean;
  compromised: boolean;
  hasMap: boolean;
  bigMap: boolean;
  threat: Threat;
  awareness: number;
  puzzle: PuzzleView | null;
  /** Digits read from notes so far. */
  codes: string;
  /** Text on the black screen while being carried off. */
  dark: { line: string; lost: string } | null;
  toasts: Toast[];
  captions: Caption[];
  /** False while the browser has not granted (or has released) the mouse. */
  captured: boolean;
}

export interface RoundResult {
  outcome: Outcome;
  time: number;
  stats: RoundStats;
}

export const initialHud: HudState = {
  title: '', hint: '', side: '', components: 0, seconds: 0, health: 3, stamina: 100, exhausted: false, slots: [null, null, null, null, null],
  activeSlot: 0, prompt: null, slurp: null, room: '', crouching: false, flashlight: true, hidden: false, slats: false,
  compromised: false, hasMap: false, bigMap: false, threat: 'calm', awareness: 0, puzzle: null, codes: '', dark: null, toasts: [], captions: [], captured: false,
};

export class HudStore {
  private state = initialHud;
  private readonly listeners = new Set<() => void>();

  get = (): HudState => this.state;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  /** Notifies only when a field really changed. */
  set(patch: Partial<HudState>): void {
    let changed = false;
    for (const k of Object.keys(patch) as (keyof HudState)[]) {
      const a = this.state[k];
      const b = patch[k];
      if (a === b) continue;
      if (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b)) continue;
      changed = true;
    }
    if (!changed) return;
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  reset(): void {
    this.state = initialHud;
    for (const fn of this.listeners) fn();
  }
}
