# NIGHTFALL: The Last Signal — Cross-Agent Build Pack

A practical project starter pack for building a browser-based co-op horror game with comedy-driven discoveries. It is designed to work with **Google Antigravity** and **Claude Code** in the same repository.

## Play and develop

- **Play online:** https://prashant-thakur-dev.github.io/nightfall/ (desktop browser, keyboard and mouse).
- **Play offline:** double-click `PLAY-DEMO.bat` (Chrome on the fast GPU), or open `NIGHTFALL-demo.html` in any desktop Chromium browser. No server or install is needed.
- **Develop:** `npm install`, then `npm run dev` and open http://localhost:5173.
- **Check:** `npm run check` (types, lint, unit tests and 60 simulated rounds, two workers at low priority). With the dev server running, `npm run e2e -- controls` runs one browser scenario; `npm run fps` measures frame rate.
- **Rebuild the demo:** `npm run demo`.

Current state and next steps: `memory/STATUS.md`. All art and sound is generated in code, so there are no third-party assets to credit.

## What is included

- `MASTER_BUILD_PROMPT.md` — the full prompt to give either coding agent to begin implementation.
- `AGENTS.md` — shared, always-on project instructions and source-of-truth pointers.
- `CLAUDE.md` — Claude Code entry point that tells Claude to follow `AGENTS.md`.
- `docs/GAME_DESIGN.md` — the game design document (GDD).
- `docs/FUN_ITEM_CATALOG.md` — the comedy collectible and gadget catalogue.
- `docs/TECHNICAL_ARCHITECTURE.md` — proposed browser, server, networking and AI architecture.
- `docs/IMPLEMENTATION_ROADMAP.md` — phased implementation plan with a playable vertical slice first.
- `docs/PLAYTEST_CHECKLIST.md` — functional, multiplayer, usability and performance checks.
- `.agents/skills/nightfall-game-dev/SKILL.md` — Antigravity project skill.
- `.claude/skills/nightfall-game-dev/SKILL.md` — Claude Code project skill (same content).

## Install into an existing project

1. Extract this package.
2. Copy the contents of this folder into the root of your game repository. Merge folders carefully; do not overwrite existing project files without reviewing them.
3. Keep both `.agents/skills/` and `.claude/skills/` if you use both agents.
4. Keep `AGENTS.md`, `CLAUDE.md`, `docs/`, and `MASTER_BUILD_PROMPT.md` at the project root.
5. Open the project root in Antigravity or start Claude Code from that directory.

## Use with Antigravity

- Open the project workspace.
- Confirm that `.agents/skills/nightfall-game-dev/SKILL.md` is visible in the agent's skills/customizations list.
- Start with the contents of `MASTER_BUILD_PROMPT.md` or ask: `Read AGENTS.md and the NIGHTFALL game docs. Invoke /nightfall-game-dev and implement Phase 0 and the first playable vertical slice. Do not stop at a plan; make and test the changes.`
- Antigravity project skills are discovered from `.agents/skills/<skill-folder>/SKILL.md`. You can also invoke the skill with `/nightfall-game-dev`.

## Use with Claude Code

- Start Claude Code from the repository root.
- Claude Code should read `CLAUDE.md`; that file points it to `AGENTS.md` and the design documents.
- Project skills live at `.claude/skills/nightfall-game-dev/SKILL.md`.
- Invoke `/nightfall-game-dev`, then provide `MASTER_BUILD_PROMPT.md` as the task brief.
- Or ask: `Read CLAUDE.md, AGENTS.md, and the NIGHTFALL docs. Invoke /nightfall-game-dev and implement Phase 0 and the first playable vertical slice. Do not stop at a plan; make and test the changes.`

## Important workflow rule

Use **one coding agent at a time on the same working tree**. Do not let Antigravity and Claude Code edit the same files simultaneously. You can switch agents between tasks; both should follow the same docs and skill. Before switching, check `git status`, save changes, and summarize what is implemented, tested, and unfinished.

## Defaults (adjust later if needed)

- Browser-first, desktop keyboard/mouse controls for the initial showcase.
- 1–4 players, with solo/local fallback so the game remains demonstrable if networking is unavailable.
- 5–10 minute target round.
- A compact low-poly 3D research facility rather than a large open world.
- Horror is the main experience; comedy comes from rare discoveries and risky utility items.
- No account requirement, monetization, loot boxes, energy timers, or manipulative retention mechanics in the event build.
- Preferred starting stack: Vite + React + TypeScript + Three.js client; Node.js + Express + Socket.IO server. The agent must inspect the repository before choosing or changing tools.

## Before public deployment

Configure HTTPS/WSS, secure server-side validation, rate limits, safe display-name handling, production environment variables, and an appropriate privacy notice. Do not expose server secrets in browser code.
