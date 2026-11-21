> Advisory report (2026-11-21): code readiness, where life state would live, and per-frame budgets. Its figures are advisor estimates that need checking against the code. Paths like `tmp/...` name job scratch files that are not in the repo.

# Life-Born: code readiness for life and civilisations

Read-only survey, written against the working tree on 2026-11-21. Citations are `file:line`. Nothing was run: no tests, no benchmarks, no servers. Performance figures are therefore unmeasured and marked as such.

Note on method: a hook rewrote several Bash calls during the survey (piped `grep | head` and `--include` globs were affected). Those lookups were redone with plain `grep`, and file reads used the Read tool. Coverage is from files actually read. Some line ranges (for example `lost.ts:24-31`, `censusPhase.ts:9,79-83`, `protocol.ts:43-46`, `strip.ts` and `events.ts:13-32`) were estimated from unnumbered output. Re-check them before citing.

---

## 1. Planets today

**Two kinds of planet.** Almost every planet is not a sim body. It is generated on demand from the world seed and the star's id.

- Generation: `systemOfStar(worldSeed, starId)` at `src/systems/seed.ts:5-11` calls `generateSystem(hash32(seed, starId))` at `src/systems/generate.ts:42-59`. This is a pure function, cached in a module-level LRU of 512 entries (`src/systems/constants.ts:8`, `generate.ts:40-57`).
- Rogue planets are real bodies. `spawnRogue` at `src/features/planetSystems/release.ts:11-62` calls `region.addBody({kind: Kind.Planet, flags: Flag.Rogue, ...})` (line 48). They are capped at `ROGUE.maxActive = 64` (`src/config.ts:300`, checked at `release.ts:14`).

**Sim-side state (in the save).**

- Per-star record `SystemRecord` at `src/features/planetSystems/types.ts:19-27`: `{ sysId, mask, cut, rogueIdx, guard?, hidden?, scorchedAt? }`.
  - `mask`: a 32-bit bitmask of stripped planets, bit = planet index.
  - `cut`: a planet x-cut, set when a white dwarf engulfs inner planets (`events.ts:34-50`).
  - `hidden`: orbits hidden by binaries (`record.ts:84-89`, called from `src/features/binaries.ts:181`).
  - `scorchedAt`: set on Type Ia (`record.ts:91-96`, called from `binaries.ts:279`).
- Records live in the component table `planetSystems` (`types.ts:12`). They are created in `noteStarBorn` on the `starBorn` event (`events.ts:9-11`, wired at `index.ts:20-22`).
- Ledger, in `region.state(STATE_KEY)` (`record.ts:8-18`): counters plus `rng`, a salted `Rng` seeded with `hash32(seed, RNG_SALT)` (`types.ts:15`). Every spawn and release draws from it through `draw()` (`record.ts:37-43`, used at `release.ts:33,38,76`).
- Snapshot: `Region.snapshot` exports components as `[id, object][]` and `featureState` via `structuredClone` (`src/engine/region.ts:289-310`). `restore` tolerates a missing component (`region.ts:337-339`, `?? []`), so an additive component loads from old saves.

**Frame carries per-body system columns.** `src/worker/frameData.ts:132-136` writes `sysId` (-1 if no record), `sysMask`, `sysCut` and `rogueIdx` for each body. `FrameData` declares them at `src/worker/protocol.ts:43-46`.

**Page side (derived, not stored).**

