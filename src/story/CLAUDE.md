# Story

One small hurt ship in the player's own hands, in the same simulated universe Explore shows. The Singularity waits; one click; the burst throws her out; she drifts while the universe runs up; she comes to rest at a real star with its real worlds.

## What must stay true

- No drawn course, no windows, cards, toasts or sentences: the picture, her dashboard, little drawn keys, one word at most. A click flies there, a held button is followed, any key takes over, and nothing pulls that one cannot see.
- Nothing is told ahead: a hint stands by what can be done now, a gauge shows a question mark until the pilot has found out what helps. The old ship's secret is never hinted at.
- She is tiny, heavy and slow to turn; worlds are huge. Nothing keeps one size on the screen while one comes nearer.
- Nothing flashes more than 3 times a second. Reduced motion (`calm`): no flight down to the star, no spinning clouds or ship, threads that hang still.
- 60 frames a second at 1440x900 and 2560x1440: a frame's median under 6 ms, its 95th percentile under 9, buffers and sheets are kept, a frame makes only a few small lists. `window.__story.loop` (`devStory.ts`, dev only) keeps the cost of the last frames. Explore's globe, ground and burst painters are used, mostly in Story's workers; its HUD, frame loop and people's page do not run.
- Only `src/main.ts` imports this folder at runtime; the rest of the page may import its types. It may import everything but `src/bench` and `src/dev`.

## How it hangs together

- `door.ts` decides from the boot plan whether the page is Story (a new or a kept one; `?mode=story&seed=7` goes straight in, for tests). `startStory.ts` wires, `journey.ts` is one Story from star to star: what scene runs, what is saved, what became of the worlds.
- `play/loop.ts` runs one `Scene` (`play/scene.ts`) on one `Screen` (`base/screen.ts`, RGBA; `play/stage.ts` owns the canvas and the size of a cell). Order: `start/opening.ts`, `start/arrival.ts`, `adrift/kindle.ts` (her engine is out until `W` lights it), `play/landings.ts` (flight and landings, one at a time); a kept Story begins with `keep/waking.ts` and a shorter arrival.
- `flight/`: `ship.ts` (weight, thrust), `pilot.ts` (what the hands want), `needs.ts` (fuel, air, parts; one for the whole game), `input.ts` (only the scene that runs reads it; `forget()` between scenes).
- `system/`: the worlds of her star, built from the sim's records as Explore builds them, pressed together so that one can fly between them. World ids stay as long as no world is lost.
- `globes/`: a worker that draws the worlds with Explore's own painters (`globeDesk.ts`); the page asks for sheets and shows the newest one, it never waits. A world needs a second drawing, lit from the other side, for the ground of its night (`NIGHT`).
- `land/`: down on a world, on foot, aboard, asleep, up again (`land/landScene.ts` and its `phase`; `view/picture.ts` paints it). The ground is Explore's near ground made larger in a worker, one for each star: `land.close()` when she leaves it. `play/worldNews.ts` is the only reader of frames down there; what is green comes from the act's `rung`, never from the year asked for. A reload while she is down puts her back in space beside the world.
- `land/aboard/`: there is no view from inside her. A sleep (`sleep.ts`) is seen from above: `dream.ts` lays kept pictures of the land's ages over the ground. A worker bakes them (`ages/bakeAges.ts`: one word a cell with the light of six hours, one with when the wood, the snow and the tide reach it), and a frame only looks colours up (`view/paintAges.ts`, every other row a frame, kept in cells of the ground by `view/page.ts`). The first days turn slowly, then all melt into one light.
- `hands/`: taking, putting, throwing, welding (`hands.ts`; `works.ts` is its door), each by an own press or `E`, never by waiting. `yard/` decides what lies there: iron by the star's metals, the old ship on the world `play/wreckWorld.ts` names, always on the first ground she came down on there. Hands and scanner reckon in the ground's picture: x a column, y a row less its height (`seenAt`, `here.flat`).
- `scan/`: the scanner, held with `Q` or the right button (`glass.ts`). `pick.ts` takes the one thing looked at; `sights.ts` lists what can be, from what is really there; `holo/` draws it. The old ship tells part by part, then stands there whole.
- `scan/space/`: the same scanner from the ship. `tells.ts` is what a body says of itself, one word from the sim's own facts, and which need it serves.
- `lore/lore.ts`: what the pilot has learned, for the whole game: kinds of things scanned, acts done. `hints/`: a scene tells its `place` and its `cues()` (`cue.ts`), each act done goes to `did`; `hints.ts` chooses one, waits, rests once it is learned and comes back beside one who hesitates. The Loop paints it over every scene. `dash/answer/`: what a gauge says when pointed at or low, and the marks by scanned worlds that help.
- `sky/`: the real gas and stars of the universe as her backdrop. `paint/`, `trail/`, `dash/`, `view/`: ship, rocks, trail, dashboard, camera.

## The universe's clock

- `start/link.ts` holds the `SimClient` and the newest frame. Frames are recycled: copy what you keep. `start/tempo.ts` is the only place that asks for a pace: `toward` (the run-up, `runTo`), `rest` (she is at a star). A run that has not arrived outlives `setRest(true)`, so `rest` calls it off first.
- The first star: `start/cradle.ts` asks the sim's `cradleSearch` in a worker, at even years only, so that a seed always gives the same star. `dead` and `giant` may be -1.
- After an act on her star or a sleep, `play/starWatch.ts` reads the star again: the same, changed (new surfaces, she stays where she is), or others (a world or the star is gone; she keeps her place, or drifts until another star is found).

## Which side a world shows

- The first world is turned once, before it is first seen, so that open sea and land lie in the light toward her (`globes/openSide.ts`). The turn is beside the world's own spin: `GlobeClient.turnOf(id)`, null until its surface is there. Whatever finds a place on the ground from a place on the disc must add it, with `globeTime(since, t)`.

## Saves

- A Story is a kept universe like any other, with `mode: 'story'` and `StoryState` (`keep/storyState.ts`) in its page: star, time of arrival, turn, flight, needs (with the plates in her hold), finds (`hands/finds.ts`: what was taken from which ground, worlds scanned, where the old ship lies, what she told), lore. It is always kept, whatever Explore's autosave is set to; a hidden tab wakes him first. Her place is kept beside the world she is by, so it holds however the worlds moved.
- `keep/logbook.ts` saves through Explore's `SavePersistence`; Explore's own parts are written empty (`keep.constants.ts`). `keep/place.ts` notes her place in local storage every 5 s and on leaving; the newer of the two counts if both are of the same stay.
- Nothing is saved between two stars. A new field goes into `StoryState` and raises `RULES_VERSION`.

## Tests

`tests/story-start.test.ts` (burst, search, door), `tests/story-flight.test.ts`, `tests/story-system.test.ts`, `tests/story-globes.test.ts` (turn, night, late pictures), `tests/story-keep.test.ts` (save and resume), `tests/story-journey.test.ts` (a whole Story without a browser, by `tests/helpers/storyPage.ts`: resume, sleep, what is kept, her star's end), `tests/story-news.test.ts` (what the simulation says of her world), `tests/story-land.test.ts`, `tests/story-land-view.test.ts`, `tests/story-hints.test.ts` (hints, gauges), `tests/story-hands.test.ts` (what lies there, taking, welding, the old ship's scan), `tests/story-scan.test.ts` (what the glass picks), `tests/story-marks.test.ts` (marks by the worlds that help). Judge the look by screenshots at both sizes, never by the code.
