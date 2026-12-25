# Page app

`src/main.ts` only builds the controllers and wires them. Each controller owns one concern and its state:

- `SelectionControl` (what is selected), with `WorldLookup` and `Markers`.
- `CameraControl` (flights, follow, framing), with `ViewFit`, `ReturnPoint`, `FocusResolver`, `NextWorld` (the N key), `FeedFocus` (jumps from log and toasts).
- `CloseUp`: deep zoom on the selected body (one seamless zoom, no close-up mode).
- `WorldWatch`, `WorldViews`, `WorldStory` (`people/story`): which home world is watched; its Countries, Cities and Natural views from the sim's world tables, painted by `src/render/world*.ts`; the ages and moments of the look-back (`src/ui/people/peopleStory.ts`) and its picture window (`src/ui/lookBackPanel.ts`).
- `GalaxyWatch` (`galaxies.ts`): the galaxies the page tracks.
- `Input` with `actionTable.ts`: keys and pointer. `buildActions` returns a `Record<Action, …>`, so the type check catches a missing action.
- Wiring modules: saves (`persistWiring`, `resume`), HUD, settings, naming, opening, feed.

## Frame loop

`FrameIntake` takes frames from the worker client. `FrameLoop.step` (`loop.ts`) runs each rAF tick as ordered phases (`phases/`), some only when a new sim frame arrived. Per-tick values pass through `TickContext`; each phase declares its own `XPhaseDeps`, and `FramePorts` is their intersection. The phase order and the values carried across frames are a contract: read `docs/frame-order.md` before you reorder or add a step.

## One owner per shared value

`SelectionControl` owns the follow flag (`GalaxyWatch` stores it; others read a `SelectionView`). `Camera.place` is the one writer of the camera pose. `WorldWatch` is the one sender of `watchWorld` (order: a dev pin, the home of the civilisation watch mode follows, the selected home world, the home of the civilisation the clock hold looks at). `ImpactLook` is the one sender of `watchImpacts`, `TripWatch` of `watchTrips`. `ViewRoom` owns the part of the screen the low card leaves free (`Camera.holdRoom` is its one way into the camera). Route new writes through them; `tests/one-writer.test.ts` checks.

## Start menu

`StartMenu` (`menu/startMenu.ts`) is handed to `bootSaves` as `showMenu` and wraps the game's start, so the chosen picture stays until the game has drawn. `bootSaves` (`src/save/startup.ts`) shows it except for a lab, `autobang`, `resume=0` or a seed no save has while there is room to keep it; after a universe the worker would not take it comes back, that card marked. A mode opens in `menu/modes.constants.ts`, reaches the game as `StartEnv.mode` and is saved with the universe (`SaveRecord.mode`), so a kept Story comes back as `plan.kind` 'resume' with `mode` 'story'. `main.ts` hands it to the saves; Story's `door.ts` picks the game. `MenuFilm` moves the pictures; a kept universe ends on its saved view. A new Story does not leave the picture: `OpenMenu` makes a `Touch` (`touch/touch.ts`) that draws on in it, the pilot before the Singularity, until Story's fire is there. No size of the black hole is traced anew while a card grows: it is moved and cut, never scaled.

## Focus and pairs

- The selection is the only focus: wheel and pointer never change it, a click selects and follows, an empty click lets go at map and system zoom only. A star is drawn once, where it really is; no copy of the sun in a planet's sky.
- Double stars: `pairBook.ts` (with `pairEnds.ts`) owns both stars' places and the middle of the planets' paths, on orbits from `src/systems/pairOrbit.ts`; map, system view, close-up, picking and camera read it. `SelectionControl.sun` is the chosen star (none for the pair), `starHeirs.ts` hands the choice on when a star dies, `pairDeaths.ts` notes deaths the page saw. Facts come from `src/systems/pairStars.ts` and `src/render/sunFacts.ts`, the cards from `pairStarCard.ts` and `pairCard.ts`; drawing is `src/render/pair*.ts`. Page only: the sim holds one body a pair.
- Touching stars (LB-144 step B): `areTouching` (`src/render/touchingShape.ts`) is the one test of two that share a skin, and `src/render/touchingPair.ts` the one painter, for map, system view, swarm and close-up; portrait, keys and tile use the same body (`src/ui/touchingPortrait.ts`). `pairMotion.ts` carries `joined` (0 two stars, 1 one body); from half way the two are one mark and one click target, the pair, and the card's keys lead to either star. A half shows nothing of its own (heat, spots, marks).
- Big Bang: `src/render/bang` draws it, from a fresh draw each start (`?bangroll=<n>` fixes it, `__lifeborn.bangInfo()` tells it). `bangStage.ts` owns its clock, `bangHold.ts` holds the world at 1x to age 9 on the clock's hold hook, `bangBake.ts` bakes tiles in slices before the press can fire; the show is dropped after age 40. See notes N14 to N17 of `docs/frame-order.md` for the low card, pairs and bang.

