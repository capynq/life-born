> Advisory report (2026-11-21): four measured checks behind the life and colony plan (planet records, habitability inputs, temperatures, planets per system). Its figures are advisor measurements that need re-checking. Paths like `tmp/...` name job scratch files that are not in the repo.

# Life-Born read-only checks (HEAD of main, 2026-11-21)

Scope: read-only on the repo. Nothing in `the life-born repo` was edited, and no server was started. Scratch files are in `tmp/gameplan/x4/`. Line numbers below were re-read in this session. "Read" means the code was read; "run" means it was executed.

## Q1. Does a star's planet-system record follow it into its remnant?

Record model: `SystemRecord` is keyed by body id in the `planetSystems` component (`src/features/planetSystems/types.ts:19-27`). `sysId` is the star whose `systemOfStar(seed, sysId)` gives the planets (`record.ts:75-82`). Planet index is the index in that spec, so `sysId` plus index is stable as long as `sysId` is.

Key engine fact: `Region.removeBody` deletes the id's row from every component table (`src/engine/region.ts:177-184`). Any record written to the removed id is lost, and a record moves only if it is copied to a new id before or after removal.

| Case | Who writes | Remnant id record | Planets keep sysId and index? |
|---|---|---|---|
| Single star → white dwarf | `stellarEvolution.ts:165` removes the star (its record is captured at 163). `noteStarDeath` (`stellarEvolution.ts:192`, branch `events.ts:34-50`) does `setRecord(remnantId, {...record, cut})` at `events.ts:49`. | YES: copied to the WD id. `sysId`, `mask` and `hidden` carry over, `cut` is raised by `engulfX`. | Yes. Planets are not released; they keep sysId and index (`events.ts:44-49`). The WD is a host (`systems/lost.ts:16-18`). |
| Single star → neutron star or black hole | Same removal at 165, then `noteStarDeath` non-WD branch: `releaseAll(host, 'supernova', ...)` (`events.ts:41`). | NO. No record on the remnant id. | Planets become rogues: `release.ts:59` writes `{sysId: <original>, rogueIdx: planet.index}` on a new rogue planet id. Planets that do not become rogues are destroyed. Each release emits `planetStripped` (`release.ts:81`). |
| Pair: white dwarf component (`pairWhiteDwarf`, `stellarEvolution.ts:320`) | `noteStarDeath(host, id, WD)` at `stellarEvolution.ts:357`. The remnant id is the same `id`. | Same id: record stays and `cut` is raised. | Yes. |
| Pair: supernova component (`pairSupernova`, `stellarEvolution.ts:239`) | `noteStarDeath(host, id, remnantId, kind)` at `stellarEvolution.ts:297`, then `retireSystem(id)` at `stellarEvolution.ts:298`. | NO. The body `id` persists as the surviving star (`stage='single'`, `deadB=true`), and the new remnant `remnantId` has no record. | The non-WD branch releases planets as rogues with `sysId` kept (as above). Then `retireSystem(id)` (`record.ts:98-103`, sets `mask=0xffffffff`) marks the surviving star's record fully lost. So the survivor keeps no planets, and the dying side's planets become rogues or are destroyed. |
| Star-star merger (`accretion.ts:283-305`, `events.ts:13-32`) | Both bodies are removed at `accretion.ts:295-296`. Heavy and light host records are captured earlier (`accretion.ts:286-287`). `noteStarStarMerger`: if the remnant is a Star, the heavy record is copied to the remnant id with `rogueIdx=NO_ROGUE` (`events.ts:23-26`), and the light star's planets are released as merger rogues with `guard=remnantId` (`events.ts:28`). If the remnant is not a Star, both systems are released (`events.ts:29-31`). | Star remnant: YES, the heavy record is copied (same `sysId`, `mask`, `cut`). Otherwise NO. | Heavy planets keep sysId and index when the remnant is a Star. Light planets become rogues with `sysId` kept. |
| Remnant collapse, NS to BH (`remnantLimits.ts:85-99`) | `retireSystem(id)` at 93, then `region.removeBody(index)` at 94, then `addBody` for the BH at 95. | NO. | NO. `retireSystem` writes the mask, and `removeBody` deletes the row right after (`region.ts:177-184`), so the write is lost. No record is created, no `planetStripped` or rogue is emitted, and the planets vanish silently. `remnantCollapsed` is emitted (line 98). |

Also check: WD explosion by the remnant limit (`remnantLimits.ts:69-83`, `explode`) calls `retireSystem` (78) before `removeBody` (79), so the same silent loss applies to those planets. This is an inference from reading, not a run.

