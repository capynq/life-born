# Owner decisions

The owner's decisions, newest first, one bullet each. The reason is given when a source states it. Task status lives in [tasks/BOARD.md](../tasks/BOARD.md); advisory reports live in [docs/design/](design/). A later change is recorded as a new bullet under its own date, not by editing the old one.

## 2026-12-22

- **Milestone 2 is version 1.0, ready to publish** (owner: "Write it down"). Five stages: the living universe (LB-133), the owner's play-check, more to do as a player, beauty and polish, then 1.0. The stages, their tasks and the exit check are in [milestone-2-version-1.md](milestone-2-version-1.md). From 1.0 on, saves survive updates.
- **Wars on a watched world are slow enough to watch** (owner: "Build slower wars", on the recommendation; LB-133). Every war in the sim moves in fine steps in every age, and while the world you watch is at war the held clock drops to 10 years a second. A home world's history grows from about 2 minutes to an expected 6 to 8. A pick of your own, or a click on the clock's mark, still lets go of the hold.
- **A star swarm is built of hexagon plates** (owner: "Build the plates", design A of three; LB-133). Plates start as a belt round the star and close toward both poles; finished, it is an armoured ball with starlight in the seams. Outside in the people's colour, inside lit by the star; a derelict is grey, holed and shedding pieces. It sits close round the star, normally inside the first planet's orbit, and replaces the dotted loops; the close-up frames the whole structure. This replaces the shell radius of section 11.5 in [the traffic design](design/2026-12-11-traffic-and-zoom-levels.md).

- **The old art is redrawn, in seven steps** (owner: "Build all seven", in the suggested order; LB-134): solid worlds with relief lit by their star; inside a system (planets that match their close-ups, belts, orbits, comets); shields that show a people's home world and a sign of it; star deaths shaped by what they leave; giants, rings and living worlds; stars on the map, close up and on cards as one look; bottom bar, icons and story pictures. The approved sheets are in [design/2026-12-22-art-redesign](design/2026-12-22-art-redesign/README.md). With them: the civilisation square moves from a star's centre to its edge, story rows get taller, and the clock's band names move to its tooltip.
- **Galaxies seen from far, black holes and neutron stars are redrawn too, in a few animated versions** (owner: "would be good to have few animated versions of black/neutron holes/stars"; LB-134). Pictures first.

## 2026-12-11

- **Beauty for scale is allowed, if looking closer finds something real** (owner, on LB-133: "we can draw something more-less fake just for scale and beauty picture, but we still should be able to look into it closer and game will process it a bit more than just predictable path"). Far away, traffic may be flow dots on real lanes; at the level where one dot is a thing, the sim holds a record for it with outcomes from the world's state. This relaxes the 2026-11-27 "nothing fake" rule for distant views only. The same approach is to give galaxies real forms and clouds instead of "constantly resizing circles". The build order of the design note is approved.
- **Traffic at every level, and megastructures next** (owner: "I want we see more live traffic in the systems and galaxies", "something similar should happen on planets as well", and rendering split so the big picture and a zoomed-in world both work). Megastructures (W5) and traffic are queued after the comets' sim slice; the design is `docs/design/2026-12-11-traffic-and-zoom-levels.md` (LB-133). Open: whether flow dots may stand for a real volume on a real lane (section 3).
- **A world is one lasting place** (LB-132; owner, from the design note `docs/design/2026-12-11-worlds-that-live-on.md`). Its land follows the planet, its ruins stay and wear away, and a later people on the same world finds what is left. This confirms the integrator's reading of 2026-11-28.
- **Minds fall back when a people ends by its own hand or fades,** so a second people can rise on that world by itself (LB-132 slice C). Measured cost: at most 15 to 21 more peoples a universe by 120 game-min.
- **Ruins last a realistic time, not a stretched one** (owner chose against the recommendation): gone in about a million years. A second people almost never finds ruins; the world's land and its history are what carry over.
- **No patches: code is written and removed in the repo itself** (owner: "Don't do these stupid patches, just write/remove code as it is"). Builders edit the working tree; the integrator checks and commits. The integrator picks the better slice or order without asking.
- **"Minds in about one big galaxy in two" is dropped** (the 2026-11-23 target). Measured on seeds 1 to 3: every big galaxy holds 3 to 50 home peoples at 120 game-min. Today's abundance stays; nothing is retuned.

## 2026-11-28

- **Milestone 1 picks: all kept** (owner: "Other things - to keep"). Wheeling on a selected star follows it and zooms about it, and below the system zoom it does so even with another body under the pointer; the Countries view is a political map with no life blooms or civilisation tint; the look-back globe faces the past countries and sways instead of spinning; the sand country colour stays lavender; rail status tags are pictures with the words in the tooltip.
- **The comet clock: slow down once, then hands off** (owner: "we just slow down once (if user's timeline wasn't already slowed) and then doing nothing with it"). If the player's clock is already slow enough to see the impact, the game does not touch it at all. After the slow-down the game never speeds back up.
- **First after the pause: a world's land follows a class change** (owner: "Should be first after pause. Life should be well fully simulated and even after it dies and reborn"; LB-132). It goes before comets (LB-129). Integrator's reading of the second sentence: a world keeps being simulated truthfully through the end of its life or civilisation and through a later rebirth, so land, ruins and what a new life or people find there are real state, not a frozen record. The scope of that reading is to be designed and shown to the owner before building.
- **The health check runs only while work runs** (owner: "Stop health check when no task").