## Clock hold

`civHold.ts`, through `PaceControl`'s one hold hook: selecting a people's home world or star in its fast ages (minds to the leap) holds the clock at their pace, 10 yr/s at most while that world is at war; in at once, out 1.5 s after the last war. A pick made while held, or a click on the mark, lets go until the selection changes. Watch mode, an ask, the opening, the tour and the finale take precedence. `impactSlow.ts` lowers the pick to 1 yr/s once before an impact and never restores it.

## The civilisation map, page side

A people keeps its map hue and texture for life: `HueBook` (`src/render/civHues.ts`) deals them in id order from facts that never change (`birthGalaxy` is saved once), so none of them is saved and a reload or second tab deals the same (`tests/civ-colour-resume.test.ts`).

`civHeld.ts` is the one list of who holds which star; `civCrowns.ts` picks crowned capitals before banners are placed; `civRings.ts` feeds the share rings. Zoom rules for the civ layer are in `zoomLadder.ts`. The energy rung is derived in `civRung.ts`. Ships fly on the world clock (`civFlight.ts`), trade flow runs on drawn routes (`civFlow.ts`). Craft inside a system: `systemTraffic.ts`; at the slowest clocks each comes from its trip row (`tripBook.ts`), and a hover names the trip.

`worksHover.ts` names what a people built or flies (stations, yards, warships, wrecks, depots, sights, launches) from the marks of the last draw, words in `src/ui/worksText.ts`; scoop ships and belt rigs stay unnamed. Each mark carries whose it is, where it is bound and which discs hide it: add a fact there, never work it back from places. A mark in front of a world wins only on its own hull. `WorldLookup.worksOf` gives the card's row its station and colony marks (`src/ui/stripWorks.ts`).

## Rare things

`rare/rareKinds.ts` is the table of kinds: a kind is one entry that says which bodies are it. `RareBook` walks the universe a slice a frame (`rareCensus.ts`, `frameSweep.ts`), `RareRoute` steps nearest first, `rareGo.ts` flies there, `rareFirsts.ts` tells the first of each kind once a universe (kept with the other toast onces). A tile is painted from the facts the card reads (`rareLooks.ts`), so the two always match. What stars wear is read by `rareReader.ts`; a runaway needs a lost partner, gas near it and a speed that stands out in its galaxy.

## Looks owned by the page

- `civShields.ts` is the one owner of a people's shield. Put the shield's URL in the change signature of anything that shows it.
- Sixteen rare peoples nod to classic sci-fi: `civNods.ts` decides which (page only, from facts that never change), their names and lines are in `src/ui/nodText.ts`, and `giveCivNames` (`src/names/civNames.ts`) is the one override of a people's name.
- `civFaces.ts` decides the portrait (body from the charge, coats and clothes from seed and origins, so they never change).
- Story rows keep what their 21 x 21 scene needs (`StoryLook`, `storyFacts.ts`), checked on import.
- System names and banners: `systemTags.ts` with `src/ui/tagPlacement.ts`, covering no planet and no other tag.

## City view

Past the globe's closest stop the wheel goes into a city of the watched home world (`citySurface.ts`, rules in `citySurfaceRules.ts`; records rebuilt from the world tables in `cityRecord.ts`, `cityWorld.ts`, `cityLook.ts`; light and weather from the globe in `citySky.ts`; `cityScenes.ts` keeps the towns; one notch further is `cityNear.ts`). `CloseUp` still decides the deep zoom and the camera does not move. The city itself is `src/render/closer` (LB-149): `land` the ground of the place, `plan` streets and lots, `town` and `build` what stands, `ways`, `ruin`, `light` tones to colours, all run by `bake` in a worker of its own; the page only colours the tones (`scene`) and draws what moves (`life`). A changed lot repaints its surroundings and must give the picture of a whole bake (`tests/city-bake.test.ts`).

## Dev hooks

In dev builds `window.__lifeborn` (`src/dev/hooks.ts`, wired in `devWiring.ts`) exposes `setSpeed`, `simTime`, `frame`, `hud`, `galaxies`, `selectGalaxy`, `selectBody`, `cameraState`, `fieldShare`, `setYears` (the nearest stop to a rate in years a second), `paceInfo`, `impacts`, `findImpact`, `selectComet`, `cometScreen`, `closeComet`, `sysTrips`, `worlds` and more (one file per area in `src/dev`). Read HUD numbers through them or the DOM, never from a screenshot: the pixel font is easy to misread.
