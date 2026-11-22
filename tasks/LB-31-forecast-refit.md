---
id: LB-31
title: Refit the encounter forecast and turn it on
kind: task
status: backlog
priority: P2
size: M
area: [galaxies, forecast]
depends: [LB-6]
owner:
created: 2026-11-21
done:
---
## Why

The encounter forecast ships inert (HORIZON_S = 0). Held-out pooled precision and recall were 38 of 67 at 1 min, 58 of 61 at 2 min, 74 of 44 at 5 min and 84 of 30 at 10 min.

## Done when

- The forecast is refit on the model after the physics batch, with more seeds.
- The longest horizon is enabled when pooled precision is at least 70% and no seed is below about 60%.
- The forecast line shows on the galaxy card.

## Notes

- Source: woolly plan, "B2 forecasts". The owner may override the 600 s horizon.
- 2026-11-22 swarm audit: L10-4+L16-9 in LB-88.

- Parked code (kept, LB-88): see the notes in LB-88 for what stays in src until this task wires it.

- Code kept for this task (LB-88): HORIZON_S in src/galaxies/forecastTypes.ts is read only by a test; gate the UI on it here.
