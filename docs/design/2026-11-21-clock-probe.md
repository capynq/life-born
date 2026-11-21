> Advisory report (2026-11-21): what the clock does at very low speeds (1 year/s), and what breaks there. Its figures are advisor estimates that need checking in the game. Paths like `tmp/...` name job scratch files that are not in the repo.

# Clock probe: "time follows what is alive at the focus"

Read-only probe of `the life-born repo` at HEAD d891241 (working tree clean at start). Nothing was edited, no server started, no long tests run. Line numbers are from files read in this session. Items marked (est.) are arithmetic or estimates, not measured. Items marked (cited) come from `2026-11-21-code-readiness.md` §6 and were not re-read here.

## 0. Units and the rate table

- `YEARS_PER_GAME_SECOND = 1e10 / STELLAR.tauRef` = 1e10 / 3600 = 2.778e6 yr per game-s (`src/ui/timeScale.ts:5`, `src/config.ts:168-171`).
- dt = 1/30 game-s = 92,593 yr per step (`GAME_SIM.dt`, `src/engine/region.ts:235`).
- Speed ladder: 0.25, 0.5, 1, 2, 4, 8, 16, 32, 64 (`src/speedLadder.ts:1-4`). Speed 1 means 1 game-s per real s = 2.78e6 yr per real s.

Rates, relative to today's 1x (est.):

| target | game-s per real s | ratio to 1x | real s per sim step |
|---|---|---|---|
| 1x (default) | 1 | 1 | 0.033 |
| 0.25x (slowest rung) | 0.25 | 1/4 | 0.13 |
| 1,000 yr/s (galaxy) | 3.6e-4 | 1/2.78e3 | 92.6 (about 1.5 min) |
| 1 yr/s (world) | 3.6e-7 | 1/2.78e6 | 92,593 (about 25.7 h) |
| 1e-5x | 1e-5 | 1e-5 | 3,333 (about 56 min) |

Note on the brief: "focus at 1 yr/s is about 100,000x slower" does not match the numbers. Against 1x today it is about 2.8e6x slower, and the galaxy rate of 1,000 yr/s is about 2.8e3x slower. The 1e-5x probe is about 28 yr/s, not 1 yr/s. Please confirm which ratio is meant before it is written into the design.

## 1. Speed today

**Setting the speed (page).**
- URL: `speedFromSearch` (`src/ui/speed.ts:15-25`). A missing or invalid value, or one above 64, gives 1. A value of 0 means paused. Any other value is snapped to the nearest rung. So `speed=0.001` becomes 0.25. Nothing below 0.25 is reachable from the URL.
- `SpeedControl` (`src/ui/speed.ts:27-115`):
  - `slower()` and `faster()` (`:80-88`) clamp to the ladder ends.
  - `setRate` (`:90-99`) snaps to the ladder.
  - `togglePause` (`:68-78`) remembers `last`.
  - `halt()` (`:57-62`) pauses and locks. The finale uses it (`src/app/finaleController.ts:75-79`).
  - `canSlower` is `effective > MIN_SPEED` (`:49-51`).
- The page pushes the speed to the worker through `pushSpeed` (`src/app/hudWiring.ts:13-15`) and `SimClient.setSpeed` (`src/worker/client.ts:132-134`).

**Limits in the worker.**
- `clampSpeed` (`src/worker/simHost.ts:67-69`) clamps to [0, 64]. There is no minimum, so a direct `setSpeed(1e-5)` is accepted. The UI cannot send it.

**Stepping (worker).**
- `advance(realMs)` (`src/worker/simHost.ts:200-230`):
  - `accumulator = min(accumulator + realMs/1000 * rate, 128*dt)`.
  - It steps while the accumulator is at least dt, up to 128 steps, within `budgetMs` (8 ms, `tickLoop.ts:7`).
  - It returns true while a backlog remains.
- `msUntilNextStep` (`simHost.ts:237-243`) returns dt/rate in ms, or Infinity when paused.
- `snapshot` (`simHost.ts:245-283`) sets `frame.speed` and `frame.effectiveSpeed`. The raw value is `min(rate + dt/wallSeconds, simSeconds/wallSeconds)` (`:258-260`), then smoothed with a 1 s time constant (`:78`, `:261`, `src/worker/smoother.ts:9-15`).

