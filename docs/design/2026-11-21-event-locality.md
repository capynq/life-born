> Advisory report (2026-11-21): where game events are shown, and why the first-galaxy event lags. Its figures are advisor estimates that need checking in the game. Paths like `tmp/...` name job scratch files that are not in the repo.

# Events, locality and the late "first galaxy"

Read-only investigation, 2026-11-21. Owner complaint: the star and galaxy events "don't really show where they are", and the "first galaxy" event fires when there are already about 10 galaxies.

Conventions: `file:line` cites the code as it stands. "Sim-s" is simulation seconds, "wall-s" is real seconds. The speed multiplier is sim-s per wall-s (`src/worker/simHost.ts:203-207` advances the accumulator by `wall × rate`, and `src/speedLadder.ts:1` sets the ladder 0.25 to 64).

---

## 0. Summary

1. **The "first galaxy" title card fires on the first galaxy that passes an age gate, not the first to form.** `GalaxyPhase` fires the `galaxy` milestone whenever any tracked galaxy is `lived` (`src/app/phases/galaxyPhase.ts:40-42`). `lived` needs 30 sim-s and 15 tracker runs, and runs are paced by wall-clock (section 2). At 8× or faster, 15 runs span 240 sim-s, and several groups can form in that time.
2. **The HUD contradicts the announcement.** `GALAXIES N` counts every tracked galaxy (`src/app/phases/hudPhase.ts:76`). The galaxy finder, labels and edge markers show only established ones (`src/ui/galaxyList.ts:18`, `src/galaxies/labels.ts:132`, `src/app/galaxyEdges.ts:102`). So the player sees "10" while the "first" is only now announced.
3. **Galaxy events have almost no locality.** The toasts have no click and no on-map cue. The only where-cues are a feed-row click, a calendar tick click, and a label or edge marker that only exists after establishment. Galaxy formation and merger spawn no on-map effect (`src/render/effectsSpawn.ts:43-65` has no galaxy kind).
4. **The first-galaxy toast is fragile.** Its once-only key is consumed before the speed pacer, and the pacer drops non-"first" messages above speed 8 (`src/ui/toastPolicy.ts:232-233`, `:325-327`, `:343`). The key is also global `localStorage`, not per universe (`src/ui/storage.ts:3-21`, `src/main.ts:79`). A second universe in the same browser never gets "A galaxy forms".
5. **Calendar time for galaxies is the announcement time, not the birth time** (`src/ui/feedDraft.ts:50`, `:61`). The "First galaxy" tick can land well after the galaxy was actually born.
6. **Best proposals, in order:** make the HUD count and the galaxy copy honest (S); give galaxy toasts a click-to-fly and move the calendar time to birth (S); fix the once-key and pacer loss (S); shorten the announcement gate to sim-time age plus a few runs (M); add a dim "forming" tier and a dim ping at the spot (M), and a speed-free halo beat (P13).

---

## 1. Locality: what each event says and shows

Where-cue legend: **none**, **name only**, **click-to-fly**, **marker** (on-map or off-screen), **effect** (a transient on-map effect at the spot).

