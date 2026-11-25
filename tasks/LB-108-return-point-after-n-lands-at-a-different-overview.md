---
id: LB-108
title: Return point after N lands at a different overview
kind: bug
status: done
priority: P2
size: S
area: [camera]
depends: []
owner:
created: 2026-11-25
done: 2026-11-25 e966351
---
## Why

After N, then Backspace x2 and Esc x2 (seed 1: map, select star 2362, F, Enter, N), the final overview lands at zoom 0.0064 at another place (x 11097, y 2523) instead of where the player started (x -6960, y 14596, zoom 0.0238). The return point looks taken from the N flight's zoom-out hop.

## Done when

Stepping out after N returns to the view the player left, or a deliberate overview; triaged first on b648206 (before LB-102).

## Notes
- 2026-11-25 filed from the play-check (basics3); likely pre-existing (LB-102 did not touch N or ReturnPoint).
- 2026-11-25 recheck (capture pack D/lb108.json on 4e80245): after N, Backspace x2 and Esc x2 the view ends at map zoom 0.02796 near the star (452, -8107), about 55 screen px from where the player started: a deliberate overview, so the original report is settled. Narrowed to what remains (reader p2): Backspace on the map after Esc dives back to the remembered zoom-400 pose of the wheel walk (returnPoint.rememberOnce, cameraControl about lines 422/436), so the wheel's 400 stop becomes 'home'.
- 2026-11-25 fixed in e966351: a wheel step out past the remembered pose forgets it. Limit: an Esc-only exit from a wheel-made pose still keeps it. Same probe (tmp/zoomout): the pack's close-up 'first wheel-out jump' was the follow's glide to centre during the walk's pause, kept on purpose; drawn-position probe with F at 1x and 16x: at most 0.5 px drift, 0.1 px per frame.