## 2026-11-27

- **Run the speed gate** for the powers batch (owner, going out). After it: the world tick cost, then countries and cities in the real game (W3, RULES_VERSION 14, and the in-game views W4).
- **Open questions 6, 7 and 9: the recommendations apply** (owner).
  - 6: the clock slows by itself for the civilisation you watch or have selected while it is in its fast ages, as well as in watch mode.
  - 7: the honest shared-ground map stays, with the "who holds how much" bar; bold borders live on worlds. No region-owning civ model.
  - 9: only the Story firsts about life and civilisations pay a spark (habitable world, first life, first minds, first starfarers, first contact, galaxy united, first civilisation lost).
- **The clock control must not stretch.** Picking a rate the machine cannot hold must not change the control's layout; "your machine is slower than this" becomes an optional tooltip (owner).
- **More clock stops, one ladder.** From a few months a second up to a few years and more for civilisations, thousands and millions of years for galaxies; not two separate controls, but more subdivisions with the ranges visibly divided (owner).
- **Comets as bodies (LB-129): the three answers** (owner, night).
  1. *Rails*, on one condition: zooming into a comet shows an at least partly detailed body (a nucleus with shape and shading, coma and tail), not a dot with a streak.
  2. *The clock slows by itself once*, far enough that the impact is seen in real time. After that the game does not touch the clock: it does not speed back up, the player does. (Integrator's reading; it differs from the civilisation hold, which returns to the player's pick.)
  3. *Lively, and nothing fake.* Every comet or meteor on screen is a real one from the sim, with a path and an end; no decorative sparkle. The same rule for built things: satellites, megastructures and smaller structures are drawn when a civilisation has really built them, and only then.
- **Milestone 1 accepted** (owner, evening): do everything in docs/milestone-1-playable.md, then write a handoff file for future Claude sessions (`docs/handoff.md`) and pause. Comets as bodies (LB-129) is a later feature; its three questions are still open.
- **No backwards compatibility at all for now** (owner, evening): "Don't care about any old saves and seeds results, we don't have any user base." Old saves need no empty states, back-fills or tolerant paths in new work, and a seed's results may change (goldens re-pin when a change is wanted; they still pin the sim for development).
- **The info card and the HUD use one pixel unit and one design** (owner: "make sure all the ui in the body info card is designed consistent and in the same high enough resolution"; LB-127).

## 2026-11-26

- **An energy ladder with megastructures you can see** (owner). The stages are stages of spread; nothing shows a civilisation harnessing its star. Late eras get Kardashev-style rungs as real state: a Dyson swarm that dims and reddens its star as it is built ("a star that became less bright can be a reason of a Dyson sphere"), rings and habitats around the home world, and a territory of dimmed stars for the largest. Designed inside the world-sim report (docs/design/2026-11-27-world-sim.md), built after the views.
- **Civilisation visuals: the owner's picks from the mock page** (LB-124; mocks at job scratchpad civ-mocks.html).
  - **Map:** bold filled, bordered territories with a crown on the capital, name banners, routes and contact fronts, plus a civilisations view that dims the stars.
  - **Roster:** a left rail listing every civilisation, with jump-to.
  - **Home world:** Natural, Countries and Cities views; Countries opens first.
  - **Closer view: yes, and richer.** Epochs must look clearly different. Buildings are procedurally generated. Cities have a purpose (capital, farming, mining, science, engineering and so on). Architecture and palette depend on the kind of life (ice, water, temperate, hot and so on). Later stages, above all the space ages, get sci-fi cities and taller buildings.
  - **Card:** one card with tabs (world, civilisation), pictures first. Every window and every tab gets a [?] button that opens a guide for exactly that content, with screenshots and plain explanations.
  - **Text:** a clean readable face for body text, a pixel face only for titles and names; mixed case.
  - **Watching a civilisation:** yes, with the chronicle strip and a "their pace" clock stop.
- **Countries are simulated, not only drawn** (owner). A world with minds runs a real, partial WorldBox-style simulation: countries with their own names, wars and histories, and cities, with realistic compromises on depth and cost.
- **No backward compatibility is owed** (owner): "we don't have any user base and didn't pushed anything yet". Until the game is published, a batch may break old saves: they start fresh with a notice. This replaces the rule that old saves must keep loading and the three never-regenerate fixtures; migrations are no longer required.
- **Civilisations first, shown not told** (owner, after playing). The game does not yet let the player feel civilisations grow, and the pixel text is too hard to read. Direction:
  - Civilisations are the feature to look at: where they are must be obvious at every zoom, the most important things (a dynasty among the stars) must be the most visible, and a world with minds shows several countries and cities, with a toggle between views (countries, buildings).
  - Less text, more graphics: a card explains life and its stages with pictures, not rung letters and points; text that stays must be readable.
  - This reverses the "faint" civ map level and lets civ milestones be loud.
  - Camera and bodies: zoom never drops the selected body; a planet and its moon are one scene the camera moves through, with no redraw at other distances when the moon is clicked; planet to star is one smooth flight; every body zooms in further; a black hole's disc is sized against stars and scales with zoom.
  - The powers batch (LB-8 P2) was parked on this, then landed the same night (291a0c5) so the civilisation card and map build on it: its civ and life numbers do not move, its speed gate is still owed, and its buttons wait for the new civ card.