| Event kind | What is shown | Where-cue now | Gap |
|---|---|---|---|
| Star events: `nova`, `typeIa`, `remnantCollapsed`, `blackHoleCapture` (first tidal), `starCollision`, `starDied` (supernova, white dwarf, pulsar, stellar BH), `holesMerged` (central), `mergeBlackHole`, `firstBinary`, `redGiant` | Toast text (`src/ui/toastPolicy.ts:86-125`). Log row from the sim record, with subject and x/y. | Toast: **none**. Log row: **click-to-fly** (`src/ui/eventFeed.ts:295-297`, `src/app/feedFocus.ts:41-59`). Map: **effect** at the event position for most kinds (`src/app/phases/eventsPhase.ts:114-159`, `src/render/effectsSpawn.ts:43-65`). | Toast has no click (`src/app/feedWiring.ts:49-52` passes no `onClick`). `redGiant` is not in `LOGGED_BY_FEED` (`src/ui/feedRules.ts:70-98`), so its log row has no subject and is disabled (`src/ui/eventFeed.ts:304`). |
| Galaxy `formed` ("A galaxy forms · name") | Toast, once per browser (`src/ui/toastPolicy.ts:232-233`, `:248-255`). Log row (notable, visible by default, `src/ui/feedRules.ts:43-48`, `src/ui/feedTypes.ts:18`). | Toast: **name only**. Row: **click-to-fly** (`src/app/feedFocus.ts:36-40`). Map: **marker** only once established (`src/galaxies/labels.ts:132`, `src/app/galaxyEdges.ts:102`). | No on-map effect. Toast has no click. Time is the announce time (`src/ui/feedDraft.ts:50`). |
| Galaxy `merged` ("X and Y merge") | Toast, first once then rate-limited 5 wall-s (`src/ui/toastPolicy.ts:234-243`, `:257-264`). Log row, critical tier (`src/ui/feedRules.ts:45`). Pin `firstMerger` on first only (`src/ui/feedDraft.ts:63`, `src/ui/feedLog.ts:79`). | Toast: **name only**. Row: **click-to-fly**. | No on-map effect, no toast click. |
| Galaxy `absorbed`, `dispersed` | Log only, routine tier (hidden by default, `src/ui/feedRules.ts:46-47`). The followed-galaxy "dispersed" is a toast with no cue (`src/app/phases/galaxyPhase.ts:47`). | Row: click-to-fly if present, else glides to the last position (`src/app/feedFocus.ts:27-35`). | Hidden unless the filter is "all". |
| First disc galaxy | Toast `firstDisc` (featured, `src/ui/toastPolicy.ts:274-277`). Log row with galaxy subject (`src/ui/feedDraft.ts:71-79`), pin on the first only. | Row: click-to-fly. Toast: **name only**. | Toast has no click. Morphology needs `MORPH_WINS = 3` consecutive tracker runs (`src/galaxies/morphology.ts:323-339`). |
| First quasar (core awake) | Toast `firstQuasar` (`src/ui/toastPolicy.ts:281-283`), fired from the chronicle awake transition (`src/galaxies/chronicle.ts:279`). Calendar pin and log row come from the sim record `quasarWind` (`src/ui/feedText.ts:152-153`, `src/ui/feedRules.ts:30`). Chronicle `core` entries get no log row (`src/ui/feedDraft.ts:80-84`). | Toast: **name only**. Row: **click-to-fly** (`src/app/feedFocus.ts:41-59`). | Toast and pin have different triggers, so they can disagree. The toast is once per browser. |
| Title cards: `FIRST_STAR` (non-cosmos), `FIRST_GALAXY`, `FIRST_WORLD`, `FIRST_CLOSEUP` | Centred title card (`src/ui/titleCard.ts:20`, request at `src/main.ts:185-191`). | **None.** The card has no click handler (no listeners in `src/ui/titleCard.ts`). | No where, no click, no marker. |
| Cosmos first star ("first light") | Toast with `flyToMark` as click (`src/main.ts:188`, `src/app/opening.ts:74-78`). Also auto-flies if the player is idle (`src/app/opening.ts:85-91`). | **click-to-fly** plus an idle auto-fly. | The only event with a built-in where-cue. Use it as the pattern. |
| Milestone prompt "A galaxy has formed · click its name" | HUD hint line (`src/ui/milestones.ts:11`, `:116-118`). | **name only**. Points at a label. | The label exists only once established (`src/galaxies/labels.ts:132`) and only in view (`:144`). If no label is in view, "click its name" points at nothing. |
| Prompt "A habitable world · press N to visit" | HUD hint (`src/ui/milestones.ts:12`). | **click-to-fly** via N (`src/app/nextWorld.ts`). | Good cue. |
| Calendar pins (`PIN_TITLE`) | Tick on a time axis, tooltip with title, name and age (`src/ui/calendar.ts:6-16`, `:31-37`, `:99-132`). | Click calls `onPick`, which flies to the subject (`src/ui/calendar.ts:137-141`, `src/app/feedFocus.ts:23-60`). | No spatial cue before the click. Time is the announce time for galaxies. |
| Story toasts ("Your stars", `naming.ts`) | Toast text (`src/app/naming.ts:173`, `src/ui/toastPolicy.ts:46-55`). Story log row with x/y and star subject (`src/ui/feedDraft.ts:32-43`). | Toast: **none**. Row: **click-to-fly**. | Toast has no click. |
| Planet toasts: `planetarySystem`, `temperateHabitable`, `lavaWorld` (`src/ui/toastPolicy.ts:195-220`) | Toast text. `habitableWorld` pin row with planet subject and x/y (`src/ui/feedDraft.ts:104-116`). | `habitableWorld` row: **click-to-fly**. Other toasts: **none**. | `planetarySystem` and `lavaWorld` are not in `LOGGED_BY_FEED`, so they become subject-less, disabled rows (`src/ui/feedRules.ts:70-98`, `src/ui/eventFeed.ts:304`). |
| Rogue or lost planet toasts (`src/app/phases/selectionPhase.ts:63-77`) | Toast text. | **none**. | Subject not checked. |
| Galaxy labels and edge markers | On-map name labels, max 12 (`src/galaxies/labels.ts:6`). Off-screen edge markers, max 6, ranked by count (`src/app/galaxyEdges.ts:8`, `:124-136`). Both established-only. | **marker**, click selects the galaxy (`src/ui/edgeMarkers.ts`). | Only for established galaxies. Events of unestablished galaxies get no marker. |
| HUD "GALAXIES N" | Count of all tracked galaxies (`src/app/phases/hudPhase.ts:76`, `src/ui/hud.ts:267`). | **none**. | Counts unestablished galaxies, so it disagrees with every other galaxy surface. |
| Galaxy finder (G) | Established-only list, sorted by stars (`src/ui/galaxyList.ts:16-18`). | Click-to-fly. | Hides young galaxies. |
| Idle tour | After 30 wall-s idle, visits notable galaxies and then the youngest (`src/app/idleTour.ts:5-9`, `:126-128`, `:137`). | Camera motion, no label. | Visits only established galaxies (`src/app/idleTour.ts:160-162`). Gated by idle time, not by the event. |

