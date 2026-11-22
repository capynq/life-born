---
id: LB-61
title: Galaxy A becomes the default
kind: task
status: done
priority: P1
size: M
area: [galaxies, sim]
depends: [LB-13]
owner:
created: 2026-11-21
done: 2026-11-22 eff9278
---
## Why

The owner accepted galaxy model A (docs/decisions.md, 2026-11-21). It is built behind ?galaxy=a and needs to become the default, with today's model behind a switch.

## Done when

- The default universe runs galaxy A; ?galaxy=classic gives today's model, bit-identical.
- Goldens are re-pinned on purpose and the commit lists every pin with old and new values. Old saves load and continue (the committed fixture save still passes).
- Field share and retention are re-measured with today's 3-run tracker on three seeds.

## Notes

- Split out of LB-6 on 2026-11-21: with saves surviving updates (LB-4) each piece can land behind its own switch, off path bit-identical, and flip on its own.
- Sources: [galaxy A re-gate](../docs/design/2026-11-21-galaxy-a-regate.md); LB-3; LB-13 must land first.
- Step 0 (tmp/lb61/step0.md):
  - On resume the host is built from record.options, and stored options always carry galaxy, so old saves would stay classic unless migrated.
  - A mature classic universe loaded under A explodes every white dwarf over the cap in its first sweep: 81 of 209 at 7,200 s and 137 of 259 at 10,800 s, all of them planet hosts.
- Owner (2026-11-21): old saves move to A too, and the burst is fine. Plan:
  - flip the defaults (boot.ts, optionsFromSearch, gameRegion);
  - RULES_VERSION 2, with migrations[1] mapping galaxy 'classic' to 'a' for records saved before the flip;
  - a classic universe saved after the flip stays classic;
  - make the fixture's ended-ref assertion rule-independent;
  - re-pin and list every pin;
  - recheck field share and retention with the 3-run tracker.
- Landed as eff9278 (verify: full 2,072 pass with 2 timing-only failures that pass alone; LONG 9/0; build OK). Left before done: re-measure field share and retention with the current tracker on three seeds.
- Re-measured at HEAD 38f8224 with the 3-run tracker (tmp/lb61/regate/result.md), seeds 1, 2 and 4103374828 to 290 min. Field share from 60 min on: 2.9% / 3.0% / 2.3% (gate 10%). 10-min retention: 97.3% / 97.8% / 97.5%, minimum 92.2% (gate 90%). Galaxies at 290 min: 3 / 6 / 5. The rows combine LB-13's sim change with the tracker change, but both gates pass with wide margin.
- Seen on the way: seed 4103374828 holds 4,834-4,940 bodies from 120 min on (the re-gate saw 4,385-4,860), close to the 5,000 cap, because LB-13 turns an exploding white dwarf's planets into rogue bodies. See LB-66.
