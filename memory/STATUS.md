# Status (snapshot, update in place)

**Updated:** 2026-12-25 · **Phase:** 0 and 1 done, most of 2 done. Phase 3 (multiplayer) not started.

## Playable now (solo)
- Full round: 3 power cells, breaker, signal console, 8 s airlock delay, escape. 6-minute lockdown. Restart works.
- WASD, mouse, sprint and stamina, C sneak, E interact, F flashlight, click/Q use item, 1/2/wheel switch, Esc pause.
- One monster ("Kevin"): PATROL, INVESTIGATE, CHASE, SEARCH, COOLDOWN.
- Cursed Rubber Duck and Emergency Noodles, plus six inspectable jokes. Third vending machine kick gives noodles.
- Title, briefing, controls, settings, pause, results, discovery log and best time (localStorage).
- All audio synthesised. Captions, direction arc and failing lights stand in for sound.
- `NIGHTFALL-demo.html` is the standalone demo. Rebuild it with `npm run demo` after client or shared changes.

- Online copy, private to the owner: https://claude.ai/artifact/SzDzgZBUDh1PU2AJpExB3B (slug `d271de9a-852e-4702-86ce-95826637c46e`). After `npm run demo`, republish `NIGHTFALL-demo.html` to it as `index.html`. Not yet confirmed by a person that mouse capture works there.

- **Live:** https://prashant-thakur-dev.github.io/nightfall/ · code: https://github.com/prashant-thakur-dev/nightfall (public). `.github/workflows/deploy.yml` tests, builds and publishes on each push to `main`. The live link was checked in Chrome on 2026-12-25.

## Not done
- Multiplayer: no server exists. The Co-op button is disabled on purpose.
- No human playtest yet, so difficulty is only tuned against the bot in `shared/src/bot.ts`.
- Tested only in Chrome on Windows.

## Next smallest task
Have 2-3 people play the demo, note deaths and confusion, tune `shared/src/config.ts`. Then start Phase 3 by running `RoundSim` on a Socket.IO server; it currently holds one player, so `player` must become a list first.

## Commands
See "Play and develop" in `README.md`.
