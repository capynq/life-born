> Advisory report (2026-11-21): core loop, progression and player interventions. Its figures are advisor estimates that need checking in the game. Paths like `tmp/...` name job scratch files that are not in the repo.

# Life-Born: from screensaver to game (design proposal)

Status: proposal, read-only review at HEAD 9f291aa. Nothing in the repo was changed.
Sources read: `CLAUDE.md`; `src/ui/help.ts` (`src/ui/helpData.ts` is a second copy, not checked for drift); `src/engine/commands.ts`; `src/engine/region.ts` (lines 280-370); `src/engine/snapshot.ts`; `src/save/format.ts`; `src/features/fate.ts`; `src/ui/fate.ts`; `src/features/planetSystems/types.ts` and `record.ts`; `src/ui/planetStrip.ts`; `src/ui/hud.ts` (ERA_NAMES); the three play-test findings files.

---

## 0. What the play-tests say that is now stale

The play-tests ran on c0d5e2c, several commits before HEAD. Check each item before acting on it.

| Item in play-test | State at HEAD | Evidence |
|---|---|---|
| No idle director or tour (W-5, N-40) | Shipped: 30 s idle tour of galaxies and habitable worlds | `help.ts` "Idle" row; `src/app/galaxyTourWiring.ts`, `nextWorld.ts` |
| No start-here block (X-30, W-23) | Shipped: `START_HERE` with six keys, plus "Expand all" | `help.ts` |
| No way to find galaxies (W-26) | Shipped: `G` galaxy finder | `help.ts`; `src/app/galaxyFinder.ts` |
| Esc does not close the calendar (W-22) | Shipped: calendar is in the Esc stack | `help.ts` Esc row |
| Fate finales and countdown unclear (W-11, W-14) | Largely shipped: finales, end cards, skip, a fate clock and promise | commits 8e6dad3, e2216d7; `src/ui/fateClock.ts`, `fatePromise.ts`; `src/app/finaleController.ts` |
| Photo mode not wired (X-29) | Still open: `src/ui/photoMode.ts` exists but no key is listed in `help.ts` | `help.ts` |
| No codex, no Places panel (X-20, X-31) | Still open: no codex or places code in `src/ui` or `src/app` | grep |
| ERA stuck at WORLDS (W-3, X-26) | Still open: `ERA_NAMES` in `hud.ts` is DARK AGES, FIRST STARS, GALAXIES, WORLDS, and nothing after WORLDS | `src/ui/hud.ts` line 85 |
| No life (N-32, X-3) | Still open | no biosphere code |
| Realistic fate "never ends" | Still true (tip text in `src/ui/fate.ts`) | `fate.ts` line 15 |
| Same seed gives a different universe (W-18) | Unverified at HEAD. Matters for any replay promise (section 4) | re-run needed |
| Habitable worlds all about -30 C (X-4) | Unverified at HEAD | re-run needed |

So the diagnosis below is about what is left, not the whole list.

---

## 1. Diagnosis: why it still feels like a screensaver

The game now has good watching tools: a tour, a finder, a calendar, finales and a welcome-back card. What is missing is a question, a lever and a progress signal.

1. **The player has no causal power.** `CommandMap` (`src/engine/commands.ts`) contains one command, `bang`. Select, follow, rename and camera are page-side. Nothing the player does changes what happens in the sim. The universe is a film with a good camera.
2. **There is no open question.** The only long-term question is the fate, which is chosen at the start. The default fate never ends, so there is no "will this become something?"
3. **The late universe is still dead air.** The camera-framing problem (N-20, W-1) is the most serious gap. The ERA label stops at WORLDS (W-3). Star count is flat or falling after about 15 Gyr (W-2). The log is a failure list (W-4, X-25).
4. **The title promise is not kept.** The game is called Life-Born and there is no life. Habitable is a label (X-3). The best moment, a globe with oceans and forests (N-28, N-29), is also where the game stops.
5. **Nothing is collected.** No codex, no list of firsts, no Places panel (X-20, X-31, W-40). The calendar shows only the early history (W-27).
6. **Time has no plan.** Speed is a dial. The default fate has no end to look forward to.