- Counts: `countPlanets`, `countMoons`, `countRogues` at `src/systems/host.ts:11-61`. They loop every frame body, and for each star call `systemOfStar` and `lostCause`. Called at 1 Hz from `src/app/phases/censusPhase.ts` (`PLANET_COUNT_INTERVAL_MS = 1000`, lines 9 and 79-83).
- Loss rule: `lostCause` at `src/systems/lost.ts:24-31`. A planet is `stripped` if its mask bit is set, `engulfed` if `planet.x < cut`.
- Classification and temperature: `src/systems/classify.ts` (`planetState`, `planetStateFor`, habitable-zone flag).
- Orbit: `displayOffsetInto` at `src/systems/display.ts:11-25` calls `orbitOffsetInto` with a time `t`. The sim uses `region.epochTime()` (`release.ts:18`). The view uses `rendered.epochTime` (`src/app/phases/viewPhase.ts:50`).
- Surfaces: `src/surface/*` is generated page-side from seed. Weather and clouds take `gameTime` (`src/surface/weather.ts:142,163`). Season and tilt take the orbit clock (`season.ts:24-25`).
- Habitability: `HabitabilityCache` in `src/render/planetOverlay.ts:133`, refreshed at 1 Hz (`planetOverlay.ts:9`, `:152-156`), with a 10 s hold (`:47`).

**Deterministic, saved, derived.**

| Item | Where | In save | Notes |
|---|---|---|---|
| Planet list per star | `generateSystem(hash32(seed,starId))` | No (derived) | Pure function of world seed and star id |
| Strip mask, cut, hidden, scorch | `SystemRecord` component | Yes | |
| Ledger RNG and counters | `featureState.planetSystems` | Yes | |
| Rogue planet bodies | `bodies` | Yes | Hashed (see section 5) |
| Planet classes, HZ, climate, surface, marks | page | No | Recomputed each load |

**Is the planet list stable per star across save and resume?** Yes, provided the star id is stable. Body ids come from `nextId`, which is exported and restored (`src/sim/bodies.ts:263`, `:303`). The planet list depends only on `(worldSeed, starId)`. A `resume-exact` test exists (CLAUDE.md, section "Determinism"), so this is covered. It was not re-run here.

**Strip and death write paths.**

- `stripSystem` runs at phase `post`, order 27, `rateHz: 2` (`src/features/planetSystems/strip.ts:23-28`). It sets mask bits (strip.ts, `record.mask = ...`) and calls `release`.
- `noteStarDeath` releases planets for supernova (chance `ROGUE.supernovaChance` 0.5) or moves `cut` for a white dwarf (`events.ts:34-50`).
- `releaseAll` does not set mask bits. Mask bits are set only by the strip pass. Planets released by a supernova are gone from counts only because the host record is not transferred to the neutron-star or black-hole remnant. Only `noteStarStarMerger`, `noteStarDeath` (white dwarf) and `noteStarBorn` write remnant records (`events.ts:13-32`, `:34-50`).
- `retireSystem` sets mask to all ones on a pair supernova (`src/features/stellarEvolution.ts:298`).

Summary of planet state: a planet is a derived object. The sim stores only the per-star loss record and the ledger. Anything that changes a planet's life has to go through this record.

---

## 2. Where life state should live

**Option A: sim (worker).** New feature state and possibly a component. Commands and events are handled in-step. Deterministic and saved.
- Determinism: good if it uses its own salted `Rng`, as `planetSystems` does (`types.ts:15`). It must not draw from `region.rng` or the planetSystems ledger, or every existing stream shifts.
- Save and resume: a new component is additive (`region.ts:337-339`). A save that names a component the region does not register throws (`region.ts:317-321`), so life must be a feature that is always installed in the cosmos path.
- Re-pin: only if it changes body output. The golden hash covers 16 body columns (`src/sim/stateHash.ts:3`) and not components. A feature that only writes its own component and never adds or moves bodies should be hash-neutral. This must be proved with the goldens, not assumed.
- Speed: event-driven work is near zero. A 1 Hz sweep over 4 to 7 thousand planets is the expensive form (see section 5).
- Reaction to sim events: synchronous, via `region.events.on` (as `planetSystems` does at `index.ts:20-22`). The reaction happens in the same step as the event, so there is no lag.

