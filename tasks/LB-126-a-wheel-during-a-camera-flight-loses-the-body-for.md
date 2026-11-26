---
id: LB-126
title: A wheel during a camera flight loses the body for seconds
kind: bug
status: doing
priority: P1
size: M
area: []
depends: []
owner: claude
created: 2026-11-27
done:
---
## Why

## Done when

## Notes
The owner (2026-11-27, after LB-122 landed): "when a user is in the process of some zooming in and we also manually zoom in with our mouse, we can face that the camera will not show anything, and only after a few seconds it will refocus on the actual body."

## Notes
- 2026-11-27 Given to the camera builder as round cam4: reproduce with scripts/camProbe.ts (a wheel at 20, 50 and 80% of every flight kind, both clocks, pointer on and off the target), state the cause, then make the wheel either retarget the running flight or land the follow on the target at once. Also: let the wheel pass through a toast lying over a body, if small.
