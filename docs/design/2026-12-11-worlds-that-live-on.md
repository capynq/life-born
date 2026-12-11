> Design note for the owner (2026-12-11, written by the integrator with the advisor; LB-132). Nothing here is built. Facts tagged [c] were checked in the code at e89e01f, [m] were measured earlier (LB-124 notes), [t] are starting values to tune.

# Worlds that live on: land that follows the planet, and a world after its people

> **Answered by the owner on 2026-12-11** (`docs/decisions.md`): 1 yes; 2 yes; 3 **realistic** ruins (about a million years), against the default below, so sections 3.2 and 6 read with short-lived ruins: a second people almost never finds any, the "built over" link is rare, and what carries over is the land and the world's one history. The "one big galaxy in two" target is dropped.

## 0. Three answers wanted (short replies are enough)

| # | Question | Default if you say nothing | The other choice |
|---|---|---|---|
| 1 | **Is this the right reading of "fully simulated, even after it dies and reborn"?** A world is one lasting place. Its land follows the planet, its ruins stay and wear away, and a later people on the same world finds them and builds over them. | Yes | Narrower: only the land follows the planet; ended worlds stay frozen records |
| 2 | **When a people ends by its own hand or fades, do minds fall back so a second people can rise there by itself?** Today they cannot: see 1.3. | Yes: minds fall one rung, and the life ladder climbs again at its usual odds. Measured: at most 15 to 21 more peoples in a universe by 120 game-min (16 to 23% more), a new people about 3 minutes later on land, about 9 minutes under ice at 6-in-10 odds | No: a second people needs a catastrophe first (a lethal strike or a lost habitable spell), as today |
| 3 | **How long do ruins last?** | Stretched, like star lifetimes: half gone in about 1 Gyr on a living wet world (about 6 minutes at the default clock); on dry, frozen and airless worlds they do not wear | Realistic: gone in about a million years, so a second people almost never finds any |

Question 2 raises the number of civilisations in a universe; section 5 has the measurement.

## 1. What is wrong today

### 1.1 The land is fixed at the founding [c]

