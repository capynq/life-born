# Land

Down on a world, on foot, aboard, asleep, up again.

- What goes on is the scene's phase (`land/landScene.ts` and its `phase`; `view/picture.ts` paints it). The ground is Explore's near ground made larger in a worker, one for each star: `land.close()` when she leaves it. `play/worldNews.ts` is the only reader of frames down there; what is green comes from the act's `rung`, never from the year asked for.
- `land/aboard/`: there is no view from inside her. A sleep is seen from above: `dream.ts` lays pictures of the land's ages over the ground. A worker bakes them (`ages/bakeAges.ts`: one word a cell with the light of six hours, one with when the wood, the snow and the tide reach it), and a frame only looks colours up (`view/paintAges.ts`, every other row a frame).
- `ground/`: what the worker lays, in this order: the land and its water, the cleft, a village, stones, woods. `Ground.top` is what one sees, `Ground.floor` what one stands on, below the trees; walking, height and the search for a way read `floor`.
- `afoot.ts`: he alone, from the ladder to the ladder. One press asks, in this order: himself, the hands, the way home, the way there. `way/` finds the way (own note).

## Between space and the ground

- The first and last picture of a landing are the flight's own, cell for cell: `LandScene.begin` looks at once (a screen of 120 hertz paints after a single step), and `Flight.look` sets the lens anew as she rises. Behind and before the disc `play/landings.ts` lets the flight paint, its `lens` hung on the swelling world (`Lens.hang`), so never read `flight.lens` while she is down.
- What may change on the way goes through `Descent.ease` (`SOFTLY`), never from one frame to the next. `tests/story-fall.test.ts` reads the disc from the picture at 120 frames a second and fails at a jump of 3 cells.
- The picture of the world is asked for in steps near its size on the screen (`FACE.step`): a much larger one, thinned out, looks dotted.
