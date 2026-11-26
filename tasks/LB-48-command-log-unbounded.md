---
id: LB-48
title: The command log has no size limit
kind: task
status: done
priority: P2
size: S
area: [saves, perf]
depends: []
owner:
created: 2026-11-21
done: 2026-11-26 c92a193
---
## Why

The command log grows without a limit, so long runs keep every command.

## Done when

- The log is bounded or compacted at a save boundary.
- The resume-exact test still passes.

## Notes

- Source: [code readiness](../docs/design/2026-11-21-code-readiness.md) (commandLog is unbounded).
- 2026-11-22 swarm audit: L12-civ-18 in LB-91.
- 2026-11-26 Done by the LB-5 work: SimHost trims the log to COMMAND_LOG_KEEP (1,024) at each save (src/worker/simHost.ts, region.limitLog); resume-exact passes. Found by the LB-91 triage.
