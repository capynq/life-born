---
id: LB-102
title: Wheel zoom stays on the selected body
kind: bug
status: done
priority: P0
size: M
area: [camera, ui]
depends: []
owner:
created: 2026-11-24
done: 2026-11-25 d94c952
---
## Why

Wheel zoom with a selected gas giant in a system view centres between the star and the planet (owner, 2026-11-24).

## Done when

The selected body stays within 2 px of its screen point on every wheel tick from the system view through close-up and back, for a gas giant, a rocky planet, a moon and a star, at 1x and 16x; no camera travel at the Z0 crossing.

## Notes

- CloseUp.zoomBy enters the lock in grow() and then anchorOnScreen anchors on the viewport centre while the camera is still on the star; below Z0 with the star followed the pointer anchor fights the follow (src/app/closeUp.ts 375-431, cameraControl.ts 278-306, ui/selection.ts 3-13).
- 2026-11-25 landed (d94c952): root cause reproduced by clicks (seed 1): below Z0 the camera stayed on the followed star while the planet slid away (up to 158 px per tick), then at Z0 the lock anchored on the viewport centre and a flight ran star to planet. Fix: a wheel-in with a selected planet or moon hands the follow to it through enterLock; the anchor is the body's live screen position; FollowCentre.keepOffset holds it under the cursor while wheel ticks arrive, then the follow centres it over 0.6 s. A pointed star still wins. Probe: sync error 0.1-0.9 px (base 50-158), no flights, no off-screen ticks; tests/wheel-zoom-target.test.ts. Full 2,625 / 3 / 0; trace identical.
- 2026-11-25 play-check: the gas giant and rocky cases hold (0.3 and 0.8 px at 1x, 0 px step at Z0); a moon wheeled out after selecting it inside the close-up still jumps at Z0 and the follow glides to the star. Follow-up in LB-107.