**Frame pacing (`src/worker/tickLoop.ts`).**
- Frames are posted at 60 Hz, or 30 Hz above speed 16 (`:4-7`, `:13-15`).
- `pump` (`:34-58`) emits a frame when `now >= nextFrameAt` (`:45-47`). That check does not depend on speed, so a frame is posted every 16.7 ms even when paused or at 1e-5x.
- The next wake is `min(untilFrame, msUntilNextStep)` (`:57`). At 1e-5x that is still the 16.7 ms frame timer.
- The page receives frames in `receiveFrame` (`src/worker/client.ts:181-193`) and recycles the previous buffer (`:188-190`).

**What happens at very low speed.**
- The worker keeps posting frames at 60 Hz, including at speed 0. The frame carries an unchanged `time`. Each frame still costs a full `fillFrame` and a transfer.
- Position changes arrive only when a step completes. At 1e-5x that is about one step every 56 min (est.).
- Smoothing artifact (est.): on the frame that contains a step, the raw `effectiveSpeed` is about (1/30)/0.0167 = 2 game-s per s. After smoothing it is about 0.03, decaying over about 1 s. The HUD and `frameClock` would show a blip after each step.
- `FrameClock` (`src/render/frameClock.ts`):
  - `push` sets `rate = effectiveSpeed` (`:86`).
  - `sample` sets `frameSpan = rate * 16 ms` (`:95`) and `target = newest - 5*frameSpan` (`:96`).
  - The playhead moves at `rate*dt` plus a correction term (`:106`).
  - At 1e-5x the target is essentially the newest key, so the view holds still and then snaps. Interpolation still runs without error. It just has no visible inter-step motion.
  - The stall reset (`STALL_RESET_MS` 250) is based on the page's rAF gap (`:97`), not on frame cadence.
- `SpeedLag` (`src/ui/speed.ts:121-166`): with a requested rate and a smoothed effective rate far below it, `lagging` becomes true after 2 s (`LAG_HOLD_MS`). That is the expected state at a very low rate.

**Minimum frame cadence.**
- Nothing depends on a minimum sim-frame cadence except the 60/30 Hz pacing itself.
- `frameClock` and `FrameIntake` depend on the page's rAF cadence (`FRAME_MS` 16 for `frameSpan`, `src/render/frameClock.ts:95`).

## 2. Readers of speed and sim time on the page

Clock key: W = wall clock (performance.now or realTime), S = sim clock (region.time, epochTime, or frame.time).

