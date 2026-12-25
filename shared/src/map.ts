import type { Box } from './collision';
import type { GagId, RoomId, Vec2 } from './types';

export const CELL = 2;
export const WALL_HEIGHT = 3;

/**
 * Morrowgate Sublevel 7. One character is a 2 m cell.
 *   # wall   . floor   % shutter (one of the two is closed each round)
 *   E exit door   X extraction zone   L locker   S shelf   c crate
 *   t table  w counter  k lab cabinet  G generator  s server rack
 *   P pillar  V vending machine  f fridge  B breaker  C signal console
 *   U fuse box  K cage
 */
export const MAP_ROWS = [
  '#########################',
  '#S.S.SL#t..kk.Kt#G..G..L#',
  '#......#........%.......#',
  '#S.cc..%..tttt..#B..G..G#',
  '#K.....#........#......U#',
  '##.##.###.####.###.###.##',
  '#.......................#',
  '###.#######..#######.####',
  '#V..f.L#L.....KL#sK...sL#',
  '#..tt.....P..P..........#',
  '#......#........#..ss..C#',
  '#w....K#..P..P..#s......#',
  '#####.#####..#####.######',
  '#.......................#',
  '###########..########E###',
  '#########L....c####.....#',
  '#########......####XXXXX#',
  '#########.c..c.####XXXXX#',
  '#########################',
] as const;

export const ROWS = MAP_ROWS.length;
export const COLS = MAP_ROWS[0].length;

export const cellCenter = (r: number, c: number): Vec2 => ({ x: (c + 0.5) * CELL, z: (r + 0.5) * CELL });
export const cellOf = (p: Vec2): { r: number; c: number } => ({
  r: Math.floor(p.z / CELL),
  c: Math.floor(p.x / CELL),
});
export const tileAt = (r: number, c: number): string => MAP_ROWS[r]?.[c] ?? '#';

interface PropShape {
  w: number;
  d: number;
  h: number;
  ox?: number;
  oz?: number;
}

/** Footprint of each prop inside its cell. Rendering and collision both use this. */
export const PROPS: Record<string, PropShape> = {
  S: { w: 1.8, d: 0.7, h: 2.2, oz: -0.6 },
  c: { w: 1.2, d: 1.2, h: 1.1 },
  t: { w: 2, d: 1.1, h: 0.9 },
  w: { w: 1.6, d: 0.8, h: 0.95, oz: 0.5 },
  k: { w: 2, d: 0.7, h: 2.1, oz: -0.6 },
  G: { w: 1.6, d: 1.3, h: 1.8 },
  s: { w: 0.9, d: 1.5, h: 2.1 },
  P: { w: 0.8, d: 0.8, h: WALL_HEIGHT },
  L: { w: 0.95, d: 0.75, h: 2.1, oz: -0.6 },
  V: { w: 1.15, d: 0.8, h: 2, oz: -0.58 },
  f: { w: 0.9, d: 0.8, h: 1.9, oz: -0.58 },
  B: { w: 0.35, d: 1.3, h: 2, ox: -0.82 },
  U: { w: 0.3, d: 0.9, h: 2, ox: 0.84 },
  C: { w: 0.9, d: 1.8, h: 1.2, ox: 0.5 },
  // Low for sight lines: you can see through the bars.
  K: { w: 1.7, d: 1.7, h: 1 },
};

export interface Prop {
  kind: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  r: number;
  c: number;
}

function collectProps(): Prop[] {
  const out: Prop[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const kind = tileAt(r, c);
      const s = PROPS[kind];
      if (!s) continue;
      const p = cellCenter(r, c);
      out.push({ kind, x: p.x + (s.ox ?? 0), z: p.z + (s.oz ?? 0), w: s.w, d: s.d, h: s.h, r, c });
    }
  }
  return out;
}

export const PROP_LIST: readonly Prop[] = collectProps();

export const boxAt = (p: { x: number; z: number; w: number; d: number; h: number; kind: string }): Box => ({
  minX: p.x - p.w / 2,
  maxX: p.x + p.w / 2,
  minZ: p.z - p.d / 2,
  maxZ: p.z + p.d / 2,
  height: p.h,
  kind: p.kind,
});

function wallBoxes(): Box[] {
  const out: Box[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (tileAt(r, c) !== '#') continue;
      const start = c;
      while (tileAt(r, c + 1) === '#' && c + 1 < COLS) c++;
      out.push({
        minX: start * CELL, maxX: (c + 1) * CELL, minZ: r * CELL, maxZ: (r + 1) * CELL,
        height: WALL_HEIGHT, kind: 'wall',
      });
    }
  }
  return out;
}

