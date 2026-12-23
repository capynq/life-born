# LB-137: a double star is two bodies (page only)

**Built in stage 1** (new files, not wired in): `src/systems/pairOrbit.ts` (geometry), `src/systems/pairStars.ts` (each star's facts), `src/render/pairMotion.ts` (what a pair carries between frames), `pairPath.ts` (orbit lines), `pairGas.ts` (stream, envelope), `pairDraw.ts` (the picture), their constants, and three test files.

## Where things are: one owner
- The sim body is the common centre. A stands at -mB/M and B at +mA/M of the distance, on one Kepler ellipse. Planets of a mid or wide pair circle A, those of a close pair the centre (`cx`, `cy` of `PairPlaces`), as the sim's own rule for stable orbits has it.
- `PairBook` (stage 2, `src/app/pairBook.ts`) is the one owner. It holds one `PairMotion` per pair by body id, is stepped once a frame before the camera, and answers `placesOf(id)` in world units from the body. Map, system view, close-up, pointer, follow, marks, craft, tags, card and light ask it; none works out a phase. The pointer reads the places of the drawn frame.
- The period stays the one of birth (`pairPeriod`, from `a0`), so no death or envelope makes the phase jump.

## Drawn distances
- Close pair: its true distance. Others: the planets' square-root law at the half axis, then a true ellipse, so focus and equal areas hold on screen. It is widened (under 1.8 times) where B would dip into the paths round A; tested on 1,500 seeds.
- Discs: where they would meet at the nearest point, the path grows rounder instead of larger, down to a circle. Each star keeps the direction its true path gives (`pairMeanAt`), so zoom never swings a pair round (it did by up to 94 degrees before this), never draws it nearer on the way in, and shifts nothing past Z0. While the path is rounded, equal areas hold only nearly; from the zoom where the true path fits, exactly. In a common envelope the discs sink into each other.
- OPEN, not decided: belts no pair could keep (`pairKeepsBelt`) are left out of the new pictures but shown in the game today. The sim still counts them for a people's riches (`features/civs/refresh`); page readers are `planetSystem`, `namedSystem`, `camera`, `reach`, `lost`.
- OPEN: B may cross the green band round A at its nearest. The band tells warmth, not whether a world could last there.

## Light and map anchors
- The other star's light falls from its true direction (places of the owner, not `pairPhase`), its strength by the distance now. Habitable-zone and class rules do not change.
- Lanes, banners, crowns, rings and glass sit on the planets' centre once the system view opens, on the body before that; the glass ground stays on the body.

## Time
- Up to half a turn a wall second the motion is true. From there it calms, and from one turn a second the stars stand and their whole paths light up (close pairs only, at the top stops). When the clock falls they go on forward, at most 2.5 rad/s, to their true place: no jump, no way back. A pause holds them.
- On the map a pair stands where its birth put it, one dot and then two as today. Opening its system sets it going from there by the same rule.

## Which star is chosen
- `CloseBody`, `TipBody` and the body `PickHit` get `sun?: 0 | 1` beside the body id; no new ids. `SelectionControl` holds it. Named by the body alone (map dot, saved row, log, search, people), the choice is the lead star: the one that shines (`leadSunOf`).
- The low card's row of pictures shows A, B, then the worlds. Each star has its own title ("Kepler A"), mass, heat, life, age, picture, and one line for the pair: distance now, nearest and farthest, years a turn. B's life while A lives is worked out from its mass and age: within 0.00004 of the sim's on 2,013 pairs. A dead A's age as a dwarf is worked out from its core, and the card says "about".
- Breadcrumb: galaxy, pair, star, world; a world's way up is the star it circles (A), or the lead of a close pair. Esc and Enter do the same. N visits A, B, then worlds. Saved rows and names stay one per pair, with A and B as in the names book. The saved view keeps no star index (no save change): a reload opens the lead.
- Follow, wheel and close-up treat B as any star: same depth, own surface. Its partner is drawn once, at its true place, if that is in view. Framing a pair fits both paths; framing a star's worlds fits the worlds.

## When the pair changes
- A becomes a dwarf: masses, path and gap ease over about a second. A chosen A stays chosen as the dwarf.
- Common envelope: both sink into one cloud, then come out nearer, on a round path, with the stream.
- One explodes: the star left glides home to the body (`freePair`, `stepFree`). A chosen survivor stays chosen. If the chosen one died, the choice goes to its remnant (`otherId` of the death record), or to the survivor where nothing is left (type Ia).
- The two merge or are swallowed: today's rule for a lost body.

## Files stage 2 changes (from a search for every reader of the pair functions, `CloseBody`, `TipBody` and `PickHit`)
- New: `app/pairBook`. Retired from `render/pairs`: `pairSeparationPx`, `pairPoints`, `mapPairPoints`, `drawPairOrbit`, `drawPairStream`, `drawPairDot`, `drawPairSuns`, `PAIR_DWARF_COOLING_AGE`; from `systems/pairDisplay`: `companionRadius`. `glowMassOf`, `COMPANION_SALT`, `pairPhase` stay.
- Stars drawn, `render/`: `mapStar`, `pairs`, `starDisc` (`starReachPx`), `sceneBodies`, `scene`, `sceneState`, `sceneMath` (`systemCollectRadiusPx` must hold A's offset), `swarmStars`, `swarmSize`, `view`, `planetOverlay`.
- Planets' centre, `render/`: `sceneSystems`, `planetSystem`, `frontWorlds`, `sceneSwarms`, `sceneTags`, `sceneTraffic`, `sceneTrips`, `planetMarks`, `cometScene`, `cometDraw`, `closeFrame`, `closeMoons`, `effectsSpawn`, `deathHomes`, `deathCensus`, `finaleLook`, `glass/stepBack`; `app/`: `worldLookup` (`focusWorld`), `markers`, `civScene`, `civMap`, `civMapMarks`, `craftScene`, `systemTags`, `phases/cardPhase`, `phases/hoverPhase`, `phases/drawPhase`; `dev/hooks`.
- Pointer: `render/pick`, `render/pickSnapshot`, `app/frameIntake`.
- Close-up and light, `render/`: `closeSceneBuild`, `closeSceneDraw` (`sunsFor`, `companionLightFor`), `closeSelfBuild` (`companionSun` goes), `closeSelfDraw`, `closeSelfRigs`, `closeSelfTypes`, `closeSelfSize`, `closeTypes`, `closeup`, `closeNeighbours`, `closeRigs`, `closeBodyRig`, `smallWorld`, `selfKind`; `app/`: `selfFocus`, `closeSelf`, `closeScenes`, `closeTargets`, `closeUp`, `closeWheel`, `flightWheel`, `citySurface`, `systemWorlds`.
- Choice and camera, `app/`: `focus`, `selectionControl`, `focusResolver`, `cameraControl`, `cameraRide`, `viewFit`, `nextWorld`, `crumbPort`, `bookmarkFollow`, `feedFocus`, `planetResume`, `input`, `ports`, `tourStars`, `phases/viewPhase` (steps the book); `src/main` (one line); `dev/camHooks`.
- Card and words, `ui/`: `describeStar`, `describeKind`, `infoCard`, `infoCardDom`, `massScale`, `cardPictures`, `cardTitle`, `cardFacts`, `selfCardLines`, `starPortrait`, `tooltip`, `breadcrumb`, `guides`, `guideText`, `legendData`; `app/portraitLook`.
- Labs, `bench/`: `stellarLab`, `systemsLab`, `closeupLab`.
- Read pairs but stay as they are: `galaxies/cluster`, `measure`, `names/book*`, `systems/habitability`, `hand`, `life`, `moons`, `features/life/facts`, `worker/*`, `ui/feedRules`, `toastPolicy`, `render/starSize`.
- Tests that pin what is drawn or picked: `binary-page`, `pair-sky`, `companion-light`, `star-disc`, `star-map`, `lod`, `system-view`, `swarm-draw`, `swarm-close`, `swarm-plates`, `swarm-unchanged`, `pick`, `close-pick`, `planet-select`, `planet-size`, `small-world`, `self-close-look`, `closeup`, `moons-page`, `binary-hidden`, `planets-forming-page`.
- Tests of the choice, camera and cards: `closeup-ui`, `close-rigs-turns`, `glide-moons`, `camera-one-scene`, `camera-planet-to-star`, `camera-ride`, `camera-wheel-flight`, `follow-camera`, `view-room`, `wheel-self-follow`, `wheel-zoom-target`, `one-writer`, `page-state`, `resume-page`, `portrait-look`, `star-card-lines`, `honest-star-data`, `mass-scale-readers`, `impact-select`, `impact-look`. Must pass unchanged: `habitability-*`, `habitable-one`, `binary-model`, `names-book`, `hand-page-climate`.