**Option B: page.** Derived from frames and drained events, with its own seeded RNG, stored in page state under `src/save`.
- Determinism: weak. Feed records arrive per frame, and the page sees positions only at the latest frame. A supernova "near a world" cannot be decided from event fields alone, because the event has `x,y` of the star but no neighbour positions at event time (`feed.ts:26-36`). Result depends on frame cadence, which depends on speed. The galaxy layer already accepts this (CLAUDE.md "Galaxies": identity can depend on speed). Life should not.
- Save and resume: page state is not a sim snapshot. Events emitted while the page is closed are lost unless the worker keeps them.
- Speed: cheap per frame, but correctness suffers.

**Option C (recommended): hybrid.**
- Sim owns discrete, deterministic life state: per-star or per-planet stage counters, updated in-step on sim events, with a salted `Rng` and no body changes (hash-neutral by design).
- Page owns presentation: species, biomes, visuals, toasts and feed text. Everything is derived from the sim's stage plus the planet's seeded spec.

A per-star record is the right granularity. The existing pattern (one `SystemRecord` per star with a 32-bit mask) already gives one entry per star rather than per planet. A per-planet life stage can be packed as a second 32-bit mask plus a small per-star stage byte, which keeps the save entries at one per star.

Recommendation: option C, with life state in a new additive component keyed by star id, and the feature always installed in cosmos.

---

## 3. Events available to drive life

All events are declared in `src/engine/events.ts:3-9` (base) and augmented by features (`planetSystems/types.ts:6-10`, `binaries.ts`, and others). Feed records are built in `src/worker/feed.ts:42-219` (`toFeedRecords`). `FeedRecord` is at `feed.ts:26-36`: `{type, time, subjectId, otherId, x, y, value, extra?, names?}`.

Events reach the page in the worker `frame` message (`src/worker/protocol.ts`, `FromWorker` frame: `events: SimEvent[]`). Feed records are derived from the same events.

| Event | Emit site | Fields | Life relevance |
|---|---|---|---|
| `starBorn` | `src/features/accretion.ts:210`, `starFormation/assembly.ts:136` | `id, x, y, mass` | Creates a system record (`planetSystems/events.ts:9`). Start of a world. |
| `starDied` | `stellarEvolution.ts:199`, `:305`, `:359` | `id, x, y, mass, end, remnantId, ejectaMass, supernova, pair?, which?` | `supernova` = `end !== 'whiteDwarf'` (line 207). Verified `end` values: `'whiteDwarf'` (line 364) and `'blackHole'` (line 71). Others not checked. |
| `typeIa` | `binaries.ts:284`, `remnantLimits.ts:82` | `id, x, y, core` | Sets `scorchedAt` on the system (binaries.ts:279). |
| `pairBroken` | `binaries.ts:285`, `stellarEvolution.ts:317` | `id, x, y, cause, regime, lost` | Binary stage change. |
| `nova` | `binaries.ts:298` | `id, sysId, x, y, count, core` | Repeated surface-flash candidate. |
| `remnantCollapsed` | `remnantLimits.ts:98` | `id, newId, x, y, mass` | Neutron star to black hole. |
| `starCollision` | `accretion.ts:308` | `x, y, mass, ejecta, remnantKind, aId, bId, heavyId, remnantId` | Carries `remnantKind`, so a neutron-star merger can be read from it. This is the natural kilonova hook. |
| `planetStripped` | `planetSystems/release.ts:81` | `sysId, index, cause: 'pass'\|'supernova'\|'merger'\|'swallowed', rogueId\|null, x, y` | Core life loss event. |
| `rogueAbsorbed` | `planetSystems/events.ts:59` | `rogueId, byId, x, y` | Rogue fate. |
| `blackHoleCapture` | `accretion.ts:95` | `holeId, starId, mass, tidal, angle, x, y` (from feed.ts:85-95) | `tidal` flag = tidal disruption. |
| `compactAbsorbed` | `accretion.ts:128` | `keepId, lostId, keepKind, lostKind, mass, x, y` | Compact-object absorption. |
| `blackHoleJet` | `blackHoleJets/jet.ts:40` | `id, x, y, angle, mass` | Feed throttled 10 s (`feed.ts:38`). |
| `quasarWind` | `blackHoleJets/quasar.ts:108` | `holeId, mass, meals, x, y, time` | Feed throttled 300 s (`feed.ts:39`). Page hook already exists (`galaxyWatch.noteWind`, phase EventsPhase.noteFeedRecords). |
| `holesMerged` | `smbh.ts:242` | `keepId, lostId, massKeep, massLost, central, x, y` | Central-hole merger. |
| `halosMerged` | `halos/census.ts:345` | `keepUid, lostUid, massKeep, massLost` | Galaxy merger. |
| `haloEncounter` | `halos/census.ts:391` | `aUid, bUid, x, y` | Galaxy encounter. |
| `cosmicFate` | `fate.ts:309` | `kind, scale` | Fate end. |
| `capGrew` | `dustCap.ts:84` | `cap, previous` | Budget event, not a life event. |
| `bang`, `inflationEnd` | `bang/index.ts:90`, `:137` | | Start. |

