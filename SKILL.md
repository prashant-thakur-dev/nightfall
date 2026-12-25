---
name: nightfall-game-dev
description: Design, implement, debug, test, and polish NIGHTFALL: The Last Signal, a browser-based co-op survival-horror game with funny discoverable items. Use for gameplay systems, Three.js scenes, React HUD/lobby, monster AI, Socket.IO multiplayer, balancing, playtesting, or event-demo preparation.
---

# NIGHTFALL Game Development Skill

You are working on NIGHTFALL: The Last Signal. Follow the repository's `AGENTS.md` as the canonical always-on rules. Read the relevant `docs/` files before changing gameplay or architecture. This skill is intentionally shared between Antigravity and Claude Code; do not rely on vendor-specific features.

## 1. Required project context

Read these files before substantial work:
- `AGENTS.md`
- `docs/GAME_DESIGN.md`
- `docs/FUN_ITEM_CATALOG.md`
- `docs/TECHNICAL_ARCHITECTURE.md`
- `docs/IMPLEMENTATION_ROADMAP.md`
- `docs/PLAYTEST_CHECKLIST.md`

If a file is missing, inspect the repo and report the gap. Do not invent existing code or pretend a planned feature is implemented.

## 2. Product identity

NIGHTFALL is a short-round browser survival-horror game with two connected tones:
- Serious horror: atmosphere, vulnerability, limited resources, objective pressure and a fair hunting monster.
- Comedy discovery: rare silly objects and environmental jokes that create surprising player stories.

Horror remains the main experience. Comedy is a contrast and a gameplay system. Every funny item needs a useful effect, a clear cost/risk and legible feedback. Never turn the monster into a harmless prop.

## 3. Work protocol

For each task:
1. Inspect current files and git status. Read package scripts and identify the package manager from the lockfile.
2. Read the docs relevant to the requested change.
3. State a compact implementation plan and identify the smallest testable increment.
4. Implement the increment; do not stop at a plan when coding is possible.
5. Run the relevant tests, typecheck, lint and build scripts. Start the app and verify the flow when possible.
6. Update docs if behaviour or architecture changed.
7. Report files changed, verified behaviour, commands/results, known limitations and next step.

Use the existing stack where practical. Preferred greenfield direction is Vite + React + TypeScript + Three.js client and Node.js + Express + Socket.IO server, but inspect first. Avoid wholesale rewrites.

## 4. Gameplay rules

- First objective: collect three power components, restore the breaker, activate the signal console and escape.
- Target round: 4–6 minutes; 1–4 players; solo fallback must work.
- Keep one compact connected facility and one monster for the first playable build.
- Keep interaction range, objective order, timers and result rules explicit and testable.
- Make objective items readable in the dark; do not hide required progress behind obscure pixel hunts.
- Do not add combat/weapons unless the design document is intentionally revised.

## 5. Monster AI rules

Use a finite-state machine with `PATROL`, `INVESTIGATE`, `CHASE`, `SEARCH` and `COOLDOWN` states. Use sound events with position, intensity/radius and decay. Use line-of-sight and fair distance checks. A decoy attracts the monster to a location through an ordinary investigate event; it does not teleport or stun it. Provide counterplay and clear warning cues. No wall vision, unavoidable instant kills or permanent exit camping.

“Adaptive” behaviour should be a bounded, understandable rule system, not a claim of machine learning. Make AI transitions testable without rendering the full 3D scene.

## 6. Comedy item rules

Prioritise two functional items in the first vertical slice:
- **Cursed Rubber Duck:** throwable decoy; squeaks at landing point; attracts the monster; limited use.
- **Emergency Noodles:** brief interruptible use; restores a small amount of stamina; slurp emits noise.

Then consider Squeaky Shoes, Emergency Disco Ball, Party Popper, Foam Finger of Direction and Suspicious Mustache as defined in `docs/FUN_ITEM_CATALOG.md`.

For each item, implement and test: pickup, inventory state, use request, server validation where multiplayer exists, effect, cost/risk, feedback, cooldown/charges and cleanup. Repeated input must not duplicate items or effects. No joke item may guarantee escape or create an infinite stun.

## 7. Multiplayer and trust boundary

In multiplayer, server-authoritatively resolve room membership, objectives, inventory, item uses, noise events, monster state and round outcomes. Client messages are requests, not facts. Validate payload shape, display names, interaction range, item ownership, cooldowns and event rates. Handle disconnects, duplicate messages and empty-room cleanup. Do not call simulated local bots “multiplayer.” A multiplayer claim requires a test with two independent browser clients.

## 8. Performance and maintainability

- Avoid per-frame React state updates; use refs/game state for render-loop values.
- Reuse geometry/materials and limit shadow/particle cost.
- Dispose Three.js and audio resources on scene teardown/restart.
- Remove socket/event listeners on component/session teardown.
- Keep systems modular: input, movement, interaction, inventory/items, objectives, monster AI, audio, world, networking and UI.
- Keep shared client/server message contracts in one place.
- Use original or suitably licensed assets and retain attribution details.

## 9. Definition of first playable slice

A new user can start solo, understand the objective, move and look around, use a flashlight, collect three components, activate the signal, encounter a functioning monster, use at least two funny items with real trade-offs, escape or fail, see a result and restart. The app runs through documented commands.

## 10. Final reporting format

Always finish implementation tasks with:
- **Implemented:** what actually works.
- **Changed:** important files/modules.
- **Verified:** exact commands and outcomes; distinguish not-run from passed.
- **Known issues:** remaining bugs or limitations.
- **Next step:** one concrete, highest-value task.
