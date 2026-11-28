---
id: LB-126
title: A wheel during a camera flight loses the body for seconds
kind: bug
status: review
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
- 2026-11-27 Landed (1f004df): the wheel scales a running flight about its target; toasts pass the wheel through. Waiting for the owner's eye. Left: a wheel very early in a planet-to-star flight is off screen about 0.5 s (the flight's own path, 0.7 s with no wheel).
- 2026-11-27 Browser check on the combined HEAD (ef0753a): wheel-in at 30% and 60% of a 5 s jump from the civ rail, J and the HUD count: every flight lands on its target with follow on and 0 px late drift; target off-screen time with the wheel is no longer than the same flight without it (rail click 2,301 ms against 2,702 ms), all of it the flight's own approach.
- 2026-11-28 The wheel rule changed twice in the play-check fixes (176d5d3, e1fabe6; LB-130): a selected star or hole that is not followed takes the follow on the first wheel notch, and below the system zoom it does so even with another body under the pointer. So the wheel zooms about the selected star, not toward the pointer; at and above the system zoom, pointing at another body still wins. `bun scripts/wheelDriftProbe.ts` measures it.
