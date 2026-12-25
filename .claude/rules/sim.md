---
paths:
  - "src/{sim,engine,features,worker,save,systems,surface}/**"
  - "src/config.ts"
---

# Sim, worker and saves

## Threads

- The page runs the rAF loop, galaxy tracking, UI and rendering. `src/worker/client.ts` spawns `sim.worker.ts`, which owns a `SimHost` (`src/worker/simHost.ts`). If workers fail, an inline fallback runs on the main thread with no gravity helpers.
- `SimHost` steps the sim and posts `frame` messages: typed-column `FrameData` (`src/worker/protocol.ts`) in transferable buffers that the page recycles, plus events turned into feed records (`src/worker/feed.ts`).
- Gravity helper threads (`src/sim/gravityPool.ts`, `src/worker/gravityHelper.worker.ts`) share the Barnes-Hut tree over `SharedArrayBuffer` and need cross-origin isolation.

## Engine

- `Region.step` (`src/engine/region.ts`) runs: queued commands; `pre` systems; integration (`stepCosmic` in the cosmos box, plain leapfrog only in bare test regions) with `afterDrift` systems after the drift; `post` systems.
- Constants are `GAME_SIM` in `src/config.ts`: dt 1/30, G 3.3.
- Behaviour comes in features (`defineFeature`, `src/engine/feature.ts`): systems (phase, order, optional `rateHz`), forces, kinds, commands and settings. `createGameRegion` (`src/worker/gameRegion.ts`) assembles the cosmos list.
- Bodies are struct-of-arrays typed columns (`src/sim/bodies.ts`). The `Kind` enum must match `CORE_KINDS` in `src/engine/kinds.ts`.
- Gravity: `src/sim/autoGravity.ts` picks direct summation or Barnes-Hut; cosmos always uses the periodic tree.

## Cosmos (the one universe)

- A periodic expanding box. Positions are physical, stored velocities peculiar. a(t) and H(t) are pure functions of `epochTime` (`src/features/fate.ts`).
- Any distance or neighbour code must use the wrapped helpers: `wrapDelta` and `toNearestImage` in `src/sim/period.ts`, `nearImage` in `src/render/period.ts` on the page.
- Halos (`src/features/halos`): bound dark-matter grains are absorbed into analytic NFW halos, which exert a field force and ship in `FrameData.halos`.
- Galaxy model A (`GALAXY_A`) is the only galaxy model.
- Galaxy records (`src/features/galaxyRecords`): one per halo, keyed by halo uid, every 2 game-s. A stellar body belongs to the halo it sits deepest in (out to `GALAXY_RECORDS.reach`); established after 12 stars for 30 s, big at 80. A merger ends the lighter key and points it at the survivor (`successor`, `liveKeyOf`). The frame ships `frame.galaxies`; the page tracker does not read them.
- Rare worlds (LB-144, `src/systems/rareBirth.constants.ts`): moons clamped to a tenth of their planet, envelope planets to their host's share (`formation.ts`; the record's `ceiling`, `madeMass` for moon heat), a wide giant on a stream of its own, appended after the belts, and contact pairs (`contact.ts`). Read a host's planets through `effectiveSpec` with its ceiling. A rogue's `originBornAt` is for the page alone. A passing star tests `tearingX(planet.x)` (`strip.ts`), never `x` itself: past `STRIP.edgeX` it grows far slower than the orbit. A torn wide giant is left alone by every star and black hole for `ROGUE.wideShelter` seconds (`rogueHandlers.ts`).

## Impactors and things watched by the page