Fixing 1, 4 and 5 gives the game a verb, a goal and a reward. Fixing 3 keeps the late game watchable while those arrive.

---

## 2. Core loop options

Each option is judged by what the player does at minute 1, 10 and 60 of a fresh universe, and by the sim work it needs. All three must be relaxing, observation-first, realism-minded, free of combat, and free of punishing fail-states.

### Option A: Naturalist (discover, document, collect)

The player watches, notices things, and records them in a codex. Rare sightings are the hook: a neutron star that collapsed into a black hole, a binary with a habitable world, the first world to show life. Each entry is a real fact with a plain note on why it is rare.

- Minute 1: a first-light card asks "Find your first star". The codex has three empty slots, and the first star or first habitable world fills one.
- Minute 10: 10-15 entries. A rare-sighting card appears for a neutron star that collapsed into a black hole. The Places panel gives fly-to for each entry.
- Minute 60: 40-60 entries across galaxies, stars, worlds and, later, life. The player can say "I have seen a white dwarf that is also a nova" and fly there.

Fit: the best match for observation-first play. It reuses the log, calendar, finder and close-ups that already exist, and it answers the playtests' "no codex" and "nothing to do" directly. Weakness: a checklist with no verb.

### Option B: Gardener (gentle nudges with costs)

The player has a small, finite set of nudges that change the sim. Examples: deliver a comet of water and organics to a star's habitable zone; shift one planet's orbit toward the habitable band; thin out an impactor stream around a young world. Each nudge is a recorded command.

- Minute 1: the first nudge is unlocked by a habitable world surveyed. The card shows the nudge, its cost and what it will do.
- Minute 10: a comet is delivered to a warm world. The preview said "water and organics: a small boost". The log says what happened and why.
- Minute 60: several nudges are spent. The player goes back to see what each one did.

Fit: the smallest step that makes the player cause something. Weakness: without a clear budget and a visible preview, it becomes "play god".

### Option C: Steward (guide one lineage to a spacefaring civilisation)

The player picks one habitable world and guides its biosphere from first life to complex life, then to intelligence, then to a space-faring civilisation. The owner named this as the next arc.

- Minute 1: one world is "yours". Its biosphere is a simple ladder: none, chemistry, microbes, complex.
- Minute 10: microbes appear in the close-up, and the next rung says what it is waiting for.
- Minute 60: two or three rungs seen. The rungs are Gyr-scale, so this is a story over several sessions.

Fit: the richest long-term fantasy and the one the owner asked for. Weakness: it is the hardest to keep realistic. Colonisation and civilisation need sim support that does not exist, and they invite fail-states the brief rules out. It should wait until life is real.

### Recommendation

**Naturalist as the spine, Gardener as the first verb, Steward as the late arc.**

- The naturalist loop works with existing features and needs little sim work. It answers the main playtest complaint: "nothing to do".
- The gardener verb is the smallest real lever. It can reuse the record-mutation pattern the sim already has (section 4).
- The steward arc needs life first. Building it before life exists would repeat today's mistake, a promise with nothing behind it.

---

## 3. Progression and goals

### Soft goals and milestones

Goals are visible, optional and tied to real science. They are unlocked by watching, not by timers.

- Firsts: first star, first galaxy, first habitable world, first pulsar, first black hole, first life (later).
- Collections: six kinds of stellar remnant, four galaxy shapes or states, ten habitable worlds surveyed.

### Unlocks: verbs earned by understanding

| Unlock | Earned by | Gives |
|---|---|---|
| Places panel (fly-to) | 5 codex entries | Fly to any entry |
| Photo mode key | 20 entries | Wires up `src/ui/photoMode.ts`, already built |
| Deliver a comet | First habitable world surveyed | One comet nudge |
| Shift an orbit | A frost-line world seen | One orbit nudge, costs more |
| Clear the way | A planet hit by a large impact | Remove a local impactor stream |
| Lineage view | First life seen | The steward ladder for one world |

The nudge budget is **Seed** (placeholder name). It is earned from codex entries, not from time, so the player is rewarded for looking. Seed is never lost, so there is no failure state. The budget is page state. The sim does not enforce it, so the sim's replay stays exact (section 4).

