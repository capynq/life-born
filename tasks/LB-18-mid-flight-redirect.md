---
id: LB-18
title: Mid-flight redirect switches the ridden body too late
kind: bug
status: doing
priority: P3
size: S
area: [camera]
depends: []
owner: claude
created: 2026-11-21
done:
---
## Why

If the camera is redirected in mid-flight, it still switches the ridden body after the widest point of the flight.

## Done when

- A redirect changes the target at once or at the next pacing point, and a camera probe covers it.

## Notes

- Source: woolly plan, "cam3 applied" residual.
