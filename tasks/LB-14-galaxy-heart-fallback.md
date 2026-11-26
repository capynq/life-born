---
id: LB-14
title: Galaxy card heart percentage falls back to another denominator
kind: bug
status: doing
priority: P2
size: S
area: [galaxies, ui]
depends: [LB-6]
owner: claude
created: 2026-11-21
done:
---
## Why

For a galaxy with no covering halo, the card heart percentage uses the members with a different denominator (the non-hole galaxy mass). The dev hook returns null there.

## Done when

- The heart percentage uses the same denominator as halo galaxies, or shows unknown.
- The dev hook returns a value, and a test pins it.

## Notes

- Source: woolly plan, "pre-existing bug" backlog (A browser check). Physics batch LB-6 removes the halo-less case, so close it there if it lands first.
- 2026-11-22 swarm audit: L16-5+LB-14 in LB-89.
