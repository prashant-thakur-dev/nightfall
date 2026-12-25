import {
  CAPTURE, DUCK, INTERACT, ITEMS, MONSTER, NOISE, NOODLES, PICKUP_INFO, PLAYER, PUZZLES, ROUND, VENDING_KICKS, WEAPONS,
} from './config';
import { dist, hasLineOfSight, resolveCircle, type Box } from './collision';
import { Inventory } from './items';
import {
  BREAKER_POS, CAGES, CONSOLE_POS, EXIT_POS, FUSEBOX_POS, GAGS, LOCKERS, MONSTER_SPAWNS, PLAYER_SPAWN, SHUTTERS, SPOTS,
  STATIC_BOXES, WALL_SLOTS, cellOf, exitDoorBox, roomAt, shutterBox, tileAt, type Spot, type WallSlot,
} from './map';
import { Monster, type MonsterTarget } from './monster';
import { NavGrid } from './nav';
import { NoiseField } from './noise';
import { BOX_PUZZLES, Keypad, Lock, SYMBOLS, createPuzzle, type Puzzle } from './puzzles';
import { createRng, shuffled, type Rng } from './rng';
import type {
  Outcome, Phase, PickupId, PlayerInput, RoomId, RoundStats, SimEvent, SlurpCancelReason, Vec2, WeaponId,
} from './types';

export interface PlayerState {
  pos: Vec2;
  yaw: number;
  pitch: number;
  crouching: boolean;
  sprinting: boolean;
  moving: boolean;
  stamina: number;
  exhausted: boolean;
  health: number;
  invulnerable: number;
  flashlight: boolean;
  /** Locker id while hiding. */
  locker: number | null;
  /** The monster watched the player get in. */
  compromised: boolean;
  /** Seconds of slurping left, or null. */
  slurp: number | null;
  /** Cage id while locked in. */
  cage: number | null;
}

export interface ComponentState extends Spot {
  id: number;
  taken: boolean;
  /** Still inside a locked box. */
  locked: boolean;
}
export interface LockBox extends Spot {
  id: number;
  puzzle: Puzzle;
  reward: 'cell' | PickupId;
}
export interface CodeNote extends WallSlot {
  symbol: string;
  digit: number;
  read: boolean;
}
export interface ItemPickup extends Spot {
  id: number;
  item: PickupId;
  taken: boolean;
  locked: boolean;
}
export interface DuckState {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  landed: boolean;
  squeaks: number;
  /** Seconds since landing. */
  age: number;
}

type InteractKind = 'component' | 'item' | 'fusebox' | 'breaker' | 'console' | 'exit' | 'locker' | 'gag' | 'box' | 'note';
export interface Interactable extends Spot {
  key: string;
  kind: InteractKind;
  index: number;
  /** How far the view ray may miss the target point, in metres. */
  slack: number;
}
export interface Focus {
  target: Interactable;
  text: string;
  /** False when the action will be refused right now. */
  ready: boolean;
  /** 0..1 for hold actions, null for taps. */
  progress: number | null;
}

/** Dealt out every round, besides the power cells. */
const TOOLS: readonly PickupId[] = ['duck', 'noodles', 'plunger', 'bat', 'stapler'];
const EXTRAS: readonly PickupId[] = ['map', 'duck', 'noodles'];
/** Height of a reward resting on an opened box. */
export const BOX_TOP = 0.46;

export class RoundSim {
  readonly seed: number;
  readonly rng: Rng;
  readonly closedShutter: number;
  readonly components: ComponentState[];
  readonly pickups: ItemPickup[] = [];
  readonly lockBoxes: LockBox[] = [];
  readonly notes: CodeNote[] = [];
  /** Bare walls dressed with posters this round. */
  readonly posters: WallSlot[] = [];
  /** Rooms walked through, for the map. */
  readonly visited = new Set<RoomId>();
  readonly ducks: DuckState[] = [];
  readonly inventory = new Inventory();
  readonly noise = new NoiseField();
  readonly monster: Monster;
  readonly monsterNav: NavGrid;
  readonly player: PlayerState;
  readonly stats: RoundStats = {
    components: 0, hits: 0, chases: 0, ducksThrown: 0, noodlesSlurped: 0, hides: 0, weaponHits: 0,
    lightsFixed: false, puzzles: 0, discoveries: [],
  };

