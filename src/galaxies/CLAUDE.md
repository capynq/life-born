# Galaxies derived on the page

- `tracker.ts` runs a friends-of-friends pass about every 2 s of wall-clock time, with an "established" rule. A galaxy's uid is a page counter and its name comes from `identityOf(worldSeed, anchorId)`. `membership`, `binding`, `morphology`, `chronicle`, `forecast` and `heartLatch` build on it.
- So galaxy identity is not part of the deterministic sim and can depend on speed.
- The sim has its own galaxy records (`src/features/galaxyRecords`, one per halo); the page tracker does not read them.
- Their painted forms are in `src/render`.
