---
id: LB-122
title: Camera: one scene per system, zoom keeps the body, smooth planet to star, deeper zoom
kind: bug
status: review
priority: P1
size: M
area: []
depends: []
owner: claude
created: 2026-11-26
done:
---
## Why

## Done when

## Notes
- 2026-11-26 Landed (61ae450): one family layout, pivot flights inside a system, no zoom snap, wheel hand-over in and out, zoom about 2.14x deeper. Waiting for the owner's eye. Open: a toast over a body swallows wheel events; moon wheel-out moves 3.3 px near Z0/2 (the map's moon-orbit blend, 6.95 px at a fast clock); after a wheel on the sun from a planet the star ends selected with follow dropped (is that the wanted end state?); holes keep the old cap until their lens tables cover sizes above 24 px with a deepPx target; probe gaps (heldToSun never ran; deepToSun and the giant cases fail at the fast rate on both trees). Probe: bun scripts/camProbe.ts --url <url> [--years N] [--only a,b] --out f.json.