### Eras as visible progress

ERA already has four stages, and the list ends at WORLDS. Add stages after WORLDS, keyed to the stellar census, not clock time:

| Era | Trigger | What the player sees |
|---|---|---|
| Peak birth | Star-birth rate near its maximum | Calendar tick "peak star birth" |
| Waning | Star-birth rate falling for 1 Gyr | Calm card; merges slow |
| Living | First biosphere stage on any world | Greening, LIFE line, HUD counter |
| Long dim | Dead stars outnumber living ones | Quiet, slow card |

This answers W-3, X-26 and W-2. Eras give the cheapest sense of passing time.

### Achievements that teach the science

Each one is a short line that explains a real fact the player has seen:

- "Water needs a narrow band": find a warm world, and count how few there are.
- "Too young to be alive": see a world form before enough heavy elements exist, so it cannot host life.
- "Short lives, long shadows": a massive star dies before its neighbour's planets form.
- "Lost in a crowd": a galaxy merge, with the count falling.

### Per-universe stories worth sharing

The end card becomes a chronicle: seed name, fate, three notable firsts, the best world's biosphere stage, and one line on how it ended. Chronicle lines must come from sim events (the event feed), not page galaxy identities, because galaxy identity can depend on speed (CLAUDE.md).

### How "logical evolution" becomes visible

Life follows a causal ladder, and each rung is shown:

1. **Chemistry.** A rocky world in the habitable band with liquid water. A faint "chemistry" tag on the card.
2. **Microbes.** Liquid water kept for about a Gyr. Greening on the globe, a LIFE line.
3. **Oxygen.** Microbes slowly change the air. A changed atmosphere tint and a card line.
4. **Complex life.** Needs a long, stable star. Massive stars die in Myr, so their worlds never get here. Shown as a stage with the reason.
5. **Intelligence and spaceflight (steward arc).** Rare, gated by time and by the biosphere's history.

Every rung also has a sterilising cause (supernova, flare, impact, the star brightening). These are narrative events. They do not end the game.

Pacing: 1 game-second is about 2.75 Myr, so about 6 game-minutes per Gyr (newcomer findings). A 3-4 Gyr ladder takes about 20 real minutes at 1x and about 2 at 16x.

---

## 4. Interventions, grounded

### How planets exist in the sim today

- A planet is a seeded specification, not an integrated body. `planetsOf` (`src/features/planetSystems/record.ts`) calls `systemOfStar(region.seed, sysId)` to get the planets of a star.
- Each star's sim-side state is a `SystemRecord` (`types.ts`): `mask` (lost planets), `cut`, `rogueIdx`, and optional `hidden`, `scorchedAt` and `guard`.
- `PlanetState` values (temperature, class, habitable-zone flag) are derived in `src/systems` (`classify.ts`) from the seeded spec. The habitability predicate is `isHabitable` in `src/render/planetOverlay.ts`. None of these are stored in the sim.
- The sim already changes planet systems through record helpers: `hideOrbits`, `markScorched`, `retireSystem`, and `isLost`. Events such as `planetStripped` and `rogueAbsorbed` feed the log.

Consequences:

- A nudge that moves a planet's orbit is not a force on a body. It is a new record field that the seeded spec reads. That is new sim work, not a one-line change. The same applies to a comet, which must be a record rule, not a body.
- "Real N-body chaos" from a nudge is not available. The honest version is a deterministic rule: a shift past a threshold moves a planet out of or into the band, and that is shown.
- Life state is a new per-star or per-planet record. It can live in a new component (`region.components`), which the snapshot saves, and it should not touch `bodyStateHash`, which covers body columns only. Verify this against the goldens before claiming it is hash-neutral.

### How commands work today

- `Region.enqueue(command)` stamps the command with the current step (`this.steps`) and pushes it to `pending`.
- `applyDueCommands` (`region.ts` line 351) runs due commands in step order, appends each to `commandLog`, and calls the handler registered by its feature.
- `snapshot()` saves `commandLog` and `pending` (`region.ts` lines 289-310). The save record (`src/save/format.ts`) holds the whole snapshot.
- So a player action is replayable within a save: the page sends a command, the sim stamps it, the handler applies it, and the log keeps it. The wall-clock time of arrival affects only which step it lands on in a live run, and that step is recorded.

