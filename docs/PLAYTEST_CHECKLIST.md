# Playtest and Acceptance Checklist

## First launch and onboarding
- [ ] App starts using documented commands.
- [ ] Main menu buttons work.
- [ ] Player can start solo without creating an account.
- [ ] Controls are visible and accurate.
- [ ] First objective is understandable within 30 seconds.

## Movement and interaction
- [ ] WASD movement and mouse look work.
- [ ] Player cannot walk through walls/closed doors.
- [ ] Flashlight toggles and has readable feedback.
- [ ] Interaction prompt appears only within valid range.
- [ ] E-key interaction gives success/failure feedback.
- [ ] Pause/settings do not break input capture when resumed.

## Mission flow
- [ ] Required components spawn in reachable locations.
- [ ] Component pickup increments progress once only.
- [ ] Breaker activates only after requirements are met.
- [ ] Signal console activates in the correct order.
- [ ] Exit becomes usable after signal activation.
- [ ] Timer expiry and monster defeat/loss conditions end the round correctly.
- [ ] Restart resets the map, items, timer, monster and player state.

## Monster fairness
- [ ] Monster patrols without getting stuck.
- [ ] Noise events cause investigation within expected range.
- [ ] Walls block line of sight.
- [ ] Monster chases only when detection rules are satisfied.
- [ ] Losing line of sight leads to search, not omniscient tracking.
- [ ] Hiding, breaking line of sight or decoys provide counterplay.
- [ ] Monster cannot permanently block the only exit.
- [ ] Visual cues exist for critical sound-based danger.

## Comedy items
- [ ] Cursed Rubber Duck can be picked up, equipped/thrown and consumed correctly.
- [ ] Duck emits a clear squeak/noise event at its landing point.
- [ ] Monster investigates the decoy rather than teleporting to it.
- [ ] Emergency Noodles restore the intended stamina amount after the action completes.
- [ ] Noodle action can be interrupted according to the design.
- [ ] Slurp noise can attract the monster.
- [ ] Item count/cooldown/charges cannot be duplicated by repeated input.
- [ ] Item discovery is understandable and amusing without obscuring the objective.

## Multiplayer (only claim complete after real two-client test)
- [ ] Two independent browser clients can join the same room.
- [ ] Full room and invalid room code are handled.
- [ ] Display names are sanitized and bounded.
- [ ] Remote player movement is visible and interpolated.
- [ ] Objective changes appear consistently for all players.
- [ ] Server rejects out-of-range interactions and invalid item use.
- [ ] Duplicate events do not duplicate pickups or rewards.
- [ ] Disconnects remove or mark players consistently.
- [ ] Empty rooms are cleaned up.
- [ ] Solo mode works if the server is stopped.

## UI, accessibility and stability
- [ ] Master/music/effects volume controls work.
- [ ] Critical sound cues have a visual equivalent.
- [ ] Reduced camera shake/flashing option works if implemented.
- [ ] Buttons are not dead or decorative placeholders.
- [ ] No console errors during a normal round.
- [ ] Repeated restarts do not leak event listeners or duplicate objects.
- [ ] Production build succeeds.
- [ ] Game remains usable at the intended event display resolution.

## Evidence to record for each test session

```text
Date/build:
Browser/device:
Players tested:
Round result:
Time to understand objective:
Funny moment discovered:
Confusing/frustrating moment:
Monster fairness feedback:
Performance issues:
Bugs with reproduction steps:
```
