---
id: LB-6
title: Physics batch: galaxy A, B, metals, real-time planets, bombardment
kind: task
status: next
priority: P1
size: XL
area: [sim, galaxies, planets, metals]
depends: [LB-61, LB-62, LB-63, LB-64, LB-65, LB-66, LB-22]
owner:
created: 2026-11-21
done:
---
## Why

Everything that changes how stars, galaxies and planets behave ships in one physics batch. With saves surviving updates (LB-4), the re-pin is a test-only change with migration, not a save reset.

## Done when

- Galaxy A is the default (accepted 2026-11-21 after LB-3); the previous model stays reachable behind a switch. Recheck field share and retention with the 3-run tracker.
- Galaxy B: galaxy records in the sim, with dwarfs and subhalos (galaxy model v2, option B). Gated on three seeds, with a body cap of about 6,000.
- Metals are emergent per gas parcel and star, raised by supernovae and winds. Planets read the host metallicity, so early stars have no rocky worlds.
- Planets form in real time from a disc, with a system timeline strip on the star card.
- Bombardment and planet change: impacts, comets, climate drift, atmosphere loss and orbit shuffles.
- Goldens are re-pinned on purpose, and the switch-off paths stay bit-identical where promised.

## Notes

- 2026-11-21: split into LB-61 (A default), LB-62 (B), LB-63 (metals), LB-64 (real-time planets), LB-65 (bombardment and change), LB-66 (6,000 cap) and LB-22 (massive-star labels). This task is now the umbrella and closes when they do. Its original reason, one save reset, is gone since LB-4. Owner question: flip each piece when ready (default), or keep one flip event.

- Sources: plan page v2 build order item 6; [galaxy model v2](../docs/design/2026-11-21-galaxy-model-v2.md) (options A, B, C; C not needed); [civilisation gaps](../docs/design/2026-11-20-civilisation-gaps.md) (metallicity, sim-side galaxies).
- Saves: under the 2026-11-21 decision this is one physics re-pin, test-only. Old saves load and continue under the new rules, so every new field needs a migration default (LB-4).
- Galaxy scale (one light is a representative star system) is decided but not in code; see [docs/decisions.md](../docs/decisions.md).
- The crunch peak was 4,987 against the 5,000 cap; keep it under the cap.
- (moved to LB-63 and LB-64) Planets are derived from hash32(seed, starId), not stored, and bookmarks point at a star id plus a planet index. If this batch changes the generator, an old save would get different planets under the same bookmark. Use the rules version stored with each save (LB-4) to keep the old generator for old saves, or at least say so on the welcome card.
