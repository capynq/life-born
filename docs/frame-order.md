# Frame order contract

Written against commit 3c0d51b, after the shared loop state (`LoopState`, `LoopDeps`) was removed. Every claim below was checked against `src/app/loop.ts`, `src/app/tickContext.ts`, `src/app/phases/*.ts`, `src/app/frameIntake.ts`, `src/main.ts` and the controllers they call.

## 1. Purpose

The frame loop is `FrameLoop.step` in `src/app/loop.ts`. The browser calls it once per requestAnimationFrame tick. Each tick reads the latest sim frame that the worker posted, updates selection and the camera, works out what is on screen, draws it and updates the HUD.

The order matters for three reasons:

- Some steps read values that an earlier step wrote in the same tick. For example, the camera pose is read before the camera moves, and the selection index is read after the camera may have re-selected a body. If you reorder these, the frame still runs, but the picture or the card is one step off.
- Some steps read values left by the previous tick. These are the cross-frame hand-offs in section 4. Moving the writer or the reader changes what the player sees, and it can break follow, picking or the first-light fly-in.
- Frame intake runs in the worker's message event, between ticks. Frame arrays are recycled when the next frame arrives, so the page must copy anything it keeps.

## 2. Phase order

`FrameLoop.beginFrame` runs first (not a phase). Then `FrameLoop.step` calls the following, in this exact order. "Every tick" means the call runs on each rAF tick. "Frame" means it runs only when `client.latest` is non-null. No phase is gated on "a new sim frame arrived". Gates are `frame !== null`, plus time throttles inside a few callees (noted below).

