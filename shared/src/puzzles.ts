import { shuffled, type Rng } from './rng';

/** Small keyboard puzzles. Each is generated solvable, is deterministic, and knows nothing about rendering. */
export type BoxPuzzle = 'circuit' | 'pipes' | 'keypad' | 'memory' | 'captcha';
export type PuzzleKind = BoxPuzzle | 'lock';
export const BOX_PUZZLES: readonly BoxPuzzle[] = ['circuit', 'pipes', 'keypad', 'memory', 'captcha'];

export type PuzzleKey =
  | 'up' | 'down' | 'left' | 'right' | 'ok'
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
/** `move` cursor only, `act` changed something, `good` a step done, `bad` a mistake everyone hears. */
export type PuzzleResult = 'none' | 'move' | 'act' | 'good' | 'bad' | 'solved';

export interface Tile {
  text?: string;
  /** Pipe openings: 1 up, 2 right, 4 down, 8 left. */
  pipe?: number;
  on: boolean;
  /** Memory pad number, 0 to 3. */
  pad?: number;
}
export interface PuzzleView {
  kind: PuzzleKind;
  title: string;
  help: string;
  cols: number;
  /** -1 when the puzzle has no cursor. */
  cursor: number;
  tiles: Tile[];
  /** Steps done and needed. */
  step: [number, number];
}

export abstract class Puzzle {
  solved = false;
  abstract readonly kind: PuzzleKind;
  abstract press(key: PuzzleKey): PuzzleResult;
  abstract view(): PuzzleView;
  /** The key a perfect player presses next. Used by the autopilot and by tests that prove solvability. */
  abstract hint(): PuzzleKey | null;
  /** Advance time. Returns a pad number when one lights up. */
  update(_dt: number): number | null {
    return null;
  }
  /** Called when the player walks up to it again. */
  open(): void {}
  protected done(): PuzzleResult {
    this.solved = true;
    return 'solved';
  }
}

function moveCursor(at: number, key: PuzzleKey, cols: number, rows: number): number {
  const c = at % cols;
  const r = Math.floor(at / cols);
  if (key === 'left') return r * cols + Math.max(0, c - 1);
  if (key === 'right') return r * cols + Math.min(cols - 1, c + 1);
  if (key === 'up') return Math.max(0, r - 1) * cols + c;
  if (key === 'down') return Math.min(rows - 1, r + 1) * cols + c;
  return at;
}
/** One step from `at` towards `to`, or ok when there. */
function towards(at: number, to: number, cols: number): PuzzleKey {
  const dr = Math.floor(to / cols) - Math.floor(at / cols);
  if (dr !== 0) return dr > 0 ? 'down' : 'up';
  const dc = (to % cols) - (at % cols);
  return dc === 0 ? 'ok' : dc > 0 ? 'right' : 'left';
}

/** Lights-out on 3 by 3: each switch also flips its neighbours. */
export class Circuit extends Puzzle {
  readonly kind = 'circuit';
  cursor = 4;
  lamps = 0b111111111;

  constructor(rng: Rng) {
    super();
    for (const i of shuffled([0, 1, 2, 3, 4, 5, 6, 7, 8], rng).slice(0, 3)) this.lamps ^= Circuit.mask(i);
  }
  private static mask(i: number): number {
    const r = Math.floor(i / 3);
    const c = i % 3;
    let m = 1 << i;
    if (r > 0) m |= 1 << (i - 3);
    if (r < 2) m |= 1 << (i + 3);
    if (c > 0) m |= 1 << (i - 1);
    if (c < 2) m |= 1 << (i + 1);
    return m;
  }
  press(key: PuzzleKey): PuzzleResult {
    if (key === 'ok') {
      this.lamps ^= Circuit.mask(this.cursor);
      return this.lamps === 511 ? this.done() : 'act';
    }
    const to = moveCursor(this.cursor, key, 3, 3);
    if (to === this.cursor) return 'none';
    this.cursor = to;
    return 'move';
  }
  hint(): PuzzleKey | null {
    for (let set = 1; set < 512; set++) {
      let l = this.lamps;
      for (let i = 0; i < 9; i++) if (set & (1 << i)) l ^= Circuit.mask(i);
      if (l !== 511) continue;
      for (let i = 0; i < 9; i++) if (set & (1 << i)) return towards(this.cursor, i, 3);
    }
    return null;
  }
  view(): PuzzleView {
    const tiles = Array.from({ length: 9 }, (_, i) => ({ on: Boolean(this.lamps & (1 << i)) }));
    return {
      kind: this.kind, title: 'Blown circuit', help: 'Light all nine lamps. Each switch also flips the lamps beside it.',
      cols: 3, cursor: this.cursor, tiles, step: [tiles.filter((t) => t.on).length, 9],
    };
  }
}

