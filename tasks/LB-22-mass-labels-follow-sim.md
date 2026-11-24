---
id: LB-22
title: Mass labels follow the sim supernova rule
kind: bug
status: done
priority: P2
size: M
area: [sim, ui, stars]
depends: []
owner:
created: 2026-11-21
done: 2026-11-24 8f3ca1f
---
## Why

The sim explodes stars from 35 game mass, but cards label those stars 2.9 solar masses, about 2.7 times low against real 8 solar masses. A 35-mass star lives 0.69 Gyr against 40 Myr for a real 8 solar mass star. Labelled masses top out near 3.3.

## Done when

- Labels convert with one stated mass scale, and the supernova label follows the sim rule.
- Lifetimes are compared with the physics, and the choice is written in docs/decisions.md.
- The tier-3 power (LB-10) uses the same labels.

## Notes

- Source: plan page v2 "Still being checked" (mass labels) and the clock probe (supernova thresholds, [clock probe](../docs/design/2026-11-21-clock-probe.md)).
- 2026-11-22 swarm audit: CARD-1+VL03-1, L04-1, L04-9 in LB-87.
- 2026-11-23 owner: stretch the labels, keep the physics. True up to 1.5 solar masses, stretched above so supernovae read 8 solar masses (docs/decisions.md).
- Before building: remnants read 0.15 to 0.35 solar masses today, below the 1.5 stretch point, so the stretch alone leaves them low. The owner's pick promised realistic remnant values, so remnants (white dwarfs about 0.6, neutron stars about 1.4, stellar holes 5 and up) need their own label mapping; confirm it with the owner.
- 2026-11-24 owner: remnants get their own realistic labels (white dwarf about 0.6 up to 1.4, neutron star about 1.4 up to 2.2, stellar hole 5 and up), from each remnant's sim mass.
- 2026-11-24: depends on nothing (the LB-6 <-> LB-22 cycle was a board error).
- 2026-11-24 built (lb22): one scale in src/ui/massScale.ts. Stars true to 1.5 suns, then s + 2.53 (s - 1.5)^2 (35 game mass reads 8, the top birth 11.8); white dwarfs 0.6 to 1.4; neutron stars 1.4 to 2.2; black holes 5 at 7 game mass, +0.33 per game mass. Remnant cards read "1.4 SUN · 9.0 SUN WHEN A STAR"; pair readings add up; BLUE GIANT starts at the supernova threshold. Owner follow-up (2026-11-24, "Galaxy scale"): galaxies read in billions of suns and central holes in millions, since each light stands for its region; building.
- 2026-11-24 galaxy scale (lb22-2): a galaxy reads 1e8 times the sum of its lights' readings in words ("ABOUT 10 BILLION SUNS"); a central hole reads 26,667 suns per game mass (4 million at the 150 floor, 27 million at 1000); the hole line reads "BLACK HOLE PULLS LIKE N% OF ITS STARS" (the sim ratio). Known gap: the card knows a heart by its galaxy's name, the hover by the hole state, so an unnamed galaxy's young heart can read differently on the two.