### Sharing

- The "Copy link" link carries seed and options, not the command log. Once a player intervenes, a seed link no longer reproduces the universe.
- Fix: put the command list into the link (commands are few: tens at most) or share the save. Either way the chronicle must say which.
- W-18 (same seed, different universe, reported by the watcher) must be resolved, or checked as fixed at HEAD, before any replay claim is made.

### Rules for every new command

1. Add a `CommandMap` entry and a feature `commands` handler. The page never mutates sim state.
2. Any randomness uses `Rng` seeded from the world seed and the step. No `Math.random`, no wall-clock time.
3. Each new behaviour sits behind a `UniverseOptions` switch. The switch-off path stays bit-identical (CLAUDE.md).
4. The option stays out of `universeKey` while it is at its old default.
5. Budgets (Seed) are page-side checks before sending. The sim accepts any valid command, so replay does not depend on the budget.

### Candidate interventions (with previews and caps)

Every nudge shows its outcome before the player commits. The rule is a deterministic threshold, so the preview is exact. This is the fix for the "no punishing" brief: no nudge can delete a world.

| Intervention | Mechanism | Cost | Preview shows | Cap |
|---|---|---|---|---|
| Deliver a comet | Record rule: organics and water added to a planet in the band | 1 Seed, per-star cooldown | "water and organics: small boost" or "scorched surface" | Cannot remove a planet; worst case is a scorched marker |
| Shift an orbit | Record field that moves a planet's orbit across a band edge | 3 Seed | New band status | Small shifts only; cannot push a world out of the system |
| Clear the way | Record rule: lower impact rate near a world for N Gyr | 2 Seed | "fewer impacts for N Gyr" | Local, temporary |
| Plant a giant | Record: add an outer giant to a system with material | 10 Seed | "inner worlds shielded" | Rare; one per system |

Excluded on purpose:

- **No extinction verb.** Life ends only by real causes: a supernova, a flare, an impact, or a star brightening.
- **No direct creation of life.** Only chemistry is delivered. Life must arise from the local ladder.
- **No star editing.** Stars keep their mass and lifetime.
- **No mass creation** beyond the comet's stated size.

### Observation tools (free)

Name, pin, photo mode, the finder and the Places panel stay free. They are the naturalist's everyday verbs.

---

## 5. Determinism, saves and re-pins

- Put all result-changing work behind one switch, `UniverseOptions` plus a URL param. `?cosmos=0` and the default stay bit-identical.
- Start with hash-neutral steps. Life state in a new component does not touch `bodyStateHash`, so Phase 2's first step needs no re-pin, if the goldens agree. Confirm by running the golden tests before and after.
- Group every result-changing step (nudges, any change to planet records that affects hashed state) into one re-pin, and list every changed golden with its old and new value.
- A re-pin resets every save and saved name. Tell the owner before it happens.
- Budget for at most two re-pins across the whole plan.

---

## 6. Reference designs

Analysis only. The game must stay original.

**Outer Wilds (Mobius Digital).** Learn: understanding is the progression. Knowledge unlocks places, and the journal records what you have learned. The codex should work this way: entries are facts seen, and they unlock tools. Avoid: its tight single-loop story, which an open sandbox cannot copy.

**Spore (Maxis).** Learn: one continuous scale ladder, with a clear card at each stage. Life-Born's zoom and calendar already do this. Avoid: stages that feel like unrelated minigames. Keep life in one continuous simulation.

**Universe Sandbox (Giant Thunder Studios).** Learn: real physics and time controls as the core toy; the scale and speed UI is a model. Avoid: no goal. It is the screensaver problem in its purest form.

**Kerbal Space Program (Squad).** Learn: a visible budget (delta-v) and orbits understood by doing. The Seed budget and its previews echo this. Avoid: punishing fail-states and fiddly UI. The previews in section 4 exist so a bad click cannot destroy a world.

