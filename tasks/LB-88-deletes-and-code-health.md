---
id: LB-88
title: Deletes and code health
kind: task
status: backlog
priority: P2
size: S
area: [code]
depends: []
owner:
created: 2026-11-22
done:
---
## Why
Batch H of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: The forecast horizon is never read, photo mode and time-lapse have no button, kilonova keys have no producer, about 40 exports are unused, and a few caches grow without bound.

## Done when
- Each unwired feature is either filed as a task or deleted, and the caches are bounded.
- Rule: One commit, no behaviour change.
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: one commit.

Items (severity, recheck verdict, audit id):
- low, confirmed, L10-4+L16-9: HORIZON_S is never read; the forecast has no UI to gate (LB-31) Outcome: kept for LB-31 (code parked in forecastTypes.ts).
- low, confirmed, L10-5: Photo mode and time-lapse have no key, button or caller (LB-30) Outcome: kept for LB-30 (code parked in ui/photoMode.ts and galaxies/timelapse.ts).
- low, confirmed, L10-6: NIGHT_CITY_GLOW is a dead off-switch (LB-9) Outcome: fixed, constant removed (no reader; the default path stays).
- low, confirmed, L10-7: Two message entries have no emitter: starDies, coreQuiets Outcome: fixed, starDies and coreQuiets entries removed.
- low, confirmed, L10-10: Black-hole close-up keeps an unused shared instance Outcome: skipped, in the seamless-zoom batch.
- low, confirmed, L10-11: Two sim events and three FrameStats fields are never read on the page Outcome: partly fixed, busyMs and steps dropped from FrameStats (no reader). Parked for the events: inflationEnd is consumed inside the sim (halos), and the other raw events feed toFeedRecords.
- low, confirmed, L10-12: Sim host writes into global WORLD and SMBH config objects Outcome: parked, 13 WORLD and SMBH reads across 8 files; threading them through createGameRegion is not a pure refactor.
- low, confirmed, L08-10+L10-8: Kilonova key, copy and calendar entries have no producer (LB-34) Outcome: kept for LB-34 (copy and calendar entry stay until the event exists).
- low, confirmed, L08-11: "Runaway" story kind has no producer Outcome: fixed, runaway story kind and its STORY_LINE line removed; yourStarRunaway stays for pairSplit.
- low, confirmed, L15-1: Planet-sheet and planets-lab labels do not match the classifier Outcome: fixed, planet-sheet and planets-lab labels use sampleClassOf (planetState classifier); samples unchanged.
- low, confirmed, L18-1: Pair-star orbit cache grows without a bound Outcome: fixed, orbit cache bounded at LRU_CAPACITY (512); orbitOf is pure, so output is unchanged.
- low, partly true, L18-3: Hole jet and wind timers never pruned for dead holes Outcome: fixed, jet and wind timers drop a lost hole on holesMerged, after toFeedRecords; body ids are never reused.
- low, confirmed, L05-11: Dead generator outputs and surface paths (LB-65) Outcome: skipped, in the seamless-zoom batch.
- low, partly true, L17-18: Raw colours and z-index values bypass the tokens Outcome: fixed, exact-match colours and z-index 1 and 2 moved to tokens (--accent, --border, --ink-strong, --z-canvas, new --z-lift); near-miss greys left alone so pixels do not move.

Refuted in the recheck, not bugs: L10-9 (About 40 exported names have no reference in src).
- low, confirmed (harness agent 2026-11-22): scripts/trace.ts reads galaxies() rows as uid/count, but the hook returns id/stars; the galaxy steps work only because selectGalaxy(undefined) falls back to the largest galaxy. Rename in trace.ts (after LB-81, which edits trace.ts).
- low, follow-up (LB-94): region.cosmic === null branches remain in dustCap, halos census, quasar, cosmosFeed, cosmosSeam, stellarEvolution depositTaken, capsAll and Region.step; only bare unit-test regions reach them. Removing them means rebasing those tests onto cosmos regions.
- 2026-11-22 evening fix round: trace.ts field names, L10-10, L05-11 (FX-D) and the cosmic-null branches (FX-S). L10-12 stays: simHost.ts Object.assign(WORLD) (the SMBH half is already gone). Kept on purpose: forecast horizon (LB-31), photo mode and time-lapse (LB-30), kilonova (LB-34).
- Fix round 2026-11-23 (verify: full 2,308 / 3 skip / 1 text pin fixed and rerun; LONG 5/0; build OK; 0/2/6 hashes equal): 2b0e3a0 trace galaxy fields and closeHole helpers; L05-11 moot. Still open: region.cosmic === null branches (changes ~30 bare-region tests; do with a cosmic-region test helper), L10-12.
