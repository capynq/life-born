---
id: LB-74
title: HUD age keeps advancing while the game is paused
kind: task
status: done
priority: P3
size: S
area: [ui]
depends: []
owner:
created: 2026-11-22
done: 2026-11-26 5dc5f72
---
## Why

While building the LB-57 trace fix, the browser agent saw the HUD AGE and era digits keep advancing, about 1 Myr per 250 ms at speed 16, while the pill showed PAUSED. It did not check `__lifeborn.frameInfo().steps`, so it is unknown whether the sim keeps stepping or the page extrapolates the displayed time. Either is a bug: a paused universe should look frozen.

## Done when

- `frameInfo().steps` and the HUD AGE text are read over 2 s while paused at speed 16. The cause is named: sim stepping, or page-side time extrapolation.
- While paused, the HUD age stays still, and a unit or browser check covers it.

## Notes

- Seen in a trace run on e94e405 under load average 20-24 (tmp/browser, LB-57 round 2).
- 2026-11-26 bugs27: read in headless Chrome (seed 7, speed 16, years-per-second picks 1, 1000, 1e6, 1.8e8, also with 24 busy loops on 10 cores). `frameInfo().steps` stops within one frame of the pause (for example 3944 and no change over the next 3 s) and the HUD age text and `data-age-seconds` hold from the first HUD write after the pause. The page does not extrapolate the age (`worldSecondsOf` reads the latest frame only). Cause of the old sighting: the worker finishes the steps already in flight after the pause command (about 0.3 game-s, 1 Myr at speed 16), and the HUD's 250 ms throttle shows them late, so the digits kept moving for a moment. Fix: `PausedReading` (`src/app/pausedReading.ts`) in `HudPhase` latches the age last shown while running and holds it while paused (a page that starts paused reads through). Test: `tests/paused-reading.test.ts`. Ready for review.