**Pattern.** Click-to-fly exists in the log, calendar and galaxy finder. Nothing says where a galaxy event happened at the moment it happens. The spot is shown only by sim-star effects, and galaxy events have none.

---

## 2. The late "first galaxy"

### 2a. The exact chain

1. **Detection.** Each tracker run (`src/galaxies/tracker.ts:140-163`) finds friends-of-friends groups of at least `MIN_MEMBERS = 8` (`src/galaxies/cluster.ts:7`, `:121`). A new group is born with `born.set(uid, {time, run})` (`src/galaxies/tracker.ts:262`).
2. **Establishment.** `lived()` is `(time - birth.time) ≥ 30 sim-s AND (run - birth.run) ≥ 15 runs` (`src/galaxies/trackerLife.ts:112-118`, constants at `src/galaxies/trackerTypes.ts:9`, `:11`). The tracker getter `established` is `galaxies.some(lived)` (`src/galaxies/tracker.ts:48-50`). It has no member minimum beyond the 8 from clustering.
3. **Milestone.** `GalaxyPhase.watch` calls `milestones.notify('galaxy', at)` on every tick while `galaxyWatch.established` is true (`src/app/phases/galaxyPhase.ts:40-42`).
4. **Fires once.** `Milestones.notify('galaxy')` calls `first('galaxy')` (`src/ui/milestones.ts:116-118`, `:135-141`), which runs `onFirst` once per save (state kept in `firsts`, `:23`, `:35`).
5. **Shown.** `onFirst` shows `FIRST_GALAXY` ("matter gathers into a galaxy", `src/ui/titleCard.ts:20`) through `titleCard.request` (`src/main.ts:185-191`). There is no galaxy-specific toast, so no where-cue.

### 2b. Why it is late: the run gate is paced by wall-clock