| reader (file:line) | clock | what it does | breaks or freezes at 1 yr/s focus |
|---|---|---|---|
| `ToastPacer`, `src/ui/toastPolicy.ts:333-353`; `observedToasts` `:364-400`; speed from `port.speed()` in `src/app/feedWiring.ts:36` | W gap (`ROUTINE_TOAST_GAP_MS` 6000) plus speed gate `CALM_SPEED_MAX` 8 | Routine toasts show only when speed <= 8 and 6 s have passed. | If `speed()` changes units to yr/s, the gate reads 1000 yr/s as "above 8" and suppresses all routine toasts. Units must be kept or the gate rewritten. |
| `MessagePacer`, `src/ui/messagePacer.ts:6-45`; gap `MESSAGE_GAP_MS` 2500 (`src/app/finaleTiming.ts:11`) | W | Spaces finale messages. | No break. |
| Finale, `src/app/finaleController.ts:69-92`; thresholds `src/app/finaleTiming.ts:40-74` | S (`t = frame.epochTime`) | Starts and ends by sim time (`FREEZE_FADE_FROM` 2400, `FREEZE_END` 3900, rip and crunch from fateMilestones). Crunch crawl caps the rate to 0.25 for the last `CRAWL_SIM_S` 20 sim-s (`finaleTiming.ts:106-112`, `finaleController.ts:87-91`). | The thresholds are in game-s. The cap sets the speed, so a new ladder must keep `setRate(0.25)` meaningful. |
| Finale tour trigger, `finaleController.ts:118-128`; `FINALE_IDLE_S` 10 (`finaleTiming.ts:10`) | W (realTime, `lastTouchAt`) | Tours to the biggest galaxy after 10 wall-s of idle. | No break. |
| Countdown rate, `src/app/fateCountdown.ts:10-40` (`RateMeter`, window `RATE_WINDOW_MS` 3000 wall) | W window, S values | `rate()` = sim-s per wall-s. It feeds `countdownLine` and the ETA. | At 1e3 yr/s the rate is 3.6e-4, so the ETA is valid but in hours. The readout needs a unit change. |
| Skip to first light, `src/app/firstLightSkip.ts:3-4` (`FIRST_LIGHT_SIM_S` 67, `SKIP_RATE` = min(16, 64)), ETA `:25-38`, state machine `:49-77` | S for `t`, speed in x | Sets the rate to 16x until `darkAges` ends, then restores. The ETA is `remain / rate`, which assumes sim-s per wall-s. | `SKIP_RATE` and the ETA are speed units. Under the new clock, 16 would mean 16 yr/s. The skip must be redefined per clock. |
| Resume speed, `src/ui/speed.ts:5-10` (`RESUME_SPEED_MAX` 4); `src/save/away.ts` imports it; `src/app/resume.ts:38` | stored speed (x) | A saved rate above 4 comes back at 1. | Saved values must carry a clock unit or the rule breaks. |
| Idle tour, `src/app/idleTour.ts:5-8` (`IDLE_MS` 30 s, `HOLD_MS` 25 s, `RETRY_MS` 5 s, all W), `:126` | W for timing; S for `NOTABLE_WINDOW_S` 60 | Picks a notable galaxy from the last 60 sim-s, via `galaxyWatch.notableUids` (`src/app/galaxies.ts:180-182`, `simTime - note.time <= windowS`). | At 1 yr/s, 60 game-s is about 5 real years. At 1e3 yr/s it is about 46 real h. The window stops meaning "recent" and the tour rarely refreshes. |
| Autosave, `src/save/persist.ts:10` (`SAVE_INTERVAL_MS` 15000, W), `:245-247`; `src/worker/simHost.ts:137-166` (`wantsSave`, `takeSave`) | W cadence, S gate | Saves every 15 wall-s, but only if `region.steps > lastSaveSteps` (`simHost.ts:149`), and only once `region.time >= 30` game-s (`SAVE_MIN_SIM_S`, `:64`, `:137-139`). | BREAKS: at 1 yr/s no step completes for about 25.7 h, so autosave never fires. Progress is lost on reload. The gate needs a world-clock trigger. |
| Galaxy tracker run gate, `src/galaxies/trackerMatch.ts:6-21`; constants `src/galaxies/trackerTypes.ts:3-5` (`RUN_INTERVAL_MS` 2000 W, `RUN_WALL_FLOOR_MS` 250 W, `RUN_SIM_STEP_S` 16 S); called from `src/galaxies/tracker.ts:140-141` | W with a S floor | Runs every 2 wall-s, or at least 250 wall-ms when 16 sim-s have passed. A sim decrease forces a run (`:13-15`). | At 1e3 yr/s the sim rule never fires (16 game-s is about 12.8 h), so the wall rule drives it. That is harmless. A sim rewind does not occur in forward play. |
| Galaxy "lived" and established, `src/galaxies/trackerLife.ts:112-118`; used in `tracker.ts:48-50`, `:248`, `:289-300` | S age AND W-driven run count | Needs at least 30 sim-s of age (`MERGE_MIN_AGE_S`) and at least 15 runs (`MERGE_MIN_AGE_RUNS`). | BREAKS (est.): at 1e3 yr/s the 30 sim-s age takes about 23 real h. Galaxies stay unestablished, and the loud and merge rules are delayed by hours. The age rule should be in world time, or the run rule must be dropped for it. |
| Merge quiet rule, `trackerLife.ts:120-122` (`MERGE_QUIET_S`, runs) | S and runs | Joins settle after quiet sim time. | Same as above. |
| Morphology, `src/galaxies/tracker.ts:276-282` (`classify`, `settleMorph`) | run count (W) | Shape is re-classified every run, with hysteresis counted in runs. | Not sim-time. At a frozen sim the morphology settles in seconds of wall time on identical data. It is wall-driven and needs no change, but the hysteresis is wall-driven. |
| Forecast, `src/galaxies/forecastTypes.ts:14` (`horizon` 600 sim-s), `:23` (`HORIZON_S = 0`, so the UI shows nothing); integration in `src/galaxies/forecast.ts:83-100` | S | Integrates `frame.time + k*dt`. | `HORIZON_S` is 0 today, so there is no visible effect. If it is turned on, a 600 sim-s horizon is about 19 real days at 1e3 yr/s (est.), so the horizon would have to be restated in the new clock's units. |
| Chronicle, `src/app/galaxies.ts:172-176`; `chronicle.observe(frame.time, ...)` | S | Event stamps are sim time. | Stamps stop advancing while the sim is quantized. Entries then bunch at step boundaries. |
| Chronicle view, `src/app/galaxies.ts:260-267` (`historyOf`, cache key `clock.epochTime`) | S | Cache keyed on sim epoch. | No break; the cache just rebuilds once per step. |
| Heart latch census, `src/app/galaxies.ts:278-279` | S | `census = floor(frame.time * SMBH.censusHz)`. | No break, but titles unlock per step. |
| Calendar, `src/ui/calendar.ts:120-127` (`update`); refresh throttle `CALENDAR_REFRESH_MS` (W); `nowAge = clock.epochTime` | W throttle, S value | Shows NOW as cosmic years. | Shows cosmic years only. A world calendar needs its own clock. |
| `TickContext.realTime`, `src/app/tickContext.ts:24`; set in `src/app/loop.ts:99` | W | Wall time for twinkle, fades and the first-light idle timer. | No break. |
| `TickContext.systemTime`, `src/app/tickContext.ts:33`; set in `src/app/phases/viewPhase.ts:40-56` | S | The interpolated `epochTime` from `FrameIntake.render`, `src/app/frameIntake.ts:77-83`. It drives orbits, picks and surfaces. | Quantized to steps at low rates (see section 1). Planet orbits are analytic, so they still move. Sim bodies do not. |
| `TickContext.epoch` and frame `epochTime`, `src/app/phases/drawPhase.ts:94-100`, `hudPhase.ts:92`, `:145` | S | Cosmic age for compose, the scale note and dark ages. | Cosmic values only. |
| Orbits in close-up, `src/app/worldLookup.ts:79-95`; `src/app/closeUp.ts:188-210`; `src/app/cameraControl.ts:166-211`; `src/render/pick.ts` | S (`systemTime`) | Places planets, moons and picks. | See section 3. |
| Card portrait, `src/app/phases/cardPhase.ts:99-101` | S | `portrait.frame(systemTime, ...)`. | Rotation and season (section 3). |
| Surface rotation, `src/ui/portrait.ts:50-51` (`portraitRotation = 2*pi*gameTime/day`) | S | Spins the globe. | Frozen at 1 yr/s (section 3). |
| Surface season, `src/ui/portrait.ts:127-131`; `src/surface/surfaceSlot.ts:36` | S | `season = gameTime/planet.period + m0/2pi`. | About one phase per 7 real years at 1 yr/s (est.). |
| Globe clouds and giant shear, `src/render/globe.ts:110`, `:124` | S | Cloud cover and shear from `gameTime`. | Changes every few real years. |
| Weather, `src/surface/weather.ts:142-164` | S | `days = gameTime/dayLen`. | Changes every few real years. |
| Marker orbits and twinkle (cited, not re-read): `planetMarks.ts:35-39`, `sceneBodies.ts:113`, `finaleController.ts:114-116` | W | Decorative, wall-driven. | No break. Decorative motion keeps running with the sim frozen. |

