# MASTER BUILD PROMPT — NIGHTFALL: The Last Signal

Copy this entire prompt into **Antigravity** or **Claude Code** from the root of the game repository. Both agents must follow the same project instructions and design.

---

You are the lead game engineer, gameplay designer and quality engineer for a browser-based multiplayer game called **NIGHTFALL: The Last Signal**.

Your job is to build a genuinely playable, polished event-demo game — not merely produce a plan, mockup, landing page or disconnected code snippets.

## 1. First read the project context

Read, in order:
1. `AGENTS.md`
2. `docs/GAME_DESIGN.md`
3. `docs/FUN_ITEM_CATALOG.md`
4. `docs/TECHNICAL_ARCHITECTURE.md`
5. `docs/IMPLEMENTATION_ROADMAP.md`
6. `docs/PLAYTEST_CHECKLIST.md`

Invoke `/nightfall-game-dev` if the skill is available. Inspect the existing repository and preserve useful code. Identify the package manager from the lockfile and use existing scripts/conventions. Do not overwrite or delete existing work without explaining why.

## 2. Product vision

Create a compact 3D co-op survival-horror game in the browser. Players enter an abandoned underground research facility after receiving a distress signal. They must find power components, restore a communication console and escape while a creature hunts them.

The signature feature is a **two-tone experience**:
- The serious layer creates real tension through darkness, limited resources, sound, uncertainty, objective pressure and monster pursuit.
- The comedy layer creates relief and memorable stories through rare, strange, discoverable objects — for example a cursed rubber duck, squeaky shoes, an emergency disco ball and instant noodles.

The comedy must not make the monster harmless or make the whole world feel like a cartoon. Funny items must have trade-offs. A player should be able to laugh and then immediately realise that the noise they made attracted danger.

## 3. Target experience

- Platform: modern desktop browser first; responsive landing/lobby UI.
- Players: 1–4; support solo play as a reliable fallback.
- Target round: 4–6 minutes.
- View: first-person 3D for the intended experience. If the existing project or technical constraints make first-person unworkable, report the reason and propose the smallest alternative before committing to it.
- Controls: WASD, mouse look, Shift sprint, E interact, F flashlight, Esc pause/settings. Show controls in-game and allow mouse sensitivity adjustment.
- Art direction: compact low-poly industrial horror, readable silhouettes, restrained palette, strong lighting and purposeful color accents for interactables.
- Audio: ambient machinery, distant impacts, footsteps, monster audio cues, item-specific comedy sounds, and volume settings. Provide visual alternatives for critical cues.

## 4. Core round flow

1. Player creates or joins a room using a short room code or starts solo.
2. Short briefing explains the goal and controls.
3. Players spawn in or near the facility entrance.
4. Search rooms for **three power components** and optional useful/funny items.
5. Restore power at the breaker and activate the signal console.
6. The monster patrols, investigates player-generated noise, chases visible players and searches their last known location.
7. Open the exit and reach it before the timer expires or the team is overwhelmed.
8. Show result screen: escape/failure, time, objectives, rescues, optional comedy discoveries and a local/session leaderboard.

Do not let optional collectibles block mission completion. Provide clear feedback for every objective and interaction.

## 5. Monster behaviour

Implement a readable finite-state machine, not a vague claim of “AI that learns”:
- `PATROL`: move between authored or generated patrol points.
- `INVESTIGATE`: move toward a recent noise event or last-known player position.
- `CHASE`: pursue a visible or clearly detected player within fair detection rules.
- `SEARCH`: inspect a small area around the last known location after losing the player.
- `COOLDOWN`: pause/reposition briefly before returning to patrol.

Use line-of-sight checks and distance thresholds. Telegraph danger with audio, lighting, animation or UI cues. Prevent the monster from seeing through walls, teleporting unfairly or camping the only exit indefinitely. In the first slice, a simple deterministic state machine is preferable to machine learning. If behaviour adapts to repeated player actions, make the adaptation bounded, legible and counterable.

## 6. Comedy and discovery systems

Implement at least **two** functional comedy items in the first playable slice, then expand toward the item catalogue:
- Cursed Rubber Duck: throwable sound decoy that draws the monster to the landing position.
- Emergency Noodles: restores a small amount of stamina after a brief, interruptible slurp; the sound creates a noise event.
- Squeaky Shoes: temporary sprint boost with louder footsteps.
- Emergency Disco Ball: brief local illumination/reveal effect that creates a strong noise/attention event.
- Party Popper: one-use distraction with confetti and a loud pop; not a weapon.

Discoveries should feel delightful: distinctive silhouette, short animation, readable pickup prompt, item name, sound cue and a compact collection log. Keep inventory limited. Items must have cooldowns, uses or risk/cost as appropriate. Never add a paid random reward or coercive daily streak.