  boxes: Box[];
  time = 0;
  phase: Phase = 'COLLECT';
  powered = false;
  hasFuse = false;
  hasMap = false;
  /** The fuse side quest is done: easier to see, and easier to be seen. */
  lightsOn = false;
  exitOpen = false;
  exitIn = 0;
  outcome: Outcome | null = null;
  focus: Focus | null = null;
  consoleProgress = 0;
  vendingKicks = 0;
  /** Box id of the open puzzle. */
  activeBox: number | null = null;
  cageLock: Lock | null = null;
  /** Seconds left of being carried off, or null. */
  taken: number | null = null;

  private lastCage = -1;
  private room: RoomId | null = null;
  private lastContact = 0;
  private breakerProgress = 0;
  private consoleTickIn = 0;
  private regenIn = 0;
  private stride = 0;
  private events: SimEvent[] = [];
  private nextDuck = 1;

  constructor(seed: number) {
    this.seed = seed;
    this.rng = createRng(seed);
    this.closedShutter = this.rng() < 0.5 ? 0 : 1;
    this.boxes = [...STATIC_BOXES, shutterBox(this.closedShutter), exitDoorBox()];
    this.monsterNav = new NavGrid({ allowAirlock: false, blocked: [SHUTTERS[this.closedShutter]] });
    this.monster = new Monster(MONSTER_SPAWNS[Math.floor(this.rng() * MONSTER_SPAWNS.length)], this.rng);

    const spots = shuffled(SPOTS, this.rng);
    const take = (ok: (s: Spot) => boolean): Spot => spots.splice(Math.max(0, spots.findIndex(ok)), 1)[0];

    // Five locked boxes in five different rooms, never the starting one. Nobody is told which holds what.
    const usedRooms = new Set<string>(['entry']);
    this.components = [];
    const kinds = shuffled(BOX_PUZZLES, this.rng);
    const rewards = shuffled<LockBox['reward']>(['cell', 'cell', 'cell', 'fuse', this.rng() < 0.5 ? 'bat' : 'stapler'], this.rng);
    for (let id = 0; id < PUZZLES.boxes; id++) {
      const s = take((c) => !usedRooms.has(roomAt(c)));
      usedRooms.add(roomAt(s));
      const reward = rewards[id];
      this.lockBoxes.push({ ...s, id, puzzle: createPuzzle(kinds[id], this.rng), reward });
      const top = { x: s.x, z: s.z, taken: false, locked: true };
      if (reward === 'cell') this.components.push({ ...top, y: s.y + BOX_TOP + 0.27, id: this.components.length });
      else this.pickups.push({ ...top, y: s.y + BOX_TOP, id: this.pickups.length, item: reward });
    }

    // The keypad's code is stuck to walls in three different rooms; other walls get posters.
    const walls = shuffled(WALL_SLOTS, this.rng);
    const keypad = this.lockBoxes.map((b) => b.puzzle).find((p) => p instanceof Keypad)!;
    const noteRooms = new Set<string>();
    const clear = (w: WallSlot) => [...this.notes, ...this.posters].every((o) => dist(o, w) > 2.5);
    for (const w of walls) {
      if (this.notes.length < PUZZLES.notes && !noteRooms.has(roomAt(w))) {
        noteRooms.add(roomAt(w));
        const i = this.notes.length;
        this.notes.push({ ...w, symbol: SYMBOLS[i], digit: keypad.code[i], read: false });
      } else if (this.posters.length < PUZZLES.posters && clear(w)) this.posters.push(w);
    }

    // One random tool waits near the start, so nobody sets out empty-handed. The rest go anywhere.
    const tools = shuffled(TOOLS, this.rng);
    const starter = take((c) => roomAt(c) === 'entry');
    const rest = [...tools.slice(1), ...EXTRAS];
    this.pickups.push({ ...starter, id: this.pickups.length, item: tools[0], taken: false, locked: false });
    for (const item of rest) this.pickups.push({ ...take(() => true), id: this.pickups.length, item, taken: false, locked: false });

    this.player = {
      pos: { ...PLAYER_SPAWN }, yaw: 0, pitch: 0, crouching: false, sprinting: false, moving: false,
      stamina: PLAYER.stamina, exhausted: false, health: PLAYER.health, invulnerable: 0, flashlight: true,
      locker: null, compromised: false, slurp: null, cage: null,
    };
  }

  get timeLeft(): number {
    return Math.max(0, ROUND.duration - this.time);
  }