- **Binary pair framing is dropped** (owner, LB-40). The companion already fits at entry zoom in every measured case, so the parked framing patch is deleted.
- **Brightness budget is a rule** (owner, LB-51). A view keeps a quiet majority with one bright thing at a time. It goes into docs/design, and a visual check on standard views flags frames where several bright things compete.
- **Rogue, lost and dispersed events stay out of the toasts** (LB-20; applies the 2026-11-21 toasts rule). They are neither firsts nor saved bodies, so they live in Story and the log only. The keep table (`keptToast`) already enforced this; the selected-planet and galaxy pushes are now log-only calls (the galaxy one, already logged by its feed row, is removed). A saved planet that goes rogue or is lost keeps its clickable `savedEvent` toast, which flies to the planet.
- **Powers: your hand** (owner, answering the LB-8 design, docs/design/2026-11-26-powers.md).
  - **Targets:** any rocky or icy world, saved or not.
  - **Comets may hit worlds with life**, as an exact, previewed reset: "for all the worlds which can have reasonable effect after comet or any body hit (I mean that no sense to put comets on stars or black holes - but on any other bodies why not)". Comets also take moons, gas giants and rogue planets; not white dwarfs, neutron stars, stars or holes.
  - **A world with minds may be hit.** "If civs have other colonies and planets, it won't end them but can migrate their capital planet. And also hitted planet can be terraformed and populated again when safe enough."
  - **Sparks** (placeholder word, replaces the "Seed" currency): Story firsts plus milestones of saved worlds and civs, each once; saving itself earns nothing; never lost.
  - **The shield preview names the scheduled impacts** it would turn away.
  - **Climate nudge:** permanent, both ways, at most two steps each way.
  - **Round 2 answers.** The capital-move and return rules apply to every lost homeworld, natural losses included. A climate step never ends or switches a living world's spell (refused; the comet is the hard verb). A comet reset's depth depends on the world, exactly, with no dice: the preview says which (for example a big wet world keeps microbes, a small or dry one is sterilised). Life under an ice shell is out of a comet's reach.
  - **Moons and rogue planets get full comet effects now** (owner, 2026-11-26): "Full effects now", chosen over cosmetic marks. Moons (and rogues) gain a water, air and life model as part of the powers build, which touches life tuning.
  - **No minds on moons or rogues in this build** (owner, recommended option). Their life climbs to complex life and stops below minds, so civilisations stay on planets and the minds tuning holds. Moon minds can come later as their own task.
  - **Any world can be first** (owner, recommended option). If life appears first on a moon or a rogue planet, it takes the "First life" beat under its own name.

## 2026-11-25

