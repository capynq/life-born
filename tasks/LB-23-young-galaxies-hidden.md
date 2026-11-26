---
id: LB-23
title: Young galaxies: show a dim forming label until established
kind: task
status: doing
priority: P2
size: S
area: [galaxies, feed]
depends: []
owner: claude
created: 2026-11-21
done:
---
## Why

A group counts as a galaxy only once it is established. About 23.5% of stars at 5 minutes sit in groups that are not yet shown, and the owner saw groups that are not galaxies.

## Done when

- Galaxies that are not yet established show a dim "forming" label.
- The HUD count matches the galaxies drawn.

## Notes

- The 30 s and 3-pass rule is already in code (src/galaxies/trackerTypes.ts), so only the label is left.
- Source: [galaxy census](../docs/design/2026-11-20-galaxy-census.md) item a1; woolly plan, census response.
