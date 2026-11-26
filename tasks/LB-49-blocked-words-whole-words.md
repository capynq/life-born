---
id: LB-49
title: Blocked-word filter refuses real names
kind: bug
status: done
priority: P2
size: S
area: [names]
depends: []
owner:
created: 2026-11-21
done: 2026-11-26 fab3005
---
## Why

The blocked-word filter matches substrings, so real names are refused: Trapezium and Grape (rape), Hancock (cock), Dickens (dick).

## Done when

- Short blocked words match whole words only, and longer ones still match anywhere.
- A test pins Trapezium, Grape, Hancock and Dickens as allowed.

## Notes

- Source: morning questions file, afternoon check-in, N1. The owner answered: short blocked words match whole words only.
- 2026-11-26 bugs27: already in the tree (fab3005): `BLOCKED_WORDS` match whole words (a trailing s allowed), `BLOCKED_STEMS` match anywhere, and `tests/names-generate.test.ts` pins Trapezium, Grape, Hancock, Dickens (and Scunthorpe, Cockatoo, Ashkenazi, Shitara, Pornic) as allowed. Rechecked, test passes; nothing to change. Ready to close.
