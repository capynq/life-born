---
id: LB-93
title: Real-time planets and metals become the default, switches deleted
kind: task
status: done
priority: P1
size: L
area: [planets, metals, sim]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 0663ec2
---
## Why
Owner, 2026-11-22: real-time planets (LB-64) and the metal-aware planet rule (LB-63) become normal behaviour, with their switches and old code paths deleted, in one commit. Revert it if it plays badly.

## Done when
- `planets=forming` and `metals=planets` are gone from params, UniverseOptions, universeKey, boot and saves; the game always forms planets in real time and applies the metal rule.
- No code path keeps ready-made planets or the metal-blind rule; the metals readout (band line, GHZ ring, barren line) shows always.
- Goldens re-pinned once, with every moved pin listed; RULES_VERSION bumped if the save shape changes; old saves load under the new rules.
- LB-64 and LB-63 closed by this commit.

## Notes
- Decision: docs/decisions.md 2026-11-22 (no more behaviour switches).
- Designs: docs/design/2026-11-21-real-time-planets.md, docs/design/2026-11-22-emergent-metals.md.
- Done in 0663ec2: both switches and off paths deleted; RULES_VERSION 5 with migrations[4]; pins listed in the commit. Verify: full 2,213 pass / 5 skip / 0 fail, LONG 9/0, build OK. Speed 0.989 of base. Browser: young star card shows forming slots and METALS line; later all formed.