`observe()` only runs when `shouldRunTracker` says so (`src/galaxies/tracker.ts:140-143`). That function (`src/galaxies/trackerMatch.ts:6-21`) returns true when:
- wall-clock since the last run is at least `RUN_INTERVAL_MS = 2000` (`src/galaxies/trackerTypes.ts:3`), or
- wall-clock is at least `RUN_WALL_FLOOR_MS = 250` (`:4`) and sim-time advanced at least `RUN_SIM_STEP_S = 16` (`:5`).

Runs happen at least every 2 wall-s, so 15 runs take at least 30 wall-s. The sim-s this covers is `30 wall-s × speed`, capped by the sim-step clause.

**Sim-s between a galaxy's detection and its establishment, by speed** (derived from the code above, not measured):

| Speed | Runs every | Sim-s to establish | Wall-s to establish |
|---|---|---|---|
| 0.25× | 2 wall-s (age gate binds) | 30 | 120 |
| 1× | 2 wall-s | 30 | 30 |
| 2× | 2 wall-s | 60 | 30 |
| 4× | 2 wall-s | 120 | 30 |
| 8× | 2 wall-s (sim step also reaches 16 at 2 s) | 240 | 30 |
| 16× and up | sim step binds, 16 sim-s per run | 240 (capped) | 15 at 16×, 3.75 at 64× |

So the lag is `max(30, 30·s)` sim-s up to 8×, then fixed at 240 sim-s. These are lower bounds: a group whose uid changes (a new uid restarts `born`) restarts the clock, so crowded early phases can lag longer. The earlier census probe's "120–240 sim-s at 4–8×" is consistent with this (120 at 4×, 240 at 8×).

The "23.5% of stars at 5 min" figure **cannot be confirmed from the repo**: a search for `23.5` in `docs`, `scripts`, `tests` and `src` returned nothing. The mechanism behind it is confirmed; the number is not.

### 2c. Why ten galaxies can already exist

- **The HUD counts unestablished galaxies.** `galaxies.list.length` (`src/app/phases/hudPhase.ts:76`, `src/app/openingPort.ts:57`, `src/app/persistWiring.ts:78`) includes every group of 8+ members, including those still inside the 240 sim-s window.
- **The announcement is "the first to pass the age gate".** The first galaxy to be established is the first to pass the age gate. Its birth was earlier, but the announcement waits. At high speed, 240 sim-s can be enough for several groups to form.
- **The stronger galaxy milestone is the 12-member "formed" event**, not the title card. `formed` needs `count ≥ 12` and `lived` (`src/galaxies/tracker.ts:296-305`, `MERGE_MIN_MEMBERS = 12` at `src/galaxies/trackerTypes.ts:8`). A galaxy that is established but still under 12 members does not get the "forms" toast or the calendar pin.

### 2d. The toast and pin side

- **"A galaxy forms" toast.** `GalaxyToasts.observe` shows it with `once('formed')` (`src/ui/toastPolicy.ts:232-233`, `:248-255`). The `once` key is written to storage before the pacer runs.
- **The pacer can drop it permanently.** `observedToasts` passes every message through `ToastPacer.admit` (`src/ui/toastPolicy.ts:364-383`). Non-"featured" messages are dropped above speed 8 (`:325-326`, `:343`), and the featured regex is `/^first|^yourStar|^starAdopted$|^fate/` (`:327`). The key `galaxyForms` does not match, so at speed above 8 the first "A galaxy forms" toast is consumed by `once` and never shown. It still reaches the log (`src/app/galaxies.ts:171` sends it to `feedGalaxies`).
- **Global once-keys.** The keys `lifeborn.galaxyToast.*` and `lifeborn.galaxyFirst.*` (`src/ui/toastPolicy.ts:222`, `:267`) go into `browserStorage`, which is plain `window.localStorage` (`src/ui/storage.ts:3-21`, `src/main.ts:79`). They are not per universe. A second universe in the same browser never shows "A galaxy forms", "First galaxy merger", "First disc galaxy" or "First quasar". Only the names keys use `universeKey` (`src/main.ts:165`). The planet and overlay keys are global too (`src/ui/toastPolicy.ts:188`, `:311`), so the galaxy keys match those, not the names.
- **Dropped firsts.** `GalaxyFirstToasts.observe` skips an entry when the last first-toast was under 5 wall-s ago (`src/ui/toastPolicy.ts:292-300`). It does not store the key, so the next qualifying entry of that kind takes the label. That can be a different galaxy, so the toast names the wrong one. The feed row keeps its own name.
- **Pin timing.** The calendar tick and the galaxy row use `time: w.now()` (`src/ui/feedDraft.ts:45-56`, `:50`), which is the announce time, not the galaxy's birth time. `tracker.born` already holds the birth time (`src/galaxies/tracker.ts:20`, `:262`), but `FeedWorld.galaxyAt` returns only position (`src/app/feedWorld.ts:39-42`).
- **Pins are first-only.** `feedLog.ts:79` pins the first `formed` row for the whole log session (`seenKeys`, `:135-141`, exported at `:38`). The "First galaxy" tick is therefore correct as a one-off, but its time is wrong.

