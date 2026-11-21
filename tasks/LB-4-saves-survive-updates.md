---
id: LB-4
title: Saves survive updates, with save files and no Copy link
kind: task
status: next
priority: P1
size: L
area: [saves, ui]
depends: [LB-1]
owner:
created: 2026-11-21
done:
---
## Why

Every physics re-pin resets all saves (SIM_FINGERPRINT). The owner decided that old saves migrate and continue under the newer rules, that share links are obsolete, and that a seed must give the same universe whatever the timing of the Space press.

## Done when

- SIM_FINGERPRINT no longer blocks loading. Old saves migrate and a welcome note says so.
- Export and import of save files work, and Copy link is removed.
- The bang command is stamped at a fixed step, so a seed gives the same universe whatever the Space timing.
- CLAUDE.md "Determinism, goldens and saves" is updated in the same batch; goldens still pin the sim for development and tests.

## Notes

- Decisions: [docs/decisions.md](../docs/decisions.md) 2026-11-21 (reproducibility, saves).
- Touches persistWiring and src/save/format.ts, so it follows the Codex batch.