- A big scheduled hit lands on the step that folds its bin (`src/systems/foldStep.ts`). `src/worker/impactWatch.ts` derives the coming hits of one watched host as pacing data (frame fields `impactHost`, `impactStamp`, `impactCount`, `impactRows`, `impactHold`). The path is a parabola about the star ending on the target's drawn position (`src/systems/comet.ts`). The world clock stops 10 years before a hit on the armed slot and is capped at 1 yr/s (`IMPACT_WATCH`).
- `src/worker/sysTrips.ts` keeps real trips for one watched system (rules in `src/systems/civ/trips.ts`; `tripHost`, `tripStamp`, `tripCount`, `tripRows`).
- Pacing data (these, `setPace`, `watchWorld`) is never state: out of saves and digests.
- `src/surface`: the sim reads it. The sliced generators (`src/surface/slices.ts`, `worldSlices.ts`) run the same steps as the synchronous ones, byte for byte (`tests/world-slices.test.ts`). Drawing code only reads; painters may leave side notes (`markedLand.ts`), and the bytes stay the sim's.

## Determinism

- Sim randomness goes through `src/sim/rng.ts` (`Rng`, `hash32`), seeded from the world seed. Never `Math.random` or wall-clock time.
- `bodyStateHash` (`src/sim/stateHash.ts`) hashes 16 columns. `DEFAULT_GOLDEN` is the `SIM_FINGERPRINT` (`src/save/format.ts`).
- Determinism holds within one JavaScript engine: bun and Chrome round `exp`, `pow`, `sin`, `cos`, `log` differently. The goldens pin bun; compare headless with page only in early steps.

## Saves

- **No save compatibility is owed before publishing** (owner). Bump `RULES_VERSION` (`src/save/format.ts`) when saved state changes: a component added, removed or reshaped, a body column, a feature-state key, even when no golden moves. `tests/save-components.test.ts` pins the component names and body columns next to it.
- Write no migrations or back-fills. `isCurrentSave` takes only this `SAVE_FORMAT` and `RULES_VERSION`; any other save is not loaded, the start menu says so on its card, and the stored save is left as it is.
- Each save records `SIM_FINGERPRINT` and `RULES_VERSION`. A current save resumes strictly, and a component mismatch is refused.
- No kept universe is lost unasked: `commitSave` lets a save take only a free place, its own, or that of the one key the player gave up (`StartEnv.replaces`); otherwise it is not stored and the page says so. `src/save/begun.ts` carries the choice over a reload before the first save.
- A universe is shared as a file (`src/save/universeFile.ts`, Settings or the start menu). There are no share links.

## Budgets and speed

- `LIMITS`: 6,000 bodies and 2,500 dust; `ROGUE.maxActive`: 160 rogue planets. The bang sets the early peak (about 4,500); by 120 game-min a lambda run peaks at 4,600 to 5,260, and past that the cap is not measured.
- `GAME_SIM.theta` 1.4: rms force error 0.4 to 0.85%; 1.5 reaches 1% in crowded late cores.
- The sim worker, not drawing, limits speed. Each time window stays within about 10% of today's speed; only the owner grants an exception (galaxy model A's late-run cost, 1.34x after about 3 sim-hours, is accepted). After every big addition, look for what can be made faster. Measure with the `speed-gate` skill.

## Story: acts, rest, runs and the cradle

- Acts (`src/features/acts`, rules in `src/systems/acts`) are what the pilot does to worlds. `featureState.acts` is made by the first act, so a universe without one is bit-identical; rows are bounded, in the digest and the save, and ship in `FrameData.acts`. A command with a bad slot or cell is dropped; one that waits on a stopped clock is applied when it next runs.
- The seed is carried life (`LifeSlot.carried`, `src/systems/lifeCarried.ts`): every reader of life rungs and modes must keep the mark.
- Rest and `runTo` (`src/worker/tempo.ts`) are pacing data, never state. A run stops on its year, never passes an earlier hold, ends early when the awaited people rise or their world's life is lost, and stays arrived for the same year and world.
- The cradle (`src/features/acts/cradle.ts`) is pure: frame, seed and stage give the same star. It loosens by `CRADLE.stageAfter`. It forecasts scheduled hits, not a later merger or a dust grain falling into the star.
