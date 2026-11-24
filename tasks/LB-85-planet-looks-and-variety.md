---
id: LB-85
title: Planet looks and variety
kind: task
status: backlog
priority: P2
size: L
area: [render, planets]
depends: []
owner:
created: 2026-11-22
done:
---
## Why
Batch E of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: Desert, barren and frozen are 72–80% of all planets. Cold rocks, super-earths and oceans are painted as ice sheets, so frozen and super-earth look the same. Heat never shows above 350 K. Every moon close-up is a barren rock. The light is the same for an M dwarf and a 40-solar-mass star, the host star is never drawn, and a moon's parent is drawn smaller than the moon.

## Done when
- Planets of one class differ by temperature, mass, metals and age. Ice appears only where water ice is plausible, hot worlds glow, moons look like their kind, starlight takes its star's colour, parent and moon are drawn to scale, and each class has its own strip colour.
- Rule: Render-only changes land together with one pixel re-pin. Classification and generator changes (the lava threshold, icy ocean worlds, hot giants, tidal locking) join the G re-pin.
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: render only, one pixel re-pin; generator items join G.
Rests on the planet-kinds recommendation (variety now; new kinds in G). Confirm with the owner before building the generator half.

Items (severity, recheck verdict, audit id):
- medium, confirmed, L05-1: Hot icy planets labelled FROZEN and painted as ice sheets
- medium, confirmed, L04-3: Wet icy worlds skip the barren rule; tiny ice worlds read habitable
- medium, confirmed, L04-4: Frost ring drawn from luminosity, composition from a fixed cutoff
- medium, confirmed, L15-4: Lava worlds never form around stars below about 1.1 Lsun
- medium, confirmed, L15-5: Icy wet oceans appear only around bright stars
- medium, confirmed, L05-3: Heat above about 350 K never reaches the globe
- medium, confirmed, L04-5: Habitable windows end early for inner-zone worlds and massive hosts (LB-7)
- medium, confirmed, L04-7: Gas-giant radius law does not meet ice-giant law at 30 Earth masses
- medium, confirmed, L05-2+L15-3+L15-8+VL15-1: Cold dry rocks, super-earths and oceans painted as ice sheets
- medium, confirmed, L05-4: Moon close-ups always show a barren moon; card says icy or volcanic (follows LB-77 (done))
- medium, confirmed, L15-2: Barren and super-earth strip discs are identical
- medium, confirmed, L05-9+L12-civ-21: No tidal locking; day length ignores orbit and host mass
- medium, confirmed, L06-1: Host type does not change close-up light; M dwarf equals 40 Msun
- medium, confirmed, L06-6: Moon sizes are floored and capped; tiny moons look huge
- medium, confirmed, L06-7: Moon close-up draws the parent smaller than its moon
- medium, confirmed, L13-5+L04-11: A temperate world jumps to 686 K within a minute at 64x
- low, confirmed, L15-6: No hot or puffy giants; gas giants always beyond 2.7 AU
- low, confirmed, L05-10: Ocean drains in one step when a star ages past the zone edge
- low, confirmed, L05-5: Volcanic moon roll is per parent, so inner moons match
- low, confirmed, L05-6: Ring chance, tilt and colour follow a hash, not physics (LB-10)
- low, confirmed, L05-7: Surface cache key omits ring inputs
- low, confirmed, L05-8: Giant band palettes never vary; hot giants show no heat
- low, confirmed, L15-7: Greenhouse worlds are drawn as banded giants
- low, confirmed, L06-2+L06-3+VL06-1: Host star never drawn; companions fixed at 300 px and 2 px
- low, confirmed, L06-4: Mid companion light saturates at a cap; close companion gives none
- low, confirmed, L06-5: Planet surface never shows its ring's shadow
- low, confirmed, L06-9: Close-ups never show their galaxy; rogue light ignores the galaxy
- low, partly true, G-2: A 491 K desert shows white-blue specks like ice
- From LB-86, L17-19 (medium, confirmed from code): decorative layers run as bright as real orbits. Belts draw at 0.7 against 0.4 for orbit lines, the P ring reuses the habitable-dot colour, the galaxy band runs at 0.5, and the galaxy reach is at full strength on select. One named dim level is a render change, so it joins this batch's pixel re-pin; check a screenshot first.
- Render half done in 8c0b01b: L05-2+L15-3+L15-8+VL15-1, L15-2, L05-8, L15-7, G-2 (look per planet), L05-1 paint, L05-3, L05-4, L05-5, L06-1, L06-6, L06-7 (clamped: 1-1.5x moon, at most half the view), L06-2+L06-3+VL06-1, L06-4, L06-5, L06-9 glow half (owner question Q14), L05-7, L13-5+L04-11 page side. Verify: full 2,294 / 3 skip / 0; build OK. Still open: L05-10 gradual ocean drain (render, per-bucket surfaces), L05-1 label (classifier), L06-9 rogue ambient, L17-19 dim decorative layers (from LB-86), and the generator items waiting for the planet-kinds decision: L15-4, L15-5, L15-6, L05-9, L12-civ-21, L04-7, L04-3, L04-4, L04-5, L05-6.
- Reopened by the 2026-11-22 evening review (tmp/review22, frozen f784890): a 216 K desert still reads icy and a 715 K desert keeps water-like patches; the companion star is an unlabelled dot (L06-3 "label the companion" not done); a class flip flashed the flat disc (FX-B).
- 2026-11-23 owner: sub-Neptunes, rare hot Jupiters, tidal locking for red-dwarf zone worlds and icy ocean worlds land in one sim batch before life odds are tuned (docs/decisions.md).
- 2026-11-24 recheck: generator src/systems/generate.ts uses one sequential Rng per star, so new kinds must draw from a separate hash32 salt to keep existing slots. pickComposition gives rocky for every x<1 (no hot Jupiters); icy ocean only inZone && wet; LAVA_K fixed 1000 K; dayLength has no host or orbit input (tidal locking is page-only work). Changes to generate.ts or formation.ts move the sim goldens.
- 2026-11-24 sim batch (the planet rules are frozen before life odds). Built: sub-Neptunes (2-15 Earth masses, 2-4.1 radii, about 22% of slots; inner rocky slots draw them from a salted hash, 35% inside x 0.2, 22% to x 0.5, 10% to x 1), hot Jupiters (slot 0, 0.043-0.1 AU, 100-1000 Earth masses at 1.3x the gas-giant radius, no moons, e x 0.15; spec rate 2%, kept at 0.7% for a Sun-like star at solar metals, uncapped 10x per dex of metals, host mass squared; one that forms clears every other slot inside 0.4 AU, one that fails leaves slot 0 empty), tidal locking (locked inside 0.45 AU x M^(1/3) of its host, 3:2 resonant above e 0.2; day = year; a locked world under half an Earth mass is `nightFrozen` and not habitable), icy ocean worlds (a wet world of 0.5 Earth masses or more beyond the zone's cold edge, rock or ice; never habitable, `holdsHiddenOcean` is the hook for LB-7), ultra-short-period rocks (5% of systems, 0.008-0.08 AU: lava around dim stars, L15-4), one frost line at 2.7 AU for every star (L04-4), one giant radius law meeting the ice giant at 30 Earth masses (L04-7), icy worlds classified like rock (hot ones lose their ice, tiny ones are barren, L05-1 label and L04-3). Closes L15-4, L15-5, L15-6, L05-9+L12-civ-21, L04-3, L04-4, L04-7 and the L05-1 label.
- Left, with reasons: L04-5 (habitable windows: LB-7 decided a world needs no minimum window); L05-6 (ring chance and tilt: physics belongs with LB-10, no mix effect); L05-10 (gradual ocean drain: render only, per-bucket surfaces, no mix effect); L06-9 rogue ambient and L17-19 dim decorative layers (render only, wait for a screenshot judgement).
- 2026-11-24 landed (lb85): sim rules and page looks; mix at 1,800 s on seeds 1-3: sub-Neptune 27.6%, desert 25.7, barren 17.4, frozen 10.9, icy-ocean 7.9, lava 4.1, greenhouse 2.1, gas giant 1.8, temperate 1.4, ocean 0.5, super-earth 0.5; habitable 195 -> 119. 25% of slots change spec. No speed change. Owner: keep real rates; hot Jupiters follow metals; icy oceans may climb the full ladder. Open render items: L05-6, L05-10, L06-9, L17-19 (no effect on the mix). Lab sample labels were wrong before this change (sampleClassOf; nothing in the game reads it).
