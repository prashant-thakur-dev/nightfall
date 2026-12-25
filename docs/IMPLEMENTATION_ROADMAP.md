# Implementation Roadmap

## Guiding rule

Build one complete vertical slice before adding breadth. After each phase, keep the application runnable. The event build should never depend on every future phase being finished.

## Phase 0 — Audit and setup

**Tasks**
- Inspect repository, existing code, lockfile, scripts, runtime and browser setup.
- Run existing tests/build and record baseline failures.
- Confirm architecture and create or update docs.
- Establish lint/typecheck/test/build commands where reasonable.

**Exit criteria**
- Clear repository map and implementation plan.
- App can start or known startup blocker is documented.

## Phase 1 — Solo playable vertical slice

**Tasks**
- First-person movement, camera and collision in one compact connected map.
- Flashlight and interaction prompts.
- Three required power components.
- Breaker, signal console, exit and round timer.
- One monster finite-state machine with patrol, investigate, chase, search and cooldown.
- Two working comedy items: Cursed Rubber Duck and Emergency Noodles.
- Win, loss, restart and solo fallback.

**Exit criteria**
- New player can start solo and finish or fail a full round.
- All core interactions work; no placeholder buttons.
- The monster can be avoided with understandable counterplay.
- Both comedy items work and create their intended trade-offs.

## Phase 2 — Usability and atmosphere

**Tasks**
- Main menu, controls, settings and onboarding.
- Improve lighting, ambience, monster cues, pickup animations and objective feedback.
- Add a small amount of environmental comedy.
- Add local result stats/discovery log.
- Tune map readability and difficulty.

**Exit criteria**
- A new player can understand the game without developer explanation.
- Critical audio cues have visual alternatives.
- One complete round can be demonstrated repeatedly without restart bugs.

## Phase 3 — Multiplayer foundation

**Tasks**
- Room create/join with short room codes.
- Player roster and 1–4 player room limit.
- Server-authoritative objectives, item pickup/use, monster and round state.
- Remote player interpolation.
- Disconnect/reconnect/room cleanup.
- Solo still works when multiplayer server is unavailable.

**Exit criteria**
- Two independent browser clients can join the same room.
- Both see consistent player and objective state.
- A comedy item used by one player creates a validated effect visible to the other.
- Invalid/duplicate/out-of-range requests are rejected by the server.

## Phase 4 — Event polish

**Tasks**
- Stable loading and error screens.
- Quick rematch and simple spectator-readable result screen.
- Performance pass on event hardware.
- Test full-screen presentation and room-code readability.
- Prepare short demo script and backup solo mode.

**Exit criteria**
- Several consecutive rounds complete without unrecoverable errors.
- The game can be shown with one player or a full room.
- The team knows the exact startup and recovery steps.

## Phase 5 — Optional post-event expansion

Only after the event build is stable:
- Additional facility layouts or map variants.
- More comedy items from the catalogue.
- Additional monster behaviours.
- Persistent leaderboard.
- Touch controls or mobile layout.
- More progression cosmetics.

## Daily agent handoff template

Use this before switching between Antigravity and Claude Code:

```text
Current phase:
Implemented and working:
Files changed:
Commands/tests run and results:
Known bugs/blockers:
Next smallest task:
Do not redo:
```
