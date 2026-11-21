---
id: LB-69
title: Saves: tolerant restore wipes feature state that a newer feature creates at install
kind: bug
status: done
priority: P1
size: S
area: [saves, sim]
depends: []
owner:
created: 2026-11-21
done: 2026-11-21 ac206df
---
## Why

Region.restore deletes every featureState key and assigns the saved ones, on the strict and the tolerant path. If a newer feature creates its state when it is installed, rather than through a lazy accessor with a default, an old save without that key would restore with the key missing. The feature would then read undefined. No rehearsal covers this: the classic-into-A test does not count, because A's extra keys only appear after stepping.

## Done when

- Every feature's featureState access is listed, with the key name, whether it is created at install or lazily, and whether a missing key is safe.
- If any key is created at install, the tolerant restore merges the saved state over fresh state instead of wiping it, and the strict path is unchanged.
- tests/save-tolerant.test.ts gains a rehearsal: delete a construction-time featureState key from a classic save, restore tolerantly, step 1,000 steps.
- No golden moves.

## Notes

- Found in the advisor review after LB-67 (2026-11-21). It blocks LB-62 and the sim side of LB-64, which add feature state.

- Probe (tmp/planets-rt/featurestate.md): 22 keys. 10 are created at install and 4 at construction (gameRegion.ts: starGrowth, envelopeEscapes, quasarFeedback, galaxyA); 8 are lazy. No crash path was found. Missing keys cause silent behaviour changes through presence gates: smbh capActive, and the starGrowth, quasarFeedback, galaxyA and envelopeEscapes checks. Construction-time keys are never recreated. This matters for LB-61: an old save restored into a universe whose defaults have flipped.
- Landed as ac206df. The classic rehearsal covers starGrowth. galaxyA exists only in the cosmos box, so its merge is not rehearsed. Correction (LB-61 step 0): on resume, main.ts start() builds the host from record.options and record.seed. The URL only picks the record, so a save keeps its stored galaxy model.
