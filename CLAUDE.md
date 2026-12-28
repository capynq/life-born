# CLAUDE.md

Life-Born is a relaxing pixel-art universe sandbox: click the Singularity, then watch dust become galaxies, stars, planets and life. TypeScript on Vite and bun, no UI framework: a DOM HUD over a canvas framebuffer, and a deterministic N-body sim in a Web Worker.

**Starting a session? Read `docs/handoff.md` first**: where the project stands, what the owner decided, how work is landed and what is open. Then `docs/bug-report.md`: the owner's open findings, checked before other work. The current milestone is `docs/milestone-2-version-1.md` (version 1.0).

## Commands

- `bun install`
- `bun run find -- "<plain question>"`: search with this first; half of plain-word questions find the file in the first five, else use grep. `--who <file>` (path or export) lists importers and imports, `--map [folder]` the folders.
- `bun run dev`: the owner's Vite on port 5173. Agents do not run it (see Ports).
- `bun run check`: types, comments, file size, unused code, import direction and loops, task board; about 2 s. A new hand-run script needs an entry in `scripts/checks/unused.list.ts`.
- `bun run verify`: check, all tests, timing tests alone, long goldens, build; 6 to 13 minutes. `-- --head` does it for the last commit in a clean copy, in the background. `--changed` runs only the tests a change can move. A timing test that passes on its one rerun is reported as `FLAKY`; a new wall-clock test goes in `scripts/verify/timing.ts`.
- `bun run land -- [--quick] [--dry] -F <message file> <files...>`: verifies HEAD plus exactly those files in a clean copy, then commits them. `--quick` runs check, the tests the change can move and the build, and owes a full run. Files only, no folders. It never pushes.
- `bun run guard -- bun test tests/galaxy-outline.test.ts`: one file; `-t "name"` filters.
- `bun run typecheck`, `bun run guard -- bun run build`
- `bun run board`: regenerates `tasks/BOARD.md`; `bun run board check` verifies it.

## Ports and processes

- **Ports 5173 and 5174 are the owner's.** Never start or stop anything there. 5173 serves the working tree, so uncommitted edits are live for them.
- Your own Vite uses a port in 52xx: `VPORT=5250 VCACHE=<dir outside the repo> node_modules/.bin/vite --config scripts/vite.fonts.mjs`.
- Probes and tests go through the guard: `bun run guard -- [--gb 4] [--time 600] [--wait <s>] <command>`. It books memory from one budget for the machine (20 GB, 3 runs), kills a run over what it booked, its time or 40 processes (verify: 200), and runs it at nice 19; a hook refuses a heavy command without it. `verify` and `land` book their own, 10 GB (`--quick`, `--changed`: 8), so one full run at a time.
- A probe is one copy, and its script sets an end to its own loops.
- Kill only processes you started. Heavy commands run at `nice -n 19` while the owner is at the computer, 10 when they are out.
- A command refused after a hook rewrote it is reissued once, exactly. Refused again: stop and report; never work around a refusal.

## Verify and land

- Tests must not hold up work (owner): land with `--quick`, then the main session pays the full run with `verify -- --head` in the background, at most a few commits behind. A sim change lands with the full run. While building: `bun run check` and the test files you affected.
- Two isolated reviewer agents look at the diff before each commit.
- Commit with `bun run land`, by explicit paths, never `git add -A` or `git add .`. Never commit a red tree (the owner plays it live). Author is `capynq` from the repo config, never a personal email. Push only when asked.
- Edit the repo in place: no worktrees, no patches handed back. One writer per file. Subagents do not commit unless told to.
- Big decisions go to an independent review agent. Ask the owner only about fundamental look and gameplay.

## Conventions

- **A file in `src/` or `scripts/` holds at most 500 lines** (tests exempt). Split before you grow; splitting sim files is a pure move, bit-identical with `LONG_GOLDEN=1`.
- **One concern per module.** A controller owns its state and exposes a small API; never share mutable `let`s across a closure. `src/main.ts` only creates and wires controllers.
- **No `//` line comments.** Write self-explanatory code; a crucial note is a compact `/* ... */`. Tool directives are exempt.
- Words and constants live in TypeScript files (`*.constants.ts`, `src/ui/guideText.ts`), never inline where used. There are no locale files.
- A new page setting goes in `src/ui/settings.ts`: optional field, default, panel control. It is stored only when it differs from the default (tests exact-match).
- **No behaviour switches** (owner). New behaviour is the default, with no URL param or old code path kept; if it is bad, revert the commit. Dev and test params stay.
- `src` folders do not import upward (rules in `scripts/checks/imports.ts`); type-only imports are `import type`.
- Decorative visuals stay dim, distinct from real bodies.
- New sim work keeps each time window within about 10% of today's speed (skill `speed-gate`).

## Determinism and saves

- The sim is deterministic: all sim randomness goes through `src/sim/rng.ts`; never `Math.random` or wall-clock time in sim code.
- Goldens pin the sim under bun. Chrome rounds some `Math` functions differently, so headless and page runs drift apart after early steps.
- The live game may depend on where the player looks, but every such path needs a deterministic test mode.
- Re-pins are deliberate: group result-changing work and list every pin it moves.
- **No save compatibility is owed before publishing.** Bump `RULES_VERSION` when saved state changes. Write no migrations: a save of another version is not loaded, and is left as it is.

## Folder map

- `src/main.ts`: wiring only. `src/config.ts`: sim constants and limits.
- `src/app`: page controllers and the frame loop (order contract: `docs/frame-order.md`).
- `src/ui`: DOM HUD, cards, settings, guides. `src/render`: everything painted on the canvas.
- `src/worker`: the sim host, frames and gravity helper threads.
- `src/engine`, `src/sim`, `src/features`: region step, bodies and gravity, behaviour.
- `src/systems`: planetary systems (built page-side from sim records) and the pure civilisation and world models. `src/surface`: planet surfaces.
- `src/galaxies`: galaxies derived on the page. `src/names`: deterministic names. `src/save`: save format and boot.
- `src/dev`: dev hooks. `src/bench`: lab pages, not part of the game.
- `scripts/`: headless runs, probes, speed and screenshot tools. `tests/`: the bun tests and their helpers.
- `docs/`: decisions (`decisions.md`, newest first), dated design reports (`design/`). `tasks/`: the board (`tasks/README.md`).

## Where to read more

- Area notes load when you open a file there with the Read or Edit tool; reading through the shell may not load them. They are `CLAUDE.md` in `src/app`, `src/ui`, `src/render`, `src/galaxies`, `src/bench` and `scripts`, and `.claude/rules/` (`sim.md`, `peoples.md`, `tests.md`).
- Project agents (`.claude/agents/`): `builder`, `ui-builder`, `reviewer`, `scout`. Skills (`.claude/skills/`): `land`, `speed-gate`.
- A finished feature adds its note to the area file, never here. `tests/claude-docs.test.ts` holds this file to 8 KB, the area files to 10 KB, and checks that what they name exists.
