---
id: LB-61
title: Galaxy A becomes the default
kind: task
status: doing
priority: P1
size: M
area: [galaxies, sim]
depends: [LB-13]
owner: orchestrator
created: 2026-11-21
done:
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
