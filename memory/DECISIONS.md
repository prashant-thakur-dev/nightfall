# Decisions and pitfalls

## Working on the owner's machine
- 8 threads, Intel UHD plus GTX 1650. Heavy parallel testing drove the CPU to 100% and made the mouse lag. Run **one** test browser at a time (owner repeated this on 2026-12-26), keep Vitest at 2 workers, use low process priority (the scripts do this), and stop dev and preview servers when finished.
- Chrome picks the Intel GPU by default. `--force_high_performance_gpu` selects the NVIDIA one; tests and `PLAY-DEMO.bat` pass it.
- Git was set up on 2026-12-25, branch `main`. The repository is public: commits must use the no-reply identity already set in this repo's local git config, never a personal email. The owner prefers playing online to running anything locally.
- Commit messages carry no AI co-author lines (owner preference, 2026-12-25).

## Design choices
- Rules live only in `shared/src` with a fixed 1/60 s step and a seeded RNG. The client never decides outcomes.
- The monster knows only what it saw or heard. `goal` is set by a sighting or a noise, never by reading the player's position.
- After a catch it withdraws 13 s from the moment the player wakes; after a 20 s chase it withdraws 6 s. Without these, hits chained.
- Light level: the owner found the first version too dark and the second too bright. `HEMI` in `Game.ts` sits just above the first version. Do not brighten it much.
- A cage is a solid prop while empty; a caged player is simply held at its centre. Cages are low in collision so sight passes through the bars.
- Puzzles take keyboard only, so the mouse can still look around while solving.
- Scares are client-only theatre with no effect on the rules. The big one waits for the player to turn the view.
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

## Sound
- The owner asked for a singing girl and loud screams and linked YouTube videos. Those carry no clear reuse licence and this repo is public, so CC0 recordings from freesound.org are used instead (`CREDITS.md`). Check the licence on each sound's own page before adding more.
- Locker scare (owner request, 2026-12-26): deliberately has no warning, unlike the big one. 50% per hide, certain after two quiet hides, at least 25 s apart. It works with the Stalker nearby but never reveals or hurts the player.
- The girl starts singing about 5 s before the big jump scare can fire, then is cut off by the scream.

## Characters (owner's concept sheet, 2026-12-25)
- The owner chose the Cursed Doll for jump scares and the Faceless Stalker as the main villain. Shadow Demon and The Experiment are on the sheet but were not requested.
- The doll is the sheet's own artwork on flat planes, cut out by `scripts/doll-art.mjs <sheet.png>`. The open-jaw face is a warp made by that script. She is client-only and harmless.
- The Stalker is modelled in code so it can walk, run, reach and crouch. Shadows are painted in with vertex colours, which costs no extra lights.
- "Silent movement": its patrol steps are almost inaudible and do not shake the screen. They are still captioned within 14 m, for players without sound. Failing lights, the direction arc, dread and heartbeat are the warning. Chase stays loud so it is fair.
- Standing height is about 2.7 m but door lintels are at 2.45 m, so it leans when moving.
