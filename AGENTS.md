# NIGHTFALL Project Instructions (shared)

## Mission
Build **NIGHTFALL: The Last Signal**, a polished, browser-playable co-op survival-horror game with a deliberate comedy layer. The player should feel genuine tension, then discover surprising funny objects or situations that create laughter without turning the whole game into a parody.

## Source of truth — read before changing gameplay
1. `docs/GAME_DESIGN.md` — player experience, loop, rules and scope.
2. `docs/FUN_ITEM_CATALOG.md` — comedy item mechanics and tone boundaries.
3. `docs/TECHNICAL_ARCHITECTURE.md` — system and networking design.
4. `docs/IMPLEMENTATION_ROADMAP.md` — implementation order.
5. `docs/PLAYTEST_CHECKLIST.md` — definition of done.

If code conflicts with a design document, do not silently guess. Identify the conflict, prefer the most recent explicit user instruction, and update the relevant document alongside the code.

## Project memory — read first, update last
`memory/STATUS.md` is the current state and handoff. `memory/DECISIONS.md` records choices and pitfalls that the code does not explain. Read both at the start of a session. Before finishing a task, update STATUS in place (keep it short; it is a snapshot, not a diary) and add any lasting decision to DECISIONS.

## Product principles
- **Tension first, comedy as contrast.** Keep the facility threatening. Comedy should come from unexpected objects, animations, sound, player choices and monster reactions.
- **Comedy must be interactive.** A funny item should have a readable gameplay purpose, cost, risk or trade-off; not just be a prop.
- **Fairness over frustration.** Never make a run fail because of an unavoidable random event. Give readable warnings and counterplay.
- **Short, replayable rounds.** Target 4–6 minutes, with a clear objective and a satisfying result screen.
- **Immediate readability.** A new player should understand movement, interaction and the first objective in under 30 seconds.
- **Showcase reliability.** Prioritize a stable vertical slice over a large list of unfinished features.
- **Accessible options.** Include volume controls, captions or visual equivalents for critical audio cues, and adjustable camera sensitivity where applicable.
- **No manipulative engagement.** No loot boxes, pay-to-win, energy timers, deceptive streak pressure or deliberately punitive retention loops.

## Engineering principles
- Inspect the current repository, package manager, scripts, framework and existing conventions before modifying files.
- Preserve useful existing code. Do not replace the project wholesale just because a different scaffold is familiar.
- Use TypeScript for new application and server code unless the existing repository has a deliberate alternative.
- Keep game rules, shared types, networking, rendering and UI separated into clear modules.
- Prefer small, testable systems over a monolithic game component or server file.
- Keep the server authoritative for multiplayer objectives, item use, monster state, player health/status and match results. The client may predict presentation, but must not be trusted to award outcomes.
- Validate all client-originated data on the server: room IDs, display names, movement bounds, interaction range, cooldowns, item ownership and event frequency.
- Never put secrets, privileged database credentials or authoritative game outcomes in client code.
- Handle disconnects, duplicate events, stale state, room cleanup and reconnects explicitly.
- Do not add a database, authentication provider, analytics SDK or paid service unless a real requirement justifies it. The first showcase build can use in-memory rooms and a simple persisted score store if needed.
- Use original or appropriately licensed assets. Do not copy proprietary game assets, music, character designs or maps.
- Prefer procedural primitives and a coherent low-poly art direction for the initial prototype.

## Required agent workflow
1. **Inspect:** list the repository structure, read project instructions, identify the current entry points and run existing tests/build if available.
2. **Plan:** produce a brief, file-oriented plan with risks and the smallest vertical slice. Do not spend the whole task planning.
3. **Implement:** make changes in small working increments. Start with a playable local loop before multiplayer polish.
4. **Verify:** run available lint, typecheck, tests and production build. Start the app when possible and verify the actual browser experience; do not claim a test passed if it was not run.
5. **Report:** summarize files changed, features working, commands/tests run, known issues and the next concrete step.
6. **Document:** update relevant docs when design or architecture changes.

## Scope guardrails
- Do not build a huge open world, complex crafting tree, voice chat, accounts, matchmaking service, multiple monsters or procedural infinite maps for the first playable version.
- Do not implement network multiplayer before a local single-player loop is playable and testable.
- Jump scares are wanted (owner request, 2026-12-25), but they must stay harmless: no damage, never during a chase in the open, a cage or an open puzzle, always switchable off in Settings.
- Do not add joke items that permanently disable the monster, guarantee escape or let one player grief the whole team.
- Never claim that multiplayer works until at least two independent browser clients have connected to the same room and exchanged validated game state.

## Definition of an initial vertical slice
A player can load the browser game, move around one small facility map, use a flashlight, interact with objects, collect three power components, activate a signal console, avoid one basic monster, reach an exit, and see a win/loss result. At least one comedy item is discoverable and has a working risk/reward mechanic. A solo fallback must work even when no second player joins.
