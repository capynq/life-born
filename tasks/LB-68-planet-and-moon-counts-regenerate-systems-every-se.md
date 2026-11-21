---
id: LB-68
title: Planet and moon counts regenerate systems every second, bypassing the memo
kind: bug
status: doing
priority: P2
size: S
area: [perf, planets]
depends: []
owner: orchestrator
created: 2026-11-21
done:
---
## Why

countPlanets and countMoons (src/systems/host.ts) call systemOfStar every second for every star, so they go through the 512-entry LRU only, while the habitability cache uses specMemo (cap 8,192). With 561 to 1,278 live stars the LRU thrashes, and the page regenerates about two systems per star per second (est.).

## Done when

- The counts use the memoised spec, or a cached count per star, and a timing test or measurement shows the per-second cost before and after.
- HUD counts are unchanged (trace and dev hooks).

## Notes

- Found by the real-time planets probe (tmp/planets-rt/probe.md, sections 1 and 9.4).
