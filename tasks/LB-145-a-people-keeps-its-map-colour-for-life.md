---
id: LB-145
title: A people keeps its map colour for life
kind: bug
status: done
priority: P1
size: S
area: []
depends: []
owner: claude
created: 2026-12-24
done: 2026-12-24
---
## Why

A people's colour marks its shield, borders, ships, stations and colonies, yet about 85% of peoples get another colour after a reload: the page deals colours in the order it meets peoples and saves nothing (`src/render/civHues.ts`, `assignHues` in `src/app/civLayer.ts`).

## Done when

- The same people has the same colour live, after any number of reloads and in a second tab, also when it has broken away or ended.
- Peoples of one galaxy are told apart at least as well as today.

## Notes

- 2026-12-24 The page lacks one fact: the galaxy a people was born in, which mergers overwrite. Plan: save `birthGalaxy` once in `newCiv`, send it in `civRows` and `civEpitaphs`, and deal colours in id order, each taking the hue farthest from the older peoples alive in its birth galaxy. Measured on `late`: same hue among galaxy-mates 4.0% (today 4.6%), nearest distance 31.4 (32.1), no pair with the same hue and texture.
- It needs a new `RULES_VERSION`, so it goes in the same batch as LB-144 wave B, together with the two dead saved fields.
- No page-only rule is good enough: without the galaxy 72% of crowded galaxies repeat a hue.
- 2026-12-24 Lands before LB-144, not with wave B (owner: old saves do not matter before publishing).
- 2026-12-24 Done. `birthGalaxy` is saved and sent, colours are dealt in id order, textures tell peoples of merged galaxies apart. No look changed over 200 points and 10 reloads on each of five universes. Same hue among mates about as before (4.3% against 4.6% on `late`), nearest distance a little lower (31.0 against 32.1).