const turn = (m: number) => ((m << 1) | (m >> 3)) & 15;
const FLOW = [[1, -1, 0, 4], [2, 0, 1, 8], [4, 1, 0, 1], [8, 0, -1, 2]] as const;

/** Rotate pipe tiles until power runs from the left socket to the right one. */
export class Pipes extends Puzzle {
  readonly kind = 'pipes';
  cursor: number;
  readonly tiles: number[];
  readonly from: number;
  readonly to: number;
  private readonly answer = new Map<number, number>();

  constructor(rng: Rng) {
    super();
    const pick = (n: number) => Math.floor(rng() * n);
    let row = pick(4);
    this.from = row;
    this.tiles = Array.from({ length: 16 }, () => (rng() < 0.5 ? 5 : 3));
    for (let c = 0; c < 4; c++) {
      const next = pick(4);
      let enter = 8;
      while (row !== next) {
        const out = next > row ? 4 : 1;
        this.answer.set(row * 4 + c, enter | out);
        enter = out === 4 ? 1 : 4;
        row += next > row ? 1 : -1;
      }
      this.answer.set(row * 4 + c, enter | 2);
    }
    this.to = row;
    for (const [i, m] of this.answer) this.tiles[i] = m;
    do for (let i = 0; i < 16; i++) for (let k = pick(4); k > 0; k--) this.tiles[i] = turn(this.tiles[i]);
    while (this.live().through);
    this.cursor = this.from * 4;
  }
  /** Follow the current from the socket. */
  live(): { cells: Set<number>; through: boolean } {
    const cells = new Set<number>();
    let r = this.from;
    let c = 0;
    let enter = 8;
    for (;;) {
      if (r < 0 || c < 0 || r > 3) return { cells, through: false };
      if (c > 3) return { cells, through: r === this.to };
      const m = this.tiles[r * 4 + c];
      if (!(m & enter) || cells.has(r * 4 + c)) return { cells, through: false };
      cells.add(r * 4 + c);
      const [, dr, dc, back] = FLOW.find(([bit]) => bit === (m & ~enter))!;
      r += dr;
      c += dc;
      enter = back;
    }
  }
  press(key: PuzzleKey): PuzzleResult {
    if (key === 'ok') {
      this.tiles[this.cursor] = turn(this.tiles[this.cursor]);
      return this.live().through ? this.done() : 'act';
    }
    const to = moveCursor(this.cursor, key, 4, 4);
    if (to === this.cursor) return 'none';
    this.cursor = to;
    return 'move';
  }
  hint(): PuzzleKey | null {
    for (const [i, m] of this.answer) if (this.tiles[i] !== m) return towards(this.cursor, i, 4);
    return null;
  }
  view(): PuzzleView {
    const { cells } = this.live();
    // Sockets sit outside the grid, so rows carry two extra columns.
    const tiles: Tile[] = [];
    for (let r = 0; r < 4; r++) {
      tiles.push({ text: r === this.from ? '⚡' : '', on: r === this.from });
      for (let c = 0; c < 4; c++) tiles.push({ pipe: this.tiles[r * 4 + c], on: cells.has(r * 4 + c) });
      tiles.push({ text: r === this.to ? '🔋' : '', on: false });
    }
    return {
      kind: this.kind, title: 'Loose wiring', help: 'Turn the pieces so power runs from ⚡ to 🔋.',
      cols: 6, cursor: Math.floor(this.cursor / 4) * 6 + (this.cursor % 4) + 1, tiles, step: [cells.size, 0],
    };
  }
}

export const SYMBOLS = ['▲', '●', '■'] as const;
/** The code is written on notes around the facility. */
export class Keypad extends Puzzle {
  readonly kind = 'keypad';
  readonly code: number[];
  private typed: number[] = [];

