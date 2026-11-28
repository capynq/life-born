> Future feature description (2026-11-27, written by the integrator at the owner's request; not reviewed by the advisor and not measured). Task: LB-129. It is outside Milestone 1 (docs/milestone-1-playable.md). Numbers tagged [t] are starting values to tune, [c] are facts checked in the code at HEAD f9a5302, and [?] are things a designer must verify before a build.

# Comets and meteors you can watch fall

## 0. The owner's ask

"We should really draw comets and meteors as bodies, they can travel through star systems and in the end collide with any other body and we could see impact and consequences smoothly applied in real time, define level of details boundaries, and how much optimised we can draw them on galaxies and universe view, so it has predictable trajectory and doesn't consume much compute until we zoom in some star system and see how it really falls into something."

## 1. Where the game is today

- **Impacts are a pure schedule, and nothing is drawn falling** [c]. `src/features/planetSystems/bombard.ts` draws each rocky or icy planet's big hits from `hash32(seed, sysId, bin, ...)` (design 2026-11-24-bombardment.md). A hit flips climate bits on the `SystemRecord`, raises the `planetImpact` event and calls the life hook; the page shows the result. No body exists before the hit.
- **`Kind.Comet` is in the kind table with collision handlers, but nothing spawns one** [c] (`src/engine/kinds.ts`, `src/features/accretion.ts`, a draw case in `src/render/sceneBodies.ts` and `pick.ts`).
- **The hand delivers a comet** (LB-8) as a year-keyed command with a picture preview, again with no falling body.
- **A planet's change after a hit is gradual on the page** (LB-125), so "consequences smoothly applied" already has a place to land.

## 2. Recommendation: impactors on rails, not N-body bodies

Each impactor is a **record with an analytic path**, not a row in the body columns.

- The schedule already knows, ahead of time, which world is hit and in which year. For each scheduled hit the sim also draws the impactor's size class, its approach direction and its orbit type, all from the same hash. From those, the path is a closed-form Kepler arc about the host star (or a straight pass for an interstellar visitor) that ends at the target's position in the impact year.
- **Position is a pure function of the record and the world year.** Nothing integrates it, so it has a predictable trajectory, it always hits what the schedule says, and it costs nothing while nobody draws it.
- **No body column, no gravity work, no body cap.** `LIMITS` (6,000 bodies) and the body goldens are untouched.

**Rejected as the default: real `Kind.Comet` bodies in the N-body sim.** They would cost gravity and collision work in every system at once, compete for the body cap, miss their targets or hit the wrong ones, and make the impact schedule (and so life and civilisations) depend on chaotic orbits. A later stage may promote one impactor to a real body for a special event, but the feature does not need it.

## 3. What flies, and what it can hit

| Class | Source | Targets | How often it is shown |
|---|---|---|---|
| **Big impactors** (the schedule's tier 3 and 4, 100 km and up) | Today's schedule, unchanged in rate | Rocky and icy planets, as today | Every one: these change worlds |
| **Mid impactors** (10 km class, the schedule's F2 rate) | A new draw on the same schedule; no climate bits | Rocky and icy planets, moons | In the system view and close-up of the system you are in |
| **Giant and star hits** | A new draw per system and bin | Gas giants (a dark scar that fades), the star (a sungrazer that never arrives) | As mid impactors; no consequence beyond the picture |
| **Interstellar visitors** | A rare draw per system and bin (about one visible pass per system per few game-minutes [t]) | Almost always nothing: a hyperbolic pass through the system. A hit is a big-impactor row that happens to carry this source | In the system view; named in the card as a visitor |
| **Your comet** (the hand's power) | The existing command | The world you chose | Always, with its path drawn from the moment you commit |
| **Meteors** (small, page only) | Page-side seeded sparkle near a world in a shower bin | None: they burn up | Close-up only, dim, in line with "decorative visuals stay dim" |

A shield (the hand's power) turns a big impactor's last leg into a visible deflection: the same path, bent past the world.

"Any other body" in the owner's words is covered by planets, moons, giants and the star. Black holes, white dwarfs and neutron stars as targets are left out of the first build; a visitor swallowed by a hole can come later as a picture.

## 4. Time: the hard part

One sim step is 92.6 kyr and the default clock runs 2.8 Myr a second, while a comet's fall through a system takes years. So the approach is shown by the **world year**, and the clock decides what you see:

- **Orbits band (3 months to 5 years a second):** the true path at true speed. A long-period comet takes tens of seconds to cross the system.
- **Peoples band (10 to 500 years a second):** the true path, fast: a streak of one to a few seconds.
- **Stars and Galaxies bands:** the fall is far shorter than a frame. The page plays the **last leg as a fixed short film** (about 1.5 wall seconds [t]) that ends on the frame the hit lands, starting early because the schedule is known in advance. It is a time-lapse of a real path, not an invented one, and the card says so.
- **The hold.** A big impactor due on the world you have selected or watch may hold the clock in the Orbits or Peoples band for its last leg, through the same hold that slows the clock for a civilisation (LB-128, `PaceControl`); any pick releases it. This is the piece that makes "see how it really falls" work without the player hunting for the right stop.

The sim needs the hit's year to finer than a step for this [?]: today a hit is keyed by its bin (1 game-s). The design must say how a year inside the bin is drawn, and whether the consequence still lands at the bin's step.

## 5. Levels of detail

The rule: **no per-impactor work unless you are inside its system.**

| Level | View | What is drawn | Cost bound |
|---|---|---|---|
| L0 | Universe and galaxy map | Nothing per impactor. A system in a shower keeps today's shower mark, if any. A big hit on a world with life or a civilisation may flash one dim pixel at the star | No loop over impactors exists at this zoom: 0 ms. A test asserts the impactor code is not called below the system zoom |
| L1 | A star's neighbourhood (the system is a few pixels) | Only for the selected or followed system: a one-pixel streak for a big impactor in its last leg | At most 1 system, at most 4 impactors [t] |
| L2 | System view | Every impactor of this system inside the look-ahead window: a 2 to 3 px head, a tail pointing away from the star, and for big ones a dotted predicted path to the target's future position. Selectable: the card says what it is, where it came from, what it will hit and when | At most 32 drawn [t]; under 0.2 ms a frame [t]; positions from the closed form, no per-frame allocation |
| L3 | Planet or moon close-up | The approach in the sky, the entry streak, a flash, a plume or crater on the globe at the true impact point, then the consequences: oceans, ice, atmosphere and life through the gradual planet change; on a home world, scars on the countries around the site and cities lost | One impact film at a time; the globe work reuses the gradual-change path |

**Look-ahead window:** the impactors of a system are those whose hit falls within the next W years, where W is the larger of the real fall time and what the current clock covers in about 10 wall seconds [t]. The page asks for them only for the system it is in, as it already asks for one watched world (`watchWorld`).

## 6. Consequences in real time

- **The world:** today's climate bits and the gradual change (LB-125), started at the hit and centred on the impact point, so the change spreads from where it struck.
- **Life:** today's `noteImpact` hook, unchanged.
- **Civilisations:** today's cover hit, unchanged. On the world model (LB-124), the struck region and its neighbours take devastation and lose cities; this is the "land changes" job the world sim still owes (world design 3.4).
- **The page never decides an outcome.** It draws what the sim's record says, so watching does not change the universe.
- **No story-log rows per comet** ("logic over story log"): a big hit on a living world keeps today's event; the rest is seen, not listed.

## 7. Affected logic

Sim (a rules bump; body goldens must not move):
- `src/features/planetSystems/bombard.ts`, `events.ts`, `record.ts`, `types.ts`, `shields.ts`: the impactor row per scheduled hit (size class, source, approach, orbit elements, impact year, impact point on the target), the new mid, giant, star and visitor draws, and the deflection.
- `src/features/hand`: your comet becomes an impactor row at commit time.
- `src/features/life`, `src/features/civs`, `src/features/worlds`: read the impact point; worlds gain devastation by region.
- `src/worker/protocol.ts`, `frameData.ts`, `client.ts`: an impactor table for the one system the page is in, on request, like `worldDetail`.
- `src/save/format.ts`: rules version, save-components pins. The row is derived from the schedule, so only what the hand added needs saving [?].

Page:
- `src/systems`: the pure path (Kepler arc from elements, position at a year), shared by sim tests and the page. The planets' own positions at a given year must be the same function on both sides, or the comet ends beside its target [?].
- `src/render/sceneBodies.ts`, `pick.ts`, the close-up (`closeSceneDraw.ts`, the globe): heads, tails, predicted paths, the impact film.
- `src/app`: one owner of "which system's impactors are requested" (next to the world watch), the hold through `PaceControl`, selection of an impactor, `NextWorld` and the tour may visit a coming big hit.
- `src/ui`: the impactor card, the legend, a `[?]` guide step, the shield's deflection picture, the hand's preview showing the path.

Tools: a lab page (`lab=impacts` [t]) that plays one system's schedule at any clock, before anything reaches the game.

## 8. Acceptance criteria

1. **Determinism.** With the feature on, `bodyStateHash`, the LONG body pins and the life, civilisation and hand digests are unchanged, apart from pins moved on purpose and listed. An impactor's path is the same in bun and in the page for the same record and year, to within a pixel at system zoom.
2. **It hits.** For 1,000 scheduled hits over seeds 1 to 3, the drawn path's last position is within 1 px of the target's drawn position at the hit, at every clock stop [t].
3. **Cost, sim.** A `speedLock` run with a noise pair: every 10-minute window within 2% of base [t] (the house rule is 10%).
4. **Cost, page.** Universe and galaxy views: no impactor code runs (asserted by a test and a profile). System view with 32 impactors: under 0.2 ms a frame added. Close-up impact film: no frame over the display interval on the owner's machine.
5. **Levels of detail.** Screenshots of the same big hit at L0, L1, L2 and L3, and a zoom from the galaxy into the falling comet with no pop: each level adds detail to the same object.
6. **Seen at every clock.** A filmstrip of one big hit in each band: the true fall in Orbits, the streak in Peoples, the last-leg film in Stars and Galaxies. The hold engages for the selected world and one click releases it.
7. **Consequences.** After a tier 3 hit on an ocean world in close-up, the change starts at the impact point and finishes through the gradual path; life and the civilisation show today's results; on a home world the struck region's cities are lost.
8. **Readable without text.** A player who reads nothing can tell from the system view which world is about to be hit, and from the close-up that it was.
9. **Shield and your comet.** A shielded hit shows a deflection; your comet shows its path from the moment you commit, and lands on the frame the preview promised.
10. **No clutter.** Decorative meteors are dimmer than any real impactor and cannot be selected.

## 9. Build stages

| Stage | Contents | Gate |
|---|---|---|
| C1 | The pure path model and the lab page | Criteria 1 (path) and 2 in the lab |
| C2 | Sim: the impactor row on scheduled hits, the table for one system, the rules bump | Criteria 1 and 3 |
| C3 | System view: heads, tails, predicted paths, the card | Criteria 4, 5 (L0 to L2), 8 |
| C4 | Close-up: the impact film, the impact point, consequences from that point; the hold | Criteria 6, 7 |
| C5 | Mid impactors, giant and star hits, interstellar visitors, meteors | Criteria 4 and 10 again |
| C6 | The hand: your comet's path, the shield's deflection | Criterion 9 |

## 10. The owner's answers (2026-11-27, docs/decisions.md)

1. **Rails, if a zoomed-in comet is a partly detailed body.** So L3 gains a comet close-up: selecting or zooming into an impactor shows a nucleus with a seeded shape and shading, a coma that grows as it nears the star and a tail that points away from it, by the same size rule as other bodies (dot, then disc, then surface). This is a new acceptance criterion: a zoom ladder of one comet from a 1 px streak to a detailed body with no pop.
2. **One automatic slow-down, then hands off.** When a big impactor nears the world you have selected or watch, the clock slows once, far enough to see the fall and the impact in real time. The game then leaves the clock where it is; the player speeds it up. This replaces section 4's "returns to your pick" and the last-leg film for the selected world; the film remains only for hits you are not looking at, if it is kept at all (a designer's call, since a film of a real path is still real).
3. **Lively, and nothing fake.** Section 3's page-only meteors are dropped. Every comet and meteor drawn is a sim record with a path and an end, so the mid impactors, giant and star hits and visitors of section 3 carry the liveliness, and their rates are tuned for a system that visibly has traffic. Criterion 10 becomes: nothing drawn that the sim does not hold.
   - **Built things follow the same rule.** Satellites, megastructures and smaller structures appear around a world or star when a civilisation has really built them (the world sim's spaceports and the energy ladder, W5), and never as decoration. That work belongs to the world sim's W5, not to this feature; this feature only shares the level-of-detail rule (nothing per object outside the system you are in).

**Confirmed 2026-11-28:** the clock slows once, and only if the player's clock was not already slow enough to watch the impact; after that the game does nothing with the clock.
