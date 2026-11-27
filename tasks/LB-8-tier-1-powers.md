---
id: LB-8
title: Tier-1 powers: deliver a comet, shield from impacts, nudge climate
kind: task
status: doing
priority: P1
size: M
area: [powers, ui]
depends: [LB-7]
owner: claude
created: 2026-11-21
done:
---
## Why

The owner wants a hand in the universe. Powers are earned by discovery, each shows an exact preview, and a universe where none is used plays exactly as it does today.

## Done when

- Three powers appear in the Codex or a hand panel, each with a preview, a cost, a visible button and a legend entry.
- The budget is earned by firsts and saved bodies, and it is never lost.
- Each power is a step-stamped command, so replays stay exact.
- A run with no power used is bit-identical to a run without the feature.

## Notes

- Source: plan page v2, "Your hand" tier 1. Decision: [docs/decisions.md](../docs/decisions.md) 2026-11-21 (powers).
- 2026-11-26 Design: [powers](../docs/design/2026-11-26-powers.md) (designer, read-only, no sim run). Comet, shield and climate as exact, draw-free rules; commands keyed by world-year (not step-stamped: a step is 26 h of wall time at 1 yr/s); RULES 13 with an identity migration; budget "sparks" earned on the page, spent in the sim. H1 to H12 are starting values until the P3 probe. Five owner questions in section 8; nothing is built until the owner has seen it.
- 2026-11-26 Owner answered the five questions (decisions.md, 2026-11-26 "Powers: your hand"): any rocky or icy world; comets may reset life on any body where a hit makes sense, including minds worlds (a civ with colonies migrates its capital; the hit world can be repopulated when safe); moons, gas giants and rogues take comets. Design round 2 running.
- 2026-11-26 P1 (pure, planets only), bit-identical: `src/systems/hand.ts` (`handOutcome` for comet, shield and climate on rocky and icy slots 0 to 7, `cometDepth`, the stalled-rung redraw, `scheduledHits`, `shieldLead`, `forecastOf`, outcome keys, `HAND_REFUSAL`), `handReset` in `systems/life.ts`, `HAND` in `src/config.ts`, `PlanetSpec.flux` read by `planetStateFor` (zone, warmth and greenhouse at a / sqrt(flux); tides and the reported orbit keep a), the climate word (signed nibble per slot, `climateStep`, `withClimateStep`, `fluxOfStep` by multiplication) through `effectivePlanet`, `effectiveSpec` (memo key traits + 65536 x climate), `slotStateOf`, `slotMode`, `summarizeStar` and `SlotFacts`, and `foldBins(..., shields)` with `ShieldRow` and `ShieldFold` (half-open window, `inShieldWindow`). Every caller passes 0 or null. Tests: `tests/hand-rules.test.ts`. Seam: a moon, a rogue, a giant, sub-Neptune or hot Jupiter, or a slot of 8 or more answers `notYet` for the comet; shield and climate answer `noTarget` for all of them (round 4: not offered on moons or rogues). Not built here although round 4's P1 row lists them: giant cloud scars and slot-8 crater marks (still `notYet`). Choices to confirm: a stripped, engulfed or never-formed slot is `gone`; a forming slot may be shielded (comet and climate refuse it); the air row has no mass floor (the table's); keys carry the slot's own trait and comet bits plus the class codes before and after, so another slot's flip is no miss; the design has no "air from your comet" bit. Left for P2/P4: `LIFE_CAUSE.hand`, the `readHost` (traits, climate) seen pair, `HostFacts.climate`, `record.hand` and `featureState.hand`, the civ seat branch, its cost 4 and key triple (appended to the comet key on seat worlds), the founding refusal, the catch-up misses, and the overlay and surface cache keys.
- 2026-11-26 P1m (pure, moons and rogues, nothing calls it yet): `src/systems/moons.ts` (composition by the snow line, mass, tidal heat, air, water, class and mode, the H25 candidate memo, the dark light and `rogueStateOf`, ladder caps at land and many-celled), `MOONS` (H22 to H28) in `src/config.ts`, `scripts/moonCensus.ts` (MODE=pure), `tests/moons-model.test.ts`. The reference moons land in their classes with NSSDCA values. The design's guesses changed in three places. First, `classify` freezes a dry rogue, so `rogueStateOf` reads it as barren. Second, a non-giant's moon with h at or above H23v is not volcanic: an icy one is an ocean, a rocky one takes the rocky rows. Third, the census differs from the design's counts (one light, all slots, zero age, per 1,000 systems). Sun-like: 32 surface moons (the design says 0.25 to 0.75) against 114 surface planets, and 398 ocean moons against 204 under-ice planets (the design says 710). Mixed IMF: 21 surface moons against 58 surface planets, and 389 ocean moons against 535 under-ice planets. Still open: the moon and rogue rows in `hand.ts` (after P1 lands) and the `top` rung argument for `stepLadder` and `stalled` in P2c.
- 2026-11-26 PARKED by the owner's redirect to the civilisation visuals (docs/decisions.md). Nothing of P2 is committed. The batch is seven patches on 1b56432 in the job tmp folder `merge2/` (m1-lb121, m2-p2a, m3-p2b, m4-p2c, m5-glue, m6-pins with RULES 12 -> 13, m7-tests); full suite 3,080 / 3 / 0 and LONG passed on m6. Unfinished and stopped mid-run: `hand2d/stage` (P2d, hand on moons, giants and rogues; first 12 tests passed, no patch yet) and `page4/stage` (P4 planet page, no patch; fold its hand bar into the new civ UI instead of resuming it).
- 2026-11-26 Gates so far (job tmp `gates2/logs`): civTune's gate misses on the BASE tree too (first contact median 57.3 min outside 40 to 55, seed 3 quiet floor 0.67), and MID and NEW read the same (57.6), so the batch moves nothing there; civHomes ran on seeds 1 to 3 (arms agree on the body hash, planet life digest and planet minds at every mark; of 34 starfaring home losses on seed 3, 59% had a seat candidate); lifetune, moon and hand logs exist but were not reported. Still owed before commit: the report of those logs, the speed runs (P1 equal-state and BASE against NEW), full suite and LONG on the final tree.
- 2026-11-26 P2 LANDED as one commit (291a0c5) on top of the camera and font commits: full suite 3,098 / 3 / 0, build, LONG on the batch, browser boot fresh and a tolerant resume of a rules-12 save with no page errors. RULES_VERSION 13. OWED: the speed gate (speedLock, one tracked seed with a noise arm, plus P1's equal-state check 7b1ea66 vs fb1e3a7) before more sim work stacks on it. Not built: P2d (hand on moons, giants, rogues) and the hand UI, which folds into the new civ card (LB-124).
- 2026-11-27 The hand UI is built for planets (see the commit "your powers on the World tab"): budget, earning, previews, refusals, climate on the page. Still owed: the speed gate for the powers batch; P2d (moons, giants, rogues); marks; a browser pass over the refusals and the planet change after a power lands; the earning rate against 17 Story firsts.
