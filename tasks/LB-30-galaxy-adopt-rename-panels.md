---
id: LB-30
title: Galaxy adopt, rename and the forecast, time-lapse and photo panels
kind: task
status: backlog
priority: P2
size: L
area: [galaxies, ui, names]
depends: [LB-6]
owner:
created: 2026-11-21
done:
---
## Why

Several galaxy UX parts are built but not wired: adopting and renaming galaxies (NameBook and Your stars), the encounter forecast line, and the time-lapse and photo buttons. Galaxy identity needs the sim-side ids from the physics batch.

## Done when

- Each has a visible control, a legend entry and a first-use hint.
- Galaxy names survive a resume.
- Time-lapse and photo open from the galaxy card.

## Notes

- Source: woolly plan, "G4/G5 batch plan" (B3, B8). The UI rule is in the memory ui-intuitive-feedback note.
- 2026-11-22 swarm audit: L10-5 in LB-88.

- Parked code (kept, LB-88): see the notes in LB-88 for what stays in src until this task wires it.

- Code kept for this task (LB-88): src/ui/photoMode.ts and src/galaxies/timelapse.ts run only in tests; wire the key and button here.
