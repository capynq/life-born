# A calmer civilisation map (2026-12-22, design only)

Three directions drawn from real saves; `compare.png` first, then `sheet-a.png`, `zoom-a.png` and `routes-a.gif`. The owner picked A (B and C are in `compare.png` only).

- **A, stained glass (recommended).** Ground takes the dark colour of the nearest held star: one thin outer coast, a quiet mosaic where peoples live mixed. A selected people brightens and the others lose their colour. A ring with one arc per people stands round each inhabited galaxy at universe zoom and dissolves as the galaxy opens. War: lighter glass for the rebels and a coral line where the sides touch. Routes are moving lights over the ground and under the stars. View off: only the coast, the capitals and the traffic.
- **B, halos.** A round halo per star, a dark seam where two peoples meet. Honest, but busy in cores.
- **C, city lights.** No ground and no border: the stars glow in their people's colour. The calmest; shows no borders and hides star colours until close.

Cost in bun: a quiet frame 0.27 to 0.44 ms today, about 0.8 ms in A, about 1.1 ms in C; while zooming 1.9 to 3.1 ms today, 1.5 to 2.3 ms in A. A changes 5 to 10 times fewer pixels than today while panning.

Points for the build: A drops the "shared ground" mark (point 7 of the earlier civilisation answers in `docs/decisions.md`); nebulae must stay out of the grey fade; hover only brightens the coast; banners and shields are not in the mock-ups; edges still move while stars move, about as much as today.
