---
id: LB-3
title: Galaxy model A: re-gate on three seeds
kind: task
status: doing
priority: P0
size: M
area: [galaxies, sim]
depends: []
owner: orchestrator
created: 2026-11-21
done:
---
## Why

Galaxy A (?galaxy=a) keeps its stars and central holes, but it fails two gates. Late stars per window run 1.09 to 1.18 times the base (up to 1.54 times) after 170 to 230 minutes. Late speed is 1.34x slower, and that cost is accepted.

## Done when

- The re-worded births gate passes on seeds 1, 2 and 3: new stars born per 10-minute window within plus or minus 20% of base (base under 30 means a change of at most 6). Raw counts are reported.
- Fates stay on time, and the resume and thread-count pins still hold.
- The owner seed 4103374828 merger window is examined: 31% of the merging halo stars are thrown out at 225 min.

## Notes

- Source: plan page v2 and woolly plan, "owner answers after galaxyA" and "A re-gate".
- Harness and numbers: [galaxy model v2](../docs/design/2026-11-21-galaxy-model-v2.md) section 9.
- Decision: [docs/decisions.md](../docs/decisions.md) 2026-11-21 (A gate and speed).
