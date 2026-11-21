---
id: LB-2
title: Ground layer: shared habitability rule and ageing starlight
kind: task
status: done
priority: P0
size: M
area: [systems, life]
depends: []
owner:
created: 2026-11-21
done: 2026-11-21 7f3bea0
---
## Why

Life and colonies need one habitability rule that the sim and the page share, and starlight that ages. ground-1 moved the predicate into src/systems/habitability.ts and ground-2 added ageing.

## Done when

- One habitability rule in src/systems/habitability.ts serves every page reader (d1196ff, a pure move).
- Host light ages with the star: L0 (1 + 0.93 f), giants up to about 100x, white dwarfs fading (7f3bea0).
- The zone ring, planet dots, card, strip, HUD count, close-up and galaxy summaries all read aged light.
- Habitable counts re-measured, birth light against aged: seed 1 63 -> 55 (900 s) and 113 -> 103 (1,800 s); seed 7 64 -> 65 and 132 -> 132.
- An in-page shot shows a card whose verdict changed with age.

## Notes

- Source: plan page v2, build order item 4; woolly plan, "ground-2 hand-back".
- Measurements: [plan checks](../docs/design/2026-11-21-plan-checks.md) Q2 and Q3; [civilisation gaps](../docs/design/2026-11-20-civilisation-gaps.md).
- The page-vs-headless star id difference is covered by LB-4.
- The per-world habitability history moved to LB-7.
- White-dwarf hosts are still never habitable; the standalone preview in planetSystem stays at birth light by design.
