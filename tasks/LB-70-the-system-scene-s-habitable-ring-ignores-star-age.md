---
id: LB-70
title: The system scene's habitable ring ignores star age
kind: bug
status: done
priority: P1
size: S
area: [ui, planets]
depends: []
owner:
created: 2026-11-21
done: 2026-11-21 4f8f97c
---
## Why

viewOf in src/app/frameIntake.ts builds the page BodyView from the frame but leaves out age. src/render/sceneSystems.ts calls hostTimeOf(view, i), which reads a missing age as 0, so the habitable ring in the system scene uses a newborn star's light. The card, the dots, the habitable cache and the globe use the aged light from 7f3bea0. The ring and the card can then disagree about whether a planet is in the zone, which is the class of mismatch the owner reported on 2026-11-20.

## Done when

- The page BodyView carries age, and the scene ring ages like the card.
- A test builds a view from a frame through the same path as the page and checks the ring's light against the card's for an old star.
- Every pin that moves is listed with its old and new values.

## Notes

- Found by the real-time planets rule probe (tmp/planets-rt/rule-probe.md, Q5). The existing ring-light-age test builds its view by hand, so it missed this.
- Landed as 4f8f97c: viewOf carries age. The labs (closeupLab, stellarLab) keep their newborn lone stars by design.
