---
id: LB-103
title: Black holes keep one look from map to close-up
kind: task
status: done
priority: P1
size: L
area: [render]
depends: []
owner:
created: 2026-11-24
done: 2026-11-25 bb5b766
---
## Why

A hole shows three unrelated forms while zooming (map ring, flat maroon disc, lens from 23 px); planets and stars keep one look that gains detail (owner, 2026-11-24).

## Done when

One hole renderer whose detail scales with on-screen size is used by the map, the close-up and the card portrait; the lens shows from about 4 px with a dithered handover; holes count against the detail cap; crowded-core cost within 0.6 ms per frame; white dwarfs and rogues follow the same size rule.

## Notes

- Lens tables are built for a fixed 24 px shadow (about 17 ms each); quantise a size ladder and prebuild. LOD_TABLES/tierOf exist but only planets and moons use them.
- 2026-11-25 landed (bb5b766): one hole renderer for the map, close-up and card portrait, at the true radius; the shadow and photon ring are analytic at any size, the lens look dithers in over r 3.5-5 px from a shared table ladder (4/6/8/12/16/24 px, built in row slices on demand); r 24 byte-identical to before; flat maroon disc deleted; feeding or jetting map holes rank under DETAIL_CAP; bent stars from 8 px; rogue discs grow from the glyph. Cost +0.08 to +0.2 ms per frame for 60 holes in view; first-view build 3.2 ms over 3 frames. No pixel pin moved; new pins in tests/hole-one-look.test.ts. Open look question for the owner: a feeding hole's disc is about 5x its radius on the map.
