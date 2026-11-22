---
id: LB-48
title: The command log has no size limit
kind: task
status: backlog
priority: P2
size: S
area: [saves, perf]
depends: []
owner:
created: 2026-11-21
done:
---
## Why

The command log grows without a limit, so long runs keep every command.

## Done when

- The log is bounded or compacted at a save boundary.
- The resume-exact test still passes.

## Notes

- Source: [code readiness](../docs/design/2026-11-21-code-readiness.md) (commandLog is unbounded).
- 2026-11-22 swarm audit: L12-civ-18 in LB-91.
