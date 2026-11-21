---
id: LB-68
title: Planet and moon counts regenerate systems every second, bypassing the memo
kind: bug
status: done
priority: P2
size: S
area: [perf, planets]
depends: []
owner:
created: 2026-11-21
done: 2026-11-21 4746660
---
## Why

countPlanets and countMoons (src/systems/host.ts) call systemOfStar every second for every star, so they go through the 512-entry LRU only, while the habitability cache uses specMemo (cap 8,192). With 561 to 1,278 live stars the LRU thrashes, and the page regenerates about two systems per star per second (est.).

## Done when

- The counts use the memoised spec, or a cached count per star, and a timing test or measurement shows the per-second cost before and after.
- HUD counts are unchanged (trace and dev hooks).

## Notes

- Found by the real-time planets probe (tmp/planets-rt/probe.md, sections 1 and 9.4).
- Landed as 4746660. At 575 hosts: 2.27 ms per count pair before, 0.11 to 0.20 ms after, no regenerations once warm. The sim callers do not thrash at 575 hosts: strip made 5,859 calls with 39 misses in 60 game-s. 1,278 hosts was not measured; that is for LB-28.
