---
id: LB-128
title: The clock: a steady control, finer stops from months to millions of years, and a hold for the civilisation you look at
kind: task
status: review
priority: P1
size: M
area: [ui]
depends: []
owner:
created: 2026-11-27
done:
---
## Why

The owner (2026-11-27, docs/decisions.md): the speed input stretches its layout when the machine cannot hold the chosen rate (the "slows down" words), which should be an optional tooltip; and the ladder needs more stops, from a few months a second to a few years and more for civilisations and thousands and millions of years for galaxies, on one control with the ranges visibly divided. Question 6 is answered: the clock also slows by itself for the civilisation you watch or have selected while it is in its fast ages.

## Done when

- The dock's clock control has the same width at every stop and in every state; lag shows as a small mark with a tooltip on hover and focus.
- One ladder with more stops and visible ranges (their time, galaxy time); the nine old multiplier stops and the default are unchanged.
- A hold for the looked-at civilisation in its fast ages, shown on the dock with its reason; a manual pick wins until the selection changes.

## Notes

## Notes
- 2026-11-27 Landed (see the commit "a steady control, 28 stops in four bands"): fixed-width control (836 px at scale 1 in every state), lag as a mark with a tooltip, 28 stops in the bands Orbits, Peoples, Stars, Galaxies, { and } to jump a band, months on the HUD age below 1 yr/s, the hold for the looked-at civilisation (question 6). Clean copy: full suite 3,350 / 3 / 0, build. Waiting for the owner's eye. Left: at 1280 wide and UI scale 1.25 or 1.5 the dock takes the whole bottom row and the card stops above it; their pace among the stars still steps between x1 and x8; the dock guide pictures (dock, dock-watch) are stale until the re-shoot from a fresh rules-14 save.