export const STATIC_BOXES: readonly Box[] = [...wallBoxes(), ...PROP_LIST.map(boxAt)];

/** Optional shortcuts: storage-lab and lab-power. */
export const SHUTTERS = [{ r: 3, c: 7 }, { r: 2, c: 16 }] as const;
export const EXIT_DOOR = { r: 14, c: 21 } as const;

export const shutterBox = (index: number): Box => {
  const p = cellCenter(SHUTTERS[index].r, SHUTTERS[index].c);
  return boxAt({ ...p, w: 0.3, d: CELL, h: WALL_HEIGHT, kind: 'shutter' });
};
export const exitDoorBox = (): Box =>
  boxAt({ ...cellCenter(EXIT_DOOR.r, EXIT_DOOR.c), w: CELL, d: 0.4, h: WALL_HEIGHT, kind: 'exit' });

export const ROOM_NAMES: Record<RoomId, string> = {
  entry: 'Security Vestibule',
  corridorN: 'North Corridor',
  corridorS: 'South Corridor',
  hall: 'Main Junction',
  storage: 'Storage',
  lab: 'Research Lab',
  power: 'Electrical Room',
  break: 'Break Room',
  signal: 'Signal Control',
  airlock: 'Airlock',
};

export function roomAt(p: Vec2): RoomId {
  const { r, c } = cellOf(p);
  if (r <= 5) return c <= 7 ? 'storage' : c <= 15 ? 'lab' : 'power';
  if (r === 6) return 'corridorN';
  if (r <= 11) return c <= 7 ? 'break' : c <= 15 ? 'hall' : 'signal';
  if (r <= 13) return 'corridorS';
  return c <= 15 ? 'entry' : 'airlock';
}

export const PLAYER_SPAWN: Vec2 = { x: 24, z: 33.6 };
export const MONSTER_SPAWNS: readonly Vec2[] = [cellCenter(4, 20), cellCenter(4, 4), cellCenter(6, 23)];

/** Kept out of the entry and airlock so the monster never loiters at spawn or the exit. */
export const PATROL_POINTS: readonly Vec2[] = [
  cellCenter(2, 3), cellCenter(6, 2), cellCenter(2, 10), cellCenter(4, 13), cellCenter(6, 12),
  cellCenter(2, 19), cellCenter(4, 22), cellCenter(6, 22), cellCenter(9, 6), cellCenter(11, 3),
  cellCenter(10, 11), cellCenter(8, 13), cellCenter(9, 19), cellCenter(11, 20), cellCenter(13, 4),
  cellCenter(13, 13),
];

export interface Spot extends Vec2 {
  y: number;
}
const spot = (r: number, c: number, y: number, dx = 0, dz = 0): Spot => {
  const p = cellCenter(r, c);
  return { x: p.x + dx, z: p.z + dz, y };
};

/**
 * Every place a pickup may appear; `y` is the surface it rests on. Each round deals power
 * cells, tools, the fuse and the map onto these at random.
 */
export const SPOTS: readonly Spot[] = [
  // storage
  spot(3, 3, 1.1), spot(3, 4, 1.1), spot(1, 4, 0), spot(4, 6, 0, 0.4, 0.4), spot(2, 1, 0),
  // research lab
  spot(3, 11, 0.9), spot(3, 13, 0.9), spot(1, 15, 0.9), spot(1, 8, 0.9), spot(4, 15, 0, 0.4, 0.4),
  // electrical room
  spot(2, 23, 0, 0.4), spot(1, 19, 0), spot(4, 17, 0, -0.3, 0.3),
  // break room
  spot(9, 4, 0.9), spot(11, 1, 0.95, 0.3, 0.45), spot(10, 6, 0, 0.3),
  // main junction
  spot(10, 8, 0), spot(11, 15, 0, 0.4, 0.4), spot(8, 9, 0, 0, -0.4),
  // signal control
  spot(11, 23, 0, 0.4, 0.4), spot(8, 21, 0, 0, -0.4), spot(11, 19, 0),
  // corridors
  spot(13, 1, 0), spot(13, 23, 0, 0.3), spot(6, 1, 0), spot(6, 23, 0),
  // vestibule
  spot(15, 14, 1.1), spot(17, 10, 1.1), spot(17, 13, 1.1), spot(17, 9, 0, -0.3, 0.3),
];

export const BREAKER_POS = spot(3, 17, 1.3, -0.6);
export const FUSEBOX_POS = spot(4, 23, 1.4, 0.65);
export const CONSOLE_POS = spot(10, 23, 1.1, 0.1);
export const EXIT_POS = spot(EXIT_DOOR.r, EXIT_DOOR.c, 1.6);