- **The camera wheel keeps a selected planet or moon** (LB-102, LB-107). Wheeling in or out keeps the selected body under the cursor and the follow on it at every zoom, with no glide back to the star; only Esc, Backspace or the parent button step out. A pointed star still wins. Why: the owner saw the zoom land between the star and the gas giant.
- **Body cap 6,000, paid for by a re-pin** (LB-66, LB-72, LB-73). Gravity theta 1.4 (rms force error 0.4 to 0.85% to 120 game-min; 1.5 reached 1% in crowded late cores, chosen by the advisor), new bodies evaluated fresh only, a star-star collision prefilter and wrapped halo distances. Every 6-helper window to 120 game-min is at or below the 5,000-cap build (whole runs 0.90 to 0.94); no cap or rogue refusals, where the old build refused on one seed. Rogue cap 160. Stars at 120 min move -8.6%, -1.4% and +2.1% on seeds 1 to 3, read as trajectory spread (theta 1.5 gave a smaller seed-1 deficit with more force error).
- **Life tuning on the 6,000-cap sim** (LB-7, advisor; the owner delegates numbers). Minds pass 0.92, under-ice factor 0.42 -> 0.65 and the minds floor 1,700 -> 1,800 game-s, so the 60-min rate sits at the 0.115 aim with about a quarter of minds under ice and first minds near 33 to 34 min. The sim reads each host every 12 ticks (phase by sysId) and times spell edges where the light curve changed, which matches a 1 Hz read within one mind per universe at about +0.6% of a step.
- **Speed is measured on each arm's own marks** (LB-106, scripts/speedLock.ts). Equal-state lockstep is enough for bit-identical changes; a result-changing batch is timed on its own trajectory, with a base-against-base noise pair. Why: the owner asked for short runs, and galaxy model A's late cost came from its own trajectory.
- **The clock: the player picks years per second** (owner, answering the LB-9 design). The bottom panel's speed control steps through year rates ("1 SEC = X YEARS"), as in space simulators, instead of an abstract multiplier. This supersedes the focus rule (2026-11-21, 2026-11-22, 2026-11-24): holding a world, a system or a civ's phase no longer slows the clock. One exception stays: an open ask (saved worlds only) holds at 1 yr/s until answered or past its deadline, then returns to the player's pick. The default stop equals today's 1x (2.78 Myr/s) and the top equals today's 64x.
- **Civilisations: stage behaviours, not a spread rule** (owner, LB-9). "Consider basic civilisation rules: conflicts, uprisings, a couple of events that can slow everything down, or speed up and then collapse; as many similar behavioural patterns as possible for each stage of a civilisation's evolution." The map's rhythm comes from these patterns (breakaways, stagnation, boom then collapse, overreach and retreat), not from a fixed wave-and-pause rule. Each pattern shows as map behaviour plus one present-tense card line; no feed rows or toasts for its own sake.
- **Asks go to saved worlds only** (owner, LB-9). Saving a world also watches the civilisation that rises on it; unsaved civilisations decide alone, with the same outcome as an unanswered ask.
- **Under-ice civilisations can leave their world after a slower leap** (owner, LB-9).
- **Stranded civilisations still reach out with probes** (owner, LB-9, answering C2: a third of minds worlds sit on lonely outskirt stars with no light within reach). "We should bring some analog of self-replicating spacecraft, so civilizations anyway somewhen influence nearest worlds with their spacecraft, like self-replicating, and voyager-like, and this way we can show their impact at least, if they can't leave their own world." Probes mark worlds and can open contact; they never settle or bridge reach (design section 2.5b).
- **The civilisation rhythm is approved for the sim** (owner, LB-9, judging the C2m map mock: seed 1 probes from about 40 min, a territory burst at about 49 min, seed 3 sparse to about 55 min). "Good, build it." C3 builds this tuning; the mock's look issues (probe rings like home rings, a hue shared by two civs, captions for off-screen civs) go to C4.
- **Civ defaults confirmed** (owner, 2026-11-25 check, LB-9): keep the sim's spread over the mock's (live positions let a home on a plunging orbit meet its galaxy core; seed 3 settles 259 lights at 60 min, the replay 7 to 75); a self-replicating probe at another civ's light opens contact; two physics endings (the world destroyed before it leaves, the universe ending) may end a civ before its third turning point.
- **The civ map stays faint** (owner, LB-9 C4): cool hues 150 to 340 deg, cover at most 0.2 x share (0.3 in a boom), home rings, one faint probe diamond per light; in a crowded core the stars dominate.

## 2026-11-24

