---
id: LB-17
title: Big Rip finale: keep the torn galaxy in view
kind: task
status: doing
priority: P2
size: M
area: [camera, endings]
depends: [LB-16]
owner: claude
created: 2026-11-21
done:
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