### 2e. Every "first X", and whether it has the same lag

| First X | Trigger and gate | Lag from the event | Notes |
|---|---|---|---|
| First galaxy (title card, prompt) | `established` = any group `lived` (`src/app/phases/galaxyPhase.ts:40-42`) | **Yes**: 30 to 240 sim-s, see 2b | The owner's complaint. |
| First galaxy formed (toast, pin, row) | `formed`: `count ≥ 12` and `lived` (`src/galaxies/tracker.ts:296-305`) | **Yes**, same gate plus 12 members | Once per browser. Pin time is announce time. |
| First galaxy merger (toast, pin) | `merged` after `quiet()`: 60 sim-s and 30 runs (`src/galaxies/trackerLife.ts:120-122`, `src/galaxies/trackerTypes.ts:10`, `:12`) | **Yes, about 2× the establish lag**: 60 sim-s at 1×, 480 sim-s at 8× and above | The merger waits for quiet as well as establishment. |
| First disc galaxy | Morph settles after `MORPH_WINS = 3` tracker runs (`src/galaxies/morphology.ts:323-339`) | **Yes, small**: 3 runs = 6 wall-s, about 6 sim-s at 1× and 48 sim-s at 8× | Also gated by the once-key (section 2d). |
| First quasar | Toast: chronicle entries are produced per tracker run (`src/app/galaxies.ts:163-172`), so about one run (2 wall-s) late. Pin: sim record, no tracker lag. | Toast once per browser (section 2d). |
| First star | Per frame, `starCount > 0` (`src/app/phases/censusPhase.ts:63-64`) | **No tracker lag**. Census-timed | Cosmos uses the "first light" toast and fly (`src/main.ts:188`). |
| First habitable world | `habitability.habitableTotal > 0` (`src/app/phases/censusPhase.ts:67-68`), refreshed at most once per wall-second (`src/render/planetOverlay.ts:9`, `:152-157`) | **Small**: up to 1 wall-s, which is `speed` sim-s | Prompt "press N to visit" (`src/ui/milestones.ts:12`). |
| First nova, tidal, binary, supernova, collision | Sim events (`src/ui/toastPolicy.ts:86-125`, `src/app/phases/eventsPhase.ts:102`) | **No tracker lag**. Featured, so never paced out | Featured regex matches `^first` (`src/ui/toastPolicy.ts:327`). |

Dead key: `firstKilonova` has copy (`src/ui/messages.ts:69`) and a pin label (`src/ui/calendar.ts:15`), but nothing in `src` emits it (grep).

Conclusion: every galaxy-based "first" lags, and the lag is wall-clock paced. Star and sim-event firsts do not lag.

---

## 3. Proposals, ranked

Size: **S** is a few lines in one or two files, page-side only. **M** is a new small module or a new event kind, page-side. **L** would touch the sim. None of the proposals below needs a sim change, so no golden re-pin is expected. Changes to tracker gates do change page-side galaxy events and may change tests under `tests/galaxy-*`, so they need checking.