- A planet's class is not stored. It is derived on demand from the planet, the host star's light, the impact traits (wet, bare) and the hand's climate steps (`planetStateFor`, `effectivePlanet`).
- A home world's record captures a **land key** once, at the founding (`landKeyOf` in `src/features/worlds/script.ts`): class, wet, bare, a 5 K temperature bucket, under ice. Nothing ever writes the key again, and nothing compares it with the planet.
- So after a warmer or cooler step, a strike, or the star's ageing, the sim's countries live on the founding land while the page draws today's surface under them.
- Measured on 2026-12-11, seeds 1 to 3 at 120 game-min with no player: 3 of 17, 11 of 23 and 7 of 21 live worlds no longer match their founding key, always by the temperature bucket only (the star's ageing). Of ended worlds 36 of 54, 36 of 64 and 44 of 63 no longer match, and on those the class itself often changed. An ended world has typically been dead for 3.5 to 4 Gyr.

### 1.2 An ended world is a frozen record [c]

- A record is keyed by its civilisation, not by its world. When the civilisation ends, the record drops its people, keeps borders, cities, ruins and the log, and never changes again. 64 are kept.
- A civilisation that loses its birth world and later returns to it (the powers design) does not reopen the record. The world stays frozen while its people live on it again.
- A snapshot stores no land key, so a past map is drawn on today's land.

### 1.3 A second people cannot rise by itself [c]

- A founding is triggered when a world's life rises to minds from below (`lifeRose`, `src/features/civs/hooks.ts`).
- Nothing lowers the life entry when a civilisation ends. The world stays at "minds" with nobody on it, so the trigger never fires again. Rebirth happens today only after a lethal strike or a lost habitable spell knocks life down first.
- Measured: 1 to 3 worlds a seed had a second people (7 in all, among 73 to 94 home peoples a seed), every one after an impact, 0.65 to 5.8 Gyr after the first people ended.
- When it does happen, the new civilisation gets a new, empty record. Nothing looks up the old one: the ruins of the first people are in another record, and the two are never drawn together.

## 2. The proposal in one picture

```
  one PLACE per world (star system + planet)
  ┌──────────────────────────────────────────────────────────────┐
  │ land      follows the planet: rebuilt when the key changes   │
  │ ruins     every city that died here, from any people; wear   │
  │           away, drown, freeze, are hit, are built over       │
  │ history   one log and one strip for the whole world          │
  │ peoples   first people ──ended──   second people ──living──  │
  │           (borders, cities, wars: only while they live)      │
  └──────────────────────────────────────────────────────────────┘
```

A world keeps one record for as long as it matters. Peoples come and go inside it.

## 3. The rules

### 3.1 Land follows the planet (slice A)

- **One path.** Any change of the land key is a full rebuild of the land, in the four slices the founding already uses (about 5.5 ms in all [m], one slice a step). The earlier design's separate "temperature band" shortcut was never built and is dropped.
- **When it is noticed.** At once after the player's climate step or a strike that flips wet or bare. For the star's ageing, each record is checked every 300 steps (10 game-s), staggered.
- **It enters the world's history as a dated row,** in the same queue as the civilisation's own rows, and is applied when that world's ticks reach that year. This keeps the result the same whether or not the world is watched (unwatched worlds run behind).
- **What moves.** Region shapes do not change: they come from the seed alone [c]. What changes is how much of each region can be lived on.
  - A region's people scale by new habitable area over old.
  - A city whose site can no longer be lived on becomes a ruin, with a new cause: **drowned**, **iced** or **dried**.
  - A region with nothing left to live on is given up; a country with no regions falls (the existing rule).
  - Newly opened land is empty and is claimed by the usual rules.
- **A quiet change stays quiet.** The slow drift of temperature from the star's ageing rebuilds the land but writes nothing. The log entry "the land changed", its strip icon and its picture appear only when the class, wet or bare changed, or when a city was lost or a region emptied or opened.
- Each snapshot stores its land key, so a past map is drawn on the land of its time.
- **On the page** the globe already blends a planet from its old look to its new one (LB-125). The countries follow when the rebuilt land arrives.

### 3.2 A world after its people (slice B)

- **Records are keyed by place.** A people is a tenancy inside it. An ending closes the tenancy; the place stays.
- **An ended world costs nothing while nobody looks.** It is not ticked and keeps no history of changes. What is left of a ruin is a pure function of the year its city died, one keyed draw for its wear, the strikes since, and today's land: a ruin whose site is now sea or ice is hidden, and shows again if the site comes back.
- **Ruins wear away** (default of question 3): half-life 1 Gyr on a living wet world [t]; no wear on dry, frozen or airless worlds. A large strike erases the ruins in its reach. Why 1 Gyr: a second people arrives 0.65 to 5.8 Gyr after the first (median 3.4) today, and about 0.45 Gyr (land) or 1.5 Gyr (under ice) with question 2; at 1 Gyr about 78%, 35% and 10% of ruins are still there after 0.45, 1.5 and 3.4 Gyr. At 300 Myr almost none would be.
- **A second people** (by rebirth, or the first people returning from its colonies) starts with fresh borders on the land as it now is. The ruins of the earlier people are there: a city founded on one keeps a "built over" link, shown in the Closer view and on the card.
- **One strip for the whole world.** Look-back reaches the earlier people's eras too.
- **What is kept.** A place is dropped when it has no living people, no ruins left and is not in the 64 most recent. A place with ruins costs about 24 KB in a save [m]. Today's cap of 64 already drops 4 and 9 ended worlds by 120 game-min on seeds 2 and 3.

### 3.3 Minds fall back (slice C, question 2)

- An ending by the people's own hand, or a fading, lowers the world's life one rung (minds to life on land; under ice, to the rung below minds there). A world lost to a strike or its star is already handled by the life rules.
- The climb back uses the existing table with a fresh draw (the entry's `tries` goes up, as after any setback [c]). No new odds are added.
- A people that left for the stars and still lives elsewhere does not lower its birth world's life; the return rule covers that world.

## 4. What stays a record, not a simulation

- No ticks on a world with no people: no animals, no weather, nothing invented. The world changes only through real state: the planet's class, strikes, the wear of ruins.
- Past borders are snapshots, as today.
- Colony worlds keep cities only, as decided on 2026-11-26.

## 5. Cost, pins and order of building

| Slice | What it is | Pins that move | Risk |
|---|---|---|---|
| A | Land follows the key; dated row; snapshots keep their key | `RULES_VERSION` 15, the worlds digest and the world goldens. Body, life, civ and hand goldens stay | Low. A rebuild is 5.5 ms spread over 4 steps and rare |
| B | Places, tenancies, ruins that wear and are reused, the return to a lost birth world | The same pins | Medium: the record's shape and seven frame tables change |
| C | Minds fall back after a self-made ending or a fading | Life and civ digests too; civilisation counts rise | Changes the game's balance: measured first |

- **Speed rule.** Slice A adds one check per record every 300 steps and a rare 5.5 ms rebuild. The speed gate (seed 2, per 10-minute window, with a noise pair) runs before it lands.
- **C, measured** (seeds 1 to 3, 120 game-min): 41, 53 and 47 home peoples ended by their own hand or faded; 24, 35 and 26 of them were still on a birth world with minds; an upper bound of 16.7, 21.0 and 15.2 more peoples a seed (it ignores impacts and lost habitable spells).
- **A finding, not part of this work:** the 2026-11-23 target "minds in about one big galaxy in two" does not hold today. At 120 game-min every big galaxy on the three seeds holds 3 to 50 home peoples. Nothing here retunes it.
- **A held prototype of slice A exists** (the builder's own checks: typecheck clean, 241 tests pass, no body, life, civ or hand pin moved; not re-run by the integrator, not applied). Owed before it could land: the page side in the same commit (strip word and icon, chronicle entry, the Closer view's causes, past maps on their own land), the full suite and the speed gate.
- **Acceptance for A:** the worlds digest is identical with and without a watched world across a class change, and a save taken in the middle of a rebuild resumes to the same digest.
- Old saves start fresh with a notice (no compatibility owed).

## 6. What you would see

- Warm a living world two steps: its seas shrink over a few seconds, the coast cities of the old shore become ruins marked "dried", borders redraw on the new land, the strip gets a land icon.
- Come back to a dead world an age later: fewer ruins than before, some under the sea, the terrain truly today's.
- A second people on an old world: new colours over old ruins, a city with a "built over" mark, and a strip whose first half belongs to someone else.
