---
id: LB-155
title: Story starts at once from a ready-made universe
kind: task
status: doing
priority: P0
size: L
area: [ui]
depends: []
owner: claude
created: 2026-12-25
done:
---
## Why

The owner on the wait for the first star: "this waiting is like a really long time"; "yes, build the ready-made universes, but take rocky planet also could be a plan".

## Done when

- [x] From the bang to awake at most about 6 s, the fire included.
- [ ] About 30 real universes come with the game, and a fresh one is made quietly for the next Story.
- [x] With neither at hand the first star with a rocky world is taken early.
- [ ] The 30 are made last, when the rules stand still.

## Notes

Second in order. Measured: a billion years take about 27 s of pure simulation; a snapshot packs to 0.2 MB. Part of LB-153.

2026-12-26: landed with four universes; bang to awake 4.0 s from a ready one, 8.3 s with none. Every rise of RULES_VERSION needs `bun scripts/make-universes.ts` again (about a minute a universe); the 30 come last.
