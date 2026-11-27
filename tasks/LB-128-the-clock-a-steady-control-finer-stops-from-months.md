---
id: LB-128
title: The clock: a steady control, finer stops from months to millions of years, and a hold for the civilisation you look at
kind: task
status: doing
priority: P1
size: M
area: [ui]
depends: []
owner: claude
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
