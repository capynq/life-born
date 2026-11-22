---
id: LB-34
title: Birth clusters, kilonovae and quasar core suppression
kind: task
status: backlog
priority: P2
size: L
area: [galaxies, sim]
depends: [LB-6]
owner:
created: 2026-11-21
done:
---
## Why

Three astro laws are not built yet: birth clusters that dissolve tidally, neutron-star mergers (the sim has no NS-NS channel, and the kilonova flash has no producer), and quasar feedback that suppresses star birth in the core.

## Done when

- A step-0 probe report exists first.
- Each effect is behind a switch with its own pin.
- Kilonova events reach the feed.

## Notes

- Sources: woolly plan, galaxy G4 and "B6 kilonovae, core suppression, birth clusters"; [galaxy model v2](../docs/design/2026-11-21-galaxy-model-v2.md).
- 2026-11-22 swarm audit: L08-10+L10-8 in LB-88.
