---
id: LB-103
title: Black holes keep one look from map to close-up
kind: task
status: next
priority: P1
size: L
area: [render]
depends: []
owner:
created: 2026-11-24
done:
---
## Why

A hole shows three unrelated forms while zooming (map ring, flat maroon disc, lens from 23 px); planets and stars keep one look that gains detail (owner, 2026-11-24).

## Done when

One hole renderer whose detail scales with on-screen size is used by the map, the close-up and the card portrait; the lens shows from about 4 px with a dithered handover; holes count against the detail cap; crowded-core cost within 0.6 ms per frame; white dwarfs and rogues follow the same size rule.

## Notes

- Lens tables are built for a fixed 24 px shadow (about 17 ms each); quantise a size ladder and prebuild. LOD_TABLES/tierOf exist but only planets and moons use them.
