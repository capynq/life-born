---
id: LB-74
title: HUD age keeps advancing while the game is paused
kind: task
status: doing
priority: P3
size: S
area: [ui]
depends: []
owner: claude
created: 2026-11-22
done:
---
## Why

While building the LB-57 trace fix, the browser agent saw the HUD AGE and era digits keep advancing, about 1 Myr per 250 ms at speed 16, while the pill showed PAUSED. It did not check `__lifeborn.frameInfo().steps`, so it is unknown whether the sim keeps stepping or the page extrapolates the displayed time. Either is a bug: a paused universe should look frozen.

## Done when

- `frameInfo().steps` and the HUD AGE text are read over 2 s while paused at speed 16. The cause is named: sim stepping, or page-side time extrapolation.
- While paused, the HUD age stays still, and a unit or browser check covers it.

## Notes

- Seen in a trace run on e94e405 under load average 20-24 (tmp/browser, LB-57 round 2).