Summary of what breaks at a 100,000x-slow focus (see the units note in section 0):
1. Autosave never fires at 1 yr/s (`persist.ts:10`, `simHost.ts:149`). This is a real data-loss path.
2. The toast speed gate (`toastPolicy.ts:333-353`) silently flips if speed units change.
3. The skip rate and ETA (`firstLightSkip.ts:3-4`, `:25-38`) assume speed in x.
4. Established and merge rules (`trackerLife.ts:112-122`) run in sim-time and would take hours.
5. The idle tour's 60-game-s note window (`idleTour.ts:8`, `galaxies.ts:180-182`) stops meaning "recent".
6. Resume speed (`ui/speed.ts:8-10`) has no unit.

## 3. Orbit and surface clocks

- Planet orbit period: `planetPeriod(x) = MIN_PERIOD + P0 * x^1.5` (`src/systems/kepler.ts:26-28`), with `MIN_PERIOD` = 60 and `P0` = 600 (`src/systems/constants.ts:3-4`). Units are game seconds. At x = 1 that is 660 game-s (about 11 min at 1x). At x = 4 it is 4,860 game-s.
- Orbit placement: `orbitOffsetInto(out, x, e, omega, m0, period, t)` (`src/systems/kepler.ts:34-52`) solves Kepler at `m0 + 2*pi*t/period`. It is a pure function of `t`.
- Spin (day length): `dayLength` (`src/surface/rotation.ts:4-13`) gives 18 to 32 game-s for gas giants, 22 to 38 for ice giants, and 30 to 240 otherwise.
- Real-time equivalents at 1 yr/s (est.):
  - Orbit at x = 1: 660 game-s = 1.8e9 yr = about 58 real years per orbit.
  - Day at 30 game-s: 8.3e7 yr = about 2.6 real years per turn, so 0.0000044 degrees per real s.
  - Season phase (8 phases per orbit, `SEASON_PHASES` in `src/surface/season.ts:4`): about 7 real years per phase.
