# Swarm audit, 2026-11-22 (HEAD 90bc337), version 5

Version 5: every unverified or plausible item was rechecked in the browser or with bun tests; refuted items stay listed with their recheck note. Batch S (seamless zoom) and the decision recommendations are new.

Advisory report. About 30 Haiku agents in 22 lanes read the code, ran headless sims and played the game in a browser. High and medium findings from 13 lanes went to adversarial verifiers; the late camera and play-test lanes were cross-checked against each other. Fable reviewed the merged list and set the fix plan. Raw lane files (temporary, outside the repo): `/Users/capynq/.claude/jobs/29385350/tmp/swarm/out/`.

164 issues (refuted items listed but not counted): 18 high, 68 medium, 78 low; 139 confirmed, 21 partly true, 7 refuted, 4 open.

## The invisible-planet bug

When the idle tour stops at a world, it flies to where the target was and parks (`arrive: 'place'`). Following needs a selected body (`ui/selection.ts` toggleFollow), and the tour selects nothing on purpose, so it cannot follow. At 1×, the star was in view at arrival in 3 of 3 stops and out of view 1 s later in 2 of 2. At 16×, 2 of 3 named planets were already about 2,200 px outside the 1280×800 view when the flight ended (zoom 133.5, following false), and more than 10,000 px away 1 s later. Nothing marks which dot the caption means, and the tour visits worlds although the decision is cosmic-only by default. By code reading, the same parking happens on galaxy tour stops, finder and edge-marker clicks, the opening's first-galaxy beat and the finale; rechecked in the browser, N does follow and keeps the planet centred at 4× and 64×, finder and first-light toast clicks park (a finder galaxy drifted 362 px in 3 s at 64×), and one Story star row landed off screen; Codex jumps and resume follow by code reading. Tour world stops arrive at system zoom (133.5), where every planet is drawn, so the off-screen figures are real positions. Batch A fixes these.

## Owner decisions, with recommendations

1. **Seamless zoom for every body** (new)
   - Now: Your request today. Planets fade into a close-up only when selected; unselected planets disappear at deep zoom and can't be clicked there. Stars stop at a 5 px dot. Stars, white dwarfs, pulsars, holes and rogues get a separate close-up from the system view with Enter, or with the Close-up button. Every close body fills the same 200 px disc.
   - Recommended: Yes. One rule: a body's look depends only on its size on screen. Remove the Close-up button, the Enter ladder and the separate close-up mode; Enter only flies to and frames. Page-only, in two steps: first the body at the screen centre grows by size, whatever its kind and whether or not it is selected; then every body above about 10 px, with a budget of about three detailed bodies per frame.
   - Why: Zooming then works the same for every body, as it already feels for a selected planet. It fixes the size problems the survey measured (unselected planets vanish, stars stop at 5 px, every close body is the same 200 px disc, bodies pop in at zoom 400) and needs no simulation change. It replaces your LB-77 decision that Enter from the system view opens a star's close-up. Cost: eight 150 px globes take about 11.5 ms in bun; Chrome still needs measuring.
2. **Colony speed and the clock** (decided; ship speed open)
   - Now: You decided colonies travel at real ship speeds and the clock follows what is alive at the focus: about 1 Myr/s for a galaxy, about 1 kyr/s for a galaxy with spreading civilisations, about 1 yr/s on a civilisation world. No ship speed was set. My earlier figure (a wave crosses in 0.007 game-s) assumed 1 pc hops and was wrong.
   - Recommended: Pick the ship speed first; the galaxy rung then follows from it. My lean: about 0.01 c, with the galaxy-with-civilisations rung at about 0.1 Myr/s, so a galaxy-wide spread takes 2 to 5 minutes on screen, long enough to watch civilisations compete. This changes the rung you recorded for a galaxy with civilisations (about 1 kyr/s) to about 0.1 Myr/s, which is about 1/28 of 1×. Keep about 1 kyr/s for a star system with a civilisation and about 1 yr/s on a civilisation world. Waves you are not watching run on world-year timestamps, so what happens does not depend on where you look.
   - Why: The 1 kyr/s rung is far too slow for a whole galaxy: one crossing would take 23 minutes to 8.6 hours. Plain cosmic speed is too fast at 0.1 c (1 to 3 seconds). At 0.1 c you would need about 10 kyr/s to get minutes. 0.01 c also suits the simulation: one hop is 1.7 to 4 sim steps, while at 0.1 c it is 0.2 to 0.4 of a step. Numbers come from one seed; the table below has both speeds.
3. **Mass labels (LB-22)** (open)
   - Now: Cards use 12 game mass = 1 M☉. Lifetimes, brightness and colours agree with that, so the Sun-like end is right. Wrong: supernovae start at what the card calls 2.9 M☉ (real: 8), white dwarfs and neutron stars read 0.15 to 0.35 M☉ (real: 0.5 to 2), and the supermassive hole reads 13 M☉.
   - Recommended: Change the labels, not the physics. Keep labels up to 1.5 M☉ and stretch them above, so the supernova threshold reads 8 M☉ and the black-hole threshold about 31 M☉. Label remnants in their real ranges, and central holes on a chosen scale (for example the largest reads about 10^9 M☉). Then let an Opus probe test, behind a switch, whether lifetimes above 1.5 M☉ can follow the new labels.
   - Why: It is page-only and fixes every wrong number a player sees. Changing the physics instead would move supernova and metal rates and needs a re-pin. Until the probe lands, a star labelled 8 M☉ still lives 0.69 Gyr instead of 55 Myr.
4. **How long a world must stay habitable** (mostly decided)
   - Now: You decided life is common, minds are rarer, and life has no fixed earliest time. Today a Sun-like world on the inner zone edge is habitable for 0.23 Gyr (1.4 min at 1×); the zone average is 5.2 Gyr, and 11% of zone worlds get less than 1 Gyr. A confirmed side bug: a temperate world jumps from 284 K to 685 K when its star brightens by 4%.
   - Recommended: No minimum window and no change to the stars. Life steps advance only while a world is habitable, and a break sets life back. Smooth the greenhouse jump first, then set the step durations from the survival probe.
   - Why: Short windows then give microbes only, and complex life becomes rare on its own, as on Earth, which needed about 4 Gyr.
5. **Minds odds** (decided, number open)
   - Now: You decided minds appear in about one big galaxy in two. LB-7 says p = 0.2 per world, which gives 87 to 100% of galaxies a mind. The life model means 0.2 at the land step times about 0.15 for passing the earlier steps, about 3% per life world, which gives 24 to 81%.
   - Recommended: Keep the life model's form and fix LB-7's wording. Define a big galaxy (for example 80 or more stars), and let the probe tune the step chances to land near one in two on seeds 1 to 3.
   - Why: One formula in one place, calibrated against your target instead of guessed.
6. **New planet kinds, or more variety** (open)
   - Now: Desert, barren and frozen are 72 to 80% of planets; temperate is about 2% and ocean about 1%. There are no sub-Neptunes, hot Jupiters or tidally locked worlds, and frozen and super-earth look almost the same.
   - Recommended: Both, in stages. Variety within each class now, render only. Then, in the next sim batch: tidal locking for red-dwarf zone worlds, sub-Neptunes and rare hot Jupiters, with icy ocean worlds as an ocean variant. All of it before life is calibrated.
   - Why: Sub-Neptunes are the most common real exoplanet, and about half of habitable worlds orbit red dwarfs, where locking matters for life.
7. **Late-universe beats** (decided, form open)
   - Now: You decided on late eras with 'last' events. One seed showed 46 minutes at 1× with only era labels while habitable worlds died unannounced.
   - Recommended: A handful of universe-wide lasts as toasts (the last star born, half the habitable worlds gone, the last habitable world), and per-galaxy lasts as Story rows only.
   - Why: It keeps toasts rare, and the late hour gets a few real moments.
8. **Planets hidden by a binary** (open, small)
   - Now: Pairs form only at a star's birth (checked in code), so these planets never existed. The default setting still draws them as lost, with a cross.
   - Recommended: Show them as never formed in every setting.
   - Why: It is true, and it removes false 'lost' crosses from 14% of binary planets.

## Colony speed and the clock, in numbers

Seed 1 at 1,800 game-s: the largest galaxy has 263 members and spans 1,331 map units; neighbouring lights are 16 units apart (median). At 30 to 70 pc per unit: 40 to 93 kpc across, 480 to 1,120 pc per hop, 53 to 83 hops. Settling takes 1,000 years. At 1x one second is 2.78 Myr; one sim step is about 92,600 years.

| Ship speed | One hop | Across the galaxy | At 1x | At 1 kyr/s | Rate for a 30 s crossing | Rate for a 3 min crossing |
|---|---|---|---|---|---|---|
| 0.1 c | 17-38 kyr | 1.4-3.1 Myr | 0.5-1.1 s | 23-52 min | 50-100 kyr/s | 8-17 kyr/s |
| 0.01 c | 160-370 kyr | 13-31 Myr | 4.7-11 s | 3.6-8.6 h | 0.4-1 Myr/s (0.15-0.4 of 1x) | 70-170 kyr/s |

The recorded rule is that the clock follows what is alive at the focus, not zoom boundaries. Where a civilisation is in focus the rungs line up with the boundaries: about 1 kyr/s suits a star system (one hop is 17 to 38 s at 0.1 c, 3 to 6 minutes at 0.01 c) and about 1 yr/s a civilisation world. A galaxy front needs a rate in between, set by the ship speed. Caveats: one seed; at 0.1 c a crossing is only 15 to 33 sim steps, so hops must run on world-year timestamps (LB-5).

## Planet variety, measured

Seeds 1 to 3, default config, at 600, 1,800 and 3,600 game-s. Desert 30–43%, barren 20–23%, frozen 13–30%, gas giant 6–8%, lava 3–8%, greenhouse 2–3%, ice giant 2%, temperate 1.4–2.3%, super-earth 1–2%, ocean 0.5–1%. Desert, barren and frozen are 72–80% of planets. Moons: barren 57–62%, icy 33–38%, volcanic 5–6%, but every moon close-up is drawn barren. Frozen and super-earth render almost alike (RGB 141,166,182 against 143,164,177).

## Batches

### A. Camera arrivals: keep what the camera chose in view

Size M; page only; 14 issues.

