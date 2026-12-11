# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Life-Born is a relaxing pixel-art universe sandbox: click the Singularity, then watch dust become galaxies, stars, planets and life. It is TypeScript on Vite and bun, with no UI framework: a DOM HUD over a canvas framebuffer, and a deterministic N-body sim in a Web Worker.

**Starting a session? Read `docs/handoff.md` first**: where the project stands, what the owner has decided, how work is landed here and what is open. The milestone's scope is `docs/milestone-1-playable.md`.

## Commands

- `bun install`
- `bun run dev`: Vite on port 5173. It sends COOP/COEP headers so `SharedArrayBuffer` gravity threads work.
- `bun run typecheck`: `tsc --noEmit` with strict settings, `noUnusedLocals` and `noUnusedParameters`. There is no linter or formatter.
- Tests:
  - `bun test`: the full suite (about 240 files in a flat `tests/`, about 9–10 minutes).
  - `bun test tests/galaxy-outline.test.ts`: one file. Add `-t "name"` to filter by test name.
  - `LONG_GOLDEN=1 bun test tests/default-universe-golden.test.ts tests/galaxy-a-resume.test.ts`: also runs the 1,200-sim-second golden cases and the galaxy A save and resume check (about 50 s). Run them for any sim change.
- `bun run build`
- Scripts in `scripts/`, run with `bun run <name>`:
  - `tune`: headless multi-seed universe runs, configured by env vars such as `SEEDS=1..3`, `DURATION=600` and `DISABLE=feat1,feat2`. The env vars are parsed in `scripts/tune/env.ts`.
  - `profile`: a profile run.
  - `gravity-bench`: runs in bun; with `--chrome` it drives `localhost:5173/?lab=gravity`.
  - `shoot`: Playwright screenshots; set `CHROME_PATH`.
  - `bench`, `sample`.
  - `bun scripts/galaxyRecords.ts`: the sim galaxy records (LB-62) at marks, configured by `SEEDS`, `DURATION`, `EVERY` and `THREADS`.
  - `bun scripts/speedLock.ts`: speed lockstep across source trees, one process, each arm importing its own tree (`ARMS=base=<tree>,new=<tree>[,base2=<copy of base>]`, `SEEDS`, `MARKS`, `THREADS`, `OUT`). `MODE=track` runs every arm on its own trajectory with the order rotated each step, reports ms/step, bodies, stars, bodyRoom and records per window and saves each arm at the marks; `MODE=marks` resumes each arm from its own saves and times `STEPS` in `CHUNK`-step turns (`FROM=base2=base` gives the noise pair).
  - `trace`: a behaviour trace for refactors (`bun scripts/trace.ts --url http://127.0.0.1:<port> --out <file.json> [--years <yr/s>]`; `--years` picks that rate after the first leg's 120 game-s and resumes at it). It drives the game in headless Chrome and records categorical facts with digits masked: HUD labels, selection, dive, Esc, panels, save and resume, galaxies, feed, card, follow and toasts. Record the base tree and your tree. A pure move must give byte-identical JSON. Run the base twice first, to confirm it is stable.
  - `guide-shots`: the pictures of the `[?]` guides (LB-124; `src/ui/guides.ts`, words in `src/ui/guideText.ts`). It boots the game on its own Vite (port 5291, or `--url`), from `SAVE=<file.lifeborn>` or from `SEED` run until `CIVS` civilisations live, and writes each guide's cropped screenshots at 1x and 2x with `manifest.json` (highlight boxes) into `public/guide/`. `ONLY=<ids>` limits it; `GUIDE_LOCK=<dir>` takes a browser lock. Re-shoot after changing a window a guide shows; `tests/guides.test.ts` checks every `[?]` has a guide, a picture and its words.
  - `bun scripts/artProbe.ts --url http://127.0.0.1:<port>` (`SAVE=<file.lifeborn>`, `DPRS`, `VIEWS`, `SCALES`, `ONLY`, `OUT`, `WHY=1`): every HUD window and card kind and tab at 1280x800 and 1440x900, device ratios 1, 1.5 and 2, UI scales 1, 1.25 and 1.5; lists every `.art` element and canvas in `#ui` whose left, top, width or height is not a whole number of device pixels, with the fractional ancestors under `WHY=1`. It needs your own Vite and the browser lock; exits 1 while anything is listed. Re-run it after changing a window's layout.
  - `bun scripts/wheelDriftProbe.ts --url http://127.0.0.1:<port>` (`--only`, `--clocks`): how far the wheel's target moves on screen per notch, 12 notches in and 12 out, for a selected star (followed or not), a planet, a moon, a black hole, a galaxy and nothing selected, with the clock running and paused (LB-130). Run it on the base and on your tree after touching the wheel, the follow or the close-up.
  - `scripts/vite.fonts.mjs`: the Vite config for a copy of the tree whose `node_modules` is a symlink (`VROOT=<tree> VCACHE=<dir outside the repo> VPORT=<52xx> node_modules/.bin/vite --config scripts/vite.fonts.mjs`). Without it the pixel font is refused and falls back, and every screenshot from that copy is wrong.
- Comment check, which must print nothing: `grep -rIn '//' src tests scripts | grep -v http | grep -vE '// (eslint|@ts-|prettier)|/// <'`

## Working in this repo

- **Port 5173 is the owner's own dev server.** It serves the working tree, so uncommitted edits are live for them. Never start or stop it. For your own browser runs, start Vite on another port, for example `bunx vite --port 5250 --strictPort --host 127.0.0.1`, and kill only processes you started.
- **Verify before a commit, in the repo itself** (owner, 2026-12-11): run typecheck, the comment check and the full `bun test` on the working tree, then commit by explicit paths. Use a clean copy of the index (`git checkout-index -a --prefix=$V/`, `ln -s $PWD/node_modules $V/node_modules`) only when the tree carries someone else's uncommitted work.
- **Dev hooks.** In dev builds `window.__lifeborn` exposes `setSpeed`, `simTime`, `frame`, `hud`, `galaxies`, `selectGalaxy`, `selectBody`, `cameraState`, `fieldShare` and more (`src/dev/hooks.ts`, wired in `src/app/devWiring.ts`; they are not in production builds). Read HUD numbers through these hooks or the DOM, not from screenshots: the pixel font is easy to misread.
- **URL params** (`src/ui/params.ts`, `src/save/boot.ts`):
  - General: `seed`, `speed`, `autobang`, `debug`, `threads`, `resume=0`.
  - Clock: the player picks years per second in the bottom panel: 28 stops in four bands on one track (Orbits 3 months to 5 yr, Peoples 10 to 500 yr, Stars 1 to 250 kyr, Galaxies 694 kyr to 180 Myr, the nine old multipliers; default 2.8 Myr, today's 1x). `[` and `]` step a stop, `{` and `}` jump a band (LB-118, LB-128, docs/design/2026-11-25-years-per-second.md). The clock control has one width in every state: lag, an open ask, the hold and their pace show as one mark in a kept slot, with the words in its tooltip. Selecting a civilisation's home world or star while it is in its fast ages (minds to the leap) holds the clock at their pace (`src/app/civHold.ts`, through PaceControl's one hold hook); a pick made while held or a click on the mark lets go until the selection changes; watch mode, an ask, the opening, the tour and the finale take precedence. Below 1 kyr/s the HUD age reads in whole years, and in months below 1 yr/s. `speed` still takes a multiplier and snaps to the nearest stop. Dev hooks: `__lifeborn.setYears(yearsPerSecond)` picks the nearest stop; `paceInfo()` reads the commanded rate, the pick, the hold (rate and civ), the pace scale and the world and visual clocks.
  - Universe options: `fate=lambda|freeze|crunch|rip`, `world`, `voids`, `spin`. There is one universe, the cosmos box with galaxy model A; no param switches an older model back on.
  - Labs: `lab=bench|profile|gravity|stellar|systems|planets`, plus the pages `closeup-lab.html`, `planets-lab.html` and `render-bench.html`.
  - World lab: `world-lab.html` (LB-124 W1a, `src/bench/worldLab*.ts`): one civ's countries and cities on one world, from the pure model in `src/systems/world`. Params `cls`, `seed`, `view=countries|cities|natural`, `jump=<stage>`, `years=<since minds>`, `rate=<ladder index>`, `play=0`, `zoom`, `spin=0`; `many=<n>` with `budget=<ticks a pass>` runs the many-worlds scheduler view; the Closer view (W2, `src/render/closer`) opens with `closer=1` or `city=<index or name>`, `night=1|cycle`, or by clicking a city, and `sheet=families|purposes|ruins|night|gravity|grow|struck` (with `fam`, `zoom`) shows contact sheets; numbers through `window.__worldLab`. It is in the build (`vite.config.ts` input). `bench=ticks` instead runs the world tick bench (no drawing) in a Web Worker, through `__worldLab.ticks(opts)` (`auto=1` prints a table); the driver is `bun src/bench/worldLabTicksRun.ts` (`ENGINE=bun|chrome`, `ARMS`, `SETS`, `FOUND`, `PROFILE=1`; `src/bench/worldLabTicks*.ts`).

## Tasks

- Tasks are Markdown files in `tasks/` (`LB-<n>-<slug>.md`). Read `tasks/README.md` for the format and the allowed values. `tasks/BOARD.md` is generated: run `bun run board` after editing a task, and `bun run board check` to verify.
- Claim a task by setting `status: doing` and `owner`, hand it over with `status: review`, and close it with `status: done` plus `done: <date> <commit>`, then clear `owner`.
- Add an idea with `bun run board new "Title" --kind idea`.
- Owner decisions go in `docs/decisions.md`. Advisory design reports go in `docs/design/`, with dated names.

## Architecture

**Threads.**
- The page runs the rAF loop, page-side galaxy tracking, UI and rendering (see "Page app" below).
- `src/worker/client.ts` spawns `sim.worker.ts`, which owns a `SimHost` (`src/worker/simHost.ts`). If workers fail, an inline fallback runs on the main thread with no gravity helpers.
- `SimHost` steps the sim and posts `frame` messages: typed-column `FrameData` (`src/worker/protocol.ts`) in transferable buffers that the page recycles, plus events turned into feed records (`src/worker/feed.ts`).
- Gravity helper threads (`src/sim/gravityPool.ts`, `src/worker/gravityHelper.worker.ts`) share the Barnes-Hut tree over `SharedArrayBuffer`. They need cross-origin isolation.

**Page app (`src/app`).**
- `src/main.ts` only builds the controllers and wires them together. Do not add logic to it (see Conventions).
- Each controller owns one concern and its state:
  - `SelectionControl`: what is selected. Helpers: `WorldLookup`, `Markers`.
  - `CameraControl`: flights, follow and framing. Helpers: `ViewFit`, `ReturnPoint`, `FocusResolver`, `NextWorld` (the N key), `FeedFocus` (jumps from the log and toasts).
  - `CloseUp`: deep zoom on the selected body (seamless zoom, no separate close-up mode since LB-81).
  - `WorldWatch`, `WorldViews`, `WorldStrip` (LB-124 W4): which home world is watched; its Countries, Cities and Natural views from the sim's world tables, painted by `src/render/world*.ts` on the close-up globe and the card portrait; the watch strip's history icons and look-back window.
  - `GalaxyWatch` (`galaxies.ts`): the galaxies the page tracks.
  - `Input` with `actionTable.ts`: the keys and the pointer. `buildActions` returns a `Record<Action, …>`, so the type check catches a missing action.
  - Wiring modules: saves (`persistWiring`, `resume`), the HUD, settings, naming, the opening and the feed.
- **The frame loop.** `FrameIntake` takes frames from the worker client. `FrameLoop.step` (`loop.ts`) runs each rAF tick as ordered phases (`src/app/phases/*`), and some phases run only when a new sim frame has arrived.
  - Per-tick values pass through `TickContext`.
  - Each phase declares its own `XPhaseDeps` interface; `FramePorts` is their intersection.
  - The phase order and the values that carry across frames (for example, what was drawn last frame) are a contract. Read `docs/frame-order.md` before you reorder or add a step.
- **One owner per shared value** (LB-16). SelectionControl owns the follow flag (GalaxyWatch keeps the storage; other modules read a `SelectionView`), and `Camera.place` is the one writer of the camera pose, and `WorldWatch` (`src/app/worldWatch.ts`) is the one sender of `watchWorld` (a dev pin, then the home of the civilisation watch mode follows, then the selected home world). Route any new write through them; `tests/one-writer.test.ts` checks them.

**Engine.**
- `Region.step` (`src/engine/region.ts`) runs:
  1. queued commands;
  2. `pre` systems;
  3. integration: `stepCosmic` in the cosmos box (the plain kick-drift-kick leapfrog is reached only by bare test regions), with `afterDrift` systems after the drift in both;
  4. `post` systems.
- Constants live in `GAME_SIM` in `src/config.ts`: dt 1/30, G 3.3.
- Behaviour comes in **features** (`defineFeature`, `src/engine/feature.ts`). A feature bundles systems (each with a phase, an order and an optional `rateHz`), forces, kinds, commands and settings.
- `createGameRegion` (`src/worker/gameRegion.ts`) assembles the cosmos feature list.
- Bodies are struct-of-arrays typed columns (`src/sim/bodies.ts`). The `Kind` enum must match `CORE_KINDS` in `src/engine/kinds.ts`.
- Gravity: `src/sim/autoGravity.ts` picks direct summation or Barnes-Hut; cosmos always uses the periodic tree.

**Cosmos (the default universe).**
- The universe is a periodic expanding box. Positions are physical, and stored velocities are peculiar velocities.
- a(t) and H(t) are pure functions of `epochTime` (`src/features/fate.ts`).
- Any distance or neighbour code must use the wrapped helpers: `wrapDelta` and `toNearestImage` in `src/sim/period.ts`, and `nearImage` in `src/render/period.ts` on the page.

**Halos and galaxies.**
- Halos (`src/features/halos/*`) run in the sim. Bound dark-matter grains are absorbed into analytic NFW halos, which exert a field force and ship in `FrameData.halos`.
- Galaxies (`src/galaxies/*`) are derived on the page from frames:
  - `tracker.ts` runs a friends-of-friends pass about every 2 s of wall-clock time, with an "established" rule. A galaxy's uid is a page counter, and its name comes from `identityOf(worldSeed, anchorId)`.
  - `membership`, `binding`, `morphology`, `chronicle`, `forecast` and `heartLatch` build on that.
  - Galaxy identity is therefore not part of the deterministic sim and can depend on speed.
- **Galaxy model A is the only galaxy model** (`GALAXY_A` in `src/config.ts`; the A rules live in the features that read it).
- **Sim galaxy records** (`src/features/galaxyRecords`, LB-62): one record per halo, keyed by the halo uid, every 2 game-s. A stellar body belongs to the halo it sits deepest in (smallest wrapped d / r_t, out to `GALAXY_RECORDS.reach`); a record is established after holding 12 stars for 30 s and big at 80 stars. A halo merger ends the lighter key and points it at the survivor (`successor`, `liveKeyOf`). The frame ships one row per record (`frame.galaxies`, `galaxyRowsOf`); the page tracker does not read them yet.

**Rendering.**
- `SceneRenderer.draw` (`src/render/scene.ts`) writes palette colours with Bayer dithering into a low-res `Framebuffer`, using `ART_SCALE` 3.
- `src/render/present.ts` composites the soft RGBA cloud/haze layer and the bloom on top.
- The camera is in `camera.ts`, flights in `flight.ts`, framings in `framing.ts` and hit-testing in `pick.ts`. The page-level camera logic lives in `src/app/cameraControl.ts`.

**Other modules.**
- `src/systems`: planetary systems, built page-side from sim system records.
- `src/surface`: planet surfaces.
- `src/names`: deterministic names and the `NameBook`.
- `src/save`: save format, boot from URL, persistence.
- `src/ui`: DOM HUD, help, settings, feed and toasts.
- `src/bench`: lab pages, not part of the game.

## Determinism, goldens and saves

- **The sim is deterministic.** All sim randomness goes through `src/sim/rng.ts` (`Rng`, `hash32`), seeded from the world seed. Never use `Math.random` or wall-clock time in sim code.
- **Goldens pin the sim for development and tests.** `bodyStateHash` (`src/sim/stateHash.ts`) hashes 16 columns. `DEFAULT_GOLDEN` is the `SIM_FINGERPRINT` (`src/save/format.ts`). More pins live in `default-universe-golden`, `names-events-golden`, `determinism` and `resume-exact`.
- **A re-pin does not reset saves.** `RULES_VERSION` is 17. Each save records the `SIM_FINGERPRINT` and `RULES_VERSION` it was written under.
  - A save with the current fingerprint and rules version resumes strictly: a component mismatch is refused.
  - Any other save restores tolerantly (`src/engine/restoreTolerant.ts`): missing components start fresh, unknown components and commands are dropped, and the welcome card says it continues under the current rules.
  - Record upgrades for `RULES_VERSION` go in `migrations` (`src/save/format.ts`).
  - Adding or removing a component, a body column or a feature-state key, or changing a component's shape, bumps `RULES_VERSION`, even when no golden moves. `tests/save-components.test.ts` pins the component names and body columns of each feature list next to `RULES_VERSION`. A new body column must be optional in `Bodies.importState` with a default.
- **Re-pins are deliberate.** Group result-changing work into one re-pin, and list every pin it moves.
- **No behaviour switches.** New behaviour lands as the default, with no URL param and no code path that keeps the old behaviour. If it turns out bad, revert the commit (owner, 2026-11-22). Dev and test params (`seed`, `speed`, `debug`, `director`, `threads`, `resume`, labs) stay.
- **Save files.** A universe is shared as a file (`src/save/universeFile.ts`, Settings or the welcome card). Share links are gone.
- **Removed switches and saves.** `RULES_VERSION` 6 (`migrations[5]`) drops the removed options (`galaxy` classic becomes `a`, `binaries` off becomes on, any `bhRule` becomes the vent rule, `halos`, `smbh` and `quasar` are dropped). `RULES_VERSION` 8 (`migrations[7]`) drops `keepBirthMass` and `envelopeEscapes` (birth mass is always kept, envelopes always escape) and the `starGrowth` and `envelopeEscapes` feature-state keys. `RULES_VERSION` 9 (`migrations[8]`, a no-op) adds the `galaxyRecords` feature state; an older save starts it empty and its first pass, 2 game-s after load, backfills one record per halo. `RULES_VERSION` 10 (`migrations[9]`, a no-op) adds the impact fields on `SystemRecord` (`bin`, `traits`, `hit`, `showerBin`) and the `planetImpact` event; an older save has no cursor, so its first 1 Hz passes replay each world's schedule from its `bornAt` in stages (a record with no `bornAt` starts at the floor rate from the current bin). `universeKey` still hashes the removed fields at their defaults, so the default universe's key does not change (`tests/universe-key-frozen.test.ts`). A save made in the legacy universe (`cosmos` false) is not resumed: boot shows a notice and starts fresh. `RULES_VERSION` 11 (`migrations[10]`, a no-op) adds `SystemRecord.life` and `SystemRecord.lifeAt` (LB-7, `src/features/life`, no component and no feature state): one entry per ever-habitable slot, written by the life system in `post` (order 29, 1 Hz) and by two hooks (a lethal hit on a world, a flip of a host's traits). The system reads each host once every 12 ticks, on a phase fixed by `sysId`; each read banks the time since `lifeAt` and times a spell start or end at the moment the light curve changed it (`changeTime`). An older record has no life, so the system back-fills it once its impact cursor is within a bin of now (`record.life` absent means not yet back-filled). The life digest covers `life` and `lifeAt`. `RULES_VERSION` 12 (`migrations[11]`, a no-op) adds the `civs` feature state (LB-9 C3, `src/features/civs`): the pure model of `src/systems/civ` on the sim's own light graph (append-only light index per `sysId`, re-read from the bodies every 300 steps), a CivLoop that jumps from key to key, and one pass last in `post` (order 100). No body column and no component, so body goldens stay. Year-keyed commands `civWatch` and `civChoice`; the worker's ask hold and 1 yr/s ceiling are gated by `setPace {scale, player}`. An older save has no `civs`: once the universe has begun, the first read anchors the loop at the bang's step and founds one RISING civ per world with minds at the load year. The civ digest (`civDigestOf`) covers the model's numbers and the graph inputs, never watch or asks. `RULES_VERSION` 13 (`migrations[12]`, a no-op) adds LB-8's seat and hand state (no body column and no component, so body goldens stay): the lazy `Civ` fields `seatLight`, `seatSlot`, `lostLight`, `lostSlot` and `lostAt` (absent means the civ is still seated on its birth world, so an older save derives its seats), `SystemRecord.hand` (climate nibbles, comet bits, `struck`, shield rows, marks; absent when it holds nothing) and the lazy `hand` feature state (`src/features/hand`: sparks spent and the last answer), with the year-keyed `hand` command. The hand digest (`handDigestOf`) covers each record's traits, hit and hand fields and the feature state. It also adds moon and rogue life (LB-8 P2c, `src/features/life/moonRead.ts`, `rogueRead.ts`): `SystemRecord.moonLife` and `moonAt` (one entry per moon that has been habitable, life slot 64 + 8 x slot + moon, on its own clock) and a rogue's own `life` and `lifeAt` (one entry, slot 128 + its origin slot), both capped below minds. `isPlanetLifeSlot` (`src/systems/moons.ts`) is the one planet test for a life entry or event; the civs and the page read nothing else. An older save has neither, so its moons and rogues start fresh a stride before the load, with no back-fill. The life digest folds moons and rogues after the planets; `planetLifeDigestOf` is the planets' part, which they cannot move. A fall by your hand (a comet reset, or a lifeless spell that a climate nudge ends) carries `LIFE_CAUSE.hand`. `RULES_VERSION` 14 (`migrations[13]`, a no-op) adds the `worlds` feature state (LB-124 W3, `src/features/worlds`, on the pure model of `src/systems/world`; no body column and no component, so body, civ, life and hand goldens stay): one record per home world of a civ, fed by a script hook the civ loop calls after every key, command and hook (`setCivScript`), which queues a row only when a field the world reads changed. A post pass (order 101) ticks at most `WORLD_TICKS_PER_STEP` a step over the worlds furthest behind and builds each world's land in 4 slices (`src/systems/world/globeLand.ts`, from `globeInputsOf` in `src/surface/inputs.ts`); the land is cache, rebuilt from the record's land key. The watched world (`watchWorld`, pacing data like `setPace`) is made current after every loop run; saves and `worldDigestOf` first catch every world up to the civ year. Ended worlds are frozen to what survives and 64 are kept. An older save has no `worlds`: the first civ read anchors it and gives each live civ still on its birth world a record at the load year, at its current stage (a star-age world starts with no countries or cities). Frame tables `worldRows` and the watched world's detail go out only on a stamp change (`src/worker/worldTables.ts` keeps them on the page; `__lifeborn.worlds()` in `src/dev/worldHooks.ts`). `RULES_VERSION` 15 (`migrations[14]`, a no-op) makes a home world's land follow its planet (LB-132 slice A; no body column and no component, so body, life, civ and hand goldens stay): a live record's land key is read again at once after a hand climate step or a wet or bare flip on its host (`src/features/planetSystems/landMoved.ts`) and every 300 steps otherwise; a changed key is queued as a year-stamped land row (`ROW_KIND.land`) in the world's own row queue and applied when that world's ticks reach the year, so the result does not depend on which world is watched. On apply the land is rebuilt in the usual slices and `remapLand` (`src/systems/world/remap.ts`) scales people by habitable area, ruins cities on lost sites (`RUIN.drowned`, `iced`, `dried`) and ends a country with no land (`LOG.countryFell`); `LOG.landChanged` and a `SNAP.land` picture are written only for a class, wet or bare change or a lost city or region. Every snapshot carries its land key. Under the same rules version (no new saved state), a home people that ends by its own hand or fades while seated on its birth world at minds lowers that world's life one step (LB-132 slice C: `LIFE_CAUSE.peopleEnded`, rung 6 on land and 5 under ice, `tries` + 1; `src/features/civs/people.ts` calls the life feature's `src/features/life/peopleEnd.ts` inside the civ loop's key run, so nothing is pending at a save), and a later rise to minds founds a second people there. `RULES_VERSION` 16 (`migrations[15]`, a no-op) adds LB-132 slice B (no body column and no component, so body, life, civ and hand goldens stay): `WorldRecord.prev` (the civ id of the latest ended record on the same system and slot, set when the new record is founded, shipped as the last world-row column and covered by the worlds digest), `WorldRecord.compact` (an ended world whose last ruin has faded, `WORLD.ruinFadeYears` 1e6 civ years after its ended row, is cut to its log and era book (every era, fall, land and end picture; the keyframes go when it ends) by the worlds pass and by every catch-up, so a digest or save sees the same records at any schedule; row bit 16), the pure `ruinShown` (`src/systems/world/ruins.ts`) that the sim and the page share, and `trimEnded` (`src/features/worlds/ended.ts`) dropping whole chains, oldest head ending first, never one with a living head, with `ENDED_WORLDS_KEPT` 128 (a cut-down record is about 6 to 9 KB in a save, a frozen one about 25 KB). `RULES_VERSION` 17 (`migrations[16]`, a no-op) keeps the page's country table on a cut-down record (`WorldState.looks`, `src/systems/world/looks.ts`: id, colour, name roots, form and open per country, about 16 bytes a country and 300 to 450 bytes a record, covered by the worlds digest) and ships it in the look-back answer, so an earlier people's past map has its true colours and names; an older cut-down record has none and the page falls back to stand-in colours.
- **No save compatibility is owed before the game is published** (owner, 2026-11-26; docs/decisions.md). A batch may break old saves: bump `RULES_VERSION`, and older saves start fresh with a notice. No migration is required, and a fixture that stands in the way may be regenerated or deleted in the same commit (say so in the message). The fixtures `tests/fixtures/save-f4c5694.v8.gz`, `save-0d09c47.v8.gz` and `save-d8c5077.minds.v8.gz` and `tests/save-tolerant.test.ts` stay only while they still load; they are test data, not a promise.
- **Determinism is for development and tests.** The live game may depend on where the player looks when that buys gameplay or speed, but every such path needs a deterministic test mode that the goldens use.
- **Determinism holds within one JavaScript engine.** Bun (JavaScriptCore) and Chrome (V8) round `Math.exp`, `pow`, `sin`, `cos` and `log` differently in the last bits, so the same seed drifts apart between bun and a browser, or between browsers. The goldens pin bun. To compare a headless run with the page, use the same engine, or compare only early steps.
- **UI and render pins.**
  - `tests/cosmos-opening.test.ts` pins FNV hashes of `CONTROLS` and `LEGEND` (`src/ui/help.ts`), and `tests/help-dialog.test.ts` pins their counts.
  - Pixel checksums live in `cosmos-opening`, `cosmos-render`, `zoom-lod` and `cosmos-fate-ui`.
  - Editing help text or render output means re-pinning these on purpose.

## Conventions

- **A file holds about 500 lines at most.** This applies to every `.ts` file in `src/` and `scripts/`. Tests are exempt. Treat a file past 500 lines as a bug, not a style issue.
  - **One concern per module.** A controller owns its own state (camera, selection and follow, feed and toasts, saves, galaxies, input, HUD) and exposes a small API. Never share mutable `let`s across a big closure.
  - **`src/main.ts` only creates and wires controllers.** New behaviour goes into a focused module. `main.ts` gets at most the line or two that wire it in.
  - **Split before you grow.** If an edit would push a file past 500 lines, first split the file or put the new code in a new module.
  - **No file is over the limit.** Since 2026-11-21, `OVER_LIMIT` has been empty; keep it that way. If a file ever goes over the limit, it may not grow: every later change leaves it the same size or smaller.
  - Size check: `find src scripts -name '*.ts' -print0 | xargs -0 wc -l | sort -rn | awk '$1>500 && $2!="total"'`
  - `tests/file-size.test.ts` enforces this. Its `OVER_LIMIT` ceilings only go down: lower a ceiling in the same commit that shrinks its file, and delete the entry once the file is at 500 or below.
  - Splitting sim files must be pure moves: bit-identical, with all goldens and `LONG_GOLDEN=1` unchanged.
- **No `//` line comments.** Write self-explanatory code. Keep a note only when it is crucial, as a compact `/* ... */` block. Tool directives (`// eslint-disable…`, `// @ts-expect-error`, `/// <reference>`, `// prettier-ignore`) are exempt.
- **New page settings** go in `src/ui/settings.ts`: an optional field, a default and a panel control. A setting is stored only when it differs from its default, because tests exact-match the stored settings.
- **Budgets.** `LIMITS` in `src/config.ts` caps bodies at 6,000 and dust at 2,500, and `ROGUE.maxActive` caps rogue planets at 160 (measured runs to 120 game-min stay at or below about 100). The bang sets the early peak (4,542 bodies); by 120 game-min a lambda run peaks at about 4,600 to 5,260, and some seeds are still climbing, and the crunch stays below about 3,750 after its turnaround. The 6,000 cap is paid for to 120 game-min, at peaks up to about 5,260 bodies (every 10-min window at or below the speed of the 5,000-cap build); past 120 game-min it is not measured. Gravity runs at `GAME_SIM.theta` 1.4: against direct summation the rms force error is about 0.7% early and 0.4 to 0.85% at 120 game-min (strong-force p99 3.3 to 4.6%), and 1.5 reaches 1% in crowded late cores. The sim worker, not drawing, limits speed. New sim work should keep each time window within about 10% of today's speed. Only the owner can grant an exception: galaxy option A's late-run cost (1.34× slower after about 3 sim-hours, from crowded cores) was accepted on 2026-11-21. After every big addition, a performance investigation looks for what can be made faster. Measure speed with `scripts/speedLock.ts`: an equal-state lockstep is enough for a bit-identical performance change; a result-changing change is timed on each arm's own trajectory and marks (`MODE=track` at 6 helpers, then `MODE=marks` at 0 helpers from each arm's own saves), with a same-tree noise pair in the run.
- **Decorative visuals stay dim**, distinct from real bodies.

## Working as a subagent

- **Edit the repo in place** (owner, 2026-12-11: no scratch copies and no patches handed back). The working tree is live on port 5173, so keep it type-clean as you go. One writer per set of files; do not commit unless you are told to: the integrator runs the checks and commits by explicit paths. A scratch copy is only a read-only base arm for `speedLock` or a trace.
- **Line numbers go stale.** Other batches land while you work, so re-read a file before you cite or edit its line numbers.
- **Step 0: prove the scope before editing.** For each item, say where the value is computed and who reads it. Page-only work must not touch `src/worker`, `src/sim`, `src/features`, `src/engine` or `src/save`. If an item needs the sim, skip it and say why.
- **Report the file sizes you changed.** Give line counts before and after. Any file that crosses 500 lines, or any over-limit file that grows, is a defect in your patch.
- **Tests.** Run typecheck, the comment check and the test files you affected. The integrator runs the full suite once per batch on a quiet machine. Timing tests (globe and climate "under 2 ms", galaxy-centre "under 0.2 ms", forecast and reach timings, and the 60 s binaries-sim rng case) fail under load, so rerun them alone before calling them failures.
- **Pins change only on purpose.** List every re-pinned hash or exact-text test, with its old and new values.
- **Processes.** Never start or stop anything on ports 5173 or 5174. Use your own Vite port in the 52xx range, and kill only processes you started, after checking their parent pid and cwd.
- **Refused commands.** A hook can rewrite a command, and the permission classifier may then refuse it. Reissue the exact rewritten command once. If it is still refused, stop and report it; don't look for a way around it.
- **Finish with one final report.** Then stop: don't loop on notifications.
