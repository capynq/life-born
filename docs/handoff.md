# Handoff for future Claude sessions

Written 2026-11-28 at the owner's request, closing Milestone 1 (`docs/milestone-1-playable.md`); section 6 brought up to 2026-12-28. Read this first, then `CLAUDE.md` (commands, rules, folder map), then `tasks/BOARD.md`. Where this file and the code disagree, the code wins; fix this file.

**First, before any other work: `docs/bug-report.md`** (the owner's Story playtest, 2026-12-28). Verify each item in the game, fix or answer it, and strike it through there.

## 1. Where the project stands

Life-Born is a pixel-art universe sandbox: one click starts a universe, and dust becomes galaxies, stars, worlds, life and civilisations. The sim is deterministic and runs in a worker; the page draws it and derives galaxies.

What a player has today, all on `main`:

- **The cosmos:** an expanding periodic box, halos, galaxies (model A), stars and their deaths, black holes, planets, moons, rogues, impacts on a schedule.
- **Life and civilisations in the sim:** a life ladder per world; civilisations that rise, spread among stars or stay home, meet, fall and end; turning points that ask the player.
- **Countries, cities and wars on every home world, in the sim** (`src/features/worlds`, rules version 14), drawn on the globe in three views (Countries, Cities, Natural), on the card (history icons, look back at past eras) and on the left rail.
- **Powers:** comet, shield, warmer, cooler, paid for with sparks from seven firsts of life and civilisations.
- **The clock:** 28 stops from 3 months a second to 180 million years a second in four bands; it holds itself at a civilisation's pace while you look at one in its fast ages.
- **Double stars as two bodies** on their own orbits, each one selectable, and a Big Bang that is different at every start (LB-137, LB-139).
- **A HUD of pictures:** one low card on the bottom bar with picture keys, a rail of flags, watch mode, `[?]` guides with screenshots for every window, one pixel unit across the interface.

Milestone 1's scope, state and exit check are in `docs/milestone-1-playable.md`. It was reached on 2026-11-28; what waits on the owner is in section 6.

## 2. The owner, and what they have decided

The owner is the only user and plays the working tree live on port 5173. They answer in short messages, often from a phone. `docs/decisions.md` is the record of every owner decision, newest first; read the last three dated sections before proposing anything. The decisions that shape most work:

- **Civilisations are the most important feature.** Make them the most visible thing.
- **Show, not tell.** Less text, more graphics, icons with tooltips, and `[?]` guides that explain by picture. Judge by real screenshots you have looked at yourself, not by a builder's description.
- **Logic over story log.** No history rows, ticks or toasts for their own sake. Fix behaviour and show true data.
- **No behaviour switches.** New behaviour is the default, with no URL param or setting keeping the old one. If it is bad, revert the commit.
- **No backwards compatibility before publishing** (2026-11-27). Old saves and old seed results owe nothing. Bump `RULES_VERSION` and move on; do not build migrations, back-fills or empty states for old saves. Goldens stay as development pins and are re-pinned on purpose.
- **Decorative visuals stay dim; nothing fake.** For comets and built things the owner went further (2026-11-27): draw only what the sim really holds.
- **Good-enough tuning.** Lock a workable number and move on.
- **Desktop only.** The owner dropped the phone layout on 24 December (LB-43).
- **Speed matters:** new sim work keeps each time window within about 10% of today's speed, measured with `scripts/speedLock.ts` and a same-tree noise pair.

Ask the owner only for fundamental gameplay, look or mechanics calls. Numbers, rates and design details are yours to settle; a big decision goes to an independent review agent. Record what you picked so they can flip it.

## 3. How work is done here

The owner's global instructions make the main session an **orchestrator**: it reads, decides, briefs and integrates; subagents read and edit code. Use the project agents in `.claude/agents/`: `builder` (code), `ui-builder` (looks), `reviewer` (read-only review), `scout` (gathering). No git worktrees. The advisor is off.

**The loop for one change**

1. Orient. For a big decision, get an independent `reviewer` agent's view before you commit to an approach.
2. Brief one builder with: what to read, the owner's direction, exact deliverables, the checks to run and the report wanted. The standing rules are in the agent files; do not repeat them. A builder edits the repo in place and does not commit (owner, 2026-12-11).
3. Look at its screenshots yourself. Send it back if the picture is wrong.
4. Land it with the `land` skill: two isolated reviewers, `bun run check`, then `bun run land -- --quick`, which runs the affected tests in a clean copy and commits by explicit paths; the full run follows in the background (`verify -- --head`). A sim change lands with the full run and the `speed-gate` skill.
5. In the same commit, add a dated note on the task (what landed, what was measured, what is owed) and run `bun run board`.

**Rules that have cost time when broken**

- **Ports 5173 and 5174 belong to the owner.** Never start or stop anything there. Commits are live for them at once, so never commit a red tree.
- **One headless Chrome at a time** across all agents, through a lock directory; one sim builder at a time; heavy work at `nice -n 19` while the owner is at the computer, 10 when they are out.
- **A builder's own Vite must allow the real `node_modules`** (`server.fs.allow`), or the pixel font silently falls back and every screenshot is wrong. Use `scripts/vite.fonts.mjs`.
- **Forbid background waiters** (`sleep`, `tail -f`, a second waiter). One bounded foreground wait only. A health check counts the session's child shells, not only bun and Chrome.
- **A byte-identical behaviour trace proves little for new UI:** the trace universe has no home world with countries. Evidence for views is screenshots and tests.
- **Read numbers through `window.__lifeborn` or the DOM,** never from a screenshot of the pixel font.
- **Timing tests fail under load.** Rerun them alone before calling a failure.
- **Bun and Chrome diverge** in the last bits of `Math` functions, so a headless bun run and the page drift apart after early steps.
- **An unwatched world's row lags its civilisation** (the sim ticks unwatched worlds a few per step). A save taken from what the rows show reopens later than they showed.
- **A refused command is reissued once, exactly.** Never work around a permission denial, and never do for a subagent what it was denied.

**Measured facts worth keeping**

- Body peak about 4,600 to 5,260 by 120 game-minutes; cap 6,000.
- World sim cost: at most 1.6% slower in any 10-minute window (seed 2), with up to 18,104 world ticks a window.
- Countries paint on the largest close-up globe: about 0.4 ms a redraw, 1.9 ms worst.
- Play-check, seed 2, headless: 0 page errors to 74 game-minutes; 3,961 bodies and 8 civilisations at 60 game-minutes, 22 at 74; the sim holds 28 to 30 steps a second at the default clock; frame median 16.7 ms.
- A universe file at 120 game-minutes: about 1.4 MB gzipped (0.9 MB before the world sim).
- On seeds 1 to 3 a live home world's land-and-sea mask never drifts without the player; 31% of home worlds have exactly one country; about 22% of ended civilisations sit on a planet that later changed class.

## 4. Where things live

| What | Where |
|---|---|
| Commands and rules | `CLAUDE.md` |
| Architecture by area | `CLAUDE.md` in `src/app`, `src/ui`, `src/render`, `src/galaxies`, `src/bench`, `scripts`; `.claude/rules/` (sim, peoples, tests) |
| Agents and skills | `.claude/agents/`, `.claude/skills/` |
| Owner decisions | `docs/decisions.md` |
| Milestone scope and exit check | `docs/milestone-1-playable.md` |
| Designs (advisory, dated) | `docs/design/`; the current ones: `2026-11-27-world-sim.md`, `2026-11-26-powers.md`, `2026-11-25-civilisations.md`, `2026-11-25-years-per-second.md`, `2026-11-24-bombardment.md`, `2026-11-24-life.md`, `2026-11-27-comets-as-bodies.md` |
| Frame phase order (a contract) | `docs/frame-order.md` |
| Tasks and the board | `tasks/LB-<n>-*.md`, `tasks/README.md`, `tasks/BOARD.md` (generated) |
| Civilisation model, world model | `src/systems/civ`, `src/systems/world` (pure); `src/features/civs`, `src/features/worlds` (in the sim) |
| World views on the page | `src/app/worldWatch.ts` (the one owner of which world is watched), `worldViews.ts`, `people/story/worldStory.ts`, `worldChronicle.ts`, `src/render/world*.ts`, `src/ui/worldBar.ts`, `lookBackPanel.ts` |
| Clock | `src/ui/clockDock.ts`, `src/app/civHold.ts`, `PaceControl` |
| Guides | `src/ui/guides.ts`, `guideText.ts`, `scripts/guideShots.ts`, `scripts/guideScenes.ts`, pictures in `public/guide/` |
| Tools | `scripts/speedLock.ts` (speed), `scripts/trace.ts` (behaviour), `scripts/artProbe.ts` (whole pixels), `scripts/tune` (headless runs), `world-lab.html` (the world model alone) |
| Claude's memory for this project | `~/.claude/projects/-Users-capynq-github-life-born/memory/` |

Scratch folders from the sessions before this file (integration copies, builder stages, saves, screenshots) lived under `~/.claude/jobs/29385350/tmp/` and are not part of the repo; do not rely on them existing.

## 5. Pins at the time of writing

`RULES_VERSION` 21 and `SIM_FINGERPRINT` 056cb8eeaef466da (`src/save/format.ts`). The other pins live in the tests (`.claude/rules/tests.md`). Every guide picture was shot on 2026-12-23 from saves in a scratch folder that is not in the repo; a re-shoot needs a fresh save with many civilisations, and its pictures will show other worlds.

## 6. What is open

**The road to version 1.0** is [milestone-2-version-1.md](milestone-2-version-1.md) (owner, 2026-12-22): five stages; stage 1 (LB-133) is built and in review. Stations with lift-offs and docking are LB-143, rare worlds and objects LB-144 ([pictures](design/2026-12-24-rare-worlds/README.md)).

**State on 2026-12-28, read this first.** The owner paused the work at a good point, to wait for limits. Everything below "In the game" is on `main`, reviewed, not pushed. Story (LB-153 on) is the top priority; Explore is the game as it was.

*In the game since 27 December:* stations that live and are entered by a lock, a bad night with a hole in the wall, a ball (LB-171); one wish always in sight and a first flight nobody misses (LB-179); the old guard on a dead relay and in a dark yard (LB-180); a mask and a cloak (LB-181); a look in space that settles something (LB-182).

*Begun, not in the game* (patches in `out/parked/story/`, which git ignores; `out/parked/state-copy.md` says how each stands):

- `guard3.patch`: the old guard thrown out by the lock, the third bottle on the ship's step (LB-180). Its six review points are written and it is joined over d3fc5d4a; it wants a short second look by a reviewer, the `story-first` tests and a frame time.
- `hand1.patch` with `hand1-fixes.patch`: the sneeze and the egg in the nozzle; eight review points written, three tests fail (LB-183). `round.patch`: the throw round a small moon, not seen yet.
- `search2.patch`: he wakes at a star that lives long enough; begun, not reviewed (LB-182).

*Next, in this order:*

1. Land the three above, each after its reviews.
2. **More that is dealt by chance, in looks and in behaviour (LB-184): old guards first, with other bodies, heads and types (a flying drone, and more), then stations, then people.** The owner asked to have this thought through when work goes on: ideas and open questions stand in the task; start with a dream session and sheets of pictures.
3. The first hour, from what the fifth stranger met (LB-182, last part), then a sixth stranger plays.
4. What was decided on 28 December (`docs/decisions.md`): the one the old guard stays for, the great longing and the marks on the ship, the first great wonders.
5. Raiders and the ship's weapons (LB-175 step 6), the suit's other pieces (LB-181), villages that grow into cities (LB-174), first steps into space of a people (LB-165).

How features are judged: before building, two cheap agents who love space games dream of the feature from pictures alone; after building, a "stranger" who knows nothing plays it. What puzzles them is mended first.

**Older list, from before Story:**

In this order:

1. The owner looks at it while playing. Their findings outrank this list.
2. Frame times on the owner's machine. In headless Chrome on 2026-12-23 (`ruined.lifeborn`, 1440x900 at ratio 2, page work a frame, median / p95): whole box 4.8 / 5.8 ms, crowded galaxy map 9.9 / 11.1, zooming on it 10.0 / 12.0, a system with a swarm 5.1 / 6.1, a home world close up 7.3 / 8.7, a sun-like star filling the screen 9.7 / 10.9, the first flight to a far system p95 12.5. What costs most on the map now: the cloud blur (0.9 ms), star halos and the reach halo (0.65 each). The sim: cca1b3f over d6ff759 is 0.99 to 1.01 in every window to 90 game-min (seed 3 only, `speedLock` track and marks, noise pair alike).
3. Slow spots left: frames of 6 ms while galaxies form right after a save loads.
4. Small flaws: at 760 px tips and toasts cross the left rail, and at UI scale 1.5 the bar's icons cover the clock track; a galaxy card can change its picture when the galaxy's record moves to a neighbouring halo; a people's map hue can differ between two loads of a save.
5. Then stage 2 of the milestone, the owner's play-check of all tasks in review.

Before publishing, a lawyer should look at the sixteen names in `src/ui/nodText.ts`.

**Milestone 1 is reached** (e1fabe6, 2026-11-28). The play-check (LB-130) found no blocker and no page error; its findings were fixed in two rounds (176d5d3, then e1fabe6 after a browser smoke of the first round found look-back faces with no countries: the look-back globe used to spin, so a face often showed the empty side). An independent re-check confirmed the second round's wheel and look-back fixes; its guide-click, Esc-order and popover fixes rest on the builder's own browser check. Leftovers are LB-131. 

**Waiting on the owner**

- Their eye on everything in review while they play: camera (LB-122, LB-126), black hole disc (LB-123), gradual planet change (LB-125), the pixel unit (LB-127), the clock (LB-128), powers (LB-8), the world views (LB-124), the play-check fixes (LB-130). Frame time on the galaxy map with many civilisations is not confirmed on their machine.
- Answered on 2026-11-28 (`docs/decisions.md`): every pick of the fix rounds is kept; the comet clock slows once, only if the player's clock is not already slow, and is never touched again.

**LB-132 and LB-129 are built and in review:** a world's land follows a class change and a world lives on after its life or people end; comets can be watched to the ground.

**Known gaps, filed on their tasks**

- The world log records no spaceports, wonders or impacts, and snapshots keep no war pairs or land key, so the strip has no icons for those and a past map is drawn on today's land.
- Save size (compaction), tier 2 and 3 powers, galaxy panels, sound, phones.
- Half-pixel leftovers at device ratio 1.5 (LB-127).

### Questions waiting for the owner (LB-133, asked 2026-12-12)

- **Risks for in-system trips.** Over 1 Myr at five swarm-building homes every `sysTrips` row arrived: dark ages, civil wars and impacts never overlap a trip of days to years. Still to check before it is the owner's call: whether the home world's own wars (about 17 years in the space age) overlap hops; if so that is a real cause.

### Known flaws found on the way (LB-133)

- Rules 20 (the one worlds re-pin) and its page side are done: chains, look-backs and ruins go by the record id `rec`, war marks stand at `fought`, `attacker` comes first in the words. Two limits: the ruins of an earlier record under a resettled head are rebuilt from its last picture, which has no city ids, so a few crosses differ from the sim's own set (50 of 64 matched in the test world); and the city view does not enter those ruins. Both need the earlier record's city table in the look-back answer.

## 7. Starting a new session

1. Read this file, `CLAUDE.md`, the last three sections of `docs/decisions.md`, and `tasks/BOARD.md`.
2. Run `git status` and `git log --oneline -15`. The tree should be clean; if it is not, the owner may be editing: ask before touching those files.
3. Run `bun run check` to confirm the tree is healthy. The full suite runs in the background after a commit, or before it for a sim change.
4. Ask the owner what they found while playing. Their findings outrank this file's list.
