---
id: LB-56
title: Saved: an ended adopted star with no body id cannot be removed
kind: bug
status: done
priority: P3
size: S
area: [ui, codex]
depends: []
owner:
created: 2026-11-21
done: 2026-11-22 bacc4f7
---
## Why

Adopted stars are ordinary Saved rows since the Codex merge. Removing one selects the star and releases its name, but an ended adopted star that has no body id left has no remove button, so it stays in Saved for good.

## Done when

- Every Saved row can be removed, including ended adopted stars without a body.
- Removing such a row releases the name the same way Let go does.

## Notes

- Reported by the Codex builder as a gap in LB-1 (fix round 1).
