---
id: LB-107
title: Moon wheel-out jumps at Z0 and the follow glides to the star
kind: bug
status: done
priority: P0
size: S
area: [camera]
depends: []
owner:
created: 2026-11-25
done: 2026-11-25 83b76fc
---
## Why

The play-check (basics3, seed 1, star 11623 Keya, planet 0, moon 0) found the LB-102 gate broken on one path: a moon selected inside its planet's close-up (lock entered above Z0) and wheeled out jumps 104-258 px off the cursor in one frame at the Z0 crossing (1x: 104-120, 16x: 232-258), then the follow flips to the host star and the camera glides there. A moon selected at system zoom crosses Z0 with a 0 px step. The planet wheel-out also hands the follow back to the star and glides after the wheel stops.

## Done when

The wheel never moves the follow away from the selected body: a selected planet or moon stays under the cursor on every wheel tick in both directions, 0 px step at Z0, no glide to the star afterwards; Esc, Backspace or the parent button step out. Gate: the play-check script on seeds 1 and 7 at 1x and 16x.

## Notes
- 2026-11-25 filed from the play-check: /Users/capynq/.claude/jobs/29385350/tmp/basics3/shots/c-moon-1x-26-out.png, c-moon-1x-back-out.png; data /Users/capynq/.claude/jobs/29385350/tmp/basics3/c-moon-1x.json, a-moon-16x.json; script /Users/capynq/.claude/jobs/29385350/tmp/basics3/s3.mjs. Related: LB-102.
- 2026-11-25 landed (83b76fc): CloseUp.zoomBy no longer drops the lock at the Z0 crossing when a selected planet or moon is followed and nothing is held (keepsBodyFollow); the follow stays on the body, Esc, Backspace or the parent step out. Gate on the play-check's own moons, camera minus the moon's own world position per frame: 11623 p0 m0 (selected in close-up, 94.5 px on base) 0.00 px at every frame at 1x and 16x; 2362 p3 m0 (selected at system zoom) a constant 7.6 px through the whole wheel run with a 0.00 step at both crossings (the wheel holds the 600 ms follow hand-over blend), settling to 0.05 px about 35 frames after the wheel stops. No flights, no glide to the star. The selection losses seen in the runs (23277 p5, 23266 p3) are sim events (slot goes rogue, then stripped), not page bugs. Full 2,626 / 3 / 0; trace identical.
