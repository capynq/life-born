---
id: LB-105
title: Calm info cards: story first, stats behind More
kind: task
status: done
priority: P0
size: M
area: [ui]
depends: []
owner:
created: 2026-11-24
done: 2026-11-25 282589b
---
## Why

Cards show many stats and jargon by default; "our game is not about reading stats, it's about great and entertaining simulation" (owner, 2026-11-24).

## Done when

Each card shows identity and story lines by default; stats and jargon sit in a collapsed More section (remembered while the page is open, not stored); text tests unchanged except listed rewordings; the trace re-recorded on purpose; screenshots of every kind collapsed and expanded.

## Notes

- Row inventory and the default/More table are in the 2026-11-24 plan (session plan file); the galaxy Save button's stale pressed state is fixed in the same patch.
- 2026-11-25 landed: each card shows identity and story lines; stats sit under More (cardMore.ts; remembered while the page is open). New short lines: galaxy "ABOUT N STARS", "BINARY · TWO STARS", hole feeding word QUIET / FEEDING / JETS; the old full lines stay under More, so no text test moved. Save hidden on galaxy cards; trace reads the ABOUT line. Full 2,600 / 3 skip / 1 timing-only (climate, passes alone); build OK.
