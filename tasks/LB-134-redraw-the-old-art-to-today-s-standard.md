---
id: LB-134
title: Redraw the old art to today's standard
kind: idea
status: doing
priority: P2
size: M
area: []
depends: []
owner: claude
created: 2026-12-22
done:
---
## Why

Owner, 2026-12-22: "consider redesigning old sprites and generation ... find with few agents a places we can improve design in to match our higher standars". The bar is the hexagon-plate swarm they picked the same day (LB-133).

## Done when

- The owner has picked from the before and after sheets, and each picked redesign is in the game, with real screenshots sent.
- Nothing got slower on screen.

## Notes

- 2026-12-22 **Audit, space** (drawn, sent, not picked yet), in suggested order: inside a system (belts, orbits, comet tails); star deaths (a shell shaped by what is left, four nebula shapes); stars on the map (size and glow from mass; the civilisation square moves to the star's edge); star close-ups (too slow while zooming in the sketch, fix first). Later: the Singularity, a star torn apart by a hole, star birth, old remnants close up.
- 2026-12-22 **Audit, interface** (drawn, sent, not picked yet), in suggested order: shields of peoples (shape from the home world, a sign on it); bottom bar and small icons; pictures in the story; card portraits (build with the star close-ups, one look). Later: opening and welcome back, legend swatches.
- 2026-12-22 Owner: also redraw how galaxies look zoomed out, and black holes, with a few animated versions of black holes and neutron stars. Pictures first. This answers the audit's "keep the feeding hole as it is".

- 2026-12-22 **Audit, worlds** (drawn, sent, not picked yet): solid worlds lit from their star with real relief (the base for the rest); planets in the system view cut from their own surface and lit; giants and rings; living worlds, clouds and night towns. Then impact scars, moons, city marks. New detail must be page-only, seeded from the surface: the home-world model reads today's heights and biomes, so changing those would force a worlds re-pin. The bake (16 to 300 ms in the sketch) must be sliced.
- 2026-12-22 **Suggested build order over all areas** (sent to the owner): solid worlds; inside a system (planets, belts, orbits, comets as one job); shields; star deaths; giants, rings and living worlds; stars on the map, close up and on cards as one job; bottom bar, icons and story pictures. Galaxies, black holes and neutron stars join once picked. Sheets and sketch code: scratchpad `art-audit/` (space, ui, worlds).
- 2026-12-22 **Owner: "Build all seven"**, in the suggested order. Sheets and sketches are kept in `docs/design/2026-12-22-art-redesign/`. Step 1 starts once the LB-133 work in the tree (plates, slower wars, planet fixes) is tested and committed.
