---
id: LB-23
title: Young galaxies: show a dim forming label until established
kind: task
status: done
priority: P2
size: S
area: [galaxies, feed]
depends: []
owner:
created: 2026-11-21
done: 2026-11-26 4f208b6
---
## Why

A group counts as a galaxy only once it is established. About 23.5% of stars at 5 minutes sit in groups that are not yet shown, and the owner saw groups that are not galaxies.

## Done when

- Galaxies that are not yet established show a dim "forming" label.
- The HUD count matches the galaxies drawn.

## Notes

- The 30 s and 3-pass rule is already in code (src/galaxies/trackerTypes.ts), so only the label is left.
- Source: [galaxy census](../docs/design/2026-11-20-galaxy-census.md) item a1; woolly plan, census response.
- Built (young23): a group not yet established shows a dim italic "forming" label (no name, not clickable, at most 6, never takes a place from an established label, left out at the far glow zoom); the selected or followed galaxy still shows its name. No toast and no Story row; the "A galaxy forms" toast and firsts are unchanged. The page rule for established is the tracker's (30 s and 3 passes; the sim records do not decide it). The HUD already counted established galaxies only and shows "(+N forming)" beside them, so it needed no edit: forming groups do not count. Legend gains "Forming group" (LEGEND 35 -> 36 entries, FNV 291574556 -> 2128493275). The dev hook `labelShown` ignores forming labels.