**Stellaris (Paradox Interactive).** Learn: discovery opens a long story, and the event log narrates it. Avoid: the endless late game where nothing new arrives, which is W-2 in another form. The steward arc needs an end-state or a reason to stop.

**Townscaper (Oskar Stalberg).** Learn: a relaxing sandbox can produce rich results with almost no UI and no fail-states. This is the tone benchmark. Avoid: having no goal. Life-Born needs the codex to turn a toy into a game.

---

## 7. Phased roadmap

Each phase has one player-visible payoff. Only Phase 1 is free of sim change. Phases 2 and 3 each carry at most one re-pin.

### Phase 1: Reasons to look (page-side, no sim change)

- Codex page with the discoveries already recorded in the calendar and the event log. Places panel with fly-to (X-20, X-31).
- Photo mode key (X-29): the module exists.
- ERA stages after WORLDS (section 3), so late time has a name.
- Coalesced loss rows in the log (N-35, X-25, W-4) and late firsts and lasts (W-40, W-27).
- Context-aware tips (N-9) and a fix for the framing when no galaxies are on screen (N-20, W-1), since the idle tour does not fix the fixed-camera problem alone.

Payoff: the late universe is watchable and collectable, and there is a list to find things on.

### Phase 2: Life, first tier (sim-side state, hash-neutral if goldens agree)

- A biosphere stage per habitable planet, in a new component: chemistry, then microbes.
- Fix the habitable band if it is about -30 C at HEAD (X-4): widen it, or split "cold but possible" from "habitable", so N picks worlds that can live.
- Greening in the close-up, a LIFE line on the card, a HUD counter, the "Living" era.
- Codex entry for the first life seen.

Payoff: the title's promise is kept. Life appears on the best globes.

### Phase 3: Gardener verbs (sim commands, switch-gated, one re-pin)

- Seed budget earned from codex entries (page-side).
- Three commands: deliver a comet, shift an orbit, clear the way (section 4), each with a preview.
- Each command is logged and shown as "your comet" in the card's story line.
- Command list included in the share link, or the share is a save.
- The one re-pin for this phase, listed in full.

Payoff: the first moment the player causes something, with the reason and the result visible.

### Phase 4: Long life (sim, switch-gated)

- Complex life needs a long, stable star. Oxygen changes the atmosphere.
- Sterilising causes shown as narrative, not failure.
- Life codex: a plain-language card per stage. Achievements that teach science.

Payoff: a history of one world the player can read end to end, with a reason at each step.

### Phase 5: Steward arc (optional, late)

- One chosen lineage climbs to intelligence, shown as a rare sighting. Civilisation stays a signal, not a simulated society, unless the owner decides otherwise.
- Colonies stay out of scope unless the owner asks: they are the largest scope risk.
- The end card becomes the full chronicle.

Payoff: one world's story from dust to a signal, shareable as a seed plus its commands.

---

## 8. Risks and open questions for the owner

- **Scope.** Phase 5 is large. Do not start it before Phase 4 is accepted.
- **Realism.** Each limit (habitable band, stellar lifetime, sterilising causes) must be explained in the codex, so realism is a feature.
- **Pacing.** A Gyr-scale ladder is slow at 1x. Test at 1x and 16x; show the stage as a timeline so the wait is visible.
- **Replay.** Replay promises depend on W-18 being fixed. Check it first.
- **Saves.** Up to two re-pins reset saves. Accept that, or ask for a migration path, which is its own task.
- **Performance.** Life and nudges add sim work. CLAUDE.md asks each time window to stay within about 10% of today's speed. Measure before Phase 2 ships.
- **Name of the currency.** "Seed" is a placeholder; the owner should choose the word.
- **Habitable band.** The -30 C finding (X-4) needs checking at HEAD before Phase 2 is designed.

---

## 9. Summary

Naturalist spine, Gardener verbs, Steward arc. Phase 1 is page-side and gives reasons to look. Phase 2 adds life as sim-side state. Phase 3 adds nudges with previews behind a switch. The rest of the roadmap is conditional on those landing.
