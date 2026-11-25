---
id: LB-118
title: Clock: pick years per second in the bottom panel
kind: task
status: backlog
priority: P1
size: M
area: [clock, ui]
depends: []
owner:
created: 2026-11-25
done:
---
## Why

Owner (2026-11-25, answering the LB-9 design): "Let's just reconfigure timeline UI and behaviour, so we just select X years per second, as it works in most space simulators, not some abstract multiplier in our bottom panel." Decision in docs/decisions.md 2026-11-25. The LB-5 machinery (world-year key, setPace, VisualClock, FrameClock sparse path) already runs any rate; the focus-driven PaceControl slowdown is superseded.

## Done when

- The bottom panel steps through year rates and says them ("1 SEC = 1 YEAR" up to today's 64x); decade stops from 1 yr/s to 100 kyr/s, then today's stops; the default equals today's 1x; the top equals today's 64x. Keys and the slider work as today.
- Rate = speed x pace scale, so the worker contract and the save shape do not change (check setPace takes any scale, not only the four rungs).
- Focus-driven slowing in PaceControl is removed (the rung= dev param may stay for tests). An open ask will hold at 1 yr/s (LB-9 builds the ask; leave the hook).
- A short design note first (docs/design), then one builder; pins moved on purpose and listed (CONTROLS hash and count, focus-line, pace, trace labels).

## Notes