  constructor(rng: Rng) {
    super();
    this.code = SYMBOLS.map(() => Math.floor(rng() * 10));
  }
  open(): void {
    this.typed = [];
  }
  press(key: PuzzleKey): PuzzleResult {
    if (key === 'left') {
      if (!this.typed.length) return 'none';
      this.typed.pop();
      return 'move';
    }
    if (!/^\d$/.test(key)) return 'none';
    this.typed.push(Number(key));
    if (this.typed.length < this.code.length) return 'act';
    if (this.typed.every((d, i) => d === this.code[i])) return this.done();
    this.typed = [];
    return 'bad';
  }
  hint(): PuzzleKey | null {
    return String(this.code[this.typed.length]) as PuzzleKey;
  }
  view(): PuzzleView {
    return {
      kind: this.kind, title: 'Code lock', help: 'Type three digits. Staff stuck the code on walls around the building.',
      cols: 3, cursor: -1, step: [this.typed.length, 3],
      tiles: SYMBOLS.map((s, i) => ({ text: `${s} ${this.typed[i] ?? '_'}`, on: this.typed[i] !== undefined })),
    };
  }
}

const PADS: readonly PuzzleKey[] = ['up', 'left', 'down', 'right'];
/** Watch, then repeat. Three rounds: 3, 4 and 5 long. Every pad beeps. */
export class Memory extends Puzzle {
  readonly kind = 'memory';
  readonly sequence: number[];
  round = 0;
  private at = 0;
  /** Seconds into the demonstration, or null while the player answers. */
  private showing: number | null = 0;
  private lit = -1;
  private litFor = 0;

  constructor(rng: Rng) {
    super();
    this.sequence = [];
    while (this.sequence.length < 5) {
      const n = Math.floor(rng() * 4);
      if (n !== this.sequence.at(-1)) this.sequence.push(n);
    }
  }
  open(): void {
    this.replay();
  }
  private replay(): void {
    this.at = 0;
    this.showing = -0.9;
    this.lit = -1;
  }
  update(dt: number): number | null {
    this.litFor -= dt;
    if (this.litFor <= 0) this.lit = -1;
    if (this.showing === null || this.solved) return null;
    const before = Math.floor(this.showing / 0.6);
    this.showing += dt;
    const now = Math.floor(this.showing / 0.6);
    if (now === before || now < 0) return null;
    if (now >= this.round + 3) {
      this.showing = null;
      return null;
    }
    this.lit = this.sequence[now];
    this.litFor = 0.42;
    return this.lit;
  }
  press(key: PuzzleKey): PuzzleResult {
    const pad = PADS.indexOf(key);
    if (pad < 0 || this.showing !== null) return 'none';
    this.lit = pad;
    this.litFor = 0.22;
    if (pad !== this.sequence[this.at]) {
      this.replay();
      return 'bad';
    }
    if (++this.at < this.round + 3) return 'act';
    if (++this.round === 3) return this.done();
    this.replay();
    return 'good';
  }
  hint(): PuzzleKey | null {
    return this.showing === null ? PADS[this.sequence[this.at]] : null;
  }
  view(): PuzzleView {
    const pad = (n: number): Tile => ({ pad: n, on: this.lit === n, text: '▲◀▼▶'[n] });
    const gap: Tile = { on: false };
    return {
      kind: this.kind, title: 'It is humming a tune', cols: 3, cursor: -1, step: [this.round, 3],
      help: this.showing === null ? 'Your turn. Repeat it with W A S D.' : 'Watch and listen…',
      tiles: [gap, pad(0), gap, pad(1), gap, pad(3), gap, pad(2), gap],
    };
  }
}

const CAPTCHAS: readonly { ask: string; yes: string; no: readonly string[] }[] = [
  { ask: 'a duck', yes: '🦆', no: ['🐤', '🐧', '🦢', '🐓', '🦉'] },
  { ask: 'Kevin', yes: '👹', no: ['🤡', '👽', '🤖', '💀', '👺'] },
  { ask: 'noodles', yes: '🍜', no: ['🍲', '🥣', '🍛', '🥗', '☕'] },
  { ask: 'someone who will not make it', yes: '🧍', no: ['🪑', '🚪', '🧯', '🪣', '🌵'] },
  { ask: 'a bad idea', yes: '🔪', no: ['🥄', '🍴', '🖊️', '🪥', '🔑'] },
];
/** Prove you are not a monster. Twice. */
export class Captcha extends Puzzle {
  readonly kind = 'captcha';
  cursor = 0;
  round = 0;
  readonly rounds: { ask: string; yes: string; grid: string[] }[];
  private picked = new Set<number>();

