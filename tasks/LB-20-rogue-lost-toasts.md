---
id: LB-20
title: Rogue, lost and dispersed toasts have no click-through
kind: bug
status: doing
priority: P3
size: S
area: [ui, feed]
depends: [LB-1]
owner: claude
created: 2026-11-21
done:
---
## Why

Rogue, lost and dispersed planet events raise toasts with no way to click through to the planet. Under the owner rule (toasts only for firsts and saved bodies) they may not need toasts at all.

## Done when

- Either these events leave the toasts (Story and the log only), or their toast gains a click that flies there.
- The choice is written in docs/decisions.md.

## Notes

- Source: woolly plan, Backlog. Decision: [docs/decisions.md](../docs/decisions.md) 2026-11-21 (Screen).
