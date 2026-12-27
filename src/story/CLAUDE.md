# Story

One small hurt ship in the player's own hands, in the same simulated universe Explore shows. The pilot floats to the Singularity and touches it; the burst throws him back to her; one looks at her from near while the universe runs up; she comes to rest at a real star with its real worlds.

## What must stay true

- No drawn course, no windows, cards, toasts or sentences: the picture, her dashboard, drawn keys, one word at most. Keys: one table (`flight/keys.constants.ts`), read only where he is or rings; clicks off until set. Nothing pulls unseen.
- Nothing is told ahead: a hint stands by what can be done now, a gauge shows the scan until the pilot has found out what helps. The old ship's secret is never hinted at.
- She is tiny, heavy and slow to turn; worlds are huge. Nothing keeps one size on the screen while one comes nearer.
- Nothing flashes over 3 times a second. Reduced motion (`calm`): no flight down to the star, no spinning clouds or ship.
- 60 frames a second at 1440x900 and 2560x1440: a frame's median under 6 ms, its 95th percentile under 9, buffers and sheets are kept, a frame makes only a few small lists. `window.__story.loop` (`devStory.ts`, dev only) keeps the last frames' cost.
- Only `src/main.ts` imports this folder at runtime; the rest of the page may import its types. It may import everything but `src/bench` and `src/dev`.

## How it hangs together

- `door.ts` decides from the boot plan whether the page is Story (a new or a kept one; `?mode=story&seed=7` goes straight in, for tests). A new one begins in the menu's own picture (`src/app/touch`, `src/render/touch`): while he floats there `startStory.ts` makes the game in small pieces, one or a few a frame, so nothing dear may stand in one of its steps; its canvas is hidden until the fire is painted. `journey.ts` is one Story from star to star: what scene runs, what is saved, what became of the worlds.
- `play/loop.ts` runs one `Scene` (`play/scene.ts`) on one `Screen` (`base/screen.ts`, RGBA; `play/stage.ts` owns the canvas and the size of a cell). Order: `start/opening.ts` (from the burst on; `start/flung/`: he is thrown back and reeled in), `start/arrival.ts`, `adrift/kindle.ts` (her engine is out until `W` lights it), `play/landings.ts` (flight and landings, one at a time); a kept Story begins with `keep/waking.ts` and a shorter arrival.
- `flight/`: `ship.ts` (weight, thrust), `gait.ts` (how fast she likes to go: slow by worlds, fast where nothing is near; tune ways here), `pilot.ts` (what the hands want), `needs.ts` (fuel, air, parts; one for the whole game), `breath.ts` (`needs.breath.want`: thin air is felt slowly, over a minute, and one breath ends it; all that shows it reads this: her push, `dash/narrow.ts`, `dash/haze.ts`, on foot `land/pilot/winded.ts`), `input.ts` (only the scene that runs reads it; `forget()` between scenes).
- `system/`: the worlds of her star, built from the sim's records as Explore builds them, pressed together so that one can fly between them. World ids stay as long as no world is lost.
- `view/whole.ts`: the wheel draws the view back from her to her whole system and ends there; one picture that shrinks about her own cell. Ask `lens.wx/wy/wr` where a world stands and how big (they are grown there), `anchor.known` for what she has found; `paint/whole/` paints orbits, signs and her ring.
- `globes/`: a worker that draws the worlds with Explore's own painters (`globeDesk.ts`); the page asks for sheets and shows the newest one, it never waits. Its night is a second drawing, lit from the other side (`NIGHT`).
- `land/`: down on a world, on foot, aboard, asleep, up again; `hands/`: what he takes, puts, throws and welds; `grow/`: how she grows a part; `yonder/`: the cleft and the leap (`leap/`), `knob/`; `village/`: its people. Each has its own note.
- `force/`: how one thing acts on another (`Blow`, `Answerer`, `Use`); its own note says how to add an answerer or a piece. `gear/`: what pilot and ship wear. `deeds/`: a bounded list of what was done on which ground.
- `danger/`, `fire/`, `glove/`: the burning rock; `river/`: water; `beasts/`; `rod/`; a note each
- `scan/`: the scanner, held with `Q` or the right button (`glass.ts`). `pick.ts` takes the one thing looked at; `sights.ts` lists what can be, from what is really there; `holo/` draws it. The old ship tells part by part, then stands there whole.
- `scan/space/`: the same scanner from the ship. `tells.ts` is what a body says of itself, one word from the sim's own facts, and which need it serves.
- `lore/lore.ts`: what the pilot has learned, for the whole game: kinds of things scanned, acts done. `hints/`: moving pictures of what can be done now, each act done goes to `did`; the Loop paints them over every scene (`hints/CLAUDE.md`). `dash/answer/` and `dash/card/`: what a gauge or hurt part says when pointed at or low, and the marks by scanned worlds that help.
- `flight/meeting/`: a world comes upon her: lifts or strikes.
- `station/`: a dark station and its old chart; `line/`: his hook and rope; `belt/`: great rocks where she hangs on by her hooks and he cuts ore; a note each.
- `glint/`: the old ship seen from space, a rare gleam at the very cell she lies on. The globe's worker offers dry cells (`bedsOf`), and `Glint.find` keeps a lit one for good when her world is first near (or landed on); every landing there but one on a mark comes down by her. Until she was read the scanner answers for that world with her outline and no word, and an empty lens socket shows that world, tiny.
- `map/` and `jump/`: other stars; `map/CLAUDE.md` tells of both. `sky/`: the real gas and stars of the universe as her backdrop. `paint/`, `trail/`, `dash/`, `view/`: ship, rocks, trail, dashboard, camera.