  /** Return and clear events produced since the last call. */
  drainEvents(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  private emit = (e: SimEvent): void => {
    this.events.push(e);
  };

  step(dt: number, input: PlayerInput): void {
    if (this.outcome) return;
    const before = this.timeLeft;
    this.time += dt;
    for (const w of ROUND.warnings) {
      if (before > w && this.timeLeft <= w) this.emit({ type: 'time-warning', seconds: w });
    }

    this.noise.prune(this.time);
    if (this.taken !== null) {
      this.taken -= dt;
      if (this.taken <= 0) this.wakeInCage();
      return;
    }
    if (this.puzzle) {
      // The key that finishes a puzzle must not also grab the prize or switch items.
      this.updatePuzzle(dt, input);
      input = { ...input, interactPressed: false, interactHeld: false, usePressed: false, selectSlot: null };
    }
    this.movePlayer(dt, input);
    this.updateInteraction(dt, input);
    this.updateItems(dt, input);
    this.updateDucks(dt);
    this.updateExit(dt);
    this.updateMonster(dt);

    if (this.outcome) return;
    this.enterRoom();
    const cell = cellOf(this.player.pos);
    if (this.exitOpen && tileAt(cell.r, cell.c) === 'X') this.end('escaped');
    else if (this.timeLeft <= 0) this.end('timeout');
  }

  private end(outcome: Outcome): void {
    if (this.outcome) return;
    this.outcome = outcome;
    this.focus = null;
    this.emit({ type: 'end', outcome });
  }

  private discover(id: string): boolean {
    if (this.stats.discoveries.includes(id)) return false;
    this.stats.discoveries.push(id);
    return true;
  }

  // ---------------------------------------------------------------- movement

  private movePlayer(dt: number, input: PlayerInput): void {
    const p = this.player;
    p.yaw = input.yaw;
    p.pitch = Math.max(-1.45, Math.min(1.45, input.pitch));
    p.invulnerable = Math.max(0, p.invulnerable - dt);
    if (input.flashlightPressed && p.locker === null) {
      p.flashlight = !p.flashlight;
      this.emit({ type: 'flashlight', on: p.flashlight });
    }

    const len = Math.hypot(input.moveX, input.moveY);
    p.moving = len > 0.05 && p.locker === null && !this.busy;
    p.crouching = input.crouch;
    const wantsSprint = input.sprint && p.moving && !p.crouching;
    if (wantsSprint && p.slurp !== null) this.cancelSlurp('sprint');
    p.sprinting = wantsSprint && !p.exhausted && p.stamina > 0;

    if (p.sprinting) {
      p.stamina = Math.max(0, p.stamina - PLAYER.drain * dt);
      this.regenIn = PLAYER.regenDelay;
      if (p.stamina === 0) p.exhausted = true;
    } else {
      this.regenIn -= dt;
      if (this.regenIn <= 0) p.stamina = Math.min(PLAYER.stamina, p.stamina + PLAYER.regen * dt);
      if (p.exhausted && p.stamina >= PLAYER.exhaustedUntil) p.exhausted = false;
    }
    if (!p.moving) return;

    let speed = p.crouching ? PLAYER.crouch : p.sprinting ? PLAYER.sprint : PLAYER.walk;
    if (p.slurp !== null) speed *= NOODLES.moveFactor;
    const scale = (speed * dt) / Math.max(1, len);
    const sin = Math.sin(p.yaw);
    const cos = Math.cos(p.yaw);
    const from = { ...p.pos };
    p.pos.x += (input.moveX * cos - input.moveY * sin) * scale;
    p.pos.z += (-input.moveX * sin - input.moveY * cos) * scale;
    resolveCircle(p.pos, PLAYER.radius, this.boxes);

    this.stride += dist(from, p.pos);
    if (this.stride > (p.sprinting ? 2.2 : p.crouching ? 1.4 : 1.8)) {
      this.stride = 0;
      const loud = p.sprinting ? 1 : p.crouching ? 0.15 : 0.5;
      this.emit({ type: 'footstep', who: 'player', x: p.pos.x, z: p.pos.z, loud });
      if (!p.crouching) this.noise.emit(p.pos, p.sprinting ? NOISE.sprint : NOISE.walk, 'footstep', this.time);
    }
  }

  private enterRoom(): void {
    const room = roomAt(this.player.pos);
    if (room === this.room) return;
    this.room = room;
    const first = !this.visited.has(room);
    this.visited.add(room);
    this.emit({ type: 'room', room, first });
  }

  // ----------------------------------------------------------------- puzzles

  /** A puzzle or a cage has the player's hands. Looking around still works. */
  get busy(): boolean {
    return this.activeBox !== null || this.player.cage !== null;
  }
  /** Whatever the keys are operating right now. */
  get puzzle(): Puzzle | null {
    return this.cageLock ?? (this.activeBox === null ? null : this.lockBoxes[this.activeBox].puzzle);
  }

  private updatePuzzle(dt: number, input: PlayerInput): void {
    const puzzle = this.puzzle;
    if (!puzzle) return;
    if (this.activeBox !== null) {
      if (this.monster.state === 'CHASE') return this.closePuzzle('chase');
      if (input.leavePressed) return this.closePuzzle('left');
    }
    const pad = puzzle.update(dt);
    if (pad !== null) this.beep(pad);
    const key = input.puzzleKey;
    if (!key) return;
    const result = puzzle.press(key);
    if (result === 'none') return;
    this.emit({ type: 'puzzle-press', kind: puzzle.kind, result, key });
    if (puzzle.kind === 'memory' && result !== 'bad') this.beep(['up', 'left', 'down', 'right'].indexOf(key));
    if (result === 'bad') this.noise.emit(this.player.pos, NOISE.puzzleBad, 'puzzle', this.time);
    if (result !== 'solved') return;
    if (this.cageLock) this.leaveCage();
    else this.openBox();
  }

  private beep(pad: number): void {
    this.noise.emit(this.player.pos, NOISE.puzzlePad, 'puzzle', this.time);
    this.emit({ type: 'puzzle-pad', pad });
  }

  private closePuzzle(reason: 'left' | 'chase' | 'solved'): void {
    this.activeBox = null;
    this.emit({ type: 'puzzle-close', reason });
  }

  private openBox(): void {
    const box = this.lockBoxes[this.activeBox!];
    for (const it of [...this.components, ...this.pickups]) if (it.x === box.x && it.z === box.z) it.locked = false;
    this.stats.puzzles++;
    this.noise.emit(box, NOISE.boxOpen, 'puzzle', this.time);
    this.closePuzzle('solved');
    this.emit({ type: 'box-open', box: box.id, reward: box.reward });
  }

  private wakeInCage(): void {
    const p = this.player;
    this.taken = null;
    const options = CAGES.filter((c) => c.id !== this.lastCage && dist(c, p.pos) > 6);
    const cage = options[Math.floor(this.rng() * options.length)];
    this.lastCage = cage.id;
    p.pos = { x: cage.x, z: cage.z };
    p.cage = cage.id;
    p.flashlight = true;
    this.cageLock = new Lock(this.rng);
    const dx = cage.out.x - cage.x;
    const dz = cage.out.z - cage.z;
    this.monster.dropOff({ x: cage.x + dx * 0.95, z: cage.z + dz * 0.95 }, cage, CAPTURE.stare, CAPTURE.withdraw);
    this.lastContact = this.time;
    this.emit({ type: 'caged', cage: cage.id });
    this.enterRoom();
  }

  private leaveCage(): void {
    const p = this.player;
    const cage = CAGES[p.cage!];
    p.pos = { ...cage.out };
    p.cage = null;
    p.invulnerable = PLAYER.hitInvulnerable;
    this.cageLock = null;
    this.emit({ type: 'freed', cage: cage.id });
  }

  // ------------------------------------------------------------- interaction

  private *interactables(): Generator<Interactable> {
    for (const c of this.components) {
      if (!c.taken && !c.locked) yield { x: c.x, y: c.y, z: c.z, key: `component${c.id}`, kind: 'component', index: c.id, slack: 0.5 };
    }
    for (const i of this.pickups) {
      if (!i.taken && !i.locked) yield { x: i.x, y: i.y + 0.15, z: i.z, key: `item${i.id}`, kind: 'item', index: i.id, slack: 0.45 };
    }
    for (const b of this.lockBoxes) {
      if (!b.puzzle.solved) yield { x: b.x, y: b.y + 0.25, z: b.z, key: `box${b.id}`, kind: 'box', index: b.id, slack: 0.55 };
    }
    for (let i = 0; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (!n.read) yield { x: n.x, y: n.y, z: n.z, key: `note${i}`, kind: 'note', index: i, slack: 0.5 };
    }
    if (!this.lightsOn) yield { ...FUSEBOX_POS, key: 'fusebox', kind: 'fusebox', index: 0, slack: 0.7 };
    if (!this.powered) yield { ...BREAKER_POS, key: 'breaker', kind: 'breaker', index: 0, slack: 0.8 };
    if (this.phase !== 'UNLOCKING' && this.phase !== 'ESCAPE') {
      yield { ...CONSOLE_POS, key: 'console', kind: 'console', index: 0, slack: 0.9 };
    }
    if (!this.exitOpen) yield { ...EXIT_POS, key: 'exit', kind: 'exit', index: 0, slack: 1 };
    for (const l of LOCKERS) yield { x: l.x, y: 1.3, z: l.z, key: `locker${l.id}`, kind: 'locker', index: l.id, slack: 0.7 };
    for (let i = 0; i < GAGS.length; i++) {
      const g = GAGS[i];
      yield { x: g.x, y: g.y, z: g.z, key: g.id, kind: 'gag', index: i, slack: g.id === 'vending' ? 0.7 : 0.4 };
    }
  }

  private findTarget(): Interactable | null {
    const p = this.player;
    const eye = p.crouching ? PLAYER.eyeCrouched : PLAYER.eye;
    const dx = -Math.sin(p.yaw) * Math.cos(p.pitch);
    const dy = Math.sin(p.pitch);
    const dz = -Math.cos(p.yaw) * Math.cos(p.pitch);
    let best: Interactable | null = null;
    let bestScore = 1;
    for (const t of this.interactables()) {
      const x = t.x - p.pos.x;
      const y = t.y - eye;
      const z = t.z - p.pos.z;
      if (Math.hypot(x, z) > INTERACT.range) continue;
      const along = x * dx + y * dy + z * dz;
      if (along <= 0) continue;
      const miss = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along));
      const score = miss / t.slack;
      if (score >= bestScore || !this.canReach(t)) continue;
      best = t;
      bestScore = score;
    }
    return best;
  }

  /** Nothing tall between the player and the target, ignoring whatever the target sits on. */
  private canReach(t: Interactable): boolean {
    const near = this.boxes.filter(
      (b) => !(t.x > b.minX - 0.1 && t.x < b.maxX + 0.1 && t.z > b.minZ - 0.1 && t.z < b.maxZ + 0.1),
    );
    return hasLineOfSight(this.player.pos, t, near);
  }

  private updateInteraction(dt: number, input: PlayerInput): void {
    const p = this.player;
    if (this.busy) {
      this.focus = null;
      this.breakerProgress = 0;
      return;
    }
    if (p.locker !== null) {
      this.focus = {
        target: { ...LOCKERS[p.locker], y: 1.3, key: 'leave', kind: 'locker', index: p.locker, slack: 1 },
        text: 'Leave locker', ready: true, progress: null,
      };
      if (input.interactPressed) this.leaveLocker();
      return;
    }
    const target = this.findTarget();
    if (target?.kind !== 'breaker' || !input.interactHeld) this.breakerProgress = 0;
    this.focus = target ? this.describe(target) : null;
    if (!target) return;

    if (target.kind === 'breaker' && this.focus?.ready) {
      if (!input.interactHeld) return;
      this.breakerProgress += dt / INTERACT.breakerHold;
      if (this.breakerProgress >= 1) this.powerOn();
    } else if (target.kind === 'console' && this.focus?.ready) {
      if (!input.interactHeld) return;
      this.consoleProgress += dt / INTERACT.consoleHold;
      this.consoleTickIn -= dt;
      if (this.consoleTickIn <= 0) {
        this.consoleTickIn = 1;
        this.noise.emit(CONSOLE_POS, NOISE.consoleTick, 'machine', this.time);
        this.emit({ type: 'console-tick', progress: this.consoleProgress });
      }
      if (this.consoleProgress >= 1) this.sendSignal();
    } else if (input.interactPressed) {
      this.tap(target);
    }
  }

  private describe(target: Interactable): Focus {
    const left = this.components.filter((c) => !c.taken).length;
    let text = '';
    let ready = true;
    let progress: number | null = null;
    switch (target.kind) {
      case 'component':
        text = 'Take power cell';
        break;
      case 'item':
        text = `Take ${PICKUP_INFO[this.pickups[target.index].item].name}`;
        break;
      case 'box':
        text = `Crack the locked box: ${this.lockBoxes[target.index].puzzle.view().title}`;
        break;
      case 'note':
        text = 'Read the sticky note';
        break;
      case 'fusebox':
        ready = this.hasFuse;
        text = ready ? 'Fit the fuse' : 'Fuse box: one fuse is missing';
        break;
      case 'breaker':
        ready = left === 0;
        text = ready ? 'Hold to restore power' : `Breaker needs ${left} more power cell${left === 1 ? '' : 's'}`;
        progress = ready ? this.breakerProgress : null;
        break;
      case 'console':
        ready = this.powered;
        text = ready ? 'Hold to send the signal (loud)' : 'Signal console has no power';
        progress = ready ? this.consoleProgress : null;
        break;
      case 'exit':
        ready = false;
        text = this.phase === 'UNLOCKING' ? 'Airlock cycling…' : 'Airlock sealed. Send the signal first';
        break;
      case 'locker':
        text = 'Hide in locker';
        break;
      case 'gag':
        text = GAGS[target.index].id === 'vending' ? 'Kick vending machine' : `Read ${GAGS[target.index].name}`;
        if (GAGS[target.index].id === 'mug') text = 'Inspect tiny mug';
        break;
    }
    return { target, text, ready, progress };
  }

  private tap(target: Interactable): void {
    if (this.focus && !this.focus.ready) {
      this.emit({ type: 'denied', message: this.focus.text });
      return;
    }
    if (target.kind === 'component') {
      const c = this.components[target.index];
      c.taken = true;
      this.stats.components++;
      if (this.stats.components >= ROUND.componentsRequired) this.phase = 'BREAKER';
      this.emit({ type: 'component', count: this.stats.components, x: c.x, z: c.z });
    } else if (target.kind === 'item') {
      const it = this.pickups[target.index];
      if (it.item === 'fuse') this.hasFuse = true;
      else if (it.item === 'map') this.hasMap = true;
      else if (!this.inventory.add(it.item)) {
        this.emit({ type: 'denied', message: `You cannot carry more ${ITEMS[it.item].name}` });
        return;
      }
      it.taken = true;
      this.emit({ type: 'item-pickup', item: it.item, first: this.discover(it.item) });
    } else if (target.kind === 'box') {
      const { puzzle } = this.lockBoxes[target.index];
      if (this.player.slurp !== null) this.cancelSlurp('manual');
      this.activeBox = target.index;
      puzzle.open();
      this.emit({ type: 'puzzle-open', box: target.index, kind: puzzle.kind });
    } else if (target.kind === 'note') {
      const n = this.notes[target.index];
      n.read = true;
      this.emit({ type: 'note', symbol: n.symbol, digit: n.digit });
    } else if (target.kind === 'fusebox') {
      this.fixLights();
    } else if (target.kind === 'locker') {
      this.enterLocker(target.index);
    } else if (target.kind === 'gag') {
      this.inspect(target.index);
    }
    this.focus = null;
  }

  private inspect(index: number): void {
    const g = GAGS[index];
    const first = this.discover(g.id);
    if (g.id !== 'vending') {
      this.emit({ type: 'inspect', gag: g.id, first, text: g.text });
      return;
    }
    this.vendingKicks++;
    this.noise.emit(g, NOISE.vending, 'machine', this.time);
    let text = g.text;
    let dispensed = false;
    if (this.vendingKicks === VENDING_KICKS) {
      dispensed = this.inventory.add('noodles');
      if (dispensed) this.discover('noodles');
      text = dispensed
        ? 'It surrenders one Emergency Noodles. Violence: 1, Maintenance dept: 0.'
        : 'It offers noodles. Your pockets decline.';
    } else if (this.vendingKicks > VENDING_KICKS) {
      text = 'It has nothing left to give. Relatable.';
    } else if (this.vendingKicks === 2) {
      text = 'Something shifted inside. It was loud. Once more?';
    }
    this.emit({ type: 'vending-kick', x: g.x, z: g.z, dispensed });
    this.emit({ type: 'inspect', gag: g.id, first, text });
  }

  private enterLocker(id: number): void {
    const p = this.player;
    p.compromised = this.monster.state === 'CHASE' && this.monster.canSee(this.asTarget(), this.boxes);
    p.locker = id;
    p.flashlight = false;
    p.pos = { x: LOCKERS[id].x, z: LOCKERS[id].z + PLAYER.radius + 0.02 };
    this.stats.hides++;
    if (p.slurp !== null) this.cancelSlurp('manual');
    this.emit({ type: 'hide', entered: true, compromised: p.compromised });
  }

  private leaveLocker(): void {
    this.player.locker = null;
    this.player.compromised = false;
    this.player.flashlight = true;
    this.emit({ type: 'hide', entered: false, compromised: false });
  }

  private fixLights(): void {
    this.hasFuse = false;
    this.lightsOn = true;
    this.stats.lightsFixed = true;
    this.noise.emit(FUSEBOX_POS, NOISE.breaker, 'machine', this.time);
    this.emit({ type: 'lights-on' });
  }

  private powerOn(): void {
    this.powered = true;
    this.phase = 'SIGNAL';
    this.noise.emit(BREAKER_POS, NOISE.breaker, 'machine', this.time);
    this.emit({ type: 'breaker-on' });
  }

  private sendSignal(): void {
    this.consoleProgress = 1;
    this.phase = 'UNLOCKING';
    this.exitIn = ROUND.exitDelay;
    this.noise.emit(CONSOLE_POS, NOISE.consoleDone, 'machine', this.time);
    this.emit({ type: 'console-done' });
  }

  private updateExit(dt: number): void {
    if (this.phase !== 'UNLOCKING') return;
    this.exitIn -= dt;
    if (this.exitIn > 0) return;
    this.phase = 'ESCAPE';
    this.exitOpen = true;
    this.boxes = this.boxes.filter((b) => b.kind !== 'exit');
    this.emit({ type: 'exit-open' });
  }

  // ------------------------------------------------------------------- items

  private updateItems(dt: number, input: PlayerInput): void {
    const p = this.player;
    if (this.busy) return;
    if (input.selectSlot !== null && input.selectSlot !== this.inventory.active) {
      if (p.slurp !== null) this.cancelSlurp('manual');
      this.inventory.select(input.selectSlot);
    }
    if (p.slurp !== null) {
      p.slurp -= dt;
      if (input.usePressed) this.cancelSlurp('manual');
      else if (p.slurp <= 0) this.finishSlurp();
      return;
    }
    if (!input.usePressed || p.locker !== null) return;
    const held = this.inventory.held;
    if (!held) {
      this.emit({ type: 'denied', message: 'Your hand is empty' });
      return;
    }
    if (!this.inventory.isReady(held.item, this.time)) return;
    if (held.item === 'plunger' || held.item === 'bat' || held.item === 'stapler') this.attack(held.item);
    else if (held.item === 'duck') this.throwDuck();
    else if (p.stamina >= PLAYER.stamina) this.emit({ type: 'denied', message: 'Stamina is full. Save the noodles' });
    else if (this.monster.state === 'CHASE') this.emit({ type: 'denied', message: 'Not while being chased' });
    else {
      p.slurp = NOODLES.duration;
      this.noise.emit(p.pos, NOISE.slurp, 'slurp', this.time);
      this.emit({ type: 'slurp-start' });
    }
  }

  private finishSlurp(): void {
    const p = this.player;
    p.slurp = null;
    if (!this.inventory.consume('noodles')) return;
    this.inventory.startCooldown('noodles', this.time);
    const before = p.stamina;
    p.stamina = Math.min(PLAYER.stamina, p.stamina + NOODLES.restore);
    p.exhausted = false;
    this.stats.noodlesSlurped++;
    this.noise.emit(p.pos, NOISE.slurp, 'slurp', this.time);
    this.emit({ type: 'slurp-done', restored: Math.round(p.stamina - before) });
  }

  /** The noodles survive an interruption. The noise you already made does not un-happen. */
  private cancelSlurp(reason: SlurpCancelReason): void {
    this.player.slurp = null;
    this.inventory.startCooldown('noodles', this.time);
    this.emit({ type: 'slurp-cancel', reason });
  }

  /** Melee costs a use only when it connects; every staple fired is gone. */
  private attack(item: WeaponId): void {
    const p = this.player;
    const m = this.monster;
    const w = WEAPONS[item];
    this.inventory.startCooldown(item, this.time);
    const dx = m.pos.x - p.pos.x;
    const dz = m.pos.z - p.pos.z;
    const d = Math.max(0.01, Math.hypot(dx, dz));
    const along = -Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz;
    const aimed = w.melee ? along / d > 0.6 : along > 0 && Math.sqrt(Math.max(0, d * d - along * along)) < 0.55;
    const hit = d <= w.range && aimed && hasLineOfSight(p.pos, m.pos, this.boxes);
    const result = hit ? m.takeHit(item, p.pos, this.boxes) : 'miss';
    if (hit) this.stats.weaponHits++;
    if (hit || !w.melee) {
      this.noise.emit(p.pos, NOISE.weapon, 'weapon', this.time);
      this.inventory.consume(item);
    }
    this.emit({ type: 'attack', item, result });
    if (!this.inventory.slots.some((s) => s?.item === item)) this.emit({ type: 'weapon-spent', item });
  }

  private throwDuck(): void {
    const p = this.player;
    if (!this.inventory.consume('duck')) return;
    this.inventory.startCooldown('duck', this.time);
    const cos = Math.cos(p.pitch);
    this.ducks.push({
      id: this.nextDuck++,
      x: p.pos.x, y: p.crouching ? PLAYER.eyeCrouched : PLAYER.eye - 0.1, z: p.pos.z,
      vx: -Math.sin(p.yaw) * cos * DUCK.speed,
      vy: Math.sin(p.pitch) * DUCK.speed + DUCK.lift,
      vz: -Math.cos(p.yaw) * cos * DUCK.speed,
      landed: false, squeaks: 0, age: 0,
    });
    this.stats.ducksThrown++;
    this.noise.emit(p.pos, NOISE.throw, 'throw', this.time);
    this.emit({ type: 'duck-throw' });
  }

  private updateDucks(dt: number): void {
    for (const d of this.ducks) {
      if (d.landed) {
        if (d.squeaks >= DUCK.squeaks.length) continue;
        d.age += dt;
        if (d.age >= DUCK.squeaks[d.squeaks]) {
          d.squeaks++;
          this.noise.emit(d, NOISE.squeak, 'decoy', this.time);
          this.emit({ type: 'duck-squeak', x: d.x, z: d.z, n: d.squeaks });
        }
        continue;
      }
      d.vy -= DUCK.gravity * dt;
      d.y = Math.min(2.85, d.y + d.vy * dt);
      const want = { x: d.x + d.vx * dt, z: d.z + d.vz * dt };
      const solid = this.boxes.filter((b) => b.height > d.y);
      const got = resolveCircle({ ...want }, DUCK.radius, solid);
      const nx = got.x - want.x;
      const nz = got.z - want.z;
      const n = Math.hypot(nx, nz);
      if (n > 1e-5) {
        // Reflect off whatever it hit, losing most of the energy.
        const dot = (d.vx * nx + d.vz * nz) / n;
        if (dot < 0) {
          d.vx = (d.vx - (1.6 * dot * nx) / n) * 0.7;
          d.vz = (d.vz - (1.6 * dot * nz) / n) * 0.7;
          this.emit({ type: 'duck-bounce', x: got.x, z: got.z });
        }
      }
      d.x = got.x;
      d.z = got.z;
      if (d.y <= DUCK.radius) {
        d.y = DUCK.radius;
        if (d.vy < -2.5) {
          d.vy *= -0.4;
          d.vx *= 0.55;
          d.vz *= 0.55;
          this.emit({ type: 'duck-bounce', x: d.x, z: d.z });
        } else {
          d.vx = d.vy = d.vz = 0;
          d.landed = true;
        }
      }
    }
  }

  // ----------------------------------------------------------------- monster

  private asTarget(): MonsterTarget {
    const p = this.player;
    return {
      pos: p.pos, crouching: p.crouching, flashlight: p.flashlight || this.lightsOn,
      hidden: (p.locker !== null && !p.compromised) || p.cage !== null, invulnerable: p.invulnerable > 0,
    };
  }

  private updateMonster(dt: number): void {
    this.monster.update(dt, {
      now: this.time,
      targets: [this.asTarget()],
      noises: this.noise.events,
      boxes: this.boxes,
      nav: this.monsterNav,
      powered: this.powered,
      stalk: this.time - this.lastContact > MONSTER.stalkAfter && this.player.locker === null ? this.player.pos : null,
      emit: (e) => {
        if (e.type === 'monster-state' && e.to === 'CHASE') {
          this.stats.chases++;
          this.lastContact = this.time;
          if (this.player.slurp !== null) this.cancelSlurp('chase');
        }
        this.emit(e);
      },
      onHit: () => this.hitPlayer(),
    });
  }

  private hitPlayer(): void {
    const p = this.player;
    if (p.invulnerable > 0) return;
    if (p.slurp !== null) this.cancelSlurp('hit');
    if (p.locker !== null) this.leaveLocker();
    p.health--;
    p.invulnerable = PLAYER.hitInvulnerable;
    // Adrenaline: always leave the player able to run.
    p.stamina = Math.max(p.stamina, 60);
    p.exhausted = false;
    this.stats.hits++;
    this.emit({ type: 'hit', health: p.health });
    if (this.activeBox !== null) this.closePuzzle('chase');
    if (p.health <= 0) {
      this.end('caught');
      return;
    }
    this.taken = CAPTURE.face + CAPTURE.dark;
    this.focus = null;
    this.emit({ type: 'taken', confiscated: this.inventory.confiscate() });
  }
}
