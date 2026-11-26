---
id: LB-20
title: Rogue, lost and dispersed toasts have no click-through
kind: bug
status: done
priority: P3
size: S
area: [ui, feed]
depends: [LB-1]
owner:
created: 2026-11-21
done: 2026-11-26 48525a3
---
## Why

Rogue, lost and dispersed planet events raise toasts with no way to click through to the planet. Under the owner rule (toasts only for firsts and saved bodies) they may not need toasts at all.

## Done when

- Either these events leave the toasts (Story and the log only), or their toast gains a click that flies there.
- The choice is written in docs/decisions.md.

## Notes

- Source: woolly plan, Backlog. Decision: [docs/decisions.md](../docs/decisions.md) 2026-11-21 (Screen).
- 2026-11-26 ui26: the rule was already enforced. `keptToast` admits only firsts and saved-body messages, so the rogue, lost and swallowed messages (`planetRogue`, `planetLossMessage`, `rogueSwallowed`) and `galaxyDispersed` never showed; they only reached the log, and a saved planet that goes rogue or is lost already raised a clickable `savedEvent` toast that flies to it (story-once L13-2). Applied: the selected-planet pushes in `selectionPhase` are now `toasts.log` calls, and the `galaxyDispersed` push in `galaxyPhase` (a no-op, its feed row logs it) is removed with its dep. Tests: tests/rogue-lost-toasts.test.ts, planet-slots. Decision line in docs/decisions.md 2026-11-26.
