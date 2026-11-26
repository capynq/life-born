---
id: LB-17
title: Big Rip finale: keep the torn galaxy in view
kind: task
status: done
priority: P2
size: M
area: [camera, endings]
depends: [LB-16]
owner:
created: 2026-11-21
done: 2026-11-26 01d2e27
---
## Why

In the last seconds of a rip the framing starts at the box floor, holdPeriodFloor snaps the zoom back, and stars leave the frame, so the screen is an empty void. The tour galaxy follow also disables AutoFrame.

## Done when

- The finale frames the biggest galaxy at galaxy zoom, follows the members centroid, and zooms out as they spread to the floor.
- In a rip run, stars stay in view to the end, and rip streaks are visible at framing zoom (they paint 278 to 400 pixels a frame but barely show).
- The trace is identical outside the finale.

## Notes

- Source: woolly plan, "Rip camera" and the E2a hand-back ("rip last seconds are an empty void"). Planned as the camera batch.
- 2026-11-22 swarm audit: L19-3 in LB-80.
- 2026-11-26 (cam16-c): at the start of a rip finale `FinaleController` latches the biggest galaxy's members (`RipFrame`, `src/app/ripFrame.ts`, through the new `ripFrame` port) and rides to it as before; after `RIP_RIDE_S` the guide frames those members instead of the comoving hold: their centroid over the images nearest the last one (taken at its image nearest the camera, so the box wrap cannot split or bounce it), followed exactly, and a zoom that keeps 85% of them inside the galaxy frame (`GALAXY_FRAME_FRACTION`), never zooming back in, down to the `holdPeriodFloor` floor (`setPose` clamps). The hand-over from the ride blends over 2.5 game-s. After the hand-over the pose depends only on where the members are drawn, so it holds still from the end on, when they do (the LB-46 rule; built on fate26's guide change, which also puts the pose on the image nearest the camera). Latching the pose at the first tick past the end was tried and lost the galaxy: the drawn positions are still catching up with the last frames then, and in the last 0.3 s the scale grows by a third. With no galaxy the comoving hold is unchanged; the crunch is untouched. Measured (seed 1, a save made headless at 3,790 game-s and opened in Chrome on both trees, 4x until the finale crawls at 1x; base is 34fd187, this tree is a, b, fate26 and c): canvas pixels with a channel at or above 96 at t-10, -5, -2.5, -1, -0.3 s: base 5,854, 585, 227, 32, 42; this tree 4,473, 4,661, 4,667, 4,267, 4,355. Rip streaks at t-16, -10, -7.5, -5, -2.5, -1, -0.3: base 312, 286, 320, 67, 18, 0, 0; this tree 23, 57, 92, 151, 282, 400, 400. The hand-over zooms out from the ride's 0.45 to 0.10, the whole galaxy, where the early trails are short, so fewer streaks count until t-5; from there to the end they fill the frame. After the end the camera pose is exact over 5 s. A director-on run (first version of c) matched (the tour is gated off while the finale is busy). The on-screen star count from `bodies()` is not usable here (0 at t-0.3 on a full screen); pixels and screenshots are the evidence. Tests: tests/rip-frame.test.ts (no jump at the hand-over, centroid followed, 85% in frame after the blend, never zooms in, frames across the box edge, follows a wrapped camera; the wrap case fails without the fix; one pose from the end on). Trace identical.
