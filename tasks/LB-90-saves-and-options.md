---
id: LB-90
title: Saves and options
kind: task
status: backlog
priority: P2
size: S
area: [saves]
depends: []
owner:
created: 2026-11-22
done:
---
## Why
Batch J of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: Importing a forming universe reopens the default save for its seed. A resumed forming universe loses its options on restart. The bit-exact guard ignores the metal and spin columns.

## Done when
- Options travel with the save, and the guard covers every saved column.
- Rule: Decide at the forming and metals flip; most of these disappear once those become the default.
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: save and page.

Items (severity, recheck verdict, audit id):
- medium, confirmed, L09-1: Importing a forming universe reopens the default save for its seed
- medium, confirmed, L09-2+L09-3: Resumed forming or metals universe loses its options in the URL and restart
- medium, confirmed, L09-7: Bit-exact guard ignores metal, rot and rotAge columns
- low, confirmed, L09-4+L09-5: Late-story era history and idle-tour memory are not saved
- low, confirmed, L09-6: First-light skip's 16x rate is saved, then welcome card cites it
- low, partly true, L09-8: Metals-planets key and system-record fields added without a RULES_VERSION bump
- low, confirmed, L10-1+L10-2+L10-3+L09-9: Save key counts flags the sim ignores, giving one universe several slots
- low, confirmed, L18-2: starLedger keeps one number per birth, forever
