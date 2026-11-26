---
id: LB-19
title: Featured toasts are dropped while the event log is open
kind: bug
status: done
priority: P2
size: S
area: [ui, feed]
depends: [LB-1]
owner:
created: 2026-11-21
done: 2026-11-26 8f5585c
---
## Why

Featured toasts are dropped while the event log is open, so a first or a saved event can be missed. The Codex (LB-1) replaces the log, so check after it lands.

## Done when

- A first or saved toast is shown or queued while the Codex is open, and it is not lost.

## Notes

- Source: woolly plan, Backlog ("featured toasts dropped while the log is open").
- 2026-11-26 (bugs26): Reproduced for the Story log (`feed.isOpen`; the Codex never suppressed toasts): `push` returned early and the gap pacer dropped on the same test, so a first or saved toast that has no routine-visible row of its own (a planetary system, a lava world) was lost. Now `observedToasts` takes a `panelOpen` predicate: while the log is open a first or saved-body toast is kept (5, newest, saved ones last to go) and shows on the next push after it closes (the draw phase pushes every frame); any other toast is only logged, as before. Quiet mode still drops and clears what waited. Pinned in tests/toast-panel-hold.test.ts; tests/ui.test.ts is unchanged.
