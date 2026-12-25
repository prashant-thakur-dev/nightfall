import { ITEMS } from './config';
import type { ItemId } from './types';

export const SLOTS = 5;

export interface Slot {
  item: ItemId;
  count: number;
}

/** Stackable slots with a per-item cooldown. No rendering or timing side effects. */
export class Inventory {
  readonly slots: (Slot | null)[] = Array<Slot | null>(SLOTS).fill(null);
  active = 0;
  private readyAt: Record<ItemId, number> = { duck: 0, noodles: 0, plunger: 0, bat: 0, stapler: 0 };

  add(item: ItemId): boolean {
    const existing = this.slots.find((s) => s?.item === item);
    if (existing) {
      if (existing.count >= ITEMS[item].maxStack) return false;
      existing.count = Math.min(ITEMS[item].maxStack, existing.count + ITEMS[item].charges);
      return true;
    }
    const free = this.slots.indexOf(null);
    if (free < 0) return false;
    this.slots[free] = { item, count: ITEMS[item].charges };
    if (!this.slots[this.active]) this.active = free;
    return true;
  }

  select(index: number): void {
    if (index >= 0 && index < this.slots.length) this.active = index;
  }

  get held(): Slot | null {
    return this.slots[this.active];
  }

  isReady(item: ItemId, now: number): boolean {
    return now >= this.readyAt[item];
  }

  startCooldown(item: ItemId, now: number): void {
    this.readyAt[item] = now + ITEMS[item].cooldown;
  }

  /** Lose everything in the active slot. */
  confiscate(): ItemId | null {
    const item = this.held?.item ?? null;
    if (!item) return null;
    this.slots[this.active] = null;
    this.active = Math.max(0, this.slots.findIndex((s) => s !== null));
    return item;
  }

  /** Remove one charge. Returns false when the player does not own the item. */
  consume(item: ItemId): boolean {
    const i = this.slots.findIndex((s) => s?.item === item);
    const slot = this.slots[i];
    if (!slot) return false;
    slot.count--;
    if (slot.count <= 0) {
      this.slots[i] = null;
      const other = this.slots.findIndex((s) => s !== null);
      if (this.active === i && other >= 0) this.active = other;
    }
    return true;
  }
}
