/** All tunable gameplay numbers. First-pass values: tune them through playtests. */

export const ROUND = {
  duration: 720,
  componentsRequired: 3,
  exitDelay: 8,
  warnings: [300, 120, 60, 30, 10],
};

export const PLAYER = {
  radius: 0.35,
  eye: 1.62,
  eyeCrouched: 0.95,
  walk: 2.9,
  sprint: 4.9,
  crouch: 1.5,
  health: 3,
  stamina: 100,
  drain: 18,
  regen: 11,
  regenDelay: 0.8,
  /** After hitting zero, sprint is locked until this much is recovered. */
  exhaustedUntil: 20,
  hitInvulnerable: 3,
};

/** Being caught: its face, darkness, then a cage somewhere else. */
export const CAPTURE = {
  face: 0.9,
  dark: 3.4,
  /** It stands and watches you wake before it wanders off. */
  stare: 2.4,
  withdraw: 13,
};

export const PUZZLES = { boxes: 5, notes: 3, posters: 9 };

export const INTERACT = {
  range: 2.4,
  breakerHold: 1.2,
  consoleHold: 5,
};

export const NOISE = {
  life: 4,
  /** Hearing radius multiplier when solid geometry is in the way. */
  occluded: 0.75,
  walk: { radius: 4, intensity: 0.3 },
  sprint: { radius: 11, intensity: 0.6 },
  throw: { radius: 5, intensity: 0.35 },
  squeak: { radius: 24, intensity: 1 },
  slurp: { radius: 12, intensity: 0.7 },
  vending: { radius: 14, intensity: 0.7 },
  breaker: { radius: 18, intensity: 0.7 },
  consoleTick: { radius: 10, intensity: 0.5 },
  weapon: { radius: 13, intensity: 0.65 },
  puzzlePad: { radius: 6, intensity: 0.3 },
  puzzleBad: { radius: 15, intensity: 0.7 },
  boxOpen: { radius: 8, intensity: 0.4 },
  consoleDone: { radius: 60, intensity: 1 },
};

export const MONSTER = {
  radius: 0.45,
  patrolSpeed: 1.8,
  poweredPatrolSpeed: 2.1,
  investigateSpeed: 2.9,
  chaseSpeed: 4.1,
  searchSpeed: 2.4,
  turnRate: 6,
  sightLit: 12,
  sightDark: 8,
  sightChase: 13,
  crouchFactor: 0.65,
  /** Cosine of the half field of view (about 115 degrees total). */
  fovCos: Math.cos((57.5 * Math.PI) / 180),
  /** Inside this distance it notices a non-crouching player in any direction. */
  closeRange: 2.4,
  awareNear: 1.9,
  awareFar: 0.5,
  awareDecay: 0.35,
  suspicious: 0.45,
  patrolPause: 1.6,
  investigateMax: 16,
  confusedTime: 2.4,
  loseSightGrace: 1,
  chaseBlindMax: 5,
  /** It tires: a chase this long without a hit ends in a withdrawal. */
  chaseMax: 20,
  exhaustedTime: 6,
  searchMax: 10,
  searchRadius: 8,
  searchPoints: 3,
  cooldownTime: 7,
  /** After landing a hit it withdraws, blind and deaf, so hits can never be chained. */
  hitCooldownTime: 9,
  /** With no contact for this long it wanders towards the player's part of the building. */
  stalkAfter: 55,
  stalkChance: 0.5,
  /** After a stun ends, weapons only make it flinch for this long. No stun loops. */
  stunImmunity: 7,
  flinch: 0.35,
  plungerWithdraw: 7,
  withdrawSpeed: 3.2,
  withdrawDistance: 14,
  lungeStart: 1.5,
  lungeHit: 1.9,
  lungeWindup: 0.4,
  lungeRecover: 0.7,
};

export const ITEMS = {
  duck: {
    name: 'Cursed Rubber Duck',
    icon: '🦆',
    description: 'Throw it. It squeaks. Something comes to see why.',
    charges: 1,
    maxStack: 3,
    cooldown: 1,
  },
  noodles: {
    name: 'Emergency Noodles',
    icon: '🍜',
    description: 'Restores stamina. Cannot be eaten with dignity, or quietly.',
    charges: 1,
    maxStack: 3,
    cooldown: 0.6,
  },
  plunger: {
    name: 'Regulation Plunger',
    icon: '🪠',
    description: 'One good hit sticks it to its face. It will need a moment. And a mirror.',
    charges: 1,
    maxStack: 2,
    cooldown: 0.8,
  },
  bat: {
    name: 'Employee Morale Bat',
    icon: '🏏',
    description: 'Knocks it back and stuns it. Good for four hits. Morale not included.',
    charges: 4,
    maxStack: 4,
    cooldown: 0.8,
  },
  stapler: {
    name: 'Staple Gun',
    icon: '🔫',
    description: 'Stuns it from a distance. Five staples, and everything hears them.',
    charges: 5,
    maxStack: 10,
    cooldown: 0.7,
  },
} as const;

export const KEY_ITEMS = {
  fuse: {
    name: 'Spare Fuse',
    icon: '🔌',
    description: 'Fits the fuse box in the Electrical Room. Brings the lights back.',
  },
  map: {
    name: 'Facility Map',
    icon: '🗺️',
    description: 'Draws each room as you walk into it. Press M to enlarge. The rest is your problem.',
  },
} as const;
export const PICKUP_INFO = { ...ITEMS, ...KEY_ITEMS };

/** Weapons buy time. Nothing here can kill it. */
export const WEAPONS = {
  plunger: { range: 2.5, melee: true, stun: 3.5, knock: 0 },
  bat: { range: 2.5, melee: true, stun: 3, knock: 1.4 },
  stapler: { range: 14, melee: false, stun: 1.6, knock: 0 },
} as const;

export const DUCK = {
  speed: 9,
  lift: 2.6,
  gravity: 12,
  radius: 0.18,
  squeaks: [0, 0.75, 1.5],
};

export const NOODLES = { duration: 2.4, restore: 45, moveFactor: 0.5 };
export const VENDING_KICKS = 3;
