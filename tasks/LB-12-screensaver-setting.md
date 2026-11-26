---
id: LB-12
title: Screensaver setting: cosmic only by default, optional worlds and civilisations
kind: task
status: done
priority: P2
size: S
area: [ui, settings]
depends: [LB-7, LB-9]
owner:
created: 2026-11-21
done: 2026-11-26 1e2c101
---
## Why

The idle view should be cosmic by default. The owner wants a setting that also lets the idle director visit worlds and civilisations.

## Done when

- A settings control exists, with cosmic only as the default. It is stored only when it differs from the default.
- With the option on, the idle director visits worlds and civilisations.
- Help and the legend are updated, and the pins are re-pinned on purpose.

## Notes

- Decision: [docs/decisions.md](../docs/decisions.md) 2026-11-21 (screensaver). The idle director (E1) is built.
- 2026-11-22 swarm audit: L01-1, L01-2, L19-1, L20-1, L11b-2, L20-3, L01-3 in LB-80.
- 2026-11-26 builder note (saver12, page only, status unchanged): Settings > Comfort > "Tour worlds" (Off by default; `tourWorlds` stored only when true). On: the idle tour also stops at worlds and civilisations. Picker `src/app/tourWorlds.ts`: saved planets, then civ home worlds (CivBook), then living worlds (LifeBook alive rows), then habitable ones; nearest first within a tier, one lap before repeats, its own lap (the N key's cycle is untouched). It only picks; `IdleTour` clears the selection, then `flyWorld` rides the planet (`cam.rideTo`, arrive 'ride', brackets), then `begin`. Cadence: a world stop after every `WORLDS_EVERY` (2) stops that were not worlds, the first stop may be one; a lost planet ends its stop (`worldAlive`). The dormant path had three defects, fixed here: `somethingToVisit` called the picking-and-flying `tourWorld` every tick (now side-effect free `hasWorld`, cached 1 s); the world flight started before the selection was cleared, which ends a ride; worlds ahead of the ordinary galaxy picks with no cadence. `NextWorld.tour()` is gone. `DIRECTOR_TIP` no longer claims habitable worlds. No CONTROLS/LEGEND change: the idle tour has no entry there, the Settings row and its tip are enough, so no FNV or count pin moves. Open: a civ-world stop is a world stop (no separate civ stop kind); a watched civ's ask still gates the tour as before.
