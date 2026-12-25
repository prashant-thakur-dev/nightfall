# Technical Architecture — NIGHTFALL

## 1. Preferred stack

Use this as a starting point, not a mandate. First inspect the repository and retain a working existing stack where reasonable.

- **Frontend:** Vite, React and TypeScript for menus, HUD, lobby and settings.
- **3D:** Three.js for scene, camera, lighting, models and effects.
- **Backend:** Node.js, Express, TypeScript and Socket.IO for room coordination and real-time events.
- **Shared contracts:** TypeScript types/schemas shared between client and server.
- **Physics:** begin with simple capsule/AABB or ray-based collision. Add a browser-compatible physics engine only if needed.
- **Persistence:** in-memory state initially; add SQLite or another lightweight store only if a durable leaderboard is actually required.

Avoid selecting exact dependency versions without checking the current package registry, repository lockfile and runtime compatibility. Use the package manager indicated by the existing lockfile.

## 2. Suggested repository structure

```text
nightfall/
├── AGENTS.md
├── CLAUDE.md
├── MASTER_BUILD_PROMPT.md
├── docs/
├── .agents/skills/nightfall-game-dev/SKILL.md
├── .claude/skills/nightfall-game-dev/SKILL.md
├── client/
│   ├── src/
│   │   ├── app/                 # React app, routes/screens
│   │   ├── game/                # Three.js bootstrap and lifecycle
│   │   ├── game/systems/        # movement, interaction, items, objectives
│   │   ├── game/ai/             # monster finite-state machine
│   │   ├── game/audio/          # audio manager and cues
│   │   ├── game/world/          # map, rooms, doors, spawn points
│   │   ├── network/             # Socket.IO client and reconciliation
│   │   ├── ui/                  # HUD, lobby, menus, settings
│   │   └── styles/
│   └── public/assets/
├── server/
│   └── src/
│       ├── rooms/               # room lifecycle and membership
│       ├── game/                # authoritative round state and rules
│       ├── ai/                  # authoritative monster state
│       ├── events/              # validated socket handlers
│       └── index.ts
└── shared/
    ├── src/types.ts
    ├── src/events.ts
    ├── src/items.ts
    └── src/validation.ts
```

**As built (Phase 1):** one npm package at the root. `shared/src` holds the whole rules engine (`RoundSim`, `Monster`, `NavGrid`, map, items), free of DOM and Three.js, so the Phase 3 server can run the same code. `client/src/game/Game.ts` renders it and turns its events into sound and UI. There is no `server/` yet.

A single-package repository is also acceptable. Do not force a monorepo if it adds friction to a small prototype.

## 3. Client systems

- `GameApp`: React shell and screen state.
- `GameCanvas`: owns Three.js renderer, scene, camera and game loop; dispose resources on unmount.
- `InputManager`: maps keyboard/mouse inputs to normalized actions.
- `PlayerController`: first-person movement, sprint and collision.
- `InteractionSystem`: raycast/nearby target selection and E-key interaction.
- `ObjectiveSystem`: presentation of required components, breaker and signal console state.
- `InventorySystem`: held item, charges, pickup/drop/use feedback.
- `MonsterPresentation`: render replicated monster state; in solo mode it may run the local AI implementation.
- `AudioManager`: spatial audio, noise cues, settings and cleanup.
- `HUD`: objective progress, timer, stamina, teammate and interaction UI.

Keep high-frequency frame updates out of React state. Use refs or the game engine state for per-frame motion; React should render slower-changing UI state.

## 4. Server authority and multiplayer

In multiplayer, the server is authoritative for:
- Room membership and round phase.
- Player identity within a room and sanitized display name.
- Mission item/component collection.
- Breaker and signal console progress.
- Inventory and comedy item uses/cooldowns.
- Noise events and monster state transitions.
- Health/downed/revive outcomes if implemented.
- Exit activation, escape result, score and round reset.

The client sends input/intent (movement input, interaction request, item-use request). The server validates range, state, cooldown, item ownership and event frequency before changing game state and broadcasting the result.

### Suggested network cadence

- Start with moderate server updates (roughly 10–20 snapshots per second for relevant state); measure before increasing.
- Interpolate remote player/monster positions on the client.
- Do not transmit full static map geometry every tick.
- Use compact event messages for one-off actions such as item pickup, objective activation and noise creation.
- Handle sequence numbers/timestamps where stale movement or duplicate interactions could be problematic.

### Socket events (illustrative names)

Client to server:
- `room:create`, `room:join`, `room:leave`, `player:ready`
- `player:input`, `interaction:request`, `item:use`, `player:ping`

Server to client:
- `room:state`, `game:started`, `game:snapshot`, `objective:updated`
- `item:picked-up`, `item:used`, `monster:state`, `player:status`
- `game:ended`, `room:error`

Treat these as message concepts; adjust names to match the actual implementation. Define payload types once in `shared/` and validate untrusted input at the server boundary.

## 5. Room lifecycle

- Generate short room codes from a safe character set that avoids confusing characters.
- Limit room size to four players.
- Validate and sanitize names; do not accept HTML or unbounded strings.
- Handle duplicate join attempts, full rooms and invalid codes.
- Remove disconnected sockets and destroy empty rooms after a bounded grace period.
- Decide host migration/start authority clearly; do not let the client directly set the game phase.
- Provide solo mode that does not require a running socket server.

## 6. Monster state machine

Keep AI decisions deterministic/testable where possible:

- `PATROL`: select next patrol point.
- `INVESTIGATE`: choose strongest valid recent noise/last-known location.
- `CHASE`: pursue a detected player with line-of-sight/distance checks.
- `SEARCH`: inspect a bounded search region after losing detection.
- `COOLDOWN`: recover, reposition and return to patrol.

Represent sound as events with position, radius/intensity, timestamp and source category. Apply decay and caps. A decoy should create a noise event, not teleport the monster. Build tests for state transitions and wall/line-of-sight behaviour.

## 7. World and performance

- Start with one compact authored map and simple geometry.
- Use low-poly models, baked/simple lighting where practical and compressed textures.
- Reuse materials/geometry; avoid creating/destroying objects every frame.
- Limit dynamic shadows and particle counts.
- Dispose geometries, materials, textures, audio nodes and event listeners during reset/unmount.
- Provide a performance fallback: reduced shadows/effects and capped render resolution.
- Test the target machines/browsers available at the event.

## 8. Security and robustness

- Never trust client-submitted objective completion, item ownership, health, kill/escape results or monster location.
- Validate all payloads and enforce size limits.
- Rate-limit room join attempts and high-frequency events.
- Avoid logging sensitive data; the event prototype should not need personal accounts.
- Use HTTPS/WSS in production and keep secrets in server environment variables.
- Handle malformed payloads, reconnects, stale messages and server shutdown gracefully.

## 9. Development mode and solo fallback

Keep a development mode that can run locally without a database. Solo mode should use the same gameplay rules as multiplayer where practical, but can run the monster and objective state locally. The user must be able to demo a full round even if the multiplayer server is unavailable.

## 10. Test seams

Keep pure logic separate enough to test:
- Objective progression.
- Inventory and item charges/cooldowns.
- Noise decay and monster state transitions.
- Room join/leave/full-room behavior.
- Server validation of item use and interaction range.
- Round end/reset conditions.