1. `EventsPhase.pollBang`: every tick. Polls `BangFx`. If a bang is due, sends the bang command to the worker.
2. `EventsPhase.applyPendingSelect`: every tick. Applies a saved pending selection once the live frame contains that star. Sets selection and follow.
3. `EventsPhase.drainFeed`: every tick. Drains the feed records queued by the client. Pushes them into `FeedWiring`, and stores the batch in `ctx.feedBatch`.
4. `EventsPhase.playEvents`: every tick. Drains worker events. Each event becomes a visual effect, a toast, a feed note, a galaxy note, or the bang and title-card start. The life events (`lifeRose`, `lifeFell`) go to `LifeWatch.noteEvent`: it keeps a loss for the card, tells First life and First minds once each, and tells a saved world whose minds arise or whose life ends. The civ events (`civFounded`, `civPattern`, `civContact`, `civEnded`) go to `CivLayer.noteEvent` (LB-9 C4): pulses by sysId, and each civ's pattern phase, which `civRows` does not carry. Then `CivPage.noteEvent` (LB-9 C5): `CivWatch` toasts a watched civ's ask, a turning point it decided alone and its ending, and writes their Story rows; `CivFirsts` tells First starfarers, First contact and First civilisation lost once each. These read the book of the previous tick (the tables are read in step 10), so a civ founded this frame is named from the event payload. Also calls `Input.noteBang` on a bang, and `opening.noteFirstStar` on a first star in cosmos.
5. `EventsPhase.noteFeedRecords`: every tick. Feeds `planetStripped` into `RogueCauses.record` and `quasarWind` into `GalaxyWatch.noteWind`.
6. `GalaxyPhase.watch`: every tick. Sets `ctx.frame` and `ctx.epoch` from `client.latest`. Calls `opening.onFrame(frame, at, realTime)`, which also steps `FinaleController` (countdown, crunch crawl cap, finale framing, freeze end), then `galaxyWatch.onFrame` and `galaxyWatch.track`. Clears the selection if the galaxy was rewound or dissolved. Sets `ctx.haloRows`, `ctx.trackedGalaxy` and `ctx.galaxyNow`.
7. `ViewPhase.build`: every tick. If there is a frame, wraps the camera into the box (guarded), sets the period, renders the view through `FrameIntake.render`, calls `FrameIntake.noteDrawn`, and calls `CameraControl.carry`. Sets `ctx.view`, `ctx.systemTime`, `ctx.spin` and `ctx.renderAlpha`. `ctx.systemTime` is the visual clock V (`VisualClock.step`): the played-back epoch time at the cosmic rung, the world-year below it, with the pick snapshot and the camera carry reading the same value. Without a frame it uses `EMPTY_VIEW`.
8. `ViewPhase.settle`: every tick. Sets `ctx.galaxiesImaged` and calls `scene.borders.update`. Calls `CameraControl.releaseFollow`.
9. `CensusPhase.take`: every tick. Resets `ctx.selected`, `ctx.hover`, `ctx.labelStarId` and `ctx.focusFact`. Computes `ctx.systemAlpha` from the current `camera.zoom`, `ctx.census`, `ctx.starCount` and `ctx.overSingularity`.
10. `CensusPhase.systems`: frame only. Toasts, onboarding, milestones, habitability, `SavedWorlds.observe` (saved planets and moons that leave or re-enter the habitable zone, checked at most four times a second), `LifeWatch.observe` (reads `frame.lifeRows` into the `LifeBook` at most every 250 ms; the first read after the page opens pins a life already there, without a toast; the card, strip, globe look, galaxy tally and HUD tip read the book later in the same tick), `feed.tick`, `CivLayer.observe` (copies the frame's civ tables once per new frame, maps sysIds to this frame's body indices and diffs the lights for pulses and embers; the first read after load only primes), then `CivPage.observe` (LB-9 C5): `CivWatch` diffs the saved planets against what it sent at most every 500 ms and sends `civWatch` on or off, and copies the open asks (`civAsks`, oldest first); `CivFirsts` pins quietly, at its first read, any civ first already in the tables, and checks "A galaxy united" every 2 s. Refreshes the planet, moon and rogue counts every 1 s (`PLANET_COUNT_INTERVAL_MS`). Calls `LateStory.observe` (late eras, late news, starlight smoothing) with `c.feedBatch` from step 3; held during a finale and after an end.
11. `SelectionPhase.resolve`: frame only. Follows a successor star, handles a lost planet (rogue or cleared) and the 500 ms missing grace. Sets `ctx.index`.
12. `CameraPhase.syncZoom`: frame only. Calls `CloseUp.syncMaxZoom`.
13. `CameraPhase.step`: frame only. Lost-body exit, close glide step (places the camera pose), flight job step (may re-read `ctx.index`), or, when no glide runs, `CameraControl.stepRide` (puts the camera on the live position of the ridden target), then `camera.holdPeriodFloor`.
14. `SelectionPhase.observe`: frame only. Sets `ctx.status` (a selection whose body left the frame stays `absorbed` until the player closes or replaces it; there is no timeout). Feeds `EndedStar.observe`, which times the beat after a followed star ends and then starts the glide out to its galaxy. Calls `naming.noteStar`, refreshes "your stars" every 500 ms while the feed is open, drops a planet with no selection, and calls `CloseUp.observeSelection`, which lets go of a held body once something is selected.
15. `CardPhase.show`: frame only. Sets the selected marker and `ctx.labelStarId`. Calls `cam.followStar` (or `followGalaxy`). Fills the info card: star, planet, moon, rogue, galaxy, ended (with a Follow button for the body that ended it, from `EndedStar.offer`), or hides it. Last, `InfoCard.setCiv` with the civ lines of a selected star or world (`CivPage.linesFor`, from the book read in step 10), or none.
16. `HoverPhase.sample`: frame only. Feeds the star, planet and galaxy follow probes.
17. `HoverPhase.hover`: frame only. Sets `ctx.hover` and the body tooltip, or the singularity tip.
18. `HoverPhase.noFrame`: only when there is no frame, in place of 10 to 17. Hides the card and sets the tooltip.
19. `DrawPhase.steer`: every tick. Sets the canvas cursor. Calls `cam.stepFraming` (camera pose). While a finale guide is set (`FinaleController`, in a crunch or rip, step 6) and nothing else holds the camera, the guide's pose replaces the default framing; any release of the framing drops it.
20. `DrawPhase.compose`: every tick. Calls `closeUp.beginFrame`. Sets the finale streak and twinkle fields on `sceneState`, which are undefined outside a rip or after an end. Sets `ctx.closeScene`. Calls `cam.touch` when the camera signature changes. Sets `ctx.darkLine`, `ctx.cosmicOn`, and the first-light state. Builds `ctx.sceneState`, with `civ` from `civSceneOf` (`CivLayer.scene`: hues for the civs in view, then the screen-space tint, rings, probe diamonds, ships, pulses and the selected civ's trade lines; null with no civ, so no pixel moves), and tells `milestones` the first time a civ shows.
21. `DrawPhase.mark`: every tick. Calls `cam.mark`, which calls `AttachCarry.mark` and sets `focusScreen`.
22. `DrawPhase.draw`: every tick. Sets `scene.freeBoxes`, calls `scene.draw` (the civ layer is drawn inside it after the galaxy borders and before the system fronts and bodies), then `closeUp.noteShown`, then `CivLayer.noteDrawn` with the layer's draw time. Dev-only draw timing.
23. `DrawPhase.labels`: every tick. Updates system labels, galaxy labels, the galaxy finder rows (`GalaxyFinder.refresh`, while the list is open, every 500 ms), and planet-visibility and pair toasts.
24. `DrawPhase.present`: every tick. Calls `presenter.present` with `combineGrade(opening.finale.look(), lateStory.tint())`: the crunch bloom gain, and the darker per channel of the freeze tint and the starlight dimming (never stacked). Null outside both.
25. `HudPhase.update`: every tick. Calls `updateHud` with the stats (including `lateRank` and the `CIVILISATIONS n` tally from `CivLayer.tally`, hidden at 0), counts and controls. First `CivPage.tick` renders the ask panel (the asks copied in step 10, the years left from this frame's `worldYear`, the how-to line until the first answer; it sets `--ask-h` so the toasts and tips sit above it) and returns the HUD focus line while an ask is open, which takes the place of the selection's fact.
26. `HudPhase.after`: every tick. Hints, title card, breadcrumb, milestones, fate picker visibility, and the dark-ages skip offer (`Opening.darkAgesStep`, which ends a skip at first light).
27. `DirectorPhase.step`: every tick, last. First `PaceControl.step`, which re-sends the speed and the pace when the bang or the ask hold (`PaceDeps.hold`, still null: the worker's ceiling holds an ask, LB-9 C5) or the player flag (`CivWatch.player`: the page is visible and no tour or finale holds the camera; a hidden tab re-syncs from a `visibilitychange` listener, since no tick runs there) changed; the held focus no longer matters. Then reads the gate (an open ask, no frame, pre-bang, paused, a panel open, the close-up, the end screen, a finale in progress via `opening.busy`) and the follow state, then `IdleTour.tick`, which may start a tour flight. The flight is first applied by the next tick's camera step, as with any input between ticks.

Then `FrameLoop.step` schedules the next tick.

Input between ticks (`IdleTour`'s window listeners, capture phase, passive) only records the time and cancels a tour flight. It never stops propagation, so the first input still does its own job.

## 3. TickContext fields

`TickContext` (`src/app/tickContext.ts`) is one instance for the page. Most fields are rewritten each tick. The persistent ones are `lastFrameMs`, `fps`, `planetCount`, `moonCount`, `rogueCount` and `nextPlanetCountMs`.

| field | written by | read by |
|---|---|---|
| `lastFrameMs`, `fps` | `FrameLoop.beginFrame` (persistent) | `beginFrame`; `HudPhase.update` |
| `at`, `realTime`, `elapsedMs` | `beginFrame` | almost every phase; `HoverPhase.sample` reads `elapsedMs` |
| `feedBatch` | `EventsPhase.drainFeed` | `EventsPhase.noteFeedRecords` |
| `frame` | `GalaxyPhase.watch` | all frame-gated phases; `DrawPhase.compose`, `DrawPhase.steer`, `DrawPhase.mark` |
| `epoch` | `GalaxyPhase.watch` | `DrawPhase.compose`, `DrawPhase.steer`, `HudPhase.after` |
| `haloRows` | `GalaxyPhase.watch` | `DrawPhase.compose` |
| `trackedGalaxy`, `galaxyNow` | `GalaxyPhase.watch` | `CardPhase.show` |
| `view`, `systemTime`, `spin`, `renderAlpha` | `ViewPhase.build` | camera, card, hover, compose, draw (`spin` only `DrawPhase.compose`, into the close scene's view angle), mark |
| `galaxiesImaged` | `ViewPhase.settle` | `DrawPhase.compose`, `DrawPhase.labels` |
| `census`, `starCount` | `CensusPhase.take` | `CensusPhase.systems`, `HudPhase.update` |
| `planetCount`, `moonCount`, `rogueCount` (persistent) | `CensusPhase.systems`, once per second | `HudPhase.update` |
| `systemAlpha` | `CensusPhase.take` | `CardPhase.show` |
| `focusFact` | `CensusPhase.take` resets it; `CardPhase.show` sets it from the card's own lines | `HudPhase.update` (the focus line) |
| `overSingularity` | `CensusPhase.take` | `HoverPhase.hover`, `HoverPhase.noFrame`, `DrawPhase.steer`, `DrawPhase.compose` |
| `index` | `SelectionPhase.resolve`; re-written by `CameraPhase.step` | `SelectionPhase.observe`, `CardPhase.show`, `HoverPhase.sample`, `HoverPhase.hover` |
| `status` | `SelectionPhase.observe` | `CardPhase.show` |
| `selected`, `hover`, `labelStarId` | reset in `CensusPhase.take`; set by `CardPhase.show` and `HoverPhase.hover` | `DrawPhase.compose` |
| `closeScene` | `DrawPhase.compose` | `DrawPhase.draw` |
| `cosmicOn`, `darkLine` | `DrawPhase.compose` | `HudPhase.update`, `HudPhase.after` |
| `sceneState` | `DrawPhase.compose` | `DrawPhase.draw`, `HudPhase.update` |

## 4. Hand-offs that span frames

Section 4a lists values that one tick reads but an earlier tick wrote. Section 4b lists the 11 old hand-offs that are same-tick only. They are not dropped. Their order is still a rule, and they are listed so that nothing from the old doc is lost.

### 4a. Cross-frame, kept

- **Frame arrays are recycled (old I1).** `SimClient` in `src/worker/client.ts` sends the previous frame back to the worker as `recycle`. Owner: `FrameIntake.clock` (copies positions) and `FrameIntake.drawn` (an owned `snapshotForPick` copy). Nothing may keep `client.latest` arrays across a tick. Breaks: reads of detached buffers, or the picking of a frame that has been reused.
- **Queued events and feed (old I2, H-I2).** `client.drainEvents` and `client.drainFeed` drain whatever queued since last tick. Several frames can queue between ticks. Breaks: if a drain is moved or run twice per tick, events are dropped or doubled.
- **H2 `bangAt`.** Owner: `Input.bangAt`, set by `Input.noteBang`, called from `EventsPhase.playEvents`. Read between ticks by `Input.key` through `ignoresKeyAfterBang`. Breaks: the key lock after a bang would start from the wrong time.
- **H6 `attached`.** Owner: `CameraControl.anchored`, read through the `attached` getter. Written by `CameraPhase.step` (close glide, via `attachClose`; a lost planet under a ride, via `stepRide`), `CameraControl.hold` (from the wheel, between ticks, when it grows an unselected body), `CameraControl.stepJob` (on arrival, a ride included), `CameraControl.followStar` and `followGalaxy`, and `CameraControl.releaseFollow` in `ViewPhase.settle`. Read in the next tick by `CameraControl.carry` in `ViewPhase.build`. Breaks: the camera stops riding the body it was attached to, and the view slides.
- **H8 `drawn`.** Owner: `FrameIntake.drawn`, written by `ViewPhase.build` (`FrameIntake.noteDrawn`). Read by `Markers.pickDrawn` from the input click and double-click path, which runs between ticks and so sees the previous tick's snapshot. Also read in the same tick by `CameraControl.startFlight`, `CameraControl.userCancel` and `CloseUp.startClose`. Breaks: clicks pick against a different frame than the one drawn, and the camera flies to a stale position. Note: `drawn` is a copy, because frame arrays are recycled (see I1 above).
- **H7 and H14, camera pose before the step.** Owner: `Camera` (`x`, `y`, `zoom`) in `src/render/camera.ts`. `ViewPhase.build` builds the view from the pose left by the previous tick's `CameraPhase.step` and by input between ticks. Breaks: if `ViewPhase.build` moves after `CameraPhase.step`, the frame draws the new pose on time, which changes the visible lag. It is not a crash. The rest of the same-tick pose chain (wrap, step, follow, framing, draw) is in section 4b.
- **H9 `systemAlpha`.** `CensusPhase.take` reads `camera.zoom` before `CameraPhase.step` runs, so it sees the zoom left by the previous tick. `CardPhase.show` then uses the value deliberately. Breaks: moving `take` after `step` shifts the planet markers and the card by one tick.
- **H12 planet, moon and rogue counts.** Owner: `TickContext` fields, written by `CensusPhase.systems` only when `at >= nextPlanetCountMs` (once per second), read every tick by `HudPhase.update`. Breaks: the HUD counts are stale for a second. Moving the refresh changes when they update. Nothing crashes.
- **H17 `shownClose`.** Owner: `CloseUp.drawnScene`, through the `shown` getter. Written by `DrawPhase.draw` (`CloseUp.noteShown`). Read in the next tick by `Markers.hitAt`, which `HoverPhase.hover` calls, and by `Markers.pickDrawn`, which `Input.doubleClick` and the click path use. Since LB-81 the scene also holds the neighbours past the detail size (`pushNeighbours`), around a planet or moon and around a body's own close-up alike, so they are hit where they are drawn; deep in, a wheel over one of them hands it the subject (`wheelHandoff`). Breaks: hover and click on a grown planet or neighbour point at the wrong body for one tick.
- **H18 `lastTouchAt`.** Owner: `CameraControl.touchedAt`, through the `lastTouchAt` getter. Written in `DrawPhase.compose` by `cam.touch`, which runs only when the camera signature changes. `DrawPhase.steer` moves the previous signature's pose along with the default framing's own motion (`adoptFraming`), so the framing following the expansion is not a touch; a pose changed by anything else (input between ticks) still is. Read in the next tick by `EventsPhase.playEvents` through `opening.noteFirstStar`, the port wired in `src/main.ts`. Breaks: the first-star fly-in would decide with the wrong idle time. Inside `compose`, `cam.touch` must still come before `opening.firstLightAt`, because that is a same-tick read.
- **H20 `AttachCarry.mark`.** Owner: `AttachCarry` in `src/render/camera.ts`, held inside `CameraControl`. Written by `DrawPhase.mark` through `cam.mark`, after the frame's camera steps. Read in the next tick by `ViewPhase.build` through `cam.carry`. Breaks: if `mark` is dropped or moves before the camera steps, the next tick's carry uses a stale position and the camera jumps.

### 4b. Same-tick, moved here (not dropped)

- **H1 `feedBatch`:** `EventsPhase.drainFeed` to `EventsPhase.noteFeedRecords`. Order rule: drain before note.
- **H3 `scene.effects`:** scene-owned queue. Filled in `EventsPhase.playEvents`, drawn in `DrawPhase.draw`. Order rule: adds before draw.
- **H4 `rogueCauses`:** `EventsPhase.noteFeedRecords` writes it. `SelectionPhase.resolve` and `CardPhase.show` read it. Order rule: note before resolve.
- **H5 `trackedGalaxy`, `galaxyNow`:** `GalaxyPhase.watch` to `CardPhase.show`. Order rule: readout after any selection clear it caused.
- **H10 `census`, `starCount`:** `CensusPhase.take` to `CensusPhase.systems` and `HudPhase.update`.
- **H11 `overSingularity`:** `CensusPhase.take` to hover, steer and compose.
- **H13 `index`:** `SelectionPhase.resolve`, then re-read in `CameraPhase.step` after a flight swap, then `SelectionPhase.observe`. Order rule: `CameraPhase.step` before `SelectionPhase.observe`.
- **H15 `status`:** `SelectionPhase.observe` to `CardPhase.show`.
- **H16 `selected`, `hover`, `labelStarId`:** reset in `CensusPhase.take`, set in `CardPhase.show` and `HoverPhase.hover`, read in `DrawPhase.compose`.
- **H19 `galaxiesImaged`:** `ViewPhase.settle` to `DrawPhase.compose` and `DrawPhase.labels`.
- **H21 scene outputs after draw:** `scene.systemLabels`, `scene.systemVisibility`, `scene.borders`, `scene.activeClouds()`. Read in `DrawPhase.labels` and `DrawPhase.present`. Scene-owned.

Result: 10 of the 21 old hand-offs are cross-frame and kept (H2, H6, H7 and H14 folded into H9, H8, H9, H12, H17, H18, H20). 11 are same-tick (4b). None no longer exists.

### 4c. Cross-frame hand-offs found now

- **N1 pointer state.** `Input.pointer` is written between ticks by pointer events. Read in the tick by `CensusPhase.take` (`overSingularity`) and by `HoverPhase.hover`. Breaks: the hover target would come from the event before the tick.
- **N2 wrap guard and follow state.** `ViewPhase.build` checks `cam.glide.active`, `closeUp.glide.active`, `cam.riding`, `closeUp.held`, `selection.following` and `galaxyWatch.sel.following`. All of these were last changed by the previous tick or by input. Breaks: the wrap would run mid-glide or while following, and the followed body would jump.
- **N3 `DrawPhase.lastCameraSig`.** The previous signature decides when `cam.touch` fires. Breaks: the first-light idle timer (H18) would start at the wrong moment.
- **N4 `CameraPhase.lockWas`.** The previous lock state (a locked selection, or a held body) is the edge detector for `lostBodyExit`. Breaks: the exit would fire every tick or never.
- **N5 `SelectionPhase.planetMissingSince` and `nextStarsAt`.** The 500 ms missing grace and the 500 ms "your stars" throttle. Both live in private fields of `SelectionPhase`. Breaks: the planet would clear at the wrong time, or the list would refresh every tick.

## 5. Rules for editing

- A new step goes inside a phase method. `FrameLoop.step` only calls phase methods; do not add logic to it.
- Each phase declares its own `XPhaseDeps` interface. `FramePorts` in `loop.ts` is only the union of them. Do not widen a phase's deps to fetch something from another phase.
- Phases share state only through `TickContext` or a controller's public API. Never share a mutable variable between phases.
- A `TickContext` field that is per-tick must be written before it is read in the same tick. The persistent fields (section 3) are the only exceptions.
- Keep the order of these pairs: `CensusPhase.take` reads before `CameraPhase.step` (H9). `ViewPhase.build` reads before `CameraPhase.step` (H7). `DrawPhase.mark` after the camera steps, so `AttachCarry` sees the final pose (H20). `EventsPhase.playEvents` before `DrawPhase.draw` (H3). `DrawPhase.draw` calls `closeUp.noteShown` after `scene.draw` (H17). `DrawPhase.compose` runs `cam.touch` before `opening.firstLightAt` (H18).
- Never keep a reference to frame arrays in a long-lived field. Copy what you need, as `FrameIntake` and `snapshotForPick` do.
- Time throttles belong in the callee, as in `CensusPhase.systems` (1 s) and `SelectionPhase.observe` (500 ms). The loop does not gate on frames.
- Do not gate a phase on "a new frame arrived". The loop has no such gate.

## 6. One writer for the follow flag and the camera pose (LB-16)

`tests/one-writer.test.ts` greps the page code for both rules below, so a second writer fails the suite.

**The follow flag** (star, body and galaxy). Owner: `SelectionControl`, the owner of what is selected, since every follow decision (keep a follow across a reselect, the F key, the idempotent `setFollowing`) reads both the star model and the galaxy selection. Its follow API: `setFollowing(on)`, `toggleFollow()` (the F key), `stopFollowing(reason)` (with a clear-log line), `dropFollow()` (the same without one), `followStar()` (follow the selected star itself unless a follow is on), `lockBody()` and `unlockBody()` (the close-up lock on the selected body), plus the follow kept by `selectStar`, `selectPlanet` and `selectMoon`. The galaxy flag's storage stays in `GalaxyWatch`, whose `sel` is `Readonly<GalaxySel>`; `GalaxyWatch.setFollowing` is its one write, and only `SelectionControl` calls it. Every other module sees the star model as a `SelectionView` (`id`, `following`, `followsBody`, `observe`). Callers: `actionTable` (F, Esc), `CameraControl.arrive` (`setFollowing(true)`), `userCancel` and `backOut`, `CloseUp` (lock, unlock, hold), `Input.pan`, `stepOut`, `EndedStar`, `backToStar`, `FeedFocus.jumpToStar`, `EventsPhase.applyPendingSelect`, `SelectionPhase.resolve` (a planet gone rogue), the dev hooks.

Readers: `focusResolver.ts`, `selectionControl.ts`, `cameraRide.ts`, `openingPort.ts`, `phases/cardPhase.ts`, `phases/viewPhase.ts`, `phases/drawPhase.ts`, `phases/hoverPhase.ts`.

**`camera.x`, `camera.y`, `camera.zoom`**. Owner: `Camera` (`src/render/camera.ts`). `Camera.place(x, y, zoom?)` is the one assignment of the pose; it clamps nothing, so each caller keeps its own bound. `zoomTo`, `setPose` (clamped to the zoom range), `zoomAt`, `panBy`, `wrapToBox` and `holdPeriodFloor` are built on it, as are `AttachCarry.carry` and `FollowCentre.follow`. Callers:
- `CameraControl.stepJob` (flight pose, floored at `minZoom`), `stepRide` (through `FollowCentre.follow`), `carry` (`AttachCarry`), `backOut` (`zoomAt`), `resize` (`setView`).
- `CameraPhase.step`: the close glide's pose and `holdPeriodFloor`, as a caller.
- `CloseUp.resumeAt` and `syncMaxZoom` (`zoomTo`), `CloseUp.zoomBy` (`zoomAt`).
- `ViewPhase.build`: `wrapToBox`, `setPeriod`, `holdPeriodFloor`.
- `ViewFraming.home` and `step` (`place`, `setPose`; the finale guide too).
- `Input.pan` (`panBy`), `restoreView` (resume), the `setPose` dev hook, the lab pages.

### Later cross-frame hand-offs

- **N8 the visual clock (LB-5 P3, LB-118).** `ViewPhase.visual` (`VisualClock`) keeps `out` (last V), `offset`, `slow`, `lastAt`, `rawSeen` and `ahead` across ticks, plus the accumulated decorative `spin`. Written by `ViewPhase.build` only; read in the next tick as the previous V when the pace scale crosses 1, so V never jumps (the old lag decays over `CARRY_MS`). At `paceScale` 1 it returns the played epoch time unchanged, `spin` stays 0 and `ahead` is 0. Below it, V is the world-year plus `ahead`: the commanded rate (`frame.speed x frame.paceScale`) times the wall time since the world-year last changed, capped at one sim step, reset when the world-year moves. Breaks: a second writer, a read of `ctx.systemTime` before `ViewPhase.build`, or an `ahead` that is not reset when the world clock moves (V would run past the next step and drop back).
- **N10 the civ layer (LB-9 C4).** `CivLayer` keeps across ticks the last civ tables it copied (`CivBook`, read in `CensusPhase.systems`, so the copy survives the frame's recycling), each civ's pattern phase from the events, the hue book, the eased tint levels and the wall-time marks (pulses, embers, probe fades, ship glides). `DrawPhase.compose` reads them in the same tick after the read. Breaks: reading the tables in `compose` before `observe`, or keeping a frame array, would draw from a recycled buffer.
- **N11 civ watch (LB-9 C5).** `CivWatch` keeps across ticks what it sent (saved planet to `sysId:slot`, so a host that changes id keeps its key), the open asks copied from the last frame, each answer sent until its ask closes (forgotten two world-years later if the ask is still open: the model refused it), each civ's home from `civFounded`, and what it has told. `CivFirsts` latches on the feed log's pins. Breaks: reading `frame.civAsks` after the frame is recycled, or toasting before the first read (a resumed save would retell its firsts).
- **N9 the pace (LB-118).** `PaceControl` keeps `banged`, `held`, the last scale sent and the commanded rate. It is the only sender of `setSpeed` and `setPace`. Written by `sync` (the speed control's changes: keys, slider, pause, opening and finale `setRate`, resume) and by `DirectorPhase.step` (every tick: re-syncs only when the bang or the hold changed). The pick comes from `SpeedControl.speed`, a rate in game-s per wall second; `wireOf` splits it into the worker's speed and scale. Read by `HudPhase.update` (`rate`, the focus line). It also sends `player` with `setPace` (LB-9 C3: the optional `PaceDeps.player`, absent means false; a change re-syncs like the hold); the worker holds at a new ask and caps the rate at 1 yr/s only while `player` is true, and `frame.paceScale` then reports the capped scale. Breaks: sending a slow scale before the bang (a step at 1 yr/s is 25.7 h of wall time, so the bang would never land), or a second sender of `setSpeed`.
- **`FrameClock` keys (LB-5 P3).** At `paceScale` below 1 the clock keeps one key per sim step (frames of one step update the newest key), and `stepSpan`, `arrivals` and `arrivedAt` carry across ticks; the playhead then trails the newest step by the part of one step not yet played, while a step arrives within 2 s of wall time. At the cosmic rung none of this runs.
- **N6 the ride.** `CameraControl.ridden` is written on arrival of a flight with `arrive: 'ride'` (tour stops, the opening's first-galaxy beat, the finale, the first-light fly-in), and cleared by `startFlight`, `cancelMotion`, `attachClose`, `endRide` (the tour's hold end, take-over and stand-down) and by `stepRide` itself when a follow or another selection takes over or the target is gone. It reads no selection, so a tour target needs none. `ViewPhase.settle` reads it through `releaseFollow`, so the follow centre and the attach are kept; `DrawPhase.compose` reads it through `rideMarker` for the dim brackets of a marked tour stop. `DrawPhase.compose` leaves the pose out of the camera signature while a ride runs, so the ride's own motion is not a touch (H18, N3): the finale's and the first-light fly-in's idle tests still see the player's input only. Breaks: the camera would park where the target was, as before, or fight the follow.

## 7. Finale hand-offs (added with the endings batch)

- **`FinaleController.step` (watch phase) to `DrawPhase.compose` and `DrawPhase.present`.** Same-tick: `step` writes the clock and the crawl cap, and the streak and twinkle reads come after it. Order rule: `opening.onFrame` runs before `DrawPhase.compose`.
- **Crawl cap and player speed.** `Opening.applyBeat` and `FinaleController.remember` capture the pre-finale rate before any cap, so "Begin again" can restore it through the `speed` URL parameter. Keep `remember` before `setRate`.
- **Rip framing (LB-17).** At the start of a rip finale `FinaleController.frame` latches the biggest galaxy's members (`RipFrame`, through the `ripFrame` port) and rides to it; after `RIP_RIDE_S` the guide frames those members. The guide runs in `DrawPhase.steer` and reads `FrameIntake.drawn`, written by `ViewPhase.build` in the same tick, so it frames the positions drawn this tick. Order rule: `ViewPhase.build` before `DrawPhase.steer`.
- **Freeze end.** `Opening.onFrame` latches `'freeze'` from `pageEndOf`, and `FinaleController.step` halts the speed control. `SpeedControl.halt` locks every speed change, so Space, the pill and `RunPause` do nothing after an end.
- **N7 the held body (LB-81).** `CloseUp.heldBody` is an unselected body the wheel grows past Z0. `CloseUp.zoomBy` writes it between ticks (with `CameraControl.hold`, which only sets the attach: no flight, no ride) and keeps zooming about its screen position. It is cleared by `CloseUp.settle` in `CameraPhase.step` once the zoom is back at Z0 or below, by `CloseUp.observeSelection` in `SelectionPhase.observe` once something is selected, by `frame`, `travelTo`, `arrived` and `dropLock`. `ViewPhase.build` reads it in the wrap guard (N2), `ViewPhase.settle` passes it to `releaseFollow` so the attach survives, `CameraPhase.step` counts it as a lock for `lockWas` (N4), and `DrawPhase.compose` builds the close scene for it. Breaks: the held body slides off screen, or the view jumps a box period.

## Seamless zoom levels (LB-81)

There is no close-up mode and no Enter ladder. A body's look depends only on its radius on screen. The levels Esc and Backspace step through:

1. **Past Z0** (`CloseUp.stop()` is `close`: a selected body locked above Z0, or a held one). Esc and Backspace glide back to the system view of the body's star (`Camera.systemFrameZoom`); a body with no system (a hole, a neutron star, a lone white dwarf, a rogue planet) flies back to the return point (`CameraControl.backOut`): the view at Enter, or where the wheel first took it past Z0.
2. **System view, following.** Esc stops following. Backspace backs out to the view before the last dive.
3. **Selected.** Esc deselects.

Enter flies to the selection and frames it, once: a planet or moon at its family zoom with its moons around it, a body with no system at its end size, a star with a system at its system view. Pressing Enter again changes nothing.
