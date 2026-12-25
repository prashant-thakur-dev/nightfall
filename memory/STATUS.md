# Status (snapshot, update in place)

**Updated:** 2026-12-25 · **Phase:** 0 and 1 done, most of 2 done. Phase 3 (multiplayer) not started.

## Playable now (solo)
- Full round: 3 power cells, breaker, signal console, 8 s airlock delay, escape. 6-minute lockdown. Restart works.
- WASD, mouse, sprint and stamina, C sneak, E interact, F flashlight, click/Q use or attack, 1-5/wheel switch, M map, Esc pause.
- One monster ("Kevin"): PATROL, INVESTIGATE, CHASE, SEARCH, COOLDOWN.
- Cursed Rubber Duck and Emergency Noodles, plus six inspectable jokes. Third vending machine kick gives noodles.
- Weapons: plunger, bat, staple gun. They stun, never kill.
- Side quest: find the fuse, fit it in the Electrical Room, lights come on. Findable map gives a minimap for that round.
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
First owner feedback (too dark, weak sound, no weapons, fixed items) was addressed on 2026-12-25. Get their second opinion, then tune `shared/src/config.ts`. Then start Phase 3 by running `RoundSim` on a Socket.IO server; it currently holds one player, so `player` must become a list first.

## Commands
See "Play and develop" in `README.md`.