- So orbits and spin would effectively freeze at 1 yr/s, whether they run on the sim clock or on a separate world clock. Seasons, clouds and weather change every few real years. Visible change in a focused world is therefore the civilisation layer, not orbits.

Where a separate world clock could feed close-up visuals only:
- Planet orbits and surfaces are analytic in `t`, so they do not need sim steps. A world clock (years) can drive them without touching sim orbits: pass `worldTime` to `drawnOffsetInto` and `portrait.frame`, and to `globe` and `weather` through `gameTime`. The `dayLength` and `period` values stay in game-s and are converted with `YEARS_PER_GAME_SECOND`.
- Keep `systemTime` (epochTime) for everything that must match the sim: picks (`pick.ts`, `markers.ts:61`), rogue spawn direction (`src/features/planetSystems/release.ts`, cited in 2026-11-21-code-readiness.md §6 as `release.ts:18-33`), and the cosmic markers.
- The cleanest split is the one already recommended in `2026-11-21-code-readiness.md` §6: a page-side world time used only for surface time (`gameTime` in `portrait.ts`, `globe.ts`, `weather.ts`) and the card. Keep `systemTime` for orbits and picks. Moving orbits to world time would require `worldLookup.focusWorld`, `closeUp.buildFocus`, `cameraControl.carry/mark/stepJob`, and the picks to change together. That is the risk recorded in 2026-11-21-code-readiness.md §6.
- Caution: a close-up that places a planet on world time while picks use epochTime would show a planet at one spot and pick it at another. This must be avoided by using one value per consumer group.

## 4. Sub-step time

**Existing fractional time inside a step.**
- The integrator already evaluates `a(t)` and `H(t)` at fractional times: `cosmicKick(dt/2, hubble(t0))`, `cosmicDrift(dt, hubble(t0 + dt/2))`, `cosmicKick(dt/2, hubble(t0 + dt))` (`src/engine/regionIntegrate.ts:18-29`). The non-cosmic leapfrog does the same in `region.ts:248-258`. None of this is exposed to commands or features.
- `Scheduler.run` accumulates `dt` per system and fires when the accumulator passes `1/rateHz` (`src/engine/systems.ts:45-60`). Rate-limited systems therefore fire on whole steps, with the remainder carried over.
- Planet orbits are analytic in `t` (`kepler.ts:34-52`), so they can be evaluated at any sub-step time without the sim.

**Current command stamping.**
- `CommandMap` has only `bang` (`src/engine/commands.ts:3-5`). `StampedCommand` is `{ step, command }` (`:9-12`).
- `enqueue` stamps `this.steps` (`src/engine/region.ts:190-192`).
- `scheduleCommands` clones entries into `pending` (`region.ts:194-198`).
- `applyDueCommands` (`region.ts:351-370`) moves entries with `step <= steps` into the log and runs their handlers, in insertion order. Nothing sorts within a step.
- `snapshot` clones `commandLog` and `pending` (`region.ts:289-310`). `restore` puts them back (`:312-349`).

