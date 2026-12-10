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
