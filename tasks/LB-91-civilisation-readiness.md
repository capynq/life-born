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
- 2026-11-26 triage (t91, HEAD 5bdbf28, read-only): 20 items checked against today's code: 15 FIXED, 2 OBSOLETE, 3 OPEN. Details:
- 2026-11-26 triage: L12-civ-1: FIXED. The sim now reads the one habitability predicate (src/features/life/facts.ts via systems/habitability slotMode and habitabilityLight) and keeps a per-slot history in SystemRecord.life: spell start `since`, continuous `run`, `endedAt` and `cause` (src/systems/life.ts:20-32, shiftMode). The history keeps the last break cause, not a capped list; that was judged enough for the ladder (LB-7, 8f86925, d615b97).
- 2026-11-26 triage: L12-civ-2: FIXED. Survival probe run and written up: docs/design/2026-11-24-life.md section 5 (about half of surface first-life worlds can reach minds on time alone; brightening is the main killer, impacts take part in about 30% of failures). It fed the LIFE table tuning (5a7668e, scripts/lifeTune.ts).
- 2026-11-26 triage: L12-civ-3: OPEN (low, cosmetic). The sim and the strip history use the record's bornAt (sysBornAt is now a frame column, protocol.ts:59; systemHistory reads hostBornAt), but the "forming · about N Myr to go" note still counts from the body's age: src/app/worldLookup.ts:162 passes frame.age[index] to formingNote (src/ui/systemHistory.ts:17), and formingLeftMyr has no caller left. Fix is to pass bornAt-based host age. Owner: new (S, page only), or fold into LB-99.
- 2026-11-26 triage: L12-civ-4: FIXED. Records that predate life are back-filled once and silently by src/features/life/backfill.ts (spell start walked back along the light curve, ladder and LB-65 base impacts replayed to now); RULES_VERSION 11 (migrations[10], no-op) with the fixtures loaded by tests/save-tolerant.test.ts; later bumped to 12 for civs with the same pattern.
- 2026-11-26 triage: L12-civ-5+VL12-1: FIXED. One minds table: LIFE in src/config.ts:265-284 (mindsPass 0.92, iceMindsFactor 0.65, mindsFloor 1,800 s). docs/decisions.md 2026-11-24 line "Minds odds: about 0.1 to 0.15 per long-lived world" replaces the three formulas and the "one galaxy in two" target. Note: the older 2026-11-23 decisions line still says "one big galaxy in two"; the later line supersedes it (a one-line "superseded" tag there would avoid confusion).
- 2026-11-26 triage: L12-civ-6: FIXED. The built ladder is the single seven-rung (four under ice) LIFE table, config.ts:264-284, with docs/design/2026-11-24-life.md section 3 as its description. The 2026-11-21 life model and game design ladders are advisory history, no code reads them.
- 2026-11-26 triage: L12-civ-7: FIXED. LIFE calibrated on the 6,000-cap sim: first-minds medians 33 to 34 min, with a minds floor of 1,800 s after the habitable run starts, inside the owner's 30 to 45 window (config.ts:264 comment, decisions 2026-11-24). Whether the first civilisation lands 30 to 45 min on three seeds is a LB-9 Done-when line, not this item.
- 2026-11-26 triage: L12-civ-8: FIXED (decided and built). docs/decisions.md: colony ships travel at about 0.01 c and a spreading galaxy runs at about 0.1 Myr/s (galaxy rung, 2 to 5 min on screen); src/systems/civ/config.ts:17 shipC 0.01, probes 0.001 c; the years-per-second picker (LB-118, 538bf40) replaced the focus-driven rungs.
- 2026-11-26 triage: L12-civ-9: FIXED. FrameData carries lifeRows (life entries per host) and the civ tables civRows, civEpitaphs, civAsks, civLights, civShips (src/worker/protocol.ts:77-84; src/features/life/frame.ts, src/features/civs/frame.ts). The old `life` column is still the star fuel column; the name clash was accepted.
- 2026-11-26 triage: L12-civ-10: FIXED. The globe now has producers: lifePaint (LB-117, e887524, life from the first step), civPaint and civFields (LB-9 C6, cf9ac12) and colony worlds (LB-119, 9944fc6), fed from the frame tables through src/app/civLayer.ts into the close globe overlay.
- 2026-11-26 triage: L12-civ-11: FIXED. wantsSave is gated on `progressed()`, which counts a new step or a new civ-clock year (src/worker/simHost.ts:152-166), so the timed autosave fires at slow world rungs; the command log is also capped on every save (simHost.ts:176). LB-5 done (707eeda, c92a193).
- 2026-11-26 triage: L12-civ-12: OBSOLETE. LB-5 is done; the live design is docs/design/2026-11-24-civ-clock.md and 2026-11-25-years-per-second.md (the player picks years per second), so nothing chases the stale items of the 2026-11-21 clock probe. The probe stays as history.
- 2026-11-26 triage: L12-civ-13: OBSOLETE (with one optional follow-up). Impacts are built (LB-65, dda8570): a pure per-planet schedule plus showers from real close passes, read by life through lifeTierOf. The design chose no comet bodies on purpose (docs/design/2026-11-24-bombardment.md), and decisions.md keeps "a supernova harms only its own system, neighbours add a regional hazard rate" (the showers). A neighbouring-supernova or GRB reach term remains an LB-35 idea (events.ts:88,104 still release only the host's own planets); it is not needed for civilisations.
- 2026-11-26 triage: L12-civ-14: FIXED. The sim galaxy key is the halo uid and galaxy records are built on it (LB-62, 25457fb; src/features/galaxyRecords); frame.galaxies ships the rows. Life and civ state are keyed by sysId, never by the page galaxy.
- 2026-11-26 triage: L12-civ-15: FIXED (already at 2026-11-24 recheck): bornZ is stamped always, not only under metals=planets.
- 2026-11-26 triage: L12-civ-16: OPEN (low now). The galactic habitable band is still a page ring only (render/ghzRing, app/galaxies); no sim rule reads it. Life odds were built and tuned without it, so civilisations do not wait on it. Owner: LB-35 (backlog; its depends LB-6 and LB-7, LB-7 is done); it should key the band by halo uid from the galaxy records.
- 2026-11-26 triage: L12-civ-17: OPEN. The sim-side planet cache is still the 512-entry LRU (src/systems/constants.ts:8 LRU_CAPACITY, used by generate.ts:63 and pairDisplay.ts:67); only the page spec memo (specMemo.ts, 8,192) and the life and bombardment tables (8,192) are larger. Live stars pass 512 by about 600 game-s and life, binaries and planetSystems all call systemOfStar. Owner: LB-98 (doing, measure misses at 1,200+ hosts, then size the cache); LB-27 is the same cache issue and should close with it.
- 2026-11-26 triage: L12-civ-18: FIXED. CommandMap now has civWatch and civChoice, year-keyed commands (src/features/civs/types.ts:43, StampedCommand.year in src/engine/commands.ts, 7ed40e9), and the log is trimmed to COMMAND_LOG_KEEP 1,024 at each save (simHost.ts:176, pace.ts:11). LB-48 (backlog) can be closed as done by that, after a one-line check that resume-exact still passes.
- 2026-11-26 triage: L12-civ-19: FIXED. PinKey and PIN_TITLE have firstLife, firstMinds, firstStarfarers, firstContact, galaxyUnited and firstCivLost (src/ui/feedTypes.ts:11, calendar.ts:8-38); civs have their own key, the sim civ id (src/names/civNames.ts, not a star id; renaming is LB-101). Leftover, outside this item: firstKilonova still has text and a pin but nothing emits a kilonova event (grep of worker and features finds none); a dead pin, owner LB-45 (message text one table) or new.
- 2026-11-26 triage: L12-civ-20: FIXED. LB-7's depends is now [LB-85, LB-65, LB-62, LB-66], no LB-6 umbrella, and LB-7 is done (d615b97); the LB-6 and LB-22 cycle was removed on 2026-11-24.
- 2026-11-26 triage: Done-when check. (1) Decisions and probes first: met (owner decisions in decisions.md, survival and trade probes LB-29 done). (2) Sim habitability history, life, clock: met (LB-7, LB-5 done), civilisations in progress (LB-9 C1 to C6 and LB-119 landed; C7 and the 30 to 45 min first-civ check remain in LB-9). (3) Freeze G before life odds, then the survival probe: met in order (LB-85, LB-65 before LB-7 calibration; probe in life design section 5). (4) Every Notes item fixed or dropped with a reason: 17 of 20 are fixed or obsolete as written above; civ-3, civ-16 and civ-17 remain open.
- 2026-11-26 triage verdict: LB-91 is not yet closable. Three open items keep it: civ-17 (owned by LB-98, doing), civ-3 (small page fix, new or LB-99) and civ-16 (LB-35). If the owner accepts civ-16 as a later LB-35 feature and civ-3 as cosmetic, LB-91 can close as done once LB-98 lands; or file civ-3 and civ-16 under their own tasks and close LB-91 now, leaving LB-98 as its last dependency. Also note: closing LB-48 (civ-18) and the stale decisions line (civ-5).
- 2026-11-26 civ-17 FIXED by LB-98 (ca1b64a). Left open here: civ-3 (filed under LB-99) and civ-16 (LB-35). Close this task when the owner accepts those as follow-ups.