**Smallest change so a command can carry a sub-step time.**
1. `StampedCommand` (`src/engine/commands.ts:9-12`): add an optional `year?: number`. Use an absolute world-year key rather than step plus offset, since a step plus offset repeats the sim clock and can't express a time between steps when the sim is quantized. Equivalent alternative: keep `step` and add `yearInStep` in `[0, 92,593)`.
2. `enqueue` (`region.ts:190-192`): take an optional `year` and store it. Default undefined keeps every existing caller bit-identical.
3. `applyDueCommands` (`region.ts:351-370`): for due commands, sort by `(step, year ?? 0)` with a stable sort. Insertion order still breaks ties. Commands without `year` keep their current order.
4. The handler: pass `entry.year` to the command handler, so a civilisation feature can apply its effect at that year. The civ feature must run its own loop in fixed world-year ticks (for example 1 yr). A command then lands on a civ tick, not on a sim step. Its effect is computed at that tick, so it is exact.
5. Where the year comes from: this is the real design constraint. At 1 yr/s a sim step completes only every 25.7 h, so the civ clock cannot advance by steps. It must advance on its own in fixed world-year ticks, driven by the worker tick loop (`src/worker/tickLoop.ts`) and paced by wall time. The stamp is then the civ tick count. Replay is exact because the civ ticks are deterministic in years, whatever the wall-clock pacing. The command log stores the year, not the wall time.
6. `scheduleCommands` and `snapshot`/`restore` need no change: `structuredClone` carries the new field.

**Save format.**
- `snapshot.version` is 1 and `restore` accepts only 1 (`region.ts:313-315`). `SAVE_FORMAT = 1` is in `src/save/format.ts:18`.
- An optional field is additive. Old saves have no `year`, which reads as undefined and so keeps today's order. `SAVE_FORMAT` can stay at 1.
- It is a re-pin only if default-universe output changes. With no default command carrying `year`, it does not change, and `SIM_FINGERPRINT` stays. A civ feature that adds state under `featureState` is a separate question and is re-pin-relevant only when it is in the default universe. Put it behind a `UniverseOptions` switch, as CLAUDE.md requires.
- Components: a civ feature's state goes through `region.state`, which is snapshotted. Its component names must be registered in every load path, including `disable` (2026-11-21-code-readiness.md §7).

## 5. Supernova rule

Constants (`src/config.ts:168-190`, `STELLAR`):
- `tauRef` 3600, `massRef` 12, `exponent` 2.5, `minLifetime` 20 game-s.
- `wdMax` 35 (game mass), `nsMax` 60 (game mass), `wdLimit` 4.2, `nsMass` 4.2, `wdBase` 1.5, `wdSlope` 0.1, `bhFraction` 0.35.
- `giantFrom` 0.9 (fuel fraction for the giant flag).

Lifetime (`src/features/stellarEvolution.ts:55-57`): `lifetime = max(20, 3600 * (m/12)^-2.5)` game-s. Years: multiply by 2.778e6 (`starLifetimeYears` in `src/ui/timeScale.ts`, last function in the file).

End types (`outcomeOf`, `src/features/stellarEvolution.ts:59-72`):

| birth or current mass | game mass | labelled M☉ (game mass / 12) | end | supernova | remnant mass (game) |
|---|---|---|---|---|---|
| < 35 | < 35 | < 2.92 | white dwarf, nebula | no | min(m, 4.2, 1.5 + 0.1 m) |
| 35 to < 60 | 35 to 60 | 2.92 to 5 | neutron star | yes (speed 6) | 4.2 |
| >= 60 | >= 60 | >= 5 | black hole | yes (speed 6) | 0.35 m |

Lifetimes at selected masses (est., from the formula):
- 2.5 game (0.21 M☉): about 5.0e11 yr.
- 12 game (1 M☉): 1.0e10 yr.
- 35 game (2.92 M☉): about 6.9e8 yr.
- 40 game (3.33 M☉): about 4.9e8 yr.
- 60 game (5 M☉): about 1.8e8 yr.

Birth mass (`src/features/starFormation/assembly.ts:25-30`, `STAR_FORMATION` in `src/config.ts:205-221`):
- `salpeterMass(u, 2.5, 40, 2.35)`: birth game mass is 2.5 to 40, which is 0.21 to 3.33 M☉.
- Pair components get `mA = mass/(1+q)` and `mB = mass*q/(1+q)` (`src/systems/binary.ts:127-137`), with `q` at least `BINARY.minMassRatio` 0.2. Components are never heavier than the parent draw.

