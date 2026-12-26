# Game Design Document — NIGHTFALL: The Last Signal

## 1. High concept

**NIGHTFALL: The Last Signal** is a short-session, browser-based co-op survival-horror game. One to four players investigate a sealed underground research facility, restore a distress signal and escape while a creature hunts them. The distinctive hook is a controlled clash of tones: serious horror is interrupted by funny, useful, risky discoveries.

**Player promise:** “We were terrified, then one of us found a ridiculous object, made a terrible decision with it, and now the monster is coming.”

## 2. Design pillars

1. **Horror with readable rules:** the creature is frightening, but its detection and pursuit rules can be learned.
2. **Comedy through discovery:** rare objects, odd props and physical reactions create genuine funny moments.
3. **Risk/reward choices:** funny tools help in one way and create a cost in another.
4. **Team stories:** players can cooperate, rescue, distract and accidentally expose one another, without easy griefing.
5. **Fast replay:** rounds are short, objectives are clear and room layouts/item placements can vary.
6. **Showcase stability:** a small complete facility is better than a huge unfinished world.

## 3. Tone model

Use a rough 70% horror / 30% comedy target as a creative guide, not a strict timer or measurement.

- **Horror moments:** quiet corridors, failing lights, distant movement, scarce resources, uncertain monster position and pursuit.
- **Comedy moments:** unexpected item reveal, absurd sound, silly animation, environmental joke, or a teammate's risky use of an item.
- **Contrast rule:** comedy should be a temporary release valve. After a funny beat, preserve the possibility of danger.
- **Memes (revised 2026-12-25 at the owner's request):** meme posters, blackout lines and puzzle quips are welcome. Use original art and text, never copied images.
- **Never:** constant slapstick, invincible joke weapons, random unavoidable damage, or jokes that erase the atmosphere.

## 4. Audience and session

- Audience: event attendees and casual browser players.
- Platform: modern desktop browsers first.
- Players: 1–4. Solo must remain a first-class mode; multiplayer can be layered in.
- Session length: target 5–10 minutes, with a 12-minute limit (revised 2026-12-25: a 6-minute clock made it feel like a speed run). The clock only shows for the last five minutes.
- Input: keyboard and mouse.
- First-time comprehension: player should understand the immediate objective and interaction within 30 seconds.

## 5. Fiction and setting

A private research site called **Morrowgate Sublevel 7** sent a distress signal, then went silent. Players arrive as a recovery team. The outer doors seal behind them. Emergency systems still function intermittently. The facility is full of industrial equipment, abandoned break rooms, research bays, storage rooms and inexplicable employee clutter.

The hunter is the **Faceless Stalker**: about 2.7 m, long arms, no face, nearly silent on patrol and loud in a chase. The **Cursed Doll** appears only in scares and never does damage.

The creature's origin should remain mysterious in the first version. Do not over-explain it through lengthy lore dumps. Environmental storytelling should reward curious players.

## 6. Core round loop

1. **Lobby:** solo start or create/join a room by code.
2. **Briefing:** concise instruction: find three power components, restore the signal, escape.
3. **Explore:** search a compact connected map; find components and optional items.
4. **Pressure:** the monster patrols and reacts to sound, light and line of sight.
5. **Activate:** use the breaker, then the signal console.
6. **Escape:** unlock the exit and reach the extraction area.
7. **Debrief:** show outcome, time, objectives, rescues and discoveries; offer an immediate rematch.

## 7. Objectives and interaction

- **Locked boxes:** the power cells, the fuse and one weapon sit in five locked boxes in five different rooms. Each box is a different puzzle: circuit (lights-out), wiring (rotate pipes), code lock (digits on wall notes in three rooms), memory (repeat the tune) and captcha. The game never says which box holds what. Boxes beep when the player is near. Mistakes are loud. A chase closes the puzzle.
- Three power components are required. Place them in a clearly marked breaker or power panel.
- Activating the breaker changes lighting/audio and enables the signal console.
- **Side quest:** the lights are poor until the player wins the spare fuse from a box and fits it in the Electrical Room. This brightens every room, and lets the monster see as far as if the flashlight were always on. It never blocks the mission.
- **Map:** a findable map shows a minimap for that round only. It fills in room by room as the player walks: the current room is bright, visited rooms are faint, the rest is blank. It never marks items, boxes, objectives or the monster.
- **Random placement:** boxes, tools, map, code notes and posters move each round. One random tool is always in the starting room.
- The signal console has a short interaction sequence with feedback and can create a noise event.
- Activating the console opens/unlocks the exit after a brief, communicated delay.
- The exit is a clear volume/trigger area. A valid escape requires the player to enter it while the exit is active.
- Optional collectibles never block mission completion.
- Every interactable has a name, prompt, range and success/failure feedback.

## 8. Player movement and status

- First-person camera; WASD movement; mouse look; Shift sprint; E interact; F flashlight; Esc pause.
- **C toggles sneak:** slow, silent, and hidden behind low furniture. Sprinting cancels it.
- **Lockers:** E hides the player. It works unless the monster was watching them get in.
- **Being caught:** its face, about 3.4 seconds of darkness, then the player wakes in a random cage with the monster watching. It confiscates the item in hand. A timing lock opens the cage; misses are loud. The third time ends the round. It cannot hurt a caged player and leaves for 13 seconds, so catches cannot chain.
- Use a modest stamina system only if it improves decisions. Sprinting drains stamina; standing/walking restores it.
- Health/downed/revive mechanics are optional for first slice.
- **Weapons (revised 2026-12-25 at the owner's request):** a plunger, a bat and a staple gun stun the monster for a few seconds and have few uses. It cannot be killed. After a stun it only flinches for 7 seconds, so weapons buy an escape and never replace avoidance, hiding and distraction.
- Prevent motion sickness: adjustable sensitivity, restrained camera shake, optional reduced motion and no unnecessary camera roll.

## 9. Monster design

The monster is a threatening hunter, not a boss to defeat. It uses a finite-state machine:

- `PATROL`: move through patrol points and occasionally pause/listen.
- `INVESTIGATE`: follow a decaying noise event or last-known player location.
- `CHASE`: pursue a player when detection conditions are met.
- `SEARCH`: investigate nearby hiding spots/cover around the last known location.
- `COOLDOWN`: briefly slow down/reposition before resuming patrol.

Fairness requirements:
- Use line of sight and distance; walls block visual detection.
- Sound has radius, intensity and decay; louder actions are more discoverable.
- Telegraph danger before a close chase when possible.
- Give players counterplay: break line of sight, move quietly, hide, throw a decoy or change route.
- Do not let the monster teleport, see through solid walls, permanently camp an exit or instantly kill a player due to an unannounced random event.
- After 55 seconds without contact it may patrol towards the player's part of the building. This is a patrol point, never the player's position.
- A chase that lasts 20 seconds without a hit tires the monster out and it withdraws.
- The monster can never enter the airlock.
- Initial “learning” can be a small bounded preference system, such as checking a frequently used hiding location more often. It must be legible and counterable; no machine learning is needed.

## 10. Comedy discovery system

Comedy objects should be rare enough to feel like discoveries, but common enough that most event attendees will encounter at least one. Give each a distinctive silhouette, pickup sound, short animation, inventory icon and one-sentence description.

Each item must answer:
- What does it do?
- What is the cost or risk?
- How many uses or how long does it last?
- What clear feedback tells the player it worked?
- How can another player understand what happened?

The initial playable slice should have at least two fully functional items, ideally the Cursed Rubber Duck and Emergency Noodles. See `FUN_ITEM_CATALOG.md` for the full list.

## 11. Environmental comedy

Use a small number of optional background jokes:
- A break-room poster: “TEAMWORK MAKES THE SCREAM WORK.”
- An employee mug labelled “World's Okayest Containment Technician.”
- A vending machine that says “OUT OF ORDER — AGAIN.”
- A lab memo reminding staff not to feed “unregistered entities.”

Nine random posters from a set of twelve hang on random walls each round.

## 11b. Scares

A scare director (`client/src/game/scares.ts`) paces harmless frights: a face that appears when the player turns to look around, figures that stand or run, footsteps behind, whispers, slamming lockers and failing lights. They do no damage, stop while the monster is near or the player is caged, and never cover an open puzzle. Lockers are not a refuge from them: about half the time the Cursed Doll appears inside the locker 2 to 9 seconds after hiding, screaming and sobbing, with no warning. It still does no damage and does not reveal the player, and it is skipped if the Stalker saw them climb in. Settings can turn them off, and the briefing warns about them.

## 12. Map scope

Initial map: one compact, connected facility with 6–8 rooms:
- Entry/security vestibule.
- Main corridor junction.
- Storage room.
- Power room.
- Research lab.
- Break room.
- Signal control room.
- Exit/airlock.

Use a small number of alternate door states and component spawn points to make each round feel different. The map must remain navigable. Do not build an open world or procedural maze for the first version.

## 13. UI and feedback

- Title screen: Play Solo, Create Room, Join Room, Controls, Settings.
- Lobby: room code, player list, ready/start state and copy-code action.
- Briefing: objective and short controls reminder.
- HUD: objective count, timer, held item/use count, stamina if present, teammate status and contextual interaction prompt.
- Danger cues: directional/visual cue plus audio, not audio alone.
- Pickup feedback: item name, icon, short description and sound.
- Debrief: escaped/failed, round time, objectives, rescues, notable discoveries and replay.

## 14. Progression

For the event build, progression is cosmetic and session-local:
- Discovery log records funny items found this session.
- Results show personal best time and challenge score where available.
- Optional unlockable badges can be local/demo-only.
- No pay-to-win, loot boxes, premium currencies, energy timers or pressure-based daily streaks.

## 15. Audio and accessibility

- Separate master, music and effects volume.
- Visual indicator for essential monster sounds and interaction cues.
- Captions/subtitles for critical audio events where practical.
- Reduced camera shake/flashing setting.
- Sensible default brightness and contrast; do not make objective items invisible in darkness.
- Do not make a rare sound the only way to understand a required mechanic.

## 16. Non-goals for the first event build

- Huge open world or multiple facilities.
- PvP combat, lethal weapons or killing the monster.
- Voice chat or social account system.
- More than one monster archetype.
- Complex crafting, skill trees or long-term economy.
- Dedicated matchmaking infrastructure.
- Machine-learning-based monster AI.
- Mobile touch gameplay as a launch requirement.

## 17. Success criteria

The game succeeds as an event demo if a new player can understand the goal quickly, complete or fail a round, experience a fair monster encounter, discover a funny item, understand its trade-off, and immediately want to try another run. Stability, clarity and memorable player stories matter more than raw feature count.
