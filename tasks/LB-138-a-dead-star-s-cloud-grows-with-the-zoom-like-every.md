---
id: LB-138
title: A dead star's cloud grows with the zoom like everything else
kind: task
status: review
priority: P0
size: M
area: [ui]
depends: []
owner: claude
created: 2026-12-23
done:
---
## Why

Owner, playing, 2026-12-23: "Nebulas explosion shouldn't be the same size while we zooming in to the neutron star caused this nebula, we shouldn't use such stupid simple approach of pseudo parallax."

Cause: a settled cloud is held between a smallest and a largest size on screen (`heldRadius` in `src/render/linger.ts`: floor 10 to 13 art px, cap 0.55 of the half diagonal), so over a long stretch of zoom it does not grow.

## Done when

- A dead star's cloud has one size in space and grows exactly with the zoom at every step; you fly into it and it passes out of the view around you.
- It still reads as a shape on the galaxy map, and costs no more to draw from inside.

## Log

- 2026-12-23 Started.
- 2026-12-23 Built: a cloud has one size in space and follows the zoom, explosion included. Reviewed: flicker with four or more large clouds, memory kept after zooming out and rebakes while panning inside are being fixed, and the far flash gets a least size of light. Not committed.
- 2026-12-23 Review faults fixed: no flicker with up to 8 large clouds, memory given back within 16 s, panning inside a cloud bakes only the leading edge (about a fifth of the cost), the far flash has a least size for its first second. Above the old cost: explosions up to 0.8 ms and a zoom in 0.6 ms a frame (p95). Not committed.
- 2026-12-23 Every settled cloud thins out as systems fade in (zoom 16 to 53), so gas never covers a system from inside; drawing there is cheaper too. Done apart from the full gate and the commit.
- 2026-12-23 Owner: "Do the nebulas has different pattern in drawing? I guess they should have." Seven kinds exist, but stars of one kind look alike and all clouds share one red and blue. Round 4: more variety in pattern, outline and colour.
- 2026-12-23 Round 4 in the tree: 16 paintings a kind and five sets of gases, picked by the star's seed and mass, baked on demand (cap 40). In review.
- 2026-12-23 Review faults fixed: a cloud's size comes from seed, mass and kind alone (the same after a reload), a new explosion is painted first. Clouds are now larger in usual galaxies and smaller in giants. Ready for the gate.
