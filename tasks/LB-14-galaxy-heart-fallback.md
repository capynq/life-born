---
id: LB-14
title: Galaxy card heart percentage falls back to another denominator
kind: bug
status: done
priority: P2
size: S
area: [galaxies, ui]
depends: [LB-6]
owner:
created: 2026-11-21
done: 2026-11-26 8f5585c
---
## Why

For a galaxy with no covering halo, the card heart percentage uses the members with a different denominator (the non-hole galaxy mass). The dev hook returns null there.

## Done when

- The heart percentage uses the same denominator as halo galaxies, or shows unknown.
- The dev hook returns a value, and a test pins it.

## Notes

- Source: woolly plan, "pre-existing bug" backlog (A browser check). Physics batch LB-6 removes the halo-less case, so close it there if it lands first.
- 2026-11-22 swarm audit: L16-5+LB-14 in LB-89.
- 2026-11-26 (bugs26): The card was fixed by LB-89 (3f29f66): both the halo path and the halo-less path divide by the live stellar mass and cap at 100%. What was left was the dev hook: `galaxies()` read the hole only through a covering halo row (null with none) and divided by the halo's own stellar mass. It now calls `GalaxyWatch.holeFacts`, the card's own function, with the tracker's stellar mass, so a halo-less galaxy returns a value and the row share is the card's share. Pinned in tests/galaxy-hole-facts.test.ts. Needs the owner to close.
