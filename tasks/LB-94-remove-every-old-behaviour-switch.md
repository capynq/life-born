---
id: LB-94
title: Remove every old behaviour switch
kind: task
status: done
priority: P1
size: XL
area: [sim, saves, code]
depends: [LB-93]
owner:
created: 2026-11-22
done: 2026-11-22 ae3493c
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
- Done in f713112 (tests), 64543db (params/boot/options, key frozen), ae3493c (sim removal, RULES 6). +957 / -3,230 lines. Default pins unchanged; SIM_FINGERPRINT = DEFAULT_GOLDEN. Legacy (cosmos:false) saves are not resumed: boot says so and starts fresh. Verify: full 2,243 pass / 3 skip / 0; LONG 5/0; build OK; labs, threads=0, tune smoke, gravity-bench checked by the builder. Left for later: region.cosmic === null branches used by bare unit-test regions (follow-up in LB-88).
- Reopened by the 2026-11-22 evening review (tmp/review22, frozen f784890): `?birthmass=0` and `?envelope=0` survived with their off paths, plus the dead off paths of DISCS.coolAlongLine and DISCS.hostRain (FX-S removes them, RULES 8).
- Fix round 2026-11-23 (verify: full 2,308 / 3 skip / 1 text pin fixed and rerun; LONG 5/0; build OK; 0/2/6 hashes equal): 50acce1 removes ?birthmass, ?envelope and the dead DISCS off paths; RULES_VERSION 8 (migrations[7]).
