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
- low, confirmed, L10-4+L16-9: HORIZON_S is never read; the forecast has no UI to gate (LB-31)
- low, confirmed, L10-5: Photo mode and time-lapse have no key, button or caller (LB-30)
- low, confirmed, L10-6: NIGHT_CITY_GLOW is a dead off-switch (LB-9)
- low, confirmed, L10-7: Two message entries have no emitter: starDies, coreQuiets
- low, confirmed, L10-10: Black-hole close-up keeps an unused shared instance
- low, confirmed, L10-11: Two sim events and three FrameStats fields are never read on the page
- low, confirmed, L10-12: Sim host writes into global WORLD and SMBH config objects
- low, confirmed, L08-10+L10-8: Kilonova key, copy and calendar entries have no producer (LB-34)
- low, confirmed, L08-11: "Runaway" story kind has no producer
- low, confirmed, L15-1: Planet-sheet and planets-lab labels do not match the classifier
- low, confirmed, L18-1: Pair-star orbit cache grows without a bound
- low, partly true, L18-3: Hole jet and wind timers never pruned for dead holes
- low, confirmed, L05-11: Dead generator outputs and surface paths (LB-65)
- low, partly true, L17-18: Raw colours and z-index values bypass the tokens

Refuted in the recheck, not bugs: L10-9 (About 40 exported names have no reference in src).
- low, confirmed (harness agent 2026-11-22): scripts/trace.ts reads galaxies() rows as uid/count, but the hook returns id/stars; the galaxy steps work only because selectGalaxy(undefined) falls back to the largest galaxy. Rename in trace.ts (after LB-81, which edits trace.ts).
- low, follow-up (LB-94): region.cosmic === null branches remain in dustCap, halos census, quasar, cosmosFeed, cosmosSeam, stellarEvolution depositTaken, capsAll and Region.step; only bare unit-test regions reach them. Removing them means rebasing those tests onto cosmos regions.
