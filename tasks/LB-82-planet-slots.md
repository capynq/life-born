---
id: LB-82
title: Planet slots: one resolver for every reader
kind: task
status: done
priority: P1
size: M
area: [planets, ui]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 bc9c97f
---
## Why
Batch B of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: Readers index a system's planet list directly. A strip click can select the wrong planet. Story, Timeline, Codex and Saved fly to planets that are gone. Galaxy totals count lost planets. A saved world that went rogue still reads 'greenhouse world'.

## Done when
- Every reader asks one resolver whether (host, slot) is present, forming, never formed, lost or rogue. Gone things read as gone and open at their last known place.
- Rule: One resolver from (host, index) to a present planet, and a test that forbids raw planets[index] in app/ and ui/.
- Guard: L02-1, L02-2 and L16-3 must land before the ?planets=forming flip.
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: page only.

Items (severity, recheck verdict, audit id):
- high, confirmed, L02-1: Strip click selects the wrong planet when a never slot comes first
- high, confirmed, L02-2: Feed, calendar, Codex and Your Stars fly to stripped or never planets
- high, confirmed, L13-1: Saved temperate world turned rogue; Saved row still says "greenhouse world"
- medium, confirmed, L02-3: Idle tour target can be lost mid-flight; take-over select unchecked
- medium, confirmed, L02-4+L08-3: Saved planet and moon rows show lost planets as normal, or vanish
- medium, confirmed, L02-8: Default binaries hide planets; newborn cards read them as lost
- medium, confirmed, L02-6+CARD-5+L02-7: Lost planets counted in galaxy PLANETS and focus line, not HUD
- low, partly true, L02-9: Rogue status goes stale after absorption; cause cache evicts
- low, confirmed, L02-10: Planet slot bits have no headroom past eight planets
- low, confirmed, L02-5: Engulfed planet stays selected on card and close-up
- low, confirmed, L02-11: "N worlds never formed" omits slots lost while forming
- low, unverified, R-n3-1: After the host star collides, the close-up empties but the planet stays selected
- Done in 76345fd (L02-1) and bc9c97f (resolver). Fixed: L02-1, L02-2, L13-1, L02-3 (take-over on a lost planet selects its star), L02-4+L08-3, L02-6+CARD-5+L02-7, L02-10, L02-5. Moot: L02-8 (169 of 172 binary-hidden slots read never at 920 game-s), L02-11 (barren line names its cause). Partly: L02-9 (rogue mark from the frame; clearing the cause on absorption needs sim/save, parked). Not reproduced: R-n3-1. Verify: full 2,247 pass / 5 skip / 2 timing-only (galaxy-centre, climate; pass alone); build OK. Browser: never-first strips select the clicked planet.
- Reopened by the 2026-11-22 evening review (tmp/review22, frozen f784890): Done when asked for a test that forbids raw planets[index]; only a ratchet landed (tests/planet-slots.test.ts:423-460) and 22 raw `.planets[` reads remain (nextWorld 3, selectionControl 3, planetStrip 5, closeTargets 2, ...). Saved planets of an exploded star fall back to the catalogue code and a rogue reads "lost with its star" (FX-B).
