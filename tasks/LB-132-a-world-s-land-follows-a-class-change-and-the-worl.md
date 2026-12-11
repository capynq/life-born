---
id: LB-132
title: A world's land follows a class change, and the world lives on after its civilisation: death and rebirth fully simulated
kind: task
status: doing
priority: P1
size: M
area: [sim, civs]
depends: []
owner: claude
created: 2026-11-28
done:
---
## Why

## Done when

## Notes

## Why
Owner, 2026-11-28: "Should be first after pause. Life should be well fully simulated and even after it dies and reborn." This is the first job after the Milestone 1 pause, before comets (LB-129).

## What is wrong today
- A home world's land is built once from its land key. When the planet changes class (the player's warmer or cooler, a strike, or ageing after the civilisation ended) the sim's world record keeps the old land; the page paints the countries solid over today's surface (LB-124 notes, design `docs/design/2026-11-27-world-sim.md` 3.4). Measured on seeds 1 to 3: no live world drifts without the player; about 22% of ended worlds sit on a planet that later changed class.
- An ended world is frozen to what survives (64 kept). Nothing on it changes afterwards, and a later life or people on the same planet start from nothing.
- Snapshots keep no land key, so a past map is drawn on today's land.

## Scope to design first (a design note for the owner before any build)
- Land that follows class changes: rebuild from a new land key, move or drown countries and cities truthfully, with events.
- A world after its people: ruins decay, land changes, life falls back and climbs again (the life ladder already runs per world); a new civilisation on the same world finds the ruins.
- What "fully simulated" must cover and what stays a record; cost against the 10% speed rule; `RULES_VERSION` bump (no save compatibility owed).

## Notes
- 2026-11-28 Filed from the owner's answer. Integrator's reading of "even after it dies and reborn" is in docs/decisions.md; confirm it in the design note.
- 2026-12-11 Claimed. Design note for the owner: `docs/design/2026-12-11-worlds-that-live-on.md` (three questions at its top; nothing is built until they are answered). Checked in the code: the land key is captured once at the founding and never rewritten; region shapes depend on the seed only, so regions survive a rebuild; a record is keyed by its civilisation and a returning people does not reopen it; nothing lowers life when a civilisation ends, so a second people needs a lethal setback first. Slices: A land follows the key (worlds pins and RULES_VERSION 15), B places with ruins that wear and are reused, C minds fall back (life and civ pins; measured before it is built). A held prototype of slice A and a seeds 1 to 3 measurement (key changes, endings by cause, second foundings) are running; their results go here.
- 2026-12-11 Measured, seeds 1 to 3 to 120 game-min, no player (raw JSON and the probe in `~/.claude/plans/life-born-world/lb132m/`). Live worlds off their founding key: 3 of 17, 11 of 23, 7 of 21, by the temperature bucket only. Ended worlds off their key: 36 of 54, 36 of 64, 44 of 63, class included; dead a median 3.5 to 4 Gyr. Home endings by cause: self 12, 11, 12; faded 29, 42, 35; other 5, 5, 13; cosmic 4, 6, 5. Second peoples on one world: 3, 1, 3, every one after an impact, 0.65 to 5.8 Gyr after the first ended. Slice C upper bound: 16.7, 21.0, 15.2 more peoples a seed (16 to 23%). The 64 cap already dropped 4 and 9 ended records on seeds 2 and 3. Home peoples: 73, 91, 94; every big galaxy holds 3 to 50 of them, so "minds in about one big galaxy in two" (2026-11-23) does not hold today; told to the owner, not retuned. Seed 3 slot 38401:0 has a runs count of 2 with one home people (probably the claimed-world rule; not checked).
- 2026-12-11 Held prototype of slice A: `~/.claude/plans/life-born-world/lb132a.patch` on e89e01f (not applied; the builder's own checks only). A dated land row (ROW_KIND 8) in the civ row queue, detection at trait flips and hand climate steps plus a 300-step poll, a pure remap (`src/systems/world/remap.ts`), ruin causes drowned, iced, dried, snapshots with their land key, RULES_VERSION 15. Sent back for: silent temperature flips (log and picture only on a class, wet or bare change or a lost city or region), a land cause instead of "conquered" for a country that loses all its land, and the long real-civ world case. Owed before landing: the owner's answers; the page side in the same commit (strip word and icon, chronicle case, the Closer view's cause mirror, the era-picture test in `fromWorld.ts`, past maps on their own land; Opus work); the full suite; the speed gate; the CLAUDE.md rules paragraph.
- 2026-12-11 The held prototype has the three corrections (builder's own checks: typecheck, comment and size checks clean; 241 tests pass; the long seed 2 real-civ world case passes, 318 s; no pin moved beyond RULES_VERSION 15, the save-startup and civ-seat-sim step lists and the world-sim-tables tap filter). A country emptied by a land change ends at once with `countryFell`; the page chronicle has no case for `countryFell` or `landChanged` yet. `git apply --check --3way` is clean on fb49a10. Not re-run by the integrator and not applied: it waits on the owner's three answers.
- 2026-12-11 OWNER ANSWERS: the lasting-place reading, yes; minds fall back, yes; ruins realistic (about 1 Myr [t], not the 1 Gyr default); the "one big galaxy in two" target is dropped. Consequence for slice B: ruins are a closed-form function of the death year with a short life, so reuse by a later people is rare and the "built over" link is low priority; places, one history strip and the return to a lost birth world remain. Build order: A (with its page side), then C, then B.
