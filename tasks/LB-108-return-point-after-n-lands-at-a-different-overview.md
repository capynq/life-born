---
id: LB-108
title: Return point after N lands at a different overview
kind: bug
status: backlog
priority: P2
size: S
area: [camera]
depends: []
owner:
created: 2026-11-25
done:
---
## Why

After N, then Backspace x2 and Esc x2 (seed 1: map, select star 2362, F, Enter, N), the final overview lands at zoom 0.0064 at another place (x 11097, y 2523) instead of where the player started (x -6960, y 14596, zoom 0.0238). The return point looks taken from the N flight's zoom-out hop.

## Done when

Stepping out after N returns to the view the player left, or a deliberate overview; triaged first on b648206 (before LB-102).

## Notes
- 2026-11-25 filed from the play-check (basics3); likely pre-existing (LB-102 did not touch N or ReturnPoint).
