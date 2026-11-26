---
id: LB-18
title: Mid-flight redirect switches the ridden body too late
kind: bug
status: done
priority: P3
size: S
area: [camera]
depends: []
owner:
created: 2026-11-21
done: 2026-11-26 01d2e27
---
## Why

If the camera is redirected in mid-flight, it still switches the ridden body after the widest point of the flight.

## Done when

- A redirect changes the target at once or at the next pacing point, and a camera probe covers it.

## Notes

- Source: woolly plan, "cam3 applied" residual.
- 2026-11-26 (cam16-b): the ridden body of a flight is what its start view is carried with (`job.from`) and what `attachedNow()` reports; a redirect took the old flight's `attachedNow()` as its `from`, so it kept riding the old start body (before the old widest point) or the abandoned target (after it) until its own widest point. Now `CameraControl.startFlight` treats a flight started while another is in the air as a redirect and rides the new target from the start (at once). `ViewGlide` hands the camera's world velocity over, taken in the new target's frame (its motion since the old flight's last step), so the press keeps its speed and heading; before, a redirect past the widest point changed the step by about 11%. The `swap` gate of a close-up travel (the selection swaps at the widest point) is unchanged. Covered by tests/flight-redirect.test.ts (three moving stars, redirects at 6 and 20 ticks and past the widest point: the ridden body is the new target from the first tick to the arrival, and the step changes by under 10%; 4 of 6 fail on the old tree). Browser (seed 7, N pressed twice 350 ms apart, three rounds): `cameraState().flightFrom` stayed on the first body through the redirected flight on base, and is the new world from the first 150 ms sample on this tree. Trace identical.