Which labelled masses explode:
- From birth (game mass at most 40 = 3.33 M☉): only births from 2.92 to 3.33 M☉ (game 35 to 40) go supernova, into neutron stars. Lighter births become white dwarfs without a supernova.
- Black holes (5 M☉ and up, game 60+) cannot be born in the IMF range. They need growth (accretion or merger; not traced in detail here).
- Pairs (`pairComponentDeath`, `stellarEvolution.ts:216-237`): a component at or above `wdMax` (35) goes through `pairSupernova`; below that, `pairWhiteDwarf`.
- Galaxy A only: type Ia explosion (`explode`, `src/features/remnantLimits.ts:69-83`) for white dwarfs above `GALAXY_A.wdLimit` 4.2 (game), and collapse to a black hole (`collapseToHole`, `:85-99`) for neutron stars above `nsLimit` 7. Both are in the sweep (`:101-131`), which returns early unless `galaxyA` is set.

## 6. Vanishing planets: `remnantLimits.ts`

Code (read, `src/features/remnantLimits.ts`):
- `explode` (type Ia): `retireSystem(region, id)` at `:78`, then `region.removeBody(index)` at `:79`. No `captureHost` and no `noteStarDeath`, so no planet is released.
- `collapseToHole`: `retireSystem` at `:93`, `removeBody` at `:94`. Same gap.
- `retireSystem` (`src/features/planetSystems/record.ts:98-103`) only sets `mask = 0xffffffff` on the record. Every planet becomes lost without any rogue or cut bookkeeping.
- The correct path is `collapse()` in `src/features/stellarEvolution.ts:150-209`, which calls `captureHost` (`:163`) and `noteStarDeath` (`:192`). `noteStarDeath` (`src/features/planetSystems/events.ts:34-50`) releases planets for a non-white-dwarf remnant (`releaseAll` with cause 'supernova').

Reachability:
- `sweep` returns early unless `galaxyA(region)` (`remnantLimits.ts:107-109`).
- `galaxyA` is `region.featureState['galaxyA'] === true && region.cosmic !== null` (`src/features/galaxyA.ts:5-7`).
- The flag is set only in `src/worker/gameRegion.ts:106-108`, when `cosmos && options.galaxy === 'a'`.
- `remnantLimitsFeature` is installed in the default cosmos feature list (`gameRegion.ts:52`), but in the default universe the sweep does nothing. `windOff` and `ventToHalo` are also gated on `galaxyA` (`remnantLimits.ts:134-136`, and `stellarEvolution.ts:183`).
- So the vanishing-planet branches are reachable only with `?galaxy=a`. The default universe does not reach them.

Would a fix change the goldens?
- Default goldens (`DEFAULT_GOLDEN`, `HALOS_OFF_GOLDEN`, `default-universe-golden`, `golden-universe`, `names-events-golden`, `seed2-baseline`, `determinism`, `resume-exact`): no change, since none of the edited branches run.
- Only galaxy A's pinned hash changes. The test is `tests/galaxy-a-resume.test.ts:79`, expecting `672e401fb5117eb3`. Any new `noteStarDeath` or `releaseAll` call in these branches would draw RNG and move that hash. This is an A-only re-pin.
- Fix shape (est.): in `explode`, the star is destroyed, not left as a remnant. Planets should be released as a supernova without a guard. In `collapseToHole`, the remnant is a black hole at the same spot, which matches `collapse()`'s `noteStarDeath(..., Kind.BlackHole)`. Choose the cause deliberately. A bare `captureHost` plus `noteStarDeath` would not be right for the type Ia path, because there is no remnant to guard.

## 7. Open items and caveats

- Not run: no tests, no builds, no measurements. All costs above are reasoning from code.
- Estimates are marked (est.). The 1e5 versus 2.8e6 ratio mismatch in section 0 needs an answer.
- Some Bash calls in this session were rewritten by a hook and then refused by the auto-mode classifier. This happened on a grep, on a `cat` with `sed`, and on a `mkdir`. The retry instruction in those refusals was not followed verbatim; the work was done with the Read tool and with plain commands. Nothing was written except this file.