export interface Locker {
  id: number;
  /** Interaction point on the door. */
  x: number;
  z: number;
}
export const LOCKERS: readonly Locker[] = PROP_LIST.filter((p) => p.kind === 'L').map((p, id) => ({
  id, x: p.x, z: p.z + p.d / 2,
}));

export interface Gag extends Spot {
  id: GagId;
  name: string;
  text: string;
}
const wall = (r: number, c: number, y: number, dx: number, dz: number) => spot(r, c, y, dx, dz);
export const GAGS: readonly Gag[] = [
  { id: 'incidents', name: 'safety board', ...wall(16, 9, 1.6, -0.95, 0),
    text: 'DAYS SINCE LAST INCIDENT: 0. Someone has written "personal best!" underneath.' },
  { id: 'poster', name: 'motivational poster', ...wall(9, 1, 1.6, -0.95, 0),
    text: '"TEAMWORK MAKES THE SCREAM WORK." HR approved. HR has not been seen since.' },
  { id: 'mug', name: 'tiny mug', ...spot(9, 3, 0.98, 0.3, 0.1),
    text: '"World\'s Okayest Containment Technician." It holds exactly one sip. The sip is still warm.' },
  { id: 'vending', name: 'vending machine', ...wall(8, 1, 1.3, 0, -0.18),
    text: 'OUT OF ORDER — AGAIN.' },
  { id: 'memo', name: 'lab memo', ...wall(4, 8, 1.6, -0.95, 0),
    text: '"Please do not feed the unregistered entities. Kevin, this means you. It knows your lunch schedule."' },
  { id: 'form', name: 'incident form', ...spot(10, 19, 0.98, 0.9, 1.15),
    text: 'Form 27-B, page 1 of 340. "Were you eaten? (Y/N) If yes, please have your supervisor co-sign."' },
];

/** Where it puts people. `out` is where the door lets you out. */
export interface Cage extends Vec2 {
  id: number;
  out: Vec2;
}
const cage = (id: number, r: number, c: number, dr: number, dc: number): Cage => ({
  id, ...cellCenter(r, c), out: cellCenter(r + dr, c + dc),
});
export const CAGES: readonly Cage[] = [
  cage(0, 4, 1, 0, 1), cage(1, 1, 14, 1, 0), cage(2, 8, 14, 1, 0), cage(3, 8, 18, 1, 0), cage(4, 11, 6, 0, -1),
];

/** A bare stretch of wall at eye height, facing `nx, nz`. Code notes and posters go here. */
export interface WallSlot extends Spot {
  nx: number;
  nz: number;
}
function wallSlots(): WallSlot[] {
  const out: WallSlot[] = [];
  for (let r = 1; r < 14; r++) {
    for (let c = 1; c < COLS - 1; c++) {
      if (tileAt(r, c) !== '.') continue;
      for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        if (tileAt(r + dr, c + dc) !== '#') continue;
        const p = cellCenter(r, c);
        const s = { x: p.x + dc * 0.97, z: p.z + dr * 0.97, y: 1.6, nx: -dc, nz: -dr };
        if (GAGS.every((g) => Math.hypot(g.x - s.x, g.z - s.z) > 1.5)) out.push(s);
      }
    }
  }
  return out;
}
export const WALL_SLOTS: readonly WallSlot[] = wallSlots();

export interface DoorSign {
  r: number;
  c: number;
  label: string;
  /** Direction the readable side faces. */
  face: 'N' | 'S' | 'E' | 'W';
}
export const DOOR_SIGNS: readonly DoorSign[] = [
  { r: 5, c: 2, label: 'STORAGE', face: 'S' }, { r: 5, c: 5, label: 'STORAGE', face: 'S' },
  { r: 5, c: 9, label: 'RESEARCH LAB', face: 'S' }, { r: 5, c: 14, label: 'RESEARCH LAB', face: 'S' },
  { r: 5, c: 18, label: 'ELECTRICAL', face: 'S' }, { r: 5, c: 22, label: 'ELECTRICAL', face: 'S' },
  { r: 7, c: 3, label: 'BREAK ROOM', face: 'N' }, { r: 12, c: 5, label: 'BREAK ROOM', face: 'S' },
  { r: 9, c: 7, label: 'BREAK ROOM', face: 'E' }, { r: 9, c: 16, label: 'SIGNAL', face: 'W' },
  { r: 7, c: 20, label: 'SIGNAL', face: 'N' }, { r: 12, c: 18, label: 'SIGNAL', face: 'S' },
  { r: 14, c: 21, label: 'EXIT', face: 'N' },
];
