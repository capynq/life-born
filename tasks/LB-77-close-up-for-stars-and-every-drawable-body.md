---
id: LB-77
title: Close-up for stars and every drawable body
kind: task
status: done
priority: P1
size: L
area: [closeup, render]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 3baa2ac
---
## Why

Owner, 2026-11-22: "We also should render stars as planets in close up, and all other bodies we can draw." Today only planets and moons have a close-up. Stars, white dwarfs, neutron stars and black holes stop at the system view.

## Done when

- Every body kind the page can draw has a close-up like a planet's: entered the same way, drawn from its real data (mass, age, stage, flags), and left the same way.
- Resume, hit-testing, the card and the help all handle the new close-ups.
- The render cost stays within the close-up budget, and render pins move only on purpose.

## Notes

- Step 0 is a read-only survey (tmp/closeup-bodies/inventory.md), then a design with owner questions, then the build. The build waits for LB-64, which edits the star card and close-up files.
- Survey: tmp/closeup-bodies/inventory.md. Close-ups are planet-only because CloseInput.spec needs a planet (render/closeTypes.ts) and bodyOfSelection returns null without one. FrameData has mass, radius, age, Giant, life, pair columns and holeState, but no spin, tilt, temperature, accretion or disc. Bodies.spin and tilt are set at init and never read. The pulsar period is a hash of the id. The 48 px star portrait (ui/starPortrait.ts) is the nearest base for a star surface.
- Owner, 2026-11-22: all four groups (stars and giants, white dwarfs and pulsars, black holes, rogue planets); Enter again from the system view; real sim data now; a lensed, realistic black hole. Next: an Opus design with a prototype. The build waits for LB-64 and the metals tracer, which edit the same sim, frame and card files.
- 2026-11-22 design (Opus): docs/design/2026-11-22-close-ups-for-every-body.md, with prototype tmp/lb77/lb77-prototype.patch and renders in tmp/lb77/shots. The existing `spin` column is hashed and always zero, so the design adds unhashed `rot` and `rotAge` columns and a `holeFeed` feature-state key. They are hash-neutral: seeds 1-3 equal a pristine copy every 300 s to 2,400 s, and goldens fail only on the save-components column pins. RULES_VERSION +1 (4 after the metals tracer). One spin rule from stored reference values plus age; hole feeding is an Eddington ratio decaying over 2 game-s; young discs come from LB-64's forming data. Star surface 2.0-2.5 ms at R 151; black hole 1.7-2.8 ms at a 24 px shadow.
- Render defects before the build: the feeding disc reads as a lopsided blob, not a thin lensed band over and under the shadow (hard edge on the dim side, a broken photon ring, the jet over the near side); the pixel-gather lensing scrambles the dither into a speckle halo (the design switches to bending point sources only); the giant shows a hard horizontal band. The black hole needs a check against a direct ray trace before it ships.
- Owner, 2026-11-22: mass scale m/12 to match the map dot; one speed-up for rotation (a day becomes 2 s, with a 2 s floor) and the true period on the card; pulsars fade honestly everywhere, including the map and the legend. Other design defaults stand: one neutron-star field, birth spin from the parent gas, disc memory 2 game-s, honest rare protostar discs, the two-step ladder for stars, holes seen at 80 degrees, and the dead spin and tilt columns kept until a grouped re-pin.
- 2026-11-22 black-hole renderer (Opus, tmp/lb77/hole/hole.patch, new files only: src/render/closeHole*.ts, scripts/hole-ref/, tests/close-hole*.test.ts). It is checked against an independent Schwarzschild ray trace: 12,902 disc pixels agree with 2+2 differing, median radius error 3e-4 M, the shadow edge at b_crit. Draw cost 0.37-0.62 ms at a 24 px shadow (budget 2 ms); a table build of 17 ms per size, so pre-warm it at dive start. Side-by-side shots in tmp/lb77/hole/shots/side-*.png match the reference: band in front, arc over the top, fainter arc below, bright approaching side, unbroken ring, jets at the right depth.
- For the page step: dim the quiet ring (the game's ochre ring is far brighter than the reference, where a quiet hole shows almost nothing, and decorative visuals stay dim); draw the starfield through plotStar or bendPoint; call view() before the stars; map the sim's spin sense to lambda's sign and the jet angle to axis; pre-warm the 24 px table on dive. Low lambda is a dim thin disc rather than a puffed hot flow, which is acceptable for now.
- 2026-11-22 sim and frame landed: 1c8d123 (rot and rotAge unhashed columns, src/systems/spin.ts rules, stellarSpin feature, holeFeed decaying over 2 game-s, RULES_VERSION 4) and 2442d0c (frame rot, rotAge, feed and holeJet; FrameIntake.rotationOf and holeFeedOf; dev hook bodies() periodS, pulsar, lambda, jet). Hash-neutral at 0, 2 and 6 helpers on seeds 1-3 to 2,400 s; speed 1.002 against a 1.003 noise pair. Known limits: a pair body shares one rotation; a neutron star born above mass 4.2 (only outside galaxy A with a full dust cap) would beam too long.
- Page close-ups are building on top (Sonnet, tmp/lb77/page) with the black-hole renderer.
- 2026-11-22 page landed: 6b983ac black-hole renderer (new files, ray-trace checked), 3baa2ac close-ups (Enter ladder, stars and giants with real rotation, young-star discs, white dwarfs, honest pulsars on the map and in close-up, lensed holes with a dense bent star layer, faintly lit rogue planets, card lines TURNS, SPIN, FEEDING; optional view.self). Three fix rounds after shots: pulsar star and beams, faded neutron star, white dwarf size, map overlays in close-ups, quiet hole ring, rogue lighting, Back to map, pair roles. verify-b15: full 2,227/5/0, build OK, trace = base except the intended TURNS row (base itself flips a near-tie, LB-79). Pins: CONTROLS 4188749451 -> 3177730513, LEGEND 2805749989 -> 2225218297.
- Costs (bun, ms/frame): Sun-like star R 100 0.65 (R 151 about 2.0), giant 1.3, white dwarf 0.25, pulsar 0.11, hole 0.55 plus its star layer 0.24, rogue 0.09.
- Follow-ups: LB-78 (pair card), no browser shot of a jetting hole (offline shot only), a pair white dwarf uses a fixed 100 Myr cooling age (the sim does not record when a pair component died).
