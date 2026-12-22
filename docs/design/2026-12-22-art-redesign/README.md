# Art redesign, approved 2026-12-22

The owner's picks (docs/decisions.md, LB-133 and LB-134). The PNG sheets show today beside new and are the target. The `.ts` files are the sketches that drew them: read them for shapes and rules, and rewrite cleanly. They import from a frozen copy in a scratch folder that may be gone, so they do not run from here.

| Folder | Sheets | Main sketches |
|---|---|---|
| swarm | star swarm, design A (plates) was picked | `swarm.ts` |
| worlds | solid worlds, system view, giants, living worlds | `bake2.ts`, `mats.ts`, `shade3.ts` (fast), `tiny.ts`, `sys2.ts` |
| space | inside a system, star deaths, stars on the map, stars close up | `nsystem.ts`, `ndeath.ts`, `nstar.ts`, `nclose.ts` |
| ui | shields, story pictures, bottom bar, portraits | `emblem.ts`, `story.ts`, `dock.ts`, `port.ts` |

Build order: solid worlds; inside a system; shields; star deaths; giants, rings and living worlds; stars on the map, close up and on cards; bottom bar, icons and story pictures.