**Kilonova: not in the sim.** `kilonova` appears only in UI strings: `src/ui/messages.ts:69` (`firstKilonova`), `src/ui/calendar.ts:15`, `src/ui/feedTypes.ts:10`. No `emit` exists. A kilonova is best built as a rule on `starCollision` where both bodies are neutron stars (`remnantKind` and the kinds of `aId, bId`), or as a new event emitted from `accretion.ts` near line 308.

**Quasar wind and jets** are already rate-limited in the feed, but the raw events are not. Any life rule that reads them must use the raw events, not `FeedRecord`s.

**Habitability changes** are page-only: `HabitabilityCache.refresh` (`src/render/planetOverlay.ts:152-156`), 1 Hz, not a sim event.

**Galaxy mergers** are visible through `halosMerged` and `holesMerged`. Galaxy identity is page-side (`src/galaxies/tracker.ts`), so a galaxy-level life rule belongs on the page.

---

## 4. Commands

**Path.**

1. Page `Input` (`src/app/input*`, `actionTable.ts`) builds a `Command`.
2. Page posts `{type:'command', command}` (`src/worker/protocol.ts`, `ToWorker`).
3. Worker `SimHost` receives it (`src/worker/simHost.ts:178-179`) and calls `region.enqueue(command)`.
4. `Region.enqueue` stamps `{step: this.steps, command}` (`src/engine/region.ts:190-192`).
5. `applyDueCommands` runs at the start of `Region.step` (`region.ts:223-231`, `:351-370`). It applies entries whose `step <= this.steps`, appends them to `commandLog`, and calls the registered handler.
6. The `commandLog` is saved in the snapshot (`region.ts:307`) and restored (`:345-347`). `scheduleCommands` replays a log (`:194-198`).

**Current command set.** `CommandMap` has one entry, `bang: { count?: number }` (`src/engine/commands.ts:3-5`). Handlers are registered by features.

**Could player interventions be commands?** Yes: "seed life" and "shield a world" would both be `CommandMap` entries. Requirements for determinism:
- The payload must name a sim id, not a page coordinate. For example `{type:'seedLife', starId, planetIndex}`. The page resolves the planet from `(starId, planetIndex)`, which is deterministic (section 1).
- Effects must use the feature's salted `Rng`, never `Math.random` or wall time (CLAUDE.md, "Determinism").
- A shield is a per-planet flag in the same mask pattern, consulted by `stripSystem` and `release`. With no shield set, output is unchanged, so the default path stays bit-identical. A seeded-life command that spawns bodies changes output and must be a deliberate re-pin.
- `commandLog` grows for the whole run and is cloned on every save (`region.ts:307`). Each intervention adds one entry. This is small, but it is unbounded.

---

## 5. Budgets and constraints

**Body cap and speed.**
- `LIMITS = { maxBodies: 5000, maxDust: 2500 }` (`src/config.ts:36`). Rogue planets count against the body cap through `bodyRoom` (`release.ts:14`). Cap hits are counted in `ledger.capHits`.
- Speed: CLAUDE.md "Budgets" says new sim work should keep each time window within about 10% of today's speed. This survey did not measure today's speed or the cost of any new feature.

