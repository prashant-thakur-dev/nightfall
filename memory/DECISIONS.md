# Decisions and pitfalls

## Working on the owner's machine
- 8 threads, Intel UHD plus GTX 1650. Heavy parallel testing drove the CPU to 100% and made the mouse lag. Run **one** test browser at a time, keep Vitest at 1 worker, use low process priority (the scripts do this), and stop dev and preview servers when finished.
- Chrome picks the Intel GPU by default. `--force_high_performance_gpu` selects the NVIDIA one; tests and `PLAY-DEMO.bat` pass it.
- Git was set up on 2026-12-25, branch `main`. The repository is public: commits must use the no-reply identity already set in this repo's local git config, never a personal email. The owner prefers playing online to running anything locally.
- Commit messages carry no AI co-author lines (owner preference, 2026-12-25).

## Design choices
- Rules live only in `shared/src` with a fixed 1/60 s step and a seeded RNG. The client never decides outcomes.
- The monster knows only what it saw or heard. `goal` is set by a sighting or a noise, never by reading the player's position.
- After a hit it withdraws 9 s; after a 20 s chase it withdraws 6 s. Without these, three hits landed in about 25 s.
- Break room has one table row. Two rows left a 0.9 m gap that fits the player (0.35 radius) but not the monster (0.45): a safe spot. Check new furniture for this.
- `findPath` pushes targets out of walls and furniture by the walker's radius. Without it the monster stalls short of a player hugging furniture.
- The first duck (vestibule) and first noodles (break room) are fixed spawns so everyone finds them; the rest are random.
- Point light count is constant. Changing it recompiles every shader and stutters; change intensity instead.
- New pickup spots go in `SPOTS` in `shared/src/map.ts`; `tests/spots.test.ts` proves each can be reached and picked up.
- Weapons overlay the monster's state (`stunned`) instead of adding a state, so the five-state machine is unchanged.
- Oxlint is used instead of ESLint.

## Testing notes
- `window.__nightfall` (dev builds only) exposes the game and an autopilot.
- If the bot times out in simulated rounds, look for unreachable goals before touching thresholds. That is how the safe spot was found.
