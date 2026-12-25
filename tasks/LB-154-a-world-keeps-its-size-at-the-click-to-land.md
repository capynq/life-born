---
id: LB-154
title: A world keeps its size at the click to land
kind: bug
status: review
priority: P0
size: S
area: [ui]
depends: []
owner: claude
created: 2026-12-25
done:
---
## Why

The owner: "when we click on some planet to land, we see them in other scale for a moment, find such moment, debug and optimize".

## Done when

- [x] The drawn size and place go on without a jump at the click, over the change of pictures and on the way up; a test holds it.
- [x] No frame over 33 ms on that way in the test page.

## Notes

First in order. Part of LB-153.