### P1. Make the HUD count honest. Size S. (Highest value, lowest risk.)
Show established galaxies in the count, or show both: "GALAXIES 2 · 8 forming".
- Files: `src/app/phases/hudPhase.ts:76`, `src/app/openingPort.ts:57`, `src/app/persistWiring.ts:78`, `src/ui/hud.ts:267`.
- Use `galaxies.list.filter((g) => g.established !== false)` or add a `forming` count.
- Why first: this removes the "10 on the HUD, 0 in the finder" contradiction the owner is seeing.

### P2. Click-to-fly and a where-cue on galaxy toasts. Size S.
Pass the existing `onClick` to galaxy toasts. `ToastDisplay.push` already supports it (`src/ui/toasts.ts:52-56`), and it is used only by `flyToMark` (`src/main.ts:188`). The toast port drops it (`src/main.ts:215`).
- Files: `src/app/galaxies.ts:170`, `:177`, `src/main.ts:215`, the galaxy-watch port type in `src/app/ports.ts`, and `src/app/feedFocus.ts` (add a `focusGalaxy(uid)`).
- Tone: a toast still says just the name, and the whole toast is a click target.

### P3. Stop losing the first-galaxy toast. Size S.
- Add `galaxyForms` and `galaxyMerging` to the featured set (`src/ui/toastPolicy.ts:327`), or move the `once` write after the pacer decision.
- Stop mislabelling: a skipped first should wait and name its own galaxy (`src/ui/toastPolicy.ts:300`).
- Scope the galaxy once-keys by universe, (only names are scoped today, `src/main.ts:165`; planet and overlay keys are global too, `src/ui/toastPolicy.ts:188`, `:311`). This changes the key names, so old profiles simply see the toasts again once.

### P4. Calendar and rows use the birth time. Size S.
- Add `galaxyBornAt(uid)` to `FeedWorld` (`src/app/feedWorld.ts:39-42`) from `tracker.born` (`src/galaxies/tracker.ts:20`).
- Use it in `galaxyFeed` for `formed` (`src/ui/feedDraft.ts:45-61`) so the tick sits where the galaxy began.

### P5. Announce the first galaxy on the first detected birth, with a "forming" tier. Size M.
Make "forming" a real event instead of waiting for establishment:
- add `{ type: 'forming'; name }` to `GalaxyEvent` (`src/galaxies/trackerTypes.ts:44-48`), emitted when a new uid is born (`src/galaxies/tracker.ts:262-266`) and it is the first of its kind in the save;
- a dim log row (routine tier, not pinned), and a single first-only toast "First galaxy forming · name", with its key in the featured set;
- keep the title card for the established moment, but reword it "THE FIRST GALAXY" only when no other galaxy was born before it. Otherwise say "GALAXIES BEGIN".
- Files: `src/galaxies/trackerTypes.ts`, `src/galaxies/tracker.ts`, `src/ui/feedDraft.ts` (the switch at `:59-68` must become exhaustive, and the typecheck will flag it), `src/ui/feedRules.ts:43-48` (the `Record` needs the new key), `src/ui/toastPolicy.ts`, `src/ui/messages.ts`, `src/app/galaxies.ts:160-178`.
- Caveat: a birth can be jitter in the clustering, so require the group to hold at least 12 members at birth, or to be a true new heir, before announcing.

### P6. Shorten the announcement gate to sim time. Size M.
The problem is the 15-run gate on a wall-clock cadence. Options, in order of preference:
- Keep the tracker identical, but use a separate announcement gate: `announced` when the galaxy has sim age at least 30 and has been seen in at least 3 runs (`src/galaxies/trackerLife.ts:112-118`, `src/galaxies/trackerTypes.ts:11`). At 8× that gives about 48 sim-s, against 240 today. Keep `lived` for merger and dispersal.
- Or make run count sim-time based by lowering `RUN_SIM_STEP_S` (`src/galaxies/trackerTypes.ts:5`). This costs more friends-of-friends passes at high speed, so measure it with `bun run profile` first.
- Files: `src/galaxies/trackerLife.ts`, `src/galaxies/trackerTypes.ts`, `src/galaxies/tracker.ts:289-305`.
- Caveat: `lived` also drives `settled` (labels) and `loud` (formed and dispersed), so the change reaches labels too. Check `tests/galaxy-*` and the timing tests.

