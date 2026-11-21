---
id: LB-4
title: Saves survive updates, with save files and no Copy link
kind: task
status: done
priority: P1
size: L
area: [saves, ui]
depends: [LB-1]
owner:
created: 2026-11-21
done: 2026-11-21 145e5e7
---
## Why

Every physics re-pin resets all saves (SIM_FINGERPRINT). The owner decided that old saves migrate and continue under the newer rules, that share links are obsolete, and that a seed must give the same universe whatever the timing of the Space press.

## Done when

- SIM_FINGERPRINT no longer blocks loading. Old saves migrate and a welcome note says so.
- Export and import of save files work, and Copy link is removed.
- The bang command is stamped at a fixed step, so a seed gives the same universe whatever the Space timing.
- CLAUDE.md "Determinism, goldens and saves" is updated in the same batch; goldens still pin the sim for development and tests.

## Notes

- Plan (advisor, after the Codex): a read-only probe first (what a save holds, how options are stored, every reader of SIM_FINGERPRINT and universeKey, what advances before the bang), then four serial patches: bang timing alone (no golden moves; browser hash at step K equals headless at two Space delays); a tolerant loader only on a fingerprint mismatch (strict on a match) with a stored rules version; export and import (validated, size-capped, never evicts silently); remove Copy link, update CLAUDE.md, list the pins.
- Tests that make it real: a committed fixture save loaded and stepped by bun; a rehearsal with a real rules change (classic save under galaxy=a, a missing component, an unknown component, about 1,000 steps each); a save written on 11f97aa loads on the new tree in the same browser profile.

- Decisions: [docs/decisions.md](../docs/decisions.md) 2026-11-21 (reproducibility, saves).
- Touches persistWiring and src/save/format.ts, so it follows the Codex batch.
- Landed as 68b0997 (frameInfo hook; Space timing cleared), 8f5a17c (old saves load and continue), c412a54 (universe files) and 145e5e7 (Copy link removed, CLAUDE.md). Leftovers: LB-59 (the real cause of the same-seed report) and LB-60 (the eviction prompt is a browser dialog).
