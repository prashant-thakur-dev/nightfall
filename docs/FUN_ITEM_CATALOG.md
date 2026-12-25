# Fun Item Catalogue — NIGHTFALL

## Design rule

Every comedy item needs a useful effect and a cost. It should create a story, not erase danger. Keep the item names, descriptions and animations funny, but make the mechanics readable and fair.

| Item | Effect | Trade-off / risk | Suggested first implementation |
|---|---|---|---|
| **Cursed Rubber Duck** | Throwable decoy. On landing, emits several loud squeaks and attracts the monster to that location. | The throw itself can reveal the thrower's direction; limited use. | Implement first. Use a server-validated noise event in multiplayer. |
| **Emergency Noodles** | After a short slurp animation, restores a small stamina amount. | Slurping emits a noise event; action can be interrupted by a chase. | Implement first. Clear progress/cancel feedback. |
| **Squeaky Shoes** | Temporary sprint speed increase. | Footstep noise radius/intensity increases while active. | Phase 2. Show remaining duration. |
| **Emergency Disco Ball** | Briefly lights a small area and reveals the monster silhouette if nearby. | Creates a strong noise/attention event and has a cooldown or single charge. | Phase 2. Avoid revealing exact monster position through walls. |
| **Last Resort Party Popper** | One-use confetti burst and noise distraction. | No damage; loud enough to attract danger. | Phase 2. Keep particle count low for browser performance. |
| **Foam Finger of Direction** | Wobbles/points toward the nearest required objective when activated. | Only works briefly and makes a faint annoying squeak; it must not point to the monster. | Phase 3. Use objective navigation data, not wallhack information. |
| **Suspicious Mustache** | Briefly reduces monster detection if player is stationary and outside direct line of sight. | Does nothing during a direct chase; limited duration. | Phase 3. Explain the condition clearly. |

### Weapons (implemented)

| Item | Effect | Trade-off / risk |
|---|---|---|
| **Regulation Plunger** | Sticks to the monster's face. It is stunned, then leaves to deal with it. | One use each; needs arm's reach. |
| **Employee Morale Bat** | Stuns and knocks back. | Four hits; needs arm's reach; loud. |
| **Staple Gun** | Short stun from up to 14 m. | Five staples, spent even on a miss; loud. |

After a stun the monster only flinches for 7 seconds, except to a plunger. Numbers live in `shared/src/config.ts`.

## Item tuning guidance

- Start with conservative numbers and tune through playtests; do not pretend the first values are balanced.
- An item should not guarantee escape or permit an infinite stun loop.
- The monster can investigate a decoy, but should return to patrol after a bounded time if no player is found.
- Use shared item IDs and server validation in multiplayer. The client requests item use; the server checks ownership, cooldown and valid position before broadcasting the effect.
- Item spawn points should be authored or selected from a bounded list. Never spawn required mission components inside inaccessible geometry.
- Avoid duplicate item spam. The first slice can place one comedy item in a fixed test location to make QA reliable, then randomize among safe points later.

## Environmental gag ideas

Use at most a few per room, and keep them optional:
- “TEAMWORK MAKES THE SCREAM WORK” safety poster.
- Mug: “World's Okayest Containment Technician.”
- Vending machine: “OUT OF ORDER — AGAIN.”
- Lab memo: “Please do not feed the unregistered entities.”
- A clipboard with an absurdly long incident form.

The humour should feel like strange workplace details discovered in a genuinely dangerous facility.
