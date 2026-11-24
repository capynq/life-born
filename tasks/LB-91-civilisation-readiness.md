---
id: LB-91
title: Civilisation readiness
kind: task
status: backlog
priority: P2
size: XL
area: [life, civs]
depends: []
owner:
created: 2026-11-22
done:
---
## Why
Batch K of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: Habitability is computed only on the page and keeps no history. There is no survival probe and no backfill for old saves. LB-7's odds give 87–100% of galaxies a mind. A colony wave at real ship speed is over in under a game-second. The surface overlay has no producer.

## Done when
- Your decisions and the probes come first. Then, as the default (no switch): a sim-side habitability history, life, the clock, and then civilisations.
- Rule: Freeze the planet rules (G) before calibrating life odds, and run the survival probe after that.
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: phased, switch-gated.
Rests on the habitable-window and minds recommendations on the audit page. Confirm them with the owner first.

Items (severity, recheck verdict, audit id):
- high, confirmed, L12-civ-1: No sim-side habitability predicate or history; the rule is page-only (LB-7)
- high, confirmed, L12-civ-2: Survival probe that civ-gaps ranks first is filed as no task
- high, confirmed, L12-civ-4: New life state has no backfill for stars already in old saves (LB-7)
- high, confirmed, L12-civ-5+VL12-1: Minds probability written three ways; LB-7 value gives nearly every galaxy a mind (LB-7)
- high, confirmed, L12-civ-10: Surface overlay layers exist but no game code feeds them (LB-9)
- medium, partly true, L12-civ-8: Colony wave at real ship speed is over in under a game-second (LB-9)
- medium, confirmed, L12-civ-11: Autosave never fires at world-focus speed; worker has no speed floor (LB-5)
- medium, confirmed, L12-civ-3: Two birth clocks: sim bornAt is switch-gated; page countdown reads body age (LB-64)
- medium, confirmed, L12-civ-7: Median life chain puts a mind near 27 minutes; window is 30 to 45 (LB-9)
- medium, confirmed, L12-civ-9: Frame has no life or civ columns (LB-7)
- medium, confirmed, L12-civ-13: Sterilising reach is own-system only; comets never spawn (LB-65)
- medium, confirmed, L12-civ-14: A sim-side galaxy key already exists: the halo uid (LB-62)
- medium, confirmed, L12-civ-15: Birth metallicity stored only under metals=planets (LB-63)
- medium, confirmed, L12-civ-16: Galactic habitable band is a page ring; no sim rule can use it (LB-35)
- medium, confirmed, L12-civ-17: Planet-system cache of 512 shared by sim and page will thrash (LB-27)
- medium, confirmed, L12-civ-18: Powers have one command type; command log grows without bound (LB-48)
- medium, confirmed, L12-civ-19: Life and civ firsts have no keys; civs have no record kind (LB-45)
- medium, confirmed, L12-civ-20: Board makes life wait for the whole physics batch (LB-7)
- low, partly true, L12-civ-6: Three life ladders across the docs (LB-7)
- low, still open, L12-civ-12: Clock probe status partly stale (LB-5)
- 2026-11-22 evening: parked by design until the owner answers the habitable-window and minds-odds questions (morning questions Q9, Q10); a civ-readiness map is being written from the frozen build of this evening.
- 2026-11-23: the owner answered the habitable-window and minds-odds questions (no minimum window; one minds table tuned to one big galaxy in two) and the colony questions (a settled neighbouring light, with a territory tint that spreads on the map). See docs/decisions.md.
- 2026-11-24 plan (owner: "do all what we need before civilization work startup"; advisor-reviewed). Scope is the dependency closure of LB-9; LB-8 waits.
  0. Recheck these 20 items against HEAD (ready24, read-only), plus the halo-uid galaxy key and what the sim does at the body cap.
  1. Planet rules freeze, one sim batch at a time: LB-85 four new kinds with the LB-87 remainder; LB-22 labels (page; remnants realistic); then LB-65 bombardment (design first).
  2. LB-62 minimal galaxy records in the sim (Opus); then LB-66 cap 6,000 with LB-72 and LB-73 in one re-pin, measured per window with the speed24 lockM harness at 0 and 6 helpers.
  3. LB-7 life: sim habitability predicate and history (sim input for the rolls, no Story rows), the life component always registered, backfill on fixture save-0d09c47, frame columns; then the minds table on seeds 1-3 (one big galaxy in two, from the sim galaxy records); then the survival probe.
  4. Alongside, read-only: LB-29 trade probe; a civ-tick design for LB-5 (its build waits for civilisations).
  Rules: probes and designs may run in parallel; sim builds land one at a time; one re-pin and one RULES_VERSION bump per batch with a backfill check; speed measured per window, not multiplied; one Opus agent at a time.
- 2026-11-24 recheck (ready24, HEAD 3a60724; tmp/ready24/report.md in the session job folder): civ-15 fixed; civ-8 decided, unbuilt; civ-3, 5, 12, 14 partly; the rest open. civ-20 cycle (LB-6 <-> LB-22) removed today.
