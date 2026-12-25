---
id: LB-53
title: Selected planet keeps its orbit bright; star size follows mass in the live view
kind: task
status: backlog
priority: P3
size: M
area: [ui, planets]
depends: []
owner:
created: 2026-11-21
done:
---
## Why

The system view has no per-planet selection, so the selected planet's orbit does not stand out. The bigger-star-by-mass rule reaches only the lab and bench drawings.

## Done when

- Selecting a planet keeps its orbit bright in the live system view.
- Star size follows mass in the live view, not only in the labs.

## Notes

- Source: morning questions file, "What the agents flagged" (E16, partly done).
- 2026-12-24 Both halves checked. Star size by mass in the live view is there (`starSize.ts`, `starDisc.ts`). The chosen planet's orbit is a whole, lighter line all round, still darker than a world: in the LB-131 patch, not landed yet. This task can close when that patch lands.
