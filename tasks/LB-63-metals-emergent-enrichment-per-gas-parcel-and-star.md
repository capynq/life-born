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
- 2026-11-22: design and prototype in docs/design/2026-11-22-emergent-metals.md (Opus; prototype patch tmp/metals/metals-prototype.patch, five tracer columns, measurement only). The tracer is hash-neutral (seeds 1-3 equal every 300 s to 40 min; every golden passes with it forced on), metals are conserved to 8e-12 over 24 baryon paths, and the cost is +0.7-1.0% per window. Recommended yields: prompt 0.016, Type Ia Z + 0.35(1 - Z), half of each fresh yield shared to nearby gas. New-star median 0.26 Z_sun at 5-10 min and 1.16 at 30-40 min. Landing the column needs RULES_VERSION 2 -> 3 (identity migration) and the save-components pin. Found LB-75 and LB-76. Waiting for the owner on section 11.
- 2026-11-22 owner: prompt channel with the recommended yields; tracer on by default when it lands; giants beta = 1; LB-75 and LB-76 fixed first on their own re-pin. Next: build the tracer (one column, default on, RULES_VERSION 3) after LB-75 and LB-76. The page readout and the planet rule wait for LB-64.
