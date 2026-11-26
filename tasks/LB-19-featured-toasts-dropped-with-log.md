---
id: LB-19
title: Featured toasts are dropped while the event log is open
kind: bug
status: doing
priority: P2
size: S
area: [ui, feed]
depends: [LB-1]
owner: claude
created: 2026-11-21
done:
---
## Why

Featured toasts are dropped while the event log is open, so a first or a saved event can be missed. The Codex (LB-1) replaces the log, so check after it lands.

## Done when

- A first or saved toast is shown or queued while the Codex is open, and it is not lost.

## Notes

- Source: woolly plan, Backlog ("featured toasts dropped while the log is open").
