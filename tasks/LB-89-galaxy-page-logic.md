---
id: LB-89
title: Galaxy page logic
kind: task
status: done
priority: P2
size: M
area: [galaxies, ui]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 3f29f66
---
## Why
Batch I of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: A galaxy's AGE follows its oldest living star, so it can drop or read 0. 'Heart % of its stars' can pass 100%. Every merger logs a starburst. The TYPE line lags 120 s behind the list colour.

## Done when
- Galaxy age counts from its first member's birth, the heart share has one denominator, starbursts come from birth rate, and type has one source.
- Rule: Fix the cheap ones now; sim-side galaxies (LB-62) replace the rest.
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: page only; most of it goes away with LB-62.

Items (severity, recheck verdict, audit id):
- medium, confirmed, CARD-6: Galaxy AGE follows its oldest living star, so it can fall or read 0
- medium, confirmed, L16-5+LB-14: Heart "% of its stars" uses different denominators; can pass 100% (LB-14)
- medium, confirmed, L16-1: Chronicle logs a starburst on every merger or member gain
- medium, confirmed, L16-2: Galaxy TYPE lags 120 sim-s; list and colour use the raw type
- medium, confirmed, L16-3: "Too metal-poor for rocky worlds" shown where rocky worlds form (LB-63)
- low, confirmed, L16-4: Habitable band closes at Z 2 though rocky worlds still form (LB-63)
- low, confirmed, L16-8: Label dropped for one call fades back in from 4 percent
- low, confirmed, L16-7: Finder, edges and labels rank galaxies by different counts
- low, unverified, R-2: One galaxy name drawn three times on the map
- low, unverified, R-c2-1: Galaxy finder rows may stop taking clicks after the first pick
- Done in 3f29f66. Fixed: CARD-6, L16-5, L16-1, L16-2, L16-8, L16-4. Partly: L16-7 (labels and list share the count; edge markers were removed in LB-95), L16-3 (poor line uses the innermost rocky threshold; the band keeps the outer-slot threshold, no radius-to-AU map). Refuted in the browser: R-2 (8 samples, no duplicate label), R-c2-1 (4 sequential finder picks). Verify: full 2,256 / 5 skip / 0; build OK.