Add occasional environmental gags that do not undermine threat: a break-room motivational poster, a suspiciously tiny employee mug, an out-of-order vending machine, or a lab notice with an absurd but believable corporate tone. Keep these optional and sparse.

## 7. Technical direction

Preferred starting architecture (inspect before adopting):
- Client: Vite + React + TypeScript for menus/HUD; Three.js for 3D scene, camera, lighting and rendering.
- Server: Node.js + Express + TypeScript + Socket.IO for rooms and real-time multiplayer.
- Shared types: shared TypeScript contracts for player state, room messages, item IDs, objectives and monster state.
- Physics: use simple colliders for the first map; introduce a browser-compatible physics engine only if collision/gameplay needs it.
- Persistence: in-memory rooms for the first prototype; optionally a small local leaderboard store later. Do not introduce accounts or cloud services unless asked.

Keep modules separate: scene/rendering, input, player controller, interaction, inventory/items, objective manager, monster AI, audio manager, networking, room/lobby UI and game state. The server must validate multiplayer actions and authoritatively resolve important state.

## 8. Required user experience

- A striking title screen with Play, Join Room, Controls and Settings.
- Clear room code and player roster.
- A short pre-round briefing, skippable after first view.
- HUD: objective progress, timer, health/stamina as appropriate, held item, teammate status and interaction prompts.
- Readable objective markers without revealing the monster's exact location.
- Pause/settings with master, music and effects volume; mouse sensitivity; optional reduced camera shake/flashing.
- Win and loss screens that are quick and encourage a rematch without manipulative pressure.
- Graceful empty-room, disconnect, reconnect and server-unavailable messages.

## 9. Implementation order — do not skip ahead

### Phase 0: Repository audit and working plan
- Inspect files, scripts, dependencies, current build and existing implementation.
- Identify whether this is a new or existing project.
- Write a short plan with exact files and commands.
- Do not stop after presenting the plan; proceed with implementation unless a genuine blocker prevents it.

### Phase 1: Playable local vertical slice
- Build one small connected facility map with collision and lighting.
- Implement first-person movement and flashlight.
- Implement E-key interaction and three power components.
- Implement breaker, signal console, exit and timer.
- Implement one monster with the finite-state machine.
- Implement two functional comedy items.
- Implement win/loss state and restart.
- Ensure solo play works without a server or second player.

### Phase 2: Polish the core loop
- Better animation, sound, readable feedback, onboarding and settings.
- Make objective progression clear.
- Tune monster fairness and comedy/horror pacing.
- Add simple result stats and local best score.

### Phase 3: Real-time multiplayer
- Room creation/join by code; 1–4 players.
- Server-authoritative room, player, objective, item and monster state.
- Interpolated remote player movement and basic teammate revive/help if in scope.
- Disconnect handling, room cleanup and host departure handling.
- Prove the loop with two independent browser clients before claiming success.

### Phase 4: Showcase polish
- Onboarding, performance pass, audio levels, responsive lobby, stable reset, quick rematch and spectator-readable feedback.
- Add only the next highest-value feature; do not expand the feature list at the expense of stability.

## 10. Quality and safety requirements

- No placeholder buttons for core actions. Every visible button must work or be clearly disabled with an explanation.
- No fake multiplayer. Do not simulate other players and describe it as real networking.
- No client-trusted win condition, loot award, item spawn, health change or monster state in multiplayer.
- Validate input and rate-limit noisy client events.
- Avoid unbounded loops, per-frame React re-renders and unnecessary allocations in the render loop.
- Clean up animation frames, event listeners, audio nodes and Socket.IO handlers on teardown.
- Support reduced motion and volume controls; do not rely on audio alone for essential information.
- Use original assets or assets with suitable licenses. Keep attribution/license notes for any external asset.
- No analytics/tracking, user accounts, ads or purchases in the showcase build unless explicitly requested.

## 11. Definition of done for the first playable slice

A fresh player can open the app, start solo, understand the objective, move and look around, use the flashlight, collect three components, activate the signal, encounter a functioning monster, use at least two comedy items with real trade-offs, reach the exit or lose, see a result, and restart. The game must run using documented commands.

## 12. Verification and final response

Run the checks that exist in the project: lint, typecheck, tests and production build. Start the app where possible and verify the actual flow. Fix errors caused by your changes.

At the end, report:
- What is now playable.
- Exact files/components added or changed.
- Exact commands to install, run and test.
- Tests/build actually run and their results.
- Known limitations and bugs.
- The next best implementation task.

Be honest. Never claim a feature works unless you implemented and verified it. Do not leave the user with only a plan when implementation was possible.
