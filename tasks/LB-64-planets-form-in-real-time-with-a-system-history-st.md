---
id: LB-64
title: Planets form in real time, with a system history strip
kind: task
status: next
priority: P1
size: XL
area: [planets, sim, ui]
depends: []
owner:
created: 2026-11-21
done:
---
## Why

The owner decided planets grow in real time from a disc, cheaply, with a visible system timeline, instead of appearing ready-made. Today planets are derived from hash32(seed, starId), and bookmarks store a star id plus a planet index.

## Done when

- A design, after a read-only probe, says how planets form over time, what the sim stores per system, how cheap it is, and how old saves and bookmarks keep their worlds.
- The star card shows a system history strip.

## Notes

- Split out of LB-6 on 2026-11-21: with saves surviving updates (LB-4) each piece can land behind its own switch, off path bit-identical, and flip on its own.
- A read-only probe runs first (2026-11-21).
