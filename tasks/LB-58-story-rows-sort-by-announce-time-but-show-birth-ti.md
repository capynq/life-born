---
id: LB-58
title: Story rows sort by announce time but show birth time
kind: bug
status: done
priority: P3
size: S
area: [ui, codex]
depends: []
owner:
created: 2026-11-21
done: 2026-11-22 5962376
---
## Why

In the Codex Story tab a row stamped 460 Myr (the first galaxies) sits above a row stamped 520 Myr. Rows are ordered by when they were announced, while the time shown is the event's birth time (events1 moved galaxy rows to birth time).

## Done when

- Story rows are ordered by the time they show, or the shown time is the announce time, and the choice is the same in the Timeline tab.
- A unit test covers an announce delay that would reorder two rows.

## Notes

- Seen in tmp/codex/shots/c5-story.png during the LB-1 review.
