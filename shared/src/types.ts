/** Contracts shared by the rules, the client and (Phase 3) the authoritative server. */

import type { PuzzleKey, PuzzleKind, PuzzleResult } from './puzzles';

export interface Vec2 {
  x: number;
  z: number;
}

export type MonsterState = 'PATROL' | 'INVESTIGATE' | 'CHASE' | 'SEARCH' | 'COOLDOWN';
export type WeaponId = 'plunger' | 'bat' | 'stapler';
export type ItemId = 'duck' | 'noodles' | WeaponId;
/** Things that are not held: they change the round as soon as they are used or found. */
export type KeyItemId = 'fuse' | 'map';
export type PickupId = ItemId | KeyItemId;
export type Phase = 'COLLECT' | 'BREAKER' | 'SIGNAL' | 'UNLOCKING' | 'ESCAPE';
export type Outcome = 'escaped' | 'caught' | 'timeout';
export type GagId = 'incidents' | 'poster' | 'mug' | 'vending' | 'memo' | 'form';
export type RoomId =
  | 'entry' | 'corridorN' | 'corridorS' | 'hall' | 'storage'
  | 'lab' | 'power' | 'break' | 'signal' | 'airlock';

export type NoiseSource = 'footstep' | 'decoy' | 'slurp' | 'machine' | 'throw' | 'weapon' | 'puzzle';

export interface NoiseEvent {
  id: number;
  x: number;
  z: number;
  /** Metres at which the noise fades to nothing. */
  radius: number;
  /** 0..1 loudness at the source. */
  intensity: number;
  time: number;
  source: NoiseSource;
}

/** Player intent for one fixed step. "Pressed" fields are edges, "held" fields are levels. */
export interface PlayerInput {
  /** -1..1, right positive, relative to the view. */
  moveX: number;
  /** -1..1, forward positive, relative to the view. */
  moveY: number;
  sprint: boolean;
  crouch: boolean;
  yaw: number;
  pitch: number;
  interactPressed: boolean;
  interactHeld: boolean;
  usePressed: boolean;
  flashlightPressed: boolean;
  /** Inventory slot to select, or null. */
  selectSlot: number | null;
  /** Key for the open puzzle, if any. While one is open the player does not move. */
  puzzleKey?: PuzzleKey | null;
  /** Step away from the open puzzle. */
  leavePressed?: boolean;
}

export type SlurpCancelReason = 'hit' | 'chase' | 'sprint' | 'manual';

export type SimEvent =
  | { type: 'footstep'; who: 'player' | 'monster'; x: number; z: number; loud: number }
  | { type: 'component'; count: number; x: number; z: number }
  | { type: 'item-pickup'; item: PickupId; first: boolean }
  | { type: 'attack'; item: WeaponId; result: 'miss' | 'stunned' | 'flinch' }
  | { type: 'weapon-spent'; item: WeaponId }
  | { type: 'lights-on' }
  | { type: 'denied'; message: string }
  | { type: 'duck-throw' }
  | { type: 'duck-bounce'; x: number; z: number }
  | { type: 'duck-squeak'; x: number; z: number; n: number }
  | { type: 'slurp-start' }
  | { type: 'slurp-done'; restored: number }
  | { type: 'slurp-cancel'; reason: SlurpCancelReason }
  | { type: 'flashlight'; on: boolean }
  | { type: 'inspect'; gag: GagId; first: boolean; text: string }
  | { type: 'vending-kick'; x: number; z: number; dispensed: boolean }
  | { type: 'breaker-on' }
  | { type: 'console-tick'; progress: number }
  | { type: 'console-done' }
  | { type: 'exit-open' }
  | { type: 'hide'; entered: boolean; compromised: boolean }
  | { type: 'monster-state'; from: MonsterState; to: MonsterState }
  | { type: 'monster-confused'; x: number; z: number }
  | { type: 'monster-lunge' }
  | { type: 'hit'; health: number }
  /** Dragged away: the screen goes dark until `caged`. */
  | { type: 'taken'; confiscated: ItemId | null }
  | { type: 'caged'; cage: number }
  | { type: 'freed'; cage: number }
  | { type: 'puzzle-open'; box: number; kind: PuzzleKind }
  | { type: 'puzzle-close'; reason: 'left' | 'chase' | 'solved' }
  | { type: 'puzzle-press'; kind: PuzzleKind; result: PuzzleResult; key: PuzzleKey }
  | { type: 'puzzle-pad'; pad: number }
  | { type: 'box-open'; box: number; reward: 'cell' | PickupId }
  | { type: 'note'; symbol: string; digit: number }
  | { type: 'room'; room: RoomId; first: boolean }
  | { type: 'time-warning'; seconds: number }
  | { type: 'end'; outcome: Outcome };

export interface RoundStats {
  components: number;
  hits: number;
  chases: number;
  ducksThrown: number;
  noodlesSlurped: number;
  hides: number;
  weaponHits: number;
  lightsFixed: boolean;
  puzzles: number;
  discoveries: string[];
}