### P7. A dim ping at the spot. Size M.
Add a `ring` effect for galaxy `formed` and `merged`, spawned at the galaxy's centre, drawn dim so it stays decorative.
- Files: `src/render/effectsSpawn.ts:43-65` (new union member), `src/render/effectsPaint.ts` (draw), `src/render/effectsStore.ts` (trim rules), and a spawn in `src/app/phases/galaxyPhase.ts` next to `feedGalaxies`.
- Coordinates: sim events pass `event.x` and `event.y` directly (`src/app/phases/eventsPhase.ts:114-124`). Galaxy centres are `cx` and `cy` on the `Galaxy` type (`src/galaxies/trackerTypes.ts:22-23`). Check that they are the same space.
- The ring is not a marker, so it fades. For a durable cue, use P8.

### P8. Off-screen "where" for galaxy events. Size M.
Extend the edge markers to recent galaxy events, not only established galaxies. `GalaxyWatch.notableUids(simTime, windowS)` and `youngestUid()` already exist (`src/app/galaxies.ts:180-186`).
- Files: `src/app/galaxyEdges.ts:102` (the established filter; the off-screen test is at `:108`), `src/ui/edgeMarkers.ts`.
- Use a dim style, so the decorative marker does not outshine real bodies.

### P9. A first-galaxy idle fly. Size S.
Reuse the first-light pattern (`src/app/opening.ts:85-91`) for the first galaxy and the first habitable world. The idle tour (`src/app/idleTour.ts:126-137`) already visits the youngest galaxy after 30 wall-s of idle, so this only shortens the gap for the first one.
- Files: `src/app/opening.ts`, `src/app/galaxies.ts` (call on the first `formed`).

### P10. Subjects for the subject-less rows. Size S.
- Give `planetarySystem`, `lavaWorld` and `redGiant` a subject and x/y, or add them to `LOGGED_BY_FEED` (`src/ui/feedRules.ts:70-98`), so their rows are clickable.
- Files: `src/ui/feedRules.ts`, `src/ui/feedDraft.ts` (`toastDraft` at `:97-102` has no x/y).

### P11. Honest prompt copy. Size S.
"A galaxy has formed · click its name" (`src/ui/milestones.ts:11`) names a label that may be off-screen or not yet visible. Use "A galaxy has formed · press G to find it" (the finder lists established galaxies, `src/ui/galaxyList.ts:18`).

### P12. Title cards are not interactive. Size S (optional).
`FIRST_GALAXY` and `FIRST_WORLD` could carry the same fly-to as the first-light toast. Only do this if P2 and P9 are in place, so the card and the toast point at the same spot.

---

### P13. Announce the first real halo as a speed-free cue. Size S-M.
Each frame, `GalaxyPhase` already has the halo rows (`src/app/phases/galaxyPhase.ts:36-38`), with `mass` and `stellarMass` per halo (`src/galaxies/haloRows.ts:5-12`, `:39`). The first halo that holds stars could fire a "First halo" beat from the frame itself, with no wall-clock gate. Check what `stellarMass` is at a halo's birth before picking a threshold. A halo is dark matter, not a visible galaxy, so word it as "matter gathers into a halo" and pair it with P5. Files: `src/app/phases/galaxyPhase.ts`, `src/ui/milestones.ts` (a new signal), `src/ui/titleCard.ts`.

## 4. Order I would take

1. P1, P4, P3 (S, page only, fixes the contradictions and the lost toasts).
2. P2, P10, P11 (S, click and copy).
3. P6 (M, the lag itself), then re-check the galaxy tests and the timing tests.
4. P5, P7, P8, P13 (M, the forming tier, the ping, the off-screen cue, the halo beat).
5. P9, P12 (S, polish).

Keep the decorative cues dim (P7, P8), in line with the decorative-visuals rule in the memory notes.

---

## 5. Not verified

- The "23.5% of stars at 5 min" probe figure (no artifact in the repo).
- The coordinate space of galaxy centres against effect spawn coordinates (P7).
- Rogue and lost planet toasts: whether they have a subject (section 1).