**Golden pins and the save-reset rule.**
- `DEFAULT_GOLDEN = '4ea2da4215108dfe'` and `HALOS_OFF_GOLDEN = 'ce3fdfd8fccc515c'`, combined as `SIM_FINGERPRINT` (`src/save/format.ts:19-21`).
- The golden hash covers only 16 body columns (`src/sim/stateHash.ts:3`). A component change with no body effect does not move the hash. Strip and release do move it, because they spawn rogue bodies and draw RNG.
- Any change that alters body output re-pins and resets every save. Life work should be a separate, switch-guarded feature (CLAUDE.md, "Determinism"), with the switch-off path bit-identical.

**File-size rule.** The planetSystems modules are small: `strip.ts` 111 lines, `record.ts` 107, `release.ts` 94, `events.ts` 71, `report.ts` 62, `types.ts` 56. `src/engine/region.ts` is 371 lines and `src/worker/feed.ts` is 239. A new `src/features/life/*` with one module per concern fits comfortably. `src/worker/gameRegion.ts` (111 lines) is the only registration point for features.

**Cost of a per-planet life record at today's counts.**
- Planet counts: 4,000 to 7,000 late in a run, per the brief. Counting is in `countPlanets` (`src/systems/host.ts:11-28`), which iterates all bodies and calls `systemOfStar` for each star at 1 Hz.
- Planets per system: the planet-count range is set in `src/systems/generate.ts` and was not read here.
- Storage per planet: for example `u8 stage + u32 timer + u8 flags` is about 6 to 8 bytes raw, but `exportState` writes `[id, object]` pairs (`region.ts:290-292`). A per-planet object at 7,000 entries is therefore a few hundred KB of save JSON. A per-star entry with packed masks keeps this to one entry per star.
- Sim speed: an event-driven rule costs nothing between events. A per-planet sweep at 1 Hz is cheap as arithmetic but is multiplied by `systemOfStar` calls (see the LRU risk in section 7).

**Star count vs LRU.** `LRU_CAPACITY = 512` (`src/systems/constants.ts:8`). `countPlanets` calls `systemOfStar` for every host star each second (`host.ts:18`). If the number of stars with systems exceeds 512, the cache thrashes and each count regenerates systems. The star count at late run was not measured here.

---

## 6. Two clocks

**Sim time.**
- `region.time` and `region.epochTime()` are in `FrameData` (`protocol.ts`; `simHost.ts:164`, `:252`).
- The orbit clock is `epochTime`, which is `region.epochTime()` in the sim (`release.ts:18`) and `frame.epochTime` on the page (`viewPhase.ts:50`).
- `frameClock.ts:138` interpolates `epochTime` between two frames with alpha. The view therefore runs on a smoothed sim clock, not on raw frames.
- `gameTime` for surfaces: `cardPhase.ts:101` passes `systemTime` to `card.portrait.frame(...)`. `portrait.ts:50-51` maps it to rotation. `portrait.ts:127-131` and `surfaceSlot.ts:36-40` map it to orbital season. `globe.ts:110` and `:124` use it for cloud cover and giant shear.

**Wall clock.**
- `planetMarks.ts:35-39`: marker orbit angle is `phase + spread + omega * realTime`. These markers spin on wall time, not sim time.
- `sceneBodies.ts:113`: `drawPairSuns(..., realTime, ..., systemTime, ...)`. Pair suns take both.
- `portrait.ts:90`: `frame(gameTime, light, nowMs = performance.now())`.
- `drawPhase.ts:121`: `opening.finale.twinkle(realTime)`.
- `ui/fate.ts:99`: `borderFade(epochTime, nowMs)`.

So there are already two clocks: sim time for orbits and surfaces, wall time for markers, twinkle and fades. This is consistent with CLAUDE.md "decorative visuals stay dim".

