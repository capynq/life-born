---
id: LB-59
title: Same seed, different universe in the browser: find the real cause
kind: bug
status: doing
priority: P3
size: S
area: [sim, tools]
depends: []
owner: orchestrator
created: 2026-11-21
done:
---
## Why

The owner reported that the same seed gives a different universe in the browser (W-18). It was blamed on the bang being stamped at the Space-press step, but LB-4 disproved that: headless bangs after 0 to 1,800 pre-bang steps give the same hash, and in the browser Space at 1.4 s and 8.4 s gave the same universe over 118 matched frames.

## Done when

- The cause is found and named, or the report is shown to come from something other than the sim (for example galaxy names, which depend on page-side tracker timing and speed).
- If it is the sim, a fix keeps every golden, or joins the physics re-pin.

## Notes

- Unchecked candidates: the owner's URL params or build, galaxy and tracker timing, and the gravity pool's wall-clock deadlines (src/sim/gravityPool.ts). The dev hook frameInfo() (68b0997) lines up runs step for step.
