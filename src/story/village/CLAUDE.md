# Villages

The people of the very world she stands on, as the sim keeps them, never invented. `villageWatch.ts` is the only reader of the sim's towns and ruins (`peopleOf`); it says `null` until they stand.

- `lay/` runs in the ground's worker and puts the nearest town within walking reach on the ground, by its size, rung and land: a fire, huts on level ground round it, trodden paths, fields where the town farms and things grow, boats where water is. Where the sim keeps a ruin, `lay/ruins.ts` leaves black posts, fallen walls and a cold hearth, with green over the paths.
- A village appears or changes only while he sleeps (`rising.ts`; it grows hut by hut in `land/aboard/growth/homes.ts`), never under his eyes awake. She is never moved: the land under her stays hers, a village keeps the fire it had (`Rooted`), and a new one keeps away from her.
- Those who live out of walking reach are smoke at the edge of the ground (`afar.ts`). A click on it, or walking on against the edge, flies there over the cloud (`land/craft/voyage.ts`).
- `folk/`: each has one errand after another, and goes on with it when the same ground is made anew (`folk/place.ts` finds the new doors); on another ground, or about another fire, all are settled afresh.
- `meet/`: whether they come or keep away is `drive - caution` of the sim's traits. What is set down before them goes to the fire, trust grows, something comes back.
- They take water and green by themselves; iron only if a click on one of them gives it, and a click asks for it back; nothing that lies near her. A piece she grows by (`isPiece` in `grow/grown.ts`, so new ones too) they never take: they look and shake their heads (`Folk.refuse`).
- `Hamlet.stone` keeps the place of the painted stone, for the picture they will make of him.
- Huts and hoes end at early modern times. Later peoples need bodies of their own, as `src/render/closer` has them for cities.