  constructor(rng: Rng) {
    super();
    this.rounds = shuffled(CAPTCHAS, rng).slice(0, 2).map((c) => {
      const hits = 3 + Math.floor(rng() * 2);
      const rest = Array.from({ length: 9 - hits }, () => c.no[Math.floor(rng() * c.no.length)]);
      return { ask: c.ask, yes: c.yes, grid: shuffled([...Array<string>(hits).fill(c.yes), ...rest], rng) };
    });
  }
  private wrong(): number[] {
    const { grid, yes } = this.rounds[this.round];
    return grid.map((_, i) => i).filter((i) => (grid[i] === yes) !== this.picked.has(i));
  }
  press(key: PuzzleKey): PuzzleResult {
    if (key === 'ok') {
      if (this.cursor < 9) {
        if (!this.picked.delete(this.cursor)) this.picked.add(this.cursor);
        return 'act';
      }
      const ok = this.wrong().length === 0;
      this.picked.clear();
      if (!ok) return 'bad';
      this.cursor = 0;
      if (this.round === 1) return this.done();
      this.round++;
      return 'good';
    }
    // The VERIFY button is one wide tile under the grid.
    let to = this.cursor;
    if (this.cursor === 9) to = key === 'up' ? 7 : 9;
    else if (key === 'down' && this.cursor >= 6) to = 9;
    else to = moveCursor(this.cursor, key, 3, 3);
    if (to === this.cursor) return 'none';
    this.cursor = to;
    return 'move';
  }
  hint(): PuzzleKey | null {
    const wrong = this.wrong();
    if (this.cursor === 9) return wrong.length ? 'up' : 'ok';
    if (wrong.length) return towards(this.cursor, wrong[0], 3);
    return 'down';
  }
  view(): PuzzleView {
    const { ask, grid } = this.rounds[this.round];
    return {
      kind: this.kind, title: 'Prove you are not a monster', cols: 3, cursor: this.cursor, step: [this.round, 2],
      help: `${this.round ? 'Suspicious. Once more: select' : 'Select'} every square with ${ask}.`,
      tiles: [...grid.map((text, i) => ({ text, on: this.picked.has(i) })), { text: 'VERIFY', on: false }],
    };
  }
}

/** Cage lock: stop the needle inside the green zone three times. A miss rattles the bars. */
export class Lock extends Puzzle {
  readonly kind = 'lock';
  needle = 0;
  zone = 0.5;
  width = 0.24;
  hits = 0;
  private phase = 0;

  constructor(private readonly rng: Rng) {
    super();
    this.move();
  }
  private move(): void {
    this.width = 0.24 - this.hits * 0.045;
    this.zone = 0.08 + this.rng() * (0.84 - this.width);
  }
  get inZone(): boolean {
    return this.needle >= this.zone && this.needle <= this.zone + this.width;
  }
  update(dt: number): null {
    this.phase = (this.phase + dt * (0.42 + this.hits * 0.1)) % 1;
    this.needle = this.phase < 0.5 ? this.phase * 2 : 2 - this.phase * 2;
    return null;
  }
  press(key: PuzzleKey): PuzzleResult {
    if (key !== 'ok') return 'none';
    if (!this.inZone) {
      this.hits = Math.max(0, this.hits - 1);
      this.move();
      return 'bad';
    }
    if (++this.hits === 3) return this.done();
    this.move();
    return 'good';
  }
  hint(): PuzzleKey | null {
    const mid = this.zone + this.width / 2;
    return Math.abs(this.needle - mid) < this.width * 0.3 ? 'ok' : null;
  }
  view(): PuzzleView {
    return {
      kind: this.kind, title: 'You are in a cage', help: 'Press E when the needle is in the green.', cols: 1, cursor: -1,
      tiles: [], step: [this.hits, 3],
    };
  }
}

export function createPuzzle(kind: BoxPuzzle, rng: Rng): Puzzle {
  switch (kind) {
    case 'circuit': return new Circuit(rng);
    case 'pipes': return new Pipes(rng);
    case 'keypad': return new Keypad(rng);
    case 'memory': return new Memory(rng);
    case 'captcha': return new Captcha(rng);
  }
}
