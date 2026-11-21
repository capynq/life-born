---
id: LB-5
title: Clock: world time inside a step, scale set by focus
kind: task
status: next
priority: P1
size: L
area: [clock, sim, ui]
depends: [LB-2]
owner:
created: 2026-11-21
done:
---
## Why

The owner decided the clock follows what is alive at the focus: about 1 Myr/s for galaxies, about 1 kyr/s for a galaxy with spreading civilisations, about 1 yr/s for a civilisation world in focus, and a slowdown to years at a saved civilisation turning point. Today the worker clamps speed to 0 to 64x, and one sim step is about 92,600 years.

## Done when

- An optional absolute world-year key on StampedCommand, sorted in applyDueCommands. SAVE_FORMAT stays 1.
- Autosave, the toast speed gate, the skip ETA and the galaxy "established" age (30 sim-s) work at world focus.
- Orbits and spin in the close-up run on a world clock for visuals; picks stay on epochTime.
- The HUD focus line says what one second means right now.
- A choice saved at years per second replays exactly (a resume test).

## Notes

- Source: [clock probe](../docs/design/2026-11-21-clock-probe.md) and plan page v2, "The clock".
- Decision: [docs/decisions.md](../docs/decisions.md) 2026-11-21 (clock rule).
