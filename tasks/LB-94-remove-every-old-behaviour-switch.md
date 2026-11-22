---
id: LB-94
title: Remove every old behaviour switch
kind: task
status: next
priority: P1
size: XL
area: [sim, saves, code]
depends: [LB-93]
owner:
created: 2026-11-22
done:
---
## Why
Owner, 2026-11-22: no URL switches that keep old behaviour. Remove cosmos=0 (the legacy universe), galaxy=classic, and the toggles halos, smbh, binaries, quasar and bhrule, with all code only they reach.

## Done when
- An inventory lists each switch, its default, every reader, and the tests, goldens, labs and scripts that use it.
- Each switch and its off path is deleted; the default behaviour is unchanged (default goldens stay, or move only where a dead path was hashed).
- Goldens and fixtures that only pinned removed paths are deleted; labs and `scripts/tune` keep working.
- CLAUDE.md lists only the remaining params; tests/save-components.test.ts updated; RULES_VERSION bumped if needed; old saves load.

## Notes
- Decision: docs/decisions.md 2026-11-22. Dev and test params (seed, speed, debug, director, threads, resume, labs) stay.
- Run after LB-93 (shared files: params, boot, format, simHost, gameRegion).
