---
id: LB-9
title: Civilisations: globe growth, turning points, trade and endings
kind: task
status: next
priority: P1
size: XL
area: [civs, economy, ui, sim]
depends: [LB-7, LB-29, LB-5]
owner:
created: 2026-11-21
done:
---
## Why

Civilisations are the next layer after life. The owner decided they are mostly peaceful, the leader holds most of the galaxy, and the first civilisation appears about 30 to 45 minutes in at 1x speed, zoomed out.

## Done when

- The first civilisation appears about 30 to 45 minutes in at 1x speed, zoomed out, on three seeds.
- Settlements grow into city lights that can cover the globe, visible in the close-up.
- There are 3 to 6 turning points per civilisation. A saved civilisation slows to years per second and asks; others decide for themselves.
- Colonies favour rich systems (rings, asteroid belts, icy moons, the star). Mining, storage and trade links exist, and shortages can cause conflict.
- Territory is tinted on the galaxy map, and endings are self-made, cosmic, by another civilisation, or fading out. A dead civilisation becomes a story entry with no fail screen.

## Notes

- Sources: [colonies](../docs/design/2026-11-21-colonies.md), [game design](../docs/design/2026-11-21-game-design.md), plan page v2 "Civilisations".
- Needs the probe in LB-29 first. Clock: LB-5.
- 2026-11-22 swarm audit: L10-6 in LB-88; L12-civ-10, L12-civ-8, L12-civ-7 in LB-91.
- 2026-11-22 decision: colony ships at about 0.01 c (one hop 160 to 370 kyr between lights 480 to 1,120 pc apart; a galaxy crossing 13 to 31 Myr). See docs/decisions.md and the colony table in docs/design/2026-11-22-swarm-audit.md.
- 2026-11-23 owner: a colony is a neighbouring light the civilisation settles; a territory tint spreads light to light on the galaxy map at the 0.1 Myr/s rung, and the home globe fills with settlements (docs/decisions.md).
- 2026-11-24: budgets and the coarsening curve from LB-29 (docs/design/2026-11-24-trade-scope.md section 9); the clock from LB-5 (docs/design/2026-11-24-civ-clock.md); life from LB-7 (minds at about 0.1 to 0.15 per long-lived world, so many civilisations: size the caps).
- 2026-11-24 from the life replay: plan for 5 to 9 new civilisations per 10 game-min after 60 min and 7 to 15 alive at 60 min; fine ticks at 2 us or less, or a count-keyed queue. LB-9's design must settle whether the 20,000-year fine window is per civilisation or per turning point. Do not size anything on the 90-min figures (they read high).
- 2026-11-25 from the capture pack and readers (tmp/capture/readers): after First minds (about 35 game-min on seed 1) the screen goes quiet; no toasts from about 37 to 55 min and the map reads static from about 45 min. That window is what civilisations must fill: the design must say what the player sees and hears from the first minds onward (no new toasts for their own sake; civ events carry the late game).
