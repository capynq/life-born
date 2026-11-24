---
id: LB-102
title: Wheel zoom stays on the selected body
kind: bug
status: next
priority: P0
size: M
area: [camera, ui]
depends: []
owner:
created: 2026-11-24
done:
---
## Why

Wheel zoom with a selected gas giant in a system view centres between the star and the planet (owner, 2026-11-24).

## Done when

The selected body stays within 2 px of its screen point on every wheel tick from the system view through close-up and back, for a gas giant, a rocky planet, a moon and a star, at 1x and 16x; no camera travel at the Z0 crossing.

## Notes

- CloseUp.zoomBy enters the lock in grow() and then anchorOnScreen anchors on the viewport centre while the camera is still on the star; below Z0 with the star followed the pointer anchor fights the follow (src/app/closeUp.ts 375-431, cameraControl.ts 278-306, ui/selection.ts 3-13).