New stars: `noteStarBorn` (`events.ts:9-11`, wired at `index.ts:21-26`) gives each new star `{sysId: id, mask: 0, cut: 0, rogueIdx: NO_ROGUE}`.

Code that writes records: `events.ts` (merger, death), `release.ts` (rogue spawn, via `setRecord` at 59), `record.ts` (`retireSystem`, `markScorched`, `hideOrbits`), `strip.ts:105` (mask bits on a pass), `remnantLimits.ts` (through `retireSystem`), `stellarEvolution.ts` (through `noteStarDeath`/`retireSystem`).

Read, not run. The remnant-limit silent-loss point follows from the `removeBody` ordering. A short run with a WD over the limit would confirm it.

## Q2. Can the habitability rule run in the worker?

Short answer: yes. The predicate chain is DOM-free, and it reads only the world seed, the frame's body and pair columns, and the record columns. The page-only parts are timers and camera state.

Functions the page uses (inputs and imports):

1. `planetStateFor(p, light)`, `src/systems/classify.ts:42-49`. Inputs: a planet spec and a `StarLight`. Computes `aAU`, `tempK` (`T_EQ_K*lum^0.25/sqrt(aAU)`, plus `GREENHOUSE_BOOST_K` for greenhouse), `inHabitableZone` (`aAU` in `[hzInnerAU, hzOuterAU]`) and `cls` via `classify` (`:51-86`). Imports: `constants`, `binary` (`systemLight`), `star`, `types`. Pure, no DOM.
2. `lightOfLum(lum)`, `classify.ts:26-40`. Pure.
3. `planetState(p, gameMass)`, `classify.ts:18-20`. Single star light only. Used only by `src/bench/systemsLab.ts` and `closeupLab.ts`, not by the page.
4. `habitabilityLight(mass, pair)`, `src/render/planetOverlay.ts:66-69`. Pair null: `starLight(mass)` (the body's game mass). Pair present: `lightOfLum(pair.lum)`. Imports: `systems` index, `render` helpers. DOM-free (the import of `ui/onboarding` is `import type`, `planetOverlay.ts:3`).
5. Companion light, the pair path:
   - `pairAt(seed, view, index, starId)`, `src/systems/pairDisplay.ts:84-89`. Input: frame columns `pairStage`, `pairMassA`, `pairMassB`, `pairSep` (set in `src/worker/frameData.ts:106-119` from the worker's binary component). Also `seed` and `starId`.
   - `pairDisplayOf`, `pairDisplay.ts:55-75`. Uses `regimeOf` and `orbitOf` from `seed` and `starId` (`binary.ts:91-125`, cached at `pairDisplay.ts:43-53`) and `systemLight(mA, mB, regime, stage)` (`binary.ts:162-168`: the companion adds light only in the close regime, and never in stage `single`).
   - `pairKeepsPlanet(pair, p)`, `pairDisplay.ts:96-98`, uses `stableRange` (`binary.ts:145-150`).
   - Imports: `config` (`TDE`), `drawn`, `kepler`, `binary`, `constants`, `star`. All DOM-free.
   - Page-only inputs: none in the pair light itself. It needs the frame's pair columns, which the worker already produces. The pair light could be computed in the worker from the binary component directly.
6. `summarizeSystem(spec, mass, mask, cut, pair)`, `planetOverlay.ts:82-102`. Uses `lostCause` (`systems/lost.ts:33-41`), `pairKeepsPlanet`, `planetStateFor` and `isHabitable`. DOM-free.
7. `summarizeStar(seed, sysId, mass, mask, cut, pair)`, `planetOverlay.ts:119-121`. Uses `memoSpec` (`:104-117`, Map cap 8192 keyed by `sysId` and seed, page-only memo) over `systemOfStar`. The memo is a cache, not logic.
8. `isHabitable(state)`, `planetOverlay.ts:62-64`: `inHabitableZone && cls in {ocean, temperate}`. Pure predicate, no inputs beyond the state.
9. `HabitabilityCache`, `planetOverlay.ts:133-227`. `refresh(frame, nowMs, force)` (`:152-194`) is wall-clock throttled (`HABITABILITY_INTERVAL_MS = 1000`, `:9`). It reads `kind`, `id`, `mass`, `sysId`, `sysMask`, `sysCut` and pair columns, and calls `summarize`. It is a page cache, but its content is a pure function of the frame. `candidates` and `worlds` (`:196-226`) are frame plus cache reads.
   - Page-only: the wall-clock throttle, and `nowMs`.
10. `HabitableHold`, `planetOverlay.ts:47-60`. A 10 s wall-clock hold (`HABITABLE_HOLD_MS`, `:47`). Page-only. Used for the Next key's availability (`src/app/hudWiring.ts:100`, `src/app/phases/censusPhase.ts:73-75`). It is a UI hold, not part of the predicate.
11. `WorldCycle`, `planetOverlay.ts:254-275`. Visited set and nearest pick by camera position. Page-only state.
12. `NextWorld` (`src/app/nextWorld.ts`). `candidatesOf` calls `habitability.refresh(frame, now, true)` and `worlds` (`:80-89`). `choose` uses the camera and the current selection (`:91-95`). `reportArrival` calls `isHabitable(worldStateOf(...))` at `:111`, with `hostLightOf` (`worldLookup.ts:61`, `habitabilityLight` on frame mass and pair). Imports `nearImage` from `render/period`, camera and close-up. Page-only logic (camera and flights).
13. Planet strip, `src/ui/planetStrip.ts:108-113` (`habitableMark`, `isHabitable` at 112). Input: `PlanetState` from `worldStateOf`. Pure predicate plus UI.
14. Card, `src/ui/describePlanet.ts:89-91` (`zoneLabel`) and `:128` (count of habitable states). Input: `PlanetState` list. Pure.
15. Render, `src/render/planetSystem.ts:150-170` (`isHabitable` for the visibility flag), `src/render/sceneSystems.ts:108` (`habitabilityLight(mass, pair)`), `src/render/closeSceneBuild.ts:42` and `closeSceneDraw.ts:91` (`habitabilityOf(planet, mass, pair)`). Page render.
16. Save, `src/app/persistWiring.ts:86` (`habitability.get(id).habitable > 0`) and `src/save/persist.ts:157-173` (per-star habitable count in the save record). Page-side, using the cache.
17. Galaxy measure, `src/galaxies/measure.ts:140` (`summarizeSystem(...).habitable`). Page-side.
18. Dev hooks, `src/dev/hooks.ts:346`. Dev only.

Verdict: the predicate `isHabitable(planetStateFor(p, habitabilityLight(mass, pair)))` plus `lostCause` and `pairKeepsPlanet` is pure and imports only sim-free modules (`systems/*`, `config`). It could be moved to a DOM-free module and imported by the worker. The Hold, the cache throttle, the visited cycle and camera position stay on the page.

Inputs a shared `habitableNow(...)` would need:
- `worldSeed` (the region already has `region.seed`);
- `starId` (the body id, for the orbit and regime);
- `mass` (the body's game mass);
- the pair stage, `mA`, `mB` and `sep` (the worker has these in `pairFrameOf`, `frameData.ts:106-119`);
- `sysId`, `sysMask` and `sysCut` (the record, `frameData.ts:133-135`);
- per planet: `systemOfStar(seed, sysId)` (pure).

Output: per-planet `isHabitable`, or a per-system count plus the best index. The worker could compute `habitable` directly from its own binary and record components, and the page could then drop its per-second recompute.

Not verified by running: that the worker already has exactly the same pair columns the page uses. The code shows they come from the same `fillFrame` path (`frameData.ts:94-136`).

## Q3. The X-4 check: "habitable" worlds at HEAD

Method (run): `x4/habit.ts` in `tmp/gameplan/x4/`.
- Region from `createGameRegion` (`src/worker/gameRegion.ts:55`) with the boot defaults (`src/save/boot.ts:10-22`: binaries, halos, smbh, `keepBirthMass`, `envelopeEscapes`, `cosmos: true`, `fate: 'lambda'`, `galaxy: 'classic'`). `threads: 0`. Bang via `region.enqueue({type:'bang'})`, as `profileRun` does (`src/bench/profileRun.ts:88-90`).
- Frames built with `allocateFrame` and `fillFrame` (`src/worker/frameData.ts:71`, `:94`), the same path `SimHost.snapshot` uses. This gives the page's pair columns and record columns.
- Per live Star: `hostSystemId`, `hostMask`, `hostCut` (`systems/lost.ts:20-31`), `systemOfStar`, `pairAt` (includes the companion light), `habitabilityLight`, `planetStateFor`, `isHabitable`. Lost planets and planets not kept by the pair are excluded, as in `summarizeSystem`.
- Cross-check: `summarizeStar` (the page's function) per star. Mismatches: 0 at every mark.
- Approximations: none in the light path, since it is the page's own functions and frame columns. Differences from the live page: the page refreshes its cache about once a second, and the frame is taken at the mark without the page's pacing. The planet counts are instantaneous.

Run details: seed 1 and seed 7 ran in parallel in one foreground call, both finishing well under 10 minutes. Probe: 30 sim-s took about 2.5 s wall (includes startup). Exact wall times are not recorded per run.

Results (habitable = page's `isHabitable`: in zone and class ocean or temperate):

| Seed, sim-s | Live stars | Stars with generated planets | Stars with live planets | Live planets | Planets in HZ | Habitable (ocean / temperate) | Habitable on paired stars | Habitable below 273 K | Temperate below 273 K |
|---|---|---|---|---|---|---|---|---|---|
| 1, 900 | 561 | 480 | 460 | 1846 | 175 | 63 (22 / 41) | 31 | 47 of 63 | 31 of 41 |
| 1, 1800 | 1091 | 925 | 888 | 3431 | 312 | 113 (30 / 83) | 40 | 90 of 113 | 67 of 83 |
| 7, 900 | 596 | 510 | 497 | 1995 | 181 | 64 (24 / 40) | 25 | 50 of 64 | 30 of 40 |
| 7, 1800 | 1278 | 1099 | 1071 | 3958 | 368 | 132 (43 / 89) | 56 | 98 of 132 | 62 of 89 |

Temperature distribution (`tempK`, equilibrium estimate from `planetStateFor`, not corrected for albedo or greenhouse here):

| Seed, sim-s | Set | min K (°C) | median K (°C) | max K (°C) |
|---|---|---|---|---|
| 1, 900 | habitable (63) | 238 (-35.2) | 264.1 (-9.0) | 284.8 (11.6) |
| 1, 900 | temperate (41) | 238 (-35.2) | 257.5 (-15.6) | 284.8 (11.6) |
| 1, 1800 | habitable (113) | 238.1 (-35.1) | 257.5 (-15.7) | 284.8 (11.6) |
| 1, 1800 | temperate (83) | 238.1 (-35.1) | 256.8 (-16.3) | 284.8 (11.6) |
| 7, 900 | habitable (64) | 237.8 (-35.3) | 256.2 (-16.9) | 285.0 (11.9) |
| 7, 900 | temperate (40) | 238.1 (-35.0) | 256.2 (-16.9) | 285.0 (11.8) |
| 7, 1800 | habitable (132) | 237.6 (-35.5) | 257.2 (-16.0) | 285.1 (11.9) |
| 7, 1800 | temperate (89) | 238.8 (-34.4) | 262.4 (-10.8) | 285.1 (11.9) |

Note on the bounds (derived analytically, consistent with the data): the zone is defined in luminosity-scaled AU, so the equilibrium temperature at the outer edge is `278/sqrt(1.37)` = 237.5 K, and at the inner edge `278/sqrt(0.95)` = 285.2 K, for any star. So the page's "habitable" window spans about 237.5 to 285 K by construction. The roughly half below 273 K is a consequence of how the zone is defined, not a sim fault. `isHabitable` does not check temperature.

Caveat: the page's `tempK` for ocean and temperate worlds is the no-greenhouse equilibrium value, so the low end is the outer HZ edge, not a computed surface temperature.

## Q4. Planets per system and the LRU

- `src/systems/generate.ts:69-72`: with probability 0.15 a system has 0 planets (`EMPTY_CHANCE`, line 9). Otherwise the count is `pickWeighted([2,4,8,12,12,8,4,2]) + 1` (line 10 and 72), so 1 to 8 planets. Approximate probabilities (derived from the weights): 1: 3.3%, 2: 6.5%, 3: 13.1%, 4: 19.6%, 5: 19.6%, 6: 13.1%, 7: 6.5%, 8: 3.3%, 0: 15%.
- LRU: `generateSystem` (`generate.ts:42-58`) is a Map LRU keyed by system seed, evicting the oldest entry when `size > LRU_CAPACITY`. `LRU_CAPACITY = 512` (`src/systems/constants.ts:8`).
- Live stars (run): seed 1: 561 at 900 s, 1091 at 1800 s. Seed 7: 596 at 900 s, 1278 at 1800 s. All four exceed 512. The LRU counts distinct system seeds generated, not live stars. Each live star needs one entry, and some dead stars' entries may also still be present, so it can only be fuller than the live count.
- Inference, not measured: a full pass over more than 512 keys in insertion order evicts each key before it is reused, so the cache can miss on every call during such a pass. The page's own `memoSpec` (cap 8192, `planetOverlay.ts:111`) absorbs most page reads, so the effect is probably limited to the sim-side and other callers. Not timed.

## Estimates and gaps

- Q1 silent-loss points (remnant limits, NS to BH collapse) come from reading the `removeBody` ordering. They were not run.
- Q2 is a code read. The claim that the worker already has the same pair columns is from `fillFrame`. Not run through a live worker.
- Q3 used `createGameRegion` with boot defaults, not `SimHost`, and frames from `fillFrame` directly. Otherwise the functions and columns are the page's.
- Q4 LRU pressure effect: inference only.
