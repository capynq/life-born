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

## From near

- `near/near.ts` is how near one looks: the wheel moves it, one for the session, not saved; at 1 the old picture is painted unchanged. The scene is painted on a small sheet (`nearScreen.ts`: so many points a cell) and `resample.ts` brings it to the screen, so everything grows together. The hint row and the pointer are painted after it.
- `Input.see` turns the pointer into cells of that sheet: whatever asks `mx`, `my` hits what is seen. On the ground the wheel never leads to the map.
- What is drawn in cells becomes blocks from near. Give new things a fine drawing for `p.fine > 1` (`spread`, `veil`, `shed`, `oval`, `stroke`, `blit`), or let `p.smoothly` round off their stairs. A place between two cells goes through `p.carry`.
- `near/figure/` draws him, `village/folk/near/` the folk, `fineHull.ts` her: they take over softly from the small drawings (`taken`), whose poses they follow. What the wheel may bring is made ahead, `AHEAD` ms a frame for all of it together (`near/makeAhead.ts`, `fineHull.ts`, the ground), or the zoom stutters: a new drawing from near joins there. She alone has a floor of points a frame (`HULL.points`), for she is looked at.
- `near/ground/` lays the ground: a sheet is seen while the next one, finer or coarser, is made a slice a frame and takes its place when it is whole. Never lay a whole one in one frame. A ground made anew comes through cell by cell on the same sheet.
- `near/fineCut.ts` carves a small thing that is drawn in letters into fine points, `near/nearPebbles.ts` draws the small stones anew. The smoke of those far off is painted last, on the picture and not on the sheet.
- Speed: nearest view in a village, at most 5 ms the median frame and 8 ms the slowest 5% (`window.__story.costs()`).
- A world that turns (LB-167): `system/turn.ts` reads from the star's light alone when life there will end; `sleep.ts` wakes him `SLEEP.brink` years before the end of any world of the star that can carry life, sown or not, or has people. As it nears, `drawnBack` takes the water off the ground itself (walking, boats and picture read the same `wet`) and `layGround.ts` parches the land. A greenhouse can be landed on (`isClouded`): dry ground under cloud, never the wreck, a find or the first landing.
