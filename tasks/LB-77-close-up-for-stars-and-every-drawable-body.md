---
id: LB-77
title: Close-up for stars and every drawable body
kind: task
status: doing
priority: P1
size: L
area: [closeup, render]
depends: []
owner: orchestrator
created: 2026-11-22
done:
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
