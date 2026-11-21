---
id: LB-63
title: Metals: emergent enrichment per gas parcel and star
kind: task
status: doing
priority: P1
size: L
area: [metals, sim, planets]
depends: []
owner: orchestrator
created: 2026-11-21
done:
---
## Why

The owner decided metals are emergent, with no fixed earliest time: each gas parcel and star carries metallicity raised by supernovae and winds, and planets read the host's metallicity, so early stars have no rocky worlds.

## Done when

- Metallicity columns exist and are hash-neutral until read (the B4 design).
- Planet generation reads the host's metallicity behind a switch; early stars get no rocky worlds.
- Old saves keep their planets: the stored rules version decides whether the old generator is used, or the welcome card says the worlds changed.

## Notes

- Split out of LB-6 on 2026-11-21: with saves surviving updates (LB-4) each piece can land behind its own switch, off path bit-identical, and flip on its own.
- Source: G4/G5 batch plan (B4, B5) in the session plan; [civilisation gaps](../docs/design/2026-11-20-civilisation-gaps.md).