**What a "world clock" in the close-up would touch.**
- Orbit placement: `worldLookup.focusWorld` (`src/app/worldLookup.ts:79-95`) takes `systemTime`. `closeUp.buildFocus` (`src/app/closeUp.ts:188-210`) takes it. `cameraControl.carry/mark/stepJob` (`cameraControl.ts:166-211`) take it. Picking (`src/render/pick.ts:121-215`) takes it. `markers.ts:61` takes it.
- Card and portrait: `cardPhase.ts:99-101`.
- Surfaces: `globe.ts`, `weather.ts`, `portrait.ts` (through `gameTime`).
- Sim consistency: the sim's rogue spawn direction and speed use the true orbit offset at `epochTime` (`release.ts:18-33`). A page-only time warp would not change sim output, but it would make the page's planet disagree with where the sim placed the rogue.

**Recommendation.** Keep the orbit clock equal to `epochTime` everywhere. If a local clock is wanted, apply it only to surface time (`gameTime` for weather, rotation and season), as a page-side offset, and leave `systemTime` for orbits and picks. A time-warp applied to orbits would have to change `systemTime` in every consumer listed above in one place, since `TickContext.systemTime` is the single value they read (`tickContext.ts:33`).

---

## 7. Risks

**Save format.**
- `SystemRecord` is serialized as an object (`region.ts:290-292`). Adding optional fields is safe (`hidden`, `scorchedAt` and `guard` already are). A new component is additive.
- A save naming a component the current region does not register throws (`region.ts:317-321`). A life component must be installed in every path that can load a save, including `?cosmos=0` and the `disable` list (`gameRegion.ts:95-97`). A `disable` entry that removes the feature while the save has its component would fail to load.
- `SAVE_FORMAT = 1` (`save/format.ts:17`). Any non-additive change is a re-pin and a save reset.

**Determinism.**
- The planetSystems ledger RNG is shared by strip, release and death (`release.ts:33,38,76`). Any new consumer that calls `draw(region)` shifts all later spawns. Life must use its own salted stream, as `RNG_SALT` does (`types.ts:15`).
- Event order: `region.events.on` handlers run synchronously inside `emit` (`src/engine/events.ts:25-33`). A life handler that emits events changes the order of `pending`. Keep life handlers read-only with respect to other emitters, or pin the order in a test.

**Frame-order contract (`docs/frame-order.md`).**
- A life visual or readout is a new step in a phase, not a new loop gate. Section 5 of the doc forbids gating on "a new frame arrived" and requires throttles in the callee (as `CensusPhase.systems` does at 1 Hz).
- Life events must be read after `EventsPhase.playEvents` (H3, section 4b). Any rule that reads `ctx.feedBatch` must be after `drainFeed`.
- The census counts (H12) are cross-frame and refreshed once per second. A life count in the HUD should follow the same pattern.

**Perf hot paths.**
- `stripSystem` (`strip.ts:23-111`) runs at 2 Hz. It builds a `CellGrid` over all massive bodies every tick, and sorts candidates per host. Its cost grows with the number of massive bodies and hosts.
- `rogueCount(region)` (`record.ts:49-56`) is O(n) and is called on every spawn (`release.ts:14`). A supernova that releases many planets at once makes this O(n * k).
- `countPlanets` at 1 Hz (`host.ts:11-28`) plus the LRU thrash risk above (512 entries).
- `planetMarks` and `pickPlanet` loop over visible stars every frame (`render/planetMarks.ts`, `render/pick.ts`).
- `Region.snapshot` clones `featureState`, `commandLog` and `pending` on every save (`region.ts:289-310`). `commandLog` is unbounded.
- `FrameData.events` grows with event rate. Feed throttles (`feed.ts:38-39`) only limit feed records, not raw events.

**Not verified here.** Rogue handlers (`rogueHandlers.ts`), `remnantLimits.ts` internals, the planet-count range in `generate.ts`, actual star counts at late run, and the speed cost of any of these. Each needs a measurement or a tests run before a re-pin decision.
