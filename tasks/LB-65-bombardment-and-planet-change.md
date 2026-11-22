---
id: LB-65
title: Bombardment and planet change
kind: task
status: next
priority: P1
size: L
area: [planets, sim]
depends: [LB-64]
owner:
created: 2026-11-21
done:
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