## The universe's clock

- `start/link.ts` holds the `SimClient` and the newest frame. Frames are recycled: copy what you keep. `start/tempo.ts` is the only place that asks for a pace: `plain` (the burst), `sleep` (as fast as the machine makes it, `runTo`: the run-up and his sleep), `rest` (she is at a star). A run that has not arrived outlives `setRest(true)`, so `rest` calls it off first.
- A new Story begins from a universe made already (`ready/`), so her star stands `MADE_AT_S` after the burst: his own from the last visit (IndexedDB; `maker.ts` makes it while he plays, at a quarter of a core), else one of `public/universes` (`bun scripts/make-universes.ts` makes them again after `RULES_VERSION` moves). A seed in the address, or one begun once more, runs as ever. With neither, or no answer within `SEEK_MS` (a late one takes and notes nothing), `earlySearch` takes any star with a rocky world from `CRADLE.earlyFrom` on.
- The run-up, where there is one, is 20 to 40 s of simulation. `start/opening.ts`: from `RUNS_AT` it runs at full speed; there is only the ship, the wheel, the age and the bar (`start/wait/`). What does nothing is not offered: no key, no hint and no answer before `WAKES.keysFrom`. The bar follows a curve measured over 48 seeds (`YEARS`, `BAR`), counted to the first look: even in time, never back, never full by itself; measure again when the first look for a star or the sim's speed changes.
- `start/near/`: the ship from near, a real body of meshes and painted skins, lit cell by cell in software. `castaway.ts` goes over to the small `ShipPaint` below `DETAIL`; a wound or a part drawn on one belongs on the other too. Behind her only `wait/haze.ts`, one soft grid of all matter that costs the same however much there is; `sky/` paints again when she wakes. The dear things here are painted now and then and laid on every frame: the fire (`start/fire.ts`, painted in one frame, lit in the next), her body (`ANEW`), the clouds (`SERVES`), and `link.everyS` spaces the looks at the bodies; wire, sparks and smoke are live.
- The first star: `start/cradle.ts` asks the sim's `cradleSearch` in a worker, at even years only, so that a seed always gives the same star; facts and `since` are those of the frame that was asked, however late the answer. `dead` and `giant` may be -1.
- After an act on her star or a sleep, `play/starWatch.ts` reads the star again: the same, changed (new surfaces, she stays where she is), or others (a world or the star is gone; she keeps her place, or drifts until another star is found).

## Which side a world shows

- The first world is turned once, before it is first seen, so that open sea and land lie in the light toward her (`globes/openSide.ts`). The turn is beside the world's own spin: `GlobeClient.turnOf(id)`, null until its surface is there. Whatever finds a place on the ground from a place on the disc must add it, with `globeTime(since, t)`.

## Saves

- A Story is a kept universe with `mode: 'story'` and `StoryState` (`keep/storyState.ts`) in its page: star, time of arrival, turn, flight, needs (with her hold, and `needs.grown`: limbs and pieces), finds (`hands/finds.ts`: what was taken from which ground, worlds scanned, where the old ship lies, what she told), lore, gear and deeds. It is always kept, whatever Explore's autosave is set to; a hidden tab wakes him first. Her place is kept beside the world she is by, so it holds however the worlds moved.
- `keep/logbook.ts` saves through Explore's `SavePersistence`; Explore's own parts are written empty (`keep.constants.ts`). `keep/place.ts` notes her place in local storage every 5 s and on leaving; the newer of the two counts if both are of the same stay. The chart is written apart, only when it changed.
- Nothing is saved between two stars. `chart` and `grown` are the voyage's. A new field goes into `StoryState` and raises `RULES_VERSION`.

## Tests

`tests/story-*.test.ts`, one a concern. Those whose name does not say it: `journey` (a whole Story without a browser, by `tests/helpers/storyPage.ts`), `voyage` (the real journey there and back, `helpers/storyRig.ts`), `peoples` (`helpers/storyGround.ts`), `keep` (save and resume), `fall` (no jump between space and ground), `whole` (the system view, her pace), `aloft` (what he bears and is asked in the air), `gleam` (the lump), `films` (the moving hints, the cards), `glint` and `rift` (what is seen from space), `map-work` (the map's cost), `way` (round water, rocks and walls).