- **Before:** The idle tour, galaxy finder clicks, edge markers, the first-light toast, the opening's first-galaxy beat and the finale fly to where a target was, then park. Following needs a selected body, and these paths select nothing. A tour world stop (system zoom, planets drawn) loses its planet within 0.5 to 2 s at 1× and 16×. Galaxies stay in view but land off centre and slide: 15 to 60 px in 3 s on tour stops, 362 px in 3 s after a finder click at 64×. Nothing marks which dot the caption means. The tour visits worlds by default against your cosmic-only decision.
- **After:** Every flight to something alive ends riding it, selected or not. A tour stop puts a dim marker on its target and lets go when the hold ends. The tour is cosmic-only by default; worlds come back behind the LB-12 setting.
- **Rule:** A flight to a living body tracks its live position to the end and stays attached, through a camera 'ride' target that is independent of selection. 'place' is only for things that are gone. **Guard:** The soak probe becomes a regression test: at arrival and 1 s later the target is drawn, at least 2 px across, and marked. Regression tests read the drawn close-up actors, not the planetScreenPos dev hook, which uses the map layout at close-up zoom.

- **Idle-tour world stop arrives with 'place' and never follows (owner's bug)** (high, confirmed, default, LB-12; L01-1; app/nextWorld tour, cameraControl tourTo)
  - Before: The tour flies to the star at system zoom and stops; the star drifts out in 0.5-1.7 s at 1x and 16x (on-screen 3/3 at arrival, 0/2 at 1 s).
  - Fix: World stops arrive with follow at the family stop, as N does; re-check slot status on arrival.
- **Tour visits worlds by default against the decision** (high, confirmed, default, LB-12; L01-2; galaxyTourWiring tourWorld)
  - Before: decisions.md 2026-11-21 says the screensaver is cosmic-only by default, with worlds behind a setting; the tour visits worlds always.
  - Fix: Gate world stops behind the LB-12 setting, default off.
- **Root cause: follow needs a selection; the tour selects nothing, so arrive-follow is impossible** (high, confirmed, default, LB-12; L19-1; nextWorld tour, galaxyFinder tour)
  - Before: toggleFollow needs a selected id (ui/selection.ts:68) and releaseFollow drops it next frame; tour planet and galaxy stops hold a fixed place.
  - Fix: Add a camera 'ride' target independent of selection (or select silently); tour ends its ride when its hold ends (idleTour.ts:97 returns early while following).
- **Tour arrivals: 2 of 3 named planets already off-screen at arrival** (high, confirmed, default, LB-12; L20-1; idle tour arrival)
  - Before: "Thasei e" at (2771,1449) and "Wynor c" at (2816,-402) on a 1280x800 view; only one stop drew its planet.
  - Fix: Same ride fix as L19-1; assert drawn and at least 2 px in the soak probe.
- **Story star-row click lands with the star off-screen** (medium, partly true, default; L01b-1; feedFocus star rows)
  - Before: 1 of 2 star rows ended with the star out of view (planet row fine).
  - Fix: Star focus arrives with follow (or flies to the star's live position).
  - Recheck: Partly (one row): a Story star row landed 2,210 px off screen, was centred 1 s later and off screen again at 3 s; two other rows selected nothing. Not cross-checked with a screenshot.
- **First-light toast click flies to a fixed place, selects nothing** (medium, confirmed, default; L01b-2; opening flyToMark)
  - Before: The click glides to the birth position; the first star can be out of view 1 s later.
  - Fix: Select and follow the first star (or its remnant) when it still exists.
  - Recheck: Confirmed in the browser: clicking the first-light toast starts a 'place' flight to zoom 0.10 and selects and follows nothing.
- **N at 64x: 2 of 3 presses ended off-screen (L01 saw 5/5 fine at lower speeds)** (medium, refuted, default; L01b-3; nextWorld at 64x)
  - Before: unconfirmed; conflicts with L01.
  - Fix: Re-measure with the soak probe; if real, same follow fix.
  - Recheck: Refuted in the browser: at 64x 5 of 5 N presses and at 4x 4 of 5 keep the planet drawn at screen centre 1 s and 3 s after arrival (read from the drawn close-up actors). The earlier off-screen numbers came from a dev hook that uses the map layout at close-up zoom. The one miss was a star collision.
- **Tour starts in the dark ages with no target, then favours cold worlds** (medium, confirmed, default, LB-12; L11b-2; idle tour start, targets)
  - Before: Tour line at 31 s with nothing to show; first target 1 s after first light; most stops are worlds, many cold.
  - Fix: Start after first light or tour the web; weight galaxies/events; prefer temperate worlds when worlds are on.
- **Finder or edge-marker click selects the galaxy but arrives without follow** (medium, confirmed, default; L19-2; galaxyFinder list, edge markers)
  - Before: The galaxy is selected and highlighted, yet the camera stays put while it drifts.
  - Fix: Selected targets always arrive with follow.
  - Recheck: Confirmed in the browser (one row): a finder click centres the galaxy on arrival, then it drifts 113 px by 1 s and 362 px by 3 s, with following off.
- **Opening first-galaxy beat and finale tour to a galaxy with no selection, arrive place** (medium, partly true, default, LB-17?; L19-3; openingPort first-galaxy beat, finale)
  - Before: The camera parks where the galaxy was.
  - Fix: Same ride rule as the tour.
  - Recheck: Partly: the opening's first-galaxy flight and the finale use the same 'place' arrival and select nothing (code); their drift was not isolated in the browser.
- **Tour stops mark nothing: no selection, label or tip on the target** (medium, partly true, default, LB-12; L20-3; idle tour marking)
  - Before: Even when the planet is in frame, nothing tells the player which dot the caption means.
  - Fix: A dim marker or tip on the ride target while the caption shows.
  - Recheck: Partly: tour stops select nothing and show no label; a canvas pixel test around the target was inconclusive (10 vs 6 px).
- **N can stop at a world the card says is outside the zone** (medium, refuted, default; L13-6; nextWorld)
  - Before: One N press landed on a hot desert the card called outside the habitable zone.
  - Fix: Pick and display from the same state; re-check on arrival.
  - Recheck: Refuted: 8 N presses at 16x all landed on worlds the card calls IN HABITABLE ZONE.
- **Galaxy tour stops hold a fixed place instead of following the galaxy** (low, partly true, default, LB-12; L01-3; galaxy tour stops)
  - Before: 0 of 13 galaxy stops follow; galaxies drift slowly relative to their size, so mostly harmless. (The caption/planet mismatch sample was the probe's own N press: dropped.)
  - Fix: Galaxy stops follow the member centroid.
  - Recheck: Partly, in the browser: galaxy tour stops park, but the galaxy stays in view. It drifts about 15 px in 3 s at 1x and about 60 px at 16x, and at 16x the flight lands about 430 px off centre. World stops are the ones that leave the view.
- **N says "No habitable world right now" but still flies, to a far view where no planet is drawn** (low, refuted, default; L20-2; nextWorld N)
  - Before: After the toast, the camera flies to a binary at zoom 0.084, where systems are not drawn at all.
  - Fix: When there is no target, N stays put (or flies to the nearest candidate and says so).
  - Recheck: Refuted in the browser: with no habitable world, N shows the toast and the camera does not move. The earlier 'flight' was the opening's default framing drifting with expansion, which happens without any key press.

### S. Seamless zoom: one level-of-detail rule for every body

Size L; page only; replaces the LB-77 Enter ladder; 5 issues.

- **Before:** Zooming into a planet fades into a close-up, but only for the selected planet; unselected planets vanish at deep zoom and can't be clicked there. Stars are capped at a 5 px map dot. Stars, white dwarfs, pulsars, black holes and rogues get their close-up only from the system view with Enter, or with the Close-up button, drawn by separate renderers. Every close body fills the same 200 px disc, and close bodies pop in at zoom 400 with no fade.
- **After:** Any body grows smoothly from a map dot to full detail as you zoom in, selected or not. No Close-up button and no Enter ladder: Enter just flies to and frames the selected body. Sizes stay to scale, with a small visual minimum so tiny bodies never vanish.
- **Rule:** A body's look depends only on its radius on screen: one table per kind, dot, then disc, then detailed surface. At most about three detailed bodies per frame (eight 150 px globes cost about 11.5 ms in bun; Chrome not yet measured). **Guard:** Step 1: the body at the screen centre grows by size, whatever its kind and whether or not it is selected. Step 2: every body above about 10 px, so unselected neighbours stay visible and clickable. Pixel pins move once, on purpose. Record the change in docs/decisions.md first, since it replaces the LB-77 ladder.

- **Close-up framing hides size: every body fills the same disc** (low, confirmed, default; L06-8; closeup framing)
  - Before: A 0.5-Earth world and a 12-Earth giant both fill 200 px at the stop, as do a dwarf star and a giant.
  - Fix: Show a size reading at the stop, such as 1.9 R⊕, or frame by size class on a log scale.
  - Recheck: Confirmed by test: a 0.5-Earth rock, a super-earth, a gas giant, a moon and a star all fill the same 200 px disc in close-up.
- **Close-up vanishes in one frame at zoom 400 with no fade** (low, partly true, default; L06-10; close-up transition)
  - Before: Moon rings and sibling moons sit at full opacity from zoom 400 to 1200, then the close scene drops in one frame.
  - Fix: Use one shared fade ramp for close-up and system view; check in a browser with the trace tool.
  - Recheck: Partly: close bodies appear at full opacity at zoom 400 with no fade; only moon rings fade (zoom 1200–3200).
- **Enter on a followed host star from the map goes to the system view, not the star close-up** (low, partly true, default, LB-77; L13-3; close-up ladder)
  - Before: Help line "Enter ... or the star itself" reads as one press; it takes two.
  - Fix: Help states the ladder (system, then star).
  - Recheck: Partly: the card's parent button takes you to the system view; from there one Enter opens the star close-up (zoom 6,214). The two-step ladder is the parent button plus Enter, not two Enters.
- **"Back to system · Esc" chip promises one Esc; the first Esc stops at the family view** (low, refuted, default, LB-77; L07-3; self close-up Esc chip)
  - Before: Two presses where one is promised.
  - Fix: Chip names the real next step.
  - Recheck: Refuted in the browser: one Esc from the star close-up reaches the system view (zoom 508), as the chip promises; the chip then reads 'Close-up · Enter'.
- **A paused Enter into a pulsar close-up once left the camera at map zoom** (low, partly true, default, LB-77; L21-1; LB-77 self close-up from the map, follow)
  - Before: Seen once: paused, a map click plus Enter on a pulsar switched the card to 'Back to map' while the zoom stayed at 8.6 for 1.5 s (flights can take up to 5 s). At 1× it flew in. Planet and star close-ups fly in fine while paused.
  - Fix: Enter flies in whether paused or running. Batch S removes this separate close-up mode anyway.
  - Recheck: Partly. Seen once: paused, a map click plus Enter on a pulsar left the zoom at 8.6 after 1.5 s; at 1x it flew in. A second run could not reach the pulsar by a player path, so it is not reproduced. Planet and star close-ups fly in fine while paused. Rogue and black hole not checked.

### B. Planet slots: one resolver for every reader

Size M; page only; 12 issues.

- **Before:** Readers index a system's planet list directly. A strip click can select the wrong planet. Story, Timeline, Codex and Saved fly to planets that are gone. Galaxy totals count lost planets. A saved world that went rogue still reads 'greenhouse world'.
- **After:** Every reader asks one resolver whether (host, slot) is present, forming, never formed, lost or rogue. Gone things read as gone and open at their last known place.
- **Rule:** One resolver from (host, index) to a present planet, and a test that forbids raw planets[index] in app/ and ui/. **Guard:** L02-1, L02-2 and L16-3 must land before the ?planets=forming flip.

- **Strip click selects the wrong planet when a never slot comes first** (high, confirmed, forming+metals; L02-1; ui/planetStrip, app/cardHandlers)
  - Before: Clicking a strip planet selects a neighbour; a never slot first in the list cannot be selected at all.
  - Fix: Carry the full-list planet index through StripSystem and select by that index.
- **Feed, calendar, Codex and Your Stars fly to stripped or never planets** (high, confirmed, both configs; L02-2; feed, calendar, Codex focus)
  - Before: A row about a planet lost since then dives to empty space while its card still describes the planet.
  - Fix: Check slotStatus in resolveSubject and make formingSlot a full status check; glide to the last known place when gone.
- **Saved temperate world turned rogue; Saved row still says "greenhouse world"** (high, confirmed, default; L13-1; Codex saved rows)
  - Before: After 600 game-s the bookmarked world was ejected; the row shows an old climate label, no ejection, and the click lands on a body with no history.
  - Fix: Saved rows read live state (rogue, lost, ended) and keep a short history of what happened to the body.
- **Idle tour target can be lost mid-flight; take-over select unchecked** (medium, confirmed, both configs; L02-3; idle tour, take-over)
  - Before: The tour can end on a just-lost planet, and moving the mouse selects it without a check.
  - Fix: Re-check slotStatus on arrival and in the take-over select.
  - Recheck: Confirmed by test: a galaxy lost mid-flight is still selected by the mouse take-over, with no check.
- **Saved planet and moon rows show lost planets as normal, or vanish** (medium, confirmed, both configs; L02-4+L08-3; Codex saved rows)
  - Before: A stripped saved planet reads temperate 280 K; a planet whose host died disappears, with no Unsave control.
  - Fix: Return a lost or ended row for planet and moon refs, greyed, with open at last place and unsave.
- **Default binaries hide planets; newborn cards read them as lost** (medium, confirmed, default; L02-8; binaries, slot status)
  - Before: A newborn binary card reads PLANETS n LEFT OF m with crossed-out slots; about 14% of planets are hidden.
  - Fix: Treat binary-hidden planets as never in every config, or give them their own label after checking decisions.md.
- **Lost planets counted in galaxy PLANETS and focus line, not HUD** (medium, confirmed, both configs; L02-6+CARD-5+L02-7; galaxy card, focus line)
  - Before: Galaxy PLANETS counts formed-but-lost planets, so one universe shows two planet totals; the focus line counts lost ones too.
  - Fix: Count present planets with one rule across galaxy card, HUD, system card and focus line, or label PLANETS FORMED.
- **Rogue status goes stale after absorption; cause cache evicts** (low, partly true, both configs; L02-9; rogue causes)
  - Before: Absorbed rogues keep their cause, and old entries fall back to a cross once the 1024-entry LRU evicts them.
  - Fix: Clear the entry on rogueAbsorbed and key the cause on the saved system record, not the LRU.
  - Recheck: Partly (test): after a rogue is absorbed the strip still says 'stripped (now a rogue)'; cache eviction needs 1,024 unread entries, so it is rare.
- **Planet slot bits have no headroom past eight planets** (low, confirmed, default; L02-10; generate headroom)
  - Before: Slots 0 to 7 fill FORMING_BITS and NEVER_SHIFT exactly; index 8 and above is silently ignored.
  - Fix: Add a test that max planets per system is at most FORMING_BITS.
- **Engulfed planet stays selected on card and close-up** (low, confirmed, both configs; L02-5; card, close-up)
  - Before: After its planet is engulfed (cut), the card and close-up keep showing it, though the strip drops it.
  - Fix: On card update, fall back to the star and say the planet was engulfed.
- **"N worlds never formed" omits slots lost while forming** (low, confirmed, forming+metals; L02-11; describeMetals)
  - Before: The never-formed count includes only slots lost to birth metals, leaving out lost-while-forming never slots.
  - Fix: Count every never slot, or word the line as "from metals".
- **After the host star collides, the close-up empties but the planet stays selected** (low, unverified, default; R-n3-1; selection after a host collision)
  - Before: Seen once at 4x: the host star collided and scattered its planets; the close-up went empty and the planet panel closed, but the selection still said planet 2, following.
  - Fix: When a selected planet or its host is lost, fall back to the nearest surviving body and say what happened.

### C. One clock for every displayed time

Size S; page only; 6 issues.

- **Before:** Story and log times include the wait before the bang, so one moment reads 56 million years on the HUD and 110 million years in the Story. Late-era ticks are stamped when their hold ends. Orbits and the card YEAR run on different clocks.
- **After:** The HUD, Story, Timeline, cards and toasts all show the same age for the same moment.
- **Rule:** One age-since-bang helper and one unit formatter.

- **Story and log times count from the Big Bang; Timeline counts from the bang** (high, confirmed, both configs; L08-1; ui/eventFeed, storyList)
  - Before: Any wait before the Singularity pushes every Story date later than the Timeline for the same event.
  - Fix: Label Story and log rows with ageAt(entry.time, clock), or store the bang's sim time and subtract it when recording.
- **Late-era ticks stamped at hold end; PEAK label later than marker** (medium, confirmed, default; L08-5+L11-2; ui/lateEras, app/lateStory)
  - Before: WANING and DIM are stamped 300 and 600 game-s after onset, so their ticks sit about 0.8 and 1.7 Gyr late.
  - Fix: Stamp each tick at its onset (peakAt, hold start), keep announce time for the toast; confirm PEAK marker and hold.
- **Orbit animation and card YEAR run on different clocks** (medium, confirmed, default, LB-5; L04-2; kepler, describePlanet)
  - Before: At 1x a planet the card calls 1 Earth year finishes an orbit in about 3 minutes, while the HUD says 3 million years a second.
  - Fix: Derive the orbit from keplerYears with the star's mass, or label the animation as visual speed.
- **1x focus line rounds 2.78 Myr up to "3 MILLION YEARS"** (low, confirmed, default; L04-6; ui/timeScale, focusLine)
  - Before: At speed 1 the focus line says 3 million years a second; the clock is 2.78 million.
  - Fix: Use two significant figures below 100 Myr, so 1x reads "2.8 MILLION YEARS".
- **Duplicated time and lifetime constants; two mass clamps** (low, confirmed, default; L04-8; timeScale, habitability, spin)
  - Before: The year constant and lifetime formula exist in three places; spin clamps mass to 3 Msun while light clamps at 60.
  - Fix: One YEARS_PER_GAME_SECOND and one lifetimeOf, STELLAR.giantFrom, one clamp; page-side, no re-pin.
- **First metal-rich star picked by array order at 1 s checks** (low, confirmed, both configs, LB-63; L08-12; ui/metalFirsts)
  - Before: The "first metal-rich star" can be the wrong star, and its time can be up to a speed-many game-s late.
  - Fix: Record birth time and star from the metals trace event, not a frame scan.

### D. Story and Codex tell each thing once

Size M; page only; 12 issues.

- **Before:** A bookmarked star that dies leaves a dead row. Saved and late-era toasts are logged a second time as Story rows. First merger and first quasar each toast twice. Firsts shown only as toasts never reach the Story. A saved world thrown out of its system gets no word at all.
- **After:** Bookmarks follow a star into its remnant. Each first fires once and lands in the Story. A saved body's change of fate (rogue, lost, engulfed, remnant) is a saved event with a toast and a row.
- **Rule:** One trigger per first; toasts are never logged twice; bookmarks follow the names remap.

- **Bookmarked star that becomes a remnant leaves a dead bookmark** (high, confirmed, default; L08-2; app/savedBodies, savedRows, feedFocus)
  - Before: A saved star that turns into a white dwarf, neutron star or hole reads "out of view", and clicking it does nothing.
  - Fix: On death, move the bookmark to the remnant id as names repoint; show "ended" with a glide to its last place.
- **Saved and late-era toasts are logged again as Story rows, with the wrong time** (high, confirmed, both configs; L08-4+L08-6+L08-19; feedWiring, toastPolicy, feedRules)
  - Before: A bookmarked black hole fills the Story with 46 rows in 1200 game-s; era cards show twice, and toast rows carry the push time.
  - Fix: Add savedEvent and era keys to LOGGED_BY_FEED, stamp rows with where.time, and keep routine saved rows out of the Story.
- **First merger and first quasar each toast twice, from different triggers** (medium, confirmed, both configs; L08-7+L08-13; app/galaxies, galaxyToasts)
  - Before: The first merger shows "A and B merge", then "First galaxy merger" five seconds later; the first quasar Story row and toast can name different galaxies.
  - Fix: Use one trigger and one wording for each first, shared by the toast and the Story row.
- **Firsts announced as toasts never reach the Story or Timeline** (medium, confirmed, both configs; L08-8; toastPolicy, feedLog, storyRules)
  - Before: "First nova" and "First star torn apart" toast, but neither appears in the Story or on the Timeline.
  - Fix: Pin firstNova, firstTidal, firstPlanetarySystem and firstLavaWorld, or word the Story as a chosen set of firsts.
- **Repeat merging keys on text only, so unrelated events merge** (medium, confirmed, both configs; L08-18; feedDraft repeatKeyOf, feedLog)
  - Before: Unrelated tidal events with the same text merge into one "x20" row whose subject is only the last event.
  - Fix: Add the subject id to the repeat key, or merge only within the same subject.
  - Recheck: Confirmed by test: two unrelated events with the same text merge into one ×2 row that keeps the first subject.
- **A saved world going rogue gets no toast and no Story row** (medium, confirmed, default; L13-2; saved events)
  - Before: The one world the player cared about is ejected silently; found only by opening Saved.
  - Fix: A saved body changing fate (rogue, lost, engulfed) is a saved event: toast plus Story row with click-through.
  - Recheck: Confirmed by test: a saved planet going rogue makes no toast and no Story row; a saved host star gets a toast but no Story row. Not yet seen live.
- **Log and Story badges count different rows** (low, confirmed, both configs; L08-15; feedLog badge, codex, storyRules)
  - Before: A saved routine jet lights the Story tab badge, while the log badge counts notable entries; two badges, two rules.
  - Fix: Choose one rule (pinned, adopted and rare rows) for both badges.
- **A saved first shows the Saved icon, not the First icon** (low, confirmed, both configs; L08-16; storyRules storyKindOf)
  - Before: The first starBorn row is pinned and saved, so the Story shows the bookmark icon and not the first flag.
  - Fix: Show the first icon, with the saved marker separate, or order the checks the other way.
- **Story nearly empty in default play, about 3 rows in 1200 game-s** (low, refuted, default; L08-17; storyRules, storyList)
  - Before: With no bookmarks or galaxies the Story shows 2 to 3 rows, and its empty state says nothing to tell yet.
  - Fix: Owner decision: whether notable events count as rare, or the empty state points to the Timeline.
  - Recheck: Refuted: seeds 1 and 7 show 8 and 10 Story rows by 1,200 game-s.
- **Two firsts toast in the same frame at first light** (low, confirmed, default; L11b-3; toast pacer)
  - Before: "First light" and "First binary star" fire together at 44 s.
  - Fix: Hold the second first a few seconds.
- **"Click a star's name to make it yours" repeats on every arrival** (low, refuted, default; L13-7; rename hint)
  - Before: The same rename hint shows again and again.
  - Fix: Show it once per universe.
  - Recheck: Refuted: the rename hint is gated once per browser profile (localStorage).
- **"The central black holes merge" appears twice in the Story** (low, confirmed, default; R-1; Story rows)
  - Before: Seeds 1 and 7 both show the same merger row twice.
  - Fix: One row per merger event.

### E. Planet looks and variety

Size L; render only, one pixel re-pin; generator items join G; 28 issues.

- **Before:** Desert, barren and frozen are 72–80% of all planets. Cold rocks, super-earths and oceans are painted as ice sheets, so frozen and super-earth look the same. Heat never shows above 350 K. Every moon close-up is a barren rock. The light is the same for an M dwarf and a 40-solar-mass star, the host star is never drawn, and a moon's parent is drawn smaller than the moon.
- **After:** Planets of one class differ by temperature, mass, metals and age. Ice appears only where water ice is plausible, hot worlds glow, moons look like their kind, starlight takes its star's colour, parent and moon are drawn to scale, and each class has its own strip colour.
- **Rule:** Render-only changes land together with one pixel re-pin. Classification and generator changes (the lava threshold, icy ocean worlds, hot giants, tidal locking) join the G re-pin.

- **Hot icy planets labelled FROZEN and painted as ice sheets** (medium, confirmed, default; L05-1; classify, climate)
  - Before: Icy planets are labelled FROZEN and ice-white at 400-700 K, because the icy test runs before any temperature test.
  - Fix: Classify icy planets by temperature like rock, and test temperature before ice terrain in landBiome.
- **Wet icy worlds skip the barren rule; tiny ice worlds read habitable** (medium, confirmed, both configs; L04-3; classify)
  - Before: A 0.15-Earth-mass wet ice world around a hot star reads OCEAN and habitable; the same rock reads barren.
  - Fix: Apply the barren threshold, and a minimum liquid-water mass, to icy worlds too.
- **Frost ring drawn from luminosity, composition from a fixed cutoff** (medium, confirmed, default; L04-4; composition, frost ring)
  - Before: Ice sits inside the drawn frost ring around hot stars, and rock sits outside it around dim stars.
  - Fix: Classify composition against the star's frostAU, or draw the ring at 2.7 AU and label it as the cutoff.
- **Lava worlds never form around stars below about 1.1 Lsun** (medium, confirmed, both configs; L15-4; classify, generate)
  - Before: The innermost slot sits at 0.081 AU at minimum, too cool for lava unless the star is brighter than about 1.1 Lsun.
  - Fix: Allow a closer innermost slot (generator change, re-pin), or a hot-inner-rock rule above about 900 K.
- **Icy wet oceans appear only around bright stars** (medium, confirmed, both configs; L15-5; classify, generate)
  - Before: Hycean-like icy oceans need luminosity near 4 or more; Sun-like hosts never show one.
  - Fix: Let icy bodies sit closer (generator change, re-pin), or add a wet icy rule at x of 0.6 or more.
- **Heat above about 350 K never reaches the globe** (medium, confirmed, default; L05-3; climate)
  - Before: A desert at 811 K looks the same as one at 363 K, because dryness saturates at 355 K.
  - Fix: Let mean temperature above about 350 K darken or redden the desert and rock shade, kept dim.
- **Habitable windows end early for inner-zone worlds and massive hosts** (medium, confirmed, default, LB-7; L04-5; habitability windows)
  - Before: Inner-zone worlds around a Sun-like star are habitable about 1.4 real minutes; 2.5 Msun hosts give about 3.
  - Fix: Decide the minimum window a life step needs, then widen the zone, slow early brightening, or use habitability history.
- **Gas-giant radius law does not meet ice-giant law at 30 Earth masses** (medium, confirmed, default; L04-7; radiusFor, describePlanet)
  - Before: A 30-Earth-mass gas giant shows 9.8 Earth radii and an ice giant 5.2; a 95-Earth-mass Saturn-like world shows 10.4.
  - Fix: Fit gas giants to a curve meeting the ice-giant law at 30 Earth masses; display-side, no re-pin.
- **Cold dry rocks, super-earths and oceans painted as ice sheets** (medium, confirmed, default; L05-2+L15-3+L15-8+VL15-1; surface/climate, classify)
  - Before: Dry rock, super-earths and cold oceans at 200-252 K are painted ice-white, so they look frozen.
  - Fix: Lower ICE_K so white means ice caps only; route cold outer rock to frozen; one rule for class and look; re-pin.
- **Moon close-ups always show a barren moon; card says icy or volcanic** (medium, confirmed, default, follows LB-77 (done); L05-4; render closeSceneBuild, moons)
  - Before: The card says ICY or VOLCANIC MOON, but every moon close-up draws a grey barren rock.
  - Fix: Pass the moon's kind into its close-up rig, or call moonSurface so the look matches the card.
- **Barren and super-earth strip discs are identical** (medium, confirmed, both configs; L15-2; ui/planetStrip)
  - Before: Barren rock and super-earth share one lit and shade colour, so only the text label tells them apart.
  - Fix: Give super-earth its own denser tone or a ring-like outline.
- **No tidal locking; day length ignores orbit and host mass** (medium, confirmed, default; L05-9+L12-civ-21; rotation, lock)
  - Before: A planet at 0.1 AU spins as slowly as one at 30 AU, and no M-dwarf world can lock its face.
  - Fix: Derive a tidal lock flag and day length from distance, mass and host mass; keep the seeded day for distant worlds.
  - Recheck: Confirmed by test: day length is the same at 0.1 AU and 30 AU (113.0 days, seed 11); nothing in the code knows about tidal locking.
- **Host type does not change close-up light; M dwarf equals 40 Msun** (medium, confirmed, default; L06-1; render closeScene, closeGlobe)
  - Before: A planet by a red dwarf is lit exactly like one by a 40-Msun star or a white dwarf host.
  - Fix: Scale the lit side by host luminosity and tint by colour temperature; keep night side; re-pin cosmos-render and zoom-lod.
- **Moon sizes are floored and capped; tiny moons look huge** (medium, confirmed, default; L06-6; moon sizes)
  - Before: All moons on a giant draw at 0.137 of the planet, though real ratios run 0.01 to 0.04.
  - Fix: Keep the visibility floor but mark it not to scale, or log-compress the cap so the order matches.
- **Moon close-up draws the parent smaller than its moon** (medium, confirmed, default; L06-7; closeFrame parentSkyInto)
  - Before: The parent is drawn at 0.6 of the moon's radius, so a 10-Earth-mass planet looks half its moon's size.
  - Fix: Give the parent its real size ratio to the moon, clamped near 1.5 times the moon.
- **A temperate world jumps to 686 K within a minute at 64x** (medium, confirmed, default; L13-5+L04-11; classify greenhouse step)
  - Before: As the star brightens the world crosses the flat 400 K greenhouse step and goes 285 K -> 686 K in one tick, with no reason on the card.
  - Fix: Ramp the greenhouse boost; the card says why ("its star has brightened").
  - Recheck: Confirmed by test: a wet 1-Earth world at 0.97 AU goes from temperate 284.5 K to greenhouse 685.3 K when its star brightens by 4% (one step at classify.ts:61). How fast this happens at 64x was not timed.
- **No hot or puffy giants; gas giants always beyond 2.7 AU** (low, confirmed, both configs; L15-6; generate, giants)
  - Before: Giants form only beyond 2.7 AU, so every giant looks like a cold gas giant with no inflated radius.
  - Fix: Allow giants inside 2.7 AU, or add a temperature-inflated radius and a hot-giant palette.
- **Ocean drains in one step when a star ages past the zone edge** (low, confirmed, default; L05-10; classify, surface sea)
  - Before: The sea-level quantile changes with the class, so the same continents lose their oceans in a single tick.
  - Fix: Blend sea level between recipes over a few percent of luminosity, or show a zone-change toast.
- **Volcanic moon roll is per parent, so inner moons match** (low, confirmed, default; L05-5; moons)
  - Before: All inner moons of a gas giant are volcanic, or none is, in 288 of 288 cases.
  - Fix: Salt the roll with each moon's index so each moon rolls separately, about 40% each.
- **Ring chance, tilt and colour follow a hash, not physics** (low, confirmed, default, LB-10; L05-6; rings)
  - Before: A 30-Earth-mass giant has rings as often as a 3000-Earth-mass one, and every ring has one colour.
  - Fix: Tie ring chance to mass and the Roche limit, add a ring-from-moon hook; keep the hash default until the owner decides.
- **Surface cache key omits ring inputs** (low, confirmed, default; L05-7; surface cache)
  - Before: A cache hit on seed, class and wet can return another planet's rings; latent, seen only in hand-built specs.
  - Fix: Add the ring inputs or name hash to the cache key, or compute rings outside the cache.
  - Recheck: Confirmed by test (latent): two giants with different ring specs share one cached surface.
- **Giant band palettes never vary; hot giants show no heat** (low, confirmed, default; L05-8; giants)
  - Before: Every gas giant uses the same six colours, and a giant at 1000 times the light looks as cold as any other.
  - Fix: Pick a palette family per planet, plus a dim thermal band tint for hot giants.
- **Greenhouse worlds are drawn as banded giants** (low, confirmed, both configs; L15-7; surface generate, giants)
  - Before: A rocky Venus-like world shows a banded deck with no continents, so it reads as a giant.
  - Fix: Add a faint rocky limb or surface-glow mode, or mark it rocky in the strip.
- **Host star never drawn; companions fixed at 300 px and 2 px** (low, confirmed, default; L06-2+L06-3+VL06-1; closeSceneDraw sunsFor)
  - Before: Single hosts draw no star; pairs draw only the dimmer companion at a fixed 300 px; moon views draw no star at all.
  - Fix: Pick one sun rule for all regimes and moon views, draw the brighter star at the light direction, and scale or label the companion.
- **Mid companion light saturates at a cap; close companion gives none** (low, confirmed, default; L06-4; pairDisplay, closeGlobe)
  - Before: Every mid-separation companion lights the planet equally at the cap, and a close companion lights it not at all.
  - Fix: Use a smooth falloff in place of the hard cap, and give close companions a share of the light.
- **Planet surface never shows its ring's shadow** (low, confirmed, default; L06-5; closeGlobeShade, ring)
  - Before: A ringed planet lit from a low angle has no shadow band on its globe under the ring.
  - Fix: Add a ring-shadow term to shadeSprite using the ring annulus; cheap, since the table exists.
- **Close-ups never show their galaxy; rogue light ignores the galaxy** (low, confirmed, default; L06-9; scene glow, rogue ambient)
  - Before: Galaxy glow is never drawn at close zoom, and rogues get a fixed 0.18 ambient whatever galaxy is near.
  - Fix: Scale rogue ambient by the nearest galaxy's mass and distance, and draw a dim glow behind close-ups when near.
- **A 491 K desert shows white-blue specks like ice** (low, partly true, default; G-2; surface heat)
  - Before: planet-desert-2 close-up at 218 C has pale specks.
  - Fix: Covered by L05-3 heat tint and the ICE_K fix.
  - Recheck: Partly. The pale specks on hot deserts are the cloud layer, not ice: with clouds off a 491 K desert has 0 ice pixels; with clouds on, 12–45 white plus 44–115 mist pixels, using the same white ramp as ice (bun test).

### F. Wording, units and controls

Size S–M; page only, help hashes re-pinned once; 32 issues.

- **Before:** Time units are written four ways. 'Saved' and 'Your stars', 'Story' and 'event log', 'Nebulae' and 'Clouds' name the same things, and 'green band' means two things. Key 0 also clears the selection, Enter on a galaxy is undocumented, the close-up chip promises one Esc but needs two, and B saves the planet where Help says it saves the star.
- **After:** One glossary and one formatter, and Help says what each key really does.
- **Rule:** A glossary table in docs plus the formatter from C.

- **Time units cased four ways; loss-span text drops the number** (medium, confirmed, default; L17-2+L08-14+L17-3; timeScale, feedDraft lostSpanText, hud)
  - Before: One screen shows MYR, Myr, myr and MILLION YEARS; "2 worlds lost in the last Myr" for a zero span, and a bare Gyr at 1 Gyr.
  - Fix: One unit style through timeScale; format loss spans with the same helper, reading "just now" for zero.
- **Caps and sentence case mixed inside one card line** (medium, confirmed, default; L17-4; describePlanet, describeGalaxy, cardPhase)
  - Before: "WHITE DWARF · frozen worlds" and "PLANETS lost in the collapse" mix caps labels with lowercase values on one line.
  - Fix: Caps for labels and HUD readouts only; lowercase or sentence case for values; one rule for the X · Y tail.
- **Jargon a newcomer will not know: [Fe/H], Z☉, Type Ia, AU** (medium, confirmed, default; L17-6; describeMetals, messages, legendData)
  - Before: Players meet [Fe/H], standard candle, established galaxies and event horizon with no gloss.
  - Fix: Plain words first, technical term in a tooltip, such as "metals: 1.0 times the Sun's".
- **"Saved" and "Your stars" name the same panel; card says Bookmark** (medium, confirmed, default; L17-7; actions yourStars, codex, infoCardDom)
  - Before: Codex says Saved, the toast says "your stars", the card says Bookmark and the release button says Let go.
  - Fix: Use Saved everywhere, and Save and Unsave for the card toggle.
- **"Story", "event log" and "log" name one panel and another** (medium, confirmed, default; L17-8; milestones, hudPhase, actionTable, helpData)
  - Before: The milestone says "L opens the event log", but L opens the Codex Story tab; the dev feed is also called event log.
  - Fix: Say Story for the Codex tab everywhere, keep Dev log for the dev panel, and make the milestone and dev feed agree.
- **Dive in, Close-up and Zoom back out name the same moves** (medium, confirmed, default, LB-77; L17-9; actions, titleCard, hudPhase)
  - Before: Enter has four names, and FIRST CLOSE-UP promises a planet surface even when the player looks at a star.
  - Fix: One verb each for Enter and Backspace; make the milestone subtitle depend on the body.
- **Setting is "Nebulae" in Settings, but "Clouds" on the card and under C** (medium, confirmed, default; L17-10; infoCard, settingsPanel, helpData)
  - Before: The same haze is Nebulae in Settings but Clouds on the card, in the C action and in help.
  - Fix: Rename the card button, C action label and help line to Nebulae; keep the C key.
- **"Green band" means water in one toast and metals in the legend** (medium, confirmed, default; L17-11; messages, helpData, legendData, planetOverlay)
  - Before: The toast's green band means water, the legend's Habitable band means metals, and the legend swatch differs from the drawn ring.
  - Fix: One word for the P marker ("green ring"); rename the metals band; set the legend swatch to C.grass.
- **"Gas & dust", "Gas clouds" and "GAS CLOUD" name one body** (medium, confirmed, default; L17-12; describeKind, legendData, helpData, hud)
  - Before: The card title says GAS CLOUD, the legend says Gas & dust, and help and HUD say gas clouds.
  - Fix: "Gas cloud" everywhere, with the legend note "the raw material of stars".
- **Decorative layers are as bright as real orbits; no shared dim rule** (medium, confirmed, both configs; L17-19; planetSystem, planetOverlay, ghzRing, galaxyBordersCore)
  - Before: Belts, the P ring, the galaxy band and galaxy reach run at 0.5-1.1 alpha, near the brightness of real orbits.
  - Fix: One named dim level for decorative layers, and lower reach on select; check a screenshot first.
  - Recheck: Confirmed from code: asteroid belts are drawn brighter (0.7) than real orbit lines (0.4), and the zone ring reuses the habitable-dot colour.
- **Metals and mass named several ways; strip shows 0.0 for pristine** (medium, confirmed, default; CARD-8+L17-5; describeMetals, infoCardMetals, describeGalaxy)
  - Before: Pristine strip cells read "0.0" or "0.00040", and the label is "METALS × SUN" while the star card says Z☉ and galaxy mass says SUNS.
  - Fix: Show "<0.001" in strip cells; Z☉ for metals and M☉ for mass everywhere.
- **B on a planet card bookmarks the planet, while help says it saves the star** (medium, confirmed, default; L13-4; bookmark key B)
  - Before: The help text promises a star bookmark; a planet is saved instead.
  - Fix: Help says "save the selected body", or B saves the star and says so.
  - Recheck: Confirmed from code: B saves the planet on a planet card, while Help says 'the selected star'.
- **Speed uses both "x" and "×" across HUD, Settings and help** (low, confirmed, default; L17-1; hud, controls, settingsText, help)
  - Before: Settings shows 1×, while the HUD and help show 1x, and the Space readout uses × for a ratio.
  - Fix: Use x for speed everywhere and keep × for ratios and counts, through one helper.
- **Kind and stage names disagree for white dwarfs and pulsars** (low, confirmed, default; L17-13; describeKind, describeStar, legendData)
  - Before: A white dwarf card says WHITE DWARF, then "STAGE white dwarf"; the title always says PULSAR.
  - Fix: Show the kind once; the stage line says what changed; one name per body.
  - Recheck: Confirmed: a white dwarf card reads 'WHITE DWARF' then 'STAGE white dwarf'; pulsars the same.
- **"System" and "star" name one object; blocked-dive tip names a star** (low, partly true, default; L17-14; actions, controls, messages)
  - Before: Blocked-dive tip says "Select a star first", but the next step needs a planet.
  - Fix: Use "Select a star with planets, then press Enter"; "System" for the star and its planets everywhere.
  - Recheck: Partly: the real tip is 'Select a star with planets first'; star versus system naming still differs (Back to system, A planetary system).
- **Hotkey hints use three separators and two bracket styles** (low, partly true, default; L17-15; controls, codex, settingsPanel, help)
  - Before: "Pause — Space", "Hide (U)", "Quiet · no pop-ups" and "Close help (Esc)" are four patterns.
  - Fix: "Label · Key" for tips and "Label (Key)" for buttons; one close label everywhere.
  - Recheck: Partly: real strings are 'Hide (U)', 'Quiet · no pop-ups' and 'Close help (Esc)': two bracket styles and a dot separator.
- **Four icon-only close buttons have no tooltip; pill aria differs** (low, confirmed, default; L17-16; infoCardDom, help, eventFeed, settingsPanel)
  - Before: Hovering the close X on the info card, help, settings or event log gives no hint.
  - Fix: Attach the tip layer to all four; name the key in the pill aria-label.
- **Disabled Story rows, name and slider give no reason** (low, confirmed, default; L17-17; storyList, eventFeed, infoCard, controls)
  - Before: Greyed Story rows, an absorbed star's name and the ended slider show no reason at all.
  - Fix: Give each a reason through the tip layer, such as "Nothing to fly to" or "This star is gone".
- **Symbols ☉, ○ and ┄ fall outside the pixel font** (low, confirmed, default; L17-20; describeStar, describeMetals, planetStrip, feedText)
  - Before: The solar sign and the rogue and forming marks render in a system font beside pixel text.
  - Fix: Write "solar" or "Sun" in text; draw ○ and ┄ as pixel glyphs the strip already uses.
- **HUD lines may cut off with an ellipsis; focus line drops names** (low, partly true, default; L17-21; hud, focusLine)
  - Before: "1 s = 2.8 MILLION YEARS" and "AGE 13.8 BILLION YEARS" may truncate at 264 px; "barred spiral" shows as "spiral".
  - Fix: Shorten the units to Gyr or Myr, and show the full morphology in the focus line; measure first.
  - Recheck: Partly: the HUD lines fit (236 px exactly); names are shortened ('barred spiral' shows as 'spiral').
- **Dash, period and button-style drift across text** (low, partly true, default; L17-23; messages, legendData, eventFeed, welcome, settingsPanel)
  - Before: Em dashes in Story rows, trailing periods on empty states, and "skip tips" against "Show tips again".
  - Fix: Use " · " separators, no trailing periods in empty states, one ellipsis form, sentence-case buttons.
  - Recheck: Partly: 'skip tips' against 'Show tips again', and em dashes in toasts; none found in Story rows.
- **Number formats differ within the planet card** (low, confirmed, default; L17-24; describePlanet, describeFormat, timeScale)
  - Before: Radius shows two decimals and mass one; the YEAR line switches between 88 days and 2.4 Earth years.
  - Fix: Two significant figures for radius, mass and distance; the year line keeps one unit.
  - Recheck: Confirmed by test: radius has 2 decimals and mass 1 in the same card; YEAR switches between days and Earth years.
- **Idle tour caption says move the mouse; any key also takes over** (low, confirmed, default; L17-25; idleTour, settingsText, helpData)
  - Before: The tour caption says move the mouse, but key presses also end it, as Settings and help say.
  - Fix: "press any key or move the mouse to take over", or "any input takes over", in all three places.
  - Recheck: Confirmed from code: any key ends the tour, while the caption says 'move the mouse'.
- **Stats line shows "STEP" with no explanation** (low, confirmed, default; L17-26; hud stats line)
  - Before: With Stats on, the HUD shows "FPS 60 · STEP 0.42ms" and nothing explains STEP.
  - Fix: Label it "frame time 0.42 ms", or hide frame timing behind ?debug.
- **Era and panel names differ between title card, Story and Timeline** (low, partly true, default; L17-27; calendar, eras, lateStory, titleCard)
  - Before: The peak era reads "peak star birth", "star birth peaks" and "reaches its peak"; the panel is Cosmic calendar or Timeline.
  - Fix: One name per era and one for the panel (Timeline), from one table.
  - Recheck: Partly: 'Star birth peaks' (Timeline), 'Star birth reaches its peak' (toast), panel 'Timeline' but aria-label 'Cosmic calendar'.
- **Help key "Space ×N" does not match the HUD readout "Space ×1.3"** (low, confirmed, default; L17-28; helpData, hud)
  - Before: Help says "Space ×N", while the HUD shows "Space ×1.3" with a note.
  - Fix: Help key reads "Space ×1.3", the text the player sees.
- **Two minus glyphs on the same card set** (low, confirmed, both configs; CARD-10; describePlanet temp, describeMetals)
  - Before: The temperature row uses an ASCII hyphen, and the metals row uses the true minus sign.
  - Fix: Use one minus glyph everywhere, by routing the temperature row through MINUS.
- **Singular and rounding slips in spin and mass lines** (low, confirmed, both configs; CARD-11+L17-22; selfCardLines, describeStar)
  - Before: "SPIN 1 times a second", "once every 1 seconds", and "MASS from a 8.2 M☉ star" read like broken sentences.
  - Fix: Pluralise on the rounded value ("1 time a second", "once every second"); write "MASS 8.2 M☉ (progenitor)".
- **Card's star words count different kinds** (low, partly true, default; L16-6; describeGalaxy, measure, galaxyBordersCore)
  - Before: STARS WEIGH includes black holes, and STARS IN THE OUTER HALO counts dead stars and holes.
  - Fix: Count Kind.Star only in the outer-halo line, or word it "stars and remnants".
  - Recheck: Partly: 'STARS WEIGH ABOUT' adds black holes and remnants to the star mass; the outer-halo line was not settled.
- **Galaxy glosses claim arms and mergers the sim does not measure** (low, partly true, default, LB-36; L10-13+L16-10; describeGalaxy MORPH_GLOSS, morphology)
  - Before: A SPIRAL card says spinning, with arms, though arms are not drawn; ELLIPTICAL says grew by mergers without one.
  - Fix: Word glosses by what is measured, or map SPIRAL to disc wording until LB-36 lands.
  - Recheck: Partly: spiral arms are measured but never drawn; 'grew by mergers' and 'young or disturbed' are not measured at all.
- **Key 0 also clears the selection and follow; Help says only "reset view"** (low, confirmed, default; L07-1; key 0 reset)
  - Before: Pressing 0 drops the selected star or galaxy.
  - Fix: Help says it, or reset keeps the selection.
- **Enter on a galaxy starts a follow flight; Help's Enter row never mentions galaxies** (low, confirmed, default; L07-2; Enter on galaxy)
  - Before: Undocumented.
  - Fix: Add the galaxy case to the Enter help row.
  - Recheck: Confirmed from code: Enter flies to a selected galaxy; Help's Enter row does not say so.

### G. One sim batch: honest star data

Size L; sim: one re-pin, one RULES_VERSION bump; 8 issues.

- **Before:** A white dwarf's card says it came from a star of its own remnant mass. A binary's time left uses both stars' mass. A half-solar-mass star at 2% fuel reads as a red giant. Mass labels run about 2.7× low against the physics they drive.
- **After:** Remnants remember the star they came from, binaries count their primary, giant status is cleared when it should be, and one mass scale is used everywhere.
- **Rule:** Progenitor column, giant-flag fix, bornZ always traced, the classification and generator changes from E, then the ?planets=forming and ?metals=planets flip. **Guard:** Waits for your mass-scale decision (LB-22).

- **Remnant card reports the remnant mass as its progenitor** (high, confirmed, default, LB-22; CARD-1+VL03-1; ui/describeStar, tooltip, cardPhase)
  - Before: Every neutron star card says "from a 0.35 Msun star", while the feed says 2 to 5 Msun for the same kind; hover tooltip repeats it.
  - Fix: Store progenitor mass on the remnant (optional column, RULES_VERSION bump); keep MASS as remnant mass.
- **Living binary's time left uses combined mass, not primary's** (high, confirmed, default, LB-78; CARD-2+VL03-2; describeStar lifeLabel, cardPhase)
  - Before: A binary with a half-lived primary shows 1.7 billion years left, where the primary has about 3.9; its MASS row is unlabelled A+B.
  - Fix: lifeLabel takes the primary's mass; the row says which star it is about; label the MASS row A+B.
- **Stale giant flag: a 2%-fuel 0.5 Msun star reads as a red giant** (high, confirmed, default, LB-24; CARD-3; stellarEvolution giant flag, describeStar clamp)
  - Before: A 0.5 Msun star at 1.1 Gyr reads red giant with a 5.5 Gyr countdown, because a clamp hides its low fuel.
  - Fix: Find the path that leaves Giant set at low fuel (likely pairSupernova handOverFuel); drop the clamp at describeStar.ts:86.
- **Metals and remnant thresholds use 8 Msun scale; lifetimes use 1 Msun** (medium, confirmed, both configs, LB-22; L04-1; stellarEvolution, metals, ui/describeStar)
  - Before: A 3.3 Msun card star becomes a neutron star, yet metal yields and the CC channel treat it as 8 and 9 Msun.
  - Fix: Pick one mass scale, an owner call, and re-pin; the lifetime gap is already decided in decisions.md.
- **Rogue planet card reads "MASS <0.01" with no unit** (medium, confirmed, both configs; CARD-4; describeStar rogueCardLines)
  - Before: Every rogue reads MASS <0.01 because its raw mass is zero; in-system planets read MASS x EARTH.
  - Fix: Use the rogue's PlanetSpec through massLabel, or drop the line when no spec exists.
- **White dwarf and neutron star masses disagree with the physics they feed** (low, confirmed, default, LB-22; L04-9; stellarEvolution, spin)
  - Before: White dwarf cards read 0.16-0.35 Msun (real 0.5-1.4); spin breakup uses 1.4 Msun for neutron stars, not the displayed 0.35.
  - Fix: Derive remnant mass and breakup from the same physical law the labels use.
- **Giant swell slows spin 2500x, but the giant is not drawn larger** (low, confirmed, default; L04-10; spin, stars render)
  - Before: A red-giant card says swollen with decades-long turns, yet the dot is the same size as the main-sequence star.
  - Fix: Size the drawn giant from the same swell, clamped for the view; render-only.
- **Metals row missing for white dwarfs, neutron stars and holes** (low, confirmed, both configs; CARD-9; cardPhase lines.metals)
  - Before: Remnant cards skip the METALS row, though the sim keeps the birth metal and star cards show it.
  - Fix: Show METALS x Z☉ (birth) on remnant cards, or record in decisions that remnants omit it.

### H. Deletes and code health

Size S; one commit; 15 issues.

- **Before:** The forecast horizon is never read, photo mode and time-lapse have no button, kilonova keys have no producer, about 40 exports are unused, and a few caches grow without bound.
- **After:** Each unwired feature is either filed as a task or deleted, and the caches are bounded.
- **Rule:** One commit, no behaviour change.

- **HORIZON_S is never read; the forecast has no UI to gate** (low, confirmed, default, LB-31; L10-4+L16-9; galaxies forecastTypes)
  - Before: The constant says nothing shows past 0, but forecastEncounters uses 600 and no UI calls it.
  - Fix: When the forecast is wired, gate encounters on HORIZON_S in code with a zero-horizon test, or remove it.
- **Photo mode and time-lapse have no key, button or caller** (low, confirmed, default, LB-30; L10-5; ui/photoMode, galaxies/timelapse)
  - Before: The code runs only in tests, with no key, action, button or help row.
  - Fix: Wire the photo key and galaxy-card button per LB-30, with help rows; until then keep it out of the bundle.
- **NIGHT_CITY_GLOW is a dead off-switch** (low, confirmed, default, LB-9; L10-6; render/globe NIGHT_CITY_GLOW)
  - Before: A constant of 0 with no reader; the city-light layer lives only in the bench module.
  - Fix: Delete it, or wire city lights when LB-9 settlements exist.
- **Two message entries have no emitter: starDies, coreQuiets** (low, confirmed, default; L10-7; ui/messages)
  - Before: Both copy entries exist, but nothing in src, tests or scripts emits them.
  - Fix: Delete both entries, or emit them where the copy belongs.
- **About 40 exported names have no reference in src** (low, refuted, default; L10-9; many modules)
  - Before: Eight exports have no reference even in tests or scripts; the rest are test-only or dead.
  - Fix: Delete the unreferenced exports and the dead legacy bang feature; move test-only helpers under tests.
  - Recheck: Refuted count: only 10 exports are unused anywhere; 495 more are exported but used only inside their own file.
- **Black-hole close-up keeps an unused shared instance** (low, confirmed, default; L10-10; render/closeHole)
  - Before: Four wrapper functions and a module-level shared instance are never imported; the live path uses the class directly.
  - Fix: Delete the wrappers and shared instance, keep the class.
- **Two sim events and three FrameStats fields are never read on the page** (low, confirmed, both configs; L10-11; features/inflow, worker/feed, protocol)
  - Before: Legacy runs emit about 1194 inflow events that the drain drops; FrameStats busyMs, steps and stepsThisTick are posted but unread.
  - Fix: Drop page-unused stats and the inflow drain, unless the dev hooks read them.
- **Sim host writes into global WORLD and SMBH config objects** (low, confirmed, both configs; L10-12; worker/simHost)
  - Before: A second SimHost in the same realm changes the first host's world scale and black-hole rule.
  - Fix: Pass world scale and black-hole rule through createGameRegion options.
  - Recheck: Confirmed by test: a second sim host overwrites the global WORLD and SMBH settings.
- **Kilonova key, copy and calendar entries have no producer** (low, confirmed, both configs, LB-34; L08-10+L10-8; ui/messages, calendar, feedRules)
  - Before: The "First kilonova" key, title, copy and keep rules exist, but no sim event or page code emits it.
  - Fix: Remove the key and copy, or build the event under LB-34.
- **"Runaway" story kind has no producer** (low, confirmed, both configs; L08-11; names bookTypes, toastPolicy)
  - Before: The runaway kind and its STORY_LINE mapping are never reached by any addStory or closeRecord call.
  - Fix: Remove runaway and its line, or add a producer for fast ejection.
- **Planet-sheet and planets-lab labels do not match the classifier** (low, confirmed, both configs; L15-1; surface/samples, dev tools)
  - Before: Sample planets labelled as a class come back frozen in 7 of 10 classes when classified.
  - Fix: Build samples through the real generator and assert classify(sample) equals the requested class.
- **Pair-star orbit cache grows without a bound** (low, confirmed, both configs; L18-1; systems/pairDisplay orbitCache)
  - Before: Every star that ever paired keeps an orbit entry for the session; page memory only, a few MB at most.
  - Fix: Bound it like generate.ts (LRU of 512), or delete entries on the star's death.
  - Recheck: Confirmed by test: the pair-orbit cache grows to 5,000 entries for 5,000 pairs; nothing deletes.
- **Hole jet and wind timers never pruned for dead holes** (low, partly true, default; L18-3; worker/simHost jetLastAt, windLastAt)
  - Before: Timers for every hole that ever jetted stay in the save; roughly 30 entries by 6000 game-s.
  - Fix: Delete entries when a merger removes the hole, as holeFeed does; a note is enough.
  - Recheck: Partly (test): neither timer map is pruned; only the jet map is saved, the wind map is not.
- **Dead generator outputs and surface paths** (low, confirmed, default, LB-65; L05-11; surface generate, climate, giants, impacts)
  - Before: Several fields are written and never read, and applyImpacts, moonSurface and spawnedCyclones have no game caller.
  - Fix: Delete or mark bench-only; keep applyImpacts for LB-65 and the moon path for L05-4, in one commit.
- **Raw colours and z-index values bypass the tokens** (low, partly true, default; L17-18; ui/style.css)
  - Before: Accent #9fe0e6 is typed 37 times and border 27 times outside :root; two greys are close but not equal.
  - Fix: Add accent, border, ink and muted tokens; move raw z-index values onto the --z-* scale.
  - Recheck: Partly: 37 raw #9fe0e6 and 22 raw border colours bypass tokens; only 2 raw z-index values.

### I. Galaxy page logic

Size S–M; page only; most of it goes away with LB-62; 10 issues.

- **Before:** A galaxy's AGE follows its oldest living star, so it can drop or read 0. 'Heart % of its stars' can pass 100%. Every merger logs a starburst. The TYPE line lags 120 s behind the list colour.
- **After:** Galaxy age counts from its first member's birth, the heart share has one denominator, starbursts come from birth rate, and type has one source.
- **Rule:** Fix the cheap ones now; sim-side galaxies (LB-62) replace the rest.

- **Galaxy AGE follows its oldest living star, so it can fall or read 0** (medium, confirmed, both configs; CARD-6; galaxies/measure age, describeGalaxy)
  - Before: AGE drops when the oldest living star dies, and with only remnants left it reads AGE 0 YEARS.
  - Fix: Use the galaxy's own birth time from the tracker or chronicle; keep star age in its own row.
- **Heart "% of its stars" uses different denominators; can pass 100%** (medium, confirmed, both configs, LB-14; L16-5+LB-14; app/galaxies holeFacts, describeGalaxy)
  - Before: The percent divides by halo stellar mass or non-hole mass, while the weight line includes black holes; the case over 100% is unreproduced.
  - Fix: One denominator stated on the line (stars inside the halo radius); use it for the weight line and clamp or note above 100%.
- **Chronicle logs a starburst on every merger or member gain** (medium, confirmed, default; L16-1; galaxies/chronicle, app/galaxies)
  - Before: A galaxy that absorbs 40 stars in one run reads "bursting with new stars" after the merge, though none formed.
  - Fix: Count births only from real star formation, or subtract stars that came in with absorbed members before the burst test.
- **Galaxy TYPE lags 120 sim-s; list and colour use the raw type** (medium, confirmed, default; L16-2; chronicle type, galaxyList, cardPhase)
  - Before: The card says DISC for about 224 sim-s after the list and colour already say elliptical, and the list row can go stale.
  - Fix: One type reader for card, list and colour; add the type to the list refresh signature.
- **"Too metal-poor for rocky worlds" shown where rocky worlds form** (medium, confirmed, forming+metals, LB-63; L16-3; galaxies/metalBands, describeMetals)
  - Before: A uniform Z=0.03 to 0.06 galaxy reads too metal-poor, though its inner rocky worlds form in nearly every system.
  - Fix: Make the band threshold follow each zone's slots, as formsWith does, not the outermost clamped slot; add a Z=0.03 test.
- **Habitable band closes at Z 2 though rocky worlds still form** (low, confirmed, forming+metals, LB-63; L16-4; metalBands bandOf, ghzRing)
  - Before: A Z=2.5 or Z=4 galaxy gets no band line or ring, though its rocky worlds still form.
  - Fix: Let the band run to the zone grid edge above the rocky threshold, or document the cut in the band comment.
- **Label dropped for one call fades back in from 4 percent** (low, confirmed, default; L16-8; galaxies/labels)
  - Before: A label knocked out for two calls reappears at 0.04 and ramps over 24 calls, which reads as flicker.
  - Fix: Keep a 6-call grace period so a dropped label keeps its count; keep the fade for new labels.
- **Finder, edges and labels rank galaxies by different counts** (low, confirmed, default; L16-7; galaxyList, galaxyEdges, labels)
  - Before: The finder sorts by tracker star count; edges and labels sort by member count, so the first edge label is not the first row.
  - Fix: Pick one importance measure for list, edges and labels, and read the star count live as the card does.
  - Recheck: Confirmed in one run: the finder sorts by stars, labels by member count; a 79-star galaxy was unlabelled while a 43-star one was labelled.
- **One galaxy name drawn three times on the map** (low, unverified, default; R-2; map labels)
  - Before: "Vuda" was labelled three times at once (likely the wrapped copies of the box).
  - Fix: Label each galaxy once, at its nearest copy.
- **Galaxy finder rows may stop taking clicks after the first pick** (low, unverified, default; R-c2-1; galaxy finder clicks)
  - Before: In one run the second and third finder row clicks were intercepted by another element; it may be the probe.
  - Fix: Check what overlays the finder after a pick, and keep rows clickable.

### J. Saves and options

Size S; save and page; 8 issues.

- **Before:** Importing a forming universe reopens the default save for its seed. A resumed forming universe loses its options on restart. The bit-exact guard ignores the metal and spin columns.
- **After:** Options travel with the save, and the guard covers every saved column.
- **Rule:** Decide at the forming and metals flip; most of these disappear once those become the default.

- **Importing a forming universe reopens the default save for its seed** (medium, confirmed, default; L09-1; save/boot saveOffer, universeIO)
  - Before: After import the reload offers the older default save for that seed, so the imported universe is unreachable from a plain reload.
  - Fix: Reload to the imported universe's own options built from record.options, or return its key from openUniverseBytes.
- **Resumed forming or metals universe loses its options in the URL and restart** (medium, confirmed, forming+metals; L09-2+L09-3; save/away, opening restart, fate restartSearch)
  - Before: The welcome card and URL show no options, and "Start again" rebuilds from the bare URL, so the new universe runs defaults.
  - Fix: Name forming and metals on the welcome card, keep options in the URL on resume, and build the restart from record options.
- **Bit-exact guard ignores metal, rot and rotAge columns** (medium, confirmed, both configs; L09-7; sim/stateHash, resume-exact test)
  - Before: A resume that zeroes the spin and metal columns still passes every resume test, because the hash omits them.
  - Fix: Add those columns to a column hash and a resume-exact case that checks them.
- **Late-story era history and idle-tour memory are not saved** (low, confirmed, default; L09-4+L09-5; lateStory, lateEras, idleTour)
  - Before: After reload the era watch is blind for up to 360 game-s, and the first-tour prompt re-arms at 10 s.
  - Fix: Save history and quietUntil in LateStoryState; keep idle firstDone per universe.
  - Recheck: Confirmed from code: era history, quiet time and the tour's first-done flag are not saved (about 360 game-s blind after a reload).
- **First-light skip's 16x rate is saved, then welcome card cites it** (low, confirmed, default; L09-6; firstLightSkip, away)
  - Before: Reload mid-skip resumes at 1x and says "not the 16x you left it at", about a speed the player never set.
  - Fix: Save the rate from before the skip, and drop 16x from the left-it-at line.
  - Recheck: Confirmed in the browser: a reload mid-skip says 'It resumes at 1×, not the 16× you left it at'.
- **Metals-planets key and system-record fields added without a RULES_VERSION bump** (low, partly true, both configs; L09-8; format RULES_VERSION, gameRegion)
  - Before: RULES_VERSION stayed at 4, and the save-components pin covers only default options.
  - Fix: Bump RULES_VERSION with a migration, or record in decisions that the keys are additive; extend the pins.
  - Recheck: Partly: RULES_VERSION was bumped later (3, then 4); the metals key is additive; the optional record fields are not pinned.
- **Save key counts flags the sim ignores, giving one universe several slots** (low, confirmed, both configs; L10-1+L10-2+L10-3+L09-9; save/format universeKey)
  - Before: ?spin, ?halos=0, ?smbh=0, ?quasar=1 and legacy galaxy or metals each make a separate key for an identical sim.
  - Fix: Leave inert options out of universeKey and ignoredParams, drop spin from UniverseOptions, and correct the CLAUDE.md switch list.
- **starLedger keeps one number per birth, forever** (low, confirmed, both configs; L18-2; features/starLedger (saved))
  - Before: birthMasses grows by about one entry per birth; a 6000 game-s save adds about 40 KB gzipped.
  - Fix: Keep a running count, sum and fixed histogram in place of the raw arrays.

### K. Civilisation readiness

Size XL program; phased, switch-gated; 20 issues.

- **Before:** Habitability is computed only on the page and keeps no history. There is no survival probe and no backfill for old saves. LB-7's odds give 87–100% of galaxies a mind. A colony wave at real ship speed is over in under a game-second. The surface overlay has no producer.
- **After:** Your decisions and the probes come first. Then, behind a switch: a sim-side habitability history, life, the clock, and then civilisations.
- **Rule:** Freeze the planet rules (G) before calibrating life odds, and run the survival probe after that.

- **No sim-side habitability predicate or history; the rule is page-only** (high, confirmed, default, LB-7; L12-civ-1; systems/habitability, planetSystems)
  - Before: The page knows if a world is habitable now; nothing in the sim knows how long, or what broke it.
  - Fix: Call hostLight and isHabitable from the sim; record habitableSince and a capped breaks list with cause.
- **Survival probe that civ-gaps ranks first is filed as no task** (high, confirmed, default; L12-civ-2; scripts/tune, docs/design)
  - Before: Nobody has measured whether a habitable world keeps its star, orbit and galaxy for about 24 game-minutes.
  - Fix: One S task: tune on seeds 1..3 for 1440 game-s, plus one 290-minute run; output a design note.
- **New life state has no backfill for stars already in old saves** (high, confirmed, default, LB-7; L12-civ-4; saves, worker/simHost restore)
  - Before: Old saves load with existing habitable worlds never rolling and no since time, so their history starts blank.
  - Fix: Stamp habitableSince at restore as markMetalsSince does; bump RULES_VERSION 4 to 5 with a migration; run both fixtures.
- **Minds probability written three ways; LB-7 value gives nearly every galaxy a mind** (high, confirmed, default, LB-7; L12-civ-5+VL12-1; life design, tasks/LB-7)
  - Before: LB-7's p=0.2 per habitable world gives 87-100% of galaxies a mind; the life model's 0.03 gives 24-81%. Habitable share also depends on the IMF cut.
  - Fix: Owner picks one definition; trace the IMF cut; state the formula and expected galaxy fraction in LB-7 and the life model; calibrate with tune.
- **Surface overlay layers exist but no game code feeds them** (high, confirmed, default, LB-9; L12-civ-10; surface/overlay, render/closeGlobe)
  - Before: Close-ups have no life or city layers; the bench demos use random hotspots, not sim state.
  - Fix: Create SurfaceState in the app, pass its overlay through closeSceneDraw, and drive the life layer from the frame stage.
- **Colony wave at real ship speed is over in under a game-second** (medium, partly true, default, LB-9; L12-civ-8; docs/decisions, colonies design)
  - Before: Decision says colonies spread at real ship speeds; a 400-body front crosses in 0.007 game-s, too fast to see.
  - Fix: Owner answers colonies section 8 Q1 and writes a labelled speed factor into decisions.md.
  - Recheck: Partly: the 0.007 game-s figure assumed 1 pc hops. Galaxies here are 40 to 93 kpc across with 480 to 1,120 pc between lights. At 0.1 c a wave still crosses in 0.5 to 1.1 s at 1x (30 to 70 ms at 16x), a blink; at 0.01 c it takes 5 to 11 s at 1x. The clock for a galaxy with civilisations has to be set from the ship speed (see the colony section).
- **Autosave never fires at world-focus speed; worker has no speed floor** (medium, confirmed, default, LB-5; L12-civ-11; worker/simHost save gate, speedLadder)
  - Before: At 1 yr/s one step takes about 25.7 real hours, so no timed autosave; a hard kill loses the progress.
  - Fix: Trigger saves on world progress, not step count; add a worker floor only with a rate unit in the frame.
- **Two birth clocks: sim bornAt is switch-gated; page countdown reads body age** (medium, confirmed, forming+metals, LB-64; L12-civ-3; planetSystems forming, app/worldLookup)
  - Before: The page countdown uses body age, which resets on remnant copies, while the sim uses bornAt.
  - Fix: Derive Myr to go from the bornAt the sim uses; send it in the frame.
  - Recheck: Confirmed from code: forming uses record.bornAt; the page countdown reads body age.
- **Median life chain puts a mind near 27 minutes; window is 30 to 45** (medium, confirmed, default, LB-9; L12-civ-7; life design, decisions)
  - Before: Medians sum to about 1,624 game-s, before the owner's 30-to-45-minute window, though the first mind is the luckiest of many.
  - Fix: Add first mind per galaxy in game-minutes to the tune probe on seeds 1..3.
  - Recheck: Confirmed arithmetic: 1,469 + 22 + 25 + 108 game-s = about 27 min for a world that passes every step; a probe gives the real spread.
- **Frame has no life or civ columns** (medium, confirmed, default, LB-7; L12-civ-9; worker/protocol, frameData)
  - Before: Nothing carries a life stage or settled share, though sysBarren already packs slots into 8 bits.
  - Fix: One Uint32 per body with 3 bits per slot for life stage, and a Float32 settled share for civs.
  - Recheck: Confirmed: the frame's only 'life' column is star fuel; there is no biology or civilisation column (and the name will clash).
- **Sterilising reach is own-system only; comets never spawn** (medium, confirmed, default, LB-65; L12-civ-13; planetSystems/events, accretion, impacts)
  - Before: A host's death releases only its own planets, and Kind.Comet is never created.
  - Fix: Event ledger for supernova and GRB with a seeded radius feeding life breaks; impact ledger for LB-65.
  - Recheck: Confirmed from code: comets are never spawned; impacts run only in the render bench.
- **A sim-side galaxy key already exists: the halo uid** (medium, confirmed, default, LB-62; L12-civ-14; features/halos/census)
  - Before: Civ and life state keyed to the page galaxy would change with speed; the halo uid does not.
  - Fix: Key civ and life galaxy state by halo uid, after confirming the halo state is saved; LB-62 stays the long fix.
  - Recheck: Confirmed by test with the 0d09c47 save: the halo uid counter and records are saved and restored (nextUid 15), so a sim-side galaxy key exists.
- **Birth metallicity stored only under metals=planets** (medium, confirmed, default, LB-63; L12-civ-15; planetSystems/barren)
  - Before: birthFields returns nothing without metals=planets, so a life rule reading birth Z finds only the present value.
  - Fix: Stamp bornZ at birth under the trace switch too; check the goldens; needed by LB-7 and the planet-rule flip.
  - Recheck: Confirmed from code: bornZ is written only under metals=planets.
- **Galactic habitable band is a page ring; no sim rule can use it** (medium, confirmed, forming+metals, LB-35; L12-civ-16; render/ghzRing, app/galaxies)
  - Before: The band is built from tracker members, so life odds would depend on the galaxy the page tracks, and so on speed.
  - Fix: Compute the band in the sim from body metal keyed by halo uid; keep the page ring as the view.
  - Recheck: Confirmed by grep: the galactic habitable band lives only in app and render code.
- **Planet-system cache of 512 shared by sim and page will thrash** (medium, confirmed, default, LB-27; L12-civ-17; systems/constants, generate)
  - Before: Once more than 512 stars have systems, each sim or page call regenerates a system, costing more as stars grow.
  - Fix: Raise LB-27 before life, and measure with the profile lab first.
  - Recheck: Confirmed by test: cycling 1,300 stars through the 512-entry cache regenerates all 1,300 every pass.
- **Powers have one command type; command log grows without bound** (medium, confirmed, default, LB-48; L12-civ-18; engine/commands, save)
  - Before: CommandMap has only bang, the log is cloned on every save, and there is no world-year key.
  - Fix: Cap the log with a checkpoint rule first (LB-48), then add powers as CommandMap entries.
  - Recheck: Confirmed: the only command type is bang.
- **Life and civ firsts have no keys; civs have no record kind** (medium, confirmed, default, LB-45; L12-civ-19; ui/calendar, feedRules, names)
  - Before: PinKey and PIN_TITLE have no life or civ entries, and NameRecord is keyed to star ids only.
  - Fix: Add life and civ pins in one table with the toast keys; give civs their own record key, not a star id.
  - Recheck: Confirmed: nothing emits kilonova; its pins can never fire.
- **Board makes life wait for the whole physics batch** (medium, confirmed, default, LB-7; L12-civ-20; tasks BOARD (LB-6, LB-7))
  - Before: LB-7 depends on LB-6, which depends on several XL and L items, though life can ship switched off.
  - Fix: Split LB-7's dependency: the switch-off build depends only on done work; only switch-on depends on LB-6.
  - Recheck: Confirmed: LB-7 depends on LB-6, which waits for LB-61 to 66 and LB-22.
- **Three life ladders across the docs** (low, partly true, default, LB-7; L12-civ-6; life design, docs)
  - Before: LB-7, the life model and game design each list different life stages, so no single ladder exists.
  - Fix: Owner adopts one ladder; life model section 2.3 has the timings and pass chances, so it is the natural choice.
  - Recheck: Partly: LB-7 and the life model list the same steps in different words; the colonies ladder is a separate civilisation ladder. One shared table is still needed.
- **Clock probe status partly stale** (low, still open, default, LB-5; L12-civ-12; clock probe, toastPolicy, remnantLimits)
  - Before: The probe lists a toast gate and an explosion gap that no longer exist, and LB-5 would chase them.
  - Fix: Update the clock probe when LB-5 is designed: drop item 2 and the explosion gap; keep the unit items.
  - Recheck: Not rechecked.

### L. Pacing and the late universe

Size M; page only, after your decision; 1 issues.

- **Before:** The first 10 minutes at 1× are lively: 13 toasts, longest gap 32 s. Past about an hour, the late universe runs about 45 minutes at 1× with only three era labels, while habitable worlds die unannounced (170 to 156).
- **After:** Late beats from data that already exists: a galaxy's last habitable world, half the worlds gone, a galaxy's last star birth, and the tour visiting dying stars.
- **Rule:** You pick which late beats count under 'firsts and saved only'.

- **Late universe is thin: about 45 min at 1x with only era labels** (medium, confirmed, default; L11-1+L11b-1; late eras, pacing)
  - Before: From 3253 game-s on there are no toasts; the HUD era moves PEAK 3315 -> WANING 4145 -> LONG DIM 5802 while planets fall 4,735 -> 4,163 unannounced.
  - Fix: Owner picks late-era beats that fit 'firsts and saved only' (e.g. 'last' firsts, half the habitable worlds gone, a saved world's star swelling).

## Not covered

- The future default, ?planets=forming&metals=planets, barely ran in the browser. One run stopped at about 600 game-s and its census was not trusted, so most findings tagged F come from code reading and headless runs.
- The controls lane did not reach the Codex tabs, Settings, Help, renaming, focus traps, the finale, or the screen before the bang.
- Camera, after the recheck: N follows and keeps the planet centred at 4× and 64×; galaxy finder clicks and the first-light toast click park like the tour does. Still read from code only: the opening's first-galaxy beat, the finale, Codex jumps and resume.
- Still open: L12-civ-12, the three new unverified items (R-2, R-n3-1, R-c2-1), and the browser halves of L19-3, L20-3, L01b-1 and L13-2.
- Visual claims rest on pixel statistics, a contact sheet, and in-game shots I looked at myself. Most of the agents' other screenshots were not reviewed by eye.

Chips: confirmed means reproduced in a run, a test, or by a second agent; partly true means real, but the text was corrected (see its Recheck line); refuted means not a bug as described, kept struck through and left out of the counts; still open and unverified mean not yet checked.
