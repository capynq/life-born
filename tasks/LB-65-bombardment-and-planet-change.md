---
id: LB-65
title: Bombardment and planet change
kind: task
status: done
priority: P1
size: L
area: [planets, sim]
depends: [LB-64]
owner:
created: 2026-11-21
done: 2026-11-24 dda8570
---
## Why

Planets should change realistically over time: impacts and comets (more often in young systems), climate drift, atmosphere loss and orbit shuffles. Life and metals can be lost to impacts.

## Done when

- A design names each change, its rate and what it does to a world, and how the page shows it (history strip, card, toasts for saved bodies only).
- Lands as the default, no switch (2026-11-22 rule); revert the commit if it is bad.

## Notes

- The probe found no comet spawner in src: the 2026-11-18 decision (a seeded comet schedule, denser in young systems) was never built. scorchedAt is written but never read.

- Split out of LB-6 on 2026-11-21: with saves surviving updates (LB-4) each piece can land behind its own switch, off path bit-identical, and flip on its own.
- Decision: docs/decisions.md 2026-11-21 (planets change; life and metals can be lost).
- 2026-11-22 swarm audit: L05-11 in LB-88; L12-civ-13 in LB-91.
- 2026-11-22: the "behind its own switch" plan above is superseded. No behaviour switches (owner, 2026-11-22, docs/decisions.md): it lands as the default; if it turns out bad, revert the commit.
- 2026-11-24 design: [bombardment](../docs/design/2026-11-24-bombardment.md). A pure impact schedule per planet (hash32 per 1 game-s bin; heavy for the first billion years, then a floor of about 0.83 ocean-boiling hits per game-hour; showers from the sim's real close passes), no comet bodies, four optional SystemRecord fields (cursor, per-slot wet/bare bits, last hit, shower bin), RULES_VERSION 9, three frame columns, `noteImpact` for LB-7, `effectiveSpec` as the one class choke point. No sim golden should move. Builds after LB-85 lands. Four owner questions.
- 2026-11-24 owner: all four design answers as recommended (class flips yes; setback graded by size; showers from real passes; metals = later ore).
- 2026-11-24 landed (41f136d pure, dda8570 sim, 71acb21 page, 6a352f5 docs, 5553667 script): RULES_VERSION 10, no golden moved. Tier-3 bare chance 0.03 (0.3 wore about half of rocky worlds bare): bare share 30.6%, habitable within +2% at 600 s and 1,800 s against no impacts (seeds 1 to 3). Speed: the hazardRow default argument rebuilt systems past the 512-system LRU; fixed (built only on a miss, cache keyed by world seed and system id, bounded 8,192); bombard peaks at 1.6% of a 6-helper step, the whole stage within noise. The planet flash and the saved-world impact toast were dropped (neither could be shown in a browser); the measured costs are in the builder's report if they return. Full 2,593 / 3 skip / 0; LONG 5/0; build OK; smoke 0 errors.