- **Minds odds: about 0.1 to 0.15 per long-lived world** (LB-7, design docs/design/2026-11-24-life.md). This replaces "minds in about one big galaxy in two": a big galaxy has a median of 13 worlds that stay habitable for 3 billion years or more by 60 game-min, so most big galaxies get minds, often several. It is judged by 60 game-min (about 10 billion years). About a quarter of minds come from under ice, on a slower four-step ladder. Tidally locked worlds climb 1.5 times slower and wait out their young star's flares (a billion years) before rising past microbes. The odds are re-run with scripts/lifeCalibrate.ts after the 6,000 cap lands.
- **The new planet kinds keep real rates** (LB-85). Sub-Neptunes take many habitable-zone slots, so habitable worlds fall about 39% (about 40 per universe at 30 min on seeds 1 to 3); life odds are calibrated on this mix. Hot Jupiters follow the metals rule, so they are rare in the young metal-poor universe (0.1 to 0.2% of sun-like stars in the first 30 min) and grow more common as it enriches. Icy ocean worlds (water under ice) may climb the full life ladder, minds included.
- **Galaxy records decide what a galaxy is** (LB-62). A star belongs to the galaxy whose dark halo it sits deepest in, out to 3 halo radii. When the page adopts the records, the card shows the record's star count (about 13% below today's outline count; loose outskirt stars do not count). For life odds a galaxy is big if it held 80 or more stars by 30 game-min and still exists; a merger folds it into its host, which keeps the status. A galaxy keeps the name it was announced with; the save links that name to the record's key, so renames and bookmarks survive mergers and reloads.
- **Impacts change worlds and set life back by size** (LB-65, design docs/design/2026-11-24-bombardment.md). A pure impact schedule per planet (heavy while young, then a floor) with no comet bodies. Impacts can permanently change a world's class (comets bring oceans; giant impacts strip oceans and air). An ocean-boiling impact (100 km and up) kills surface life and usually leaves deep microbes (back to first life; total loss 15% of the time); a 500 km impact kills everything; a 10 km impact costs time, not a rung. Comet showers come from the sim's real close passes, capped. "Metals lost to impacts" means a world's ore for the later economy; nothing is built for it now.
- **Civilisation time** (LB-5, design docs/design/2026-11-24-civ-clock.md). A saved civilisation's turning point has a deadline in world-years (pause freezes it); then it decides for itself. At slow rungs orbits follow the true world clock and planets keep a gentle decorative spin; the card gives the true day and year. Only what the player holds (selection, follow, close-up) and a saved civilisation's open question slow the clock; the idle tour, N and the finale never do. When civilisation caps bind, updates get coarser rather than new civilisations waiting; the coarsening follows counts in the sim, never wall time, so runs stay reproducible.
- **Before civilisations: the dependency closure of LB-9** (owner: "do all what we need before civilization work startup"). In order: freeze the planet rules (LB-85 new kinds, LB-87 remainder, LB-22 labels, then LB-65 bombardment), then minimal galaxy records in the sim (LB-62), then the 6,000 cap (LB-66), then life (LB-7) with the minds odds calibrated last; the trade probe (LB-29) and a civ-tick design for the clock (LB-5) run alongside. Tier-1 powers (LB-8) are not needed by civilisations and wait. Plan in LB-91.
- **Galaxies and their central holes read at galaxy scale** (LB-22): each light stands for about 100 million stars, so a galaxy reads in billions of suns and a central black hole in millions (about 4 million at its floor, like the Milky Way's). Stars, remnants and stellar holes keep the per-light labels. The card's hole line becomes "black hole pulls like N% of its stars", so it does not contradict the numbers.
- **Remnants get realistic mass labels** (LB-22): white dwarfs about 0.6 solar masses (up to 1.4), neutron stars about 1.4 (up to 2.2), stellar black holes 5 and up, from each remnant's sim mass. Labels only; the physics stays.
- **Galaxy B starts minimal** (LB-62): the sim keeps a galaxy record (stable key, members, star count, mergers) built on its halos, enough for life odds, bookmarks and stable names. Dwarfs and subhalos come later as their own step.
- **The body cap rises to about 6,000, paid for by a re-pin** (LB-66 with LB-72 and LB-73 in one batch), measured per window against the build before it, with and without helper threads.
- **Every cosmic body can be renamed** (owner: "We should be able to rename every cosmic body"): planets, moons, rogue planets, white dwarfs, neutron stars, black holes and galaxies, like stars today. LB-101.
- **N stays "next habitable world".** It does not visit saved worlds; the Codex Saved row is the way back to them.
- **A black hole lets settled stars pass; it still takes slow stars, gas, dust and remnants** (`BLACK_HOLE.starAbsorbStick` 0.5, LB-100). Settled stars are lost 40-65% less often; holes now mostly take newborns. Wind stays 0.5: every faster wind cut metals below the old base. The remaining cost (about x1.10 over 70 min, x1.15 later, from about 20% more stars) is accepted for now, and a speed pass on the gravity tree and collisions follows. Why: the player kept losing the star they followed.
- **Logic first, not a story log of every body.** The Story keeps firsts and rare events; no per-body or per-world history rows, timeline ticks or event toasts are added for their own sake. Work goes to how the game behaves (sim rules, camera, selection, what the cards say is true). Why: owner, "nobody gonna read it seriously".

## 2026-11-23

- **Four new planet kinds land in one sim batch, before life odds are tuned** (LB-85): sub-Neptunes, rare hot Jupiters, tidal locking for worlds in a red dwarf's habitable zone, and icy ocean worlds. Why: desert, barren and frozen worlds are about 85% of planets on seed 1, so life would be calibrated on a narrow mix.
- **A world needs no minimum habitable time** (LB-7). Life steps advance only while the world is habitable, and a break sets life back. Why: the host star's brightening already ends about 60% of habitable spells, so short spells filter themselves out.
- **Minds odds are one table, tuned to minds in about one big galaxy in two** (LB-7, LB-91). A big galaxy has 80 or more stars, judged after about 30 minutes. The chance is about 0.1 to 0.15 per long-lived world, tuned on seeds 1 to 3 after measuring long-lived worlds per big galaxy. This replaces the three formulas in the docs (0.2 per world, about 0.03 per life world, 0.05).
- **A colony is a neighbouring light that a civilisation settles, and the spread shows** (LB-9). A territory tint spreads from light to light on the galaxy map at the 0.1 Myr/s rung, and the home globe fills with settlements.
- **The quiet late universe gets per-galaxy beats** (LB-92): a galaxy goes dark, a galaxy's last habitable world, the biggest star dies. The idle tour also visits dying giants. Why: from 2,549 to 6,605 game-s nothing toasts, and no universe-wide last fires before 6,605 game-s.
- **Mass labels stretch; the physics stays** (LB-22). Labels stay true up to 1.5 solar masses and stretch above, so supernovae read 8 solar masses and remnants read realistic values.
- **Star pairs merge only when they meet almost at rest** (`GALAXY_A.starPass` 0.25, LB-100). Collisions fall from about half of star endings to 9-13%. The cost (x1.14-1.21 from 20 min, from about 26% more stars) is accepted for now, and a follow-up tunes the wind to win the speed back and probes black-hole capture. Why: the player kept losing the star they followed, and real stellar collisions are rare.

## 2026-11-22

- **No more behaviour switches.** New behaviour lands as the default, with no URL param and no code that keeps the old behaviour; if it is bad, the commit is reverted. Every old switch goes too: `cosmos=0` (the legacy universe), `galaxy=classic`, `halos`, `smbh`, `binaries`, `quasar` and `bhrule` (LB-94). Dev and test params stay. Owner: "don't do these adapters with url params, no need to add more code to cover old and new behavior, we can use commit new and revert if it's bad, otherwise big chance to leave some dead code and legacy approaches".
- **Real-time planets and metal-aware planets become the default** (LB-93), and their switches (`planets=forming`, `metals=planets`) are deleted.
- **The edge chevrons go:** the galaxy edge markers and the moon close-up's parent chevron (LB-95). Owner: they show something with no clue what, and vanish on zoom out.
- **Zoom is seamless for every body; the close-up mode goes** (LB-81). A body's look depends only on its size on screen: a dot, then a disc, then full detail, the same for planets, moons, stars, giants, white dwarfs, pulsars, black holes and rogues, selected or not. The Close-up button, the Enter ladder and the separate close-up mode are removed; Enter flies to the selected body and frames it. This replaces the LB-77 rule that Enter from the system view opens a star's close-up. Owner: "zooming to stars and other bodies should act the same way we zoom to planet - without any needs to "close up" button, I think we can remove it total and make it seamless". Built page-only in two steps: first the body at the screen centre, then every body above about 10 px, with about three detailed bodies per frame.
- **Colony ships travel at about 0.01 c, and a galaxy with spreading civilisations runs at about 0.1 Myr/s.** This replaces the 1 kyr/s galaxy rung of 2026-11-21; a star system with a civilisation stays at about 1 kyr/s and a civilisation world at about 1 yr/s. A galaxy-wide spread then takes 2 to 5 minutes on screen, and one hop 3 to 6 minutes in a system view. Waves nobody watches run on world-year timestamps. Why: the owner asked for whatever plays best and smoothest. At 1 kyr/s a galaxy crossing takes 3.6 to 8.6 hours; at 0.1 c a crossing is a second or two at cosmic speed and several hops fall inside one sim step. Numbers from seed 1, in docs/design/2026-11-22-swarm-audit.md.
- **Metals come early, through a prompt channel with tuned yields.** Each new star makes the metals of its unresolved massive siblings at birth (yield 0.016 of birth mass). Type Ia ejecta carry Z + 0.35(1 − Z), and half of each fresh yield mixes into nearby gas. New stars reach about 0.26 Z☉ at 5 to 10 sim-min and about solar at 30 to 40. Why: the game's biggest stars live about 17 times too long, so resolved supernovae alone leave the first 5 minutes pristine. Design: [emergent metals](design/2026-11-22-emergent-metals.md).
- **The metals tracer is on by default as soon as it lands.** It changes no sim result and costs about 1%. The metal-aware planet rule stays behind its switch until the owner has looked.
- **Giant planets get ten times more common per dex of metallicity** (β = 1).
- **The two bugs from the metals audit are fixed now, on their own re-pin:** pair deaths that create envelope mass (LB-75), and pair supernovae and binary Type Ia that skip galaxy A's wind (LB-76). The planet flips come later as a separate batch.
- **Close-ups for every body we can draw** (LB-77): stars and giants (with protostars and binary companions), white dwarfs and pulsars, black holes and rogue planets. You get into a star's close-up the same way as a planet's: Enter on a star goes to its system view, and Enter again (or the card's Close-up button) goes into the star itself. The close-ups use real sim data from the first build: spin, accretion and the young-star disc come from the sim, not from seeded stand-ins. A black hole is drawn realistically: a shadow with a photon ring that bends the background stars and, when it is feeding, a hot disc bent over and under the shadow, brighter on the side turning toward you.
- **Close-ups follow the map.** A star's close-up uses the same temperature as its map dot (mass m/12), so it matches the star you clicked; relabelling (LB-22) can move both together later. Rotation is shown with one speed-up for every star (one day becomes 2 s, with at least 2 s per turn), and the card gives the true period. Pulsars fade honestly: each beams only for about 10 game-s after it forms, old neutron stars become dim points on the map and in close-up, and the legend says so.
- **A universe is reproducible within one JavaScript engine.** Bun and Chrome round `exp`, `pow`, `sin`, `cos` and `log` differently in the last bits, so the same seed drifts apart between them. That is accepted rather than fixed, because reproducibility is for development and tests (LB-59).

## 2026-11-21

- **Old saves need no special care; they move to galaxy model A too.** A classic universe loaded under A explodes every white dwarf over A's cap in its first half-second (81 of 209 at 2 sim-hours, seed 2), and that is fine. Owner: "don't care about old saves, we developing it locally and nobody care of it, so it's ok use new Galaxy Model A". Old saves must still load (the fixture tests stay); a rough first load after a rules change is acceptable.
- **Galaxy model A is accepted, and the births gate is retired.** A passed every re-check except new stars born per 10-minute window, which missed at all three seeds. The base keeps destroying and re-forming its own stars early (seed 1, 60 to 180 min: 2,615 born and 2,301 destroyed, against A's 1,687 and 1,193, with both holding about 2,000 stars) and dissolves late, so it is not a fair baseline. A becomes the default in the physics batch, with today's model behind a switch. Report: [galaxy A re-gate](design/2026-11-21-galaxy-a-regate.md).
- **Share links are obsolete.** The Copy link button goes. Save files (export and import) replace it. Why: the owner said sharing links is "kinda obsolete".
- **Reproducibility is for development and tests.** The sim stays deterministic for goldens, exact resume and refactor safety. The live game may depend on where you look when that buys gameplay or speed, as long as a deterministic test mode exists.
- **Saves survive updates.** Old saves migrate and continue under the newer rules, and a welcome note says so. Re-pins become test-only.
- **Galaxy scale.** Each light is a representative star system for its region (about 10^8 stars; one map unit is about 30 to 70 pc). Galaxies are real. Colonies spread at real ship speeds, and a supernova harms only its own system. Neighbours add a regional hazard rate.
- **The clock follows what is alive at the focus.** Galaxies, young discs and simple life run at cosmic speed (about 1 Myr/s for a galaxy). A civilisation world in focus runs at about 1 year per second. A galaxy with spreading civilisations runs at about 1 kyr/s. The speed control multiplies this. Why: advisor finding that a zoom-only clock broke formation and life.
- **Saved civilisations wait; others decide.** Only saved civilisations slow to years per second and ask at a turning point. Other civilisations decide for themselves.
- **Life is common; minds are rarer.** Minds appear in about one big galaxy in two. Life is not scripted: it has no fixed earliest time and emerges from each world's history and the player's actions. Why: the owner wants some strategy in life, "but still it shouldn't be so deterministic".
- **Life and metals can be lost** to comets and meteorites, more often in young systems.
- **Planets form in real time.** They grow from a dust disc, cheaply, with a visible system timeline. They change through impacts, comets, climate drift, atmosphere loss and orbit shuffles.
- **Metals are emergent,** with no fixed earliest time, and enter in the physics batch.
- **Strategy.** The player picks and protects worlds, guides a civilisation and competes for the galaxy.
- **Powers are earned by discovery,** in tiers. Each power shows an exact preview. A universe where none is used plays as it does today.
- **Nudges.** Comet, shield, climate and inspire. Turn a realistic star into a supernova or a black hole. Add or remove rings through moons. Rings feed resource mining.
- **Economy.** Mining, storage and trade between systems. Shortages can cause conflict.
- **Civilisations are mostly peaceful.** The leader holds the most of the galaxy. Each has 3 to 6 turning points. The first appears about 30 to 45 minutes in, at 1x, zoomed out. Endings are self-made, cosmic, by another civilisation, or fading out. A dead civilisation becomes a story entry, with no fail screen.
- **Codex layout.** Bottom-left, as wide as the HUD, with icon tabs Saved, Story and Timeline. Your stars merges into Saved. The Notable tab goes.
- **Story and dev log.** Story holds firsts, events on saved bodies and rare big events. Everything else goes to a dev log behind `?debug`. Why: the owner found the UI overloaded.
- **Toasts and HUD.** Toasts only for firsts and saved bodies, and they are clickable. The HUD shows age, era and one focus line, with counts on hover, and no game name.
- **Saved kinds.** Stars and remnants (with new star portraits), planets and moons, galaxies and civilisations.
- **Screensaver.** Cosmic only by default. A setting also lets the idle view visit worlds and civilisations.
- **Galaxy A gate.** New stars born per 10-minute window must stay within plus or minus 20% of base. Totals may run higher. A keeps its stars while the base's galaxies dissolve.
- **Galaxy A late speed accepted.** The late run is 1.34 times slower after about 3 sim-hours, from crowded cores. Performance investigations follow every big addition. Owner: "Accept the cost and keep investigation agents finding what we can optimize and improve further after every next big addition."

## 2026-11-20

- **Galaxy model A, then B.** A gets a real dead-star cap, a sticky central hole and a fix for stars lost in cores. B adds sim-side galaxies, dwarfs and subhalos. Both are gated on three seeds, with a body cap of about 6,000. Option C is not needed. Why: galaxies were fragile and stars left them.
- **Default fate is endless, with a late story.** Late eras, "last" events and a slow dimming. Freeze gets a red fade and a real end. Why: the late universe empties and nothing pulls the viewer.
- **The idle director is on by default.** After about 30 s with no input, the HUD fades and the camera drifts to events. Any input returns control, and a setting turns it off. Why: the top play-test complaints.
- **Disc goal relaxed** to v/σ of at least 1.0, with at least 85% of stars orbiting one way in some galaxies (was 1.5 and 90%). Why: physics alone could not hold the stricter goal.
- **Spirals.** The owner chose self-made arms over an imposed spiral potential. When the particle budget blocked them, the owner chose a decorative glow, then arms from young stars. That was not feasible at step 0. Half the dark matter (M1) was not approved.
- **Galaxy edges.** A two-level edge with a soft fade, and members highlighted. Why: 90 to 99% of border stars are bound members.
- **Camera rule.** One shared fly-to: zoom out if the target is far, pan, then zoom in, always to the nearest image. Next lands at the family stop. Why: the owner wanted the camera to find things smoothly.
- **Gas clouds are not hoverable or selectable by default.** A setting makes them so.
- **Refactor.** main.ts is split into controllers, and no file may exceed about 500 lines. Why: main.ts had reached 3,400 lines.

## 2026-11-19

- **Look and layout (afternoon check-in).** Galaxies get one smooth outline each. Galaxy looks: a core with a fading disc, spirals, round ellipticals, dwarf satellites, barred spirals and rings, and mergers with tidal tails.
- **Looks before physics.** Look changes come first; each physics step must keep speed within about 10% of today.
- **Clouds.** A soft, see-through haze layer. Event clouds last a few seconds as a memory. Subtle by default, with a Clouds setting. (Later named Nebulae; Normal is the default.)
- **Cosmos.** Real expansion with a periodic box: no edge and no centre. Keep "click to begin", then a hot glow, the dark ages (real length, 40 to 70 game-s, but alive to watch) and first light.
- **Fate.** Realistic by default (Lambda), with a setting for Freeze, Crunch or Rip.
- **Black holes.** Quasar feedback instead of deleting mass.
- **Galaxy scale.** A local group of 3 to 6 big galaxies, with dwarfs and globulars.
- **Galaxy UX.** A galaxy card with history, galaxy log events, adopt and rename, and galaxy firsts. Extras: time-lapse, encounter forecasts, photo mode, cosmic calendar.
- **Planets on the map.** Tiny dim dots that orbit each star replace the big green ring.
- **The expanding universe is the default,** with `?cosmos=0` for the old one. The bigger box (about twice the area at the same density) is the default too. Why: 3 to 6 big galaxies, filaments and enough gas.
- **Gas supply is about 1:2.5 gas to dark matter,** fed as galaxies grow. Strict 1:5 was rejected because it gives about 0.2 times the stars.
- **Galaxies take a real shape from spin physics,** not a drawn glow.
- **Every star is named,** players can rename, and renaming adopts the star. Pairs are "Vela A/B" and planets "Vela b".
- **Black-hole rims are pale gold.**
- **Time scale.** One game minute is about 170 Myr, from star lifetimes. The first minute stays at 1x. Later stated as 2.78 Myr per second.
- **Autosave and "welcome back"** on reload. Later changed by the 2026-11-21 saves decision.
- **Binaries are on by default,** with a 15 / 50 / 35 split of regimes. `?binaries=0` restores single stars.
- **Stars stay free bodies.** A variant that stops stars being free bodies needs the owner's approval first.
- **Model use.** Opus runs the galaxy and cosmos physics probes; Haiku does the regular code edits, UI work and tests. Why: the owner approved a stronger model for subtle galaxy physics.

## 2026-11-18

- **Planet close-up.** Zoom straight from the system view into a planet or moon and see its surface. Why: life and civilisations should show on the world.
- **Faster-than-light travel is rare.** Civilisations travel slower than light. Rarely, one discovers faster travel, and others can steal it.
- **Comets** follow a seeded schedule, denser when the system is young.
- **Central black holes stop feeding at 10%.**
- **Birth-mass stars** with a 5 s protostar window, plus the vent cap, are the default. `?smbh=0&birthmass=0` is the old universe. Why: stars died in minutes under the old rule.
- **World C** (the density-matched bigger world) was chosen; the 2026-11-19 expanding box replaced it.
- **Determinism middle path.** Watching may add detail, and view-driven changes are recorded as step-stamped actions. Superseded on 2026-11-21.

## 2026-11-17

- **Realistic galaxy recipe,** with emergent physics first. A hybrid placement by rule is pre-approved if the emergent discs fail. Why: the owner picked a recipe that mirrors real galaxy formation.
- **Star contact size shrinks with age.** Full size until about 30 s, small after about 90 s. Why: planets need lasting hosts.
- **System scale.** Draw systems at real size, with orbits shrunk toward the stripping zone. No fake spacing and no repulsion. Why: stars appeared to fly through systems.
- **Sim speed target about 50x,** on the same exact seeded universe. No approximate fast-forward and no larger time step.
- **Good-enough tuning.** Lock a lenient configuration and move on; refine it once planets exist. Why: the disc tuning had stalled.
- **Phones are the deep backlog.** Desktop comes first.
- **First-minute UX.** The bang is a click, followed by a 350 ms gather. HUD debug lines sit behind a stats toggle. Star mass is shown in solar masses (m/12).

## 2026-11-16

- **The UI must be intuitive.** Every feature has a visible control, a legend entry and a first-time hint. Decorative visuals stay dim and distinct from real bodies. Why: the first build was keyboard-only, and the background looked like real stars.
- **Two audiences.** Second-screen watchers who want an ambient view, and players who adopt a universe and follow it.
- **Easter eggs.** Civilisation eggs, cosmic wonders, codes and endings. Visitors and oddities were declined.
