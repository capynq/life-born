---
id: LB-104
title: Bright star in the background of a system view
kind: bug
status: next
priority: P1
size: S
area: [render]
depends: []
owner:
created: 2026-11-24
done:
---
## Why

The owner sees a bright star in the background at system zoom and is unsure whether it is a second star or a bug.

## Done when

Every bright point in system and planet views is classified; the two bug cases (host drawn twice, near-image duplicate) are asserted absent; a companion reads as a companion.

## Notes

- Likely by design: a binary companion as a sky sun (closeSceneDraw sunsFor) or in the system view (pairs.ts), or a bright neighbour's bloom.
