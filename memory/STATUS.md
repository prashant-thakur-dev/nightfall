# Status (snapshot, update in place)

**Updated:** 2026-12-25 · **Phase:** 0 and 1 done, most of 2 done. Phase 3 (multiplayer) not started.

## Playable now (solo)
- Full round: 5 locked puzzle boxes hold 3 power cells, the fuse and a weapon; then breaker, signal console, 8 s airlock delay, escape. 12-minute limit. Restart works.
- Puzzles (`shared/src/puzzles.ts`): circuit, pipes, keypad with wall notes, memory, captcha, and the cage lock.
- Being caught: face, blackout, random cage, held item confiscated. Third time ends the round.
- Scares (`client/src/game/scares.ts`) all use the Cursed Doll (`createDoll` in `world/horror.ts`): she stands, runs past, or screams in your face. She can also appear inside a locker while you hide, with no warning (2026-12-26). Meme posters and lines. Jump scares can be turned off in Settings.
- WASD, mouse, sprint and stamina, C sneak, E interact, F flashlight, click/Q use or attack, 1-5/wheel switch, M map, Esc pause.
- One monster, the Faceless Stalker (`world/stalker.ts`, staff badge still says "Kevin"): PATROL, INVESTIGATE, CHASE, SEARCH, COOLDOWN.
- Cursed Rubber Duck and Emergency Noodles, plus six inspectable jokes. Third vending machine kick gives noodles.
- Weapons: plunger, bat, staple gun. They stun, never kill.
- Side quest: win the fuse from a box, fit it in the Electrical Room, lights come on. Findable map fills in only the rooms you have walked through.
- All pickups are placed at random each round; one random tool is always in the starting room.
- Title, briefing, controls, settings, pause, results, discovery log and best time (localStorage).
- All audio synthesised with reverb and wall muffling. `npm run e2e -- sound` measures every cue. Captions, direction arc and failing lights stand in for sound.
- `NIGHTFALL-demo.html` is the standalone demo. Rebuild it with `npm run demo` after client or shared changes.

- The older private claude.ai copy is out of date; the GitHub Pages link replaces it.

- **Live:** https://prashant-thakur-dev.github.io/nightfall/ · code: https://github.com/prashant-thakur-dev/nightfall (public). `.github/workflows/deploy.yml` tests, builds and publishes on each push to `main`. The live link was checked in Chrome on 2026-12-25.

## Not done
- Multiplayer: no server exists. The Co-op button is disabled on purpose.
- No human playtest yet, so difficulty is only tuned against the bot in `shared/src/bot.ts`.
- Tested only in Chrome on Windows.

## Next smallest task
Second owner feedback (speed run, harmless monster, too bright, no puzzles, map tells too much, not scary, no memes) was addressed on 2026-12-25. Get their third opinion, then tune `shared/src/config.ts` and the timings in `scares.ts`. Then start Phase 3 by running `RoundSim` on a Socket.IO server; it currently holds one player, so `player` must become a list first.

## Commands
See "Play and develop" in `README.md`.
